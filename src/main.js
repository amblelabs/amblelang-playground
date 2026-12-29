import './style.css';
import { examples } from './examples.js';
import { availableExports, execute } from './interpreter.js';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers
} from '@codemirror/view';
import { indentUnit } from '@codemirror/language';
import { amblelangHighlight, amblelangLanguage } from './amblelang-language.js';

const $ = selector => document.querySelector(selector);
const editorMount = $('#code-editor');
const outputContent = $('#output-content');
const runButton = $('#run-button');
const runStatus = $('#run-status');
const editorStatus = $('#editor-status');
const executionTime = $('#execution-time');
const resultKind = $('#result-kind');
const exampleList = $('#examples');
const tabStrip = $('#editor-tabs');
const toast = $('#toast');

const TABS_STORAGE_KEY = 'amblelang-playground-tabs';
const LEGACY_CODE_KEY = 'amblelang-playground-code';

let tabSequence = 0;
let toastTimeout;
let running = false;
let editorView;
let suppressEditorUpdate = false;

function createScratchTab(source = '', title = 'Untitled') {
  return {
    id: `scratch-${Date.now()}-${++tabSequence}`,
    title,
    source,
    resetSource: source,
    exampleId: null
  };
}

function loadTabState() {
  const sharedHash = location.hash.startsWith('#code=') ? location.hash.slice(6) : '';
  if (sharedHash) {
    try {
      return { tabs: [createScratchTab(decodeURIComponent(sharedHash), 'Shared code')], activeTabId: null };
    } catch {
      // Ignore malformed shared links and restore the local workspace instead.
    }
  }

  try {
    const saved = JSON.parse(localStorage.getItem(TABS_STORAGE_KEY) ?? 'null');
    if (Array.isArray(saved?.tabs) && saved.tabs.length) {
      const tabs = saved.tabs
        .filter(tab => tab && typeof tab.id === 'string' && typeof tab.source === 'string')
        .map(tab => {
          const example = examples.find(item => item.id === tab.exampleId);
          return {
            id: tab.id,
            title: typeof tab.title === 'string' ? tab.title : (example?.title ?? 'Untitled'),
            source: tab.source,
            resetSource: typeof tab.resetSource === 'string' ? tab.resetSource : (example?.source ?? tab.source),
            exampleId: example?.id ?? null
          };
        });
      if (tabs.length) {
        const activeTabId = tabs.some(tab => tab.id === saved.activeTabId)
          ? saved.activeTabId
          : tabs[0].id;
        return { tabs, activeTabId };
      }
    }
  } catch {
    // Ignore stale or malformed local storage.
  }

  const source = localStorage.getItem(LEGACY_CODE_KEY) ?? examples[0].source;
  const tab = createScratchTab(source, 'playground');
  return { tabs: [tab], activeTabId: tab.id };
}

const initialState = loadTabState();
let tabs = initialState.tabs;
let activeTabId = initialState.activeTabId ?? tabs[0].id;

function activeTab() {
  return tabs.find(tab => tab.id === activeTabId) ?? tabs[0];
}

function persistTabs() {
  const current = activeTab();
  localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify({ tabs, activeTabId }));
  if (current) localStorage.setItem(LEGACY_CODE_KEY, current.source);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), 2200);
}

function editorSource() {
  return editorView.state.doc.toString();
}

function updateEditorStatus() {
  const tab = activeTab();
  const lines = editorView.state.doc.lines;
  editorStatus.textContent = `${lines} lines${tab.source !== tab.resetSource ? ' · Edited' : ''}`;
}

function setEditor(source) {
  const current = editorView.state.doc.toString();
  if (current !== source) {
    suppressEditorUpdate = true;
    editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: source }
    });
    suppressEditorUpdate = false;
  }
  updateEditorStatus();
}

function renderExamples() {
  let previousCategory = '';
  exampleList.replaceChildren();

  for (const example of examples) {
    if (example.category !== previousCategory) {
      const heading = document.createElement('div');
      heading.className = 'example-category';
      heading.textContent = example.category;
      exampleList.append(heading);
      previousCategory = example.category;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'example-item';
    button.dataset.example = example.id;
    button.innerHTML = '<span class="example-item-title"></span><span class="example-item-description"></span>';
    button.querySelector('.example-item-title').textContent = example.title;
    button.querySelector('.example-item-description').textContent = example.description;
    button.addEventListener('click', () => openExample(example));
    exampleList.append(button);
  }
  updateActiveExample();
}

function renderTabs() {
  tabStrip.replaceChildren();

  for (const tab of tabs) {
    const wrapper = document.createElement('div');
    wrapper.className = 'editor-tab';
    wrapper.setAttribute('role', 'presentation');
    wrapper.classList.toggle('active', tab.id === activeTabId);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'editor-tab-trigger';
    trigger.id = `tab-${tab.id}`;
    trigger.dataset.tabId = tab.id;
    trigger.setAttribute('role', 'tab');
    trigger.setAttribute('aria-controls', 'code-editor');
    trigger.setAttribute('aria-selected', String(tab.id === activeTabId));
    trigger.tabIndex = tab.id === activeTabId ? 0 : -1;
    trigger.title = tab.title;

    const glyph = document.createElement('span');
    glyph.className = 'file-glyph';
    glyph.textContent = 'λ';

    const title = document.createElement('span');
    title.className = 'editor-tab-title';
    title.textContent = tab.title;

    const extension = document.createElement('span');
    extension.className = 'file-extension';
    extension.textContent = '.amble';

    trigger.append(glyph, title, extension);
    trigger.addEventListener('click', () => activateTab(tab.id));

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'editor-tab-close';
    close.dataset.closeTabId = tab.id;
    close.textContent = '×';
    close.title = `Close ${tab.title}`;
    close.setAttribute('aria-label', `Close ${tab.title}`);
    close.addEventListener('click', event => {
      event.stopPropagation();
      closeTab(tab.id);
    });

    if (tab.source !== tab.resetSource) {
      const dirty = document.createElement('span');
      dirty.className = 'editor-tab-dirty';
      dirty.textContent = '•';
      dirty.title = 'Unsaved changes';
      dirty.setAttribute('aria-label', 'Unsaved changes');
      wrapper.append(trigger, dirty, close);
    } else {
      wrapper.append(trigger, close);
    }
    tabStrip.append(wrapper);
  }

  const selectedTab = [...tabStrip.querySelectorAll('[role="tab"]')]
    .find(button => button.dataset.tabId === activeTabId);
  selectedTab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function updateActiveExample() {
  const selectedExampleId = activeTab().exampleId;
  for (const button of exampleList.querySelectorAll('.example-item')) {
    const active = button.dataset.example === selectedExampleId;
    const open = tabs.some(tab => tab.exampleId === button.dataset.example);
    button.classList.toggle('active', active);
    button.classList.toggle('open', open);
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', button.querySelector('.example-item-title').textContent + (open ? ', open in a tab' : ''));
  }
}

function activateTab(tabId, { focus = false } = {}) {
  const tab = tabs.find(item => item.id === tabId);
  if (!tab) return;

  activeTabId = tabId;
  setEditor(tab.source);
  renderTabs();
  updateActiveExample();
  clearOutput();
  persistTabs();

  if (focus) {
    tabStrip.querySelectorAll('[role="tab"]').forEach(button => {
      if (button.dataset.tabId === tabId) button.focus();
    });
  }
}

function openExample(example) {
  // Reopening an already-open example selects its existing tab without resetting edits.
  let tab = tabs.find(item => item.exampleId === example.id);
  if (!tab) {
    tab = {
      id: `example-${example.id}`,
      title: example.title,
      source: example.source,
      resetSource: example.source,
      exampleId: example.id
    };
    tabs.push(tab);
  }
  activateTab(tab.id);
}

function createNewTab() {
  const tab = createScratchTab('', 'Untitled');
  tabs.push(tab);
  activateTab(tab.id);
  editorView.focus();
}

function closeTab(tabId) {
  const index = tabs.findIndex(tab => tab.id === tabId);
  if (index < 0) return;

  const wasActive = tabId === activeTabId;
  tabs.splice(index, 1);

  if (!tabs.length) {
    const replacement = createScratchTab('', 'Untitled');
    tabs.push(replacement);
  }

  if (wasActive) {
    const next = tabs[Math.max(0, index - 1)] ?? tabs[0];
    activateTab(next.id, { focus: true });
  } else {
    renderTabs();
    updateActiveExample();
    persistTabs();
  }
}

function handleTabKeydown(event) {
  const triggers = [...tabStrip.querySelectorAll('[role="tab"]')];
  const currentIndex = triggers.findIndex(button => button === document.activeElement);
  if (currentIndex < 0 || !triggers.length) return;

  let nextIndex = currentIndex;
  if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % triggers.length;
  else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + triggers.length) % triggers.length;
  else if (event.key === 'Home') nextIndex = 0;
  else if (event.key === 'End') nextIndex = triggers.length - 1;
  else return;

  event.preventDefault();
  activateTab(triggers[nextIndex].dataset.tabId, { focus: true });
}

function appendOutput(text, kind = 'stdout') {
  const line = document.createElement('div');
  line.className = `output-line ${kind}`;
  line.textContent = text;
  outputContent.append(line);
}

function clearOutput() {
  outputContent.replaceChildren();
  const empty = document.createElement('div');
  empty.className = 'empty-output';
  empty.innerHTML = '<div class="terminal-symbol">›_</div><strong>Nothing here yet</strong><span>Run your code to see its output.</span>';
  outputContent.append(empty);
  runStatus.textContent = 'Not run';
  runStatus.className = 'run-status';
  executionTime.textContent = '—';
  resultKind.textContent = 'Awaiting execution';
}

function formatError(error) {
  if (error instanceof Error) return error.stack || `${error.name}: ${error.message}`;
  return String(error);
}

function setRunning(value) {
  running = value;
  runButton.disabled = value;
  runButton.classList.toggle('is-running', value);
  runButton.innerHTML = value
    ? '<span class="spinner" aria-hidden="true"></span> Running…'
    : '<span class="play-icon" aria-hidden="true">▶</span> Run <kbd>⌘ ↵</kbd>';
  if (value) {
    runStatus.textContent = 'Running';
    runStatus.className = 'run-status is-running';
  }
}

async function runCode() {
  if (running) return;
  const source = editorSource();
  const targetTabId = activeTabId;
  activeTab().source = source;
  persistTabs();
  renderTabs();
  updateEditorStatus();
  setRunning(true);
  outputContent.replaceChildren();
  appendOutput('Executing with the Amblelang interpreter…', 'muted');
  resultKind.textContent = 'Executing';

  try {
    const result = await execute(source);
    if (activeTabId !== targetTabId) return;
    outputContent.replaceChildren();

    for (const line of result.output) appendOutput(line, 'stdout');
    if (result.error) {
      appendOutput(formatError(result.error), 'stderr');
      runStatus.textContent = 'Error';
      runStatus.className = 'run-status is-error';
      resultKind.textContent = 'Runtime error';
    } else {
      if (result.hasResult) {
        appendOutput(`↳ ${formatValue(result.result)}`, 'result');
        resultKind.textContent = 'Expression result';
      } else if (result.output.length) {
        resultKind.textContent = 'Completed';
      } else {
        appendOutput('Execution completed without a result.', 'muted');
        resultKind.textContent = 'No result';
      }
      runStatus.textContent = 'Success';
      runStatus.className = 'run-status is-success';
    }
    executionTime.textContent = `${result.durationMs.toFixed(2)} ms`;
  } catch (error) {
    if (activeTabId !== targetTabId) return;
    outputContent.replaceChildren();
    appendOutput(formatError(error), 'stderr');
    runStatus.textContent = 'Error';
    runStatus.className = 'run-status is-error';
    resultKind.textContent = 'Execution failed';
    executionTime.textContent = '—';
    if (String(error?.message ?? error).includes('does not expose evaluate(source)')) {
      const names = availableExports();
      appendOutput(`Package exports detected: ${names.length ? names.join(', ') : '(none)'}`, 'muted');
    }
  } finally {
    setRunning(false);
    if (activeTabId === targetTabId && runStatus.textContent === 'Running') {
      runStatus.textContent = 'Not run';
      runStatus.className = 'run-status';
    }
  }
}

function formatValue(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'object') {
    try { return JSON.stringify(value, null, 2); } catch { return String(value); }
  }
  return String(value);
}

async function shareCode() {
  const url = `${location.origin}${location.pathname}#code=${encodeURIComponent(editorSource())}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Share link copied');
  } catch {
    history.replaceState(null, '', `#code=${encodeURIComponent(editorSource())}`);
    showToast('Link added to the address bar');
  }
}

function syncEditorSource(source) {
  if (suppressEditorUpdate) return;
  const tab = activeTab();
  tab.source = source;
  updateEditorStatus();
  persistTabs();
  renderTabs();
}

function createEditor() {
  editorView = new EditorView({
    parent: editorMount,
    state: EditorState.create({
      doc: activeTab().source,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        amblelangLanguage,
        amblelangHighlight,
        indentUnit.of('    '),
        EditorView.contentAttributes.of({
          'aria-label': 'Amblelang source code',
          spellcheck: 'false',
          autocapitalize: 'off',
          autocomplete: 'off',
          autocorrect: 'off'
        }),
        keymap.of([
          {
            key: 'Tab',
            run(view) {
              view.dispatch(view.state.replaceSelection('    '));
              return true;
            }
          },
          {
            key: 'Mod-Enter',
            run() {
              runCode();
              return true;
            }
          }
        ]),
        EditorView.updateListener.of(update => {
          if (update.docChanged) syncEditorSource(update.state.doc.toString());
        })
      ]
    })
  });
}

tabStrip.addEventListener('keydown', handleTabKeydown);
runButton.addEventListener('click', runCode);
$('#new-tab-button').addEventListener('click', createNewTab);
$('#reset-button').addEventListener('click', () => {
  const tab = activeTab();
  tab.source = tab.resetSource;
  setEditor(tab.source);
  persistTabs();
  renderTabs();
  clearOutput();
});
$('#share-button').addEventListener('click', shareCode);
$('#clear-output-button').addEventListener('click', clearOutput);

createEditor();
renderExamples();
renderTabs();
setEditor(activeTab().source);
updateActiveExample();
persistTabs();

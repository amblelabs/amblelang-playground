import './style.css';
import { examples } from './examples.js';
import { availableExports, execute } from './interpreter.js';

const $ = selector => document.querySelector(selector);
const editor = $('#code-editor');
const lineNumbers = $('#line-numbers');
const outputContent = $('#output-content');
const runButton = $('#run-button');
const runStatus = $('#run-status');
const editorStatus = $('#editor-status');
const executionTime = $('#execution-time');
const resultKind = $('#result-kind');
const exampleList = $('#examples');
const toast = $('#toast');

let activeExample = examples[0];
let toastTimeout;
let running = false;

function initialCode() {
  const hash = location.hash.startsWith('#code=') ? location.hash.slice(6) : '';
  if (hash) {
    try { return decodeURIComponent(hash); } catch { /* use saved/default code */ }
  }
  return localStorage.getItem('amblelang-playground-code') ?? examples[0].source;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), 2200);
}

function updateLineNumbers() {
  const count = editor.value.split('\n').length;
  lineNumbers.textContent = Array.from({ length: count }, (_, index) => index + 1).join('\n');
  lineNumbers.scrollTop = editor.scrollTop;
}

function setEditor(source) {
  editor.value = source;
  updateLineNumbers();
  localStorage.setItem('amblelang-playground-code', source);
  editorStatus.textContent = `${source.split('\n').length} lines`;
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
    button.innerHTML = `<span class="example-item-title"></span><span class="example-item-description"></span>`;
    button.querySelector('.example-item-title').textContent = example.title;
    button.querySelector('.example-item-description').textContent = example.description;
    button.addEventListener('click', () => selectExample(example));
    exampleList.append(button);
  }
  updateActiveExample();
}

function updateActiveExample() {
  for (const button of exampleList.querySelectorAll('.example-item')) {
    button.classList.toggle('active', button.dataset.example === activeExample.id);
  }
  $('#active-example-title').textContent = activeExample.title;
}

function selectExample(example) {
  activeExample = example;
  setEditor(example.source);
  updateActiveExample();
  clearOutput();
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
  const source = editor.value;
  localStorage.setItem('amblelang-playground-code', source);
  setRunning(true);
  outputContent.replaceChildren();
  appendOutput('Executing with @amblelabs/amblelang…', 'muted');
  resultKind.textContent = 'Executing';

  try {
    const result = await execute(source);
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
    if (runStatus.textContent === 'Running') {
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
  const url = `${location.origin}${location.pathname}#code=${encodeURIComponent(editor.value)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Share link copied');
  } catch {
    history.replaceState(null, '', `#code=${encodeURIComponent(editor.value)}`);
    showToast('Link added to the address bar');
  }
}

function handleEditorKeydown(event) {
  if (event.key === 'Tab') {
    event.preventDefault();
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.setRangeText('    ', start, end, 'end');
    updateLineNumbers();
    localStorage.setItem('amblelang-playground-code', editor.value);
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    runCode();
  }
}

editor.addEventListener('input', () => {
  updateLineNumbers();
  localStorage.setItem('amblelang-playground-code', editor.value);
  editorStatus.textContent = `${editor.value.split('\n').length} lines · Edited`;
});
editor.addEventListener('scroll', () => { lineNumbers.scrollTop = editor.scrollTop; });
editor.addEventListener('keydown', handleEditorKeydown);
runButton.addEventListener('click', runCode);
$('#reset-button').addEventListener('click', () => setEditor(activeExample.source));
$('#share-button').addEventListener('click', shareCode);
$('#clear-output-button').addEventListener('click', clearOutput);

renderExamples();
setEditor(initialCode());
const loadedFromLink = location.hash.startsWith('#code=');
if (loadedFromLink) activeExample = { ...examples[0], id: 'shared', title: 'Shared code' };
updateActiveExample();

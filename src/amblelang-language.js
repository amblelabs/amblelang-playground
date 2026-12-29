import { StreamLanguage, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const keywords = new Set([
  'var', 'let', 'const', 'func', 'return', 'if', 'else',
  'while', 'for_each', 'break', 'continue'
]);

const logicalOperators = new Set(['and', 'or', 'not']);
const builtins = new Set([
  'print', 'print_line', 'loop', 'for_each',
  'assert', 'type_of', 'to_string'
]);

const amblelangParser = {
  startState() {
    return { inBlockComment: false, afterDot: false };
  },

  token(stream, state) {
    if (stream.eatSpace()) return null;

    if (state.inBlockComment) {
      while (!stream.eol()) {
        if (stream.match('*/')) {
          state.inBlockComment = false;
          break;
        }
        stream.next();
      }
      return 'comment';
    }

    if (stream.match('//')) {
      stream.skipToEnd();
      state.afterDot = false;
      return 'comment';
    }

    if (stream.match('/*')) {
      state.inBlockComment = true;
      while (!stream.eol()) {
        if (stream.match('*/')) {
          state.inBlockComment = false;
          break;
        }
        stream.next();
      }
      state.afterDot = false;
      return 'comment';
    }

    const first = stream.peek();
    if (first === '"' || first === "'") {
      const quote = stream.next();
      while (!stream.eol()) {
        const character = stream.next();
        if (character === '\\') {
          if (!stream.eol()) stream.next();
        } else if (character === quote) {
          break;
        }
      }
      state.afterDot = false;
      return 'string';
    }

    if (stream.match(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/)) {
      state.afterDot = false;
      return 'number';
    }

    if (stream.match(/[A-Za-z_$][\w$]*/)) {
      const word = stream.current();
      const wasAfterDot = state.afterDot;
      state.afterDot = false;

      if (wasAfterDot) return 'propertyName';
      if (keywords.has(word)) return 'keyword';
      if (logicalOperators.has(word)) return 'operator';
      if (word === 'true' || word === 'false') return 'bool';
      if (word === 'null' || word === 'undefined') return 'null';
      if (builtins.has(word)) return 'variableName.standard';
      if (stream.peek() === ':') return 'propertyName';
      if (stream.peek() === '(') return 'function';
      return 'variableName';
    }

    if (stream.match(/(?:===|!==|==|!=|<=|>=|&&|\|\||\?\?|\+=|-=|\*=|\/=|%=|\*\*|->)/)) {
      state.afterDot = false;
      return 'operator';
    }

    if (stream.match(/[+\-*\/%=<>!?&|^~]/)) {
      state.afterDot = false;
      return 'operator';
    }

    if (stream.match(/[{}()[\]]/)) {
      state.afterDot = false;
      return 'bracket';
    }

    if (stream.match(/[.,:;]/)) {
      state.afterDot = stream.current() === '.';
      return 'punctuation';
    }

    state.afterDot = false;
    stream.next();
    return null;
  }
};

export const amblelangLanguage = StreamLanguage.define(amblelangParser);

const amblelangHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#cba6f7', fontWeight: '600' },
  { tag: tags.operator, color: '#89dceb' },
  { tag: tags.string, color: '#a6e3a1' },
  { tag: tags.number, color: '#fab387' },
  { tag: tags.bool, color: '#fab387' },
  { tag: tags.null, color: '#f9e2af' },
  { tag: tags.comment, color: '#6c7484', fontStyle: 'italic' },
  { tag: tags.punctuation, color: '#9399b2' },
  { tag: tags.bracket, color: '#cdd6f4' },
  { tag: tags.variableName, color: '#cdd6f4' },
  { tag: tags.propertyName, color: '#89b4fa' },
  { tag: tags.function, color: '#89dceb' },
  { tag: tags.standard(tags.variableName), color: '#f9e2af' }
]);

export const amblelangHighlight = syntaxHighlighting(amblelangHighlightStyle);

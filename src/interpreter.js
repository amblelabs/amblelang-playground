import * as Amblelang from '@amblelabs/amblelang';

/**
 * The playground deliberately consumes the published TeaVM ESM package.
 * The package is expected to expose the browser bridge as a named `evaluate(source)` export.
 * Keeping this lookup here makes it straightforward to adapt if the public API is renamed.
 */
function findEvaluator() {
  if (typeof Amblelang.evaluate === 'function') {
    return Amblelang.evaluate.bind(Amblelang);
  }

  const defaultExport = Amblelang.default;
  if (defaultExport && typeof defaultExport.evaluate === 'function') {
    return defaultExport.evaluate.bind(defaultExport);
  }

  const available = Object.keys(Amblelang).sort();
  const detail = available.length ? available.join(', ') : '(no exports found)';
  throw new Error(
    `The installed @amblelabs/amblelang package does not expose evaluate(source). ` +
    `Exports detected: ${detail}. Check the TeaVM @JSExport bridge in the published package.`
  );
}

function stringify(value) {
  if (typeof value === 'string') return value;
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function captureBrowserConsole(callback) {
  const methods = ['log', 'info', 'warn', 'error'];
  const originals = new Map();
  const lines = [];

  for (const method of methods) {
    originals.set(method, console[method]);
    console[method] = (...values) => {
      lines.push(values.map(stringify).join(' '));
      originals.get(method).apply(console, values);
    };
  }

  const restore = () => {
    for (const method of methods) console[method] = originals.get(method);
  };

  try {
    const result = callback();
    if (result && typeof result.then === 'function') {
      return result.finally(restore).then(value => ({ value, consoleLines: lines }));
    }
    restore();
    return Promise.resolve({ value: result, consoleLines: lines });
  } catch (error) {
    restore();
    return Promise.reject(error);
  }
}

function normalizeResponse(raw, consoleLines) {
  let output = [...consoleLines];
  let result = raw;
  let hasResult = raw !== undefined;
  let error = null;

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const returnedOutput = raw.output ?? raw.stdout ?? raw.printed;
    if (typeof returnedOutput === 'string' && returnedOutput.length) {
      output = [...output, ...returnedOutput.replace(/\r\n/g, '\n').split('\n')];
    } else if (Array.isArray(returnedOutput)) {
      output.push(...returnedOutput.map(stringify));
    }

    if (Object.hasOwn(raw, 'error') && raw.error != null) {
      error = raw.error instanceof Error ? raw.error : new Error(stringify(raw.error));
    }

    if (Object.hasOwn(raw, 'result')) {
      result = raw.result;
      hasResult = raw.hasResult !== false;
    } else if (Object.hasOwn(raw, 'value')) {
      result = raw.value;
      hasResult = raw.hasValue !== false;
    }
  }

  return { output, result, hasResult, error };
}

export async function execute(source) {
  const evaluate = findEvaluator();
  const started = performance.now();
  const captured = await captureBrowserConsole(() => evaluate(source));
  const durationMs = performance.now() - started;
  const response = normalizeResponse(captured.value, captured.consoleLines);
  return { ...response, durationMs };
}

export function availableExports() {
  return Object.keys(Amblelang).sort();
}

import { Numeric, decimalKey, parse } from './parse.js';

function child(path, key) {
  return path + '/' + String(key).replaceAll('~', '~0').replaceAll('/', '~1');
}

function type(value) {
  if (value instanceof Numeric) return 'number';
  if (value instanceof Map) return 'object';
  if (Array.isArray(value)) return 'array';
  return value === null ? 'null' : typeof value;
}

/** Report changes after JSON.parse / JSON.stringify, including collisions. */
export function check(source, { jsonl = false } = {}) {
  const issues = [];
  const seen = new Map();

  function visit(value, path) {
    if (value instanceof Map || Array.isArray(value)) {
      value.forEach((entry, key) => visit(entry, child(path, key)));
      return;
    }
    if (!(value instanceof Numeric)) return;
    const number = Number(value.raw);
    const after = JSON.stringify(number);
    const before = value.raw;
    if (!Number.isFinite(number)) {
      issues.push({ code: 'overflow', path, before, after });
    } else if (value.key !== decimalKey(after)) {
      const code = value.key === '-0' ? 'negative-zero'
        : number === 0 ? 'underflow' : 'rounded';
      issues.push({ code, path, before, after });
    }

    // Keep a witness for the first distinct input with this output.
    const first = seen.get(after);
    if (!first) {
      seen.set(after, { path, before, key: value.key });
    } else if (first.key !== value.key) {
      issues.push({ code: 'collision', path, before, after,
        otherPath: first.path, otherBefore: first.before });
    }
  }
  visit(parse(source, jsonl), '');
  return issues;
}

/** Compare two JSON texts, keeping both sides' original number spellings. */
export function diff(expected, actual, { jsonl = false, strictNumbers = false } = {}) {
  const issues = [];
  function compare(a, b, path) {
    const left = type(a);
    const right = type(b);
    if (left !== right) {
      issues.push({ code: 'type', path, before: left, after: right });
    } else if (left === 'number') {
      if (a.key !== b.key || (strictNumbers && a.raw !== b.raw)) {
        issues.push({ code: a.key === b.key ? 'spelling' : 'number',
          path, before: a.raw, after: b.raw });
      }
    } else if (left === 'object') {
      for (const [key, value] of a) {
        const p = child(path, key);
        if (b.has(key)) compare(value, b.get(key), p);
        else issues.push({ code: 'missing', path: p });
      }
      for (const key of b.keys()) {
        if (!a.has(key)) issues.push({ code: 'added', path: child(path, key) });
      }
    } else if (left === 'array') {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const p = child(path, i);
        if (i >= a.length) issues.push({ code: 'added', path: p });
        else if (i >= b.length) issues.push({ code: 'missing', path: p });
        else compare(a[i], b[i], p);
      }
    } else if (a !== b) {
      issues.push({ code: 'value', path });
    }
  }
  compare(parse(expected, jsonl), parse(actual, jsonl), '');
  return issues;
}

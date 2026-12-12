// JSON.parse validates grammar, but its result has already lost precision and
// duplicate keys. A second pass over the validated tokens preserves both.
export function parse(source, jsonl = false) {
  if (typeof source !== 'string') throw new TypeError('Expected JSON text');
  if (!jsonl) return document(source);

  const lines = source.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (!lines.length) throw new SyntaxError('Empty JSON Lines input');
  return lines.map((line, i) => {
    try {
      return document(line);
    } catch (error) {
      throw new SyntaxError('Line ' + (i + 1) + ': ' + error.message);
    }
  });
}

export class Numeric {
  constructor(raw) {
    this.raw = raw;
    this.key = decimalKey(raw);
  }
}

// A signed, zero-stripped coefficient and decimal exponent give exact
// comparisons without expanding inputs like 1e1000000000.
export function decimalKey(raw) {
  const [mantissa, exponent = '0'] = raw.split(/[Ee]/);
  const sign = mantissa.startsWith('-') ? '-' : '';
  const [whole, fraction = ''] = mantissa.slice(sign.length).split('.');
  const digits = (whole + fraction).replace(/^0+/, '');
  if (!digits) return sign + '0';
  let end = digits.length;
  while (digits[end - 1] === '0') end--;
  const power = BigInt(exponent) + BigInt(digits.length - end - fraction.length);
  return sign + digits.slice(0, end) + 'e' + power;
}

function document(source) {
  try {
    JSON.parse(source);
  } catch {
    throw new SyntaxError('Invalid JSON');
  }
  const tokens = source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]|[^{}\[\]\s,:"]+/gu);
  const next = () => tokens.next().value[0];

  function read(token, depth) {
    if (depth > 256) throw new RangeError('JSON exceeds depth 256');
    if (token === '{') {
      const object = new Map();
      for (let key = next(); key !== '}'; key = next()) {
        const name = JSON.parse(key);
        if (object.has(name)) throw new SyntaxError('Duplicate object key');
        object.set(name, read(next(), depth + 1));
      }
      return object;
    }
    if (token === '[') {
      const items = [];
      for (let item = next(); item !== ']'; item = next()) {
        items.push(read(item, depth + 1));
      }
      return items;
    }
    if (/^[-0-9]/.test(token)) {
      if (token.length > 10000) throw new RangeError('Number exceeds 10000 characters');
      return new Numeric(token);
    }
    return JSON.parse(token);
  }
  return read(next(), 0);
}

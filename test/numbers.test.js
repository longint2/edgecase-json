import test from 'node:test';
import assert from 'node:assert/strict';
import { check, diff } from '../src/index.js';

const codes = issues => issues.map(i => i.code);

test('distinct IDs collide even though an ordinary comparison sees equality', () => {
  const a = '9007199254740992';
  const b = '9007199254740993';
  assert.equal(JSON.parse(a), JSON.parse(b));
  assert.deepEqual(check('[{"id":' + a + '},{"id":' + b + '}]'), [
    { code: 'rounded', path: '/1/id', before: b, after: a },
    { code: 'collision', path: '/1/id', before: b, after: a, otherPath: '/0/id', otherBefore: a }
  ]);
  assert.deepEqual(diff(a, b), [{ code: 'number', path: '', before: a, after: b }]);
});

test('repeated equivalent values and string IDs stay clean', () => {
  assert.deepEqual(check('[0,0.00,1e2,100.0,100,"9007199254740993",9007199254740992]'), []);
});

test('a large integer survives parsing in the report, even beyond uint64', () => {
  const raw = '99999999999999999999';
  assert.deepEqual(check(raw), [{ code: 'rounded', path: '', before: raw, after: '100000000000000000000' }]);
  assert.deepEqual(codes(diff(raw, '1e20')), ['number']);
});

test('differences of one do not disappear under relative tolerance', () => {
  assert.deepEqual(codes(diff('1700000000000', '1700000000001')), ['number']);
});

test('decimal notation changes are optional, including integer vs float', () => {
  const a = '[3.0,1e+3,-0.00100,0e-99]';
  const b = '[3,1000,-1E-003,0]';
  assert.deepEqual(diff(a, b), []);
  assert.deepEqual(codes(diff(a, b, { strictNumbers: true })), Array(4).fill('spelling'));
  assert.deepEqual(codes(check('0.10000000000000001')), ['rounded']);
  assert.deepEqual(check('0.1'), []);
});

test('signed zero, underflow and overflow use actual JSON output', () => {
  for (const [input, code, after] of [
    ['-0.0', 'negative-zero', '0'], ['-1e-999', 'underflow', '0'],
    ['1e999', 'overflow', 'null'], ['-1e999', 'overflow', 'null']
  ]) {
    assert.deepEqual(check(input), [{ code, path: '', before: input, after }]);
    assert.equal(after, JSON.stringify(JSON.parse(input)));
  }
  assert.deepEqual(codes(diff('-0', '0')), ['number']);
  assert.deepEqual(codes(check('[0,-0]')), ['negative-zero', 'collision']);
});

test('arbitrarily large exponent within the token limit stays compact', () => {
  assert.deepEqual(diff('1e10000000000000000000', '10e9999999999999999999'), []);
  assert.deepEqual(codes(diff('1e10000000000000000000', '1e10000000000000000001')), ['number']);
});

test('object order, strings resembling JSON and escaped keys', () => {
  const text = JSON.stringify({ a: '"\\}{:,[] 1e333', b: [true, null, 'a\nb', '😃'] });
  assert.deepEqual(check(text), []);
  assert.deepEqual(diff('{"b":1,"a":"\\u0061"}', '{"a":"a","b":1}'), []);
  assert.equal(check('{"~/":{"__proto__":[1e999]}}')[0].path, '/~0~1/__proto__/0');
});

test('diff reports shape and type changes without printing string values', () => {
  const report = diff('{"a":[1,"secret",2],"b":true}', '{"a":["1","other"],"c":null}');
  assert.deepEqual(codes(report), ['type', 'value', 'missing', 'missing', 'added']);
  assert.ok(!JSON.stringify(report).includes('secret'));
  assert.deepEqual(codes(diff('[true]', '[false,2]')), ['value', 'added']);
});

test('JSON Lines supports CRLF and collisions across records', () => {
  const opts = { jsonl: true };
  assert.deepEqual(codes(check('9007199254740992\r\n9007199254740993\r\n', opts)),
    ['rounded', 'collision']);
  assert.deepEqual(diff('1\n2', '1.0\n2\n', opts), []);
  assert.throws(() => check('1\n\n2', opts), /Line 2/);
  assert.throws(() => check('', opts), /Empty/);
});

test('reject ambiguous, malformed, and oversized input', () => {
  assert.throws(() => check('{"a":1,"\\u0061":2}'), /Duplicate/);
  assert.throws(() => check('{"x": NaN}'), /Invalid/);
  assert.throws(() => check('['.repeat(257) + '0' + ']'.repeat(257)), /depth/);
  assert.throws(() => check('1'.repeat(10001)), /10000/);
  assert.throws(() => check(1), /text/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { diff } from '../src/index.js';

const key = { key: 'id' };

test('reordering adjacent unsafe IDs is clean only in keyed mode', () => {
  const a = '{"id":9007199254740992}', b = '{"id":9007199254740993}';
  assert.deepEqual(diff('['+a+','+b+']','['+b+','+a+']',key), []);
  assert.equal(diff('['+a+','+b+']','['+b+','+a+']').length, 2);
  assert.deepEqual(diff(a+'\n'+b+'\n', b+'\r\n'+a, {...key, jsonl:true}), []);
});

test('moved records preserve both pointers and keep nested arrays positional', () => {
  const a = '[{"id":"a","~/":[1,2],"old":1},{"id":"b"}]';
  const b = '[{"id":"b"},{"id":"a","~/":[2,1],"new":2}]';
  assert.deepEqual(diff(a,b,key), [
    { code:'number', path:'/0/~0~1/0', actualPath:'/1/~0~1/0', before:'1', after:'2' },
    { code:'number', path:'/0/~0~1/1', actualPath:'/1/~0~1/1', before:'2', after:'1' },
    { code:'missing', path:'/0/old' }, { code:'added', path:'/1/new' }
  ]);
});

test('key identity respects exact decimals, types and signed zero', () => {
  const a = '[{"id":1.0},{"id":"1"},{"id":-0},{"id":0}]';
  const b = '[{"id":0},{"id":-0},{"id":"1"},{"id":1e0}]';
  assert.deepEqual(diff(a,b,key), []);
  assert.deepEqual(diff(a,b,{...key, strictNumbers:true}), [
    {code:'spelling', path:'/0/id', actualPath:'/3/id', before:'1.0', after:'1e0'}
  ]);
  assert.deepEqual(diff('[{"id":1}]','[{"id":"1"}]',key), [
    {code:'missing', path:'/0'}, {code:'added', path:'/0'}
  ]);
});

test('reject ambiguous keys on either side without disclosing string values', () => {
  for (const invalid of ['{}','[{}]','[null]','[{"id":" "}]','[{"id":false}]',
    '[{"id":{}}]','[{"id":1},{"id":1.0}]','[{"id":"private"},{"id":"private"}]']) {
    for (const pair of [[invalid,'[]'],['[]',invalid]]) {
      assert.throws(() => diff(...pair,key), e => e instanceof TypeError && !e.message.includes('private'));
    }
  }
  assert.throws(() => diff('[]','[]',{key:''}),/nonblank/);
  assert.deepEqual(diff('[]','[]',key), []);
});

test('literal field names and large row indexes keep original paths', () => {
  const rows = Array.from({length:12}, (_,i)=>({'a/b':String(i), nested:{text:'old'}}));
  const a = JSON.stringify(rows);
  rows[11].nested.text = 'new';
  assert.deepEqual(diff(a,JSON.stringify(rows.reverse()),{key:'a/b'}), [
    {code:'value', path:'/11/nested/text', actualPath:'/0/nested/text'}
  ]);
});

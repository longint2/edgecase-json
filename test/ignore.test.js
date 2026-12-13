import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff } from '../src/index.js';

test('exclude only the requested path, without leaking the removed values', () => {
  assert.deepEqual(diff('{"meta":{"at":9876543},"at":3}', '{"meta":{"at":1234567},"at":4}',
    {ignore:['/meta/at']}), [{code:'number', path:'/at', before:'3', after:'4'}]);
  assert.deepEqual(diff('{"memo":{"x":[1]}}','{"other":42}',{ignore:['/memo','/other']}),[]);
});

test('JSON Pointer escaping and literal object fields work without special object keys', () => {
  const a = '{"a/b":{"~x":{"":1}},"__proto__":1,"*":1,"~1":0}';
  assert.deepEqual(diff(a,'{"a/b":{"~x":{}}}',{ignore:['/a~1b/~0x/','/__proto__','/*','/~01']}),[]);
});

test('nested array wildcards keep the right indexes and preserve mismatched row counts',()=>{
  const a = '{"items":[{"tags":[{"at":1},{"at":2,"n":3}]}]}';
  const b = '{"items":[{"tags":[{"at":4},{"n":4} ]},{}]}';
  assert.deepEqual(diff(a,b,{ignore:['/items/*/tags/*/at']}),[
    {code:'number',path:'/items/0/tags/1/n',before:'3',after:'4'},
    {code:'added',path:'/items/1'}
  ]);
  assert.deepEqual(diff('[{"x":1},{"x":2}]','[{},{}]',{ignore:['/0/x']}),
    [{code:'missing',path:'/1/x'}]);
});

test('exclusions never bypass validation, remove a record or hide a key',()=>{
  for (const path of ['/0/id','/*/id','/*','/*/typo','/0','/*/bad~','', 'x']) {
    assert.throws(()=>diff('[{"id":1}]','[]',{key:'id',ignore:[path]}));
  }
  for (const path of ['/0','/*','/01/at','/bad/at']) {
    assert.throws(()=>diff('[{"at":1}]','[]',{ignore:[path]}));
  }
  assert.throws(()=>diff('{"x":1,"x":2}','{}',{ignore:['/x']}),/Duplicate/);
  assert.throws(()=>diff('[{"id":1,"at":1},{"id":1}]','[]',{key:'id',ignore:['/*/at']}),/duplicate/);
  assert.throws(()=>diff('{}','{}',{ignore:'/x'}),/array/);
});

test('combine --key with JSONL without confusing the two original positions',()=>{
  const a = '{"id":1,"time":1}\n{"id":2,"time":2,"n":3}';
  const b = '{"id":2,"time":4,"n":4}\n{"id":1}';
  const opts = {jsonl:true,key:'id',ignore:['/*/time']};
  assert.deepEqual(diff(a,b,opts),[{code:'number',path:'/1/n',actualPath:'/0/n',before:'3',after:'4'}]);
  assert.deepEqual(diff(a,a,opts),[]);
});

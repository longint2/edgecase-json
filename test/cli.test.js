import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

function run(args, input = '') {
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  return spawnSync(process.execPath, ['src/cli.js', ...args], { input, cwd, encoding: 'utf8' });
}

test('help and clean fixtures', () => {
  assert.match(run(['--help']).stdout, /--strict-numbers/);
  const result = run(['check', 'examples/safe.json']);
  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim(), '0 findings');
});

test('machine output on stdin and readable output for files', () => {
  const result = run(['check', '-', '--json'], '9007199254740993');
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).issues[0].before, '9007199254740993');
  assert.match(run(['check', 'examples/orders.json']).stdout, /collision/);
});

test('migration fixtures with optional spelling differences', () => {
  const args = ['diff', 'examples/before.jsonl', 'examples/after.jsonl', '--jsonl'];
  assert.match(run(args).stdout, /2 findings/);
  assert.match(run([...args, '--strict-numbers']).stdout, /4 findings/);
  assert.equal(run(['diff', 'examples/safe.json', '-'], 'null').status, 1);
});

test('input errors go to stderr with exit 2', () => {
  for (const args of [['diff', '-', '-'], ['check', '-', '--strict-numbers'],
    ['check', '-'], ['check', 'missing-file'], ['unknown'], ['--oops']]) {
    const result = run(args, 'not json');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /edgecase-json/);
  }
  assert.equal(run(['check', '-'], Buffer.from([34, 255, 34])).status, 2);
});

test('keyed diff prints both paths, supports stdin and rejects invalid keys', () => {
  const args = ['diff','examples/orders.json','examples/reordered.json','--key','id'];
  const r = run(args);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /number "\/1\/qty" -> "\/0\/qty"  2 -> 3/);
  assert.deepEqual(JSON.parse(run([...args, '--json']).stdout).issues,
    [{code:'number', path:'/1/qty', actualPath:'/0/qty', before:'2', after:'3'}]);
  assert.equal(run(['diff','examples/orders.json','-','--key','id'],
    '[{"id":9007199254740993,"qty":2},{"id":9007199254740992,"qty":1}]').status,0);
  for (const bad of [[...args,'--key','qty'],['check','-','--key','id'],[...args.slice(0,-1),'absent']]) {
    const result = run(bad,'[]');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('CLI reports exclusions, rejects typos and leaves precision checks unfiltered', () => {
  const args = ['diff','examples/jobs-before.jsonl','examples/jobs-after.jsonl','--jsonl','--key','id','--ignore'];
  const ok = run([...args,'/*/meta/run','--json']);
  assert.equal(ok.status,1);
  assert.deepEqual(JSON.parse(ok.stdout), {command:'diff', ignored:['/*/meta/run'], issues:[
    {code:'number',path:'/1/amount',actualPath:'/0/amount',before:'25.00',after:'25.01'}
  ]});
  assert.equal(run([...args,'/*/meta/run','--ignore','/*/amount']).status,0);
  for (const bad of [[...args,'/*/meta/typo'],[...args,'/*/id'],['check','-','--ignore','/a']]) {
    const result = run(bad,'{"a":9876543210987654321}');
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.doesNotMatch(result.stderr,/9876543210987654321/);
  }
});

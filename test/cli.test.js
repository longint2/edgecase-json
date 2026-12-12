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

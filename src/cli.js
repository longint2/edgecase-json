#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { check, diff } from './index.js';

const help = [
  'edgecase-json check FILE [--jsonl] [--json]',
  'edgecase-json diff BEFORE AFTER [--key FIELD] [--ignore PATH] [--jsonl] [--strict-numbers] [--json]',
  '',
  'Use - for stdin once. Paths are JSON Pointers. JSONL records are zero-indexed.',
  '  --json            Emit a machine-readable report',
  '  --jsonl           Read JSON Lines (one value per line)',
  '  --key FIELD       Match top-level records by unique string or numeric ID (diff only)',
  '  --ignore PATH     Skip an object field by JSON Pointer (diff only, repeatable)',
  '                    Use /*/updated_at for all records. Quote paths in your shell.',
  '  --strict-numbers  Also flag equivalent spellings, e.g. 3.0 vs 3 (diff only)',
  'Exit 0: clean   1: findings   2: input or usage error'
].join('\n');

function load(file) {
  const bytes = readFileSync(file === '-' ? 0 : file);
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

function render(issue) {
  const label = issue.code + ' ' + JSON.stringify(issue.path) +
    (issue.actualPath ? ' -> ' + JSON.stringify(issue.actualPath) : '');
  if (issue.code === 'collision') {
    return label + ' and ' + JSON.stringify(issue.otherPath) +
      '  ' + issue.before + ' and ' + issue.otherBefore + ' both become ' + issue.after;
  }
  return issue.before === undefined ? label : label + '  ' + issue.before + ' -> ' + issue.after;
}

function run() {
  const { values, positionals: [command, ...files] } = parseArgs({
    allowPositionals: true,
    options: {
      key: { type: 'string', multiple: true },
      ignore: { type: 'string', multiple: true },
      json: { type: 'boolean' }, jsonl: { type: 'boolean' },
      'strict-numbers': { type: 'boolean' }, help: { type: 'boolean', short: 'h' }
    }
  });
  if (values.help) {
    console.log(help);
    return;
  }
  const strictNumbers = values['strict-numbers'];
  if (values.key && (command !== 'diff' || values.key.length !== 1)) {
    throw new Error('Use --key once with diff only');
  }
  if (values.ignore && command !== 'diff') throw new Error('Use --ignore with diff only');
  const validCheck = command === 'check' && files.length === 1 && !strictNumbers;
  const validDiff = command === 'diff' && files.length === 2 && !files.every(f => f === '-');
  if (!validCheck && !validDiff) throw new Error(help);
  const options = { jsonl: values.jsonl, strictNumbers, key: values.key?.[0], ignore: values.ignore };
  const issues = command === 'check'
    ? check(load(files[0]), options)
    : diff(load(files[0]), load(files[1]), options);
  if (values.json) {
    console.log(JSON.stringify({ command, ignored: values.ignore, issues }, null, 2));
  } else {
    for (const issue of issues) console.log(render(issue));
    console.log(issues.length + (issues.length === 1 ? ' finding' : ' findings'));
  }
  process.exitCode = issues.length ? 1 : 0;
}

try {
  run();
} catch (error) {
  console.error('edgecase-json: ' + error.message);
  process.exitCode = 2;
}

# edgecase-json

[简体中文](README.zh-CN.md) · Node.js 20+ · No dependencies · MIT

**Catch two IDs turning into one.** Check what a JavaScript JSON round trip changes, or compare the actual outputs of two implementations before shipping a migration.

~~~js
JSON.parse('9007199254740992') === JSON.parse('9007199254740993')  // true
~~~

A test that parses both files before comparing them can pass even when the order ID changed. Give this tool the **original JSON text** so it can point to both records.

## Try it in 30 seconds

~~~sh
git clone https://github.com/longint2/edgecase-json.git
cd edgecase-json
node src/cli.js check examples/orders.json
~~~

~~~text
rounded "/1/id"  9007199254740993 -> 9007199254740992
collision "/1/id" and "/0/id"  9007199254740993 and 9007199254740992 both become 9007199254740992
2 findings
~~~

Exit 1 is expected here. If you control the producer, send opaque IDs as strings from the start. Quoting an already rounded ID cannot recover it.

~~~sh
node src/cli.js check examples/safe.json
# 0 findings
~~~

## Compare exports when row order changes

The second export reverses two orders with adjacent IDs above the JavaScript safe integer limit. Only one quantity changed. Match by the original ID to see both locations.

~~~sh
node src/cli.js diff examples/orders.json examples/reordered.json --key id
# number "/1/qty" -> "/0/qty"  2 -> 3
# 1 finding
~~~

Use `--key FIELD` once on a top-level array of objects or with `--jsonl`. The field name is literal. Keys must be unique nonblank strings or numbers. Numeric keys are matched exactly, so `1` and `1.0` refer to the same record while `"1"` and `1` are distinct. A changed ID gives a removal and an addition. Missing or duplicate keys stop the comparison with exit 2. Nested arrays remain positional.

In `--json` output, `path` locates the original value for changes and removals, or the new value for additions. A moved, changed value also has `actualPath` in the new file. The JavaScript equivalent is `diff(before, after, { key: 'id' })`.

## Skip volatile fields in migration tests

A new batch run changes every run number. After matching orders by ID and excluding that metadata, one amount still differs.

~~~sh
node src/cli.js diff examples/jobs-before.jsonl examples/jobs-after.jsonl --jsonl --key id --ignore '/*/meta/run'
# number "/1/amount" -> "/0/amount"  25.00 -> 25.01
# 1 finding
~~~

Repeat `--ignore` to exclude more object fields. Use [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html) escaping (`~1` for slash, `~0` for tilde). In an array, `*` is an extension meaning every element. In an object, `*` names a literal field. Quote paths to prevent shell expansion. For plain JSON objects use paths like `/metadata/time`. With `--key`, start at `/*/` so both files use the same rule after reordering.

- The rule omits that field and its subtree, including additions or removals. Its parent object and array positions still matter.
- The root, array elements and matching key are protected. Invalid pointers and rules that match no remaining field on either side exit with code 2. Do not repeat or overlap rules. Both inputs still undergo validation.
- `--json` includes `ignored` when rules are present. The JavaScript equivalent is `diff(a, b, { jsonl: true, key: 'id', ignore: ['/*/meta/run'] })`. The precision scan (`check`) always inspects the whole input.

## Check a payload or verify a migration

| Command | Question |
| --- | --- |
| `node src/cli.js check response.json` | Which numbers change after JavaScript parses and re-serializes this payload? |
| `node src/cli.js diff expected.json actual.json` | Did field values, types, keys or array positions change? |
| `node src/cli.js diff --jsonl examples/before.jsonl examples/after.jsonl` | Which recorded outputs changed between implementations? |
| `node src/cli.js diff --strict-numbers a.json b.json` | Did number spelling change, including 3.0 becoming 3? |

Both commands accept `-` for one input on stdin, `--json` for a machine-readable report, and `--jsonl` for one JSON value per line. No package installation or network access is needed after cloning.

~~~sh
printf '%s\n' '{"id":9007199254740993}' | node src/cli.js check - --json
~~~

~~~json
{
  "command": "check",
  "issues": [
    {
      "code": "rounded",
      "path": "/id",
      "before": "9007199254740993",
      "after": "9007199254740992"
    }
  ]
}
~~~

**CI exit codes** — 0 clean, 1 findings, 2 invalid input or usage. Errors go to stderr. Reports include numeric tokens and field paths. Review those before sharing logs.

## How comparisons work

- `check` reports rounding, overflow to null, underflow to zero, loss of negative zero, and collisions between distinct numeric inputs with the same serialized output. Each collision references the first witness anywhere in the file, even across fields or JSONL records. Decide whether those fields share an ID space.
- `diff` compares exact decimal values without a floating-point tolerance. It ignores object key order and treats 1, 1.0 and 1e0 as equivalent by default. Negative zero stays distinct. String differences are reported without echoing the contents.
- Paths are JSON Pointers. The root is `""`. JSONL is an ordered array of records, so `/1/id` is the second record's ID. By default, order matters. Use `--key` to align records explicitly.
- The parser validates JSON, then preserves the original numeric tokens in a second pass. Decimal coefficients and base-10 exponents are compared directly. A stable round trip such as 0.1 is clean even if its binary representation is approximate.
- Inputs must be UTF-8 JSON without a BOM, duplicate object keys or blank JSONL records. Inputs are read into memory. Maximum nesting depth is 256 and each number is limited to 10,000 characters. Use small regression fixtures. Already lost digits cannot be inferred.

## Use from JavaScript

~~~js
import { check, diff } from './src/index.js';

check('{"tiny":1e-999}');                   // underflow
diff('{"id":3.0}', '{"id":3}');             // []
diff('3.0', '3', { strictNumbers: true });  // spelling
~~~

## Tests and contributions

Run `npm test` with Node alone. Optionally run `python3 scripts/verify.py` to cross-check 5,000 deterministic cases against Python Decimal.

The regression tests draw on reported migration failures involving [large integer recording](https://github.com/erkamyaman/rust-anything/issues/1666), [case deduplication](https://github.com/erkamyaman/rust-anything/issues/2039) and [off-by-one classification](https://github.com/erkamyaman/rust-anything/issues/2040). These are historical examples. This project does not test the current upstream releases.

Found a missed change? Send a minimal, synthetic input, the observed result and the expected result. Please remove customer data. For general JSON parser conformance, see [JSONTestSuite](https://github.com/nst/JSONTestSuite).

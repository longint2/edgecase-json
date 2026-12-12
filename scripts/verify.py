"""Optional independent check against Python Decimal. Run at the repo root."""

import json
import random
import subprocess
from decimal import Decimal

rng = random.Random(883)


def sample():
    sign = rng.choice(["", "-"])
    places = rng.randrange(26)
    digits = str(rng.randrange(10 ** rng.randrange(1, 33)))
    if places:
        digits += "." + str(rng.randrange(10**places)).zfill(places)
    return sign + digits + rng.choice(["", "e" + str(rng.randrange(-380, 380))])


runner = """
import fs from 'node:fs';
import { check, diff } from './src/index.js';
const values = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(values.map(raw => {
  const output = JSON.stringify(JSON.parse(raw));
  return [output, check(raw).length, diff(raw, output).length,
          diff(raw, raw.replace('e', 'E')).length];
})));
"""


def verify():
    values = ["-0", "0", "9007199254740993", "1e1000", "-1e-888"]
    values.extend(sample() for _ in range(4995))
    result = subprocess.run(
        ["node", "--input-type=module", "-e", runner],
        input=json.dumps(values), capture_output=True, text=True, check=True,
    )
    rows = json.loads(result.stdout)
    if len(rows) != len(values):
        raise AssertionError("Incomplete result")
    for raw, (output, check, diff, spelling) in zip(values, rows):
        before = Decimal(raw)
        changed = (
            output == "null"
            or before != Decimal(output)
            or before.is_signed() != Decimal(output).is_signed()
        )
        if check != changed or diff != changed or spelling:
            raise AssertionError((raw, output, check, diff, spelling))
    print(len(values), "comparisons passed")


if __name__ == "__main__":
    verify()

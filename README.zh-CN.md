# edgecase-json

[English](README.md) · Node.js 20+ · 零依赖 · MIT

**检测两个不同的订单 ID 何时会变成同一个数字。** 你可以检查 JavaScript 读写 JSON 时的精度损失，也可以对比代码迁移前后两份真实输出。

~~~js
JSON.parse('9007199254740992') === JSON.parse('9007199254740993')  // true
~~~

如果先解析两份文件再比较，测试可能通过，订单 ID 却已经变了。请将原始 JSON 文本直接交给工具。

## 快速体验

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

第二条订单的 ID 被舍入，结果和第一条相同。此时退出码为 1。如果能修改数据源，建议从源头将这类标识符作为字符串输出。数字精度丢失后再加引号无法恢复原值。

~~~sh
node src/cli.js check examples/safe.json
# 0 findings
~~~

## 记录乱序时按 ID 对齐

新版示例交换了两笔订单的位置，只有一笔的数量从 2 变成 3。两个 ID 相差 1，均超出 JavaScript 安全整数范围，工具仍能按原始数字区分它们。

~~~sh
node src/cli.js diff examples/orders.json examples/reordered.json --key id
# number "/1/qty" -> "/0/qty"  2 -> 3
# 1 finding
~~~

`--key` 接受一个顶层字段名，适用于对象数组和 JSONL。键须为唯一的非空白字符串或数值。数字按精确值匹配，1 与 1.0 视为同一个键，字符串 "1" 则是另一个键。键变化会显示删除和新增。键缺失或重复时退出码为 2。嵌套数组仍按位置比较。

使用 `--json` 时，修改和删除的 `path` 指向旧文件，新增的 `path` 指向新文件。记录换位后，修改项还会用 `actualPath` 标出新位置。JavaScript 接口为 `diff(before, after, { key: 'id' })`。

## 忽略批次号和时间戳

下面两份 JSONL 里的订单既换了位置，也更新了批次号。按 ID 对齐并忽略批次号后，只剩一处金额差异。

~~~sh
node src/cli.js diff examples/jobs-before.jsonl examples/jobs-after.jsonl --jsonl --key id --ignore '/*/meta/run'
# number "/1/amount" -> "/0/amount"  25.00 -> 25.01
# 1 finding
~~~

每个 `--ignore` 排除一个对象字段及其子树，支持重复传入不同规则。路径采用 [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html) 转义，斜杠写成 `~1`，波浪号写成 `~0`。数组中的 `*` 表示遍历各元素，对象中的 `*` 表示字面字段名。请给路径加引号。普通对象可用 `/metadata/time`，使用 `--key` 时路径必须以 `/*/` 开头。

不能排除根节点、数组元素本身或匹配键。父对象增删和数组长度变化仍会报告。规则有误或在两侧剩余字段中都没有匹配时退出码为 2，请避免重复或重叠的规则。两个文件仍会完整校验。指定规则后，`--json` 会列出 `ignored` 数组。JavaScript 示例为 `diff(a, b, { jsonl: true, key: 'id', ignore: ['/*/meta/run'] })`。精度检查 `check` 始终扫描全部输入。

## 对比迁移结果

~~~sh
node src/cli.js diff --jsonl examples/before.jsonl examples/after.jsonl
node src/cli.js diff --jsonl --strict-numbers examples/before.jsonl examples/after.jsonl
~~~

第一条命令报告两个 ID 变化。第二条会额外报告 3.0 变成 3、0.000001 变成 1e-6。

- `check` 模拟 JavaScript 解析与重新序列化，检测舍入、溢出、下溢、负零丢失和数值碰撞。碰撞在整个文件内检查，跨字段也会报告，是否属于同一业务范围需自行判断。
- `diff` 按十进制精确比较数值，区分正负零，同时检查字段增删、类型、字符串和数组位置。忽略对象键顺序。添加 `--strict-numbers` 可检查数字写法。
- 两个命令都支持用一个 `-` 读取标准输入。添加 `--json` 输出机器可读报告。退出码 0 表示通过，1 表示存在差异，2 表示输入或用法错误。
- 路径采用 JSON Pointer。根路径是空字符串。使用 `--jsonl` 时默认按行顺序对齐，`/1/id` 代表第二条记录的 id。
- 所有处理均在本机完成。报告会包含字段路径和原始数字，请在分享日志前检查。输入需为无 BOM 的 UTF-8，不允许重复键和空白记录。文件一次性读入内存，最多嵌套 256 层，每个数字最多 10,000 个字符。

运行 `npm test` 执行测试。可用 `python3 scripts/verify.py` 对照 Python Decimal 验证 5,000 个样本。欢迎用脱敏的最小示例报告遗漏的差异。

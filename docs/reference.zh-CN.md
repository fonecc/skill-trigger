# skill-trigger 使用手册

[快速开始](../README.zh-CN.md) · [English](reference.md) · [发布验收](release.md)

运行 `npx @fonecc/skill-trigger --help` 查看所用版本的选项。使用仓库源码时运行 `node bin/skill-trigger.mjs --help`。相对文件路径从扫描目录开始解析。

## 规则与评分

**先确认哪些 Skill 参与了路由。** 即使没有评测用例，`Routing eligible: X/Y` 也会显示可参与路由的数量和发现的文件总数。JSON 对应 `discovery.eligible`、`discovery.discovered` 和 `discovery.blocked`。同一文件按 `duplicate-name`、`name-format`、`frontmatter-valid` 的优先顺序只统计一次阻断原因，完整错误仍在 `skills[].errors` 中。同名声明会全部被排除，独立发行的目录建议分别扫描。描述超长等其他规范错误不会直接阻止参与路由。

| 规则 | 检查内容 |
| --- | --- |
| `frontmatter-valid` | 前置元数据合法，`name` 和 `description` 非空。值含英文冒号加空格 `: ` 时需加引号。 |
| `name-format` | 与父目录同名，1–64 个小写英文字母或数字，词间可用单个连字符。不符合时会被排除出模拟路由，实际客户端的命名要求可能不同。 |
| `description-length` | 1–1,024 个字符，1–59 个字符时警告。 |
| `description-trigger-clarity` | 任务或触发条件不清晰时警告。直接说明操作和对象的描述也能表达任务，例如 “Create or update a Codex skill”。 |
| `description-negative-boundary` | 汇总未检测到显式排除措辞的 Skill，不阻断严格模式。 |
| `broken-relative-links` | 相对链接和图片的目标必须存在。忽略 HTML 注释中的链接。 |
| `body-length` | 正文达到 500 行时提示拆分。 |
| `duplicate-name` | Skill 名称不得重复。 |

**目录软链接。** 目录入口可以指向扫描范围外的 Skill。发现阶段只读取目标目录直属的普通 `SKILL.md` 文件，不递归搜索目标下的其他 Skill，也不跟随 Skill 内部的软链接。每次扫描按真实路径去重，优先保留直接文件，其次选与声明名称一致的链接。报告显示入口路径，Markdown 相对链接按实际安装目录解析。无法解析的目录入口会在 stderr 中提示，并使 `--strict` 检查失败。

前置元数据解析器支持 YAML 的一部分语法，包括嵌套映射、分行列表（包括映射项）、单行标量列表、引号字符串、缩进换行的普通文本和 `|`/`>` 块。`name` 和 `description` 须为字符串。纯数字名称需写成 `name: "123"`，字面文本 `"null"`、`"true"` 等也需加引号。描述以 `- ` 开头或含 `: ` 时可使用引号或块文本。

顶层 `metadata` 也支持 `metadata: { "tags": "video, launch" }` 这样的扁平映射。键值对可以分行缩进，末项允许尾逗号。嵌套值建议使用缩进式映射。旧版报告中以字符串保留的紧凑 JSON（如 `metadata: {"tags":"video"}`）仍以字符串输出。

| Token 等级 | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| 常驻的名称和描述 | ≤120 | ≤200 | ≤300 | >300 |
| 触发后加载的正文 | ≤2,500 | ≤4,500 | ≤7,000 | >7,000 |

两项取较低等级，结果见 `skills[].grade`。工具单独统计 `references/` 里的文本。估算依据字符数和词数，实际模型的 Token 数可能不同。

## 用例和路由

`init` 为每个 Skill 生成两条正样本和两条负样本，写入 `skills/evals/trigger-cases.json`。请把模板换成真实请求后再解读成绩。多个 Skill 共存时，负样本使用带编号的占位符，请填入整个目录都不应处理的请求。一个 Skill 排除的任务可能恰好由另一个 Skill 处理。只有 `init --force` 会覆盖已有用例。

每条请求只能选中一个 Skill，也可以一个都不选。文件支持 JSON 数组或 `{"cases": [...]}` 包装格式。`null` 和 `"NONE"` 均表示不应触发任何 Skill。

```json
[
  { "prompt": "Check the error handling in this patch.", "expectedSkill": "code-review" },
  { "prompt": "How do I run the tests locally?", "expectedSkill": null }
]
```

使用 `expectedSkills` 数组时，`[]` 表示不触发，`["code-review"]` 表示触发指定的一个 Skill。`shouldActivate` 只针对 `skill` 字段指定的对象，设为 `false` 时仍可要求触发另一个 Skill。无论使用 `expectedSkill` 还是 `expectedSkills`，同时提供的 `shouldActivate` 或旧版 `shouldTrigger` 都必须与预期一致。冲突时在路由前退出，退出码为 2。

已有 [Agent Skills 格式的触发用例](https://agentskills.io/skill-creation/optimizing-descriptions)（如 `[{"query":"Review this patch for missing tests.","should_trigger":true}]`）时，可直接运行 `npx @fonecc/skill-trigger ./skills/code-review --eval eval_queries.json`。用例路径相对于扫描目录。该格式要求目录内仅有一个 `SKILL.md`，此时 `false` 对应 `NONE`。联合测试多个 Skill 时，请用 `prompt` 和 `expectedSkill` 明确指定预期结果。

使用默认的 `--mode local` 或可选的 `--mode llm`。两种模式都只评测每条请求的单次选择。要确认实际调用，请检查客户端记录。

- **本地路由**用 BM25 对名称和描述打分，支持中英混排。降低零散匹配的权重，忽略明确标为范围外的任务。`Not for ...`、`Do not trigger for ...` 或“不适用于”等显式排除项会扣分，完整命中一项则否决候选。`Do not trigger when ...`、`Skip if ...` 或“当……时不要触发”等条件句不参与正向匹配，也不会按关键词否决。本地路由不判断条件是否成立。`--threshold` 设置最低匹配分。描述的 Jaccard 相似度超过 0.45 即告警，无需评测用例。
- 使用**模型路由**时，设置 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY` 或 `GEMINI_API_KEY`，也可使用 `--mode llm --provider cli --cmd "claude -p"`。只向路由器提供名称、描述和当前查询。`--model` 指定模型，`OPENAI_BASE_URL` 接入兼容服务。

## 理解结果

准确率统计全部判断中正确的比例，包含正确放弃。精确率统计所有选中结果中选对的比例。召回率统计所有正样本中选对的比例。整体误触发率（FPR）统计所有负样本中触发了 Skill 的比例。期望 A 却选中 B 只算一条失败，同时产生一次误选和一次漏选。改为返回 `NONE` 仍算失败。

单个 Skill 的 FPR 分母还包括期望其他 Skill 的请求。先看样本量。精确率、召回率、F1 或 FPR 的分母为零时，终端和 Markdown 报告用 `—` 表示该项无法计算，JSON 仍保留数值 0。只有全部用例通过时，徽章才显示 100%。没有用例时跳过路由评测。

`--explain` 新增 `evaluation.positiveAudit`，单列重复正样本、原文相同但标签冲突的请求，以及路由识别出的显式命令。剩余样本仍可能包含模板或改写，原始指标保留所有用例。失败正样本的 `explanation.expectedStatus` 会区分目标不可用、因命令跳过、没有匹配、被排除、未达阈值、排名落后和主动放弃。详见[独立正样本与跨版本对比](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/positives.md)。

## 解释本地评测失败

```sh
npx @fonecc/skill-trigger ./skills --explain
```

每条用例评测一个**主要 Skill** 或 `NONE`，不模拟完整的多步执行。对于跨格式任务，先确定希望哪个 Skill 主导。`--explain` 展示排名前两位的候选，以及期望 Skill 的排名和得分，即使它排在更后面或未匹配。先看命中词、名称和短语奖励、覆盖率折扣、排除惩罚及阈值，再决定是否修改描述。它解释的是本地模拟结果，不是客户端内部的路由决策。

失败分为 `FALSE_TRIGGER`（预期不触发）、`WRONG_SKILL`（选错 Skill），以及未选中任何 Skill 时的 `NO_MATCH`（无匹配）、`BELOW_THRESHOLD`（低于阈值）、`EXCLUDED`（被排除条件抑制）或 `ABSTAINED`（依据不足、候选竞争或多个交付物无法区分主次）。用户明确拒绝第一名时，即使排在第二的期望目标达到阈值，也可能出现 `ABSTAINED`。简版终端与 `--explain` 使用同一套依据给出建议。JSON 详情在 `evaluation.collisions[].explanation` 中，`penalty` 表示实际扣分比例，期望目标未入榜或为 `NONE` 时 `expectedRank` 为 null。写回 README 的卡片不含解释。该选项仅用于本地检查，不支持 `init` 或 `--mode llm`。

若期望 Skill 已发现但不能参与路由，`evaluation.collisions[].blockedBy` 会给出阻断原因，即使实际选中了其他 Skill。该用例仍计为失败。标签指向未发现的名称则属于用例配置错误。`--explain` 保留原有失败代码，并在 `explanation.signals` 中补充可同时出现的诊断提示。

- `NOT_IN_CATALOG` 表示目标未进入候选目录。同名冲突还会显示 `DUPLICATE_NAME`。先解决阻断问题，再修改触发描述。
- `LANGUAGE_MISMATCH` 表示目标未匹配，且请求和正向描述一方只使用汉字、另一方只使用拉丁字母。仅提示书写系统差异，不做语言判定或自动翻译。
- `AMBIGUOUS_MATCH` 表示前两名得分均为正且都达到阈值，分差不超过第一名得分的 5%。若同分且无法区分，返回 `NONE`，报告仍按名称稳定排序。仅凭分差小不会放弃选择。
- `WEAK_EVIDENCE` 表示路由因依据不足而放弃。若未受排除惩罚的第二名匹配了更多不同的词，且第一名只匹配一个词，或小幅领先却缺少对手具备的名称线索，就会出现此标记。显式命令和已确定的 SDK 偏好优先。
  - `common terms` 表示第一名只匹配到许多 Skill 共用的词。按普通任务覆盖率复核时，第一名低于阈值，第二名匹配的不同词更多且仍达标。路由保留原始分数并返回 `NONE`。详见[排名误选分析与验证](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/ranking.md)。
  - 即使没有第二名，也可能因 `sparse partial name` 放弃。名称至少有 4 个不同的有效词，只命中其中 1 个非首词，匹配的任务词不超过 10%，没有匹配短语，按普通覆盖率计分又低于阈值时，报告会列出匹配词数。详见[放弃规则与评测](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/evidence.md)。
  - `stem collision` 表示词形归一化后把代词、助动词等误当成名称线索。`generic wording` 表示只匹配到通用问法或缩写片段。`cloud pricing` 表示云服务商冲突，或仅凭日常价格词无法确认云服务需求。这些情况下保留原分数并返回 `NONE`。详见[英文措辞检查与盲测](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/wording.md)。
  - `quantity only` 表示只凭数量问法无法判定专业领域。`merchant payment` 表示缺少明确的商户付款或收款方核验意图。`payment compliance` 表示仅凭银行卡、支付等词无法判定合规需求。详见[领域判断与盲测](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/domain.md)。
- `NAME_ONLY_MATCH` 表示请求并未显式调用 Skill，但完整命中规范化后的名称，且没有匹配到名称以外的任务词。
- `TASK_MISMATCH` 表示期望的 Skill 匹配到了背景词。翻译、术语、产品背景、写诗、图标或标志编辑、替换等请求可能让覆盖率降为零。对数据库专项 Skill，路由还会检查操作是否冲突，例如批量插入请求命中了只读查询工具。转换方向明确时，路由还会排除反向转换或只匹配输入材料的候选。若唯一命中的产品名在句中用作动词，路由可直接放弃，不再尝试第二名。先查看 `unmatchedTask`，确认确实支持该任务后再修改描述。
- `LANGUAGE_VARIANT` 表示编程语言改变了同一组件内的候选顺序。例如，明确要求 C# 时，`vault-dotnet` 可优先于 `vault-java`。
- `SDK_FAMILY` 表示在同一提供方的 SDK 之间调整了排序。例如，用户点名 Azure Event Hubs 时，可据此与 Event Grid 区分。若名称只多一段命名空间，两份描述都写明相同的短产品名，且符合条件的替代项唯一，也可调整排序。
- `SDK_LANGUAGE_UNCLEAR` 表示同一 SDK 的多个版本竞争，路由无法从请求中确定唯一语言。检查请求是否需要补充语言，或评测是否允许多种实现。
- `SDK_LANGUAGE_CONFLICT` 表示第一名 SDK 的名称和描述都指向另一种语言。用户明确指定语言且没有合格版本时，路由会放弃选择。若语言仅从代码线索推断，还须有同系列版本匹配相应语言但未达到阈值。
- `EXPLICITLY_DECLINED` 表示用户明确排除了排名第一的 Skill 或其 SDK 语言。本地路由返回 `NONE`，不会把请求交给第二名。
- `MISSING_CORRECTION` 表示 Skill 要求用户已纠正错误，并排除首次实现任务。若它原本排第一，替代候选需与它共享请求中出现的名称词，否则路由返回 `NONE`。

### 规则的适用范围

对于“先读 PDF，再做 PowerPoint 演示文稿”，本地路由会检查候选能否制作最终文件。对于“从 PDF 中提取表格到 CSV”，主要任务仍是提取。明确要求多个同等重要的交付物时，建议拆分用例或标注 `NONE`。部分中英文指令可以把 PowerPoint 等产品名对应到文件格式，JSON 中用 `outputFormat` 单独显示推断出的格式。输入材料的排除条件仍然有效。长任务可以单独写一句“输出文件保存为 results.pdf”。仅提到表格、列或附件时，仍可能误选。详见[交付物评测](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/delivery.md)和[长文本评测](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/briefs.md)。

使用 `/名称`（可带参数）或单独输入 `Use 名称`、`Run 名称`、`Invoke 名称` 时，若名称与可用 Skill 完全匹配，本地路由只给这个 Skill 评分。排除条件只检查参数。触发否决或得分低于阈值时返回 `NONE`。

对于“先别写 test plan，帮我 review 这个 patch”，本地路由只给审查请求打分。被拒绝的任务不会触发 Skill，也不会命中审查 Skill 的排除条件。对于“把标题「Release notes」改成大写”，标题是待处理的文本。这些规则覆盖常见中英文指令，间接否定和复杂条件仍可能有歧义。

当没有候选达到阈值时，若数据库操作的含义明确且只有一个候选的描述支持该操作，路由会按匹配到一个短语重新评分，例如按 ID 关联两个集合。涉及这类匹配的失败用例会在解释中显示 `databasePhrase`。特定 API 组合（如 `ShareFileClient` 和 `upload_file`）只能在排名第一的 SDK 系列内区分语言。

两类 SDK 偏好均要求语言线索明确，候选后缀为 `-py`、`-ts`、`-java`、`-dotnet` 或 `-rust`，至少匹配两个词、得分为正且达到阈值，并且没有排除惩罚。`azure.eventhub.aio` 和 `pytest` 可作为 Python 线索。语言线索冲突或只有 `async/await` 时保留原排序。调整排序后词法得分不变，`topGap` 为 null。开启解释不影响路由结果。[查看回归测试结果](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/scale.md)。

## 跨版本对比本地路由

```bash
# 切换版本前，在仓库根目录保存报告
node bin/skill-trigger.mjs ./skills --format json > before.json
# 切换版本后，保持 Skill 和用例不变
node bin/skill-trigger.mjs ./skills --baseline ../before.json --explain --strict
```

`--baseline` 的相对路径以扫描目录为准。两次本地评测的阈值、可用 Skill 名称与描述、用例 ID、请求原文和期望目标必须一致。使用固定 ID 时可以调整用例顺序。基准不兼容时退出码为 2。JSON 报告包含请求原文、文件路径和 Skill 内容，请妥善保管。

`comparison.changes` 逐条列出选择变化。配合 `--strict`，只要原本通过的用例变成失败，或漏选变成误选，退出码就为 1，即使总分提高也一样。误选变成漏选依然算失败。

修改描述时，用同一批请求重新评测，并排查看两份报告。描述变化会改变候选目录，无法使用 `--baseline` 直接比较。

## 报告与持续集成

使用 `--format json` 供 CI 读取，`--format markdown --badge` 生成报告，`NO_COLOR=1` 关闭颜色。写回 README 的内容不含查询原文和诊断详情。

```sh
npx @fonecc/skill-trigger ./skills --format markdown --badge
npx @fonecc/skill-trigger ./skills --update-readme README.md
```

**分享成绩。** 将以下锚点放入 README。最后一条命令只更新锚点之间的内容。工具优先查找 `skills/README.md`，再查找项目根目录的 README。没有锚点时只输出可粘贴的片段。

```html
<!-- skill-trigger:start -->
<!-- skill-trigger:end -->
```

检查通过时退出码为 `0`，规范错误为 `1`，用法、配置或运行时错误为 `2`。启用 `--strict` 后，出现警告（排除措辞提示除外）、未发现 Skill 或准确率低于 `--min-accuracy`（默认 85%）时也返回 `1`。没有用例时不检查准确率。

在已检出代码、可使用 Node.js 的拉取请求任务中加入以下步骤。需要重复验证时请固定工具版本。

```yaml
- name: Check skill triggers
  env: { npm_config_yes: "true" }
  run: npx @fonecc/skill-trigger ./skills --strict
```

## 可选的 Claude Code 插件

在仓库根目录运行 `claude --plugin-dir "$PWD"`。需要支持函数钩子的 Claude Code（已在 2.1.330 验证），以及 PATH 中的 Node.js 20+。Claude Code 的 `Edit` 或 `Write` 成功修改 `SKILL.md` 后，插件会启动本地 Node.js 进程，检查该文件及其相对链接是否存在。有问题时只提示首个错误和问题总数，没有错误时优先显示首个警告。正常编辑保持静默。不安装依赖、不调用模型、不阻断编辑，也不监听 shell 或外部编辑器的改动。跨 Skill 检查、Token 预算和路由评测仍使用 CLI。

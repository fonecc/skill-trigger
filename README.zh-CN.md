# skill-trigger — 检查 SKILL.md 规范、估算 Token 预算与排查触发冲突

[![CI](https://img.shields.io/github/actions/workflow/status/fonecc/skill-trigger/ci.yml?branch=main&label=CI)](https://github.com/fonecc/skill-trigger/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@fonecc/skill-trigger)](https://www.npmjs.com/package/@fonecc/skill-trigger)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/fonecc/skill-trigger/blob/main/LICENSE)

[English](https://github.com/fonecc/skill-trigger/blob/main/README.md) · [使用手册](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.zh-CN.md) · [评测记录](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/README.md) · [v0.3.0 发布说明](https://github.com/fonecc/skill-trigger/blob/main/docs/v0.3.0.md)

检查 `SKILL.md` 文件，估算上下文开销，找出容易互相抢占请求的描述。适用于 Claude Code、Cursor、Codex 与 Antigravity 的 `SKILL.md` 目录。用自己的真实请求做测试，可以看到本地模拟器选中了哪个 Skill，以及用例为什么失败。

**Node.js 20+ · 零运行时依赖 · 安装后默认离线运行**

![npx @fonecc/skill-trigger ./skills --explain 终端输出截图](./assets/skill-trigger-explain.png)

## 检查目录

```sh
npx @fonecc/skill-trigger ./skills
```

先看 `Routing eligible`。元数据无效、名称不合法或重名的 Skill 可能被排除。没有评测用例时，仍会检查文件、估算 Token 并提示描述重叠。预算等级只衡量开销。

经常使用可以先运行 `npm install -g @fonecc/skill-trigger`，之后直接执行 `skill-trigger ./skills`。

## 测试哪些请求应该触发，哪些应该放弃

首次运行 `npx @fonecc/skill-trigger init ./skills`，把 `skills/evals/trigger-cases.json` 里的模板换成真实请求。只有 `init --force` 会覆盖已有用例。

每条请求指定一个主要 Skill。请把示例中的 `code-review` 换成目录里的实际名称。预期不触发任何 Skill 时填 `null`。

```json
[
  { "prompt": "Check the error handling in this patch.", "expectedSkill": "code-review" },
  { "prompt": "How do I run the tests locally?", "expectedSkill": null }
]
```

```sh
npx @fonecc/skill-trigger ./skills --explain
npx @fonecc/skill-trigger ./skills --format json > report.json
```

| 结果 | 建议检查 |
| --- | --- |
| `FALSE_TRIGGER` | 负样本触发了 Skill。检查描述是否包含许多无关任务也会用到的措辞。 |
| `WRONG_SKILL` | 对比胜出和期望的 Skill，核对实际操作、输入材料和最终交付物。 |
| `ABSTAINED` | 证据不足或无法区分候选。正样本被放弃仍算失败。 |

**本地结果是模拟值。** 路由依据名称和描述打分，可能误判否定语义、任务意图和多步骤请求。验证实际触发时，请在目标客户端重放请求并查看工具调用记录。可选的 `--mode llm` 会将请求、名称和描述交给选定的服务或命令。JSON 报告含请求原文、路径和 Skill 内容，请妥善保存。

## 用于持续集成

`npx @fonecc/skill-trigger ./skills --strict` 还会在出现非建议性警告、未发现 Skill 或准确率低于默认的 85% 时失败。没有用例时跳过准确率检查。要发现被总分掩盖的退步，可以[用相同输入逐题对比版本](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.zh-CN.md#跨版本对比本地路由)。

## Claude Code 插件 Hook

在仓库目录运行 `claude --plugin-dir "$PWD"` 挂载本地 Hook，Claude Code 每次 `Edit` 或 `Write` 修改 `SKILL.md` 后会自动执行单文件检查。文件正常时保持静默，全程本地运行，不阻塞编辑也不调用大模型。详情见[命令与插件手册](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.zh-CN.md)。

<details>
<summary>复现示例报告 · 3 个 Skill，12 条示例请求</summary>

在仓库根目录运行 `node bin/skill-trigger.mjs test/fixtures/skills --format markdown --badge`。以下成绩仅适用于随仓库提供的示例。

[![skill-trigger](https://img.shields.io/badge/skill--trigger-Local%20routing%3A%20100%25-0969da)](https://github.com/fonecc/skill-trigger) · [示例 Skill](https://github.com/fonecc/skill-trigger/tree/main/test/fixtures/skills) · [12 条评测用例](https://github.com/fonecc/skill-trigger/blob/main/test/fixtures/skills/evals/trigger-cases.json)

Routing eligible: 3/3

**Local routing** · Accuracy: 12/12 (100.0%) · Precision: 100.0% · Recall: 100.0% · F1: 100.0% · FPR: 0.0%

| Skill | Lint | Est. Always-On | Est. Body | Budget Grade | Recall | FPR |
| --- | --- | ---: | ---: | :---: | ---: | ---: |
| code-review | pass | 42 | 56 | A | 100.0% | 0.0% |
| release-notes | pass | 39 | 53 | A | 100.0% | 0.0% |
| test-plan | pass | 43 | 53 | A | 100.0% | 0.0% |

<sub>Benchmarked with [skill-trigger](https://github.com/fonecc/skill-trigger) · Mode: local · 12 cases</sub>

</details>

[命令与插件手册](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.zh-CN.md) · [发布验收](https://github.com/fonecc/skill-trigger/blob/main/docs/release.md) · [MIT](https://github.com/fonecc/skill-trigger/blob/main/LICENSE)

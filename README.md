# skill-trigger — Lint SKILL.md, audit token budgets & catch trigger collisions

[![CI](https://img.shields.io/github/actions/workflow/status/fonecc/skill-trigger/ci.yml?branch=main&label=CI)](https://github.com/fonecc/skill-trigger/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@fonecc/skill-trigger)](https://www.npmjs.com/package/@fonecc/skill-trigger)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/fonecc/skill-trigger/blob/main/LICENSE)

[中文](https://github.com/fonecc/skill-trigger/blob/main/README.zh-CN.md) · [Reference](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.md) · [Benchmarks](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/README.md) · [v0.3.2 Release notes](https://github.com/fonecc/skill-trigger/blob/main/docs/v0.3.2.md)

Check `SKILL.md` files, estimate context costs and find descriptions that compete for the same requests. Works with `SKILL.md` catalogs for Claude Code, Cursor, Codex, and Antigravity. Bring your own prompts to see which skill the local simulator selects and why a case failed.

**Node.js 20+ · Zero runtime dependencies · Offline by default after installation**

![Terminal output from npx @fonecc/skill-trigger ./skills --explain showing a WRONG_SKILL collision](./assets/skill-trigger-explain.png)

## Check a directory

```sh
npx @fonecc/skill-trigger ./skills
```

Check `Routing eligible` first. Invalid frontmatter, invalid names and duplicate names can remove skills from the candidate list. Without test cases you still get lint findings, token estimates and description overlap warnings. The token grade measures budget only.

For repeated use, run `npm install -g @fonecc/skill-trigger` and then `skill-trigger ./skills`.

## Test when a skill should and should not trigger

Run `npx @fonecc/skill-trigger init ./skills` once. Replace the templates in `skills/evals/trigger-cases.json` with real requests. Only `init --force` overwrites an existing case file.

Use one primary skill per request. Replace `code-review` with a name from your directory. Use `null` when no skill should run.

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

| Result | What to check |
| --- | --- |
| `FALSE_TRIGGER` | A negative request selected a skill. Look for wording shared with unrelated tasks. |
| `WRONG_SKILL` | Compare the winner with the expected skill. Check the operation, input and deliverable. |
| `ABSTAINED` | Evidence was weak or ambiguous. On a positive case this still counts as a failure. |

**Local results are simulations.** The router ranks names and descriptions and can miss intent, negation or a multi-step task. To check actual activation, repeat the prompts in your client and inspect its tool calls. Optional `--mode llm` sends prompts, names and descriptions to the chosen provider. Keep JSON reports private because they include prompts, paths and skill contents.

## Use in CI

`npx @fonecc/skill-trigger ./skills --strict` also fails on non-advisory warnings, an empty catalog or accuracy below 85% by default. With no cases, the accuracy check is skipped. Compare [versions on identical inputs](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.md#compare-local-versions) to catch regressions hidden by a higher overall score.

## Claude Code hook

Load this repo with `claude --plugin-dir "$PWD"` to lint `SKILL.md` automatically after Claude Code `Edit` or `Write` calls. Clean edits stay quiet, and the hook runs locally without blocking edits or calling a model. See [CLI and plugin guide](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.md) for details.

<details>
<summary>Reproduce the sample report · 3 skills, 12 example prompts</summary>

Run `node bin/skill-trigger.mjs test/fixtures/skills --format markdown --badge` from the checkout. These scores cover only the bundled example.

[![skill-trigger](https://img.shields.io/badge/skill--trigger-Local%20routing%3A%20100%25-0969da)](https://github.com/fonecc/skill-trigger) · [Sample skills](https://github.com/fonecc/skill-trigger/tree/main/test/fixtures/skills) · [12 test prompts](https://github.com/fonecc/skill-trigger/blob/main/test/fixtures/skills/evals/trigger-cases.json)

Routing eligible: 3/3

**Local routing** · Accuracy: 12/12 (100.0%) · Precision: 100.0% · Recall: 100.0% · F1: 100.0% · FPR: 0.0%

| Skill | Lint | Est. Always-On | Est. Body | Budget Grade | Recall | FPR |
| --- | --- | ---: | ---: | :---: | ---: | ---: |
| code-review | pass | 42 | 56 | A | 100.0% | 0.0% |
| release-notes | pass | 39 | 53 | A | 100.0% | 0.0% |
| test-plan | pass | 43 | 53 | A | 100.0% | 0.0% |

<sub>Benchmarked with [skill-trigger](https://github.com/fonecc/skill-trigger) · Mode: local · 12 cases</sub>

</details>

[CLI and plugin guide](https://github.com/fonecc/skill-trigger/blob/main/docs/reference.md) · [Release checks](https://github.com/fonecc/skill-trigger/blob/main/docs/release.md) · [MIT](https://github.com/fonecc/skill-trigger/blob/main/LICENSE)

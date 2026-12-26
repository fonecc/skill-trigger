# skill-trigger reference

[Quick start](../README.md) · [中文](reference.zh-CN.md) · [Release checks](release.md)

Use `npx @fonecc/skill-trigger --help` for the options available in your installed version. From a checkout, run `node bin/skill-trigger.mjs --help`. Relative file paths start at the directory being scanned.

## Rules and scoring

**Check the catalog first.** `Routing eligible: X/Y` counts the files that can participate in routing out of all discovered skills, even without eval cases. JSON exposes `discovery.discovered`, `discovery.eligible` and `discovery.blocked`. Each blocked file counts once, in priority order `duplicate-name`, `name-format`, `frontmatter-valid`. All its lint findings remain in `skills[].errors`. All copies of a duplicate name are excluded. Scan independent distributions separately. Other lint errors (e.g. description too long) do not automatically remove a candidate.

| Rule | Check |
| --- | --- |
| `frontmatter-valid` | Valid frontmatter with nonempty `name` and `description`. Quote values containing `: `. |
| `name-format` | Match the parent folder. Use 1–64 lowercase ASCII letters or digits with single hyphens. A violation excludes the skill from simulation. A client may use a different naming convention. |
| `description-length` | 1–1,024 characters. Warn below 60. |
| `description-trigger-clarity` | Warn if the task or trigger is unclear. A direct instruction such as “Create or update a Codex skill” can identify the task. |
| `description-negative-boundary` | Summary advisory when no explicit exclusion wording is detected. This alone does not fail strict mode. |
| `broken-relative-links` | Local links and images must resolve. Links in HTML comments are ignored. |
| `body-length` | Warn at 500 lines or more. |
| `duplicate-name` | Each skill name must be unique. |

**Linked skills.** A directory symlink in the catalog can point outside the scan root. Discovery checks the target's own regular `SKILL.md` without searching its subdirectories for more skills. It skips symlinks inside skills. A real file counts once per scan. Its direct path takes priority, then a link matching the declared name. The report shows the entry path. Relative Markdown links resolve from the installed directory. Unresolvable catalog links produce a warning on stderr and fail `--strict`.

The frontmatter parser handles a subset of YAML, including nested mappings, block lists (including mapping items), single-line lists of scalars, quoted strings, plain text folded across indented lines, and `|`/`>` blocks. `name` and `description` require strings. Quote numeric names such as `name: "123"` and literal text such as `"null"` or `"true"`. For descriptions starting with `- ` or containing `: `, quote the value or use a block.

Top-level `metadata` also accepts flat mappings such as `metadata: { "tags": "video, launch" }`. Entries can span several indented lines and the final comma is optional. Use block mappings for nested values. Compact JSON previously reported as text, such as `metadata: {"tags":"video"}`, keeps its string representation.

| Token grade | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| Name and description (always on) | ≤120 | ≤200 | ≤300 | >300 |
| Body (loaded on trigger) | ≤2,500 | ≤4,500 | ≤7,000 | >7,000 |

The lower grade determines the token budget grade in `skills[].grade`. Text under `references/` is counted separately. Estimates use character and word counts. Actual model token counts may differ.

## Cases and routers

`init` writes two positive and two negative prompts per skill to `skills/evals/trigger-cases.json`. Replace the templates with real requests before interpreting scores. For multiple skills, fill the numbered negative placeholders with tasks outside the entire catalog. A task excluded by one skill may belong to another. Only `init --force` overwrites cases.

Each prompt selects one skill or none. Use a JSON array or wrap it in `{"cases": [...]}`. `null` and `"NONE"` mean no skill should fire.

```json
[
  { "prompt": "Check the error handling in this patch.", "expectedSkill": "code-review" },
  { "prompt": "How do I run the tests locally?", "expectedSkill": null }
]
```

`expectedSkills` also accepts `[]` for no match or `["code-review"]` for a single target. `shouldActivate` refers only to the named `skill`, so `false` can still mean another skill should fire. With either target format, a supplied `shouldActivate` or legacy `shouldTrigger` must agree with the target. A conflict exits with code 2 before routing.

To reuse [Agent Skills trigger queries](https://agentskills.io/skill-creation/optimizing-descriptions) such as `[{"query":"Review this patch for missing tests.","should_trigger":true}]`, run `npx @fonecc/skill-trigger ./skills/code-review --eval eval_queries.json`. The file path is relative to the scanned directory. This format requires exactly one discovered `SKILL.md`, so `false` unambiguously means `NONE`. For a catalog, use `prompt` and `expectedSkill`.

Choose `--mode local` (default) or `--mode llm`. Both evaluate one selection per request. Neither measures the client’s actual use of a skill.

- **Local routing** uses BM25 to rank names and descriptions, including mixed English and Chinese. It discounts incidental matches and ignores work marked out of scope. Lists like `Not for ...` or `Do not trigger for ...` penalize matches. A full match vetoes a candidate. Conditions like `Do not trigger when ...` and `Skip if ...` are neither positive keywords nor keyword vetoes. The local router does not evaluate those conditions. `--threshold` sets the minimum score. Description overlap above 0.45 Jaccard warns even without cases.
- For **LLM routing**, set `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`, or use `--mode llm --provider cli --cmd "claude -p"`. Only names, descriptions and the prompt go to the router. Override with `--model` or use `OPENAI_BASE_URL` for compatible APIs.

## Understand the results

Accuracy counts exact decisions, including correct abstentions. Precision counts correct selections among all selections. Recall counts correct selections among positive cases. Overall FPR counts selections among negative requests. Selecting B when A was expected fails one case and contributes both a false positive and a false negative. Returning `NONE` on that same request still fails the case.

A skill’s FPR includes requests intended for other skills in its denominator. Check sample counts first. With a zero denominator, precision, recall, F1 and FPR display as `—` in terminal and Markdown reports. Their JSON values remain numeric zeros. A badge shows 100% only when every case passes. Without cases the CLI skips routing.

`--explain` adds `evaluation.positiveAudit`. It counts repeated positive rows, exact prompts with conflicting labels and recognized commands separately. The remaining count can still include templates or paraphrases. The original metrics keep every row. For each failed positive, `explanation.expectedStatus` shows whether the target was unavailable, skipped by a command, unmatched, excluded, below cutoff, outranked or declined. See the [independent positive tests and paired results](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/positives.md).

## Explain a failed local case

```sh
npx @fonecc/skill-trigger ./skills --explain
```

Use one **primary skill** or `NONE` per case. For a cross-format request, label the primary task explicitly. In “Read the PDF, then create a PowerPoint deck”, the deck is the deliverable. In “Extract tables from the PDF into CSV”, extraction is the operation. For coequal deliverables, split the cases or expect `NONE`. `--explain` shows the two highest-ranked candidates and the expected skill even if it ranked lower or didn't match. Check the matching words, name and phrase bonuses, coverage discount, exclusion penalty and cutoff before changing a description. The explanation applies only to the local simulation.

Failures are classified as `FALSE_TRIGGER` (expected none), `WRONG_SKILL` (another skill selected), or, if nothing was selected, `NO_MATCH`, `BELOW_THRESHOLD`, `EXCLUDED` or `ABSTAINED` (weak evidence, competing candidates or coequal outputs). An abstention can occur even when the expected runner-up qualifies, for instance if the user declined the leader. The brief terminal suggestion uses the same evidence as `--explain`. JSON puts the details in `evaluation.collisions[].explanation`. The `penalty` is the fraction deducted and `expectedRank` is null for an unranked target or `NONE`. Reports written to a README never include the explanations. The flag requires a local check. It is unavailable with `init` or `--mode llm`.

`evaluation.collisions[].blockedBy` identifies a known but ineligible target, even if another skill won. It still counts as a failed case. An unknown label is a case-file error. `--explain` keeps the failure code and can include several signals in `explanation.signals`.

- For `NOT_IN_CATALOG`, resolve eligibility before editing trigger wording. A name conflict also shows `DUPLICATE_NAME`.
- `LANGUAGE_MISMATCH` flags a target with no positive match when one side uses only Han letters and the other only Latin letters. This check looks at scripts. Local matching does not translate.
- `AMBIGUOUS_MATCH` marks two positive, qualifying scores within 5% of the leader. An unresolved exact tie returns `NONE`. Names still give the report a stable order. A small gap alone does not block a selection.
- `WEAK_EVIDENCE` marks an abstention when an unpenalized runner-up matches more distinct terms. The leader matched only one term, or it narrowly led without matching its own name while the runner-up matched part of its name. An explicit command or a resolved SDK preference takes priority.
  - `common terms` means the leader matched only words shared by many skills. With ordinary task coverage, the leader falls below cutoff and the runner-up still qualifies on more distinct words. The router keeps both scores and returns `NONE`. See the [ranking audit](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/ranking.md).
  - `sparse partial name` can also raise this signal without a runner-up. Only one non-leading term of a name with at least four distinct terms matched, at most 10% of task terms matched, and no phrase matched. Ordinary coverage would put the score below cutoff. The report shows the counts. See the [rule and evaluation](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/evidence.md).
  - `stem collision`, `generic wording` and `cloud pricing` flag a weak match on a grammatical word, a common expression or pricing terms without matching cloud context. The router keeps the scores and returns `NONE`. See the [English wording checks and blind tests](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/wording.md).
  - `quantity only`, `merchant payment` and `payment compliance` explain why a counting question, a bank inquiry or a mention of a payment card supplied too little evidence for the leading skill. See the [domain checks and trade-offs](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/domain.md).
- `NAME_ONLY_MATCH`: the complete normalized name matched without an explicit invocation, and no additional task terms matched.
- `TASK_MISMATCH` marks a match on background words. Translation, terminology, product facts, poetry, logo or icon editing, and replacement requests can reduce coverage to zero. For database specialists, the router also checks for conflicting operations, such as a bulk insert matched to a read-only query skill. An explicit conversion can also rule out the reverse operation or a skill matching only the input. If a product name supplies the only match and appears to be a verb, the router can abstain without trying the next skill. Check `unmatchedTask` before changing the description.
- `LANGUAGE_VARIANT` indicates a preference within one family. For example, C# can favor `vault-dotnet` over `vault-java`.
- `SDK_FAMILY` indicates a switch between SDK names from one provider. A request for Azure Event Hubs can distinguish it from Event Grid. A single extra namespace can also be resolved when both descriptions confirm the shorter product name and only one alternative qualifies.
- `SDK_LANGUAGE_UNCLEAR` marks competing variants when the router could not determine one language. Check whether the prompt needs a language or the evaluation accepts several implementations.
- `SDK_LANGUAGE_CONFLICT` marks an abstention when the leading SDK's name and description agree on a different language. An explicit language request with no qualified variant is sufficient. An inferred cue requires a matching sibling below the cutoff.
- `EXPLICITLY_DECLINED` means the leading skill or SDK language was explicitly ruled out. The local router returns `NONE` without promoting the runner-up.
- `MISSING_CORRECTION` marks a skill that requires a user correction and excludes initial implementation. If it would have won, the next candidate needs a shared name term from the prompt. Otherwise the router returns `NONE`.

### Where the rules apply

The local router recognizes some explicit output instructions in English and Chinese. For example, it can associate a requested PowerPoint deck with `pptx` and check whether a candidate can produce that format. Inferred terms appear as `outputFormat` in JSON, separately from the actual words. Exclusions on the source still apply. Complex briefs may mention several outputs without clearly identifying a primary one. For a long brief, give the requested file its own sentence, such as “Save the report as results.pdf.” See the [deliverable benchmark](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/delivery.md) and [long-brief results](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/briefs.md).

For a known `/name` command with optional arguments, or a standalone `Use name`, `Run name` or `Invoke name`, the local router scores only the named skill. Exclusions apply to the arguments. A veto or a score below the cutoff returns `NONE`.

For `Skip the test plan. Review this patch.` the local router scores the review request alone. The declined task cannot trigger a skill or veto the review. In `Count the words in “release notes”.` the quoted text is the input to a word count. These English and Chinese patterns cover common instructions. Indirect refusals and complex conditions can still be ambiguous.

When no skill qualifies, a database request can still match a single specialist through a supported paraphrase, such as joining two collections by ID. The explanation shows `databasePhrase` when this changes a failed case. A recognized API signature, such as `ShareFileClient` with `upload_file`, can distinguish languages only within the leading SDK family.

Both SDK preferences require a clear language cue and a candidate with a recognized suffix (`-py`, `-ts`, `-java`, `-dotnet`, `-rust`), at least two matching terms, a positive score at or above the cutoff and no exclusion penalty. Python cues include `azure.eventhub.aio` and `pytest`. Conflicting cues or `async/await` alone preserve lexical ranking. Reordering leaves scores intact and sets `topGap` to null. Explanations never change decisions. See the [regression results](https://github.com/fonecc/skill-trigger/blob/main/benchmarks/scale.md).

## Compare local versions

```bash
# From the repository root, before changing versions
node bin/skill-trigger.mjs ./skills --format json > before.json
# After changing versions, with the same skills and cases
node bin/skill-trigger.mjs ./skills --baseline ../before.json --explain --strict
```

`--baseline` resolves paths from the scanned directory. The two local reports must have the same cutoff, eligible names and descriptions, case IDs, prompts and targets. Reordering is safe with stable IDs. An incompatible baseline exits with code 2. Keep JSON reports private because they contain prompts, file paths and skill contents.

A gain in accuracy can hide a regression. `comparison.changes` shows the old and new choice for each changed case. With a baseline, `--strict` also exits with code 1 on a lost pass or a miss becoming a wrong selection. A wrong selection becoming a miss is still a failure.

When editing descriptions, run the same prompts again and compare both reports side by side. Changing a description changes the catalog and makes `--baseline` incompatible.

## Reports and CI

Use `--format json` for CI, `--format markdown --badge` for a report and `NO_COLOR=1` for plain text. README updates omit prompts and diagnostics.

```sh
npx @fonecc/skill-trigger ./skills --format markdown --badge
npx @fonecc/skill-trigger ./skills --update-readme README.md
```

**Share the result.** Put these markers in your README. The last command updates only the block between them. It checks `skills/README.md` first, then the project README. No markers? It prints a block to paste instead.

```html
<!-- skill-trigger:start -->
<!-- skill-trigger:end -->
```

The CLI exits with `0` on success, `1` for lint errors and `2` for usage, configuration or runtime errors. `--strict` also returns `1` for warnings (except the exclusion-wording advisory), no skills or accuracy below `--min-accuracy` (default 85%). No cases means no accuracy gate.

For a pull request check, run this step in a job with the repo checked out and Node.js available. Pin the package version for repeatable CI.

```yaml
- name: Check skill triggers
  env: { npm_config_yes: "true" }
  run: npx @fonecc/skill-trigger ./skills --strict
```

## Optional Claude Code plugin

From the repository checkout, run `claude --plugin-dir "$PWD"` with a Claude Code build that supports function hooks (validated on 2.1.330) and Node.js 20+ on PATH. Successful Claude Code `Edit` and `Write` calls on `SKILL.md` run the bundled single-file linter. One notification shows the first error or, if there are no errors, the first warning, along with the total count. Clean edits stay quiet. The hook starts a local Node.js process and reads the edited file and checks its relative link targets. It does not install packages, call a model, or block edits. Shell and external editor changes are not watched. For cross-skill checks, token budgets and routing use the CLI.

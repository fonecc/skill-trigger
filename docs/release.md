# Release checks

Run `npm run verify:release` from a checkout with Node.js 20+ and npm. The [CI workflow](../.github/workflows/ci.yml) runs the same command on Node 20.17.0 and 22.14.0. The checks use local fixtures and a fresh npm cache. They require no API keys, external catalogs or network access.

## What a pass means

1. The existing test suite passes, including lint, token estimates, metric accounting, routing, explanation consistency, comparison errors, README writes and the plugin helper.
2. The CLI and plugin versions agree. The npm package has no runtime dependencies. The [package check](../scripts/verify-release.mjs) inspects the actual tarball contents, installs it offline into a temporary project and runs the installed CLI.
3. All three [sample skills](../test/fixtures/skills) qualify. The installed CLI passes all nine positive and three negative examples under `--strict`.
4. The installed CLI evaluates the [60 mixed cases](../benchmarks/mixed-routing-cases.json) and [30 holdout cases](../benchmarks/mixed-routing-holdout.json) with ten skills. The check compares individual failures with the [reviewed exceptions](../test/fixtures/mixed-failures.json). It rejects a new failure, a miss becoming a wrong choice or a switch to another wrong skill. A wrong choice becoming a miss still counts as a failed positive. A gain elsewhere cannot offset a regression.

The mixed set is a regression check. The expected answers stay in the original case files. At the routing freeze it contained 61 passes, 18 missed positives, 3 wrong choices on positives and 8 false triggers on negatives. The suite includes both English and Chinese prompts. It does not estimate accuracy on user traffic.

Review any change to the fixtures or exceptions alongside the old and new decisions. Remove exceptions for confirmed fixes so those cases stay protected. Never regenerate the exception list just to make CI pass.

## Routing review

The local router grew from 179 lines in 0.2.1 to 935 at the freeze. The current release work leaves its behavior unchanged. The [ranking audit](../benchmarks/ranking.md) records the small gains from abstention, prior regressions and negative cases that remain unresolved.

| Area | Maintenance decision |
| --- | --- |
| Catalog eligibility, explicit commands, exclusion handling, scoring and metrics | Protect these documented behaviors with deterministic tests. A broken report, incorrect count or silent change in inputs can invalidate a comparison. |
| Language hints, negation, input vs. deliverable and task focus | Keep the existing checks. They interact before and after scoring. Treat indirect requests and multi-step work as limitations of single-selection simulation. |
| SDK families, database operations, cloud prices and merchant payments | Freeze these domain rules. More product names and isolated phrases increase maintenance cost and can suppress valid selections in other catalogs. |

Stop tuning when the checks pass and limitations are documented. Reopen a rule for a reproducible contract defect or a recurring cross-project problem with independent positive and negative evidence. Compare correct choices, wrong choices and abstentions separately. A higher hit rate alone is insufficient. Use actual client tool calls to assess native activation.

## Before distribution

- Compare the [v0.3.2 fixes](v0.3.2.md) with 0.3.1 on identical valid inputs. Check each selection and score as well as the JSON fields. Verify discovery changes separately on catalogs with linked skills or flow-style metadata. The [reference](reference.md) describes the input and output contracts.
- Set the intended new version in both [package.json](../package.json) and the [plugin manifest](../.claude-plugin/plugin.json). A matching pair alone does not establish that a version is unpublished.
- Run the checks on the exact revision intended for release. Review the file list from `npm pack --dry-run`. Keep local reports containing prompts and skill contents out of the package and release notes.

Verification creates and removes a temporary installation. It does not assign a version, tag a commit, publish to npm or call a live model.

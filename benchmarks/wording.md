# When common English words trigger specialist skills

At 1,767 candidates the [previous router](evidence.md) selected a skill on 1,844 of 4,399 arithmetic and retail banking prompts. The updated router selected one on 1,394. All 450 changes were abstentions. The first replay of two independent collections fell from 849 to 530 selections out of 2,000 at the same catalog size. The largest catalog still selected a skill on 861 of those 2,000 prompts.

## Three causes

The [local router](../src/router-local.mjs) checks the lexical winner after scoring. It keeps the original terms, rank, cutoff, exclusion penalties and raw score. It never substitutes a runner-up. Explicit commands, recognized task focus, SDK variants and database specialists retain their existing treatment.

| Diagnostic | Why it triggered | When the router now abstains |
| --- | --- | --- |
| `stem collision` | Removing a final “s” maps HADS to “had”. Removing the final “e” maps “theme” to “them”. A complete name can earn a bonus even if the text never named the skill. | A grammatical word matched a name term only after stemming. No literal or independently supported name term matched, and fewer than two distinct other terms support the skill. |
| `generic wording` | An adjacent pair such as “how long” earns a phrase bonus. Splitting contractions can do the same for “didn’t”. | No name term matched and all matched words are in a short list of conversation words and contraction fragments. A relevant term such as “conference” prevents this veto. |
| `cloud pricing` | The Azure description includes pricing examples that can also describe shopping. | A cost, price, pricing or billing skill names a single cloud provider in its positive description. Without matching provider evidence, a conflicting provider vetoes the choice. Generic price or question terms alone also fail without a workload cue. |

Provider recognition covers Azure and AKS, AWS and EC2, and Google Cloud and GKE. A request about VM pricing can still qualify without naming a provider. General-purpose cost calculators keep ordinary scoring. The checks are English heuristics. They can miss unfamiliar services and block legitimate terse follow-ups. They cannot infer history, read attachments or verify that a task can actually be executed.

When a positive case is declined, `--explain` reports `ABSTAINED` and `WEAK_EVIDENCE`. The top candidate carries the specific diagnostic in `ambiguity`. The decision reason explains it even without a competing candidate. A high score can coexist with `NONE`.

## Paired development results

The [GSM8K](https://github.com/openai/grade-school-math/tree/3101c7d5072418e28b9008a6636bde82a006892c) and [Banking77](https://github.com/PolyAI-LDN/task-specific-datasets/tree/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data) cases were already known. Each row shows selections before and after. We assigned `NONE` for these general questions. The source datasets do not specify Skill routing.

| Candidates | GSM8K / 1,319 | Banking77 / 3,080 |
| ---: | ---: | ---: |
| 190 | 235 → 187 | 331 → 214 |
| 819 | 523 → 458 | 775 → 666 |
| 950 | 619 → 419 | 923 → 708 |
| 1,767 | 715 → 474 | 1,129 → 920 |

At 1,767 candidates, the 450 changes split into 106 stem collisions, 152 generic matches and 192 cloud pricing decisions. The following counts isolate the original examples.

| Previous winner | Input | Before | After |
| --- | --- | ---: | ---: |
| Documentation skill `hads` | GSM8K | 65 | 0 |
| `theme-factory` | GSM8K | 29 | 2 |
| `recipe-review-meet-participants` | Banking77 | 53 | 0 |
| Azure `cost-estimation` | GSM8K | 148 | 1 |
| Azure `cost-estimation` | Banking77 | 33 | 0 |

The remaining math example matched “project” in a school assignment as well as price vocabulary. More aggressive removal of common words could hurt real planning work. The same caution applies to the 72 Banking77 selections of `stripe-pay`. Actual money transfers can fit its description.

## First use of held-out data

We froze the router before scoring the new data. The [replay](wording.mjs) reads ten new repositories, including [Firecrawl](https://github.com/firecrawl/skills/tree/6d41cbdb21d16f67efb96ebe01e345d4a704d86c), [Figma](https://github.com/figma/mcp-server-guide/tree/e72fb1f3551281c6e044c1fc6fcdb7e70317ff1e), [Chrome DevTools](https://github.com/ChromeDevTools/chrome-devtools-mcp/tree/db3c3b2d1782632410a174621f7a3b146d3ce263) and [Microsoft Aspire](https://github.com/microsoft/aspire-skills/tree/e529b608336cd41c1b1262aa76d00d9e4ef1bff8). Of 536 files, 409 passed the existing catalog checks. Keeping the old definitions for six name collisions yielded 2,170 candidates. All 409 explicit commands passed both before and after, alone and in the merged catalog.

**Retrieval.** [SkillRetBench](https://huggingface.co/datasets/thaki-AI/SkillRetBench/tree/4bdbf59b832a5324cb82277e20159f6a9a0153c8) supplies descriptions and stable skill IDs. We used IDs as names because display titles can repeat. One ID containing a space was excluded. This is a metadata-only test, separate from linting. We retained the 850 queries with exactly one gold ID. Lowercasing, trimming and collapsing whitespace left 812 distinct prompts. Eight had conflicting targets. The 804 remaining requests used only the query as input. In the expanded catalog we kept the benchmark descriptions on nine collisions.

| Candidates | Correct before → after | Wrong before → after | Abstained before → after |
| ---: | ---: | ---: | ---: |
| 500 | 596 → 596 | 165 → 165 | 43 → 43 |
| 2,661 | 539 → 539 | 214 → 214 | 51 → 51 |

**Independent negative probes.** [SVAMP](https://github.com/arkilpatel/SVAMP/blob/78e727689e1c1bebfc4be39c446898e8e10b0518/SVAMP.json) provides arithmetic problems. We joined each body and question. The [CLINC out-of-scope split](https://github.com/clinc/oos-eval/blob/828f8093932c8fe6ca7936c3d2e52903b1c523de/data/data_full.json) provides unrelated short requests. “Out of scope” refers to CLINC's own intents. Some tasks can legitimately use a skill in these catalogs. We count any selection as a trigger for this stress test. No answers, equations, categories or targets were sent to the router.

| Candidates | SVAMP / 1,000 | CLINC / 1,000 |
| ---: | ---: | ---: |
| 409 | 355 → 355 | 338 → 309 |
| 1,767 | 480 → 245 | 369 → 285 |
| 2,170 | 544 → 367 | 450 → 414 |
| 2,661 | 605 → 426 | 471 → 435 |

The three held-out sets contained 2,804 distinct normalized prompts. None matched the 21,357 distinct other prompts checked across delivery, the earlier evidence replay, competition, direction, intent and command controls. We did not test semantic duplicates. These inputs are now regression data.

The result depends on inventory. At 1,767 candidates, 209 of the 235 SVAMP changes involved HADS. The new 409-skill catalog alone showed zero SVAMP improvement. At 1,767 candidates, 105 SVAMP questions still selected `qdrant-scaling`. Terms like “add” and “more” can supplement “how many” without a vector database task. This needs a separate test with genuine scaling requests.

## Regression and native client

We compared both routers on 97,724 calls including the new cases, multiple catalog sizes, repeated timing inputs and stress variants. The paired check required identical top scores and cutoffs, and all 2,017 changes were selections becoming `NONE`. Counts include repeated prompts. The previous ecosystem snapshots used verified archive revisions in place of Git checkouts. All 1,614 GitHub skill files matched the pinned tree even though the archive download was capped after that directory.

The 190-candidate Finch replay remained at 15 correct, 64 wrong and 73 abstentions. At 1,767 candidates, Finch changed from 110 to 109 file-format mismatches and retained 14 correct. The [earlier 45 per-skill negatives](evidence.md) still had nine forbidden triggers in both the 819 and 1,767 catalogs. All 48 correct positives in the latter stayed correct. No prior correct selection was lost in the paired delivery replay. A missed positive still counts as a failure.

Claude Code 2.1.330 ran eight constructed prompts in isolated sessions with only the Skill tool available. All 18 project descriptions were visible among 54 skills. The skill bodies only returned markers. We inspected actual tool calls. This measures native choices independently of the local scoring rule.

| Prompt topic | Local before → after | Claude Code Skill tool |
| --- | --- | --- |
| Arithmetic with “had” | hads → NONE | No call |
| Convert documentation to HADS | hads → hads | hads |
| Debit card delivery time | meet review → NONE | No call |
| Review Google Meet attendance | meet review → meet review | recipe-review-meet-participants |
| Cost of apples | cost-estimation → NONE | No call |
| Forecast Azure VM spend | cost-estimation → cost-estimation | cost-estimation |
| Divide pencils among friends | theme-factory → NONE | No call |
| Apply a theme to slides | theme-factory → theme-factory | pptx |

The last request supports more than one plausible skill. This sample cannot estimate client-wide accuracy. No local rule was installed into Claude Code.

For 1,319 GSM8K queries and 1,767 preindexed candidates, two Node 26.15.1 runs per version gave medians of 522 and 522 ms before, 533 and 532 ms after. Each process had two warmups and seven timed sweeps with explanations off. The observed increase was about 2%, or 0.008 ms per request. No runtime dependency was added.

## Reproduce

Prepare the four snapshot directories from [the previous replay](evidence.md#reproduce). The optional fifth directory adds this round. Run in Bash from the project root. Upstream files stay outside the project. No external skill code is executed.

```bash
set -euo pipefail
wording=$(mktemp -d)
while read -r repo rev folder; do
  mkdir "$wording/$folder"
  curl -fsSL "https://codeload.github.com/$repo/tar.gz/$rev" |
    tar -xzf - -C "$wording/$folder" --strip-components=1
done <<'REPOS'
ChromeDevTools/chrome-devtools-mcp db3c3b2d1782632410a174621f7a3b146d3ce263 chrome-devtools-mcp
GoogleChrome/modern-web-guidance f86bda736bdb4cf7391e097b74adb0c2c8b700d0 modern-web-guidance
cursor/plugins 0e62c9820c8b4a4b755e5fd3d7942635298fdd4d plugins
figma/mcp-server-guide e72fb1f3551281c6e044c1fc6fcdb7e70317ff1e mcp-server-guide
firecrawl/skills 6d41cbdb21d16f67efb96ebe01e345d4a704d86c firecrawl
microsoft/aspire-skills e529b608336cd41c1b1262aa76d00d9e4ef1bff8 aspire-skills
microsoft/playwright-cli e21cc1fbaaff0f57dedc4e1a07f174978f729403 playwright-cli
openai/openai-agents-python a557a082dc845cc6ad26d85bcbde93a6c31004e0 openai-agents-python
tavily-ai/skills 7805c202e844e1542d54a2458dbcec8e08245eef tavily-ai
vercel-labs/agent-browser 4afc37cda839e2b6c6811c8967cfea98e8193492 agent-browser
REPOS
raw=https://raw.githubusercontent.com
curl -fsSL "$raw/arkilpatel/SVAMP/78e727689e1c1bebfc4be39c446898e8e10b0518/SVAMP.json" -o "$wording/svamp.json"
curl -fsSL "$raw/clinc/oos-eval/828f8093932c8fe6ca7936c3d2e52903b1c523de/data/data_full.json" -o "$wording/clinc.json"
data=https://huggingface.co/datasets/thaki-AI/SkillRetBench/resolve/4bdbf59b832a5324cb82277e20159f6a9a0153c8/data
for file in skill_corpus.json skillretbench_queries.json; do
  curl -fsSL "$data/$file" -o "$wording/$file"
done
node benchmarks/delivery.mjs "$ecosystem" "$delivery" "$scale" "$evidence" "$wording"
```

Use identical benchmark files and switch only `src/router-local.mjs` for the paired comparison. SHA-256 of the previous working copy was `acdb8f3982d543e1ea6ab8f15e880c1722faa658a50d2682bd5b69396c6a9c77`. The tested revision was `376ac4953f5badc26387c1b6ca15dd5248aee2771c026f4eba37489cc5fce433`. Both were uncommitted.

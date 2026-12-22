# Cross-format delivery and multi-step requests

The [runner](delivery.mjs) compares the local router with the working copy saved before this round. It sends only the original request to the router. Expected skills and file metadata are used for grading. Each row evaluates the same inputs twice. Catalog sizes reuse the same requests.

## What changed

A source document could earn the full name bonus even when the user asked for a different deliverable. The previous conversion check stopped at a second step. Long requests often describe a problem first and specify the output in another sentence.

The router looks for a primary output, an ordered preparation step followed by production, or a direct instruction in a brief. It checks for evidence of production and converter direction. A requested PowerPoint presentation can supply the `pptx` term. JSON reports inferred formats separately from user words. The score cutoff and weights are unchanged. Explicit commands and exclusions still apply. An input PDF can veto the Word skill even when Word is the requested output.

A request for both PDF and PowerPoint, without priority, can result in `NONE`. A table extraction request can still select the PDF tool. In a request for a script that creates a spreadsheet, the script is the deliverable. A later upload instruction alone need not take precedence over file creation.

## Development and regression

The 19-skill catalog is Anthropic's. The 190-skill catalog adds OpenAI curated skills, Google Workspace, Gemini, Vercel, Superpowers and [an additional tool collection](https://github.com/prasad-nimbalkar/claude-agent-skills/tree/4d5cde48fa3de4c64ab95afa5684e1523dc2871d). We kept Anthropic's PDF implementation and omitted OpenAI's identically named candidate before merging. We applied normal lint eligibility to the merged files.

| Constructed prompts | Candidates | Correct before → after | Wrong selection | Missed positive |
| --- | ---: | ---: | ---: | ---: |
| 24 conversions and source references | 19 | 9 → 22 | 6 → 0 | 9 → 2 |
| Same prompts | 190 | 7 → 22 | 11 → 0 | 6 → 2 |
| 48 explicit priorities and ordered steps | 19 and 190, each | 21 → 44 | 21 → 0 | 6 → 4 |
| 12 coequal output pairs | 19 and 190, each | 2 → 12 | 10 → 0 | — |

Each catalog finished with 78/84 correct. All six misses involved PDF input and an excluded Word candidate. The 12 coequal pairs reverse the order of six format combinations. These narrow templates are useful regression checks. They do not measure general accuracy.

## External evidence

**Blind protocol.** We inspected schemas and counts before scoring. We froze the rules separately before each new batch. After examining the first two batches, we used those inputs for development. The table reports both the first blind score and the final replay. Replays after inspection are regression results. No previously correct selection was lost on the scored rows.

| Office tasks | Candidates | Correct before | First blind result | Final correct | Wrong before → final | Missed before → final |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OfficeVal, 92 | 19 | 21 | 21 | 27 | 16 → 12 | 55 → 53 |
| OfficeVal, 92 | 190 | 12 | 12 | 18 | 48 → 45 | 32 → 29 |
| GDPval, 151 | 19 | 65 | 66 | 83 | 67 → 51 | 19 → 17 |
| GDPval, 151 | 190 | 62 | 63 | 79 | 89 → 68 | 0 → 4 |
| PaperPusher, 40 | 19 | 40 | 40 | 40 | 0 → 0 | 0 → 0 |
| PaperPusher, 40 | 190 | 38 | 38 | 38 | 2 → 2 | 0 → 0 |
| AgentSkillOS, 4 | 19 and 190, each | 3 | 3 | 3 | 1 → 1 | 0 → 0 |

- **First batch.** For [OmegaUse-OfficeVal](https://huggingface.co/datasets/baidu-frontier-research/OmegaUse-OfficeVal) we used the sole distinct DOCX, PDF, PPTX or XLSX string in the first rubric dimension as a proxy. Eight of the 100 English instructions lacked a unique label. The first run showed no change. We then added support for recreating a diagram in another format and placing material into a template. The [Cody-Sims routing set](https://github.com/Cody-Sims/agent-skills/blob/bcffe23c82dbb16098750f2f13b28bb2f29b6225/evals/routing.json) retained 59/67 correct in 44 candidates.
- **Second batch.** [OpenAI GDPval](https://huggingface.co/datasets/openai/gdpval) provided 220 requests. Of these, 151 had one distinct supported extension across all deliverables, 22 had several supported extensions, 35 had no file and 12 had other formats. After the first run we addressed direct instructions appearing after background paragraphs. A request allowing either Word or PDF illustrates the limits of the proxy. The file happened to be DOCX, but either could satisfy the brief. We abstain on such alternatives. The [magnus919 collection](https://github.com/magnus919/agent-skills/tree/b0ee09a220e6cfdbe84324b0a7c82df28667ca82) had 224 candidates. Its ten exact labels retained five correct selections. The 130 binary cases retained 43 correct positives, seven wrong selections, 18 misses, 61 correct rejections and one false trigger. A binary negative forbids only the associated skill.
- **Final holdout.** [AA-PaperPusher](https://huggingface.co/datasets/ArtificialAnalysis/AA-PaperPusher) supplied 40 single-format and 12 multi-format briefs. [AgentSkillOS](https://huggingface.co/datasets/NPULH/agentskillos-benchmark) supplied four single-format tasks, one with several supported formats and 25 with other formats. The router saw the brief or prompt alone. Across the 44 single-format tasks all decisions stayed unchanged. The holdout offers no evidence of an improvement on these workloads.

The office labels estimate the requested artifact. They cannot identify the best first tool or resolve every legitimate alternate format. We did not grade the 35 multi-format tasks against a fabricated primary label. The final router abstained on three of them with 19 candidates and one with 190. Long requests with multiple files remain a weakness. On GDPval the larger catalog still selected a different skill on 68/151 single-format prompts.

## Earlier suites and clients

The original 40 Anthropic calibration tasks improved from 29 to 34 correct. On the earlier 20 held-out cases, one wrong choice became a miss and 15 remained correct. The two mixed suites stayed at 46/60 and 15/30. We compared individual decisions across the [earlier runners](scale.md), including repeated controls. Competition, conversion, database, SDK, Svelte and bilingual selections held. The intent replay changed one unrelated selection to an abstention. Both decisions passed a negative label forbidding Confluence. Checking decisions individually caught four lost Markdown converter selections hidden by binary scoring during development. We restored them by accepting Markdown as an input for `md-to-*`. We also corrected a background system description mistaken for the user's requested task.

The [ten client requests](delivery-cases.json) use 14 descriptions from Anthropic, OpenAI and Google Workspace. The local score rose from 4/10 to 10/10. Separate temporary client projects used inert marker bodies. Neither client ran the local router. Each prompt ran once. The following observations follow the request order.

| Request | Local before → after | Claude Code Skill calls | Codex CLI observed skill read |
| --- | --- | --- | --- |
| PDF to slides | pdf → pptx | pdf, pptx | — |
| Slides to PDF | pdf → pdf | pptx | — |
| Word figures to workbook | docx → xlsx | docx, xlsx | — |
| Workbook to Word | xlsx → docx | docx | — |
| PDF to slides, Chinese | pdf → pptx | pdf, pptx | — |
| Final file sales.pptx | pptx → pptx | pdf | — |
| Extract tables | pdf → pdf | pdf | — |
| Two equal outputs | pdf → NONE | pdf, pptx | — |
| PDF primary, PPTX reference | pptx → pdf | pdf | — |
| Named local PPTX skill | pptx → pptx | pptx | pptx |

Claude Code 2.1.330 exposed 51 skills, with only the Skill tool and no MCP servers. Codex CLI 0.179.0-alpha.5.1 used ephemeral read-only sessions with a request to avoid edits and code execution, read a relevant local skill only if needed and reply in one sentence. A dash means no observed file read. Inputs were hypothetical, so these checks measure visible tool use only.

On 764 prebuilt candidates and 1,255 Microsoft inputs, three warm-up pairs and 15 alternating timings yielded medians of 226.88 ms before and 228.34 ms after on Node 26.15.1. The difference is within run-to-run variation.

## Reproduce

Use the [ecosystem snapshots](ecosystem/README.md#reproduce) and save their directory as `ecosystem`. In Bash from the project root, download the additional data once. The runner reads files offline. The GDPval viewer serves the current dataset. We checked revision `11e7900cdcac61bc4daf59e65feb238acda98fbf` and the runner verifies a digest of the ordered IDs, prompts and deliverable paths.

```bash
delivery=$(mktemp -d)
(
  set -eu
  snapshot() {
    local owner=${1%/*}
    mkdir "$delivery/$owner"
    curl -fLsS "https://codeload.github.com/$1/tar.gz/$2" -o "$delivery/$owner.tgz"
    tar -xzf "$delivery/$owner.tgz" --strip-components 1 -C "$delivery/$owner"
  }
  snapshot prasad-nimbalkar/claude-agent-skills 4d5cde48fa3de4c64ab95afa5684e1523dc2871d
  snapshot Cody-Sims/agent-skills bcffe23c82dbb16098750f2f13b28bb2f29b6225
  snapshot magnus919/agent-skills b0ee09a220e6cfdbe84324b0a7c82df28667ca82
  data=https://huggingface.co/datasets
  curl -fLsS "$data/baidu-frontier-research/OmegaUse-OfficeVal/resolve/0d830b53654e1e2f823e5895bb6530626d5c6cb0/data-studio/train.jsonl" -o "$delivery/officeval.jsonl"
  curl -fLsS "$data/ArtificialAnalysis/AA-PaperPusher/resolve/9a667bd78f083d71c5bc01ffd2141ad2fdd6c4b4/tasks.jsonl" -o "$delivery/paper.jsonl"
  curl -fLsS "$data/NPULH/agentskillos-benchmark/resolve/8ae08783023768c036eec9319ab24747f53fff2c/data/tasks.jsonl" -o "$delivery/agentskillos.jsonl"
  for n in 0 100 200; do
    curl -fLsS "https://datasets-server.huggingface.co/rows?dataset=openai%2Fgdpval&config=default&split=train&offset=$n&length=100" -o "$delivery/gdp$n.json"
  done
)
node benchmarks/delivery.mjs "$ecosystem" "$delivery"
```

# When a partial name carries too much weight

With 190 skills, 25 of the 89 previous [Finch](https://huggingface.co/datasets/FinWorkBench/Finch/tree/530700c28f7eb68a66c7753d7857c5be80ca274d) mismatches became abstentions. The 15 correct selections and 48 previous abstentions stayed unchanged. Precision among selections rose from 15/104 (14.4%) to 15/79 (19.0%). Accuracy over all 152 positive cases stayed at 9.9%. These results support using the local router to find collisions. They give little confidence in automatic dispatch of financial work.

## What went wrong

We reused the [previous replay](briefs.md) and its file-format proxy. We deduplicated 172 rows to 168 English instructions and excluded 16 without reference files. Of the remaining 152, 147 target XLSX, three PDF and two DOCX. Every one of the 89 mismatches had source files. The router saw only `instruction_en`. Format labels, file lists, attachments and answers played no part in selection. A chart skill can help even when the submitted file is a workbook.

- **The scoring shortcut mattered more than close competition.** Matching even one name term gives full query coverage. 81 winners matched part of their names, seven the complete name and one no name terms. 87 received full coverage despite matching less than half the task terms. 62 had a runner-up over the cutoff, but only seven had one within 5%. These counts overlap.
- **The expected skill rarely qualified.** None of the 89 included the literal reference extension as a normalized term. In 87 the reference candidate was below cutoff or absent, including seven with no match. The only two qualified alternatives were IDs 51 and 81. Every newly abstained case lacked a qualified reference candidate.
- **The common failures were specific.** In ID 98 a 12-month dividend calculation triggered a template-copy recipe. In ID 28 a headcount check triggered calendar creation from a sheet. Both now abstain. Linear regression still triggers issue tracking in IDs 84 and 85. We left the 11 chart selections alone because a different final file type cannot rule out chart work.

Each of the original 89 appears once below by Finch `id`. The groups describe the previous winner.

| Previous winner | Changed to NONE (25) | Still differs from reference (64) |
| --- | --- | --- |
| Workspace recipe (46) | 0, 13, 28, 29, 32, 36, 42, 43, 45, 58, 69, 98, 103, 105, 106, 110, 127, 135, 139, 152, 157, 159 | 1, 4, 12, 15, 27, 31, 44, 46, 56, 57, 60, 65, 78, 82, 83, 102, 107, 113, 121, 138, 153, 156, 162, 168 |
| Other Workspace command or persona (14) | 130, 136 | 22, 24, 33, 50, 54, 74, 81, 101, 117, 124, 132, 150 |
| Chart generator (11) | — | 6, 11, 26, 39, 51, 55, 75, 122, 125, 128, 129 |
| Complete name (7) | — | 5, 72, 84, 85, 160, 161, 163 |
| Other partial or absent name (11) | 96 | 14, 23, 61, 67, 70, 79, 80, 86, 131, 154 |

## Decision and trade-off

An experimental baseline limited full query coverage to complete names and explicit invocations. It scored **17 correct, 12 wrong, 123 abstained** on Finch/190. It also reduced correct selections on Cody-Sims routing from 237 to 229 of 302, on magnus workflows from 893 to 712 of 2,726, and on the mixed intent holdout from 1,306 to 1,272 of 1,728. We rejected that change.

The [local rule](../src/router-local.mjs) checks only an otherwise viable winner in a multi-skill catalog. It skips explicit invocations, recognized task focus, SDK families and database specialists. The existing tie and competition checks take priority. All three conditions must hold.

1. Of at least four distinct normalized name terms, only one matched, and it was not the first. This protects leading product names.
2. No adjacent term pair matched. Distinct matches cover at most 10% of the normalized task.
3. Applying ordinary coverage to the score would put it below the configured cutoff (`score × 2 × matches / taskTerms < cutoff`).

The four-term and 10% limits are conservative heuristics chosen on prior data. They do not estimate probability. The check preserves the ranking, scores, cutoff and exclusions and returns `NONE` without trying another candidate. It also works without a runner-up. A failure shows `ABSTAINED`, `WEAK_EVIDENCE` and `sparse partial name` with match counts. A legitimate long paraphrase with only one distinguishing word can still be lost.

## Paired replay

The two versions received identical prompts and catalog order. Correct counts stayed fixed in every row. No previously correct case in these comparisons changed. The first three Finch catalogs and earlier suites were development or regression data. The 1,767-skill catalog was new, with previously seen Finch prompts.

| Set and candidates | Correct | Wrong before → after | Abstained before → after |
| --- | ---: | ---: | ---: |
| Finch / 19 | 23 | 9 → 9 | 120 → 120 |
| Finch / 190 | 15 | 89 → 64 | 48 → 73 |
| Finch / 950 | 16 | 110 → 98 | 26 → 38 |
| Finch / 1,767 | 14 | 121 → 110 | 17 → 28 |
| GDPval / 190 | 123 | 22 → 19 | 6 → 9 |
| GDPval / 950 | 107 | 38 → 37 | 6 → 7 |
| OfficeVal / 190 | 18 | 45 → 41 | 29 → 33 |
| Workspace English / 190 | 67 | 63 → 52 | 16 → 27 |
| Workspace Chinese / 190 | 90 | 4 → 4 | 52 → 52 |
| Cody-Sims routing / 44 | 237 | 34 → 34 | 31 → 31 |
| magnus workflows / 224 | 893 | 969 → 964 | 864 → 869 |

The [earlier benchmarks](README.md) also included competition, direction, intent, scale, the ecosystem sets, explicit commands, language preference, database routing and both local calibration sets. Across 66,998 baseline replay calls, 95 selections changed, all to `NONE`. This count includes repeated timing inputs, subsets and stress variants. It is not a count of independent requests. We verified pinned archive identities in place of the ecosystem runner's checkout check. For the two partial archives, the relevant Git tree entries matched all 1,614 GitHub and 3,775 AWS files.

## Independent first run

We froze the router before scoring the following sources. The [optional replay](evidence.mjs) discovered 956 files in eight new repositories. The same lint and eligibility checks admitted 819 skills. Adding them to the old 950 preserved the old definitions for two name collisions, leaving 1,767. No new trigger, workflow or negative prompt matched the 15,329 distinct prompts in the earlier delivery, intent, competition and direction runs after lowercasing and collapsing whitespace. These inputs are now regression data.

For Open Edge Platform and the two AWS examples, a positive trigger requires that skill. A negative forbids only that skill. Workflow prompts with an eligible parent in Microsoft and Open Edge Platform use that parent as a proxy. The two types of label are scored separately.

| Cases | Catalog | Correct positives | Wrong skill | Missed positives | Forbidden triggers |
| --- | ---: | ---: | ---: | ---: | ---: |
| 109 positive, 45 negative | 819 | 52 → 52 | 48 → 47 | 9 → 10 | 9 → 9 |
| 109 positive, 45 negative | 1,767 | 48 → 48 | 55 → 54 | 6 → 7 | 9 → 9 |
| 303 workflows | 819 | 152 → 152 | 115 → 115 | 36 → 36 | — |
| 303 workflows | 1,767 | 147 → 147 | 147 → 146 | 9 → 10 | — |

All 819 explicit `/name` commands selected the named skill in both versions and both catalogs. These are mechanical checks. The three changed upstream decisions all abstained. The 45 negative cases showed **no improvement**.

We also treated [GSM8K test questions](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/test.jsonl) and [Banking77 test inquiries](https://github.com/PolyAI-LDN/task-specific-datasets/blob/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/test.csv) as independent out-of-domain negatives. They ask for arithmetic or retail support. We assigned `NONE` ourselves. Some requests could reasonably use a specialist, especially with financial tools installed. The table counts any selection as a trigger. We kept all original rows, including two banking questions that coincide after normalization. The same rows recur across catalogs.

| Candidates | GSM8K triggers / 1,319 | Banking77 triggers / 3,080 |
| ---: | ---: | ---: |
| 190 | 383 → 235 | 344 → 331 |
| 819 | 557 → 523 | 775 → 775 |
| 950 | 709 → 619 | 928 → 923 |
| 1,767 | 777 → 715 | 1,133 → 1,129 |

At 1,767 candidates the remaining 1,844 triggers include 148 math questions routed to Azure `cost-estimation` and 65 routed to documentation skill `hads`. The stemmer can collapse `hads` to `had`. Another 53 banking questions went to a Google Meet participant review recipe, which can match the phrase “how long”. These examples motivate separate tests of acronym normalization and common phrases. They did not inform this change.

## Native clients and cost

We used 18 project skills with public descriptions and inert marker bodies. The local router dropped three incidental choices across eight constructed probes, preserved two correct workflow choices and still selected a tab comparison for an unrelated score comparison. It continued to miss a workbook request.

Codex CLI 0.179.0 ran eight ephemeral read-only sessions. We saw one project `SKILL.md` read, for creating calendar events from a sheet. The template-copy control and six other probes showed no project read. One grocery comparison used web search. The client also had its own tools and skills. A missing visible read does not establish a native abstention. Claude Code 2.1.330 listed all 18 project skills among 55 available. Its first request failed with HTTP 429 after ten retries. No Claude selection was measured. Neither client ran the local scoring rule.

For a timing check we prebuilt the 1,767-skill catalog, disabled explanations and replayed all 1,319 math prompts in isolated Node 26.15.1 processes. After two warmups the medians of seven sweeps were 497 and 501 ms before, 521 and 525 ms after in two runs. This machine saw about 5% extra time, roughly 0.02 ms per request. Timing varies by runtime and machine. No runtime dependency was added.

## Reproduce

Prepare the [long-brief inputs](briefs.md#reproduce) and the same `ecosystem`, `delivery` and `scale` directories. The fourth directory below is optional. Only public data is read. The additional repositories are [anthropics/financial-services-plugins](https://github.com/anthropics/financial-services-plugins/tree/18162e3e891fc005e5e44523e392e73a1a202da8), [atlassian/atlassian-mcp-server](https://github.com/atlassian/atlassian-mcp-server/tree/1b4f2d5304589c9a562753850150843bb4fea2a5), [aws-samples/sample-agent-skill-eval](https://github.com/aws-samples/sample-agent-skill-eval/tree/13b2277b300d2beafa09bbbe425ca0cc41f34c8d), [google/skills](https://github.com/google/skills/tree/50f46fa074ee77168d1d3ea8b01bc859b33a95be), [microsoft/power-platform-skills](https://github.com/microsoft/power-platform-skills/tree/e1c512b27131796598777f50a5c66b3407ac1093), [open-edge-platform/skills](https://github.com/open-edge-platform/skills/tree/3f20e5dc431ef5165ccd5679a9b0b179e9b09d13), [scenario-labs/skills](https://github.com/scenario-labs/skills/tree/208936255772598e9e64f83a5f6873ea882c474f), [wshobson/agents](https://github.com/wshobson/agents/tree/9b7e23a38c2224c4e5d04bcda73b690a529f9e97). Run in Bash from the project root.

```bash
set -euo pipefail
evidence=$(mktemp -d)
while read -r repo rev; do
  dir="$evidence/${repo%%/*}"
  mkdir -p "$dir"
  curl -fsSL "https://codeload.github.com/$repo/tar.gz/$rev" |
    tar -xzf - -C "$dir" --strip-components=1
done <<'REPOS'
anthropics/financial-services-plugins 18162e3e891fc005e5e44523e392e73a1a202da8
atlassian/atlassian-mcp-server 1b4f2d5304589c9a562753850150843bb4fea2a5
aws-samples/sample-agent-skill-eval 13b2277b300d2beafa09bbbe425ca0cc41f34c8d
google/skills 50f46fa074ee77168d1d3ea8b01bc859b33a95be
microsoft/power-platform-skills e1c512b27131796598777f50a5c66b3407ac1093
open-edge-platform/skills 3f20e5dc431ef5165ccd5679a9b0b179e9b09d13
scenario-labs/skills 208936255772598e9e64f83a5f6873ea882c474f
wshobson/agents 9b7e23a38c2224c4e5d04bcda73b690a529f9e97
REPOS

# Give the root AWS example a directory matching its declared name.
mkdir "$evidence/skill-eval"
cp "$evidence/aws-samples/SKILL.md" "$evidence/skill-eval/"
raw=https://raw.githubusercontent.com
curl -fsSL "$raw/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/test.jsonl" -o "$evidence/gsm.jsonl"
curl -fsSL "$raw/PolyAI-LDN/task-specific-datasets/57ec275d8078af65b7731c2a98be812d844a6d6b/banking_data/test.csv" -o "$evidence/bank.csv"
python3 - "$evidence" <<'PY'
import csv, json, pathlib, sys
root = pathlib.Path(sys.argv[1])
with (root / 'bank.csv').open(encoding='utf-8', newline='') as rows, (root / 'bank.jsonl').open('w') as out:
    for row in csv.DictReader(rows):
        print(json.dumps(row['text']), file=out)
PY
node benchmarks/delivery.mjs "$ecosystem" "$delivery" "$scale" "$evidence"
```

Use the same benchmark files with each router. The baseline was the uncommitted working copy from the [long-brief run](briefs.md) with SHA-256 `9f79f6440084f25803fb75b86b359ed699193134be35967bee6312145869adcc`. The tested router was `acdb8f3982d543e1ea6ab8f15e880c1722faa658a50d2682bd5b69396c6a9c77`. To reconstruct the baseline router from this version, remove the post-ranking sparse-name check and its dedicated reason branch. Verify the file hash before replay.

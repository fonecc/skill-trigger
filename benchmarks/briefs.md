# Long requests and output evidence

The [offline replay](delivery.mjs) uses the [previous working copy](delivery.md) as its baseline. It reads the user's request alone. File lists and reference answers stay on the grading side. All numbers below refer to the local single-choice router unless a client is named.

## Audit of all 68 wrong selections

[GDPval](https://huggingface.co/datasets/openai/gdpval) supplies 220 prompts. We kept the same 151 with one distinct supported file extension across their deliverables. They span 648–6,618 characters. The file type is a proxy. A reference document can be one of several valid answers, and a skill that helps with an intermediate step can also be useful.

With 190 candidates, all 68 winners matched at least one term in their names. **55 matched only part of the name** but received full query coverage. The other 13 earned the full name bonus. In 62 requests the expected extension was absent from the tokenized prompt. In 60 the expected candidate fell below the cutoff. These groups overlap. A product name such as PowerPoint can identify the desired file even when `pptx` never appears. Mentions of a project, a deadline or a source file often outweighed that instruction.

Two diagnostic runs changed just the coverage exemption. Reserving it for full names corrected seven mistakes, turned 46 into misses and left 15 wrong. Removing it altogether lost 74 of the original 79 correct choices. We left the scoring weights, threshold and name handling unchanged.

The router now looks for production instructions, explicit assignments and named save destinations in the brief. It checks the direction of conversion and keeps exclusions on the full task. It can decline competing outputs. The input vocabulary for a converter is built once on demand. Negative tests cover conditional actions, examples, guides, scripts and extensions.

The indices below are zero-based viewer row numbers in the [pinned input order](delivery.mjs). Each of the 68 errors appears once.

| Disposition at 190 candidates | Count | Rows |
| --- | ---: | --- |
| Corrected to XLSX | 18 | 1, 26, 28, 33, 67, 69, 72, 73, 74, 85, 87, 88, 114, 136, 154, 155, 196, 213 |
| Corrected to DOCX | 15 | 15, 16, 19, 35, 38, 40, 108, 109, 115, 128, 130, 163, 183, 194, 209 |
| Corrected to PPTX | 8 | 21, 103, 104, 140, 141, 143, 159, 175 |
| Corrected to PDF | 3 | 46, 113, 192 |
| Abstained because DOCX excludes PDF input | 2 | 170, 211 |
| Still wrong, nested instructions or a format specified later | 8 | 5, 25, 49, 76, 79, 102, 117, 212 |
| Still wrong, spreadsheet models, data entry or template work | 7 | 86, 96, 137, 160, 184, 199, 214 |
| Still disagree with the reference, no requested product or extension | 7 | 0, 48, 89, 106, 132, 135, 201 |

The next useful tests would separate editing a supplied file from consulting it, and distinguish an output requirement from its subject in a nested sentence. A generic memo or slide deck alone gives little reason to prefer Word over another editor or PowerPoint over Google Slides.

## Paired results

The [19- and 190-skill catalogs](delivery.md) are unchanged. The 950-skill catalog adds the [scale replay](scale.md)'s 764 eligible names from Cloudflare, Expo, Sentry, Stripe, Supabase, Microsoft and GitHub. Four repeated names retain the original candidates. Every size reuses the same prompts.

| GDPval candidates | Correct | Wrong skill | Abstained | Correct among selections |
| ---: | ---: | ---: | ---: | ---: |
| 19 | 83 → 126 | 51 → 14 | 17 → 11 | 61.9% → 90.0% |
| 190 | 79 → 123 | 68 → 22 | 4 → 6 | 53.7% → 84.8% |
| 950 | 61 → 107 | 88 → 38 | 2 → 6 | 40.9% → 73.8% |

No originally correct single-format choice was lost. At 190, correct decisions across all 151 rose from 52.3% to 81.5%. The first 950-candidate run exposed a PDF regression on row 169 and two Word converters selected without Markdown input. The final replay fixed the PDF case and abstained on the other two. We also reviewed the 69 prompts outside this scoring set. Among 22 with multiple supported formats the final router abstained on 5, 3 and 3 respectively. These have no unique target in the metadata.

## Independent checks

We inspected schemas and counts before scoring fresh prompts. We checked individual choices, reversed candidate order and compared normal and explanation modes on the scored rows. We kept first-run results separate from replays after inspecting errors.

**First unseen set.** [Workspace-Bench](https://huggingface.co/datasets/Workspace-Bench/Workspace-Bench) provides Chinese and English task tables. We used the 388 rows in each CSV, keeping 146 per language under the same file rule as GDPval. The language sets overlap in subject matter. The first run changed no decisions. After inspecting these tasks we added support for instructions that explicitly name the output path. The last column group shows regression results.

| Language and candidates | Correct before and first run | Final correct | Wrong before → final | Abstained before → final |
| --- | ---: | ---: | ---: | ---: |
| English, 19 | 75 | 75 | 16 → 16 | 55 → 55 |
| English, 190 | 62 | 67 | 69 → 63 | 15 → 16 |
| English, 950 | 50 | 56 | 85 → 78 | 11 → 12 |
| Chinese, 19 | 93 | 93 | 2 → 2 | 51 → 51 |
| Chinese, 190 | 86 | 90 | 4 → 4 | 56 → 52 |
| Chinese, 950 | 81 | 85 | 4 → 4 | 61 → 57 |

Among the 27 English instructions of at least 600 characters the replay rose from 16 to 19 correct at 190 and from 8 to 13 at 950. None of the other 484 rows across both files changed selection. We did not assign those rows an Office target.

**Final unseen set.** [Finch](https://huggingface.co/datasets/FinWorkBench/Finch) has 172 rows. Deduplication by English instruction leaves 168 with consistent extension sets. We excluded 16 without reference files. We supplied only `instruction_en` and scored against `reference_outputs.files`. No prompt exactly matched one in the earlier office datasets.

| Finch candidates | Correct before and after | Wrong | Abstained | Correct on 19 long prompts |
| ---: | ---: | ---: | ---: | ---: |
| 19 | 23/152 | 9 | 120 | 11 |
| 190 | 15/152 | 89 | 48 | 11 |
| 950 | 16/152 | 110 | 26 | 11 |

The blind run showed **no improvement**. Of 152 reference outputs, 147 were spreadsheets. Only 20 prompts mentioned Excel or XLSX. The file proxy is especially weak on tasks whose format is clear only from the workspace. We kept the rules for generic tables and columns unchanged. A subsequent adjustment for coequal requests on unscored GDPval rows left every scored decision in this table and all other scored sets unchanged.

**Other fresh inputs.** The following results held on first use and final replay.

- [Cody-Sims](https://github.com/Cody-Sims/agent-skills/tree/bcffe23c82dbb16098750f2f13b28bb2f29b6225/evals/skills) supplied 302 distinct routing prompts after excluding the earlier suite and removing duplicates. The 44-skill catalog had 237 correct, 34 wrong and 31 misses.
- [magnus919](https://github.com/magnus919/agent-skills/tree/b0ee09a220e6cfdbe84324b0a7c82df28667ca82) supplied 2,726 unique workflow examples after removing unavailable targets, previously seen prompts and conflicting labels. With 224 candidates, 893 selected the parent skill, 969 chose another and 864 abstained. The parent label is a proxy.
- [DeckEdit-Bench](https://huggingface.co/datasets/EditPPT/DECKEDIT-BENCH) supplied 171 distinct edit texts. With no slide file, metadata or application context, only 3, 0 and 0 respectively selected PPTX. This test illustrates the limitations of text alone.

## Regression and clients

Across 58,361 router calls in eight [previous runners](scale.md), including repeated controls, two decisions changed. Both now decline an unsupported Markdown converter. The upstream negatives forbid a different skill, so both choices pass. The 320 bilingual cases were unchanged both individually and merged. For this archive replay we checked the revision in the tar root in place of the Git checkout checks. We fixed the score sensitivity replay to honor a competition abstention that the baseline already applied to Playwright. The 40 Anthropic calibration cases rose from 34 to 35 correct. Its 20 held-out cases remained at 15. The mixed suites held at 46/60 and 15/30.

The [eight constructed client prompts](brief-cases.json) scored 2/8 before and 8/8 after in the local router with 14 candidates, counting one correct rejection. Each native client saw the same project descriptions with inert marker bodies once per prompt. Claude Code 2.1.330 exposed 51 skills with only the Skill tool enabled and strict MCP configuration. Codex CLI 0.179.0-alpha.5.1 used an ephemeral read-only session and an instruction to avoid edits and code execution. A dash means no observed skill file read. These clients did not run the local router, and we measured no change in their behavior across software versions.

| Task | Local before → after | Claude Code calls | Codex CLI observed read |
| --- | --- | --- | --- |
| Board slides | pdf → pptx | pdf | — |
| Budget worksheet | pdf → xlsx | xlsx, pdf, claude-api | — |
| Policy document | xlsx → docx | docx | — |
| Printed report | pptx → pdf | pdf, pptx, internal-comms | — |
| Chinese budget | pdf → xlsx | xlsx | — |
| Quoted worksheet example | pdf → pdf | pdf | pdf |
| Two outputs | NONE → NONE | xlsx, docx | — |
| Final PDF conversion | pptx → pdf | pdf, pptx | — |

## Timing

On Node 26.15.1 we prebuilt both routers, warmed up for three pairs and alternated the order for 15 measured pairs. Median batch times were 117.92 → 118.06 ms for 151 GDPval prompts with 190 candidates and 248.17 → 245.85 ms for 1,255 Microsoft prompts with 764. Ordinary throughput was similar. Repeating a project review sentence and a Word creation request 512 times in one 46,592-character prompt took 196.28 → 4.03 ms at 190. This stress case isolates the cost of repeatedly tokenizing a growing prefix.

## Reproduce

Use the [delivery snapshots](delivery.md#reproduce) as `ecosystem` and `delivery`. Set `scale` to the first [scale snapshots](scale.md#reproduce) directory. Only the seven repositories listed above are needed from that directory. Run in Bash from the repository root. Python 3 converts the two public CSVs to JSON lines offline. The CLI has no Python dependency.

```bash
(
  set -eu
  data=https://huggingface.co/datasets
  workspace="$data/Workspace-Bench/Workspace-Bench/resolve/3491f9eb611eaf3bd6753048d94e0e049c07ad30"
  curl -fLsS "$workspace/task_en_metadata_table.csv" -o "$delivery/en.csv"
  curl -fLsS "$workspace/task_clean_cn_metadata_table.csv" -o "$delivery/cn.csv"
  curl -fLsS "$data/EditPPT/DECKEDIT-BENCH/resolve/03014616036de3a41aafdf4f4657ae2cc1eb44fd/prompts.jsonl" -o "$delivery/deck.jsonl"
  curl -fLsS "$data/FinWorkBench/Finch/resolve/530700c28f7eb68a66c7753d7857c5be80ca274d/finch_workflows_test.jsonl" -o "$delivery/finch.jsonl"
  python3 - "$delivery" <<'PY'
import ast, csv, json, pathlib, sys
root = pathlib.Path(sys.argv[1])
for lang in ('en', 'cn'):
    with (root / (lang + '.csv')).open(encoding='utf-8-sig') as src, (root / (lang + '.jsonl')).open('w', encoding='utf8') as dest:
        for row in csv.DictReader(src):
            print(json.dumps([row['task'], ast.literal_eval(row['output_files'])], ensure_ascii=False), file=dest)
PY
  node benchmarks/delivery.mjs "$ecosystem" "$delivery" "$scale"
)
```

Run the same benchmark files against each source tree to compare versions. The earlier working copy was uncommitted. Its `src/router-local.mjs` SHA-256 was `81eff6a6369df2a262d062d36d513eb510647a4c17926e7adbb17db8afc41987`. The final comparison used `9f79f6440084f25803fb75b86b359ed699193134be35967bee6312145869adcc`. The counts alone cannot reconstruct a missing baseline.

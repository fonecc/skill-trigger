# When common words win in large catalogs

Of [684 wrong selections with an eligible target above cutoff](positives.md), **8 became abstentions and 676 remain wrong**. One further wrong selection with a target below cutoff also became an abstention. All 1,245 correct decisions survived. On the same 2,197 positive requests, precision among selections rose from 56.72% to 56.95%. Correct answers per request stayed at 56.67%. This is a small reduction in risk. The local simulation still makes frequent mistakes.

## Diagnosis

We matched the previous audit by source and case ID and checked the winner, target and rank. The 684 cases involved 464 different winners. The target ranked second 160 times, third to fifth 163 times, sixth to tenth 103 times and lower 258 times. Replacing every leader with its runner-up would still get 524 of these cases wrong. The three most frequent winners were `python` (21), `planning-with-files` (18) and `github-actions-ci` (12). A repeated name is not enough to establish a defect in the skill.

| Evidence on the original leader | 684 wrong, target qualified | 1,245 correct |
| --- | ---: | ---: |
| All distinct name terms matched | 387 | 446 |
| Some name terms matched | 293 | 767 |
| No name terms matched | 4 | 32 |
| At least one matching phrase | 632 | 1,216 |
| Falls behind the original runner-up without its name bonus | 321 | 83 |
| Falls behind without its phrase bonus | 586 | 565 |
| Falls behind with ordinary task coverage | 672 | 947 |

The last three checks change only the leader, one factor at a time, holding the original runner-up fixed. They overlap. They measure sensitivity, not how many decisions a new scoring formula would correct. Only 10 of the 684 were name-only matches. The recurring problem was that a single shared name word could exempt **all** term and phrase evidence from the coverage discount.

For example, NVIDIA cases 303 and 304 ask for iterative improvement of an image retrieval model. After filtering, `skill-retrieval` matched two common terms, including “which” in the evaluation instructions. The intended `tao-run-deft-pas` had more support. On the PDF consolidation task in SkillRet case 918, the language and scripting terms pushed `python` above `pdf-processor`. The new rule abstains on all three. The original text and labels remain unchanged.

## Decision rule

The first experiment rejected a leader supported only by common terms if it needed the name exemption to beat the cutoff and a second candidate qualified. It removed 81 wrong choices without losing a pass on the original 5,378 candidates. It also lost **15 correct answers** on the first 3,611-skill SkillReason test, seven on the expanded version and two marketing workflow labels in the expanded catalog. Some specialist terms recur throughout a domain. We dropped that version.

The final `common terms` check uses the existing index and the top two candidates only.

1. The runner-up must already qualify, must not have been declined and must match more distinct task terms. Existing vetoes, commands, resolved SDKs, focused tasks and specialized SDK or database leaders keep their handling.
2. Recheck both candidates under ordinary coverage, `min(1, 2 × distinct matches / distinct task terms)`. A candidate without a name match already paid this discount. Keep the decision unless the leader falls below cutoff and the runner-up still qualifies.
3. Count the documents containing each term shared by the leader and the task. Every term must occur in at least ten skills. The rarest matched term's IDF must be at most two thirds of the IDF of a unique term, or at most half if a phrase also matched. These are empirical guardrails. A single distinctive name or description term can protect the selection.
4. Return `NONE` and retain the lexical scores, ranking and cutoff. The explanation includes `ABSTAINED`, `WEAK_EVIDENCE`, the minimum document count and catalog size. A runner-up that passes this check is evidence of competition. It does not become the answer.

## Paired results

Before means the working router with SHA-256 `f3141c4e3fee3e6ad65d5536c2dd465cd10ea97d9c90add9c6c182b9ae256c9d`. The discarded first version starts with `2e63a1f8`. The final router starts with `d1c7ae44`. The table compares before with final. Every change in these positive rows is a wrong selection becoming a miss. Catalog sizes repeat the same questions.

| Source | Skills | Cases | Correct both | Wrong before → final | Miss before → final |
| --- | ---: | ---: | ---: | ---: | ---: |
| NVIDIA | 231 | 375 | 283 | 91 → 89 | 1 → 3 |
| SkillRet test | 5,147 | 1,822 | 982 | 838 → 834 | 2 → 6 |
| NVIDIA + SkillRet test | 5,378 | 2,197 | 1,245 | 950 → 941 | 2 → 11 |
| Same tasks | 5,920 | 2,197 | 1,224 | 970 → 961 | 3 → 12 |
| Same tasks | 9,531 | 2,197 | 1,188 | 1,008 → 995 | 1 → 14 |
| SkillReason | 3,611 | 3,611 | 936 | 2,504 → 2,442 | 171 → 233 |
| SkillReason | 9,531 | 3,611 | 723 | 2,696 → 2,590 | 192 → 298 |
| Fresh SkillRet sample | 1,426 | 558 | 326 | 228 → 226 | 4 → 6 |
| Fresh SkillRet sample | 10,957 | 558 | 242 | 316 → 311 | 0 → 5 |

**Release comparison.** Across the 5,378-candidate replay, version 0.2.1 at `e786ab1` had 1,236 correct. Earlier work gained 12 passes and lost three. This change leaves the three cases unresolved. Against the release, SkillReason at 3,611 gained three passes and lost six, and at 9,531 gained four and lost five. These losses already existed before this change. The 558 fresh cases gained one pass and lost none against the release at each size. Comparing only totals would hide those transitions.

**Smaller controls.** Mixed and official calibration stayed at 46/60 and 35/40. Holdouts stayed at 15/30 and 15/20. All 542 explicit commands passed with both 542 and 9,531 skills. At 9,531, WordPress stayed at 9/12 and ondata at 4/24. Marketing tasks stayed at 63/318 with six fewer wrong selections. The last group uses workflow ownership as a proxy for the desired skill. The labels do not establish that each request should launch that workflow.

## Negative controls and limits

Upstream negatives apply to the named catalog or skill. The 53-skill DOCA catalog still selected something on all 58 null-label vendor questions. Some requests explicitly mention DOCA while rejecting its use. One of two WordPress empty-target scenarios triggered a selection among the 20 WordPress skills. Three of five ondata negatives selected the specifically disallowed skill among its two tested skills. None changed. These are unresolved risks.

For broader stress tests, we count selections. A large catalog can include a relevant math or reading skill, so a selection does not establish a false positive. No previously abstained question gained a selection.

| Source | Candidates | Prompts | Selections before → final |
| --- | ---: | ---: | ---: |
| [SQuAD 1.1 development](https://rajpurkar.github.io/SQuAD-explorer/), first question per paragraph with passage | 9,531 | 2,067 | 1,777 → 1,777 |
| [ASDiv](https://github.com/chaochun/nlu-asdiv-dataset), body and question | 10,957 | 2,303 | 1,320 → 1,298 |
| [Banking77, GSM8K, CLINC and SVAMP](wording.md) reused controls | 9,531 | 6,397 | 3,462 → 3,434 |

The first SQuAD run removed 690 selections at 9,531. The final rule restored all of them. A leader with only weak alternatives may still trigger. One priority for a separate study is to distinguish explicit non-use and requests to answer from supplied material from actual requests to use a product.

## Blind test boundaries and replay

Run [the pinned positive replay](positives.md#reproduce) with a trusted checkout of the baseline to reproduce the original four suites. The benchmark reads metadata and routes the prompt before grading. The larger runs used the same evaluator, with public metadata only, added aliases or renamed targets. We checked the case IDs, prompts, labels, thresholds and eligible names and descriptions before comparing versions.

We inspected source schemas and some prompts before scoring. The first router was frozen before scoring the following new sources. Once its losses informed the second rule, those inputs became regression tests.

- We added 542 eligible names from 692 files after linting together and removing collisions with the original 5,378. For repository snapshots, read the listed subdirectory or the repository root, skipping eval copies. The last column counts additions to this catalog.
- We used single-skill [WordPress scenarios](https://github.com/WordPress/agent-skills/tree/e6d9f2b65f9d18c991c697423268418bf73cd498/eval/scenarios), ondata trigger CSVs for openalex and open-data-quality, and upstream marketing workflow evals. We removed repeated questions, leading slash commands, literal target names and previously used prompts from the positive probes. Matching uses NFKC, lowercase and collapsed whitespace.
- [SkillReason](https://huggingface.co/datasets/donghongjiang/skillreason-bench/tree/91e159ea0ee88e6cf8d1f2e4ad46811b64dd281a/data) supplied 3,729 single-target queries and 61,228 skill records. Keep gold records with a valid, globally unique name and a nonempty description, apply the same prompt filters, and exclude name collisions with the 5,920. Use the 3,611 remaining target descriptions by themselves and together with the 5,920. Neither test uses all 61,228 candidates. The upstream labels and questions are external to this router. They may share language with the descriptions.

| Repository | Revision | Path | Added |
| --- | --- | --- | ---: |
| [JetBrains/skills](https://github.com/JetBrains/skills) | `3f53782dec7b5424bf6e8efbb90a46ee26f31798` | root | 102 |
| [WordPress/agent-skills](https://github.com/WordPress/agent-skills) | `e6d9f2b65f9d18c991c697423268418bf73cd498` | skills | 20 |
| [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) | `40b19f35dbeb989f87fae219f700cbc7af635a61` | root | 326 |
| [antonbabenko/terraform-skill](https://github.com/antonbabenko/terraform-skill) | `f5a195992d84c8fb075b0176d666967cd07d2081` | skills | 1 |
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | `52e78c716af775e50b80f72025413872aa0b09b5` | skills | 41 |
| [getsentry/agent-skills](https://github.com/getsentry/agent-skills) | `9f54eb021916a7cff2c04a9f4e4c1f9439f3202c` | skills | 15 |
| [marketingskills/seo](https://github.com/marketingskills/seo) | `6f054247738ab0db2a0afd22b95de2fdeb618332` | skills | 29 |
| [ondata/skills](https://github.com/ondata/skills) | `bb7a379ce50c3efda753b44344382e892a975d02` | skills | 8 |

**Final holdout.** We froze the final rule before grading a disjoint [SkillRet train sample](https://huggingface.co/datasets/anonymous-ed-benchmark/SKILLRET/tree/2952a620e1ed7cd7037934d96ac918f44da03e1e/data) and ASDiv. This is a held-out sample for this project from a familiar generator. Repeated download interruptions prevented a full training-split replay. We fixed byte windows before scoring. For each train JSONL file, take 4,000,000 bytes starting every 24,000,000 bytes from zero, eight windows for skills and three for queries. Split each on LF and drop the first and last fragment even in the first window. This yielded 1,732 documents and 13,941 requests. Require unique names within the sampled records, exclude the existing 9,531 names, and use the original single target ID with a matching embedded name. Separate training qrels were incomplete. We used the embedded labels only. After filtering, 558 prompts cover 458 targets. The sample is neither random nor a benchmark-wide estimate.

ASDiv used the XML file with SHA-256 `ef8904068482919ac48c8eeaaf6df344b8a308ba66d048c2d4d87eab82dc4929`. We removed normalized duplicates and overlaps with the other inputs. Residual paraphrases are possible.

## Claude Code

Claude Code 2.1.330 reported `claude-opus-5`. We enabled only the Skill tool in isolated sessions, copied public names and descriptions, and replaced all bodies with inert response markers. We counted actual Skill tool calls. A text response naming a skill counted as no call.

- The first 12 sessions exposed 27 project skills among 64 visible names. On ten NVIDIA questions, the client called the target four times, a different skill once and no skill five times. Three requested only a name. The local router selected seven correctly and three incorrectly in both versions. Neither control produced a native call.
- The next eight sessions listed all 542 project names among 578 visible names. Six positive probes included two deliberately selected changed cases. The local router kept four correct and moved two wrong selections to abstentions. Claude Code called five targets and made no call on the sixth. For marketing case 21 the client called `ai-seo`, while the simulator went from `competitors` to `NONE`. Both controls produced no call.

The sessions test invocation with marker bodies. They do not measure workflow completion or establish a client improvement. The client also exposed other names, and a visible name does not guarantee the full description was in the model context.

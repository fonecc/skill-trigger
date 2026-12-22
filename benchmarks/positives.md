# Independent positive cases and paired local results

In the 5,378-candidate replay, 1,245 of 2,197 questions selected the upstream target. Of 950 wrong selections, **684 had a target that already cleared the cutoff**. Lowering the threshold cannot by itself fix the ordering of those candidates. The other two failures were misses.

This round changed the evaluator and reports. The local router stayed byte-identical (SHA-256 `f3141c4e3fee3e6ad65d5536c2dd465cd10ea97d9c90add9c6c182b9ae256c9d`). All 4,394 decisions and scores across the four runs matched the pre-change working copy. The numbers below describe the simulator, not a client-wide success rate.

## How independent are the positives?

We froze the working copy and used labels supplied outside skill-trigger. We inspected source schemas, descriptions and two DOCA prompts for the client sample before scoring. We did not derive the answers from the router or tune it on this set. This was a first-use, label-blind routing test. Reuse makes these regression cases.

- The [NVIDIA DOCA](https://github.com/NVIDIA/skills/tree/6082b69f5fc93f713e7a5a59f6a54708e34bb82d/plugins/nvidia-doca) and [TAO Toolkit](https://github.com/NVIDIA/skills/tree/6082b69f5fc93f713e7a5a59f6a54708e34bb82d/plugins/nvidia-tao-toolkit) bundles contain explicit `expected_skill` labels. Of 521 rows, 463 specified a skill and 459 had eligible targets. We ignored null labels because their scope need not extend to unrelated catalogs. We kept 375 queries for 133 targets.
- [SkillRet](https://huggingface.co/datasets/anonymous-ed-benchmark/SKILLRET/tree/2952a620e1ed7cd7037934d96ac918f44da03e1e) provides synthetic test queries and separate relevance judgments. We verified the two label sources agree. Of 4,392 requests, 2,143 had exactly one positive ID and 1,826 had an eligible target. We kept 1,822 queries for 1,589 targets. This is a metadata-only test. The source descriptions may be closely related to the generated requests.
- The [replay](positives.mjs) uses just the prompt when routing. It excludes every copy of a repeated question across the two inputs, previous [SkillRetBench](wording.md) queries, leading slash commands and prompts containing the literal target name. Comparison keys use NFKC, lowercase and collapsed whitespace. The final set had zero normalized exact matches with the checked-in benchmark JSON prompts. This cannot rule out paraphrases, partial name hints or repeated templates.
- The 231-skill catalog is what the linter admitted from 237 files in eight projects including [Microsoft Azure](https://github.com/microsoft/azure-skills), [Hugging Face](https://github.com/huggingface/skills), [Netlify](https://github.com/netlify/context-and-tools) and [Remotion](https://github.com/remotion-dev/skills). The 5,147-skill library retains the original names and descriptions from 6,006 SkillRet documents. It removes invalid names, all copies of duplicate names, empty descriptions and collisions with the 231. Each set of prompts runs twice. The two catalog sizes are paired observations, not extra independent questions.

## Where did the expected candidate go?

| Input | Candidates | Correct | Wrong | Miss | Outranked | Below cutoff | No match | Excluded |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NVIDIA | 231 | 283 | 91 | 1 | 77 | 11 | 0 | 3 |
| NVIDIA | 5,378 | 268 | 107 | 0 | 85 | 20 | 0 | 2 |
| SkillRet | 5,147 | 982 | 838 | 2 | 594 | 231 | 11 | 2 |
| SkillRet | 5,378 | 977 | 843 | 2 | 599 | 231 | 11 | 2 |

The last four columns partition **wrong selections only**. `--explain` keeps the outcome code separate from `expectedStatus`. The latter describes evidence about the expected skill, without claiming a root cause. Check the ranked terms, penalties and signals to investigate. On other inputs, a blocked target is `NOT_IN_CATALOG`, an explicit command that skipped the target is `NOT_EVALUATED`, and a qualified candidate can remain unselected on an `ABSTAINED` decision. A negative case has no expected candidate.

The positive audit uses **exact** prompt text, like the evaluator’s request cache. Repeated positive rows count once per prompt, and conflicting groups are set aside before separating recognized commands. The remaining score is diagnostic. Authored paraphrases and scaffold placeholders can remain. No original case or metric is removed.

## What total scores conceal

The baseline below is release 0.2.1 at `e786ab1`, evaluated against the **same** names, descriptions, cutoff, prompt strings, IDs and labels. Its difference from this working copy spans earlier routing work. The immediately preceding working copy had the same outcomes as the current evaluator.

| Input | Candidates | Correct before → now | Fixed | Regressed | Wrong → miss | Miss → wrong | Different wrong choice |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| NVIDIA | 231 | 276 → 283 | 8 | 1 | 1 | 0 | 24 |
| NVIDIA | 5,378 | 260 → 268 | 11 | 3 | 0 | 0 | 39 |
| SkillRet | 5,147 | 981 → 982 | 1 | 0 | 2 | 0 | 1 |
| SkillRet | 5,378 | 976 → 977 | 1 | 0 | 2 | 0 | 1 |

All three lost NVIDIA passes at 5,378 moved from `tao-run-deft-pas` to `skill-retrieval`. The expected targets ranked second, second and fifth. Four requests shared a final instruction asking the assistant to name the applicable skill. In a post hoc check, removing just that instruction changed the group from 1/4 to 4/4 correct. The original prompts remain in the main numbers.

The name bonus stayed at 16.37 in both runs. “Skill” is a stopword and “retrieval” alone matched the rest of the name. The extra wording matched “which” in the competing description and changed the expected skill’s coverage and exclusion penalties. For case 303 the competitor fell from 26.99 to 21.77 and the expected skill rose from 23.10 to 32.16. This identifies an interaction with the wording of the test. It does not justify stripping instructions from real requests.

As a sensitivity check, 214 NVIDIA prompts mention “skill” or “skills” and 159 passed. The remaining 161 had 109 passes. This split was exploratory.

On the 231-skill test the released CLI also produced a real JSON baseline. The current CLI reproduced the same changes by ID. With `--baseline --strict`, any regression or miss becoming a wrong selection fails the check even when the overall accuracy rises. An already wrong selection becoming another error remains visible. A strict comparison checks decisions, not whether two answer keys are equally good.

## Native client and eligibility limits

The [Auth0 activation set](https://github.com/auth0/agent-skills/blob/c2a523e8d96c19899de7f6d2e777141bf0d383e4/evals/activation/cases.json) labels one skill at a time. On its 29 positives, the local router selected Auth0 five times. One of 11 negatives incorrectly selected it. Other selections on negatives are ungraded. Both the released and current routers used the same 27 descriptions. The original Auth0 file is blocked by a quoted emoji field in the local frontmatter parser. We used its name and description separately without changing production eligibility. The [Shopify snapshot](https://github.com/Shopify/agent-skills/tree/6b9ed0552d5116ee33d0e211dfa6681f2f5bdffe) had a leading comment before the frontmatter in all 15 top-level skill files. We excluded those files and the nested test copies.

Claude Code 2.1.330 (`claude-opus-5`) exposed all 27 project skills among 64 visible names. The project copies contained marker bodies. We ran isolated sessions with only the Skill tool enabled and read tool-use events. The first five positives and first five negatives without “Auth0” in the text were paired with two NVIDIA installation and version questions. No project operations were executed.

| First pass | Local, 27 skills | Native calls |
| --- | --- | --- |
| 5 Auth0 positives | 2 Auth0, 2 other, 1 miss | 5 Auth0 |
| 5 Auth0 negatives | 1 Auth0 | 1 Auth0 |
| 2 DOCA positives | 2 correct | 2 correct |

The negative errors differed. The local router picked Auth0 for Kubernetes RBAC. Claude Code picked it for ordinary API rate limiting. Repeating the rate-limiting negative and two authentication positives twice more produced the same calls each time. The six repeats are separate from the first 12. These limited observations do not establish native accuracy.

## Resource use

The evaluator now extracts each failed case’s explanation when its prompt is routed. It discards the full ranking before the next group, preserving input order and one request per distinct prompt. In fresh Node 26.15.1 processes on 375 NVIDIA cases at 5,378 candidates, peak RSS with explanations was 458–463 MiB before and 191–341 MiB after across three runs each. The comparison excludes loading raw SkillRet bodies. All decisions and previous explanation fields on this fixture matched. Peak RSS varies with garbage collection. No timing improvement is claimed.

## Reproduce

Run in Bash from the project root with Node 20 or later. The optional second argument points to a **trusted local checkout**. Its evaluator runs as code. The snapshot directory is data only. Omit the second argument for just the current results. The large JSONL file contains skill bodies, but the replay retains only names and descriptions.

```bash
set -euo pipefail
root=$(mktemp -d)
mkdir "$root/new" "$root/previous"
git archive e786ab1 src | tar -xf - -C "$root/previous"
while read -r repo rev; do
  dir="$root/new/${repo%%/*}"
  mkdir "$dir"
  curl -fsSL "https://codeload.github.com/$repo/tar.gz/$rev" |
    tar -xzf - -C "$dir" --strip-components=1
done <<'PINS'
NVIDIA/skills 6082b69f5fc93f713e7a5a59f6a54708e34bb82d
callstackincubator/agent-skills 59e9d17446a248b21d86f078fcd0bd2d36db1ca4
huggingface/skills a36995947892afcd42e27f168c9d9962f54ff273
microsoft/azure-skills c1ec25e7d32522928a97abf20247435bb4773378
netlify/context-and-tools ad0f24fd0e373f67a7db9d28b9dea81c6ca67aa6
remotion-dev/skills 2d814248b8204fd4ee081ec67a8d334f020a3b88
vercel-labs/agent-skills 18e8440f8e9eebe072fe1617bf19af957e942a97
vueuse/skills 1d68392e1c11b29cfbe95bb116e49889f260eb00
PINS
hf=https://huggingface.co/datasets
base="$hf/anonymous-ed-benchmark/SKILLRET/resolve/2952a620e1ed7cd7037934d96ac918f44da03e1e/data"
for part in skills queries qrels; do
  curl -fsSL "$base/$part/test.jsonl" -o "$root/skillret-$part.jsonl"
done
curl -fsSL "$hf/thaki-AI/SkillRetBench/resolve/4bdbf59b832a5324cb82277e20159f6a9a0153c8/data/skillretbench_queries.json" -o "$root/skillretbench_queries.json"
(cd "$root" && shasum -a 256 -c - <<'HASHES'
1960453e422e4ba01977197580934ca3c02b2ac302dfa9c0d074707d961b7c81  skillret-skills.jsonl
4d07a35f40e597f8468c6dab480c95a1f9b40ecbde80274081ba2e7c643d0f6d  skillret-queries.jsonl
edbfae0b8109de460d54e27e6235b1b47316f34956744db0571ad1b4ddb860af  skillret-qrels.jsonl
e8f28d42a0c059083bbb3e54982b30a33abd9f49242f16642a0031d79a1ce29f  skillretbench_queries.json
HASHES
)
node benchmarks/positives.mjs "$root" "$root/previous"
```

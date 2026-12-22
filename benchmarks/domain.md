# Counting questions and payment intent

With 2,045 candidates, the [local router](../src/router-local.mjs) made 712 prohibited selections on 56,933 new questions before this change and 14 afterwards. Each question ruled out **one** skill. The router still selected some skill 16,715 times. Those other choices have no correctness labels. This experiment cannot estimate overall accuracy.

## Why the previous router selected a specialist

We inspected the [prior replay](wording.md) with 1,767 candidates. These examples are development data now.

- **Scaling.** All 105 SVAMP selections of `qdrant-scaling` shared the adjacent pair “how many”. The only additional matches were “more” alone (73), “more” with “add” (22), “more” with “decision” (8), or combinations involving “too” (2). No runner-up qualified. A smaller winning margin would not have identified these mistakes.
- **Merchant payments.** The 72 Banking77 selections of [stripe-pay](https://github.com/stripe/ai/blob/8d96446740143586ef7f4d88e65873669764ab8b/skills/stripe-pay/SKILL.md) came from 17 intents. Forty earned a phrase bonus and 18 had a qualified runner-up. Users mentioned moving money into their own account, a missing transfer or fees. None named Stripe or supplied a profile handle or network ID. A transfer verb alone cannot establish the provider or the direction of payment.
- **Compliance.** Another 50 banking inquiries selected `pci-compliance` using only card, payment or processing terms. A first attempt required a fixed security vocabulary and lost an upstream workflow about an AOC. We discarded that attempt. Matching specialist terms from the actual description preserves that case.

The three checks run on the lexical winner under the same conditions as the previous wording checks. Scores, cutoffs, explicit commands, exclusions and ranking stay intact. A veto returns `NONE` even when another skill qualified. On a missed positive, `--explain` reports `ABSTAINED` and `WEAK_EVIDENCE`, with the specific cause in the candidate’s `ambiguity` field.

| Cause | Boundary |
| --- | --- |
| `quantity only` | “How many” or “how much” with no name match and only conversational, grammatical or common quantity terms in common. A matching subject such as “nodes” is independent evidence. |
| `merchant payment` | Applies to a single-word provider followed by `-pay`, `-send` or `-transfer` whose positive text describes sending funds or transferring money and names that provider’s business or merchant. Require a provider or typed identifier, a merchant or recipient cue and a compatible action such as paying, verifying a recipient or previewing a transfer. Questions about fees, status or failure can veto the choice. |
| `payment compliance` | For a compliance skill mentioning PCI DSS, card, payment and processing words plus conversational wording alone are insufficient. |

These are English heuristics. An unfamiliar recipient name, a terse follow-up, or a payment instruction that also asks about fees may be declined. Other skill naming schemes can evade the checks. A local selection does not authorize a payment.

## Development replay

The counts below include **any** selection, using the previous stress-test convention. Some selections can be useful. We did not count these prompts again as independent tests.

| Source | Prompts | Before → after at 1,767 |
| --- | ---: | ---: |
| GSM8K | 1,319 | 474 → 448 |
| Banking77 | 3,080 | 920 → 795 |
| SVAMP | 1,000 | 245 → 102 |
| CLINC | 1,000 | 285 → 276 |
| Total | 6,399 | 1,924 → 1,621 |

All 105 scaling, 72 payment and 50 compliance cases became abstentions. The 125 changes on Banking77 also include three agent-team selections. The 143 changes on SVAMP include 34 agent-team and four merchant-payment selections.

## Independent questions

We froze the first revision before scoring these prompts. [Bitext retail banking](https://huggingface.co/datasets/bitext/Bitext-retail-banking-llm-chatbot-training-dataset/tree/3e3621092fc6baaf7f53ceb6f091c60ae99acb67) and [customer support](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset/tree/430d1a89bd93bd1fa23c16f29dd53e73f0087443) are synthetic and contain many related templates. We used only the instruction. We restored the variables in [Geography](https://github.com/jkkummerfeld/text2sql-data/blob/master/data/geography.json) and used the question alone for [AQuA](https://github.com/google-deepmind/AQuA/blob/26b64ed1f22208c6742f47df547dfd65088ec30d/test.json). These last two sources produced only one scaling selection each time the catalogs were tested. We then added the entire [DROP development split](https://github.com/allenai/allennlp-website/blob/master/drop.html) as a supplementary test, using questions without passages. We kept the same revision for this first pass. A later correction for explicit recipient handles left every benchmark selection unchanged on replay.

The 56,933 questions are unique after lowercasing, trimming and collapsing whitespace. Four Bitext overlaps with Banking77 and CLINC were removed. We found no further normalized exact matches against the previous delivery, competition, intent and direction prompts. This check cannot rule out paraphrases. We assigned the prohibited target ourselves. The original datasets contain no Skill routing judgments.

| Source | Prohibited choice | Rows | 1,767 before → after | 2,045 before → after |
| --- | --- | ---: | ---: | ---: |
| Retail, excluding `make_transfer` | stripe-pay | 24,091 | 237 → 0 | 167 → 0 |
| Support | stripe-pay | 24,264 | 7 → 0 | 0 → 0 |
| AQuA | qdrant-scaling | 254 | 0 → 0 | 0 → 0 |
| Geography | qdrant-scaling | 877 | 1 → 1 | 1 → 1 |
| DROP, supplementary | qdrant-scaling | 7,447 | 670 → 22 | 544 → 13 |
| **Total** | | **56,933** | **915 → 23** | **712 → 14** |

At 2,045 candidates, all 167 retail changes for `stripe-pay` involved cancellations of loans (81), mortgages (72) or transfers (14). The 13 remaining DROP scaling selections also shared “one” or “ones” (10), “Howe” (2) or “someone” (1). The Geography case shared “one”. We left these for future validation. Across all skills, selections fell from 12,705 to 11,656 at 1,767 candidates and from 17,643 to 16,715 at 2,045. A large number of unrelated selections remain possible.

**Cost of abstaining.** Another 997 distinct Bitext prompts actually requested a transfer. None specified Stripe, a profile handle or a network ID. Selections of `stripe-pay` fell from 596 to zero at 1,767 and from 420 to zero at 2,045. These changes could include missed opportunities in a client with account context. They are excluded from all improvement counts above.

## Positive controls and regressions

We scanned 411 skill files from ten snapshots after excluding six nested fixtures. The original layouts yield 250 eligible skills. We simulated installing the 14 [Paddle](https://github.com/PaddleHQ/paddle-agent-skills) and 17 [Paytm](https://github.com/paytm/paytm-agent-skills) skills in folders matching their declared names. This changes only the benchmark’s directory-name input to lint. Nine sources then contributed 281 eligible skills, including 278 names absent from the 1,767 base. The 71 Zime files remained ineligible. The production parser and eligibility rules stayed unchanged.

- In both the 281 and 2,045 catalogs, all 281 explicit commands passed. [Confluent](https://github.com/confluentinc/agent-skills/tree/e127e024075414d3dcf06a33f5dfd9306d99ca98/skills) provided 225 workflow prompts, 197 distinct. We used each enclosing skill as a proxy label because two bundles use shortened names. Both routers had 121 correct, 73 wrong and three missed at 281, and 117 correct, 77 wrong and three missed at 2,045.
- In a separate metadata-only check, we parsed the Zime files and Anthropic’s math-olympiad with Ruby’s safe YAML loader. Their 72 names and descriptions plus the mixed catalog gave 2,117 candidates. Both versions selected 16/16 Zime trigger labels, 179/189 distinct eligible Zime workflow proxies and 7/10 math positives. Both selected the math skill on 1/10 of its negatives. This bypasses file eligibility and is excluded from the main replay.
- The [Qdrant workflows](https://github.com/qdrant/skills/tree/489d3eb7fbd5648eada66c102876733e84aaf0bf/evals) include 18 scaling proxies. Both routers got 8/18 at 1,767 and 2,045. At 2,661, SkillRetBench retained 539/804 correct. Finch at 1,767 stayed at 14 correct, 109 wrong and 29 missed. The 303 upstream workflows at 1,767 kept 147 correct. One wrong payment selection became a miss.
- Paired instrumentation checked 212,546 calls across delivery, competition, direction, intent, scale, cross-check, routing regression, language, database, comparison and ecosystem suites. All scores and cutoffs matched. All 2,737 changes went to `NONE`. No previously correct positive was lost in the labeled replay. Counts include repeated prompts, multiple catalog sizes and stress variants. For the ecosystem benchmark we verified archive revisions in place of Git checkouts. As in the previous replay, we verified the full set of 1,614 files under GitHub’s skills directory against the pinned tree after the archive download was capped. This does not establish zero loss on unseen requests.
- With Node 26.15.1, 1,767 preindexed candidates, explanations off and 4,399 GSM8K and Banking77 requests, median time was 850 ms before and 851 ms after. We ran the previous, current, current and previous versions in fresh processes, with two warmups and seven measured sweeps each. The small difference overlaps run-to-run variation. No runtime dependency was added.

## Additional merchant checks

After the first blind run, we tried 16 constructed requests with the official Stripe descriptions in the 26 and 2,045 catalogs. All 16 picked `stripe-pay` before this round. The first revision picked it nine times. In particular, it missed all four requests with an actual `@handle`, a form the [upstream skill](https://github.com/stripe/ai/blob/8d96446740143586ef7f4d88e65873669764ab8b/skills/stripe-pay/SKILL.md) documents. We added a narrow recipient cue for a handle following an action or “to”. An isolated handle or email address does not establish a provider.

The final result was **13 selected, three abstentions** in both catalogs. All four handle cases recovered. The remaining requests referred to the recipient only by a company name such as Northwind LLC. They could be legitimate transfers, so we count them as a potential recall cost. These are constructed checks outside the independent replay. This is why the unchanged correct counts on the benchmark alone do not establish zero regression.

## Claude Code

Claude Code 2.1.330 ran ten constructed prompts in separate sessions with 26 project skills visible among 63. Only the Skill tool was enabled. The project skills contained harmless markers. We checked actual tool calls. No funds moved and no database operations ran. This tests client behavior independently of the local router.

| Requests | Local before → after | Native calls |
| --- | --- | --- |
| Two arithmetic questions | 2 scaling → 0 | None |
| Bank funding, missing transfer and fees | 3 payments → 0 | None |
| Cluster capacity and slow vector queries | 2 scaling → 2 | 2 qdrant-scaling |
| Agent payment capability and transfer preview | 2 payments → 2 | 2 stripe-pay |
| Verify a recipient before sending | stripe-pay → stripe-pay | stripe-directory |

The last two skills both cover recipient lookup. The client sample is too small to estimate accuracy. No local rule was installed into Claude Code.

## Reproduce

Prepare the five directories in the [wording replay](wording.md#reproduce), then run the following from the repository root in Bash. The optional sixth directory contains only benchmark inputs. No downloaded skill code is executed.

```bash
set -euo pipefail
domain=$(mktemp -d)
while read -r repo rev folder; do
  mkdir "$domain/$folder"
  curl -fsSL "https://codeload.github.com/$repo/tar.gz/$rev" |
    tar -xzf - -C "$domain/$folder" --strip-components=1
done <<'REPOS'
PaddleHQ/paddle-agent-skills 26447d6b3047df10ff32e2fc1699b112ebbead7a PaddleHQ
Snowflake-Labs/cortex-code-skills 53aff3102d5c894b3be0df486812290d17b976d7 Snowflake-Labs
airwallex/airwallex-marketplace 9e1c761b1520a613859f4856eb692526c47b656f airwallex
anthropics/claude-plugins-official c9308d8f85c0dd11919e9c9620743e5246980241 anthropics
cockroachlabs/cockroachdb-skills e14e86d23ce8ee2e7e40a34ce2944c2502b6eadd cockroachlabs
confluentinc/agent-skills e127e024075414d3dcf06a33f5dfd9306d99ca98 confluentinc
paytm/paytm-agent-skills c68e0b289cc56d5f9885e85ef887a7c80019ebd4 paytm
timescale/pg-aiguide 973ba41773a676669857252c3d84e650e66fcf4b timescale
twilio/skills 10beb411cb5ddcecc016a9c740906a4f521cbcde twilio
zime-ai/zime-gtm-skills 7a8a9ba72d15392bd167f58e41a83cba55edbaff zime-ai
REPOS
data=https://huggingface.co/datasets/bitext
curl -fsSL "$data/Bitext-retail-banking-llm-chatbot-training-dataset/resolve/3e3621092fc6baaf7f53ceb6f091c60ae99acb67/bitext-retail-banking-llm-chatbot-training-dataset.csv" -o "$domain/retail.csv"
curl -fsSL "$data/Bitext-customer-support-llm-chatbot-training-dataset/resolve/430d1a89bd93bd1fa23c16f29dd53e73f0087443/Bitext_Sample_Customer_Support_Training_Dataset_27K_responses-v11.csv" -o "$domain/customer.csv"
raw=https://raw.githubusercontent.com
curl -fsSL "$raw/google-deepmind/AQuA/26b64ed1f22208c6742f47df547dfd65088ec30d/test.json" -o "$domain/aqua.json"
curl -fsSL "$raw/jkkummerfeld/text2sql-data/master/data/geography.json" -o "$domain/geography.json"
curl -fsSL https://s3-us-west-2.amazonaws.com/allennlp/datasets/drop/drop_dataset.zip -o "$domain/drop.zip"
(cd "$domain" && shasum -a 256 -c - <<'HASHES'
b20ad8ed357029c9efa49aa64434729f624591850f66b1137cabcc0e45273c1b  geography.json
39d2278a29fd729de301b111a45f434c24834f40df8f4ff116d864589e3249d6  drop.zip
HASHES
)
python3 - "$domain" "$evidence" "$wording" <<'PY'
import csv, json, pathlib, sys
base = pathlib.Path(sys.argv[1])
seen = {' '.join(json.loads(s).lower().split()) for s in (pathlib.Path(sys.argv[2]) / 'bank.jsonl').open()}
for prompt, _ in json.load((pathlib.Path(sys.argv[3]) / 'clinc.json').open())['oos_test']:
    seen.add(' '.join(prompt.lower().split()))
for name in ['retail', 'customer']:
    with (base / (name + '.csv')).open() as src, (base / (name + '.jsonl')).open('w') as out:
        for row in csv.DictReader(src):
            prompt = row['instruction']
            key = ' '.join(prompt.lower().split())
            if key not in seen:
                seen.add(key)
                print(json.dumps([prompt, row['intent']]), file=out)
import zipfile
with zipfile.ZipFile(base / 'drop.zip') as archive, (base / 'drop.jsonl').open('w') as out:
    data = json.loads(archive.read('drop_dataset/drop_dataset_dev.json'))
    for passage in data.values():
        for qa in passage['qa_pairs']:
            prompt = qa['question']
            key = ' '.join(prompt.lower().split())
            if key not in seen:
                seen.add(key)
                print(json.dumps(prompt), file=out)
PY
node benchmarks/delivery.mjs "$ecosystem" "$delivery" "$scale" "$evidence" "$wording" "$domain"
```

For the paired replay keep the benchmark files identical and change only `src/router-local.mjs`. The SHA-256 values were `376ac4953f5badc26387c1b6ca15dd5248aee2771c026f4eba37489cc5fce433` for the baseline, `d7106a1bc4eda7751a901505296f2915411661ea6de3b43c28487159a02dd6ef` at the first blind run and `f3141c4e3fee3e6ad65d5536c2dd465cd10ea97d9c90add9c6c182b9ae256c9d` for the final working copy. The table’s `rejected` column for the five new negative sets includes any selection other than the prohibited target.

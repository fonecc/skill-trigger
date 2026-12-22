# Large-catalog regression benchmark

These offline runners add 77 pinned snapshots to the ten in the [ecosystem benchmark](ecosystem/README.md). Four individual converter descriptions come from two more repositories. Client observations were collected separately.

## Reproduce

Run in Bash from the project root. Download the public archives once into a fresh directory. The offline runner needs Node 20+ and Ruby with Psych to read Microsoft's scenario YAML. The CLI has no Ruby dependency.

```bash
root=$(mktemp -d)
(
  set -eu
  snapshot() {
    local owner=${1%/*}
    mkdir "$root/$owner"
    curl -fLsS "https://codeload.github.com/$1/tar.gz/$2" -o "$root/$owner.tgz"
    tar -xzf "$root/$owner.tgz" --strip-components 1 -C "$root/$owner"
  }
  snapshot cloudflare/skills 632f781b4a1f889050af7dbf70e83375135ba1ad
  snapshot supabase/agent-skills c9be0e931b7930f7d02126d04774d904c381e7d7
  snapshot expo/skills 759923e0f388dbdab41d014a47fbf87a74bf6621
  snapshot getsentry/skills c6bfe453920f579a497019f3b03e8adbf182c32d
  snapshot stripe/ai 8d96446740143586ef7f4d88e65873669764ab8b
  snapshot microsoft/skills a50fc3f32c922763fef923d8ce4623fd5badbf73
  snapshot github/awesome-copilot ff621dadd3b03a0494ee6cc1ed6a51972288839f
  snapshot firebase/agent-skills 6bacac67107360520b53232f54c1cd44e373a813
  snapshot prisma/skills 76973cd0a86111a590b20fa3a2f7549b2eba0988
  snapshot neondatabase/agent-skills 49da82f58bd3e9d5dd843129597d34393cb7a0c8
  snapshot resend/resend-skills e37e4c923229999704626da79891910c1e28a9b8
  snapshot browserbase/skills bac30e266488dc133cb8fa6d45638a05600acfe4
  snapshot sanity-io/agent-toolkit 28fe93318e5017f51b8e867afd8236745be93db5
  snapshot langchain-ai/langchain-skills 0bcf6cae1656b34312d653cbed319982fee79e46
  snapshot redis/agent-skills 74708dab4b3f81a9845803c3f642a4f7d443af69
  snapshot better-auth/skills 20c9e88a5c007461a703f1c213572b073196113e
  snapshot vuejs-ai/skills 198f0cd8f7f9c0a3d9b566ccc16de6677519ee78
  snapshot hashicorp/agent-skills 5e30fa5c867ba6777c37e4206babfd08049c396f
  snapshot elastic/agent-skills de813e531355b243860a66a94565fd36a49012e2
  snapshot docker/skills 8dda0341f9789928a2bc94d76b5fa822500ad830
  snapshot sveltejs/ai-tools 32e081d9b0e5f444bbdfda1cdad6a67a57275692
  snapshot mongodb/agent-skills 8ac2ad547e92e29c2c4e4ceb692088a214e14967
  snapshot clerk/skills 2daa3320d35ce7093159b0abbd7bef37fd2da871
  snapshot datadog-labs/agent-skills 372b6edd884d134670e8c7a88f9d12deb3d3d4f3
  snapshot posthog/skills cc9dc747d550cde053626bc236678b1d3e4a4bad
  snapshot angular/skills 335ec6bd618c6b984779d5836a35c17b93c8c044
  snapshot antfu/skills 33347c73b1227a4e15ee653fc4d617ac2e820b86
  snapshot flutter/skills 4525385100af3536abbe04230bcf2fea265ae56d
  snapshot denoland/skills d5f6ace6b113aee71ba5286612fa1bde34c7d102
  snapshot ClickHouse/agent-skills 1b0fead245915cea4521b5dd1afc880401e32dfa
  snapshot tursodatabase/agent-skills 34ced52fd1bd32e802622126e299cfa886d68441
  snapshot dbt-labs/dbt-agent-skills b8facde20b7a92c40ce3e6b86b71c4b92aa44040
  snapshot grafana/skills 8fb72a527961f05e708f53d2a0500709e12d7970
  snapshot upstash/skills 4fcdc7236fc3ca415bcf5e6e7e7aac0623147048
  snapshot pinecone-io/skills 1ff313d07ed727fc0f788b72850ba3d5c22c9ef0
  snapshot qdrant/skills 489d3eb7fbd5648eada66c102876733e84aaf0bf
  snapshot weaviate/agent-skills 469d94e85d5df8e8dfdcafe6ec3a896b0debe8e1
  snapshot planetscale/database-skills f6ed002d03084cb39c01d1d58904d47a36f5322a
  (
    root="$root/intent"
    mkdir "$root"
    snapshot luzmo-official/agent-skills f50f25f4ab84937f0ef87996e9d231f8d5409acf
    snapshot Redth/skills 3e63ba17cd95402fa086fec07293664e4bfd68d4
    snapshot dotnet/skills 33c0c744b09ba5c8c0f73b0ec12cbedbc8806412
    snapshot elevenlabs/skills 0b96c4747da23706eb3dcd1a305f3424417d3c10
    snapshot triggerdotdev/skills 393572538445ed9bc9a9650b9c09123f3e9eddcd
    snapshot google-labs-code/stitch-skills 10b1e077b1f59054af29a3bce87988741f4784e3
    snapshot railwayapp/railway-skills a4064f24f16d856f74d4183abacb876533776c82
    snapshot owid/skills 0d330b15c64396b8bb8924d606603def21a22a9c
    snapshot gamedev-skills/awesome-gamedev-agent-skills 2edd54a2af7234030770e862b155057df79988be
    snapshot air-gapped/skills bb9e22e7a9a9ba8c01c8f7ce7101309c9c3aba58
    snapshot johnie/skills 000d205ecf301e166ed6b0193c183cff05de011b
    snapshot danielscholl/claude-sdlc 2c9391e6c0c67b37e915baecde18b874b2d02d4e
    snapshot awslabs/agent-plugins 166915af63c9d3eb7e966c810845cb14e599eb3b
    snapshot M2LabOrg/agent-skills 236fd6fecf7c5e31a241620b767c776fdf6aa67a
  )
  (
    root="$root/competition"
    mkdir "$root"
    snapshot ericrisco/rsc-harness 4cce38c09584b715dbc50847ea0c75a9520145f9
    snapshot sananthanarayan/skilldrop 1cd9c15f90117e9b8be6b73202867fd390d7bc14
    snapshot erning/agent-skills 3dee9e8173df392609fc90c1876adad60f25444f
    snapshot forjd/better-writing c3eadd01615715677546d84359f32db36d3b91bc
    snapshot milojarow/jev-skills d2dc85b7b56e16e92cd20369e5506c8c46d8026c
    snapshot gabrielcoelhocruz/jev-skill-router 153f768bcc48f41556626cd163877583a08aa8c5
  )
  (
    root="$root/direction"
    mkdir "$root"
    snapshot danielsogl/skills 63095ae4bf894465f6c1279a07a5e226377f5502
    snapshot anthropics/knowledge-work-plugins cda82fc853026cda5cfac488ea6d931cf5c89859
    snapshot MystenLabs/skills e0b80b8dfa18c788d0866846d67864bf2407b653
    snapshot luongnv89/skills 6d56d24c2fe56faa03cf0406aefbf0724bfbf608
    snapshot vercel-labs/skills fbf1a44bbc4ba991ba6efdba08580f82dbbb8c75
    snapshot chenhunghan/jira-skill bf9c95e275ade1765d463106fa43ed8dc7104eea
    snapshot Xaaalera/claude-skills 665b927693d2c076e26d6f4aa33a2e69d2d1bf5e
    snapshot dzivkovi/claude-skills 7f4dd56a4d444def6a59aa89e7c112f076fee434
    snapshot n8n-io/skills 626f50fdf2934116eea2c5469339e03d2d524e83
    snapshot google-labs-code/design.md 326ec860e51fce0241ce4d750df0fe880a374759
  )
  format() {
    mkdir -p "$root/formats/$1"
    curl -fLsS "https://raw.githubusercontent.com/$2/SKILL.md" -o "$root/formats/$1/SKILL.md"
  }
  format pdf-to-markdown zocomputer/skills/f8fc02bb76fa59813b9b5de6fd0c2719cb48da17/Official/zo-pdf-to-markdown
  format epub-to-markdown zocomputer/skills/f8fc02bb76fa59813b9b5de6fd0c2719cb48da17/Official/zo-epub-to-markdown
  format baoyu-markdown-to-html jimliu/baoyu-skills/bf1ff076e25f8da4a339eb1c8cf03361fea5ea4c/skills/baoyu-markdown-to-html
  format baoyu-url-to-markdown jimliu/baoyu-skills/bf1ff076e25f8da4a339eb1c8cf03361fea5ea4c/skills/baoyu-url-to-markdown
  root="$root/additional"
  mkdir "$root"
  snapshot databricks/databricks-agent-skills 84a813e4d64a0774d4bf37d661c212c805dc02f7
  snapshot aws/agent-toolkit-for-aws 5d2722dbbd536429fd00a567baf32bd084078f7a
  snapshot algolia/skills 476d5c32dd249940ab7a7ded3330d9cfb0199ac3
  snapshot langchain-ai/langsmith-skills 187067bffc807f081db6a302317e33ada331dabd
  snapshot pydantic/skills 8d3b5aea3737173fce7180cdd79ea8dbe23109d8
  snapshot temporalio-labs/temporal-agent-kit c5094d19d26d386419c67b2dbdd658a5837a992a
  snapshot neondatabase/postgres-skills 63c9c429b5363ab9328bf881b37012fa6ca833b1
  snapshot databricks-solutions/ai-dev-kit 076437eb3121adb425b33905ea6525d03cd51f61
  snapshot langfuse/skills e2b82c9d6b83520c1cba5476c98b3f9973f0d42d
)
node benchmarks/scale.mjs "$root"
node benchmarks/routing-regression.mjs "$root"
node benchmarks/cross-check.mjs "$root"
node benchmarks/language-and-feedback.mjs "$root"
node benchmarks/database-routing.mjs "$root"
node benchmarks/intent.mjs "$root/intent"
node benchmarks/competition.mjs "$root/competition"
node benchmarks/direction.mjs "$root/direction" "$root/formats"
```

For the additional 24 checks across separate catalogs, run `node benchmarks/cross-check.mjs "$root" "$ecosystem"` with the [ecosystem checkouts](ecosystem/README.md#reproduce) as the second argument. Keep these roots separate because both contain Microsoft snapshots. Run `node benchmarks/database-routing.mjs "$root" "$ecosystem" "$root/additional"` for the 1,430 and 1,616-candidate command replays, MongoDB comparisons and additional workflows.

To compare the original router using the same evaluator and inputs, run this in the same shell with the repository history available.

```bash
mkdir -p "$root/before/benchmarks"
cp -R src "$root/before/"
cp benchmarks/scale.mjs benchmarks/routing-regression.mjs "$root/before/benchmarks/"
git show e786ab127ade2bac41fede98e3b582a7c8750cbd:src/router-local.mjs > "$root/before/src/router-local.mjs"
node "$root/before/benchmarks/scale.mjs" "$root"
node "$root/before/benchmarks/routing-regression.mjs" "$root"
```

## Task and SDK regression results

Each round compares the same inputs before and after a change, using a saved working copy of the previous round. The Git command above recreates the original baseline only. Rows overlap across catalog sizes.

### Ninth round · Cross-format deliverables and multi-step tasks

The [deliverable comparison](delivery.md) covers three additional skill repositories, four external office datasets, source exclusions, coequal outputs and two native clients. It reports the first blind results separately from subsequent replays.

### Eighth round · Conversion direction and product names

**Decision rule.** Removing “to” and “from” left the same terms for opposite operations. A matching input could then win on its name. The router now checks simple conversion requests against the name and positive description. It preserves bidirectional support, source exclusions, explicit commands and the original cutoff. For a plain audio conversion, a description scoped to writing API code is insufficient. The rule does not translate prompts or infer every file alias.

A product can also match through a verb or a shared stem. On the 273-skill development catalog, all 14 decisions based on the name `make` alone were wrong. The retained rule looks for product wording in the description and weak evidence in the request. It blocked 13 of those 14. A rejected product winner yields `NONE`. In an early version, removing weak candidates before ranking promoted an unrelated SQL skill on a Flask request. We narrowed the source check and stopped promoting runners-up after a product veto.

**Independent inputs.** The [direction runner](direction.mjs) reads ten new repositories with 432 files and 318 eligible names. We fixed the groups before inspecting predictions. The first three rows contain 848 original cases (838 distinct prompts), all unchanged on the first and final replays. We froze the revised rule again before opening two additional groups of workflow inputs from the [competition repositories](competition.mjs). Their catalogs had been used before. The requests had not. Each pair compares the seventh-round router with the final version.

| Upstream cases | Evaluated | Correct positive | Wrong skill | Positive sent to NONE | False trigger | Correct negative |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Explicit trigger labels | 86 | 20 → 20 | 20 → 20 | 3 → 3 | 6 → 6 | 37 → 37 |
| Explicit negative triggers | 117 | — | — | — | 9 → 9 | 108 → 108 |
| Workflow proxy, new catalogs | 645 | 414 → 414 | 207 → 207 | 24 → 24 | — | — |
| RSC capability scenarios | 323 | 192 → 192 | 103 → 101 | 28 → 30 | — | — |
| Skilldrop workflows | 433 | 303 → 303 | 117 → 117 | 13 → 13 | — | — |

Binary negatives forbid only the associated skill. For workflow rows the parent skill is a proxy, and some requests permit other tools. The new catalogs had 23 trigger and 33 workflow cases with unavailable targets. Nine generic `negative` cases lacked an explicit trigger label and were omitted. Skilldrop supplied 497 prompts alongside discovered skills, 433 with eligible parents. No previously correct decision was lost in these rows. The two changes were abstentions. There is no measured gain on the unmodified binary labels.

**Constructed cases.** These reuse inputs and should be counted separately.

| Test | Correct before → after | Wrong active selections | New misses |
| --- | ---: | ---: | ---: |
| Add “A colleague mentioned Jira.” to 196 workflow prompts | 97 → 125 | 99 → 67 | 4 |
| Four one-way Markdown converters, both directions | 4 → 8 of 8 | 4 → 0 | 0 |
| Six converters, 18 positives and six negatives | 16 → 24 of 24 | 8 → 0 | 0 |
| Same 24 requests with 322 candidates | 16 → 24 of 24 | 8 → 0 | 0 |

All 196 prefixed decisions matched the clean prompts after the change. This tests one background phrase. The first conversion probe generated five pairs by name, including `speed-to-lead`, which is a sales workflow. We excluded that pair from the format table. Of four real reverse conversions, three still chose a different Markdown exporter on the first replay. Those examples became regression cases. The final rule checks sibling output formats and the test requires `NONE` for unsupported directions. The follow-up used four additional files from [Zo](https://github.com/zocomputer/skills/tree/f8fc02bb76fa59813b9b5de6fd0c2719cb48da17/Official) and [Baoyu](https://github.com/jimliu/baoyu-skills/tree/bf1ff076e25f8da4a339eb1c8cf03361fea5ea4c/skills). Each unmodified file was staged under its declared name. Zo's original directory names have an extra `zo-` prefix and would be ineligible there. English and Chinese requests use literal format names.

**Regression.** On the previous 4,111 cases, 22 wrong choices became abstentions. No other selection changed. Of those, 13 were Make, four Go, two Stripe, and one each Render, Replicate and Modal. In the 3,162 exact-target RSC rows, active precision rose from 1,418/2,459 (57.67%) to 1,418/2,437 (58.19%). Recall stayed at 1,418/3,139. The 12 previous client prompts went from 11 to 12 correct locally. The 320 bilingual requests retained all selections in separate and merged catalogs. Microsoft SDK, Svelte, MongoDB, explicit-command and intent benchmark totals matched baseline. Reversing the catalogs and enabling explanations preserved the competition and new replay selections.

The mixed and Anthropic calibration sets improved from 40/60 and 28/40 to 46/60 and 29/40. Their earlier holdouts remained at 15/30 and 15/20. On all 39 curated OpenAI skills the five speech cases improved from 3/5 to 4/5. The video voiceover prompt still missed. With only two skills, the reverse choice disappeared but `transcribe` scored 0.48 against a 1.04 cutoff. Catalog size and term frequency affect both scores and thresholds.

Timing used 764 prebuilt candidates and all 1,255 Microsoft inputs, with three warm-up pairs and 15 alternating batches on Node 26.15.1. Median batch times of 277.62 and 275.61 ms are within run-to-run variation.

**Native observations.** We used temporary projects with 15 real descriptions and inert marker bodies. OpenAI supplied the four deployment skills, Linear, Sentry, Playwright, speech and transcribe. Anthropic supplied DOCX, XLSX, PDF and PPTX. Google supplied Gemini API CLI and development. Each prompt ran once per client. For cross-format requests our local label names the final deliverable. Native clients may reasonably read the source first.

| Prompt | Local before → after | Claude Code Skill call | Codex CLI file read |
| --- | --- | --- | --- |
| How do I convert speech to text? | speech → NONE | transcribe | — |
| How do I convert text to speech? | speech → speech | speech | — |
| How do I generate text from speech? | speech → NONE | transcribe | — |
| How do I turn a PDF into a PowerPoint slide deck? | NONE → pptx | pdf | — |
| Sentry is just a placeholder name. How do I create a PowerPoint slide deck? | NONE → pptx | pptx | — |
| How do I inspect a recent production error in Sentry? | sentry → sentry | sentry | — |
| My dog is named Linear. What is a good name for my cat? | linear → NONE | — | — |
| How do I create a new issue in Linear? | linear → linear | linear | — |
| Use the local transcribe skill. How do I convert speech to text? | transcribe → transcribe | transcribe | transcribe |
| Use the local speech skill. How do I convert text to speech? | speech → speech | speech | speech |

Claude Code 2.1.330 exposed 52 skills, including the 15 fixtures, with only the Skill tool enabled and MCP disabled. Codex CLI 0.179.0-alpha.5.1 ran ephemeral read-only sessions with instructions to avoid edits and code execution, read a relevant local skill only if needed, and reply briefly. A dash means no observed call or file read. Neither client executed the local router.

### Seventh round · Candidate competition and abstention

**Decision rule.** With two qualifying candidates, a lexical tie previously went to the alphabetically first name. A single title word could also win through the name bonus and full coverage. We now abstain on unresolved ties. An unpenalized rival with more distinct matching terms can block a leader supported by just one term. For a multi-term leader we additionally require a gap of at most 5%, no title evidence for the leader and title evidence for the rival. Resolved SDK preferences and explicit commands take priority. When the SDK name and description contradict an explicit language request, a missing compatible variant also means abstention. No candidate gets a score boost or a lower cutoff.

**Independent replay.** The [runner](competition.mjs) uses six new repositories and 4,111 external cases. We inspected file structure, label formats and counts before freezing the router. We then scored both versions on the original requests. This is the first test of these inputs in this project. They include synthetic cases written upstream. The baseline is the saved sixth-round working copy. A wrong skill and a miss are separate outcomes below. Each pair reads before → after.

| Inputs | Cases | Correct positive | Wrong skill | Positive sent to NONE | False trigger | Correct negative |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| RSC Harness, direct | 1,804 | 766 → 765 | 548 → 500 | 490 → 539 | — | — |
| RSC Harness, alternatives | 1,358 | 660 → 653 | 566 → 525 | 109 → 157 | 17 → 16 | 6 → 7 |
| Four sources, binary labels | 829 | 354 → 354 | 47 → 45 | 38 → 40 | 42 → 42 | 348 → 348 |
| JEV, English and Portuguese | 120 | 25 → 25 | 4 → 4 | 67 → 67 | 5 → 5 | 19 → 19 |

- The 273-skill RSC catalog includes 1,335 negatives that specify an alternative and 23 that require no selection. We excluded two unavailable external targets. The 3,162 rows include seven repeated requests with consistent labels. Precision among active selections rose from 1,426/2,557 (55.77%) to 1,418/2,459 (57.67%). Positive recall fell from 45.43% to 45.17%.
- The 85-skill catalog uses Skilldrop, erning, better-writing and jev-skill. Only trigger sets for eligible skills count. A binary negative forbids its own skill, so an alternative passes. JEV uses its own 12 names and descriptions, mapping a review request to `NONE`. The two scoring conventions differ. We report precision separately for the exact-target RSC catalog.
- Across all four rows, 91 wrong selections and one false trigger became abstentions. Eight correct choices also became abstentions. Overall correctness fell from 2,178/4,111 to 2,171/4,111. Seven losses had one matching term, including Stripe, Godot and Python. The eighth was a close contest between `analyze` and `tasks`. A post-test check of retaining capitalized names would restore four correct and 20 wrong selections. We kept the frozen rules. Reversing the catalogs and disabling explanations preserved the decisions.

**Regression.** On the 1,145 Microsoft workflow proxy labels, refusing every qualifying pair within 5% would discard 72 correct and 106 wrong choices, excluding explicit commands and reordered SDK results. The retained rules converted 23 conflicting SDK choices to abstentions. Correct selections held at 646, wrong selections fell from 410 to 387, and misses rose from 89 to 112. In the 1,616-candidate replay, 594 of 1,149 were correct both times, with 537 → 510 wrong and 18 → 45 missed. No correct Microsoft decision was lost across the five catalog sizes. The 9,696 intent controls and 6,464 explicit commands passed. The 142-candidate intent replay retained 515 correct positives with 80 → 78 false triggers and 252 → 244 wrong selections.

An early build let the unique database fallback compete against itself. We cleared the stale second place when every original score was below cutoff. All MongoDB trigger results and boundary checks then matched baseline across six catalog sizes. Both Svelte suites retained 12/12. On Node 26.15.1, three timing runs against 764 prebuilt candidates used 11 alternating batches per version after three warm-ups. The median of the three batch medians for 1,255 requests was 255.82 ms before and 253.70 ms after. This small difference is within run-to-run variation.

**Native observations.** To include the [12 client prompts](competition-cases.json) locally, run `node benchmarks/competition.mjs "$root/competition" "$ecosystem"` with the ecosystem snapshots. The 13 descriptions come from OpenAI, Vercel, Google Gemini and Superpowers. The two Vercel deployment descriptions are identical. Our single-selection labels call for abstention on both ambiguous deployment requests. The local router improved from 9/12 to 11/12. Speech-to-text still selected `speech` over `transcribe`.

We kept the names and descriptions and substituted inert marker bodies in temporary projects. Claude Code 2.1.330 had 50 visible skills including all 13 fixtures, only the Skill tool enabled and MCP disabled. It made no Skill call on the two ambiguous requests and invoked the expected skill on the other ten. Codex CLI 0.179.0-alpha.5.1 ran six ephemeral read-only sessions. Both explicit commands read the requested file. No skill-file reads were observed on the two ambiguous requests or the Netlify and Playwright requests. These single observations measure visible tool use. Neither client executed the local router.

### Sixth round · Declined work and quoted text

**Why decisions changed.** A refused task could earn term and phrase bonuses and also veto the intended skill through its exclusions. A quoted string counted as task vocabulary. A negative language cue disabled SDK preferences while the rejected language still earned points. The router now filters clear refusals and the operands of common text operations before scoring. It can honor a complete replacement command. If the winner is explicitly ruled out, it abstains. The score cutoff, weights and eligibility checks stayed fixed.

The baseline is the saved fifth-round router. The [36 development requests](intent-cases.json) use three project fixtures. On these requests, 12/26 active decisions were correct before and 23/23 after. One Chinese pull-request question still ties below the cutoff. Replay this small set from the project root without downloading anything.

```sh
node bin/skill-trigger.mjs test/fixtures/skills --eval "$PWD/benchmarks/intent-cases.json" --explain
```

| Development and synthetic controls | Before | Final |
| --- | ---: | ---: |
| Ordinary requests selected correctly | 11/12 | 11/12 |
| False triggers on refusals or quoted text | 12/12 | 0/12 |
| Correct switches | 1/12 | 12/12 |
| Six bilingual patterns and one direct command per name, 135 candidates | 274/945 | 945/945 |
| Six further bilingual patterns per name, 1,616 candidates | 1,600/9,696 | 9,696/9,696 |
| Correct SDK when one language is requested and another rejected | 84/210 | 210/210 |
| Rejected SDK language selected when no alternative is specified | 50/75 | 0/75 |

The [SDK checks](routing-regression.mjs) apply five wording variants to four Azure families. Both 203- and 271-candidate runs gave the same totals. Of the 50 forbidden choices, 45 were in the same family and five in other families. When only a refusal was supplied, the final router abstained 20 times. The other 55 choices meet the negative constraint but have no positive label. The large-catalog patterns are in [database-routing.mjs](database-routing.mjs). The 6,464 original explicit commands also passed.

**Independent labels.** We fixed the inputs before inspecting decisions. The [intent runner](intent.mjs) scores unchanged upstream requests and generated controls separately. A binary negative rules out the named skill only. In a mixed catalog a different selection therefore passes that negative. The game catalog supplies exact targets including empty sets. Each row compares identical prompts and candidates across versions. Rows reuse requests.

| Original labels | Correct before | First blind run | Final replay | Final false triggers | Wrong skill | Misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First batch, one skill | 345/462 | 344/462 | 345/462 | 74/208 | 0 | 43 |
| Same requests, 135 candidates | 353/462 | 353/462 | 353/462 | 17/208 | 77 | 15 |
| Game development, 82 candidates | 260/357 | 260/357 | 260/357 | 17/48 | 49 | 31 |
| Second batch, one skill | 1,179/1,728 | 1,179/1,728 | 1,179/1,728 | 368/869 | 0 | 181 |
| Same requests, 142 candidates | 1,304/1,728 | 1,304/1,728 | 1,304/1,728 | 80/869 | 252 | 92 |

1. **First batch.** ElevenLabs, Luzmo, Redth and OWID supplied binary labels. The mixed catalog adds .NET, Google Stitch, Railway and Trigger.dev. Metadata checks excluded 164 ElevenLabs cases. Game development supplied 410 prompts, including 53 multi-target cases omitted from single selection. The first run lost a Luzmo positive because a description of an alternative implementation still identified the product. Six generated switches also failed. We narrowed the handling of alternatives and recognized complete remaining commands. The 819 cases then became regression data. The final replay recovered the lost positive and changed one wrong mixed selection to another wrong skill.
2. **Fresh holdout.** Five new snapshots supplied the second batch, including AWS Labs DSQL. We excluded 48 cases without a matching skill. The router was frozen again before scoring this batch. Every original decision was identical to baseline in both catalogs, including failures. We found no measurable general accuracy improvement on these requests.
3. **Stress test.** Each of the 859 positive holdout prompts received an English or Chinese refusal of the next skill in sorted order. On these 1,718 modified inputs, forbidden selections fell from 1,217 to 13, then to zero after handling trailing time qualifiers. Correct selections rose from 455 to 1,030. There were 577 gains, two losses, 478 final wrong selections and 210 abstentions. Both losses were variants of one vLLM task. The refused skill name had supplied a useful product cue. The new results match the clean prompts except for 26 abstentions where the clean winner was explicitly forbidden. After this adjustment, every original holdout decision remained unchanged.

**Regression and cost.** The 320 bilingual cases retained 228 correct separately and 224 merged. A separate 240-case perturbation prepended refusals of other skills to those positives. Correct choices rose from 87 to 161 and wrong choices fell from 151 to 16. One previously correct FigJam task now abstains. The 1,145 eligible Microsoft workflows retained 646 matches, including no losses across the five catalog sizes tested. The original 133 same-family SDK errors remain. MongoDB retained 42/51 positives and zero false triggers on 35 negatives. Both Svelte runs retained 12/12. On Node 26.15.1, 1,255 Microsoft requests against 764 prebuilt candidates took 228.91 ms before and 267.35 ms after, using 11 alternating batches per version after three warm-ups. The extra cost was about 0.031 ms per request on this machine.

**Native clients.** We copied the three fixture names and descriptions into temporary projects and replaced their bodies with inert markers. Claude Code 2.1.330, with only the Skill tool enabled and MCP disabled, invoked the expected skill on four positives and three switches. No Skill call occurred on the five refusals or text operations. Codex CLI 0.179.0-alpha.5.1 ran six ephemeral read-only sessions with permission to read a relevant fixture. Both switches read the correct file. Neither the two positives nor the two negatives showed a skill-file read. The clients made their own decisions. A single observation per prompt cannot establish activation rates or native before/after gains.

### Fifth round · Missed database operations and SDK language selection

The comparison uses the fourth-round router on the same snapshots. The MongoDB and Microsoft failures informed development. We kept the cutoff unchanged and compared individual decisions, including losses on previously correct prompts.

**MongoDB.** Long prompts diluted the few words shared with a description. For example, a choice between embedding an order and keeping it in a separate collection matched only two terms. A collection join matched only one. When no candidate qualifies, the router checks for one unambiguous operation supported by the description. A matching paraphrase receives full coverage and the weight of one phrase. Exclusions, competing interpretations and an existing qualified winner prevent this fallback.

| Upstream trigger labels, one candidate | Correct positives before → after | False triggers before → after |
| --- | ---: | ---: |
| Schema design | 13 → 17 of 25 | 0 → 0 of 13 |
| Search | 14 → 15 of 16 | 0 → 0 of 12 |
| Read-only queries | 9 → 10 of 10 | 0 → 0 of 10 |

Six abstentions became correct triggers. Recall rose from 36/51 (70.6%) to 42/51 (82.4%), with precision of 36/36 and 42/42 on this set. The nine remaining misses include eight schema cases and one text search case. For example, a slow aggregation can also be a query optimization task. Two schema prompts had no lexical overlap at all. The 158 separate MongoDB workflow prompts retained all previous selections, including 83 matches to their parent labels.

**Additional boundaries.** The [26 synthetic cases](database-routing.mjs) labeled `boundaries` informed the final rules. In single-skill tests, correct positives rose from 3/8 to 7/8 and false triggers fell from 4/18 to 2/18. An early version incorrectly accepted an in-memory join, a join that persisted results to CSV, and a poem in mixed catalogs. The final replay preserved every previously correct binary decision across the 86 upstream labels, 36 earlier checks and 26 additional cases in each of six catalog sizes. A SQL table request and a linguistic definition still triggered the wrong specialist in single-skill tests.

**SDKs.** Of 147 same-family errors, 14 switched to the expected language (10 Python, two Java, one TypeScript and one .NET). None switched to `NONE`. All 89 existing abstentions remained. The cues are specific to the leading SDK family. Examples include [Java blob streams](https://learn.microsoft.com/en-us/java/api/com.azure.storage.blob.specialized.blobinputstream?view=azure-java-stable), [Python file share methods](https://learn.microsoft.com/en-us/python/api/azure-storage-file-share/azure.storage.fileshare.sharefileclient?view=azure-python), [JavaScript search options](https://learn.microsoft.com/en-us/javascript/api/%40azure/search-documents/semanticsearchoptions?view=azure-node-latest) and [.NET HTTP handlers](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.delegatinghandler). A bare `client_id`, naming style or unqualified client class cannot select a language.

| Catalog | Microsoft parent matches before → after | MongoDB true triggers before → after |
| --- | ---: | ---: |
| Microsoft alone, 203 | 632 → 646 of 1,145 | — |
| MongoDB alone, 9 | — | 20 → 25 of 51 |
| Database and observability, 225 | — | 18 → 20 of 51 |
| Microsoft, MongoDB and added skills, 400 | 608 → 621 of 1,145 | 18 → 22 of 51 |
| First seven sources, 764 | 620 → 631 of 1,161 | — |
| Fourth round, 1,430 | 590 → 600 of 1,149 | 15 → 17 of 51 |
| All 57 snapshots, 1,616 | 584 → 594 of 1,149 | 16 → 18 of 51 |

No previously correct case was lost in these comparisons. The 35 MongoDB negatives still avoided their respective target in each catalog. The different Microsoft denominators reflect name conflicts and unavailable targets. Of the remaining 133 same-family errors in the Microsoft catalog, 32 targets were below threshold and four prompts had conflicting labels. Adding the expected language recovered 108/133 in a separate diagnostic that uses the answer key. We exclude that result from the reported gains.

**Regression checks.** Five variants of the 1,145 Microsoft prompts added JSON keys, field names or a negated method request. On each variant both routers made identical choices. The additional nine snapshots provided 188 eligible skills and workflow data. Algolia retained 51/97 parent matches. Databricks retained 4/9 available single-target matches, with four more targets absent. All 106 decisions were unchanged in the combined 188-skill catalog (48 matches). Bilingual checks remained at 228/320 separately and 224/320 merged. All 6,464 exact commands selected their target. The Svelte cases remained at 12/12.

**Timing.** With prebuilt routers on Node 26.15.1, 1,255 Microsoft requests over 764 candidates took 227.04 ms before and 223.66 ms after. The 86 MongoDB requests over nine candidates took 1.44 ms and 1.62 ms. These medians use 11 alternating batches after three warm-ups. The differences are small and machine-dependent.

### Fourth round · Database specialists and explicit commands

**MongoDB.** A shared product name could give full coverage to a specialist even when only the environment matched. For instance, the search description mentions the MCP server as a dependency. Installing the server is a different operation. The router now checks for conflicting tasks only when both the skill name and its positive description indicate search, schema design or read-only queries. The cutoff is unchanged. Removing negative prose wholesale lost two correct read requests in development and was discarded.

| Upstream single-skill trigger labels | False triggers before → after | Correct triggers before → after |
| --- | ---: | ---: |
| Search | 8 → 0 | 14 → 14 of 16 |
| Schema design | 5 → 0 | 13 → 13 of 25 |
| Read-only queries | 10 → 0 | 9 → 9 of 10 |

On these 86 development cases, precision rose from 36/59 (61.0%) to 36/36 (100%). Recall stayed at 36/51 (70.6%). All 15 misses remain. A negative label rules out only the skill under test. In the nine-skill MongoDB catalog, false triggers fell from three to zero and true triggers rose from 19 to 20. With 225 candidates, false triggers fell from three to zero and true triggers stayed at 18. The [runner](database-routing.mjs) also includes 18 positive/negative pairs used during development. With one candidate, all 18 positives were retained and all 18 false triggers were removed.

**Named commands.** In the 87-skill Datadog catalog, `/dd-openai-codex-onboarding` matched three of four tokens in the exclusion `costs (use dd-openai-onboarding)`. This penalized the target by 56.25%, dropping its score from 44.979 to 19.678. The neighboring onboarding skill won at 20.066. A recognized command now limits selection to its target and checks exclusions against the arguments alone. A veto or a score below the cutoff returns `NONE`.

| Exact name replay | Before | After |
| --- | ---: | ---: |
| Datadog, slash only | 86/87 | 87/87 |
| Datadog, four command forms | 343/348 | 348/348 |
| Database and observability, four forms | 895/900 | 900/900 |
| All 48 snapshots, four forms | 5,714/5,720 | 5,720/5,720 |

The largest replay linted 1,626 files together and tested each eligible name with `/`, `Use`, `Run` and `Invoke`. Besides the four Codex onboarding cases, `Run dd-agent-install-linux` previously selected the Docker installer and `Invoke prisma-postgres-setup` selected `prisma-postgres`.

Three extra prompts supplied arguments to `/dd-openai-codex-onboarding`. In all three catalog sizes, the Codex usage request selected the target. The OpenAI API costs and existing-account changes returned `NONE`. Both had previously switched to the neighboring skill.

**Cross-checks.** The nine added snapshots supplied 150 files and 129 eligible skills. On 55 Qdrant prompts and 13 single-target dbt scenarios, every selection stayed the same. Matches to workflow labels stayed at 29/55 and 8/13 separately and 31/68 with 225 candidates. Workflow labels are proxies. MongoDB parent matches rose from 79 to 83 of 158 with nine candidates. Four cases improved, three changed to another wrong answer and no previous match was lost. The combined Clerk and MongoDB replay rose from 123 to 126 of 270. Microsoft stayed at 632/1,145 with 147 same-family language errors, Svelte at 12/12, and bilingual cases at 228/320 separately and 224/320 merged.

Search SDKs can manage indexes and write data. Applying the search restriction to them lost correct Upstash deletion, Azure index creation and Pinecone ingestion selections in development. Descriptions identifying an SDK now skip that restriction. The Pinecone case still routes to `pinecone-help` with 1,430 candidates in both versions, although it succeeds with 225.

**Timing.** With prebuilt routers on Node 26.15.1, 1,430 slash commands over 1,430 candidates took 58.01 ms before and 13.35 ms after. The 1,255 Microsoft requests over 764 candidates took 195.65 and 193.52 ms. These are medians of 11 alternating batches per version after three warm-ups on one machine.

**Native clients.** We kept names and descriptions for the nine MongoDB skills and three Datadog OpenAI skills, replacing bodies with inert markers. Claude Code 2.1.330 reported 49 visible skills including the 12 fixtures. Twelve separate print sessions allowed only the Skill tool with MCP disabled. Both onboarding slash commands and the Codex command with arguments returned the requested marker. The nine MongoDB tasks invoked connection, MCP setup, search, read-only querying (SQL translation and aggregation), schema design, query optimization, and the general skill (document update and replica sets).

Local replay on those 12 fixtures improved from one to three matching Datadog commands. For MongoDB it still chose the general skill for connection, SQL and aggregation, and abstained on index advice. In five read-only Codex CLI 0.179.0-alpha.5.1 sessions with permission to consult a relevant fixture, only the Datadog request with arguments showed a read of the target file. We observed no file read for connection, aggregation, search or update. These observations concern native tool use. Neither client ran the local router.

### Third round · SDK evidence and feedback prerequisites

The Microsoft replay started with 156 same-family mismatches in 1,145 eligible scenarios. The expected language was Python in 73, Java in 30, .NET in 29, TypeScript in 22 and Rust in two. Only one prompt named the expected language directly. In 34 cases the expected candidate was below the cutoff, including 14 with a single matching term. Four mismatches involved identical prompts assigned different languages upstream. A parent directory is a proxy label for a coding exercise.

| Microsoft catalog | Before | After |
| --- | ---: | ---: |
| Parent selected | 625 | 632 |
| Wrong language in the same family | 156 | 147 |
| Other wrong selection | 277 | 277 |
| No selection | 87 | 89 |

**Seven corrections and two abstentions.** The router used paired Python syntax, [Azure exceptions](https://learn.microsoft.com/en-us/python/api/azure-core/azure.core.exceptions?view=azure-python), [Reactor with Mono and Flux](https://projectreactor.io/docs/core/release/reference/coreFeatures.html), [Azure Functions isolated worker](https://learn.microsoft.com/en-us/azure/azure-functions/dotnet-isolated-process-guide) and [RequestFailedException](https://learn.microsoft.com/en-us/dotnet/api/azure.requestfailedexception?view=azure-dotnet). Azure-specific hints alone only affect Azure candidates. TypeScript Identity and Java Event Hubs were below the cutoff. The previous .NET winners explicitly described a different language, so both now return `NONE`. No correct selection was lost. Replaying the Microsoft scenarios with 764, 1,141 and 1,317 candidates gained five correct selections and two abstentions in each catalog, with zero losses.

**Remaining uncertainty.** All 147 remaining mismatches produced `SDK_LANGUAGE_UNCLEAR`. Of those, 32 expected candidates were below the cutoff. Adding the expected language to the original 156 prompts recovered 130 in the baseline. Repeating that experiment on the remaining 147 recovered 122. This uses the answer key and does not count toward routing accuracy. The shipped router receives no labels. For an ambiguous request, name the target language in the evaluation prompt or check whether more than one answer is valid.

**Rejected shortcut.** Treating snake_case as Python and camelCase as TypeScript gained 14 parent matches on the original Microsoft set. Appending ` Keep the JSON property client_id unchanged.` to each prompt broke 107 of the baseline's 624 correct selections on that modified set. Using `clientId` broke 90 of 624. The retained rules lost zero in either test.

**Svelte.** For the original icon edit, the feedback and editing skills shared the phrase bonus. Their scores were 1.614 and 1.607. The [feedback skill](https://github.com/sveltejs/ai-tools/blob/32e081d9b0e5f444bbdfda1cdad6a67a57275692/tools/skills/svelte-mcp-feedback/SKILL.md) requires a user correction and excludes initial implementation. The router now checks both conditions in metadata and looks for correction or reporting context. When this blocks the leading match, an unrelated runner-up cannot take its place merely by matching generic words. This uses the current prompt only.

| Cross-check | Before | After |
| --- | ---: | ---: |
| Svelte regression cases, 3 candidates | 5/12 | 12/12 |
| Same cases with Microsoft and eight new sources, 382 candidates | 5/12 | 12/12 |
| Earlier separate follow-up requests | 23/24 | 24/24 |
| Additional cross-product controls, 382 candidates | 15/16 | 15/16 |
| Clerk and MongoDB workflow parents, 382 candidates | 123/270 | 123/270 |
| MongoDB single-skill trigger labels | 48/86 | 48/86 |
| Existing bilingual requests, separate / merged | 228 / 224 of 320 | 228 / 224 of 320 |

On Node 26.15.1, the median time for 1,255 requests over 764 candidates was 204.44 ms before and 203.96 ms after, using 11 alternating batches per version after three warm-ups. The difference is too small to infer a speed increase.

The [new runner](language-and-feedback.mjs) reads 203 files from eight additional snapshots, with 176 eligible skills. It reads one MongoDB distribution to avoid duplicate names and normalizes the binary prompts in memory. Six multi-step workflows have no single prompt and are skipped. Svelte cases informed development. The MongoDB binary suites still have 23 false triggers and 15 misses. A merged replay of 1,476 files across 39 snapshots produced 1,317 candidates. In both versions, 1,316 explicit commands selected the requested skill. The exception was `/dd-openai-codex-onboarding`, where a partial exclusion penalty favored `dd-openai-onboarding`.

### Claude Code observations

Claude Code 2.1.330 reported `claude-opus-5` and 57 visible skills, including 20 temporary fixtures. We copied only names and descriptions from Svelte and four Azure families (Event Hub, Event Grid, Identity and Blob Storage). Bodies returned inert markers. Each independent print session allowed only the Skill tool with MCP disabled. We checked the tool name and marker in the event stream.

The unprompted run used eight distinct tasks. Seven activated the expected fixture, including the Svelte edit, Svelte correction report, Python Blob upload, Java and Python Event Hubs, TypeScript Identity and .NET Event Grid. A question about Svelte's creator invoked no skill. In a separate run asking the client to consult applicable skills, all seven positives and a repeated Svelte edit activated the expected fixture. The history question invoked the unrelated `claude-api` skill in that run.

The offline router on just the 20 fixtures improved from 4/8 to 7/8 on the same eight tasks. It abstained on TypeScript Identity. Client behavior is independent of local scoring. This small test measures visible tool calls with stub bodies, without evaluating task execution or estimating a general activation rate.

### Second round · product facts and SDK families

| Local test | First round | Second round | Previously correct cases lost |
| --- | ---: | ---: | ---: |
| Bilingual requests, separate roots | 222/320 | 228/320 | 0 |
| Bilingual requests, merged | 216/320 | 224/320 | 0 |
| Six product repositories, paired requests | 19/24 | 24/24 | 0 |
| Explicit language probes, four Azure SDK families | 12/15 | 15/15 | 0 |
| Microsoft workflow parent, 203 candidates | 609/1,145 | 625/1,145 | 0 |
| Microsoft workflow parent, 764 candidates | 600/1,161 | 615/1,161 | 0 |
| Microsoft workflow parent, 1,141 candidates | 588/1,149 | 601/1,149 | 0 |
| Eight more repositories, paired requests | 19/26 | 26/26 | 0 |
| Separate follow-up requests | 18/24 | 23/24 | 0 |
| Redis workflow parent, 102 candidates | 33/42 | 33/42 | 0 |
| Resend and Browserbase workflow parent | 38/58 | 38/58 | 0 |

**False triggers.** The bilingual replay reduced false triggers from 21 to 15 separately and 25 to 17 merged. Both had 63 misses throughout. Wrong skill counts stayed at 14 and 16 respectively. The 26 new paired requests use 102 eligible candidates from 122 files. Correct positives rose from 12 to 13 and false triggers fell from six to zero. Both paired suites informed development. The separate follow-up retained one failure. Updating an icon inside `MyMenu.svelte` selected `svelte-mcp-feedback` over `svelte-code-writer`. This is a small regression sample.

**SDK selection.** On the Microsoft catalog, wrong selections fell from 449 to 433, including 161 to 156 same-family language errors. Misses stayed at 87. Five corrections used Python-specific cues, four used a complete SDK name and seven used a namespace difference confirmed by both descriptions. Two wrong selections changed to other wrong selections. A broader name preference lost 11 correct Key Vault cases during development and was discarded. Upstream workflow parents are proxy labels. The 1,141-candidate replay linted all 1,273 files from 31 snapshots together. Name conflicts change which targets are eligible.

**Compatibility.** All 1,141 explicit `/name` invocations selected the requested skill. Enabling explanations preserved every selection on the 1,255 Microsoft inputs in that catalog.

**Cost.** On Node 26.15.1 the median for 1,255 requests against 764 candidates rose from 195.85 to 205.52 ms in 11 alternating batches per version after three warm-ups. This excludes catalog construction. Machine load affects timings.

### Client observations

Eight isolated Codex CLI 0.179.0-alpha.5.1 sessions used a read-only sandbox with 12 local skills. We kept names and descriptions for Azure Event Hub (Java, TypeScript, .NET, Python), Event Grid (Java, .NET, Python), Neon Postgres, Prisma CLI and v7 upgrade, Sanity best practices and Studio upgrade. Bodies contained inert markers. Each prompt asked the client to consult applicable local skills only, avoid running code or writing files, and reply briefly.

| Observed in Codex execution logs | Requests |
| --- | --- |
| Read the expected marker file | Java Event Hub, C# Event Grid, Prisma v7 migration |
| Searched the skill file without finding a match | Neon trademark |
| No file access observed | TypeScript Event Hub, Python Event Hub, Prisma origins, Sanity announcement translation |

The offline router on the same metadata and eight task prompts went from 2/8 to 8/8. The client ran independently of this router. A single observation per prompt cannot establish an activation rate. Claude Code 2.1.330 returned HTTP 429 and contributed no usable trials.

## First round of task and SDK changes

The baseline is the indexed router before the task and language rules. The earlier `e786ab1` router reproduces its decisions with slower scoring. All before/after rows use the same labels and candidates within a row.

| Test | Before | After | Previously correct cases lost |
| --- | ---: | ---: | ---: |
| Original single-skill positives | 7/7 | 7/7 | 0 |
| Original single-skill negatives correctly rejected | 2/7 | 7/7 | 0 |
| Microsoft workflow parent selected | 564/1,145 | 609/1,145 | 0 |
| Sentry and GitHub workflow parent selected | 33/68 | 33/68 | 0 |
| Six additional repositories, positives | 12/12 | 12/12 | 0 |
| Six additional repositories, negatives correctly rejected | 0/12 | 7/12 | 0 |
| Resend and Browserbase workflow parent selected | 38/58 | 38/58 | 0 |
| Explicit language probes, four Azure SDK families | 9/15 | 12/15 | 0 |
| Existing bilingual requests, separate roots | 216/320 | 222/320 | 0 |
| Same bilingual requests, merged | 214/320 | 216/320 | 0 |

**SDK selection.** Same-family mistakes fell from 206 to 161. All 45 corrections came from requests naming a programming language with a qualifying sibling. Other wrong selections stayed at 288 and misses at 87. Some wrong choices changed to a different wrong choice. For example, Event Grid can still beat Event Hub even after choosing the right language. On the 764-candidate catalog, 1,161 Microsoft prompts had eligible targets and parent matches rose from 557 to 600 with no losses. The router never uses a parent label to infer an omitted language.

**Related tasks.** [The follow-up runner](routing-regression.mjs) reads 69 skills from Firebase, Prisma, Neon, Resend, Browserbase and Sanity. One Firebase name differs from its directory. With 68 candidates and again after adding 203 Microsoft candidates, precision on 12 synthetic pairs rose from 50.0% to 70.6% at 100% recall. The five remaining false triggers concern product history, trademarks, a poem about cookies and a translation request that matched a broad localization description. The first replay caught five negatives. Refining the handling of icon edits caught two more. Treat these examples as regression data. The 58 upstream workflow prompts had identical selections before and after. They have no negative labels.

**Trade-offs.** Removing the coverage exemption for partial name matches lost 13 previously correct selections on the original merged bilingual set, so that change was discarded. With the narrower rules, false triggers fell from 27 to 25 merged and from 27 to 21 separately. Both retained all positive successes. On the 764-candidate timing workload, alternating runs of the indexed and updated routers yielded medians of 196.98 and 198.18 ms over 11 batches each after warm-up. Timings vary with system load.

## Original catalog and indexing baseline

| Scope | SKILL.md | Eligible | Files with errors | Overlap pairs |
| --- | ---: | ---: | ---: | ---: |
| Cloudflare skills | 25 | 25 | 0 | 3 |
| Expo plugins/expo/skills | 23 | 23 | 0 | 0 |
| Sentry skills | 32 | 32 | 0 | 0 |
| Stripe skills | 11 | 11 | 0 | 0 |
| Supabase skills | 2 | 2 | 0 | 0 |
| Microsoft .github/plugins | 203 | 203 | 4 | 48 |
| GitHub Awesome Copilot skills | 493 | 478 | 15 | 43 |
| Merged, linted again | 789 | 764 | 29 | 94 |

The Microsoft link errors leave routing eligibility intact. Fifteen GitHub names differ from their parent directory. Merging removes ten more entries with five duplicate names. All 764 eligible names passed explicit `/name` invocations. These checks say little about implicit selection.

Local timings on Node 26.15.1, ICU 78.3, one warm-up and the median of nine runs. The overlap scan includes tokenization. The routing batch uses a prebuilt router, explanations off, and all 1,255 Microsoft inputs including repeats. Both exclude disk I/O and linting. Times vary by machine.

| Operation on 764 candidates | e786ab1 | Term index |
| --- | ---: | ---: |
| Description overlap scan | 110.78 ms | 27.29 ms |
| 1,255 local selections | 416.23 ms | 197.85 ms |

A separate before/after comparison checked every overlap pair and the complete ranked candidate data with explanations enabled for all 1,323 inputs against each source and the merged catalog. No differences were observed. The index trades additional memory for fewer lookups. Pair enumeration can still be quadratic.

## Original failure analysis before task and SDK changes

The [Microsoft harness](https://github.com/microsoft/skills/tree/a50fc3f32c922763fef923d8ce4623fd5badbf73/tests) evaluates generated code. Sentry's PR and skill writing scenarios and GitHub's Foundry and web performance fixtures also test downstream behavior. Here the parent skill is a **proxy target** for each input, evaluated in its own source catalog. Some tasks omit essential context or allow several valid skills. The 110 inputs with unavailable targets are reported separately. Repeated requests count as individual scenarios.

| Source | Unavailable | Evaluated | Parent selected | NONE | Other skill |
| --- | ---: | ---: | ---: | ---: | ---: |
| Microsoft | 110 | 1,145 | 564 | 87 | 494 |
| Sentry | 0 | 4 | 1 | 0 | 3 |
| GitHub | 0 | 64 | 32 | 3 | 29 |

1. **Disambiguate SDK variants.** For 206 of the 494 Microsoft wrong selections, stripping a final language suffix leaves the same name. Prefixing only `-dotnet` descriptions with `C#` in memory gained eight decisions and lost one. Keep this experiment out of default scoring. Check explicit language requests, unspecified languages and cross-language migrations separately before adopting aliases.
2. **Test neighboring tasks.** The [single-skill controls](scale.mjs) follow the [Agent Skills trigger query format](https://agentskills.io/skill-creation/optimizing-descriptions). Seven synthetic positives passed, but five of seven related negatives fired. For example, translating a Stripe invoice email triggered `stripe-docs`. Pair realistic requests with similar wording and a different action. These 14 probes are regression cases, too few for estimating a general false-positive rate.
3. **Measure actual activation separately.** For consequential description changes, replay fresh positives and negatives in the intended client and inspect skill loads across repeated trials, as in [Anthropic's trigger evaluator](https://github.com/anthropics/skills/blob/main/skills/skill-creator/scripts/run_eval.py). Keep local scores separate from observed activation rates.

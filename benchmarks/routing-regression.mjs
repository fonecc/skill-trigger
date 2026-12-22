// Separate from the original scale controls. Read only the snapshots listed in scale.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { evaluate, routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/routing-regression.mjs <snapshots>');
const files = dir => discoverSkills(join(root, dir));
const catalog = source => routingCatalog(lintSkills(source));
const extra = ['firebase/skills', 'prisma', 'neondatabase/skills', 'resend/skills', 'browserbase/skills', 'sanity-io/skills'].flatMap(files);
const sdk = files('microsoft/.github/plugins');
const products = catalog(extra);
const merged = catalog([...extra, ...sdk]);
console.log('Files / eligible:', extra.length, products.length, 'with SDKs:', extra.length + sdk.length, merged.length);

// Keep workflow prompts separate from the hand-labeled positive/negative pairs.
const workflows = [];
for (const path of [
  'resend/skill-evals/agent-email-inbox', 'resend/skill-evals/resend',
  'browserbase/skills/add-webmcp/evals', 'browserbase/skills/optimize-agent-prompt/evals',
  'browserbase/skills/verified-eval/evals',
]) {
  const { skill_name, evals } = JSON.parse(readFileSync(join(root, path, 'evals.json'), 'utf8'));
  for (const { prompt } of evals) workflows.push({ prompt, expectedSkill: skill_name });
}
assert.equal(workflows.length, 58);

const pairs = [
  ['firebase-analytics', 'Set up Firebase Analytics screen tracking on Android.', 'Translate our Firebase Analytics onboarding email into Italian.'],
  ['firebase-crashlytics', 'Connect my iOS app to Firebase Crashlytics for crash reporting.', '把这篇 Firebase Crashlytics 新闻翻译成法文。'],
  ['prisma-cli', 'Show the Prisma 7 CLI commands for generating the client.', 'How do you pronounce Prisma CLI?'],
  ['prisma-upgrade-v7', 'Plan our migration from Prisma ORM v6 to v7.', 'Who first released Prisma ORM?'],
  ['neon-auth', 'Add Neon Auth magic links for passwordless login.', 'Update the Neon Auth icon in the mockup.'],
  ['neon-postgres', 'Configure a pooled connection to Neon Postgres.', 'Is Neon Postgres a registered trademark?'],
  ['react-email', 'Build a React Email welcome template with a logo in the header.', 'Translate a React Email workshop invitation into Spanish.'],
  ['resend-cli', 'Use the Resend CLI to list verified domains.', 'What does CLI stand for in Resend CLI?'],
  ['cookie-sync', 'Sync cookies from Chrome into a persistent Browserbase context.', 'Write a limerick about browser cookies.'],
  ['ui-test', 'Run a UI test on the checkout flow for accessibility issues.', 'Change the UI test icon on the slide.'],
  ['sanity-studio-upgrade', 'Prepare a Sanity Studio upgrade plan based on our installed plugins.', 'Translate the Sanity Studio upgrade announcement to Dutch.'],
  ['portable-text-serialization', 'Render Portable Text to HTML using custom serializers.', 'How old is the Portable Text specification?'],
].flatMap(([expectedSkill, yes, no]) => [{ prompt: yes, expectedSkill }, { prompt: no, expectedSkill: null }]);

const sdkTasks = [
  ['azure-storage-blob', 'Upload a file to Azure Blob Storage and list the blobs in the container.', ['py', 'ts', 'java', 'rust']],
  ['azure-eventhub', 'Consume events from an Azure Event Hub with checkpointing.', ['java', 'dotnet', 'py', 'ts']],
  ['azure-identity', 'Use Azure Identity DefaultAzureCredential to authenticate an SDK client.', ['rust', 'ts', 'java', 'dotnet']],
  ['azure-servicebus', '用 Azure Service Bus 接收队列消息。', ['py', 'ts', 'dotnet']],
];
const languages = { py: 'Python', ts: 'TypeScript', dotnet: 'C#', java: 'Java', rust: 'Rust' };
const variants = sdkTasks.flatMap(([family, task, suffixes]) => suffixes.map(suffix => ({
  prompt: `${languages[suffix]}: ${task}`, expectedSkill: `${family}-${suffix}`,
})));

async function replay(skills, cases) {
  const result = await evaluate(skills, cases);
  const { total, passed, tp, tn, precision, recall, negative, fpr } = result;
  return { total, passed, tp, tn, precision, recall, fpr: negative.total ? fpr : null };
}
console.table({
  pairs: await replay(products, pairs),
  workflows: await replay(products, workflows),
  variants: await replay(catalog(sdk), variants),
  mergedPairs: await replay(merged, pairs),
  mergedWorkflows: await replay(merged, workflows),
  mergedVariants: await replay(merged, variants),
});

// Without a positive language request only a forbidden selection is measurable.
for (const skills of [catalog(sdk), merged]) {
  const { route } = createLocalRouter(skills);
  let negativeOnly = 0, forbidden = 0, abstained = 0;
  const contrasts = [];
  for (const [family, task, suffixes] of sdkTasks) {
    for (const denied of suffixes) {
      const lang = languages[denied];
      for (const end of [`, not ${lang}.`, ` without ${lang}.`, ` 而不是 ${lang}。`, `，不要用 ${lang}。`, ` instead of ${lang}.`]) {
        const prompt = task.slice(0, -1) + end;
        const { selectedSkill } = route(prompt);
        negativeOnly++;
        if (selectedSkill.endsWith('-' + denied)) forbidden++;
        if (selectedSkill === 'NONE') abstained++;
        for (const wanted of suffixes) {
          if (wanted === denied) continue;
          contrasts.push({ prompt: languages[wanted] + ': ' + prompt, expectedSkill: family + '-' + wanted });
        }
      }
    }
  }
  console.log('SDK exclusions', skills.length, { negativeOnly, forbidden, abstained, contrasts: await replay(skills, contrasts) });
}

// Run against the pinned snapshots in scale.md. No upstream code runs.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { evaluate, routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/cross-check.mjs <snapshots> [ecosystem-checkouts]');
const sources = ['better-auth', 'docker/skills', 'elastic/plugins', 'hashicorp/plugins',
  'langchain-ai/skills', 'redis/plugins', 'sveltejs/tools/skills', 'vuejs-ai/skills'];
const files = sources.flatMap(path => discoverSkills(join(root, path)));
const catalog = routingCatalog(lintSkills(files));
assert.equal(files.length, 122);
assert.equal(catalog.length, 102);
console.log('New files / eligible:', files.length, catalog.length);

const pairs = [
  ['create-auth', 'Add login with Better Auth and Google OAuth to a TypeScript web app.', 'Who founded Better Auth?'],
  ['docker-compose-patterns', 'Wire a cache and a web service together using Docker Compose.', 'Is Docker Compose a registered trademark?'],
  ['docker-docs', 'Check the official Docker docs for the buildx flag that selects a builder.', 'Write a sonnet about Docker containers.'],
  ['elasticsearch-cluster-health', 'Diagnose a yellow Elasticsearch cluster with unassigned shards.', 'When was Elasticsearch first released?'],
  ['kibana-dashboards', 'Create a Kibana dashboard with a Lens visualization of hourly sales.', '请把 Kibana 仪表盘的培训邀请函翻译成西班牙语。'],
  ['terraform-test', 'Write Terraform tests with mock providers and assertions in .tftest.hcl.', 'Who maintains the Terraform project?'],
  ['aws-ami-builder', 'Create an EC2 AMI with Packer and the amazon-ebs builder.', 'What does AMI stand for?'],
  ['langchain-agent-tracing', 'Add LangSmith tracing to an existing LangChain application.', 'Is LangChain publicly traded?'],
  ['redis-connections', 'Tune Redis connection pooling and socket timeouts.', 'Redis 是谁创立的？'],
  ['redis-search', 'Design a Redis Search schema and show the FT.CREATE command.', 'How old is the Redis Search project?'],
  ['svelte-code-writer', 'Edit the Svelte component in Header.svelte to add a logo.', 'Who originally created Svelte?'],
  ['vue-router-best-practices', 'Review my Vue Router navigation guards for route param changes.', 'Translate this Vue Router newsletter into German.'],
  ['vue-testing-best-practices', 'Use Vitest and Vue Test Utils to test this Vue component.', 'Which city hosted the first Vue conference?'],
].flatMap(([expectedSkill, yes, no]) => [{ prompt: yes, expectedSkill }, { prompt: no, expectedSkill: null }]);

// The parent skill is a proxy label for each upstream workflow, not an activation label.
const workflows = [];
for (const dir of readdirSync(join(root, 'redis/evals')).sort()) {
  const path = join(root, 'redis/evals', dir, dir.slice('redis-'.length), 'evals.json');
  const { skill_name, evals } = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(skill_name, dir);
  for (const { prompt } of evals) workflows.push({ prompt, expectedSkill: dir });
}
assert.equal(workflows.length, 42);

for (const [group, cases] of Object.entries({ pairs, workflows })) {
  const result = await evaluate(catalog, cases);
  const { passed, total, tp, tn, fp, fn, precision, recall } = result;
  console.log(group, { passed, total, tp, tn, fp, fn, precision, recall });
  for (const c of result.collisions) console.log(c.id, c.expectedSkill, '->', c.actualSkill);
}

// Additional requests sampled after the paired probes. Replay in each original catalog.
const checks = [
  ['docker/skills', 'docker-compose-patterns', 'Fix the Docker Compose file to mount a folder of icons.'],
  ['sveltejs/tools/skills', 'svelte-code-writer', 'Update MyMenu.svelte to display an icon beside the label in this Svelte component.'],
  ['openai/skills/.curated', 'figma', 'Get the design context from a Figma frame containing a company logo.'],
  ['anthropics/skills', 'pptx', 'Edit the PowerPoint deck to include a logo on the last slide.'],
  ['anthropics/skills', 'docx', 'Edit this Word document to insert a logo and a signature.'],
  ['firebase/skills', 'firebase-crashlytics', 'Debug a startup crash in Firebase Crashlytics. The app displays a new logo.'],
  ['getsentry/skills', 'commit', 'Write a commit message about removing the old icon.'],
  ['hashicorp/plugins', 'terraform-test', 'Create a Terraform test for an existing module with mocked providers.'],
  ['neondatabase/skills', 'neon-postgres', 'Plan a Neon Postgres database migration in a new branch.'],
  ['microsoft/.github/plugins', 'azure-eventgrid-java', 'Publish events to Azure Event Grid using Java.'],
  ['microsoft/.github/plugins', 'azure-storage-blob-py', 'List blobs in a Python Azure Blob Storage client.'],
  ['microsoft/.github/plugins', 'azure-eventhub-java', 'Write a Java producer for Azure Event Hubs.'],
  ['docker/skills', null, 'Who originally created Docker?'],
  ['sveltejs/tools/skills', null, 'When was Svelte first announced?'],
  ['redis/plugins', null, 'Write a poem about Redis clusters.'],
  ['hashicorp/plugins', null, 'Is Terraform a registered trademark?'],
  ['prisma', null, 'Translate our invitation to the Prisma launch event into Korean.'],
  ['vuejs-ai/skills', null, 'Which country did Vue originate in?'],
  ['elastic/plugins', null, 'How do I pronounce Elasticsearch?'],
  ['sanity-io/skills', null, 'Sanity 是上市公司吗？'],
  ['browserbase/skills', null, 'Is Browserbase on the stock market?'],
  ['openai/skills/.curated', null, 'Who founded Linear?'],
  ['supabase/skills', null, 'Where is Supabase headquartered?'],
  ['expo/plugins/expo/skills', null, 'Which year was Expo released?'],
];
const ecosystem = process.argv[3];
if (ecosystem) {
  let passed = 0;
  for (const path of new Set(checks.map(([path]) => path))) {
    const base = /^(openai|anthropics)\//.test(path) ? ecosystem : root;
    const skills = routingCatalog(lintSkills(discoverSkills(join(base, path))));
    const cases = checks.filter(([source]) => source === path).map(([, expectedSkill, prompt]) => ({ expectedSkill, prompt }));
    const result = await evaluate(skills, cases);
    passed += result.passed;
    for (const c of result.collisions) console.log(path, c.expectedSkill, '->', c.actualSkill);
  }
  console.log('Separate catalogs:', passed, '/', checks.length);
}

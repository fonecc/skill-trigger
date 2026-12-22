// Use the snapshots from scale.md. Read public test data without executing upstream code.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { evaluate, routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/language-and-feedback.mjs <snapshots>');
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const files = path => discoverSkills(join(root, path));
const catalog = skills => routingCatalog(lintSkills(skills));
const sources = ['angular', 'antfu/skills', 'clerk/skills', 'datadog-labs', 'denoland/skills',
  'flutter/skills', 'mongodb/plugins/mongodb/skills', 'posthog/skills'];
const extra = sources.flatMap(files);
const svelte = files('sveltejs/tools/skills');
const mixed = catalog([...extra, ...svelte, ...files('microsoft/.github/plugins')]);
assert.equal(extra.length, 203);
console.log('New files / eligible / mixed:', extra.length, catalog(extra).length, mixed.length);

async function replay(label, skills, cases) {
  const { total, passed, tp, tn, fp, fn, collisions } = await evaluate(skills, cases);
  console.log(label, { total, passed, tp, tn, fp, fn });
  if (cases.length <= 16) {
    for (const c of collisions) console.log(c.expectedSkill, '->', c.actualSkill, c.prompt);
  }
}

// Keep the upstream binary labels tied to one skill. A negative may suit another skill.
const mongo = catalog(files('mongodb/plugins/mongodb/skills'));
for (const dir of ['mongodb-search-and-ai', 'mongodb-schema-design', 'mongodb-natural-language-querying/mongodb-query-workspace']) {
  const name = dir.split('/')[0];
  const cases = read('mongodb/testing/' + dir + '/trigger-eval.json')
    .map(({ query, prompt, should_trigger }) => ({ query: query ?? prompt, should_trigger }));
  await replay(name, mongo.filter(s => s.name === name), cases);
}

// Workflow parents are only proxy labels. Skip multi-turn workflows with no single prompt.
const workflows = [];
for (const base of ['clerk/skills', 'mongodb/testing']) {
  const cases = [];
  for (const dir of readdirSync(join(root, base), { recursive: true }).sort()) {
    if (!dir.endsWith(join('evals', 'evals.json'))) continue;
    const { skill_name, evals } = read(join(base, dir));
    for (const { prompt } of evals) if (prompt) cases.push({ prompt, expectedSkill: skill_name });
  }
  await replay(base, base === 'clerk/skills' ? catalog(files(base)) : mongo, cases);
  workflows.push(...cases);
}
assert.equal(workflows.length, 270);
await replay('Mixed workflows', mixed, workflows);

const checks = [
  ['svelte-code-writer', 'Update MyMenu.svelte to display an icon beside the label in this Svelte component.'],
  ['svelte-code-writer', 'Could you update the Svelte component with an icon?'],
  ['svelte-code-writer', 'Review my Svelte component.'],
  ['svelte-code-writer', 'Review this Svelte component for mistakes.'],
  ['svelte-code-writer', 'In the Svelte component you wrote, add a header.'],
  ['svelte-code-writer', 'Add state to a Svelte component.'],
  ['svelte-code-writer', '给 Svelte component 添加按钮。'],
  ['svelte-mcp-feedback', 'I corrected your Svelte component. Report this mistake to the Svelte MCP autofixer.'],
  ['svelte-mcp-feedback', '你在 Svelte component 里用错了绑定，请给 Svelte MCP 反馈。'],
  ['svelte-mcp-feedback', '/svelte-mcp-feedback Review the Svelte component.'],
  [null, 'Who originally created Svelte?'],
  [null, 'Translate this Svelte workshop invitation into Korean.'],
].map(([expectedSkill, prompt]) => ({ expectedSkill, prompt }));
await replay('Svelte', catalog(svelte), checks);
await replay('Mixed Svelte', mixed, checks);

const controls = [
  ['angular-developer', 'Add a standalone Angular component with a signal input.'],
  ['angular-new-app', 'Use the Angular CLI to create a new Angular app.'],
  ['vitest', 'Mock the network client in a Vitest unit test.'],
  ['vitepress', 'Configure the sidebar in our VitePress documentation site.'],
  ['clerk-android', 'Add Clerk authentication to a native Android app using Kotlin and Jetpack Compose.'],
  ['clerk-vue-patterns', 'Protect the Vue Router dashboard with Clerk in my Vue app.'],
  ['dd-android-sdk', 'Plan our Datadog Android SDK upgrade to the next major version.'],
  ['dd-agent-install-docker', 'Install the Datadog Agent on a Docker Compose host.'],
  ['deno-frontend', 'Run an existing SvelteKit frontend with Deno.'],
  ['deno-deploy', 'Deploy this web service to production on Deno Deploy.'],
  ['flutter-add-widget-test', 'Add a Flutter widget test with WidgetTester to tap the login button.'],
  ['dart-add-unit-test', 'Add a Dart unit test for my pricing function.'],
  ['mongodb-schema-design', 'Review the MongoDB schema design for our order history.'],
  ['mongodb-search-and-ai', 'Set up Atlas Search and vector search in MongoDB.'],
  ['posthog-debugger', 'Debug my PostHog implementation on the website.'],
  ['posthog-survey-creator', 'Create a PostHog survey for users who finish onboarding.'],
].map(([expectedSkill, prompt]) => ({ expectedSkill, prompt }));
await replay('Mixed controls', mixed, controls);

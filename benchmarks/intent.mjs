// Offline replay. Run against the intent snapshots in scale.md.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/intent.mjs <snapshots>');
const catalog = files => routingCatalog(lintSkills(files));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const dirs = path => readdirSync(join(root, path), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && entry.name !== '__pycache__').map(entry => entry.name).sort();
const sources = [
  ...dirs('elevenlabs/evals').map(d => ['elevenlabs/' + d, 'elevenlabs/evals/' + d + '/trigger_eval.json']),
  ...dirs('luzmo-official/skills').map(d => ['luzmo-official/skills/' + d, 'luzmo-official/skills/' + d + '/evals/trigger_set.json']),
  ...['Redth/skills/skill-reflect', ...dirs('Redth/plugins/app-stores/skills').map(d => 'Redth/plugins/app-stores/skills/' + d)]
    .map(d => [d, d + '/evals/trigger-evals.json']),
  ['owid/plugins/owid/skills/owid', 'owid/evals/skills/owid/triggers.json'],
];
const files = path => discoverSkills(join(root, path));
const extra = ['dotnet', 'google-labs-code/plugins', 'railwayapp', 'triggerdotdev'].flatMap(files);
const merged = catalog([...extra, ...sources.flatMap(([dir]) => files(dir))]);
assert.equal(merged.length, 135);
const mixed = createLocalRouter(merged);
const results = {};
function record(group, router, prompt, expected, probe) {
  const selected = router.route(prompt).selectedSkill;
  // A binary negative prohibits only the probed skill in a mixed catalog.
  const ok = expected === 'NONE' && probe ? selected !== probe : selected === expected;
  const row = results[group] ??= { total: 0, negatives: 0, correct: 0, falseTriggers: 0, wrongSkill: 0, misses: 0 };
  row.total++;
  if (expected === 'NONE') row.negatives++;
  if (ok) row.correct++;
  else if (expected === 'NONE') row.falseTriggers++;
  else if (selected === 'NONE') row.misses++;
  else row.wrongSkill++;
  return selected;
}

const fixtures = createLocalRouter(catalog(discoverSkills('test/fixtures/skills')));
for (const { id, prompt, expectedSkill } of read(new URL('intent-cases.json', import.meta.url))) {
  record('development/' + id.split('-')[0], fixtures, prompt, expectedSkill);
}
let unavailable = 0;
for (const [dir, path] of sources) {
  const samples = read(join(root, path));
  const skills = catalog(files(dir));
  if (!skills.length) { unavailable += samples.length; continue; }
  assert.equal(skills.length, 1);
  const [{ name }] = skills;
  assert(merged.some(s => s.name === name));
  const single = createLocalRouter(skills);
  for (const { query, should_trigger } of samples) {
    assert.equal(typeof should_trigger, 'boolean');
    const target = should_trigger ? name : 'NONE';
    record('upstream/single', single, query, target, name);
    record('upstream/mixed', mixed, query, target, name);
  }
}
assert.deepEqual([results['upstream/single'].total, unavailable], [462, 164]);
console.log('Unavailable upstream cases', unavailable);

// Independent catalog labels. Omit multi-target tasks from single-select scoring.
const gameSkills = catalog(files('gamedev-skills/skills'));
const games = createLocalRouter(gameSkills);
const tasks = read(join(root, 'gamedev-skills/evals/triggers.json'));
for (const { prompt, expected } of tasks) {
  if (expected.length > 1) continue;
  assert(!expected.length || gameSkills.some(s => s.name === expected[0]));
  record('upstream/catalog', games, prompt, expected[0] ?? 'NONE');
}
assert.deepEqual([gameSkills.length, tasks.length, results['upstream/catalog'].total], [82, 410, 357]);

// Second holdout. Keep its catalogs separate from the first replay.
const sets = [
  ['air-gapped/.claude/skills', 'references/trigger-evals.json'],
  ['M2LabOrg', 'evals/trigger-queries.json'],
  ['johnie/skills', 'evals/trigger-set.json'],
];
const holdout = catalog([...sets.map(([path]) => path), 'awslabs/plugins', 'danielscholl/plugins'].flatMap(files));
assert.equal(holdout.length, 142);
const combined = createLocalRouter(holdout);
const holdoutNames = holdout.map(s => s.name).sort();
let declinedHits = 0, changed = 0;
let missing = 0;
function binary(name, samples) {
  const skill = holdout.find(s => s.name === name);
  if (!skill) { missing += samples.length; return; }
  const single = createLocalRouter([skill]);
  for (const { query, should_trigger } of samples) {
    assert.equal(typeof should_trigger, 'boolean');
    const target = should_trigger ? name : 'NONE';
    record('holdout/single', single, query, target, name);
    record('holdout/mixed', combined, query, target, name);
    // Stress test only. A real positive gets a synthetic refusal of another skill.
    if (should_trigger) {
      const original = combined.route(query).selectedSkill;
      const other = holdoutNames[(holdoutNames.indexOf(name) + 1) % holdoutNames.length];
      for (const prefix of ['Please skip ' + other + ' for now. ', '这次不需要 ' + other + '。']) {
        const selected = record('stress/positive', combined, prefix + query, target);
        if (selected === other) declinedHits++;
        if (selected !== original) changed++;
      }
    }
  }
}
for (const [base, path] of sets) {
  for (const { filePath, name } of files(base)) {
    const test = join(dirname(filePath), path);
    if (existsSync(test)) binary(name, read(test));
  }
}
binary('dsql', read(join(root, 'awslabs/tools/evals/databases-on-aws/dsql/trigger_evals.json')));
const plugins = join(root, 'danielscholl/plugins');
for (const path of readdirSync(plugins, { recursive: true }).sort()) {
  if (!dirname(path).endsWith(join('tests', 'evals', 'triggers')) || !path.endsWith('.json')) continue;
  const { skill, skill_name, evals, queries } = read(join(plugins, path));
  binary(skill ?? skill_name, evals ?? [
    ...queries.positive.map(query => ({ query, should_trigger: true })),
    ...queries.negative.map(query => ({ query, should_trigger: false })),
  ]);
}
assert.deepEqual([results['holdout/single'].total, missing], [1728, 48]);
console.log('Unavailable holdout cases', missing);
console.log('Stress test', { declinedHits, changed });

// Generated controls are separate from the authors' original requests.
const names = merged.map(s => s.name).sort();
for (const [i, name] of names.entries()) {
  const next = names[(i + 1) % names.length];
  record('command', mixed, '/' + name, name);
  record('deny/en', mixed, "Please don't invoke " + name + ' today.', 'NONE');
  record('deny/zh', mixed, '暂时别用 ' + name + '。', 'NONE');
  record('mention/en', mixed, 'How many characters are there in the string “' + name + '”?', 'NONE');
  record('mention/zh', mixed, '“' + name + '” 这个短语出现了几次？', 'NONE');
  record('switch/en', mixed, 'Skip ' + name + '. Use ' + next + '.', next);
  record('switch/zh', mixed, '先别使用 ' + name + '，改用 ' + next + '。', next);
}
console.table(results);

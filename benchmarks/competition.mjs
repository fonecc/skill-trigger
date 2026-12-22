// Offline. The six external sources and scoring conventions are in scale.md.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const [root, ecosystem] = process.argv.slice(2);
assert(root, 'Usage: node benchmarks/competition.mjs <competition-snapshots> [ecosystem-snapshots]');
const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
const catalog = files => routingCatalog(lintSkills(files));
const results = {};
function replay(group, skills, cases) {
  const { route } = createLocalRouter(skills);
  const row = results[group] = { total: 0, correct: 0, wrong: 0, missed: 0, falseTriggers: 0, rejected: 0 };
  for (const [prompt, expected, probe] of cases) {
    assert.equal(typeof prompt, 'string');
    assert(expected === 'NONE' || skills.some(s => s.name === expected));
    const { selectedSkill } = route(prompt);
    row.total++;
    if (expected === 'NONE') {
      // A binary negative only rules out the probed skill in this catalog.
      const rejected = probe ? selectedSkill !== probe : selectedSkill === 'NONE';
      if (rejected) row.rejected++;
      else row.falseTriggers++;
    } else if (selectedSkill === expected) row.correct++;
    else if (selectedSkill === 'NONE') row.missed++;
    else row.wrong++;
  }
}

const rsc = catalog(discoverSkills(join(root, 'ericrisco/skills')));
const rows = JSON.parse(execFileSync('ruby', ['--disable-gems', '-rpsych', '-rjson', '-e', `
  puts JSON.generate(Dir["skills/*/evals/cases.yaml"].sort.flat_map do |path|
    d = Psych.safe_load(File.read(path))
    d.fetch("should_trigger").map { |q| ["direct", q.fetch("prompt"), d.fetch("skill")] } +
      d.fetch("should_not_trigger").map { |q| ["alternative", q.fetch("prompt"), q.fetch("route_to")] } +
      d.fetch("capability").map { |q| ["capability", q["scenario"] || q.fetch("prompt"), d.fetch("skill")] }
  end)
`], { cwd: join(root, 'ericrisco'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
for (const group of ['direct', 'alternative', 'capability']) {
  const cases = rows.filter(([kind, , name]) => kind === group && !name.startsWith('external:'))
    .map(([, prompt, name]) => [prompt, name === 'none' ? 'NONE' : name]);
  replay(group, rsc, cases);
}
assert.deepEqual([rsc.length, results.direct.total, results.alternative.total, results.capability.total], [273, 1804, 1358, 323]);

const sources = ['sananthanarayan/packs', 'erning', 'forjd', 'milojarow'];
const [skilldrop, ...others] = sources.map(dir => discoverSkills(join(root, dir)));
const files = [skilldrop, ...others].flat();
const mixed = catalog(files);
const probes = [];
for (const { filePath, name } of files) {
  if (!mixed.some(s => s.name === name)) continue;
  const paths = name === 'jev-skill' ? ['../../evaluations/jev-skill/trigger-evals.json']
    : name === 'better-writing' ? ['../../evals/triggers.json'] : ['evals/eval_queries.json', 'evals/trigger-evals.json'];
  for (const path of paths) {
    const file = join(dirname(filePath), path);
    if (!existsSync(file)) continue;
    const data = JSON.parse(readFileSync(file, 'utf8'));
    const queries = Array.isArray(data) ? data : [
      ...data.should_trigger.map(q => ({ query: q.prompt, should_trigger: true })),
      ...data.should_not_trigger.map(q => ({ query: q.prompt, should_trigger: false })),
    ];
    for (const { query, should_trigger } of queries) {
      assert.equal(typeof should_trigger, 'boolean');
      probes.push([query, should_trigger ? name : 'NONE', name]);
    }
  }
}
assert.deepEqual([mixed.length, probes.length], [85, 829]);
replay('binary', mixed, probes);

// Workflow prompts have proxy targets. Keep them separate from trigger labels.
const pack = catalog(skilldrop);
const workflow = skilldrop.flatMap(({ name, filePath }) => {
  const file = join(dirname(filePath), 'evals/evals.json');
  if (!existsSync(file) || !pack.some(s => s.name === name)) return [];
  return JSON.parse(readFileSync(file, 'utf8')).evals.map(({ prompt }) => [prompt, name]);
});
assert.deepEqual([pack.length, workflow.length], [77, 433]);
replay('workflow', pack, workflow);

const jev = read('gabrielcoelhocruz/data/catalogue.json').map(({ id, description }) => ({ name: id, description }));
const known = readFileSync(join(root, 'gabrielcoelhocruz/benchmark/known-120.jsonl'), 'utf8').trim()
  .split('\n').map(JSON.parse).map(({ request, expected }) => [request, expected === 'review' ? 'NONE' : expected]);
assert.deepEqual([jev.length, known.length], [12, 120]);
replay('review', jev, known);

if (ecosystem) {
  const skills = ['openai/skills/.curated', 'vercel-labs/skills', 'google-gemini/skills', 'obra/skills']
    .flatMap(dir => catalog(discoverSkills(join(ecosystem, dir))))
    .filter(s => /playwright|deploy|review|speech|transcribe|gemini-api/.test(s.name));
  assert.equal(skills.length, 13);
  replay('client prompts', skills, JSON.parse(readFileSync(new URL('competition-cases.json', import.meta.url), 'utf8')));
}
console.table(results);

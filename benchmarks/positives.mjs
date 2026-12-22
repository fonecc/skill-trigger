// Independent positives. See positives.md for revisions, exclusions and label limits.
import assert from 'node:assert/strict';
import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { compareReports } from '../src/comparison.mjs';
import { discoverSkills } from '../src/discover.mjs';
import { evaluate, routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

const [root, checkout] = process.argv.slice(2);
assert(root, 'Usage: node benchmarks/positives.mjs <snapshots> [trusted-previous-checkout]');
const previous = checkout && await import(pathToFileURL(join(checkout, 'src/evaluator.mjs')).href);
const text = path => readFileSync(join(root, path), 'utf8');
const read = path => JSON.parse(text(path));
const lines = path => text(path).trim().split('\n');
const normalize = s => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
const prior = new Set(read('skillretbench_queries.json').queries.map(q => normalize(q.query)));
const dirs = ['NVIDIA/plugins/nvidia-doca/skills', 'NVIDIA/plugins/nvidia-tao-toolkit/skills',
  'microsoft/skills', 'netlify/skills', 'huggingface/skills', 'remotion-dev/skills',
  'callstackincubator/skills', 'vercel-labs/skills', 'vueuse/skills'];
const files = dirs.flatMap(d => discoverSkills(join(root, 'new', d)));
const official = routingCatalog(lintSkills(files));
const names = new Set(official.map(s => s.name));
assert.deepEqual([files.length, names.size], [237, 231]);

// Use the upstream target, never the directory holding the question.
const vendor = [];
for (const plugin of ['nvidia-doca', 'nvidia-tao-toolkit']) {
  const base = 'new/NVIDIA/plugins/' + plugin;
  const folders = readdirSync(join(root, base, 'skills')).sort().map(name => 'skills/' + name);
  for (const dir of ['.', ...folders]) {
    const data = read(join(base, dir, 'evals/evals.json'));
    for (const row of data.evals ?? data) {
      vendor.push({ prompt: row.prompt ?? row.question, expectedSkill: row.expected_skill });
    }
  }
}

// Retrieval metadata only. Remove every ambiguous name, including collisions
// with the official catalog. Never rename candidates to make them routable.
const docs = new Map(), counts = new Map();
const records = createInterface({ input: createReadStream(join(root, 'skillret-skills.jsonl')), crlfDelay: Infinity });
for await (const line of records) {
  const { id, name, description } = JSON.parse(line);
  docs.set(id, { name, description });
  counts.set(name, (counts.get(name) ?? 0) + 1);
}
const library = [...docs.values()].filter(({ name, description }) =>
  counts.get(name) === 1 && !names.has(name) && name.length <= 64 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) && description.trim());
const ids = new Set(library.map(s => s.name));
const labels = new Map();
for (const line of lines('skillret-qrels.jsonl')) {
  const { query_id, skill_id, relevance } = JSON.parse(line);
  assert(relevance === 1 && docs.has(skill_id));
  if (!labels.has(query_id)) labels.set(query_id, []);
  labels.get(query_id).push(skill_id);
}
const retrieval = lines('skillret-queries.jsonl').map(line => {
  const { id, query, skill_ids } = JSON.parse(line);
  const targets = labels.get(id);
  assert.deepEqual(targets.toSorted(), skill_ids.toSorted());
  return { prompt: query, expectedSkill: targets.length === 1 ? docs.get(targets[0]).name : null };
});
assert.deepEqual([vendor.length, docs.size, retrieval.length], [521, 6006, 4392]);

// Exclude all copies of a repeated question before checking eligibility.
const occurrences = new Map();
for (const { prompt } of [...vendor, ...retrieval]) {
  const key = normalize(prompt);
  occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
}
function positives(rows, eligible) {
  return rows.filter(({ prompt, expectedSkill }) => {
    const key = normalize(prompt);
    return eligible.has(expectedSkill) && occurrences.get(key) === 1 && !prior.has(key) &&
      !key.includes(expectedSkill) && !key.startsWith('/');
  });
}
const nvidia = positives(vendor, names);
const skillret = positives(retrieval, ids);
assert.deepEqual([library.length, nvidia.length, skillret.length], [5147, 375, 1822]);
const mixed = [...official, ...library];
const suites = [['NVIDIA', official, nvidia], ['NVIDIA', mixed, nvidia],
  ['SkillRet', library, skillret], ['SkillRet', mixed, skillret]];

const results = [], comparisons = [];
for (const [source, skills, cases] of suites) {
  const result = await evaluate(skills, cases, { explain: true });
  assert.equal(result.positiveAudit.remaining, cases.length);
  if (previous) {
    const evaluation = await previous.evaluate(skills, cases);
    const { changes, ...counts } = compareReports({ skills, evaluation }, { skills, evaluation: result });
    comparisons.push({ source, candidates: skills.length, before: evaluation.tp, after: result.tp, ...counts });
  }
  const wrong = result.collisions.filter(c => c.actualSkill !== 'NONE');
  const count = status => wrong.filter(c => c.explanation.expectedStatus === status).length;
  results.push({ source, candidates: skills.length, cases: cases.length, correct: result.tp,
    wrong: wrong.length, missed: result.fn - wrong.length, outranked: count('OUTRANKED'),
    below: count('BELOW_THRESHOLD'), absent: count('NO_MATCH'), excluded: count('EXCLUDED') });
}
console.table(results);
if (previous) console.table(comparisons);

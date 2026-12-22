// Offline, see scale.md for snapshots, data sources and label conventions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const [ecosystem, root, scale, evidence, wording, domain] = process.argv.slice(2);
assert(root, 'Usage: node benchmarks/delivery.mjs <ecosystem> <delivery-snapshots> [scale-snapshots [evidence-snapshots [wording-snapshots [domain-snapshots]]]]');
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const catalog = files => routingCatalog(lintSkills(files));
const load = dir => discoverSkills(join(ecosystem, dir));
const office = load('anthropics/skills');
const openai = load('openai/skills/.curated').filter(s => s.name !== 'pdf');
const workspace = load('googleworkspace/skills');
const clients = catalog([...office, ...openai, ...workspace]).filter(s =>
  /^(?:pdf|pptx|xlsx|docx|doc-coauthoring|canvas-design|internal-comms|transcribe|speech|notion-knowledge-capture|gws-docs|gws-slides|gws-sheets|gws-drive-upload)$/.test(s.name));
const wide = catalog([...office, ...openai, ...workspace, ...load('google-gemini/skills'),
  ...load('vercel-labs/skills'), ...load('obra/skills'), ...discoverSkills(join(root, 'prasad-nimbalkar'))]);
const small = catalog(office);
assert.deepEqual([clients.length, small.length, wide.length], [14, 19, 190]);
const catalogs = [small, wide];
if (scale) {
  const extra = ['cloudflare/skills', 'expo/plugins/expo/skills', 'getsentry/skills', 'stripe/skills',
    'supabase/skills', 'microsoft/.github/plugins', 'github/skills'].flatMap(dir => discoverSkills(join(scale, dir)));
  const names = new Set(wide.map(s => s.name));
  const merged = [...wide, ...catalog(extra).filter(s => !names.has(s.name))];
  assert.equal(merged.length, 950);
  catalogs.push(merged);
}
const results = {};
function replay(group, skills, cases) {
  const { route } = createLocalRouter(skills);
  const row = results[group + '/' + skills.length] = { total: cases.length, correct: 0, wrong: 0, missed: 0, falseTriggers: 0, rejected: 0 };
  for (const [prompt, expected, probe] of cases) {
    assert.equal(typeof prompt, 'string');
    assert(expected === 'NONE' || skills.some(s => s.name === expected));
    const { selectedSkill } = route(prompt);
    if (expected === 'NONE') {
      if (probe ? selectedSkill !== probe : selectedSkill === 'NONE') row.rejected++;
      else row.falseTriggers++;
    } else if (selectedSkill === expected) row.correct++;
    else if (selectedSkill === 'NONE') row.missed++;
    else row.wrong++;
  }
}

replay('clients', clients, JSON.parse(readFileSync(new URL('delivery-cases.json', import.meta.url), 'utf8')));
const types = { pdf: 'PDF', pptx: 'PowerPoint presentation', xlsx: 'Excel workbook', docx: 'Word document' };
const steps = [], pairs = [], multi = [];
for (const [key, input] of Object.entries(types)) {
  for (const [name, target] of Object.entries(types)) {
    if (key === name) continue;
    pairs.push([`Convert the ${input} to an editable ${target}.`, name],
      [`Use the ${input} as source and create a ${target}.`, name]);
    steps.push([`Read the ${input}, then prepare a ${target}.`, name],
      [`Inspect the ${input}. The final deliverable is a ${target}.`, name],
      [`The primary output is a ${target}. Refer to the ${input} for details.`, name],
      [`先阅读 ${key}，然后生成 ${name} 文件。`, name]);
    multi.push([`Produce both a ${input} and a ${target}.`, 'NONE']);
  }
}

// Derive proxy labels outside the router. Only the original instruction is scored.
const lines = file => readFileSync(join(root, file), 'utf8').trim().split('\n').map(JSON.parse);
const officeval = lines('officeval.jsonl');
const proxy = officeval.flatMap(({ instruction, rubrics_json }) => {
  const rubric = JSON.parse(rubrics_json).dim1.join(' ').toLowerCase();
  const formats = new Set(rubric.match(/\b(?:pptx|docx|xlsx|pdf)\b/g));
  return formats.size === 1 ? [[instruction, [...formats][0]]] : [];
});
assert.deepEqual([officeval.length, proxy.length], [100, 92]);
for (const skills of catalogs) {
  replay('pairs', skills, pairs);
  replay('steps', skills, steps);
  replay('coequal', skills, multi);
  replay('OfficeVal', skills, proxy);
}
const routing = read('Cody-Sims/evals/routing.json').cases;
assert.equal(routing.length, 67);
replay('Cody-Sims', catalog(discoverSkills(join(root, 'Cody-Sims'))), routing.map(({ prompt, expected }) => {
  assert.equal(expected.length, 1);
  return [prompt, expected[0]];
}));
// A delivered file is a proxy for the primary task. Multiple different
// formats cannot establish a primary label, so report abstention separately.
function artifacts(group, rows, count, singleCount, multiCount) {
  const single = [], multi = [];
  for (const [prompt, files] of rows) {
    const labels = [...new Set(files.map(f => extname(f).slice(1).toLowerCase()))];
    if (!labels.length || !labels.every(t => Object.hasOwn(types, t))) continue;
    if (labels.length === 1) single.push([prompt, labels[0]]);
    else multi.push(prompt);
  }
  assert.deepEqual([rows.length, single.length, multi.length], [count, singleCount, multiCount]);
  for (const skills of catalogs) {
    replay(group, skills, single);
    if (group === 'Workspace/en' || group === 'Finch') {
      replay(group + ' ≥600', skills, single.filter(([p]) => p.length >= 600));
    }
    const { route } = createLocalRouter(skills);
    console.log(group, skills.length, 'multiple formats, abstained',
      multi.filter(p => route(p).selectedSkill === 'NONE').length, '/', multi.length);
  }
  return single;
}
const rows = [0, 100, 200].flatMap(offset => read('gdp' + offset + '.json').rows.map(({ row, truncated_cells }) => {
  assert.equal(truncated_cells.length, 0);
  return row;
}));
// The dataset viewer serves the current revision. Detect silent changes to
// instructions or labels even if row counts stay the same.
const inputs = rows.map(r => [r.task_id, r.prompt, r.deliverable_files]);
assert.equal(createHash('sha256').update(JSON.stringify(inputs)).digest('hex'),
  '924ec4ae0eef0a36389eb4a15010d9efaa4d15d7077b7fa05f1096d8f62486e5', 'GDPval inputs changed');
artifacts('GDPval', rows.map(r => [r.prompt, r.deliverable_files]), 220, 151, 22);
artifacts('PaperPusher', lines('paper.jsonl').map(r => [r.brief, r.deliverable_filenames]), 52, 40, 12);
artifacts('AgentSkillOS', lines('agentskillos.jsonl').map(r => [r.prompt, r.outputs]), 30, 4, 1);

// Keep binary anti-triggers separate. A negative forbids only its own skill.
const collection = discoverSkills(join(root, 'magnus919'));
const magnus = catalog(collection);
const exact = [], binary = [];
for (const { name, filePath } of collection) {
  for (const file of ['trigger-queries.json', 'trigger-probes.json', 'trigger-cases.json', 'triggers.json']) {
    const path = join(dirname(filePath), 'evals', file);
    if (!existsSync(path)) continue;
    const data = JSON.parse(readFileSync(path, 'utf8'));
    if (data.cases) {
      for (const item of data.cases) exact.push([item.prompt, item.expected_skill]);
      continue;
    }
    const tests = Array.isArray(data) ? data : data.probes ?? [
      ...data.should_trigger.map(prompt => ({ prompt, should_trigger: true })),
      ...data.should_not_trigger.map(prompt => ({ prompt, should_trigger: false })),
    ];
    for (const item of tests) {
      assert.equal(typeof item.should_trigger, 'boolean');
      binary.push([item.prompt ?? item.query, item.should_trigger ? name : 'NONE', name]);
    }
  }
}
assert.deepEqual([magnus.length, exact.length, binary.length], [224, 10, 130]);
replay('magnus/exact', magnus, exact);
replay('magnus/binary', magnus, binary);
// Optional long-brief replay. See briefs.md for the input preparation.
if (scale) {
  replay('briefs', clients, JSON.parse(readFileSync(new URL('brief-cases.json', import.meta.url), 'utf8')));
  artifacts('Workspace/en', lines('en.jsonl'), 388, 146, 9);
  artifacts('Workspace/cn', lines('cn.jsonl'), 388, 146, 10);
  const finch = new Map();
  for (const { instruction_en, reference_outputs } of lines('finch.jsonl')) {
    const files = reference_outputs.files;
    const key = file => [...new Set(file.map(path => extname(path).toLowerCase()))].sort();
    if (finch.has(instruction_en)) assert.deepEqual(key(files), key(finch.get(instruction_en)));
    finch.set(instruction_en, files);
  }
  const single = artifacts('Finch', [...finch], 168, 152, 0);
  if (evidence) {
    const { replayEvidence } = await import('./evidence.mjs');
    const mixed = replayEvidence(evidence, catalogs, single, replay);
    if (wording) {
      const { replayWording } = await import('./wording.mjs');
      replayWording(wording, mixed, replay);
      if (domain) {
        const { replayDomain } = await import('./domain.mjs');
        replayDomain(domain, mixed, replay);
      }
    }
  }
  const edits = [...new Set(lines('deck.jsonl').map(r => r.text))].map(prompt => [prompt, 'pptx']);
  assert.equal(edits.length, 171);
  for (const skills of catalogs) replay('DeckEdit', skills, edits);

  // Use only unseen, unambiguous prompts with an eligible target. A workflow
  // example tests its parent skill as a proxy, unlike an exact routing label.
  const dir = 'Cody-Sims/evals/skills';
  const seen = new Set([...routing.map(r => r.prompt), ...exact.map(r => r[0]), ...binary.map(r => r[0])]);
  function unique(rows) {
    const labels = new Map();
    for (const [p, name] of rows) {
      if (!seen.has(p)) labels.set(p, labels.has(p) && labels.get(p) !== name ? null : name);
    }
    return [...labels].filter(([, name]) => name);
  }
  const cody = unique(readdirSync(join(root, dir)).flatMap(name =>
    read(join(dir, name, 'routing.json')).cases.map(c => {
      assert.equal(c.expected.length, 1);
      return [c.prompt, c.expected[0]];
    })));
  const workflows = unique(collection.flatMap(({ name, filePath }) => {
    if (!magnus.some(s => s.name === name)) return [];
    const data = JSON.parse(readFileSync(join(dirname(filePath), 'evals/evals.json'), 'utf8'));
    assert.equal(data.skill_name, name);
    return data.evals.map(e => [e.prompt, name]);
  }));
  assert.deepEqual([cody.length, workflows.length], [302, 2726]);
  replay('Cody-Sims/routing', catalog(discoverSkills(join(root, 'Cody-Sims'))), cody);
  replay('magnus/workflows', magnus, workflows);
}
console.table(results);

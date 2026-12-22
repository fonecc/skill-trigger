// Optional offline holdout. See evidence.md for pinned inputs and label semantics.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

export function replayEvidence(root, catalogs, finch, replay) {
  const edge = 'open-edge-platform/.agents/skills';
  const paths = ['anthropics/plugins', 'atlassian/skills', 'google/skills', 'google/plugins',
    'microsoft/plugins', edge, 'scenario-labs/skills', 'wshobson/plugins', 'skill-eval', 'aws-samples/examples/data-analysis'];
  const files = paths.flatMap(dir => discoverSkills(join(root, dir)));
  const fresh = routingCatalog(lintSkills(files));
  const base = catalogs.at(-1);
  const existing = new Set(base.map(s => s.name));
  const mixed = [...base, ...fresh.filter(s => !existing.has(s.name))];
  assert.deepEqual([files.length, fresh.length, mixed.length], [956, 819, 1767]);

  const text = file => readFileSync(join(root, file), 'utf8');
  const read = file => JSON.parse(text(file));
  const lines = file => text(file).trim().split('\n').map(JSON.parse);
  const binary = [], tasks = [];
  function add(name, rows) {
    if (!fresh.some(s => s.name === name)) return;
    for (const { prompt, query, should_trigger: trigger } of rows) {
      const p = prompt ?? query;
      if (!p) continue;
      if (typeof trigger === 'boolean') binary.push([p, trigger ? name : 'NONE', name]);
      else tasks.push([p, name]);
    }
  }
  for (const dir of [edge, 'microsoft/evals']) {
    for (const path of readdirSync(join(root, dir), { recursive: true })) {
      if (basename(path) !== 'evals.json') continue;
      const { skill_name: name, evals } = read(join(dir, path));
      add(name, evals);
      const triggers = join(dir, dirname(path), 'trigger-evals.json');
      if (existsSync(join(root, triggers))) add(name, read(triggers));
    }
  }
  add('skill-eval', read('aws-samples/evals/eval_queries.json'));
  add('data-analysis', read('aws-samples/examples/data-analysis/evals/eval_queries.json'));
  const unique = rows => [...new Map(rows.map(row => [JSON.stringify(row), row])).values()];
  const triggers = unique(binary), workflows = unique(tasks);
  assert.deepEqual([triggers.length, workflows.length], [154, 303]);
  for (const skills of [fresh, mixed]) {
    replay('trigger', skills, triggers);
    replay('workflow', skills, workflows);
    replay('commands', skills, fresh.map(({ name }) => ['/' + name, name]));
  }
  replay('Finch', mixed, finch);
  // Out-of-domain probes are separate from upstream per-skill negatives.
  const math = lines('gsm.jsonl').map(({ question }) => [question, 'NONE']);
  const bank = lines('bank.jsonl').map(prompt => [prompt, 'NONE']);
  assert.deepEqual([math.length, bank.length], [1319, 3080]);
  for (const skills of [...catalogs.slice(1), fresh, mixed]) {
    replay('GSM8K', skills, math);
    replay('Banking77', skills, bank);
  }
  return mixed;
}

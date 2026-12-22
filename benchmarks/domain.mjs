// Optional domain replay. See domain.md for snapshots and the scope of each negative.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

export function replayDomain(root, base, replay) {
  const dirs = ['PaddleHQ/skills', 'airwallex/plugins', 'paytm/skills', 'cockroachlabs/skills',
    'confluentinc/skills', 'timescale/skills', 'Snowflake-Labs/skills', 'Snowflake-Labs/plugins',
    'anthropics/plugins', 'anthropics/external_plugins', 'twilio/skills', 'zime-ai/skills'];
  const files = dirs.flatMap(dir => discoverSkills(join(root, dir)).filter(s => !/[\\/]evals[\\/]/.test(s.filePath))
    // Simulate installing namespaced packages in folders named for the skill.
    .map(s => /^(?:PaddleHQ|paytm)\//.test(dir) ? { ...s, dirName: s.name } : s));
  const fresh = routingCatalog(lintSkills(files));
  const names = new Set(base.map(s => s.name));
  const mixed = [...base, ...fresh.filter(s => !names.has(s.name))];
  assert.deepEqual([files.length, fresh.length, mixed.length], [411, 281, 2045]);

  // The enclosing skill is a proxy label. Two eval bundles use shorter names.
  const tasks = new Map();
  for (const { name, filePath } of files.filter(s => /[\\/]confluentinc[\\/]/.test(s.filePath))) {
    const { evals } = JSON.parse(readFileSync(join(dirname(filePath), 'evals/evals.json'), 'utf8'));
    for (const { prompt } of evals) {
      const key = prompt.trim().toLowerCase().replace(/\s+/g, ' ');
      if (tasks.has(key)) assert.equal(tasks.get(key)[1], name);
      else tasks.set(key, [prompt, name]);
    }
  }
  assert.equal(tasks.size, 197);
  for (const skills of [fresh, mixed]) {
    replay('Confluent', skills, [...tasks.values()]);
    replay('commands', skills, fresh.map(s => ['/' + s.name, s.name]));
  }

  const text = file => readFileSync(join(root, file), 'utf8');
  const lines = file => text(file).trim().split('\n').map(JSON.parse);
  const retail = lines('retail.jsonl').filter(([, intent]) => intent !== 'make_transfer');
  const customer = lines('customer.jsonl');
  const drop = lines('drop.jsonl');
  assert.equal(drop.length, 7447);
  const aqua = lines('aqua.json').map(row => row.question);
  const geo = JSON.parse(text('geography.json')).flatMap(row => row.sentences.map(({ text, variables }) =>
    text.replace(/\b\w+\d+\b/g, key => variables[key] ?? key)));
  assert.deepEqual([retail.length, customer.length, aqua.length, geo.length], [24091, 24264, 254, 877]);
  for (const skills of [base, mixed]) {
    for (const target of ['stripe-pay', 'qdrant-scaling']) assert.ok(skills.some(s => s.name === target));
    replay('Retail', skills, retail.map(([p]) => [p, 'NONE', 'stripe-pay']));
    replay('Support', skills, customer.map(([p]) => [p, 'NONE', 'stripe-pay']));
    replay('DROP', skills, drop.map(p => [p, 'NONE', 'qdrant-scaling']));
    replay('AQuA', skills, aqua.map(p => [p, 'NONE', 'qdrant-scaling']));
    replay('Geography', skills, geo.map(p => [p, 'NONE', 'qdrant-scaling']));
  }
}

// Optional offline tests. See wording.md for source revisions and label limits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';

export function replayWording(root, base, replay) {
  const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
  const dirs = ['agent-browser/skills', 'aspire-skills/skills', 'chrome-devtools-mcp/skills',
    'firecrawl/skills', 'mcp-server-guide/skills', 'mcp-server-guide/workflow-skills',
    'modern-web-guidance/skills', 'openai-agents-python/.agents/skills', 'playwright-cli/skills',
    'plugins', 'tavily-ai/skills'];
  const files = dirs.flatMap(dir => discoverSkills(join(root, dir)));
  const fresh = routingCatalog(lintSkills(files));
  const names = new Set(base.map(s => s.name));
  const mixed = [...base, ...fresh.filter(s => !names.has(s.name))];
  assert.deepEqual([files.length, fresh.length, mixed.length], [536, 409, 2170]);

  // SkillRetBench is a metadata-only retrieval test. Its human-readable titles
  // can repeat. Use the benchmark IDs and keep their descriptions on collisions.
  const library = read('skill_corpus.json').skills.filter(s => /^[a-z0-9-]+$/.test(s.skill_id))
    .map(({ skill_id: name, description }) => ({ name, description }));
  const ids = new Set(library.map(s => s.name));
  const expanded = [...library, ...mixed.filter(s => !ids.has(s.name))];
  const cases = new Map();
  for (const { query, gold_skills: targets } of read('skillretbench_queries.json').queries) {
    if (targets.length !== 1) continue;
    const key = query.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!cases.has(key)) cases.set(key, [query, targets[0]]);
    else if (cases.get(key)?.[1] !== targets[0]) cases.set(key, null);
  }
  const unique = [...cases.values()].filter(Boolean);
  assert.deepEqual([ids.size, expanded.length, unique.length], [500, 2661, 804]);
  for (const skills of [library, expanded]) replay('SkillRetBench', skills, unique);
  for (const skills of [fresh, mixed]) replay('commands', skills, fresh.map(s => ['/' + s.name, s.name]));

  const math = read('svamp.json').map(row => [row.Body + ' ' + row.Question, 'NONE']);
  const open = read('clinc.json').oos_test.map(([text]) => [text, 'NONE']);
  assert.deepEqual([math.length, open.length], [1000, 1000]);
  for (const skills of [fresh, base, mixed, expanded]) {
    replay('SVAMP', skills, math);
    replay('CLINC', skills, open);
  }
}

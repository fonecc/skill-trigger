// Offline. See scale.md for the pinned snapshots and label conventions.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/direction.mjs <direction-snapshots> [format-skills]');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const sources = ['anthropics', 'vercel-labs', 'n8n-io', 'google-labs-code', 'MystenLabs',
  'luongnv89', 'chenhunghan', 'danielsogl', 'dzivkovi', 'Xaaalera'];
const files = sources.flatMap(source => discoverSkills(join(root, source)));
const skills = routingCatalog(lintSkills(files));
const names = new Set(skills.map(s => s.name));
const { route } = createLocalRouter(skills);
const rows = {};
function probe(group, prompt, name, negative = false, select = route) {
  assert.equal(typeof prompt, 'string');
  const row = rows[group] ??= { unavailable: 0, correct: 0, wrong: 0, missed: 0, falseTriggers: 0, rejected: 0 };
  if (select === route && name !== 'NONE' && !names.has(name)) return row.unavailable++;
  const { selectedSkill } = select(prompt);
  if (name === 'NONE') {
    if (selectedSkill === 'NONE') row.rejected++;
    else row.falseTriggers++;
  } else if (negative) {
    // An upstream negative forbids only the associated skill.
    if (selectedSkill === name) row.falseTriggers++;
    else row.rejected++;
  } else if (selectedSkill === name) row.correct++;
  else if (selectedSkill === 'NONE') row.missed++;
  else row.wrong++;
}

for (const { name, filePath } of files) {
  const dir = dirname(filePath);
  const evals = join(dir, 'evals');
  const triggers = ['branded-docx', 'read-along'].includes(name)
    ? [join(root, 'dzivkovi', name + '-workspace', 'trigger-eval.json')]
    : [join(evals, 'trigger-eval.json'), join(evals, 'trigger-evals.json')];
  for (const file of triggers.filter(existsSync)) {
    for (const { query, should_trigger } of read(file)) {
      assert.equal(typeof should_trigger, 'boolean');
      probe('triggers', query, name, !should_trigger);
    }
  }
  const path = basename(dirname(dirname(dir))) === 'luongnv89'
    ? join(root, 'luongnv89', 'meta', basename(dir), 'evals', 'evals.json')
    : join(evals, 'evals.json');
  if (!existsSync(path)) continue;
  const data = read(path);
  for (const { prompt, kind } of data.evals ?? data) {
    if (kind === 'negative-trigger') probe('negative triggers', prompt, name, true);
    else if (kind !== 'negative') probe('workflow proxy', prompt, name);
    if (kind === 'happy-path') probe('added context', 'A colleague mentioned Jira. ' + prompt, name);
  }
}
// Require NONE when no converter supports the reverse operation. Merely
// avoiding the forward converter could hide a different false trigger.
for (const to of ['book', 'confluence', 'epub', 'pdf']) {
  probe('direction controls', `Convert markdown to ${to}.`, 'markdown-to-' + to);
  probe('direction controls', `Convert ${to} to markdown.`, 'NONE');
}
assert.deepEqual([files.length, skills.length], [432, 318]);

if (process.argv[3]) {
  const mixed = routingCatalog(lintSkills([...files, ...discoverSkills(process.argv[3])]));
  const formats = [
    ['pdf', 'markdown', 'pdf-to-markdown'], ['epub', 'markdown', 'epub-to-markdown'],
    ['markdown', 'pdf', 'markdown-to-pdf'], ['markdown', 'epub', 'markdown-to-epub'],
    ['markdown', 'html', 'baoyu-markdown-to-html'], ['url', 'markdown', 'baoyu-url-to-markdown'],
    ['html', 'markdown', 'NONE'], ['markdown', 'url', 'NONE'],
  ];
  const converters = mixed.filter(s => formats.some(([, , name]) => s.name === name));
  assert.deepEqual([converters.length, mixed.length], [6, 322]);
  for (const catalog of [converters, mixed]) {
    const { route: select } = createLocalRouter(catalog);
    for (const [a, b, name] of formats) {
      for (const prompt of [`Convert ${a} to ${b}.`, `Turn this ${a} into ${b}.`, `把 ${a} 转换成 ${b}。`]) {
        probe('formats/' + catalog.length, prompt, name, false, select);
      }
    }
  }
}
console.log(files.length, 'files,', skills.length, 'eligible');
console.table(rows);

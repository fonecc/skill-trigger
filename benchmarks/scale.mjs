// Offline replay against the snapshots in scale.md. Read upstream data only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { evaluate, routingCatalog } from '../src/evaluator.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { createLocalRouter, descriptionOverlaps } from '../src/router-local.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/scale.mjs <snapshots>');
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const roots = ['cloudflare/skills', 'expo/plugins/expo/skills', 'getsentry/skills', 'stripe/skills',
  'supabase/skills', 'microsoft/.github/plugins', 'github/skills'];
const sets = Object.fromEntries(roots.map(dir => [dir.split('/')[0], discoverSkills(join(root, dir))]));
sets.merged = Object.values(sets).flat();
const catalogs = {};
const inventory = {};
for (const [name, files] of Object.entries(sets)) {
  const skills = lintSkills(files);
  const catalog = routingCatalog(skills);
  catalogs[name] = catalog;
  const { route } = createLocalRouter(catalog);
  inventory[name] = { files: files.length, eligible: catalog.length, errors: skills.filter(s => s.errors.length).length,
    overlaps: descriptionOverlaps(catalog).length, slashHits: catalog.filter(s => route('/' + s.name).selectedSkill === s.name).length };
}
console.table(inventory);
assert.equal(sets.merged.length, 789, 'Check snapshot revisions and extraction paths');

// Psych reads arbitrary scenario YAML, beyond the CLI's frontmatter subset.
const microsoft = JSON.parse(execFileSync('ruby', ['--disable-gems', '-rjson', '-rpsych', '-e', `
  rows = Dir["tests/scenarios/*/scenarios.yaml"].sort.flat_map do |path|
    Psych.safe_load(File.read(path)).fetch("scenarios").map do |item|
      [File.basename(File.dirname(path)), item.fetch("prompt").strip]
    end
  end
  puts JSON.generate(rows)
`], { cwd: join(root, 'microsoft'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
const getsentry = ['pr-writer', 'skill-writer'].flatMap(skill => {
  const dir = `getsentry/skills/${skill}/evals/scenarios`;
  return readdirSync(join(root, dir)).sort().filter(f => f.endsWith('.json')).map(f => [skill, read(join(dir, f)).prompt]);
});
const github = [
  ...read('github/skills/foundry-agentic-loop/evals/evals.json').evals.map(e => ['foundry-agentic-loop', e.prompt]),
  ...read('github/skills/web-performance-investigation/evaluations.json').cases.map(e => ['web-performance-investigation', e.input]),
];
assert.deepEqual([microsoft.length, getsentry.length, github.length], [1255, 4, 64]);
const results = {};
for (const [name, rows] of Object.entries({ microsoft, getsentry, github })) {
  const catalog = catalogs[name];
  const labels = new Set(catalog.map(s => s.name));
  const missing = rows.filter(([skill]) => !labels.has(skill));
  const cases = rows.filter(([skill]) => labels.has(skill)).map(([expectedSkill, prompt]) => ({ expectedSkill, prompt }));
  const { passed, collisions, cases: baseline } = await evaluate(catalog, cases, { explain: name === 'microsoft' });
  const missed = collisions.filter(c => c.actualSkill === 'NONE').length;
  results[name] = { unavailable: missing.length, evaluated: cases.length, passed, missed, wrong: collisions.length - missed };
  if (missing.length) console.log(name, 'unavailable targets:', [...new Set(missing.map(([skill]) => skill))]);
  if (name === 'microsoft') {
    const family = skill => skill.replace(/-(py|ts|java|dotnet|rust)$/, '');
    const variants = collisions.filter(c => family(c.expectedSkill) === family(c.actualSkill));
    console.log('Same SDK, different language suffix:', variants.length);
    const languages = { py: 'Python', ts: 'TypeScript', java: 'Java', dotnet: 'C#', rust: 'Rust' };
    const suffix = name => name.split('-').at(-1);
    const below = variants.filter(({ explanation: e }) =>
      e.candidates.find(c => c.rank === e.expectedRank)?.score < e.threshold);
    console.log('Language breakdown:', Object.fromEntries(Object.keys(languages).map(k =>
      [k, variants.filter(c => suffix(c.expectedSkill) === k).length])));
    console.log('Below cutoff:', below.length, 'Shared prompt with different labels:',
      variants.filter(c => cases.some(other => other.prompt === c.prompt && other.expectedSkill !== c.expectedSkill)).length);
    // Diagnostic only. These modified prompts leak the label and never count as successes.
    if (variants.length) {
      const explicit = await evaluate(catalog, variants.map(({ expectedSkill, prompt }) =>
        ({ expectedSkill, prompt: languages[suffix(expectedSkill)] + ': ' + prompt })));
      console.log('With target language supplied:', explicit.passed, '/', explicit.total);
    }
    // Change only the catalog wording. Keep the requests, labels and router fixed.
    const edited = catalog.map(s => s.name.endsWith('-dotnet') ? { ...s, description: 'C# ' + s.description } : s);
    const trial = await evaluate(edited, cases);
    console.log('Prefix .NET descriptions with C#:', {
      gained: trial.cases.filter((c, i) => c.passed && !baseline[i].passed).length,
      lost: trial.cases.filter((c, i) => !c.passed && baseline[i].passed).length,
    });
  }
}
console.table(results);

// Synthetic trigger controls, one skill at a time. The second request shares vocabulary.
const controls = [
  ['web-perf', 'Diagnose the drop in Lighthouse performance scores after the homepage rewrite.', 'Write a short introduction to the Lighthouse project for our wiki.'],
  ['eas-update', 'Publish an over-the-air EAS Update to the preview channel.', 'Update the app icon in our design file.'],
  ['pr-writer', 'Draft the PR title and body for these changes.', '帮我把这段 PR 描述翻译成法语。'],
  ['stripe-docs', 'Look up the webhook event fields in the Stripe API reference.', 'Translate our Stripe invoice email to Spanish.'],
  ['supabase-postgres-best-practices', 'Use EXPLAIN to diagnose slow queries and suggest Postgres indexes.', 'Fix the alignment of the Postgres logo in the footer.'],
  ['azure-storage-blob-py', 'Use the Python Azure Blob Storage SDK to list blobs in the container.', 'In this Python script replace Azure Blob Storage with a local folder.'],
  ['csharp-xunit', 'Write data-driven XUnit tests for this C# method.', '把这份 xUnit 测试报告翻译成中文。'],
];
const triggers = {};
for (const [skill, positive, negative] of controls) {
  const files = sets.merged.filter(s => s.name === skill);
  assert.equal(files.length, 1, skill);
  const { cases } = await evaluate(lintSkills(files), [
    { query: positive, should_trigger: true }, { query: negative, should_trigger: false },
  ]);
  triggers[skill] = { positivePassed: cases[0].passed, negativePassed: cases[1].passed };
}
console.table(triggers);

function medianMs(run) {
  run();
  const times = Array.from({ length: 9 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  });
  return times.sort((a, b) => a - b)[4].toFixed(2);
}

// Ignore labels for timing. Include every input, even repeated prompts and unavailable targets.
const { route } = createLocalRouter(catalogs.merged);
console.log(process.version, 'ICU', process.versions.icu);
console.log('Overlap scan (ms):', medianMs(() => descriptionOverlaps(catalogs.merged)));
console.log('1,255 routes (ms):', medianMs(() => { for (const [, prompt] of microsoft) route(prompt); }));

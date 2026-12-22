// Run from the checkout with npm run verify:release. Exercise only the installed CLI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const pkg = read('package.json');
assert.equal(read('.claude-plugin/plugin.json').version, pkg.version, 'Plugin and CLI versions differ');
assert.deepEqual(Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies }), []);

const dir = mkdtempSync(join(tmpdir(), 'skill-trigger-release-'));
function npm(cwd, ...args) {
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args, '--offline', '--ignore-scripts',
    '--no-audit', '--no-fund', '--cache', join(dir, 'cache')], { cwd, encoding: 'utf8' });
}

try {
  const [pack] = JSON.parse(npm(process.cwd(), 'pack', '--json', '--pack-destination', dir));
  for (const { path } of pack.files) {
    assert.match(path, /^(?:LICENSE|README(?:\.zh-CN)?\.md|package\.json|bin\/skill-trigger\.mjs|src\/[\w-]+\.mjs)$/);
  }
  writeFileSync(join(dir, 'package.json'), '{}');
  npm(dir, 'install', '--no-package-lock', join(dir, pack.filename));
  const run = (...args) => {
    const options = { cwd: dir, encoding: 'utf8' };
    if (process.platform === 'win32') {
      return execFileSync(process.execPath, [join(dir, 'node_modules', pkg.name, pkg.bin['skill-trigger']), ...args], options);
    }
    return execFileSync(join(dir, 'node_modules', '.bin', 'skill-trigger'), args, options);
  };
  assert.equal(run('--version').trim(), pkg.version);

  const skills = join(dir, 'skills');
  cpSync('test/fixtures/skills', skills, { recursive: true });
  const demo = JSON.parse(run('skills', '--strict', '--format', 'json'));
  assert.deepEqual([demo.discovery.eligible, demo.evaluation.tp, demo.evaluation.tn, demo.evaluation.total], [3, 9, 3, 12]);

  // Keep the real targets. A known miss must never turn into a wrong selection.
  const { catalog, cases } = read('benchmarks/mixed-routing-cases.json');
  for (const { name, description } of catalog) {
    mkdirSync(join(skills, name));
    writeFileSync(join(skills, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n`);
  }
  const probes = [...cases, ...read('benchmarks/mixed-routing-holdout.json')];
  writeFileSync(join(dir, 'cases.json'), JSON.stringify(probes));
  const report = JSON.parse(run('skills', '--eval', '../cases.json', '--format', 'json', '--explain'));
  const { positive, negative, collisions, passed } = report.evaluation;
  assert.deepEqual([report.discovery.eligible, positive.total, negative.total], [10, 60, 30]);
  assert.equal(passed + collisions.length, 90);
  const previous = new Map(read('test/fixtures/mixed-failures.json').map(row => [row.prompt, row]));
  for (const { prompt, expectedSkill, actualSkill, explanation } of collisions) {
    const old = previous.get(prompt);
    assert.equal(old?.expectedSkill, expectedSkill, `New failure: ${prompt}`);
    if (actualSkill !== 'NONE') assert.equal(actualSkill, old.actualSkill, `Changed selection: ${prompt}`);
    assert.ok(explanation.code, prompt);
  }
  console.log(`${pack.filename} (${pack.size} bytes) · demo 12/12 · mixed ${passed}/90 · ${collisions.length} known failures`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const helper = fileURLToPath(new URL('../hooks/lint-file.mjs', import.meta.url));

test('plugin lints only the requested SKILL.md and stays quiet when it is clean', t => {
  const dir = mkdtempSync(join(tmpdir(), 'skill trigger hook '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const lint = file => execFileSync(process.execPath, [helper, file], { encoding: 'utf8' });
  const file = join(dir, 'SKILL.md');
  writeFileSync(file, 'No frontmatter');
  assert.match(lint(file), /^skill-trigger: SKILL\.md:1 \[frontmatter-valid\]/);
  assert.equal(lint(join(dir, 'README.md')), '');
  const clean = fileURLToPath(new URL('./fixtures/skills/code-review/SKILL.md', import.meta.url));
  assert.equal(lint(clean), '');
  assert.equal(lint(join(dir, 'missing', 'SKILL.md')), '');
  assert.equal(execFileSync(process.execPath, [helper], { encoding: 'utf8' }), '');
});

test('plugin shows only the first error ahead of earlier warnings and counts all findings', t => {
  const dir = mkdtempSync(join(tmpdir(), 'skill trigger hook '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'review'));
  const file = join(dir, 'review', 'SKILL.md');
  const lint = () => execFileSync(process.execPath, [helper, file], { encoding: 'utf8' }).trim();
  const header = '---\nname: review\ndescription: Review this patch.\n---\n';
  writeFileSync(file, header);
  assert.match(lint(), /^skill-trigger: SKILL\.md:3 \[description-length\].*\(1 finding\(s\)\)$/);
  writeFileSync(file, header + '[One](first.md)\n[Two](second.md)\n');
  assert.match(lint(), /^skill-trigger: SKILL\.md:5 \[broken-relative-links\].*first\.md \(3 finding\(s\)\)$/);
});

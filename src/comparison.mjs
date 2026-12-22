import { routingCatalog } from './evaluator.mjs';

// Compare the decisions, not rounded summary metrics. Reports can come from
// older releases without explanations, and case order has no significance.
export function compareReports(baseline, current) {
  const old = baseline?.evaluation;
  const next = current.evaluation;
  if (old?.mode !== 'local' || next?.mode !== 'local' || !Array.isArray(old.cases) || !Array.isArray(baseline.skills)) {
    throw new Error('--baseline requires a local JSON report and a current local evaluation.');
  }
  if (old.threshold !== next.threshold) throw new Error('--baseline cutoff differs.');
  const catalog = new Map(routingCatalog(current.skills).map(s => [s.name, s.description]));
  const previous = routingCatalog(baseline.skills);
  if (previous.length !== catalog.size || new Set(previous.map(s => s.name)).size !== catalog.size ||
      previous.some(s => catalog.get(s.name) !== s.description)) {
    throw new Error('--baseline eligible skill names or descriptions differ.');
  }
  const rows = new Map(old.cases.map(c => [c?.id, c]));
  if (rows.size !== old.cases.length || rows.size !== old.total || rows.size !== next.cases.length) {
    throw new Error('--baseline needs the same cases with unique IDs.');
  }
  if (old.cases.filter(c => c?.passed).length !== old.passed) {
    throw new Error('--baseline pass count disagrees with its case results.');
  }
  const result = { unchanged: 0, fixed: 0, regressed: 0, wrongToMiss: 0, missToWrong: 0, wrongToWrong: 0, changes: [] };
  for (const { id, prompt, expectedSkill, selectedSkill: after } of next.cases) {
    const row = rows.get(id);
    if (!row || row.prompt !== prompt || row.expectedSkill !== expectedSkill) {
      throw new Error(`--baseline case ID, prompt or target differs for ${id}.`);
    }
    const before = row.selectedSkill;
    if ((before !== 'NONE' && !catalog.has(before)) || row.passed !== (before === expectedSkill)) {
      throw new Error(`--baseline has an invalid decision for ${id}.`);
    }
    if (before === after) {
      result.unchanged++;
      continue;
    }
    let kind;
    if (before === expectedSkill) kind = 'regressed';
    else if (after === expectedSkill) kind = 'fixed';
    else if (after === 'NONE') kind = 'wrongToMiss';
    else if (before === 'NONE') kind = 'missToWrong';
    else kind = 'wrongToWrong';
    result[kind]++;
    result.changes.push({ id, expectedSkill, before, after, kind });
  }
  return result;
}

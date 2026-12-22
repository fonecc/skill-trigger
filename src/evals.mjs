import { readFileSync } from 'node:fs';

function caseList(data) {
  const cases = Array.isArray(data) ? data : data?.cases;
  if (!Array.isArray(cases)) throw new Error('Expected an array of cases or an object with a cases array.');
  return cases;
}

export function readCases(file, optional) {
  try {
    return caseList(JSON.parse(readFileSync(file, 'utf8').replace(/^\u{feff}/u, '')));
  } catch (error) {
    if (optional && error.code === 'ENOENT') return [];
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}

function singleTarget({ expectedSkills, expectedSkill, skill, shouldActivate }, names, path) {
  if (!Array.isArray(expectedSkills) || expectedSkills.length > 1) {
    throw new Error(`${path}.expectedSkills must be an array with at most one skill. Routing is single-select.`);
  }
  if (expectedSkills.length && !names.has(expectedSkills[0])) {
    throw new Error(`${path}.expectedSkills must contain a known skill name or be empty.`);
  }
  const target = expectedSkills[0] ?? 'NONE';
  if (expectedSkill !== undefined && (expectedSkill ?? 'NONE') !== target) {
    throw new Error(`${path}.expectedSkill conflicts with expectedSkills.`);
  }
  // shouldActivate applies to the probed skill, not to the whole catalog.
  if ((skill !== undefined || shouldActivate !== undefined) && !names.has(skill)) {
    throw new Error(`${path}.skill must name a known skill.`);
  }
  if (shouldActivate !== undefined && shouldActivate !== (skill === target)) {
    throw new Error(`${path}.shouldActivate must be ${skill === target} for skill "${skill}".`);
  }
  return target;
}

export function normalizeCases(data, names, discovered = names.size) {
  const ids = new Set();
  return caseList(data).map((sample, index) => {
    const path = `cases[${index}]`;
    if (!sample || typeof sample !== 'object' || Array.isArray(sample)) throw new Error(`${path} must be an object.`);
    const { id = `case-${index + 1}` } = sample;
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error(`${path}.id must be a unique, non-empty string.`);
    ids.add(id);

    let { prompt, expectedSkill } = sample;
    if (sample.should_trigger !== undefined) {
      if (discovered !== 1) throw new Error(`${path}.should_trigger requires a single SKILL.md. Scan its directory or use prompt and expectedSkill.`);
      if (typeof sample.should_trigger !== 'boolean') throw new Error(`${path}.should_trigger must be a boolean.`);
      if (typeof sample.query !== 'string' || !sample.query.trim()) throw new Error(`${path}.query must be a non-empty string.`);
      if (['prompt', 'expectedSkill', 'expectedSkills', 'shouldActivate', 'shouldTrigger'].some(key => key in sample)) {
        throw new Error(`${path}.should_trigger cannot be mixed with other case formats.`);
      }
      if (sample.skill !== undefined && !names.has(sample.skill)) throw new Error(`${path}.skill must name the scanned skill.`);
      prompt = sample.query;
      expectedSkill = sample.should_trigger ? [...names][0] : null;
    } else if (sample.expectedSkills !== undefined) {
      expectedSkill = singleTarget(sample, names, path);
    } else if (prompt === undefined && expectedSkill === undefined && typeof sample.shouldTrigger === 'boolean') {
      if (!names.has(sample.skill)) throw new Error(`${path}.skill must name a known skill.`);
      prompt = sample.query;
      expectedSkill = sample.shouldTrigger ? sample.skill : null;
    }
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Error(`${path}.prompt must be a non-empty string.`);
    if (expectedSkill === null) expectedSkill = 'NONE';
    if (expectedSkill !== 'NONE' && !names.has(expectedSkill)) {
      throw new Error(`${path}.expectedSkill must be a known skill, null or "NONE".`);
    }
    const type = expectedSkill === 'NONE' ? 'negative' : 'positive';
    if (sample.type !== undefined && sample.type !== type) {
      throw new Error(`${path}.type must be "${type}" for expectedSkill "${expectedSkill}".`);
    }
    return { id, prompt, expectedSkill, type };
  });
}

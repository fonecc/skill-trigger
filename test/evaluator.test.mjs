import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { evaluate } from '../src/evaluator.mjs';
import { normalizeCases } from '../src/evals.mjs';
import { createLocalRouter, descriptionOverlaps, tokenize } from '../src/router-local.mjs';
import { createLLMRouter } from '../src/router-llm.mjs';

const catalog = [
  { name: 'lint', description: 'Check source files for formatting errors and style violations.' },
  { name: 'notes', description: 'Draft release announcements from the changelog.' },
];
const decision = { selectedSkill: 'lint', confidence: 0.9, reason: 'The prompt requests a style check.' };
const openai = { OPENAI_API_KEY: 'mock-key' };
const completion = text => Response.json({ choices: [{ finish_reason: 'stop', message: { content: text } }] });

test('accepts both case file formats, null, NONE and legacy starter files', async () => {
  const cases = [
    { id: 'p', prompt: 'Check source files for style violations.', expectedSkill: 'lint', type: 'positive' },
    { id: 'n1', prompt: 'Plan a holiday.', expectedSkill: null, type: 'negative' },
    { id: 'n2', prompt: 'Compute 17 + 25.', expectedSkill: 'NONE', type: 'negative' },
  ];
  const array = await evaluate(catalog, cases);
  assert.deepEqual(array, await evaluate(catalog, { cases }));
  assert.equal(array.accuracy, 1);
  assert.deepEqual(array.cases.map(c => c.selectedSkill), ['lint', 'NONE', 'NONE']);
  const legacy = await evaluate(catalog, [{ skill: 'lint', query: 'Use lint.', shouldTrigger: true }]);
  assert.equal(legacy.passed, 1);
  assert.equal(await evaluate(catalog, []), null);
});

test('rejects invalid or ambiguous skill-creator labels before routing', async () => {
  const sample = { query: 'Check source files.', should_trigger: false };
  for (const fields of [{ query: ' ' }, { should_trigger: 'false' }, { skill: 'notes' },
    { expectedSkills: ['lint'] }, { shouldTrigger: true }, { prompt: 'Run lint.' }]) {
    await assert.rejects(evaluate([catalog[0]], [{ ...sample, ...fields }], { mode: 'llm', env: {} }), /cases\[0\]/);
  }
  for (const skills of [[], catalog, [catalog[0], catalog[0]]]) {
    await assert.rejects(evaluate(skills, [sample]), /should_trigger requires a single/);
  }
});

test('scores exact empty and singleton target sets without using the answer as the decision', async () => {
  const result = await evaluate(catalog, { cases: [
    { prompt: 'Use lint.', expectedSkills: [] },
    { prompt: 'Use lint.', expectedSkills: ['notes'] },
    { prompt: 'Use lint.', expectedSkills: ['lint'] },
  ] });
  assert.deepEqual(result.cases.map(c => c.selectedSkill), ['lint', 'lint', 'lint']);
  assert.deepEqual([result.tp, result.fp, result.fn, result.tn], [1, 2, 1, 0]);
});

test('rejects ambiguous or inconsistent target sets before routing', async () => {
  const sample = { prompt: 'Use lint.', skill: 'lint', shouldActivate: true, expectedSkills: ['lint'] };
  for (const [fields, field] of [
    [{ expectedSkills: 'lint' }, 'expectedSkills'], [{ expectedSkills: null }, 'expectedSkills'],
    [{ expectedSkills: [null] }, 'expectedSkills'], [{ expectedSkills: ['unknown'] }, 'expectedSkills'],
    [{ expectedSkills: ['lint', 'notes'] }, 'expectedSkills'], [{ expectedSkill: null }, 'expectedSkill'],
    [{ skill: 'unknown' }, 'skill'], [{ shouldActivate: 'true' }, 'shouldActivate'],
    [{ shouldActivate: false }, 'shouldActivate'], [{ expectedSkills: [] }, 'shouldActivate'],
  ]) {
    await assert.rejects(evaluate(catalog, [{ ...sample, ...fields }], { mode: 'llm', env: {} }),
      error => error.message.startsWith(`cases[0].${field} `));
  }
});

test('a legacy shouldTrigger label cannot contradict an explicit target', () => {
  const names = new Set(['lint', 'notes']);
  const sample = { prompt: 'Run lint.', skill: 'lint', shouldTrigger: false };
  for (const target of [{ expectedSkill: 'lint' }, { expectedSkills: ['lint'] }]) {
    assert.throws(() => normalizeCases([{ ...sample, ...target }], names), /cases\[0\]\.shouldTrigger/);
  }
});

test('rejects malformed cases before starting any requests', async () => {
  const sample = { id: 'valid', prompt: 'Run lint.', expectedSkill: 'lint' };
  for (const bad of [null, {}, { ...sample, id: 'valid' }, { ...sample, id: 'bad', type: 'negative' },
    { prompt: ' ', expectedSkill: null }, { prompt: 'x', expectedSkill: 'unknown' }, { prompt: 'x' }]) {
    await assert.rejects(evaluate(catalog, [sample, bad], { mode: 'llm', env: {} }), /cases\[1\]/);
  }
  assert.throws(() => normalizeCases({ cases: {} }, new Set()), /cases array/);
});

test('normalizes camelCase, acronyms, kebab-case, inflections and stopwords', () => {
  assert.deepEqual(tokenize('Please use parseHTTPResponse'), tokenize('parse-http-response'));
  assert.deepEqual(tokenize('APIs, IDs and URLs'), tokenize('API ID URL'));
  assert.deepEqual(tokenize('reviewing codeChanges'), tokenize('review code-changes'));
  assert.deepEqual(tokenize('migrations'), tokenize('migrating'));
  assert.deepEqual(tokenize('the and for this skill'), []);
  assert.notDeepEqual(tokenize('MySQL'), tokenize('PostgreSQL'));
});

test('BM25 rewards adjacent phrases and abstains on ties independently of catalog order', () => {
  const one = { name: 'alpha', description: 'Weekly project reports and estimates' };
  const two = { name: 'beta', description: 'Weekly reports and project estimates' };
  const { route } = createLocalRouter([one, two]);
  assert.equal(route('weeklyReports').selectedSkill, 'beta');
  for (const skills of [[one, two], [two, one]]) {
    const tied = createLocalRouter(skills, { threshold: 0, explain: true }).route('weekly');
    assert.equal(tied.selectedSkill, 'NONE');
    assert.deepEqual(tied.candidates.map(c => c.name), ['alpha', 'beta']);
  }
  assert.equal(createLocalRouter([one], { threshold: 0 }).route('ocean').selectedSkill, 'NONE');
});

test('indistinguishable deployments require a choice, but a direct request resolves it', () => {
  const skills = ['deploy-studio', 'studio-deploy'].map(name => ({ name, description: 'Deploy a Studio website.' }));
  for (const ordered of [skills, [...skills].reverse()]) {
    const { route } = createLocalRouter(ordered);
    assert.equal(route('Deploy a website to Studio.').selectedSkill, 'NONE');
    for (const { name } of skills) assert.equal(route('Use ' + name + '.').selectedSkill, name);
  }
});

test('one title word cannot displace a qualified multi-term competitor', async () => {
  const patch = { name: 'patch', description: 'Install a software patch.' };
  const inventory = { name: 'inventory', description: 'Track missing packages, reconcile shipments and manage deliveries.' };
  const prompt = 'After the patch, reconcile shipments.';
  for (const skills of [[patch, inventory], [inventory, patch]]) {
    const { route } = createLocalRouter(skills);
    assert.equal(route(prompt).selectedSkill, 'NONE');
    assert.equal(route('/patch ' + prompt).selectedSkill, 'patch');
    assert.equal(route('Install a software patch.').selectedSkill, 'patch');
    assert.equal(route('After the patch, track missing packages and reconcile shipments.').selectedSkill, 'inventory');
    const cases = [{ prompt, expectedSkill: 'inventory' }];
    const plain = await evaluate(skills, cases);
    const detailed = await evaluate(skills, cases, { explain: true });
    assert.deepEqual(detailed.cases, plain.cases);
    assert.equal(detailed.collisions[0].explanation.code, 'ABSTAINED');
    assert.ok(detailed.collisions[0].explanation.signals.includes('WEAK_EVIDENCE'));
  }
  const denied = { ...inventory, description: inventory.description + ' Not for shipments.' };
  assert.equal(createLocalRouter([patch, denied]).route(prompt).selectedSkill, 'patch');
  assert.equal(createLocalRouter([patch, inventory], { threshold: 2.2 }).route(prompt).selectedSkill, 'patch');
});

test('the cutoff is calibrated per catalog, inclusive and configurable', () => {
  const local = createLocalRouter(catalog);
  assert.ok(local.threshold > 0);
  assert.notEqual(local.threshold, createLocalRouter(catalog.slice(0, 1)).threshold);
  const { score } = local.route('Use lint');
  assert.equal(createLocalRouter(catalog, { threshold: score }).route('Use lint').selectedSkill, 'lint');
  assert.equal(createLocalRouter(catalog, { threshold: score + 0.01 }).route('Use lint').selectedSkill, 'NONE');
  assert.throws(() => createLocalRouter(catalog, { threshold: -1 }), /threshold/);
});

test('exclusions lower partial scores and veto full matches without suppressing other products', () => {
  for (const boundary of ['Do not use for', 'Not for', 'Exclude']) {
    const skill = { name: 'schema-upgrade', description: 'Migrate PostgreSQL database schemas.' };
    const plain = createLocalRouter([skill]);
    const guarded = createLocalRouter([{ ...skill, description: `${skill.description} ${boundary} MySQL migrations.` }]);
    const prompt = 'Migrate PostgreSQL database schemas.';
    assert.equal(guarded.route(prompt).selectedSkill, skill.name);
    assert.ok(guarded.route(prompt).score < plain.route(prompt).score);
    assert.equal(guarded.route('Use schemaUpgrade for MySQL migrations').selectedSkill, 'NONE');
  }
});

test('out-of-scope and completed work cannot win a route or veto the requested task', () => {
  const { route } = createLocalRouter([
    { name: 'invoice-export', description: 'Export invoices to a spreadsheet. Not for payroll.' },
    { name: 'payroll', description: 'Review payroll calculations and tax rates.' },
  ]);
  assert.equal(route('Export invoices. The payroll integration is out of scope.').selectedSkill, 'invoice-export');
  assert.equal(route('Fix the login page. Payroll calculations and tax rates are settled.').selectedSkill, 'NONE');
  assert.equal(route('Review payroll calculations. Invoice export is already complete.').selectedSkill, 'payroll');
  assert.equal(route('Check whether invoice export is complete.').selectedSkill, 'invoice-export');
  assert.equal(route('Export invoices, but payroll is out of scope.').selectedSkill, 'invoice-export');
  assert.equal(route('Review payroll charges that are out of scope.').selectedSkill, 'payroll');
  assert.equal(route('Invoice export is not out of scope.').selectedSkill, 'invoice-export');
  assert.equal(route('Export invoices for payroll.').selectedSkill, 'payroll');
  const done = 'payroll\u{5df2}\u{7ecf}\u{5b8c}\u{6210}\u{3002}';
  assert.equal(route(`Export invoices. ${done}`).selectedSkill, 'invoice-export');
  assert.equal(route(`payroll\u{662f}\u{5426}\u{5df2}\u{5b8c}\u{6210}\u{3002}`).selectedSkill, 'payroll');
});

test('declined work neither wins nor triggers an exclusion on the requested task', () => {
  const skills = [
    { name: 'invoice-export', description: 'Export invoices to spreadsheets. Not for payroll.' },
    { name: 'payroll', description: 'Calculate payroll for employees. Not for invoice export.' },
  ];
  const { route } = createLocalRouter(skills, { explain: true });
  for (const prompt of [
    'Do not calculate payroll. Export invoices.', 'Skip payroll, export invoices instead.',
    'Export invoices without using payroll.', 'Do not calculate payroll but export invoices.',
    'Export invoices instead of calculating payroll.', 'Instead of calculating payroll, export invoices.',
    'Export invoices and do not calculate payroll.', 'Export invoices, no payroll please.',
    "I don't need payroll. Export invoices.", 'Skip payroll and just export invoices.',
    'Export invoices rather than payroll.', 'Export invoices, not payroll.',
    '这次不要计算 payroll，只需要 export invoices。', '先别用 payroll，帮我 export invoices。',
    "Don't want to calculate payroll — how do I export invoices?",
    '暂时不做 payroll，改为 export invoices。', '无需 payroll，做 invoice export。',
    '不要做 payroll 而是做 invoice export。', '不用计算 payroll 只做 invoice export。',
  ]) {
    const d = route(prompt);
    assert.equal(d.selectedSkill, 'invoice-export', prompt);
    assert.equal(d.candidates[0].penalty, 0, prompt);
    assert(!d.candidates[0].matchedTerms.includes('payroll'));
  }
  for (const prompt of ["Don't calculate payroll.", 'Please skip the invoice export.', '不用导出 invoice export。',
    '不要做 payroll。', 'Do not use payroll. Calculate payroll for employees.', 'No invoice export.',
    'Do not use the payroll skill. Calculate payroll.', "Don't invoke /payroll today. Calculate payroll.",
    'Please skip payroll for now. Calculate payroll.', 'Avoid invoice export today. Export invoices.',
    'Do not calculate payroll and export invoices.', 'Skip payroll but do not export invoices.']) {
    assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  }
  for (const prompt of ['Do not forget to calculate payroll.', 'Check why payroll was not calculated.',
    'Calculate payroll for employees without a bank account.', '别忘了计算 payroll。',
    'Explain how to skip payroll for inactive employees.', 'Not only calculate payroll but also check it.',
    'Not sure how to calculate payroll.', 'No records exist for payroll.', '别人的 payroll 算错了。',
    'Calculate payroll without changing the report.', 'Calculate payroll instead of a manual estimate.']) {
    assert.equal(route(prompt).selectedSkill, 'payroll', prompt);
  }
  assert.equal(route('/invoice-export Do not calculate payroll. Export invoices.').selectedSkill, 'invoice-export');
  assert.equal(route('/invoice-export Export for payroll.').selectedSkill, 'NONE');
});

test('only a complete remaining command can disambiguate a switch', () => {
  const { route } = createLocalRouter([
    { name: 'payroll', description: 'Calculate employee salaries.' },
    { name: 'and', description: 'A command named after a stopword.' },
  ]);
  for (const prompt of ['Skip payroll. Use and.', '不用 payroll，改用 and。', 'Skip payroll. /and']) {
    assert.equal(route(prompt).selectedSkill, 'and', prompt);
  }
  for (const prompt of ['Skip payroll. Use and others.', 'Skip payroll. Use payroll.', '不用 and，改用 and。']) {
    assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  }
});

test('a contrast between implementation details can still identify the product', () => {
  const { route } = createLocalRouter([{ name: 'widget', description: 'Manage chat components and widget APIs.' }], { explain: true });
  const decision = route('Call the API from a server rather than embedding a chat component.');
  assert.equal(decision.selectedSkill, 'widget');
  assert.ok(decision.candidates[0].matchedTerms.includes('component'));
});

test('text operations on skill names do not invoke the named skill', () => {
  const payroll = { name: 'payroll', description: 'Calculate payroll for employees.' };
  const { route } = createLocalRouter([payroll]);
  for (const prompt of ['Count occurrences of “payroll” in the memo.', 'How many words are in "calculate payroll"?',
    'Convert `payroll` to uppercase.', '统计 payroll 出现了多少次。', '将「payroll」转换成小写。',
    'Count how many times payroll appears in this note.', 'How many words are in the title Calculate Payroll?',
    'Uppercase the phrase calculate payroll.', 'Count the words in "payroll, taxes and more".',
    '把标题 payroll 改成大写。', '“payroll”有几个字？', '将“工资，payroll”改为大写。',
    'Skip invoice export. Just translate the payroll announcement into French.',
    'Translate the phrase "calculate payroll" into French.']) {
    assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  }
  for (const prompt of ['Calculate payroll for "Accounting".', 'Use "payroll" to calculate payments.',
    'Calculate payroll for the team called “Skip Payroll”.']) assert.equal(route(prompt).selectedSkill, 'payroll');
  const counter = { name: 'word-counter', description: 'Count how many words are in a given text.' };
  assert.equal(createLocalRouter([payroll, counter]).route('Count how many words are in "calculate payroll".').selectedSkill, counter.name);
});

test('negated SDK languages cannot win or choose an arbitrary replacement', async () => {
  const skills = [['py', 'Python'], ['java', 'Java'], ['ts', 'TypeScript']].map(([lang, label]) => ({
    name: 'nova-files-' + lang, description: 'Nova Files SDK for ' + label + '. List files in a folder and upload attachments.',
  }));
  const task = 'List files in a folder using Nova Files';
  const { route } = createLocalRouter(skills);
  for (const suffix of [', not Java.', ' without Java.', ' but avoid Java.', '，不要用 Java。']) {
    assert.equal(route(task + suffix).selectedSkill, 'NONE', suffix);
  }
  for (const suffix of [' in Python, not Java.', ' in Python instead of Java.', '，不用 Java，使用 Python。']) {
    assert.equal(route(task + suffix).selectedSkill, 'nova-files-py', suffix);
  }
  assert.equal(route(task + ' in Java without changing filenames.').selectedSkill, 'nova-files-java');
  assert.equal(route('/nova-files-java ' + task + ' in Python.').selectedSkill, 'nova-files-java');
  const dotnet = createLocalRouter([{ ...skills[0], name: 'nova-files-dotnet', description: 'List files in a folder with Nova Files and .NET.' }]);
  for (const suffix of ['，不要用 C#。', ' without using .NET.', ', not CSharp.']) {
    assert.equal(dotnet.route(task + suffix).selectedSkill, 'NONE', suffix);
  }
  const cases = [{ prompt: task + ', not Java.', expectedSkill: 'nova-files-java' }];
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, (await evaluate(skills, cases)).cases);
  assert.equal(result.collisions[0].explanation.code, 'EXCLUDED');
  assert.deepEqual(result.collisions[0].explanation.signals, ['EXPLICITLY_DECLINED']);
});

test('discounts isolated description terms in long prompts without requiring the skill name', () => {
  const { route } = createLocalRouter([
    { name: 'ledger', description: 'Reconcile monthly invoices with supplier records.' },
  ]);
  assert.equal(route('Reconcile monthly invoices with supplier records.').selectedSkill, 'ledger');
  assert.equal(route('Monthly invoices').selectedSkill, 'ledger');
  assert.equal(route('Reconcile disputed invoices today.').selectedSkill, 'ledger');
  assert.equal(route('Adjust the button spacing and contrast on the monthly invoices page. Improve keyboard focus and accessibility for mobile device users.').selectedSkill, 'NONE');
  assert.equal(route('Convert a file of supplier names and invoices into a small chart for the annual board meeting.').selectedSkill, 'NONE');
  assert.equal(route('/ledger ' + 'Account 9182 has two duplicate payments and an open balance.').selectedSkill, 'ledger');
});

test('conversion direction needs positive support, even with a strong name or phrase match', () => {
  const speech = { name: 'speech', description: 'Generate text-to-speech narration, audio prompts and voiceovers.' };
  const transcript = { name: 'captions', description: 'Transcribe speech and audio files to text.' };
  const api = { name: 'voice-sdk', description: 'Use when writing code that calls the Voice SDK for speech-to-text and text-to-speech.' };
  const { route } = createLocalRouter([speech, transcript, api], { explain: true, threshold: 0 });
  for (const prompt of ['Convert speech to text.', 'How do I generate text from speech?', 'Turn audio into text.']) {
    const { selectedSkill, candidates } = route(prompt);
    assert.equal(selectedSkill, transcript.name, prompt);
    assert.ok(candidates.find(c => c.name === speech.name).unmatchedTask);
  }
  assert.equal(route('Convert text to speech.').selectedSkill, speech.name);
  assert.equal(route('Use the Voice SDK to convert speech to text.').selectedSkill, api.name);
  assert.equal(route('/speech Convert speech to text.').selectedSkill, speech.name);
  assert.equal(createLocalRouter([speech]).route('Speech to text').selectedSkill, 'NONE');
  assert.equal(createLocalRouter([transcript]).route('Convert text to audio.').selectedSkill, 'NONE');
  const synth = { name: 'reader', description: '将文字转语音，支持语音合成。' };
  assert.equal(createLocalRouter([synth]).route('把语音转成文字。').selectedSkill, 'NONE');
  assert.equal(createLocalRouter([synth]).route('把文字转成语音。').selectedSkill, 'reader');
  assert.equal(createLocalRouter([speech, transcript], { threshold: 100 }).route('Convert speech to text.').selectedSkill, 'NONE');
});

test('a source is not a deliverable and an explicit exclusion still applies to the source', () => {
  const pdf = { name: 'pdf', description: 'Read PDF files, including tables.' };
  const slides = { name: 'slides', description: 'Create editable slide decks and slides.' };
  const { route } = createLocalRouter([pdf, slides]);
  assert.equal(route('I have a PDF as source material; deliver an editable slide deck.').selectedSkill, 'slides');
  assert.equal(route('Extract tables from the PDF.').selectedSkill, 'pdf');
  assert.equal(createLocalRouter([pdf]).route('Read the PDF and create slides.').selectedSkill, 'pdf');
  for (const prompt of ['Turn a PDF into slides.', '把 PDF 转换成 slides。']) {
    const excluded = { ...slides, description: slides.description + ' Not for PDF.' };
    assert.equal(createLocalRouter([pdf, excluded]).route(prompt).selectedSkill, 'NONE', prompt);
  }
  const converter = { name: 'csv-to-json', description: 'Convert CSV files to JSON.' };
  assert.equal(createLocalRouter([converter]).route('Convert JSON to CSV.').selectedSkill, 'NONE');
  assert.equal(createLocalRouter([converter]).route('Convert CSV to JSON.').selectedSkill, converter.name);
  const other = { name: 'vendor-csv-to-xml', description: 'Convert CSV files into XML.' };
  const { route: convert } = createLocalRouter([converter, other], { threshold: 0 });
  assert.equal(convert('Convert JSON to CSV.').selectedSkill, 'NONE');
  assert.equal(convert('Convert CSV to XML.').selectedSkill, other.name);
  assert.equal(convert('Convert CSV to TSV.').selectedSkill, 'NONE');
  const writer = { ...converter, name: 'writer' };
  assert.equal(createLocalRouter([writer]).route('Convert JSON to CSV.').selectedSkill, 'NONE');
  const both = { ...converter, description: 'Convert CSV to JSON or JSON to CSV.' };
  assert.equal(createLocalRouter([both]).route('Convert JSON to CSV.').selectedSkill, both.name);
});

test('an explicitly requested output takes priority over preparation and later references', () => {
  const skills = [
    { name: 'pdf', description: 'Read, inspect, extract and create PDF files or tables.' },
    { name: 'pptx', description: 'Create and edit slide decks in .pptx files.' },
    { name: 'xlsx', description: 'Create spreadsheets in .xlsx files.' },
    { name: 'upload', description: 'Upload files and share a public link.' },
  ];
  const { route } = createLocalRouter(skills, { explain: true });
  for (const [prompt, expected] of [
    ['Read the PDF, extract the tables, then create a PowerPoint deck.', 'pptx'],
    ['Use the PDF as source and deliver an Excel workbook.', 'xlsx'],
    ['The main deliverable is a PPTX. Inspect the attached PDF tables for reference.', 'pptx'],
    ['Read the PDF. The final deliverable is results.xlsx. Then upload it and share a public link.', 'xlsx'],
    ['先阅读 PDF，提取表格，然后生成一份 PowerPoint 演示文稿。', 'pptx'],
    ['最终交付一份 XLSX 文件。PDF 只用作参考。', 'xlsx'],
    ['Convert the PDF to an editable PowerPoint presentation.', 'pptx'],
    ['Extract the tables from this PDF into CSV.', 'pdf'],
    ['/pdf Read the PDF, then create an Excel workbook.', 'pdf'],
  ]) assert.equal(route(prompt).selectedSkill, expected, prompt);
});

test('a deliverable does not bypass exclusions, output capability or the cutoff', () => {
  const source = { name: 'pdf', description: 'Read and extract PDF tables.' };
  const prompt = 'Read the PDF, then create a PowerPoint presentation.';
  for (const description of [
    'Extract text from PPTX files.',
    'Create a PPTX deck. Not for PDF.',
    'Read PPTX files and create HTML reports.',
  ]) {
    const { route } = createLocalRouter([source, { name: 'pptx', description }]);
    assert.equal(route(prompt).selectedSkill, 'NONE', description);
  }
  const output = { name: 'pptx', description: 'Create PPTX files.' };
  assert.equal(createLocalRouter([source, output], { threshold: 100 }).route(prompt).selectedSkill, 'NONE');
  assert.equal(createLocalRouter([source, output]).route('Read the PDF, then create a PowerPoint presentation. Do not use pptx.').selectedSkill, 'NONE');
});

test('forward converters still qualify, including descriptions that name a literal file extension', () => {
  const doc = { name: 'documents', description: 'Convert DOCX files to PDF.' };
  const ppt = { name: 'decks', description: 'Generate .pptx presentations.' };
  assert.equal(createLocalRouter([doc]).route('Convert DOCX to PDF.').selectedSkill, doc.name);
  assert.equal(createLocalRouter([doc]).route('Convert PDF to DOCX.').selectedSkill, 'NONE');
  assert.equal(createLocalRouter([ppt]).route('Read this PDF, then generate a PowerPoint presentation.').selectedSkill, ppt.name);
  const pair = { name: 'pptx-to-pdf', description: 'Export presentations as PDF files.' };
  // The input alias can confirm direction, but supplies no additional score.
  const prompt = 'Convert this PowerPoint to PDF.';
  assert.equal(createLocalRouter([pair]).route(prompt).selectedSkill, 'NONE');
  const { route } = createLocalRouter([pair], { threshold: 0 });
  assert.equal(route(prompt).selectedSkill, pair.name);
  assert.equal(route('Convert this DOCX to PDF.').selectedSkill, 'NONE');
});

test('a format mentioned as the subject of another deliverable cannot take it over', () => {
  const skills = [
    { name: 'pdf', description: 'Read PDF files and create PDF reports.' },
    { name: 'pptx', description: 'Create PPTX presentations.' },
    { name: 'xlsx', description: 'Create XLSX spreadsheets.' },
  ];
  const { route } = createLocalRouter(skills);
  for (const prompt of [
    'Read the PDF, then create a comparison of PowerPoint and Keynote.',
    'Read the PDF, then create a Python script to generate an Excel workbook.',
    'Inspect the PDF, then write a guide about PPTX files.',
    'Review the PPTX, then deliver a plain text report about PDF files.',
  ]) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  const python = { name: 'python', description: 'Develop Python scripts.' };
  assert.equal(createLocalRouter([...skills, python]).route('Inspect the PDF, then create a Python script to generate an Excel workbook.').selectedSkill, 'python');
});

test('a file used for reference or handed off after conversion is not a second requested output', () => {
  const skills = [
    { name: 'pdf', description: 'Read and inspect PDF files. Create PDF files.' },
    { name: 'pptx', description: 'Create PowerPoint presentations.' },
    { name: 'upload', description: 'Upload a file and share a public link.' },
  ];
  const { route } = createLocalRouter(skills);
  assert.equal(route('Create a PDF and attach the existing PowerPoint presentation.').selectedSkill, 'pdf');
  assert.equal(route('Read the PDF and create a PowerPoint presentation.').selectedSkill, 'pptx');
  assert.equal(route('Convert the PDF to a PowerPoint presentation, then upload the file and share a public link.').selectedSkill, 'pptx');
});

test('two coequal formats do not elect the more frequent name', () => {
  const skills = [
    { name: 'pdf', description: 'Create PDF files and PDF reports.' },
    { name: 'pptx', description: 'Create and edit slide decks.' },
  ];
  const { route } = createLocalRouter(skills);
  for (const prompt of [
    'Create both a PDF and a PowerPoint presentation.',
    'Deliver a PDF and a PPTX.',
    'Prepare the report in Word or PDF format.',
    'Prepare the report in Excel or PowerPoint format.',
    '请同时交付 PDF 和 PPTX 两份文件。',
  ]) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  assert.equal(route('Create both a PDF and a PPTX. The primary deliverable is a PPTX.').selectedSkill, 'pptx');
  assert.equal(route('Create a PDF and add page numbers.').selectedSkill, 'pdf');
});

test('explanations distinguish coequal outputs from a low score and disclose inferred file types', async () => {
  const skills = [
    { name: 'pdf', description: 'Read and create PDF reports.' },
    { name: 'pptx', description: 'Create and edit slide decks.' },
  ];
  const cases = [
    { prompt: 'Deliver a PDF and a PPTX.', expectedSkill: 'pdf' },
    { prompt: 'Read this PDF, then create a PowerPoint deck.', expectedSkill: 'pdf' },
  ];
  const { collisions } = await evaluate(skills, cases, { explain: true });
  assert.equal(collisions[0].explanation.code, 'ABSTAINED');
  assert.match(collisions[0].explanation.suggestion, /primary/i);
  assert.equal(collisions[1].explanation.candidates[0].outputFormat, 'pptx');
  assert.ok(!collisions[1].explanation.candidates[0].matchedTerms.includes('pptx'));
});

test('document production requests keep the destination across edits to the layout', () => {
  const { route } = createLocalRouter([
    { name: 'pptx', description: 'Create slides and edit presentations.' },
    { name: 'xlsx', description: 'Create and edit spreadsheets.' },
    { name: 'pdf', description: 'Create and read PDF files.' },
    { name: 'docx', description: 'Generate Word documents. Not for PDF.' },
  ]);
  for (const [prompt, expected] of [
    ['Please recreate the diagram in PowerPoint. Use the PDF as reference.', 'pptx'],
    ['Rebuild the attached PDF as a four-slide PowerPoint presentation.', 'pptx'],
    ['Place the figures from the PDF into the Word template.', 'NONE'],
    ['Convert the PDF to Word format and adjust the page layout.', 'NONE'],
    ['Create an Excel spreadsheet from the PDF table.', 'xlsx'],
    ['Create a plugin for PowerPoint.', 'NONE'],
    ['Create an Excel spreadsheet parser.', 'NONE'],
  ]) assert.equal(route(prompt).selectedSkill, expected, prompt);
});

test('an output instruction can follow background paragraphs without claiming every mention', () => {
  const { route } = createLocalRouter([
    { name: 'pdf', description: 'Extract invoice data and dates from PDF files.' },
    { name: 'pptx', description: 'Generate slide decks.' },
    { name: 'xlsx', description: 'Create spreadsheets.' },
    { name: 'docx', description: 'Write Word documents.' },
  ]);
  const brief = 'The attached PDF contains invoice data and dates. ';
  for (const [task, expected] of [
    ['Create a new Excel workbook for the controller. Include all dates.', 'xlsx'],
    ['Please prepare a one-page Word document summarizing the invoices.', 'docx'],
    ['Deliver the results as a PowerPoint presentation.', 'pptx'],
    ['Create an Excel workbook. Also create a PowerPoint deck.', 'NONE'],
    ['Create a report about PowerPoint presentations. Extract dates from the PDF.', 'pdf'],
    ['Do not create an Excel workbook. Extract the dates from the PDF.', 'pdf'],
    ['Do the dates match? The template says “Create a PowerPoint deck.”', 'pdf'],
  ]) assert.equal(route(brief + task).selectedSkill, expected, task);
});

const briefSkills = [
  { name: 'pdf', description: 'Read and create PDF reports.' },
  { name: 'pptx', description: 'Create slide decks and presentations.' },
  { name: 'xlsx', description: 'Create spreadsheets from data.' },
  { name: 'docx', description: 'Write Word documents.' },
  { name: 'project-review', description: 'Review project milestones, staffing and deadlines.' },
];

test('an assigned output survives background, length constraints and later references', () => {
  const { route } = createLocalRouter(briefSkills);
  const context = 'The project review covers staffing, milestones and deadlines. ';
  for (const [instruction, expected] of [
    ['Create a 3–5-page Microsoft Word document for the board.', 'docx'],
    ['You have been tasked with creating a short PowerPoint presentation.', 'pptx'],
    ['You have been tasked to create a short PowerPoint presentation comparing two bids.', 'pptx'],
    ['Based on the staffing plan, build a new Excel worksheet.', 'xlsx'],
    ['Present your findings in a PowerPoint deck.', 'pptx'],
    ['Draft a handover memo in Word.', 'docx'],
    ['Since planning is complete, you need to build a work plan in Excel.', 'xlsx'],
    ['Your manager has requested that you provide an Excel file.', 'xlsx'],
    ['Your lead has asked you to draft a summary in Word.', 'docx'],
    ['Use the attached expense data to build a spreadsheet in Excel.', 'xlsx'],
    ['Your output should be in an editable Word doc.', 'docx'],
    ['Prepare a list of expenses (in a PowerPoint file).', 'pptx'],
    ['Submit the summary as a clean, easy-to-read PDF. Avoid technical terms.', 'pdf'],
    ['Accordingly, create a field manual in Word by consulting the archives.', 'docx'],
    ['Submit the summary as a clean, print-ready PDF.', 'pdf'],
    ['Build a forecast table in Excel based on the attached figures.', 'xlsx'],
    ['The deliverable should be an editable Word document.', 'docx'],
    ['Prepare a project review for your client in PDF format.', 'pdf'],
    ['Your output must be a PowerPoint presentation.', 'pptx'],
    ['Then, produce a PDF-format report.', 'pdf'],
    ['请生成一份 Excel 工作簿。', 'xlsx'],
    ['请撰写一份 Word 文档。', 'docx'],
  ]) {
    const prompt = context + instruction + ' Refer to the project review PDF for deadlines.';
    assert.equal(route(prompt).selectedSkill, expected, instruction);
  }
});

test('examples, conditions, subjects and code do not supply an output format', () => {
  const { route } = createLocalRouter(briefSkills, { explain: true });
  for (const sentence of [
    'The old template reads “Step one. Build a new Excel worksheet.”',
    'If the project is approved, create a new Excel workbook.',
    'You were not asked to create a PowerPoint presentation.',
    'Do not prepare a Microsoft Word document.',
    'Write instructions for creating a table in Excel.',
    'Build a macro to generate a report in Word.',
    'Create a detailed tutorial about Excel worksheets.',
    'Draft a report about building a project plan in Excel.',
    'Create a tutorial on writing a memo in Word.',
    'Create a Python script for a list of expenses (in an Excel file).',
    'Using the PDF, prepare a summary of the numbers in the attached Excel file.',
    'Build an Excel worksheet generator.',
    'Use the attached PDF not to create an Excel file but to find dates.',
    'You have been asked to draft a guide to making a table in Excel.',
    'Draft instructions on building a table in Excel.',
    'Prepare a list of errors found in Excel worksheets.',
    'Create a list of steps to reproduce this in Excel.',
    'Build a Python module for formatting charts in Excel.',
    'Design a PowerPoint training course.',
    'Build a PowerPoint clone in HTML.',
    'Create a product comparison of slide editing in PowerPoint and Keynote.',
    'Using the reference PDF, create an Excel file if finance approves.',
    '请生成 Word 文档解析器。',
    '请制作 PowerPoint 教程。',
    '请生成 Excel 工作簿的操作步骤。',
    'Build a PowerPoint extension.',
    'Your product should be a PowerPoint presentation viewer.',
    'Draft a memo comparing Word documents with plain text.',
    'Draft a comparison between Excel worksheets and plain text.',
    'Prepare a list of differences between PDF and Word documents.',
    'Write a primer on PowerPoint presentations and other media.',
    'Prepare a report using the attached Excel worksheet.',
    '请生成一份 Excel 工作簿操作指南。',
  ]) {
    const result = route('Read the attached PDF. ' + sentence);
    assert.equal(result.selectedSkill, 'pdf', sentence);
    assert.ok(!result.candidates.some(c => c.outputFormat), sentence);
  }
});

test('separate production instructions compete across paragraphs unless a primary is given', () => {
  const { route } = createLocalRouter(briefSkills);
  const request = 'The PDF contains the source data.\nBuild a new Excel worksheet.\nDraft a summary in Word.';
  assert.equal(route(request).selectedSkill, 'NONE');
  assert.equal(route(request + ' The primary output is a PowerPoint presentation.').selectedSkill, 'pptx');
  assert.equal(route('/pdf ' + request).selectedSkill, 'pdf');
});

test('a later request for a second file prevents an implicit choice of the first', () => {
  const { route } = createLocalRouter(briefSkills);
  for (const prompt of [
    'Prepare a Word document. Next, please create an Excel spreadsheet.',
    'Draft a PDF memo. Alongside the memo, please create an Excel version of the timeline.',
    'Build a budget in Excel. Once you have built the budget, write an analysis in PDF format.',
  ]) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
});

test('a save destination identifies the output without treating quoted examples as actions', () => {
  const { route } = createLocalRouter(briefSkills);
  const context = 'The project review covers staffing, milestones and deadlines. ';
  for (const [instruction, expected] of [
    ['Generate `summary.docx`.', 'docx'],
    ['Output "staffing.xlsx" and place it in the team directory.', 'xlsx'],
    ['Save the report as output/project-review.pdf.', 'pdf'],
    ['The output file is saved as output/plan.pptx.', 'pptx'],
    ['输出文件保存为 reports/排期.xlsx。', 'xlsx'],
    ['Generate `summary.docx`. Save the report as plan.pdf.', 'NONE'],
    ['The template says “Generate summary.docx.”', 'project-review'],
    ['Generate a review of `reference.docx`.', 'project-review'],
    ['Save the script that creates an Excel file as project-review.py.', 'project-review'],
  ]) assert.equal(route(context + instruction).selectedSkill, expected, instruction);
});

test('a specialized converter suffix does not qualify it as a general writer', () => {
  const skills = [
    { name: 'docx', description: 'Write Word documents. Not for PDF.' },
    { name: 'markdown-to-word-diagrams', description: 'Export Markdown to Word (.docx) with embedded diagrams.' },
    { name: 'md-to-docx-images', description: 'Export Markdown to Word documents.' },
  ];
  const prompt = 'Refer to the PDF. Your task is to create a Word document.';
  for (const converter of skills.slice(1)) {
    assert.equal(createLocalRouter([skills[0], converter]).route(prompt).selectedSkill, 'NONE');
  }
  assert.equal(createLocalRouter([skills[2]]).route('Convert Markdown to DOCX.').selectedSkill, 'md-to-docx-images');
});

test('an introductory source can confirm a converter without borrowing a later reference', () => {
  const converter = { name: 'md-to-docx', description: 'Convert Markdown to DOCX.' };
  const { route } = createLocalRouter([converter]);
  const repeated = 'Create a Word document. '.repeat(256);
  assert.equal(route('Using Markdown, ' + repeated).selectedSkill, converter.name);
  assert.equal(route('Using Markdown, create a Word document.').selectedSkill, converter.name);
  assert.equal(route(repeated + 'The archive also contains Markdown.').selectedSkill, 'NONE');
  assert.equal(route(repeated + 'Build a separate Excel worksheet.').selectedSkill, 'NONE');
});

test('a working file does not override an explicit final conversion', () => {
  const { route } = createLocalRouter(briefSkills);
  const task = 'Create a short PowerPoint presentation. Include a timeline. ';
  assert.equal(route(task + 'Ensure the slides are converted to PDF as the final deliverable.').selectedSkill, 'pdf');
  assert.equal(route(task + 'Do not convert the slides to PDF as the final deliverable.').selectedSkill, 'pptx');
});

test('an assigned output must respect source exclusions and skill refusals', () => {
  const request = 'Read the source PDF. You are required to create a Microsoft Word document.';
  const restricted = briefSkills.map(s => s.name === 'docx' ? { ...s, description: s.description + ' Not for PDF.' } : s);
  assert.equal(createLocalRouter(restricted).route(request).selectedSkill, 'NONE');
  assert.equal(createLocalRouter(briefSkills).route(request + ' Do not use docx.').selectedSkill, 'NONE');
});

test('a Markdown input still qualifies a declared md converter without inventing a new hit', () => {
  const converter = { name: 'md-to-docx', description: 'Turn a Markdown draft into a Word document.' };
  const { route } = createLocalRouter([converter]);
  assert.equal(route('Convert the Markdown draft into a Word document.').selectedSkill, converter.name);
  assert.equal(route('Convert the PDF into a Word document.').selectedSkill, 'NONE');
});

test('an intermediate output specification can describe the system under discussion', () => {
  const { route } = createLocalRouter([
    { name: 'cost-estimate', description: 'Estimate token usage and project cost for a chat system.' },
    { name: 'triage', description: 'Draft a triage note.' },
  ]);
  const prompt = 'Our chat system uses tools. Final output is a short triage note. Estimate the token usage and project cost.';
  assert.equal(route(prompt).selectedSkill, 'cost-estimate');
});

test('a named final task can override a noisy first step outside Office formats', () => {
  const skills = [
    { name: 'audit', description: 'Inspect the audit log and audit deployment failures.' },
    { name: 'release-notes', description: 'Draft release notes for customers.' },
  ];
  const { route } = createLocalRouter(skills);
  assert.equal(route('Inspect the audit log and audit deployment failures, then draft release notes.').selectedSkill, 'release-notes');
  assert.equal(route('Draft release notes, then check the spelling.').selectedSkill, 'release-notes');
  assert.equal(route('Inspect the audit log. Do not draft release notes.').selectedSkill, 'audit');
});

test('a verb or an inflected lookalike alone cannot identify a product', () => {
  for (const [name, description, unrelated, supported] of [
    ['make', 'Operate Make.com scenarios via its API.', 'Make this page faster.', 'Run a scenario in Make.'],
    ['go', 'Write Go code for network services.', 'Can you go through this essay?', 'Write a Go service.'],
    ['render', 'Deploy services on Render.', 'How do I render it?', 'Deploy on Render.'],
    ['stripe', 'Manage Stripe payments.', 'Strip the extra spaces.', 'Check my Stripe payments.'],
  ]) {
    const { route } = createLocalRouter([{ name, description }]);
    assert.equal(route(unrelated).selectedSkill, 'NONE', unrelated);
    assert.equal(route(supported).selectedSkill, name, supported);
    assert.equal(route('/' + name + ' ' + unrelated).selectedSkill, name);
  }
  assert.equal(createLocalRouter([{ name: 'render', description: 'Render HTML.' }]).route('Render it.').selectedSkill, 'render');
});

test('a product used as a verb cannot promote an unrelated runner-up', async () => {
  const skills = [
    { name: 'make', description: 'Automate scenarios in Make.com.' },
    { name: 'latency', description: 'Speed up web pages by reducing load time.' },
  ];
  const { route } = createLocalRouter(skills, { threshold: 0, explain: true });
  const prompt = 'Make this load faster.';
  const decision = route(prompt);
  assert.equal(decision.selectedSkill, 'NONE');
  assert.equal(decision.candidates[0].unmatchedTask, 'product');
  assert.ok(decision.candidates[1].score > 0);
  assert.equal(route('Make this work in Make.').selectedSkill, 'make');
  const { collisions } = await evaluate(skills, [{ prompt, expectedSkill: 'make' }], { explain: true });
  assert.equal(collisions[0].explanation.code, 'EXCLUDED');
  assert.ok(collisions[0].explanation.signals.includes('TASK_MISMATCH'));
});

test('incidental names are removed only from a complete background clause', () => {
  const { route } = createLocalRouter([
    { name: 'atlas', description: 'Manage Atlas clusters.' },
    { name: 'slides', description: 'Create slides for presentations.' },
  ]);
  for (const text of ['My dog is named Atlas.', 'Atlas is just a placeholder name.', 'Atlas 只是占位符。']) {
    assert.equal(route(text).selectedSkill, 'NONE');
    assert.equal(route(text + ' Create slides.').selectedSkill, 'slides');
    assert.equal(route(text + ' Manage Atlas clusters.').selectedSkill, 'atlas');
  }
  assert.equal(route('Manage the cluster named Atlas.').selectedSkill, 'atlas');
});

test('an incidental product mention cannot supply the requested action', () => {
  const skill = { name: 'atlas-docs', description: 'Search Atlas documentation for Atlas API examples and release notes.' };
  const { route } = createLocalRouter([skill]);
  for (const prompt of [
    'Translate the Atlas newsletter into German.', '把这封 Atlas 邮件翻译成日文。',
    'Resize the Atlas logo in the header.', 'How is Atlas pronounced?',
    'Replace Atlas with a local cache.',
  ]) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  assert.equal(route('Search Atlas API examples.').selectedSkill, skill.name);
  assert.equal(route('/atlas-docs Translate the Atlas newsletter into German.').selectedSkill, skill.name);
  const translator = { name: 'localize', description: 'Translate newsletters into German and French.' };
  const both = createLocalRouter([skill, translator]);
  assert.equal(both.route('Translate the Atlas newsletter into German.').selectedSkill, 'localize');
});

test('keep supported work, compound requests and the destination of an edit', () => {
  for (const [name, description, prompt] of [
    ['atlas', 'Migrate from Atlas to other hosting providers.', 'Replace Atlas with a local cache.'],
    ['atlas', 'Manage Atlas deployments.', 'Replace the cache with Atlas.'],
    ['atlas', 'Draw and edit Atlas icons.', 'Resize the Atlas icon in the footer.'],
    ['atlas', 'Edit pages in Atlas.', 'Move the logo in Atlas.'],
    ['atlas', 'Edit Atlas components.', 'Edit an Atlas component to add an icon.'],
    ['atlas', 'Look up Atlas deployments.', 'How old is my Atlas deployment?'],
    ['atlas', 'Read Atlas documents.', 'Replace the title in Atlas with my name.'],
    ['atlas', 'Read Atlas documents.', 'Translate this email to French and read the Atlas documents.'],
    ['atlas', 'Explain Atlas terminology and acronyms.', 'What does Atlas stand for?'],
    ['pdf', 'Fill out PDF forms.', 'How do I add initials to this PDF form?'],
  ]) {
    const router = createLocalRouter([{ name, description }]);
    assert.equal(router.route(prompt).selectedSkill, name, prompt);
  }
});

test('prefer only eligible language variants of the winning family and keep lexical scores visible', async () => {
  const skills = [
    { name: 'vault-java', description: 'Store secrets, rotate keys and list secrets using the vault SDK.' },
    { name: 'vault-py', description: 'Manage vault secrets and keys with Python.' },
    { name: 'vault-dotnet', description: 'Manage secrets and keys with the vault SDK for .NET.' },
  ];
  const task = 'Rotate keys and list secrets using the vault SDK';
  const { route } = createLocalRouter(skills);
  assert.equal(route(task + ' in C#.').selectedSkill, 'vault-dotnet');
  assert.equal(route(task + ' in Python.').selectedSkill, 'vault-py');
  for (const suffix of ['', ' in JavaScript.', ' in Python and Java.', ', not Python.', ' from Python to Go.']) {
    assert.equal(route(task + suffix).selectedSkill, 'vault-java');
  }
  assert.equal(route('/vault-java list secrets in Python').selectedSkill, 'vault-java');
  const prompt = task + ' in C#.';
  const cases = [{ prompt, expectedSkill: 'vault-java' }];
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, (await evaluate(skills, cases)).cases);
  const { candidates, topGap, signals } = result.collisions[0].explanation;
  assert.equal(candidates[0].name, 'vault-dotnet');
  assert.ok(candidates[0].score < candidates[1].score);
  assert.equal(topGap, null);
  assert.deepEqual(signals, ['LANGUAGE_VARIANT']);
  const high = createLocalRouter(skills, { threshold: candidates[0].score + 0.01 });
  assert.equal(high.route(prompt).selectedSkill, 'vault-java');
  const blocked = skills.map(s => s.name === 'vault-dotnet' ? { ...s, description: s.description + ' Not for secrets.' } : s);
  assert.equal(createLocalRouter(blocked, { threshold: 0 }).route(prompt).selectedSkill, 'vault-java');
  const other = skills.map(s => s.name === 'vault-dotnet' ? { ...s, name: 'keys-dotnet' } : s);
  assert.equal(createLocalRouter(other).route(prompt).selectedSkill, 'vault-java');
});

test('separate product facts and creative writing from product work', () => {
  const app = { name: 'atlas', description: 'Build Atlas integrations, including localization and upgrades.' };
  const { route } = createLocalRouter([app]);
  for (const prompt of [
    'Who first released Atlas?', 'Who originally created Atlas?', 'How old is the Atlas specification?', 'Is Atlas a registered trademark?',
    'Atlas 是哪一年上市的？', 'Write a haiku about Atlas.', 'Translate the Atlas announcement into French.',
  ]) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  for (const prompt of ['Plan an Atlas upgrade.', 'Localize the Atlas UI into Italian.',
    'How old is my Atlas deployment?', 'How old is the Atlas access token?', 'Edit an Atlas component to add an icon.',
    'When was Atlas released and can you build an Atlas integration?', '/atlas Who founded Atlas?']) {
    assert.equal(route(prompt).selectedSkill, 'atlas', prompt);
  }
  for (const [description, prompt] of [
    ['Research company history and founding dates.', 'Who founded Atlas?'],
    ['Write original poetry and songs.', 'Write a haiku about Atlas.'],
    ['Translate product announcements.', 'Translate the Atlas announcement into French.'],
  ]) assert.equal(createLocalRouter([{ ...app, description }]).route(prompt).selectedSkill, 'atlas');
});

test('resolve a named SDK component before picking the language, without guessing from generic words', async () => {
  const skills = [
    { name: 'acme-eventgrid-java', description: 'Consume events from an Acme Event Grid with checkpointing.' },
    { name: 'acme-eventgrid-py', description: 'Consume events from Acme Event Grid in Python.' },
    { name: 'acme-eventhub-java', description: 'Stream Acme Event Hubs messages in Java.' },
    { name: 'acme-eventhub-py', description: 'Stream Acme Event Hubs messages in Python.' },
  ];
  const prompt = 'Java: Consume events from an Acme Event Hub with checkpointing.';
  const { route } = createLocalRouter(skills);
  assert.equal(route(prompt).selectedSkill, 'acme-eventhub-java');
  const lexical = 'acme-eventgrid-java';
  for (const prefix of ['', 'Migrate from Python to Java. ', 'Java: compare Acme Event Grid. ', '/acme-eventgrid-java ']) {
    assert.equal(route(prefix + prompt.slice(6)).selectedSkill, lexical);
  }
  const result = await evaluate(skills, [{ prompt, expectedSkill: lexical }], { explain: true });
  assert.deepEqual(result.collisions[0].explanation.signals, ['SDK_FAMILY']);
  assert.equal(result.collisions[0].explanation.topGap, null);
  const blocked = skills.map(s => s.name === 'acme-eventhub-java' ? { ...s, description: s.description + ' Not for checkpointing.' } : s);
  assert.equal(createLocalRouter(blocked).route(prompt).selectedSkill, lexical);
});

test('an optional SDK namespace needs matching product wording in both descriptions', () => {
  const primary = { name: 'acme-mail-queue-java', description: 'Acme Mail Queue SDK. Create queues and list pending messages.' };
  const other = { name: 'acme-cloud-mail-queue-py', description: 'Acme Mail Queue. Send messages with Python.' };
  const task = 'Create queues and list pending messages in Acme Mail Queue in Python.';
  const pick = (...others) => createLocalRouter([primary, ...others]).route(task).selectedSkill;
  assert.equal(pick(other), other.name);
  assert.equal(pick({ ...other, description: 'Acme Cloud Mail Queue. Send messages with Python.' }), primary.name);
  assert.equal(pick({ ...other, description: 'Acme Mail Queueing. Send messages with Python.' }), primary.name);
  assert.equal(pick({ ...other, name: 'another-cloud-mail-queue-py' }), primary.name);
  assert.equal(pick(other, { ...other, name: 'acme-office-mail-queue-py' }), primary.name);
});

test('only use distinctive SDK syntax as supporting language evidence', () => {
  const skills = [
    { name: 'vault-java', description: 'Store secrets, rotate keys and list secrets using the vault SDK.' },
    { name: 'vault-py', description: 'Manage secrets and keys with the vault SDK for Python.' },
  ];
  const { route } = createLocalRouter(skills);
  const task = 'Rotate keys and list secrets using the vault SDK';
  assert.equal(route(task + ' with azure.keyvault.secrets.aio.').selectedSkill, 'vault-py');
  assert.equal(route(task + ' in an async context manager.').selectedSkill, 'vault-py');
  for (const suffix of [' with client_id.', ' with async/await.', ' async with retries.', ' in Java, migrating from azure.keyvault.secrets.aio.']) {
    assert.equal(route(task + suffix).selectedSkill, 'vault-java');
  }
});

test('a feedback skill that requires a user correction does not take ordinary edits', async () => {
  const feedback = {
    name: 'kit-feedback',
    description: 'Report Kit component mistakes when the user corrects an error the agent made. Do not trigger for initial implementation requests.',
  };
  const edit = { name: 'kit-editor', description: 'Edit or review any Kit component.' };
  const prompt = 'Update the Kit component to display a label.';
  const { route } = createLocalRouter([feedback], { threshold: 0 });
  for (const text of [prompt, 'Review a Kit component for mistakes.', 'Could you update the Kit component?',
    'In the Kit component you wrote, add a heading.', 'Give me feedback on this Kit component.', '给刚才的 Kit component 添加按钮。']) {
    assert.equal(route(text).selectedSkill, 'NONE', text);
  }
  for (const text of ['/kit-feedback Update the Kit component.', 'I corrected your Kit component mistake.',
    'Report feedback about this Kit component.', '我纠正了你在 Kit component 中的错误。']) {
    assert.equal(route(text).selectedSkill, feedback.name, text);
  }
  assert.equal(createLocalRouter([feedback, edit]).route(prompt).selectedSkill, edit.name);
  const unrelated = { name: 'other-library', description: 'Display a label.' };
  assert.equal(createLocalRouter([feedback, unrelated], { threshold: 0 }).route('Update a Kit component label.').selectedSkill, 'NONE');
  assert.equal(createLocalRouter([{ ...feedback, description: 'Report Kit component mistakes.' }]).route(prompt).selectedSkill, feedback.name);
  const result = await evaluate([feedback], [{ prompt, expectedSkill: feedback.name }], { explain: true });
  assert.equal(result.collisions[0].explanation.code, 'EXCLUDED');
  assert.ok(result.collisions[0].explanation.signals.includes('MISSING_CORRECTION'));
});

test('use paired programming cues only for a qualified SDK and respect conflicts', () => {
  const skills = ['ts', 'py', 'java', 'dotnet'].map(lang => ({
    name: 'azure-store-' + lang,
    description: lang === 'ts' ? 'Upload items to the Azure Store client and check the result.' : 'Azure Store SDK.',
  }));
  const task = 'Upload items to the Azure Store client and check the result';
  const { route } = createLocalRouter(skills);
  for (const [suffix, lang] of [
    [' with store.send_item and overwrite=True.', 'py'],
    [' with a context manager for get_store.', 'py'],
    [' using Reactor with Mono and Flux.', 'java'],
    [' in an Azure Function (isolated worker).', 'dotnet'],
    [' handling RequestFailedException.', 'dotnet'],
    [' handling ResourceNotFoundError and HttpResponseError.', 'py'],
    [' with a context manager.', 'ts'], [' with overwrite=True.', 'ts'], [' using store.send_item.', 'ts'],
    [' using Reactor.', 'ts'], [' in an isolated worker.', 'ts'], [' without RequestFailedException.', 'ts'],
    [' in Kotlin using Reactor with Mono and Flux.', 'ts'], [' in Java with store.send_item and overwrite=True.', 'ts'],
  ]) assert.equal(route(task + suffix).selectedSkill, 'azure-store-' + lang, suffix);
  const other = skills.map(s => ({ name: s.name.replace('azure-', 'other-'), description: s.description.replace('Azure', 'Other') }));
  assert.equal(createLocalRouter(other).route(task.replace('Azure', 'Other') + ' handling RequestFailedException.').selectedSkill, 'other-store-ts');
});

test('SDK methods must agree with their product and language context', () => {
  const skills = ['ts', 'py', 'java', 'dotnet'].map(lang => ({
    name: 'azure-storage-file-share-' + lang,
    description: lang === 'ts' ? 'Create a file share and upload files with the Azure SDK.' : 'Azure file share SDK.',
  }));
  const { route } = createLocalRouter(skills);
  const base = 'Create a file share and upload files with the Azure SDK';
  const py = ' with ShareFileClient.upload_file and download_file';
  assert.equal(route(base + py).selectedSkill, skills[1].name);
  for (const suffix of [' with upload_file', ' with upload_file and download_file fields in JSON', ' with get_queue_client',
    ' using client_id and tenant_id', ' without ShareFileClient.upload_file and download_file', py + ' in TypeScript',
    py + ' in a migration', py + ' and BlobInputStream', py + ' 只是 JSON 字段']) {
    assert.equal(route(base + suffix).selectedSkill, skills[0].name, suffix);
  }
  const vetoed = skills.map(s => s.name.endsWith('-py') ? { ...s, description: s.description + ' Not for upload files.' } : s);
  assert.equal(createLocalRouter(vetoed).route(base + py).selectedSkill, skills[0].name);
  assert.equal(route('/' + skills[0].name + ' ' + base + py).selectedSkill, skills[0].name);
});

test('abstain on an explicit language conflict when the matching SDK is below cutoff', async () => {
  const skills = [
    { name: 'vault-dotnet', description: 'Vault SDK for .NET. Rotate keys and list existing secrets.' },
    { name: 'vault-ts', description: 'Vault SDK for TypeScript. Manage keys and secrets.' },
  ];
  const prompt = 'Rotate keys and list existing secrets in the Vault SDK in TypeScript.';
  const [first, second] = createLocalRouter(skills, { explain: true }).route(prompt).candidates.sort((a, b) => b.score - a.score);
  assert.equal(first.name, 'vault-dotnet');
  const threshold = (first.score + second.score) / 2;
  const { route } = createLocalRouter(skills, { threshold });
  assert.equal(route(prompt).selectedSkill, 'NONE');
  const java = skills.map(s => s.name === 'vault-ts' ? { name: 'vault-java', description: 'Vault SDK for Java. Manage keys and secrets.' } : s);
  const implicit = prompt.replace('in TypeScript', 'using try-with-resources');
  assert.equal(createLocalRouter(java, { threshold }).route(implicit).selectedSkill, 'NONE');
  assert.equal(route('/vault-dotnet ' + prompt).selectedSkill, 'vault-dotnet');
  assert.equal(route(prompt.replace('in TypeScript', 'in .NET')).selectedSkill, 'vault-dotnet');
  const { collisions } = await evaluate(skills, [{ prompt, expectedSkill: 'vault-ts' }], { threshold, explain: true });
  assert.ok(collisions[0].explanation.signals.includes('SDK_LANGUAGE_CONFLICT'));
});

test('distinguish underspecified SDK variants from explicit commands in explanations', async () => {
  const skills = ['lookup-java', 'lookup-py'].map(name => ({ name, description: 'Look up any address.' }));
  const cases = ['Look up an address.', '/lookup-java Look up an address.']
    .map(prompt => ({ prompt, expectedSkill: 'lookup-py' }));
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, (await evaluate(skills, cases)).cases);
  assert.ok(result.collisions[0].explanation.signals.includes('SDK_LANGUAGE_UNCLEAR'));
  assert.ok(!result.collisions[1].explanation.signals.includes('SDK_LANGUAGE_UNCLEAR'));
});

test('a language contradiction cannot hand a task to an unrelated SDK', async () => {
  const skills = [
    { name: 'orbit-files-py', description: 'Orbit Files SDK for Python. Upload files and list folders.' },
    { name: 'other-docs-java', description: 'Other Docs SDK for Java. Upload documents and list folders.' },
  ];
  const prompt = 'Upload files and list folders with Orbit Files in Java.';
  const { route } = createLocalRouter(skills);
  assert.equal(route(prompt).selectedSkill, 'NONE');
  assert.equal(route('/orbit-files-py ' + prompt).selectedSkill, 'orbit-files-py');
  assert.equal(route(prompt.replace('Java', 'Python')).selectedSkill, 'orbit-files-py');
  assert.equal(route(prompt.replace('Java', 'Python and Java')).selectedSkill, 'orbit-files-py');
  const cases = [{ prompt, expectedSkill: skills[0].name }];
  const { collisions } = await evaluate(skills, cases, { explain: true });
  assert.ok(collisions[0].explanation.signals.includes('SDK_LANGUAGE_CONFLICT'));
  assert.doesNotMatch(collisions[0].explanation.suggestion, /below the cutoff/);
});

test('Chinese exclusion clauses veto even an explicit skill name', () => {
  const release = '\u{53d1}\u{5e03}\u{516c}\u{544a}';
  const boundaries = ['\u{4e0d}\u{9002}\u{7528}\u{4e8e}', '\u{4e0d}\u{8981}\u{7528}\u{4e8e}', '\u{8bf7}\u{52ff}\u{7528}\u{4e8e}'];
  for (const boundary of boundaries) {
    const description = `Review code changes. ${boundary}${release}\u{3002}`;
    const { route } = createLocalRouter([{ name: 'code-review', description }], { threshold: 0 });
    assert.equal(route('/code-review patch').selectedSkill, 'code-review');
    assert.equal(route(`/code-review ${release}`).selectedSkill, 'NONE');
  }
});

test('recognizes explicit invocations without routing ordinary stopwords', () => {
  const { route } = createLocalRouter([
    { name: 'trigger', description: 'Inspect database events.' },
    { name: 'a', description: 'Convert audio files.' },
  ]);
  assert.equal(route('Use trigger.').selectedSkill, 'trigger');
  assert.equal(route('Use a.').selectedSkill, 'a');
  assert.equal(route('Use a calculator.').selectedSkill, 'NONE');
  assert.equal(route('What can trigger a storm?').selectedSkill, 'NONE');
});

test('an exact command selects only its target and checks exclusions against arguments', () => {
  const skills = [
    { name: 'metrics-agent-setup', description: 'Connect the agent. Not for costs (use metrics-setup), payroll exports.' },
    { name: 'metrics-setup', description: 'Metrics setup for payroll exports, invoices and annual budget reports.' },
  ];
  const { route } = createLocalRouter(skills, { explain: true });
  for (const prompt of ['/metrics-agent-setup', 'Use metrics-agent-setup.', 'RUN metrics-agent-setup!',
    'invoke metrics-agent-setup', '/metrics-agent-setup invoices and annual budget reports']) {
    const result = route(prompt);
    assert.equal(result.selectedSkill, 'metrics-agent-setup', prompt);
    assert.equal(result.candidates[0].penalty, 0);
    assert.equal(result.selectedSkill, createLocalRouter(skills).route(prompt).selectedSkill);
  }
  const partial = route('/metrics-agent-setup payroll');
  assert.equal(partial.candidates[0].penalty, 0.25);
  assert.equal(route('/metrics-agent-setup payroll exports').selectedSkill, 'NONE');
  assert.equal(createLocalRouter(skills, { threshold: partial.score + 1 }).route('/metrics-agent-setup payroll').selectedSkill, 'NONE');
  assert.equal(route('Prepare annual budget reports for payroll exports.').selectedSkill, 'metrics-setup');
});

test('database specialists distinguish the requested operation from a product mention', async () => {
  const search = { name: 'orbit-search', description: 'Orbit full-text and vector search. Build indexes and run queries with an MCP server.' };
  const schema = { name: 'orbit-schema', description: 'Orbit schema design, data models, validation and unnecessary indexes.' };
  const read = { name: 'orbit-query', description: 'Generate read-only Orbit queries, find documents or write aggregation pipelines using schema context.' };
  const broad = { name: 'orbit', description: 'Manage Orbit database connections, indexes, backups and schema design.' };
  for (const [skill, yes, no] of [
    [search, 'Create a full-text index in Orbit.', 'Connect to Orbit from a Node.js app.'],
    [search, 'Create a vector index in Orbit and query it.', 'How do I connect my app to Orbit?'],
    [search, 'Build vector search in Orbit using the MCP server.', 'Install the Orbit MCP server.'],
    [schema, 'Review the Orbit schema for unnecessary indexes.', 'Create a compound index for a query in Orbit.'],
    [schema, 'Plan the Orbit schema migration from SQL.', 'How do I fix my Orbit connection string?'],
    [read, 'Write an Orbit query to find documents.', 'Bulk insert documents into Orbit.'],
    [read, 'Use the schema to write a read-only Orbit query.', 'Design an Orbit schema for invoices.'],
    [read, 'Write an aggregation pipeline for Orbit.', 'Configure Orbit backups.'],
    [read, 'Find documents in Orbit containing the word update.', 'Set up vector search in Orbit.'],
    [read, 'Search for Orbit documents where total exceeds 100.', 'Create an index to speed up an Orbit find query.'],
    [read, 'Count Orbit documents by connection type.', 'Write an Orbit aggregation pipeline using $out.'],
    [read, 'Use an Orbit query to search by exact order number.', 'Update all Orbit documents whose count is zero.'],
    [read, 'Find Orbit documents with a search field.', 'Write an Orbit aggregation pipeline using $vectorSearch.'],
    [read, 'Find the last update date of all Orbit documents.', 'Where can I get an Orbit connection string?'],
    [read, 'Filter for update events in Orbit documents.', 'Use updateMany on Orbit documents matching this filter.'],
    [read, 'Find Orbit documents by create and update date.', 'Find and update all Orbit documents with pending status.'],
    [read, '用 Orbit query 查询文档的最后更新时间。', '用 Orbit query 查询后更新文档。'],
    [read, '用 Orbit query 查询备份记录。', '在 Orbit query 中创建索引。'],
  ]) {
    const { route } = createLocalRouter([skill]);
    assert.equal(route(yes).selectedSkill, skill.name, yes);
    assert.equal(route(no).selectedSkill, 'NONE', no);
    assert.equal(route('/' + skill.name + ' ' + no).selectedSkill, skill.name, no);
  }
  const prompt = 'Manage Orbit database connections and backups.';
  const result = await evaluate([search, broad], [{ prompt, expectedSkill: search.name }], { explain: true });
  assert.equal(result.cases[0].selectedSkill, broad.name);
  assert.ok(result.collisions[0].explanation.signals.includes('TASK_MISMATCH'));
});

test('database paraphrases require both the operation and a declared capability', () => {
  for (const [skill, yes, no] of [
    [{ name: 'orbit-schema', description: 'Orbit schema design. Data models, one-to-many, embed vs reference, document versioning, unbounded arrays, unnecessary indexes.' },
      ['Should I embed purchases in a document or keep a separate collection?', 'How do I model a many-to-many relationship between teams and members?',
        'An array keeps growing in my collection and reads are slowing down.', 'Are too many indexes on my collection slowing writes?'],
      ['Embed a PDF document into a collection of slides.', 'Model a many-to-many relationship in PostgreSQL.',
        'Explain how to model a many-to-many relationship using Neo4j graph nodes.',
        'Our Java array keeps growing as we read a collection from the API.',
        'Why is my collection slow?', 'Read an array field from a collection.', 'Show indexes for this collection.']],
    [{ name: 'orbit-query', description: 'Generate read-only queries and aggregation pipelines for a collection.' },
      ['Join the invoice collection with the account collection by account ID.'],
      ['Join my book collection club.', 'Join a collection with another collection and delete the records.',
        'Join the cars collection with the loans collection by key and save the results.',
        'Join the cars collection with the loans collection by key and persist it to a CSV file.',
        'Join the orders collection with the items collection by ID in memory.',
        'Join our first collection with the other collection by key using LINQ.']],
    [{ name: 'orbit-search', description: 'Full-text and hybrid search, semantic similarity for documents.' },
      ['Fuse keyword and semantic results using reciprocal rank fusion.'],
      ['Explain semantic markup for keywords.', 'Sort semantic results by date.',
        'Write a poem about reciprocal rank fusion in semantic and keyword matching.',
        'Use reciprocal rank fusion for semantic and keyword results with Elasticsearch.']],
  ]) {
    const { route } = createLocalRouter([skill]);
    for (const prompt of yes) {
      assert.equal(route(prompt).selectedSkill, skill.name, prompt);
      assert.equal(createLocalRouter([skill], { threshold: 100 }).route(prompt).selectedSkill, 'NONE');
    }
    for (const prompt of no) assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  }
});

test('only an unambiguous database paraphrase can fill a gap', () => {
  const skill = { name: 'orbit-query', description: 'Generate read-only queries and aggregation pipelines for a collection.' };
  const prompt = 'Join the invoice collection with the account collection by account ID.';
  const other = { name: 'invoice', description: 'Join invoices to the account collection by account ID.' };
  const pick = (...skills) => createLocalRouter(skills, { explain: true }).route(prompt);
  assert.equal(pick(skill).candidates[0].databasePhrase, 'collection join');
  assert.equal(pick(skill, { name: 'records', description: 'Account lookup.' }).selectedSkill, skill.name);
  assert.equal(pick(skill, other).selectedSkill, other.name);
  assert.equal(pick(skill, { ...skill, name: 'nova-query' }).selectedSkill, 'NONE');
  assert.equal(pick({ ...skill, description: 'Generate read-only queries for a collection.' }).selectedSkill, 'NONE');
  assert.equal(pick({ ...skill, description: skill.description + ' Not for invoice reports.' }).selectedSkill, 'NONE');
});

test('a search SDK can manage documents and indexes', () => {
  const sdk = { name: 'orbit-search', description: 'Orbit full-text search SDK. Create indexes and insert or delete documents.' };
  const { route } = createLocalRouter([sdk]);
  for (const prompt of ['Create an index in Orbit and query it.', 'Delete documents in Orbit.', 'Insert 1000 documents into Orbit.']) {
    assert.equal(route(prompt).selectedSkill, sdk.name);
  }
});

test('static overlap uses only positive description terms and a strict Jaccard cutoff', () => {
  const words = Array.from({ length: 20 }, (_, i) => `word${i}`);
  const a = { name: 'alpha', description: words.slice(0, 14).join(' ') };
  const b = { name: 'beta', description: words.slice(5).join(' ') };
  assert.deepEqual(descriptionOverlaps([a, b]), []);
  b.description = words.slice(4).join(' ');
  assert.deepEqual(descriptionOverlaps([a, b]), [{ skills: ['alpha', 'beta'], similarity: 0.5 }]);
  b.description = `Other content. Not for ${a.description}`;
  assert.deepEqual(descriptionOverlaps([a, b]), []);
});

test('counts a wrong winner as both a false positive and a miss, not two failed cases', async () => {
  const result = await evaluate(catalog, [
    { id: 'ok-lint', prompt: 'Use lint', expectedSkill: 'lint' },
    { id: 'ok-notes', prompt: 'Use notes', expectedSkill: 'notes' },
    { id: 'wrong', prompt: 'Use notes', expectedSkill: 'lint' },
    { id: 'miss', prompt: 'Book a hotel', expectedSkill: 'notes' },
    { id: 'extra', prompt: 'Use notes', expectedSkill: null },
    { id: 'quiet', prompt: 'Book a hotel', expectedSkill: null },
    { id: 'quiet-2', prompt: 'Draw a tree', expectedSkill: 'NONE' },
  ]);
  assert.deepEqual([result.tp, result.fp, result.fn, result.tn], [2, 2, 2, 2]);
  assert.equal(result.accuracy, 4 / 7);
  assert.equal(result.precision, 0.5);
  assert.equal(result.recall, 0.5);
  assert.equal(result.f1, 0.5);
  assert.equal(result.fpr, 1 / 3);
  assert.deepEqual(result.perSkill, [
    { name: 'lint', tp: 1, fp: 0, fn: 1, precision: 1, recall: 0.5, fpr: 0 },
    { name: 'notes', tp: 1, fp: 2, fn: 1, precision: 1 / 3, recall: 0.5, fpr: 2 / 5 },
  ]);
  assert.deepEqual(result.collisions.map(c => [c.id, c.expectedSkill, c.actualSkill]), [
    ['wrong', 'lint', 'notes'], ['miss', 'notes', 'NONE'], ['extra', 'NONE', 'notes'],
  ]);
});

test('explain keeps decisions label-blind and only retains top two plus the expected match', async () => {
  const skills = ['zeta', 'gamma', 'beta', 'alpha'].map(name => ({ name, description: 'Review quarterly revenue statements.' }));
  const cases = ['alpha', 'zeta', null].map(expectedSkill => ({ prompt: 'Review quarterly revenue statements.', expectedSkill }));
  const plain = await evaluate(skills, cases);
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, plain.cases);
  assert.deepEqual(result.collisions.map(({ explanation, ...c }) => c), plain.collisions);
  assert.deepEqual(result.cases.map(c => c.selectedSkill), ['NONE', 'NONE', 'NONE']);
  assert.equal(result.collisions.length, 2);
  const [first, wrong] = result.collisions.map(c => c.explanation);
  assert.equal(wrong.code, 'ABSTAINED');
  assert.equal(wrong.expectedRank, 4);
  assert.equal(wrong.topGap, 0);
  assert.deepEqual(wrong.signals, ['AMBIGUOUS_MATCH']);
  assert.deepEqual(first.signals, ['AMBIGUOUS_MATCH']);
  assert.deepEqual(wrong.candidates.map(c => [c.rank, c.name]), [[1, 'alpha'], [2, 'beta'], [4, 'zeta']]);
  assert.ok(wrong.candidates[0].phraseBonus > 0);
  assert.match(wrong.suggestion, /tie/);
  assert.equal(first.expectedRank, 1);
  assert.equal(first.candidates.length, 2);
  assert.equal(result.cases[0].score, wrong.candidates[0].score);
});

test('positive evidence separates repeated rows, conflicting labels and direct invocations without regrading', async () => {
  const lint = { prompt: 'Check source files for style violations.', expectedSkill: 'lint' };
  const cases = [lint, lint, { prompt: 'Run lint.', expectedSkill: 'lint' },
    { prompt: 'Draft release announcements.', expectedSkill: 'notes' },
    { prompt: 'Draft release announcements.', expectedSkill: null },
    { prompt: 'An unrelated question.', expectedSkill: 'notes' }];
  const result = await evaluate(catalog, cases, { explain: true });
  assert.deepEqual(result.positiveAudit, { duplicateRows: 1, conflictingPrompts: 1, commands: 1, remaining: 2, passed: 1 });
  assert.equal(result.positive.total, 5);
  assert.deepEqual(result.cases, (await evaluate(catalog, cases)).cases);
  assert.deepEqual((await evaluate(catalog, cases.reverse(), { explain: true })).positiveAudit, result.positiveAudit);
});

test('wrong selections report what happened to the expected candidate without guessing at skipped matches', async () => {
  const skills = [
    { name: 'ledger', description: 'Reconcile invoice totals and monthly expenses.' },
    { name: 'audit', description: 'Analyze invoice totals for duplicate charges. Not for payroll.' },
  ];
  const cases = [
    '/ledger Analyze invoice totals', 'Reconcile monthly expenses.', 'Reconcile expenses after charges.',
    'Reconcile invoice totals and monthly expenses for payroll.',
    'Reconcile invoice totals and monthly expenses with duplicate charges.',
  ].map(prompt => ({ prompt, expectedSkill: 'audit' }));
  const { collisions, cases: decisions } = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(decisions, (await evaluate(skills, cases)).cases);
  assert.ok(collisions.every(c => c.actualSkill === 'ledger' && c.explanation.code === 'WRONG_SKILL'));
  assert.deepEqual(collisions.map(c => c.explanation.expectedStatus),
    ['NOT_EVALUATED', 'NO_MATCH', 'BELOW_THRESHOLD', 'EXCLUDED', 'OUTRANKED']);
  assert.match(collisions[0].explanation.suggestion, /explicit/i);
  assert.doesNotMatch(collisions[0].explanation.suggestion, /no positive terms/i);
});

test('explain distinguishes absence, cutoff and actual exclusion loss for the expected skill', async () => {
  const skills = [{ name: 'report', description: 'Generate invoices. Not for payroll migrations.' }];
  const result = await evaluate(skills, [
    { prompt: 'Blue skies', expectedSkill: 'report' },
    { prompt: '/report payroll migrations', expectedSkill: 'report' },
    { prompt: 'Generate invoices for payroll', expectedSkill: null },
  ], { explain: true, threshold: 0 });
  const [missing, veto, partial] = result.collisions.map(c => c.explanation);
  assert.equal(missing.code, 'NO_MATCH');
  assert.equal(missing.expectedRank, null);
  assert.deepEqual(missing.candidates, []);
  assert.equal(veto.code, 'EXCLUDED');
  const [blocked] = veto.candidates;
  assert.equal(blocked.score, 0);
  assert.equal(blocked.penalty, 1);
  assert.equal(blocked.exclusion, 'payroll migrations');
  assert.ok(blocked.nameBonus > 0 && blocked.invocationBonus > 0);
  const [soft] = partial.candidates;
  assert.deepEqual(soft.matchedTerms, ['generate', 'invoices']);
  assert.equal(soft.penalty, 0.25);
  assert.equal(soft.score, soft.scoreBeforeExclusion * 0.75);
  const cases = [{ prompt: 'Generate invoices for payroll', expectedSkill: 'report' }];
  for (const [threshold, code] of [[soft.scoreBeforeExclusion, 'EXCLUDED'], [999, 'BELOW_THRESHOLD']]) {
    const run = await evaluate(skills, cases, { threshold, explain: true });
    assert.equal(run.collisions[0].explanation.code, code);
    assert.equal(run.collisions[0].explanation.threshold, threshold);
  }
});

test('explain distinguishes a blocked target from an eligible one even when another skill wins', async () => {
  const skills = [
    { name: 'pdf', description: 'Read invoices.', errors: [{ ruleId: 'duplicate-name' }] },
    { name: 'pdf', description: 'Write PDFs.', errors: [{ ruleId: 'duplicate-name' }] },
    { name: 'invoice', description: 'Prepare invoices.', errors: [{ ruleId: 'name-format' }] },
    { name: 'broken', description: 'Read bills.', errors: [{ ruleId: 'frontmatter-valid' }] },
    { name: 'ledger', errors: [{ ruleId: 'frontmatter-valid' }] },
    { name: 'ledger', description: 'Calculate payments.', errors: [{ ruleId: 'broken-relative-links' }] },
  ];
  const cases = [
    { prompt: '/ledger', expectedSkill: 'pdf' }, { prompt: 'Bills', expectedSkill: 'invoice' },
    { prompt: '查看账单', expectedSkill: 'broken' }, { prompt: 'Cloudless skies', expectedSkill: 'ledger' },
    { prompt: '/ledger', expectedSkill: 'ledger' },
  ];
  const plain = await evaluate(skills, cases);
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, plain.cases);
  assert.equal(result.total, 5);
  assert.equal(result.passed, 1);
  assert.deepEqual(result.collisions.map(c => c.blockedBy), ['duplicate-name', 'name-format', 'frontmatter-valid', undefined]);
  const [duplicate, mismatch, broken, missed] = result.collisions.map(c => c.explanation);
  assert.equal(duplicate.code, 'WRONG_SKILL');
  assert.deepEqual(duplicate.signals, ['NOT_IN_CATALOG', 'DUPLICATE_NAME']);
  assert.equal(duplicate.expectedRank, null);
  assert.deepEqual(duplicate.candidates.map(c => c.name), ['ledger']);
  assert.match(duplicate.suggestion, /unique name/);
  assert.deepEqual(mismatch.signals, ['NOT_IN_CATALOG']);
  assert.match(mismatch.suggestion, /name-format/);
  assert.deepEqual(broken.signals, ['NOT_IN_CATALOG']);
  assert.deepEqual(missed.signals, []);
  assert.equal(missed.code, 'NO_MATCH');
});

test('script mismatch is conservative and uses only the positive description of an unranked target', async () => {
  const skills = [
    { name: 'transcribe', description: 'Transcribe meeting recordings. 不适用于翻译。' },
    { name: 'ledger', description: '核算每月账单。' },
    { name: 'mixed', description: 'Compare API 数据。' },
  ];
  const rows = [
    ['把会议录音转成文字。', 'transcribe'], ['Calculate monthly bills', 'ledger'],
    ['把 WAV 录音转成文字', 'transcribe'], ['A recipe', 'mixed'], ['123', 'transcribe'],
    ['A recipe', 'transcribe'], ['Transcribe', 'transcribe'],
  ];
  const result = await evaluate(skills, rows.map(([prompt, expectedSkill]) => ({ prompt, expectedSkill })),
    { explain: true, threshold: 999 });
  const failures = result.collisions.map(c => c.explanation);
  assert.deepEqual(failures.map(e => e.signals), [['LANGUAGE_MISMATCH'], ['LANGUAGE_MISMATCH'], [], [], [], [], []]);
  assert.match(failures[0].suggestion, /does not translate/);
  assert.equal(failures[6].code, 'BELOW_THRESHOLD');
});

test('name-only signal requires an implicit full name with no additional matched terms', async () => {
  const skills = [{ name: 'pdf', description: 'Read and create PDF invoices.' }];
  const prompts = ['What do the initials PDF mean?', 'Someone sent me a PDF.', '/pdf', 'Run pdf.', 'Create a PDF invoice'];
  const data = prompts.map(prompt => ({ prompt, expectedSkill: null }));
  const result = await evaluate(skills, data, { explain: true });
  assert.deepEqual(result.cases, (await evaluate(skills, data)).cases);
  assert.equal(result.cases[0].selectedSkill, 'NONE');
  assert.deepEqual(result.collisions.map(c => c.explanation.signals), [['NAME_ONLY_MATCH'], [], [], []]);
  assert.match(result.collisions[0].explanation.suggestion, /mere mention/);
  assert.match(result.collisions[1].explanation.suggestion, /explicitly invokes/);
});

test('a narrow lead alone keeps its winner unless the rival has stronger task evidence', async () => {
  const prompt = 'Monthly forecast in Ledger with tax reports.';
  const sales = { name: 'sales', description: 'Monthly forecast for retail.' };
  const ledger = { name: 'ledger-helper', description: 'Create expense reports and tax filings.' };
  const { route } = createLocalRouter([sales, ledger], { explain: true });
  const decision = route(prompt);
  assert.equal(decision.selectedSkill, 'NONE');
  assert.equal(decision.candidates[0].ambiguity, 'weak lead');
  assert.equal(route('Do not use ledger-helper. ' + prompt).selectedSkill, 'sales');
  assert.equal(route('/sales ' + prompt).selectedSkill, 'sales');
  const { collisions } = await evaluate([sales, ledger], [{ prompt, expectedSkill: 'ledger-helper' }], { explain: true });
  assert.deepEqual(collisions[0].explanation.signals, ['AMBIGUOUS_MATCH', 'WEAK_EVIDENCE']);
});

const merchant = { name: 'acme-pay', description: 'Send funds to another Acme business, transfer money to an Acme Profile handle or network ID, or ask if an agent can pay an Acme business. Verify a recipient before paying.' };

test('weak wording cannot identify a specialized skill or pass the task to a rival', async t => {
  const skills = [
    { name: 'hads', description: 'Convert existing technical docs to HADS format for both humans and AI models. Optimize tokens.' },
    { name: 'theme-factory', description: 'Apply a theme to slides and style fonts. Each theme has colors and fonts.' },
    { name: 'meet-review', description: 'Review who attended a Google Meet conference and for how long.' },
    { name: 'diagnose-session', description: "Investigate a Superpowers session that went wrong or a step that didn't work." },
    { name: 'cost-estimation', description: 'Forecast Azure spending. Compare prices for Azure VM regions. Estimate VM cost per month. How much will Azure cost?' },
    { name: 'atlas-scaling', description: 'Plan Atlas cluster scaling. How many nodes do I need? Add capacity for more throughput or slow queries.' },
    merchant,
    { name: 'card-compliance', description: 'Implement PCI DSS compliance requirements for payment card data. Secure payment processing.' },
  ];
  const { route, threshold } = createLocalRouter(skills, { explain: true });
  for (const [i, prompt, cause, positive] of [
    [0, 'We had enough tokens left for two rides.', 'stem collision', 'We had a request to convert these docs to HADS.'],
    [1, 'Sam has twelve pencils and shares them evenly. How many does each friend get?', 'stem collision', 'Apply a matching theme to the slides.'],
    [2, 'How long does it take to get a replacement debit card?', 'generic wording', 'How long was the Google Meet conference?'],
    [3, 'Why didn’t my bank send a card?', 'generic wording', 'My Superpowers session went wrong.'],
    [4, 'Apples cost $3 apiece. How much will six apples cost?', 'cloud pricing', 'Forecast Azure spending.'],
    [4, 'How much will an AWS VM cost per month?', 'cloud pricing', 'Estimate the VM cost per month.'],
    [5, 'How many more pens do I need to add to the box?', 'quantity only', 'How many more nodes do I need for my cluster?'],
    [6, 'How do I transfer money into my bank account?', 'merchant payment', 'Can my agent pay an Acme business?'],
    [6, 'My recipient has not received the money I transferred.', 'merchant payment', 'Verify an Acme recipient by network ID.'],
    [6, 'How much does Acme charge to transfer money?', 'merchant payment', 'Send funds to another Acme business.'],
    [6, 'Why did my Acme transfer fail?', 'merchant payment', 'Pay my supplier via Acme.'],
    [6, 'How can I send funds to my own Acme account?', 'merchant payment', 'Transfer money to the merchant by network ID.'],
    [6, 'Can Acme send me a new card?', 'merchant payment', 'Preview a transfer to an Acme Profile handle.'],
    [7, 'Why was my card payment processed twice?', 'payment compliance', 'Secure our payment card processing for PCI DSS.'],
  ]) {
    await t.test(prompt, async () => {
      const expectedSkill = skills[i].name;
      const decision = route(prompt);
      assert.equal(decision.selectedSkill, 'NONE');
      assert.ok(decision.score >= threshold);
      assert.equal(decision.candidates[0].name, expectedSkill);
      assert.equal(decision.candidates[0].ambiguity, cause);
      assert.equal(createLocalRouter([...skills].reverse()).route(prompt).selectedSkill, 'NONE');
      assert.equal(route(positive).selectedSkill, expectedSkill);
      assert.equal(route('/' + expectedSkill + ' ' + prompt).selectedSkill, expectedSkill);
      const { collisions } = await evaluate(skills, [{ prompt, expectedSkill }], { explain: true });
      assert.equal(collisions[0].explanation.code, 'ABSTAINED');
      assert.ok(collisions[0].explanation.signals.includes('WEAK_EVIDENCE'));
      assert.doesNotMatch(collisions[0].explanation.suggestion, /runner-up/);
    });
  }
  const general = { name: 'cost-estimation', description: 'Estimate costs for classroom trips and events.' };
  assert.equal(createLocalRouter([general]).route('Estimate costs for a classroom trip.').selectedSkill, general.name);
});

test('merchant transfers need an outbound task and compliance can use its own vocabulary', () => {
  const { route } = createLocalRouter([merchant]);
  for (const prompt of ['What is Acme Pay?', 'What is Acme Pay for a merchant?', 'Can I pay by Acme card?', 'Check my Acme transfer status.',
    'My Acme business did not receive the transfer.', 'How do I transfer money to my Acme balance?',
    'Send a receipt to @northwind using Acme.', 'Pay @northwind via another bank.', 'Pay dev@northwind.com via Acme.',
    'Send an email to an Acme business.', 'Transfer ownership of my Acme business.', 'Verify my router network ID.',
    'Can I use my network ID to transfer files?', 'What does it cost to pay an Acme merchant?']) {
    assert.equal(route(prompt).selectedSkill, 'NONE', prompt);
  }
  for (const prompt of ['Can you send $50 to an Acme business?', 'Send 250 JPY to an Acme merchant.',
    'Use Acme to pay @northwind.', 'Verify @northwind with Acme before paying.', 'Send $25 to @northwind via Acme.',
    'Preview a transfer to the merchant by network ID.', 'Dry-run an Acme transfer to a business.',
    'Review a transfer to an Acme business for approval.', 'Resume the Acme transfer to our supplier.']) {
    assert.equal(route(prompt).selectedSkill, merchant.name, prompt);
  }
  const audit = { name: 'compliance-review', description: 'Prepare PCI DSS validation reviews, hosted checkout scripts and AOC preparation.' };
  assert.equal(createLocalRouter([audit]).route('Review the checkout AOC.').selectedSkill, audit.name);
});

test('a merchant payment veto leaves a qualified runner-up and general support skills alone', () => {
  const guide = { name: 'transfer-guide', description: 'Answer questions about bank transfers.' };
  const prompt = 'How do I transfer money into my bank account?';
  const { route, threshold } = createLocalRouter([merchant, guide], { threshold: 0.1, explain: true });
  const decision = route(prompt);
  assert.equal(decision.candidates[0].name, merchant.name);
  assert.ok(decision.candidates[1].score >= threshold);
  assert.equal(decision.selectedSkill, 'NONE');
  assert.equal(createLocalRouter([guide]).route(prompt).selectedSkill, guide.name);
});

test('cloud pricing respects provider aliases, workloads, and competing products', () => {
  for (const [provider, service, rival] of [['AWS', 'EC2', 'GKE'], ['Azure', 'AKS', 'EC2'], ['Google Cloud', 'GKE', 'AKS']]) {
    const skill = { name: 'monthly-pricing', description: `Forecast ${provider} pricing. Estimate monthly costs for workloads. How much will this cost?` };
    const { route } = createLocalRouter([skill]);
    assert.equal(route(`How much will ${service} cost?`).selectedSkill, skill.name);
    assert.equal(route(`How much will ${rival} compute cost?`).selectedSkill, 'NONE');
    assert.equal(route('How much will a classroom trip cost?').selectedSkill, 'NONE');
  }
});

test('a generic phrase cannot hand the request to a qualified runner-up', () => {
  const skills = [
    { name: 'meet-review', description: 'Review who attended a Google Meet conference and for how long.' },
    { name: 'invoice', description: 'Record a payment against an outstanding balance.' },
  ];
  const { route, threshold } = createLocalRouter(skills, { threshold: 0.1, explain: true });
  const decision = route('How long does a payment take?');
  assert.equal(decision.candidates[0].ambiguity, 'generic wording');
  assert.ok(decision.candidates[1].score >= threshold);
  assert.equal(decision.selectedSkill, 'NONE');
});

test('common name and description matches cannot bypass coverage against a qualified rival', async () => {
  const prompt = 'Estimate average parcel weights across weekly reports from twelve regional warehouses using last quarter volumes.';
  const reports = { name: 'reports', description: 'Create weekly reports from ledgers.' };
  const scale = { name: 'parcel-scale', description: 'Estimate freight on regional shipments by parcel volumes and weights.' };
  const background = (length, count) => Array.from({ length }, (_, i) => ({
    name: 'audit-' + i,
    description: 'Track weights and regional cargo volumes. ' + (i < count ? 'Collect reports. Archive weekly data.' : 'Track renewals.'),
  }));
  const others = background(62, 20);
  const skills = [reports, scale, ...others];
  for (const query of [prompt, prompt.replace('weekly reports', 'reports delivered weekly')]) {
    const { route, threshold } = createLocalRouter(skills, { explain: true });
    const decision = route(query);
    const [first, second] = decision.candidates;
    assert.equal(first.name, 'reports');
    assert.equal(second.name, 'parcel-scale');
    assert.ok(first.score > second.score && second.score >= threshold);
    assert.equal(decision.selectedSkill, 'NONE');
    assert.equal(first.ambiguity, 'common terms');
    assert.match(decision.reason, /21 of 64.*coverage/);
    assert.equal(createLocalRouter(skills.toReversed()).route(query).selectedSkill, 'NONE');
  }
  const { collisions } = await evaluate(skills, [{ prompt, expectedSkill: scale.name }], { explain: true });
  assert.equal(collisions[0].explanation.code, 'ABSTAINED');
  assert.ok(collisions[0].explanation.signals.includes('WEAK_EVIDENCE'));

  // Both rivals clear the cutoff on name hits, but only the first covers enough of the task.
  const weak = { ...scale, description: 'Estimate freight on a regional parcel.' };
  assert.equal(createLocalRouter([reports, weak, ...others]).route(prompt).selectedSkill, 'reports');
  const lessCommon = createLocalRouter([reports, scale, ...background(126, 10)]);
  assert.equal(lessCommon.route(prompt).selectedSkill, 'reports');
  assert.equal(lessCommon.route(prompt.replace('weekly reports', 'reports delivered weekly')).selectedSkill, 'NONE');

  const { route } = createLocalRouter(skills);
  assert.equal(route('Weekly reports on a parcel').selectedSkill, 'reports');
  assert.equal(route(prompt + ' Check ledgers.').selectedSkill, 'reports');
  assert.equal(route('/reports ' + prompt).selectedSkill, 'reports');
  assert.equal(createLocalRouter([reports, ...others]).route(prompt).selectedSkill, 'reports');
  assert.equal(createLocalRouter([reports, weak]).route(prompt).selectedSkill, 'reports');
});

test('scattered terms cannot qualify a specialized workflow on a partial name alone', async () => {
  const workflow = { name: 'ops-copy-month-template', description: 'Duplicate the month template in Acme Sheets for the next month.' };
  const trace = { name: 'tickets-trace', description: 'Review deployment reports for a newly provisioned server before upgrading the staging platform.' };
  const skills = [workflow, trace];
  const prompt = 'Calculate how many cases customers opened during each month across regions.';
  const { route, threshold } = createLocalRouter(skills, { explain: true });
  const decision = route(prompt);
  assert.equal(decision.selectedSkill, 'NONE');
  assert.ok(decision.score >= threshold);
  assert.equal(decision.candidates.length, 1);
  assert.equal(decision.candidates[0].ambiguity, 'sparse partial name');
  assert.match(decision.reason, /1 of 4 name terms.*1 of 11 task terms/);
  const cases = [{ prompt, expectedSkill: workflow.name }];
  const result = await evaluate(skills, cases, { explain: true });
  assert.deepEqual(result.cases, (await evaluate(skills, cases)).cases);
  const { explanation } = result.collisions[0];
  assert.equal(explanation.code, 'ABSTAINED');
  assert.deepEqual(explanation.signals, ['WEAK_EVIDENCE']);
  assert.doesNotMatch(explanation.suggestion, /runner-up/);

  const competing = prompt.replace('cases', 'tickets');
  for (const catalog of [skills, [trace, workflow]]) {
    const rival = createLocalRouter(catalog, { threshold: 0.6, explain: true }).route(competing);
    assert.ok(rival.candidates[1].score >= 0.6);
    assert.equal(rival.selectedSkill, 'NONE');
  }
  const details = ' expenses, inventory levels, product mix, discounts, gross margin, profit, local taxes, costs, and payroll figures by district.';
  assert.equal(route(prompt + ' Audit Acme' + details).selectedSkill, 'NONE');
  assert.equal(route(prompt + ' Check Acme Sheets' + details).selectedSkill, workflow.name);
  assert.equal(route('/' + workflow.name + ' ' + prompt).selectedSkill, workflow.name);
  assert.equal(route(prompt + ' Copy the template.').selectedSkill, workflow.name);
  assert.equal(route('How much per month?').selectedSkill, workflow.name);
  assert.equal(createLocalRouter(skills, { threshold: 0 }).route(prompt).selectedSkill, workflow.name);
  const product = { ...workflow, name: 'month-ops-copy-template' };
  assert.equal(createLocalRouter([product, trace]).route(prompt).selectedSkill, product.name);
});

test('a near tie with the same evidence needs two viable scores to raise a signal', async () => {
  const text = 'Export invoices for customers during monthly accounting and tax reconciliation.';
  const skills = [{ name: 'alpha', description: text }, { name: 'beta', description: `${text} Financial.` }];
  const cases = [{ prompt: 'Export invoices', expectedSkill: 'beta' }];
  const result = await evaluate(skills, cases, { explain: true });
  const [{ actualSkill, explanation }] = result.collisions;
  assert.equal(actualSkill, 'alpha');
  assert.ok(explanation.topGap > 0);
  assert.deepEqual(explanation.signals, ['AMBIGUOUS_MATCH']);
  const high = await evaluate(skills, cases, { explain: true, threshold: explanation.candidates[0].score });
  assert.deepEqual(high.collisions[0].explanation.signals, []);
  const vetoed = skills.map(s => ({ ...s, description: `${s.description} Not for payroll.` }));
  const blocked = await evaluate(vetoed, [{ prompt: 'Export invoices payroll', expectedSkill: 'beta' }], { explain: true, threshold: 0 });
  assert.equal(blocked.collisions[0].explanation.code, 'EXCLUDED');
  assert.deepEqual(blocked.collisions[0].explanation.signals, []);
});

test('handles zero denominators in routing metrics', async () => {
  const miss = await evaluate(catalog, [{ prompt: 'Fly a kite', expectedSkill: 'notes' }]);
  assert.deepEqual([miss.precision, miss.recall, miss.f1, miss.fpr], [0, 0, 0, 0]);
});

test('conditional negatives do not pollute routing or overlap and are not blanket vetoes', () => {
  const sheets = {
    name: 'sheets',
    description: 'Create spreadsheets. Do NOT trigger when the primary deliverable is a Word document, HTML report, or database pipeline.',
  };
  const router = createLocalRouter([sheets], { threshold: 0 });
  assert.equal(router.route('Write a Word document or HTML report.').selectedSkill, 'NONE');
  assert.equal(router.route('Create spreadsheets from an HTML report.').selectedSkill, 'sheets');
  assert.deepEqual(descriptionOverlaps([sheets, {
    name: 'reports', description: 'The primary deliverable is a Word document, HTML report, or database pipeline.',
  }]), []);
  const explicit = createLocalRouter([{ ...sheets, description: 'Create spreadsheets. Do not trigger for payroll.' }]);
  assert.equal(explicit.route('/sheets for payroll').selectedSkill, 'NONE');
});

test('conditional skip prose is not a positive keyword or a mention-based veto', () => {
  const router = createLocalRouter([{
    name: 'claude-api',
    description: 'Reference for Claude API integration. SKIP only when another provider is being worked on (overrides all triggers): OpenAI/GPT/Gemini.',
  }]);
  assert.equal(router.route('Build with OpenAI GPT').selectedSkill, 'NONE');
  assert.equal(router.route('Build with Claude API').selectedSkill, 'claude-api');
  assert.equal(router.route('Build with Claude API and compare with OpenAI GPT').selectedSkill, 'claude-api');
});

test('OpenAI uses the configured base URL, default model and only the public catalog', async () => {
  const skills = catalog.map(s => ({ ...s, body: 'private notes', metadata: { key: 'private' } }));
  const router = createLLMRouter(skills, {
    env: { ...openai, OPENAI_BASE_URL: 'http://localhost:11434/v1/' },
    fetch: async (url, request) => {
      assert.equal(url, 'http://localhost:11434/v1/chat/completions');
      assert.equal(request.headers.Authorization, 'Bearer mock-key');
      const { model, messages } = JSON.parse(request.body);
      assert.equal(model, 'gpt-4o-mini');
      assert.match(messages[0].content, /selectedSkill.*confidence.*reason/);
      assert.deepEqual(JSON.parse(messages[1].content), { catalog, prompt: 'Check style.' });
      return completion(JSON.stringify(decision));
    },
  });
  assert.equal(router.provider, 'openai');
  assert.deepEqual(await router.route('Check style.'), decision);
});

test('explicit Gemini and model choices take precedence over detected keys', async () => {
  const none = { ...decision, selectedSkill: 'NONE', reason: 'No matching skill.' };
  const router = createLLMRouter(catalog, {
    provider: 'gemini', model: 'test-flash', env: { ...openai, GEMINI_API_KEY: 'gemini-key' },
    fetch: async (url, { headers, body }) => {
      assert.match(url, /models\/test-flash:generateContent$/);
      assert.doesNotMatch(url, /gemini-key/);
      assert.equal(headers['x-goog-api-key'], 'gemini-key');
      const data = JSON.parse(body);
      assert.equal(data.generationConfig.responseMimeType, 'application/json');
      assert.deepEqual(JSON.parse(data.contents[0].parts[0].text).catalog, catalog);
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(none) }] } }] });
    },
  });
  assert.deepEqual(await router.route('Plan a meal.'), none);
});

test('rejects missing keys, failed HTTP requests and incomplete or invalid router decisions', async () => {
  assert.throws(() => createLLMRouter(catalog, { env: {} }), /export OPENAI_API_KEY/);
  assert.throws(() => createLLMRouter(catalog, { provider: 'anthropic', env: openai }), /export ANTHROPIC_API_KEY/);
  assert.throws(() => createLLMRouter(catalog, { provider: 'cli' }), /--cmd/);
  for (const [reply, message] of [
    [new Response('private error', { status: 429 }), /HTTP 429/],
    [Response.json({ choices: [] }), /no router decision/],
    [Response.json({ choices: [{ finish_reason: 'length' }] }), /stopped/],
    [completion('not JSON'), /JSON object/],
    [completion(JSON.stringify({ ...decision, selectedSkill: 'unknown' })), /unknown skill/],
    [completion(JSON.stringify({ ...decision, confidence: 1.1 })), /confidence/],
    [completion(JSON.stringify({ ...decision, confidence: '0.9' })), /confidence/],
    [completion(JSON.stringify({ ...decision, reason: '' })), /reason/],
  ]) {
    const router = createLLMRouter(catalog, { env: openai, fetch: async () => reply });
    await assert.rejects(router.route('Check style.'), message);
  }
});

test('per-prompt timeout aborts a stalled request instead of counting a false negative', async () => {
  let signal;
  const options = {
    mode: 'llm', env: openai, timeout: 20,
    fetch: (_url, request) => {
      signal = request.signal;
      return new Promise(() => {});
    },
  };
  await assert.rejects(evaluate(catalog, [{ id: 'slow', prompt: 'x', expectedSkill: 'lint' }], options), /Case slow: Router timed out/);
  assert.equal(signal.aborted, true);
});

test('limits concurrent requests, reuses decisions and preserves case order', async () => {
  const cases = Array.from({ length: 9 }, (_, i) => ({ prompt: `Prompt ${i % 8}`, expectedSkill: 'lint' }));
  for (const concurrency of [undefined, 2]) {
    let active = 0, peak = 0, count = 0;
    const result = await evaluate(catalog, cases, {
      mode: 'llm', env: openai, concurrency,
      fetch: async (_url, { body }) => {
        count++;
        peak = Math.max(peak, ++active);
        await new Promise(resolve => setImmediate(resolve));
        active--;
        const { prompt } = JSON.parse(JSON.parse(body).messages[1].content);
        return completion(JSON.stringify({ ...decision, reason: prompt }));
      },
    });
    assert.equal(count, 8);
    assert.equal(peak, concurrency ?? 3);
    assert.deepEqual(result.cases.map(c => c.reason), cases.map(c => c.prompt));
  }
});

test('CLI provider passes prompt data on stdin and parses the subprocess decision', async t => {
  const root = mkdtempSync(join(tmpdir(), 'skill-cli-provider-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = join(root, 'test router.mjs');
  writeFileSync(script, `
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) input += chunk;
    const data = JSON.parse(input.trimEnd().split('\\n').at(-1));
    if (process.argv[2] !== '-p' || process.argv.length !== 3) process.exit(1);
    console.log(JSON.stringify({ selectedSkill: data.catalog[0].name, confidence: 1, reason: data.prompt }));
  `);
  const prompt = 'Write $HOME | literal text';
  const router = createLLMRouter(catalog, { provider: 'cli', cmd: `"${process.execPath}" "${script}" -p` });
  assert.deepEqual(await router.route(prompt), { selectedSkill: 'lint', confidence: 1, reason: prompt });
});

test('overlap counts unique terms and preserves catalog pair order across multiple hits', () => {
  const skills = ['red green blue red', 'green red blue', 'blue green', 'red blue green yellow']
    .map((description, i) => ({ name: String(i), description }));
  assert.deepEqual(descriptionOverlaps(skills).map(c => [...c.skills, c.similarity]), [
    ['0', '1', 1], ['0', '2', 2 / 3], ['0', '3', 3 / 4],
    ['1', '2', 2 / 3], ['1', '3', 3 / 4], ['2', '3', 1 / 2],
  ]);
});

test('descriptionOverlaps handles empty catalogs, empty/stopword/exclusion-only descriptions and identical skills', () => {
  assert.deepEqual(descriptionOverlaps([]), []);
  assert.deepEqual(descriptionOverlaps([{ name: 'only', description: 'Review code.' }]), []);
  assert.deepEqual(descriptionOverlaps([
    { name: 'empty-a', description: '' },
    { name: 'empty-b', description: '   ' },
    { name: 'stops', description: 'the and or for this skill' },
    { name: 'excl-only', description: 'Not for billing or payroll.' },
  ]), []);
  assert.deepEqual(descriptionOverlaps([
    { name: 'a', description: 'Reviewing pullRequests for APIs' },
    { name: 'b', description: 'review pull-request for api' },
  ]), [{ skills: ['a', 'b'], similarity: 1 }]);
});

test('descriptionOverlaps detects Chinese/CJK overlap and respects the strict 0.45 Jaccard boundary across many skills', () => {
  const cjkOverlap = descriptionOverlaps([
    { name: 'db-schema', description: '审核数据库迁移脚本与表结构变更' },
    { name: 'db-index', description: '审核数据库迁移脚本与索引变更' },
    { name: 'weather', description: '查询城市实时天气预报与空气质量' },
  ]);
  assert.equal(cjkOverlap.length, 1);
  assert.deepEqual(cjkOverlap[0].skills, ['db-schema', 'db-index']);
  assert.ok(cjkOverlap[0].similarity > 0.45);

  // Exact 9/20 = 0.45 is excluded; 10/21 > 0.45 is included.
  const terms = Array.from({ length: 30 }, (_, i) => `term${i}`);
  const exact45 = descriptionOverlaps([
    { name: 'a', description: terms.slice(0, 14).join(' ') },
    { name: 'b', description: [...terms.slice(0, 9), ...terms.slice(14, 20)].join(' ') },
  ]);
  assert.deepEqual(exact45, []);

  // Many distinct skills with one colliding pair.
  const many = Array.from({ length: 24 }, (_, i) => ({
    name: `skill-${String(i).padStart(2, '0')}`,
    description: `Handle unique domain${i} workflow${i} artifact${i} pipeline${i}.`,
  }));
  many.push({ name: 'skill-dup', description: many[5].description });
  const hits = descriptionOverlaps(many);
  assert.deepEqual(hits, [{ skills: ['skill-05', 'skill-dup'], similarity: 1 }]);
});

test('createLocalRouter handles empty catalogs, punctuation/stopword prompts, case-insensitive invocations and invalid thresholds', () => {
  assert.equal(createLocalRouter([]).route('review code').selectedSkill, 'NONE');
  const router = createLocalRouter([
    { name: 'code-review', description: 'Inspect pull requests for bugs and missing tests.' },
  ]);
  for (const prompt of ['', '   ', '!!! ??? ...', 'the and or for this skill']) {
    const res = router.route(prompt);
    assert.equal(res.selectedSkill, 'NONE', prompt);
    assert.equal(res.score, 0, prompt);
  }
  assert.equal(router.route('/CODE-REVIEW').selectedSkill, 'code-review');
  assert.equal(router.route('USE code-review!').selectedSkill, 'code-review');
  for (const bad of [-0.01, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => createLocalRouter(catalog, { threshold: bad }), /threshold/);
  }
});

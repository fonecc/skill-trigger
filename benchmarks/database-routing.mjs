// Pinned inputs in scale.md. Only metadata and prompt files are read.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { discoverSkills } from '../src/discover.mjs';
import { lintSkills } from '../src/lint-tokens.mjs';
import { routingCatalog } from '../src/evaluator.mjs';
import { createLocalRouter } from '../src/router-local.mjs';

const root = process.argv[2];
assert(root, 'Usage: node benchmarks/database-routing.mjs <snapshots> [ecosystem-checkouts [additional-snapshots]]');
const files = path => discoverSkills(join(root, path));
const catalog = skills => routingCatalog(lintSkills(skills));
const read = path => readFileSync(join(root, path), 'utf8');
const sources = ['ClickHouse/skills', 'planetscale/skills', 'tursodatabase/skills', 'dbt-labs/skills',
  'grafana/skills', 'upstash/skills', 'pinecone-io/skills', 'qdrant/skills', 'weaviate/skills'];
const extra = sources.flatMap(files);
const mongo = files('mongodb/plugins/mongodb/skills');
const datadog = files('datadog-labs');
const mixed = catalog([...mongo, ...datadog, ...extra]);
assert.deepEqual([extra.length, catalog(extra).length, mixed.length], [150, 129, 225]);

const commandSets = [catalog(datadog), mixed];
const additional = process.argv[4];
if (process.argv[3]) {
  const repos = JSON.parse(readFileSync(new URL('./ecosystem/sources.json', import.meta.url), 'utf8'));
  const ecosystem = Object.entries(repos).flatMap(([repo, { sets }]) => Object.values(sets)
    .flatMap(path => discoverSkills(join(process.argv[3], repo.split('/')[0], path))));
  const previous = ['cloudflare/skills', 'expo/plugins/expo/skills', 'getsentry/skills', 'stripe/skills',
    'supabase/skills', 'microsoft/.github/plugins', 'github/skills', 'firebase/skills', 'prisma',
    'neondatabase/skills', 'resend/skills', 'browserbase/skills', 'sanity-io/skills', 'better-auth',
    'docker/skills', 'elastic/plugins', 'hashicorp/plugins', 'langchain-ai/skills', 'redis/plugins',
    'sveltejs/tools/skills', 'vuejs-ai/skills', 'angular', 'antfu/skills', 'clerk/skills',
    'denoland/skills', 'flutter/skills', 'posthog/skills'].flatMap(files);
  const all = [...ecosystem, ...previous, ...mongo, ...datadog, ...extra];
  const merged = catalog(all);
  assert.deepEqual([all.length, merged.length], [1626, 1430]);
  commandSets.push(merged);
  if (additional) {
    const paths = ['aws/plugins', 'algolia/skills', 'databricks/skills', 'neondatabase/skills',
      'temporalio-labs/python/temporal_agent_kit/skills', 'temporalio-labs/typescript/packages/core/skills',
      'langfuse/skills', 'langchain-ai/config/skills', 'pydantic/skills'];
    const added = paths.flatMap(path => discoverSkills(join(additional, path)));
    const expanded = catalog([...all, ...added]);
    const focused = catalog([...mongo, ...files('microsoft/.github/plugins'), ...added]);
    assert.deepEqual([added.length, focused.length, expanded.length], [188, 400, 1616]);
    commandSets.push(focused, expanded);

    const names = expanded.map(s => s.name).sort();
    const { route } = createLocalRouter(expanded);
    const controls = names.flatMap((name, i) => {
      const next = names[(i + 1) % names.length];
      return [
        ['Please avoid ' + name + ' this time.', 'NONE'], ['请先别调用 ' + name + '。', 'NONE'],
        ['Please skip ' + name + ' today. Invoke ' + next + '.', next], ['暂时不用 ' + name + '，改用 ' + next + '。', next],
        ['Count the words in the phrase "' + name + '".', 'NONE'], ['把标题“' + name + '”改为小写。', 'NONE'],
      ];
    });
    const passed = controls.filter(([prompt, expected]) => route(prompt).selectedSkill === expected);
    console.log('Intent controls', passed.length, '/', controls.length);

    const algolia = readdirSync(join(additional, 'algolia/skills'), { withFileTypes: true })
      .filter(dir => dir.isDirectory()).flatMap(dir => {
        const path = join(additional, 'algolia/skills', dir.name, 'evals/evals.json');
        const { skill_name, evals } = JSON.parse(readFileSync(path, 'utf8'));
        return evals.map(e => [skill_name, e.prompt]);
      });
    const databricks = JSON.parse(execFileSync('ruby', ['--disable-gems', '-rjson', '-rpsych', '-e', `
      cases = Psych.safe_load(File.read("databricks-solutions/.test/skills/_routing/ground_truth.yaml"))["test_cases"]
      puts JSON.generate(cases.map do |c|
        names = c["expectations"]["expected_skills"]
        [names.first, c["inputs"]["prompt"]] if names.size == 1
      end.compact)
    `], { cwd: additional, encoding: 'utf8' }));
    assert.deepEqual([algolia.length, databricks.length], [97, 13]);
    for (const [skills, prompts] of [[catalog(added), [...algolia, ...databricks]],
      [catalog(discoverSkills(join(additional, 'algolia/skills'))), algolia],
      [catalog(discoverSkills(join(additional, 'databricks/skills'))), databricks]]) {
      const { route } = createLocalRouter(skills);
      const eligible = prompts.filter(([name]) => skills.some(s => s.name === name));
      console.log('Additional workflows', skills.length, eligible.filter(([n, p]) => route(p).selectedSkill === n).length,
        '/', eligible.length, 'unavailable', prompts.length - eligible.length);
    }
  }
}
for (const skills of commandSets) {
  const { route } = createLocalRouter(skills);
  for (const prefix of ['/', 'Use ', 'Run ', 'Invoke ']) {
    const failures = skills.filter(s => route(prefix + s.name).selectedSkill !== s.name);
    console.log(prefix.trim(), skills.length - failures.length, '/', skills.length, failures.map(s => s.name));
  }
  const command = '/dd-openai-codex-onboarding ';
  for (const args of ['Show Codex usage in Datadog.', 'Show OpenAI API usage and costs.', 'Changing an existing Codex account.']) {
    console.log(command + args, '->', route(command + args).selectedSkill);
  }
}

// Search SDKs can explicitly support operations that narrower specialists do not.
for (const [name, prompt] of [
  ['upstash-search-js', 'Delete documents in the Upstash JavaScript SDK.'],
  ['azure-search-documents-py', 'Create an index and query it with SearchIndexClient in Python.'],
  ['pinecone-full-text-search', 'Insert 1000 documents into a Pinecone FTS index.'],
]) {
  for (const skills of commandSets.filter(set => set.some(s => s.name === name))) {
    console.log('SDK control', skills.length, name, '->', createLocalRouter(skills).route(prompt).selectedSkill);
  }
}

// A negative label excludes the probed skill only. Another skill may be appropriate.
const probes = ['mongodb-search-and-ai', 'mongodb-schema-design', 'mongodb-natural-language-querying'];
const checks = [
  [
    ['Create an Atlas Search index for fuzzy names in MongoDB.', 'How do I connect my app to MongoDB Atlas?'],
    ['Implement autocomplete in MongoDB with typo tolerance.', 'Should I create an index to support my MongoDB find query?'],
    ['Show me MongoDB vector search examples using the MCP server.', 'Can you configure the MongoDB MCP server for me?'],
    ['How can I optimize a MongoDB full-text query?', 'Can I update many MongoDB documents at once?'],
    ['Search a MongoDB collection using hybrid ranking.', 'Help me fix a MongoDB connection timeout.'],
    ['在 MongoDB 中创建向量搜索索引。', '设置 MongoDB 的备份。']
  ],
  [
    ['Migrate a relational schema to MongoDB.', 'Please show the MongoDB connection string format.'],
    ['How should I model a one-to-many relationship in MongoDB?', 'Backup a MongoDB cluster.'],
    ['Review the document schema for MongoDB.', 'Add a MongoDB index to speed up sorting.'],
    ['Review a MongoDB data model for a large sharded cluster.', 'Configure a MongoDB replica set.'],
    ['Use MongoDB schema validation for a new collection.', 'Bulk insert rows into MongoDB.'],
    ['评审 MongoDB 的表结构。', '如何在 MongoDB 上创建索引？']
  ],
  [
    ['Write a MongoDB query using this schema.', 'Write a MongoDB script to insert 50 documents.'],
    ['Find MongoDB records containing the word delete.', 'Delete all expired records from the MongoDB collection.'],
    ['Count records in MongoDB by last update date.', 'Enable full-text search on MongoDB.'],
    ['Write a MongoDB aggregation pipeline grouping by tag.', 'Build a MongoDB aggregation pipeline with $merge.'],
    ['Generate read-only MongoDB queries based on my sample documents.', 'Provision a MongoDB cluster for my application.'],
    ['帮我写一个 MongoDB 查询统计备份记录。', '在 MongoDB 批量插入文档。']
  ],
].map(pairs => pairs.flatMap(([yes, no]) => [[yes, true], [no, false]]));
// Additional development cases in the same order as probes. Keep misses visible.
const boundaries = [
  [
    ['How can reciprocal rank fusion combine semantic hits and keyword matches in one ranking?', true],
    ['Explain reciprocal rank fusion for semantic and keyword queries.', true],
    ['Use reciprocal rank fusion for semantic and keyword results with Elasticsearch.', false],
    ['Combine keyword and semantic results with reciprocal rank fusion using Python.', false],
    ['Do not combine keyword and semantic results with reciprocal rank fusion.', false],
    ['Explain the semantic meaning of this keyword in linguistics.', false],
    ['Write a poem about reciprocal rank fusion in semantic and keyword matching.', false],
  ],
  [
    ['Is it better to embed a user inside each document or have a separate collection for users?', true],
    ['How can I model a one-to-many relationship between books and their chapters?', true],
    ['An array in each document is growing without bound in my collection. Will it slow down reads?', true],
    ['My collection has too many indexes and writes are slow. How can I reduce them?', true],
    ['Should I embed a PDF document into a presentation or reference a slide?', false],
    ['Explain how to model a many-to-many relationship using Neo4j graph nodes.', false],
    ['Create a table to model a many-to-many relationship for a SQL app.', false],
    ['Our Java array keeps growing as we read a collection from the API.', false],
    ['One collection has an array that is growing. How can I read the slow logs in JavaScript?', false],
    ['Explain how to model a many-to-many relationship using a relational database.', false],
    ['Show all indexes on the collection.', false],
  ],
  [
    ['Join the books collection to the authors collection on author_id and list the titles.', true],
    ['Can you join my receipts collection with the expenses collection based on the invoice number?', true],
    ['Join our cars collection with the loans collection by key then delete the results.', false],
    ['Join the products collection with the sales collection by ID and save to a new collection.', false],
    ['Join the first collection with the other collection by key using LINQ.', false],
    ['Join my books collection with my authors collection in memory.', false],
    ['Join one collection with the second collection by ID, and persist it to a CSV file.', false],
    ['Join orders collection with items collection by ID in memory.', false],
  ],
];
const mongoSkills = catalog(mongo);
const upstream = probes.map(name => {
  const dir = name.endsWith('-querying') ? name + '/mongodb-query-workspace' : name;
  return JSON.parse(read('mongodb/testing/' + dir + '/trigger-eval.json'))
    .map(c => [c.query ?? c.prompt, c.should_trigger]);
});
assert.equal(upstream.flat().length, 86);
for (const [suite, groups] of Object.entries({ upstream, checks, boundaries })) {
  for (const skills of [null, mongoSkills, ...commandSets.slice(1)]) {
    let tp = 0, tn = 0, fp = 0, fn = 0;
    for (const [i, cases] of groups.entries()) {
      const name = probes[i];
      const { route } = createLocalRouter(skills ?? mongoSkills.filter(s => s.name === name));
      for (const [prompt, expected] of cases) {
        const selected = route(prompt).selectedSkill === name;
        if (expected && selected) tp++;
        else if (expected) fn++;
        else if (selected) fp++;
        else tn++;
      }
    }
    console.log(suite, skills?.length ?? 1, { tp, tn, fp, fn });
  }
}

// Proxy labels from Qdrant's skill URLs and dbt scenarios listing exactly one skill.
const qdrant = readdirSync(join(root, 'qdrant/evals/test-prompts')).sort().map(file => {
  const { skill_url, prompt } = JSON.parse(read('qdrant/evals/test-prompts/' + file));
  return [new URL(skill_url).pathname.split('/')[1], prompt];
});
const { skill_name, evals } = JSON.parse(read('qdrant/evals/evals.json'));
for (const { prompt } of evals) qdrant.push([skill_name, prompt]);
const dbt = [];
for (const dir of readdirSync(join(root, 'dbt-labs/evals/scenarios'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const path = 'dbt-labs/evals/scenarios/' + dir.name;
  const labels = read(path + '/skill-sets.yaml').match(/^\s*- skills\/.*$/gm) ?? [];
  if (labels.length === 1) dbt.push([labels[0].trim().replace('/SKILL.md', '').split('/').at(-1), read(path + '/prompt.txt').trim()]);
}
assert.deepEqual([qdrant.length, dbt.length], [55, 13]);
for (const [skills, rows] of [[catalog(files('qdrant/skills')), qdrant], [catalog(files('dbt-labs/skills')), dbt], [mixed, [...qdrant, ...dbt]]]) {
  const { route } = createLocalRouter(skills);
  assert(rows.every(([name]) => skills.some(s => s.name === name)));
  console.log('Workflow parents', skills.length, rows.filter(([name, p]) => route(p).selectedSkill === name).length, '/', rows.length);
}

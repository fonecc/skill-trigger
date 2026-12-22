import { splitTriggerText } from './lint-tokens.mjs';

const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
const stop = new Set([
  ...'a an the and or of to for on in at by from as into with about without is are be been do does can could should would'.split(' '),
  ...'this that these those it its i me my we our you your they please help use uses using when if then ask asks need needs want wants user users skill trigger'.split(' '),
  // Common Chinese particles, pronouns and request verbs.
  '\u{7684}', '\u{4e86}', '\u{5728}', '\u{548c}', '\u{4e0e}', '\u{5f53}', '\u{65f6}', '\u{4e3a}', '\u{8bf7}', '\u{6211}',
  '\u{4f7f}\u{7528}', '\u{9700}\u{8981}', '\u{8fdb}\u{884c}', '\u{7528}\u{6237}', '\u{7528}\u{4e8e}', '\u{5e2e}\u{6211}',
]);

function stem(word) {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (/(?:ss|sh|ch|x|z)es$/.test(word)) word = word.slice(0, -2);
  else if (!/(?:ss|us|is)$/.test(word)) word = word.replace(/s$/, '');
  if (/^.{3,}(?:ing|ed)$/.test(word)) {
    word = word.replace(/(?:ing|ed)$/, '').replace(/([bdgmnprt])\1$/, '$1');
  }
  return word.replace(/ation$/, 'at').replace(/(.{2}[^e])e$/, '$1');
}

export function keywords(text) {
  const normalized = text.normalize('NFKC')
    // Keep names such as MySQL distinct from SQL before dropping stopwords.
    .replace(/\b[A-Z][a-z]+[A-Z]{2,}\b/g, name => name.toLowerCase())
    .replace(/\b([A-Z]{2,})s\b/g, '$1')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').toLowerCase();
  const words = /[^\x00-\x7f]/.test(normalized)
    ? Array.from(segmenter.segment(normalized)).filter(p => p.isWordLike).map(p => p.segment)
    : normalized.split(' ');
  return words.filter(word => word && !stop.has(word));
}

export function tokenize(text) {
  return keywords(text).map(stem);
}

// Background statements must neither trigger a skill nor veto a different one.
const background = /\b(?:out of scope|not in scope|outside (?:the )?scope|(?:is|are) (?:already )?(?:done|settled|completed?|finished|resolved))\.?$/i;
const conditional = /\b(?:if|whether|when|once|until|before|after|why|how|that|which|not (?:out of|outside))\b/i;
// A stand-alone aside may precede a real task using the very same name.
const aside = /^(?:(?:my|our) (?:dog|cat|pet) is (?:named|called) \S+|\S+ is (?:the name of (?:my|our) (?:dog|cat|pet)|(?:just |only )?a placeholder(?: name)?)|(?:a|my|our) (?:colleague|coworker) mentioned \S+|i have [^;]+ as background|\S+\s*只是(?:占位符|示例名称|背景))[.!?]?$/i;
const completed = /\u{5df2}\u{7ecf}?(?:\u{5b8c}\u{6210}|\u{89e3}\u{51b3})$/u;

// Quoting a target is common in real requests. Only hide the operand of a
// text operation, leaving the operation itself available to other skills.
const literal = /“[^”\n]*”|「[^」\n]*」|"[^"\n]*"|\x60[^\x60\n]*\x60|(?<!\w)'[^'\n]+'(?!\w)/gu;
const textOperation = /\b(?:alphabetize|upper ?case|lower ?case|translate|(?:count (?:the )?|how many )(?:occurrences|times|words|characters|letters))\b|大写|小写|翻译|出现了?(?:几|多少)次|有(?:几|多少)个字/i;

function maskLiterals(clause) {
  if (!textOperation.test(clause)) return clause;
  return clause.replace(literal, ' ')
    .replace(/\b(count (?:the )?occurrences of) .+?(?= in |$)/i, '$1')
    .replace(/\b(how many times) .+? (?=appears?|occurs?)/i, '$1 ')
    .replace(/\b((?:how many (?:words|characters|letters) are in|uppercase|lowercase) (?:the )?(?:phrase|title|string|label)) .+/i, '$1')
    .replace(/((?:把|将)(?:标题|单词|短语|字符串)).+?((?:改为|改成|转为)[大小]写)/u, '$1 $2')
    .replace(/((?:统计|数一数)(?:.{0,24}?[中里])?).{1,100}?(出现了?(?:几|多少)次)/u, '$1 $2');
}

// Match directives at a clause boundary, never arbitrary negative statements
// such as "why is the file not found?" or "explain how to skip a step".
const decline = /^(?:(?:please|and|but|also|for now)\s+)*(?:(?:(?:i|we) )?(?:do not|don['’]t)|skip|avoid|no need to|no(?= .+ please[.!?]?$))\s+(?!(?:only|forget|skip|miss)\b)/i;
const declineZh = /^(?:请|这次|暂时|先|目前|也|我)*(?:不要|不需要|不用|无需|不做|跳过|而不是|而非|别)(?!忘|漏|跳过|只|人|的|名)/;
const contrast = /\s+(?:and|but) (?:do not|don['’]t|avoid|skip)\s+(?!(?:forget|skip|miss)\b)|(?:^|\s)without using\s+|而不是|而非|但不要/i;

function leadingLanguage(text) {
  const language = text.match(languageMention)?.[0];
  if (language && text.startsWith(language)) return languages[language.toLowerCase()];
}

function subjectName(text) {
  return text.trim().toLowerCase().replace(/^\/|[.!?]$/g, '')
    .replace(/\s+(?:for now|today|this time|please)$/, '').replace(/\s+/g, '-');
}

// "Not sure how to count" and "instead of a subscription key" are context.
// Split bare alternatives only for a known name or SDK language.
function alternative(clause, commands) {
  const match = /^no\s+|(?:^|\s)(?:not|without|except|instead of|rather than)\s+(?:(?:in|\w+ing)\s+)?/i.exec(clause);
  if (!match) return;
  const rest = clause.slice(match.index + match[0].length);
  if (leadingLanguage(rest) || commands.has(subjectName(rest))) return match;
}

function taskText(prompt, commands, denied = []) {
  const parts = [];
  // Punctuation inside the string being counted must not start a new task.
  const hasTextOperation = textOperation.test(prompt);
  if (hasTextOperation) prompt = prompt.replace(literal, s => s.replace(/[.!?,;。；，！？]/g, ' '));
  for (const part of prompt.split(/(?<=[.!?])\s+|[,;\n。；，！？]/u)) {
    let clause = hasTextOperation ? maskLiterals(part.trim()) : part.trim();
    if (completed.test(clause) && !clause.includes('是否')) continue;
    if (aside.test(clause) || (background.test(clause) && !conditional.test(clause))) continue;
    const boundary = decline.exec(clause) ?? declineZh.exec(clause) ?? contrast.exec(clause) ?? alternative(clause, commands);
    if (boundary) {
      const rest = clause.slice(boundary.index + boundary[0].length);
      const [negative, positive = ''] = rest.split(/\s+(?:but|and (?:just|instead)|[—–])\s+|而是|改用|改为|只需|只要|只写|只做/i, 2);
      const named = /^(?:(?:use|using|invoke|run)\s+(?:the )?|(?:使用|用|调用|运行)\s*)(\S+)/i.exec(negative.trim());
      denied.push(subjectName(named?.[1] ?? negative));
      clause = clause.slice(0, boundary.index);
      if (positive && !decline.test(positive) && !declineZh.test(positive)) clause += ' ' + positive;
    }
    if (clause.trim()) parts.push(clause.trim());
  }
  return parts.join(' ');
}

// A language mention cannot introduce a new candidate.
const languages = { python: 'py', typescript: 'ts', java: 'java', rust: 'rust', 'c#': 'dotnet', '.net': 'dotnet', csharp: 'dotnet', dotnet: 'dotnet' };
const variant = /^(.+)-(py|ts|java|dotnet|rust)$/;
const languageMention = /\b(?:python|typescript|javascript|java|rust|dotnet|csharp|kotlin|ruby|swift|go|golang|php|sql|html)\b|\bc(?:#|\+\+)|(?<!\w)\.net\b/gi;

function singleLanguage(mentions) {
  if (!mentions?.length) return;
  const language = languages[mentions[0].toLowerCase()];
  if (language && mentions.every(m => languages[m.toLowerCase()] === language)) return language;
}

// These API signatures distinguish variants only within their own SDK.
// A class shared by multiple languages or a naming convention alone is insufficient.
const sdkApis = [
  ['azure-storage-blob', 'java', /\b(?:BlobInputStream|BlobParallelUploadOptions)\b/],
  ['azure-storage-file-share', 'py', /\bShareFileClient\b/, /\b(?:upload_file|upload_range|download_file)\b/],
  ['azure-storage-file-share', 'py', /\bShareServiceClient\b/, /\baccount_url\b/],
  ['azure-storage-file-share', 'py', /\bget_share_client\b/, /\b(?:share|snapshot)\b/i],
  ['azure-storage-queue', 'py', /\bQueueServiceClient\b/, /\bget_queue_client\b/],
  ['azure-appconfiguration', 'py', /\bConfigurationSetting\b/, /\bkey_filter\b/, /\blabel_filter\b/],
  ['azure-identity', 'py', /\bInteractiveBrowserCredential\b/, /\btenant_id\b/, /\bclient_id\b/],
  ['azure-search-documents', 'py', /\bQueryType\.SEMANTIC\b/, /\bsemantic_configuration_name\b/],
  ['azure-search-documents', 'ts', /\bqueryType\b/, /\bsemanticSearchOptions\b/],
  ['azure-servicebus', 'py', /\bServiceBusSubQueue\b/, /\bdead[- ]letter\b/i],
  ['azure-ai-projects', 'py', /\bAsyncAgentEventHandler\b/, /\bawait\b/],
  ['m365-agents', 'dotnet', /\bDelegatingHandler\b/, /\b(?:MSAL|HttpClient)\b/],
];

function apiHint(text) {
  if (!/[a-z][A-Z]/.test(text) && !text.includes('_')) return;
  if (/\b(?:json|fields?|propert(?:y|ies)|payload|rename|migrate|migration|port)\b|字段|属性|迁移|移植/i.test(text)) return;
  let match;
  for (const [family, language, ...patterns] of sdkApis) {
    if (!patterns.every(p => p.test(text))) continue;
    if (match && (match.family !== family || match.language !== language)) return;
    match = { family, language };
  }
  return match;
}

function requestedLanguage(text) {
  const mentions = text.match(languageMention) ?? [];
  if (/\bazure(?:\.\w+)+\.aio\b|\b(?:asyncio|pytest|async context manager)\b/i.test(text)) mentions.push('python');
  // Neither an identifier style nor a generic word like "worker" is sufficient.
  if ((/\bcontext[ -]manager\b/i.test(text) && /\b[a-z]+_[a-z_]+\b/.test(text)) ||
      (/\.\w+_[a-z]+\b/.test(text) && /\b[a-z_]\w*\s*=\s*(?:True|False|None)\b/.test(text))) mentions.push('python');
  if (/\btry-with-resources\b/i.test(text) ||
      (/\bReactor\b/.test(text) && /\bMono\b/.test(text) && /\bFlux\b/.test(text))) mentions.push('java');
  const azureOnly = !mentions.length;
  if (/\bRequestFailedException\b/.test(text) || /\bAzure Functions?\b[^.\n]{0,48}\bisolated worker\b/i.test(text)) mentions.push('dotnet');
  if (/\bResourceNotFoundError\b/.test(text) && /\b(?:ResourceExistsError|HttpResponseError)\b/.test(text)) mentions.push('python');
  if (/\b(?:not|without|avoid|except|instead of|rather than)\b|不要|不用|而非|而不是/i.test(text)) return;
  if (!mentions.length) return apiHint(text);
  const language = singleLanguage(mentions);
  if (language) return { language, azureOnly };
}

// Require consecutive whole words, while allowing split compounds like Event Hub.
function productKeys(text, provider) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/);
  const keys = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== provider) continue;
    let key = provider;
    for (let j = i + 1; j < words.length && key.length < 64; j++) {
      key += words[j];
      keys.push(key);
    }
  }
  return keys;
}

function indexFamilies(docs) {
  const families = new Map();
  const declared = new Set(docs.map(d => d.family).filter(Boolean));
  for (const doc of docs) {
    if (!doc.family) continue;
    const [provider, , ...tail] = doc.family.split('-');
    if (provider === doc.family) continue;
    // Some SDKs insert one namespace after the provider. Only collapse it if
    // the shorter name is declared and both descriptions spell out that product.
    const short = [provider, ...tail].join('-');
    const keys = productKeys(doc.productText, provider);
    if (tail.length >= 2 && declared.has(short) && keys.includes(short.replaceAll('-', ''))) doc.alias = short;
    if (!families.has(provider)) families.set(provider, new Map());
    const names = families.get(provider);
    const key = doc.family.replaceAll('-', '');
    doc.confirmed = keys.includes(key);
    names.set(key, names.has(key) && names.get(key) !== doc.family ? null : doc.family);
  }
  return families;
}

function namedFamily(text, provider, names) {
  let match;
  for (const key of productKeys(text, provider)) {
    const family = names.has(key) ? names.get(key) : names.get(key.replace(/s$/, ''));
    if (family === undefined) continue;
    if (!family || (match && family !== match)) return;
    match = family;
  }
  return match;
}

function preferredSdk(winner, siblings, text, families) {
  const { family } = winner;
  const provider = family.split('-')[0];
  const names = families.get(provider);
  const named = names && namedFamily(text, provider, names);
  if (named && siblings.has(named)) return siblings.get(named);
  if (siblings.has(family)) return siblings.get(family);
  let match;
  for (const { doc, candidate } of siblings.values()) {
    const short = winner.alias === doc.family ? doc : doc.alias === family ? winner : null;
    if (!short?.confirmed) continue;
    if (match) return;
    match = { doc, candidate };
  }
  return match;
}

function productQuestion(text) {
  if (/\b(?:this|that|my|our|file|commit|branch|repository|deployment)\b/.test(text)) return false;
  return /^who (?:founded|(?:first |originally )(?:created|released)|released)\b/.test(text)
    || /^(?:how old is .+ (?:specification|project|company)|where (?:is|was) .+ headquartered)\b/.test(text)
    || /^(?:when|what year) (?:was|did) .+ (?:founded|first (?:released|announced)|go public)\b/.test(text)
    || /^is .+ (?:registered trademark|publicly traded|listed on a stock exchange)\b/.test(text)
    || /哪一年上市|是上市公司|是注册商标|是谁创立|总部在哪/.test(text);
}

const poetryRequest = /^(?:please )?(?:write|compose|draft) (?:a |an )?(?:poem|haiku|limerick|sonnet) (?:about|on)\b|写一首.*诗/i;

// A file mentioned in a preparation step need not be the requested output.
// Resolve product names only in an explicit output position.
const formats = {
  pdf: /\bpdf\b/i,
  pptx: /\b(?:pptx|powerpoint)\b/i,
  xlsx: /\b(?:xlsx|excel (?:workbooks?|spreadsheets?|worksheets?|sheets?|files?|documents?|format)|excel(?= (?:and|or) ))\b|excel\s*(?:工作簿|电子表格)/i,
  docx: /\b(?:docx|word (?:documents?|docs?|files?|report|format|template)|word(?= (?:and|or) ))\b|word\s*文档/i,
};
const produces = {
  pdf: /\bpdfs?\b/i,
  pptx: /\b(?:pptx|powerpoint|slides?|decks?|presentations?)\b|幻灯片|演示文稿/i,
  xlsx: /\b(?:xlsx|excel|workbooks?|spreadsheets?)\b|工作簿|电子表格/i,
  docx: /\b(?:docx|word|documents?)\b|文档/i,
};

function outputTask(output, source, explicit) {
  // In "a script to generate a spreadsheet", the script is the output.
  const head = output.split(/\.\s|[;；。!?！？\n]|\b(?:using|based on|from|then|about|of|to|and (?:attach|upload|share|send))\b/i, 1)[0];
  if (/\b(?:script|parser|plugin|add-in|macro|sdk|api|library|converter)\b/.test(head)) {
    return explicit ? { kind: 'final task', target: new Set(tokenize(head)) } : undefined;
  }
  const types = Object.keys(formats).filter(type => formats[type].test(head));
  if (types.length > 1 && /\b(?:and|or)\b|以及|和|与|或/.test(head)) return { kind: 'multiple deliverables' };
  if (types.length === 1) return { kind: 'deliverable', format: types[0], sourceText: source };
  if (explicit) return { kind: 'final task', target: new Set(tokenize(head)) };
}

const namedFile = /^[\p{L}\p{N}_/-]+\.(?:docx|xlsx|pptx|pdf)(?:\.?$| and (?:place|upload|send|share) )/u;

// Match the assignment, not a capability described in a brief. An introductory
// comma alone is unsafe ("if approved, create ...").
function assignment(sentence, followUp) {
  const saved = /^(?:(?:please )?save (?:it |the (?:report|file|document) )?as |the output file is saved as |(?:请)?(?:输出文件)?保存为\s*)(.+)/.exec(sentence);
  if (saved && namedFile.test(saved[1])) return saved[1];
  const chinese = /^(?:请)?(?:生成|制作|撰写|提交|交付|输出)\s*(?:一份)?\s*((?:excel\s*(?:工作簿|电子表格)|word\s*文档|powerpoint\s*(?:幻灯片|演示文稿)|pdf|pptx|xlsx|docx)(?:文件)?)\s*$/.exec(sentence);
  if (chinese) return chinese[1];
  if (/\b(?:not|never|unless|if)\b/.test(sentence)) return;
  if (followUp) sentence = sentence.replace(/^(?:next|alongside [^,]{1,80}|once you have [^,]{1,80}),\s+/, '');
  const request = sentence.replace(/^(?:[-*•]|\d+[.)])\s*/, '')
    .replace(/^(?:first|second|then|finally|accordingly|in addition|in this role|(?:using|based on|since|because of) [^,]{1,160}),\s+/, '')
    .replace(/^use the (?:attached|provided) [^,]{1,100}? to /, '')
    .replace(/^(?:your (?:task|goal) is to|you (?:need|are required) to|you(?: have|['’]ve) been (?:asked|tasked) to|your \w+ has (?:asked you to|requested that you)) /, '');
  const clause = /^(?:also )?(?:please )?(?:create|deliver|produce|generate|return|prepare|submit|provide|draft|build|design|develop|present|summarize|output) (.+)/.exec(request)
    ?? /^you (?:have been|are) tasked (?:with )?creating (.+)/.exec(request)
    ?? /^(?:the|your) (?:output|deliverable|final product|presentation) (?:must|should) be (.+)/.exec(request);
  if (!clause && followUp) return /^(?:please )?write (.+)/.exec(request)?.[1];
  return clause?.[1];
}

function assignedOutput(output) {
  if (namedFile.test(output)) return output;
  if (/\b(?:instructions?|tutorial|formula|macro|script|module|plugin|parser|generator|extension|viewer)\b/.test(output)) return;
  const modifiers = /^(?:both )?(?:an? |the |two )?(?:(?:new|single|short|editable|shareable|separate|structured|written|modern|clean|[\w-]+-ready|easy-to-\w+|[\w–-]+[ -](?:page|slide)),? ){0,3}(?:microsoft )?/;
  const product = /^(?:excel|word|powerpoint(?=$|[,.()]| (?:slides?|presentations?|decks?|file|format|and|or)\b|\s*(?:幻灯片|演示文稿))|pdf|docx|xlsx|pptx)\b/;
  const direct = output.replace(modifiers, '');
  if (product.test(direct)) return direct;
  // A format introduced by "in" or "as" can follow a long subject, but
  // must describe the output itself, not a tool discussed in that subject.
  for (const marker of output.matchAll(/\b(?:as|in) /g)) {
    const target = output.slice(marker.index + marker[0].length).replace(modifiers, '');
    if (!product.test(target)) continue;
    const subject = output.slice(0, marker.index);
    if (/\b(?:comparing|about|using|from|to|code|add-in|asking)\b/.test(subject)) return;
    if (/\b(?:of|on|for)\b/.test(subject) && !subject.endsWith('(') && !/\bfor (?:the|your) \w+ $/.test(subject)) return;
    return target.replace(/^(word|excel)(?=$|[,.()]| (?:that|based on|by|showing|with|for)\b)/, '$1 format');
  }
}

function primaryTask(text) {
  const primary = /(?:^|[.;。；!?\n]\s*)(?:(?:the|my|our) )?(?:main|primary|final|only) (?:deliverable|output|artifact|result)(?: is | should be | must be |:\s*)(.+)/.exec(text)
    ?? /(?:^|[。；，\n]\s*)(?:主要|最终|只需)(?:交付|输出)(?:物|文件)?[是为：:]?\s*(.+)/u.exec(text);
  if (primary) {
    const output = outputTask(primary[1], text.slice(0, primary.index), true);
    // A textual result described mid-brief can belong to a system being evaluated.
    if (output.kind !== 'final task' || primary.index === 0 || !/[.!?。！？]\s*\S/.test(primary[1])) return output;
  }
  const destination = /^(?:please )?(?:recreate|redraw|rebuild|reproduce) (.+?) (?:as|in) (.+)/.exec(text)
    ?? /^(?:please )?(?:place|transfer|organize|put) (.+? from .+?) into (.+)/.exec(text);
  if (destination) return outputTask(destination[2], destination[1], false);
  const step = /^(?:please )?(?:first,? )?(?:read|review|inspect|extract|analy[sz]e|parse|summarize|collect|check)\b.+\b(?:then|finally|and),? (?:create|deliver|generate|return|produce|build|prepare|draft|write|export|save) (.+)/s.exec(text)
    ?? /^(?:请)?(?:首先|先)(?:阅读|读取|检查|分析|提取|查看|整理).+(?:然后|最后|再)(?:生成|交付|输出|创建|制作|写出|导出)(.+)/su.exec(text);
  if (step) {
    const ordered = /\b(?:then|finally)\b|然后|最后|再/.test(text);
    return outputTask(step[1], text.slice(0, -step[1].length), ordered);
  }
  if (/^(?:请)?同时(?:交付|生成|输出)/.test(text)) return outputTask(text, '', false);
  if (!/\b(?:excel|word|powerpoint|pdf|docx|xlsx|pptx)\b/.test(text)) return;
  // Hide sentence breaks inside examples without changing source offsets.
  const brief = text.replace(literal, s => namedFile.test(s.slice(1, -1))
    ? '__' + s.slice(1, -1) : ' '.repeat(s.length));
  const conversion = /(?:^|[.!?;\n]\s*)(?:please )?(?:ensure [^.;\n]{1,80} (?:is|are) converted|convert [^.;\n]{1,80}) to ([\w -]{1,48}) as the final (?:deliverable|output)\b/.exec(brief);
  if (conversion) return outputTask(conversion[1], text.slice(0, conversion.index), true);
  let result;
  for (const match of brief.matchAll(/(?:^|[.!?。；;\n])\s*([^;\n。；!?]+?)(?=\.\s|[\n;。；!?]|$)/g)) {
    // A follow-up can disqualify a single choice. It cannot independently
    // promote a conditional step to the main assignment.
    const clause = assignment(match[1], result);
    if (!clause) continue;
    const target = assignedOutput(clause);
    if (!target) continue;
    const output = outputTask(result ? target.replace(/^(excel|word) version\b/, '$1 format') : target,
      text.slice(0, match.index + match[0].length - clause.length), false);
    if (!output) continue;
    if (output.kind === 'multiple deliverables') return output;
    if (result && result.format !== output.format) return { kind: 'multiple deliverables' };
    result = output;
  }
  return result;
}

const formatPair = /\b([a-z0-9]+)(?: files?)?(?: to | into |-to-)([a-z0-9]+)\b/g;

function inputFormats(source) {
  const inputs = new Set(keywords(source));
  if (inputs.has('markdown')) inputs.add('md');
  for (const [type, pattern] of Object.entries(formats)) if (pattern.test(source)) inputs.add(type);
  return inputs;
}

function supportsOutput(doc, focus) {
  const { format } = focus;
  if (!doc.tf.has(format)) return false;
  for (const [, from, to] of doc.scope.toLowerCase().matchAll(formatPair)) {
    if (to !== format) continue;
    // Only converters need input terms. Tokenize the chosen prefix once,
    // even when a long brief repeats the same assignment in every section.
    focus.inputs ??= inputFormats(focus.sourceText);
    if (focus.inputs.has(from)) return true;
  }
  if (doc.name.includes('-to-')) return false;
  // Reading a format or exporting it to a different format is insufficient.
  const scope = doc.scope.replace(/\.(?=(?:docx|pdf|xlsx|pptx)\b)/gi, '');
  for (const [phrase] of scope.matchAll(/(?:\b(?:creat|generat|produc|writ|export|build|author)\w*|创建|生成|输出|制作|导出)[^.;:。；]{0,60}/gi)) {
    if (produces[format].test(phrase.split(/\b(?:from|using|based on)\b/i, 1)[0])) return true;
  }
  return false;
}

// Parse direction before tokenization drops "to" and "from". Keep both
// operands in the scoring query so exclusions on the input still apply.
function conversionTask(text) {
  const request = text.replace(/^(?:please |how (?:do|can) i )/, '').replace(/[.!?。！？]$/, '');
  const from = /^(?:generate|create|produce|extract) (speech|audio|text) from (speech|audio|text)$/.exec(request);
  const parts = from ? [request, from[2], from[1]]
    : /^(?:turn|convert|transform) ([^;]+?) (?:into|to) ([^;]+)$/.exec(request)
    ?? /^(?:i have|use|using) ([^;]+?) as (?:source(?: material)?|input|reference|background)(?:[,;]| and) (?:create|deliver|draft|build|make|produce|generate) ([^;]+)$/.exec(request)
    ?? /^(?:请)?(?:把|将|用)(.+?)(?:转(?:换)?[成为]|(?:当作|作为)(?:素材|输入|参考|背景)[，,]?(?:做|制作|生成|交付))(.+)$/u.exec(request)
    ?? /^(speech|audio|text)[ -]to[ -](speech|audio|text)$/.exec(request);
  if (!parts || /\band\b/.test(parts[1]) || /\band\b/.test(parts[2])) return;
  const source = parts[1].trim().replace(/^(?:the|this) /, '');
  const target = parts[2].trim().replace(/^(?:the|this) /, '');
  const audio = /^(?:speech|audio|语音|音频)$/;
  const writing = /^(?:text|文字|文本)$/;
  if (audio.test(source) && writing.test(target)) {
    return { kind: 'transcription', support: /\b(?:transcrib|transcription|(?:speech|audio)[ -]to[ -]text|stt\b)|转写|语音识别|语音转文字/i };
  }
  if (writing.test(source) && audio.test(target)) {
    return { kind: 'speech synthesis', support: /\b(?:text[ -]to[ -](?:speech|audio)|speech (?:synthesis|generation)|tts\b|voiceover)|语音合成|文字转语音|朗读/i };
  }
  return outputTask(target, source, false)
    ?? { kind: 'conversion', source: new Set(keywords(source)), target: new Set(tokenize(target)) };
}

// A product can be the subject of a different task. Keep compound requests intact.
function taskFocus(text) {
  const primary = primaryTask(text);
  if (primary) return primary;
  if (/^(?:please )?(?:convert|turn|transform)\b/.test(text)) {
    text = text.replace(/,? (?:(?:and )?then (?:upload|share|send|email)|and (?:adjust|preserve|keep) (?:the )?(?:page |original )?(?:layout|formatting))\b.*$/, '');
  }
  if (/[；。!?！？]\s*\S|\.\s+\S|\bthen\b|然后|并且|不要|无需|不需要/i.test(text)) return;
  const conversion = conversionTask(text);
  if (conversion) return conversion;
  if (/;|\band\b/.test(text)) return;
  if (/^(?:please\s+)?(?:translate|locali[sz]e)\b.*\b(?:to|into|from)\b|(?<!编)译[成为]/i.test(text) && !text.match(languageMention)) {
    if (/\b(?:email|invitation|announcement|newsletter|letter|speech|article)s?\b|邮件|邀请函|公告|新闻|演讲稿|文章/i.test(text)) {
      return { kind: 'translation', support: /\btranslat|\blocali[sz]\w* (?:marketing|copy|content|text|emails?)|翻译|译成|译为/i };
    }
    return { kind: 'translation', support: /\b(?:translat|locali[sz]|i18n)|翻译|译成|译为|本地化/i };
  }
  if (productQuestion(text)) {
    return { kind: 'product facts', support: /\b(?:history|trademarks?|headquarters|founding|stocks?|market research|company research|corporate research)\b|历史|商标|公司研究|股票|总部/i };
  }
  if (poetryRequest.test(text)) {
    return { kind: 'poetry', support: /\b(?:poems?|poetry|haiku|limericks?|sonnets?|creative writing)\b|诗歌|写诗|创意写作/i };
  }
  if (/^(?:what|who|how|is|does|explain)\b.*\b(?:pronounc\w*|pronunciation|plural of|stands? for|coined the term)\b|^what do the initials\b|怎么读|如何发音|是什么的缩写|的复数是什么|字母代表什么/i.test(text)) {
    return { kind: 'terminology', support: /\b(?:pronounc|pronunciation|dictionar|glossar|terminolog|acronym|abbreviation)|词典|术语|发音|缩写/i };
  }
  const asset = /^(?:please\s+)?(?:edit|resize|redesign|align|update|fix|move|change)\s+(.*?)\b(?:logo|icon)s?\b(.*)/i.exec(text)
    ?? /^(?:调整|修改|移动|更新)(.*?)(?:图标|徽标)(.*)/u.exec(text);
  // In "edit a component to add a logo", the component is the edit target.
  if (asset && !/\bto\s+\w+|以便|来添加/.test(asset[1])) {
    return { kind: 'visual asset', support: /\b(?:logos?|icons?|designer|graphics?|images?|brand|visual|css|ui design)\b|图标|徽标|设计|图片/i,
      source: new Set(tokenize(asset[1])), target: new Set(tokenize(asset[2])) };
  }
  const replace = /^(?:(?:in|for)\s+.+?\s+)?(?:please\s+)?replace\s+(.+?)\s+with\s+(.+)/i.exec(text);
  if (replace && !/\b(?:in|inside|within|on)\b/i.test(replace[1])) {
    return { kind: 'replacement', support: /\b(?:replac|migrat|swap|convert|refactor)|替换|迁移/i,
      source: new Set(tokenize(replace[1])), target: new Set(tokenize(replace[2])) };
  }
}

function missesTask(focus, doc) {
  if (focus.kind === 'multiple deliverables') return true;
  if (focus.kind === 'deliverable') return !supportsOutput(doc, focus);
  if (focus.kind === 'final task') return !intersectionSize(focus.target, doc.title) && intersectionSize(focus.target, doc.tf) < 2;
  if (focus.kind === 'conversion') {
    // Check the positive description too. Some tools support both directions.
    let reversed = false;
    for (const [, from, to] of doc.scope.toLowerCase().matchAll(formatPair)) {
      if (focus.source.has(from) && focus.target.has(stem(to))) return false;
      if (focus.source.has(to) && focus.target.has(stem(from))) reversed = true;
    }
    if (reversed) return true;
    // A sibling such as csv-to-xml also consumes CSV. It cannot produce CSV.
    const pair = /(?:^|-)([a-z0-9]+)-to-([a-z0-9]+)$/.exec(doc.name);
    if (pair && (focus.target.has(stem(pair[1])) ||
        (focus.source.has(pair[1]) && !intersectionSize(focus.target, doc.tf)))) return true;
    return doc.name.split('-').every(word => focus.source.has(word) || focus.source.has(word + 's')) &&
      !intersectionSize(focus.target, doc.tf);
  }
  // A standalone conversion does not request code for an API integration.
  if ((focus.kind === 'transcription' || focus.kind === 'speech synthesis') &&
      /\bwhen (?:writing|generating) code\b/i.test(doc.scope)) return true;
  if (focus.support.test(doc.scope)) return false;
  if (!focus.source) return true;
  const terms = focus.kind === 'replacement' ? doc.title : doc.tf;
  return intersectionSize(focus.source, terms) > 0 && !intersectionSize(focus.target, doc.tf);
}

// A database name, example or dependency can occur in several specialists' descriptions.
// Require both a narrow title and a corresponding capability in the positive text.
function databaseScope(name, positive) {
  const parts = name.split('-');
  // Search SDKs also expose document writes and index management.
  if (parts.includes('search') && /\b(?:full[- ]text|vector search)\b/i.test(positive) && !/\bsdk\b/i.test(positive)) return 'search';
  if (parts.includes('schema') && /\bschema design\b/i.test(positive)) return 'schema';
  if (parts.some(p => /^(?:query|querying|queries)$/.test(p)) && /\bread-only\b.{0,40}\bquer(?:y|ies)\b/i.test(positive)) return 'read';
}

function databaseMismatch(doc, text) {
  const scope = doc.databaseScope;
  const search = /\b(?:full[- ]text|vector index|autocomplete|embeddings?|fuzzy matching|semantic similarity|rag|(?:vector|hybrid|semantic|atlas) search)\b|\$(?:vectorSearch|search)\b|全文检索|向量搜索/i.test(text);
  const schema = /\b(?:schemas?|data model|relationships?|modeling|modelling|one-to-many|many-to-many)\b|数据建模|表结构/i.test(text);
  if (scope === 'search' && (search || /\bsearch\b/i.test(text))) return;
  // "And" may join the subjects of a poem rather than introduce a search request.
  if (scope === 'search' && poetryRequest.test(text)) return 'poetry';
  if (scope === 'schema') {
    if (!schema && /\bembed\b.{0,25}\b(?:pdf|word document|video)\b/i.test(text)) return 'media embedding';
    const target = /\b(?:in|using|for) (postgres(?:ql)?|mysql|sqlite)\b/i.exec(text);
    if (target && /\bembed (?:vs\.?|or) reference\b/i.test(doc.scope)
        && !doc.scope.toLowerCase().includes(target[1].toLowerCase()) && !/\bmigrat|\bconvert/i.test(text)) return 'another database';
    if (schema) return;
  }
  if (scope === 'read' && /\$(?:out|merge)\b/.test(text)) return 'data modification';
  if (scope === 'read' && search) return 'text search';
  const createIndex = /\b(?:create|add|build)\b.{0,36}\bindex(?:es)?\b|\bindex(?:es)?\b.{0,32}\bcreate\b|创建索引/i.test(text);
  if (createIndex && (scope !== 'search' || /\b(?:queries|query|find|sort)\b/i.test(text))) return 'index creation';
  // A read can mention an update date, but "find and update" also requests a write.
  if (/\b(?:updateOne|updateMany|replaceOne|insertOne|insertMany|deleteOne|deleteMany)\b|批量插入|更新文档/i.test(text)
      || /\b(?:find|filter) (?:and|then) (?:insert|update|delete|replace)\b/i.test(text)) return 'data modification';
  if (scope === 'read' && /\b(?:find|filter|aggregate|aggregation pipeline|select|read-only|search for .{1,64} where)\b|查询/i.test(text)) return;
  if (/\b(?:insert|update|delete|replace)\b.{0,48}\b(?:documents?|rows?|records?)\b/i.test(text)) return 'data modification';
  if (scope === 'read' && /\bcount\b|统计/i.test(text)) return;
  if (/\b(?:connections?|connect(?:ing)? (?:.{1,36} )?to|replica sets?|sharded clusters?|stream process(?:or|ing)|backups?|disk space)\b|数据库连接|备份/i.test(text)
      || /\b(?:install|set up|configure|provision)\b.{0,64}\b(?:mcp server|cluster)\b/i.test(text)) return 'database administration';
  if (scope === 'read' && /\bsearch\b/i.test(text) && !/\b(?:query|queries)\b/i.test(text)) return 'text search';
  if (scope !== 'schema' && schema && !/\b(?:query|queries)\b/i.test(text)) return 'schema design';
  if (scope === 'search' && /\b(?:convert|translate)\b.{0,32}\bsql\b/i.test(text)) return 'SQL translation';
}

// Match a paraphrase only when the description names the corresponding capability.
function databasePhrase(doc, text) {
  if (text.match(languageMention) || /\b(?:relational|tables?|instead of|without|not|avoid|except)\b|不要|无需/i.test(text)) return;
  // A named tool or environment may change which database should handle this task.
  if (/\b(?:in|using|with|via|on|for) [A-Z][\w-]+/.test(text)) return;
  if (doc.databaseScope === 'schema') {
    if (/\bembed\b.{0,70}\bdocument\b.{0,40}\b(?:separate collection|reference)\b/i.test(text)
        && /\bembed (?:vs\.?|or) reference\b/i.test(doc.scope)) return 'embed vs reference';
    if (/\bmodel\b.{0,30}\b(?:one|many)-to-many relationship\b/i.test(text)
        && /\b(?:one|many)-to-many\b/i.test(doc.scope)) return 'relationship modeling';
    if (!/\bcollection\b/i.test(text)) return;
    if (/\barray\b.{0,35}\b(?:growing|unbounded)\b/i.test(text) && /\b(?:slow\w*|documents?)\b/i.test(text)
        && /\bunbounded arrays?\b/i.test(doc.scope)) return 'unbounded array';
    if (/\btoo many indexes\b/i.test(text) && /\bwrites?\b/i.test(text) && /\bunnecessary indexes\b/i.test(doc.scope)) return 'unnecessary indexes';
  }
  if (doc.databaseScope === 'read' && /\bjoin\b.{0,60}\bcollection (?:with|to) .{0,60}\bcollection (?:by|on|based on)\b/i.test(text)
      && !/\b(?:in[- ]memory|delete|write|save|persist|export|store|update|replace|insert|merge)\b/i.test(text)
      && /\baggregation pipelines?\b/i.test(doc.scope)) return 'collection join';
  if (doc.databaseScope === 'search' && /\bkeyword\b/i.test(text) && /\bsemantic\b/i.test(text)
      && /\breciprocal rank fusion\b/i.test(text) && /\bhybrid search\b/i.test(doc.scope)) return 'hybrid search';
}

// Reviewing work for mistakes is distinct from reporting a correction to prior work.
function correctionContext(text) {
  return /\b(?:corrected|corrections?|your mistake|you (?:missed|forgot|broke)|i fixed your)\b/i.test(text)
    || /\b(?:report|send|submit|file)\b[^.!?\n]{0,100}\b(?:feedback|autofixer|mistake|issue)\b/i.test(text)
    || /纠正|你(?:写|用|弄)错|(?:提交|报告|发送).{0,12}反馈|(?:给|向).{1,18}反馈/u.test(text);
}

function bigrams(tokens) {
  return tokens.slice(1).map((term, i) => `${tokens[i]} ${term}`);
}

function intersectionSize(a, b) {
  let count = 0;
  for (const term of a) if (b.has(term)) count++;
  return count;
}

// Each skill contributes at most one posting per term, in catalog order.
function termIndex(termSets) {
  const index = new Map();
  termSets.forEach((terms, i) => {
    for (const term of terms) {
      if (!index.has(term)) index.set(term, []);
      index.get(term).push(i);
    }
  });
  return index;
}

export function descriptionOverlaps(catalog) {
  const sets = catalog.map(s => new Set(tokenize(splitTriggerText(s.description).positive)));
  const index = termIndex(sets);
  const counts = new Uint32Array(sets.length);
  const overlaps = [];
  for (let i = 0; i < sets.length; i++) {
    counts.fill(0);
    for (const term of sets[i]) {
      for (const j of index.get(term)) if (j > i) counts[j]++;
    }
    for (let j = i + 1; j < sets.length; j++) {
      const shared = counts[j];
      if (!shared) continue;
      const similarity = shared / (sets[i].size + sets[j].size - shared);
      if (similarity > 0.45) overlaps.push({ skills: [catalog[i].name, catalog[j].name], similarity });
    }
  }
  return overlaps;
}

// A single stem can identify a verb instead of a product ("strip" vs
// "Stripe"). Require a capitalized name inside the positive description.
function incidentalName(doc, words, task) {
  const { name, scope } = doc;
  if (!/^[a-z]+$/.test(name)) return false;
  const proper = name[0].toUpperCase() + name.slice(1);
  if (!scope.includes(' ' + proper, name.length + 1)) return false;
  if (!words.includes(name)) return !words.includes(name + 's');
  if (words.indexOf(name) !== words.lastIndexOf(name) ||
      new RegExp('\\b(?:use|using|via|with|in|on) ' + name + '\\b', 'i').test(task)) return false;
  // Look for usage as a platform or language before treating a verb as incidental.
  if (!new RegExp('\\b(?:(?:on|in|to|with|via|using) ' + proper + '|' + proper + '(?:\\.com| code| API| SDK))\\b').test(scope)) return false;
  return new RegExp('\\b' + name + ' (?:it|this|that|these|those|them|through|wrong|cold|a|an|the)\\b', 'i').test(task);
}

// Check the original words after ranking. Removing them from the index would
// change scores, erase exclusions and potentially promote an unrelated rival.
const grammar = new Set('had has have them him her his their ours yours theirs there'.split(' '));
const conversational = new Set(('how much many long why who what where which will did know went wrong ' +
  'don doesn didn won hasn haven isn aren wasn weren couldn wouldn shouldn t s m ve re ll d').split(' '));
const cloudProviders = [/\b(?:azure|aks)\b/i, /\b(?:aws|amazon web services|ec2)\b/i, /\b(?:google cloud|gcp|gke)\b/i];
const pricingTerms = new Set(tokenize('cost price spending spend estimate rate card retail compare plan next per day month year total'));
const cardTerms = new Set(tokenize('card payment process'));
const quantities = new Set(tokenize('add more less fewer too each extra total decide decision'));

// Scope the check to a named merchant-transfer skill. A support guide can
// legitimately answer the same questions about fees and failed transfers.
function merchantProvider(name, positive) {
  const provider = /^([a-z0-9]+)-(?:pay|send|transfer)$/.exec(name)?.[1];
  if (provider && /\b(?:send|transfer) (?:funds|money)\b/i.test(positive) &&
      new RegExp('\\b' + provider + ' (?:business|merchant)\\b', 'i').test(positive)) {
    return new RegExp('\\b' + provider + '\\b', 'i');
  }
}

function merchantPayment(provider, task) {
  const handle = /\b(?:profile handle|network id)\b/i.test(task);
  if (!handle && !provider.test(task)) return false;
  const recipient = /\b(?:business|merchant|vendor|supplier|recipient|payee)\b/i.test(task) ||
    /\b(?:pay|paying|to|verify|find|look up|resolve)\s+@[a-z0-9][\w-]*/i.test(task);
  if (!recipient && !handle) return false;
  if (/\b(?:what is|how much|why|fees?|costs?|charges?|limits?|status|pending|fail(?:ed)?|declined?|refunds?|received?)\b/i.test(task)) return false;
  if (/\b(?:pay|paying)\b/i.test(task)) return true;
  if (/\b(?:find|verify|look up|resolve)\b/i.test(task)) return recipient || provider.test(task);
  if (/\btransfer\b/i.test(task) && /\b(?:review|preview|resume|approve|dry[- ]run)\b/i.test(task)) return true;
  return /\b(?:transfer(?:ring)?|send(?:ing)?)\b/i.test(task) &&
    (/\b(?:money|funds|payment|profile handle)\b/i.test(task) || /\p{Sc}\s*\d|\d\s*(?:[A-Z]{3}|dollars?)\b/u.test(task));
}

function weakWording(doc, words, tokens, query, task) {
  if (doc.merchant && !merchantPayment(doc.merchant, task)) return 'merchant payment';
  if (doc.cardCompliance && words.every((w, i) =>
    !doc.tf.has(tokens[i]) || conversational.has(w) || cardTerms.has(tokens[i]))) return 'payment compliance';
  if (doc.pricingProvider && !doc.pricingProvider.test(task)) {
    if (cloudProviders.some(p => p.test(task))) return 'cloud pricing';
    const infrastructure = /\b(?:cloud|vms?|virtual machines?|instances?|compute|servers?|storage|workloads?|containers?|kubernetes)\b/i;
    if (!infrastructure.test(task) && words.every((w, i) =>
      !doc.tf.has(tokens[i]) || conversational.has(w) || pricingTerms.has(tokens[i]))) return 'cloud pricing';
  }
  if (!intersectionSize(doc.title, query)) {
    if (words.every((w, i) => !doc.tf.has(tokens[i]) || conversational.has(w))) return 'generic wording';
    if (/\bhow (?:many|much)\b/i.test(task) && words.every((w, i) =>
      !doc.tf.has(tokens[i]) || conversational.has(w) || grammar.has(w) || quantities.has(tokens[i]))) return 'quantity only';
  } else if (words.some((w, i) => grammar.has(w) && doc.title.has(tokens[i])) &&
      !keywords(doc.name).some(w => words.includes(w))) {
    const support = new Set();
    for (let i = 0; i < words.length; i++) {
      if (!doc.tf.has(tokens[i]) || grammar.has(words[i])) continue;
      if (doc.title.has(tokens[i])) return;
      support.add(tokens[i]);
    }
    if (support.size < 2) return 'stem collision';
  }
}

const weakReasons = {
  'quantity only': 'Only question and quantity words matched, with no skill name or subject.',
  'merchant payment': 'A merchant payment needs a compatible provider or recipient ID and a payment or recipient lookup task.',
  'payment compliance': 'Payment card terms alone do not establish a security or compliance task.',
  'stem collision': 'A grammatical word matched the skill name only after stemming.',
  'generic wording': 'Only conversational words or contraction fragments matched.',
  'cloud pricing': 'Cloud pricing needs the specified provider or a compatible workload without a conflicting provider.',
};

function indexSkill({ name, description }) {
  const { positive, exclusions } = splitTriggerText(description);
  const sdk = variant.exec(name);
  const clouds = /(?:^|-)(?:costs?|price|pricing|billing)(?:-|$)/.test(name) ? cloudProviders.filter(p => p.test(positive)) : [];
  const title = tokenize(name);
  const terms = tokenize(positive);
  const tf = new Map();
  for (const term of [...title, ...terms]) tf.set(term, (tf.get(term) ?? 0) + 1);
  return {
    name, scope: name + ' ' + positive, language: sdk?.[2], family: sdk?.[1],
    merchant: merchantProvider(name, positive),
    cardCompliance: /\bpci dss\b/i.test(positive) && /(?:^|-)compliance(?:-|$)/.test(name),
    pricingProvider: clouds.length === 1 ? clouds[0] : undefined,
    databaseScope: databaseScope(name, positive),
    requiresCorrection: /\b(?:when|after) (?:the )?user corrects\b/i.test(positive) &&
      exclusions.some(e => /\binitial implementation\b/i.test(e)),
    declaredLanguage: sdk && singleLanguage(positive.match(languageMention)),
    productText: sdk && positive,
    tf, title: new Set(title), length: title.length + terms.length,
    phrases: new Set([...bigrams(title), ...bigrams(terms)]),
    exclusions: exclusions.map(text => ({ text, terms: new Set(tokenize(text)) })).filter(e => e.terms.size),
  };
}

function byScore(a, b) {
  return b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

// Rank is still deterministic for diagnostics. A name sort cannot resolve intent.
export function closeScores(first, second) {
  return first - second <= first * 0.05;
}

export function createLocalRouter(catalog, { threshold, explain = false } = {}) {
  const docs = catalog.map(indexSkill);
  const commands = new Map(docs.map((doc, i) => [doc.name, i]));
  const families = indexFamilies(docs);
  const index = termIndex(docs.map(doc => doc.tf.keys()));
  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length || 1;
  const idf = n => Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
  // Scale bonuses and the cutoff by the IDF of a term unique to one skill.
  const unit = docs.length ? idf(1) : 1;
  const cutoff = threshold ?? 1.5 * unit;
  const phraseWeight = 1.25;
  if (!Number.isFinite(cutoff) || cutoff < 0) throw new Error('--threshold must be a non-negative number.');
  const k1 = 1.2;
  const b = 0.75;
  for (const doc of docs) {
    const norm = k1 * (1 - b + b * doc.length / avgLength);
    for (const [term, count] of doc.tf) {
      doc.tf.set(term, idf(index.get(term).length) * count * (k1 + 1) / (count + norm));
    }
  }

  function route(prompt) {
    const denied = [];
    const task = taskText(prompt, commands, denied);
    const words = keywords(task);
    const tokens = words.map(stem);
    const query = new Set(tokens);
    const phrases = new Set(bigrams(tokens));
    const candidates = explain ? [] : null;
    // A literal skill command can name a stopword without making it a keyword in ordinary prose.
    const command = prompt.trim().toLowerCase();
    const direct = command.startsWith('/') ? command.slice(1).split(/\s/, 1)[0]
      : /^(?:use|run|invoke)\s+([a-z0-9-]+)[.!?]?$/.exec(command)?.[1];
    // After a refusal, only a complete, unambiguous command can name the new target.
    const switched = denied.length && /^(?:(?:use|run|invoke)\s+|改用\s*|\/)([a-z0-9-]+)[.!?]?$/.exec(task.toLowerCase())?.[1];
    const invoked = direct ?? (commands.has(switched) ? switched : undefined);
    const target = commands.get(invoked);
    // A known command identifies the only candidate. Its name is not part of the task to veto.
    const exclusionQuery = target === undefined ? query : new Set(command.startsWith('/')
      ? tokenize(taskText(prompt.trim().slice(invoked.length + 1), commands)) : []);
    const hint = !invoked && requestedLanguage(task);
    const language = hint?.language;
    const siblings = language ? new Map() : null;
    const belowCutoff = language ? new Set() : null;
    const focus = !invoked && taskFocus(denied.length ? task.toLowerCase().replace(/^(?:just|only)\s+/, '') : command);
    const outputFormat = focus?.format && !query.has(focus.format) ? focus.format : undefined;
    // Keep the user's words and phrases intact for explanations. The extra
    // format term participates in ordinary scoring and exclusion checks.
    if (outputFormat) query.add(outputFormat);
    const scores = new Float64Array(docs.length);
    const matches = new Uint32Array(docs.length);
    if (target !== undefined) scores[target] = 2 * unit;
    for (const term of query) {
      for (const i of index.get(term) ?? []) {
        scores[i] += docs[i].tf.get(term);
        matches[i]++;
      }
    }
    let best, winner, runner, blocked, fallback;
    const end = target === undefined ? docs.length : target + 1;
    for (let i = target ?? 0; i < end; i++) {
      let score = scores[i];
      if (!score) continue;
      const doc = docs[i];
      const hits = matches[i];
      const invocationBonus = doc.name === invoked ? 2 * unit : 0;
      const termScore = score - invocationBonus;
      const phraseUnits = phraseWeight * intersectionSize(phrases, doc.phrases);
      const nameHits = intersectionSize(doc.title, query);
      const nameUnits = nameHits && nameHits === doc.title.size ? 2 : 0;
      score += unit * (phraseUnits + nameUnits);
      // An unsupported task cannot be rescued by the name or phrase bonuses.
      const incidental = focus && missesTask(focus, doc) ? focus.kind :
        !invoked && doc.databaseScope && databaseMismatch(doc, task);
      const coverage = incidental ? 0 : nameHits || invocationBonus ? 1 : Math.min(1, 2 * hits / query.size);
      score *= coverage;
      // A complete exclusion vetoes even an exact name match. Partial matches cost less.
      let overlap = 0, exclusion = null;
      for (const { terms, text } of doc.exclusions) {
        const fraction = intersectionSize(terms, exclusionQuery) / terms.size;
        if (fraction > overlap) {
          overlap = fraction;
          exclusion = text;
        }
      }
      const penalty = overlap ** 2;
      const candidate = { name: doc.name, score: score * (1 - penalty), penalty };
      if (doc.databaseScope && !invoked && !focus && !incidental && !penalty && !nameHits && score < cutoff) {
        const phrase = databasePhrase(doc, task);
        const supported = termScore + unit * (phraseUnits + phraseWeight);
        if (phrase && supported >= cutoff) {
          fallback = fallback === undefined ? { doc, candidate, phrase, supported } : null;
        }
      }
      if (doc.requiresCorrection && !invoked && !correctionContext(task)) {
        candidate.missingCorrection = true;
        if (!blocked || byScore(candidate, blocked.candidate) < 0) blocked = { doc, candidate };
      } else if (!best || byScore(candidate, best) < 0) {
        runner = best;
        best = candidate;
        winner = doc;
      } else if (!runner || byScore(candidate, runner) < 0) {
        runner = candidate;
      }
      if (siblings && !candidate.missingCorrection && doc.language === language && hits > 1 && !penalty && candidate.score > 0) {
        if (candidate.score >= cutoff) siblings.set(doc.family, { doc, candidate });
        else belowCutoff.add(doc.family);
      }
      if (incidental) candidate.unmatchedTask = incidental;
      if (candidates) {
        if (doc.family && !invoked && (!hint || (hint.family && hint.family !== doc.family))) candidate.unresolvedFamily = doc.family;
        if (outputFormat && doc.tf.has(outputFormat)) candidate.outputFormat = outputFormat;
        // Show the user's words, not the stemmer's internal keys. Never use labels to score.
        const matchedTerms = [...new Set(words.filter((_, i) => doc.tf.has(tokens[i])))];
        Object.assign(candidate, { matchedTerms, termScore, invocationBonus, nameBonus: unit * nameUnits,
          nameOnly: Boolean(nameUnits && !invocationBonus && hits === nameHits),
          phraseBonus: unit * phraseUnits, coverage, scoreBeforeExclusion: score, exclusion });
        candidates.push(candidate);
      }
    }
    // A unique supported paraphrase can resolve an abstention, never displace a winner.
    if (fallback && !blocked && best.score < cutoff) {
      // Every original candidate was below cutoff, including the fallback itself.
      runner = undefined;
      best = fallback.candidate;
      winner = fallback.doc;
      best.score = fallback.supported;
      if (candidates) Object.assign(best, { databasePhrase: fallback.phrase, coverage: 1,
        phraseBonus: best.phraseBonus + unit * phraseWeight, scoreBeforeExclusion: best.score });
    }
    // A missing prerequisite must not hand the request to an unrelated runner-up.
    const blockedWon = blocked && (!best || byScore(blocked.candidate, best) < 0);
    if (blockedWon && ![...blocked.doc.title].some(term => query.has(term) && winner?.title.has(term))) {
      best = blocked.candidate;
      winner = blocked.doc;
    }
    // Only reorder qualified SDK candidates. Keep lexical scores intact.
    const sdkHint = hint && winner?.family && !best.missingCorrection && (!hint.azureOnly || winner.family.startsWith('azure-'))
      && (!hint.family || hint.family === winner.family);
    const preferred = sdkHint && siblings.size && (hint.family ? siblings.get(hint.family) : preferredSdk(winner, siblings, task, families));
    if (preferred && preferred.candidate !== best) {
      best = preferred.candidate;
      if (preferred.doc.family !== winner.family) best.sdkFamily = preferred.doc.family;
      else best.languageVariant = language;
    }
    const score = best?.score ?? 0;
    // Reject an incidental name without promoting a weaker rival.
    if (!invoked && score > 0 && score >= cutoff && matches[commands.get(best.name)] === 1 &&
        query.has(stem(winner.name)) && incidentalName(winner, words, task)) best.unmatchedTask = 'product';
    const eligible = score > 0 && score >= cutoff && !best.missingCorrection && !best.unmatchedTask;
    const conflict = eligible && sdkHint && !preferred && winner.declaredLanguage === winner.language &&
      winner.language !== language && (belowCutoff.has(winner.family) || singleLanguage(task.match(languageMention)) === language);
    // A prohibition is a veto, not an instruction to try the runner-up.
    const deniedSkill = doc => denied.some(text =>
      text === doc.name || (doc.language && leadingLanguage(text) === doc.language));
    const declined = eligible && !direct && deniedSkill(preferred?.doc ?? winner);
    // A small margin alone is common on correct routes. Require a qualified
    // rival and evidence that the lexical leader lacks task-specific support.
    if (eligible && !conflict && !declined && !preferred && runner?.score > 0 && runner.score >= cutoff) {
      const i = commands.get(best.name);
      const j = commands.get(runner.name);
      if (!deniedSkill(docs[j])) {
        if (score === runner.score) best.ambiguity = 'tie';
        else if (!runner.penalty && matches[i] < matches[j]) {
          if (matches[i] === 1) best.ambiguity = 'single term';
          else if (closeScores(score, runner.score) && !intersectionSize(winner.title, query) &&
              intersectionSize(docs[j].title, query)) best.ambiguity = 'weak lead';
        }
        // Remove the name's coverage exemption from both scores. Candidates without
        // a name hit have already paid the discount.
        // A matching phrase warrants more trust. Require lower IDF to veto it.
        // The document count floor protects small catalogs.
        if (!best.ambiguity && !invoked && !focus && !winner.family && !winner.databaseScope &&
            matches[i] < matches[j] && score * (2 * matches[i] / query.size) < cutoff &&
            intersectionSize(winner.title, query) &&
            (runner.score * (2 * matches[j] / query.size) >= cutoff || !intersectionSize(docs[j].title, query))) {
          let rarest = docs.length;
          for (const term of query) {
            if (winner.tf.has(term)) rarest = Math.min(rarest, index.get(term).length);
          }
          const limit = intersectionSize(phrases, winner.phrases) ? unit / 2 : 2 * unit / 3;
          if (rarest >= 10 && idf(rarest) <= limit) {
            best.ambiguity = 'common terms';
            best.minDocumentFrequency = rarest;
          }
        }
      }
    }
    // One non-leading word of a long name can bypass all coverage discount.
    // Check the winner without that exemption. Never promote the runner-up.
    if (eligible && !conflict && !declined && !best.ambiguity && !invoked && !preferred && !focus &&
        !winner.family && !winner.databaseScope) {
      const hits = matches[commands.get(best.name)];
      if (docs.length > 1 && winner.title.size >= 4 && 10 * hits <= query.size && score * (2 * hits / query.size) < cutoff &&
          !query.has(winner.title.values().next().value) && intersectionSize(winner.title, query) === 1 &&
          !intersectionSize(phrases, winner.phrases)) {
        best.ambiguity = 'sparse partial name';
      } else {
        const cause = weakWording(winner, words, tokens, query, task);
        if (cause) best.ambiguity = cause;
      }
    }
    const selectedSkill = eligible && !conflict && !declined && !best.ambiguity ? best.name : 'NONE';
    let reason = 'No matching terms.';
    if (declined) {
      best.declined = true;
      reason = 'The leading skill or SDK language was explicitly declined.';
    } else if (conflict) {
      best.languageConflict = language;
      reason = `No qualified ${language} variant for ${winner.family}. ${best.name} specifies a different language.`;
    } else if (best?.ambiguity === 'common terms') {
      reason = `Every matched term for ${best.name} occurs in at least ${best.minDocumentFrequency} of ${docs.length} skills. With ordinary coverage it falls below cutoff, but ${runner.name} still qualifies.`;
    } else if (best?.ambiguity === 'sparse partial name') {
      reason = `Sparse match for ${best.name}: 1 of ${winner.title.size} name terms and ${matches[commands.get(best.name)]} of ${query.size} task terms. No matching phrase.`;
    } else if (weakReasons[best?.ambiguity]) {
      reason = `Weak evidence for ${best.name}. ${weakReasons[best.ambiguity]}`;
    } else if (best?.ambiguity) {
      reason = `Cannot distinguish ${best.name} from ${runner.name} (${best.ambiguity}).`;
    } else if (best?.missingCorrection) reason = 'The skill requires a prior user correction.';
    else if (best?.unmatchedTask === 'multiple deliverables') reason = 'Multiple deliverables without a primary output.';
    else if (best?.unmatchedTask) reason = `No matching skill for the ${best.unmatchedTask} task.`;
    else if (best) {
      const detail = best.sdkFamily ? ', SDK family preferred' : best.languageVariant ? ', language variant preferred' : best.penalty ? ', exclusion applied' : '';
      reason = `Top match: ${best.name} (${score.toFixed(3)} vs. ${cutoff.toFixed(3)} cutoff${detail}).`;
    }
    const decision = { selectedSkill, score, reason };
    if (candidates) {
      decision.candidates = candidates.sort((a, b) => Number(b === best) - Number(a === best) || byScore(a, b));
    }
    return decision;
  }
  return { route, threshold: cutoff };
}

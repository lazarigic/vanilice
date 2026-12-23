import {closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {explain} from './explain.js';
import {changes, cut, lawsFor, newsOf, report, sharedIds, textOf} from './laws.js';

const largest = 5_000_000;
// On the disk before the next step, so a power cut cannot keep the new text of a law and lose the report about it.
const toDisk = target => {
  if (process.platform === 'win32') return;
  const handle = openSync(target, 'r');
  try {fsyncSync(handle)} finally {closeSync(handle)}
};
// Whole or not at all.
const save = (file, text) => {
  writeFileSync(file + '.new', text);
  toDisk(file + '.new');
  renameSync(file + '.new', file);
  toDisk(path.dirname(file));
};

async function read(source, fetcher) {
  const response = await fetcher(source.url, {signal: AbortSignal.timeout(30_000), headers: {'user-agent': 'Mozilla/5.0 (compatible; vanilice-law-watch)'}});
  if (response.status !== 200) throw new Error(`the site answered ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > largest) throw new Error('the page is too large');
    chunks.push(chunk);
  }
  const type = response.headers.get('content-type') ?? '';
  const body = new TextDecoder(type.match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8').decode(Buffer.concat(chunks));
  if (source.kind === 'news') return newsOf(body, source.words).join('\n');
  const text = cut(textOf(body, type), source.parts);
  if (text.length < 10) throw new Error('the page is almost empty');
  return text;
}

/** Reads every source once, compares it with the saved text, and writes a report when something changed. */
export async function watch({register, places, folder, program, language, date = new Date().toISOString().slice(0, 10), fetcher = fetch}) {
  const sources = lawsFor(register, places).found.flatMap(({place}) => place.sources.map(source => ({place, source})));
  const shared = sharedIds(places);
  if (shared.length) throw new Error(`two places use the same source id: ${shared.join(', ')}`);
  mkdirSync(folder, {recursive: true});
  const checkFile = path.join(folder, 'last-check.json');
  const last = existsSync(checkFile) ? JSON.parse(readFileSync(checkFile, 'utf8')) : {failing: {}};
  const failingNow = {};
  const [first, same, changed, failing] = [[], [], [], []];

  // One request at a time to each site, different sites at once.
  const bySite = new Map();
  for (const item of sources) {
    const {hostname} = new URL(item.source.url);
    bySite.set(hostname, [...(bySite.get(hostname) ?? []), item]);
  }
  await Promise.all([...bySite.values()].map(async list => {
    for (const {place, source} of list) {
      const file = path.join(folder, source.id + '.txt');
      const item = {place, source, file};
      try {
        const text = await read(source, fetcher);
        if (!existsSync(file)) first.push({...item, next: text});
        else {
          const before = readFileSync(file, 'utf8').replace(/\n$/, '');
          // A feed shows only its newest items, so old ones leaving it is not news.
          const known = before.split('\n').filter(Boolean);
          const fresh = source.kind === 'news' ? text.split('\n').filter(line => line && !known.includes(line)) : [];
          const diff = source.kind === 'news' ? fresh.map(line => ({sign: '+', line})) : changes(before, text);
          if (diff.length) changed.push({...item, diff, next: source.kind === 'news' ? [...fresh, ...known].slice(0, 300).join('\n') : text});
          else same.push(item);
        }
      } catch (error) {
        failingNow[source.id] = {since: date, ...last.failing[source.id]};
        failing.push({...item, since: failingNow[source.id].since, error: error.cause?.code ?? error.message});
      }
    }
  }));

  if (program) for (const item of changed) item.explanation = await explain(program, {register, ...item, language});
  // One bad day of a website is not worth a message. Three are, and after that one message a week.
  const days = since => (Date.parse(date) - Date.parse(since)) / 86400_000;
  const tooLong = failing.filter(({source, since}) => days(since) >= 3 && !(days(failingNow[source.id].told) < 7));
  for (const {source} of tooLong) failingNow[source.id].told = date;
  let reportFile;
  if (changed.length || tooLong.length) {
    mkdirSync(path.join(folder, 'reports'), {recursive: true});
    for (let number = 1; !reportFile || existsSync(reportFile); number++) reportFile = path.join(folder, 'reports', date + (number > 1 ? '-' + number : '') + '.md');
    // The report first: if this stops halfway, the change is reported again rather than lost.
    writeFileSync(reportFile, report({date, changed, failing: tooLong}), {flag: 'wx'});
    for (const target of [reportFile, path.dirname(reportFile), folder]) toDisk(target);
  }
  for (const {file, next} of [...first, ...changed]) save(file, next + '\n');
  save(checkFile, JSON.stringify({date, failing: failingNow}, null, 2) + '\n');
  return {first, same, changed, failing, reportFile};
}

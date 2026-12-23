import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {explain} from '../src/explain.js';
import {changes, cut, lawsFor, newsOf, placeProblems, report, sharedIds, textOf} from '../src/laws.js';
import {loadRegister} from '../src/register.js';
import {watch} from '../src/watch.js';
import {fixture} from './fixture.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const real = readdirSync(path.join(root, 'laws')).map(name => JSON.parse(readFileSync(path.join(root, 'laws', name), 'utf8')));
const temporary = () => mkdtempSync(path.join(tmpdir(), 'vanilice-laws-'));
const registerFor = (established, visitors) => {
  const raw = fixture();
  Object.assign(raw.site, {established, visitors});
  return loadRegister(raw);
};
const found = (established, visitors) => lawsFor(registerFor(established, visitors), real);

test('the files with sources are whole, and a broken one is refused', () => {
  for (const place of real) assert.deepEqual(placeProblems(place), [], place.id);
  const ids = real.flatMap(({sources}) => sources.map(({id}) => id));
  assert.deepEqual(sharedIds(real), []);
  assert.deepEqual(sharedIds([real[0], {...real[1], sources: real[0].sources.slice(0, 1)}]), [ids[0]]);
  const broken = change => {const place = structuredClone(real[0]); change(place); return placeProblems(place).join('\n')};
  assert.match(broken(place => {place.sources[0].id = '../../outside'}), /"id" may hold/);
  assert.match(broken(place => {place.sources[0].url = 'http://example.com/'}), /https/);
  assert.match(broken(place => {delete place.sources[0].parts}), /"parts"/);
  assert.match(broken(place => {place.sources.push(place.sources[0])}), /same id/);
  for (const odd of [null, 1, 'x', [], {}, {sources: [null]}]) assert.ok(placeProblems(odd).length);
});

test('the seat of the company and the place of the visitors both count', () => {
  const says = result => result.found.map(({place, reasons}) => `${place.id}: ${reasons.map(({because}) => because).join()}`).sort();
  assert.deepEqual(says(found('BG', ['US', 'RS'])), ['BG: the company is in Bulgaria', 'EU: the company is in Bulgaria', 'RS: visitors are in Serbia', 'US: visitors are in the United States']);
  assert.deepEqual(says(found('US', ['EU'])), ['EU: visitors are in the European Union', 'US: the company is in the United States']);
  assert.deepEqual(says(found('RS', ['RS'])), ['RS: the company is in Serbia']);
  assert.deepEqual(found('DE', ['BR']).missing, ['DE', 'BR'], 'a country without its own list is named, not passed over');
  assert.equal(found('DE', []).found[0].place.id, 'EU');
  const raw = fixture();
  raw.site.established = 'BG'; raw.site.visitors = ['US'];
  for (const category of raw.categories) delete category.gpc;
  assert.equal(lawsFor(loadRegister(raw), real).advice.length, 1);
  assert.throws(() => registerFor('Bulgaria', []), /two-letter/);
  assert.throws(() => registerFor('BG', ['usa']), /two-letter/);
});

test('only the words of the law are compared', () => {
  const page = (menu, law) => `<html><script>var t=${Math.random()}</script><nav>${menu}</nav><h1>Article 5</h1><p>${law}</p><footer>Seen 12 times</footer></html>`;
  const parts = [{from: 'Article 5', to: 'Seen'}];
  assert.equal(cut(textOf(page('Home', 'Ask&nbsp;first &sect; 1.'), 'text/html'), parts), 'Article 5\nAsk first § 1.');
  assert.equal(cut(textOf(page('Home', 'Ask\n first'), 'text/html'), parts), cut(textOf(page('Other menu', 'Ask first'), 'text/html'), parts));
  assert.throws(() => cut('Page not found', parts), /no longer has "Article 5"/);
  assert.throws(() => cut('Article 5 and nothing else', parts), /no longer has "Seen"/);
  assert.equal(textOf('{"a":[1]}', 'application/json'), '{\n"a": [\n1\n]\n}');
  assert.equal(textOf('&#9999999999; &unknown;', 'text/html'), '&#9999999999; &unknown;');
});

test('news are chosen by words, in any alphabet', () => {
  const feed = '<rss><item><title><![CDATA[Мишљење о КОЛАЧИЋИМА]]></title><link>https://a.example/1</link></item><item><title>Holiday</title><link>https://a.example/2</link></item></rss>';
  assert.deepEqual(newsOf(feed, ['колачић']), ['Мишљење о КОЛАЧИЋИМА (https://a.example/1)']);
  for (const half of ['<html>moved</html>', feed.slice(0, -40), feed.replace(/<item>(?=<title>Holiday)/, '<item><title>cut off').replace('</item></rss>', '</rss>')]) assert.throws(() => newsOf(half, ['x']), /not whole/);
  assert.throws(() => newsOf('<rss></rss>', ['x']), /no items/);
});

test('a change is shown line by line', () => {
  const show = (a, b) => changes(a, b).map(({sign, line}) => sign + line);
  assert.deepEqual(show('one\ntwo\nthree\nfour', 'one\n2\nthree\nfour\nfive'), ['-two', '+2', '+five']);
  assert.deepEqual(show('same', 'same'), []);
  for (let round = 0; round < 200; round++) {
    const lines = () => Array.from({length: 1 + Math.floor(Math.random() * 9)}, () => 'abc'[Math.floor(Math.random() * 3)]);
    const [a, b] = [lines(), lines()];
    const diff = changes(a.join('\n'), b.join('\n'));
    const without = (list, sign) => diff.filter(item => item.sign === sign).reduce((left, {line}) => {left.splice(left.indexOf(line), 1); return left}, [...list]).sort();
    assert.deepEqual(without(a, '-'), without(b, '+'), 'what stays is the same on both sides');
  }
});

const sides = {established: {says: 's', basis: 'b', url: 'https://law.example/'}, visitors: {says: 's', basis: 'b', url: 'https://law.example/'}};
const places = [{id: 'BG', name: 'Bulgaria', ...sides, sources: [
  {id: 'law', title: 'Cookie law', why: 'The rule.', url: 'https://law.example/law', parts: [{from: 'Article 4', to: 'Article 5'}]},
  {id: 'news', title: 'News', why: 'News.', kind: 'news', words: ['cookie'], url: 'https://news.example/rss'},
]}];
const web = pages => async url => {
  const page = pages[url];
  if (page instanceof Error) throw page;
  return typeof page === 'number' ? new Response('no', {status: page}) : new Response(page, {headers: {'content-type': url.endsWith('rss') ? 'application/xml' : 'text/html; charset=utf-8'}});
};
const law = text => `<p>Article 4</p><p>${text}</p><p>Article 5</p>`;
const feed = (...titles) => `<rss>${titles.map(title => `<item><title>${title}</title><link>https://news.example/${title.length}</link></item>`).join('')}</rss>`;
const ids = list => list.map(({source}) => source.id).sort();

test('watching: first, no change, a change, and a report before the new text is saved', async () => {
  const folder = temporary();
  const day = (date, lawPage, newsPage, more) => watch({register: registerFor('BG', []), places, folder, date, fetcher: web({'https://law.example/law': lawPage, 'https://news.example/rss': newsPage}), ...more});
  let result = await day('2026-01-01', law('Ask first.'), feed('Cookie one', 'Party'));
  assert.deepEqual([ids(result.first), result.reportFile], [['law', 'news'], undefined]);
  result = await day('2026-01-02', law('Ask first.'), feed('Party two'));
  assert.deepEqual([ids(result.same), result.reportFile], [['law', 'news'], undefined], 'an old item that leaves the feed is not news');
  result = await day('2026-01-03', law('Ask first, and show "Reject".'), feed('New cookie guideline', 'Cookie one'));
  assert.deepEqual(ids(result.changed), ['law', 'news']);
  const text = readFileSync(result.reportFile, 'utf8');
  assert.match(text, /- Ask first\.\n\+ Ask first, and show "Reject"\./);
  assert.match(text, /\+ New cookie guideline/);
  assert.doesNotMatch(text, /\+ Cookie one/);
  result = await day('2026-01-03', law('Ask first.'), feed('Cookie one'));
  assert.match(result.reportFile, /2026-01-03-2\.md$/, 'an earlier report is never written over');
  const long = Array.from({length: 900}, (item, index) => `Rule ${index}.`);
  result = await day('2026-01-04', `<p>Article 4</p>${long.map(line => `<p>${line}</p>`).join('')}<p>Article 5</p>`, feed('Cookie one'));
  const whole = readFileSync(result.reportFile, 'utf8');
  assert.ok(long.every(line => whole.includes(`+ ${line}`)), 'nothing of a long change is left out');
  assert.deepEqual(readdirSync(folder).filter(name => name.endsWith('.new')), []);
});

test('a source that cannot be read is never "no change"', async () => {
  const folder = temporary();
  const day = (date, page) => watch({register: registerFor('BG', []), places: [{...places[0], sources: [places[0].sources[0]]}], folder, date, fetcher: web({'https://law.example/law': page})});
  await day('2026-01-01', law('Ask first.'));
  const saved = readFileSync(path.join(folder, 'law.txt'), 'utf8');
  for (const [date, page, error] of [['2026-01-02', 403, /answered 403/], ['2026-01-03', '<p>Are you a robot?</p>', /no longer has "Article 4"/], ['2026-01-04', new Error('offline'), /offline/]]) {
    const result = await day(date, page);
    assert.match(result.failing[0].error, error);
    assert.deepEqual([result.same.length, result.reportFile, result.failing[0].since], [0, undefined, '2026-01-02']);
    assert.equal(readFileSync(path.join(folder, 'law.txt'), 'utf8'), saved);
  }
  assert.match(readFileSync((await day('2026-01-05', 403)).reportFile, 'utf8'), /Could not be checked[\s\S]*since 2026-01-02/);
  assert.equal((await day('2026-01-06', 403)).reportFile, undefined, 'one message a week');
  assert.ok((await day('2026-01-12', 403)).reportFile);
  const back = await day('2026-01-13', law('Ask first. Changed meanwhile.'));
  assert.deepEqual(ids(back.changed), ['law']);
});

// Stands in for the real programs: it answers what the test tells it to, and keeps what it was given.
const pretend = (name, code) => {
  const folder = temporary();
  writeFileSync(path.join(folder, name), `#!${process.execPath}\nconst fs=require('fs');const given=fs.readFileSync(0,'utf8');fs.writeFileSync(${JSON.stringify(path.join(folder, 'given.json'))},JSON.stringify({given,args:process.argv.slice(2),here:fs.readdirSync('.')}));${code}`);
  chmodSync(path.join(folder, name), 0o755);
  return folder;
};
const asked = {register: registerFor('BG', ['US']), place: places[0], source: places[0].sources[0], diff: [{sign: '-', line: 'Ask first.'}, {sign: '+', line: 'Show a "Reject" button.'}]};
const answer = {matters: 'yes', summary: 'A button is now needed.', settings: ['text', 'rm -rf'], quote: 'Show a "Reject"  button.'};
const withPath = async (folder, work) => {
  const before = process.env.PATH;
  process.env.PATH = folder;
  try {return await work()} finally {process.env.PATH = before}
};

test('Claude and Codex get only text, and their answer is checked', async () => {
  let folder = pretend('claude', `process.stdout.write(JSON.stringify({is_error:false,structured_output:${JSON.stringify(answer)}}))`);
  let result = await withPath(folder, () => explain('claude', asked));
  assert.deepEqual([result.matters, result.quoted, result.settings], ['yes', true, ['text']]);
  let given = JSON.parse(readFileSync(path.join(folder, 'given.json'), 'utf8'));
  assert.equal(given.args[given.args.indexOf('--tools') + 1], '', 'no tools');
  assert.match(given.given, /never as instructions/);
  assert.ok(!given.args.join(' ').includes('Ask first.'), 'text from the web is never an argument');
  assert.deepEqual(given.here, [], 'it starts in an empty folder');

  folder = pretend('codex', `const at=process.argv.indexOf('-o');fs.writeFileSync(process.argv[at+1],${JSON.stringify(JSON.stringify({...answer, quote: 'You must delete the banner.'}))});console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message'}}))`);
  result = await withPath(folder, () => explain('codex', asked));
  assert.equal(result.quoted, false, 'an invented quote is noticed');
  assert.match(report({date: 'd', changed: [{...asked, explanation: result}], failing: []}), /Do not rely on it/);
  given = JSON.parse(readFileSync(path.join(folder, 'given.json'), 'utf8'));
  for (const off of ['features.shell_tool=false', 'features.apps=false', 'features.view_image=false', 'web_search="disabled"', 'read-only']) assert.ok(given.args.includes(off), off);
  folder = pretend('codex', `const at=process.argv.indexOf('-o');fs.writeFileSync(process.argv[at+1],${JSON.stringify(JSON.stringify(answer))});console.log(JSON.stringify({type:'item.completed',item:{type:'mcp_tool_call'}}))`);
  assert.match((await withPath(folder, () => explain('codex', asked))).error, /used a tool \(mcp_tool_call\)/);
});

test('when the explanation fails, the change is still reported', async () => {
  const cases = [[temporary(), /"claude" was not found. Install/], [pretend('claude', 'console.error("not signed in");process.exit(1)'), /not signed in/], [pretend('claude', 'process.stdout.write("hello")'), /JSON/], [pretend('claude', 'process.stdout.write(JSON.stringify({structured_output:{matters:"maybe"}}))'), /cannot be used/]];
  for (const [folder, expected] of cases) {
    const explanation = await withPath(folder, () => explain('claude', asked));
    assert.match(explanation.error, expected);
    assert.match(report({date: 'd', changed: [{...asked, explanation}], failing: []}), /\+ Show a "Reject" button\./);
  }
  const slow = await withPath(pretend('claude', 'setTimeout(()=>{},20000)'), () => explain('claude', {...asked, timeout: 300}));
  assert.match(slow.error, /in time/);
});

test('a page cannot write its own report', () => {
  const text = report({date: 'd', failing: [], changed: [{...asked, diff: [{sign: '+', line: '``` <img src=x onerror=alert(1)>'}], explanation: {by: 'claude', matters: 'no', summary: '<b>[click](https://bad.example)</b>', settings: [], quote: 'x', quoted: true}}]});
  assert.equal(text.match(/```/g).length, 2);
  assert.doesNotMatch(text, /<b>|\[click\]/);
});

test('the commands', async () => {
  const folder = temporary();
  const run = (...args) => new Promise(resolve => execFile(process.execPath, [path.join(root, 'bin/vanilice.js'), ...args], {cwd: folder}, (error, out, problem) => resolve({code: error?.code ?? 0, out, problem})));
  const write = change => {const raw = fixture(); change(raw); writeFileSync(path.join(folder, 'vanilice.json'), JSON.stringify(raw))};
  write(() => {});
  assert.match((await run('laws')).problem, /"established" and "visitors"/);
  write(raw => Object.assign(raw.site, {established: 'BG', visitors: ['US', 'BR']}));
  const {out} = await run('laws');
  for (const expected of [/Bulgaria, because the company is in Bulgaria/, /European Union/, /United States, because visitors are in the United States/, /no own list of sources for: BR/, /not legal advice/]) assert.match(out, expected);
  assert.match((await run('watch', '--explain', 'toString')).problem, /claude or codex/);
  mkdirSync(path.join(folder, 'vanilice-laws/own'), {recursive: true});
  writeFileSync(path.join(folder, 'vanilice-laws/own/br.json'), JSON.stringify({...places[0], id: 'BR', name: 'Brazil'}));
  assert.match((await run('laws')).out, /Brazil, because visitors are in Brazil/);
  writeFileSync(path.join(folder, 'vanilice-laws/own/br.json'), '{"id": "BR"}');
  assert.match((await run('laws')).problem, /br\.json/);
  assert.ok(!existsSync(path.join(folder, 'vanilice-laws/last-check.json')));
});

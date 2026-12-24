import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {proofHandler} from '../src/proof.js';
import {findProof, forgetOld, saveTo} from '../src/proof-node.js';
import {fixture} from './fixture.js';

const proof = {url: '/api/consent', keepDays: 1095};
const id = letter => letter.repeat(32);
const good = {id: id('a'), answered: new Date().toISOString(), revision: 1, language: 'en', action: 'choose', gpc: false, granted: ['necessary', 'analytics']};
const send = (body, headers = {}, method = 'POST') => new Request('http://shop.example/api/consent', {method, headers: {'content-type': 'application/json', ...headers}, ...(method === 'POST' && {body: typeof body === 'string' ? body : JSON.stringify(body)})});
const folder = t => {
  const made = mkdtempSync(path.join(tmpdir(), 'vanilice-proof-'));
  t.after(() => rmSync(made, {recursive: true, force: true}));
  return made;
};

test('a real answer is saved with the time of the server and what was refused', async () => {
  const saved = [];
  const handle = proofHandler(fixture({proof}), {save: record => saved.push(record)});
  assert.equal((await handle(send(good, {'sec-fetch-site': 'same-origin'}))).status, 204);
  const [{at, keepUntil, ...record}] = saved;
  assert.deepEqual(record, {...good, refused: ['marketing']});
  assert.equal(Date.parse(keepUntil), Date.parse(at.slice(0, 10)) + 1095 * 86400_000);
  assert.ok(Math.abs(Date.parse(at) - Date.now()) < 5000);
});

test('what the banner could not have sent is refused', async () => {
  const saved = [];
  const handle = proofHandler(fixture({proof}), {save: record => saved.push(record)});
  const wrong = {
    'not JSON': '{', 'nothing': 'null', 'a list': '[]', 'a number in a list': {...good, id: [id('a')]}, 'a short number': {...good, id: 'abc'}, 'an extra field': {...good, email: 'a@example.com'}, 'its own server time': {...good, at: '2020-01-01'},
    'no time': {...good, answered: undefined}, 'a time that is not one': {...good, answered: 'yesterday'}, 'a time long ago': {...good, answered: '2020-01-01T00:00:00.000Z'}, 'a time far ahead': {...good, answered: '2999-01-01T00:00:00.000Z'},
    'a revision that is not one': {...good, revision: -1}, 'an unknown language': {...good, language: 'de'}, 'an unknown action': {...good, action: 'script'}, 'an unknown category': {...good, granted: ['necessary', 'x']},
    'a category twice': {...good, granted: ['necessary', 'analytics', 'analytics']}, 'a required category refused': {...good, granted: ['analytics']}, 'a yes against the signal': {...good, gpc: true, granted: ['necessary', 'marketing']},
    'Reject all with a yes': {...good, action: 'reject-all'}, 'Accept all with a no': {...good, action: 'accept-all'}, 'itself as the previous one': {...good, previous: good.id}, 'a prototype key': '{"__proto__": {}, "constructor": 1}',
  };
  for (const [name, body] of Object.entries(wrong)) assert.equal((await handle(send(body))).status, 400, name);
  for (const [expected, request] of [[405, send(null, {}, 'GET')], [409, send({...good, revision: 7})], [415, send(good, {'content-type': 'text/plain'})], [403, send(good, {'sec-fetch-site': 'cross-site'})], [413, send(' '.repeat(9000))]]) assert.equal((await handle(request)).status, expected);
  assert.deepEqual(saved, []);
});

test('a flood is stopped, a failed save is said, and an earlier revision still counts', async t => {
  t.mock.method(console, 'error', () => {});
  const few = proofHandler(fixture({proof}), {save() {}, perMinute: 2});
  const statuses = [];
  for (let i = 0; i < 3; i++) statuses.push((await few(send(good))).status);
  assert.ok(statuses.includes(204) && (statuses[2] === 429 || new Date().getSeconds() < 2), statuses.join());
  assert.equal((await proofHandler(fixture({proof}), {save() {throw new Error('full')}})(send(good))).status, 500);
  const kept = [];
  const newer = proofHandler(fixture({proof, revision: 2}), {save: record => kept.push(record), older: [fixture({proof: {...proof, keepDays: 180}})]});
  assert.equal((await newer(send(good))).status, 204);
  assert.equal(Date.parse(kept[0].keepUntil), Date.parse(kept[0].at.slice(0, 10)) + 180 * 86400_000, 'the term that the visitor read');
  assert.throws(() => proofHandler(fixture(), {save() {}}), /no "proof"/);
});

test('files: named after their last day, for the owner only, out of git, and deleted after it', async t => {
  const here = path.join(folder(t), 'proof');
  const save = saveTo(here);
  const record = (letter, day, more) => ({...good, id: id(letter), at: `2026-12-${day}T10:00:00.000Z`, answered: `2026-12-${day}T10:00:00.000Z`, keepUntil: `2096-12-${day}`, refused: ['marketing'], ...more});
  await save(record('a', '01'));
  // A crash in the middle of a line, and then the next answer.
  writeFileSync(path.join(here, '2096-12-02.jsonl'), '\n{"id": "cut o');
  await Promise.all([...'bcd'].map((letter, index) => save(record(letter, `0${index + 2}`, {previous: id('abc'[index])}))));
  writeFileSync(path.join(here, 'notes.txt'), 'mine');
  assert.equal(readFileSync(path.join(here, '.gitignore'), 'utf8'), '*\n');
  if (process.platform !== 'win32') assert.deepEqual([statSync(here).mode & 0o777, statSync(path.join(here, '2096-12-01.jsonl')).mode & 0o777], [0o700, 0o600]);
  assert.deepEqual((await findProof(here, id('b'))).map(one => one.id[0]), ['a', 'b', 'c', 'd'], 'the whole history, in both directions');
  assert.deepEqual(await findProof(here, id('e')), []);
  assert.deepEqual(await findProof(path.join(here, 'missing'), id('a')), []);
  assert.deepEqual(await forgetOld(here, new Date('2096-12-01T23:59:59Z')), [], 'not before the day is over');
  assert.deepEqual(await forgetOld(here, new Date('2096-12-02T00:00:00Z')), ['2096-12-01.jsonl']);
  assert.deepEqual(readdirSync(here).sort(), ['.gitignore', '2096-12-02.jsonl', '2096-12-03.jsonl', '2096-12-04.jsonl', 'notes.txt']);
});

test('the commands: collect takes answers only for a saved revision, proof finds them', async t => {
  const here = folder(t);
  const bin = fileURLToPath(new URL('../bin/vanilice.js', import.meta.url));
  const run = (...args) => new Promise(resolve => execFile(process.execPath, [bin, ...args], {cwd: here}, (error, out, err) => resolve({code: error?.code ?? 0, out: out + err})));
  const write = raw => writeFileSync(path.join(here, 'vanilice.json'), JSON.stringify(raw));
  write(fixture());
  assert.match((await run('collect')).out, /"proof": \{"url"/);
  write(fixture({proof}));
  assert.match((await run('collect')).out, /Revision 1 is not saved/);
  await run('freeze');
  const server = spawn(process.execPath, [bin, 'collect', '--port', '0'], {cwd: here});
  t.after(() => server.kill());
  const address = await new Promise((resolve, reject) => {
    server.stdout.on('data', data => resolve(/http:\S+/.exec(data)[0]));
    server.stderr.on('data', data => reject(new Error(data)));
  });
  const post = (url, body) => fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}).then(({status}) => status);
  assert.deepEqual([await post(address, good), await post(address, {...good, granted: []}), await post(address + '/else', good), (await fetch(address)).status], [204, 400, 404, 405]);
  assert.equal(await post(address, {...good, id: id('b'), previous: good.id, answered: new Date().toISOString(), action: 'reject-all', granted: ['necessary']}), 204);
  assert.equal(await post(address, ' '.repeat(9000)), 413);
  const {code, out} = await run('proof', id('b'));
  assert.equal(code, 0, out);
  assert.match(out, /a{32}\n    saved on the server .*\n.*settings, in en, revision 1\n    allowed: necessary, analytics\n    refused: marketing\n→ .*b{32}\n.*\n    "Reject all"/);
  assert.match(out, /Revision 1 asked about:[^]*analytics: stats, Counter Inc \(_ga, _ga_\*, source, step\)/);
  assert.equal((await run('proof', id('c'))).code, 1);
  assert.match((await run('proof', 'x')).out, /Say which answer/);
  const closed = new Promise(resolve => server.once('exit', resolve));
  server.kill('SIGTERM');
  assert.equal(await closed, 0);
});

import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {serve} from './browser-kit.js';
import {fixture} from './fixture.js';

const bin = fileURLToPath(new URL('../bin/vanilice.js', import.meta.url));
const folder = () => mkdtempSync(path.join(tmpdir(), 'vanilice-'));
const run = (cwd, ...args) => new Promise(resolve => execFile(process.execPath, [bin, ...args], {cwd}, (error, out, err) => resolve({code: error?.code ?? 0, out: out + err})));
const save = (cwd, register) => writeFileSync(path.join(cwd, 'vanilice.json'), JSON.stringify(register));

test('init, check, freeze and policy', async () => {
  const cwd = folder();
  assert.equal((await run(cwd, 'init')).code, 0);
  assert.equal((await run(cwd, 'init')).code, 1, 'an existing register is never overwritten');
  assert.match((await run(cwd, 'check')).out, /is valid[\s\S]*not saved yet/);
  assert.equal((await run(cwd, 'freeze')).code, 0);
  assert.equal((await run(cwd, 'freeze')).code, 1, 'a saved revision is never rewritten');
  assert.equal((await run(cwd, 'policy', '--out', 'policy')).code, 0);
  assert.equal((await run(cwd, 'policy', '--out', 'policy', '--check')).code, 0);
  assert.ok(existsSync(path.join(cwd, 'policy/cookie-policy.en.json')));
  const register = JSON.parse(readFileSync(path.join(cwd, 'vanilice.json'), 'utf8'));
  register.services[1].stores.pop();
  save(cwd, register);
  const changed = await run(cwd, 'check');
  assert.deepEqual([changed.code, /raise "revision"/.test(changed.out)], [1, true]);
  assert.equal((await run(cwd, 'policy', '--out', 'policy', '--check')).code, 1);
  save(cwd, {...register, revision: 2});
  assert.equal((await run(cwd, 'check')).code, 0);
});

test('scan of a page: clean, with something hidden, and where consent never starts', async () => {
  const site = await serve();
  const [clean, hidden, framed] = [folder(), folder(), folder()];
  const early = fixture();
  Object.assign(early.services[1], {hosts: ['frame.example'], beforeConsent: {en: 'x', 'sr-Latn': 'x'}});
  save(framed, early);
  save(clean, fixture());
  save(hidden, fixture({cookieName: 'other'}));
  const [good, blank, wrong, frames] = await Promise.all([run(clean, 'scan', site.origin + '/stay'), run(clean, 'scan', site.origin + '/blank'), run(hidden, 'scan', site.origin + '/stay'),
    run(framed, 'scan', site.origin + '/framed')]);
  site.close();
  assert.equal(good.code, 1, good.out);
  assert.match(good.out, /✓ .*before an answer[\s\S]*✗ .*after "Reject all"[\s\S]*not in the register: sessionStorage log/, 'the test page keeps a log that the register does not name');
  assert.equal(frames.out.match(/not in the register: localStorage hidden \(localhost\)/g)?.length, 2, frames.out);
  assert.deepEqual([blank.code, /nothing was checked/.test(blank.out)], [1, true]);
  assert.deepEqual([wrong.code, /not remembered/.test(wrong.out)], [1, true]);
});

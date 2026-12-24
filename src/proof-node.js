import {appendFile, mkdir, readFile, readdir, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {Readable} from 'node:stream';

const dayFile = /^(\d{4}-\d\d-\d\d)\.jsonl$/;
const filesIn = async folder => (await readdir(folder).catch(error => {if (error.code === 'ENOENT') return []; throw error})).filter(name => dayFile.test(name)).sort();

/** Deletes the files whose day has passed. Touches only files with a day as the name. */
export async function forgetOld(folder, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const old = (await filesIn(folder)).filter(name => dayFile.exec(name)[1] < today);
  for (const name of old) await unlink(path.join(folder, name));
  return old;
}

/** A `save` for proofHandler: one answer a line, in a file named after the last day it is kept. For a server with a disk that stays. */
export function saveTo(folder) {
  let cleaned;
  return async record => {
    await mkdir(folder, {recursive: true, mode: 0o700});
    // The new line comes first, so a line cut off by a crash never swallows the next answer.
    await appendFile(path.join(folder, record.keepUntil + '.jsonl'), '\n' + JSON.stringify(record), {mode: 0o600});
    const day = record.at.slice(0, 10);
    if (cleaned === day) return;
    cleaned = day;
    // The answer is already safe, so a problem here must not send it again.
    await Promise.all([writeFile(path.join(folder, '.gitignore'), '*\n', {flag: 'wx'}).catch(error => {if (error.code !== 'EEXIST') throw error}), forgetOld(folder)])
      .catch(error => console.error('Vanilice: old proofs were not deleted:', error));
  };
}

/** The handler for node:http and Express. Put it before anything that reads the body. */
export const nodeListener = handler => async (request, response) => {
  // Other methods get the same answer, and some of them cannot be put in a Request.
  const post = request.method === 'POST';
  const headers = Object.entries(request.headers).filter(([, value]) => typeof value === 'string');
  const {status, headers: replied} = await handler(new Request('http://localhost/', post ? {method: 'POST', headers, body: Readable.toWeb(request), duplex: 'half'} : {}));
  response.writeHead(status, {...Object.fromEntries(replied), ...(status >= 400 && {connection: 'close'})}).end();
};

/** The answer with this number and every other one of the same visitor that is linked to it, oldest first. */
export async function findProof(folder, id) {
  const names = await filesIn(folder);
  const found = new Map();
  const wanted = new Set([id]);
  // An answer names the one before it, so each round may lead one step further in both directions.
  for (let before = -1; before < found.size;) {
    before = found.size;
    for (const name of names) for (const line of (await readFile(path.join(folder, name), 'utf8')).split('\n')) {
      let record;
      // A line cut off by a crash is not an answer.
      try {record = JSON.parse(line)} catch {continue}
      if (found.has(record.id) || !(wanted.has(record.id) || found.has(record.previous))) continue;
      found.set(record.id, record);
      if (record.previous) wanted.add(record.previous);
    }
  }
  return found.has(id) ? [...found.values()].sort((a, b) => a.answered < b.answered ? -1 : 1) : [];
}

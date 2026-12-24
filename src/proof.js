import {idShape} from './answer.js';
import {loadRegister} from './node.js';

const most = 8192;
const actions = ['accept-all', 'reject-all', 'choose', 'embed'];
const keys = ['id', 'previous', 'answered', 'revision', 'language', 'action', 'gpc', 'granted'];

/**
 * Reads what a browser sent. Gives a record, or the status to refuse it with: 400 for anything that the banner could not have sent,
 * 409 for a revision that this server does not know yet. `at` is the server's own time, `answered` is what the clock of the visitor said.
 */
function readProof(text, registers, days) {
  const now = new Date();
  let sent;
  try {sent = JSON.parse(text)} catch {return 400}
  if (sent === null || typeof sent !== 'object' || Object.keys(sent).some(key => !keys.includes(key))) return 400;
  const {id, previous, answered, revision, language, action, gpc, granted} = sent;
  const register = registers.get(revision);
  if (Number.isInteger(revision) && revision > 0 && !register) return 409;
  if (!register || !idShape.test(id) || typeof id !== 'string' || !(previous === undefined || (typeof previous === 'string' && idShape.test(previous) && previous !== id))) return 400;
  // A record can come days later, when the server was down. A clock that is a day ahead is as much as a browser is believed.
  const said = typeof answered === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(answered) ? Date.parse(answered) : NaN;
  if (!(said <= now.getTime() + 86400_000 && said > now.getTime() - (register.rememberDays + 1) * 86400_000)) return 400;
  if (!register.languages.includes(language) || !actions.includes(action) || typeof gpc !== 'boolean' || !Array.isArray(granted)) return 400;
  const on = register.categories.filter(category => granted.includes(category.id));
  const possible = register.categories.filter(category => !(category.gpc && gpc));
  const required = register.categories.filter(category => category.required);
  if (on.length !== granted.length || !on.every(category => possible.includes(category)) || !required.every(category => on.includes(category))) return 400;
  if ((action === 'accept-all' && on.length !== possible.length) || (action === 'reject-all' && on.length !== required.length)) return 400;
  // The term that the visitor read, also when the site has another one by now.
  const keepUntil = new Date(now.getTime() + (register.proof?.keepDays ?? days) * 86400_000).toISOString().slice(0, 10);
  return {id, ...(previous && {previous}), at: now.toISOString(), keepUntil, answered, revision, language, action, gpc,
    granted: on.map(category => category.id), refused: register.categories.filter(category => !on.includes(category)).map(category => category.id)};
}

async function bodyOf(request) {
  if (Number(request.headers.get('content-length')) > most) return null;
  const parts = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > most) return null;
    parts.push(part);
  }
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
}

/**
 * The address in `proof.url`: takes a web Request and gives a Response, as Astro, Next.js, SvelteKit, Vercel, Bun and Deno expect.
 * `save(record)` puts the record where you want it, until the day `keepUntil`. `older` holds earlier registers, for pages that were opened before a change.
 * The address is open to everyone, like the banner. So it takes only answers that the banner could give, and only so many a minute.
 */
export function proofHandler(raw, {save, older = [], perMinute = 600}) {
  const register = loadRegister(raw);
  if (!register.proof) throw new Error('The register has no "proof"');
  if (typeof save !== 'function') throw new Error('proofHandler needs save(record)');
  const registers = new Map([...older.map(loadRegister), register].map(one => [one.revision, one]));
  let [minute, count] = [0, 0];
  return async request => {
    const reply = (status, headers) => new Response(null, {status, headers: {'cache-control': 'no-store', ...headers}});
    if (request.method !== 'POST') return reply(405, {allow: 'POST'});
    // Another site cannot send JSON here without a permission that is never given. The browser also says where a request comes from.
    if (!['same-origin', null].includes(request.headers.get('sec-fetch-site'))) return reply(403);
    if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return reply(415);
    const text = await bodyOf(request).catch(() => '');
    if (text === null) return reply(413);
    const record = readProof(text, registers, register.proof.keepDays);
    if (typeof record === 'number') return reply(record);
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) [minute, count] = [now, 0];
    if (++count > perMinute) return reply(429);
    try {await save(record)} catch (error) {
      console.error('Vanilice: a proof was not saved:', error);
      return reply(500);
    }
    return reply(204);
  };
}

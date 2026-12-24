// The remembered answer: which optional categories were allowed, when, and for which revision of the register.

/** The number of an answer: 32 random hexadecimal digits. */
export const idShape = /^[0-9a-f]{32}$/;

function stored(register, document) {
  const part = document.cookie.split(/;\s*/).find(piece => piece.startsWith(register.cookieName + '='));
  return part && JSON.parse(decodeURIComponent(part.slice(register.cookieName.length + 1)));
}

/** The number of the last answer, also when it was given to an earlier revision and no longer counts. */
export function lastNumber(register, document) {
  try {
    const {id} = stored(register, document);
    return idShape.test(id) ? id : undefined;
  } catch {}
}

export function readAnswer(register, document, now = Date.now()) {
  try {
    const answer = stored(register, document);
    if (!answer) return null;
    const optional = register.categories.filter(category => !category.required).map(({id}) => id);
    const valid = answer?.v === 1 && answer.revision === register.revision && Number.isFinite(answer.at)
      && answer.at <= now + 86400_000 && now < answer.at + register.rememberDays * 86400_000
      && Array.isArray(answer.allowed) && answer.allowed.every(id => optional.includes(id));
    return valid ? {v: 1, revision: answer.revision, at: answer.at, allowed: [...new Set(answer.allowed)], ...(idShape.test(answer.id) && {id: answer.id})} : null;
  } catch {return null}
}

/** Says whether the answer was really kept: a browser may ignore the write without an error. */
export function writeAnswer(register, {document, location}, answer) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  try {
    const value = encodeURIComponent(JSON.stringify(answer));
    document.cookie = `${register.cookieName}=${value}; Max-Age=${register.rememberDays * 86400}; Path=/; SameSite=Lax${secure}`;
  } catch {return false}
  const stored = readAnswer(register, document);
  return stored !== null && stored.at === answer.at && stored.allowed.join() === answer.allowed.join();
}

export function forgetAnswer(register, {document}) {
  try {document.cookie = `${register.cookieName}=; Max-Age=0; Path=/; SameSite=Lax`} catch {}
}

export const locked = (category, gpc) => category.gpc && gpc;

/** What is on right now. The browser signal wins over a stored or a new "yes". */
export function grantedBy(register, answer, gpc) {
  return register.categories.filter(category => category.required || (!locked(category, gpc) && Boolean(answer?.allowed.includes(category.id)))).map(({id}) => id);
}

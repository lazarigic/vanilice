import {consentScope} from './register.js';

export const snapshot = (register, raw) => ({revision: register.revision, scope: consentScope(register), register: raw});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Visitors agreed to one exact list. `kept` is the saved snapshot of the same revision, or undefined. */
export function compareRevision(register, raw, kept) {
  if (!kept) return {state: 'new'};
  if (!same(kept.scope, consentScope(register))) return {state: 'changed'};
  return {state: same(kept.register, raw) ? 'same' : 'reworded'};
}

import {proofShelf} from './register.js';

/**
 * Sends each answer to the site's own server. `keepalive` lets it finish when the page closes, but a browser may still drop it
 * on a reload. So a record waits in localStorage until the server has it, and every page tries again. The same record may arrive
 * twice, with the same number. Each one has a key of its own, away from the answer: a late reply here can never touch what the visitor chose.
 */
export function createProof(register, browser) {
  const shelf = proofShelf(register);
  // Not relative to the page: a <base> element could point to another site.
  const url = new URL(register.proof.url, browser.location.origin).href;
  const sending = new Set();
  const forget = key => {try {browser.localStorage.removeItem(key)} catch {}};

  async function send(record) {
    if (sending.has(record.id)) return;
    sending.add(record.id);
    try {
      const {ok, status} = await browser.fetch(url, {method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error', keepalive: true,
        headers: {'content-type': 'application/json'}, body: JSON.stringify(record)});
      if (!ok) console.error(`Vanilice: ${register.proof.url} answered ${status}, so the proof of an answer was not saved`);
      // 400 means that no server will ever take this record. Anything else may be repaired.
      if (ok || status === 400) forget(shelf + record.id);
    } catch {} finally {sending.delete(record.id)}
  }

  return {
    save(record) {
      try {browser.localStorage.setItem(shelf + record.id, JSON.stringify(record))} catch {}
      send(record);
    },
    sendWaiting() {
      let keys = [];
      try {keys = Object.keys(browser.localStorage).filter(key => key.startsWith(shelf))} catch {}
      for (const key of keys) {
        let record;
        try {record = JSON.parse(browser.localStorage.getItem(key))} catch {}
        // The server knows the term of each revision and says when a record is too old. No term is longer than 365 days.
        if (Date.parse(record?.answered) > Date.now() - 366 * 86400_000) send(record);
        else forget(key);
      }
    },
  };
}

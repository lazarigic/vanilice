import {forgetAnswer, grantedBy, locked, readAnswer, writeAnswer} from './answer.js';
import {clearStores} from './clear.js';
import {createDialog} from './dialog.js';
import {loadRegister, signals} from './register.js';

const inert = {granted: () => false, open() {}, reset() {}, language: undefined};
let running;

function consentCommands(browser) {
  // Google reads `arguments` objects here, not arrays.
  function command() {
    browser.dataLayer = browser.dataLayer || [];
    browser.dataLayer.push(arguments);
  }
  const denied = Object.fromEntries(signals.map(signal => [signal, 'denied']));
  return {
    initial: () => command('consent', 'default', {...denied, security_storage: 'granted'}),
    update(register, granted) {
      const on = register.categories.filter(({id}) => granted.includes(id)).flatMap(({consentMode}) => consentMode);
      command('consent', 'update', {...denied, ...Object.fromEntries(on.map(signal => [signal, 'granted']))});
    },
  };
}

function loadGtm(browser, id) {
  if (!/^GTM-[A-Z0-9]+$/.test(id)) return console.error(`Vanilice: "${id}" is not a Tag Manager id`);
  browser.dataLayer = browser.dataLayer || [];
  browser.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
  const script = browser.document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtm.js?id=' + id;
  browser.document.head.append(script);
}

/**
 * Starts consent on this page. Everything up to loading Tag Manager happens before this returns.
 * If anything is wrong with the register, everything optional stays off and Tag Manager is not loaded.
 */
export function start(raw, options = {}) {
  if (typeof window === 'undefined') return inert;
  if (running) return running;
  const browser = window;
  const {document} = browser;
  const {banner = true, consentMode = true, reloadOnWithdrawal = true, gtm, onDecision, onReceipt} = options;
  const google = consentMode ? consentCommands(browser) : null;
  google?.initial();

  let register;
  try {register = loadRegister(raw)} catch (error) {
    console.error('Vanilice: ' + error.message);
    return inert;
  }
  const {languages} = register;
  const wanted = options.language ?? document.documentElement.lang;
  const language = languages.find(tag => tag === wanted) ?? languages.find(tag => wanted.toLowerCase().startsWith(tag.toLowerCase() + '-'))
    ?? languages.find(tag => wanted && tag.toLowerCase().startsWith(wanted.toLowerCase() + '-')) ?? languages[0];
  const gpc = () => browser.navigator.globalPrivacyControl === true;
  const required = register.categories.filter(category => category.required).map(({id}) => id);
  const askable = () => register.categories.filter(category => !category.required && !locked(category, gpc()));

  let granted = required;
  let gtmLoaded = false;
  let leaving = false;
  let dialog;
  const call = (handler, value) => {
    try {handler?.(value)} catch (error) {console.error('Vanilice: a handler failed', error)}
  };

  function apply(next, fresh) {
    if (leaving) return;
    const withdrawn = granted.filter(id => !next.includes(id));
    granted = next;
    google?.update(register, granted);
    clearStores(register, granted, browser);
    call(onDecision, {granted: [...granted], fresh, withdrawn});
    // A script that already runs cannot be taken back, only left behind with the page.
    if (withdrawn.length && reloadOnWithdrawal) {
      leaving = true;
      browser.location.reload();
      return;
    }
    tagManager();
  }
  function tagManager() {
    if (gtmLoaded || !gtm?.id || leaving) return;
    if (gtm.load !== 'always' && !register.categories.some(({id, required, consentMode}) => !required && consentMode.length && granted.includes(id))) return;
    gtmLoaded = true;
    loadGtm(browser, gtm.id);
  }

  const channel = typeof browser.BroadcastChannel === 'function' ? new browser.BroadcastChannel('vanilice:' + register.cookieName) : null;

  function decide(chosen, action) {
    const allowed = askable().map(({id}) => id).filter(id => chosen.includes(id));
    const answer = {v: 1, revision: register.revision, at: Date.now(), allowed};
    const kept = writeAnswer(register, browser, answer);
    // An answer that cannot be remembered cannot be proven or withdrawn later, so it opens nothing.
    if (!kept) forgetAnswer(register, browser);
    const next = grantedBy(register, kept ? answer : null, gpc());
    if (kept) {
      channel?.postMessage('changed');
      call(onReceipt, {id: receiptId(browser), at: new Date(answer.at).toISOString(), revision: register.revision, language, action, gpc: gpc(),
        granted: next, refused: register.categories.map(({id}) => id).filter(id => !next.includes(id))});
    }
    apply(next, true);
    if (kept || !allowed.length) dialog.finish();
    else dialog.warn();
  }

  const whenReady = run => document.body ? run() : document.addEventListener('DOMContentLoaded', run, {once: true});
  const ask = () => {
    if (banner && !leaving && askable().length) whenReady(() => {if (!readAnswer(register, document)) dialog.showBanner()});
  };

  function currentAnswer() {
    const answer = readAnswer(register, document);
    // A "yes" given before the browser signal was turned on does not come back when the signal is turned off.
    const allowed = answer?.allowed.filter(id => askable().some(category => category.id === id));
    if (!answer || allowed.length === answer.allowed.length) return answer;
    const lowered = {...answer, allowed};
    if (!writeAnswer(register, browser, lowered)) forgetAnswer(register, browser);
    return lowered;
  }

  // Another tab, an expired answer, deleted cookies or a changed browser signal: what is stored decides, not what this tab remembers.
  function reconcile() {
    if (leaving) return;
    const answer = currentAnswer();
    const next = grantedBy(register, answer, gpc());
    if (next.join() !== granted.join()) apply(next, false);
    // The other tab may have stored something in the meantime.
    else clearStores(register, granted, browser);
    if (answer) dialog.hideBanner();
    else ask();
  }

  const stored = currentAnswer();
  granted = grantedBy(register, stored, gpc());
  clearStores(register, granted, browser);
  if (stored) {
    google?.update(register, granted);
    call(onDecision, {granted: [...granted], fresh: false, withdrawn: []});
  }
  tagManager();

  dialog = createDialog({register, language, document, decide, askable, granted: () => granted, isLocked: category => locked(category, gpc())});
  if (!stored) ask();

  document.addEventListener('click', event => {
    const opener = event.target?.closest?.('[data-vanilice-open]');
    if (!opener) return;
    event.preventDefault();
    dialog.open();
  });
  channel?.addEventListener('message', reconcile);
  document.addEventListener('visibilitychange', () => {if (document.visibilityState === 'visible') reconcile()});
  browser.addEventListener('pageshow', event => {if (event.persisted) reconcile()});
  setInterval(reconcile, 60_000);

  running = {
    language,
    granted: id => granted.includes(id),
    open: () => whenReady(dialog.open),
    reset() {
      forgetAnswer(register, browser);
      channel?.postMessage('changed');
      reconcile();
    },
  };
  return running;
}

function receiptId({crypto}) {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

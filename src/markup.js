import {dress, maker} from './dom.js';
import {hostMatches} from './register.js';
import {fill} from './words.js';

const blockedScript = 'script[data-vanilice]';
const blockedFrame = 'iframe[data-vanilice]';
const blocked = `${blockedScript}, ${blockedFrame}`;

/**
 * Scripts and frames that the page itself marks with a category:
 *   <script type="text/plain" data-vanilice="analytics">…</script>
 *   <iframe data-vanilice="marketing" data-src="https://…"></iframe>
 * They wait until `isOn(category)`. `refresh` is called after every answer and when the page grows.
 */
export function createMarkup({register, language, document, theme, isOn, isLocked, paused, allow, settings}) {
  const text = register.text[language];
  const make = maker(document);
  const reported = new WeakSet();
  const placeholders = new Map();
  const shown = new Map();
  const ran = new WeakSet();
  let busy = false;

  function complain(element, message) {
    if (!reported.has(element)) console.error('Vanilice: ' + message, element);
    reported.add(element);
  }
  function categoryOf(element) {
    const id = element.dataset.vanilice;
    const category = register.categories.find(category => category.id === id);
    if (!category) complain(element, `there is no category "${id}" in the register, so this never runs`);
    return category;
  }

  /**
   * Runs a copy, because the browser never runs a script that was once inert. The original stays, so a page that manages
   * its own elements still finds it. Resolves when the next one may run.
   */
  function run(old) {
    const script = document.createElement('script');
    for (const {name, value} of old.attributes) if (!['type', 'data-type', 'data-vanilice'].includes(name)) script.setAttribute(name, value);
    // The browser hides the nonce from the attribute.
    if (old.nonce) script.nonce = old.nonce;
    script.type = old.dataset.type === 'module' ? 'module' : 'text/javascript';
    script.async = old.hasAttribute('async');
    script.text = old.text;
    // Inline scripts say nothing when they are done: a plain one is, and a module runs a moment later, as everywhere on the web.
    // `nomodule` is skipped by the browser without a word.
    const done = script.src && !script.async && !script.noModule && new Promise(resolve => ['load', 'error'].forEach(event => script.addEventListener(event, resolve)));
    ran.add(old);
    old.removeAttribute('id');
    old.after(script);
    return done;
  }
  async function runScripts() {
    if (busy) return;
    busy = true;
    const next = () => !paused() && [...document.querySelectorAll(blockedScript)].find(script => {
      if (ran.has(script)) return false;
      if (script.type !== 'text/plain') return complain(script, 'without type="text/plain" the browser runs this at once');
      const category = categoryOf(script);
      return category && isOn(category.id);
    });
    // Looked up again each time: the answer may change while a script loads.
    for (let script = next(); script; script = next()) await run(script);
    busy = false;
  }

  function addressOf(frame) {
    try {
      const url = new URL(frame.dataset.src, document.baseURI);
      if (frame.dataset.src?.trim() && /^https?:$/.test(url.protocol)) return url;
    } catch {}
    complain(frame, 'data-src must be a web address');
  }
  function hold(frame, category, url) {
    const off = isLocked(category);
    const service = register.services.find(({category: id, hosts}) => id === category.id && hosts.some(host => hostMatches(host, url.hostname)));
    const button = (label, part, onclick) => make('button', {type: 'button', part: 'button ' + part, className: part, onclick}, label);
    const host = make('div', {className: 'vanilice-embed', lang: language});
    dress(host, make, theme).append(make('div', {part: 'embed', className: 'embed'},
      make('p', {part: 'embed-text'}, off ? text.gpc : fill(text.embedText, {service: service?.name ?? url.hostname, purpose: text.categories[category.id].short})),
      make('div', {part: 'buttons', className: 'buttons'},
        !off && button(text.embedButton, 'accept', () => {
          allow(category.id);
          if (shown.has(frame)) frame.focus();
        }),
        button(text.settings, 'settings', settings))));
    // The placeholder takes the room of the frame, also where the page lays the frame over a box with a fixed shape.
    const {offsetWidth, offsetHeight, parentElement} = frame;
    if (/absolute|fixed/.test(getComputedStyle(frame).position)) Object.assign(host.style, {position: 'absolute', inset: '0'});
    else {
      host.style.minHeight = offsetHeight + 'px';
      if (offsetWidth && offsetWidth < parentElement.clientWidth) host.style.maxWidth = offsetWidth + 'px';
    }
    placeholders.set(frame, {host, off, display: frame.style.display});
    frame.before(host);
    frame.style.setProperty('display', 'none', 'important');
  }
  function release(frame) {
    const {host, display} = placeholders.get(frame);
    host.remove();
    frame.style.display = display;
    placeholders.delete(frame);
  }
  /** Empties frames that lost their permission, and those the page took out: put back, they are asked about again. */
  function revoke() {
    for (const [frame, id] of shown) if (!frame.isConnected || !isOn(id)) {
      shown.delete(frame);
      frame.removeAttribute('src');
      frame.contentWindow?.location.replace('about:blank');
    }
  }
  function frames() {
    revoke();
    for (const frame of placeholders.keys()) if (!frame.isConnected) release(frame);
    for (const frame of document.querySelectorAll(blockedFrame)) {
      const category = categoryOf(frame);
      if (!category) continue;
      if (!shown.has(frame) && frame.hasAttribute('src')) {
        complain(frame, 'with src the browser loads this at once: use data-src');
        continue;
      }
      const url = addressOf(frame);
      if (!url) continue;
      if (isOn(category.id)) {
        if (placeholders.has(frame)) release(frame);
        if (!shown.has(frame)) frame.src = url.href;
        shown.set(frame, category.id);
        continue;
      }
      const held = placeholders.get(frame);
      if (held && held.off !== isLocked(category)) release(frame);
      if (!placeholders.has(frame)) hold(frame, category, url);
    }
  }

  const refresh = () => {
    if (paused()) return;
    frames();
    runScripts();
  };
  return {
    refresh, revoke,
    /** Pages that draw themselves later: only a change that brings something marked, or takes a waiting frame away, costs more than a look. */
    watch() {
      new MutationObserver(records => {
        const gone = [...placeholders.keys(), ...shown.keys()].some(frame => !frame.isConnected);
        if (gone || records.some(({addedNodes}) => [...addedNodes].some(node => node.nodeType === 1 && (node.matches(blocked) || node.querySelector(blocked))))) refresh();
      }).observe(document.documentElement, {childList: true, subtree: true});
      refresh();
    },
  };
}

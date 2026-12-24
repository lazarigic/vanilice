import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import serbian from '../src/languages/sr-Latn.js';
import {proofHandler} from '../src/proof.js';
import {nodeListener} from '../src/proof-node.js';
import {fixture} from './fixture.js';

const file = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const html = (body, {lang = 'en', head = ''} = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title>${head}</head><body>${body}</body></html>`;
export const register = {current: fixture()};

/** What the site kept as proof, and how many times it fails first. */
export const proofs = {kept: [], failures: 0};
/** The options of /look. */
export const look = {current: '{}'};
// What a page author writes. Every script says its name, so the order can be read.
const marked = `<script>window.ran = []</script>
  <script type="text/plain" data-vanilice="analytics" src="https://cdn.example/slow.js" crossorigin="anonymous" id="first"></script>
  <script type="text/plain" data-vanilice="analytics">ran.push('inline')</script>
  <script type="text/plain" data-vanilice="analytics" data-type="module">ran.push('module ' + (document.currentScript === null))</script>
  <script type="text/plain" data-vanilice="analytics" src="https://cdn.example/missing.js"></script>
  <script type="text/plain" data-vanilice="analytics" src="https://cdn.example/defer.js" defer></script>
  <script type="text/plain" data-vanilice="marketing">ran.push('ads')</script>
  <script type="text/plain" data-vanilice="necessary">ran.push('necessary')</script>
  <script type="text/plain" data-vanilice="typo">ran.push('typo')</script>
  <iframe data-vanilice="marketing" data-src="https://video.example/watch" title="Video" width="280" height="200"></iframe>
  <div id="wide" style="position:relative;width:300px;height:180px"><iframe data-vanilice="marketing" data-src="https://ads.example/map" title="Map" style="position:absolute;inset:0;width:100%;height:100%"></iframe></div>
  <iframe data-vanilice="marketing" data-src="javascript:parent.ran.push('javascript')" title="Bad"></iframe>`;

/** Pages: / after consent, /advanced at once, /module as an ES module, /cookies/ without a banner, /sr in Serbian, /blank. */
export async function serve() {
  const start = options => `<script src="/dist/vanilice.js"></script><script src="/dist/vanilice.sr-Latn.js"></script><script src="/register.js"></script><script>
    window.calls = []; window.receipts = [];
    window.consent = Vanilice.start(cookieRegister, {onDecision(decision) {calls.push(decision); sessionStorage.setItem('log', (sessionStorage.getItem('log') || '') + JSON.stringify(decision) + '\\n')}, onReceipt: receipt => receipts.push(receipt), ...${options}});
    window.first = JSON.stringify(Array.from(window.dataLayer || [], entry => entry.length ? Array.from(entry) : entry.event));</script>`;
  const body = '<h1>Page</h1><button data-vanilice-open><span>Choices</span></button>';
  const pages = {
    '/': () => html(body, {head: start(`{gtm: {id: 'GTM-TEST1'}}`)}),
    '/advanced': () => file('examples/consent-mode-advanced.html'),
    '/after': () => file('examples/after-consent.html'),
    '/stay': () => html(body, {head: start('{reloadOnWithdrawal: false}')}),
    '/cookies/': () => html(body, {head: start('{banner: false}')}),
    '/sr': () => html(body, {lang: 'sr-Latn', head: start('{}')}),
    '/module': () => html(body + `<script type="module">import {start} from '/dist/vanilice.mjs'; import serbian from '/dist/vanilice.sr-Latn.mjs'; const register = await (await fetch('/register.json')).json(); window.calls = []; window.consent = start(register, {words: {'sr-Latn': serbian}, consentMode: false, onDecision: decision => calls.push(decision)});</script>`),
    '/csp': () => html(body, {head: start('{}')}),
    '/framed': () => html(body + `<iframe src="http://localhost:${server.address().port}/frame"></iframe><iframe sandbox srcdoc="x"></iframe>`, {head: `<script src="/dist/vanilice.js"></script><script src="/dist/vanilice.sr-Latn.js"></script><script src="/register.js"></script><script>Vanilice.start(cookieRegister)</script>`}),
    '/frame': () => html(`<script>localStorage.setItem('hidden', '1')</script>`),
    '/marked': () => html(body + marked, {head: start('{}')}),
    '/marked-stay': () => html(body + marked, {head: start('{reloadOnWithdrawal: false}')}),
    '/startup': () => html(body + `<script>window.ran = []; document.cookie = 'vanilice=' + encodeURIComponent(JSON.stringify({v: 1, revision: 1, at: Date.now(), allowed: ['analytics', 'marketing']})) + '; path=/'</script>
      <script type="text/plain" data-vanilice="analytics">ran.push('first'); const frame = document.createElement('iframe'); frame.title = 'Late'; frame.dataset.vanilice = 'marketing'; frame.dataset.src = 'https://video.example/watch'; document.body.append(frame)</script>
      <script type="text/plain" data-vanilice="analytics" nomodule src="https://cdn.example/old.js"></script>
      <script type="text/plain" data-vanilice="analytics" src="https://cdn.example/new.js" onload="ran.push('its own onload')"></script>
      <iframe data-vanilice="marketing" title="Empty" data-src=" "></iframe>`, {head: start('{}')}),
    '/ended': () => html(body + marked + `<script>document.cookie = 'vanilice=; Max-Age=0; path=/'</script>`, {head: start('{}')}),
    '/nonce': () => html(body + `<script type="text/plain" data-vanilice="analytics" nonce="abc">ran.push('nonce')</script><script type="text/plain" data-vanilice="analytics">ran.push('no nonce')</script>`,
      {head: start('{}').replaceAll('<script', '<script nonce="abc"') + '<script nonce="abc">window.ran = []</script>'}),
    '/look': () => html(body, {head: start(look.current)}),
    '/plain': () => file('examples/plain.html'),
    '/blank': () => html('<p>blank</p>'),
  };
  const server = createServer((request, response) => {
    const {pathname} = new URL(request.url, 'http://x');
    const send = (type, content, headers = {}) => response.writeHead(200, {'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', ...headers}).end(content);
    if (/^\/vanilice[\w.-]*\.js$/.test(pathname)) return send('text/javascript', file('dist' + pathname));
    if (pathname.startsWith('/dist/')) return send('text/javascript', file(pathname.slice(1)));
    if (pathname === '/register.js') return send('text/javascript', 'window.cookieRegister = ' + JSON.stringify(register.current) + ';window.VaniliceWords = window.VaniliceWords || {"sr-Latn": ' + JSON.stringify(serbian) + '}');
    if (pathname === '/api/consent') {
      if (proofs.failures-- > 0) return response.writeHead(503).end();
      return nodeListener(proofHandler(register.current, {save: record => proofs.kept.push(record)}))(request, response);
    }
    if (pathname === '/register.json') return send('application/json', JSON.stringify(register.current));
    if (pages[pathname]) return send('text/html', pages[pathname](), pathname === '/nonce' ? {'content-security-policy': "script-src 'self' 'nonce-abc'"} : pathname === '/csp' ? {'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'"} : {});
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close()};
}

/** A clean visitor. Google is answered here, so nothing leaves the computer. */
export async function visitor(browser, {gpc = false, noCookies = false, ...options} = {}) {
  const context = await browser.newContext(options);
  const outside = [];
  await context.route(url => url.hostname !== '127.0.0.1', route => {
    const url = new URL(route.request().url());
    outside.push(url.href);
    if (url.hostname === 'cdn.example') return url.pathname === '/missing.js' ? route.abort() : new Promise(resolve => setTimeout(resolve, url.pathname === '/slow.js' ? 300 : 0))
      .then(() => route.fulfill({contentType: 'text/javascript', headers: {'access-control-allow-origin': '*'}, body: `ran.push('${url.pathname}')`}));
    if (route.request().resourceType() === 'document') return route.fulfill({contentType: 'text/html', body: '<p>from outside</p>'});
    return route.fulfill({contentType: 'text/javascript', body: `window.gtmRan = Array.from(dataLayer, entry => entry.length ? Array.from(entry) : entry.event); document.cookie = '_ga=1; path=/';`});
  });
  if (gpc) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get: () => true, configurable: true}));
  if (noCookies) await context.addInitScript(() => Object.defineProperty(Document.prototype, 'cookie', {get: () => '', set() {}, configurable: true}));
  context.setDefaultTimeout(6000);
  return {context, outside, page: await context.newPage()};
}
export const banner = page => page.locator('#vanilice section');
export const dialog = page => page.locator('#vanilice dialog');

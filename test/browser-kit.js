import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {fixture} from './fixture.js';

const file = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const html = (body, {lang = 'en', head = ''} = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title>${head}</head><body>${body}</body></html>`;
export const register = {current: fixture()};

/** Pages: / after consent, /advanced at once, /module as an ES module, /cookies/ without a banner, /sr in Serbian, /blank. */
export async function serve() {
  const start = options => `<script src="/dist/vanilice.js"></script><script src="/register.js"></script><script>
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
    '/module': () => html(body + `<script type="module">import {start} from '/dist/vanilice.mjs'; const register = await (await fetch('/register.json')).json(); window.calls = []; window.consent = start(register, {consentMode: false, onDecision: decision => calls.push(decision)});</script>`),
    '/csp': () => html(body, {head: start('{}')}),
    '/framed': () => html(body + `<iframe src="http://localhost:${server.address().port}/frame"></iframe><iframe sandbox srcdoc="x"></iframe>`, {head: `<script src="/dist/vanilice.js"></script><script src="/register.js"></script><script>Vanilice.start(cookieRegister)</script>`}),
    '/frame': () => html(`<script>localStorage.setItem('hidden', '1')</script>`),
    '/blank': () => html('<p>blank</p>'),
  };
  const server = createServer((request, response) => {
    const {pathname} = new URL(request.url, 'http://x');
    const send = (type, content, headers = {}) => response.writeHead(200, {'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', ...headers}).end(content);
    if (pathname.startsWith('/dist/')) return send('text/javascript', file(pathname.slice(1)));
    if (pathname === '/register.js') return send('text/javascript', 'window.cookieRegister = ' + JSON.stringify(register.current));
    if (pathname === '/register.json') return send('application/json', JSON.stringify(register.current));
    if (pages[pathname]) return send('text/html', pages[pathname](), pathname === '/csp' ? {'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'"} : {});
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
    outside.push(route.request().url());
    return route.fulfill({contentType: 'text/javascript', body: `window.gtmRan = Array.from(dataLayer, entry => entry.length ? Array.from(entry) : entry.event); document.cookie = '_ga=1; path=/';`});
  });
  if (gpc) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get: () => true, configurable: true}));
  if (noCookies) await context.addInitScript(() => Object.defineProperty(Document.prototype, 'cookie', {get: () => '', set() {}, configurable: true}));
  return {context, outside, page: await context.newPage()};
}
export const banner = page => page.locator('#vanilice section');
export const dialog = page => page.locator('#vanilice dialog');

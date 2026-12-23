import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {after, before, describe, test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const root = fileURLToPath(new URL('../docs/', import.meta.url));
const types = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};

describe('the landing page', {concurrency: 4}, () => {
  let browser, server, origin;
  before(async () => {
    server = createServer((request, response) => {
      const name = path.join(root, path.normalize(new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
      try {
        const content = readFileSync(name);
        response.writeHead(200, {'content-type': types[path.extname(name)] ?? 'text/plain'}).end(content);
      } catch {response.writeHead(404).end()}
    });
    [browser] = await Promise.all([chromium.launch(), new Promise(resolve => server.listen(0, '127.0.0.1', resolve))]);
    origin = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {server.close(); await browser.close()});
  const visit = async (width, options = {}) => {
    const context = await browser.newContext({viewport: {width, height: 900}, ...options});
    const page = await context.newPage();
    const [errors, hosts] = [[], new Set()];
    page.on('console', message => {if (message.type() === 'error') errors.push(message.text())});
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => hosts.add(new URL(request.url()).origin));
    await page.goto(origin + '/', {waitUntil: 'load'});
    await page.locator('#vanilice-model section').waitFor();
    return {context, page, errors, hosts};
  };

  for (const width of [1440, 1000, 390, 320]) test(`fits ${width}, without errors, storage or other hosts`, async () => {
    const {context, page, errors, hosts} = await visit(width);
    // Answering in both demos keeps nothing either.
    await page.locator('#vanilice section .accept').click();
    await page.locator('#vanilice-model section .accept').click();
    assert.match(await page.locator('#look-said').innerText(), /^Allowed: statistics and advertising\./);
    const state = await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.cookie, localStorage.length, sessionStorage.length]);
    assert.deepEqual([state, errors, [...hosts]], [[true, '', 0, 0], [], [origin]]);
    await context.close();
  });

  test('what the fitting room shows is what it gives to copy', async () => {
    const {context, page} = await visit(1440, {colorScheme: 'dark'});
    const code = id => page.locator(id).evaluate(node => node.textContent);
    const button = () => page.locator('#vanilice-model .accept').first().evaluate(node => {const {color, backgroundColor} = getComputedStyle(node); return [backgroundColor, color]});
    assert.equal(await page.locator('#look-own').isVisible(), false);
    await page.getByLabel('Ink').check();
    await page.getByLabel('Right corner').check();
    assert.match(await code('#look-js'), /theme: 'ink',\s+position: 'bottom-right'/);
    assert.equal(await page.locator('#look-own').isVisible(), false, 'a theme alone needs no CSS');
    await page.locator('[name=accent]').fill('#ffd400');
    assert.match(await code('#look-css'), /^:root \{\n  --vanilice-accent: #ffd400;\n  --vanilice-accent-text: #111111;\n\}$/);
    assert.deepEqual(await button(), ['rgb(255, 212, 0)', 'rgb(17, 17, 17)']);
    assert.match(await page.locator('#contrast').innerText(), /buttons are hard to see/);
    await page.locator('[name=text]').fill('#cccccc');
    assert.match(await page.locator('#contrast').innerText(), /text is hard to read/);
    await page.getByLabel('As the system').check();
    assert.deepEqual(await button(), ['rgb(243, 185, 164)', 'rgb(43, 21, 16)'], 'the dark theme on a dark system, without the old colours');
    assert.equal(await page.locator('#look-own').isVisible(), false);
    await context.close();
  });
});

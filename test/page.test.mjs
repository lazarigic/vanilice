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

  // The letters of the brand once lay over the menu and took every click.
  for (const width of [1440, 390]) test(`every link and button can be clicked at ${width}`, async () => {
    const {context, page} = await visit(width, {reducedMotion: 'reduce'});
    const controls = page.locator('a:visible:not(.skip), button:visible, input:visible, select:visible');
    const count = await controls.count();
    assert.ok(count > 40, `only ${count} controls`);
    for (let i = 0; i < count; i++) await controls.nth(i).click({trial: true, timeout: 2000});
    for (const [name, id] of [['Try it', 'try'], ['Themes', 'look'], ['Laws', 'laws'], ['Get started', 'start']]) {
      await page.locator('nav').getByRole('link', {name}).click();
      const top = await page.locator('#' + id).evaluate(node => node.getBoundingClientRect().top);
      assert.ok(Math.abs(top) < 2, `${name} stops at ${top}`);
    }
    await page.locator('#vanilice section a').first().click();
    assert.match(await page.locator('#said').innerText(), /right below/);
    await page.locator('#vanilice-model section a').first().click();
    assert.match(await page.locator('#look-said').innerText(), /your own policy page/);
    await context.close();
  });

  for (const width of [1440, 390]) test(`the scroll plays the film at ${width}, both ways`, async () => {
    const {context, page, errors} = await visit(width);
    const at = (act, part) => page.evaluate(([act, part]) => {
      const {top, height} = document.querySelector(`.act.${act}`).getBoundingClientRect();
      scrollTo({top: scrollY + top + part * (height - innerHeight), behavior: 'instant'});
    }, [act, part]);
    const seen = async (act, part, words) => {
      await at(act, part);
      await page.waitForFunction(([act, words]) => {
        const node = document.querySelector(`.act.${act}`);
        const beats = [...node.querySelectorAll('.beat')].filter(beat => getComputedStyle(beat).opacity > .9);
        return !node.querySelector('canvas').hidden && beats.length === 1 && beats[0].textContent.includes(words);
      }, [act, words], {timeout: 8000});
      return page.locator(`.act.${act} canvas`).evaluate(node => node.toDataURL('image/webp', .2));
    };
    const closed = await seen('open', 0, 'from one file');
    await seen('open', .5, 'Your file');
    // The words do not wait for the picture, which has to be decoded first.
    await page.waitForFunction(closed => document.querySelector('.act.open canvas').toDataURL('image/webp', .2) !== closed, closed, {timeout: 8000});
    await seen('dress', .95, 'Dark chocolate');
    await seen('wait', .95, 'winds them up');
    await seen('law', .1, 'read the law');
    await seen('crowd', 1, 'bake your own');
    await page.locator('.act.crowd').getByRole('link', {name: 'Get started'}).click({trial: true});
    await seen('open', 0, 'from one file');
    await page.locator('.act.open .hero').getByRole('link', {name: 'Try it'}).click({trial: true});
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('on a small or a square screen nothing in the pinned pictures is cut off', async () => {
    for (const [width, height] of [[320, 454], [320, 568], [375, 553], [568, 320], [960, 768], [800, 640]]) {
      const {context, page} = await visit(width, {viewport: {width, height}});
      for (const [act, part] of [['open', 0], ['open', .5], ['open', .95], ['dress', .95], ['wait', .1], ['law', .95], ['crowd', 1]]) {
        await page.evaluate(([act, part]) => {
          const {top, height} = document.querySelector(`.act.${act}`).getBoundingClientRect();
          scrollTo({top: scrollY + top + part * (height - innerHeight), behavior: 'instant'});
        }, [act, part]);
        await page.waitForFunction(([act, part]) => {
          // The picture runs behind the scroll. Only what stands still is measured.
          if (Math.abs(document.querySelector(`.act.${act} .stage`).style.getPropertyValue('--at') - part) > .002) return false;
          const seen = [...document.querySelectorAll(`.act.${act} .beat`)].filter(beat => getComputedStyle(beat).opacity > .98);
          return seen.length === 1 && [...seen[0].querySelectorAll('h1, h2, p, li, a')].every(node => {
            const {top, bottom, height} = node.getBoundingClientRect();
            return !height || top >= 0 && bottom <= innerHeight;
          });
        }, [act, part], {timeout: 5000}).catch(() => assert.fail(`${act} at ${part} does not fit ${width}x${height}`));
      }
      await context.close();
    }
  });

  test('the menu that stepped aside comes back for the keyboard', async () => {
    const {context, page} = await visit(1440);
    await page.evaluate(() => document.querySelector('#start').scrollIntoView({behavior: 'instant'}));
    await page.waitForFunction(() => document.querySelector('nav').getBoundingClientRect().bottom <= 0);
    await page.evaluate(() => document.querySelector('nav a').focus({preventScroll: true}));
    await page.waitForFunction(() => document.querySelector('nav').getBoundingClientRect().top >= 0);
    await context.close();
  });

  test('the film stops when less motion is asked for on the open page', async () => {
    const {context, page} = await visit(1440);
    await page.waitForFunction(() => !document.querySelector('.act.open canvas').hidden);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.waitForFunction(() => !document.documentElement.classList.contains('film'));
    assert.deepEqual(await page.evaluate(() => ({
      canvases: [...document.querySelectorAll('canvas')].filter(node => !node.hidden).length,
      beats: [...document.querySelectorAll('.beat')].filter(node => getComputedStyle(node).opacity !== '1').length,
      styles: [...document.querySelectorAll('.beat, .stage')].filter(node => node.getAttribute('style')).length,
    })), {canvases: 0, beats: 0, styles: 0});
    await context.close();
  });

  test('the film stops in a window that becomes too low, and comes back from an error of the server', async () => {
    const context = await browser.newContext({viewport: {width: 390, height: 844}});
    const page = await context.newPage();
    let asked = 0;
    await page.route('**/open-small.bin', route => asked++ ? route.continue() : route.fulfill({status: 503}));
    await page.goto(origin);
    await page.waitForFunction(() => !document.querySelector('.act.open canvas').hidden, null, {timeout: 15000});
    assert.equal(asked, 2);
    await page.setViewportSize({width: 844, height: 280});
    await page.waitForFunction(() => !document.documentElement.classList.contains('film') && !document.querySelector('.beat.away'));
    await context.close();
  });

  test('a browser that cannot read the pictures keeps the first one and stops asking', async () => {
    const context = await browser.newContext({viewport: {width: 390, height: 844}});
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.asked = 0;
      window.createImageBitmap = () => {window.asked++; return Promise.reject(new Error('no AVIF'))};
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.asked >= 3);
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => window.asked);
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.asked), before);
    assert.ok(await page.locator('.act.open canvas').isHidden());
    await context.close();
  });

  test('with less motion the film is still pictures, and every word is on the page', async () => {
    const context = await browser.newContext({viewport: {width: 1000, height: 900}, reducedMotion: 'reduce'});
    const page = await context.newPage();
    const frames = [];
    page.on('request', request => {if (request.url().endsWith('.bin')) frames.push(request.url())});
    await page.goto(origin + '/', {waitUntil: 'load'});
    for (const beat of await page.locator('.beat').all()) {
      await beat.scrollIntoViewIfNeeded();
      assert.equal(await beat.evaluate(node => getComputedStyle(node).opacity), '1');
    }
    assert.deepEqual(frames, []);
    await context.close();
  });
});

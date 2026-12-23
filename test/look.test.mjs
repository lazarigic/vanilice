import assert from 'node:assert/strict';
import {after, before, describe, test} from 'node:test';
import {chromium} from 'playwright';
import {contrast} from '../src/contrast.js';
import {positions, themeNames, themes} from '../src/themes.js';
import {banner, dialog, look, serve, visitor} from './browser-kit.js';

const hex = color => color.startsWith('#') ? color : '#' + color.match(/[\d.]+/g).slice(0, 3).map(part => Math.round(part).toString(16).padStart(2, '0')).join('');

test('contrast is counted as WCAG does', () => {
  assert.equal(contrast('#000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#fff').toFixed(2), '4.48');
});

test('every theme: text and button words at 4.5:1, edges at 3:1', () => {
  for (const [name, {bg, text, accent, line, 'accent-text': accentText}] of Object.entries(themes)) {
    for (const [what, a, b, least] of [['text', text, bg, 4.5], ['button words', accentText, accent, 4.5], ['button on the banner', accent, bg, 3], ['edges and switches', line, bg, 3]]) {
      assert.ok(contrast(a, b) >= least, `${name}, ${what}: ${contrast(a, b).toFixed(2)}`);
    }
  }
});

describe('themes and positions on a page', () => {
  let browser, site;
  before(async () => {[browser, site] = await Promise.all([chromium.launch(), serve()])});
  after(async () => {site.close(); await browser.close()});
  const visit = async (options, visitorOptions) => {
    look.current = JSON.stringify(options);
    const here = await visitor(browser, visitorOptions);
    here.errors = [];
    here.page.on('console', message => {if (message.type() === 'error') here.errors.push(message.text())});
    await here.page.goto(site.origin + '/look');
    await banner(here.page).waitFor();
    return here;
  };
  const buttons = place => place.evaluate(node => ['reject', 'accept'].map(name => {
    const button = node.querySelector('.buttons .' + name);
    const {backgroundColor, color, fontSize, fontWeight, border, opacity} = getComputedStyle(button);
    return {backgroundColor, color, fontSize, fontWeight, border, opacity, width: button.offsetWidth, height: button.offsetHeight, top: button.offsetTop};
  }));

  for (const colorScheme of ['light', 'dark']) test(`No and Yes look the same and are readable in every theme, system ${colorScheme}`, async () => {
    for (const theme of [undefined, ...themeNames]) {
      const {page, context} = await visit({theme}, {colorScheme});
      await banner(page).locator('.settings').click();
      for (const place of [banner(page), dialog(page)]) {
        const [reject, accept] = await buttons(place);
        assert.deepEqual(reject, accept, theme);
        assert.ok(contrast(hex(reject.color), hex(reject.backgroundColor)) >= 4.5, theme);
        const {color, backgroundColor} = await place.evaluate(node => {const {color, backgroundColor} = getComputedStyle(node); return {color, backgroundColor}});
        assert.ok(contrast(hex(color), hex(backgroundColor)) >= 4.5, theme);
        if (theme === 'auto') assert.equal(hex(backgroundColor), colorScheme === 'dark' ? themes.dark.bg : themes.light.bg);
        if (theme === undefined) assert.equal(hex(backgroundColor), themes.light.bg);
      }
      await context.close();
    }
  });

  test('every position stays on the screen, holds both answers without scrolling, and leaves the page usable', async () => {
    for (const viewport of [{width: 1280, height: 800}, {width: 390, height: 844}, {width: 320, height: 640}]) for (const position of positions) {
      const {page, context} = await visit({position}, {viewport});
      const box = await banner(page).boundingBox();
      const where = `${position} at ${viewport.width}: ${JSON.stringify(box)}`;
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height, where);
      assert.ok(await banner(page).evaluate(node => node.scrollHeight <= node.clientHeight), where);
      const [reject, accept] = await buttons(banner(page));
      assert.deepEqual(reject, accept, where);
      if (viewport.width === 1280) {
        assert.ok(box.width * box.height < 1280 * 800 * .25, 'most of the page stays free: ' + where);
        if (position === 'bottom-left') assert.equal(box.x, 16);
        if (position === 'bottom-right') assert.equal(box.x + box.width, 1264);
        if (position === 'center') assert.ok(Math.abs(box.y + box.height / 2 - 400) < 2, where);
      } else assert.equal(box.y + box.height, viewport.height - 16, where);
      // Nothing lies over the rest of the page: it can be clicked before an answer.
      await page.evaluate(() => document.querySelector('h1').addEventListener('click', () => {window.free = true}));
      await page.locator('h1').click({timeout: 2000});
      assert.equal(await page.evaluate(() => window.free), true, where);
      await context.close();
    }
  });

  test('a wrong look is reported and the question is still asked; the page colours win over the theme', async () => {
    const {page, context, errors} = await visit({theme: 'drak', position: 'top'});
    assert.ok(errors.some(text => /theme "drak" is not one of: light, dark/.test(text)) && errors.some(text => /position "top"/.test(text)), errors.join('\n'));
    await context.close();
    const own = await visit({theme: 'dark'});
    await own.page.addStyleTag({content: ':root { --vanilice-accent: #123456 }'});
    assert.equal(hex((await buttons(banner(own.page)))[0].backgroundColor), '#123456');
    await own.context.close();
  });
});

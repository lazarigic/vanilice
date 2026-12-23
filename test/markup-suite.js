import assert from 'node:assert/strict';
import {after, before, beforeEach, describe, test} from 'node:test';
import {banner, dialog, register, serve, visitor} from './browser-kit.js';
import {fixture} from './fixture.js';

const everything = ['necessary', '/slow.js', 'inline', 'module true', '/defer.js', 'ads'];

/** Scripts and frames that the page marks with a category. */
export const markupSuite = engine => describe(engine.name() + ': marked scripts and frames', {concurrency: 4}, () => {
  let browser, site;
  before(async () => {[browser, site] = await Promise.all([engine.launch(), serve()])});
  after(async () => {site.close(); await browser.close()});
  beforeEach(() => {
    register.current = fixture();
    register.current.services[2].hosts = ['video.example'];
  });
  const visit = async (path, options) => {
    const here = await visitor(browser, options);
    here.errors = [];
    here.page.on('console', message => {if (message.type() === 'error') here.errors.push(message.text())});
    await here.page.goto(site.origin + path);
    return here;
  };
  const ran = page => page.evaluate(() => window.ran);
  const ranAll = (page, count) => page.waitForFunction(count => window.ran?.length >= count, count);
  const waiting = page => page.locator('.vanilice-embed .embed');

  test('nothing marked runs or loads before an answer, nor after Reject all', async () => {
    const {page, context, outside, errors} = await visit('/marked');
    await ranAll(page, 1);
    assert.deepEqual([await ran(page), outside, await waiting(page).count()], [['necessary'], [], 2]);
    await banner(page).locator('.reject').click();
    await banner(page).waitFor({state: 'detached'});
    await page.reload();
    await ranAll(page, 1);
    await page.waitForTimeout(300);
    assert.deepEqual([await ran(page), outside, await waiting(page).count()], [['necessary'], [], 2]);
    assert.equal(errors.filter(text => /no category "typo"/.test(text)).length, 2, 'one clear error on each load');
    assert.equal(errors.filter(text => /data-src must be a web address/.test(text)).length, 2);
    await context.close();
  });

  test('after a yes scripts run once, in their order, with their attributes; on the next page too', async () => {
    const {page, context, outside} = await visit('/marked');
    await banner(page).locator('.accept').click();
    await ranAll(page, 6);
    assert.deepEqual(await ran(page), everything);
    assert.deepEqual(await page.locator('#first').evaluate(node => [node.type, node.crossOrigin, node.async, node.hasAttribute('data-vanilice')]), ['text/javascript', 'anonymous', false, false]);
    assert.deepEqual(outside.filter(url => url.includes('cdn')).map(url => url.slice(19)), ['/slow.js', '/missing.js', '/defer.js']);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(200);
    assert.equal((await ran(page)).length, 6);
    await page.reload();
    await ranAll(page, 6);
    assert.deepEqual(await ran(page), everything.slice(1, 5).toSpliced(4, 0, 'ads', 'necessary'), 'a remembered answer keeps the order of the page');
    assert.equal(await page.locator('iframe[title=Video]').getAttribute('src'), 'https://video.example/watch');
    await context.close();
  });

  test('a script added later waits, then runs; one added after the yes runs at once', async () => {
    const {page, context} = await visit('/marked');
    const add = name => page.evaluate(name => {
      const box = document.createElement('div');
      box.innerHTML = `<script type="text/plain" data-vanilice="analytics">ran.push('${name}')</${'script'}>`;
      document.body.append(box);
    }, name);
    await add('later');
    await page.waitForTimeout(100);
    assert.deepEqual(await ran(page), ['necessary']);
    await banner(page).locator('.accept').click();
    await ranAll(page, 7);
    await add('last');
    await ranAll(page, 8);
    assert.deepEqual((await ran(page)).slice(-2), ['later', 'last']);
    await context.close();
  });

  test('a frame waits behind a placeholder of its size, and its button allows only its category', async () => {
    const {page, context, outside} = await visit('/marked');
    const [video, map] = [waiting(page).nth(0), waiting(page).nth(1)];
    assert.match(await video.innerText(), /^Ads shows this part of the page\. It loads only if you allow: advertising\./);
    assert.match(await map.innerText(), /^ads\.example shows/, 'an unlisted host is named by its address');
    const [box, inside] = [await video.boundingBox(), await map.boundingBox()];
    assert.ok(box.width <= 284 && box.height >= 200, JSON.stringify(box));
    assert.deepEqual([inside.width, inside.height], [300, 180]);
    await video.getByRole('button', {name: 'Allow and show'}).click();
    await banner(page).waitFor({state: 'detached'});
    await page.frameLocator('iframe[title=Video]').getByText('from outside').waitFor();
    assert.equal(await waiting(page).count(), 0);
    assert.deepEqual(outside.toSorted(), ['https://ads.example/map', 'https://video.example/watch']);
    assert.deepEqual(await page.evaluate(() => [calls[0].granted, receipts[0].action, document.activeElement.title, ran]), [['necessary', 'marketing'], 'embed', 'Video', ['necessary', 'ads']]);
    await context.close();
  });

  test('a withdrawal without a reload takes the frame away again', async () => {
    const {page, context} = await visit('/marked-stay');
    await banner(page).locator('.accept').click();
    await page.frameLocator('iframe[title=Video]').getByText('from outside').waitFor();
    await page.evaluate(() => consent.open());
    await dialog(page).locator('.reject').click();
    await waiting(page).first().waitFor();
    await page.waitForFunction(() => {try {return document.querySelector('iframe[title=Video]').contentDocument.body.innerText === ''} catch {return false}});
    assert.equal(await page.locator('iframe[title=Video]').getAttribute('src'), null);
    await waiting(page).first().getByRole('button', {name: 'Allow and show'}).click();
    await page.frameLocator('iframe[title=Video]').getByText('from outside').waitFor();
    await context.close();
  });

  test('the browser signal keeps a frame closed and says why', async () => {
    const {page, context, outside} = await visit('/marked', {gpc: true});
    assert.match(await waiting(page).first().innerText(), /your browser asks sites not to/);
    assert.equal(await waiting(page).first().getByRole('button', {name: 'Allow and show'}).count(), 0);
    await banner(page).locator('.accept').click();
    await ranAll(page, 5);
    assert.deepEqual([(await ran(page)).includes('ads'), outside.filter(url => !url.includes('cdn'))], [false, []]);
    await context.close();
  });

  test('a frame the page removes takes its placeholder with it; one added later gets one', async () => {
    const {page, context} = await visit('/marked');
    await page.evaluate(() => document.querySelector('iframe[title=Video]').remove());
    await page.waitForFunction(() => document.querySelectorAll('.vanilice-embed').length === 1);
    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      Object.assign(frame.dataset, {vanilice: 'marketing', src: '/blank'});
      document.body.append(frame);
    });
    await page.waitForFunction(() => document.querySelectorAll('.vanilice-embed').length === 2);
    await context.close();
  });

  test('markup that would load at once is reported', async () => {
    const {page, context, errors} = await visit('/marked');
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.innerHTML = '<iframe data-vanilice="marketing" src="/blank"></iframe>';
      const script = Object.assign(document.createElement('script'), {text: '1'});
      script.dataset.vanilice = 'analytics';
      document.body.append(box, script);
    });
    await page.waitForTimeout(150);
    assert.ok(errors.some(text => /use data-src/.test(text)) && errors.some(text => /without type="text\/plain"/.test(text)), errors.join('\n'));
    await context.close();
  });

  test('a script at the start may add a frame, keeps its own handlers, and nomodule holds up nothing', async () => {
    const {page, context, errors} = await visit('/startup');
    await page.reload();
    await ranAll(page, 3);
    assert.deepEqual(await ran(page), ['first', '/new.js', 'its own onload']);
    await page.frameLocator('iframe[title=Late]').getByText('from outside').waitFor();
    assert.ok(errors.some(text => /data-src must be a web address/.test(text)));
    assert.equal(await page.locator('iframe[title=Empty]').getAttribute('src'), null);
    await context.close();
  });

  test('a script node put back into the page does not run again', async () => {
    const {page, context} = await visit('/marked');
    await banner(page).locator('.accept').click();
    await ranAll(page, 6);
    await page.evaluate(() => {
      const node = [...document.querySelectorAll('script[data-vanilice=marketing]')][0];
      node.remove();
      document.body.append(node);
    });
    await page.waitForTimeout(150);
    assert.equal((await ran(page)).length, 6);
    await context.close();
  });

  test('an answer that ended before the page was read opens nothing', async () => {
    const {page, context, outside} = await visit('/marked');
    await banner(page).locator('.accept').click();
    await ranAll(page, 6);
    const before = outside.length;
    await page.goto(site.origin + '/ended');
    await ranAll(page, 1);
    await page.waitForTimeout(300);
    assert.deepEqual([await page.evaluate(() => calls[0].granted.length), await ran(page), outside.length - before], [3, ['necessary'], 0]);
    await context.close();
  });

  test('late markup and the button of a frame follow the saved answer, not what the page remembers', async () => {
    const {page, context, outside} = await visit('/stay');
    await banner(page).locator('.accept').click();
    await banner(page).waitFor({state: 'detached'});
    await context.clearCookies();
    await page.evaluate(() => {
      const frame = Object.assign(document.createElement('iframe'), {title: 'Late'});
      Object.assign(frame.dataset, {vanilice: 'marketing', src: 'https://video.example/watch'});
      document.body.append(frame);
    });
    await waiting(page).waitFor();
    assert.ok(!outside.some(url => url.includes('video')));
    await waiting(page).getByRole('button', {name: 'Allow and show'}).click();
    await page.frameLocator('iframe[title=Late]').getByText('from outside').waitFor();
    assert.deepEqual((await page.evaluate(() => receipts)).at(-1).granted, ['necessary', 'marketing'], 'the ended yes to analytics does not come back');
    await context.close();
  });

  test('a frame taken out and put back after a withdrawal stays empty', async () => {
    const {page, context, outside} = await visit('/marked-stay');
    await banner(page).locator('.accept').click();
    await page.frameLocator('iframe[title=Video]').getByText('from outside').waitFor();
    await page.evaluate(() => {
      window.kept = document.querySelector('iframe[title=Video]');
      kept.remove();
      consent.open();
    });
    await dialog(page).locator('.reject').click();
    const before = outside.length;
    await page.evaluate(() => document.body.append(kept));
    await waiting(page).nth(1).waitFor();
    await page.waitForTimeout(200);
    assert.deepEqual([outside.length, await page.evaluate(() => kept.getAttribute('src'))], [before, null]);
    await context.close();
  });

  test('a visitor who cancels the reload still loses the frames, and the page goes on', async () => {
    const {page, context} = await visit('/marked');
    await banner(page).locator('.accept').click();
    await page.frameLocator('iframe[title=Video]').getByText('from outside').waitFor();
    let asked = 0;
    page.on('dialog', async box => {asked++; await box.dismiss()});
    await page.evaluate(() => {
      window.old = true;
      addEventListener('beforeunload', event => {event.preventDefault(); event.returnValue = 'x'});
      consent.open();
    });
    await dialog(page).locator('.reject').click();
    await waiting(page).nth(1).waitFor({timeout: 8000});
    assert.deepEqual([asked, await page.evaluate(() => [window.old, consent.granted('marketing'), document.querySelector('iframe[title=Video]').getAttribute('src')])], [1, [true, false, null]]);
    await context.close();
  });

  test('the nonce goes with the script, and a script without one stays blocked by the page', async () => {
    const {page, context} = await visit('/nonce');
    await banner(page).locator('.accept').click();
    await ranAll(page, 1);
    await page.waitForTimeout(100);
    assert.deepEqual(await ran(page), ['nonce']);
    await context.close();
  });

  test('a broken register runs nothing', async () => {
    const {page, context, outside} = await visit('/blank');
    await page.route('**/register.js', route => route.fulfill({contentType: 'text/javascript', body: 'window.cookieRegister = {}'}));
    await page.goto(site.origin + '/marked');
    await page.waitForTimeout(300);
    assert.deepEqual([await ran(page), outside], [[], []]);
    await context.close();
  });

  test('the plain HTML example works as it is', async () => {
    const {page, context, outside, errors} = await visit('/plain');
    assert.deepEqual([outside, (await context.cookies()).length, await waiting(page).count()], [[], 0, 1]);
    await banner(page).locator('.accept').click();
    await page.waitForFunction(() => document.cookie.includes('_count'));
    assert.deepEqual([outside, errors], [['https://video.example.com/embed/1'], []]);
    await context.close();
  });
});

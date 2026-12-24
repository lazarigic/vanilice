import assert from 'node:assert/strict';
import {after, before, beforeEach, describe, test} from 'node:test';
import {webkit} from 'playwright';
import {banner, dialog, proofs, register, serve, visitor} from './browser-kit.js';
import {fixture} from './fixture.js';

const denied = {analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', functionality_storage: 'denied', personalization_storage: 'denied'};
const layer = page => page.evaluate(() => Array.from(window.dataLayer || [], entry => entry.length ? Array.from(entry) : entry.event));
const names = async context => (await context.cookies()).map(({name}) => name).sort();

/** The same tests for each browser engine, in a file of their own, so they run side by side. */
export const browserSuite = engine => describe(engine.name(), () => {
  let browser, site;
  before(async () => {[browser, site] = await Promise.all([engine.launch(), serve()])});
  after(async () => {site.close(); await browser.close()});
  beforeEach(() => {register.current = fixture()});
  const visit = async (path = '/', options) => {
    const visitorHere = await visitor(browser, options);
    await visitorHere.page.goto(site.origin + path);
    return visitorHere;
  };

  test('before an answer: denied is first, nothing is loaded or stored', async () => {
    const {page, context, outside} = await visit();
    await banner(page).waitFor();
    assert.deepEqual(JSON.parse(await page.evaluate(() => first)), [['consent', 'default', {...denied, security_storage: 'granted'}]]);
    assert.deepEqual([outside, await names(context), await page.evaluate(() => calls)], [[], [], []]);
    const [reject, accept] = await Promise.all(['reject', 'accept'].map(name => banner(page).locator('button.' + name).evaluate(node => {
      const {backgroundColor, color, fontSize, fontWeight, border} = getComputedStyle(node);
      return {look: {backgroundColor, color, fontSize, fontWeight, border}, width: node.offsetWidth, height: node.offsetHeight};
    })));
    assert.deepEqual(reject, accept, 'No is as easy to see as Yes');
    await context.close();
  });

  test('Reject all is remembered and opens nothing', async () => {
    const {page, context, outside} = await visit();
    await banner(page).locator('.reject').click();
    await banner(page).waitFor({state: 'detached'});
    assert.deepEqual(await page.evaluate(() => calls), [{granted: ['necessary'], fresh: true, withdrawn: []}]);
    assert.deepEqual((await layer(page)).at(-1), ['consent', 'update', denied]);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => calls), [{granted: ['necessary'], fresh: false, withdrawn: []}]);
    assert.equal(await banner(page).count(), 0);
    assert.deepEqual([outside, await names(context)], [[], ['vanilice']]);
    const [{expires, sameSite}] = await context.cookies();
    assert.ok(sameSite === 'Lax' && expires * 1000 > Date.now());
    await context.close();
  });

  test('Accept all updates consent before Tag Manager loads, now and on the next page', async () => {
    const {page, context, outside} = await visit();
    await banner(page).locator('.accept').click();
    await page.waitForFunction(() => window.gtmRan);
    const granted = {...denied, analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted'};
    const order = [['consent', 'default', {...denied, security_storage: 'granted'}], ['consent', 'update', granted], 'gtm.js'];
    assert.deepEqual(await page.evaluate(() => gtmRan), order);
    assert.equal(outside.length, 1);
    const [receipt] = await page.evaluate(() => receipts);
    assert.deepEqual([receipt.action, receipt.granted, receipt.refused, receipt.revision, receipt.gpc], ['accept-all', ['necessary', 'analytics', 'marketing'], [], 1, false]);
    assert.match(receipt.id, /^[0-9a-f]{32}$/);
    await page.reload();
    await page.waitForFunction(() => window.gtmRan);
    assert.deepEqual(JSON.parse(await page.evaluate(() => first)), order);
    assert.deepEqual(await page.evaluate(() => [calls, receipts]), [[{granted: ['necessary', 'analytics', 'marketing'], fresh: false, withdrawn: []}], []]);
    await context.close();
  });

  test('proof: each answer reaches the site, also when the page reloads, and the visitor sees its number', async () => {
    register.current = fixture({proof: {url: '/api/consent', keepDays: 1095}});
    const {page, context, outside} = await visit('/csp');
    const mine = () => ids.map(id => proofs.kept.find(one => one.id === id));
    const ids = [];
    const answered = async () => {
      await page.waitForFunction(() => document.cookie.includes('vanilice='));
      const {id} = await page.evaluate(() => JSON.parse(decodeURIComponent(document.cookie.split('vanilice=')[1].split(';')[0])));
      ids.push(id);
      for (let i = 0; i < 100 && !proofs.kept.some(one => one.id === id); i++) await new Promise(resolve => setTimeout(resolve, 50));
      return id;
    };
    await banner(page).locator('.accept').click();
    const first = await answered();
    await page.locator('[data-vanilice-open]').click();
    assert.ok((await dialog(page).locator('.number').innerText()).endsWith(first));
    await Promise.all([page.waitForNavigation(), dialog(page).locator('.reject').click()]);
    const second = await answered();
    assert.notEqual(first, second);
    await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('vanilice-proof-')));
    assert.deepEqual(mine().map(({at, answered, keepUntil, ...rest}) => rest), [
      {id: first, revision: 1, language: 'en', action: 'accept-all', gpc: false, granted: ['necessary', 'analytics', 'marketing'], refused: []},
      {id: second, previous: first, revision: 1, language: 'en', action: 'reject-all', gpc: false, granted: ['necessary'], refused: ['analytics', 'marketing']}]);
    assert.ok(Math.abs(Date.parse(mine()[0].at) - Date.now()) < 60_000);
    assert.deepEqual(outside, []);
    await context.close();
  });

  test('proof: a server that fails gets the record from the next page, and the answer counts anyway', async () => {
    register.current = fixture({proof: {url: '/api/consent', keepDays: 1095}});
    const {page, context} = await visit('/sr');
    proofs.failures = 1;
    await banner(page).locator('.accept').click();
    await banner(page).waitFor({state: 'detached'});
    const [id, on] = await page.evaluate(() => [receipts[0].id, consent.granted('analytics')]);
    await page.waitForTimeout(200);
    assert.ok(on && !proofs.kept.some(one => one.id === id));
    await page.goto(site.origin + '/sr');
    for (let i = 0; i < 100 && !proofs.kept.some(one => one.id === id); i++) await new Promise(resolve => setTimeout(resolve, 50));
    const {language, at, answered} = proofs.kept.find(one => one.id === id);
    assert.ok(language === 'sr-Latn' && answered < at);
    await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('vanilice-proof-')));
    await context.close();
  });

  test('proof: a late reply never brings back a withdrawn yes, a <base> sends nothing elsewhere, and a new revision loses nothing', async () => {
    register.current = fixture({proof: {url: '/api/consent', keepDays: 1095}});
    const {page, context, outside} = await visit('/stay');
    const waiting = () => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('vanilice-proof-')).length);
    let reply;
    const held = new Promise(resolve => {reply = resolve});
    await page.route('**/api/consent', async route => {await held; await route.fulfill({status: 204})});
    await banner(page).locator('.accept').click();
    const other = await context.newPage();
    await other.route('**/api/consent', route => route.fulfill({status: 503}));
    await other.goto(site.origin + '/stay');
    await other.evaluate(() => {const base = document.createElement('base'); base.href = 'https://log.example/'; document.head.prepend(base)});
    await other.locator('[data-vanilice-open]').click();
    await dialog(other).locator('.reject').click();
    await page.waitForFunction(() => !consent.granted('analytics'));
    assert.equal(await waiting(), 2);
    reply();
    await page.waitForFunction(() => Object.keys(localStorage).filter(key => key.startsWith('vanilice-proof-')).length === 1);
    assert.deepEqual(await page.evaluate(() => JSON.parse(decodeURIComponent(document.cookie.split('vanilice=')[1])).allowed), []);
    const {id} = await page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([key]) => key.startsWith('vanilice-proof-'))[1]));
    // Two days old, and the new list remembers an answer for one day only.
    await page.evaluate(() => {
      const [key, value] = Object.entries(localStorage).find(([key]) => key.startsWith('vanilice-proof-'));
      localStorage.setItem(key, JSON.stringify({...JSON.parse(value), answered: new Date(Date.now() - 2 * 86400_000).toISOString()}));
    });
    register.current = {...register.current, revision: 2, rememberDays: 1};
    const third = await context.newPage();
    const sent = third.waitForRequest('**/api/consent');
    await third.goto(site.origin + '/stay');
    assert.equal(JSON.parse((await sent).postData()).id, id);
    // The server of this site knows only revision 2, so the record waits for one that knows more.
    await third.waitForTimeout(200);
    assert.equal(await waiting(), 1);
    await banner(third).locator('.reject').click();
    assert.equal((await third.evaluate(() => receipts[0])).previous, id, 'the history goes on across revisions');
    assert.deepEqual(outside, []);
    await context.close();
  });

  test('without proof nothing is sent and the visitor carries no number', async () => {
    const {page, context} = await visit();
    const posts = [];
    page.on('request', request => {if (request.method() === 'POST') posts.push(request.url())});
    await banner(page).locator('.accept').click();
    await banner(page).waitFor({state: 'detached'});
    const cookie = await page.evaluate(() => decodeURIComponent(document.cookie));
    await page.locator('[data-vanilice-open]').click();
    assert.deepEqual([posts, /"id"/.test(cookie), await dialog(page).locator('.number').count()], [[], false, 0]);
    await context.close();
  });

  test('advanced Consent Mode: Tag Manager loads at once, after denied', async () => {
    const {page, context, outside} = await visit('/advanced');
    await page.waitForFunction(() => window.gtmRan);
    assert.deepEqual(await page.evaluate(() => gtmRan), [['consent', 'default', {...denied, security_storage: 'granted'}], 'gtm.js']);
    await banner(page).locator('.accept').click();
    await banner(page).waitFor({state: 'detached'});
    assert.equal((await layer(page)).at(-1)[2].ad_storage, 'granted');
    assert.equal(outside.length, 1, 'Tag Manager is not loaded twice');
    await context.close();
  });

  test('choosing one category grants only that one', async () => {
    const {page, context} = await visit();
    await banner(page).locator('.settings').click();
    const switches = dialog(page).locator('input');
    assert.deepEqual(await switches.evaluateAll(all => all.map(({name, checked}) => [name, checked])), [['analytics', false], ['marketing', false]]);
    await dialog(page).getByRole('switch', {name: 'Statistics'}).check();
    await dialog(page).locator('.save').click();
    await dialog(page).waitFor({state: 'hidden'});
    assert.deepEqual(await page.evaluate(() => [calls[0].granted, consent.granted('analytics'), consent.granted('marketing'), receipts[0].action]), [['necessary', 'analytics'], true, false, 'choose']);
    await context.close();
  });

  test('withdrawing clears cookies and both storages, then leaves the page', async () => {
    const {page, context, outside} = await visit();
    await banner(page).locator('.accept').click();
    await page.waitForFunction(() => window.gtmRan);
    await page.evaluate(() => {
      document.cookie = '_ga_X1=1; path=/'; document.cookie = '_fbp=1; path=/'; document.cookie = 'mine=1; path=/';
      localStorage.setItem('source', 'ad'); localStorage.setItem('cart', '1'); sessionStorage.setItem('step', '2');
      sessionStorage.removeItem('log');
      window.old = true;
    });
    const loads = outside.length;
    await page.locator('[data-vanilice-open] span').click();
    assert.deepEqual(await dialog(page).locator('input').evaluateAll(all => all.map(({checked}) => checked)), [true, true]);
    await dialog(page).locator('.reject').click();
    await page.waitForFunction(() => !window.old && window.calls);
    const log = (await page.evaluate(() => sessionStorage.getItem('log'))).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(log, [{granted: ['necessary'], fresh: true, withdrawn: ['analytics', 'marketing']}, {granted: ['necessary'], fresh: false, withdrawn: []}]);
    assert.deepEqual(await names(context), ['mine', 'vanilice']);
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('source'), localStorage.getItem('cart'), sessionStorage.getItem('step')]), [null, '1', null]);
    assert.equal(outside.length, loads, 'Tag Manager stays away after the reload');
    await context.close();
  });

  test('withdrawing one category keeps what the other one stored', async () => {
    const {page, context} = await visit('/stay');
    await banner(page).locator('.accept').click();
    await page.evaluate(() => {document.cookie = '_ga=1; path=/'; document.cookie = '_fbp=1; path=/'});
    await page.evaluate(() => consent.open());
    await dialog(page).getByRole('switch', {name: 'Advertising'}).uncheck();
    await dialog(page).locator('.save').click();
    assert.deepEqual(await names(context), ['_ga', 'vanilice']);
    assert.deepEqual((await page.evaluate(() => calls)).at(-1), {granted: ['necessary', 'analytics'], fresh: true, withdrawn: ['marketing']});
    await context.close();
  });

  test('the browser signal wins over Accept all, and says so', async () => {
    const {page, context} = await visit('/', {gpc: true});
    assert.doesNotMatch(await banner(page).innerText(), /advertising/);
    await banner(page).locator('.accept').click();
    assert.deepEqual(await page.evaluate(() => [calls[0].granted, receipts[0].refused, receipts[0].gpc]), [['necessary', 'analytics'], ['marketing'], true]);
    assert.equal((await layer(page)).find(entry => entry[1] === 'update')[2].ad_storage, 'denied');
    await page.evaluate(() => consent.open());
    const ads = dialog(page).locator('input[name=marketing]');
    assert.ok(await ads.isDisabled() && !await ads.isChecked());
    assert.match(await dialog(page).innerText(), /your browser asks sites not to/);
    await context.close();
  });

  test('a yes from before the signal ends, and does not come back without it', async () => {
    const {page, context} = await visit();
    await banner(page).locator('.accept').click();
    await page.evaluate(() => {document.cookie = '_fbp=1; path=/'});
    const signal = value => page.route('**/register.js', route => route.fulfill({contentType: 'text/javascript',
      body: `Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get: () => ${value}, configurable: true}); window.cookieRegister = ${JSON.stringify(fixture())}`}));
    await signal(true);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => calls), [{granted: ['necessary', 'analytics'], fresh: false, withdrawn: []}]);
    assert.ok(!(await names(context)).includes('_fbp'));
    await signal(false);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => calls[0].granted), ['necessary', 'analytics']);
    await context.close();
  });

  test('a new revision asks again and is denied until answered', async () => {
    const {page, context, outside} = await visit();
    await banner(page).locator('.accept').click();
    await page.waitForFunction(() => window.gtmRan);
    const loads = outside.length;
    register.current = fixture({revision: 2});
    await page.reload();
    await banner(page).waitFor();
    assert.deepEqual(await page.evaluate(() => [calls, consent.granted('analytics')]), [[], false]);
    assert.deepEqual([outside.length, (await names(context)).includes('_ga')], [loads, false]);
    await context.close();
  });

  test('another tab follows a withdrawal at once', async () => {
    const {page, context} = await visit('/stay');
    const other = await context.newPage();
    await other.goto(site.origin + '/stay');
    await banner(page).locator('.accept').click();
    await other.waitForFunction(() => consent.granted('analytics'));
    await banner(other).waitFor({state: 'detached'});
    await page.evaluate(() => consent.open());
    await dialog(page).locator('.reject').click();
    await other.waitForFunction(() => !consent.granted('analytics'));
    assert.deepEqual((await other.evaluate(() => calls)).at(-1), {granted: ['necessary'], fresh: false, withdrawn: ['analytics', 'marketing']});
    await context.close();
  });

  test('the signal turned on and off in an open page does not bring the yes back', async () => {
    const {page, context} = await visit('/stay');
    await banner(page).locator('.accept').click();
    const signal = async value => {
      await page.evaluate(on => {
        Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {get: () => on, configurable: true});
        document.dispatchEvent(new Event('visibilitychange'));
      }, value);
      return page.evaluate(() => consent.granted('marketing'));
    };
    assert.deepEqual([await signal(true), await signal(false)], [false, false]);
    assert.equal(await page.evaluate(() => consent.granted('analytics')), true);
    await context.close();
  });

  test('an expired No asks again, and clears what another tab left', async () => {
    const {page, context} = await visit('/stay');
    await banner(page).locator('.reject').click();
    await banner(page).waitFor({state: 'detached'});
    await context.clearCookies();
    await page.evaluate(() => {localStorage.setItem('source', 'ad'); document.dispatchEvent(new Event('visibilitychange'))});
    await banner(page).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('source')), null);
    await context.close();
  });

  test('reset ends the permission and asks again', async () => {
    const {page, context} = await visit();
    await banner(page).locator('.accept').click();
    await page.evaluate(() => {window.old = true; consent.reset()});
    await page.waitForFunction(() => !window.old && window.consent);
    await banner(page).waitFor();
    assert.deepEqual([await page.evaluate(() => consent.granted('analytics')), await names(context)], [false, []]);
    await context.close();
  });

  test('when the answer cannot be saved, Yes opens nothing and says why', async () => {
    const {page, context, outside} = await visit('/', {noCookies: true});
    await banner(page).locator('.accept').click();
    await dialog(page).getByRole('alert').waitFor();
    assert.deepEqual(await page.evaluate(() => [calls[0].granted, consent.granted('marketing'), receipts]), [['necessary'], false, []]);
    assert.deepEqual(outside, []);
    await context.close();
  });

  test('a broken register or handler never opens anything', async () => {
    register.current = {...fixture(), revision: 0};
    const {page, context, outside} = await visit('/');
    assert.deepEqual(await page.evaluate(() => [consent.granted('analytics'), calls]), [false, []]);
    assert.equal(await page.locator('#vanilice').count(), 0);
    register.current = fixture();
    await page.route('**/', async route => route.fulfill({contentType: 'text/html', body: (await (await route.fetch()).text()).replace('onDecision(decision) {', 'onDecision(decision) {if (decision.fresh) throw new Error("broken");')}));
    await page.reload();
    await banner(page).locator('.reject').click();
    await banner(page).waitFor({state: 'detached'});
    assert.deepEqual([outside, await page.evaluate(() => consent.granted('analytics'))], [[], false]);
    await context.close();
  });

  test('words from the register are shown as text', async () => {
    const attack = '<img src=x onerror="window.hacked=1">';
    register.current = fixture({text: {en: {title: attack, intro: attack + ' {site}'}}});
    register.current.site.name = register.current.services[1].name = register.current.services[1].provider = attack;
    register.current.services[1].purpose.en = attack;
    const {page, context} = await visit();
    assert.ok((await banner(page).innerText()).includes(attack));
    await banner(page).locator('.settings').click();
    assert.equal(await page.locator('#vanilice img').count(), 0);
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    await context.close();
  });

  test('policy page has no banner but the settings open; Serbian page speaks Serbian; ES module works', async () => {
    const [policy, serbian, module] = await Promise.all([visit('/cookies/'), visit('/sr'), visit('/module')]);
    assert.equal(await banner(policy.page).count(), 0);
    await policy.page.locator('[data-vanilice-open]').click();
    await dialog(policy.page).waitFor();
    assert.match(await banner(serbian.page).innerText(), /Vaša privatnost[\s\S]*Odbijam sve[\s\S]*Prihvatam sve/);
    assert.equal(await banner(serbian.page).locator('a').first().getAttribute('href'), '/sr/kolacici/');
    await banner(module.page).locator('.accept').click();
    assert.deepEqual(await module.page.evaluate(() => [calls[0].fresh, window.dataLayer]), [true, undefined]);
    await Promise.all([policy, serbian, module].map(({context}) => context.close()));
  });

  test('works with a strict style policy', async () => {
    const {page, context} = await visit('/csp');
    assert.equal(await banner(page).evaluate(node => getComputedStyle(node).position), 'fixed');
    await context.close();
  });

  test('keyboard: the banner comes first, Escape changes nothing, focus returns', async () => {
    const {page, context} = await visit();
    const key = engine === webkit ? 'Alt+Tab' : 'Tab';
    const focused = () => page.evaluate(() => document.activeElement.shadowRoot?.activeElement?.className ?? document.activeElement.tagName);
    const seen = [];
    for (let index = 0; index < 5; index++) {
      await page.keyboard.press(key);
      seen.push(await focused());
    }
    assert.deepEqual(seen.slice(2), ['reject', 'accept', 'settings']);
    await page.keyboard.press('Enter');
    await dialog(page).waitFor();
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({state: 'hidden'});
    assert.equal(await focused(), 'settings');
    assert.deepEqual([await page.evaluate(() => calls), await names(context), await banner(page).count()], [[], [], 1]);
    await context.close();
  });

  test('fits a small phone, with large targets', async () => {
    const {page, context} = await visit('/sr', {viewport: {width: 320, height: 568}});
    const box = await banner(page).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 568, JSON.stringify(box));
    await banner(page).locator('.settings').click();
    const small = await page.locator('#vanilice').evaluate(host => [...host.shadowRoot.querySelectorAll('button')].filter(node => node.offsetHeight < 44).map(node => node.className));
    assert.deepEqual(small, []);
    assert.ok(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth));
    await context.close();
  });
});

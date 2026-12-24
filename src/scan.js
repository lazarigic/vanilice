import {hostMatches, matches, proofShelf} from './register.js';

/**
 * Compares what one visit left behind with the register. `granted` is what was allowed in that visit.
 * found: {stores: [{name, type, domain}], hosts: [name], own: the site's own host, marked: [category in data-vanilice]}
 */
export function compare(register, granted, found) {
  const allowed = service => granted.includes(service.category);
  const stores = register.services.flatMap(service => service.stores.map(store => ({...store, service})));
  const problems = [];
  const seen = new Set();
  for (const {name, type, domain} of found.stores) {
    if (type === 'cookie' ? name === register.cookieName : register.proof && name.startsWith(proofShelf(register))) continue;
    const named = stores.filter(store => store.type === type && matches(store.name, name));
    named.forEach(store => seen.add(store.service.id + ' ' + store.name));
    const where = domain ? ` (${domain})` : '';
    if (!named.length) problems.push({kind: 'not in the register', what: `${type} ${name}${where}`});
    else if (!named.some(store => allowed(store.service))) problems.push({kind: 'stored without permission', what: `${type} ${name}${where}`, service: named[0].service.id});
  }
  for (const host of found.hosts) {
    if (host === found.own) continue;
    const named = register.services.filter(service => service.hosts.some(pattern => hostMatches(pattern, host)));
    named.forEach(service => service.hosts.filter(pattern => hostMatches(pattern, host)).forEach(pattern => seen.add(service.id + ' ' + pattern)));
    if (!named.length) problems.push({kind: 'not in the register', what: `host ${host}`});
    // `beforeConsent` covers contact with the host, described in the policy. It never covers storing something.
    else if (!named.some(service => allowed(service) || service.beforeConsent)) problems.push({kind: 'contacted without permission', what: `host ${host}`, service: named[0].id});
  }
  // A script or a frame that waits for a category nobody listed would wait for ever.
  for (const id of new Set(found.marked)) if (!register.categories.some(category => category.id === id)) problems.push({kind: 'not in the register', what: `category in data-vanilice="${id}"`});
  return {problems, seen};
}

const settle = 4000;

async function visit(browser, url, register, state) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const hosts = new Set();
    context.on('request', request => {
      const {protocol, hostname} = new URL(request.url());
      if (/^(https?|wss?):$/.test(protocol)) hosts.add(hostname);
    });
    // The answers of the scanner are nobody's proof, so they never reach the site.
    if (register.proof) await context.route(({pathname}) => pathname === register.proof.url, route => route.fulfill({status: 204}));
    const response = await page.goto(url, {waitUntil: 'load'});
    if (!response?.ok()) throw new Error(`${url} answered ${response?.status()}`);
    const banner = page.locator('#vanilice section');
    // Without this a page where consent never started would look clean.
    await banner.waitFor({timeout: 10_000}).catch(() => {throw new Error(`${url}: the banner did not appear, so nothing was checked`)});
    if (state !== 'before') {
      await banner.locator(state === 'accept' ? 'button.accept' : 'button.reject').click();
      await banner.waitFor({state: 'detached', timeout: 5000}).catch(() => {throw new Error(`${url}: the answer was not taken`)});
    }
    await page.waitForTimeout(settle);
    const cookies = await context.cookies();
    if (state !== 'before' && !cookies.some(({name}) => name === register.cookieName)) throw new Error(`${url}: the answer was not remembered`);
    const own = new URL(page.url()).hostname;
    // Frames of other companies store things too. A sandboxed frame has no storage to read; any other failure stops the scan.
    const kept = await Promise.all(page.frames().map(frame => frame.evaluate(() => ['localStorage', 'sessionStorage'].flatMap(type => {
      try {return Object.keys(window[type]).map(name => ({name, type, domain: location.hostname}))} catch (error) {
        if (error.name === 'SecurityError') return [];
        throw error;
      }
    })).catch(() => {throw new Error(`${url}: the frame ${frame.url()} could not be read, so the scan is not complete`)})));
    const inFrames = kept.flat().map(({name, type, domain}) => ({name, type, domain: domain === own ? undefined : domain}));
    const marked = await page.locator('[data-vanilice]').evaluateAll(all => all.map(element => element.dataset.vanilice));
    return {own, marked, hosts: [...hosts], stores: [...cookies.map(({name, domain}) => ({name, domain, type: 'cookie'})), ...inFrames]};
  } finally {
    await context.close();
  }
}

/** Visits each address in a clean browser per state, all at once. "Accept" only when asked: on a live site it is a real visit in the statistics. */
export async function scan(register, urls, {accept = false, browserType, launch} = {}) {
  const {chromium} = browserType ? {chromium: browserType} : await import('playwright').catch(() => {throw new Error('The scanner needs Playwright: npm install --save-dev playwright')});
  const required = register.categories.filter(category => category.required).map(({id}) => id);
  const everything = register.categories.map(({id}) => id);
  const browser = await chromium.launch(launch);
  try {
    const visits = urls.flatMap(url => ['before', 'reject', ...(accept ? ['accept'] : [])].map(state => ({url, state})));
    const results = [];
    for (let index = 0; index < visits.length; index += 4) {
      results.push(...await Promise.all(visits.slice(index, index + 4).map(async ({url, state}) => {
        const found = await visit(browser, url, register, state);
        return {url, state, ...compare(register, state === 'accept' ? everything : required, found)};
      })));
    }
    const seen = new Set(results.flatMap(result => [...result.seen]));
    const listed = register.services.flatMap(service => [...service.stores.map(({name}) => name), ...service.hosts].map(name => service.id + ' ' + name));
    return {results: results.map(({url, state, problems}) => ({url, state, problems})), unseen: accept ? listed.filter(entry => !seen.has(entry)) : []};
  } finally {
    await browser.close();
  }
}

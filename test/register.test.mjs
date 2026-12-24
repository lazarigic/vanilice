import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {languages as words} from '../src/languages/index.js';
import {toCyrillic} from '../src/languages/sr-Cyrl.js';
import {consentScope, hostMatches, lasting, loadRegister, matches, safeUrl} from '../src/node.js';
import {loadRegister as loadInBrowser} from '../src/register.js';
import {compareRevision, snapshot} from '../src/revisions.js';
import {compare} from '../src/scan.js';
import {policyData, policyHtml} from '../src/policy.js';
import {grantedBy, readAnswer} from '../src/answer.js';
import {fixture} from './fixture.js';

const problemsOf = change => {
  const raw = fixture();
  change(raw);
  try {loadRegister(raw)} catch (error) {return error.problems ?? assert.fail(error)}
  return [];
};

test('the fixture and the starter are valid', () => {
  loadRegister(fixture());
  loadRegister(JSON.parse(readFileSync(new URL('../examples/starter.json', import.meta.url), 'utf8')));
});

test('mistakes that would mislead a visitor are refused', () => {
  const cases = {
    'a language without a purpose': [raw => delete raw.services[1].purpose['sr-Latn'], /service "stats"\.purpose.*sr-Latn/],
    'an unknown setting': [raw => {raw.categories[2].GPC = true}, /"GPC" is not a known setting/],
    'a service in no category': [raw => {raw.services[1].category = 'stats'}, /no category "stats"/],
    'a javascript link': [raw => {raw.services[1].policyUrl = 'javascript:alert(1)'}, /not a safe address/],
    'one signal in two categories': [raw => raw.categories[1].consentMode.push('ad_storage'), /one category only/],
    'retiring a name in use': [raw => raw.retired.push('_g*'), /would delete "_ga"/],
    'a pattern that matches the answer itself': [raw => raw.retired.push('vani*'), /remembers the answer/],
    'a star in the middle': [raw => raw.retired.push('_a*b'), /followed by one \*/],
    'a bare star': [raw => raw.retired.push('*'), /followed by one \*/],
    'a required category the browser signal turns off': [raw => {raw.categories[0].gpc = true}, /required category/],
    'one name in two categories': [raw => raw.services[2].stores.push({...raw.services[1].stores[0], name: '_ga_X'}), /two categories/],
    'a star with a path': [raw => {raw.services[1].stores[1].path = '/stats'}, /cannot have a path/],
    'no controller': [raw => delete raw.site.controller, /site\.controller/],
    'a term that is not a term': [raw => {raw.services[1].stores[0].lasts = {fortnights: 2}}, /lasts must be/],
    'a category nobody named': [raw => raw.categories.push({id: 'research'}), /categories\.research\.name is missing/],
    'proof sent to another site': [raw => {raw.proof = {url: 'https://log.example/', keepDays: 1095}}, /proof\.url must be a path/],
    'proof sent to a hidden other site': [raw => {raw.proof = {url: '//log.example/', keepDays: 1095}}, /proof\.url must be a path/],
    'proof at a path that a browser writes otherwise': [raw => {raw.proof = {url: '/api/../consent', keepDays: 1095}}, /proof\.url must be a path/],
    'proof at a path with other letters': [raw => {raw.proof = {url: '/odgovor-č', keepDays: 1095}}, /proof\.url must be a path/],
    'a pattern that matches waiting proof': [raw => {raw.proof = {url: '/api/consent', keepDays: 1095}; raw.retired.push('vanilice-*')}, /wait for your server/],
    'proof without a term': [raw => {raw.proof = {url: '/api/consent'}}, /proof\.keepDays/],
    'proof that ends before the answer does': [raw => {raw.proof = {url: '/api/consent', keepDays: 30}}, /not less than rememberDays/],
    'proof without words in an own language': [raw => {raw.proof = {url: '/api/consent', keepDays: 1095}; raw.text = {en: {answerProof: ''}}}, /text\.en\.answerProof is missing/],
    'answers kept for too long': [raw => {raw.rememberDays = 900}, /rememberDays/],
  };
  for (const [name, [change, expected]] of Object.entries(cases)) assert.match(problemsOf(change).join('\n'), expected, name);
  assert.ok(problemsOf(raw => {delete raw.site; raw.revision = 0; raw.services = 'x'; raw.text = {en: {accept: ''}}}).length >= 4, 'all problems are listed at once');
});

test('odd input gives a list of problems, never a crash', () => {
  for (const key of Object.keys(fixture())) for (const value of [null, 1, 'x', [], {}, [null], [{}]]) {
    try {loadRegister({...fixture(), [key]: value})} catch (error) {assert.equal(error.name, 'RegisterError', `${key} = ${JSON.stringify(value)}: ${error.stack}`)}
  }
  for (const key of ['name', 'purpose', 'stores', 'hosts', 'policyUrl', 'category', 'beforeConsent']) for (const value of [null, 1, 'x', [], {}, [null], [{}]]) {
    const raw = fixture();
    raw.services[1][key] = value;
    try {loadRegister(raw)} catch (error) {assert.equal(error.name, 'RegisterError', `service.${key} = ${JSON.stringify(value)}: ${error.stack}`)}
  }
});

test('names, hosts and addresses', () => {
  assert.ok(matches('_ga_*', '_ga_ABC') && !matches('_ga', '_ga_ABC') && !matches('_ga_*', '_ga'));
  assert.ok(hostMatches('*.example.com', 'a.example.com') && hostMatches('*.example.com', 'example.com') && !hostMatches('*.example.com', 'badexample.com'));
  for (const good of ['/cookies/', 'https://example.com/a?b=c#d', 'mailto:a@example.com']) assert.ok(safeUrl(good), good);
  for (const bad of ['javascript:alert(1)', '//evil.example', 'http://example.com', 'data:text/html,x', '/\\evil.example', 'https://a.example/"onx=', ' https://a.example', '', 'java\nscript:x']) assert.ok(!safeUrl(bad), bad);
});

test('words are complete and Cyrillic is written correctly', () => {
  assert.equal(toCyrillic('Ljubav, Njegoš, džep, {name} i Global Privacy Control'), 'Љубав, Његош, џеп, {name} и Global Privacy Control');
  const shape = (value, path = '') => typeof value === 'string' ? [path + ' ' + (value.match(/\{\w+\}/g) ?? []).sort().join()] : Object.keys(value).sort().flatMap(key => shape(value[key], path + '/' + key));
  for (const language of Object.keys(words)) assert.deepEqual(shape(words[language]), shape(words.en), language);
  assert.doesNotMatch(JSON.stringify(Object.values(words['sr-Cyrl']).filter(value => typeof value === 'string')).replace(/\{\w+\}|\bIP\b|Global Privacy Control|\bIP\b|\\n/g, ''), /[a-z]/i);
  assert.equal(lasting({days: 730}, 'en', words.en), '2 years');
  assert.equal(lasting({days: 30}, 'sr-Latn', words['sr-Latn']), '30 dana');
  assert.equal(lasting({days: 1}, 'sr-Cyrl', words['sr-Cyrl']), '1 дан');
});

test('every language makes a whole register, and a language that was not loaded is named once', () => {
  const starter = JSON.parse(readFileSync(new URL('../examples/starter.json', import.meta.url), 'utf8').replaceAll('"en"', '"xx"'));
  for (const language of Object.keys(words)) {
    const register = loadRegister(JSON.parse(JSON.stringify(starter).replaceAll('"xx"', JSON.stringify(language))));
    assert.match(policyHtml(register, language), /data-vanilice-open/);
    assert.notEqual(words[language].accept, words[language].reject);
    assert.ok(lasting({days: 180}, language, words[language]).length > 4);
  }
  assert.throws(() => loadInBrowser(fixture()), ({problems}) => problems.length === 1 && /no words for "sr-Latn": load the file vanilice\.sr-Latn\.js/.test(problems[0]));
  loadInBrowser(fixture({languages: ['en']}));
});

test('the browser signal wins over a yes', () => {
  const register = loadRegister(fixture());
  const answer = {allowed: ['analytics', 'marketing']};
  assert.deepEqual(grantedBy(register, answer, false), ['necessary', 'analytics', 'marketing']);
  assert.deepEqual(grantedBy(register, answer, true), ['necessary', 'analytics']);
  assert.deepEqual(grantedBy(register, null, false), ['necessary']);
});

test('only a whole, current answer counts', () => {
  const register = loadRegister(fixture());
  const now = Date.UTC(2026, 11, 23);
  const read = value => readAnswer(register, {cookie: 'a=1; vanilice=' + (typeof value === 'string' ? value : encodeURIComponent(JSON.stringify(value)))}, now);
  const good = {v: 1, revision: 1, at: now - 1000, allowed: ['analytics']};
  assert.deepEqual(read(good), good);
  const day = 86400_000;
  for (const bad of ['%', 'null', '[]', 'x', {...good, revision: 2}, {...good, v: 2}, {...good, at: now - 181 * day}, {...good, at: now + 2 * day}, {...good, at: 'x'},
    {...good, allowed: ['necessary']}, {...good, allowed: ['other']}, {...good, allowed: 'analytics'}]) assert.equal(read(bad), null, JSON.stringify(bad));
});

test('the policy names every store in every language and escapes everything', () => {
  const raw = fixture();
  const attack = '<img src=x onerror=alert(1)>"\'&';
  raw.site.name = raw.site.controller = raw.services[1].name = raw.services[1].provider = attack;
  raw.services[1].purpose.en = raw.services[1].stores[0].purpose.en = attack;
  raw.services[1].beforeConsent = {en: attack, 'sr-Latn': attack};
  raw.text = {en: {changeTitle: attack}};
  const register = loadRegister(raw);
  for (const language of register.languages) {
    const html = policyHtml(register, language);
    for (const {stores} of register.services) for (const {name} of stores) assert.ok(html.includes(`>${name}</code>`), `${language} ${name}`);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /data-vanilice-open/);
  }
  assert.match(policyHtml(register, 'sr-Latn'), /2 godine/);
  assert.equal(policyData(register, 'en').signal.text.includes('advertising'), true);
});

test('the policy tells about proof only when it is kept', () => {
  const [without, withProof] = [fixture(), fixture({proof: {url: '/api/consent', keepDays: 1095}})].map(raw => policyHtml(loadRegister(raw), 'sr-Latn'));
  assert.doesNotMatch(without, /Kao dokaz/);
  assert.match(withProof, /Kao dokaz čuvamo i vaš odgovor, i to 3 godine:/);
  // A language written by hand before proof existed stays valid.
  const {answerProof, answerNumber, ...old} = words.en;
  const raw = JSON.parse(JSON.stringify(fixture({languages: ['xx'], text: {xx: old}})).replaceAll('"en":', '"xx":'));
  loadRegister(raw);
  assert.throws(() => loadRegister({...raw, proof: {url: '/a', keepDays: 365}}), /text\.xx\.answerProof is missing/);
});

test('a changed list needs a new revision, a typo does not', () => {
  const state = change => {
    const raw = fixture();
    const kept = JSON.parse(JSON.stringify(snapshot(loadRegister(fixture()), fixture())));
    change(raw);
    return compareRevision(loadRegister(raw), raw, kept).state;
  };
  assert.equal(state(() => {}), 'same');
  assert.equal(state(raw => {raw.services[1].purpose.en = 'Counts the visits.'}), 'reworded');
  assert.equal(state(raw => raw.services.reverse()), 'reworded');
  assert.equal(state(raw => raw.services[1].hosts.push('new.example.com')), 'changed');
  assert.equal(state(raw => {raw.services[1].stores[0].lasts = {years: 3}}), 'changed');
  assert.equal(state(raw => {raw.services[1].provider = 'Someone else'}), 'changed');
  assert.equal(state(raw => {raw.categories[2].gpc = false}), 'changed');
  assert.equal(state(raw => {raw.services[1].stores[0].path = '/stats'}), 'changed');
  assert.equal(state(raw => {raw.services[1].stores[0].domain = 'example.com'}), 'changed');
  assert.equal(compareRevision(loadRegister(fixture()), fixture(), undefined).state, 'new');
  assert.ok(consentScope(loadRegister(fixture())));
});

test('the scanner tells unknown from not allowed', () => {
  const register = loadRegister(fixture());
  const found = {own: 'shop.example', hosts: ['shop.example', 'www.googletagmanager.com', 'spy.example'],
    stores: [{name: 'vanilice', type: 'cookie', domain: 'shop.example'}, {name: 'cart', type: 'localStorage'}, {name: '_ga', type: 'cookie', domain: '.shop.example'}, {name: 'mystery', type: 'cookie', domain: 'x.example'}]};
  const kinds = granted => compare(register, granted, found).problems.map(({kind, what}) => `${kind}: ${what}`);
  assert.deepEqual(kinds(['necessary']), ['stored without permission: cookie _ga (.shop.example)', 'not in the register: cookie mystery (x.example)',
    'contacted without permission: host www.googletagmanager.com', 'not in the register: host spy.example']);
  assert.deepEqual(kinds(['necessary', 'analytics']), ['not in the register: cookie mystery (x.example)', 'not in the register: host spy.example']);
  assert.deepEqual(compare(register, ['necessary'], {own: 'shop.example', hosts: [], stores: [], marked: ['analytics', 'stats', 'stats']}).problems.map(({what}) => what), ['category in data-vanilice="stats"']);
  const early = fixture();
  early.services[1].beforeConsent = {en: 'x', 'sr-Latn': 'x'};
  assert.deepEqual(compare(loadRegister(early), ['necessary'], found).problems.map(({kind}) => kind), ['stored without permission', 'not in the register', 'not in the register'], 'beforeConsent allows contact, never storage');
});

import {builtIn, proofKeys, wordKeys} from './words.js';

export const signals = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization', 'functionality_storage', 'personalization_storage'];
const storeTypes = ['cookie', 'localStorage', 'sessionStorage'];
const units = ['minutes', 'hours', 'days', 'months', 'years'];
const idShape = /^[a-z][a-z0-9-]*$/;
const hostShape = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export class RegisterError extends Error {
  constructor(problems) {
    super('vanilice.json is not valid:\n- ' + problems.join('\n- '));
    this.name = 'RegisterError';
    this.problems = problems;
  }
}

// Only addresses that cannot run code: https, mail, or a path on the same site.
export function safeUrl(value) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f"'<>`]/.test(value)) return false;
  if (/^\/(?!\/)/.test(value)) return true;
  try {
    const {protocol, hostname} = new URL(value);
    return protocol === 'mailto:' || (protocol === 'https:' && hostname !== '');
  } catch {return false}
}

// A name is exact, or ends in one * and stands for everything that starts that way.
export const matches = (pattern, name) => pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
export const hostMatches = (pattern, host) => pattern.startsWith('*.') ? host === pattern.slice(2) || host.endsWith(pattern.slice(1)) : host === pattern;
const overlap = (a, b) => matches(a, b.replace(/\*$/, '')) || matches(b, a.replace(/\*$/, ''));

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() !== '';

/** Checks the register and returns it with every default filled in. Throws a RegisterError that lists all problems at once. `words` holds the languages that are at hand. */
export function loadRegister(raw, words = builtIn) {
  const problems = [];
  const need = (ok, message) => {if (!ok) problems.push(message); return ok};
  if (!isObject(raw)) throw new RegisterError(['it must be an object']);
  const known = (object, keys, where) => {
    for (const key of Object.keys(object)) need(keys.includes(key), `${where}: "${key}" is not a known setting`);
  };
  const list = (value, where) => value === undefined ? [] : need(Array.isArray(value), `${where} must be a list`) ? value : [];
  known(raw, ['$schema', 'site', 'languages', 'revision', 'rememberDays', 'cookieName', 'proof', 'retired', 'categories', 'services', 'text'], 'top level');

  const languages = list(raw.languages, 'languages');
  need(languages.length > 0 && languages.every(isText), 'languages must name at least one language');
  need(new Set(languages).size === languages.length, 'languages must not repeat');
  const perLanguage = (value, where, check = isText, what = 'text') => {
    if (!need(isObject(value), `${where} must have ${what} for each language`)) return {};
    for (const language of languages) need(check(value[language]), `${where} has no valid ${what} in ${language}`);
    return value;
  };

  const site = isObject(raw.site) ? raw.site : {};
  known(site, ['name', 'controller', 'contact', 'policyUrl', 'privacyUrl', 'established', 'visitors'], 'site');
  need(isText(site.name), 'site.name is missing');
  need(isText(site.controller), 'site.controller is missing: say who is responsible for the data');
  need(isText(site.contact) && safeUrl(site.contact.includes('@') ? 'mailto:' + site.contact : site.contact), 'site.contact must be an email or an address of a page');
  const country = code => typeof code === 'string' && /^[A-Z]{2}$/.test(code);
  need(site.established === undefined || country(site.established), 'site.established must be the two-letter code of the country of the company, like "BG"');
  need(list(site.visitors, 'site.visitors').every(country), 'site.visitors must hold two-letter codes of countries, like "US", or "EU"');
  perLanguage(site.policyUrl, 'site.policyUrl', safeUrl, 'address');
  perLanguage(site.privacyUrl, 'site.privacyUrl', safeUrl, 'address');

  need(Number.isInteger(raw.revision) && raw.revision > 0, 'revision must be a whole number from 1');
  const rememberDays = raw.rememberDays ?? 180;
  need(Number.isInteger(rememberDays) && rememberDays >= 1 && rememberDays <= 365, 'rememberDays must be between 1 and 365');
  const cookieName = raw.cookieName ?? 'vanilice';
  need(/^[A-Za-z0-9_-]+$/.test(cookieName), 'cookieName may hold only letters, digits, _ and -');

  // Where the site keeps proof of each answer. Only a path on the same site, so the answer goes to nobody else.
  let proof;
  if (raw.proof !== undefined && need(isObject(raw.proof), 'proof must be an object with url and keepDays')) {
    proof = {url: raw.proof.url, keepDays: raw.proof.keepDays};
    known(raw.proof, ['url', 'keepDays'], 'proof');
    // Written exactly as a browser sends it, so the server can compare it.
    need(safeUrl(proof.url) && /^\//.test(proof.url) && new URL(proof.url, 'https://site.example').pathname === proof.url, 'proof.url must be a path on this site, like "/api/consent"');
    need(Number.isInteger(proof.keepDays) && proof.keepDays >= rememberDays && proof.keepDays <= 3650, 'proof.keepDays must be a whole number, not less than rememberDays and at most 3650');
  }

  const pattern = (value, where) => need(isText(value) && /^[^\s;=,*]+\*?$/.test(value), `${where}: "${value}" must be a name, or its beginning followed by one *`);

  const text = {};
  const wordless = [];
  need(raw.text === undefined || isObject(raw.text), 'text must be an object');
  for (const language of Object.keys(isObject(raw.text) ? raw.text : {})) need(languages.includes(language), `text.${language}: the language is not in languages`);
  for (const language of languages) {
    const own = isObject(raw.text?.[language]) ? raw.text[language] : {};
    if (!words[language] && !isObject(raw.text?.[language])) {
      need(false, `there are no words for "${language}": load the file vanilice.${language}.js if there is one, or write them in text.${language}`);
      wordless.push(language);
    }
    known(own, [...wordKeys, 'categories'], `text.${language}`);
    text[language] = {...words[language], ...own, categories: {...words[language]?.categories, ...own.categories}};
    if (!wordless.includes(language)) for (const key of wordKeys) if (proof || !proofKeys.includes(key)) need(isText(text[language][key]), `text.${language}.${key} is missing`);
  }

  const categories = list(raw.categories, 'categories').filter(isObject).map(category => {
    const where = `category "${category.id}"`;
    known(category, ['id', 'required', 'consentMode', 'gpc'], where);
    need(idShape.test(category.id ?? ''), `${where}: the id must be lower-case letters, digits and -`);
    const consentMode = list(category.consentMode, `${where}.consentMode`);
    for (const signal of consentMode) need(signals.includes(signal), `${where}: "${signal}" is not a Consent Mode signal`);
    for (const flag of ['required', 'gpc']) need(category[flag] === undefined || typeof category[flag] === 'boolean', `${where}.${flag} must be true or false`);
    need(!(category.required && category.gpc), `${where}: a required category cannot be turned off by the browser signal`);
    for (const language of languages) {
      if (wordless.includes(language)) continue;
      const own = text[language].categories[category.id];
      for (const key of ['name', 'short', 'description']) need(isText(own?.[key]), `text.${language}.categories.${category.id}.${key} is missing`);
    }
    return {id: category.id, required: category.required === true, gpc: category.gpc === true, consentMode};
  });
  need(categories.length > 0, 'categories must not be empty');
  need(new Set(categories.map(({id}) => id)).size === categories.length, 'category ids must not repeat');
  const allSignals = categories.flatMap(category => category.consentMode);
  need(new Set(allSignals).size === allSignals.length, 'a Consent Mode signal may belong to one category only');

  const services = list(raw.services, 'services').filter(isObject).map(service => {
    const where = `service "${service.id}"`;
    known(service, ['id', 'name', 'provider', 'category', 'policyUrl', 'hosts', 'purpose', 'stores', 'beforeConsent'], where);
    need(idShape.test(service.id ?? ''), `${where}: the id must be lower-case letters, digits and -`);
    need(isText(service.name), `${where}.name is missing`);
    need(isText(service.provider), `${where}.provider is missing`);
    need(categories.some(({id}) => id === service.category), `${where}: there is no category "${service.category}"`);
    need(service.policyUrl === undefined || safeUrl(service.policyUrl), `${where}.policyUrl is not a safe address`);
    perLanguage(service.purpose, `${where}.purpose`);
    if (service.beforeConsent !== undefined) perLanguage(service.beforeConsent, `${where}.beforeConsent`);
    const hosts = list(service.hosts, `${where}.hosts`);
    for (const host of hosts) need(typeof host === 'string' && hostShape.test(host), `${where}: "${host}" is not a host name`);
    const stores = list(service.stores, `${where}.stores`).filter(isObject).map(store => {
      const at = `${where}, "${store.name}"`;
      known(store, ['name', 'type', 'lasts', 'purpose', 'path', 'domain'], at);
      pattern(store.name, at);
      const type = store.type ?? 'cookie';
      need(storeTypes.includes(type), `${at}: the type must be ${storeTypes.join(', ')}`);
      const {lasts} = store;
      const [unit, ...more] = isObject(lasts) ? Object.keys(lasts) : [];
      need(lasts === 'session' || lasts === 'until-cleared' || (units.includes(unit) && more.length === 0 && Number.isInteger(lasts[unit]) && lasts[unit] > 0),
        `${at}: lasts must be "session", "until-cleared" or {"${units.join('|')}": number}`);
      need(store.path === undefined || (type === 'cookie' && /^\/[^\s;]*$/.test(store.path)), `${at}: path must start with / and belongs to cookies`);
      need(store.domain === undefined || (type === 'cookie' && hostShape.test(store.domain)), `${at}: domain must be a host name and belongs to cookies`);
      need(!store.path || !String(store.name).endsWith('*'), `${at}: a name with * cannot have a path, because a page cannot see which cookies are there`);
      perLanguage(store.purpose, `${at}.purpose`);
      return {name: store.name, type, lasts, purpose: store.purpose, path: store.path, domain: store.domain};
    });
    return {id: service.id, name: service.name, provider: service.provider, category: service.category, policyUrl: service.policyUrl,
      hosts, purpose: service.purpose, beforeConsent: service.beforeConsent, stores};
  });
  need(new Set(services.map(({id}) => id)).size === services.length, 'service ids must not repeat');

  // One name, one category: otherwise nobody could tell whether a found cookie was allowed.
  const everyStore = services.flatMap(({id, category, stores}) => stores.filter(({name}) => isText(name)).map(({name, type}) => ({id, category, name, type})));
  everyStore.forEach((a, index) => everyStore.slice(index + 1).forEach(b => need(a.category === b.category || a.type !== b.type || !overlap(a.name, b.name),
    `"${a.name}" of "${a.id}" and "${b.name}" of "${b.id}" are the same ${a.type} in two categories`)));

  const retired = list(raw.retired, 'retired').map(entry => typeof entry === 'string' ? {name: entry} : isObject(entry) ? entry : {});
  for (const entry of retired) {
    known(entry, ['name', 'path', 'domain'], `retired "${entry.name}"`);
    if (!pattern(entry.name, 'retired')) continue;
    need(!entry.path || !entry.name.endsWith('*'), `retired "${entry.name}": a name with * cannot have a path`);
    for (const {stores} of services) for (const {name} of stores) if (isText(name)) need(!overlap(entry.name, name), `retired "${entry.name}" would delete "${name}", which is in use`);
  }
  for (const [name, where] of [...retired.map(({name}) => [name, 'retired']), ...services.flatMap(({id, stores}) => stores.map(({name}) => [name, id]))]) {
    if (isText(name)) need(!matches(name, cookieName), `${where}: "${name}" would match the cookie that remembers the answer ("${cookieName}")`);
    if (isText(name) && proof) need(!overlap(name, `${cookieName}-proof-*`), `${where}: "${name}" would match the records that wait for your server ("${cookieName}-proof-*")`);
  }

  if (problems.length) throw new RegisterError(problems);
  return {site, languages, revision: raw.revision, rememberDays, cookieName, proof, retired, categories, services, text};
}

/** In localStorage, the beginning of the names of records that the server does not have yet. */
export const proofShelf = ({cookieName}) => cookieName + '-proof-';

/** "2 years", "30 dana": the browser and Node know the plural forms. */
export function lasting(lasts, language, text) {
  if (lasts === 'session') return text.session;
  if (lasts === 'until-cleared') return text.untilCleared;
  let [[unit, count]] = Object.entries(lasts);
  if (unit === 'days' && count % 365 === 0) [unit, count] = ['years', count / 365];
  return new Intl.NumberFormat(language, {style: 'unit', unit: unit.slice(0, -1), unitDisplay: 'long'}).format(count);
}

/** What a visitor agreed to. When this changes, the revision must go up. Wording is kept apart, so a typo can be fixed. */
export function consentScope({categories, services}) {
  return {
    categories: categories.map(({id, required, gpc, consentMode}) => ({id, required, gpc, consentMode: [...consentMode].sort()})),
    services: services.map(({id, provider, category, hosts, beforeConsent, stores}) => ({id, provider, category, hosts: [...hosts].sort(), beforeConsent: Boolean(beforeConsent),
      stores: stores.map(({name, type, lasts, path = '/', domain = ''}) => ({name, type, lasts, path, domain})).sort((a, b) => a.name < b.name ? -1 : 1)})).sort((a, b) => a.id < b.id ? -1 : 1),
  };
}

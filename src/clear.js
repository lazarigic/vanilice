import {matches} from './register.js';

const readNames = cookies => cookies.split(';').map(part => part.split('=')[0].trim()).filter(Boolean);

// Every domain and path a script on this page may have used. The browser ignores the ones it does not accept.
const domainsOf = host => {
  const parts = host.split('.');
  return ['', ...parts.slice(0, -1).map((part, index) => parts.slice(index).join('.'))];
};
const pathsOf = path => {
  const parts = path.split('/').filter(Boolean);
  return ['/', ...parts.flatMap((part, index) => {
    const upTo = '/' + parts.slice(0, index + 1).join('/');
    return [upTo, upTo + '/'];
  })];
};

/** Deletes everything the register lists for categories that are not granted, and what is retired. Safe to repeat. */
export function clearStores(register, granted, browser) {
  const {document, location} = browser;
  const isGranted = service => granted.includes(service.category);
  const keep = register.services.filter(isGranted).flatMap(({stores}) => stores);
  const drop = [...register.retired.map(entry => ({type: 'cookie', ...entry})), ...register.services.filter(service => !isGranted(service)).flatMap(({stores}) => stores)];
  const kept = (type, name) => name === register.cookieName || keep.some(store => store.type === type && matches(store.name, name));

  let names = [];
  try {names = readNames(document.cookie)} catch {}
  for (const store of drop.filter(({type}) => type === 'cookie')) {
    const found = names.filter(name => matches(store.name, name));
    // A cookie limited to another path is not visible here, so a declared one is deleted without being seen.
    if (store.path && !store.name.endsWith('*') && !found.includes(store.name)) found.push(store.name);
    for (const name of found) {
      if (kept('cookie', name)) continue;
      for (const domain of store.domain ? [store.domain, ''] : domainsOf(location.hostname)) {
        for (const path of store.path ? [store.path, '/'] : pathsOf(location.pathname)) {
          for (const secure of ['', '; Secure']) {
            try {document.cookie = `${name}=; Max-Age=0; Path=${path}; SameSite=Lax${domain && `; Domain=${domain}`}${secure}`} catch {}
          }
        }
      }
    }
  }
  for (const type of ['localStorage', 'sessionStorage']) {
    try {
      const storage = browser[type];
      for (const name of Object.keys(storage)) {
        if (!kept(type, name) && drop.some(store => store.type === type && matches(store.name, name))) storage.removeItem(name);
      }
    } catch {}
  }
}

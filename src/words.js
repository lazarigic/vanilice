// Built-in words. `text` in vanilice.json overrides any of them, or adds a language.
// {name} parts are filled in when the text is shown.
const en = {
  bannerLabel: 'Cookie choice',
  title: 'Your privacy',
  intro: '{site} stores what it needs to work. With your permission it also stores data for: {purposes}. You can change your answer at any time.',
  accept: 'Accept all',
  reject: 'Reject all',
  settings: 'Settings',
  settingsTitle: 'Privacy settings',
  settingsIntro: 'Choose what you allow. Everything except what the site needs stays off until you turn it on.',
  save: 'Save my choice',
  close: 'Close without changes',
  always: 'Always on',
  gpc: 'Off, because your browser asks sites not to share or sell your data.',
  notSaved: 'Your browser does not let this site save your choice, so everything optional stays off.',
  details: 'What is stored',
  cookiePolicy: 'Cookie policy',
  privacyPolicy: 'Privacy policy',
  session: 'until you close the browser tab',
  untilCleared: 'until you delete it',
  cookie: 'cookie',
  localStorage: 'browser storage',
  sessionStorage: 'tab storage',
  noStores: 'Stores nothing in your browser.',
  provider: 'Provider',
  name: 'Name',
  purpose: 'Purpose',
  lasts: 'Kept for',
  changeTitle: 'Change your answer',
  changeText: 'You can change or withdraw your permission at any time. Withdrawing it deletes the data listed here, as far as a website is able to. Cookies set by other sites can be deleted only in your browser settings.',
  answerKept: 'We remember your answer for {days}, then ask again. We also ask again when this list changes in a way that matters.',
  gpcTitle: 'Signals from your browser',
  gpcText: 'If your browser sends the Global Privacy Control signal, these stay off whatever you choose: {purposes}.',
  beforeConsentTitle: 'What is sent before you answer',
  controllerTitle: 'Who is responsible',
  categories: {
    necessary: {name: 'Necessary', short: 'running the site', description: 'The site does not work without these.'},
    preferences: {name: 'Preferences', short: 'remembering your preferences', description: 'They remember how you like to use the site.'},
    analytics: {name: 'Statistics', short: 'visitor statistics', description: 'They show us how the site is used, so we can improve it.'},
    marketing: {name: 'Advertising', short: 'advertising', description: 'They measure our ads and help show them to the right people.'},
  },
};

const srLatn = {
  bannerLabel: 'Izbor o kolačićima',
  title: 'Vaša privatnost',
  intro: '{site} čuva ono što je potrebno da sajt radi. Uz vašu dozvolu čuva i podatke za: {purposes}. Odgovor možete da promenite kad god hoćete.',
  accept: 'Prihvatam sve',
  reject: 'Odbijam sve',
  settings: 'Podešavanja',
  settingsTitle: 'Podešavanja privatnosti',
  settingsIntro: 'Izaberite šta dozvoljavate. Sve osim neophodnog je isključeno dok ga ne uključite.',
  save: 'Sačuvaj izbor',
  close: 'Zatvori bez izmena',
  always: 'Uvek uključeno',
  gpc: 'Isključeno, jer vaš pregledač traži od sajtova da ne dele i ne prodaju vaše podatke.',
  notSaved: 'Vaš pregledač ne dozvoljava sajtu da sačuva izbor, pa sve što nije neophodno ostaje isključeno.',
  details: 'Šta se čuva',
  cookiePolicy: 'Politika kolačića',
  privacyPolicy: 'Politika privatnosti',
  session: 'dok ne zatvorite karticu',
  untilCleared: 'dok ga ne obrišete',
  cookie: 'kolačić',
  localStorage: 'memorija pregledača',
  sessionStorage: 'memorija kartice',
  noStores: 'Ne čuva ništa u vašem pregledaču.',
  provider: 'Pružalac',
  name: 'Naziv',
  purpose: 'Svrha',
  lasts: 'Čuva se',
  changeTitle: 'Promena odgovora',
  changeText: 'Dozvolu možete da promenite ili povučete kad god hoćete. Kad je povučete, brišemo podatke sa ovog spiska, koliko sajt to može. Kolačiće koje su postavili drugi sajtovi možete da obrišete samo u podešavanjima pregledača.',
  answerKept: 'Vaš odgovor pamtimo {days}, a onda pitamo ponovo. Pitamo i kad se ovaj spisak bitno promeni.',
  gpcTitle: 'Signal iz vašeg pregledača',
  gpcText: 'Ako vaš pregledač šalje signal Global Privacy Control, ovo ostaje isključeno bez obzira na izbor: {purposes}.',
  beforeConsentTitle: 'Šta se šalje pre odgovora',
  controllerTitle: 'Ko je odgovoran',
  categories: {
    necessary: {name: 'Neophodno', short: 'rad sajta', description: 'Sajt bez ovoga ne radi.'},
    preferences: {name: 'Vaša podešavanja', short: 'pamćenje vaših podešavanja', description: 'Pamti kako volite da koristite sajt.'},
    analytics: {name: 'Statistika', short: 'statistiku poseta', description: 'Pokazuje nam kako se sajt koristi, da bismo ga poboljšali.'},
    marketing: {name: 'Oglašavanje', short: 'oglašavanje', description: 'Meri naše oglase i pomaže da stignu do pravih ljudi.'},
  },
};

const letters = {lj: 'љ', nj: 'њ', dž: 'џ', a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', đ: 'ђ', e: 'е', ž: 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', ć: 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', č: 'ч', š: 'ш'};
// Serbian Cyrillic is written from the Latin words, so the two never drift apart. {parts} and the signal's English name stay.
export function toCyrillic(text) {
  return text.split(/(\{\w+\}|Global Privacy Control)/).map((part, index) => index % 2 ? part
    : part.replace(/lj|nj|dž|[a-zđžćčš]/gi, letter => {
      const small = letters[letter.toLowerCase()];
      if (!small) return letter;
      return letter[0] === letter[0].toLowerCase() ? small : small.toUpperCase();
    })).join('');
}
const cyrillic = value => typeof value === 'string' ? toCyrillic(value)
  : Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, cyrillic(inner)]));

export const words = {en, 'sr-Latn': srLatn, 'sr-Cyrl': cyrillic(srLatn)};
export const wordKeys = Object.keys(en).filter(key => key !== 'categories');

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

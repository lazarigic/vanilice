import bg from '../laws/bg.json';
import eu from '../laws/eu.json';
import rs from '../laws/rs.json';
import us from '../laws/us.json';
import {contrast} from '../src/contrast.js';
import {createDialog} from '../src/dialog.js';
import {lawsFor} from '../src/laws.js';
import {policyHtml} from '../src/policy.js';
import {loadRegister} from '../src/node.js';
import {themes} from '../src/themes.js';
import {film} from './film.js';
import {demoRegister} from './register.js';

const find = selector => document.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// The real banner and the real policy, drawn from one register. The answer is only said back, never kept.
const jam = find('#jam');
const top = find('#banner-half');
const bottom = find('#policy-half');
const said = find('#said');
let dialog;
let rows = [];

function draw() {
  const values = new FormData(jam);
  const name = values.get('name').trim() || 'Your shop';
  const language = values.get('language');
  const register = loadRegister(demoRegister({name, years: Number(values.get('years')), ads: values.has('ads')}));
  const optional = register.categories.filter(category => !category.required);
  top.replaceChildren();
  dialog = createDialog({register, language, granted: () => [], isLocked: () => false, askable: () => optional,
    document: {createElement: tag => document.createElement(tag), body: top},
    decide(chosen) {
      const names = chosen.map(id => register.text.en.categories[id].name.toLowerCase());
      said.textContent = names.length ? `The visitor allowed: ${names.join(' and ')}.` : 'The visitor refused. Nothing optional may load.';
      dialog.finish();
      dialog.showBanner();
    }});
  dialog.showBanner();
  bottom.innerHTML = policyHtml(register, language);
  const now = [...bottom.querySelectorAll('tr, h2, h3, p')];
  if (rows.length && !reduced) for (const row of now) if (!rows.includes(row.textContent)) row.classList.add('fresh');
  rows = now.map(row => row.textContent);
}
jam.addEventListener('input', () => {
  draw();
  // The cookie gives a little, like dough under a thumb.
  if (reduced) return;
  const cookie = find('#cookie');
  cookie.classList.remove('squash');
  void cookie.offsetWidth;
  cookie.classList.add('squash');
});
jam.addEventListener('submit', event => event.preventDefault());
find('#cookie').addEventListener('click', event => {
  const [target] = event.composedPath();
  if (target.closest?.('[data-vanilice-open]')) return dialog.open();
  // The policy links of an invented shop lead to the policy on this page.
  if (target.closest?.('a')?.getAttribute('href')?.startsWith('/')) {
    event.preventDefault();
    said.textContent = 'On your site this opens the policy. Here it is right below.';
    bottom.scrollTop = 0;
    bottom.focus();
    if (reduced) return;
    bottom.classList.add('fresh');
    bottom.addEventListener('animationend', () => bottom.classList.remove('fresh'), {once: true});
  }
});
draw();

// The fitting room: the real banner in a small window. The clothes are changed on it, so what is copied is what is seen.
const wardrobe = find('#wardrobe');
const lookSaid = find('#look-said');
const register = loadRegister(demoRegister({name: 'Example Bakery', years: 1, ads: true}));
const askable = register.categories.filter(category => !category.required);
const model = createDialog({register, language: 'en', granted: () => [], isLocked: () => false, askable: () => askable,
  document: {createElement: tag => document.createElement(tag), body: find('#stage')},
  decide(chosen) {
    lookSaid.textContent = chosen.length ? `Allowed: ${chosen.map(id => register.text.en.categories[id].name.toLowerCase()).join(' and ')}. This page keeps no answer.` : 'Refused. This page keeps no answer.';
    model.finish();
    model.showBanner();
  }});
model.showBanner();
const figure = find('#stage').firstElementChild;
figure.id = 'vanilice-model';
figure.addEventListener('click', event => {
  if (!event.composedPath()[0].closest?.('a')) return;
  event.preventDefault();
  lookSaid.textContent = 'On your site this opens your own policy page.';
});
const fair = lookSaid.textContent;
const roomy = matchMedia('(min-width: 700px) and (min-height: 600px)');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const fields = ['accent', 'bg', 'text'];
const six = color => color.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
const field = name => wardrobe.elements[name];
const usual = () => {
  const theme = field('theme').value;
  return themes[theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : theme];
};
function wear(event) {
  const theme = usual();
  // Another theme starts from its own colours.
  if (!event || event.target.name === 'theme') {
    for (const name of fields) field(name).value = six(theme[name]);
    field('radius').value = parseInt(theme.radius);
  }
  const [look, position] = [field('theme').value, field('position').value];
  Object.assign(figure.dataset, {theme: look, position});
  if (event?.target.name === 'position') lookSaid.textContent = position === 'center' && !roomy.matches ? 'On a small screen the middle becomes the bottom, so the page stays readable.' : fair;
  const own = {};
  for (const name of fields) if (field(name).value !== six(theme[name])) own[name] = field(name).value;
  const [accent, bg, text] = fields.map(name => field(name).value);
  // Words on the buttons follow the colour of the buttons.
  let words = six(theme['accent-text']);
  if (own.accent) {
    words = contrast('#ffffff', accent) >= contrast('#111111', accent) ? '#ffffff' : '#111111';
    if (words !== six(theme['accent-text'])) own['accent-text'] = words;
  }
  if (field('radius').value !== String(parseInt(theme.radius))) {
    own.radius = field('radius').value + 'px';
    own['button-radius'] = Math.min(23, Math.round(field('radius').value * .6)) + 'px';
  }
  for (const name of ['accent', 'bg', 'text', 'accent-text', 'radius', 'button-radius']) {
    if (own[name]) figure.style.setProperty('--vanilice-' + name, own[name]);
    else figure.style.removeProperty('--vanilice-' + name);
  }
  const reads = {text: contrast(text, bg), buttons: contrast(words, accent), edge: contrast(accent, bg)};
  const weak = reads.text < 4.5 ? 'The text is hard to read on this background' : reads.buttons < 4.5 ? 'The words on the buttons are hard to read' : reads.edge < 3 ? 'The buttons are hard to see on this background' : '';
  // Rounded down, so 4.49 is never shown as 4.5.
  const down = value => Math.floor(value * 10) / 10;
  find('#contrast').textContent = weak ? `${weak}. Choose colours that are further apart.` : `Easy to read: text ${down(reads.text)}, buttons ${down(reads.buttons)}. The least is 4.5.`;
  find('#contrast').classList.toggle('weak', Boolean(weak));
  find('#look-js').textContent = `Vanilice.start(cookieRegister, {\n  theme: '${look}',\n  position: '${position}',\n});`;
  find('#look-css').textContent = `:root {\n${Object.entries(own).map(([name, value]) => `  --vanilice-${name}: ${value};\n`).join('')}}`;
  find('#look-own').hidden = !Object.keys(own).length;
}
wardrobe.addEventListener('input', wear);
wardrobe.addEventListener('submit', event => event.preventDefault());
systemDark.addEventListener('change', () => {if (field('theme').value === 'auto') wear()});
// A browser may bring back what was chosen before a reload.
wardrobe.reset();
wear();

const places = [bg, eu, rs, us];
const picker = find('#places');
const list = find('#laws-found');
function laws() {
  const values = new FormData(picker);
  const {found, missing} = lawsFor({site: {established: values.get('company'), visitors: values.getAll('visitors')}, categories: [{gpc: true}]}, places);
  list.replaceChildren(...found.flatMap(({place, reasons}) => reasons.map(({because, says, basis, url}) => {
    const item = document.createElement('li');
    const title = document.createElement('h3');
    title.textContent = place.name;
    const reason = document.createElement('p');
    reason.className = 'because';
    reason.textContent = `Because ${because}`;
    const text = document.createElement('p');
    text.textContent = says;
    const source = document.createElement('a');
    Object.assign(source, {href: url, rel: 'noopener', textContent: basis});
    item.append(title, reason, text, source);
    return item;
  })));
  // They are dealt like cards, one after the other.
  [...list.children].forEach((item, i) => item.style.setProperty('--i', i));
  if (missing.length) {
    const item = document.createElement('li');
    item.textContent = `There is no own list of sources for ${missing.join(', ')} yet. You can add one as a small JSON file.`;
    list.append(item);
  }
}
picker.addEventListener('input', laws);
laws();

for (const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click', async () => {
  const code = document.getElementById(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(code.textContent.trim());
    button.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren(code);
    button.textContent = 'Selected, now copy it';
  }
  setTimeout(() => {button.textContent = 'Copy'}, 2500);
});

film();

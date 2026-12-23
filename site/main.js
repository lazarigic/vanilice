import bg from '../laws/bg.json';
import eu from '../laws/eu.json';
import rs from '../laws/rs.json';
import us from '../laws/us.json';
import {createDialog} from '../src/dialog.js';
import {lawsFor} from '../src/laws.js';
import {policyHtml} from '../src/policy.js';
import {loadRegister} from '../src/register.js';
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
jam.addEventListener('input', draw);
jam.addEventListener('submit', event => event.preventDefault());
find('#cookie').addEventListener('click', event => {
  const [target] = event.composedPath();
  if (target.closest?.('[data-vanilice-open]')) return dialog.open();
  // The policy links of an invented shop lead to the policy on this page.
  if (target.closest?.('a')?.getAttribute('href')?.startsWith('/')) {
    event.preventDefault();
    bottom.focus();
  }
});
draw();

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

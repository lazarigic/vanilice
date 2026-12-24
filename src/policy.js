import {lasting} from './register.js';
import {fill} from './words.js';

const escape = value => String(value).replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
const outside = href => href.startsWith('https:') ? ' rel="noopener"' : '';
const link = (href, label) => `<a href="${escape(href)}"${outside(href)}>${escape(label)}</a>`;

/** The cookie policy in one language, as data. Sites that draw their own pages use this. */
export function policyData(register, language) {
  const text = register.text[language];
  const shorts = categories => categories.map(({id}) => text.categories[id].short).join(', ');
  const gpc = register.categories.filter(category => category.gpc);
  const early = register.services.filter(service => service.beforeConsent);
  return {
    language,
    revision: register.revision,
    categories: register.categories.map(category => ({
      id: category.id,
      required: category.required,
      name: text.categories[category.id].name,
      description: text.categories[category.id].description,
      services: register.services.filter(service => service.category === category.id).map(service => ({
        name: service.name, provider: service.provider, purpose: service.purpose[language], policyUrl: service.policyUrl,
        stores: service.stores.map(store => ({name: store.name, type: text[store.type], purpose: store.purpose[language], lasts: lasting(store.lasts, language, text)})),
      })),
    })),
    beforeConsent: early.length ? {title: text.beforeConsentTitle, items: early.map(service => ({name: service.name, text: service.beforeConsent[language]}))} : null,
    change: {title: text.changeTitle, text: text.changeText, kept: fill(text.answerKept, {days: lasting({days: register.rememberDays}, language, text)}),
      proof: register.proof ? fill(text.answerProof, {days: lasting({days: register.proof.keepDays}, language, text)}) : null, button: text.settings},
    signal: gpc.length ? {title: text.gpcTitle, text: fill(text.gpcText, {purposes: shorts(gpc)})} : null,
    controller: {title: text.controllerTitle, name: register.site.controller, contact: register.site.contact},
    privacy: {url: register.site.privacyUrl[language], label: text.privacyPolicy},
    labels: {name: text.name, purpose: text.purpose, lasts: text.lasts, provider: text.provider, noStores: text.noStores, always: text.always},
  };
}

/** The same policy as an HTML fragment, without a page around it. Every value from the register is escaped. */
export function policyHtml(register, language) {
  const {categories, beforeConsent, change, signal, controller, privacy, labels} = policyData(register, language);
  const lines = [`<!-- Made by vanilice from vanilice.json, revision ${register.revision}. Change the register, not this file. -->`, `<div class="vanilice-policy" lang="${escape(language)}">`];
  for (const category of categories.filter(({services}) => services.length)) {
    lines.push(`<h2>${escape(category.name)}</h2>`, `<p>${escape(category.description)}</p>`);
    for (const service of category.services) {
      lines.push(`<h3>${escape(service.name)}</h3>`,
        `<p>${escape(service.purpose)} ${escape(labels.provider)}: ${escape(service.provider)}.${service.policyUrl ? ' ' + link(service.policyUrl, privacy.label) : ''}</p>`);
      if (!service.stores.length) {
        lines.push(`<p>${escape(labels.noStores)}</p>`);
        continue;
      }
      lines.push('<table>', `<thead><tr><th scope="col">${escape(labels.name)}</th><th scope="col">${escape(labels.purpose)}</th><th scope="col">${escape(labels.lasts)}</th></tr></thead>`, '<tbody>',
        ...service.stores.map(store => `<tr><td><code translate="no">${escape(store.name)}</code> (${escape(store.type)})</td><td>${escape(store.purpose)}</td><td>${escape(store.lasts)}</td></tr>`),
        '</tbody>', '</table>');
    }
  }
  if (beforeConsent) lines.push(`<h2>${escape(beforeConsent.title)}</h2>`, ...beforeConsent.items.map(({name, text}) => `<p><strong>${escape(name)}</strong>: ${escape(text)}</p>`));
  lines.push(`<h2>${escape(change.title)}</h2>`, `<p>${escape(change.text)}</p>`, `<p>${escape(change.kept)}</p>`, ...(change.proof ? [`<p>${escape(change.proof)}</p>`] : []), `<p><button type="button" data-vanilice-open>${escape(change.button)}</button></p>`);
  if (signal) lines.push(`<h2>${escape(signal.title)}</h2>`, `<p>${escape(signal.text)}</p>`);
  const contact = controller.contact.includes('@') ? 'mailto:' + controller.contact : controller.contact;
  lines.push(`<h2>${escape(controller.title)}</h2>`, `<p>${escape(controller.name)}, ${link(contact, controller.contact)}. ${link(privacy.url, privacy.label)}</p>`, '</div>', '');
  return lines.join('\n');
}

import {lasting, safeUrl} from './register.js';
import {fill} from './words.js';
import {css} from './style.js';

/** The banner and the settings, in a shadow root so the page's styles and ours leave each other alone. Text is only ever set as text. */
export function createDialog({register, language, document, decide, askable, granted, isLocked}) {
  const text = register.text[language];
  let root, banner, dialog, warning;

  function make(tag, {part, ...properties} = {}, ...children) {
    const element = document.createElement(tag);
    if (part) element.setAttribute('part', part);
    for (const [name, value] of Object.entries(properties)) {
      if (name in element) element[name] = value;
      else element.setAttribute(name, value);
    }
    element.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
    return element;
  }
  const button = (label, part, onclick) => make('button', {type: 'button', part: 'button ' + part, className: part, onclick}, label);
  const link = (href, label) => safeUrl(href) && make('a', {href, part: 'link'}, label);
  const policies = () => make('p', {part: 'links', className: 'links'}, link(register.site.policyUrl[language], text.cookiePolicy), ' ', link(register.site.privacyUrl[language], text.privacyPolicy));

  function mount() {
    if (root) return;
    const host = make('div', {id: 'vanilice', lang: language});
    root = host.attachShadow({mode: 'open'});
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } catch {root.append(make('style', {}, css))}
    // First on the page, so the keyboard and screen readers meet the question before the content.
    document.body.prepend(host);
  }

  function showBanner() {
    mount();
    if (banner) return;
    const purposes = askable().map(({id}) => text.categories[id].short).join(', ');
    banner = make('section', {part: 'banner', className: 'banner', 'aria-label': text.bannerLabel},
      make('div', {part: 'copy', className: 'copy'},
        make('p', {part: 'title', className: 'title'}, text.title),
        make('p', {part: 'text'}, fill(text.intro, {site: register.site.name, purposes})),
        policies()),
      make('div', {part: 'buttons', className: 'buttons'},
        button(text.reject, 'reject', () => decide([], 'reject-all')),
        button(text.accept, 'accept', () => decide(askable().map(({id}) => id), 'accept-all')),
        button(text.settings, 'settings', open)));
    root.append(banner);
  }
  function hideBanner() {
    banner?.remove();
    banner = undefined;
  }

  function section(category) {
    const {name, description} = text.categories[category.id];
    const off = isLocked(category);
    const services = register.services.filter(service => service.category === category.id);
    const id = 'c-' + category.id;
    const input = !category.required && make('input', {type: 'checkbox', id, name: category.id, role: 'switch', disabled: off,
      checked: !off && granted().includes(category.id), 'aria-describedby': id + '-text'});
    return make('div', {part: 'category', className: 'category'},
      make('div', {className: 'line'},
        category.required ? make('strong', {part: 'category-name'}, name) : make('label', {htmlFor: id, part: 'category-name'}, name),
        category.required ? make('span', {className: 'always'}, text.always) : input),
      make('p', {id: id + '-text'}, description, off && make('span', {className: 'note'}, ' ' + text.gpc)),
      services.length > 0 && make('details', {}, make('summary', {}, text.details), make('ul', {}, services.map(service => make('li', {},
        make('strong', {}, service.name), ` (${service.provider}): ${service.purpose[language]} `,
        service.policyUrl && link(service.policyUrl, text.privacyPolicy),
        make('ul', {}, service.stores.length ? service.stores.map(store => make('li', {},
          make('code', {translate: false}, store.name), ` (${text[store.type]}, ${lasting(store.lasts, language, text)}): ${store.purpose[language]}`)) : make('li', {}, text.noStores)))))));
  }

  function open() {
    mount();
    if (dialog?.open) return;
    dialog?.remove();
    warning = make('p', {className: 'warning', role: 'alert', hidden: true});
    const form = make('div', {className: 'categories'}, register.categories.map(section));
    const chosen = () => [...form.querySelectorAll('input:checked')].map(({name}) => name);
    dialog = make('dialog', {part: 'dialog', className: 'dialog', 'aria-labelledby': 'heading'},
      make('div', {className: 'head'}, make('h2', {id: 'heading', part: 'heading'}, text.settingsTitle),
        make('button', {type: 'button', className: 'close', part: 'close', 'aria-label': text.close, title: text.close, onclick: () => dialog.close()}, '×')),
      make('p', {}, text.settingsIntro), form, warning,
      make('div', {part: 'buttons', className: 'buttons'},
        button(text.reject, 'reject', () => decide([], 'reject-all')),
        button(text.accept, 'accept', () => decide(askable().map(({id}) => id), 'accept-all')),
        button(text.save, 'save', () => decide(chosen(), 'choose'))),
      policies());
    root.append(dialog);
    dialog.showModal();
  }

  return {
    showBanner, hideBanner, open,
    finish() {
      hideBanner();
      if (dialog?.open) dialog.close();
    },
    warn() {
      if (!dialog?.open) open();
      for (const input of dialog.querySelectorAll('input')) input.checked = false;
      warning.textContent = text.notSaved;
      warning.hidden = false;
    },
  };
}

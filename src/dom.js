import {css} from './style.js';

/** Makes elements of the banner, the settings and the placeholders. Text is only ever set as text. */
export const maker = document => function make(tag, {part, ...properties} = {}, ...children) {
  const element = document.createElement(tag);
  if (part) element.setAttribute('part', part);
  for (const [name, value] of Object.entries(properties)) {
    if (name in element) element[name] = value;
    else element.setAttribute(name, value);
  }
  element.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return element;
};

/** Gives an element its own shadow root with our styles and the theme. */
export function dress(host, make, theme) {
  if (theme) host.dataset.theme = theme;
  const root = host.attachShadow({mode: 'open'});
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {root.append(make('style', {}, css))}
  return root;
}

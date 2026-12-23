// Every theme keeps text, and the words on Accept and Reject, at 4.5:1 or more. test/look.test.mjs checks that.
export const themes = {
  light: {bg: '#fffaf2', text: '#2b2320', accent: '#8c1c2f', 'accent-text': '#fff', line: '#8a7b70', radius: '14px', 'button-radius': '8px'},
  dark: {bg: '#211c1b', text: '#f7efe7', accent: '#f3b9a4', 'accent-text': '#2b1510', line: '#a08f84', radius: '14px', 'button-radius': '8px'},
  vanilice: {bg: '#ffd3e0', text: '#3a0713', accent: '#c4102b', 'accent-text': '#fff', line: '#8d5a66', radius: '28px', 'button-radius': '23px'},
  ink: {bg: '#fff', text: '#111', accent: '#111', 'accent-text': '#fff', line: '#111', radius: '0px', 'button-radius': '0px'},
};
/** `auto` is light or dark, as the visitor's system says. */
export const themeNames = [...Object.keys(themes), 'auto'];
export const positions = ['bottom', 'bottom-left', 'bottom-right', 'center'];

// A colour set by the page always wins over the theme.
const values = name => Object.entries(themes[name]).map(([key, value]) => `--${key}: var(--vanilice-${key}, ${value});`).join(' ');
export const themeCss = `:host { ${values('light')} }
${Object.keys(themes).slice(1).map(name => `:host([data-theme=${name}]) { ${values(name)} }`).join('\n')}
:host([data-theme=dark]) { color-scheme: dark; }
@media (prefers-color-scheme: dark) { :host([data-theme=auto]) { ${values('dark')} color-scheme: dark; } }
`;

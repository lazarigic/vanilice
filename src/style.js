import {themeCss} from './themes.js';

// Change the look from the page: :root { --vanilice-accent: #7a2e2e } or #vanilice::part(title) { … }
export const css = themeCss + `
:host { color: var(--text); font: 400 16px/1.5 var(--vanilice-font, system-ui, sans-serif); text-align: start; }
:host(:not(.vanilice-embed)) { position: absolute; top: 0; left: 0; }
* { box-sizing: border-box; }
p, ul, h2 { margin: 0; }
.banner, .dialog { border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); color: var(--text); box-shadow: 0 10px 36px rgb(0 0 0 / .22); }
.banner {
  position: fixed; z-index: var(--vanilice-z, 2147483000); inset: auto 0 max(16px, env(safe-area-inset-bottom)) 0; margin-inline: auto;
  width: min(720px, 100% - 32px); max-height: calc(100dvh - 32px); overflow: auto; padding: 20px;
}
:host([data-position=bottom-left]) .banner { width: min(430px, 100% - 32px); margin-inline: 16px auto; }
:host([data-position=bottom-right]) .banner { width: min(430px, 100% - 32px); margin-inline: auto 16px; }
/* On a small screen the middle would cover what is read, so there it stays at the bottom. */
@media (min-width: 700px) and (min-height: 600px) { :host([data-position=center]) .banner { inset: 0; width: min(500px, 100% - 32px); height: fit-content; margin: auto; } }
.embed { display: grid; align-content: safe center; min-height: inherit; height: 100%; padding: 20px; overflow: auto; border: 1px solid var(--line); border-radius: var(--radius); background: var(--bg); color: var(--text); }
.title, h2 { font-family: var(--vanilice-heading-font, inherit); font-weight: 700; line-height: 1.25; }
.title { margin-bottom: 6px; font-size: 20px; }
h2 { font-size: 24px; }
a { color: inherit; text-underline-offset: .2em; }
.number { margin-top: 6px; font-size: 14px; overflow-wrap: anywhere; }
.links { display: flex; flex-wrap: wrap; gap: 0 20px; margin-top: 4px; font-size: 15px; }
.links a { padding-block: 10px; }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
button { font: inherit; cursor: pointer; }
.buttons button {
  flex: 1 1 125px; min-height: 46px; padding: 9px 16px; border: 1px solid var(--accent); border-radius: var(--button-radius);
  background: var(--accent); color: var(--accent-text); font-weight: 700;
}
.buttons .settings, .buttons .save { background: transparent; color: inherit; border-color: var(--line); }
:focus-visible { outline: 3px solid var(--text); outline-offset: 3px; }
.dialog { width: min(640px, 100% - 24px); max-height: calc(100dvh - 24px); padding: 22px; overflow: auto; }
.dialog::backdrop { background: rgb(0 0 0 / .5); }
.head { display: flex; align-items: start; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.close { flex: none; width: 44px; height: 44px; margin: -8px -8px 0 0; border: 0; border-radius: 50%; background: transparent; color: inherit; font-size: 28px; line-height: 1; }
.categories { margin-top: 14px; }
.category { padding: 14px 0; border-top: 1px solid color-mix(in srgb, var(--line) 45%, transparent); }
.line { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 44px; }
.line label { flex: 1; padding-block: 10px; font-weight: 700; cursor: pointer; }
.always { font-size: 15px; }
input { appearance: none; flex: none; position: relative; width: 52px; height: 30px; margin: 0; border: 2px solid var(--line); border-radius: 15px; background: transparent; cursor: pointer; }
input::after { content: ''; position: absolute; top: 4px; left: 4px; width: 18px; height: 18px; border-radius: 50%; background: var(--line); }
input:checked { border-color: var(--accent); background: var(--accent); }
input:checked::after { left: 26px; background: var(--accent-text); }
input:disabled { opacity: .5; cursor: not-allowed; }
.note { font-weight: 700; }
details { margin-top: 6px; }
summary { padding-block: 10px; cursor: pointer; }
ul { padding-left: 20px; font-size: 15px; overflow-wrap: anywhere; }
li { margin-top: 6px; }
.warning { margin-top: 12px; padding: 12px; border: 2px solid var(--accent); border-radius: var(--button-radius); font-weight: 700; }
@media (prefers-reduced-motion: no-preference) { input::after { transition: left .15s ease-out; } }
@media (forced-colors: active) { input:checked { background: Highlight; } }
@media print { :host { display: none; } }
@media (max-width: 480px) { .banner { padding: 16px; } .buttons { gap: 8px; } .buttons button { flex-basis: 110px; padding-inline: 10px; } .banner .buttons .settings, .dialog .buttons .save { flex-basis: 100%; } }
`;

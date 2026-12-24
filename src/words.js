import en from './languages/en.js';

// The words of the banner and the policy. `text` in vanilice.json overrides any of them, or adds a language.
// {name} parts are filled in when the text is shown. The browser file carries English only: the others are files of their own.
export const wordKeys = Object.keys(en).filter(key => key !== 'categories');
/** Needed only when the register has `proof`. */
export const proofKeys = ['answerProof', 'answerNumber'];
export const builtIn = {en};

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole);

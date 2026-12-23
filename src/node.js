import {languages} from './languages/index.js';
import {loadRegister as load} from './register.js';

export * from './register.js';
/** The same check with every language at hand. In the browser only the languages that the page loaded are known. */
export const loadRegister = raw => load(raw, languages);

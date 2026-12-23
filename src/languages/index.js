import bg from './bg.js';
import de from './de.js';
import en from './en.js';
import es from './es.js';
import fr from './fr.js';
import it from './it.js';
import srCyrl from './sr-Cyrl.js';
import srLatn from './sr-Latn.js';

/** Every language, for the commands and the build. The browser file must not import this. */
export const languages = {bg, de, en, es, fr, it, 'sr-Cyrl': srCyrl, 'sr-Latn': srLatn};

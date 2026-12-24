import latin from './sr-Latn.js';

const letters = {lj: 'љ', nj: 'њ', dž: 'џ', a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', đ: 'ђ', e: 'е', ž: 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', ć: 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', č: 'ч', š: 'ш'};
// Serbian Cyrillic is written from the Latin words, so the two never drift apart. {parts} and the signal's English name stay, and so does IP.
export function toCyrillic(text) {
  return text.split(/(\{\w+\}|Global Privacy Control|\bIP\b)/).map((part, index) => index % 2 ? part
    : part.replace(/lj|nj|dž|[a-zđžćčš]/gi, letter => {
      const small = letters[letter.toLowerCase()];
      if (!small) return letter;
      return letter[0] === letter[0].toLowerCase() ? small : small.toUpperCase();
    })).join('');
}
const cyrillic = value => typeof value === 'string' ? toCyrillic(value)
  : Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, cyrillic(inner)]));

export default cyrillic(latin);

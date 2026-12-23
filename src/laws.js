// Which laws to look at, and what changed in them. Nothing here reads the network or decides what is legal.

/** Mistakes in a file with sources, before anything is fetched. */
export function placeProblems(place) {
  const problems = [];
  const need = (fine, problem) => {if (!fine) problems.push(problem)};
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const link = value => text(value) && /^https:\/\//.test(value) && URL.canParse(value);
  if (!place || typeof place !== 'object' || Array.isArray(place)) return ['the file must hold one object'];
  need(/^[A-Z]{2}$/.test(place.id), '"id" must be the two-letter code of a country');
  need(text(place.name), '"name" is missing');
  need(place.members === undefined || (Array.isArray(place.members) && place.members.every(code => /^[A-Z]{2}$/.test(code))), '"members" must hold two-letter codes');
  for (const side of ['established', 'visitors']) need(text(place[side]?.says) && text(place[side]?.basis) && link(place[side]?.url), `"${side}" needs "says", "basis" and an https "url"`);
  if (!Array.isArray(place.sources) || !place.sources.length) return [...problems, '"sources" must be a list'];
  place.sources.forEach((source, index) => {
    const name = `source ${source?.id ?? index + 1}`;
    // The id becomes the name of a file.
    need(typeof source?.id === 'string' && /^[a-z0-9][a-z0-9-]{0,60}$/.test(source.id), `${name}: "id" may hold small letters, digits and "-"`);
    need(text(source?.title) && text(source?.why) && link(source?.url), `${name}: needs "title", "why" and an https "url"`);
    need(source?.read === undefined || link(source.read), `${name}: "read" must be an https address`);
    if (source?.kind === 'news') need(Array.isArray(source.words) && source.words.length && source.words.every(text), `${name}: news needs "words"`);
    else need(source?.kind === undefined && Array.isArray(source?.parts) && source.parts.length && source.parts.every(part => text(part?.from) && (part.to === undefined || text(part.to))), `${name}: needs "parts", each with "from" and maybe "to"`);
  });
  need(new Set(place.sources.map(source => source?.id)).size === place.sources.length, 'two sources have the same id');
  return problems;
}

const regions = new Intl.DisplayNames('en', {type: 'region'});
const inPlace = code => regions.of(code).replace(/^(?=United |European |Netherlands)/, 'the ');

/** The same id in two places would mix up their saved texts. */
export function sharedIds(places) {
  const ids = places.flatMap(({sources}) => sources.map(({id}) => id));
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}

/** Places whose law may matter: where the company is, and where its visitors are. */
export function lawsFor({site, categories}, places) {
  const company = site.established;
  const visitors = site.visitors ?? [];
  const covers = (place, code) => place.id === code || Boolean(place.members?.includes(code));
  const found = places.map(place => {
    const reasons = [];
    if (company && covers(place, company)) reasons.push({because: `the company is in ${inPlace(company)}`, ...place.established});
    // The seat already brings the whole law in. The rule for companies from elsewhere then adds nothing.
    else if (visitors.some(code => covers(place, code))) reasons.push({because: `visitors are in ${visitors.filter(code => covers(place, code)).map(inPlace).join(', ')}`, ...place.visitors});
    return {place, reasons};
  }).filter(({reasons}) => reasons.length);
  const advice = found.filter(({place}) => place.gpc).length && !categories.some(({gpc}) => gpc)
    ? ['Visitors are in the United States, but no category has "gpc": true. In some states a company the law covers must honour that browser signal.'] : [];
  const missing = [...new Set([company, ...visitors])].filter(code => code && !places.some(({id}) => id === code));
  return {found, missing, advice};
}

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bdquo: '„', sect: '§', times: '×', copy: '©', hellip: '…'};
const decode = text => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (whole, decimal, hex, name) => {
  if (name) return entities[name] ?? whole;
  const code = decimal ? Number(decimal) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});
const tidy = text => text.replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '').split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

export function textOf(body, type = '') {
  if (/json/.test(type)) return tidy(JSON.stringify(JSON.parse(body), null, 1));
  if (!/html|xml/.test(type)) return tidy(body);
  return tidy(decode(body.replace(/\r?\n/g, ' ').replace(/<!--.*?-->/g, ' ').replace(/<(script|style|noscript|svg)\b.*?<\/\1\s*>/gi, ' ')
    .replace(/<(?:br|\/?(?:p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|article|dt|dd))\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ')));
}

/** The parts of a page that hold the law, without menus and dates of the day. A missing part is an error, never "no change". */
export function cut(text, parts) {
  return parts.map(({from, to}) => {
    const start = text.indexOf(from);
    if (start < 0) throw new Error(`the page no longer has "${from}"`);
    const end = to === undefined ? text.length : text.indexOf(to, start + from.length);
    if (end < 0) throw new Error(`the page no longer has "${to}"`);
    return text.slice(start, end).trim();
  }).join('\n');
}

/** News of a feed that mention one of the words, one per line. */
export function newsOf(body, words) {
  const items = [...body.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/g)].map(([item]) => item);
  // Half a feed could hide the one item that matters.
  if (!/<\/(rss|feed|rdf:RDF)>\s*(<!--[\s\S]*?-->\s*)*$/.test(body) || items.length !== (body.match(/<(item|entry)[\s>]/g) ?? []).length) throw new Error('the feed is not whole');
  if (!items.length) throw new Error('the feed has no items');
  const field = (item, name) => textOf((item.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, ''), 'html').replace(/\n/g, ' ');
  return items.filter(item => {
    const said = `${field(item, 'title')} ${field(item, 'description')}`.toLowerCase();
    return words.some(word => said.includes(word.toLowerCase()));
  }).map(item => `${field(item, 'title')} (${field(item, 'link') || item.match(/<link\b[^>]*href="([^"]+)"/)?.[1] || 'no link'})`);
}

/** Lines that went and lines that came, in order. */
export function changes(before, after) {
  const [a, b] = [before.split('\n'), after.split('\n')];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let [endA, endB] = [a.length, b.length];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {endA--; endB--}
  const [x, y] = [a.slice(start, endA), b.slice(start, endB)];
  const all = (lines, sign) => lines.map(line => ({sign, line}));
  // Too different to compare line by line, for example a new layout of the whole page.
  if (x.length * y.length > 9_000_000) return [...all(x, '-'), ...all(y, '+')];
  const width = y.length + 1;
  const same = new Uint16Array((x.length + 1) * width);
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) {
    same[i * width + j] = x[i] === y[j] ? same[(i + 1) * width + j + 1] + 1 : Math.max(same[(i + 1) * width + j], same[i * width + j + 1]);
  }
  const result = [];
  let [i, j] = [0, 0];
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {i++; j++}
    else if (j >= y.length || (i < x.length && same[(i + 1) * width + j] >= same[i * width + j + 1])) result.push({sign: '-', line: x[i++]});
    else result.push({sign: '+', line: y[j++]});
  }
  return result;
}

const plain = text => String(text).replace(/\s+/g, ' ').replace(/[<>`[\]|]/g, '').trim();

export function report({date, changed, failing}) {
  const lines = [`# Law watch, ${date}`, ''];
  for (const {source, place, diff, explanation} of changed) {
    lines.push(`## ${plain(source.title)}`, '', `${plain(place.name)}. ${plain(source.why)}`, '', `Read it here: ${source.read ?? source.url}`, '');
    if (explanation?.error) lines.push(`No explanation: ${plain(explanation.error)}`, '');
    else if (explanation) {
      lines.push(`**Does it matter for this site? ${{yes: 'Probably yes', no: 'Probably not', unclear: 'Not clear'}[explanation.matters]}.** ${plain(explanation.summary)}`, '',
        ...(explanation.settings.length ? [`Look at: ${explanation.settings.map(plain).join(', ')}`, ''] : []),
        explanation.quoted ? `From the changed text: "${plain(explanation.quote)}"` : 'Careful: the explanation quotes words that are not in the changed text. Do not rely on it.', '',
        `Written by ${plain(explanation.by)}, which can be wrong. It is not legal advice.${explanation.partial ? ' It read only the first part of this long change.' : ''}`, '');
    }
    lines.push('```diff', ...diff.map(({sign, line}) => `${sign} ${line.replace(/```/g, "'''")}`), '```', '');
  }
  if (failing.length) lines.push('## Could not be checked', '', ...failing.map(({source, since, error}) => `- ${plain(source.title)}, since ${since}: ${plain(error)} (${source.url})`), '');
  return lines.join('\n');
}

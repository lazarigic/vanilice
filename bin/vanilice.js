#!/usr/bin/env node
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {idShape} from '../src/answer.js';
import {programs} from '../src/explain.js';
import {lawsFor, placeProblems} from '../src/laws.js';
import {policyData, policyHtml} from '../src/policy.js';
import {loadRegister} from '../src/node.js';
import {proofHandler} from '../src/proof.js';
import {findProof, forgetOld, nodeListener, saveTo} from '../src/proof-node.js';
import {compareRevision, snapshot} from '../src/revisions.js';
import {scan} from '../src/scan.js';
import {watch} from '../src/watch.js';

const help = `vanilice <command> [--register vanilice.json]

  init                     write a first vanilice.json to fill in
  check                    check the register, and that a changed list has a new revision
  freeze                   save this revision, the one visitors will be asked about
  policy --out <folder>    write the cookie policy, HTML and JSON for each language
  policy --out <folder> --check   only say whether the written policy is up to date
  scan <url>... [--accept] compare live pages with the register
  collect [--port 8787]    a small server that saves proof of each answer
  proof <number>           what one visitor answered, and what they were asked
        --folder <folder>  where the proof is, vanilice-proof by default
  laws                     which laws to look at, and why
  watch                    read those laws and report what changed since the last time
  watch --explain claude   also explain a change, with Claude Code or Codex on this computer
        --language sr-Latn the language of the explanation

vanilice does not give legal advice.`;

const {values, positionals: [command, ...rest]} = parseArgs({allowPositionals: true, options: {
  register: {type: 'string', default: 'vanilice.json'}, out: {type: 'string'}, check: {type: 'boolean'}, accept: {type: 'boolean'}, explain: {type: 'string'}, language: {type: 'string', default: 'en'}, port: {type: 'string', default: '8787'}, host: {type: 'string', default: '127.0.0.1'}, folder: {type: 'string'}, help: {type: 'boolean'},
}});
const file = path.resolve(values.register);
const revisions = path.join(path.dirname(file), 'vanilice-revisions');
const stop = message => {console.error(message); process.exit(1)};
const read = () => {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  return {raw, register: loadRegister(raw)};
};
const keptFile = number => path.join(revisions, number + '.json');
const lawFolder = path.join(path.dirname(file), 'vanilice-laws');
const lawPlaces = () => {
  const own = path.join(lawFolder, 'own');
  const from = folder => existsSync(folder) ? readdirSync(folder).filter(name => name.endsWith('.json')).map(name => {
    let place;
    try {place = JSON.parse(readFileSync(path.join(folder, name), 'utf8'))} catch (error) {stop(`${path.join(folder, name)}: ${error.message}`)}
    const problems = placeProblems(place);
    if (problems.length) stop(`${path.join(folder, name)}:\n- ${problems.join('\n- ')}`);
    return place;
  }) : [];
  // Your own file for a country replaces the one that comes with Vanilice.
  return [...new Map([...from(fileURLToPath(new URL('../laws/', import.meta.url))), ...from(own)].map(place => [place.id, place])).values()];
};
const applicable = () => {
  const {register} = read();
  if (!register.site.established && !register.site.visitors?.length) stop('Say where the company is and where its visitors are: "established" and "visitors" under "site" in ' + values.register);
  const places = lawPlaces();
  return {register, places, ...lawsFor(register, places)};
};
const proofFolder = () => values.folder ? path.resolve(values.folder) : path.join(path.dirname(file), 'vanilice-proof');
const kept = number => existsSync(keptFile(number)) ? JSON.parse(readFileSync(keptFile(number), 'utf8')) : undefined;

const commands = {
  init() {
    if (existsSync(file)) stop(`${values.register} already exists`);
    writeFileSync(file, readFileSync(new URL('../examples/starter.json', import.meta.url)));
    console.log(`Wrote ${values.register}. Fill it in, then run: vanilice check`);
  },
  check() {
    const {raw, register} = read();
    const {state} = compareRevision(register, raw, kept(register.revision));
    if (state === 'changed') stop(`Revision ${register.revision} is already saved with a different list. Visitors agreed to that list: raise "revision", then run: vanilice freeze`);
    console.log(`${values.register} is valid: ${register.services.length} services, revision ${register.revision}.`);
    if (state === 'new') console.log('This revision is not saved yet. Before it goes live, run: vanilice freeze');
    if (state === 'reworded') console.log('Only wording changed since this revision was saved. If the meaning changed too, raise "revision".');
  },
  freeze() {
    const {raw, register} = read();
    const numbers = existsSync(revisions) ? readdirSync(revisions).map(name => Number(path.parse(name).name)).filter(Number.isInteger) : [];
    if (kept(register.revision)) stop(`Revision ${register.revision} is already saved. A saved revision is never rewritten.`);
    if (numbers.some(number => number > register.revision)) stop(`Revision ${Math.max(...numbers)} is already saved, so the next one must be higher.`);
    mkdirSync(revisions, {recursive: true});
    writeFileSync(keptFile(register.revision), JSON.stringify(snapshot(register, raw), null, 2) + '\n');
    console.log(`Saved revision ${register.revision}. Keep the vanilice-revisions folder in version control.`);
  },
  policy() {
    if (!values.out) stop('Say where to write it: --out <folder>');
    const {register} = read();
    const files = register.languages.flatMap(language => [
      [`cookie-policy.${language}.html`, policyHtml(register, language)],
      [`cookie-policy.${language}.json`, JSON.stringify(policyData(register, language), null, 2) + '\n'],
    ]).map(([name, content]) => [path.join(values.out, name), content]);
    if (values.check) {
      const stale = files.filter(([name, content]) => !existsSync(name) || readFileSync(name, 'utf8') !== content).map(([name]) => name);
      if (stale.length) stop('Out of date: ' + stale.join(', '));
      return console.log('The written policy matches the register.');
    }
    mkdirSync(values.out, {recursive: true});
    for (const [name, content] of files) writeFileSync(name, content);
    console.log('Wrote ' + files.map(([name]) => name).join(', '));
  },
  async scan() {
    if (!rest.length) stop('Say what to scan: vanilice scan https://example.com/');
    const {register} = read();
    const {results, unseen} = await scan(register, rest, {accept: values.accept});
    const said = {before: 'before an answer', reject: 'after "Reject all"', accept: 'after "Accept all"'};
    for (const {url, state, problems} of results) {
      console.log(`${problems.length ? '✗' : '✓'} ${url}, ${said[state]}`);
      for (const {kind, what, service} of problems) console.log(`    ${kind}: ${what}${service ? `, from ${service}` : ''}`);
    }
    if (unseen.length) console.log('In the register but not seen on these pages: ' + unseen.join(', '));
    if (results.some(({problems}) => problems.length)) process.exitCode = 1;
  },
  async collect() {
    const {raw, register} = read();
    if (!register.proof) stop(`Say where the browser sends answers and how long you keep them: "proof": {"url": "/api/consent", "keepDays": 1095} in ${values.register}`);
    // An answer proves nothing if nobody can say what was asked.
    const {state} = compareRevision(register, raw, kept(register.revision));
    if (state === 'new' || state === 'changed') stop(`Revision ${register.revision} is not saved as it is now. Run: vanilice check`);
    const older = readdirSync(revisions).map(name => Number(path.parse(name).name)).filter(number => number < register.revision).flatMap(number => {
      const {register: old} = kept(number);
      try {return loadRegister(old) && [old]} catch (error) {
        console.error(`Answers to revision ${number} are not taken: ${error.message}`);
        return [];
      }
    });
    const folder = proofFolder();
    const clean = () => forgetOld(folder).catch(error => console.error(`Old proofs were not deleted: ${error.message}`));
    await clean();
    setInterval(clean, 6 * 3600_000).unref();
    const take = nodeListener(proofHandler(raw, {save: saveTo(folder), older}));
    const server = createServer({requestTimeout: 10_000}, (request, response) => {
      if (request.url.split('?')[0] === register.proof.url) take(request, response).catch(error => {console.error(error); response.destroy()});
      else response.writeHead(404).end();
    });
    server.on('error', error => stop(error.message));
    server.listen(Number(values.port), values.host, () => console.log(`Saving answers sent to http://${values.host}:${server.address().port}${register.proof.url} in ${folder}, for ${register.proof.keepDays} days.`));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {server.close(); server.closeIdleConnections()});
  },
  async proof() {
    const [number] = rest;
    if (!idShape.test(number ?? '')) stop('Say which answer: vanilice proof <number>. The visitor sees the number in the privacy settings, 32 letters and digits.');
    const found = await findProof(proofFolder(), number);
    if (!found.length) stop(`There is no answer with this number in ${proofFolder()}`);
    const how = {'accept-all': '"Accept all"', 'reject-all': '"Reject all"', choose: 'a choice in the settings', embed: 'the button on a video or a map'};
    for (const {id, at, answered, revision, language, action, gpc, granted, refused} of found) {
      console.log(`${id === number ? '→' : ' '} ${answered}  ${id}`);
      console.log(`    saved on the server ${at}`);
      console.log(`    ${how[action]}, in ${language}, revision ${revision}${gpc ? ', the browser sent Global Privacy Control' : ''}`);
      console.log(`    allowed: ${granted.join(', ') || 'nothing'}\n    refused: ${refused.join(', ') || 'nothing'}`);
    }
    for (const revision of [...new Set(found.map(one => one.revision))].sort((a, b) => a - b)) {
      const saved = kept(revision);
      if (!saved) {
        console.log(`\nWhat revision ${revision} asked is not known: ${keptFile(revision)} is missing`);
        continue;
      }
      console.log(`\nRevision ${revision} asked about:`);
      for (const {category, id, provider, stores} of saved.scope.services) console.log(`  ${category}: ${id}, ${provider}${stores.length ? ` (${stores.map(({name}) => name).join(', ')})` : ''}`);
      console.log(`  The whole list: ${keptFile(revision)}`);
    }
  },
  laws() {
    const {found, missing, advice} = applicable();
    for (const {place, reasons} of found) for (const {because, says, basis, url} of reasons) console.log(`${place.name}, because ${because}\n  ${says}\n  ${basis}\n  ${url}\n`);
    if (missing.length) console.log(`Vanilice has no own list of sources for: ${missing.join(', ')}. Ask a lawyer there, or add a file to vanilice-laws/own/.\n`);
    for (const line of advice) console.log(line + '\n');
    console.log('This is a place to start, not legal advice.');
  },
  async watch() {
    if (values.explain && !Object.hasOwn(programs, values.explain)) stop('--explain takes: ' + Object.keys(programs).join(' or '));
    const {register, places, missing} = applicable();
    const {first, same, changed, failing, reportFile} = await watch({register, places, folder: lawFolder, program: values.explain, language: values.language});
    for (const [list, word] of [[first, 'saved for the first time'], [same, 'no change'], [changed, 'CHANGED']]) for (const {source} of list) console.log(`${word}: ${source.title}`);
    for (const {source, error, since} of failing) console.log(`could not be checked since ${since}: ${source.title} (${error})`);
    if (missing.length) console.log(`No sources for: ${missing.join(', ')}`);
    if (reportFile) {
      console.log(`Read the report: ${reportFile}`);
      process.exitCode = 2;
    }
  },
};

if (values.help || !Object.hasOwn(commands, command ?? '')) {
  console.log(help);
  process.exitCode = values.help ? 0 : 1;
} else {
  try {await commands[command]()} catch (error) {stop(error.message)}
}

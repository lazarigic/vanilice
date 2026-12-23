<p align="center">
  <a href="https://lazarigic.github.io/vanilice/"><img src="docs/readme/hero.webp" width="100%" alt="Vanilice, with a smiling cookie: two round halves and jam between them"></a>
</p>

<h1 align="center">The cookie banner and the cookie policy, from one file</h1>

<p align="center">
  An open source consent tool that you host yourself.<br>
  It also watches the privacy laws of the countries you work in.
</p>

<p align="center">
  <a href="https://lazarigic.github.io/vanilice/"><b>Try it</b></a> &nbsp;·&nbsp;
  <a href="#start-without-npm"><b>Get started</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/lazarigic/vanilice/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="#what-it-cannot-do"><b>What it cannot do</b></a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><b>Changes</b></a>
</p>

<p align="center"><sub>11.5 KB compressed &nbsp;·&nbsp; no dependencies &nbsp;·&nbsp; 7 languages &nbsp;·&nbsp; MIT</sub></p>

<br>

## Change the jam, both halves change

<img align="right" width="400" src="docs/readme/cookie.webp" alt="A cookie cut in half: the banner on top, the file as the jam, the cookie policy at the bottom">

*Vanilice* are small Serbian cookies: two halves held together by jam.

Here the top half is the **banner**, the bottom half is the **policy**, and the jam is **your file**. It lists what your
site stores in a visitor's browser.

The banner, the policy and the checks are all made from that file, so they cannot disagree.

[Try it on the page](https://lazarigic.github.io/vanilice/#try): change the name, the term or the language, and look at
both halves.

> Vanilice does not give legal advice. It shows and does what you wrote. Have a lawyer read the text.

<br clear="right">

## What you get

<table>
  <tr><td><b>A fair question</b></td><td>"Reject all" and "Accept all" look the same. Nothing is turned on in advance.</td></tr>
  <tr><td><b>Nothing runs early</b></td><td>Scripts, videos and maps that you mark in your HTML wait for a yes.</td></tr>
  <tr><td><b>Google, when it may</b></td><td>Consent Mode v2 is built in, and Tag Manager loads only after permission, unless you choose otherwise.</td></tr>
  <tr><td><b>The browser's own no</b></td><td>Global Privacy Control wins over "Accept all" where you say so.</td></tr>
  <tr><td><b>A real way back</b></td><td>When a visitor takes permission back, their cookies, localStorage and sessionStorage from your list are deleted.</td></tr>
  <tr><td><b>Your look</b></td><td>Five themes, four places on the screen, and your own colours.</td></tr>
  <tr><td><b>Your language</b></td><td>English is inside. Bulgarian, French, German, Italian, Serbian (Latin and Cyrillic) and Spanish are small files that you add. Any other goes in the register.</td></tr>
  <tr><td><b>A scanner</b></td><td>It opens your live page and reports anything the register does not name.</td></tr>
  <tr><td><b>A law watch</b></td><td>It reads the cookie and privacy rules of your countries and reports what changed.</td></tr>
</table>

<p align="center">
  <a href="https://lazarigic.github.io/vanilice/#look"><img src="docs/readme/themes.webp" width="820" alt="The same banner in four themes: light, dark, vanilice and ink. Reject all and Accept all are equal in each"></a>
</p>
<p align="center"><sub>The fifth theme, <code>auto</code>, is light or dark as the visitor's system. <a href="https://lazarigic.github.io/vanilice/#look">Try them on.</a></sub></p>

## Start without npm

1. Download `vanilice.js` from [the latest release](https://github.com/lazarigic/vanilice/releases/latest) and put it on
   your site.
2. Copy [examples/plain.html](examples/plain.html). It is a whole page: the register, a script that waits, a video that
   waits, and the button that opens the settings again. Fill in your own names, addresses and services.
3. Keep the start in `<head>`, before any other tag:

```html
<script src="/vanilice.js"></script>
<script>
  Vanilice.start(cookieRegister, {theme: 'auto'});
</script>
```

The commands below (the policy, the checks, the law watch) need Node, but they can run on your own computer. The site
itself needs only the file.

## Start with npm

```bash
npm install github:lazarigic/vanilice
npx vanilice init      # writes vanilice.json, fill it in
npx vanilice check
npx vanilice freeze    # keeps a copy of the list, before it goes live
```

Copy `node_modules/vanilice/dist/vanilice.js` to your site and start it as above, or with Tag Manager:

```html
<script src="/vanilice.js"></script>
<script>
  Vanilice.start(cookieRegister, {gtm: {id: 'GTM-XXXXXXX'}});
</script>
```

`cookieRegister` is the content of `vanilice.json`. With a bundler:

```js
import {start} from 'vanilice';
import register from './vanilice.json';

const consent = start(register, {
  onDecision({granted, fresh, withdrawn}) {
    if (granted.includes('marketing')) loadPixel();
  },
});
```

Put a link in the footer, so the answer can be changed on every page:

```html
<button type="button" data-vanilice-open>Your privacy choices</button>
```

Remove the old Tag Manager snippet: Vanilice loads the container itself.

## Scripts, videos and maps that wait

<img align="right" width="340" src="docs/readme/waiting.webp" alt="The note in place of a video: who shows it, what you allow, and the buttons Allow and show, and Settings">

Mark them with a category from your register. Until there is a yes, a video leaves a note of the same size with a button.

For videos and maps there are ready words under the category id `media`. Add `{"id": "media"}` to `categories`.

<br clear="right">

```html
<script type="text/plain" data-vanilice="analytics" src="/counter.js" defer></script>
<script type="text/plain" data-vanilice="analytics">count('visit');</script>
<script type="text/plain" data-vanilice="analytics" data-type="module" src="/stats.js"></script>

<iframe data-vanilice="media" data-src="https://video.example.com/embed/1" title="Our film" width="560" height="315"></iframe>
```

<details>
<summary><b>The rules, one by one</b></summary>

- `type="text/plain"` and `data-src` are what keeps the browser from loading them. Without these they load at once, and the
  console says so.
- Marked scripts run once, after the page is read and a yes is saved, in the order they stand in the page. Scripts with
  `async` and modules written inside the page do not hold up the next one. Attributes such as `async`, `integrity`,
  `crossorigin` and `nonce` are kept. For a module write `data-type="module"`. A script that waits for `DOMContentLoaded`
  comes too late for it, and `document.write` does not work.
- The button on the note allows that one category for the whole site. If there was
  no answer yet, the other categories count as refused.
- What is added to the page later is found too.
- An unknown category never runs. The console names it, and so does `vanilice scan`.
- After a withdrawal the page reloads, because a script that runs cannot be stopped. With `reloadOnWithdrawal: false` only
  frames are taken away.

</details>

## The register

The register is the file `vanilice.json`. See [examples/starter.json](examples/starter.json) for a whole one.

<details>
<summary><b>All settings</b></summary>

| Setting | Meaning |
|---|---|
| `site` | name, who is responsible (`controller`), `contact`, and the policy addresses per language |
| `site.established`, `site.visitors` | where the company is and where its visitors are, as two-letter codes. Only the law watch uses them |
| `languages` | the first one is used when the page's `lang` matches none |
| `revision` | raise it when the list changes in a way visitors must agree to again |
| `rememberDays` | how long an answer is kept, 180 by default, at most 365 |
| `retired` | cookies of an old tool, deleted on every visit |
| `categories` | `required`, the Consent Mode signals it opens, and `gpc: true` when the browser signal turns it off |
| `services` | who, why, which hosts, and every stored item with its purpose and term |
| `services[].beforeConsent` | what this service receives before an answer, if anything. It is printed in the policy |
| `text` | your own words, or a new language |

There are ready words for the category ids `necessary`, `preferences`, `analytics`, `marketing` and `media`. For another id
write `name`, `short` and `description` in `text.<language>.categories`.

A name is exact, or its beginning followed by one `*`: `_ga_*`. Add `path` or `domain` to a cookie that is not set for
the whole site, otherwise it cannot be deleted from other pages. Such a cookie needs its exact name. One name may belong
to one category only.

</details>

## Languages

| Code | Language | | Code | Language |
|---|---|---|---|---|
| `en` | English, inside the main file | | `fr` | French |
| `bg` | Bulgarian | | `it` | Italian |
| `de` | German | | `sr-Latn` | Serbian, Latin |
| `es` | Spanish | | `sr-Cyrl` | Serbian, Cyrillic |

Name the languages in the register, then load a file for each one except English, before `start`:

```html
<script src="/vanilice.js"></script>
<script src="/vanilice.de.js"></script>
```

```js
import {start} from 'vanilice';
import de from 'vanilice/languages/de';

start(register, {words: {de}});
```

The commands know all languages without this. If a file is missing, the register is not valid, so nothing optional runs and
the console names the file.

**An AI proofread the translations. A native speaker and a lawyer have not read them.** Read them before you use them, and change any
sentence in `text`. Corrections are welcome.

## Commands

```bash
npx vanilice check                        # is the register whole, does a changed list have a new revision
npx vanilice freeze                       # save this revision before it goes live
npx vanilice policy --out policy          # the cookie policy, HTML and JSON per language
npx vanilice policy --out policy --check  # for CI: fails when the written policy is old
npx vanilice scan https://example.com/    # needs: npm install --save-dev playwright
npx vanilice laws                         # which laws to look at, and why
npx vanilice watch                        # what changed in them since the last time
```

`freeze` keeps a copy of every revision in `vanilice-revisions/`. Keep that folder in version control: it shows what
visitors were asked.

`scan` visits with a clean browser twice: before an answer, and after "Reject all". With `--accept` it also accepts,
which on a live site counts as a real visit in your statistics. It reads cookies, localStorage and sessionStorage, in
frames too, but not IndexedDB, and only on the pages you name.

## Law watch

Which rules matter depends on where the company is and where its visitors are. Often both count: a company in the
European Union has to follow GDPR for visitors from everywhere, and may also have to follow the law of the country it
sells to. Say it in the register:

```json
"site": {"established": "BG", "visitors": ["US", "RS"]}
```

`npx vanilice laws` lists the laws to look at, each with its article and a link. `npx vanilice watch` reads those
sources, compares them line by line with the texts in `vanilice-laws/`, and writes a report there when something
changed. Keep that folder in version control.

| Exit code | Meaning |
|---|---|
| 0 | nothing to read. A source that failed today is named on the screen |
| 2 | there is a new report: a change, or a source that has not been readable for three days |
| 1 | the command could not run |

There are sources for the EU, Bulgaria, Serbia and the United States. For another country, or to correct one, put a file
like [laws/rs.json](laws/rs.json) in `vanilice-laws/own/`. Please send it here too.

<details>
<summary><b>An explanation in plain words</b></summary>

This is optional. The watch itself uses no AI and costs nothing.

```bash
npx vanilice watch --explain claude --language sr-Latn   # or: --explain codex
```

Only when something changed, the changed lines and your list of services go to Claude Code or Codex, the official
program on your computer, under your own account. Install it and sign in once, as you normally do. Vanilice has no
sign-in of its own and never sees a password or a token. The program is started without tools, files and web, and if
Codex uses a tool anyway, its answer is thrown away. The answer is
marked as written by AI, and a quote that is not in the changed text is pointed out.

</details>

<details>
<summary><b>Every day</b></summary>

On your own computer or server, with cron:

```cron
17 6 * * * cd /path/to/site && npx vanilice watch --explain claude || your-command-that-sends-a-message
```

On GitHub, copy [examples/law-watch.yml](examples/law-watch.yml). It opens an issue when there is a report. For an
explanation there, use your own API key: a personal sign-in does not belong on a shared server.

</details>

## Options for `start`

| Option | Default | |
|---|---|---|
| `language` | the page's `lang` | |
| `theme` | `'light'` | `'light'`, `'dark'`, `'auto'` (as the visitor's system), `'vanilice'` or `'ink'` |
| `position` | `'bottom'` | `'bottom'`, `'bottom-left'`, `'bottom-right'` or `'center'`. On a small screen it is always at the bottom |
| `words` | none | languages other than English, with a bundler: `{de}` |
| `banner` | `true` | `false` on the policy pages, so nothing covers the text |
| `consentMode` | `true` | write Consent Mode commands to `dataLayer` |
| `gtm` | none | `{id, load}`. `load: 'after-consent'` (default) or `'always'` |
| `reloadOnWithdrawal` | `true` | a script that already runs cannot be stopped, only left behind |
| `onDecision` | none | called for a remembered answer (`fresh: false`) and for a new one (`fresh: true`), never before an answer |
| `onReceipt` | none | called once per new answer, for your own log. It has no name, address or IP |

`start` returns `{granted(id), open(), reset(), language}`.

With `gtm.load: 'always'`, Google receives requests without cookies before the visitor answers. Tags from other
companies do not follow Consent Mode by themselves: give each one a consent check in Tag Manager. Describe this in
`beforeConsent`, and ask your lawyer whether it is allowed for you.

## Look

Choose a theme and a place in `start`. The page decides this, not the register, because the look is not part of what a
visitor agrees to.

```js
Vanilice.start(cookieRegister, {theme: 'dark', position: 'bottom-right'});
```

Your own colours win over any theme. [The fitting room](https://lazarigic.github.io/vanilice/#look) writes this for you and
says when a colour is hard to read:

```css
:root {
  --vanilice-bg: #fffaf2;
  --vanilice-text: #2b2320;
  --vanilice-accent: #8c1c2f;        /* both "Reject all" and "Accept all" */
  --vanilice-accent-text: #fff;
  --vanilice-line: #8a7b70;
  --vanilice-font: Georgia, serif;
  --vanilice-heading-font: Georgia, serif;
  --vanilice-radius: 14px;
  --vanilice-button-radius: 8px;
}
#vanilice::part(title) { letter-spacing: .02em; }
.vanilice-embed::part(embed-text) { font-size: 15px; }
```

In every theme the text and the words on both buttons have a contrast of at least 4.5:1, and a test keeps it so. With your
own colours that is up to you. Please do not use `::part` to make one answer weaker than the other.

## What it cannot do

- A page cannot delete HttpOnly cookies or cookies of other sites. The policy says so.
- Safari keeps cookies written by a page for at most 7 days, so Safari visitors are asked again sooner.
- It cannot hold a script or a frame that you did not mark. Mark it, or load it from `onDecision`.
- It asks first everywhere. There is no opt-out mode for visitors from the United States.
- It does not find out where a visitor is, so every visitor gets the same question.
- One answer counts for one host name. `www.example.com` and `shop.example.com` ask separately.
- It keeps no log of answers on a server. `onReceipt` gives you a record to send to your own.
- There is no IAB TCF. Sites that show ads through AdSense, Ad Manager or AdMob in Europe need a certified tool.
- The law watch reports changes in the sources it knows. It can miss a change, and it never changes your register.
- It does not decide which law applies to you. `laws` is a place to start.

## Development

```bash
npm install && npx playwright install chromium webkit && npm test
```

What changed between versions is in [CHANGELOG.md](CHANGELOG.md), and why it is built this way in [docs/PLAN.md](docs/PLAN.md).

[MIT licence](LICENSE).

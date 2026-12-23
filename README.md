# Vanilice

One file lists what your site stores in a visitor's browser. The consent banner, the cookie policy and the checks are
all made from that file, so they cannot disagree.

*Vanilice* are small Serbian cookies: two halves held together by jam. Here one half is the banner, the other is the
policy, and the register is the jam.

- The browser file has no dependencies and is about 10 KB compressed. You host it yourself.
- "Reject all" and "Accept all" look the same. Nothing is turned on in advance.
- Google Consent Mode v2 is built in, and Tag Manager loads only when it may.
- Global Privacy Control wins over "Accept all" where you say so.
- When a visitor takes permission back, their cookies, localStorage and sessionStorage from your list are deleted.
- English, Serbian Latin and Serbian Cyrillic are included. Other languages go in the register.
- A scanner opens your live page and reports anything the register does not name.

Vanilice does not give legal advice. It shows and does what you wrote. Have a lawyer read the text.

## Start

```bash
npm install vanilice
npx vanilice init      # writes vanilice.json, fill it in
npx vanilice check
```

On the page, in `<head>`, before any other tag:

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

## The register

See [examples/starter.json](examples/starter.json) for a whole one.

| Setting | Meaning |
|---|---|
| `site` | name, who is responsible (`controller`), `contact`, and the policy addresses per language |
| `languages` | the first one is used when the page's `lang` matches none |
| `revision` | raise it when the list changes in a way visitors must agree to again |
| `rememberDays` | how long an answer is kept, 180 by default, at most 365 |
| `retired` | cookies of an old tool, deleted on every visit |
| `categories` | `required`, the Consent Mode signals it opens, and `gpc: true` when the browser signal turns it off |
| `services` | who, why, which hosts, and every stored item with its purpose and term |
| `services[].beforeConsent` | what this service receives before an answer, if anything. It is printed in the policy |
| `text` | your own words, or a new language |

A name is exact, or its beginning followed by one `*`: `_ga_*`. Add `path` or `domain` to a cookie that is not set for
the whole site, otherwise it cannot be deleted from other pages. Such a cookie needs its exact name. One name may belong
to one category only.

## Commands

```bash
npx vanilice check                        # is the register whole, does a changed list have a new revision
npx vanilice freeze                       # save this revision before it goes live
npx vanilice policy --out policy          # the cookie policy, HTML and JSON per language
npx vanilice policy --out policy --check  # for CI: fails when the written policy is old
npx vanilice scan https://example.com/    # needs: npm install --save-dev playwright
```

`freeze` keeps a copy of every revision in `vanilice-revisions/`. Keep that folder in version control: it shows what
visitors were asked.

`scan` visits with a clean browser twice: before an answer, and after "Reject all". With `--accept` it also accepts,
which on a live site counts as a real visit in your statistics. It reads cookies, localStorage and sessionStorage, in
frames too, but not IndexedDB, and only on the pages you name.

## Options for `start`

| Option | Default | |
|---|---|---|
| `language` | the page's `lang` | |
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

```css
#vanilice {
  --vanilice-bg: #fffaf2;
  --vanilice-text: #2b2320;
  --vanilice-accent: #8c1c2f;
  --vanilice-accent-text: #fff;
  --vanilice-line: #8a7b70;
  --vanilice-font: Georgia, serif;
  --vanilice-heading-font: Georgia, serif;
  --vanilice-radius: 14px;
  --vanilice-button-radius: 8px;
}
#vanilice::part(title) { letter-spacing: .02em; }
```

## What it cannot do

- A page cannot delete HttpOnly cookies or cookies of other sites. The policy says so.
- Safari keeps cookies written by a page for at most 7 days, so Safari visitors are asked again sooner.
- It does not block scripts you put on the page yourself. Load them from `onDecision`.
- There is no IAB TCF. Sites that show ads through AdSense, Ad Manager or AdMob in Europe need a certified tool.
- It does not follow changes in the law.

## Development

```bash
npm install && npx playwright install chromium webkit && npm test
```

MIT licence.

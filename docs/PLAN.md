# Vanilice: how it is built, and why

Vanilice are small Serbian cookies: two halves held together by jam. Here the halves are the consent banner and the
cookie policy, and the jam is one register file that both are made from.

## Why

On many sites the banner, the cookie policy and the code are three separate things. One is changed and the others are not,
and then the policy no longer says what the site does. Here all three come from one file, and a scanner compares that file
with the live page.

A hosted consent platform is a good choice for a publisher who needs IAB TCF, for a large team, or for someone who wants a
library of ready legal clauses. Vanilice is for a smaller site that prefers to:

- host the banner itself, without an account, a page-view limit or another company in the request
- keep the list of cookies in version control, next to the code
- have a look and words it can change completely
- know that "no" is as easy as "yes", in every theme

## Kinds of sites it has to work on

| Site | How it loads | What it needs |
|---|---|---|
| Static HTML, tags after consent | plain `<script>` | markup that waits, GPC that wins over "Accept all", a policy page without a banner |
| Single-page app | ES module | telling a remembered answer from a new one, own localStorage keys under consent, markup that is added later |
| Tag Manager loads at once (Consent Mode "advanced") | inline in `<head>` | everything denied in `dataLayer` before the container loads |
| More than one language | any of these | the language follows the page's `lang`, and only the languages in use are loaded |

## Decision: our own small dialog, not a wrapper around `vanilla-cookieconsent`

The first plan was to build on `vanilla-cookieconsent` 3.3.1 (MIT). The review of the plan checked its code and found
that we would have to switch off or work around most of what it does:

- it runs managed scripts and clears cookies before our callback, so our checks would come too late
- an accepted category wins over the GPC signal
- a stored answer is known only after an asynchronous start, too late for the Consent Mode update in `<head>`
- when the browser refuses the cookie it still reports consent
- `reset()` keeps the cookie and tells nobody

What was left was a dialog. `<dialog>` in current browsers gives focus handling, Escape and the backdrop, so the whole
browser file is smaller than the library alone. `vanilla-cookieconsent` stays a good choice for a site that needs only a
banner.

Vanilice therefore has: one register for banner, policy, clearing and scanning; a policy generator; Consent Mode v2;
GPC that wins; clearing of all three kinds of storage; a scanner; saved revisions.

Non-goals: IAB TCF, geo-targeting, legal advice, a hosted service, mobile SDKs.

## The register: `vanilice.json`

Plain JSON so any language can read it. No code in it.

```json
{
  "site": {"name": "Example", "controller": "Example Ltd, Street 1, City", "contact": "privacy@example.com",
           "policyUrl": {"en": "/cookies/"}, "privacyUrl": {"en": "/privacy/"}},
  "languages": ["en"],
  "revision": 1,
  "rememberDays": 180,
  "cookieName": "vanilice",
  "retired": ["_iub_cs-*"],
  "categories": [
    {"id": "necessary", "required": true},
    {"id": "analytics", "consentMode": ["analytics_storage"]},
    {"id": "marketing", "consentMode": ["ad_storage", "ad_user_data", "ad_personalization"], "gpc": true}
  ],
  "services": [
    {"id": "ga4", "name": "Google Analytics", "provider": "Google", "category": "analytics",
     "policyUrl": "https://policies.google.com/privacy", "hosts": ["*.google-analytics.com", "www.googletagmanager.com"],
     "purpose": {"en": "Counts visits."},
     "stores": [{"name": "_ga", "type": "cookie", "lasts": {"days": 730}, "purpose": {"en": "Tells visitors apart."}},
                {"name": "_ga_*", "type": "cookie", "lasts": {"days": 730}, "purpose": {"en": "Keeps the visit together."}}]}
  ],
  "text": {"en": {}}
}
```

- `name` is exact or ends in one `*` (prefix). No regular expressions, so the file cannot hold a slow or wrong one.
- `lasts` is `{"days"|"hours"|"minutes": n}`, `"session"` or `"until-cleared"`; words come from the language file.
- Consent Mode signals never mentioned by a category stay `denied` in every update. `security_storage` is granted.
- A change of services, hosts, stores, terms or categories needs a new `revision`. `vanilice check` compares with the saved one.
- `retired` names are deleted on start (the old platform's cookies). They may not match a name the register still uses.
- `text` overrides any built-in word or adds a language. A language with missing words is a validation error, not an
  English fallback.
- The look is not in the register. It is not part of what a visitor agrees to, and one site can use two looks.

## In the browser

`start(register, options)` does everything up to loading Tag Manager before it returns, in this order: Consent Mode
default, read the answer, clear what is not allowed, Consent Mode update, `onDecision`, Tag Manager.

- A grant exists only if the answer was really saved, belongs to this revision, is not too old, and GPC does not forbid it.
- Withdrawal, reset, another tab, an expired answer and a new GPC signal all go through one function: update to denied,
  clear, call `onDecision`, reload.
- Tabs hear about a new answer at once through BroadcastChannel, and check again every minute and when shown.
- If the register is not valid, everything stays denied and Tag Manager is not loaded.
- Text is set as text, never as HTML. Links are checked. Styles live in a shadow root and work with a strict CSP.

### Markup that waits

- A marked script is inert for the browser (`type="text/plain"`), and a marked frame has no `src`. If Vanilice does not load
  or the register is broken, they stay that way.
- Nothing runs before the page is read, because half of an inline script must never run. The next script is looked up again
  each time, so an answer that changes while a file loads is respected, and the order of the page is kept.
- The marked script stays where it is and a copy runs once. A page that manages its own elements still finds the original.
- A frame that loses permission is emptied before the reload, because a visitor can cancel a reload.
- The button on a waiting frame is an answer like any other: it is saved, it gives a receipt, and it is refused where the
  browser signal forbids it.

### Themes and languages

- A theme is a list of values for the same variables. One rule draws both answers, so no theme can make them differ.
- `center` has no curtain over the page and is not modal: the page can be read before an answer.
- Every language except English is a file of its own that only holds words.

## Policy: `vanilice policy`

Writes per language an HTML fragment (headings, a table per category, how to change the answer, who is responsible)
and a JSON file for sites that render it themselves. It describes only what is in the register and says at the top of
the file that it is generated. `--check` fails when the written files are out of date, for CI.

## Scanner: `vanilice scan <url>...`

Uses Playwright (optional peer dependency) in a clean profile per state: before any answer, after Reject, after Accept
(only with `--accept`, because on a live site it would count as a real visit). It reports

- stores and third-party hosts found that the register does not name
- anything non-necessary found before an answer or after Reject (exit code 1)
- register entries that were never seen (information only)

It never prints cookie values.

## Receipts and proof

`onReceipt` gives the site a small record of each new answer: a random number, time, revision, language, what was granted
and refused, whether the GPC signal was on.

`proof` in the register sends the same record to the site's own server. It is in the register because the policy has to say it,
and it takes only a path, so no register can send answers to another company.

- The answer never waits for the server. The record waits in localStorage until the server has it, and every page tries again.
  WebKit was seen to drop a `keepalive` request when the page reloads at once, which is just what happens after a withdrawal.
- Each waiting record has a key of its own, apart from the answer. In the cookie, a late reply in one tab could have written an
  old yes over a new no from another tab.
- The number is in the cookie only with `proof`. Each record names the one before it, so one number gives the whole history.
- The endpoint is public. It builds a new record from known values and never saves what was sent as it was sent. It refuses
  what the banner of a known revision could not have given, and it has a limit for size and for records a minute.
- A file is named after the last day its answers are kept, so a term is kept by deleting whole files, and each answer keeps the
  term that the visitor read. Every record starts a new line, so a crash can break only the one that was being written.
- `collect` starts only when the revision is saved. An answer proves nothing if nobody can say what was asked.

## Moving a site from another tool

Write the register, run `vanilice check`, scan the live site, choose a look, replace the old loader, and mark the scripts and
frames or move them behind `onDecision`. Old answers are not carried over: visitors are asked once more, since the text
they agreed to changes. Export the old tool's log of answers first, and put its cookies in `retired`.

## Law watch

- `site.established` and `site.visitors` choose places from `laws/*.json`. A place names its members, the rule for a
  company that has its seat there, the rule for a company that only has visitors there, and its sources.
- A source is the text between two marks on a page, or news of a feed that mention a word. A missing mark, an odd answer
  or an empty page is a failure, never "no change".
- The report is written before the new text is saved, so a crash repeats a change instead of losing it.
- An AI is asked only about a change that was already found, and it only explains. It runs in an empty folder without
  tools, because the text comes from the web. It never changes the register.
- There is no sign-in in Vanilice. The person signs in to Claude Code or Codex themselves.

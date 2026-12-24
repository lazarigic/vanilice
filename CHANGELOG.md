# Changes

## 0.3.0, 24 December 2026

New

- Proof of consent. With `proof` in the register each new answer is also saved on your own server: `vanilice collect` is a
  small receiver for Node, `vanilice/proof` a handler for your own server code, and `vanilice proof <number>` finds an answer
  again. The policy and the settings say so. Without `proof` nothing changes.
- With `proof`, a language written by hand in `text` needs two new sentences: `answerProof` and `answerNumber`.

## 0.2.1, 23 December 2026

- An AI proofread the translations. Corrected sentences in Bulgarian, French, German, Italian and Serbian.
- A clearer README, with pictures.

## 0.2.0, 23 December 2026

New

- Scripts and frames that you mark in HTML with `data-vanilice` wait for a yes. A waiting frame shows a note with a button.
- Themes: `light`, `dark`, `auto`, `vanilice` and `ink`. Places: `bottom`, `bottom-left`, `bottom-right` and `center`.
- Bulgarian, French, German, Italian and Spanish. Nobody who speaks them natively has read them yet.
- Ready words for a `media` category: videos and maps from other sites.
- `vanilice scan` names marked scripts and frames whose category is not in the register.
- A way to start without npm: files on the release page and [examples/plain.html](examples/plain.html).
- The landing page has a fitting room for themes and colours.

Changed, look at these when you come from 0.1

- Only English is inside the browser file. For Serbian load `vanilice.sr-Latn.js` or `vanilice.sr-Cyrl.js` too, or pass
  `words`. See Languages in the README.
- A language written by hand in `text` needs two new sentences: `embedText` and `embedButton`. `vanilice check` says so.
- On a phone "Reject all" and "Accept all" stand side by side when their words fit.

## 0.1.0, 23 December 2026

- First version: one register for the banner, the cookie policy, the checks and the law watch.

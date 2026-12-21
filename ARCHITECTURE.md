# Architecture

## Files

- `src/ts-core.ts`: the real TypeScript compiler with an in-memory `CompilerHost` (ES2020 lib bundled with `import.meta.glob(?raw)`, plus a tiny typed declaration of the sandbox's `console`, `document`, `fetch` and timers). `typecheck()` returns the first error (strict mode, `noImplicitReturns`), `transpile()` strips types and decodes the source map into a line map. Shared by the compiler worker and the tests.
- `src/ts-worker.ts`: built separately (`vite.tsworker.config.ts`) to `dist/ts-worker.js`, minified (~1.3 MB gzip). Kept warm between runs; warms the lib up on boot. Never runs learner code.
- `src/levels.ts`: the 13 TypeScript levels; most break stages expect a specific compiler error kind (`ts-type`, `ts-arg`, `ts-maybe-nothing`...). Each has lesson text, a "break" stage (starter code + a check that the learner caused the expected error) and a "fix" stage (goal check on console output / fake DOM).
- `src/exec-worker.ts`: built separately (`vite.worker.config.ts`) to `dist/exec-worker.js`. Runs code with the `AsyncFunction` constructor inside a fresh Worker, with a fake console, fake `document` (from `sandbox-core.ts`), mocked `fetch`, and `unhandledrejection` capture. Posts back logs, the error and a DOM snapshot.
- `src/sandbox-core.ts`: `FakeDom` / `FakeElement`, `STYLE_WHITELIST`, `buildSource`, and `hasAssignInIf` (static check for `if (x = ...)`).
- `src/runner.ts`: `Compiler` (warm compiler worker, restarted if it dies) then `Runner`: a type error ends the run like real `tsc`; otherwise the stripped JS goes to one exec Worker per run, and runtime error lines are mapped back through the line map. 2 s timeout via `terminate()`, 2 s timeout via `terminate()`, replays clicks on the snapshot into the worker with a 1.5 s timeout.
- `src/errors.ts`: `friendly()` maps real engine messages (Chrome, Firefox, Safari wordings) to a friendly title, explanation and hint; `lineFromStack()` finds the learner's line.
- `src/progress.ts`: localStorage state, export, sanitized import.
- `src/theme.ts`, `src/theme.css`, `public/theme-boot.js`: the shared Kodeboom theme system (same as the hub).
- `src/main.ts`: UI. Plain `<textarea>` with a line gutter (no heavy editor), all DOM via `createElement` / `textContent`.

## Security model

| Layer | What it does |
| --- | --- |
| Worker isolation | Learner code has no `window`, no real DOM, no cookies, no page storage. |
| Compiler worker | Only parses and type-checks text. CSP `script-src 'self'`, no `unsafe-*`, `connect-src 'none'`. |
| Worker CSP | `script-src 'self' 'unsafe-eval'; connect-src 'none'`: eval allowed, network blocked. |
| Page CSP | `default-src 'none'`, no `unsafe-*`, `frame-ancestors 'none'`. |
| Rendering | Snapshots rendered with `textContent` and whitelisted style properties only. |
| Timeouts | 2 s per run, 1.5 s per click; the Worker is terminated. |
| Import | Progress JSON is validated and unknown keys dropped. |

`test/headers.test.ts` fails CI if either CSP loosens.

## UI languages (i18n)

The UI speaks es, en, pt (Brazil), fr, de and it. Spanish is the source text.

- `src/i18n.ts` picks the language: `?lang=xx` in the URL, then the saved choice (`localStorage["kodeboom:lang"]`), then the browser language, then English. It is copied as-is into every course site.
- `public/theme-boot.js` sets `<html lang>` before first paint and hides the page for at most 1.5 s while the text is swapped, so there is no flash of Spanish.
- `src/locales/<id>.ts` holds one pack per language. Tests check that every pack has every key and the same `{placeholders}` as Spanish.
- Links between sites carry `?lang=`, so the choice follows the learner from the hub to a course.
- SEO: Spanish is the canonical URL; other languages are `?lang=xx`. `hreflang` alternates (plus `x-default`) are in the HTML, and `applyMeta` sets title, description, `og:locale` and canonical per language.
### Courses

Level text lives in the language packs. Code inside levels (starter code, expected output, checks) is written in Spanish and translated with a per-language code-word map (`tok()`); the same map is applied to the checks, so every level stays solvable. A test runs every level solution through every language. Raw sandbox messages stay in English; the friendly error text comes from the error pack.

## Tests

`test/harness.ts` runs the worker logic in Node. `test/levels.test.ts` proves every level's break step really breaks and every reference fix passes. `test/errors.test.ts` covers the friendly messages across engine wordings.

## Pre-release security review

Backfilled on 2026-12-21 with DeepSeek (a different AI from the one that built it), against 12 points: secrets, headers/CSP, CORS, rate limits, upload limits, deps, debug off, private files, sandbox escape/input validation, XSS, storage/privacy, CI security.

Result: no FAIL (9 PASS, 3 NA). CI actions pinned to commit SHAs, audit at moderate.

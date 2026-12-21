# Kodeboom TS

**Aprende TypeScript rompiéndolo.** 12 niveles + un inventario tipado como proyecto final. El compilador de TypeScript de verdad, en tu navegador. Gratis, sin cuentas.

Live: https://kodeboom-ts.pages.dev · Roadmap: https://kodeboom.pages.dev

Every level has two steps:

1. **Rómpelo 💥:** you get working code and a challenge to break it in a specific way. The real compiler error (`error TS2322: ...`) is explained "de colega a colega", with the raw message next to it. Like real `tsc`, a type error stops the build: nothing runs.
2. **Arréglalo 🔧:** you fix it and hit a goal that is checked automatically.

Levels: type labels, inference, typed parameters, return types, interfaces, optional fields, typed arrays, unions and narrowing, literal types, null from the DOM, generics, readonly, and the final project **your typed inventory**.

## How it works

Two Web Workers:

- **Compiler worker** (`/ts-worker.js`): the real TypeScript 5.9 compiler in strict mode, with an in-memory host and the ES2020 lib. It type-checks, then strips types (with a line map so runtime errors point at your lines). It never runs your code and its CSP has no eval.
- **Exec worker** (`/exec-worker.js`): the same disposable sandbox as Kodeboom JS (fake DOM, fake fetch, no network), killed on timeout.

## Run it

```bash
bun install
bun run dev
bun run check   # typecheck + tests (real compiler) + build
```

## Languages

Español, English, Português (BR), Français, Deutsch, Italiano. Add `?lang=en` (or pt, fr, de, it) to force one.

## License

MIT. Part of Kodeboom by HexDrifter.

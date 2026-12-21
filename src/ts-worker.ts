// Compiler worker: real TypeScript type-check + type stripping, kept warm between runs.
// Never runs learner code (that happens in the disposable exec worker), so its CSP has no eval.
import { typecheck, transpile } from './ts-core';

const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
self.onmessage = (ev: MessageEvent) => {
  const m = ev.data as { type: string; id: number; code: string };
  if (m.type !== 'compile') return;
  const code = String(m.code).slice(0, 20000);
  try {
    const diag = typecheck(code);
    if (diag) post({ type: 'compiled', id: m.id, error: diag });
    else post({ type: 'compiled', id: m.id, ...transpile(code) });
  } catch (e) {
    post({ type: 'compiled', id: m.id, error: { name: 'Error', message: String((e as Error)?.message ?? e) } });
  }
};
// Warm up: builds the standard library once, so the first real run is quick.
typecheck('const warm: number = 1;');
post({ type: 'ready' });

// Runs the learner's code. Lives in its own Web Worker with its own CSP
// (connect-src 'none'), so it can't reach the page, the network or storage
// the page uses. The page terminates it if it hangs.
import { FakeDom, buildSource, show, type ElSpec } from './sandbox-core';
import { lineFromStack } from './errors';

interface RunMsg {
  type: 'run';
  code: string;
  check?: string;
  dom?: ElSpec[];
  mock?: Record<string, unknown>;
}
type InMsg = RunMsg | { type: 'click'; id: string } | { type: 'input'; id: string; value: string };

const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
let dom: FakeDom | null = null;
let offset = 1;
let logCount = 0;

function errInfo(e: unknown) {
  if (e && typeof e === 'object' && 'message' in e) {
    const er = e as Error;
    return { name: er.name || 'Error', message: String(er.message), line: lineFromStack(er.stack, offset + 2) };
  }
  return { name: 'Error', message: show(e) };
}

function flushDom() {
  if (dom && dom.dirty) {
    dom.dirty = false;
    post({ type: 'dom', snap: dom.snapshot() });
  }
}

function makeConsole() {
  const emit = (level: string) => (...args: unknown[]) => {
    if (++logCount > 500) {
      if (logCount === 501) post({ type: 'log', level: 'warn', text: '… (too many messages, stopping here)' });
      return;
    }
    post({ type: 'log', level, text: args.map((a) => show(a)).join(' ') });
  };
  return { log: emit('log'), info: emit('log'), warn: emit('warn'), error: emit('error'), table: emit('log') };
}

function makeFetch(mock: Record<string, unknown> = {}) {
  // Deterministic fake network: known URLs resolve after a short fixed delay.
  return (url: string) =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        const key = String(url);
        if (!(key in mock)) {
          reject(new Error(`404: nothing at "${key}"`));
          return;
        }
        const data = mock[key];
        resolve({ ok: true, status: 200, json: async () => structuredClone(data), text: async () => JSON.stringify(data) });
      }, 60);
    });
}

self.addEventListener('unhandledrejection', (ev: PromiseRejectionEvent) => {
  post({ type: 'async-error', error: errInfo(ev.reason) });
  ev.preventDefault();
});
self.addEventListener('error', (ev: ErrorEvent) => {
  post({ type: 'async-error', error: errInfo(ev.error ?? { name: 'Error', message: ev.message }) });
  ev.preventDefault();
});

self.addEventListener('message', async (ev: MessageEvent<InMsg>) => {
  const msg = ev.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'click' || msg.type === 'input') {
    try {
      if (msg.type === 'click') dom?.click(String(msg.id));
      else dom?.input(String(msg.id), String(msg.value));
      flushDom();
      post({ type: 'event-done' });
    } catch (e) {
      flushDom();
      post({ type: 'event-done', error: errInfo(e) });
    }
    return;
  }
  if (msg.type !== 'run') return;
  dom = new FakeDom(msg.dom ?? []);
  logCount = 0;
  const built = buildSource(String(msg.code), msg.check);
  offset = built.offset;
  let fn: (...a: unknown[]) => Promise<unknown> | unknown;
  try {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as FunctionConstructor;
    fn = new AsyncFunction('console', 'document', 'fetch', 'importScripts', 'XMLHttpRequest', 'WebSocket', 'indexedDB', 'caches', built.src) as typeof fn;
  } catch (e) {
    post({ type: 'done', error: errInfo(e), phase: 'parse' });
    return;
  }
  try {
    const result = await fn(makeConsole(), dom.document, makeFetch(msg.mock), undefined, undefined, undefined, undefined, undefined);
    // Give pending timers / promises a moment so async levels settle.
    await new Promise((r) => setTimeout(r, msg.mock ? 250 : 20));
    flushDom();
    post({ type: 'done', check: result === undefined ? undefined : JSON.parse(JSON.stringify(result)) });
  } catch (e) {
    flushDom();
    post({ type: 'done', error: errInfo(e), phase: 'run' });
  }
});

post({ type: 'ready' });

// Page side of the sandbox: a warm compiler Worker (real tsc) + one disposable exec Worker per run.
import type { ElSnap, ElSpec } from './sandbox-core';
import type { RawError } from './errors';

export interface LogLine {
  level: 'log' | 'warn' | 'error';
  text: string;
}
export interface RunResult {
  logs: LogLine[];
  error?: RawError;
  check?: unknown;
  dom: ElSnap[];
}
export interface RunOpts {
  code: string;
  check?: string;
  dom?: ElSpec[];
  mock?: Record<string, unknown>;
  timeoutMs?: number;
  onLog?: (l: LogLine) => void;
  onDom?: (s: ElSnap[]) => void;
  onAsyncError?: (e: RawError) => void;
}

// Prod: fixed path so it gets its own CSP. Dev: Vite serves the TS source.
const WORKER_URL = import.meta.env.DEV ? new URL(`./exec-worker${'.ts'}`, import.meta.url) : '/exec-worker.js';
const TS_URL = import.meta.env.DEV ? new URL(`./ts-worker${'.ts'}`, import.meta.url) : '/ts-worker.js';

type Compiled = { error?: RawError; js?: string; lineMap?: number[] };

/** Keeps the TypeScript compiler warm. If it ever dies, the next compile starts a fresh one. */
export class Compiler {
  private w: Worker | null = null;
  private ready: Promise<void> | null = null;
  private seq = 0;
  private waiting = new Map<number, (c: Compiled) => void>();
  onState?: (s: 'loading' | 'ready' | 'failed') => void;

  boot(): Promise<void> {
    if (this.ready) return this.ready;
    this.onState?.('loading');
    const w = new Worker(TS_URL, { type: 'module', name: 'kodeboom-tsc' });
    this.w = w;
    this.ready = new Promise((resolve) => {
      w.onmessage = (ev: MessageEvent) => {
        const m = ev.data as { type: string; id: number } & Compiled;
        if (m.type === 'ready') {
          this.onState?.('ready');
          resolve();
        } else if (m.type === 'compiled') {
          this.waiting.get(m.id)?.(m);
          this.waiting.delete(m.id);
        }
      };
      w.onerror = (ev) => {
        ev.preventDefault();
        this.onState?.('failed');
        this.reset({ error: { name: 'Error', message: ev.message || 'Could not start TypeScript' } });
        resolve();
      };
    });
    return this.ready;
  }

  private reset(c: Compiled) {
    this.w?.terminate();
    this.w = null;
    this.ready = null;
    for (const fn of this.waiting.values()) fn(c);
    this.waiting.clear();
  }

  async compile(code: string): Promise<Compiled> {
    await this.boot();
    const w = this.w;
    if (!w) return { error: { name: 'Error', message: 'Could not start TypeScript' } };
    const id = ++this.seq;
    return new Promise((resolve) => {
      const t = setTimeout(() => this.reset({ error: { name: 'Timeout', message: 'TypeScript took too long' } }), 15000);
      this.waiting.set(id, (c) => {
        clearTimeout(t);
        resolve(c);
      });
      w.postMessage({ type: 'compile', id, code });
    });
  }
}
export const compiler = new Compiler();

export class Runner {
  private worker: Worker | null = null;
  private opts: RunOpts | null = null;
  private evTimer: ReturnType<typeof setTimeout> | undefined;

  stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  async run(opts: RunOpts): Promise<RunResult> {
    this.stop();
    // Like real tsc: a type error stops the build and nothing runs.
    const c = await compiler.compile(opts.code);
    if (c.error) return { logs: [], dom: [], error: c.error };
    const map = c.lineMap ?? [];
    const fix = (e: RawError | undefined) => (e?.line !== undefined ? { ...e, line: map[e.line] ?? e.line } : e);
    const onAsync = opts.onAsyncError;
    const r = await this.exec({ ...opts, code: c.js ?? '', onAsyncError: onAsync && ((e) => onAsync(fix(e)!)) });
    return { ...r, error: fix(r.error) };
  }

  private exec(opts: RunOpts): Promise<RunResult> {
    this.opts = opts;
    const w = new Worker(WORKER_URL, { type: 'module', name: 'kodeboom-sandbox' });
    this.worker = w;
    const res: RunResult = { logs: [], dom: [] };
    return new Promise((resolve) => {
      let finished = false;
      const finish = (extra: Partial<RunResult>) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        Object.assign(res, extra);
        // Keep the worker alive only if the level has a fake DOM with buttons to click.
        if (!opts.dom || opts.dom.length === 0 || res.error) this.stop();
        resolve(res);
      };
      const timer = setTimeout(() => {
        this.stop();
        finish({ error: { name: 'Timeout', message: 'Code took too long (infinite loop?)' } });
      }, opts.timeoutMs ?? 2000);
      w.onmessage = (ev: MessageEvent) => {
        if (w !== this.worker && !finished) return;
        const m = ev.data as { type: string; [k: string]: unknown };
        switch (m.type) {
          case 'ready':
            w.postMessage({ type: 'run', code: opts.code, check: opts.check, dom: opts.dom, mock: opts.mock });
            break;
          case 'log': {
            const l = { level: m.level as LogLine['level'], text: String(m.text) };
            res.logs.push(l);
            opts.onLog?.(l);
            break;
          }
          case 'dom':
            res.dom = m.snap as ElSnap[];
            opts.onDom?.(res.dom);
            break;
          case 'done':
            finish({ error: m.error as RawError | undefined, check: m.check });
            break;
          case 'async-error':
            if (!finished) finish({ error: m.error as RawError });
            else opts.onAsyncError?.(m.error as RawError);
            break;
          case 'event-done':
            clearTimeout(this.evTimer);
            if (m.error) opts.onAsyncError?.(m.error as RawError);
            break;
        }
      };
      w.onerror = (ev) => {
        ev.preventDefault();
        finish({ error: { name: 'Error', message: ev.message || 'El sandbox no ha podido arrancar' } });
      };
    });
  }

  // Send a click/input to a live fake DOM; kills the worker if the handler hangs.
  event(kind: 'click' | 'input', id: string, value?: string): void {
    const w = this.worker;
    if (!w) return;
    clearTimeout(this.evTimer);
    this.evTimer = setTimeout(() => {
      this.stop();
      this.opts?.onAsyncError?.({ name: 'Timeout', message: 'Event handler took too long (infinite loop?)' });
    }, 1500);
    w.postMessage({ type: kind, id, value });
  }

  get alive(): boolean {
    return this.worker !== null;
  }
}

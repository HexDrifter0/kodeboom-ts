// Runs learner code in-process the same way the worker does (minus the thread),
// so we can test every level's break/fix solutions with real JS errors.
import { FakeDom, buildSource, show } from '../src/sandbox-core';
import { lineFromStack } from '../src/errors';
import { typecheck, transpile } from '../src/ts-core';
import type { RunResult } from '../src/runner';
import type { Level } from '../src/levels';

interface NodeLikeProcess {
  on(ev: string, fn: (r: unknown) => void): void;
  off(ev: string, fn: (r: unknown) => void): void;
}

export async function runLocal(level: Level, code: string, stage: 'break' | 'fix'): Promise<RunResult> {
  const st = stage === 'break' ? level.breakIt : level.fixIt;
  const dom = new FakeDom(level.dom ?? []);
  const res: RunResult = { logs: [], dom: [] };
  const consoleFake = { log: (...a: unknown[]) => res.logs.push({ level: 'log', text: a.map((x) => show(x)).join(' ') }) };
  const mock = level.mock ?? {};
  const fetchFake = (url: string) =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        if (!(url in mock)) return reject(new Error(`404: nothing at "${url}"`));
        resolve({ ok: true, json: async () => structuredClone(mock[url]) });
      }, 5),
    );
  const diag = typecheck(code);
  if (diag) return { ...res, error: diag };
  const t = transpile(code);
  const { src, offset } = buildSource(t.js, st.check);
  const errOf = (e: unknown) => {
    const er = e as Error;
    return { name: er.name, message: er.message, line: ((l) => (l === undefined ? l : t.lineMap[l] ?? l))(lineFromStack(er.stack, offset + 2)) };
  };
  let fn: (...a: unknown[]) => unknown;
  try {
    fn = new (Object.getPrototypeOf(async function () {}).constructor)('console', 'document', 'fetch', src) as typeof fn;
  } catch (e) {
    res.error = errOf(e);
    return res;
  }
  let asyncErr: unknown;
  const onRej = (r: unknown) => {
    asyncErr = r;
  };
  (globalThis as unknown as { process: NodeLikeProcess }).process.on('unhandledRejection', onRej);
  try {
    const out = await fn(consoleFake, dom.document, fetchFake);
    await new Promise((r) => setTimeout(r, 40));
    res.check = out === undefined ? undefined : JSON.parse(JSON.stringify(out));
    if (asyncErr) res.error = errOf(asyncErr);
  } catch (e) {
    res.error = errOf(e);
  } finally {
    (globalThis as unknown as { process: NodeLikeProcess }).process.off('unhandledRejection', onRej);
  }
  res.dom = dom.snapshot();
  return res;
}

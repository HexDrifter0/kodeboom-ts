// Real TypeScript in the browser: type-check the learner's code with the real compiler
// (in-memory, no files), then strip the types so the JS sandbox can run it.
// Shared by the worker and the tests.
import ts from 'typescript';
import type { RawError } from './errors';

const LIB_FILES = import.meta.glob('../node_modules/typescript/lib/lib.{es5,es2015*,es2016*,es2017*,es2018*,es2019*,es2020*,decorators*}.d.ts', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

// What the sandbox gives you, typed (no full DOM: the course's fake DOM is tiny).
const GLOBALS = `
interface Console { log(...data: any[]): void; info(...data: any[]): void; warn(...data: any[]): void; error(...data: any[]): void; table(...data: any[]): void; }
declare var console: Console;
interface KbElement { id: string; textContent: string | null; value: string; style: Record<string, string>; hidden: boolean; className: string;
  addEventListener(type: string, fn: (ev: { target: KbElement }) => void): void; appendChild(c: KbElement): KbElement; remove(): void; }
interface KbDocument { getElementById(id: string): KbElement | null; querySelector(sel: string): KbElement | null; createElement(tag: string): KbElement; body: KbElement; }
declare var document: KbDocument;
interface KbResponse { ok: boolean; status: number; json(): Promise<any>; text(): Promise<string>; }
declare function fetch(url: string): Promise<KbResponse>;
declare function setTimeout(fn: () => void, ms?: number): number;
declare function clearTimeout(id: number): void;
declare function setInterval(fn: () => void, ms?: number): number;
declare function clearInterval(id: number): void;
`;

const LIBS = new Map<string, string>();
for (const [path, text] of Object.entries(LIB_FILES)) LIBS.set(path.slice(path.lastIndexOf('/') + 1), text);
LIBS.set('kodeboom.d.ts', GLOBALS);

export const FILE = 'tu-codigo.ts';
const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2020, lib: ['lib.es2020.d.ts'], strict: true, noEmit: true, types: [],
  noImplicitReturns: true, noFallthroughCasesInSwitch: true, isolatedModules: false, moduleDetection: ts.ModuleDetectionKind.Legacy,
};

const libCache = new Map<string, ts.SourceFile>();
function libSource(name: string): ts.SourceFile | undefined {
  const text = LIBS.get(name);
  if (text === undefined) return undefined;
  let sf = libCache.get(name);
  if (!sf) {
    sf = ts.createSourceFile(name, text, ts.ScriptTarget.ES2020, true);
    libCache.set(name, sf);
  }
  return sf;
}

export interface TsDiag extends RawError {
  code: number;
}

/** Type-checks with the real compiler. Returns the first error (like a learner reads them), or null. */
export function typecheck(code: string): TsDiag | null {
  const userSf = ts.createSourceFile(FILE, code, ts.ScriptTarget.ES2020, true);
  const host: ts.CompilerHost = {
    getSourceFile: (n) => (n === FILE ? userSf : libSource(n)),
    getDefaultLibFileName: () => 'lib.es2020.d.ts',
    writeFile: () => {},
    getCurrentDirectory: () => '/',
    getDirectories: () => [],
    fileExists: (n) => n === FILE || LIBS.has(n),
    readFile: (n) => (n === FILE ? code : LIBS.get(n)),
    getCanonicalFileName: (n) => n,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
  };
  const program = ts.createProgram([FILE, 'kodeboom.d.ts'], OPTIONS, host);
  const diags = [...program.getSyntacticDiagnostics(userSf), ...(program.getSyntacticDiagnostics(userSf).length ? [] : program.getSemanticDiagnostics(userSf))];
  const d = diags.find((x) => x.category === ts.DiagnosticCategory.Error);
  if (!d) return null;
  const line = d.file && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : undefined;
  const syntax = program.getSyntacticDiagnostics(userSf).length > 0;
  return { name: syntax ? 'TSSyntaxError' : 'TSError', code: d.code, message: ts.flattenDiagnosticMessageText(d.messageText, '\n'), line };
}

export interface Transpiled {
  js: string;
  /** generated line (1-based) -> original line (1-based) */
  lineMap: number[];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decodeLines(mappings: string): number[] {
  // Only the "original line" field matters to us: first segment of each generated line.
  const out: number[] = [0];
  let srcLine = 0;
  mappings.split(';').forEach((group, gi) => {
    let first: number | undefined;
    for (const seg of group.split(',')) {
      if (!seg) continue;
      const vals: number[] = [];
      let shift = 0;
      let v = 0;
      for (const ch of seg) {
        const d = B64.indexOf(ch);
        v += (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          vals.push(v & 1 ? -(v >> 1) : v >> 1);
          v = 0;
          shift = 0;
        }
      }
      if (vals.length >= 4) {
        srcLine += vals[2];
        first ??= srcLine;
      }
    }
    out[gi + 1] = first !== undefined ? first + 1 : out[gi] || 1;
  });
  return out;
}

/** Strips types. lineMap turns runtime error lines back into the learner's lines. */
export function transpile(code: string): Transpiled {
  const r = ts.transpileModule(code, {
    fileName: FILE,
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None, removeComments: false, sourceMap: true, alwaysStrict: false },
    reportDiagnostics: false,
  });
  const js = r.outputText.replace(/\n\/\/# sourceMappingURL=.*$/, '');
  const map = JSON.parse(r.sourceMapText ?? '{"mappings":""}') as { mappings: string };
  return { js, lineMap: decodeLines(map.mappings) };
}

import { describe, expect, it } from 'vitest';
import { friendly, lineFromStack } from '../src/errors';
import { FakeDom, buildSource, hasAssignInIf, show } from '../src/sandbox-core';
import { sanitize, importProgress, exportProgress, fresh, load } from '../src/progress';

// Real messages from Chrome (V8), Firefox (SpiderMonkey) and Safari (JSC).
const cases: Array<[string, string, string]> = [
  ['SyntaxError', 'Invalid or unexpected token', 'unclosed-string'],
  ['SyntaxError', 'unterminated string literal', 'unclosed-string'],
  ['SyntaxError', 'Unterminated string', 'unclosed-string'],
  ['TypeError', 'Assignment to constant variable.', 'const-reassign'],
  ['TypeError', 'invalid assignment to const \'vidas\'', 'const-reassign'],
  ['TypeError', 'Attempted to assign to readonly property.', 'const-reassign'],
  ['ReferenceError', 'secreto is not defined', 'not-defined'],
  ['ReferenceError', "Can't find variable: secreto", 'not-defined'],
  ['ReferenceError', "Cannot access 'x' before initialization", 'before-init'],
  ['TypeError', "Cannot read properties of undefined (reading 'toUpperCase')", 'read-of-nothing'],
  ['TypeError', "undefined is not an object (evaluating 'mochila[10].toUpperCase')", 'read-of-nothing'],
  ['TypeError', 'mochila[10] is undefined', 'read-of-nothing'],
  ['TypeError', "Cannot set properties of null (setting 'textContent')", 'set-of-nothing'],
  ['TypeError', 'console.lgo is not a function', 'not-a-function'],
  ['TypeError', 'respuesta.json is not a function', 'not-a-function'],
  ['SyntaxError', 'missing ) after argument list', 'missing-paren'],
  ['SyntaxError', 'Unexpected end of input', 'missing-paren'],
  ['SyntaxError', 'Unexpected EOF', 'missing-paren'],
  ['SyntaxError', 'Unexpected identifier \'b\'', 'unexpected-token'],
  ['RangeError', 'Invalid array length', 'invalid-array-length'],
  ['RangeError', 'Maximum call stack size exceeded', 'stack-overflow'],
  ['InternalError', 'too much recursion', 'stack-overflow'],
  ['SyntaxError', 'await is only valid in async functions and the top level bodies of modules', 'await-outside'],
  ['TypeError', 'addEventListener necesita una función como segundo argumento', 'listener-not-fn'],
  ['Timeout', 'El código tardó demasiado', 'timeout'],
  ['Error', 'sin gasolina', 'thrown'],
  ['WeirdError', 'zzz', 'unknown'],
];

describe('friendly errors', () => {
  for (const [name, message, kind] of cases) {
    it(`${name}: ${message} -> ${kind}`, () => {
      const f = friendly({ name, message });
      expect(f.kind).toBe(kind);
      expect(f.title.length).toBeGreaterThan(10);
      expect(f.real).toBe(`${name}: ${message}`);
    });
  }
  it('names the unknown variable', () => {
    expect(friendly({ name: 'ReferenceError', message: 'nombre is not defined' }).title).toContain('"nombre"');
  });
  it('names the property read on undefined', () => {
    expect(friendly({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'fuerza')" }).title).toContain('.fuerza');
  });
  it('never insults the learner', () => {
    const bad = /tonto|idiota|inútil|estúpid|burro|torpe/i;
    for (const [name, message] of cases) {
      const f = friendly({ name, message });
      expect(f.title + f.hint).not.toMatch(bad);
    }
  });
  it('reads line numbers from V8-style stacks', () => {
    expect(lineFromStack('TypeError: x\n    at eval (eval at <anonymous> (w.js:1:1), <anonymous>:6:9)', 3)).toBe(3);
    expect(lineFromStack('nope', 3)).toBeUndefined();
    expect(lineFromStack(undefined, 3)).toBeUndefined();
  });
});

describe('fake DOM', () => {
  it('returns null for unknown ids, like the real DOM', () => {
    const d = new FakeDom([{ id: 'a', tag: 'h1', text: 'x' }]);
    expect(d.document.getElementById('nope')).toBeNull();
    expect(d.document.getElementById('a')?.textContent).toBe('x');
  });
  it('builds children, handles clicks and snapshots only whitelisted styles', () => {
    const d = new FakeDom([{ id: 'l', tag: 'ul' }, { id: 'b', tag: 'button', text: 'go' }]);
    const li = d.document.createElement('li');
    li.textContent = 'uno';
    d.document.getElementById('l')!.appendChild(li);
    let n = 0;
    d.document.getElementById('b')!.addEventListener('click', () => n++);
    d.click('b');
    d.click('b');
    expect(n).toBe(2);
    const b = d.document.getElementById('b')!;
    b.style.color = 'red';
    (b.style as Record<string, string>).backgroundImage = 'url(https://evil)';
    const snap = d.snapshot();
    expect(snap[0].children[0].text).toBe('uno');
    expect(snap[1].style).toEqual({ color: 'red' });
    expect(snap[1].hasClick).toBe(true);
  });
  it('treats innerHTML as text (no markup gets through)', () => {
    const d = new FakeDom([{ id: 'p', tag: 'p' }]);
    d.document.getElementById('p')!.innerHTML = '<img src=x onerror=alert(1)>hola';
    expect(d.snapshot()[0].text).toBe('hola');
  });
  it('refuses unknown tags and caps element count', () => {
    const d = new FakeDom();
    expect(() => d.document.createElement('script')).toThrow();
    expect(() => {
      for (let i = 0; i < 400; i++) d.document.createElement('li');
    }).toThrow(RangeError);
  });
  it('rejects non-function listeners with a friendly-mapped error', () => {
    const d = new FakeDom([{ id: 'b', tag: 'button' }]);
    expect(() => d.document.getElementById('b')!.addEventListener('click', undefined as never)).toThrow(/needs a function/);
  });
});

describe('sandbox helpers', () => {
  it('wraps code with a known offset and the check after it', () => {
    const { src, offset } = buildSource('let a = 1;', 'return { a };');
    expect(offset).toBe(1);
    expect(src.indexOf('let a = 1;')).toBeLessThan(src.indexOf('return { a }'));
  });
  it('spots = inside if, ignoring comments and ===', () => {
    expect(hasAssignInIf('if (edad = 18) {}')).toBe(true);
    expect(hasAssignInIf('if (edad === 18) {}')).toBe(false);
    expect(hasAssignInIf('// if (edad = 18)\nif (edad == 1) {}')).toBe(false);
  });
  it('shows values like a console', () => {
    expect(show([1, 'a', { b: null }])).toBe('[1, "a", { b: null }]');
    expect(show(undefined)).toBe('undefined');
  });
});

describe('progress', () => {
  it('round-trips through export/import', () => {
    const p = fresh();
    p.xp = 35;
    p.levels.consola = { broke: true, fixed: true };
    p.code.consola = 'console.log(1)';
    expect(importProgress(exportProgress(p))).toEqual(p);
  });
  it('rejects junk and foreign files, and cleans bad fields', () => {
    expect(importProgress('not json')).toBeNull();
    expect(importProgress('{"app":"otra","v":1}')).toBeNull();
    const s = sanitize({ v: 1, xp: -5, crashes: 'x', last: '../hack', levels: { 'BAD KEY': {}, ok: { broke: 'yes', fixed: true } }, badges: ['<b>', 'first'] })!;
    expect(s.xp).toBe(0);
    expect(s.crashes).toBe(0);
    expect(s.last).toBe('consola');
    expect(s.levels).toEqual({ ok: { broke: false, fixed: true } });
    expect(s.badges).toEqual(['first']);
  });
  it('falls back to fresh progress on broken storage', () => {
    expect(load({ getItem: () => '{oops' })).toEqual(fresh());
  });
});

// Real compiler output -> friendly kind.
import { typecheck, transpile } from '../src/ts-core';
const TS: [string, string][] = [
  ['let a: number = "x";', 'ts-type'],
  ['function f(a: string) { return a }\nf(1)', 'ts-arg'],
  ['function f(a: string) { return a }\nf("a", "b")', 'ts-arg-count'],
  ['const n = 1;\nn.toUpperCase();', 'ts-no-prop'],
  ['interface P { name: string }\nconst p: P = {};', 'ts-missing-prop'],
  ['interface P { name: string }\nconst p: P = { name: "a", nmae: "b" };', 'ts-extra-prop'],
  ['let u: string | undefined;\nconsole.log(u.length);', 'ts-maybe-nothing'],
  ['console.log(nadaDeNada);', 'ts-cannot-find'],
  ['const vidas = 1;\nconsole.log(vida);', 'ts-did-you-mean'],
  ['const c = 1;\nc = 2;', 'ts-const'],
  ['interface P { readonly id: number }\nconst p: P = { id: 1 };\np.id = 2;', 'ts-readonly'],
  ['function f(x) { return x }', 'ts-implicit-any'],
  ['function f(x: number): string {\n  if (x > 1) return "a";\n}', 'ts-no-return'],
  ['type D = "a" | "b";\nconst d: D = "a" as D;\nif (d === "c") {}', 'ts-no-overlap'],
  ['let s = "hola;', 'unclosed-string'],
  ['console.log((1);', 'missing-paren'],
  ['let = 5;', 'unexpected-token'],
];
describe('TypeScript compiler errors', () => {
  for (const [code, kind] of TS) {
    it(`${JSON.stringify(code)} -> ${kind}`, () => {
      const d = typecheck(code);
      expect(d, code).not.toBeNull();
      expect(friendly(d!).kind, `${d!.code} ${d!.message}`).toBe(kind);
    });
  }
  it('clean code passes, with the sandbox globals typed', () => {
    expect(typecheck('console.log(1);\nconst t = document.getElementById("x");\nif (t) t.textContent = "a";\nfetch("/x").then((r) => r.json());')).toBeNull();
  });
  it('shows the real error with its TS code, and the line', () => {
    const f = friendly(typecheck('\nlet a: number = "x";')!);
    expect(f.real).toBe("error TS2322: Type 'string' is not assignable to type 'number'.");
    expect(f.line).toBe(2);
  });
  it('strips types and maps runtime lines back to the learner code', () => {
    const t = transpile('interface X {\n  a: number;\n}\n\nconst x: X = { a: 1 };\nconsole.log(x.a);');
    expect(t.js).not.toContain('interface');
    expect(t.lineMap[1]).toBe(5);
    expect(t.lineMap[2]).toBe(6);
  });
});

import { afterAll, describe, expect, it } from 'vitest';
import { LEVELS, localizeLevels, setCodeMap, tok, textOf } from '../src/levels';
import { PACKS } from '../src/locales';
import { LOCALES } from '../src/i18n';
import { ES_ERRORS, RULES, friendly } from '../src/errors';
import { runLocal } from './harness';

// For every level: the starter code runs clean, a typical "break" passes the break
// stage, a correct solution passes the fix stage, and a wrong one does not.
const INV = `type Rareza = "comun" | "rara" | "epica";
interface Objeto {
  nombre: string;
  precio: number;
  rareza: Rareza;
}
const inventario: Objeto[] = [
  { nombre: "espada", precio: 50, rareza: "comun" },
  { nombre: "escudo", precio: 40, rareza: "rara" },
  { nombre: "poción", precio: 15, rareza: "epica" },
];
`;
const VALOR = `function valor(lista: Objeto[]): number {
  let total = 0;
  for (const o of lista) total += o.rareza === "epica" ? o.precio * 2 : o.precio;
  return total;
}
`;
const S: Record<string, { brk: string; fix: string; wrong: string }> = {
  tipos: {
    brk: 'let vidas: number = "3";\nlet nombre: string = "Boomy";\nconsole.log(nombre, vidas);\n',
    fix: 'let vidas: number = 3;\nlet nombre: string = "Boomy";\nlet vivo: boolean = true;\nconsole.log(nombre, vidas, vivo);\n',
    wrong: 'let vidas: number = 3;\nlet nombre: string = "Boomy";\nlet vivo = true;\nconsole.log(nombre, vidas, vivo);\n',
  },
  inferencia: {
    brk: 'let puntos = 10;\npuntos = "muchos";\nconsole.log(puntos);\n',
    fix: 'let puntos = 10;\npuntos = puntos + 5;\nconst nivel = 3;\nconsole.log(`Nivel ${nivel}: ${puntos} puntos`);\n',
    wrong: 'let puntos = 10;\nconst nivel = 3;\nconsole.log(`Nivel ${nivel}: ${puntos} puntos`);\n',
  },
  funciones: {
    brk: 'function curar(vida: number, cantidad: number) {\n  return vida + cantidad;\n}\n\nconsole.log(curar(5, "3"));\n',
    fix: 'function curar(vida: number, cantidad: number = 1) {\n  return vida + cantidad;\n}\n\nconsole.log(curar(5));\n',
    wrong: 'function curar(vida: number, cantidad?: number) {\n  return vida + (cantidad ?? 0);\n}\n',
  },
  retorno: {
    brk: 'function rango(puntos: number): string {\n  if (puntos >= 100) {\n    return "oro";\n  }\n}\n\nconsole.log(rango(120));\n',
    fix: 'function rango(puntos: number): string {\n  if (puntos >= 100) {\n    return "oro";\n  }\n  if (puntos >= 50) return "plata";\n  return "bronce";\n}\n',
    wrong: 'function rango(puntos: number): string {\n  if (puntos >= 100) {\n    return "oro";\n  }\n  if (puntos > 50) return "plata";\n  return "bronce";\n}\n',
  },
  interfaces: {
    brk: 'interface Jugador {\n  nombre: string;\n  nivel: number;\n}\n\nconst yo: Jugador = { nombre: "Boomy" };\nconsole.log(yo.nombre);\n',
    fix: 'interface Jugador {\n  nombre: string;\n  nivel: number;\n  clan: string;\n}\n\nconst yo: Jugador = { nombre: "Boomy", nivel: 3, clan: "Kara" };\nconsole.log(`${yo.nombre} [${yo.clan}]`);\n',
    wrong: 'interface Jugador {\n  nombre: string;\n  nivel: number;\n}\n\nconst yo: Jugador = { nombre: "Boomy", nivel: 3 };\nconsole.log("Boomy [Kara]");\n',
  },
  opcionales: {
    brk: 'interface Jugador {\n  nombre: string;\n  arma?: string;\n}\n\nconst yo: Jugador = { nombre: "Boomy" };\nconsole.log(yo.arma.toUpperCase());\n',
    fix: 'interface Jugador {\n  nombre: string;\n  arma?: string;\n}\n\nfunction describir(j: Jugador): string {\n  if (j.arma) return `${j.nombre} con ${j.arma}`;\n  return `${j.nombre} sin arma`;\n}\n',
    wrong: 'interface Jugador {\n  nombre: string;\n  arma?: string;\n}\n\nfunction describir(j: Jugador): string {\n  return `${j.nombre} con ${j.arma}`;\n}\n',
  },
  arrays: {
    brk: 'const mochila: string[] = ["espada", "escudo"];\nmochila.push(42);\nconsole.log(mochila.length);\n',
    fix: 'const precios: number[] = [50, 40, 15];\nconst total = precios.reduce((a, b) => a + b, 0);\n',
    wrong: 'const precios = [50, 40, 15];\nconst total = 105;\n',
  },
  uniones: {
    brk: 'function mostrar(id: string | number) {\n  console.log(id.toUpperCase());\n}\n\nmostrar(7);\nmostrar("abc");\n',
    fix: 'function formatear(id: string | number): string {\n  if (typeof id === "string") return id.toUpperCase();\n  return String(id).padStart(3, "0");\n}\n',
    wrong: 'function formatear(id: string | number): string {\n  if (typeof id === "string") return id.toUpperCase();\n  return String(id);\n}\n',
  },
  literales: {
    brk: 'type Dir = "arriba" | "abajo" | "izquierda" | "derecha";\n\nfunction mover(d: Dir) {\n  console.log("Me muevo " + d);\n}\n\nmover("arirba");\n',
    fix: 'type Dir = "arriba" | "abajo" | "izquierda" | "derecha";\n\nfunction opuesta(d: Dir): Dir {\n  switch (d) {\n    case "arriba": return "abajo";\n    case "abajo": return "arriba";\n    case "izquierda": return "derecha";\n    case "derecha": return "izquierda";\n  }\n}\n',
    wrong: 'type Dir = "arriba" | "abajo" | "izquierda" | "derecha";\n\nfunction opuesta(d: Dir): Dir {\n  return d === "arriba" ? "abajo" : "arriba";\n}\n',
  },
  nulos: {
    brk: 'const titulo = document.getElementById("titulo");\ntitulo.textContent = "Hola, TypeScript";\n',
    fix: 'const titulo = document.getElementById("titulo")!;\ntitulo.textContent = "Nivel 10";\n',
    wrong: 'const titulo = document.getElementById("titulo")!;\ntitulo.textContent = "Nivel 9";\n',
  },
  genericos: {
    brk: 'function primero<T>(lista: T[]): T {\n  return lista[0];\n}\n\nconst n: number = primero(["a", "b"]);\nconsole.log(n);\n',
    fix: 'function ultimo<T>(lista: T[]): T | undefined {\n  return lista[lista.length - 1];\n}\n',
    wrong: 'function ultimo<T>(lista: T[]): T | undefined {\n  return lista[0];\n}\n',
  },
  readonly: {
    brk: 'interface Jugador {\n  readonly id: number;\n  nivel: number;\n}\n\nconst yo: Jugador = { id: 1, nivel: 3 };\nyo.id = 2;\nconsole.log(yo);\n',
    fix: 'interface Jugador {\n  readonly id: number;\n  nivel: number;\n}\n\nfunction subir(j: Jugador): Jugador {\n  return { ...j, nivel: j.nivel + 1 };\n}\n',
    wrong: 'interface Jugador {\n  readonly id: number;\n  nivel: number;\n}\n\nfunction subir(j: Jugador): Jugador {\n  j.nivel = j.nivel + 1;\n  return j;\n}\n',
  },
  proyecto: {
    brk: 'const x: number = "boom";\n',
    fix: INV + VALOR + 'console.log(valor(inventario));\n',
    wrong: INV + VALOR.replace('o.precio * 2', 'o.precio') + 'console.log(valor(inventario));\n',
  },
};

describe('levels', () => {
  it('has a solution set for every level and unique ids', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    for (const l of LEVELS) expect(S[l.id], l.id).toBeTruthy();
    expect(LEVELS.map((l) => l.n)).toEqual(LEVELS.map((_, i) => i + 1));
  });

  for (const l of LEVELS) {
    describe(`${l.n}. ${l.id}`, () => {
      it('starter code runs without crashing', async () => {
        const r = await runLocal(l, l.starter, 'break');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
      });
      it('starter code does NOT already pass the break stage', async () => {
        const r = await runLocal(l, l.starter, 'break');
        if (l.final) return; // final warm-up needs any error
        expect(l.breakIt.pass(r, l.starter)).toBe(false);
      });
      if (S[l.id].brk) {
        it('a typical break passes the break stage, with a known error', async () => {
          const r = await runLocal(l, S[l.id].brk, 'break');
          expect(l.breakIt.pass(r, S[l.id].brk), JSON.stringify(r)).toBe(true);
          expect(friendly(r.error!).kind, r.error!.message).not.toMatch(/^(unknown|ts-other)$/);
        });
      }
      it('a correct solution passes the fix stage', async () => {
        const r = await runLocal(l, S[l.id].fix, 'fix');
        expect(l.fixIt.pass(r, S[l.id].fix), JSON.stringify(r)).toBe(true);
      });
      it('a wrong solution does not pass the fix stage', async () => {
        const r = await runLocal(l, S[l.id].wrong, 'fix');
        expect(l.fixIt.pass(r, S[l.id].wrong), JSON.stringify(r)).toBe(false);
      });
      it('the untouched starter does not pass the fix stage', async () => {
        const r = await runLocal(l, l.starter, 'fix');
        expect(l.fixIt.pass(r, l.starter)).toBe(false);
      });
    });
  }
});

// Every UI language: same keys as Spanish, same {placeholders}, and every level still
// solvable once its code words are translated (solutions go through the same map).
const ph = (x: string) => (x.match(/(?<!\$)\{\w+\}/g) ?? []).sort().join();
for (const { id } of LOCALES) {
  describe(`locale ${id}`, () => {
    const pk = PACKS[id];
    it('has every UI key with the same placeholders', () => {
      const es = PACKS.es.ui as Record<string, unknown>;
      const ui = pk.ui as Record<string, unknown>;
      for (const [k, v] of Object.entries(es)) {
        expect(ui[k], `${id}.ui.${k}`).toBeTruthy();
        if (typeof v === 'string') expect(ph(ui[k] as string), `${id}.ui.${k}`).toBe(ph(v));
      }
    });
    it('has every error text with the same placeholders', () => {
      for (const kind of [...RULES.map((r) => r.kind), 'unknown']) {
        for (const [k, v] of Object.entries(ES_ERRORS[kind])) {
          expect(pk.errors[kind]?.[k], `${id}.errors.${kind}.${k}`).toBeTruthy();
          expect(ph(pk.errors[kind][k]), `${id}.errors.${kind}.${k}`).toBe(ph(v));
        }
      }
    });
    it('has text for every level, nudges included', () => {
      if (!pk.levels) return;
      for (const l of LEVELS) {
        const es = textOf(l);
        const t = pk.levels[l.id];
        expect(t, `${id} ${l.id}`).toBeTruthy();
        expect(t.learn.length, `${id} ${l.id} learn`).toBe(es.learn.length);
        for (const k of ['breakNudges', 'fixNudges'] as const) {
          expect(t[k]?.length ?? 0, `${id} ${l.id} ${k}`).toBe(es[k]?.length ?? 0);
          es[k]?.forEach((n, i) => expect(ph(t[k]![i]), `${id} ${l.id} ${k}[${i}]`).toBe(ph(n)));
        }
        for (const k of ['title', 'tag', 'breakGoal', 'breakWin', 'fixGoal', 'fixWin'] as const) expect(t[k], `${id} ${l.id} ${k}`).toBeTruthy();
      }
    });
    if (id === 'es') return;
    const LV = () => localizeLevels(pk.levels, pk.code);
    for (const l0 of LEVELS) {
      it(`${l0.id}: starter runs, solutions pass in ${id}`, async () => {
        const l = LV().find((x) => x.id === l0.id)!;
        setCodeMap(pk.code);
        const r0 = await runLocal(l, l.starter, 'break');
        expect(r0.error, `${id} ${l.id} starter ${JSON.stringify(r0.error)}`).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r0, l.starter)).toBe(false);
        const { brk, fix, wrong } = S[l.id];
        if (brk) {
          const r = await runLocal(l, tok(brk), 'break');
          expect(l.breakIt.pass(r, tok(brk)), `${id} ${l.id} brk ${JSON.stringify(r)}`).toBe(true);
        }
        const rf = await runLocal(l, tok(fix), 'fix');
        expect(l.fixIt.pass(rf, tok(fix)), `${id} ${l.id} fix ${JSON.stringify(rf)}`).toBe(true);
        const rw = await runLocal(l, tok(wrong), 'fix');
        expect(l.fixIt.pass(rw, tok(wrong)), `${id} ${l.id} wrong`).toBe(false);
      });
    }
    afterAll(() => setCodeMap({}));
  });
}

// The TypeScript course. Each level: working code -> break it on purpose -> fix it / build something.
import type { RunResult } from './runner';
import type { ElSpec } from './sandbox-core';
import { stripComments } from './sandbox-core';
import { friendly } from './errors';

export interface Stage {
  goal: string; // what to do, colega voice
  check?: string; // plain JS run after the learner's code, same scope; its return value lands in result.check
  pass: (r: RunResult, code: string) => boolean;
  win: string; // message when passed
  nudge?: (r: RunResult, code: string) => Nudge; // optional extra hint when not passed: index into `nudges`
  nudges?: string[]; // the hint texts (Spanish source; translated in locales/)
}
export type Nudge = { i: number; v?: Record<string, string | number> } | null;
const N = (i: number, v?: Record<string, string | number>): Nudge => ({ i, v });

// ---- code words per language ----
// Starter code, checks, DOM and mock data use Spanish words. Each language maps them
// (e.g. mochila -> backpack) so the code reads naturally. W() translates literals the
// checks compare against, tok() translates whole code strings. Same map both ways, so
// a level stays solvable whatever the map contains.
let CODE: Record<string, string> = {};
let CODE_RE: RegExp | null = null;
export function setCodeMap(map: Record<string, string>): void {
  CODE = map;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  CODE_RE = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}_$])(?:${keys.join('|')})(?![\\p{L}\\p{N}_$])`, 'gu') : null;
}
export const W = (s: string): string => CODE[s] ?? s;
export const tok = (s: string): string => (CODE_RE ? s.replace(CODE_RE, (m) => CODE[m] ?? m) : s);

export interface Level {
  id: string;
  n: number;
  title: string;
  tag: string; // 1-3 word topic
  learn: string[]; // tiny explainer, 2-4 short lines (may include `code`)
  starter: string;
  breakIt: Stage;
  fixIt: Stage;
  dom?: ElSpec[];
  mock?: Record<string, unknown>;
  final?: boolean;
}

const kind = (r: RunResult) => (r.error ? friendly(r.error).kind : null);
const ok = (r: RunResult) => !r.error;
const logs = (r: RunResult) => r.logs.map((l) => l.text.trim());
const has = (r: RunResult, t: string) => logs(r).includes(t);
const code0 = (c: string) => stripComments(c);
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const L = (o: Omit<Level, 'n'>) => o as Level;
const isTs = (r: RunResult, k: string) => kind(r) === k;

export const LEVELS: Level[] = [
  L({
    id: 'tipos', title: 'Ponle etiqueta', tag: ': number',
    learn: ['TypeScript es JavaScript con etiquetas: `let vidas: number = 3`.', 'Si la etiqueta y el valor no cuadran, TypeScript se queja ANTES de ejecutar nada. Ese es el truco.'],
    starter: 'let vidas: number = 3;\nlet nombre: string = "Boomy";\nconsole.log(nombre, vidas);\n',
    breakIt: {
      goal: 'Rómpelo: cambia el 3 por "3" (con comillas) y dale a Ejecutar.',
      pass: (r) => isTs(r, 'ts-type'),
      win: '¡Primer crash! Y fíjate: no se ha ejecutado nada. TypeScript lo ha pillado antes.',
    },
    fixIt: {
      goal: 'Arréglalo y añade let vivo: boolean = true; que salga en la consola: Boomy 3 true',
      pass: (r, c) => ok(r) && has(r, W('Boomy') + ' 3 true') && /:\s*boolean/.test(code0(c)),
      win: 'number, string, boolean: los tres tipos que vas a usar a diario.',
      nudge: (r, c) => (!ok(r) ? null : !/:\s*boolean/.test(code0(c)) ? N(0) : N(1)),
      nudges: ['Declara la variable con su etiqueta: let vivo: boolean = true;', 'Que salga justo: Boomy 3 true (mete vivo en el console.log).'],
    },
  }),
  L({
    id: 'inferencia', title: 'Lo adivina solo', tag: 'inferencia',
    learn: ['No hace falta etiquetarlo todo: `let puntos = 10` ya sabe que es number.', 'Y una vez es number, es number para siempre. No le puedes meter un texto luego.'],
    starter: 'let puntos = 10;\npuntos = puntos + 5;\nconsole.log(puntos);\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 2, escribe puntos = "muchos"; en vez de la suma.',
      pass: (r) => isTs(r, 'ts-type'),
      win: 'Sin etiqueta y aun así lo pilla. Inferencia: TypeScript mira el primer valor.',
    },
    fixIt: {
      goal: 'Arréglalo y usa una const nivel = 3; y haz que salga Nivel 3: 15 puntos (con un template `...${}...`).',
      pass: (r, c) => ok(r) && has(r, `${W('Nivel')} 3: 15 ${W('puntos')}`) && /`/.test(c),
      win: 'Inferencia + templates. Escribes menos y TypeScript vigila igual.',
      nudge: (r) => (ok(r) ? N(0) : null),
      nudges: ['Tiene que salir justo: Nivel 3: 15 puntos, usando `Nivel ${nivel}: ${puntos} puntos`.'],
    },
  }),
  L({
    id: 'funciones', title: 'Funciones con contrato', tag: '(a: number)',
    learn: ['Los parámetros llevan tipo: `function curar(vida: number, cantidad: number)`.', 'Así nadie puede llamarla con lo que no toca.'],
    starter: 'function curar(vida: number, cantidad: number) {\n  return vida + cantidad;\n}\n\nconsole.log(curar(5, 3));\n',
    breakIt: {
      goal: 'Rómpelo: llama a curar(5, "3").',
      pass: (r) => isTs(r, 'ts-arg'),
      win: 'En JavaScript eso daba "53" sin avisar. Aquí ni arranca.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que cantidad sea opcional (cantidad?: number): si no la pasan, cura 1. curar(5) tiene que dar 6.',
      check: 'return [curar(5), curar(5, 3)];',
      pass: (r) => ok(r) && same(r.check, [6, 8]),
      win: 'Parámetros opcionales. Pista pro: cantidad: number = 1 también vale.',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['curar(5) y curar(5, 3) dan {got}. Tienen que dar [6, 8].'],
    },
  }),
  L({
    id: 'retorno', title: 'Lo que devuelve', tag: '): string',
    learn: ['También se etiqueta lo que devuelve: `function rango(p: number): string`.', 'Si prometes un string, todos los caminos tienen que devolver uno.'],
    starter: 'function rango(puntos: number): string {\n  if (puntos >= 100) {\n    return "oro";\n  }\n  return "bronce";\n}\n\nconsole.log(rango(120));\n',
    breakIt: {
      goal: 'Rómpelo: borra la línea return "bronce";',
      pass: (r) => isTs(r, 'ts-no-return') || isTs(r, 'ts-type'),
      win: 'Promesa rota: había un camino sin return.',
    },
    fixIt: {
      goal: 'Arréglalo y añade "plata" para 50 o más (pero menos de 100).',
      check: 'return [rango(120), rango(70), rango(10), rango(50), rango(100)];',
      pass: (r) => ok(r) && same(r.check, [W('oro'), W('plata'), W('bronce'), W('plata'), W('oro')]),
      win: 'Contrato cumplido por todos los caminos.',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['Para 120, 70, 10, 50 y 100 sale {got}. Tiene que ser oro, plata, bronce, plata, oro.'],
    },
  }),
  L({
    id: 'interfaces', title: 'Moldes', tag: 'interface',
    learn: ['Un `interface` es el molde de un objeto: qué campos tiene y de qué tipo.', '`const p: Jugador = {...}` tiene que tener todo lo que pide el molde, ni más ni menos.'],
    starter: 'interface Jugador {\n  nombre: string;\n  nivel: number;\n}\n\nconst yo: Jugador = { nombre: "Boomy", nivel: 3 };\nconsole.log(yo.nombre);\n',
    breakIt: {
      goal: 'Rómpelo: borra nivel: 3 del objeto.',
      pass: (r) => isTs(r, 'ts-missing-prop'),
      win: 'Al objeto le faltaba una pieza del molde.',
    },
    fixIt: {
      goal: 'Arréglalo y añade al molde un campo clan: string. Dale clan "Kara" a yo y que salga en la consola: Boomy [Kara]',
      pass: (r, c) => ok(r) && has(r, `${W('Boomy')} [Kara]`) && new RegExp(`${W('clan')}\\s*:\\s*string`).test(code0(c)),
      win: 'Moldes a medida. Así se describen los datos de cualquier app.',
      nudge: (r, c) => (!ok(r) ? null : !new RegExp(`${W('clan')}\\s*:\\s*string`).test(code0(c)) ? N(0) : N(1)),
      nudges: ['Añade clan: string; dentro del interface.', 'Que salga justo: Boomy [Kara]'],
    },
  }),
  L({
    id: 'opcionales', title: 'A lo mejor no está', tag: '?. y undefined',
    learn: ['`arma?: string` significa: puede estar o no. Si no está, vale `undefined`.', 'TypeScript no te deja usarlo sin mirar antes: `if (p.arma)` o `p.arma?.toUpperCase()`.'],
    starter: 'interface Jugador {\n  nombre: string;\n  arma?: string;\n}\n\nconst yo: Jugador = { nombre: "Boomy" };\nconsole.log(yo.arma ?? "sin arma");\n',
    breakIt: {
      goal: 'Rómpelo: cambia el console.log por console.log(yo.arma.toUpperCase());',
      pass: (r) => isTs(r, 'ts-maybe-nothing'),
      win: 'En JS esto petaba en directo. Aquí te avisa antes: el crash más típico, cazado.',
    },
    fixIt: {
      goal: 'Arréglalo con una función describir(j: Jugador): string que devuelva "Boomy con espada" si tiene arma y "Boomy sin arma" si no.',
      check: 'return [describir({ nombre: "Boomy", arma: "espada" }), describir({ nombre: "Boomy" })];',
      pass: (r) => ok(r) && same(r.check, [W('Boomy con espada'), W('Boomy sin arma')]),
      win: 'Opcionales domados. Medio internet peta por no hacer esto.',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['Sale {got}. Usa if (j.arma) { return `${j.nombre} con ${j.arma}`; } y si no, sin arma.'],
    },
  }),
  L({
    id: 'arrays', title: 'Listas con tipo', tag: 'string[]',
    learn: ['`string[]` es una lista de textos. Solo textos.', '`.push()` añade, `.length` cuenta, y TypeScript vigila lo que metes.'],
    starter: 'const mochila: string[] = ["espada", "escudo"];\nmochila.push("poción");\nconsole.log(mochila.length);\n',
    breakIt: {
      goal: 'Rómpelo: haz mochila.push(42);',
      pass: (r) => isTs(r, 'ts-arg'),
      win: 'Un número colándose en una lista de textos. Pillado en la puerta.',
    },
    fixIt: {
      goal: 'Arréglalo y crea const precios: number[] = [50, 40, 15]; y guarda en total la suma (con un for...of o reduce).',
      check: 'return total;',
      pass: (r, c) => ok(r) && r.check === 105 && /number\[\]/.test(code0(c)),
      win: 'Listas tipadas. reduce y for...of saben qué hay dentro.',
      nudge: (r, c) => (!ok(r) ? null : !/number\[\]/.test(code0(c)) ? N(0) : N(1, { got: String(r.check) })),
      nudges: ['Declara precios con su tipo: number[].', 'total vale {got}. Tiene que ser 105.'],
    },
  }),
  L({
    id: 'uniones', title: 'Esto o aquello', tag: 'string | number',
    learn: ['`string | number` acepta las dos cosas.', 'Pero para usarlo tienes que mirar qué es: `if (typeof x === "string")`. Eso se llama narrowing.'],
    starter: 'function mostrar(id: string | number) {\n  console.log("ID: " + id);\n}\n\nmostrar(7);\nmostrar("abc");\n',
    breakIt: {
      goal: 'Rómpelo: dentro de la función, cambia el console.log por console.log(id.toUpperCase());',
      pass: (r) => isTs(r, 'ts-no-prop'),
      win: 'Un number no tiene toUpperCase. TypeScript se acuerda de que podía ser number.',
    },
    fixIt: {
      goal: 'Arréglalo con typeof: si id es texto, que salga en MAYÚSCULAS; si es número, con ceros delante hasta 3 cifras (7 → 007).',
      check: 'return [formatear(7), formatear("abc"), formatear(123)];',
      pass: (r, c) => ok(r) && same(r.check, ['007', 'ABC', '123']) && /typeof/.test(code0(c)),
      win: 'Narrowing: TypeScript sabe en cada rama qué tipo tienes.',
      nudge: (r, c) => (!ok(r) ? null : !/typeof/.test(code0(c)) ? N(0) : N(1, { got: JSON.stringify(r.check) })),
      nudges: ['Escribe function formatear(id: string | number): string con if (typeof id === "string").', 'Sale {got}. Pista: String(id).padStart(3, "0").'],
    },
  }),
  L({
    id: 'literales', title: 'Solo estas opciones', tag: '"arriba" | "abajo"',
    learn: ['Un tipo puede ser una lista cerrada de textos: `type Dir = "arriba" | "abajo"`.', 'Las erratas dejan de existir: "arirba" ya no compila.'],
    starter: 'type Dir = "arriba" | "abajo" | "izquierda" | "derecha";\n\nfunction mover(d: Dir) {\n  console.log("Me muevo " + d);\n}\n\nmover("arriba");\n',
    breakIt: {
      goal: 'Rómpelo: llama a mover("arirba") con la errata.',
      pass: (r) => isTs(r, 'ts-arg'),
      win: 'Errata cazada antes de que el personaje se quede quieto sin explicación.',
    },
    fixIt: {
      goal: 'Arréglalo y escribe opuesta(d: Dir): Dir que devuelva la dirección contraria (con switch).',
      check: 'return [opuesta("arriba"), opuesta("abajo"), opuesta("izquierda"), opuesta("derecha")];',
      pass: (r) => ok(r) && same(r.check, [W('abajo'), W('arriba'), W('derecha'), W('izquierda')]),
      win: 'switch + tipos literales: TypeScript sabe si te falta un caso.',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['Sale {got}. Un case por dirección, cada uno con su return.'],
    },
  }),
  L({
    id: 'nulos', title: 'El DOM puede fallar', tag: 'null',
    learn: ['`document.getElementById()` devuelve el elemento... o `null` si no existe.', 'TypeScript te obliga a contar con el null antes de tocarlo.'],
    starter: 'const titulo = document.getElementById("titulo");\nif (titulo) {\n  titulo.textContent = "Hola, TypeScript";\n}\n',
    dom: [{ id: 'titulo', tag: 'h1', text: 'Hola' }],
    breakIt: {
      goal: 'Rómpelo: quita el if y deja solo titulo.textContent = "Hola, TypeScript";',
      pass: (r) => isTs(r, 'ts-maybe-nothing'),
      win: 'null cazado. El "Cannot set properties of null" de JS, pero antes de ejecutar.',
    },
    fixIt: {
      goal: 'Arréglalo con el atajo ! o con el if, y pon el título en "Nivel 10".',
      pass: (r) => ok(r) && r.dom?.some((e) => e.id === W('titulo') && e.text === W('Nivel') + ' 10') === true,
      win: 'Ojo con el !: es tú diciéndole "confía en mí". Úsalo solo cuando estés seguro.',
      nudge: (r) => (ok(r) ? N(0) : null),
      nudges: ['El h1 tiene que acabar diciendo justo: Nivel 10'],
    },
  }),
  L({
    id: 'genericos', title: 'Cajas para todo', tag: '<T>',
    learn: ['Una función genérica funciona con cualquier tipo sin perderlo: `function primero<T>(lista: T[]): T`.', 'Con números devuelve number, con textos string. Sin any.'],
    starter: 'function primero<T>(lista: T[]): T {\n  return lista[0];\n}\n\nconst n: number = primero([3, 1, 2]);\nconsole.log(n);\n',
    breakIt: {
      goal: 'Rómpelo: cambia la lista por ["a", "b"] y deja el n: number.',
      pass: (r) => isTs(r, 'ts-type'),
      win: 'El genérico ha seguido la pista: era string, no number.',
    },
    fixIt: {
      goal: 'Arréglalo y escribe ultimo<T>(lista: T[]): T | undefined que devuelva el último (o undefined si está vacía).',
      check: 'return [ultimo([1, 2, 3]), ultimo(["x"]), ultimo([]) === undefined];',
      pass: (r, c) => ok(r) && same(r.check, [3, 'x', true]) && /<\s*T\s*>/.test(code0(c)),
      win: 'Genéricos: el truco con el que están hechas las librerías.',
      nudge: (r, c) => (!ok(r) ? null : !/<\s*T\s*>/.test(code0(c)) ? N(0) : N(1, { got: JSON.stringify(r.check) })),
      nudges: ['Tiene que ser genérica: function ultimo<T>(lista: T[]): T | undefined', 'Sale {got}. Pista: return lista[lista.length - 1];'],
    },
  }),
  L({
    id: 'readonly', title: 'No lo toques', tag: 'readonly',
    learn: ['`readonly` marca un campo que se puede leer pero no cambiar.', 'Para "cambiarlo" se crea una copia: `{ ...p, nivel: 4 }`.'],
    starter: 'interface Jugador {\n  readonly id: number;\n  nivel: number;\n}\n\nconst yo: Jugador = { id: 1, nivel: 3 };\nyo.nivel = 4;\nconsole.log(yo);\n',
    breakIt: {
      goal: 'Rómpelo: en la línea 7, cambia el id en vez del nivel: yo.id = 2;',
      pass: (r) => isTs(r, 'ts-readonly'),
      win: 'El id es sagrado. readonly protege lo que nunca debe cambiar.',
    },
    fixIt: {
      goal: 'Arréglalo y escribe subir(j: Jugador): Jugador que devuelva una COPIA con nivel + 1, sin tocar el original.',
      check: 'const a = { id: 9, nivel: 1 }; const b = subir(a); return [a.nivel, b.nivel, b.id, a === b];',
      pass: (r) => ok(r) && same(r.check, [1, 2, 9, false]),
      win: 'Inmutabilidad: así trabajan React y compañía.',
      nudge: (r) => (ok(r) ? N(0, { got: JSON.stringify(r.check) }) : null),
      nudges: ['Sale {got}. Devuelve { ...j, nivel: j.nivel + 1 } y no cambies j.'],
    },
  }),
  L({
    id: 'proyecto', title: 'Tu inventario tipado', tag: 'todo junto', final: true,
    learn: ['Proyecto final: el inventario de un juego, con tipos de punta a punta.', 'Necesitas: un type Rareza ("comun" | "rara" | "epica"), un interface Objeto (nombre, precio, rareza), una lista Objeto[], y una función valor(lista: Objeto[]): number que sume precios (las épicas valen el doble).'],
    starter: '// Tu inventario tipado\n\n',
    breakIt: {
      goal: 'Rómpelo como quieras: cualquier error de tipos vale. (Calentamiento.)',
      pass: (r) => !!r.error,
      win: 'Roto. Ahora a construir.',
    },
    fixIt: {
      goal: 'Construye el inventario: type Rareza, interface Objeto, const inventario: Objeto[] con 3 objetos, y valor(lista) que devuelva la suma (épica x2). Muestra el valor en la consola.',
      check: 'return typeof valor === "function" ? [valor([{ nombre: "a", precio: 10, rareza: "comun" }, { nombre: "b", precio: 5, rareza: "epica" }]), valor([])] : null;',
      pass: (r, c) => ok(r) && missing(r, c) < 0,
      win: '¡Inventario tipado! Si mañana cambias el molde, TypeScript te dice cada sitio que hay que tocar.',
      nudge: (r, c) => (ok(r) ? N(missing(r, c)) : null),
      nudges: [
        'Falta el tipo de rareza: type Rareza = "comun" | "rara" | "epica";',
        'Falta el molde: interface Objeto { nombre: string; precio: number; rareza: Rareza; }',
        'Falta la lista: const inventario: Objeto[] = [ ... ] con al menos 3 objetos.',
        'Falta valor(lista: Objeto[]): number (suma precios; las épicas cuentan doble).',
        'valor no suma bien: 10 (común) + 5 (épica, x2) tiene que dar 20, y una lista vacía 0.',
        'Muestra el valor del inventario en la consola: console.log(valor(inventario));',
      ],
    },
  }),
].map((l, i) => ({ ...l, n: i + 1 }));

function missing(r: RunResult, c: string): number {
  const code = code0(c);
  if (!new RegExp(`type\\s+${W('Rareza')}\\s*=`).test(code)) return 0;
  if (!new RegExp(`interface\\s+${W('Objeto')}\\b`).test(code)) return 1;
  if (!new RegExp(`${W('Objeto')}\\[\\]\\s*=\\s*\\[`).test(code)) return 2;
  if (!Array.isArray(r.check)) return 3;
  if (!same(r.check, [20, 0])) return 4;
  if (!r.logs.some((l) => /^\d+$/.test(l.text.trim()))) return 5;
  return -1;
}

// ---- translation overlay ----
export interface LevelText {
  title: string;
  tag: string;
  learn: string[];
  breakGoal: string;
  breakWin: string;
  fixGoal: string;
  fixWin: string;
  breakNudges?: string[];
  fixNudges?: string[];
}
export type LevelsPack = Record<string, LevelText>;

export function textOf(l: Level): LevelText {
  return {
    title: l.title, tag: l.tag, learn: l.learn,
    breakGoal: l.breakIt.goal, breakWin: l.breakIt.win, fixGoal: l.fixIt.goal, fixWin: l.fixIt.win,
    ...(l.breakIt.nudges ? { breakNudges: l.breakIt.nudges } : {}),
    ...(l.fixIt.nudges ? { fixNudges: l.fixIt.nudges } : {}),
  };
}

// Levels in another language: text from the pack, code words from the map.
export function localizeLevels(pack: LevelsPack | null, code: Record<string, string>): Level[] {
  setCodeMap(code);
  const tj = <T>(x: T): T => JSON.parse(tok(JSON.stringify(x))) as T;
  return LEVELS.map((l) => {
    const t = pack?.[l.id] ?? textOf(l);
    return {
      ...l,
      title: t.title, tag: t.tag, learn: t.learn,
      starter: tok(l.starter),
      dom: l.dom && tj(l.dom),
      mock: l.mock && tj(l.mock),
      breakIt: { ...l.breakIt, goal: t.breakGoal, win: t.breakWin, check: l.breakIt.check && tok(l.breakIt.check), nudges: t.breakNudges ?? l.breakIt.nudges },
      fixIt: { ...l.fixIt, goal: t.fixGoal, win: t.fixWin, check: l.fixIt.check && tok(l.fixIt.check), nudges: t.fixNudges ?? l.fixIt.nudges },
    };
  });
}

export function nudgeText(st: Stage, n: Nudge): string | null {
  if (!n) return null;
  const s = st.nudges?.[n.i];
  return s ? s.replace(/\{(\w+)\}/g, (m, k: string) => (n.v && k in n.v ? String(n.v[k]) : m)) : null;
}

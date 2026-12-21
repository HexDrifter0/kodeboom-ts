// Friendly "colega" error engine: maps real TypeScript compiler errors and JS runtime errors to a friendly message + a hint.
// The real error is always shown too (small), so people learn to read it.

export interface RawError {
  name: string;
  message: string;
  line?: number;
  code?: number; // TypeScript diagnostic code (TS2322...), only for compile errors
}

export interface FriendlyError {
  kind: string; // stable id, used by levels and tests
  title: string; // the colega line
  hint: string; // what to look at
  real: string; // the real error, as JS says it
  line?: number;
}

interface Rule {
  kind: string;
  test: (e: RawError) => RegExpMatchArray | boolean | null;
  // values for the {placeholders} in the translated text; `variant` picks an alternative title
  vars?: (m: RegExpMatchArray | null, e: RawError) => Record<string, string>;
}

export interface ErrText {
  title: string;
  hint: string;
  [variant: string]: string; // e.g. titleNoProp
}
export type ErrPack = Record<string, ErrText>; // kind -> texts, plus 'unknown'

// Spanish is the source. Other languages come in through setErrorPack().
export const ES_ERRORS: ErrPack = {
  'ts-type': { title: 'Tipos cruzados: ahí va un {want} y le estás dando un {got}.', hint: 'TypeScript te avisa ANTES de ejecutar. O cambias el valor, o cambias el tipo que has declarado.' },
  'ts-arg': { title: 'A esa función le pasas un {got}, pero ella quiere un {want}.', hint: 'Mira el tipo del parámetro en la definición de la función y pásale lo que pide.' },
  'ts-arg-count': { title: 'Número de argumentos equivocado: la función espera {want} y le das {got}.', hint: 'Cuenta los parámetros en la definición. Si uno es opcional, márcalo con ? (nombre?: string).' },
  'ts-no-prop': { title: '"{prop}" no existe en {type}. TypeScript no se inventa cosas.', hint: 'Mira cómo se escribe, o añádelo al tipo/interface si de verdad tiene que estar.' },
  'ts-missing-prop': { title: 'A ese objeto le falta "{prop}", y el tipo {type} dice que es obligatorio.', hint: 'Añade {prop} al objeto, o márcalo como opcional en el tipo: {prop}?: ...' },
  'ts-extra-prop': { title: '"{prop}" sobra: el tipo {type} no tiene nada con ese nombre.', hint: 'Seguramente es una errata (mira el nombre letra a letra) o falta en el interface.' },
  'ts-maybe-nothing': { title: '"{name}" puede ser {what}, y lo estás usando como si siempre existiera.', hint: 'Comprueba antes: if ({name}) { ... }, o usa {name}?.algo. TypeScript te está ahorrando un crash.' },
  'ts-cannot-find': { title: 'TypeScript no conoce "{name}". No está declarado en ningún sitio.', hint: 'Revisa cómo se escribe (mayúsculas cuentan) y que lo declares antes con let, const, function o type.' },
  'ts-did-you-mean': { title: 'TypeScript no conoce "{name}". ¿Querías decir "{alt}"?', hint: 'Casi siempre es una errata. Hazle caso a la sugerencia.' },
  'ts-const': { title: 'Has intentado cambiar "{name}", que es una const. Una const es como un tatuaje.', hint: 'Si tiene que cambiar, declárala con let.' },
  'ts-readonly': { title: '"{name}" es readonly: se puede leer, pero no cambiar.', hint: 'Si de verdad tiene que cambiar, quita el readonly. Si no, crea una copia nueva.' },
  'ts-implicit-any': { title: 'El parámetro "{name}" no tiene tipo, y en modo strict eso no cuela.', hint: 'Dile qué es: ({name}: number) o ({name}: string).' },
  'ts-no-return': { title: 'La función promete devolver algo, pero hay un camino donde no devuelve nada.', hint: 'Mira cada if/else: todos tienen que acabar en un return. O añade un return al final.' },
  'ts-no-overlap': { title: 'Esa comparación nunca puede ser verdad: {a} y {b} no tienen nada en común.', hint: 'Suele ser una errata en un texto. Mira los valores que acepta el tipo.' },
  'ts-other': { title: 'TypeScript no se fía de esa línea.', hint: 'Lee el error real de abajo, con calma: casi siempre dice qué tipo esperaba y cuál le diste.' },
  timeout: { title: 'Boom. Tu código se ha quedado dando vueltas para siempre y he tenido que pararlo.', hint: 'Seguramente es un bucle que nunca termina. Mira la condición: ¿llega a ser falsa alguna vez?' },
  'unclosed-string': { title: 'Te has dejado unas comillas abiertas. Un texto empieza con " y tiene que acabar con ".', hint: 'Busca la línea con el texto y cierra las comillas. Las dos tienen que ser iguales: " con " o \' con \'.' },
  'const-reassign': { title: 'Has intentado cambiar una const. Una const es como un tatuaje: no se cambia.', hint: 'Si el valor tiene que cambiar, declárala con let en vez de const.' },
  'not-defined': { title: 'JavaScript no conoce a "{name}". Para él es un desconocido.', hint: 'O no la has creado con let/const, o está mal escrita. Ojo con mayúsculas: nombre y Nombre son distintos.' },
  'before-init': { title: 'Estás usando "{name}" antes de crearla. Primero se compra la pizza, luego se come.', hint: 'Mueve la línea del let/const más arriba, antes de usarla.' },
  'read-of-nothing': { title: 'Le estás pidiendo .{prop} a algo que es {what}. Es como abrir una nevera que no has comprado.', titleNoProp: 'Le estás pidiendo algo a {what}. Ahí no hay nada que abrir.', hint: 'Mira qué vale esa variable justo antes. Un console.log() delante te lo chiva.' },
  'set-of-nothing': { title: 'Intentas poner .{prop} en algo que es {what}. No puedes pintar una pared que no existe.', hint: 'Si viene de getElementById, revisa que el id esté bien escrito.' },
  'not-a-function': { title: '"{name}" no es una función, así que no la puedes llamar con ().', hint: 'Revisa cómo se escribe. Por ejemplo, es console.log y no console.lgo.' },
  'missing-paren': { title: 'Falta cerrar algo: un ), un } o un ]. Todo lo que se abre, se cierra.', hint: 'Cuenta los ( y los ), y los { y los }. Tienen que salir los mismos.' },
  'unexpected-token': { title: 'Hay algo que TypeScript no se esperaba ahí. Como una palabra suelta en mitad de una frase.', hint: 'Mira la línea marcada y la de antes. Muchas veces es una coma, un paréntesis o un + que sobra o falta.' },
  'listener-not-fn': { title: 'Le has dado a addEventListener el RESULTADO de la función, no la función. Es como dar el ticket en vez del bocadillo.', hint: 'Quita los () del final: addEventListener("click", sumar), no sumar().' },
  'invalid-array-length': { title: 'Has pedido un array de un tamaño imposible. Ni Ikea vende esa estantería.', hint: 'El tamaño tiene que ser un número entero, cero o positivo.' },
  'stack-overflow': { title: 'Una función se llama a sí misma sin parar. Es un espejo delante de otro espejo.', hint: 'Tiene que haber un caso en el que la función deje de llamarse. Añade un if que pare.' },
  'await-outside': { title: 'Has usado await fuera de una función async. await solo funciona dentro de async.', hint: 'Pon async delante de la función: async function cargar() { ... }' },
  thrown: { title: 'Tu código ha lanzado su propio error: "{msg}".', hint: 'Eso lo has hecho tú con throw, o una función que lo hace a propósito. Lee el mensaje: dice qué pasa.' },
  unknown: { title: 'Algo ha petado y ni yo sé muy bien qué. Pasa hasta en las mejores familias.', hint: 'Lee el error real de abajo: suele decir la línea. Prueba a quitar lo último que cambiaste.' },
};

let TEXT: ErrPack = ES_ERRORS;
export function setErrorPack(p: ErrPack): void {
  TEXT = p;
}
const fillT = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (x, k: string) => v[k] ?? x);

const m = (re: RegExp) => (e: RawError) => e.message.match(re);

const g1 = (k: string) => (mm: RegExpMatchArray | null) => ({ [k]: mm?.[1] ?? '?' });

export const RULES: Rule[] = [
  // ---- TypeScript compile errors (by diagnostic code) ----
  { kind: 'unclosed-string', test: (e) => e.code === 1002 },
  { kind: 'missing-paren', test: (e) => e.code === 1005 && /^'[)}\]]' expected/.test(e.message) },
  { kind: 'unexpected-token', test: (e) => e.name === 'TSSyntaxError' || (e.code !== undefined && e.code < 2000) },
  { kind: 'ts-type', test: (e) => (e.code === 2322 ? e.message.match(/^Type '(.+?)' is not assignable to type '(.+?)'/) : null), vars: (mm) => ({ got: mm?.[1] ?? '?', want: mm?.[2] ?? '?' }) },
  { kind: 'ts-arg', test: (e) => (e.code === 2345 ? e.message.match(/^Argument of type '(.+?)' is not assignable to parameter of type '(.+?)'/) : null), vars: (mm) => ({ got: mm?.[1] ?? '?', want: mm?.[2] ?? '?' }) },
  { kind: 'ts-arg-count', test: (e) => (e.code === 2554 ? e.message.match(/^Expected (.+?) arguments?, but got (\d+)/) : null), vars: (mm) => ({ want: mm?.[1] ?? '?', got: mm?.[2] ?? '?' }) },
  { kind: 'ts-no-prop', test: (e) => (e.code === 2339 || e.code === 2551 ? e.message.match(/^Property '(.+?)' does not exist on type '(.+?)'/) : null), vars: (mm) => ({ prop: mm?.[1] ?? '?', type: mm?.[2] ?? '?' }) },
  { kind: 'ts-missing-prop', test: (e) => (e.code === 2741 ? e.message.match(/^Property '(.+?)' is missing in type '.+?' but required in type '(.+?)'/) : null), vars: (mm) => ({ prop: mm?.[1] ?? '?', type: mm?.[2] ?? '?' }) },
  { kind: 'ts-extra-prop', test: (e) => (e.code === 2353 || e.code === 2561 ? e.message.match(/'(.+?)' does not exist in type '(.+?)'/) : null), vars: (mm) => ({ prop: mm?.[1] ?? '?', type: mm?.[2] ?? '?' }) },
  { kind: 'ts-maybe-nothing', test: (e) => ([18047, 18048, 18049].includes(e.code ?? 0) ? e.message.match(/^'(.+?)' is possibly '(.+?)'/) : null), vars: (mm) => ({ name: mm?.[1] ?? '?', what: mm?.[2] ?? 'undefined' }) },
  { kind: 'ts-did-you-mean', test: (e) => (e.code === 2552 ? e.message.match(/^Cannot find name '(.+?)'\. Did you mean '(.+?)'/) : null), vars: (mm) => ({ name: mm?.[1] ?? '?', alt: mm?.[2] ?? '?' }) },
  { kind: 'ts-cannot-find', test: (e) => (e.code === 2304 ? e.message.match(/^Cannot find name '(.+?)'/) : null), vars: g1('name') },
  { kind: 'ts-const', test: (e) => (e.code === 2588 ? e.message.match(/^Cannot assign to '(.+?)' because it is a constant/) : null), vars: g1('name') },
  { kind: 'ts-readonly', test: (e) => (e.code === 2540 || e.code === 2542 ? e.message.match(/Cannot assign to '(.+?)'|Index signature in type '(.+?)'/) : null), vars: (mm) => ({ name: mm?.[1] ?? mm?.[2] ?? '?' }) },
  { kind: 'ts-implicit-any', test: (e) => (e.code === 7006 || e.code === 7031 ? e.message.match(/^(?:Parameter|Binding element) '(.+?)' implicitly has an/) : null), vars: g1('name') },
  { kind: 'ts-no-return', test: (e) => e.code === 2366 || e.code === 7030 },
  { kind: 'ts-no-overlap', test: (e) => (e.code === 2367 ? e.message.match(/types '(.+?)' and '(.+?)' have no overlap/) : null), vars: (mm) => ({ a: mm?.[1] ?? '?', b: mm?.[2] ?? '?' }) },
  { kind: 'ts-other', test: (e) => e.name === 'TSError' },
  // ---- runtime errors ----
  {
    kind: 'timeout',
    test: (e) => e.name === 'Timeout',
  },
  {
    kind: 'unclosed-string',
    test: (e) => e.name === 'SyntaxError' && /(unterminated string|Invalid or unexpected token|string literal contains an unescaped line break|unterminated string literal)/i.test(e.message),
  },
  {
    kind: 'const-reassign',
    test: m(/Assignment to constant variable|invalid assignment to const|Attempted to assign to readonly property/i),
  },
  {
    kind: 'not-defined',
    test: m(/^(?:'?)([\w$]+)(?:'?) is not defined|^(?:ReferenceError: )?can't find variable: ([\w$]+)/i),
    vars: (mm) => ({ name: (mm && (mm[1] || mm[2])) || '?' }),
  },
  {
    kind: 'before-init',
    test: m(/Cannot access '([\w$]+)' before initialization|can't access lexical declaration '?([\w$]+)'? before initialization/i),
    vars: (mm) => ({ name: (mm && (mm[1] || mm[2])) || '?' }),
  },
  {
    kind: 'read-of-nothing',
    test: m(/Cannot read propert(?:y|ies) of (undefined|null)(?: \(reading '([^']*)'\))?|(undefined|null) is not an object|can't access property "?([^",]*)"?,? .* is (undefined|null)|^(.+?) is (undefined|null)$/i),
    vars: (mm) => {
      const what = mm ? mm[1] || mm[3] || mm[5] || mm[7] || 'undefined' : 'undefined';
      const prop = mm ? mm[2] || mm[4] : undefined;
      return (prop ? { what, prop } : { what, variant: 'titleNoProp' }) as Record<string, string>;
    },
  },
  {
    kind: 'set-of-nothing',
    test: m(/Cannot set propert(?:y|ies) of (undefined|null)(?: \(setting '([^']*)'\))?/i),
    vars: (mm) => ({ prop: (mm && mm[2]) || '?', what: (mm && mm[1]) || 'null' }),
  },
  {
    kind: 'not-a-function',
    test: m(/([\w$.\[\]'"()]+) is not a function/i),
    vars: (mm) => ({ name: (mm && mm[1]) || '?' }),
  },
  {
    kind: 'missing-paren',
    test: (e) => e.name === 'SyntaxError' && /(missing \) after argument list|expected '\)'|missing \)|Unexpected end of input|expected expression, got end of script|Unexpected EOF|Unexpected token '\}'|missing \} )/i.test(e.message),
  },
  {
    kind: 'unexpected-token',
    test: (e) => e.name === 'SyntaxError' && /Unexpected (token|identifier|number|string)|unexpected token|expected/i.test(e.message),
  },
  {
    kind: 'listener-not-fn',
    test: m(/addEventListener (?:necesita|needs) a? ?(?:una )?function|addEventListener necesita una función/i),
  },
  {
    kind: 'invalid-array-length',
    test: m(/Invalid array length/i),
  },
  {
    kind: 'stack-overflow',
    test: m(/Maximum call stack size exceeded|too much recursion/i),
  },
  {
    kind: 'await-outside',
    test: m(/await is only valid in async functions|await is only valid in async function/i),
  },
  {
    kind: 'thrown',
    test: (e) => e.name === 'Error',
    vars: (_m, e) => ({ msg: e.message }),
  },
];

const realOf = (e: RawError) => (e.code ? `error TS${e.code}: ${e.message}` : `${e.name}: ${e.message}`);

export function friendly(e: RawError): FriendlyError {
  for (const r of RULES) {
    const res = r.test(e);
    if (res) {
      const mm = typeof res === 'object' ? res : null;
      const v = r.vars?.(mm, e) ?? {};
      const t = TEXT[r.kind] ?? ES_ERRORS[r.kind];
      const title = (v.variant && t[v.variant]) || t.title;
      return { kind: r.kind, title: fillT(title, v), hint: fillT(t.hint, v), real: realOf(e), line: e.line };
    }
  }
  return {
    kind: 'unknown',
    title: (TEXT.unknown ?? ES_ERRORS.unknown).title,
    hint: (TEXT.unknown ?? ES_ERRORS.unknown).hint,
    real: realOf(e),
    line: e.line,
  };
}

// Pull a 1-based line number out of a V8 / SpiderMonkey / JSC stack, relative to user code.
// `offset` is how many lines of wrapper sit before the user's first line.
export function lineFromStack(stack: string | undefined, offset: number): number | undefined {
  if (!stack) return undefined;
  const mm = stack.match(/<anonymous>:(\d+):\d+/) ?? stack.match(/> (?:Function|eval):(\d+):\d+/);
  if (!mm) return undefined;
  const n = Number(mm[1]) - offset;
  return n >= 1 ? n : undefined;
}

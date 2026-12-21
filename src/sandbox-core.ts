// Pure pieces of the sandbox, shared by the worker and the tests.
// The learner's code never touches the real page: it runs in a Web Worker and
// gets a tiny fake DOM. The page only renders snapshots of that fake DOM with
// textContent and a whitelist of styles.

export interface ElSpec {
  id: string;
  tag: 'div' | 'p' | 'h1' | 'h2' | 'button' | 'span' | 'ul' | 'li' | 'input';
  text?: string;
  style?: Record<string, string>;
}

export interface ElSnap {
  id: string;
  tag: string;
  text: string;
  style: Record<string, string>;
  classes: string[];
  value?: string;
  hasClick: boolean;
  children: ElSnap[];
}

export const STYLE_WHITELIST = new Set([
  'color',
  'background',
  'backgroundColor',
  'fontSize',
  'fontWeight',
  'transform',
  'border',
  'borderRadius',
  'padding',
  'opacity',
  'textAlign',
  'width',
  'height',
]);

const TAGS = new Set(['div', 'p', 'h1', 'h2', 'button', 'span', 'ul', 'li', 'input']);
const MAX_ELEMENTS = 300;
const MAX_TEXT = 500;

export class FakeElement {
  id: string;
  tagName: string;
  private _text: string;
  value = '';
  readonly style: Record<string, string>;
  readonly children: FakeElement[] = [];
  readonly listeners: Record<string, Array<(ev: unknown) => void>> = {};
  private readonly _classes = new Set<string>();
  parent: FakeElement | null = null;
  constructor(
    private readonly dom: FakeDom,
    tag: string,
    id = '',
    text = '',
  ) {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this._text = text;
    const target: Record<string, string> = {};
    this.style = new Proxy(target, {
      set: (t, k, v) => {
        if (typeof k === 'string') {
          t[k] = String(v).slice(0, 80);
          this.dom.dirty = true;
        }
        return true;
      },
    });
  }
  get textContent(): string {
    return this._text;
  }
  set textContent(v: unknown) {
    this._text = String(v).slice(0, MAX_TEXT);
    this.children.length = 0;
    this.dom.dirty = true;
  }
  get innerText(): string {
    return this._text;
  }
  set innerText(v: unknown) {
    this.textContent = v;
  }
  get innerHTML(): string {
    return this._text;
  }
  set innerHTML(v: unknown) {
    // Kept safe on purpose: treated as plain text.
    this.textContent = String(v).replace(/<[^>]*>/g, '');
  }
  readonly classList = {
    add: (...c: string[]) => {
      c.forEach((x) => this._classes.add(String(x)));
      this.dom.dirty = true;
    },
    remove: (...c: string[]) => {
      c.forEach((x) => this._classes.delete(String(x)));
      this.dom.dirty = true;
    },
    toggle: (c: string) => {
      const had = this._classes.has(c);
      if (had) this._classes.delete(c);
      else this._classes.add(c);
      this.dom.dirty = true;
      return !had;
    },
    contains: (c: string) => this._classes.has(c),
  };
  get className(): string {
    return [...this._classes].join(' ');
  }
  set className(v: string) {
    this._classes.clear();
    String(v)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((c) => this._classes.add(c));
    this.dom.dirty = true;
  }
  addEventListener(type: string, fn: (ev: unknown) => void): void {
    if (typeof fn !== 'function') throw new TypeError('addEventListener needs a function as its second argument');
    (this.listeners[type] ||= []).push(fn);
    this.dom.dirty = true;
  }
  set onclick(fn: (ev: unknown) => void) {
    this.listeners.click = typeof fn === 'function' ? [fn] : [];
    this.dom.dirty = true;
  }
  appendChild(child: FakeElement): FakeElement {
    if (!(child instanceof FakeElement)) throw new TypeError("appendChild needs an element made with document.createElement");
    child.parent = this;
    this.children.push(child);
    this.dom.dirty = true;
    return child;
  }
  append(...kids: Array<FakeElement | string>): void {
    for (const k of kids) {
      if (typeof k === 'string') this._text += k;
      else this.appendChild(k);
    }
    this.dom.dirty = true;
  }
  remove(): void {
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
    } else {
      this.dom.removeRoot(this);
    }
    this.dom.dirty = true;
  }
  snap(): ElSnap {
    const style: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.style)) if (STYLE_WHITELIST.has(k)) style[k] = v;
    return {
      id: this.id,
      tag: this.tagName.toLowerCase(),
      text: this._text,
      style,
      classes: [...this._classes],
      value: this.tagName === 'INPUT' ? this.value : undefined,
      hasClick: (this.listeners.click?.length ?? 0) > 0,
      children: this.children.map((c) => c.snap()),
    };
  }
}

export class FakeDom {
  dirty = false;
  roots: FakeElement[] = [];
  count = 0;
  constructor(specs: ElSpec[] = []) {
    for (const s of specs) {
      const el = new FakeElement(this, s.tag, s.id, s.text ?? '');
      if (s.style) Object.assign(el.style, s.style);
      this.roots.push(el);
    }
    this.dirty = false;
  }
  private all(): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (e: FakeElement) => {
      out.push(e);
      e.children.forEach(walk);
    };
    this.roots.forEach(walk);
    return out;
  }
  removeRoot(el: FakeElement): void {
    const i = this.roots.indexOf(el);
    if (i >= 0) this.roots.splice(i, 1);
  }
  find(id: string): FakeElement | null {
    return this.all().find((e) => e.id === id) ?? null;
  }
  readonly document = {
    getElementById: (id: string) => this.find(String(id)),
    querySelector: (sel: string) => {
      const s = String(sel).trim();
      if (s.startsWith('#')) return this.find(s.slice(1));
      if (s.startsWith('.')) return this.all().find((e) => e.classList.contains(s.slice(1))) ?? null;
      return this.all().find((e) => e.tagName === s.toUpperCase()) ?? null;
    },
    querySelectorAll: (sel: string) => {
      const s = String(sel).trim();
      if (s.startsWith('.')) return this.all().filter((e) => e.classList.contains(s.slice(1)));
      if (s.startsWith('#')) return this.all().filter((e) => e.id === s.slice(1));
      return this.all().filter((e) => e.tagName === s.toUpperCase());
    },
    createElement: (tag: string) => {
      const t = String(tag).toLowerCase();
      if (!TAGS.has(t)) throw new TypeError(`Only these tags can be created here: ${[...TAGS].join(', ')}`);
      if (++this.count > MAX_ELEMENTS) throw new RangeError('Too many elements: more than 300');
      return new FakeElement(this, t);
    },
  };
  click(id: string): boolean {
    const el = this.find(id);
    if (!el) return false;
    const ev = { type: 'click', target: el, preventDefault() {} };
    for (const fn of el.listeners.click ?? []) fn(ev);
    return true;
  }
  input(id: string, value: string): boolean {
    const el = this.find(id);
    if (!el) return false;
    el.value = String(value).slice(0, MAX_TEXT);
    const ev = { type: 'input', target: el };
    for (const fn of el.listeners.input ?? []) fn(ev);
    return true;
  }
  snapshot(): ElSnap[] {
    return this.roots.map((r) => r.snap());
  }
}

// Format any value the way a friendly console would.
export function show(v: unknown, depth = 0): string {
  if (typeof v === 'string') return depth === 0 ? v : JSON.stringify(v);
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'function') return `ƒ ${(v as { name?: string }).name || 'anonymous'}()`;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (v instanceof FakeElement) return `<${v.tagName.toLowerCase()}${v.id ? ` id="${v.id}"` : ''}>`;
  if (depth > 2) return Array.isArray(v) ? '[…]' : '{…}';
  if (Array.isArray(v)) return `[${v.slice(0, 50).map((x) => show(x, depth + 1)).join(', ')}${v.length > 50 ? ', …' : ''}]`;
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).slice(0, 30);
    return `{ ${entries.map(([k, x]) => `${k}: ${show(x, depth + 1)}`).join(', ')} }`;
  }
  return String(v);
}

// Wrap the learner's code. The check code runs after it, in the same scope,
// so it can see their let/const/functions. Returns the source and the number
// of wrapper lines before the learner's first line.
export const WRAP_HEAD = '"use strict";\n';
export function buildSource(user: string, check?: string): { src: string; offset: number } {
  const tail = check ? `\n;return (async () => { ${check}\n })();` : '\n;return undefined;';
  return { src: `${WRAP_HEAD}${user}${tail}`, offset: WRAP_HEAD.split('\n').length - 1 };
}

// Very small static helpers used by levels whose bug gives no runtime error.
export function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}
export function hasAssignInIf(code: string): boolean {
  return /\bif\s*\(\s*[\w$.\[\]]+\s*=(?!=)\s*[^)]+\)/.test(stripComments(code));
}

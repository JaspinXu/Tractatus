/**
 * 意思的指纹。
 *
 * 先把逻辑式化成规范形：换算到基本单位、合取析取不计先后、约束变量重新命名、词条换成与语言无关的叫法，再取 SHA-256。
 * 指纹相同，意思一定相同；指纹不同，只说明没有化成同一个样子（一般的等价判定不了）。
 */
import { and, isAuto, not } from './elaborate.ts';
import type { Lexicon } from './lexicon.ts';
import type { DefAst, Form, Id, Lit, Sense, Term, Type, Var } from './types.ts';

type Label = (v: string) => string;

const flat = (f: Form): Form[] => (f.t === 'and' ? f.fs.flatMap(flat) : f.t === 'true' ? [] : [f]);
/** 把“有这么一个 x，使得……”拆开：x 和关于它的话分别列出来。 */
function open(fs: Form[], first = false): { vars: { v: string; kind: Id }[]; items: Form[] } {
  const vars: { v: string; kind: Id }[] = [];
  const items: Form[] = [];
  const add = (f: Form, top: boolean): void => {
    if (f.t === 'num' && (top || (f.op === '>=' && f.n === '1'))) {
      vars.push({ v: f.v, kind: f.kind });
      [f.when, f.f].flatMap(flat).forEach((x) => add(x, false));
    } else items.push(f);
  };
  fs.flatMap(flat).forEach((f) => add(f, first));
  return { vars, items };
}
/** “有一个订单，她提交了它，而且她是会员”就是“她提交了某个订单，而且她是会员”：和它无关的话，拿到外面来说。 */
function outside(f: Form): Form {
  switch (f.t) {
    case 'and':
    case 'or': {
      const fs = f.fs.map(outside);
      return f.t === 'and' ? and(...fs) : { ...f, fs };
    }
    case 'not': return { ...f, f: outside(f.f) };
    case 'all': return { ...f, when: outside(f.when), f: outside(f.f) };
    case 'num': {
      const items = [f.when, f.f].map(outside).flatMap(flat);
      if (f.op !== '>=' || f.n !== '1') return { ...f, when: { t: 'true' }, f: and(...items) };
      const about = (x: Form) => JSON.stringify(x).includes(`{"t":"var","v":"${f.v}"}`);
      const mine = items.filter(about);
      return mine.length ? and({ ...f, when: { t: 'true' }, f: and(...mine) }, ...items.filter((x) => !about(x))) : { ...f, when: { t: 'true' }, f: and(...items) };
    }
    default: return f;
  }
}
const orders = <T>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest])));

class Key {
  readonly lex: Lexicon;
  constructor(lex: Lexicon) { this.lex = lex; }

  lit(v: Lit): string {
    if (v.t === 'text') return JSON.stringify(v.s);
    if (v.t === 'date') return v.d;
    if (!v.unit) return v.n;
    const t = this.lex.litType(v) as Extract<Type, { k: 'num' }>;
    return `${this.lex.base(v)}[${this.lex.key(t.dim!)}${t.per ? `/${this.lex.key(t.per)}` : ''}]`;
  }

  term(t: Term, at: Label, depth: number): string {
    switch (t.t) {
      case 'var': return at(t.v);
      case 'obj':
      case 'const': return `“${this.lex.key(t.id)}”`;
      case 'you': return 'you';
      case 'raw': return t.v;
      case 'val': return this.lit(t.v);
      case 'attr': return `${this.lex.key(t.f)}(${this.term(t.x, at, depth)})`;
      case 'calc': {
        const xs = [this.term(t.a, at, depth), this.term(t.b, at, depth)];
        if (t.op === '+' || t.op === '*') xs.sort();
        return `(${xs.join(t.op)})`;
      }
      case 'agg': {
        const inner: Label = (v) => (v === t.v ? `y${depth}` : at(v));
        return `${t.op}{y${depth}:${this.lex.key(t.kind)}|${this.form(t.f, inner, depth + 1)}${t.of ? `;${this.term(t.of, inner, depth + 1)}` : ''}}`;
      }
    }
  }

  form(f: Form, at: Label, depth: number): string {
    switch (f.t) {
      case 'true': return 'true';
      case 'pred': return `${f.done ? 'done ' : ''}<${this.lex.key(f.p)}>(${this.lex.seats(f.p).map((i) => this.term(f.xs[i], at, depth)).join(',')})`;
      case 'isa': return `${this.lex.key(f.kind)}(${this.term(f.x, at, depth)})`;
      case 'has': return `has ${this.lex.key(f.f)}(${this.term(f.x, at, depth)})`;
      case 'cmp': {
        const [a, b] = [this.term(f.a, at, depth), this.term(f.b, at, depth)];
        if (f.op === '=' || f.op === '!=') return [a, b].sort().join(f.op);
        return f.op === '>' || f.op === '>=' ? `${b}${f.op.replace('>', '<')}${a}` : `${a}${f.op}${b}`;
      }
      case 'not': return `!${this.form(f.f, at, depth)}`;
      case 'and':
      case 'or': return `(${[...new Set(f.fs.map((x) => this.form(x, at, depth)))].sort().join(f.t === 'and' ? '&' : '|')})`;
      // “每个都……”就是“没有哪个不……”，两种说法是一个意思
      case 'all': return this.form({ t: 'num', v: f.v, kind: f.kind, when: f.when, f: not(f.f), op: '<=', n: '0' }, at, depth);
      case 'num': {
        // “有一位顾客提交一个订单”和“有一个订单由一位顾客提交”是一回事：挨着的几个“有这么一个”排在一起，不计先后
        const some = (f.op === '>=' && f.n === '1') || (f.op === '<=' && f.n === '0');
        const { vars, items } = some ? open([f], true) : { vars: [f], items: [f.when, f.f].flatMap(flat) };
        const write = (order: { v: string; kind: Id }[]) => {
          const name = new Map(order.map((x, i) => [x.v, `y${depth + i}`]));
          const said = items.map((x) => this.form(x, (v) => name.get(v) ?? at(v), depth + order.length));
          return `num{${order.map((x, i) => `y${depth + i}:${this.lex.key(x.kind)}`).join(',')}|${[...new Set(said)].sort().join('&')}}${f.op}${f.n}`;
        };
        return (vars.length > 4 ? [vars] : orders(vars)).map(write).sort()[0];
      }
    }
  }

  /** 变量没有名字，只有它在各项里的处境。反复用处境给变量上色，再按颜色排定名字。 */
  closed(vars: Var[], items: Form[], tag: string, free?: Var): string {
    const color = new Map<string, string>(vars.map((x) => [x.v, this.lex.key(x.kind)]));
    if (free) color.set(free.v, `?${this.lex.key(free.kind)}`);
    const flat = items.flatMap((f) => (f.t === 'and' ? f.fs : f.t === 'true' ? [] : [f]));
    const head = tag ? items.at(-1)! : undefined;
    const ser = (f: Form, at: Label) => (f === head ? `=>${tag}` : '') + this.form(f, at, 0);
    // 说了两遍的只算一遍，不然颜色会不一样
    const said = new Set<string>();
    const list = (head ? [...flat.filter((f) => f !== head), head] : flat).filter((f) => { const s = ser(f, (v) => v); return !said.has(s) && said.add(s); });
    for (let round = 0; round < 3; round++) {
      const next = new Map<string, string>();
      for (const v of color.keys()) {
        const seen = list.map((f) => ser(f, (w) => (w === v ? '*' : color.get(w) ?? w))).filter((s) => s.includes('*')).sort();
        next.set(v, sha256(`${color.get(v)}|${seen.join('|')}`).slice(0, 16));
      }
      for (const [v, c] of next) color.set(v, c);
    }
    const kinds = new Map([...vars, ...(free ? [free] : [])].map((x) => [x.v, (x === free ? '?' : '') + this.lex.key(x.kind)]));
    const write = (order: string[]) => {
      const name = new Map(order.map((v, i) => [v, `x${i}`]));
      const body = [...new Set(list.map((f) => ser(f, (w) => name.get(w) ?? w)))].sort();
      return `${order.map((v, i) => `x${i}:${kinds.get(v)}`).join(',')}|${body.join('&')}`;
    };
    // 颜色相同的几个变量处境相同；次序都试一遍，取最小的写法
    const order = [...color.keys()].sort((a, b) => (color.get(a)! < color.get(b)! ? -1 : color.get(a)! > color.get(b)! ? 1 : 0));
    let best = '';
    const permute = (done: string[], rest: string[]) => {
      if (!rest.length) {
        const s = write(done);
        if (!best || s < best) best = s;
        return;
      }
      const same = rest.filter((v) => color.get(v) === color.get(rest[0]));
      for (const v of same.length > 4 ? same.slice(0, 1) : same) permute([...done, v], rest.filter((w) => w !== v));
    };
    permute([], order);
    return best;
  }

  type(t: Type): string { return t.k === 'obj' ? (this.lex.kinds.has(t.kind) ? this.lex.key(t.kind) : 'you') : t.k === 'num' ? `number[${t.dim ? this.lex.key(t.dim) : ''}${t.per ? `/${this.lex.key(t.per)}` : ''}]` : t.k; }

  def(d: DefAst): string {
    const L = this.lex;
    const key = (id: Id) => L.key(id);
    switch (d.d) {
      case 'kind': return `kind ${key(d.id)} < ${key(L.kinds.get(d.id)!.parent!)}`;
      case 'enum': return `enum ${key(d.id)} = ${L.kinds.get(d.id)!.values!.map(key).join(',')}`;
      case 'pred': return `${L.preds.get(d.id)!.action ? 'act' : 'word'} ${key(d.id)}`;
      case 'attr': {
        const a = L.attrs.get(d.id)!;
        return `attr ${key(d.id)}${a.total ? '' : '?'}:${this.type(a.type)}`;
      }
      case 'unit': return `unit ${key(d.id)} = ${L.units.get(d.id)!.factor}[${key(L.units.get(d.id)!.dim)}]`;
      case 'const': return `value ${key(d.id)} = ${this.lit(L.consts.get(d.id)!.v)}`;
      case 'name': return `name ${d.ids.map(key).join(',')}:${key(L.names.get(d.ids[0])!.kind)}`;
      default: return `${d.d} ${key(d.id)}`;
    }
  }

  sense(s: Sense): string {
    switch (s.t) {
      case 'def': return this.def(s.ast);
      case 'answer': {
        const { a } = s;
        return `answer ${a.t === 'names' ? a.ids.map((id) => this.lex.key(id)).sort().join(',') : a.t === 'lit' ? this.lit(a.v) : a.t}`;
      }
      case 'ask': return `ask ${s.form} ${s.x ? this.term(s.x, (v) => v, 0) : this.closed(s.vars, [outside(s.f!)], '', s.free)}`;
      // 一句话有几个结论，就是几条规则；先说哪条都一样
      // 条件里的“有这么一个”，和“对于每一个”是一回事：只要有一个满足，结论就成立
      case 'rule': return [...new Set(s.concls.flatMap((c) => {
        const { vars, items } = open([outside(and(s.body, ...(c.when ? [c.when] : [])))]);
        return (c.f.t === 'and' ? c.f.fs : [c.f]).map((x) => {
          // “不得有任何……”就是“对于每一个，不得……”
          let f = outside(x);
          const [all, when] = [[...s.vars, ...vars], [...items]];
          while (f.t === 'all' || (f.t === 'num' && f.op === '<=' && f.n === '0')) {
            all.push({ v: f.v, kind: f.kind });
            // “说的是别的顾客”是前提，不是禁止的内容：放在哪里说都一样
            const apart = f.t === 'num' ? flat(f.f).filter(isAuto) : [];
            when.push(f.when, ...apart);
            f = f.t === 'all' ? f.f : not(apart.length ? and(...flat(f.f).filter((y) => !isAuto(y))) : f.f);
          }
          return this.closed(all, [and(...when), f], c.mode);
        });
      }))].sort().join(' ; ');
    }
  }
}

/** 规范形，和由它得到的指纹（40 位，足够区分一篇文字里的句子）。 */
export function identify(s: Sense, lex: Lexicon): { key: string; id: string } {
  const key = new Key(lex).sense(s);
  return { key, id: sha256(key).slice(0, 10) };
}

// SHA-256（FIPS 180-4）。浏览器自带的那个是异步的，这里要同步地用在编译里。
const K = (() => {
  const out: number[] = [];
  for (let n = 2; out.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
    if (prime) out.push((Math.cbrt(n) % 1) * 2 ** 32 | 0);
  }
  return out;
})();
const H = [2, 3, 5, 7, 11, 13, 17, 19].map((p) => (Math.sqrt(p) % 1) * 2 ** 32 | 0);

function sha256(text: string): string {
  const data = new TextEncoder().encode(text);
  const size = ((data.length + 8) >> 6) + 1;
  const words = new Int32Array(size * 16);
  data.forEach((b, i) => (words[i >> 2] |= b << (24 - (i % 4) * 8)));
  words[data.length >> 2] |= 0x80 << (24 - (data.length % 4) * 8);
  words[size * 16 - 1] = data.length * 8;
  const h = [...H];
  const w = new Int32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let b = 0; b < words.length; b += 16) {
    let [a, c, d, e, f, g, i, j] = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7]];
    for (let t = 0; t < 64; t++) {
      w[t] = t < 16 ? words[b + t] : (w[t - 16] + (rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3)) + w[t - 7] + (rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10))) | 0;
      const t1 = (j + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & i)) + K[t] + w[t]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      [j, i, g, f, e, d, c, a] = [i, g, f, (e + t1) | 0, d, c, a, (t1 + t2) | 0];
    }
    [a, c, d, e, f, g, i, j].forEach((x, k) => (h[k] = (h[k] + x) | 0));
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

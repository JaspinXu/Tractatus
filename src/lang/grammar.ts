/**
 * “全部读法”解析器。
 *
 * 常见的做法（手写递归下降、PEG、LALR 加优先级）遇到两种读法时会按规定选一种，歧义就此被藏起来。
 * 这里的每个组合子返回**所有**成功的结果，绝不排序、绝不取第一个；于是“有几种读法”是可以数出来的。
 * 具名规则按位置记忆，歧义不多时总代价是多项式的。左递归也支持：
 * 中文的定语在前，“顾客甲提交的订单”里名词短语以名词短语开头，绕不开。
 */
import type { Lexicon, Pred, VerbForm } from './lexicon.ts';
import { pieces, type Tok } from './text.ts';
import type { Lang } from './types.ts';

export interface Hit<T> {
  v: T;
  i: number;
}
export type P<T> = (c: Ctx, i: number) => Hit<T>[];

/** 一条具名规则在一个位置上的结果。 */
interface Frame {
  hits: Hit<unknown>[];
  /** 还在算；这时候的 hits 只是半成品。 */
  live: boolean;
  /** 算它的时候又绕回了自己。 */
  again: boolean;
  /** 算它的时候用到了哪些规则的半成品，用的是哪一份。 */
  on: Map<Frame, Hit<unknown>[]>;
}

export class Ctx {
  readonly toks: Tok[];
  readonly lex: Lexicon;
  readonly memo = new Map<string, Map<number, Frame>>();
  /** 正在求的具名规则，由外到内。 */
  readonly stack: Frame[] = [];
  /** 走得最远的失败处，以及那里本来可以写什么：报错和自动补全都靠它。 */
  far = -1;
  want = new Set<string>();
  /**
   * 你做的事是一步，不是一种情形，所以平常不许说“你退款的订单”。问句问的就是你要做什么，可以说；
   * 核对一种只说给人看的读法时也可以。
   */
  yours = false;

  constructor(toks: Tok[], lex: Lexicon) {
    this.toks = toks;
    this.lex = lex;
  }

  miss(i: number, want: string): [] {
    if (i > this.far) {
      this.far = i;
      this.want.clear();
    }
    if (i === this.far) this.want.add(want);
    return [];
  }
}

/** 从 i 开始依次是这些记号吗？是就返回结束位置，否则 -1。 */
export function match(toks: Tok[], i: number, seq: string[]): number {
  if (!seq.length) return -1;
  for (let k = 0; k < seq.length; k++) {
    const t = toks[i + k];
    if (!t || t.s !== seq[k] || t.k === 'text' || t.k === 'bullet') return -1;
  }
  return i + seq.length;
}

const KEYWORDS = new Set<string>();
/** 具名规则只建一次；名字里带着语言，两种文法互不相干。 */
const RULES = new Map<string, { parse: P<any>; build: () => void }>();

/** 文法里用到的所有关键词。诊断时靠它分清“认识的词”和“没定义的词”。 */
export function keywords(): string[] {
  for (const r of RULES.values()) r.build();
  return [...KEYWORDS];
}

/** 关键词（可以是几个词）。 */
export function kw(s: string): P<string> {
  KEYWORDS.add(s);
  const seq = pieces(s);
  return (c, i) => {
    const j = match(c.toks, i, seq);
    return j < 0 ? c.miss(i, s) : [{ v: s, i: j }];
  };
}

/** 几个写法，同一个意思。 */
export const words = (...ss: string[]): P<string> => alt(...ss.map(kw));

export function alt<T>(...ps: P<T>[]): P<T> {
  return (c, i) => ps.flatMap((p) => p(c, i));
}

type Values<T extends P<any>[]> = { [K in keyof T]: T[K] extends P<infer U> ? U : never };

export function seq<T extends P<any>[], R>(ps: [...T], f: (...xs: Values<T>) => R): P<R> {
  return (c, i) => {
    let states: { xs: unknown[]; i: number }[] = [{ xs: [], i }];
    for (const p of ps as P<unknown>[]) {
      const next: typeof states = [];
      for (const s of states) for (const h of p(c, s.i)) next.push({ xs: [...s.xs, h.v], i: h.i });
      if (!next.length) return [];
      states = next;
    }
    return states.map((s) => ({ v: f(...(s.xs as Values<T>)), i: s.i }));
  };
}

/** 每个动词、每种性质各有自己的读法。拼好的解析器按词形记下来，不用每读一处都重拼一遍。 */
export function eachPred<T>(lang: Lang, f: (p: Pred, v: VerbForm) => P<T>[]): P<T> {
  const made = new WeakMap<VerbForm, P<T>[]>();
  return (c, i) => {
    const out: Hit<T>[] = [];
    for (const p of c.lex.preds.values()) {
      const v = c.lex.verb(p, lang);
      let ps = made.get(v);
      if (!ps) made.set(v, (ps = f(p, v)));
      for (const q of ps) out.push(...q(c, i));
    }
    return out;
  };
}

/** 有或者没有，两条路都走。 */
export function opt<T>(p: P<T>): P<T | undefined> {
  return (c, i) => [{ v: undefined, i }, ...p(c, i)];
}

export function map<T, R>(p: P<T>, f: (x: T) => R): P<R> {
  return (c, i) => p(c, i).map((h) => ({ v: f(h.v), i: h.i }));
}

/** 不满足就当没解析出来。 */
export function only<T>(p: P<T>, ok: (x: T) => boolean): P<T> {
  return (c, i) => p(c, i).filter((h) => ok(h.v));
}

export function bind<T, R>(p: P<T>, f: (x: T) => P<R>): P<R> {
  return (c, i) => p(c, i).flatMap((h) => f(h.v)(c, h.i));
}

/** 一个或多个，每个长度都返回。 */
export function many<T>(p: P<T>, sep: P<unknown>): P<T[]> {
  return (c, i) => {
    const out: Hit<T[]>[] = [];
    let open: Hit<T[]>[] = p(c, i).map((h) => ({ v: [h.v], i: h.i }));
    while (open.length) {
      out.push(...open);
      open = open.flatMap((s) => sep(c, s.i).flatMap((m) => p(c, m.i).map((h) => ({ v: [...s.v, h.v], i: h.i }))));
    }
    return out;
  };
}

/**
 * 具名规则：按位置记忆，并去掉完全相同的结果。
 *
 * 在同一位置又绕回自己（左递归）时，先交出目前已有的结果，外层算完一遍后拿更多的结果再算，直到不再增加。
 * 组合子都是单调的（结果只会多不会少），所以这样迭代得到的就是最小不动点，也就是全部读法。
 * 中途用到了半成品的内层规则也记下来，连同它用的是哪一份半成品：那一份后来没有再长，结果就还算数，
 * 长了就重算。不这样记，括号套括号的长句里同一处会重算上百遍。
 */
export function rule<T>(name: string, make: () => P<T>): P<T> {
  const old = RULES.get(name);
  if (old) return old.parse;
  let p: P<T> | undefined;
  const parse: P<T> = (c, i) => {
    let row = c.memo.get(name);
    if (!row) c.memo.set(name, (row = new Map()));
    const outer = c.stack.at(-1);
    const known = row.get(i);
    const used = known && (known.live ? new Map([[known, known.hits]]) : pending(known));
    if (used) {
      for (const [f, hits] of used) {
        f.again = true;
        outer!.on.set(f, hits);
      }
      return known!.hits as Hit<T>[];
    }
    p ??= make();
    const me: Frame = { hits: [], live: true, again: false, on: new Map() };
    row.set(i, me);
    c.stack.push(me);
    for (;;) {
      const hits = unique(p(c, i));
      // 没有再长，就留着原来那一份：里面的规则用的就是它，它们的结果于是都算数
      if (me.again && hits.length === me.hits.length) break;
      me.hits = hits;
      if (!me.again) break;
    }
    c.stack.pop();
    me.live = false;
    me.on.delete(me);
    for (const [f, hits] of me.on) outer!.on.set(f, hits);
    return me.hits as Hit<T>[];
  };
  RULES.set(name, { parse, build: () => void (p ??= make()) });
  return parse;
}

/** 算完的结果还算数吗？算数就交出它依赖的、还在长的那几条；用过的半成品后来又长了，就不算数了。 */
function pending(f: Frame, out: Frame['on'] = new Map()): Frame['on'] | undefined {
  for (const [on, hits] of f.on) {
    if (on.hits !== hits) return undefined;
    if (on.live) out.set(on, hits);
    else if (!pending(on, out)) return undefined;
  }
  return out;
}

function unique<T>(hits: Hit<T>[]): Hit<T>[] {
  if (hits.length < 2) return hits;
  const seen = new Set<string>();
  return hits.filter((h) => {
    const key = `${h.i}${JSON.stringify(h.v)}`;
    return !seen.has(key) && seen.add(key);
  });
}

/** 单个记号。 */
export function tok<T>(want: string, f: (t: Tok) => T | undefined): P<T> {
  return (c, i) => {
    const t = c.toks[i];
    const v = t && f(t);
    return v === undefined ? c.miss(i, want) : [{ v, i: i + 1 }];
  };
}

/** 整句都读完才算数。 */
export function whole<T>(p: P<T>, c: Ctx): T[] {
  return p(c, 0).filter((h) => h.i === c.toks.length || (c.miss(h.i, ''), false)).map((h) => h.v);
}

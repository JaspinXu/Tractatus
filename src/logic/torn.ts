/**
 * 几条要求没法同时做到。
 *
 * 做了几个是个数，多少是数，所以一条要求就是一个线性不等式：“至少 2 个资深的审批员必须批准”，是资深而批准的人数 ≥ 2。
 * 从一条要求出发，把说到同一样东西的句子一条条接上来，放在一起解。解不出来，就是无论怎么做都做不到。
 * 要去做的那些未知数都消掉以后，剩下的式子只说给定的数；它反过来，就是做不到的那个情形（“学费超过 1500 元”）。
 *
 * 不等式只取了要求的一部分意思，所以解不出来的一定真的做不到；解得出来，不等于做得到。
 * 这里提出来的每个情形，还要造出来放进引擎里核一遍（conflict.ts）。
 */
import { NEGATED } from '../lang/build.ts';
import { and, not } from '../lang/elaborate.ts';
import { Rat, ZERO } from '../lang/rational.ts';
import type { Form, Id, Rule, Term } from '../lang/types.ts';
import type { Goal, Search, State } from './conflict.ts';
import { constant, plus, project, scale, unknown, type Con, type Lin } from './linear.ts';
import type { Law } from './world.ts';

type Pred = Extract<Form, { t: 'pred' }>;
type Cmp = Extract<Form, { t: 'cmp' }>;

export interface Tear {
  /** 靠了哪几句。 */
  laws: Law[];
  kinds: Map<string, Id>;
  /** 这几句说的是同一样东西，条件都成立，还有让它们碰不到一起的那个情形。 */
  goals: Goal[];
  given: Form[];
  /** 各要什么；said：不是要求，是说定了的“不”。 */
  asks: { law: Law; f: Form; said: boolean }[];
}

/** 接进来的一句：在 body 之下，要 f。 */
interface Member {
  law: Law;
  f: Form;
  body: Form[];
  said: boolean;
  /** 会员提交的每个订单都必须延误：管的是会员提交的那些，“提交”也接得上。 */
  wide?: true;
}
interface Group {
  ms: Member[];
  s: State;
}
/** 一句话拿来用的样子。wide：“每个订单都必须延误”，当成“没有哪个订单不延误”来用，管着别的句子数到的那些。 */
interface Entry {
  law: Law;
  rule: Rule;
  wide?: true;
}
/** 满足 f 的 v 有几个。main：说的主要是什么，别的只是在说哪一种。 */
interface Count {
  v: string;
  kind: Id;
  f: Form;
  main: Form;
  op: Cmp['op'];
  n: Term;
}
/** 句子和句子从这里接上：说的是同一个关系、同一个属性。 */
interface Place {
  key: string;
  xs: Term[];
  /** 数的是哪个位置，不数是 -1。 */
  at: number;
  /**
   * 是要多（-1），还是不许多（1），还是两样都管（0）。同一个方向的几条接在一起，还是做得到，所以只接方向相反的：
   * 解不出来的一组不等式，去掉哪一条都解得出，那么每个未知数总有一条往上推、一条往下压，
   * 从一条出发，沿着这样的对头总能走到每一条。
   */
  way: -1 | 0 | 1;
  /** 给定的数，不是要去做的。 */
  given?: true;
  /** 规则的条件里说到的。 */
  body?: true;
}

/** 最多几句凑在一起；三句以上的，一篇里最多试多少种凑法（两句的都试）。 */
const MAX_LAWS = 5;
const MAX_GROUPS = 3000;
const MAX_ATOMS = 6;
/** 数个数的时候，数到的那一个。 */
const ONE: Term = { t: 'var', v: '#0' };

const TURN = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '!=': '!=' } as const;
const turned = (f: Cmp): Cmp => ({ ...f, a: f.b, b: f.a, op: TURN[f.op] });
const flat = (f: Form): Form[] => (f.t === 'and' ? f.fs.flatMap(flat) : f.t === 'true' ? [] : [f]);
const number = (n: Rat | string | number): Term => ({ t: 'val', v: { t: 'num', n: String(n) } });
/** 写成一串，字段的先后不算。 */
const key = (x: unknown): string => JSON.stringify(x, (_, y) => (y && typeof y === 'object' && !Array.isArray(y) ? Object.fromEntries(Object.entries(y).sort(([a], [b]) => (a < b ? -1 : 1))) : y));
const same = (a: unknown, b: unknown) => key(a) === key(b);
const about = (x: unknown, v: string) => JSON.stringify(x).includes(`{"t":"var","v":${JSON.stringify(v)}}`);
const put = <T,>(x: T, from: Term, to: Term): T => JSON.parse(JSON.stringify(x).replaceAll(JSON.stringify(from), JSON.stringify(to))) as T;

/** 哪一种做法都行的，一种一种列出来；每种是几件都要做到的事。 */
function ways(f: Form): Form[][] {
  if (f.t === 'or') return f.fs.flatMap(ways);
  // 最大总额不得超过 50：有订单的人，就是至多 50（情形里会添上“有订单”，见 refute 的 some）
  if (f.t === 'not' && f.f.t === 'cmp' && !f.f.auto) return [[{ ...f.f, op: NEGATED[f.f.op] }]];
  return f.t === 'and' ? product(f.fs.map(ways)).map((xs) => xs.flat()) : [[f]];
}
const product = <T,>(xss: T[][]): T[][] => xss.reduce<T[][]>((all, xs) => all.flatMap((a) => xs.map((x) => [...a, x])), [[]]);

/** 数个数的要求。“任何……都不得”，就是一个都没有。 */
function count(f: Form): Count | null {
  if (f.t === 'num') return { v: f.v, kind: f.kind, f: and(f.when, f.f), main: f.f.t === 'true' ? f.when : f.f, op: f.op, n: number(f.n) };
  if (f.t === 'all') return { v: f.v, kind: f.kind, f: and(f.when, not(f.f)), main: f.f, op: '<=', n: number(0) };
  if (f.t !== 'cmp') return null;
  const g = f.a.t === 'agg' && f.a.op === 'number' ? f : turned(f);
  return g.a.t === 'agg' && g.a.op === 'number' ? { v: g.a.v, kind: g.a.kind, f: g.a.f, main: g.a.f, op: g.op, n: g.b } : null;
}

type Test = (r: number) => boolean;
/** 一个条件由哪几个判断拼成；反着说的算同一个。at 给每个判断编号，r 的第几位是 1，第几个判断就成立。 */
function tell(f: Form, at: (f: Form) => number): Test {
  const bit = (x: Form, yes = true): Test => {
    const k = at(x);
    return (r) => (((r >> k) & 1) === 1) === yes;
  };
  switch (f.t) {
    case 'true': return () => true;
    case 'and':
    case 'or': {
      const xs = f.fs.map((x) => tell(x, at));
      return f.t === 'and' ? (r) => xs.every((x) => x(r)) : (r) => xs.some((x) => x(r));
    }
    case 'not': {
      const x = tell(f.f, at);
      return (r) => !x(r);
    }
    case 'num': return f.op === '<=' ? bit({ ...f, op: '>=', n: String(Number(f.n) + 1) }, false) : bit(f);
    case 'cmp': {
      const { t, op, a, b } = f.b.t === 'attr' && f.a.t !== 'attr' ? turned(f) : f;
      const up = { '!=': '=', '>': '<=', '<': '>=' } as const;
      return op in up ? bit({ t, op: up[op as keyof typeof up], a, b }, false) : bit({ t, op, a, b });
    }
    default: return bit(f);
  }
}
/** 一句说死了的话（没有“且”“或”）：说的是哪一件，是还是不是。 */
function fact(f: Form): { f: Form; yes: boolean } {
  let said = f;
  const yes = tell(f, (x) => ((said = x), 0));
  return { f: said, yes: yes(1) };
}

/** 式子里说到的每个关系和属性。 */
function* within(x: unknown): Generator<Record<string, unknown>> {
  if (!x || typeof x !== 'object') return;
  if (!Array.isArray(x)) yield x as Record<string, unknown>;
  for (const y of Object.values(x)) yield* within(y);
}

class Finder {
  private readonly q: Search;
  private readonly terms = new Map<string, Term>();

  constructor(q: Search) {
    this.q = q;
  }

  /** 一句话的一个新副本。 */
  member({ law, rule, wide }: Entry, s: State): Member {
    const r = this.q.fresh(rule, s.kinds);
    const h = r.head;
    const yes: Form = h.t === 'need' ? h.f : h.t === 'pred' ? { t: 'pred', p: h.p, xs: h.xs, ...(h.done && { done: true }) } : h.val ? { t: 'cmp', op: '=', a: { t: 'attr', f: h.f, x: h.x }, b: h.val } : { t: 'has', f: h.f, x: h.x };
    return { law, f: h.t !== 'need' && h.neg ? not(yes) : yes, body: flat(r.body), said: h.t !== 'need', ...(wide && { wide }) };
  }

  private top(kind: Id): Id {
    const { kinds } = this.q.lex;
    let k = kind;
    for (let up = kinds.get(k)?.parent; up; up = kinds.get(k)?.parent) k = up;
    return k;
  }
  private kindOf(t: Term, s: State): Id | undefined {
    if (t.t === 'var') return s.kinds.get(t.v);
    if (t.t === 'obj') return this.q.lex.names.get(t.id)?.kind;
    // 该订单的买家：也是一位顾客
    const type = t.t === 'attr' ? this.q.lex.attrs.get(t.f)!.type : undefined;
    return type?.k === 'obj' ? type.kind : undefined;
  }
  private numeric(f: Cmp, s: State): boolean {
    const is = (t: Term) => ['num', 'date'].includes(this.q.type(t, s)?.k ?? '');
    return is(f.a) || is(f.b);
  }

  /** 一句话可以从哪些地方接。deep：连“是哪一种”也算，规则管的常常就是这个（独立的都不是执行的）。 */
  places(m: Member, s: State, deep = m.said || !!m.wide): Place[] {
    const out: Place[] = [];
    const name = (x: Pred) => `${x.p}${x.done ? '✓' : ''}`;
    for (const f of ways(m.f).flat()) {
      const c = count(f);
      if (c) {
        const way = c.op[0] === '<' ? 1 : c.op[0] === '>' ? -1 : 0;
        for (const x of within(deep ? c.f : c.main)) {
          if (x.t !== 'pred') continue;
          const { xs } = x as Pred;
          const at = xs.flatMap((y, i) => (about(y, c.v) ? [i] : []));
          if (at.length === 1 && xs[at[0]].t === 'var') out.push({ key: name(x as Pred), xs, at: at[0], way });
        }
        // 总额超过 100 元的订单：数到的那一个的总额
        for (const x of within(deep ? c.f : c.main)) if (x.t === 'attr' && same(x.x, { t: 'var', v: c.v })) out.push({ key: `${x.f}#`, xs: [], at: 0, way });
        // 至少 3 个班、至多 2 个开着的班：数的都是班。
        // 每个订单都要有至少 2 位顾客提交、顾客至多 1 位：说的是某一个订单，要的人也总归是全部顾客里头的
        const all = ![...within([c.f, c.n])].some((x) => x.t === 'var' && x.v !== c.v);
        if (all || way < 0) out.push({ key: `*${this.top(c.kind)}`, xs: [], at: -1, way });
        continue;
      }
      if (f.t === 'cmp' && this.numeric(f, s)) {
        const [a, b] = [this.lin(f.a), this.lin(f.b)];
        if (!a || !b) continue;
        const own = a.c.size ? a : b;
        for (const [k, n] of plus(a, b, Rat.of(-1)).c) {
          const x = this.terms.get(k)!;
          const way = f.op === '=' || f.op === '!=' ? 0 : (f.op[0] === '<') === n.sign > 0 ? 1 : -1;
          if (x.t === 'attr') out.push({ key: x.f, xs: [x.x], at: -1, way, ...(!own.c.has(k) && { given: true }) });
          else if (x.t === 'agg') {
            out.push({ key: `Σ${x.op}`, xs: [x], at: -1, way });
            // 合计说的是哪些、每一个是多少，别的句子也会说到
            for (const y of within(x.f)) if (y.t === 'pred') {
              const at = (y as Pred).xs.findIndex((z) => z.t === 'var' && z.v === x.v);
              if (at >= 0) out.push({ key: name(y as Pred), xs: (y as Pred).xs, at, way: 0 });
            }
            if (x.op === 'sum' && x.of?.t === 'attr') out.push({ key: `${x.of.f}#`, xs: [], at: 0, way: 0 });
          }
        }
        continue;
      }
      const g = f.t === 'not' ? f.f : f;
      const way = g !== f || m.said ? 1 : -1;
      if (g.t === 'pred') out.push({ key: name(g), xs: g.xs, at: -1, way });
      else if (g.t === 'has') out.push({ key: g.f, xs: [g.x], at: -1, way });
      else if (g.t === 'isa') out.push({ key: 'isa', xs: [g.x], at: -1, way });
      else if (g.t === 'cmp') for (const x of [g.a, g.b]) if (x.t === 'attr') out.push({ key: x.f, xs: [x.x], at: -1, way: 0 });
      if (m.said) for (const x of m.body) if (x.t === 'pred') out.push({ key: name(x), xs: x.xs, at: -1, way, body: true });
    }
    return out;
  }

  /** 两处说的是不是同一样东西；能是，就当它是。 */
  private meet(a: Term, b: Term, s: State): boolean {
    if (a.t === 'agg' || b.t === 'agg') return this.fit(a, b, s, new Map());
    const [x, y] = [a, b].map((t) => (t.t === 'attr' && this.q.lex.attrs.get(t.f)!.type.k === 'obj' ? this.q.valueOf(t, s) : t));
    return this.q.unify(x, y, s);
  }
  /** 两个合计是不是一样的算法，里面的东西也对得上。 */
  private fit(a: unknown, b: unknown, s: State, as: Map<string, string>): boolean {
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => this.fit(x, b[i], s, as));
    const [x, y] = [a, b] as Record<string, unknown>[];
    if (x.t === 'var' && y.t === 'var' && as.has(y.v as string)) return as.get(y.v as string) === x.v;
    if ((x.t === 'var' || x.t === 'obj') && (y.t === 'var' || y.t === 'obj')) return this.q.unify(x as Term, y as Term, s);
    if (x.t !== y.t) return false;
    if (typeof x.v === 'string' && typeof y.v === 'string' && x.t !== 'raw') as.set(y.v, x.v);
    // “且”连着的几项不计先后
    const shape = (f: unknown) => key(f).replace(/"v":"[^"]*"/g, '');
    const order = (z: Record<string, unknown>) => (z.t === 'and' || z.t === 'or' ? { ...z, fs: [...(z.fs as Form[])].sort((f, g) => (shape(f) < shape(g) ? -1 : 1)) } : z);
    const [u, w] = [order(x), order(y)];
    return [...new Set([...Object.keys(u), ...Object.keys(w)])].every((k) => (k === 'v' && typeof u.v === 'string') || this.fit(u[k], w[k], s, as));
  }

  /** 换成此刻的说法：是谁就写谁，量词管着的按层数起名，“且”“或”的几项排好次序。意思一样的，写出来就一样。 */
  private neat<T>(x: T, s: State, as: Map<string, string> = new Map()): T {
    if (Array.isArray(x)) return x.map((y) => this.neat(y, s, as)) as T;
    if (!x || typeof x !== 'object') return x;
    const n = x as Record<string, unknown>;
    if (n.t === 'var') return (as.has(n.v as string) ? { t: 'var', v: as.get(n.v as string) } : this.q.root(x as unknown as Term, s)) as T;
    if (n.t === 'attr') {
      const of = this.neat(n.x as Term, s, as);
      const v = s.vals.find((y) => y.f === n.f && same(this.q.root(y.x, s), of))?.v;
      return (v ? this.q.root(v, s) : { t: 'attr', f: n.f, x: of }) as T;
    }
    const bound = n.t === 'all' || n.t === 'num' || n.t === 'agg';
    const to = bound ? new Map(as).set(n.v as string, `#${as.size}`) : as;
    const out = Object.fromEntries(Object.entries(n).map(([k, y]) => [k, this.neat(y, s, to)])) as Record<string, unknown>;
    if (bound) out.v = to.get(n.v as string);
    if (n.t === 'and' || n.t === 'or') (out.fs as Form[]).sort((a, b) => (key(a) < key(b) ? -1 : 1));
    return out as T;
  }

  /**
   * “冻结的发布不得……”，说的是随便哪一个，就是一个都没有；“上了的班都是夜班”，就是没有哪个上了的班不是夜班。
   * 这样写，才能和数个数的放在一起。要求“每个都必须”的不能这样写：那是要去做的。
   */
  private none(m: Member, t: Term, g: Group, s: State): Member | null {
    const x = this.q.root(t, s);
    const yes = m.f.t === 'not' ? m.f.f : m.f;
    if (x.t !== 'var' || yes.t !== 'pred' || (m.f === yes && !m.said)) return null;
    const mine = m.body.filter((f) => about(this.neat(f, s), x.v)).map((f) => this.neat(f, s));
    const xs = yes.xs.map((y) => this.neat(y, s));
    if (xs.filter((y) => about(y, x.v)).length !== 1 || [...s.same.values(), ...s.vals.flatMap((y) => [y.x, y.v])].some((y) => about(y, x.v))) return null;
    if (g.ms.some((o) => o !== m && about(this.neat([o.f, o.body], s), x.v))) return null;
    const kind = s.kinds.get(x.v)!;
    s.kinds.delete(x.v);
    const p: Pred = { ...yes, xs };
    return { ...m, body: m.body.filter((f) => !about(this.neat(f, s), x.v)), f: { t: 'num', v: x.v, kind, when: and(...mine), f: m.f === yes ? { t: 'not', f: p } : p, op: '<=', n: '0' } };
  }

  /** 把一句接上来；从哪里接有几种，就有几种接法。 */
  join(g: Group, e: Entry): Group[] {
    const out: Group[] = [];
    const deep = !!e.wide || e.rule.head.t !== 'need';
    const probe = this.places(this.member(e, copy(g.s)), g.s);
    g.ms.forEach((m, i) => this.places(m, g.s, m.said || !!m.wide || deep).forEach((a) => probe.forEach((b0, j) => {
      if (a.key !== b0.key || (a.way && a.way === b0.way && !(e.wide && a.at >= 0)) || (a.given && b0.given) || (b0.body && a.at < 0)) return;
      // “必须由小叶或小丁批准”，那边随便谁都不许：不能只当说的是其中一位，得当成一个都没有
      const spots = a.at < 0 && b0.at < 0 ? a.xs.map((_, k) => k).filter((k) => [a, b0].some((x) => x.xs[k].t === 'var')) : [];
      for (const spot of [-1, ...spots]) {
        const s = copy(g.s);
        const ms = [...g.ms, this.member(e, s)];
        const got = this.link(ms, i, a, this.places(ms.at(-1)!, s)[j], spot, s);
        // “面包师上了某个班，那就是夜班”：接在“夜班”上，前半句说的“上了”，也得是同一位在上
        if (got && deep) for (const x of this.places(ms.at(-1)!, s)) this.follow(x, ms.slice(0, -1).flatMap((o) => this.places(o, s, true)), s);
        // 说定了的规则推出来的事，直接和要求相反，是另一种毛病（broken），不在这里报
        const more = got && !ms.some((x) => x.said && x.f.t === 'pred') && this.crowd({ ms, s });
        const near = more && this.snug(more);
        if (more) out.push(more);
        if (near) out.push(near);
      }
    })));
    return out;
  }
  /** 会费要高过每本书的价，每本书的价又要高过会费：两句说的可以是同一本书。别的数也对得上的，合成一样再看一次。 */
  private snug({ ms, s }: Group): Group | null {
    const t = copy(s);
    const old = ms.slice(0, -1).flatMap((m) => this.places(m, t));
    for (const x of this.places(ms.at(-1)!, t)) for (const y of old) {
      if (x.key !== y.key || x.at >= 0 || y.at >= 0 || !x.way || x.way !== -y.way) continue;
      const u = copy(t);
      if (x.xs.every((z, k) => this.meet(y.xs[k], z, u))) Object.assign(t, u);
    }
    return t.same.size > s.same.size ? { ms: [...ms], s: t } : null;
  }
  /** 数到的同一件事，别的位置上说的也是同样的东西；对得上哪一处就接哪一处。 */
  private follow(x: Place, all: Place[], s: State): void {
    for (const y of all) {
      if (x.at < 0 || y.key !== x.key || y.at !== x.at) continue;
      const t = copy(s);
      if (!x.xs.every((z, k) => k === x.at || this.meet(z, y.xs[k], t))) continue;
      Object.assign(s, t);
      return;
    }
  }
  /** 第 i 句的 a 和新来的那句的 b 说的是同一件事：各个位置对上。spot：这个位置上，说“不”的那句管的是随便哪一个。 */
  private link(ms: Member[], i: number, a: Place, b: Place, spot: number, s: State): boolean {
    for (const [k, x] of a.xs.entries()) {
      const y = b.xs[k];
      if (a.at === k && b.at === k) continue;
      if (a.at !== k && b.at !== k && k !== spot) {
        if (!this.meet(x, y, s)) return false;
        continue;
      }
      // 一边在数，一边说的是某一个
      const [one, t] = k === spot ? (ms[i].f.t === 'not' ? [i, x] : [ms.length - 1, y]) : a.at === k ? [ms.length - 1, y] : [i, x];
      if (ms[one].f.t !== 'not' && !ms[one].said) {
        if (k === spot) return false;
        continue;
      }
      if (k === spot && ways(ms[one === i ? ms.length - 1 : i].f).length < 2) return false;
      const all = this.none(ms[one], t, { ms, s }, s);
      if (!all) return false;
      ms[one] = all;
    }
    return true;
  }

  /** “每个资深的审批员都必须批准”，那边至多许 n 个：一位还行，摆出 n + 1 位来就做不到了。 */
  private crowd(g: Group): Group | null {
    const { ms, s } = g;
    for (const m of [...ms]) {
      const { f } = m;
      if (f.t !== 'pred' || m.said) continue;
      for (const o of ms) for (const w of ways(o.f).flat()) {
        const c = count(w);
        if (!c || c.op === '>=' || c.op === '>' || c.n.t !== 'val' || c.n.v.t !== 'num') continue;
        const most = Number(c.n.v.n);
        for (const x of within(c.main)) {
          if (x.t !== 'pred' || x.p !== f.p || !!x.done !== !!f.done) continue;
          const at = (x as Pred).xs.findIndex((y) => y.t === 'var' && y.v === c.v);
          const who = at < 0 ? undefined : this.q.root(f.xs[at], s);
          if (who?.t !== 'var' || f.xs.some((y, i) => i !== at && about(this.neat(y, s), who.v)) || ms.some((z) => z !== m && about(this.neat([z.f, z.body], s), who.v))) continue;
          if (most > 3) continue;
          for (let n = ms.filter((z) => z.law === m.law).length; n <= most; n++) {
            const again = this.member({ law: m.law, rule: m.law.rule }, s);
            if (again.f.t !== 'pred' || !again.f.xs.every((y, i) => i === at || this.meet(y, f.xs[i], s))) return null;
            ms.push(again);
          }
        }
      }
    }
    return g;
  }

  /** 条件自己就打架的，不会有这样的情形。 */
  absurd({ ms, s }: Group): boolean {
    const known = new Map<string, boolean>();
    return ms.flatMap((m) => m.body).some((f) => {
      if (f.t !== 'pred' && f.t !== 'not' && f.t !== 'has') return false;
      const x = fact(this.neat(f, s));
      const odd = known.get(key(x.f)) === !x.yes;
      known.set(key(x.f), x.yes);
      return odd;
    });
  }

  /** 凑的是哪几句、怎么接的；接法一样的只试一次。 */
  id({ ms, s }: Group, laws: Law[]): string {
    const names = new Map<string, string>();
    return ms.map((m) => `${laws.indexOf(m.law)} ${key(this.neat([m.f, m.body], s))}`).sort().join('\n').replace(/"v":"(x[\d.]+)"/g, (_, v: string) => {
      if (!names.has(v)) names.set(v, `y${names.size}`);
      return names.get(v)!;
    });
  }

  tear({ ms, s }: Group, more: Form[]): Tear {
    const given = [...ms.flatMap((m) => m.body), ...more];
    const eq = (a: Term, b: Term): Goal => ({ t: 'cmp', op: '=', a, b });
    const goals = [...[...s.same].map(([v, t]) => eq({ t: 'var', v }, t)), ...s.vals.map((x) => eq({ t: 'attr', f: x.f, x: x.x }, x.v)), ...given];
    const laws = [...new Set(ms.map((m) => m.law))];
    const asks = laws.map((law) => {
      const mine = ms.filter((m) => m.law === law);
      return { law, f: and(...mine.map((m) => m.f)), said: mine[0].said };
    });
    return { laws, kinds: new Map(s.kinds), goals, given, asks };
  }

  // ── 解 ──

  /** 在哪些情形下没法同时做到。每个情形是还要加上的条件；一条都不用加，就是怎样都做不到。 */
  stuck({ ms, s }: Group): Form[][] {
    const all = product(ms.map((m) => ways(m.f)));
    if (all.length > 16) return [];
    let out: Form[][] = [[]];
    for (const lits of all) {
      const found = this.refute(lits.flat(), s);
      if (!found.length) return [];
      out = out.flatMap((x) => found.slice(0, 4).map((y) => [...x, ...y])).slice(0, 8);
    }
    return out;
  }

  private refute(lits: Form[], s: State): Form[][] {
    const is = new Map<string, { f: Form; yes: boolean }>();
    const counts: Count[] = [];
    const nums: Cmp[] = [];
    // 要去做的：这些关系、这些数，不能拿来当给定的情形
    const todo = new Set<string>();
    for (const raw of lits) {
      const f = this.neat(raw, s);
      const c = count(f);
      if (c) {
        counts.push(c);
        for (const x of within(c.main)) if (x.t === 'pred') todo.add(x.p as Id);
        continue;
      }
      if (f.t === 'cmp' && this.numeric(f, s)) {
        const side = [...within(f.a)].some((x) => x.t === 'attr') ? f.a : f.b;
        for (const x of within(side)) if (x.t === 'attr') todo.add(key(x));
        if (f.op !== '!=') nums.push(f);
        if (f.op !== '=' && f.op !== '!=') continue;
      }
      const g = f.t === 'not' ? f.f : f;
      if (g.t !== 'pred' && g.t !== 'has' && g.t !== 'isa' && g.t !== 'cmp') continue;
      const x = fact(f);
      if (is.get(key(x.f))?.yes === !x.yes) return [[]];
      is.set(key(x.f), x);
      if (g.t === 'pred') todo.add(g.p);
    }
    const said = this.values([...is.values()], s);
    if (said.some((x) => !x.length)) return [[]];
    // 最大总额不超过 50，又不低于 60：一个订单也没有的人，两条都谈不上；得是有订单的
    const some = [...new Map([...within(nums)].filter((x) => x.t === 'agg' && (x.op === 'max' || x.op === 'min')).map((x): [string, Form] => [key(x), { t: 'num', v: x.v as string, kind: x.kind as Id, when: { t: 'true' }, f: x.f as Form, op: '>=', n: '1' }])).values()];
    const out = said.map((x) => [...x, ...some]);

    const cons: Con[] = [];
    for (const f of nums) {
      const [a, b] = [this.lin(f.a), this.lin(f.b)];
      if (a && b) cons.push(...con(plus(a, b, Rat.of(-1)), f.op));
    }
    if (!counts.length) return [...out, ...this.open(cons, todo).map((x) => [...x, ...some])];
    for (const kind of new Set(counts.map((c) => this.top(c.kind)))) out.push(...this.census(kind, counts.filter((c) => this.top(c.kind) === kind), cons, is, todo, s).map((x) => [...x, ...some]));
    return out;
  }

  /** 状态必须是草稿，又必须是待审；必须是小叶，又不得是小叶。两边写的要是不同的词，就看它们是不是同一样。 */
  private values(is: { f: Form; yes: boolean }[], s: State): Form[][] {
    const out: Form[][] = [];
    const eqs = is.flatMap(({ f, yes }) => (f.t === 'cmp' && f.a.t === 'attr' ? [{ f, yes }] : []));
    eqs.forEach((x, i) => eqs.slice(0, i).forEach((y) => {
      if (!same(x.f.a, y.f.a) || (!x.yes && !y.yes)) return;
      const [a, b] = [x.f.b, y.f.b];
      const fixed = (t: Term) => t.t === 'obj' || t.t === 'val';
      if (x.yes && y.yes) {
        if (this.numeric(x.f, s)) return;
        if (fixed(a) && fixed(b)) out.push(...(same(a, b) ? [] : [[]]));
        else out.push([{ t: 'cmp', op: '!=', a, b }]);
      } else if (!fixed(a) || !fixed(b)) out.push([{ t: 'cmp', op: '=', a, b }]);
    }));
    return out;
  }

  /** 一个词写成 Σ c·x + k，都换算到基本单位；写不成的返回 null，那条式子就不要了。 */
  private lin(t: Term): Lin | null {
    const { lex } = this.q;
    switch (t.t) {
      case 'val': return t.v.t === 'num' ? constant(lex.base(t.v)) : t.v.t === 'date' ? constant(Rat.of(Math.round(Date.parse(t.v.d) / 864e5))) : null;
      case 'const': return this.lin({ t: 'val', v: lex.consts.get(t.id)!.v });
      case 'attr':
      case 'agg': {
        this.terms.set(key(t), t);
        return unknown(key(t));
      }
      case 'calc': {
        const [a, b] = [this.lin(t.a), this.lin(t.b)];
        if (!a || !b) return null;
        if (t.op === '+' || t.op === '-') return plus(a, b, Rat.of(t.op === '+' ? 1 : -1));
        if (t.op === '*') return !b.c.size ? scale(a, b.k) : !a.c.size ? scale(b, a.k) : null;
        return !b.c.size && b.k.sign ? scale(a, Rat.of(1).div(b.k)) : null;
      }
      default: return null;
    }
  }

  /** 把要去做的都消掉，看给定的数在什么情形下凑不拢。 */
  private open(cons: Con[], todo: ReadonlySet<string>): Form[][] {
    const xs = new Set(cons.flatMap((c) => [...c.e.c.keys()]));
    const rest = project(cons, [...xs].filter((x) => todo.has(x) || this.terms.get(x)?.t !== 'attr'));
    if (!rest) return [];
    if (rest.some(({ e, op }) => !e.c.size && (op === '<' ? e.k.sign >= 0 : e.k.sign > 0))) return [[]];
    return rest.flatMap(({ e, op }) => {
      const f = e.c.size ? this.over(e, op === '<' ? '>=' : '>') : null;
      return f ? [[f]] : [];
    });
  }

  /** e > 0，写成式子：负的移到另一边。日期只能和日期比，或者相减。 */
  private over(e: Lin, op: '>' | '>='): Form | null {
    const parts = [...e.c].map(([k, c]) => ({ t: this.terms.get(k)!, c, date: this.isDate(this.terms.get(k)!) }));
    const dates = parts.filter((x) => x.date);
    const times = (t: Term, c: Rat): Term => (c.cmp(Rat.of(1)) === 0 ? t : { t: 'calc', op: '*', a: t, b: number(c) });
    const add = (ts: Term[]): Term | undefined => (ts.length ? ts.reduce((a, b) => ({ t: 'calc', op: '+', a, b })) : undefined);
    const side = (xs: typeof parts, sign: number, k: Rat) => add([...xs.filter((x) => x.c.sign === sign).map((x) => times(x.t, x.c.mul(Rat.of(sign)))), ...(k.sign === sign ? [number(k.mul(Rat.of(sign)))] : [])]);
    const rest = parts.filter((x) => !x.date);
    if (!dates.length) return { t: 'cmp', op, a: side(rest, 1, e.k) ?? number(0), b: side(rest, -1, e.k) ?? number(0) };
    const one = Rat.of(1);
    if (dates.length === 2) {
      const [a, b] = dates[0].c.sign > 0 ? dates : [dates[1], dates[0]];
      if (a.c.cmp(one) !== 0 || b.c.cmp(one.neg()) !== 0) return null;
      const days = side(rest, 1, e.k);
      const gone: Term = { t: 'calc', op: '-', a: a.t, b: b.t };
      return { t: 'cmp', op, a: days ? { t: 'calc', op: '+', a: gone, b: days } : gone, b: side(rest, -1, e.k) ?? number(0) };
    }
    const [d] = dates;
    if (dates.length !== 1 || rest.length || d.c.cmp(new Rat(BigInt(d.c.sign))) !== 0 || !e.k.isInt) return null;
    const day: Term = { t: 'val', v: { t: 'date', d: new Date(e.k.mul(Rat.of(-d.c.sign)).toNumber() * 864e5).toISOString().slice(0, 10) } };
    return { t: 'cmp', op: d.c.sign > 0 ? op : TURN[op], a: d.t, b: day };
  }
  private isDate(t: Term): boolean { return t.t === 'attr' && this.q.lex.attrs.get(t.f)!.type.k === 'date'; }

  /**
   * 数同一种东西的几条放在一起。几个判断（资深、批准……）把这种东西分成互不相干的几堆，每堆有几个是未知数，
   * “至少几个”“至多几个”就是其中几堆加起来。点了名必须做的那几位，各自落在哪一堆：说到了的算说到的，没说到的就是情形。
   */
  private census(top: Id, counts: Count[], cons: Con[], is: ReadonlyMap<string, { f: Form; yes: boolean }>, todo: ReadonlySet<string>, s: State): Form[][] {
    const { lex } = this.q;
    const atoms: Form[] = [];
    const nth = new Map<string, number>();
    const full = counts.map((c) => (c.kind === top ? c.f : and({ t: 'isa', x: ONE, kind: c.kind }, c.f)));
    const inside = full.map((f) => tell(f, (x) => {
      const k = key(x);
      if (!nth.has(k)) nth.set(k, atoms.push(x) - 1);
      return nth.get(k)!;
    }));
    /** 式子里的“……的交易的金额之和”“……的数量”，说的也是这几堆。 */
    const totals = [...new Set(cons.flatMap((c) => [...c.e.c.keys()]))].flatMap((id) => {
      const t = this.terms.get(id);
      if (t?.t !== 'agg' || this.top(t.kind) !== top || (t.op !== 'number' && !(t.op === 'sum' && t.of?.t === 'attr' && same(t.of.x, ONE)))) return [];
      const f = t.kind === top ? t.f : and({ t: 'isa', x: ONE, kind: t.kind }, t.f);
      return [{ id, of: t.op === 'sum' ? t.of! : undefined, in: tell(f, (x) => {
        const k = key(x);
        if (!nth.has(k)) nth.set(k, atoms.push(x) - 1);
        return nth.get(k)!;
      }) }];
    });
    if (atoms.length > MAX_ATOMS) return [];
    /** 说的是不是某一个（除了他以外的）。 */
    const self = atoms.map((f) => (f.t === 'cmp' && f.op === '=' ? (same(f.a, ONE) ? f.b : same(f.b, ONE) ? f.a : undefined) : undefined));
    // 一堆是一个数：第 k 位是 1，就是第 k 个判断成立。会员都是顾客，小叶不是小丁，这样的堆是空的
    const odd = (r: number) => atoms.some((f, k) => atoms.some((g, l) => {
      const [x, y] = [(r >> k) & 1, (r >> l) & 1];
      if (f.t === 'isa' && g.t === 'isa') return y && (x ? !lex.overlap(f.kind, g.kind) : lex.isa(g.kind, f.kind));
      return k !== l && x && y && self[k]?.t === 'obj' && self[l]?.t === 'obj';
    }));
    // 总额既不低于 3 又不超过 2，这样的堆也是空的
    const nums = atoms.flatMap((f, k) => {
      const n = f.t === 'cmp' && (f.op === '<=' || f.op === '>=' || f.op === '=') ? this.lin(f.b) : null;
      return n && !n.c.size && f.t === 'cmp' ? [{ k, of: key(f.a), op: f.op, n: n.k }] : [];
    });
    const split = (r: number) => nums.some((x) => nums.some((y) => {
      if (x.of !== y.of || x.k === y.k) return false;
      // x 说下限，y 说上限；不成立的反过来说，那个数本身不算
      const [a, b] = [(r >> x.k) & 1, (r >> y.k) & 1];
      if (x.op === '=' && !a) return false;
      if (y.op === '=' && !b) return false;
      if ((x.op === '<=') === !!a && x.op !== '=') return false;
      if ((y.op === '>=') === !!b && y.op !== '=') return false;
      const c = x.n.cmp(y.n);
      return c > 0 || (c === 0 && (!a || !b));
    }));
    const piles = Array.from({ length: 1 << atoms.length }, (_, r) => r).filter((r) => !odd(r) && !split(r));

    /** 哪几堆加起来，至少或者至多多少。 */
    const sums: { in: Test; op: Cmp['op']; n: Lin }[] = [];
    counts.forEach((c, j) => {
      const n = this.lin(c.n);
      if (n) sums.push({ in: inside[j], op: c.op, n });
    });
    self.forEach((x, k) => { if (x) sums.push({ in: (r) => !!((r >> k) & 1), op: '<=', n: constant(Rat.of(1)) }); });

    const who = new Map<string, Term>();
    for (const { f, yes } of is.values()) {
      if (yes && f.t === 'pred') f.xs.forEach((x, i) => {
        const kind = this.kindOf(x, s);
        if (kind && lex.overlap(kind, top) && nth.has(key({ ...f, xs: f.xs.map((y, j) => (j === i ? ONE : y)) }))) who.set(key(x), x);
      });
    }
    /** 每一位：哪几个判断已经知道（mask），是对是错（yes）；没说到、可以当成情形来假设的是 open。 */
    const people = [...who.values()].map((x) => {
      const home = { x, mask: 0, yes: 0, open: [] as number[] };
      atoms.forEach((f, k) => {
        let v: boolean | undefined;
        if (f.t === 'isa') {
          const kind = this.kindOf(x, s)!;
          v = lex.isa(kind, f.kind) || (lex.overlap(kind, f.kind) ? undefined : false);
        } else if (self[k]) v = same(self[k], x) || (self[k].t === 'obj' && x.t === 'obj' ? false : undefined);
        else v = is.get(key(this.neat(put(f, ONE, x), s)))?.yes;
        if (v !== undefined) {
          home.mask |= 1 << k;
          home.yes |= +v << k;
        } else if (this.fixed(f, todo)) home.open.push(k);
      });
      return home;
    });

    /** 这几位都落在哪几堆里；assume：还当他们是什么样的。 */
    const solve = (assume: { i: number; k: number; v: number }[]): Form[][] => {
      const all = [...sums];
      const homes = new Map<string, { in: Test; n: number }>();
      people.forEach(({ mask, yes }, i) => {
        for (const a of assume) if (a.i === i) {
          mask |= 1 << a.k;
          yes |= a.v << a.k;
        }
        const id = `${mask} ${yes}`;
        homes.set(id, { in: (r) => (r & mask) === yes, n: (homes.get(id)?.n ?? 0) + 1 });
      });
      for (const x of homes.values()) all.push({ in: x.in, op: '>=', n: constant(Rat.of(x.n)) });
      // 哪一条都不比另一堆更帮得上忙的那一堆，不用算
      const row = (up: boolean) => piles.map((r) => all.reduce((bits, x, k) => (x.in(r) && (x.op === '=' || (x.op[0] === '>') === up) ? bits | (1 << k) : bits), 0));
      const [up, down] = [row(true), row(false)];
      const worse = (i: number, j: number) => (up[i] & ~up[j]) === 0 && (down[j] & ~down[i]) === 0;
      // 一个都不许有的那几堆，本来就是空的
      const empty = (r: number) => all.some((x) => x.op !== '>=' && x.op !== '>' && !x.n.c.size && x.n.k.sign <= 0 && x.in(r));
      const parts = totals.map((x) => piles.filter((r) => x.in(r) && !empty(r)));
      const keep = piles.filter((r, i) => parts.some((x) => x.includes(r)) || (up[i] && !piles.some((_, j) => j !== i && worse(i, j) && (!worse(j, i) || j < i))));
      const sum = (ok: Test) => keep.filter(ok).reduce<Lin>((e, r) => plus(e, unknown(`@${r}`)), constant(ZERO));
      // 小安的订单比小博的多：小博的有几个没说，可是个数总不会是负的
      const some = [...new Set([...cons, ...sums.map((x) => ({ e: x.n }))].flatMap((c) => [...c.e.c.keys()]))].filter((id) => { const t = this.terms.get(id); return t?.t === 'agg' && t.op === 'number'; }).map((id): Con => ({ e: unknown(id, Rat.of(-1)), op: '<=' }));
      const lines = [...cons, ...some, ...all.flatMap((x) => con(plus(sum(x.in), x.n, Rat.of(-1)), x.op)), ...keep.map((r): Con => ({ e: unknown(`@${r}`, Rat.of(-1)), op: '<=' }))];
      return this.open([...lines, ...totals.flatMap((x, i) => this.worth(x, parts[i], atoms))], todo);
    };
    const never = (fs: Form[][]) => fs.some((f) => !f.length);
    const apart = people.flatMap(({ x }, i) => people.slice(0, i).filter((y) => x.t !== 'obj' || y.x.t !== 'obj').map((y): Form => ({ t: 'cmp', op: '!=', a: y.x, b: x, auto: true })));
    const plainly = solve([]);
    if (never(plainly)) return [apart];
    const out = plainly.map((f) => [...f, ...apart]);
    const unsure = people.flatMap(({ open }, i) => open.map((k) => ({ i, k }))).slice(0, 6);
    const tried = new Set<string>();
    for (let bits = (1 << unsure.length) - 1; unsure.length && bits >= 0; bits--) {
      let assume = unsure.map((x, j) => ({ ...x, v: (bits >> j) & 1 }));
      if (!never(solve(assume))) continue;
      // 用不着的假设去掉
      for (const a of [...assume]) {
        const less = assume.filter((x) => x !== a);
        if (never(solve(less))) assume = less;
      }
      const id = JSON.stringify(assume);
      if (tried.has(id)) continue;
      tried.add(id);
      out.push([...apart, ...assume.map(({ i, k, v }) => (v ? put(atoms[k], ONE, people[i].x) : not(put(atoms[k], ONE, people[i].x))))]);
    }
    return out;
  }
  /** 合计是这几堆（空的不算）各自的合计加起来；一堆里每个都不低于 100，这一堆的合计就不低于 100 × 个数。 */
  private worth({ id, of }: { id: string; of?: Term }, piles: number[], atoms: Form[]): Con[] {
    const part = (r: number) => (of ? `${id} @${r}` : `@${r}`);
    const total = piles.reduce<Lin>((e, r) => plus(e, unknown(part(r)), Rat.of(-1)), unknown(id));
    const bounds = (of ? piles : []).flatMap((r) => atoms.flatMap((f, k): Con[] => {
      if (f.t !== 'cmp' || !same(f.a, of) || (f.op !== '<=' && f.op !== '>=' && f.op !== '=')) return [];
      const n = this.lin(f.b);
      const yes = ((r >> k) & 1) === 1;
      if (!n || n.c.size || (f.op === '=' && !yes)) return [];
      return con(plus(unknown(part(r)), unknown(`@${r}`, n.k), Rat.of(-1)), f.op === '=' ? '=' : (f.op === '<=') === yes ? '<=' : '>=');
    }));
    return [...con(total, '='), ...bounds];
  }
  /** 这个判断说的是给定的事，不是要去做的事，才能拿来当情形。 */
  private fixed(f: Form, todo: ReadonlySet<string>): boolean {
    if (f.t !== 'pred' && f.t !== 'has' && f.t !== 'cmp' && f.t !== 'isa') return false;
    return ![...within(f)].some((x) => (x.t === 'pred' && todo.has(x.p as Id)) || (x.t === 'attr' && [...todo].some((t) => t.startsWith('{') && (JSON.parse(t) as { f: Id }).f === x.f)));
  }
}

/** e 和 0 比，写成“不超过”的样子。 */
function con(e: Lin, op: Cmp['op']): Con[] {
  const back = scale(e, Rat.of(-1));
  switch (op) {
    case '<=': case '<': return [{ e, op }];
    case '>=': return [{ e: back, op: '<=' }];
    case '>': return [{ e: back, op: '<' }];
    case '=': return [{ e, op: '<=' }, { e: back, op: '<=' }];
    default: return [];
  }
}
const copy = (s: State): State => ({ ...s, kinds: new Map(s.kinds), same: new Map(s.same), vals: [...s.vals], nums: [...s.nums], apart: [...s.apart] });

/** “每个订单都必须延误”“任何订单都不得既延误又损坏”：说的是每一个，也就管着别的句子数到的那些。 */
function widened(law: Law): Entry[] {
  const { rule } = law;
  const f = (rule.head as Extract<Rule['head'], { t: 'need' }>).f;
  // 说的得是它自己怎么样（延误、总额多少），不是它和谁怎么样：“小叶必须批准每个贷款”是要去做的事
  const own = (x: Form, v: string): boolean => ['pred', 'has', 'isa', 'cmp'].includes(x.t === 'not' ? x.f.t : x.t) && ![...within(x)].some((y) => y.t === 'obj' || y.t === 'agg' || (y.t === 'var' && y.v !== v));
  return rule.vars.filter((x) => about(f, x.v) && ways(f).flat().every((y) => own(y, x.v))).map((x): Entry => {
    const [mine, rest] = [true, false].map((yes) => flat(rule.body).filter((y) => about(y, x.v) === yes));
    return { law, wide: true, rule: { ...rule, vars: rule.vars.filter((y) => y !== x), body: and(...rest), head: { t: 'need', f: { t: 'all', v: x.v, kind: x.kind, when: and(...mine), f } } } };
  });
}

/** 从小往大找：几句已经做不到，就不再往上添。report 说这一处核过了、报出去了没有。 */
export function tears(q: Search, needs: Law[], rules: Law[], report: (t: Tear) => boolean): void {
  const it = new Finder(q);
  const laws = [...needs, ...rules];
  const plain = (law: Law): Entry => ({ law, rule: law.rule });
  const all: Entry[] = [...laws.map(plain), ...needs.flatMap(widened)];
  const empty = (): State => ({ kinds: new Map(), same: new Map(), atoms: [], vals: [], nums: [], apart: [], used: [], known: [] });
  /** 每句说到了什么：一样也对不上的，不用去接。连条件里的也算，接上以后它们会变成“是哪一种”。 */
  const words = all.map((e) => {
    const s = empty();
    return new Set([...it.places(it.member(e, s), s, true).map((x) => x.key), ...[...within(e.rule.body)].flatMap((x) => (x.t === 'pred' ? [`${x.p}${x.done ? '✓' : ''}`] : []))]);
  });
  const seen = new Set<string>();
  let left = MAX_GROUPS;
  let level = needs.map((law, i) => {
    const s = empty();
    return { g: { ms: [it.member(plain(law), s)], s }, at: [i], words: words[i] };
  });
  for (let size = 2; size <= MAX_LAWS && level.length; size++) {
    const next: typeof level = [];
    for (const { g, at, words: mine } of level) for (let j = 0; j < all.length; j++) {
      // 每一堆都从编号最小的那条要求长起，免得同一堆凑好几遍
      if (at.includes(j) || (j < needs.length && j < at[0]) || ![...words[j]].some((k) => mine.has(k))) continue;
      for (const h of it.join(g, all[j])) {
        const id = it.id(h, laws);
        if (seen.has(id)) continue;
        seen.add(id);
        if (size > 2 && !left--) return;
        if (it.absurd(h) || it.stuck(h).some((more) => report(it.tear(h, more)))) continue;
        next.push({ g: h, at: [...at, j], words: new Set([...mine, ...words[j]]) });
      }
    }
    level = next;
  }
}

/**
 * 矛盾当场显现（4.46）：还没有事实，就找出规则之间会在什么情形下撞上。
 *
 * 1. 从每条“说不”的规则出发，倒着找能推出“是”的规则，一路展开到最基本的条件；
 * 2. 两边的条件合成一个符号化的情形：谁和谁是同一个，数要满足哪些不等式；
 * 3. 解出具体的数，造几样具体的东西，把这个情形放进引擎真跑一遍；
 * 4. 真的又是又不是，才报出来。
 *
 * 所以报出来的一定是真的（不会误报）；没报不等于证明了没有（展开的层数、计数的个数有上限）。
 */
import type { Program } from '../lang/compile.ts';
import { and, not } from '../lang/elaborate.ts';
import type { Lexicon } from '../lang/lexicon.ts';
import { DAY } from '../lang/lexicon.ts';
import { Rat, ZERO } from '../lang/rational.ts';
import type { Form, Head, Id, Lang, NP, Rule, Term, Type, Var } from '../lang/types.ts';
import { lawsOf } from './judge.ts';
import { constant, plus, scale, solve, unknown, type Con, type Lin } from './linear.ts';
import { Teller } from './why.ts';
import { World, type Env, type Law, type Thing, type Told, type V } from './world.ts';

/** 撞上了：说“是”的是哪一句，怎么说这件事；without：两边的条件里说“不”的那些，情形里也要讲。 */
interface Hit {
  yes?: number;
  text: (t: Teller) => string;
  without?: { f: Form; env: Env }[];
  /** 还靠了哪几句。 */
  also?: number[];
}
/** 一条规则的条件里，说“不……”的那几个。 */
const withouts = (law: Law | undefined, env: Env): { f: Form; env: Env }[] =>
  (law ? (law.rule.body.t === 'and' ? law.rule.body.fs : [law.rule.body]) : []).filter((f) => f.t === 'not' && (f.f.t === 'pred' || f.f.t === 'has')).map((f) => ({ f, env }));

export interface Conflict {
  /** clash：又是又不是。broken：规则推出的事打破了要求。torn：两条要求没法同时做到。never：这条规则永远用不上。 */
  kind: 'clash' | 'broken' | 'torn' | 'never';
  /** 牵涉到的句子，最后一句是说“不”的那句。 */
  items: number[];
  /** 什么情形下。 */
  scene: string;
  /** 会怎么样。 */
  text: string;
  /** 情形里的事实，一条一句。 */
  facts: string[];
  /** 直接相撞的两句：说“是”的，说“不”的。 */
  sides?: [yes: number, no: number];
  /** 自己和自己撞上时，怎么写才不会。 */
  advice?: string;
  /** 造出来的那个情形，了结之后拿它再核一遍。 */
  made?: { things: Thing[]; told: Told[] };
}

interface State {
  kinds: Map<string, Id>;
  same: Map<string, Term>;
  atoms: { p: Id; xs: Term[]; done?: boolean }[];
  /** 属性的值：东西、文本。 */
  vals: { f: Id; x: Term; v: Term }[];
  /** 数和日期的约束。 */
  nums: { op: '=' | '!=' | '<' | '<=' | '>' | '>='; a: Term; b: Term }[];
  apart: [Term, Term][];
  used: number[];
  /** 已经安排好会成立的关系，再要求一次就不用重来。 */
  known: { p: Id; xs: Term[]; done?: boolean }[];
}

/** 目标可以指定由哪条规则推出（via），或者要求别的规则都推不出（bar）；used：到这里为止，总得用过一条规则。 */
type Goal = Form | (Extract<Form, { t: 'pred' }> & { via: Law }) | { t: 'bar'; g: Extract<Form, { t: 'pred' }>; but: Law } | { t: 'used' };

const MAX_STEPS = 1500;
const MAX_RULES = 6;
const MAX_COUNT = 5;

const clone = (s: State): State => ({
  kinds: new Map(s.kinds), same: new Map(s.same), atoms: [...s.atoms], vals: [...s.vals], nums: [...s.nums], apart: [...s.apart], used: [...s.used], known: [...s.known],
});
const isFact = (l: Law) => !l.rule.vars.length && l.rule.body.t === 'true';

/** 换掉式子里的变量名。 */
function rename<T>(x: T, f: (v: string) => string): T {
  return JSON.parse(JSON.stringify(x), (k, v) => (k === 'v' && typeof v === 'string' && /^x\d+$/.test(v) ? f(v) : v)) as T;
}

class Search {
  readonly lex: Lexicon;
  readonly laws: Law[];
  /** 除了规则，也允许直接当成事实给出来。 */
  readonly given: (id: Id) => boolean;
  /** 哪些属性可能是负的，造情形时才用得着负数；null 是都可能。 */
  readonly below: ReadonlySet<Id> | null;
  steps = 0;
  /** 有没有因为上限而放弃过哪条路。 */
  gaveUp = false;
  private n = 0;

  constructor(lex: Lexicon, laws: Law[], given: (id: Id) => boolean, below: ReadonlySet<Id> | null = null) {
    this.lex = lex;
    this.laws = laws;
    this.given = given;
    this.below = below;
  }

  /** 一条规则的一个新副本：变量各起各的名字。 */
  fresh(rule: Rule, kinds: Map<string, Id>): Rule {
    const k = ++this.n;
    const r = rename(rule, (v) => `${v}.${k}`);
    for (const x of r.vars) kinds.set(x.v, x.kind);
    return r;
  }

  root(t: Term, s: State): Term {
    while (t.t === 'var' && s.same.has(t.v)) t = s.same.get(t.v)!;
    return t;
  }

  /** 让两个词指同一样东西；做不到返回 false。 */
  unify(a: Term, b: Term, s: State): boolean {
    a = this.root(a, s);
    b = this.root(b, s);
    if (JSON.stringify(a) === JSON.stringify(b)) return true;
    if (a.t === 'var' && b.t === 'var') {
      const [ka, kb] = [s.kinds.get(a.v)!, s.kinds.get(b.v)!];
      if (!this.lex.overlap(ka, kb)) return false;
      s.same.set(a.v, b);
      s.kinds.set(b.v, this.lex.isa(ka, kb) ? ka : kb);
    } else if (a.t === 'var') {
      if (b.t === 'obj') {
        if (!this.lex.isa(this.lex.names.get(b.id)!.kind, s.kinds.get(a.v)!)) return false;
      } else if (b.t !== 'val' || s.kinds.get(a.v) !== '#text') return false;
      s.same.set(a.v, b);
    } else if (b.t === 'var') return this.unify(b, a, s);
    else return false;
    return s.apart.every(([x, y]) => JSON.stringify(this.root(x, s)) !== JSON.stringify(this.root(y, s)));
  }

  /** 把目标一个个化掉；全部化完就交给 done，done 说行就停。 */
  go(goals: Goal[], s: State, done: (s: State) => boolean): boolean {
    if (++this.steps > MAX_STEPS) {
      this.gaveUp = true;
      return false;
    }
    if (!goals.length) return done(s);
    const [g, ...rest] = goals;
    switch (g.t) {
      case 'bar': return this.deny(this.by(g.g.p, !!g.g.done).filter((l) => l !== g.but), g.g, rest, s, done);
      case 'used': return s.used.length > 0 && this.go(rest, s, done);
      case 'true': return this.go(rest, s, done);
      case 'and': return this.go([...g.fs, ...rest], s, done);
      case 'or': return g.fs.some((x) => this.go([x, ...rest], clone(s), done));
      // 全称的，和对基本事实的否定，留到引擎里去对：没说就是没有
      case 'all': return this.go(rest, s, done);
      case 'not': return g.f.t === 'pred' ? this.deny(this.by(g.f.p, !!g.f.done), g.f, rest, s, done) : this.go(rest, s, done);
      case 'isa': {
        const x = this.root(g.x, s);
        if (x.t === 'obj') return this.lex.isa(this.lex.names.get(x.id)!.kind, g.kind) && this.go(rest, s, done);
        if (x.t !== 'var') return this.go(rest, s, done);
        const k = s.kinds.get(x.v)!;
        if (!this.lex.overlap(k, g.kind)) return false;
        const t = clone(s);
        t.kinds.set(x.v, this.lex.isa(k, g.kind) ? k : g.kind);
        return this.go(rest, t, done);
      }
      case 'num': {
        if (g.op === '<=') return this.go(rest, s, done);
        const n = Number(g.n);
        if (n > MAX_COUNT) {
          this.gaveUp = true;
          return false;
        }
        const t = clone(s);
        const more: Form[] = [];
        const ys = Array.from({ length: n }, () => {
          const y = `${g.v}.${++this.n}`;
          t.kinds.set(y, g.kind);
          more.push(...[g.when, g.f].map((f) => rename(f, (v) => (v === g.v ? y : v))).map((f) => swap(f, g.v, y)));
          return y;
        });
        ys.forEach((a, i) => ys.slice(0, i).forEach((b) => t.apart.push([{ t: 'var', v: a }, { t: 'var', v: b }])));
        return this.go([...more, ...rest], t, done);
      }
      case 'pred': return this.each(g.xs, s, (xs, t, extra) => {
        const key = (ys: Term[], u: State) => JSON.stringify(ys.map((y) => this.root(y, u)));
        if (t.known.some((k) => k.p === g.p && !!k.done === !!g.done && key(k.xs, t) === key(xs, t))) return this.go([...extra, ...rest], t, done);
        t = clone(t);
        xs = xs.map((x) => (x.t === 'attr' ? this.valueOf(x, t) : x));
        t.known.push({ p: g.p, xs, ...(g.done && { done: true }) });
        const heads = 'via' in g ? [g.via] : this.by(g.p, !!g.done);
        for (const law of heads) {
          const u = clone(t);
          const r = this.use(law, u);
          if (!r) continue;
          const h = r.head as Extract<Head, { t: 'pred' }>;
          if (this.meet(h.xs, xs, u, extra2 => this.go([...extra2, r.body, ...extra, ...rest], u, done))) return true;
        }
        if ('via' in g || (heads.length && !this.given(g.p))) return false;
        const u = clone(t);
        u.atoms.push({ p: g.p, xs, ...(g.done && { done: true }) });
        // 直接给出来的事实，不能是文字明说了“不”的
        return this.deny(this.laws.filter(({ rule: { head } }) => head.t === 'pred' && head.neg && head.p === g.p && !!head.done === !!g.done), { t: 'pred', p: g.p, xs, ...(g.done && { done: true }) }, [...extra, ...rest], u, done);
      });
      case 'has': return this.each([{ t: 'attr', f: g.f, x: g.x }], s, ([v], t, extra) => {
        const u = clone(t);
        if (v.t === 'attr') this.valueOf(v, u);
        return this.go([...extra, ...rest], u, done);
      });
      case 'cmp': {
        if (g.auto) {
          const [a, b] = [this.root(g.a, s), this.root(g.b, s)];
          if (JSON.stringify(a) === JSON.stringify(b)) return false;
          const t = clone(s);
          t.apart.push([a, b]);
          return this.go(rest, t, done);
        }
        const count = counting(g);
        if (count) return this.go([count, ...rest], s, done);
        return this.each([g.a, g.b], s, ([a, b], t, extra) => {
          const u = clone(t);
          if (this.isNumber(a, u) || this.isNumber(b, u)) {
            u.nums.push({ op: g.op, a: this.flat(a, u), b: this.flat(b, u) });
            return this.go([...extra, ...rest], u, done);
          }
          const [x, y] = [a, b].map((z) => (z.t === 'attr' ? this.valueOf(z, u) : z));
          if (g.op === '=') return this.unify(x, y, u) && this.go([...extra, ...rest], u, done);
          if (JSON.stringify(this.root(x, u)) === JSON.stringify(this.root(y, u))) return false;
          u.apart.push([x, y]);
          return this.go([...extra, ...rest], u, done);
        });
      }
    }
  }

  /**
   * 要让“不是 g”成立，会推出 g 的每条规则都得落空。
   * 先赌它们自己就不成立（缺条件）；引擎不认，再逐条想办法：让它的某个比较反过来，让它的某个“不”变成“是”。
   */
  private deny(laws: Law[], g: Extract<Form, { t: 'pred' }>, rest: Goal[], s: State, done: (s: State) => boolean): boolean {
    if (!laws.length) return this.go(rest, s, done);
    const [law, ...others] = laws;
    if (this.deny(others, g, rest, s, done)) return true;
    const u = clone(s);
    const r = this.fresh(law.rule, u.kinds);
    const h = r.head as Extract<Head, { t: 'pred' }>;
    let extra: Form[] = [];
    if (!this.meet(h.xs, g.xs, u, (e) => ((extra = e), true)) || extra.length) return false;
    const body = r.body.t === 'and' ? r.body.fs : [r.body];
    return body.some((x) => {
      const way = x.t === 'cmp' && !x.auto ? not(x) : x.t === 'not' && x.f.t === 'pred' ? x.f : x.t === 'pred' && this.by(x.p, !!x.done).length ? not(x) : null;
      return !!way && this.deny(others, g, [way, ...rest], clone(u), done);
    });
  }

  private by(id: Id, done = false): Law[] {
    return this.laws.filter(({ rule: { head } }) => (head.t === 'pred' ? !head.neg && head.p === id && !!head.done === done : head.t === 'attr' && !head.neg && head.f === id && !done));
  }
  private use(law: Law, s: State): Rule | null {
    const i = this.laws.indexOf(law);
    if (s.used.length >= MAX_RULES || s.used.filter((x) => x === i).length > 1) {
      this.gaveUp = true;
      return null;
    }
    s.used.push(i);
    return this.fresh(law.rule, s.kinds);
  }
  /** 结论的各个位置和目标的各个位置对上；里面有属性的，变成“等于”的新目标。 */
  private meet(hs: Term[], xs: Term[], s: State, then: (extra: Form[]) => boolean): boolean {
    const extra: Form[] = [];
    for (let i = 0; i < hs.length; i++) {
      const [h, x] = [this.root(hs[i], s), this.root(xs[i], s)];
      if (h.t === 'attr' || x.t === 'attr' || h.t === 'calc' || x.t === 'calc') extra.push({ t: 'cmp', op: '=', a: h, b: x });
      else if (!this.unify(h, x, s)) return false;
    }
    return then(extra);
  }

  /** 词里若有由规则规定的属性，就换成规则给的值（每条规则一条路）。 */
  private each(ts: Term[], s: State, then: (ts: Term[], s: State, extra: Form[]) => boolean): boolean {
    const spot = ts.map((t) => ruled(t, (f) => this.by(f).length > 0)).find(Boolean);
    if (!spot) return then(ts, s, []);
    for (const law of this.by(spot.f)) {
      const u = clone(s);
      const r = this.use(law, u);
      if (!r) continue;
      const h = r.head as Extract<Head, { t: 'attr' }>;
      if (this.meet([h.x], [spot.x], u, (extra) => this.each(ts.map((t) => put(t, spot, h.val!)), u, (vs, v, more) => then(vs, v, [r.body, ...extra, ...more])))) return true;
    }
    if (!this.given(spot.f)) return false;
    return then(ts, s, []);
  }

  /** “该贷款的申请人的月收入”：先把“该贷款的申请人”定成一个人。 */
  private flat(t: Term, s: State): Term {
    if (t.t === 'attr') return t.x.t === 'attr' ? { ...t, x: this.valueOf(t.x, s) } : t;
    return t.t === 'calc' ? { ...t, a: this.flat(t.a, s), b: this.flat(t.b, s) } : t;
  }

  /** 属性此刻的值；还没有就给它一个新变量。 */
  valueOf(t: Extract<Term, { t: 'attr' }>, s: State): Term {
    const x = t.x.t === 'attr' ? this.valueOf(t.x, s) : this.root(t.x, s);
    const old = s.vals.find((y) => y.f === t.f && JSON.stringify(this.root(y.x, s)) === JSON.stringify(x));
    if (old) return this.root(old.v, s);
    const type = this.lex.attrs.get(t.f)!.type;
    const v = `x0.${++this.n}`;
    if (type.k === 'num' || type.k === 'date') {
      s.nums.push({ op: '=', a: { t: 'attr', f: t.f, x }, b: { t: 'attr', f: t.f, x } });
      return { t: 'attr', f: t.f, x };
    }
    s.kinds.set(v, type.k === 'obj' ? type.kind : '#text');
    s.vals.push({ f: t.f, x, v: { t: 'var', v } });
    return { t: 'var', v };
  }

  type(t: Term, s: State): Type | undefined {
    switch (t.t) {
      case 'val': return this.lex.litType(t.v);
      case 'const': return this.lex.consts.get(t.id)!.type;
      case 'attr': return this.lex.attrs.get(t.f)!.type;
      case 'agg': return t.op === 'number' ? { k: 'num', dim: null } : this.type(t.of!, s);
      case 'calc': return this.type(t.a, s)?.k === 'date' && this.type(t.b, s)?.k === 'date' ? { k: 'num', dim: DAY } : this.type(t.a, s);
      default: return undefined;
    }
  }
  private isNumber(t: Term, s: State): boolean {
    const k = this.type(t, s)?.k;
    return k === 'num' || k === 'date';
  }
}

/** 把被量词管住的变量换成新造的那一个。 */
function swap(f: Form, from: string, to: string): Form {
  return JSON.parse(JSON.stringify(f), (k, v) => (k === 'v' && v === from ? to : v)) as Form;
}
/** “……的数量不低于 3”就是“至少 3 个”。 */
function counting(g: Extract<Form, { t: 'cmp' }>): Form | null {
  const [a, b, op] = g.a.t === 'agg' ? [g.a, g.b, g.op] : g.b.t === 'agg' ? [g.b, g.a, ({ '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '!=': '!=' } as const)[g.op]] : [];
  if (!a || a.t !== 'agg' || a.op !== 'number' || !b || b.t !== 'val' || b.v.t !== 'num' || !/^\d+$/.test(b.v.n)) return null;
  const f: Form = { t: 'num', v: a.v, kind: a.kind, when: { t: 'true' }, f: a.f, op: op!, n: b.v.n };
  if (op === '>') return { ...f, op: '>=', n: String(Number(b.v.n) + 1) };
  if (op === '<') return { ...f, op: '<=', n: String(Number(b.v.n) - 1) };
  return op === '!=' ? { t: 'true' } : f;
}
/** 词里第一个由规则规定的属性。 */
function ruled(t: Term, is: (f: Id) => boolean): Extract<Term, { t: 'attr' }> | undefined {
  if (t.t === 'attr') return ruled(t.x, is) ?? (is(t.f) ? t : undefined);
  return t.t === 'calc' ? ruled(t.a, is) ?? ruled(t.b, is) : undefined;
}
function put(t: Term, spot: Term, v: Term): Term {
  if (JSON.stringify(t) === JSON.stringify(spot)) return v;
  if (t.t === 'attr') return { ...t, x: put(t.x, spot, v) };
  return t.t === 'calc' ? { ...t, a: put(t.a, spot, v), b: put(t.b, spot, v) } : t;
}

interface Made {
  things: Thing[];
  told: Told[];
  /** 式子里的变量各是哪一样东西。 */
  env: Env;
}
/** 2026-01-01。造日期时先从这里往后找，1970 年的例子看着像出了错。 */
const LATELY = Rat.of(Math.round(Date.parse('2026-01-01') / 864e5));

/** 符号化的情形 → 具体的东西和事实。造不出来返回 null。 */
function build(q: Search, s: State): Made | null {
  const { lex } = q;
  // 同一样东西的同一个属性只有一个值：合并，直到不再变化
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < s.vals.length; i++) for (let j = 0; j < i; j++) {
      const [a, b] = [s.vals[i], s.vals[j]];
      if (a.f !== b.f || JSON.stringify(q.root(a.x, s)) !== JSON.stringify(q.root(b.x, s))) continue;
      if (JSON.stringify(q.root(a.v, s)) === JSON.stringify(q.root(b.v, s))) continue;
      if (!q.unify(a.v, b.v, s)) return null;
      again = true;
    }
  }
  const roots = [...new Set([...s.kinds.keys()].map((v) => q.root({ t: 'var', v }, s)).flatMap((t) => (t.t === 'var' ? [t.v] : [])))];
  const name = new Map<string, V>();
  const things: Thing[] = named(q);
  let texts = 0;
  const pick = (i: number): boolean => {
    if (i === roots.length) return true;
    const v = roots[i];
    const kind = s.kinds.get(v)!;
    const clash = (x: V) => s.apart.some(([a, b]) => {
      const [ra, rb] = [q.root(a, s), q.root(b, s)];
      const val = (t: Term) => (t.t === 'var' ? (t.v === v ? x : name.get(t.v)) : t.t === 'obj' ? t.id : t.t === 'val' && t.v.t === 'text' ? `=${t.v.s}` : undefined);
      return (ra.t === 'var' && ra.v === v) !== (rb.t === 'var' && rb.v === v) && val(ra) === val(rb);
    });
    const listed = lex.kinds.get(kind)?.values;
    const options = kind === '#text' ? [`=${'ABCDEFGH'[texts++ % 8]}${texts}`] : listed ?? [`?${i}`];
    for (const x of options) {
      if (clash(x)) continue;
      name.set(v, x);
      if (pick(i + 1)) return true;
      name.delete(v);
    }
    return false;
  };
  if (!pick(0)) return null;
  for (const v of roots) {
    const x = name.get(v)!;
    if (x.startsWith('?')) things.push({ v: x, kind: s.kinds.get(v)! });
  }
  const valOf = (t: Term): V | undefined => {
    const r = q.root(t, s);
    return r.t === 'var' ? name.get(r.v) : r.t === 'obj' ? r.id : r.t === 'you' ? 'you' : r.t === 'val' && r.v.t === 'text' ? `=${r.v.s}` : undefined;
  };

  // 数
  const unknowns = new Map<string, { f: Id; x: V }>();
  const unitOf = (f: Id) => Rat.of(lex.attrs.get(f)!.unit ? lex.units.get(lex.attrs.get(f)!.unit!)!.factor : 1);
  const lin = (t: Term): Lin | null => {
    switch (t.t) {
      case 'val': return t.v.t === 'num' ? constant(lex.base(t.v)) : t.v.t === 'date' ? constant(Rat.of(Math.round(Date.parse(t.v.d) / 864e5))) : null;
      case 'const': return lin({ t: 'val', v: lex.consts.get(t.id)!.v });
      case 'attr': {
        const x = t.x.t === 'attr' ? valOf(q.valueOf(t.x, s)) : valOf(t.x);
        if (x === undefined) return null;
        const key = `${t.f} ${x}`;
        unknowns.set(key, { f: t.f, x });
        return unknown(key, unitOf(t.f));
      }
      case 'calc': {
        const [a, b] = [lin(t.a), lin(t.b)];
        if (!a || !b) return null;
        if (t.op === '+' || t.op === '-') return plus(a, b, Rat.of(t.op === '+' ? 1 : -1));
        if (t.op === '*') return !b.c.size ? scale(a, b.k) : !a.c.size ? scale(b, a.k) : null;
        return !b.c.size && b.k.sign ? scale(a, Rat.of(1).div(b.k)) : null;
      }
      default: return null;
    }
  };
  const cons: Con[][] = [[]];
  for (const { op, a, b } of s.nums) {
    const [x, y] = [lin(a), lin(b)];
    if (!x || !y) return null;
    const less = (o: '<' | '<=' | '='): Con => ({ e: plus(x, y, Rat.of(-1)), op: o });
    const more = (o: '<' | '<='): Con => ({ e: plus(y, x, Rat.of(-1)), op: o });
    const ways = op === '!=' ? [less('<'), more('<')] : [op === '<' || op === '<=' || op === '=' ? less(op) : more(op === '>' ? '<' : '<=')];
    const old = cons.splice(0);
    for (const c of old) for (const w of ways) cons.push([...c, w]);
    if (cons.length > 16) cons.length = 16;
  }
  const keys = [...unknowns.keys()];
  const dates = new Set(keys.filter((k) => lex.attrs.get(unknowns.get(k)!.f)!.type.k === 'date'));
  // 日常的数不会是负的，除非文字里自己说到了负的；日期先找近两年的
  const least = (k: string, min: Rat): Con => ({ e: plus(constant(min), unknown(k), Rat.of(-1)), op: '<=' });
  const { below } = q;
  const plainly = below ? keys.filter((k) => !dates.has(k) && !below.has(unknowns.get(k)!.f)).map((k) => least(k, ZERO)) : [];
  const floors = [[...plainly, ...[...dates].map((k) => least(k, LATELY))], plainly];
  let got: Map<string, Rat> | null = null;
  for (const base of floors) for (const c of cons) got ??= solve([...c, ...base], keys, dates);
  if (!got) return null;

  const told: Told[] = [];
  for (const { p, xs, done } of s.atoms) {
    const vs = xs.map((x) => valOf(x));
    if (vs.some((v) => v === undefined)) return null;
    told.push({ p, xs: vs as V[], ...(done && { done }) });
  }
  for (const { f, x, v } of s.vals) {
    const [a, b] = [valOf(x), valOf(v)];
    if (a === undefined || b === undefined) return null;
    if (!told.some((t) => 'f' in t && t.f === f && t.x === a)) told.push({ f, x: a, val: b });
  }
  for (const [key, { f, x }] of unknowns) {
    const n = got.get(key)!.mul(unitOf(f));
    if (lex.attrs.get(f)!.type.k === 'date') {
      if (!n.isInt) return null;
      told.push({ f, x, val: `@${n}` });
    } else told.push({ f, x, val: `#${n}` });
  }
  const seen = new Set<string>();
  const env: Env = new Map();
  for (const v of s.kinds.keys()) { const x = valOf({ t: 'var', v }); if (x !== undefined) env.set(v, x); }
  return { things, told: told.filter((t) => !seen.has(JSON.stringify(t)) && seen.add(JSON.stringify(t))), env };
}

/** 规则里点了名的东西，也要放进情形里。 */
function named(q: Search): Thing[] {
  const said = new Set([...JSON.stringify(q.laws).matchAll(/"id":("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as Id));
  return [...q.lex.names.values()].filter((n) => q.lex.kinds.get(n.kind)?.values || said.has(n.id)).map((n) => ({ v: n.id, kind: n.kind }));
}

/** 找出这篇文字里规则之间的冲突。 */
/** 规则和要求。文字里给出的事实不算：情形是另外造的，不能混进真有的人和事。 */
export const rulesOf = (p: Program): Law[] => lawsOf(p).filter((l) => !isFact(l) || l.rule.head.t === 'need');

export function conflicts(p: Program, tongue?: Lang): Conflict[] {
  const all = lawsOf(p);
  const laws = rulesOf(p);
  const stated = new Set(all.filter(isFact).flatMap(({ rule: { head } }) => (head.t === 'pred' && !head.neg ? [head.p] : head.t === 'attr' && !head.neg ? [head.f] : [])));
  const out: Conflict[] = [];
  const seen = new Set<string>();
  /** 这条规则的条件自己能不能同时成立。拿不准的算能。 */
  const possible = (law: Law, floor: ReadonlySet<Id> | null): boolean => {
    const q = new Search(p.lex, [], () => true, floor);
    const kinds = new Map<string, Id>();
    const r = q.fresh(law.rule, kinds);
    let yes = false;
    let unsure = false;
    q.go([r.body], { kinds, same: new Map(), atoms: [], vals: [], nums: [], apart: [], used: [], known: [] }, (s) => {
      const b = build(q, clone(s));
      if (!b) return false;
      // “住在某隔离间的，除非住在某房间”：说“没有”的那几个条件，得放进引擎里核过才算。“每个都……”缺了事实就不成立，不下结论
      yes = new World(p.lex, [], b.things, b.told).holds(r.body, b.env);
      unsure ||= !yes && /"t":"all"/.test(JSON.stringify(r.body));
      return yes;
    });
    return yes || unsure || q.gaveUp || feasible(q, r.body, kinds);
  };
  // 哪些属性会是负的：文字里写过负数的，或者不取负数条件就不成立的（“变动低于 0”）
  const below = new Set<Id>();
  const attrsOf = (law: Law) => [...JSON.stringify(law.rule).matchAll(/"t":"attr","f":("[^"]+")/g)].map((m) => JSON.parse(m[1]) as Id);
  for (const law of all) if (/"n":"-/.test(JSON.stringify(law.rule))) attrsOf(law).forEach((f) => below.add(f));
  for (const law of laws) if (!possible(law, below) && possible(law, null)) attrsOf(law).forEach((f) => below.add(f));
  /** 已经报过的，或者只是在它上面多绕了几条规则的，不再报。是另外两句撞上，就是另一处。 */
  const covered = (items: number[], pair?: number[]) => out.some((c) => c.items.every((i) => items.includes(i)) && (!pair || !c.sides || [...c.sides].sort().join() === [...pair].sort().join()));

  /** pair：撞上的会是哪两句，事先就知道的话。 */
  const attempt = (kind: 'clash' | 'broken' | 'torn', no: Law, goals: (kinds: Map<string, Id>, q: Search) => Goal[], hits: (w: World, env: Env) => Hit | null, from: Law[] = [], pair?: number[]) => {
    const q = new Search(p.lex, laws, (id) => stated.has(id), below);
    const kinds = new Map<string, Id>();
    const start: State = { kinds, same: new Map(), atoms: [], vals: [], nums: [], apart: [], used: from.map((l) => laws.indexOf(l)), known: [] };
    const want = goals(kinds, q);
    q.go(want, start, (s) => {
      const items = [...new Set([...s.used.map((i) => laws[i].item), no.item])];
      // 已经报过的，或者只是在它上面多绕了几条规则的，不再报
      if (!s.used.length || covered(items, pair)) return false;
      const run = (state: State) => {
        const b = build(q, clone(state));
        if (!b) return null;
        const w = new World(p.lex, laws, b.things, b.told);
        if (absurd(w, [no, ...from])) return null;
        const hit = hits(w, b.env);
        return hit && { b, w, hit };
      };
      let best = run(s);
      if (!best) return false;
      // 情形越小越好懂：能是同一样东西的，就合成一样，只要还撞得上
      for (let again = true; again; ) {
        again = false;
        const roots = [...new Set([...s.kinds.keys()].map((v) => q.root({ t: 'var', v }, s)).flatMap((t) => (t.t === 'var' && s.kinds.get(t.v) !== '#text' ? [t.v] : [])))];
        for (let i = 0; i < roots.length && !again; i++) for (let j = 0; j < i && !again; j++) {
          // 担保人和申请人各有各的角色，合成一个人反而难懂
          const role = (v: string) => s.vals.find((x) => JSON.stringify(q.root(x.v, s)).includes(`"${v}"`))?.f;
          if (role(roots[i]) && role(roots[j]) && role(roots[i]) !== role(roots[j])) continue;
          const one = clone(s);
          if (!q.unify({ t: 'var', v: roots[i] }, { t: 'var', v: roots[j] }, one)) continue;
          const got = run(one);
          if (got) [best, s, again] = [got, one, true];
        }
      }
      const { b, w, hit } = best;
      // 推出来的每一步，条件里要是有“不……”，也要讲
      const steps = [...w.facts.tuples, ...w.facts.slots].filter((x) => x.why.law && items.includes(x.why.law.item)).flatMap((x) => withouts(x.why.law, x.why.env));
      out.push({ kind, ...(hit.yes !== undefined && { sides: [hit.yes, no.item] as [number, number] }), items: [...new Set([...items, ...(hit.also ?? [])])].filter((i) => i !== no.item).concat(no.item), made: { things: b.things, told: b.told }, ...(hit.yes === no.item && alone(p, no, tongue ?? p.ui ?? p.items[no.item].lang)), ...describe(p, w, b, tongue ?? p.ui ?? p.items[no.item].lang, { ...hit, without: [...(hit.without ?? []), ...steps] }) });
      return false;
    });
  };

  /**
   * 某关系被规则推出来，可是有话说不行。对每条推得出它的规则各找一个情形，
   * 先要求别的规则都推不出，这样情形就只怪得着这一条；实在分不开，再放宽。
   */
  const against = (kind: 'clash' | 'broken', law: Law, target: (h: Head) => Extract<Form, { t: 'pred' }> | null, find: (w: World) => { yes?: Law; xs: V[]; text: (t: Teller) => string; without: Hit['without'] } | null) => {
    const p0 = target(law.rule.head)?.p;
    const done = !!target(law.rule.head)?.done;
    const makers = laws.filter(({ rule: { head: h } }) => h.t === 'pred' && !h.neg && h.p === p0 && !!h.done === done);
    for (const strict of [true, false]) for (const via of makers) {
      attempt(kind, law, (kinds, q) => {
        const r = q.fresh(law.rule, kinds);
        const g = target(r.head)!;
        return [{ ...g, via }, r.body, ...(strict ? [{ t: 'bar' as const, g, but: via }] : [])];
      }, (w) => {
        const hit = find(w);
        // 放宽之后也得是这条规则自己推得出来的，不能把别人的账算到它头上
        return hit && (hit.yes === via || (!strict && fires(w, via, hit.xs))) ? { yes: via.item, text: hit.text, without: hit.without } : null;
      }, [], [via.item, law.item]);
    }
  };

  for (const law of laws) {
    const { head } = law.rule;
    if (head.t === 'need') {
      const no = p.items[law.item].no;
      const text = (b: World['broken'][number]) => (t: Teller) => `${t.state(head.f, b.env)}${t.lang === 'en' ? `, against sentence ${no}.` : `，违反第 ${no} 句。`}`;
      if (head.f.t === 'not' && head.f.f.t === 'pred') {
        const g = head.f.f;
        against('broken', law, (h) => (h.t === 'need' && h.f.t === 'not' && h.f.f.t === 'pred' ? h.f.f : null), (w) => {
          const b = w.broken.find((x) => x.law === law);
          const xs = b && w.values(g.xs, b.env);
          const yes = b && xs ? w.tuple(g.p, xs, g.done)?.why : undefined;
          return b && xs ? { yes: yes?.law, xs, text: text(b), without: [...withouts(yes?.law, yes?.env ?? new Map()), ...withouts(law, b.env)] } : null;
        });
        continue;
      }
      attempt('broken', law, (kinds, q) => {
        const r = q.fresh(law.rule, kinds);
        const bad = not((r.head as Extract<Head, { t: 'need' }>).f);
        // “必须有优惠码”没做到，是给的事实不全，不是规则打架；只看规则推出了不许有的事。
        // 规则只推出了“这条要求管得着”（逾期的贷款），做没做到还看数据，也不是打架
        return hasAbsence(bad) ? [{ t: 'or', fs: [] }] : [bad, { t: 'used' }, r.body];
      }, (w) => {
        const b = w.broken.find((x) => x.law === law);
        return b ? { text: text(b), without: withouts(law, b.env) } : null;
      });
      continue;
    }
    if (head.neg && head.t === 'pred') {
      against('clash', law, (h) => (h.t === 'pred' ? { t: 'pred', p: h.p, xs: h.xs, ...(h.done && { done: true }) } : null), (w) => {
        const c = w.clashes.find((x) => x.no.law === law && x.yes.why.law);
        return c && 'xs' in c.yes ? { yes: c.yes.why.law, xs: c.yes.xs, text: (t) => both(t, c), without: [...withouts(c.yes.why.law, c.yes.why.env), ...withouts(law, c.no.env)] } : null;
      });
      continue;
    }
    if (head.neg) {
      attempt('clash', law, (kinds, q) => {
        const h = q.fresh(law.rule, kinds);
        const a = h.head as Extract<Head, { t: 'attr' }>;
        return [a.val ? { t: 'cmp', op: '=', a: { t: 'attr', f: a.f, x: a.x }, b: a.val } : { t: 'has', f: a.f, x: a.x }, h.body];
      }, (w) => {
        const c = w.clashes.find((x) => x.no.law === law && x.yes.why.law);
        return c ? { yes: c.yes.why.law!.item, text: (t) => both(t, c), without: [...withouts(c.yes.why.law, c.yes.why.env), ...withouts(law, c.no.env)] } : null;
      });
      continue;
    }
    if (head.t !== 'attr') continue;
    // 同一个属性，两条规则给出不同的值（也可能是同一条规则的两种用法）
    for (const other of laws.slice(0, laws.indexOf(law) + 1)) {
      const h2 = other.rule.head;
      if (h2.t !== 'attr' || h2.neg || h2.f !== head.f) continue;
      attempt('clash', law, (kinds, q) => {
        const [r1, r2] = [q.fresh(other.rule, kinds), q.fresh(law.rule, kinds)];
        const [a, b] = [r1.head, r2.head] as Extract<Head, { t: 'attr' }>[];
        return [{ t: 'cmp', op: '=', a: a.x, b: b.x }, r1.body, r2.body, { t: 'cmp', op: '!=', a: a.val!, b: b.val! }];
      }, (w) => {
        const c = w.clashes.find((x) => x.val2 !== undefined && [x.no.law, x.yes.why.law].includes(law) && [x.no.law, x.yes.why.law].includes(other));
        return c ? { yes: other.item, text: (t) => both(t, c), without: [...withouts(c.yes.why.law, c.yes.why.env), ...withouts(c.no.law, c.no.env)] } : null;
      }, [other, law], [other.item, law.item]);
    }
  }

  // 两条要求，在同一个情形里没法同时做到；一条要求，一条明说了“不”，也一样
  const needs = laws.filter((l) => l.rule.head.t === 'need');
  const denials = laws.filter((l) => l.rule.head.t !== 'need' && l.rule.head.neg && !(l.rule.head.t === 'attr' && l.rule.head.val));
  const tear = (more: Law, less: Law) => {
    const last = more.item > less.item ? more : less;
    const first = last === more ? less : more;
    let t: Tear | null = null;
    attempt('torn', last, (kinds, q) => {
      t = torn(q, kinds, more, less);
      return t ? [...t.same, ...t.given] : [{ t: 'or', fs: [] }];
    }, (w, env) => (t && t.given.every((f) => w.holds(f, env)) ? { yes: first.item, also: t.also, text: (x) => x.unmet(t!.asks[0], t!.asks[1], env, t!.said), without: t.given.flatMap(flat).filter((f) => f.t === 'not').map((f) => ({ f, env })) } : null), [first, last], [first.item, last.item]);
  };
  needs.forEach((law, i) => needs.slice(0, i).forEach((other) => { tear(other, law); tear(law, other); }));
  for (const law of needs) for (const no of denials) tear(law, no);

  // 条件自己打架，永远用不上
  for (const law of laws) {
    if (seen.has(`never${law.item}`) || possible(law, null)) continue;
    seen.add(`never${law.item}`);
    const en = (tongue ?? p.ui ?? p.items[law.item].lang) === 'en';
    out.push({ kind: 'never', items: [law.item], scene: '', facts: [], text: en ? 'This can never apply: its conditions cannot all hold.' : '这句话永远用不上：它的条件不可能同时成立。' });
  }
  return out.sort((a, b) => a.items.at(-1)! - b.items.at(-1)! || a.items[0] - b.items[0]);
}

interface Tear {
  /** 两边说的是同一样东西。 */
  same: Goal[];
  /** 两边的条件，和让它们碰不到一起的那个情形。 */
  given: Form[];
  /** 两边各要什么；said：后一边不是要求，是明说的“不”。 */
  asks: [Form, Form];
  said: boolean;
  /** 还靠了哪几句：选了的课，规则说都是晚上的。 */
  also: number[];
}
/** 要的是至少几个，还是至多几个。all：数到的每一个 v 都是什么样；不数个数的，说的就是 one 这一件事。 */
interface Demand {
  least?: number;
  most?: number;
  one?: Extract<Form, { t: 'pred' | 'has' }>;
  v?: string;
  kind?: Id;
  all: Form[];
}
type Cmp = Extract<Form, { t: 'cmp' }>;
const flat = (f: Form): Form[] => (f.t === 'and' ? f.fs.flatMap(flat) : f.t === 'true' ? [] : [f]);
const about = (x: unknown, v: string) => JSON.stringify(x).includes(`{"t":"var","v":"${v}"}`);
const plainly = (fs: Form[]) => fs.filter((f) => !(f.t === 'cmp' && f.auto));

function demand(f: Form): Demand | null {
  switch (f.t) {
    case 'pred':
    case 'has': return { least: 1, one: f, all: [] };
    case 'not': return f.f.t === 'pred' || f.f.t === 'has' ? { most: 0, one: f.f, all: [] } : null;
    case 'cmp': {
      const n = counting(f);
      return n && n.t === 'num' ? demand(n) : null;
    }
    case 'all': return f.f.t === 'not' && f.f.f.t === 'pred' ? { most: 0, v: f.v, kind: f.kind, all: plainly([...flat(f.when), f.f.f]) } : null;
    case 'num': {
      const n = Number(f.n);
      return { ...(f.op !== '<=' && { least: n }), ...(f.op !== '>=' && { most: n }), v: f.v, kind: f.kind, all: plainly([...flat(f.when), ...flat(f.f)]) };
    }
    default: return null;
  }
}

/**
 * 两个式子除了变量的名字是不是一个样。m 记下 b 的变量对应 a 的哪一个，对不上就恢复原样。
 * “且”连着的几项不计先后。
 */
function alike(a: unknown, b: unknown, m: Map<string, string>): boolean {
  if (typeof a !== 'object' || !a || typeof b !== 'object' || !b) return a === b;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => alike(x, b[i], m));
  const [x, y] = [a, b] as Record<string, unknown>[];
  if (x.t !== y.t) return false;
  if (x.t === 'and') return within(x.fs as Form[], y.fs as Form[], m) && (x.fs as Form[]).length === (y.fs as Form[]).length;
  const names = (p: unknown, q: unknown) => {
    const [p1, q1] = [p, q] as string[];
    if (m.has(q1)) return m.get(q1) === p1;
    m.set(q1, p1);
    return true;
  };
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => (k === 'v' && typeof x.v === 'string' && typeof y.v === 'string' && x.t !== 'raw' ? names(x.v, y.v) : alike(x[k], y[k], m)));
}
/** b 的每一项，在 a 里都有一项一样的。 */
function within(a: Form[], b: Form[], m: Map<string, string>): boolean {
  const [first, ...rest] = b;
  if (!first) return true;
  return a.some((x) => {
    const old = new Map(m);
    if (alike(x, first, m) && within(a, rest, m)) return true;
    m.clear();
    old.forEach((v, k) => m.set(k, v));
    return false;
  });
}

/** a 要的（至少），和 b 许的（至多，或者明说的“不”），在什么情形下碰不到一起。看不准的返回 null，不猜。 */
function torn(q: Search, kinds: Map<string, Id>, a: Law, b: Law): Tear | null {
  const [ra, rb] = [q.fresh(a.rule, kinds), q.fresh(b.rule, kinds)];
  const said = rb.head.t !== 'need';
  const fa = (ra.head as Extract<Head, { t: 'need' }>).f;
  const h = rb.head;
  const fb: Form = h.t === 'need' ? h.f : { t: 'not', f: h.t === 'pred' ? { t: 'pred', p: h.p, xs: h.xs, ...(h.done && { done: true }) } : { t: 'has', f: h.f, x: h.x } };
  const eq = (x: Term, y: Term): Goal => ({ t: 'cmp', op: '=', a: x, b: y });
  const [bodyA, bodyB] = [ra.body, rb.body].map(flat);
  /** 对上了的那几个变量，说的是同一样东西。 */
  const pairs = (m: Map<string, string>) => [...m].filter(([z, t]) => kinds.has(z) && kinds.has(t)).map(([z, t]) => eq({ t: 'var', v: t }, { t: 'var', v: z }));

  const [x, y] = [demand(fa), demand(fb)];
  if (x?.least !== undefined && y?.most !== undefined) {
    // 要的是说定了的一件事，那边不许：“每个发布都必须经过评审”“冻结的发布不得经过评审”
    if (x.one) {
      if (y.most > 0) return crowd(q, kinds, a, ra, rb, y, said);
      const no = y.one ?? y.all.find((f) => f.t === 'pred' && x.one!.t === 'pred' && f.p === x.one!.p);
      const args = (f: typeof x.one) => (f.t === 'pred' ? f.xs : [f.x]);
      if (!no || no.t !== x.one.t || (no.t === 'pred' ? no.p !== (x.one as typeof no).p || !!no.done !== !!(x.one as typeof no).done : (no as { f: Id }).f !== (x.one as { f: Id }).f)) return null;
      return { same: args(x.one).map((t, i) => eq(t, args(no as typeof x.one & object)[i])), given: [ra.body, rb.body, ...y.all.filter((f) => f !== no)], asks: [fa, fb], said, also: [] };
    }
    // 要至少几个，那边至多几个：这边数到的，那边也都得管着。那边说的是“随便哪一门课都不许”的，就是至多 0 个
    const caps = y.v ? [{ v: y.v, kind: y.kind!, all: y.all, body: rb.body, law: false }]
      : rb.vars.filter((v) => about(y.one, v.v)).map((v) => ({ v: v.v, kind: v.kind, all: plainly([y.one!, ...bodyB.filter((f) => about(f, v.v))]), body: and(...bodyB.filter((f) => !about(f, v.v))), law: true }));
    for (const cap of caps) {
      if (x.least <= y.most || !q.lex.isa(x.kind!, cap.kind)) continue;
      const m = new Map([[cap.v, x.v!]]);
      const mine = cap.all.filter((f) => !within([...x.all, ...bodyA], [f], m));
      const also = mine.length ? follows(q, [...x.all, ...bodyA], [...ra.vars, { v: x.v!, kind: x.kind! }], mine, m) : [];
      if (!also) continue;
      if (cap.law) kinds.delete(cap.v);
      const ban: Form = cap.law ? { t: 'num', v: cap.v, kind: cap.kind, when: and(...cap.all.slice(1)), f: cap.all[0], op: '<=', n: '0' } : fb;
      return { same: pairs(m), given: [ra.body, cap.body], asks: [fa, ban], said, also };
    }
    return null;
  }

  // 同一个量：一边不低于这么多，一边不超过那么多
  const [ca, cb] = [asCmp(fa), asCmp(fb)];
  if (!ca || !cb || a.item > b.item) return null;
  for (const m of [ca, turned(ca)]) for (const n of [cb, turned(cb)]) {
    const gap = apartBy(m, n);
    if (!gap || hasSum(m.b) || hasSum(n.b)) continue;
    if (m.a.t === 'attr' && n.a.t === 'attr' && m.a.f === n.a.f) {
      if (!JSON.stringify([m.b, n.b]).includes(`"f":${JSON.stringify(m.a.f)}`)) return { same: [eq(m.a.x, n.a.x)], given: [ra.body, rb.body, gap], asks: [fa, fb], said, also: [] };
    } else if (m.a.t === 'agg' && n.a.t === 'agg') {
      const to = new Map<string, string>();
      if (alike(m.a, n.a, to)) return { same: pairs(to), given: [ra.body, rb.body, gap], asks: [fa, fb], said, also: [] };
    }
  }
  return null;
}
/**
 * “每个审批员都必须批准每笔贷款”，那边“每笔贷款至多 1 个审批员批准”：一位还行，多一位就做不到了。
 * 那边许 n 个，这边就摆出 n + 1 个来。
 */
function crowd(q: Search, kinds: Map<string, Id>, a: Law, ra: Rule, rb: Rule, y: Demand, said: boolean): Tear | null {
  const one = (r: Rule) => ((r.head as Extract<Head, { t: 'need' }>).f as Demand['one'])!;
  const first = one(ra);
  const no = y.all.find((f): f is Extract<Form, { t: 'pred' }> => f.t === 'pred' && first.t === 'pred' && f.p === first.p && !!f.done === !!first.done);
  if (!y.v || y.most! > 3 || !no || first.t !== 'pred') return null;
  const at = no.xs.findIndex((t) => t.t === 'var' && t.v === y.v);
  const who = first.xs[at];
  // 数的那一位，要是“每一个”里随便哪一个，别处没有把他说定
  if (at < 0 || who?.t !== 'var' || first.xs.some((t, i) => i !== at && about(t, who.v)) || !q.lex.isa(kinds.get(who.v)!, y.kind!)) return null;
  const all = [ra, ...Array.from({ length: y.most! }, () => q.fresh(a.rule, kinds))];
  const each = all.map((r) => (one(r) as typeof first).xs);
  const eq = (op: '=' | '!=', x: Term, z: Term): Extract<Form, { t: 'cmp' }> => ({ t: 'cmp', op, a: x, b: z });
  const as = (f: Form, t: Term): Form => JSON.parse(JSON.stringify(f).replaceAll(JSON.stringify({ t: 'var', v: y.v }), JSON.stringify(t)));
  return {
    same: each.flatMap((xs) => xs.flatMap((t, i) => (i === at ? [] : [eq('=', t, no.xs[i])]))),
    given: [...all.map((r) => r.body), rb.body, ...each.flatMap((xs) => y.all.filter((f) => f !== no).map((f) => as(f, xs[at]))), ...each.flatMap((xs, i) => each.slice(0, i).map((zs) => eq('!=', zs[at], xs[at])))],
    asks: [and(...all.map(one)), (rb.head as Extract<Head, { t: 'need' }>).f],
    said, also: [],
  };
}
/** 里面数了个数、加了合计：那是大家做出来的，不是给定的，不能拿它来造“做不到”的情形。 */
const hasSum = (t: Term) => JSON.stringify(t).includes('"t":"agg"');
/** 选一门课，规则就推出那是晚上的课：数到的每一个都会这样吗。只看没有“不”的规则，才对谁都成立。返回靠了哪几句。 */
function follows(q: Search, facts: Form[], vars: Var[], want: Form[], m: Map<string, string>): number[] | null {
  const things = vars.map((v) => ({ v: `?${v.v}`, kind: v.kind }));
  const env: Env = new Map([...vars.map((v): [string, V] => [v.v, `?${v.v}`]), ...[...m].map(([z, t]): [string, V] => [z, `?${t}`])]);
  const at = (t: Term): V | undefined => (t.t === 'var' ? env.get(t.v) : t.t === 'obj' ? t.id : undefined);
  const told = facts.flatMap((f): Told[] => { const xs = f.t === 'pred' && !f.done ? f.xs.map(at) : [undefined]; return xs.includes(undefined) ? [] : [{ p: (f as Extract<Form, { t: 'pred' }>).p, xs: xs as V[] }]; });
  const sure = (f: Form): boolean => f.t === 'pred' || f.t === 'true' || f.t === 'isa' || (f.t === 'cmp' && !!f.auto) || (f.t === 'and' && f.fs.every(sure));
  const w = new World(q.lex, q.laws.filter((l) => l.rule.head.t === 'pred' && !l.rule.head.neg && sure(l.rule.body)), things, told);
  return want.every((f) => f.t === 'pred' && w.holds(f, env)) ? [...new Set(w.facts.tuples.flatMap((t) => (t.why.law ? [t.why.law.item] : [])))] : null;
}
/** 至多 80 个……，也写成“……的数量不超过 80”。 */
function asCmp(f: Form): Cmp | null {
  if (f.t === 'cmp') return f;
  return f.t === 'num' ? { t: 'cmp', op: f.op, a: { t: 'agg', op: 'number', v: f.v, kind: f.kind, f: and(f.when, f.f) }, b: { t: 'val', v: { t: 'num', n: f.n } } } : null;
}
const turned = (f: Cmp): Cmp => ({ ...f, a: f.b, b: f.a, op: ({ '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '!=': '!=' } as const)[f.op] });
/** 同一个量既要 m 又要 n，什么时候没有一个数两边都行。 */
function apartBy(m: Cmp, n: Cmp): Form | null {
  const cmp = (op: Cmp['op'], a: Term, b: Term): Form => ({ t: 'cmp', op, a, b });
  if (m.op === '!=' || n.op === '!=') return m.op === '=' || n.op === '=' ? cmp('=', m.b, n.b) : null;
  if (m.op === '=' && n.op === '=') return cmp('!=', m.b, n.b);
  const low = (op: Cmp['op']) => op === '>' || op === '>=' || op === '=';
  const [lo, hi] = low(m.op) && !(m.op === '=' && low(n.op)) ? [m, n] : [n, m];
  if (!low(lo.op) || (low(hi.op) && hi.op !== '=')) return null;
  return cmp(lo.op === '>' || hi.op === '<' ? '>=' : '>', lo.b, hi.b);
}

/** 一条规则对同一样东西给出两个值，是因为牵上了两样别的东西。要是本来只会有一样，就该写成属性。 */
function alone(p: Program, law: Law, lang: Lang): { advice?: string } {
  const { head, vars } = law.rule;
  const own = head.t === 'attr' && head.x.t === 'var' ? vars.find((x) => x.v === (head.x as { v: string }).v) : undefined;
  const rest = vars.filter((x) => x !== own);
  if (!own || rest.length !== 1) return {};
  const [a, b] = [own, rest[0]].map((x) => p.lex.noun(p.lex.kinds.get(x.kind)!, lang).sg);
  const an = (s: string) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
  return { advice: lang === 'en' ? `If ${an(a)} never has more than one ${b}, say so with an attribute: “${an(a)[0].toUpperCase()}${an(a).slice(1)} has ${an(b)}.”` : `一个${a}要是只会有一个${b}，就写成属性：“${a}有${b}。”` };
}

/** 给的事实自己就和文字相反：“实习的都不是正式的”，就不会有既是实习的又是正式的人。这样的情形不算数。 */
function absurd(w: World, asked: Law[]): boolean {
  if (w.clashes.some((c) => !c.yes.why.law)) return true;
  return w.broken.some(({ law, env }) => {
    const f = law.rule.head.t === 'need' ? law.rule.head.f : undefined;
    if (asked.includes(law) || f?.t !== 'not') return false;
    if (f.f.t === 'has') { const x = w.term(f.f.x, env); return x !== undefined && !w.slot(f.f.f, x)?.why.law; }
    const xs = f.f.t === 'pred' ? w.values(f.f.xs, env) : undefined;
    return !!xs && !w.tuple((f.f as Extract<Form, { t: 'pred' }>).p, xs, (f.f as Extract<Form, { t: 'pred' }>).done)?.why.law;
  });
}

/** 在这个世界里，这条规则自己推得出这件事吗。 */
function fires(w: World, law: Law, xs: V[]): boolean {
  const { head } = law.rule;
  if (head.t !== 'pred') return false;
  let yes = false;
  w.bindings(law.rule, (env) => (yes = w.values(head.xs, env)?.join() === xs.join()));
  return yes;
}

/** 造不出例子有两种可能：真的不可能，或者只是式子不是线性的、算不了。后一种不下结论。 */
function feasible(q: Search, body: Form, kinds: Map<string, Id>): boolean {
  let unsure = false;
  q.steps = 0;
  q.go([body], { kinds: new Map(kinds), same: new Map(), atoms: [], vals: [], nums: [], apart: [], used: [], known: [] }, (s) => {
    unsure = s.nums.some((n) => [n.a, n.b].some((t) => JSON.stringify(t).includes('"t":"agg"') || /"op":"[*/]"/.test(JSON.stringify(t))));
    return unsure;
  });
  return unsure;
}

/** 否定之后还剩“不……”“没有……”，就是缺了什么，而不是多了什么。 */
function hasAbsence(f: Form): boolean {
  switch (f.t) {
    case 'not': return true;
    case 'and': return f.fs.some(hasAbsence);
    case 'or': return f.fs.every(hasAbsence);
    case 'num': return f.op !== '>=' || hasAbsence(and(f.when, f.f));
    case 'all': return true;
    default: return false;
  }
}

/** “该订单是可退款的，可是又说该订单不是可退款的。” */
function both(t: Teller, c: World['clashes'][number]): string {
  const en = t.lang === 'en';
  const { yes } = c;
  if ('f' in yes) {
    const a = t.slotText(yes);
    const b = c.val2 !== undefined ? t.said(t.slotCond({ ...yes, val: c.val2 })) : c.none
      ? t.said({ t: 'has', attr: yes.f, of: t.np(yes.x), neg: true })
      : t.said({ t: 'cmp', op: '!=', a: { t: 'attr', attr: yes.f, of: t.np(yes.x) }, b: t.np(yes.val, { t: 'attr', f: yes.f, x: { t: 'you' } }) });
    return en ? `${a}, and ${b}.` : `${a}，可是又说${b}。`;
  }
  const act = t.p.lex.preds.get(yes.node)?.action;
  if (act) {
    const o = t.order(yes.node, yes.xs).slice(0, -1);
    return en ? `${o}, and do not ${o[0].toLowerCase()}${o.slice(1)}.` : `要${o}，可是又说不要${o}。`;
  }
  const args = yes.xs.map((x) => t.np(x));
  const a = t.clause({ t: 'pred', pred: yes.node, args });
  const b = t.said({ t: 'pred', pred: yes.node, args, neg: true });
  return en ? `${a}, and ${b}.` : `${a}，可是又说${b}。`;
}

/** 把情形说成话：第一次提到说“某订单”，以后说“该订单”；同一种有几个就起字母。 */
function describe(p: Program, w: World, b: { things: Thing[]; told: Told[] }, lang: Lang, { text, without = [] }: Hit): { scene: string; text: string; facts: string[] } {
  const made = b.things.filter((t) => t.v.startsWith('?'));
  // 只当过某个订单的买家的那位，就叫“该订单的买家”，不另起名字
  const roles = new Map<V, Extract<Told, { f: Id }>>();
  for (const t of made) {
    const as = b.told.filter((x): x is Extract<Told, { f: Id }> => 'f' in x && x.val === t.v);
    if (as.length === 1 && as[0].x !== t.v && !roles.has(as[0].x)) roles.set(t.v, as[0]);
  }
  const letters = new Map<V, string>();
  const own = made.filter((t) => !roles.has(t.v));
  for (const t of own) if (own.filter((u) => u.kind === t.kind).length > 1) letters.set(t.v, 'ABCDEFGHJKLMNPQRSTUVWXYZ'[letters.size]);
  const seen = new Set<V>();
  const alias = (v: V): NP | undefined => {
    const t = made.find((x) => x.v === v);
    if (!t) return undefined;
    const role = roles.get(v);
    if (role) return { t: 'attr', attr: role.f, of: alias(role.x) ?? { t: 'name', id: role.x } };
    const noun = { kind: t.kind };
    const letter = letters.get(v);
    const first = !seen.has(v);
    seen.add(v);
    if (letter) return first ? { t: 'new', noun, letter } : { t: 'ref', letter };
    return first ? { t: 'new', noun } : { t: 'ref', noun };
  };
  const t = new Teller(p, w, lang, alias);
  // 做过的事放在最后说：某订单延误，在你为该订单退款之后
  const isDone = (x: Told) => 'p' in x && !!x.done;
  const told = b.told.filter((x) => !('f' in x && roles.get(x.val) === x));
  const say = (x: Told) => ('p' in x ? t.tupleText({ node: x.done ? `✓${x.p}` : x.p, xs: x.xs, why: { env: new Map() } }) : t.slotText({ f: x.f, x: x.x, val: x.val, why: { env: new Map() } }));
  const facts = told.filter((x) => !isDone(x)).map(say);
  // 没说就是不是；可两边的条件里要是问到了，就得把“不”也说出来，不然看不出那条规则管得着
  const absent = new Set<string>();
  for (const { f, env } of without) {
    // 两条规则都问到了同一件事，说一遍；第二遍会说成“该”，看文字看不出是同一件
    const key = JSON.stringify(f, (_, x) => (x?.t === 'var' && env.has(x.v) ? env.get(x.v) : x));
    if (absent.has(key)) continue;
    absent.add(key);
    const x = t.phrase(f, env);
    if (!facts.includes(x)) facts.push(x);
  }
  facts.push(...told.filter(isDone).map(say));
  facts.unshift(...own.filter((x) => !seen.has(x.v)).map((x) => t.clause({ t: 'there', np: alias(x.v)! })));
  const last = told.filter(isDone).length;
  const scene = facts.map((f, i) => {
    if (!i) return f;
    const and = i < facts.length - last ? (lang === 'en' ? ', and ' : '，且') : lang === 'en' ? ', ' : '，';
    return and + t.mid(f);
  }).join('') || t.always;
  return { scene: `${scene}${t.stop}`, facts, text: text(t) };
}

/**
 * 求值：一篇文字 → 唯一的世界。
 *
 * 分层 Datalog。没有说出、也推不出的就不是事实（1.12），所以“不”要等被否定的东西全部算完才能用：
 * 按依赖关系分层（强连通分量的拓扑序），一层算到不动点再算下一层。
 * 东西的个数有限、每个属性至多一个值，所以一定算得完：能问的都能答（6.5）。
 */
import type { Lexicon } from '../lang/lexicon.ts';
import { holds as compare, Rat } from '../lang/rational.ts';
import type { Form, Id, Lit, Rule, Term } from '../lang/types.ts';

/** 值：东西 "n:Ann"，数 "#120"（基本单位），文本 "=X10"，日期 "@20449"（距 1970 年的天数）。 */
export type V = string;
export type Env = Map<string, V>;

/** 一条规则，和它出自第几句。 */
export interface Law {
  item: number;
  rule: Rule;
}
/** 一个事实为什么成立。没有 law 就是外面告诉的。 */
export interface Why {
  law?: Law;
  env: Env;
}
export interface Tuple {
  node: string;
  xs: V[];
  why: Why;
}
export interface Slot {
  f: Id;
  x: V;
  val: V;
  why: Why;
}
/** 又是又不是。val2 只在属性有两个值时出现。 */
export interface Clash {
  yes: Tuple | Slot;
  no: Why;
  val2?: V;
  /** 规定了没有这个属性。 */
  none?: boolean;
}
export interface Broken {
  law: Law;
  env: Env;
}
export interface Paradox {
  nodes: string[];
  items: number[];
}

export interface Thing {
  v: V;
  kind: Id;
}
/** 外面告诉的事实：某关系成立，或者某属性的值。 */
export type Told = { p: Id; xs: V[]; done?: boolean } | { f: Id; x: V; val: V };

/** 文字用得着、却只有外面才知道的事：“你可以查询……”“你可以判断……”。 */
export type Need = { t: 'look'; f: Id; x: V } | { t: 'judge'; p: Id; xs: V[] };
export const needKey = (n: Need) => (n.t === 'look' ? `${n.f} ${n.x}` : `${n.p} ${n.xs.join(' ')}`);

const nodeOf = (p: Id, done?: boolean) => (done ? `✓${p}` : p);

class Rel {
  readonly rows = new Map<string, Tuple>();
  private by: Map<V, Tuple[]>[] = [];
  private filled: number[] = [];
  private list: Tuple[] = [];

  add(t: Tuple): boolean {
    const key = t.xs.join('\u0000');
    if (this.rows.has(key)) return false;
    this.rows.set(key, t);
    this.list.push(t);
    return true;
  }
  get(xs: V[]) { return this.rows.get(xs.join('\u0000')); }
  get all(): readonly Tuple[] { return this.list; }
  /** 第 i 个位置是 v 的所有行。索引用到才建，新行补进去。 */
  at(i: number, v: V): readonly Tuple[] {
    const idx = (this.by[i] ??= new Map());
    for (let k = this.filled[i] ?? 0; k < this.list.length; k++) {
      const t = this.list[k];
      const row = idx.get(t.xs[i]);
      if (row) row.push(t);
      else idx.set(t.xs[i], [t]);
    }
    this.filled[i] = this.list.length;
    return idx.get(v) ?? [];
  }
}

const NONE: readonly Tuple[] = [];
const freeCache = new WeakMap<Form | Term, readonly string[]>();

/** 式子里没有被量词管住的变量。 */
function free(x: Form | Term): readonly string[] {
  const known = freeCache.get(x);
  if (known) return known;
  const out = new Set<string>();
  const from = (y: Form | Term, but?: string) => free(y).forEach((v) => v !== but && out.add(v));
  switch (x.t) {
    case 'var': out.add(x.v); break;
    case 'attr': from(x.x); break;
    case 'calc': from(x.a); from(x.b); break;
    case 'agg': from(x.f, x.v); if (x.of) from(x.of, x.v); break;
    case 'pred': x.xs.forEach((y) => from(y)); break;
    case 'isa':
    case 'has': from(x.x); break;
    case 'cmp': from(x.a); from(x.b); break;
    case 'not': from(x.f); break;
    case 'and':
    case 'or': x.fs.forEach((y) => from(y)); break;
    case 'all':
    case 'num': from(x.when, x.v); from(x.f, x.v); break;
    default:
  }
  const list = [...out];
  freeCache.set(x, list);
  return list;
}

export function dayOf(iso: string): number { return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000); }
export function isoOf(day: number): string { return new Date(day * 86400000).toISOString().slice(0, 10); }

const rats = new Map<V, Rat>();
function ratOf(v: V): Rat {
  let r = rats.get(v);
  if (!r) rats.set(v, (r = Rat.of(v.slice(1))));
  return r;
}

export class World {
  readonly lex: Lexicon;
  readonly laws: Law[];
  readonly kind = new Map<V, Id>();
  readonly clashes: Clash[] = [];
  readonly broken: Broken[] = [];
  readonly paradoxes: Paradox[] = [];
  /** 求值时碰到的、还不知道的事。 */
  readonly needs = new Map<string, Need>();
  /** 要不要记下 needs：写解释时不用。 */
  asking = true;
  /** 问过了，答案是“不”或者“没有”。 */
  private readonly no: ReadonlySet<string>;
  /** 被哪句话明说了“不”。 */
  readonly denied = new Map<string, Why>();
  private readonly things: Thing[];
  private readonly members = new Map<Id, V[]>();
  private readonly rels = new Map<string, Rel>();
  private readonly slots = new Map<Id, Map<V, Slot>>();
  private kinds = new Map<string, Id>();
  /** 这一轮新得到的行，半朴素求值用。 */
  private fresh: Map<string, Tuple[]> | null = null;

  constructor(lex: Lexicon, laws: Law[], things: Thing[], told: Told[] = [], no: ReadonlySet<string> = new Set()) {
    this.no = no;
    this.lex = lex;
    this.laws = laws;
    this.things = things;
    for (const t of things) this.kind.set(t.v, t.kind);
    const why: Why = { env: new Map() };
    for (const t of told) {
      if ('p' in t) this.rel(nodeOf(t.p, t.done)).add({ node: nodeOf(t.p, t.done), xs: t.xs, why });
      else this.slotsOf(t.f).set(t.x, { f: t.f, x: t.x, val: t.val, why });
    }
    this.run();
  }

  // ── 查 ──

  rel(node: string): Rel {
    let r = this.rels.get(node);
    if (!r) this.rels.set(node, (r = new Rel()));
    return r;
  }
  private slotsOf(f: Id) {
    let m = this.slots.get(f);
    if (!m) this.slots.set(f, (m = new Map()));
    return m;
  }
  slot(f: Id, x: V): Slot | undefined { return this.slots.get(f)?.get(x); }
  tuple(p: Id, xs: V[], done?: boolean): Tuple | undefined { return this.rels.get(nodeOf(p, done))?.get(xs); }
  /** 某一种的全部东西，按定义的先后。 */
  of(kind: Id): V[] {
    let m = this.members.get(kind);
    if (!m) this.members.set(kind, (m = this.things.filter((t) => this.lex.isa(t.kind, kind)).map((t) => t.v)));
    return m;
  }
  /** 世界里的一切事实，按推出的先后。 */
  get facts(): { tuples: Tuple[]; slots: Slot[] } {
    return { tuples: [...this.rels.values()].flatMap((r) => [...r.all]), slots: [...this.slots.values()].flatMap((m) => [...m.values()]) };
  }

  private want(n: Need): void {
    const key = needKey(n);
    if (this.asking && !this.no.has(key)) this.needs.set(key, n);
  }
  /** 属性的值；要靠外面查的，没有就记下来。 */
  private read(f: Id, x: V): Slot | undefined {
    const s = this.slot(f, x);
    if (!s && this.lex.attrs.get(f)?.looked !== undefined) this.want({ t: 'look', f, x });
    return s;
  }

  // ── 值 ──

  encode(v: Lit): V {
    if (v.t === 'text') return `=${v.s}`;
    if (v.t === 'date') return `@${dayOf(v.d)}`;
    return `#${this.lex.base(v)}`;
  }

  term(t: Term, env: Env): V | undefined {
    switch (t.t) {
      case 'var': return env.get(t.v);
      case 'obj': return t.id;
      case 'you': return 'you';
      case 'raw': return t.v;
      case 'val': return this.encode(t.v);
      case 'const': return this.encode(this.lex.consts.get(t.id)!.v);
      case 'attr': {
        const x = this.term(t.x, env);
        return x === undefined ? undefined : this.read(t.f, x)?.val;
      }
      case 'calc': {
        const a = this.term(t.a, env);
        const b = this.term(t.b, env);
        return a === undefined || b === undefined ? undefined : calc(t.op, a, b);
      }
      case 'agg': {
        const xs = this.each(t.v, t.kind, [t.f], env);
        if (t.op === 'number') return `#${xs.length}`;
        const vals: V[] = [];
        for (const x of xs) {
          const v = this.under(env, t.v, x, () => this.term(t.of!, env));
          if (v !== undefined) vals.push(v);
          // 李四的月薪没有给出：合计就算不出来，不能当他是 0。本来就可能没有的（can have），没有就不算
          else if (t.of!.t !== 'attr' || this.lex.attrs.get(t.of!.f)!.total) return undefined;
        }
        if (t.op === 'sum') return `#${vals.reduce((s, v) => s.add(ratOf(v)), Rat.of(0))}`;
        return vals.reduce<V | undefined>((m, v) => (m === undefined || (t.op === 'max' ? order(v, m) > 0 : order(v, m) < 0) ? v : m), undefined);
      }
    }
  }

  private under<T>(env: Env, v: string, x: V, f: () => T): T {
    const old = env.get(v);
    env.set(v, x);
    const out = f();
    if (old === undefined) env.delete(v);
    else env.set(v, old);
    return out;
  }

  /** 满足这些条件的东西，不重复，按定义的先后。 */
  each(v: string, kind: Id, fs: Form[], env: Env, limit = Infinity): V[] {
    const seen = new Set<V>();
    this.kinds.set(v, kind);
    this.solve(fs, env, (e) => {
      const x = e.get(v);
      for (const y of x === undefined ? this.of(kind) : [x]) seen.add(y);
      return seen.size >= limit;
    });
    return seen.size < 2 ? [...seen] : this.of(kind).filter((x) => seen.has(x));
  }

  holds(f: Form, env: Env): boolean {
    switch (f.t) {
      case 'true': return true;
      case 'pred': {
        const xs = this.values(f.xs, env);
        if (!xs) return false;
        const yes = !!this.rels.get(nodeOf(f.p, f.done))?.get(xs);
        if (!yes && this.lex.preds.get(f.p)!.judged !== undefined) this.want({ t: 'judge', p: f.p, xs });
        return yes;
      }
      case 'isa': {
        const x = this.term(f.x, env);
        return x !== undefined && this.lex.isa(this.kind.get(x)!, f.kind);
      }
      case 'has': {
        const x = this.term(f.x, env);
        return x !== undefined && !!this.read(f.f, x);
      }
      case 'cmp': {
        const a = this.term(f.a, env);
        const b = this.term(f.b, env);
        if (a === undefined || b === undefined) return false;
        return f.op === '=' ? a === b : f.op === '!=' ? a !== b : compare(f.op, order(a, b));
      }
      case 'not': return !this.holds(f.f, env);
      case 'and': return f.fs.every((x) => this.holds(x, env));
      case 'or': return f.fs.some((x) => this.holds(x, env));
      case 'all': return this.each(f.v, f.kind, [f.when], env).every((x) => this.under(env, f.v, x, () => this.holds(f.f, env)));
      case 'num': {
        const n = Number(f.n);
        const k = this.each(f.v, f.kind, [f.when, f.f], env, f.op === '>=' ? n : n + 1).length;
        return compare(f.op, k - n);
      }
    }
  }

  values(ts: Term[], env: Env): V[] | undefined {
    const xs: V[] = [];
    for (const t of ts) {
      const v = this.term(t, env);
      if (v === undefined) return undefined;
      xs.push(v);
    }
    return xs;
  }

  // ── 解：找出让条件成立的所有代入 ──

  /**
   * 能判断的先判断，再挑候选最少的条件去枚举，实在没有才把一种东西挨个试。
   * k 返回 true 表示够了，不用再找。
   */
  solve(fs: Form[], env: Env, k: (env: Env) => boolean | void): boolean {
    const rest: Form[] = [];
    for (const f of fs.flatMap((x) => (x.t === 'and' ? x.fs : [x]))) {
      if (f.t === 'true') continue;
      if (f.t === 'and') rest.push(f);
      else if (free(f).every((v) => env.has(v))) {
        if (!this.holds(f, env)) return false;
      } else rest.push(f);
    }
    if (!rest.length) return k(env) === true;

    let best: Form | undefined;
    let least = Infinity;
    for (const f of rest) {
      const c = this.cost(f, env);
      if (c < least) [best, least] = [f, c];
    }
    if (best) return this.branch(best, rest.filter((f) => f !== best), env, k);
    const v = rest.flatMap((f) => free(f)).find((x) => !env.has(x))!;
    return this.tryAll(v, this.of(this.kinds.get(v)!), env, () => this.solve(rest, env, k));
  }

  private tryAll(v: string, xs: readonly V[], env: Env, then: () => boolean): boolean {
    for (const x of xs) {
      env.set(v, x);
      if (then()) {
        env.delete(v);
        return true;
      }
    }
    env.delete(v);
    return false;
  }

  private ready(t: Term, env: Env) { return free(t).every((v) => env.has(v)); }

  /** 用这个条件来枚举，大约有多少候选。 */
  private cost(f: Form, env: Env): number {
    if (f.t === 'pred') {
      // 要靠外面判断的，不能只看已经知道的几行：先把是谁定下来，再一个一个问
      if (this.lex.preds.get(f.p)!.judged !== undefined) return Infinity;
      const r = this.rels.get(nodeOf(f.p, f.done));
      if (!r) return 0;
      let n = r.all.length;
      f.xs.forEach((t, i) => {
        if (n > 1 && this.ready(t, env)) {
          const v = this.term(t, env);
          n = Math.min(n, v === undefined ? 0 : r.at(i, v).length);
        }
      });
      return n;
    }
    if (f.t === 'cmp' && f.op === '=') {
      if (f.a.t === 'var' && !env.has(f.a.v) && this.ready(f.b, env)) return 1;
      if (f.b.t === 'var' && !env.has(f.b.v) && this.ready(f.a, env)) return 1;
    }
    if (f.t === 'or') return 1e6;
    return Infinity;
  }

  private branch(f: Form, rest: Form[], env: Env, k: (env: Env) => boolean | void): boolean {
    if (f.t === 'or') return f.fs.some((x) => this.solve([x, ...rest], env, k));
    if (f.t === 'cmp') {
      const [v, t] = f.a.t === 'var' && !env.has(f.a.v) ? [f.a.v, f.b] : [(f.b as { v: string }).v, f.a];
      const x = this.term(t, env);
      return x !== undefined && this.suits(v, x) && this.tryAll(v, [x], env, () => this.solve(rest, env, k));
    }
    if (f.t !== 'pred') return false;
    const r = this.rels.get(nodeOf(f.p, f.done));
    if (!r) return false;
    let rows: readonly Tuple[] = r.all;
    for (let i = 0; i < f.xs.length; i++) {
      if (!this.ready(f.xs[i], env)) continue;
      const v = this.term(f.xs[i], env);
      const some = v === undefined ? NONE : r.at(i, v);
      if (some.length < rows.length) rows = some;
    }
    return this.scan(f, [...rows], rest, env, k);
  }

  private scan(f: Extract<Form, { t: 'pred' }>, rows: readonly Tuple[], rest: Form[], env: Env, k: (env: Env) => boolean | void): boolean {
    for (const row of rows) {
      const mine: string[] = [];
      const later: Form[] = [];
      let ok = true;
      for (let i = 0; ok && i < f.xs.length; i++) {
        const t = f.xs[i];
        const x = row.xs[i];
        if (t.t === 'var' && !env.has(t.v)) {
          ok = this.suits(t.v, x);
          if (ok) {
            env.set(t.v, x);
            mine.push(t.v);
          }
        } else if (this.ready(t, env)) ok = this.term(t, env) === x;
        else later.push({ t: 'cmp', op: '=', a: t, b: { t: 'raw', v: x } });
      }
      const stop = ok && this.solve(later.length ? [...later, ...rest] : rest, env, k);
      for (const v of mine) env.delete(v);
      if (stop) return true;
    }
    return false;
  }

  private suits(v: string, x: V): boolean {
    const want = this.kinds.get(v);
    const got = this.kind.get(x);
    return !want || !got || this.lex.isa(got, want);
  }

  /** 规则在哪些代入下成立。 */
  bindings(rule: Rule, k: (env: Env) => boolean | void, env: Env = new Map()): void {
    for (const x of rule.vars) this.kinds.set(x.v, x.kind);
    const fill = (i: number, e: Env): boolean => {
      while (i < rule.vars.length && e.has(rule.vars[i].v)) i++;
      if (i === rule.vars.length) return k(e) === true;
      return this.tryAll(rule.vars[i].v, this.of(rule.vars[i].kind), e, () => fill(i + 1, e));
    };
    this.solve([rule.body], env, (e) => fill(0, e));
  }

  // ── 推 ──

  private run(): void {
    // 写明的先算数，再轮到规则去推：两边不一样时，留着的是写明的那个，和谁写在前面无关
    const plain = ({ rule }: Law) => rule.body.t === 'true' && !rule.vars.length;
    const made = this.laws.filter(({ rule: { head } }) => head.t !== 'need' && !head.neg);
    const makers = [...made.filter(plain), ...made.filter((l) => !plain(l))];
    for (const layer of this.layers(makers)) {
      if (layer.paradox) {
        this.paradoxes.push(layer.paradox);
        continue;
      }
      this.fixpoint(layer.laws, layer.nodes);
    }
    for (const law of this.laws) this.check(law);
  }

  private derive(law: Law, env: Env): boolean {
    const { head } = law.rule;
    if (head.t === 'pred') {
      const xs = this.values(head.xs, env);
      if (!xs) return false;
      const node = nodeOf(head.p, head.done);
      const r = this.rel(node);
      if (r.get(xs)) return false;
      const t: Tuple = { node, xs, why: { law, env: new Map(env) } };
      r.add(t);
      const row = this.fresh?.get(node);
      if (row) row.push(t);
      else this.fresh?.set(node, [t]);
      return true;
    }
    if (head.t !== 'attr') return false;
    const x = this.term(head.x, env);
    const val = this.term(head.val!, env);
    if (x === undefined || val === undefined) return false;
    const m = this.slotsOf(head.f);
    const old = m.get(x);
    if (!old) {
      m.set(x, { f: head.f, x, val, why: { law, env: new Map(env) } });
      return true;
    }
    // 一个属性只有一个值：第二个不同的值是矛盾，不再往下推
    if (old.val !== val && !this.clashes.some((c) => c.val2 === val && 'f' in c.yes && c.yes.f === head.f && c.yes.x === x)) {
      this.clashes.push({ yes: old, no: { law, env: new Map(env) }, val2: val });
    }
    return false;
  }

  private fixpoint(laws: Law[], nodes: Set<string>): void {
    this.fresh = new Map();
    for (const law of laws) this.bindings(law.rule, (env) => void this.derive(law, env));
    // 递归的规则：每轮只看上一轮新得到的行（半朴素）；依赖藏在量词、属性里的，老老实实重算
    const again = laws.map((law) => {
      const deps = dependencies(law.rule).filter((d) => nodes.has(d.node));
      const top = tops(law.rule.body).filter((f) => nodes.has(nodeOf(f.p, f.done)));
      return { law, top, whole: deps.length > top.length, any: deps.length > 0 };
    }).filter((x) => x.any);
    for (let more = this.fresh.size > 0 || again.some((x) => x.whole); more && again.length; ) {
      const last = this.fresh;
      this.fresh = new Map();
      more = false;
      for (const { law, top, whole } of again) {
        const go = (env: Env) => void (more = this.derive(law, env) || more);
        if (whole) this.bindings(law.rule, go);
        else for (const f of top) {
          const rows = last.get(nodeOf(f.p, f.done));
          if (!rows) continue;
          for (const x of law.rule.vars) this.kinds.set(x.v, x.kind);
          const found: Env[] = [];
          this.scan(f, rows, [law.rule.body], new Map(), (e) => void found.push(new Map(e)));
          for (const e of found) this.bindings(law.rule, go, e);
        }
      }
    }
    this.fresh = null;
  }

  /** 明说的“不”和“必须”，等世界定了再对。 */
  private check(law: Law): void {
    const { head } = law.rule;
    if (head.t === 'need') {
      this.bindings(law.rule, (env) => {
        if (!this.holds(head.f, env) && !this.moot(head.f, env)) this.broken.push({ law, env: new Map(env) });
      });
      return;
    }
    if (!head.neg) return;
    this.bindings(law.rule, (env) => {
      const why = { law, env: new Map(env) };
      if (head.t === 'pred') {
        const xs = this.values(head.xs, env);
        if (!xs) return;
        // 感谢小安；退款之后不要感谢小安：先感谢过了，后来才说不要，不算撞上
        const over = !head.done && !!this.lex.preds.get(head.p)!.action && !!this.tuple(head.p, xs, true);
        const yes = over ? undefined : this.tuple(head.p, xs, head.done);
        const key = [nodeOf(head.p, head.done), ...xs].join('\u0000');
        // 几句话都说不行，就是几处矛盾，都得了结
        if (yes && !this.clashes.some((c) => c.yes === yes && c.no.law === law)) this.clashes.push({ yes, no: why });
        if (!this.denied.has(key)) this.denied.set(key, why);
        return;
      }
      const x = this.term(head.x, env);
      const slot = x === undefined ? undefined : this.slot(head.f, x);
      if (!slot) return;
      if (!head.val) this.clashes.push({ yes: slot, no: why, none: true });
      else if (this.term(head.val, env) === slot.val) this.clashes.push({ yes: slot, no: why });
    });
  }

  /** “任何顾客提交的订单的最大总额都不得超过 50”：一个订单也没提交，就没有最大的，也就谈不上违反。 */
  private moot(f: Form, env: Env): boolean {
    const none = (t: Term): boolean => (t.t === 'agg' ? (t.op === 'max' || t.op === 'min') && !this.each(t.v, t.kind, [t.f], env, 1).length : t.t === 'calc' && (none(t.a) || none(t.b)));
    return f.t === 'cmp' && (none(f.a) || none(f.b));
  }

  denial(p: Id, xs: V[], done?: boolean): Why | undefined { return this.denied.get([nodeOf(p, done), ...xs].join('\u0000')); }

  /** 分层：Tarjan 强连通分量，依赖在前。同一分量里有“要等它算完”的边，就是靠自己不成立才成立。 */
  private layers(laws: Law[]): { nodes: Set<string>; laws: Law[]; paradox?: Paradox }[] {
    const by = new Map<string, Law[]>();
    for (const law of laws) {
      const { head } = law.rule;
      const node = head.t === 'pred' ? nodeOf(head.p, head.done) : head.t === 'attr' ? head.f : '';
      const row = by.get(node);
      if (row) row.push(law);
      else by.set(node, [law]);
    }
    const edges = new Map([...by].map(([node, ls]) => [node, ls.flatMap((l) => dependencies(l.rule).filter((d) => by.has(d.node)).map((d) => ({ ...d, law: l })))]));
    const index = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const out: { nodes: Set<string>; laws: Law[]; paradox?: Paradox }[] = [];
    const visit = (v: string): void => {
      index.set(v, index.size);
      low.set(v, index.get(v)!);
      stack.push(v);
      for (const { node: w } of edges.get(v)!) {
        if (!index.has(w)) visit(w);
        if (stack.includes(w)) low.set(v, Math.min(low.get(v)!, low.get(w)!));
      }
      if (low.get(v) !== index.get(v)) return;
      const nodes = new Set<string>();
      let w: string;
      do nodes.add((w = stack.pop()!));
      while (w !== v);
      const inner = [...nodes].flatMap((n) => edges.get(n)!.filter((e) => nodes.has(e.node)));
      const bad = inner.some((e) => e.wait);
      out.push({
        nodes,
        laws: laws.filter((l) => [...nodes].some((n) => by.get(n)!.includes(l))),
        ...(bad && { paradox: { nodes: [...nodes], items: [...new Set(inner.map((e) => e.law.item))].sort((a, b) => a - b) } }),
      });
    };
    for (const node of by.keys()) if (!index.has(node)) visit(node);
    return out;
  }
}

/** 规则主干里直接要求成立的关系。 */
const tops = (f: Form): Extract<Form, { t: 'pred' }>[] => (f.t === 'pred' ? [f] : f.t === 'and' ? f.fs.flatMap(tops) : []);

/** 规则依赖哪些关系和属性。wait：要等它全部算完，再多一个就可能不成立了（否定、至多几个、合计，“每个……”说的是哪些）。 */
function dependencies(rule: Rule): { node: string; wait: boolean }[] {
  const out: { node: string; wait: boolean }[] = [];
  const term = (t: Term, wait: boolean): void => {
    if (t.t === 'attr') {
      out.push({ node: t.f, wait });
      term(t.x, wait);
    } else if (t.t === 'calc') {
      term(t.a, wait);
      term(t.b, wait);
    } else if (t.t === 'agg') {
      form(t.f, true);
      if (t.of) term(t.of, true);
    }
  };
  const form = (f: Form, wait: boolean): void => {
    switch (f.t) {
      case 'pred':
        out.push({ node: nodeOf(f.p, f.done), wait });
        f.xs.forEach((x) => term(x, wait));
        return;
      case 'has': out.push({ node: f.f, wait }); return term(f.x, wait);
      case 'isa': return term(f.x, wait);
      case 'cmp': term(f.a, wait); return term(f.b, wait);
      case 'not': return form(f.f, true);
      case 'and':
      case 'or': return f.fs.forEach((x) => form(x, wait));
      // 推荐的人都是会员：会员只会越来越多，这句话成立了就不会再变；推荐的人多一个，却可能把它推翻
      case 'all': form(f.when, true); return form(f.f, wait);
      case 'num': {
        const w = wait || f.op !== '>=';
        form(f.when, w);
        return form(f.f, w);
      }
      default:
    }
  };
  form(rule.body, false);
  const { head } = rule;
  if (head.t === 'pred') head.xs.forEach((x) => term(x, false));
  else if (head.t === 'attr') {
    term(head.x, false);
    if (head.val) term(head.val, false);
  }
  return out;
}

function order(a: V, b: V): number {
  if (a[0] === '#') return ratOf(a).cmp(ratOf(b));
  if (a[0] === '@') return Number(a.slice(1)) - Number(b.slice(1));
  return a < b ? -1 : a > b ? 1 : 0;
}

function calc(op: '+' | '-' | '*' | '/', a: V, b: V): V | undefined {
  if (a[0] === '@' || b[0] === '@') {
    const day = (v: V) => Rat.of(v.slice(1));
    if (a[0] === '@' && b[0] === '@') return `#${day(a).sub(day(b))}`;
    const n = op === '+' ? day(a).add(day(b)) : day(a).sub(day(b));
    return n.isInt ? `@${n}` : undefined;
  }
  const [x, y] = [ratOf(a), ratOf(b)];
  if (op === '/' && y.sign === 0) return undefined;
  return `#${{ '+': () => x.add(y), '-': () => x.sub(y), '*': () => x.mul(y), '/': () => x.div(y) }[op]()}`;
}

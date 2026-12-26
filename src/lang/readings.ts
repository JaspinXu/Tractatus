/**
 * 结构上的歧义。
 *
 * 有些句子只有一棵语法树，读的人却会分成两派：“Every order is not refundable” 是一个都不能退，还是不都能退？
 * 别的受控语言在这里立一条规矩，替作者选一种；不知道这条规矩的人就被误导了。
 * 这里把每一种读法都展开成单独的 AST，交给后面去数：读得通的不止一种，就退回给作者选。
 */
import { mapNP, NEGATED, negate } from './build.ts';
import type { Ast, Cond, Mode, Noun, NP, RuleAst } from './types.ts';

export interface Reading {
  ast: Ast;
  /** 哪一类歧义；没有就是原句本来的样子。 */
  code?: string;
}

/** 一处改写的结果。hoist：要提到句首（For every …）的东西。 */
interface V<T> {
  v: T;
  code?: string;
  hoist?: NP[];
}
/**
 * new（a / 某）站在哪里：
 *   intro  条件里，可以引入一样东西，整句话都能指回它；
 *   concl  结论里；
 *   fixed  在否定、量词、计数的管辖之下，引入谁说不清。
 */
type Pos = 'intro' | 'concl' | 'fixed';

type Many = Extract<Cond, { t: 'and' }> | Extract<Cond, { t: 'or' }>;

const MAX = 24;

function product<T>(xs: V<T>[][]): V<T[]>[] {
  let out: V<T[]>[] = [{ v: [] }];
  for (const x of xs) {
    out = out.flatMap((a) => x.map((b) => join(a, b, [...a.v, b.v])));
    if (out.length > MAX) out.length = MAX;
  }
  return out;
}
function join<T>(a: V<unknown>, b: V<unknown>, v: T): V<T> {
  const hoist = [...(a.hoist ?? []), ...(b.hoist ?? [])];
  return { v, code: a.code ?? b.code, ...(hoist.length && { hoist }) };
}
const each = <T, R>(xs: V<T>[], f: (x: T) => R): V<R>[] => xs.map((x) => ({ ...x, v: f(x.v) }));

export const root = (x: NP): NP => (x.t === 'attr' || x.t === 'part' ? root(x.of) : x);
/** 换掉最里面的那个名词短语，外面的“……的总额”保留。 */
const reroot = (x: NP, y: NP): NP => (x.t === 'attr' || x.t === 'part' ? { ...x, of: reroot(x.of, y) } : y);

const quantified = (x: NP) => {
  const r = root(x);
  return r.t === 'each' || r.t === 'none' || r.t === 'notall' || r.t === 'count' ? r.t : undefined;
};

/** 一个条件里直接出现的名词短语，按说出来的先后。 */
function fields(c: Cond): NP[] {
  switch (c.t) {
    case 'pred': return (c.order ?? c.args.map((_, i) => i)).map((i) => c.args[i]);
    case 'cmp': return [c.a, c.b];
    case 'isa': return [c.a];
    case 'has': return [c.of];
    case 'there': return [c.np];
    default: return [];
  }
}
function refill(c: Cond, xs: NP[]): Cond {
  switch (c.t) {
    case 'pred': {
      const args = [...c.args];
      (c.order ?? xs.map((_, i) => i)).forEach((i, k) => (args[i] = xs[k]));
      return { ...c, args };
    }
    case 'cmp': return { ...c, a: xs[0], b: xs[1] };
    case 'isa': return { ...c, a: xs[0] };
    case 'has': return { ...c, of: xs[0] };
    case 'there': return { ...c, np: xs[0] };
    default: return c;
  }
}

const plain = (n: { noun: Noun; rel?: Cond }) => ({ noun: n.noun, ...(n.rel && { rel: n.rel }) });
const both = (a: Cond | undefined, b: Cond): Cond => (a ? { t: 'and', xs: [...(a.t === 'and' ? a.xs : [a]), b] } : b);
/** 有一个 N，使得 c（c 里第 i 个位置就是它）。 */
const thereIs = (n: { noun: Noun; rel?: Cond }, c: Cond, i: number, count?: { op: '>='; n: string }): Cond => {
  const hole = refill(c, fields(c).map((x, k) => (k === i ? reroot(x, { t: 'gap' }) : x)));
  const rel = both(n.rel, hole);
  return { t: 'there', np: count ? { t: 'count', ...count, noun: n.noun, rel } : { t: 'new', noun: n.noun, rel } };
};
const tight = (c: Cond): Cond => {
  const { loose: _, ...rest } = c;
  return rest as Cond;
};

export class Expand {
  private letters = [...'ABCDEFGH'];
  constructor(used: string) { this.letters = this.letters.filter((l) => !used.includes(`"letter":"${l}"`)); }

  /** 提到句首：For every order A, … the order … */
  private wide(x: Extract<NP, { t: 'new' }>, taken: (n: Noun) => boolean): { ref: NP; hoist: NP } {
    if (x.letter) return { ref: { t: 'ref', letter: x.letter }, hoist: x };
    if (!taken(x.noun)) return { ref: { t: 'ref', noun: x.noun }, hoist: { t: 'each', ...plain(x) } };
    const letter = this.letters.shift() ?? 'Z';
    return { ref: { t: 'ref', letter }, hoist: { t: 'new', letter, ...plain(x) } };
  }

  /** 名词短语自己的定语从句里也可能有歧义。 */
  private np(x: NP, pos: Pos): V<NP>[] {
    if (x.t === 'attr' || x.t === 'part') return each(this.np(x.of, pos), (of) => ({ ...x, of }));
    if (x.t === 'calc') return each(product(x.xs.map((y) => this.np(y, pos))), (xs) => ({ ...x, xs }));
    if (x.t === 'agg' && x.such) return each(this.cond(x.such, 'fixed'), (such) => ({ ...x, such }));
    if (!('rel' in x) || !x.rel) return [{ v: x }];
    const inner: Pos =
      x.t === 'new' ? (pos === 'concl' ? 'intro' : pos) : (x.t === 'each' || x.t === 'none') && pos === 'concl' ? 'intro' : x.t === 'which' || x.t === 'howmany' ? 'intro' : 'fixed';
    return each(this.cond(x.rel, inner), (rel) => ({ ...x, rel }));
  }

  cond(c: Cond, pos: Pos): V<Cond>[] {
    switch (c.t) {
      case 'and':
      case 'or': {
        const flat = this.crossed(c);
        if (flat) return flat.flatMap((v) => each(this.cond(v.v, pos), (x) => x).map((y) => join(v, y, y.v)));
        return each(product(c.xs.map((x) => this.cond(x, pos))), (xs) => ({ ...c, xs }));
      }
      case 'such': return each(product([c.when ? this.cond(c.when, 'fixed') : [{ v: null }], this.cond(c.body, 'fixed')] as V<Cond | null>[][]), ([when, body]) => ({ ...c, ...(when && { when }), body: body! }));
      case 'nor': return each(product(c.xs.map((x) => this.cond(x, pos))), (xs) => ({ ...c, xs }));
      case 'mixed': return groupings(c.xs, c.ops).flatMap((g) => this.cond(g, pos).map((y) => ({ ...y, code: 'and-or' })));
      case 'apply': {
        const subj = pos === 'concl' && root(c.subj).t === 'new'
          ? [{ v: reroot(c.subj, { t: 'each', ...plain(root(c.subj) as Extract<NP, { t: 'new' }>) }), code: 'bare-a' }]
          : this.np(c.subj, pos);
        return product<NP | Cond>([subj, this.cond(c.body, pos === 'concl' ? 'fixed' : pos)]).map((x) => ({ ...x, v: { ...c, subj: x.v[0] as NP, body: x.v[1] as Cond } }));
      }
      default: return this.clause(c, pos);
    }
  }

  private clause(c: Cond, pos: Pos): V<Cond>[] {
    const xs = fields(c);
    const q = xs.map(quantified);
    const again = (code: string, ...cs: Cond[]) => cs.flatMap((x) => this.cond(x, pos).map((y) => ({ ...y, code })));

    // Every … not …：一个都不，还是不都？
    if (c.loose && q[0] === 'each') {
      const e = root(xs[0]) as Extract<NP, { t: 'each' }>;
      const yes = tight(c.t === 'cmp' ? { ...c, op: NEGATED[c.op] } : negate(c)!);
      const put = (t: 'none' | 'notall') => refill(yes, [reroot(xs[0], { t, ...plain(e) }), ...xs.slice(1)]);
      return again('every-not', put('none'), put('notall'));
    }

    // 双重否定：Ann does not place no order，有人当肯定，有人当加强的否定
    const neg = 'neg' in c && !!c.neg;
    const first = q.indexOf('none');
    const no = neg ? q.findIndex((x, k) => x === 'none' && k > 0) : q.findIndex((x, k) => x === 'none' && k > first);
    if (c.t !== 'there' && no > 0) {
      const obj = root(xs[no]) as Extract<NP, { t: 'none' }>;
      const some: NP = { t: 'count', op: '>=', n: '1', ...plain(obj) };
      const put = (o: NP, s?: 'each' | 'none') => tight(refill(neg ? negate(c)! : c, xs.map((x, m) => (m === no ? reroot(x, o) : m === first && s ? reroot(x, { t: s, ...plain(root(x) as typeof obj) }) : x))));
      return again('double-not', ...(neg ? [put(some), put(obj)] : [put(some, 'each'), put(some, 'none')]));
    }

    // Ann does not place every order：漏了几个，还是一个都没有？
    const every = q.findIndex((x, k) => x === 'each' && k > 0);
    if (c.t === 'pred' && c.neg && every > 0) {
      const e = root(xs[every]) as Extract<NP, { t: 'each' }>;
      const some = thereIs(e, tight(c), every, { op: '>=', n: '1' });
      return again('not-every', some, tight(refill(negate(c)!, xs.map((x, m) => (m === every ? reroot(x, { t: 'none', ...plain(e) }) : x)))));
    }

    // At least 2 judges score every entry：先数人，还是先看每一篇？
    const i = q.findIndex((x) => x === 'count');
    const j = q.findIndex((x, k) => k > i && (x === 'each' || x === 'count'));
    if (c.t !== 'there' && i >= 0 && j > i && !q.slice(0, i).some(Boolean)) {
      const a = root(xs[i]) as Extract<NP, { t: 'count' }>;
      const b = root(xs[j]) as Extract<NP, { t: 'each' }> | Extract<NP, { t: 'count' }>;
      const swap = (k: number, y: NP) => refill(c, xs.map((x, m) => (m === k ? reroot(x, y) : x)));
      const linear: Cond = { t: 'there', np: { ...a, rel: both(a.rel, swap(i, { t: 'gap' })) } };
      const other: Cond = b.t === 'count' ? { t: 'there', np: { ...b, rel: both(b.rel, swap(j, { t: 'gap' })) } } : { t: 'there', np: { t: 'none', ...plain(b), rel: both(b.rel, flipCount(swap(j, { t: 'gap' }), i, a)) } };
      return again('scope', linear, other);
    }

    // a / 某 出现在不能引入东西的地方
    for (let k = 0; k < xs.length; k++) {
      const r = root(xs[k]);
      if (r.t !== 'new' || c.t === 'there') continue;
      const under = pos === 'fixed' || ('neg' in c && c.neg && k > 0) || q.slice(0, k).some(Boolean);
      if (pos === 'concl' && k === 0) return again('bare-a', refill(c, [reroot(xs[0], { t: 'each', ...plain(r) }), ...xs.slice(1)]), thereIs(r, c, 0));
      if (pos !== 'concl' && !under) continue;
      const put = (y: NP, neg?: boolean) => {
        const d = refill(c, xs.map((x, m) => (m === k ? reroot(x, y) : x)));
        return neg ? tight(negate(d)!) : d;
      };
      // 否定句里的 “a”：一个都没有
      const narrow = 'neg' in c && c.neg && k > 0 ? put({ t: 'none', ...plain(r) }, true) : put({ t: 'count', op: '>=', n: '1', ...plain(r) });
      const code = q.slice(0, k).includes('each') ? 'scope-each' : 'scope-a';
      if (pos === 'concl') return under ? again(code, narrow, thereIs(r, c, k)) : this.cond(narrow, pos);
      const w = this.wide(r, (n) => xs.some((x, m) => m !== k && 'noun' in root(x) && JSON.stringify((root(x) as { noun: Noun }).noun) === JSON.stringify(n)));
      return [
        ...again(code, narrow),
        ...this.cond(put(w.ref), pos).map((y) => ({ ...y, code, hoist: [w.hoist, ...(y.hoist ?? [])] })),
      ];
    }
    return each(product(xs.map((x) => this.np(x, pos))), (ys) => refill(c, ys));
  }

  /** “A 或 B 且 C”跨了主语：某顾客是会员或提交某订单，且该订单延误。 */
  private crossed(c: Many): V<Cond>[] | null {
    const k = c.xs.findIndex((x) => x.t === 'apply' && (x.body.t === 'and' || x.body.t === 'or') && x.body.t !== c.t);
    if (k < 0) return null;
    const a = c.xs[k] as Extract<Cond, { t: 'apply' }>;
    const body = a.body as Many;
    const r = root(a.subj);
    const w = r.t === 'new' ? this.wide(r, () => false) : undefined;
    if (!w && (quantified(a.subj) || r.t === 'gap')) return null;
    const subj = w ? reroot(a.subj, w.ref) : a.subj;
    const parts = body.xs.map((b): Cond => ({ t: 'apply', subj, body: b }));
    const xs = [...c.xs.slice(0, k), ...parts, ...c.xs.slice(k + 1)].map(simple);
    const ops = [...c.xs.slice(0, k).map(() => c.t), ...body.xs.slice(1).map(() => body.t), ...c.xs.slice(k + 1).map(() => c.t)] as ('and' | 'or')[];
    return groupings(xs, ops).map((v) => ({ v, code: 'and-or', ...(w && { hoist: [w.hoist] }) }));
  }
}

/** apply 只有一个谓语时，把主语放回去。 */
function simple(c: Cond): Cond {
  if (c.t !== 'apply') return c;
  const b = c.body;
  const put = (x: NP): NP => (x.t === 'gap' ? c.subj : x.t === 'attr' ? { ...x, of: put(x.of) } : x);
  const xs = fields(b);
  return b.t === 'pred' || b.t === 'cmp' || b.t === 'isa' || b.t === 'has' ? refill(b, [put(xs[0]), ...xs.slice(1)]) : c;
}

/** 两种分组：先“且”后“或”，先“或”后“且”。 */
function groupings(xs: Cond[], ops: ('and' | 'or')[]): Cond[] {
  const by = (outer: 'and' | 'or'): Cond => {
    const inner = outer === 'or' ? 'and' : 'or';
    const groups: Cond[][] = [[xs[0]]];
    ops.forEach((o, i) => (o === outer ? groups.push([xs[i + 1]]) : groups.at(-1)!.push(xs[i + 1])));
    return { t: outer, xs: groups.map((g) => (g.length > 1 ? { t: inner, xs: g } : g[0])) };
  };
  return [by('or'), by('and')];
}

/** “每一篇都有至少 2 个评委打分”＝“没有哪一篇只有少于 2 个评委打分”。 */
function flipCount(c: Cond, i: number, a: Extract<NP, { t: 'count' }>): Cond {
  return refill(c, fields(c).map((x, k) => (k === i ? reroot(x, { ...a, op: NEGATED[a.op] }) : x)));
}

/** 一句话的所有读法。只有一种时就是它自己。 */
export function readings(ast: Ast): Reading[] {
  if (ast.t === 'ask' && ast.c) return new Expand(JSON.stringify(ast)).cond(ast.c, 'intro').filter((v) => !v.hoist).map((v) => ({ ast: { ...ast, c: v.v }, code: v.code }));
  if (ast.t !== 'rule') return [{ ast }];
  const e = new Expand(JSON.stringify(ast));
  type Item = { k: 'if' | 'unless'; c: Cond } | { k: 'then'; mode: Mode; c: Cond };
  const items: Item[] = [
    ...(ast.if ? [{ k: 'if' as const, c: ast.if }] : []),
    ...ast.then.map((x) => ({ k: 'then' as const, ...x })),
    ...(ast.unless ? [{ k: 'unless' as const, c: ast.unless }] : []),
  ];
  const all = product(items.map((x): V<Item>[] => each(x.k === 'then' ? commands(e, x.mode, x.c) : e.cond(x.c, 'intro'), (c) => ({ ...x, c }))));
  return all.map(({ v, code, hoist }) => {
    const { if: _, unless: __, ...rest } = ast;
    const out: RuleAst = { ...rest, then: v.filter((x) => x.k === 'then').map(({ mode, c }) => ({ mode, c })) };
    if (hoist) out.all = [...(ast.all ?? []), ...hoist];
    for (const x of v) if (x.k !== 'then') out[x.k] = x.c;
    return { ast: out, code };
  });
}

/**
 * “If an order is damaged or the order is late, then …”：在“或”的一支里引出来的东西，别处又指回它。
 * 只当作这一支里的“有一个”就说不通，能说通的只有一种：整句话都在说它。把它提到句首。
 */
export function shared(ast: RuleAst, noun: Noun | undefined, letter: string | undefined): RuleAst | null {
  if (!ast.if) return null;
  let found: Extract<NP, { t: 'new' }> | undefined;
  const same = (x: NP) => x.t === 'new' && (letter ? x.letter === letter : !!noun && !x.letter && x.noun.kind === noun.kind && x.noun.prop === noun.prop);
  const ref = (): NP => (letter ? { t: 'ref', letter } : { t: 'ref', noun: noun! });
  const go = (c: Cond, inOr: boolean): Cond => {
    if (c.t === 'or') return { ...c, xs: c.xs.map((x) => go(x, true)) };
    if (c.t === 'and') return { ...c, xs: c.xs.map((x) => go(x, inOr)) };
    if (!inOr || found || c.t === 'such' || c.t === 'nor' || c.t === 'mixed') return c;
    const extra: Cond[] = [];
    const out = mapNP(c, (x) => {
      if (found || !same(x)) return undefined;
      found = x as Extract<NP, { t: 'new' }>;
      if (found.rel) extra.push(mapNP(found.rel, (y) => (y.t === 'gap' ? ref() : undefined)));
      return ref();
    });
    return extra.length ? { t: 'and', xs: [...extra, out] } : out;
  };
  const cond = go(ast.if, false);
  if (!found) return null;
  const each: NP = letter ? { t: 'new', noun: found.noun, letter } : { t: 'each', noun: found.noun };
  return { ...ast, all: [...(ast.all ?? []), each], if: cond };
}

/** 吩咐做事时的 “an order that is damaged”：不要退任何一个是清楚的；退“一个”是哪一个，说不清。 */
function commands(e: Expand, mode: Mode, c: Cond): V<Cond>[] {
  if (mode !== 'do' || c.t !== 'pred') return e.cond(c, 'concl');
  const k = c.args.findIndex((x) => root(x).t === 'new');
  if (k < 0) return e.cond(c, 'concl');
  const r = root(c.args[k]) as Extract<NP, { t: 'new' }>;
  if (!c.neg) return [{ v: c }];
  const ref: NP = r.letter ? { t: 'ref', letter: r.letter } : { t: 'ref', noun: r.noun };
  const hoist: NP = r.letter ? r : { t: 'each', ...plain(r) };
  return e.cond({ ...c, args: c.args.map((x, i) => (i === k ? reroot(x, ref) : x)) }, 'concl').map((y) => ({ ...y, hoist: [hoist, ...(y.hoist ?? [])] }));
}

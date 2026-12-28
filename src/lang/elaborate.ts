/**
 * 落实：AST → 逻辑式。
 *
 * 做四件事：查类型（什么能和什么发生关系，2.0141）；定指代（the order 指谁，只能有一个答案）；
 * 按说出来的先后排量词的辖域；把“不同的记号，不同的东西”（5.53）写成显式的不等。
 * 每一步遇到说不清的地方都抛 Fault，绝不猜。
 */
import { NEGATED, root } from './build.ts';
import { Fault } from './fault.ts';
import { DAY, sameType, YOU, type Lexicon } from './lexicon.ts';
import { Rat } from './rational.ts';
import type { AskAst, Ast, Claim, Cond, Form, Id, Mode, Noun, NP, Op, RuleAst, Sense, Term, Type, Var } from './types.ts';

const TRUE: Form = { t: 'true' };

/** 合取，去掉空的，摊平嵌套。 */
export function and(...fs: Form[]): Form {
  const out: Form[] = [];
  const autos = new Set<string>();
  for (const f of fs.flatMap((x) => (x.t === 'and' ? x.fs : [x]))) {
    if (f.t === 'true') continue;
    if (f.t === 'cmp' && f.auto) {
      const key = [f.a, f.b].map((x) => JSON.stringify(x)).sort().join();
      if (autos.has(key)) continue;
      autos.add(key);
    }
    out.push(f);
  }
  return out.length === 0 ? TRUE : out.length === 1 ? out[0] : { t: 'and', fs: out };
}
/** “不同的记号，不同的东西”带来的不等，不是作者写的。 */
export const isAuto = (f: Form): boolean => f.t === 'cmp' && !!f.auto;
export function or(...fs: Form[]): Form {
  const out = fs.flatMap((f) => (f.t === 'or' ? f.fs : [f]));
  return out.length === 1 ? out[0] : { t: 'or', fs: out };
}
/**
 * 否定，并一直推到最里层。比较的否定就是相反的比较：“不低于”和“不是低于”是一回事
 * （缺了数据时两者都不成立，不会因为不知道就下结论）。
 */
/** 可能算不出来的：一个也没有时的最大、最小，除数可能是 0 的除法。 */
export const empty = (t: Term): boolean => (t.t === 'agg' ? t.op === 'max' || t.op === 'min' : t.t === 'calc' ? empty(t.a) || empty(t.b) || (t.op === '/' && t.b.t !== 'val') : t.t === 'attr' && empty(t.x));

export function not(f: Form): Form {
  switch (f.t) {
    case 'not': return f.f;
    case 'num':
      // 不是恰好 n 个：少于，或者多于
      if (f.op === '=') return or(count({ ...f, op: '<' }), count({ ...f, op: '>' }));
      return count({ ...f, op: NEGATED[f.op] });
    case 'all': {
      const g = every(f);
      return g.t === 'and' ? not(g) : { t: 'num', v: f.v, kind: f.kind, when: (g as typeof f).when, f: not((g as typeof f).f), op: '>=', n: '1' };
    }
    // 除非该顾客提交的订单的最大总额超过 50：一个订单也没有的，说不上超过，也说不上不超过；“除非”没有成立，就只能照原样说“不是超过”
    case 'cmp': return f.auto || empty(f.a) || empty(f.b) ? { t: 'not', f } : { ...f, op: NEGATED[f.op] };
    case 'or': return and(...f.fs.map(not));
    // “不同的东西”是谈论这几样东西的前提，不跟着一起否定
    case 'and': return f.fs.some(isAuto) ? { t: 'not', f } : or(...f.fs.map(not));
    default: return { t: 'not', f };
  }
}
/** 不带单位的零，跟着另一边的单位走。 */
function nil(x: Out, other: Type): Out {
  const zero = x.x.t === 'val' && x.x.v.t === 'num' && x.x.v.n === '0' && !x.x.v.unit && !x.x.v.pct;
  return zero && other.k === 'num' && other.dim ? { ...x, x: { t: 'val', v: { t: 'num', n: '0', unit: other.dim, ...(other.per && { per: other.per }) } }, type: other } : x;
}
/**
 * 不相同的那两样东西，是不是在这半句话的同一个关系里碰面。
 * “或”的一支里自己已经写着“不是同一个”，就不用再说：O1 延误，或买家推荐小博。买家就是小博时，O1 还是得延误。
 */
function meets(x: Form, apart: Form): boolean {
  if (apart.t !== 'cmp') return false;
  const ends = (c: Extract<Form, { t: 'cmp' }>) => [c.a, c.b].map((y) => JSON.stringify(y)).sort().join();
  switch (x.t) {
    case 'pred': return [apart.a, apart.b].every((s) => x.xs.some((y) => JSON.stringify(y) === JSON.stringify(s)));
    case 'not': return meets(x.f, apart);
    case 'and': return x.fs.some((y) => meets(y, apart)) && !x.fs.some((y) => isAuto(y) && y.t === 'cmp' && ends(y) === ends(apart));
    case 'or': return x.fs.some((y) => meets(y, apart));
    case 'all':
    case 'num': return meets(x.when, apart) || meets(x.f, apart);
    default: return false;
  }
}
/**
 * 每个顾客都是会员且推荐小安：小安推荐不了自己，可是她照样得是会员。
 * 所以“不是小安”只跟着“推荐小安”这半句，不管另外半句；不拆开，这句话就永远不成立。
 */
function every(all: Extract<Form, { t: 'all' }>): Form {
  const free = others(all.f);
  if (free) return every({ ...all, f: free });
  const { v, kind, when, f } = all;
  const spare = spared(f, v);
  if (spare && !JSON.stringify(when).includes(JSON.stringify(spare))) return { ...all, when: and(when, spare) };
  const parts = f.t === 'and' ? f.fs : [f];
  const autos = parts.filter((x) => isAuto(x) && JSON.stringify(x).includes(`{"t":"var","v":"${v}"}`));
  if (!autos.length) return all;
  const groups = new Map<string, { own: Form[]; fs: Form[] }>();
  for (const x of parts.filter((y) => !autos.includes(y))) {
    const own = autos.filter((a) => meets(x, a));
    const key = JSON.stringify(own);
    groups.set(key, { own, fs: [...(groups.get(key)?.fs ?? []), x] });
  }
  return and(...[...groups.values()].map(({ own, fs }): Form => ({ t: 'all', v, kind, when: and(when, ...own), f: and(...fs) })));
}

/**
 * 每个员工都帮助小安的上级，或帮助小博：小博要是正好就是小安的上级，哪一支说的都是他自己，这句话就没有说到他，不能怪他两样都没做到。
 * 两支说的是不同的名字，总有一支说得到，就不用提。
 */
function spared(f: Form, v: string): Form | undefined {
  if (f.t !== 'or') return undefined;
  const own = f.fs.map((x) => pieces(x).filter((y): y is Extract<Form, { t: 'cmp' }> => isAuto(y) && JSON.stringify(y).includes(`{"t":"var","v":"${v}"}`)));
  if (own.some((x) => !x.length)) return undefined;
  const named = new Set(own.flatMap((x) => (x.length === 1 ? [x[0].a, x[0].b].flatMap((y) => (y.t === 'obj' ? [y.id] : [])) : [])));
  return named.size > 1 ? undefined : or(...own.map((x) => and(...x)));
}

/**
 * 每个顾客都没有推荐小安，或是会员：小安推荐不了自己，“没有推荐小安”在她身上本来就成立，不能反过来要她是会员。
 * 所以说到每一个的时候，“或”里“没有……”那一支带着的“不是小安”提到外面去，说的就是小安以外的每一个；
 * 那一支要是说了两样（既没有推荐小安，也没有推荐小博），就分成两条，各管各的。
 */
function others(f: Form): Form | undefined {
  if (f.t !== 'or') return undefined;
  const apart: Form[] = [];
  const ways = f.fs.map((x) => {
    const own = x.t === 'and' ? x.fs.filter(isAuto) : [];
    const rest = x.t === 'and' ? x.fs.filter((y) => !isAuto(y)) : [];
    if (!own.length || !rest.length || !rest.every((y) => y.t === 'not')) return [x];
    apart.push(...own);
    return rest;
  });
  return apart.length ? and(...apart, ...ways.reduce<Form[][]>((out, xs) => out.flatMap((a) => xs.map((x) => [...a, x])), [[]]).map((fs) => or(...fs))) : undefined;
}

/** 条件里已经说了该顾客不是小安，结论里就不用再带着“不是小安”。 */
function given(premise: Form, f: Form): Form {
  const pair = (x: Extract<Form, { t: 'cmp' }>) => [x.a, x.b].map((y) => JSON.stringify(y)).sort().join();
  const known = new Set(pieces(premise).flatMap((x) => (x.t === 'cmp' && x.op === '!=' ? [pair(x)] : [])));
  if (!known.size) return f;
  const go = (x: Form): Form =>
    x.t === 'and' ? and(...x.fs.filter((y) => !(isAuto(y) && known.has(pair(y as Extract<Form, { t: 'cmp' }>)))).map(go))
    : x.t === 'or' ? { ...x, fs: x.fs.map(go) } : x;
  return go(f);
}

/** 列在一起的几条结论里，“没有延误的订单损坏”和“每个延误的订单都不损坏”是一回事，写成同一个样子。 */
const swept = (f: Form): Form =>
  f.t === 'num' && f.op === '<=' && f.n === '0' && f.f.t !== 'true' ? swept({ t: 'all', v: f.v, kind: f.kind, when: f.when, f: not(f.f) }) : f.t === 'all' ? { ...f, f: swept(f.f) } : f;

/** 里里外外的“每个”都这样拆开。结论最外层的“每个”是对整句话说的，提到句首时另有办法（claim），不在这里。 */
const settled = <T>(x: T): T => {
  if (!x || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(settled) as T;
  const y = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, settled(v)])) as T;
  return (y as Form).t === 'all' ? (every(y as Extract<Form, { t: 'all' }>) as T) : y;
};

/** 个数是整数：“超过 2 个”就是“至少 3 个”，写成同一个样子。 */
export function count(f: Extract<Form, { t: 'num' }>): Form {
  const n = BigInt(f.n);
  if (f.op === '>') return { ...f, op: '>=', n: `${n + 1n}` };
  if (f.op === '<') return { ...f, op: '<=', n: `${n - 1n}` };
  if (f.op === '=' && n === 0n) return { ...f, op: '<=' };
  if (f.op === '!=') return n === 0n ? { ...f, op: '>=', n: '1' } : or(count({ ...f, op: '<' }), count({ ...f, op: '>' }));
  return f;
}

/** ~~1 是展开读法时起的，原话里它就在前面：用名词也指得到它，和没起字母的一样。 */
const label = (letter: string | undefined): { letter?: string; tag?: string } => (!letter ? {} : letter.startsWith('~~') ? { tag: letter } : { letter });
/** 作者自己写的字母，呈现时沿用；展开读法时临时起的（~1）不用。 */
const own = (letter: string | undefined) => (letter && !letter.startsWith('~') ? { letter } : {});

/** 说两个称呼指的是同一样东西。 */
const same = (f: Form): boolean => f.t === 'cmp' && f.op === '=' && [f.a, f.b].every((x) => x.t === 'var' || x.t === 'obj');

interface Ref {
  v: string;
  kind: Id;
  noun: Noun;
  letter?: string;
  /** 展开读法时起的字母（~~1）。原话里它就在前面，所以“该顾客”也能指它。 */
  tag?: string;
  /** 还能不能指到：在“或”的一支里引入的东西，出了这一支就指不到了。 */
  live: boolean;
  /** 展开读法时提到前面来的量词。原话里它在后面，“该订单”不能指它。 */
  hidden?: true;
}

interface Quant {
  t: 'all' | 'num';
  v: string;
  kind: Id;
  when: Form;
  neg?: boolean;
  op?: Op;
  n?: string;
}

/** 名词短语落实后的样子。pre：引入它时顺带说的话。 */
interface Out {
  x: Term;
  type: Type;
  q?: Quant;
  pre: Form[];
  /** “……的总额”里最里面的那样东西。 */
  base?: { x: Term; kind: Id };
}

interface Cx {
  /** 新引入的东西记到哪里；null 表示这里不许引入。 */
  bind: Var[] | null;
  gap?: { x: Term; type: Type; base?: Out['base']; attr?: Id };
  /** 这里的“每个”会变成整句话的全称，它的定语里可以引入东西。 */
  top?: boolean;
  /** 不会是这几样（见 refer）。 */
  beside?: Set<string>;
}

class Elab {
  readonly lex: Lexicon;
  private refs: Ref[] = [];
  /** 说过的“……的买家”。 */
  private roles: Extract<Term, { t: 'attr' }>[] = [];
  private n = 0;
  /** 疑问词问的那个东西。 */
  free?: Var;
  private asking: boolean;

  constructor(lex: Lexicon, asking = false) {
    this.lex = lex;
    this.asking = asking;
  }

  private fresh() { return `x${++this.n}`; }
  private gapVar(cx: Cx) { return cx.gap?.x.t === 'var' ? cx.gap.x.v : undefined; }
  private isObj(t: Type): t is { k: 'obj'; kind: Id } { return t.k === 'obj'; }

  introduce(noun: Noun, letter: string | undefined, rel: Cond | undefined, cx: Cx, bind: Var[]): Out {
    const v = this.fresh();
    const x: Term = { t: 'var', v };
    const pre: Form[] = [];
    if (this.lex.kinds.get(noun.kind)?.value) throw new Fault('value-as-thing', { word: noun });
    // “每个……”只在它那半句话里，管不到外面引出来的东西
    for (const r of this.refs) if (r.live && !this.bound.has(r.v) && this.lex.overlap(r.kind, noun.kind)) pre.push({ t: 'cmp', op: '!=', a: x, b: { t: 'var', v: r.v }, auto: true });
    bind.push({ v, kind: noun.kind, noun, ...own(letter) });
    this.refs.push({ v, kind: noun.kind, noun, ...label(letter), live: true });
    if (noun.prop) pre.push({ t: 'pred', p: noun.prop, xs: [x] });
    const type: Type = { k: 'obj', kind: noun.kind };
    const base = { x, kind: noun.kind };
    if (rel) pre.push(this.cond(rel, { ...cx, gap: { x, type, base }, top: false }));
    return { x, type, pre, base };
  }

  /** beside：同一个关系里别的位置上的东西。记号不同，指的就不同（5.53），所以“没有顾客推荐该顾客”里的“该顾客”是前面说过的另一位。 */
  private refer(noun: Noun | undefined, letter: string | undefined, beside?: Set<string>): Out {
    const same = this.refs.filter((r) => (letter ? r.letter === letter || r.tag === letter : r.noun.kind === noun!.kind && r.noun.prop === noun!.prop));
    let live = same.filter((r) => r.live && !(r.hidden && !letter) && !beside?.has(r.v));
    // “该订单”叫的是没起字母的那个；起了字母的就用字母叫
    if (!letter && live.some((r) => !r.letter)) live = live.filter((r) => !r.letter);
    // 前面还有一位黄金顾客、一位会员，“该顾客”说的也可能是他们
    // 只有那一位时，就是他：“如果某黄金顾客提交某订单，则感谢该顾客”
    if (!letter && !noun!.prop && (live.length || !same.some((r) => r.live))) live.push(...this.refs.filter((r) => r.live && !r.letter && !live.includes(r) && !beside?.has(r.v) && this.lex.isa(r.kind, noun!.kind)));
    // 用大类的名字指过去时，“该订单的买家”也是一位顾客
    const loose = live.length === 1 && !letter && !same.includes(live[0]) && this.roles.some((t) => { const { type } = this.lex.attrs.get(t.f)!; return type.k === 'obj' && this.lex.isa(type.kind, noun!.kind); });
    // No customer may report a customer's sponsor to the customer：是告状的那位，还是有担保人的那位？
    const other = !letter && live.length === 1 && !!live[0].hidden && !!beside && same.some((r) => r.live && beside.has(r.v));
    if (live.length > 1 || loose || other) throw new Fault('two-referents', { noun: noun ?? live[0].noun, letter });
    if (!live.length && beside && same.some((r) => beside.has(r.v))) throw new Fault('not-itself', { noun });
    if (!live.length) throw new Fault(same.length ? 'out-of-reach' : 'no-referent', { noun, letter, have: this.refs.filter((r) => r.live).map((r) => ({ noun: r.noun, letter: r.letter })) });
    const x: Term = { t: 'var', v: live[0].v };
    return { x, type: { k: 'obj', kind: live[0].kind }, pre: [], base: { x, kind: live[0].kind } };
  }

  private quant(np: Extract<NP, { noun: Noun }> & { rel?: Cond }, cx: Cx, q: Pick<Quant, 't' | 'neg' | 'op' | 'n'>): Out {
    if (this.lex.kinds.get(np.noun.kind)?.value) throw new Fault('value-as-thing', { word: np.noun });
    const v = this.fresh();
    const x: Term = { t: 'var', v };
    const type: Type = { k: 'obj', kind: np.noun.kind };
    // 每个提交总额超过该顾客的额度的某订单的顾客：定语深处也可以指回正在说的这一位
    const me: Ref = { v, kind: np.noun.kind, noun: np.noun, live: true };
    this.refs.push(me);
    const when = and(...(np.noun.prop ? [{ t: 'pred', p: np.noun.prop, xs: [x] } as Form] : []), ...(np.rel ? [this.cond(np.rel, { bind: cx.top ? cx.bind : null, gap: { x, type, base: { x, kind: np.noun.kind } } })] : []));
    // “每个订单的费用是该订单的总额的 5%”：在这半句话里，“该订单”就是它
    if (q.t === 'all' || (q.op === '<=' && q.n === '0')) this.bound.add(v);
    else me.live = false;
    return { x, type, q: { ...q, v, kind: np.noun.kind, when }, pre: [], base: { x, kind: np.noun.kind } };
  }

  np(np: NP, cx: Cx): Out {
    switch (np.t) {
      case 'name': {
        const x: Term = { t: 'obj', id: np.id };
        const { kind } = this.lex.names.get(np.id)!;
        return { x, type: { k: 'obj', kind }, pre: [], base: { x, kind } };
      }
      case 'you': return { x: { t: 'you' }, type: YOU, pre: [] };
      case 'gap':
        if (!cx.gap) throw new Fault('cannot-read');
        return { ...cx.gap, pre: [] };
      case 'new':
        if (np.letter) {
          const old = this.refs.find((r) => r.letter === np.letter);
          if (old && (np.rel || old.noun.kind !== np.noun.kind || old.noun.prop !== np.noun.prop)) throw new Fault('letter-again', { letter: np.letter, ...(old.noun.kind !== np.noun.kind && { old: old.noun, noun: np.noun }) });
          if (old) return this.refer(undefined, np.letter);
        }
        if (!cx.bind) throw new Fault('cannot-introduce', { noun: np.noun });
        return this.introduce(np.noun, np.letter, np.rel, cx, cx.bind);
      case 'ref': return this.refer(np.noun, np.letter, cx.beside);
      case 'each': return this.quant(np, cx, { t: 'all' });
      case 'notall': return this.quant(np, { ...cx, top: false }, { t: 'all', neg: true });
      case 'none': return this.quant(np, cx, { t: 'num', op: '<=', n: '0' });
      case 'count':
        if (!/^\d+$/.test(np.n)) throw new Fault('whole-number', { n: np.n });
        return this.quant(np, { ...cx, top: false }, { t: 'num', op: np.op, n: np.n });
      case 'which':
      case 'howmany': {
        if (!this.asking || this.free) throw new Fault('which-outside');
        const list: Var[] = [];
        const out = this.introduce(np.noun, undefined, np.rel, cx, list);
        this.free = list[0];
        return out;
      }
      case 'attr': {
        const of = this.np(np.of, cx);
        const a = this.lex.attrs.get(np.attr)!;
        if (!this.isObj(of.type) || !this.lex.isa(of.type.kind, a.of)) throw new Fault('no-attribute', { attr: np.attr, type: of.type });
        // 至少 2 个员工的上级：两个员工可能是同一个上级，数的是谁？
        if (of.q?.t === 'num' && a.type.k === 'obj' && np.of.t === 'count' && !(of.q.op === '>=' && of.q.n === '1')) throw new Fault('count-what', { attr: np.attr, noun: np.of.noun, n: np.of.n });
        const x: Term = { t: 'attr', f: np.attr, x: of.x };
        this.roles.push(x);
        return { ...of, x, type: a.type };
      }
      case 'role': {
        // “该买家”：前面说过的那个买家。主人已经指不到的不算
        const ok = (t: Term): boolean => (t.t === 'attr' ? ok(t.x) : t.t !== 'var' || t.v === this.gapVar(cx) || this.refs.some((r) => r.v === t.v && r.live));
        const said = new Map(this.roles.filter((r) => r.f === np.attr && ok(r)).map((r) => [JSON.stringify(r), r]));
        if (said.size !== 1) throw new Fault('whose', { attr: np.attr, of: this.lex.attrs.get(np.attr)!.of });
        return { x: [...said.values()][0], type: this.lex.attrs.get(np.attr)!.type, pre: [] };
      }
      case 'const': return { x: { t: 'const', id: np.id }, type: this.lex.consts.get(np.id)!.type, pre: [] };
      case 'lit': return { x: { t: 'val', v: np.v }, type: this.lex.litType(np.v), pre: [] };
      case 'part': {
        const of = this.np(np.of, cx);
        if (of.type.k !== 'num') throw new Fault('not-a-number', { type: of.type });
        return { ...of, x: { t: 'calc', op: '*', a: of.x, b: { t: 'val', v: { t: 'num', n: np.n, pct: true } } } };
      }
      case 'calc': {
        const xs = np.xs.map((x) => this.np(x, cx));
        // O2 的总额加 10%：谁的 10%？
        const pct = np.op === '+' || np.op === '-' ? np.xs.find((x) => x.t === 'lit' && x.v.t === 'num' && !!x.v.pct) : undefined;
        // 利率本身就是百分数的不问：“基准利率 + 10%”，六家模型读了 36 遍，36 遍都是加 10 个百分点（bench/results/read.json 的 rate）
        if (pct?.t === 'lit' && pct.v.t === 'num' && xs.some((x) => x.type.k === 'num' && !!x.type.dim)) {
          const n = Rat.of(pct.v.n).mul(Rat.of(100));
          throw new Fault('plus-percent', { word: `${n.show()}%`, op: np.op, more: (np.op === '+' ? Rat.of(100).add(n) : Rat.of(100).sub(n)).show() });
        }
        return xs.slice(1).reduce((a, b) => {
          if (a.q || b.q) throw new Fault('quantified-sum', { noun: np.xs.map((x) => root(x) as { t: string; noun?: Noun }).find((x) => ['each', 'none', 'any', 'notall', 'count'].includes(x.t))?.noun });
          return { x: { t: 'calc', op: np.op, a: a.x, b: b.x }, type: this.calcType(np.op, a.type, b.type), pre: [...a.pre, ...b.pre] };
        }, xs[0]);
      }
      case 'agg': {
        if (np.such && np.letter) {
          const y = this.lettered(np.noun, np.letter, np.such, cx);
          return this.aggregate(np, y.v, and(y.when, y.f));
        }
        const v = this.fresh();
        const x: Term = { t: 'var', v };
        const type: Type = { k: 'obj', kind: np.noun.kind };
        return this.aggregate(np, v, and(...(np.noun.prop ? [{ t: 'pred', p: np.noun.prop, xs: [x] } as Form] : []), ...(np.rel ? [this.cond(np.rel, { bind: null, gap: { x, type, base: { x, kind: np.noun.kind } } })] : [])));
      }
      case 'any': throw new Fault('quantified-sum');
      case 'list': throw new Fault('list-apart');
      case 'gap2': throw new Fault('cannot-read');
    }
  }

  private aggregate(np: Extract<NP, { t: 'agg' }>, v: string, f: Form): Out {
    const x: Term = { t: 'var', v };
    const type: Type = { k: 'obj', kind: np.noun.kind };
    if (np.op === 'number') return { x: { t: 'agg', op: 'number', v, kind: np.noun.kind, f }, type: { k: 'num', dim: null }, pre: [] };
    const a = this.lex.attrs.get(np.attr!)!;
    if (!this.lex.isa(np.noun.kind, a.of)) throw new Fault('no-attribute', { attr: np.attr, type });
    if (a.type.k !== 'num' && !(a.type.k === 'date' && np.op !== 'sum')) throw new Fault('not-a-number', { type: a.type });
    return { x: { t: 'agg', op: np.op, v, kind: np.noun.kind, f, of: { t: 'attr', f: np.attr!, x } }, type: a.type, pre: [] };
  }

  private calcType(op: '+' | '-' | '*' | '/', a: Type, b: Type): Type {
    const days: Type = { k: 'num', dim: DAY };
    if (a.k === 'date' && b.k === 'date' && op === '-') return days;
    if (a.k === 'date' && sameType(b, days) && (op === '+' || op === '-')) return a;
    if (b.k === 'date' && sameType(a, days) && op === '+') return b;
    if (a.k !== 'num' || b.k !== 'num') throw new Fault('not-a-number', { type: a.k === 'num' ? b : a });
    if (op === '+' || op === '-') {
      if (!sameType(a, b)) throw new Fault('units-differ', { a, b });
      return a;
    }
    if (op === '*') {
      // 每天 2 新元 × 3 天
      if (a.per && !b.per && b.dim === a.per) return { k: 'num', dim: a.dim };
      if (b.per && !a.per && a.dim === b.per) return { k: 'num', dim: b.dim };
      if (a.dim && b.dim) throw new Fault('needs-rate', { a: a.dim === DAY ? b : a, b: a.dim === DAY ? a : b });
      return a.dim ? a : b;
    }
    if (!b.dim) return a;
    if (sameType(a, b)) return { k: 'num', dim: null };
    if (!a.dim || a.per || b.per) throw new Fault('units-differ', { a, b });
    return { k: 'num', dim: a.dim, per: b.dim };
  }

  /** 量词管到哪里：先说的管得宽。 */
  private wrap(q: Quant | undefined, f: Form): Form {
    if (!q) return f;
    const { v, kind, when } = q;
    if (q.t === 'all') return q.neg ? not({ t: 'all', v, kind, when, f }) : { t: 'all', v, kind, when, f };
    return count({ t: 'num', v, kind, when, f, op: q.op!, n: q.n! });
  }

  /**
   * 5.53 不同的记号，不同的东西：在一个关系里，两个位置用了不同的记号，说的就是两样东西。
   * “每个顾客都推荐小安”不包括小安推荐她自己；要说她自己，两处就写同一个记号。
   * 否定句也一样：“小安没有推荐的顾客”不把小安算进去。
   */
  private apart(args: Out[]): Form[] {
    const out: Form[] = [];
    // 每个订单的买家都推荐小安：买家要是小安自己，不算在内；小安的担保人推荐每个顾客，也不算他自己。
    // “O1 的买家推荐小安”两边都是说定了的一位，照字面
    const open = (t: Term): boolean => t.t === 'var' || (t.t === 'attr' && open(t.x));
    args.forEach((b, j) => args.slice(0, j).forEach((a) => {
      if ((!open(a.x) && !open(b.x)) || JSON.stringify(a.x) === JSON.stringify(b.x)) return;
      if (a.type.k !== 'obj' || b.type.k !== 'obj' || !this.lex.overlap(a.type.kind, b.type.kind)) return;
      const ne: Form = { t: 'cmp', op: '!=', a: b.x, b: a.x, auto: true };
      // 量词去避开别的位置；两个都是量词，后说的避开先说的
      const q = b.q ?? a.q;
      if (q) q.when = and(q.when, ne);
      else out.push(ne);
    }));
    return out;
  }

  /**
   * “总额超过每个订单的总额”：自己超过不了自己，连自己也算进去就永远不成立，说的只能是别的订单。
   * 自己算不算会影响结果的别的说法，由 readings.ts 去问（itself），这里照字面。
   */
  private others(a: Out, b: Out, op: Op): void {
    if (!a.q || !this.twin(a, b)) return;
    if (a.q.t !== 'all' || op === '>=' || op === '<=' || op === '=') return;
    a.q.when = and(a.q.when, { t: 'cmp', op: '!=', a: a.base!.x, b: b.base!.x, auto: true });
  }

  /**
   * 对于每个订单，该订单的总额必须超过 O2 的总额：O2 超过不了它自己，说的是别的订单。
   * 每个订单的买家的额度都必须超过小安的额度：买家就是小安的，也不在话下。
   */
  private outdone(f: Form, vars: Var[]): Form | undefined {
    if (f.t !== 'cmp' || (f.op !== '>' && f.op !== '<' && f.op !== '!=')) return undefined;
    let [a, b] = [f.a, f.b];
    while (a.t === 'attr' && b.t === 'attr' && a.f === b.f) [a, b] = [a.x, b.x];
    const kind = (t: Term): Id | undefined => {
      if (t.t === 'var') return vars.find((x) => x.v === t.v)?.kind;
      if (t.t === 'obj') return this.lex.names.get(t.id)!.kind;
      const type = t.t === 'attr' ? this.lex.attrs.get(t.f)!.type : undefined;
      return type?.k === 'obj' ? type.kind : undefined;
    };
    const [x, y] = [kind(a), kind(b)];
    const open = [a, b].some((t) => JSON.stringify(t).includes('"t":"var"'));
    return a !== f.a && open && x && y && this.lex.overlap(x, y) && JSON.stringify(a) !== JSON.stringify(b) ? { t: 'cmp', op: '!=', a, b, auto: true } : undefined;
  }

  /** 两样东西的同一个量，又可能就是同一样东西：O1 的总额，和某订单的总额。 */
  private twin(a: Out, b: Out): boolean {
    const what = (t: Term): string => (t.t === 'attr' ? `${t.f} ${what(t.x)}` : '');
    if (!a.base || !b.base || !what(a.x) || what(a.x) !== what(b.x)) return false;
    return !(a.base.x.t === 'obj' && b.base.x.t === 'obj') && JSON.stringify(a.base.x) !== JSON.stringify(b.base.x) && this.lex.overlap(a.base.kind, b.base.kind);
  }

  /**
   * 至少 2 个订单的总额超过 100 新元：每个都超过，还是合起来超过？
   * 和别的订单的总额比（O1 的总额超过至少 2 个订单的总额），说的是一个一个地比，没有这个问题。
   */
  private heap(x: NP, other: unknown): void {
    if (x.t !== 'attr' || x.of.t !== 'count' || (x.of.n === '1' && ['>=', '='].includes(x.of.op))) return;
    if (this.lex.attrs.get(x.attr)!.type.k === 'num' && !JSON.stringify(other).includes(`"attr":"${x.attr}"`)) throw new Fault('count-total', { attr: x.attr, noun: x.of.noun, n: x.of.n });
  }

  /** 半句话说完，“每个……”引出的称呼就失效了。 */
  cond(c: Cond, cx: Cx): Form {
    const before = new Set(this.refs);
    const f = this.said(c, cx);
    const quantified = this.bound;
    for (const r of this.refs) if (!before.has(r) && quantified.has(r.v)) r.live = false;
    return f;
  }
  private bound = new Set<string>();

  private said(c: Cond, cx: Cx): Form {
    switch (c.t) {
      case 'pred': {
        const p = this.lex.preds.get(c.pred)!;
        // 按说出来的先后落实：先说“某订单”，后说的“该订单”才有着落
        const order = c.order ?? c.args.map((_, i) => i);
        const args: Out[] = [];
        const beside = new Set<string>();
        // No customer may report the customer to a customer：“a customer”提到了句首，可它和“the customer”是同一个关系里的两个记号，不会是同一位
        for (const x of c.args) if (x.t === 'ref' && x.letter?.startsWith('~')) this.refs.filter((r) => r.letter === x.letter || r.tag === x.letter).forEach((r) => beside.add(r.v));
        for (const i of order) {
          const x = c.args[i];
          args[i] = x.t === 'ref' && !x.letter ? this.refer(x.noun, undefined, beside) : this.np(x, cx);
          const it = args[i].x;
          if (x.t !== 'ref' && it.t === 'var') beside.add(it.v);
        }
        args.forEach((a, i) => {
          if (this.lex.fits(a.type, p.places[i])) return;
          // 某订单的总额超过 100 新元且延误：延误的是订单，不是总额
          const x = c.args[i];
          const attr = x.t === 'attr' ? x.attr : x.t === 'gap' ? cx.gap?.attr : undefined;
          const of = attr && this.lex.attrs.get(attr)!.of;
          throw new Fault('wrong-kind', { pred: c.pred, place: i, want: p.places[i], got: a.type, ...(of && !i && this.lex.fits({ k: 'obj', kind: of }, p.places[i]) && { attr, of }) });
        });
        const apart = this.apart(order.map((i) => args[i]));
        let f: Form = { t: 'pred', p: c.pred, xs: args.map((a) => a.x), ...(c.done && { done: true }) };
        for (const i of order.slice(1).reverse()) f = this.wrap(args[i].q, f);
        if (c.neg) f = not(f);
        f = this.wrap(args[order[0]].q, f);
        return and(...order.flatMap((i) => args[i].pre), ...apart, f);
      }
      case 'cmp': {
        const said = (x: NP) => (x.t === 'gap' ? { attr: cx.gap?.attr } : x);
        this.heap(c.a, said(c.b));
        this.heap(c.b, said(c.a));
        let a = this.np(c.a, cx);
        // “每个顾客的额度不超过该顾客的额度”：和自己比没有意思，“该顾客”是前面说过的另一位
        const twin = c.a.t === 'attr' && c.b.t === 'attr' && c.a.attr === c.b.attr && c.b.of.t === 'ref' && !c.b.of.letter && !['ref', 'attr'].includes(c.a.of.t) && a.base?.x.t === 'var' ? a.base.x.v : undefined;
        let b = this.np(c.b, twin ? { ...cx, beside: new Set([twin]) } : cx);
        // 余额是 0：零不分单位
        [a, b] = [nil(a, b.type), nil(b, a.type)];
        this.comparable(c.op, a.type, b.type);
        // 账龄早于 10 天：早晚说的是日子，不是几天
        if (c.when === 'date' && a.type.k === 'num') throw new Fault('date-word');
        // due date older than：日子 older 是更早，不是更晚
        if ((c.when === 'span' && a.type.k !== 'num') || (c.when === 'age' && !(a.type.k === 'num' && a.type.dim === DAY))) throw new Fault('span-word', { date: a.type.k === 'date' });
        // 5 新元必须低于 10 新元：两边都是写定的数，成不成立早就定了
        if (!this.asking && fixed(a.x) && fixed(b.x)) throw new Fault('fixed-already');
        // 借款人是该借款人的贷款：“该借款人”要是说这笔贷款自己的借款人，这话就等于没说。
        // 两边都是名字的不管：“O1 的总额不低于 O1 和 O2 的总额”，一个一个地比，头一个就是和自己比
        if (JSON.stringify(a.x) === JSON.stringify(b.x) && /"t":"(role|ref)"/.test(JSON.stringify([c.a, c.b]))) throw new Fault('same-again');
        if (b.q) this.others(b, a, c.op);
        else if (a.q) this.others(a, b, c.op);
        // 不是超过、没有超过：最大总额可能没有，就不能翻成“至多”
        const no = (c.not || c.op === '!=') && (empty(a.x) || empty(b.x));
        const f: Form = no ? { t: 'not', f: { t: 'cmp', op: NEGATED[c.op], a: a.x, b: b.x } } : { t: 'cmp', op: c.op, a: a.x, b: b.x };
        return and(...a.pre, ...b.pre, this.wrap(a.q, this.wrap(b.q, f)));
      }
      case 'isa': {
        const a = this.np(c.a, cx);
        // 说的是“不是”：No white horse is a horse 也算
        const no = !!c.neg !== (c.a.t === 'none');
        if (!this.isObj(a.type) || !this.lex.overlap(a.type.kind, c.kind)) throw new Fault('never-kind', { type: a.type, kind: c.kind, no });
        if (c.soft && this.lex.isa(a.type.kind, c.kind)) return and(...a.pre, this.wrap(a.q, TRUE));
        if (this.lex.isa(a.type.kind, c.kind)) throw new Fault('always-kind', { type: a.type, kind: c.kind, no });
        const f: Form = { t: 'isa', x: a.x, kind: c.kind };
        return and(...a.pre, this.wrap(a.q, c.neg ? not(f) : f));
      }
      case 'has': {
        const of = this.np(c.of, cx);
        const a = this.lex.attrs.get(c.attr)!;
        // 某订单的总额超过 100 新元且没有优惠码：没有优惠码的是订单，不是总额
        if (!this.isObj(of.type) || !this.lex.isa(of.type.kind, a.of)) throw new Fault('no-attribute', { attr: c.attr, type: of.type, ...(c.of.t === 'gap' && cx.gap?.attr && this.lex.isa(this.lex.attrs.get(cx.gap.attr)!.of, a.of) && { said: cx.gap.attr, whose: { kind: this.lex.attrs.get(cx.gap.attr)!.of }, neg: c.neg }) });
        if (a.total) throw new Fault('always-has', { attr: c.attr });
        const f: Form = { t: 'has', f: c.attr, x: of.x };
        return and(...of.pre, this.wrap(of.q, c.neg ? not(f) : f));
      }
      case 'there': {
        // 结论里的“有一个……”说的是存在，不是对整句话全称
        // There must be an order if the order is not late：“必须有该订单”等于没说
        if (root(c.np).t === 'ref') throw new Fault('no-referent', { noun: (c.np as { noun?: Noun }).noun, letter: (c.np as { letter?: string }).letter, have: [] });
        const x = this.np(c.np.t === 'new' && cx.top ? { ...c.np, t: 'count', op: '>=', n: '1' } : c.np, cx);
        if (!x.q) return and(...x.pre);
        const { when } = x.q;
        const fs = when.t === 'and' ? when.fs : when.t === 'true' ? [] : [when];
        return this.wrap({ ...x.q, when: and(...fs.slice(0, -1)) }, fs.at(-1) ?? TRUE);
      }
      case 'such': {
        const { v, when, f } = this.lettered(c.noun, c.letter, c.body, cx, c.ask, c.when);
        if (c.ask) return and(when, f);
        return this.wrap(c.all ? { t: 'all', v, kind: c.noun.kind, when } : { t: 'num', v, kind: c.noun.kind, when, op: c.op!, n: c.n! }, f);
      }
      case 'apply': {
        this.heap(c.subj, c.body);
        const s = this.np(c.subj, cx);
        const f = this.cond(c.body, { ...cx, gap: { x: s.x, type: s.type, base: s.base, ...(c.subj.t === 'attr' && { attr: c.subj.attr }) }, bind: s.q ? null : cx.bind });
        return and(...s.pre, this.wrap(s.q, f));
      }
      case 'and': return and(...c.xs.map((x) => this.cond(x, cx)));
      case 'or': return or(...c.xs.map((x) => this.local(x, cx)));
      case 'nor': return and(...c.xs.map((x) => not(this.local(x, cx))));
      case 'mixed': throw new Fault('cannot-read');
    }
  }

  /**
   * 带字母的量词：“对于每个订单甲，……”。和不带字母的“每个订单”一样，说的是全部，
   * 不避开句子里已经引入的东西（避开的只有同一个关系里的别的位置）。
   */
  private lettered(noun: Noun, letter: string, body: Cond, cx: Cx, ask?: 'which' | 'howmany', cond?: Cond): { v: string; when: Form; f: Form } {
    if (this.lex.kinds.get(noun.kind)?.value) throw new Fault('value-as-thing', { word: noun });
    if (this.refs.some((r) => r.letter === letter && r.live)) throw new Fault('letter-again', { letter });
    const v = this.fresh();
    const ref: Ref = { v, kind: noun.kind, noun, ...label(letter), live: true, ...(/^~[^~]/.test(letter) && { hidden: true }) };
    if (ask) {
      if (!this.asking || this.free) throw new Fault('which-outside');
      this.free = { v, kind: noun.kind, noun, ...own(letter) };
    }
    this.refs.push(ref);
    const when = cond ? this.cond(cond, { bind: null, gap: cx.gap }) : TRUE;
    const f = this.cond(body, { bind: null, gap: cx.gap });
    ref.live = false;
    return { v, when: and(noun.prop ? { t: 'pred', p: noun.prop, xs: [{ t: 'var', v }] } : TRUE, when), f };
  }

  /** 只在这一支里有效的东西：“有这么一个”。 */
  local(c: Cond, cx: Cx): Form {
    const from = this.refs.length;
    const vars: Var[] = [];
    let f = this.cond(c, { ...cx, bind: vars });
    for (const r of this.refs.slice(from)) r.live = false;
    for (const x of vars.reverse()) f = { t: 'num', v: x.v, kind: x.kind, when: TRUE, f, op: '>=', n: '1' };
    return f;
  }

  private comparable(op: Op, a: Type, b: Type): void {
    if (a.k === 'num' && b.k === 'num') {
      if (!sameType(a, b)) throw new Fault(a.dim && b.dim ? 'units-differ' : 'unit-missing', { a, b });
      return;
    }
    if (a.k !== b.k) throw new Fault('not-comparable', { a, b });
    if (a.k === 'obj' && b.k === 'obj' && !this.lex.overlap(a.kind, b.kind)) {
      // O1 是已付款：已付款是订单的状态，不是订单的一种样子
      const has = (x: Id, y: Id) => (this.lex.kinds.get(y)!.values ? [...this.lex.attrs.values()].find((t) => this.lex.isa(x, t.of) && t.type.k === 'obj' && t.type.kind === y) : undefined);
      const attr = has(a.kind, b.kind) ?? has(b.kind, a.kind);
      throw attr ? new Fault('say-attr', { attr: attr.id, of: attr.of }) : new Fault('not-comparable', { a, b });
    }
    if (a.k !== 'date' && op !== '=' && op !== '!=') throw new Fault('no-order', { type: a });
  }

  rule(r: RuleAst): Sense {
    const vars: Var[] = [];
    const body: Form[] = [];
    const banned: Var[] = [];
    const cx: Cx = { bind: vars };
    for (const x of r.all ?? []) {
      if (x.t !== 'each' && x.t !== 'new') continue;
      const at = vars.length;
      body.push(...this.introduce(x.noun, x.t === 'new' ? x.letter : undefined, x.rel, cx, vars).pre);
      if (x.t === 'new' && x.banned) banned.push(Object.assign(vars[at], { lifted: true }));
    }
    // 从禁止的话里提到句首的，说到它之前谁也指不着：If an order is damaged or the order is late, then … no customer may place a damaged order，“the order”不是最后那个
    const shy = this.refs.filter((x) => banned.some((y) => y.v === x.v));
    shy.forEach((x) => { x.live = false; });
    const front = [...vars];
    // 如果小安在 1 号上某个班，则小安不得在 2 号上某个班：禁止的是随便哪个班，条件里说过的那个也算
    for (const x of banned) this.bound.add(x.v);
    for (const c of r.after ?? []) {
      // After you refund at most 1 order：什么也没做，就已经是“至多 1 个”了
      const idle = c.t === 'pred' ? c.args.map(root).find((x) => x.t === 'notall' || (x.t === 'count' && (x.op === '<=' || x.op === '<' || Number(x.n) === 0))) : undefined;
      if (idle) throw new Fault('idle-step', { noun: (idle as { noun: Noun }).noun });
      body.push(this.cond(c, cx));
    }
    if (r.if) body.push(this.cond(r.if, cx));

    // “则 A，且 B，除非 C”：C 管两个，还是只管后一个？
    // “除非 C，否则 A，且 B”：写在最前面，两个都管
    if (r.unless && r.then.length > 1 && r.last) throw new Fault('unless-two');
    /** 结论里自己说的“每个、任何、没有”。 */
    const late: Var[] = [];
    const lift = (v: string, kind: Id, c: Cond) => { const x = this.lift(v, kind, c); vars.push(x); late.push(x); };
    const concls = r.then.flatMap(({ mode, c }): Claim[] => {
      // Refund an order、Thank the buyer of an order：是哪一个？
      const loose = mode === 'do' && c.t === 'pred' ? c.args.map(root).find((x) => x.t === 'new' && !(x.letter && this.refs.some((y) => y.letter === x.letter))) : undefined;
      if (loose?.t === 'new') throw new Fault('which-one', { noun: loose.noun });
      const from = vars.length;
      shy.filter((x) => JSON.stringify(c).includes(`"letter":"${x.letter ?? x.tag}"`)).forEach((x) => { x.live = true; });
      let f = this.cond(c, { bind: vars, top: true });
      // 句子最外层的“每个 / 没有”就是对整句话说的，等于在前面写 For every …
      // 几条要求并在一句里时，简单的各归各的：小安不得提交任何订单，且小安必须是会员
      const plain = mode === 'must' && r.then.length > 1 && (f.t === 'all' || f.t === 'num') && f.when.t === 'true' && ['pred', 'not'].includes(f.f.t);
      while (!plain) {
        if (f.t === 'all') {
          lift(f.v, f.kind, c);
          body.push(f.when);
          f = f.f;
        } else if (f.t === 'num' && f.op === '<=' && f.n === '0' && !(f.when.t === 'true' && f.f.t === 'true')) {
          lift(f.v, f.kind, c);
          body.push(f.when);
          f = not(f.f);
        } else if (others(f)) {
          f = others(f)!;
        } else if (f.t === 'or' && r.then.length === 1 && f.fs.some(same) && !f.fs.every(same)) {
          // “甲就是乙，或者……”：如果甲不是乙，则……。还有别的结论时不能这样挪，不然别的结论也平白多了个“甲不是乙”
          body.push(...f.fs.filter(same).map((x): Form => ({ ...x, op: '!=' } as Form)));
          f = or(...f.fs.filter((x) => !same(x)));
        } else break;
      }
      // “每个顾客都是会员，且每个订单都延误”是两条规则，不能共用一个前提；不得推荐任何会员且不得推荐小博，且 O2 延误，也是
      const own = mode === 'must' && f.t === 'and' && f.fs.some((x) => (x.t === 'all' || x.t === 'num') && x.when.t !== 'true');
      if (r.then.length > 1 && (own || vars.length > from)) throw new Fault('two-in-one');
      // 不要为延误的订单或损坏的订单退款，除非……：也是两条规则。有“除非”跟着，前面就没有拆成两个结论
      if (mode === 'do' && f.t === 'and' && f.fs.some((x) => x.t === 'all' || x.t === 'num')) throw new Fault('two-in-one');
      const parts = pieces(f).flatMap((x) => pieces(others(x) ?? x));
      const said = parts.filter((x) => !isAuto(x)).map((x) => (parts.length > 1 ? swept(x) : x));
      const apart = said.map((): Form[] => []);
      for (const y of parts.filter(isAuto)) {
        const own = said.flatMap((x, i) => (meets(x, y) ? [i] : []));
        if (own.length) own.forEach((i) => apart[i].push(y));
        // 只有这一个结论，算进条件里也一样；还有别的结论，就只跟着这一个
        else if (r.then.length > 1) apart.forEach((x) => x.push(y));
        else body.push(y);
      }
      said.forEach((x, i) => { for (const y of vars) { const spare = spared(x, y.v); if (spare) apart[i].push(spare); } });
      if (mode === 'must') said.forEach((x, i) => { const own = this.outdone(x, vars); if (own) apart[i].push(own); });
      return said.map((x, i) => claim(mode, x, apart[i]));
    });
    // “小安不得推荐某会员，且 O2 延误”：会员提到了句首，O2 延误就平白多了个“如果有会员”。没说到他的那个结论是另一条规则
    if (banned.some((x) => concls.some(({ f }) => !JSON.stringify(f).includes(`"v":"${x.v}"`)))) throw new Fault('two-in-one');
    // 如果某顾客提交某订单，则该顾客不得提交某订单：连刚说的那个也算，就成了提交了又不许提交；说的是别的订单。
    // “则任何顾客都不得提交该订单”也一样，说的是别的顾客。不得提交损坏的订单，就不是这样：刚说的那个要是损坏的，也算
    // 句尾的“除非小安没有提交该订单”，就是“如果小安提交该订单”
    const lest = r.unless && not(this.local(r.unless, { bind: null }));
    const met = new Set([...body, ...(lest ? [lest] : [])].flatMap(pieces).map((b) => JSON.stringify(b)));
    /** 前面说过的哪几样，本来就在不许的那些里头：x 是哪一种、什么样、不许怎样，说的话在它们身上全都已经说过了。 */
    // 说的是名字也一样：如果小安推荐小博，则任何顾客都不得推荐小博，说的是小安以外的顾客
    const named = [...new Set([...met].flatMap((b) => [...b.matchAll(/"t":"obj","id":("[^"]+")/g)].map((m) => JSON.parse(m[1]) as Id)))];
    // 说的是“该订单的买家”也一样：如果某订单的买家提交该订单，则任何顾客都不得提交该订单
    const owned = [...new Map([...body, ...(lest ? [lest] : [])].flatMap(pieces).flatMap((b) => (b.t === 'pred' ? b.xs : [])).flatMap((t) => {
      const type = t.t === 'attr' ? this.lex.attrs.get(t.f)!.type : undefined;
      return type?.k === 'obj' ? [[JSON.stringify(t), { x: t, kind: type.kind }] as const] : [];
    })).values()];
    const said = [...vars.map(({ v, kind }) => ({ x: { t: 'var', v } as Term, kind })), ...named.map((id) => ({ x: { t: 'obj', id } as Term, kind: this.lex.names.get(id)!.kind })), ...owned];
    const inside = (x: { v: string; kind: Id }, about: Form[]): Term[] => {
      const it = JSON.stringify({ t: 'var', v: x.v });
      return said.filter((y) => JSON.stringify(y.x) !== it && this.lex.isa(y.kind, x.kind) && about.every((f) => met.has(JSON.stringify(f).replaceAll(it, JSON.stringify(y.x))))).map((y) => y.x);
    };
    const differs = (x: { v: string }, y: Term): Form => ({ t: 'cmp', op: '!=', a: { t: 'var', v: x.v }, b: y, auto: true });
    // 自己写明了“丙不是乙”，和自动加上的一样：多除外一个，不会把本来不在里头的除外了
    const plainly = (b: Form, v: string): boolean => isAuto(b) || (b.t === 'cmp' && b.op === '!=' && [b.a, b.b].some((t) => t.t === 'var' && t.v === v));
    // 写在最前面的“对于每个顾客”也一样
    for (const x of new Set([...front, ...late])) {
      const own = body.flatMap(pieces).filter((b) => !plainly(b, x.v) && JSON.stringify(b).includes(`"v":"${x.v}"`));
      // 如果某顾客提交 O1，则任何会员都不得提交 O1：提交了 O1 的那位要是会员，算不算他？
      const it = JSON.stringify({ t: 'var', v: x.v });
      if (late.includes(x)) for (const c of concls) {
        const bar = c.f.t === 'not' && c.f.f.t === 'pred' ? c.f.f : undefined;
        if (!bar || JSON.stringify(bar.xs[0]) !== it || met.has(JSON.stringify(bar))) continue;
        const did = said.find((y) => JSON.stringify(y.x) !== it && this.lex.overlap(y.kind, x.kind) && met.has(JSON.stringify(bar).replaceAll(it, JSON.stringify(y.x))));
        const apart = did && body.flatMap(pieces).some((b) => b.t === 'cmp' && JSON.stringify(b).includes(it) && b.op === '!=' && JSON.stringify([b.a, b.b]).includes(JSON.stringify(did.x)));
        if (did && !apart && !inside(x, [...own, bar]).length) throw new Fault('bars-some', { noun: x.noun ?? { kind: x.kind } });
      }
      // 只有这一个结论把他除外：每个顾客都必须提交 O1 且不得推荐小博，小安照样得提交 O1
      // 条件里说的就是这件事本身（提交了它，就不得提交它），谈不上除外谁
      for (const c of concls) if (c.f.t === 'not' && c.f.f.t === 'pred' && !met.has(JSON.stringify(c.f.f)) && JSON.stringify(c.f.f).includes(`"v":"${x.v}"`)) { const rest = inside(x, [...own, c.f.f]).map((y) => differs(x, y)); if (rest.length) c.when = and(...(c.when ? [c.when] : []), ...rest); }
    }
    // 几个结论并在一句里，“一个订单都不得提交”说在结论里头，也是这样
    const another = (f: Form): Form => {
      // “小安没有提交订单，或小博没有提交订单”：小安那一支不成立，还有另一支，算上刚说的那个也不会自己打自己
      if (f.t === 'and') return { ...f, fs: f.fs.map(another) };
      const no = f.t === 'all' && f.f.t === 'not' ? f.f.f : f.t === 'num' && f.op === '<=' && f.n === '0' ? f.f : undefined;
      if (no?.t !== 'pred' || (f.t !== 'all' && f.t !== 'num')) return f;
      const same = inside(f, [...pieces(f.when).filter((b) => b.t !== 'true' && !plainly(b, f.v)), no]);
      return same.length ? { ...f, when: and(f.when, ...same.map((y) => differs(f, y))) } : f;
    };
    if (r.then.length > 1 || concls.length > 1) concls.forEach((c) => { c.f = another(c.f); });
    for (const c of concls) this.selfBarred(c, [...body, ...(lest ? [lest] : [])], new Map([...front, ...late].map((x) => [x.v, x.kind])), new Map(said.map((y) => [JSON.stringify(y.x), y.kind])));
    if (lest) body.push(lest);
    // “每个顾客都推荐小安且推荐小博”拆开以后是两条，各成一个结论
    const premise = settled(and(...body));
    const sense: Sense = { t: 'rule', vars, body: premise, concls: settled(concls).flatMap((c) => pieces(c.f).map((f) => ({ ...c, f: given(premise, f) }))) };
    this.guards(sense);
    return sense;
  }

  /**
   * 如果小安提交某订单，则任何顾客都不得提交任何订单：连小安这一张也算，就自己打自己。
   * 只有一样是随便哪个的，说的就是别的（inside）；两样都是，说的是别的顾客，还是别的订单，就看不出来了。
   * 条件里只说了有几个（提交至少 1 个订单），没有哪一个可以除外，也一样。
   */
  private selfBarred(c: Claim, body: Form[], free: Map<string, Id>, kinds: Map<string, Id>): void {
    const conds: Form[] = [...(c.when ? pieces(c.when) : [])];
    let f = c.f;
    while (f.t === 'all' || (f.t === 'num' && f.op === '<=' && f.n === '0')) {
      free = new Map(free).set(f.v, f.kind);
      conds.push(...pieces(f.when));
      f = f.t === 'all' ? f.f : not(f.f);
    }
    if (f.t !== 'not' || f.f.t !== 'pred') return;
    const bar = f.f;
    // 条件里说成了的事；“至少 1 个订单”“每个订单”“订单的数量是 1”里头说的、“或”的哪一支说的，也算
    const inner = (v: string, kind: Id, ...fs: Form[]): Form[] => { kinds.set(JSON.stringify({ t: 'var', v }), kind); return fs.flatMap(claimed); };
    const claimed = (x: Form): Form[] => {
      if (x.t === 'and' || x.t === 'or') return x.fs.flatMap(claimed);
      if (x.t === 'num' && x.op !== '<' && x.op !== '<=' && x.n !== '0') return inner(x.v, x.kind, x.when, x.f);
      if (x.t === 'all') return inner(x.v, x.kind, x.when, x.f);
      const [n, k, op] = x.t === 'cmp' ? (x.a.t === 'agg' ? [x.a, x.b, x.op] : [x.b, x.a, ({ '<': '>', '<=': '>=' } as Partial<Record<Op, Op>>)[x.op] ?? x.op]) : [];
      if (n?.t === 'agg' && n.op === 'number' && (op === '=' || op === '>' || op === '>=') && !(k?.t === 'val' && k.v.t === 'num' && k.v.n === '0' && op !== '>')) return inner(n.v, n.kind, n.f);
      return [x];
    };
    const facts = body.flatMap(claimed);
    const met = new Set([...facts, ...body.flatMap(pieces)].map((x) => JSON.stringify(x)));
    // 条件里说的就是这件事本身（延误的不延误），谈不上除外谁
    if (body.flatMap(pieces).some((x) => JSON.stringify(x) === JSON.stringify(bar))) return;
    for (const x of facts) {
      if (x.t !== 'pred' || x.p !== bar.p || !!x.done !== !!bar.done) continue;
      const as = new Map<string, Term>();
      const fits = bar.xs.every((a, i) => {
        const b = x.xs[i];
        const kind = a.t === 'var' ? free.get(a.v) : undefined;
        if (!kind || a.t !== 'var') return JSON.stringify(a) === JSON.stringify(b);
        const old = as.get(a.v);
        const got = kinds.get(JSON.stringify(b));
        if (old ? JSON.stringify(old) !== JSON.stringify(b) : !got || !this.lex.isa(got, kind)) return false;
        as.set(a.v, b);
        return true;
      });
      if (!fits || [...as].every(([v, t]) => t.t === 'var' && t.v === v)) continue;
      const put = (y: unknown) => [...as].reduce((s, [v, t]) => s.replaceAll(JSON.stringify({ t: 'var', v }), JSON.stringify(t)), JSON.stringify(y));
      const about = [...body.flatMap(pieces), ...conds].filter((y) => [...as.keys()].some((v) => JSON.stringify(y).includes(`"v":"${v}"`)));
      const barred = about.every((y) => (y.t === 'cmp' && isAuto(y) ? put(y.a) !== put(y.b) : y.t === 'true' || met.has(put(y))));
      if (barred) throw new Fault('bars-itself', { nouns: [...as.keys()].map((v) => ({ kind: free.get(v)! })) });
    }
  }

  /** 被提到句首的“每个……”，后面的 unless 还能指回它。 */
  private lift(v: string, kind: Id, c: Cond): Var {
    const noun = findNoun(c, kind) ?? { kind };
    this.refs.push({ v, kind, noun, live: true });
    return { v, kind, noun, lifted: true };
  }

  ask(a: AskAst): Sense {
    if (a.form === 'value') {
      const x = this.np(a.np!, { bind: null });
      return { t: 'ask', form: 'value', vars: [], x: x.x, type: x.type };
    }
    // 问句里引出的东西都是“有这么一个”
    const f = settled(this.local(a.c!, { bind: null }));
    if ((a.form === 'which' || a.form === 'howmany') && !this.free) throw new Fault('cannot-read');
    return { t: 'ask', form: a.form, vars: [], f, ...(this.free && { free: this.free }) };
  }

  /**
   * 可能没有的属性（can have）：拿它做比较、做计算之前，要先说清没有的时候怎么办（“如果该订单有优惠码”）。
   * 否则“优惠码不是 X10”对没有优惠码的订单算不算成立，就有两说。
   */
  private guards(s: Extract<Sense, { t: 'rule' }>): void {
    const partial = (t: Term, known: Set<string>, seen: Id[]): void => {
      if (t.t === 'attr') {
        partial(t.x, known, seen);
        if (!this.lex.attrs.get(t.f)!.total && !known.has(JSON.stringify([t.f, t.x]))) seen.push(t.f);
      } else if (t.t === 'calc') {
        partial(t.a, known, seen);
        partial(t.b, known, seen);
      } else if (t.t === 'agg') form(t.f, known, false);
    };
    const need = (t: Term, known: Set<string>) => {
      const seen: Id[] = [];
      partial(t, known, seen);
      if (seen.length) throw new Fault('maybe-missing', { attr: seen[0] });
    };
    const has = (f: Form): string[] => (f.t === 'has' ? [JSON.stringify([f.f, f.x])] : f.t === 'and' ? f.fs.flatMap(has) : []);
    const form = (f: Form, known: Set<string>, strict: boolean): void => {
      switch (f.t) {
        case 'pred': if (strict) f.xs.forEach((x) => need(x, known)); return;
        case 'cmp':
          if (f.op === '=' && !strict) {
            for (const t of [f.a, f.b]) if (t.t === 'attr') need(t.x, known); else need(t, known);
          } else {
            need(f.a, known);
            need(f.b, known);
          }
          return;
        case 'not': return form(f.f, known, true);
        case 'and': {
          const k = new Set([...known, ...has(f)]);
          return f.fs.forEach((x) => form(x, k, strict));
        }
        case 'or': {
          // 除非该订单有优惠码，且该优惠码是……：“没有优惠码，或者优惠码不是……”，说到后一样时已经有了
          const k = new Set([...known, ...f.fs.flatMap((x) => (x.t === 'not' ? has(x.f) : []))]);
          return f.fs.forEach((x) => form(x, k, strict));
        }
        case 'all': {
          const k = new Set([...known, ...has(f.when)]);
          form(f.when, known, true);
          return form(f.f, k, strict);
        }
        case 'num': {
          const k = new Set([...known, ...has(and(f.when, f.f))]);
          form(f.when, k, strict || f.op !== '>=');
          return form(f.f, k, strict || f.op !== '>=');
        }
        default:
      }
    };
    const known = new Set(has(s.body));
    form(s.body, known, false);
    for (const c of s.concls) {
      // 结论里等号一边的属性是正在规定的，另一边的才需要先有
      const [own, val] = c.f.t === 'cmp' ? (c.f.a.t === 'attr' ? [c.f.a, c.f.b] : [c.f.b, c.f.a]) : [];
      if (c.mode === 'is' && c.f.t === 'cmp' && c.f.op === '=' && own?.t === 'attr') {
        need(own.x, known);
        need(val!, known);
      } else form(c.f, known, c.mode !== 'must' || c.f.t !== 'has');
    }
  }
}

/**
 * “不同的东西”是说这句话的前提，不是要断言的内容。它跟着用到它的那个结论走：
 * “每个会员都推荐小安和小博”里，小博不推荐自己，但仍然推荐小安。
 */
function claim(mode: Mode, x: Form, apart: Form[]): Claim {
  const inner = x.t === 'not' && x.f.t === 'and' ? x.f.fs : [];
  const f = inner.some(isAuto) ? not(and(...inner.filter((y) => !isAuto(y)))) : x;
  const when = [...inner.filter(isAuto), ...apart];
  return { mode, f, ...(when.length && { when: and(...when) }) };
}

function findNoun(c: Cond, kind: Id): Noun | undefined {
  let found: Noun | undefined;
  const np = (x: NP): void => {
    if (found) return;
    if (x.t === 'attr' || x.t === 'part') np(x.of);
    else if ((x.t === 'each' || x.t === 'none') && x.noun.kind === kind) found = x.noun;
  };
  const go = (x: Cond): void => {
    if (x.t === 'pred') x.args.forEach(np);
    else if (x.t === 'cmp') [x.a, x.b].forEach(np);
    else if (x.t === 'isa') np(x.a);
    else if (x.t === 'has') np(x.of);
    else if (x.t === 'there') np(x.np);
    else if (x.t === 'apply') np(x.subj);
  };
  go(c);
  return found;
}

/** 一句话的意思。说不清就抛 Fault。 */
/** 写定的数，和它们之间的算式。 */
const fixed = (t: Term): boolean => t.t === 'val' || (t.t === 'calc' && fixed(t.a) && fixed(t.b));
/** 一层层“且”起来的，摊平成一条一条。 */
const pieces = (f: Form): Form[] => (f.t === 'and' ? f.fs.flatMap(pieces) : [f]);

export function elaborate(ast: Ast, lex: Lexicon): Sense {
  if (ast.t === 'def') return { t: 'def', ast };
  if (ast.t === 'answer') return { t: 'answer', a: ast.a };
  if (ast.t === 'ask') return new Elab(lex, true).ask(ast);
  return new Elab(lex).rule(ast);
}

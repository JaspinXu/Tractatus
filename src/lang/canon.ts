/**
 * 逻辑式 → 最直白的 AST。
 *
 * 不用关系从句、不省主语、混用“且/或”就逐条列出。它读起来啰嗦，但任何人读都只有一种意思。
 * 三个地方要用：列出一句话的几种读法、把证明写成话、描述会出矛盾的情形。
 */
import { NEGATED, root } from './build.ts';
import { and, isAuto, not, empty } from './elaborate.ts';
import { Unsayable } from './en.ts';
import type { AskAst, Claim, Cond, Form, Id, Noun, NP, Op, RuleAst, Sense, Term, Var } from './types.ts';

type Said = Extract<Sense, { t: 'rule' | 'ask' }>;

/** 变量该怎么称呼。hole：正在描述的那个东西（写进定语时它是空位）。 */
interface Names {
  of: (v: string) => NP;
  /** 已经算出来的值怎么写。 */
  raw?: (v: string) => NP;
  hole?: string;
  /** 已经落座的量词，由外到内：说的时候也要按这个先后。 */
  seated?: string[];
  /** 量词怎么说：塞进句子里；用“有……的……”；或者起个字母，用“……使得……”，mix 是只有最外面那一层起字母。 */
  style?: Style;
  /** 还没用过的字母。 */
  letters?: string[];
}
export type Style = 'in' | 'there' | 'mix' | 'such';

function termToNP(t: Term, names: Names): NP {
  switch (t.t) {
    case 'var': return t.v === names.hole ? { t: 'gap' } : names.of(t.v);
    case 'obj': return { t: 'name', id: t.id };
    case 'you': return { t: 'you' };
    case 'raw':
      if (!names.raw) throw new Unsayable();
      return names.raw(t.v);
    case 'const': return { t: 'const', id: t.id };
    case 'val': return { t: 'lit', v: t.v };
    case 'attr': return { t: 'attr', attr: t.f, of: termToNP(t.x, names) };
    case 'calc': {
      if (t.op === '*' && t.b.t === 'val' && t.b.v.t === 'num' && t.b.v.pct && t.a.t !== 'calc' && t.a.t !== 'val') return { t: 'part', n: t.b.v.n, of: termToNP(t.a, names) };
      const a = termToNP(t.a, names);
      const b = termToNP(t.b, names);
      return a.t === 'calc' && a.op === t.op && (t.op === '+' || t.op === '*') ? { ...a, xs: [...a.xs, b] } : { t: 'calc', op: t.op, xs: [a, b] };
    }
    case 'agg': {
      const head = { t: 'agg' as const, op: t.op, noun: { kind: t.kind }, ...(t.of?.t === 'attr' && { attr: t.of.f }) };
      if (names.style !== 'such' || t.f.t === 'true') return { ...head, ...rel(t.f, t.v, names) };
      const [letter, ...letters] = names.letters ?? [];
      if (!letter) throw new Unsayable();
      return { ...head, letter, such: toCond(t.f, { ...names, letters, of: (v) => (v === t.v ? { t: 'ref', letter } : names.of(v)) }) };
    }
  }
}

const parts = (f: Form): Form[] => (f.t === 'and' ? f.fs : f.t === 'true' ? [] : [f]);

/** 关于 v 的几个条件 → 定语。 */
function rel(f: Form, v: string, names: Names): { rel?: Cond } {
  const xs = gather(parts(f).filter((x) => !isAuto(x)).map((x) => toCond(x, { ...names, hole: v, seated: [], style: 'in' })).map((x) => (x.t === 'or' ? one('or', gather(x.xs, 'or')) : x)), 'and');
  return xs.length ? { rel: xs.length > 1 ? { t: 'and', xs } : xs[0] } : {};
}

const one = (t: 'and' | 'or', xs: Cond[]): Cond => (xs.length > 1 ? { t, xs } : xs[0]);
/** 小安提交的、小博提交的 → 小安和小博都提交的。同一件事，只有做的人不同。 */
function gather(xs: Cond[], op: 'and' | 'or'): Cond[] {
  type Pred = Extract<Cond, { t: 'pred' }>;
  const out: Cond[] = [];
  const met = new Map<string, Pred & { args: NP[] }>();
  for (const x of xs) {
    const who = x.t === 'pred' && !x.neg && x.args.length > 1 && x.args[0].t === 'name' && x.args.some((y) => y.t === 'gap') ? x.args[0] : undefined;
    const key = who && JSON.stringify({ ...x, args: (x as Pred).args.slice(1) });
    const old = key && met.get(key);
    if (old) {
      const [a, ...rest] = old.args;
      old.args = [a.t === 'list' ? { ...a, xs: [...a.xs, who!] } : { t: 'list', op, xs: [a, who!], ...(op === 'and' && { all: 'both' }) } as NP, ...rest];
      continue;
    }
    const copy = who ? ({ ...x, args: [...(x as Pred).args] } as Pred) : x;
    if (who) met.set(key!, copy as Pred);
    out.push(copy);
  }
  return out;
}

const mentions = (x: unknown, v: string): boolean => JSON.stringify(x).includes(`{"t":"var","v":"${v}"}`);
/** v 在这个条件里直接占着的位置（或在它的“……的……”最里面）。 */
function seat(f: Form, v: string): number {
  // 里面还有一层量词时，看最里面的主干；那一层的定语里提到 v 就不行，指不到
  if ((f.t === 'all' || f.t === 'num') && !parts(f.when).some((x) => !isAuto(x) && mentions(x, v))) return seat(f.f, v);
  const at = (t: Term): boolean => (t.t === 'var' ? t.v === v : t.t === 'attr' && at(t.x));
  const xs = f.t === 'pred' ? f.xs : f.t === 'cmp' ? [f.a, f.b] : f.t === 'has' || f.t === 'isa' ? [f.x] : [];
  const hits = xs.flatMap((x, i) => (mentions(x, v) ? [i] : []));
  return hits.length === 1 && at(xs[hits[0]]) ? hits[0] : -1;
}

/** 把带量词的名词短语放进 f 里 v 的位置。 */
function seated(f: Form, v: string, np: NP, names: Names): Cond {
  return toCond(f, { ...names, seated: [...(names.seated ?? []), v], of: (w) => (w === v ? np : names.of(w)) });
}

/** 量词按由外到内的先后说；主语总是先说的，所以它若在里层就没法这样说。 */
function spoken(xs: Term[], names: Names): { order?: number[] } {
  const seats = (names.seated ?? []).map((v) => xs.findIndex((x) => mentions(x, v))).filter((i) => i >= 0);
  if (seats.indexOf(0) > 0) throw new Unsayable();
  const rest = xs.map((_, i) => i).filter((i) => !seats.includes(i) && i > 0);
  const order = [0, ...seats.filter((i) => i > 0), ...rest];
  return seats.length > 1 && order.some((s, i) => s !== i) ? { order } : {};
}

export function toCond(f: Form, names: Names): Cond {
  switch (f.t) {
    case 'true': throw new Unsayable();
    case 'pred': return { t: 'pred', pred: f.p, args: f.xs.map((x) => termToNP(x, names)), ...(f.done && { done: true }), ...spoken(f.xs, names) };
    case 'isa': return { t: 'isa', a: termToNP(f.x, names), kind: f.kind };
    case 'has': return { t: 'has', attr: f.f, of: termToNP(f.x, names) };
    case 'cmp': return { t: 'cmp', op: f.op, a: termToNP(f.a, names), b: termToNP(f.b, names) };
    case 'and':
    case 'or': {
      const xs = f.fs.filter((x) => !isAuto(x)).map((x) => toCond(x, names));
      if (!xs.length) throw new Unsayable();
      return xs.length > 1 ? { t: f.t, xs } : xs[0];
    }
    case 'not': {
      const g = f.f;
      if (g.t === 'pred' || g.t === 'isa' || g.t === 'has') return { ...toCond(g, names), neg: true } as Cond;
      if (g.t === 'cmp' && !empty(g.a) && !empty(g.b)) return toCond({ ...g, op: NEGATED[g.op] }, names);
      return { t: 'nor', xs: g.t === 'or' ? g.fs.map((x) => toCond(x, names)) : [toCond(g, names)] };
    }
    case 'all': {
      if (names.style === 'such' || names.style === 'mix') return lettered(f, { all: true }, f.f, inside(names), and(...parts(f.when).filter((x) => !isAuto(x))));
      // “没有一个没有顾客提交的订单”绕了两层；说“对于每个订单甲，有顾客提交甲”
      if (names.style === 'there' && f.when.t === 'true' && f.f.t === 'num' && f.f.op === '>=') return lettered(f, { all: true }, f.f, { ...names, style: 'in' });
      if (names.style && names.style !== 'in') return toCond({ t: 'num', v: f.v, kind: f.kind, when: f.when, f: not(f.f), op: '<=', n: '0' }, names);
      if (seat(f.f, f.v) >= 0) return seated(f.f, f.v, { t: 'each', noun: { kind: f.kind }, ...rel(f.when, f.v, names) }, names);
      if (f.f.t === 'not' && seat(f.f.f, f.v) >= 0) return seated(f.f.f, f.v, { t: 'none', noun: { kind: f.kind }, ...rel(f.when, f.v, names) }, names);
      throw new Unsayable();
    }
    case 'num': {
      const items = [...parts(f.when), ...parts(f.f)].filter((x, i, all) => !isAuto(x) && all.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i);
      if ((names.style === 'such' || names.style === 'mix') && items.length) return lettered(f, { op: f.op, n: f.n }, items.length > 1 ? { t: 'and', fs: items } : items[0], inside(names));
      const make = (r: { rel?: Cond }): NP => (f.op === '<=' && f.n === '0' ? { t: 'none', noun: { kind: f.kind }, ...r } : { t: 'count', op: f.op, n: f.n, noun: { kind: f.kind }, ...r });
      // 主干用最后一个能让它落座的条件，其余的写成定语；都不行就说“有……”
      // “至少 2 个小叶没有批准的订单必须延误”听着像在要求它们延误；说“必须有至少 2 个延误且小叶没有批准的订单”
      const there = names.style === 'there' || (items.length > 1 && items.at(-1)!.t === 'not');
      for (let i = there ? -1 : items.length - 1; i >= 0; i--) {
        const x = items[i];
        if (!['pred', 'num', 'all'].includes(x.t) || seat(x, f.v) < 0) continue;
        const others = items.filter((_, k) => k !== i);
        return seated(x, f.v, make(others.length ? rel(and(...others), f.v, names) : {}), names);
      }
      return { t: 'there', np: make(items.length ? rel(and(...items), f.v, names) : {}) };
    }
  }
}

const inside = (names: Names): Names => (names.style === 'mix' ? { ...names, style: 'in' } : names);
/** 起个字母：对于每个商店甲，…… / 有至少 2 个商店甲使得……。 */
function lettered(f: { v: string; kind: Id }, q: { all?: true; op?: Op; n?: string }, body: Form, names: Names, when: Form = { t: 'true' }): Cond {
  const [letter, ...letters] = names.letters ?? [];
  if (!letter) throw new Unsayable();
  const inner: Names = { ...names, letters, of: (v) => (v === f.v ? { t: 'ref', letter } : names.of(v)) };
  return { t: 'such', ...q, noun: { kind: f.kind }, letter, ...(when.t !== 'true' && { when: toCond(when, inner) }), body: toCond(body, inner) };
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** 给每个变量安排称呼：同一个名词只有一个就叫“该订单”，有几个就用字母。lettered：说了不止一回的一律用字母（只说一回的，字母没有用处）。 */
function call(vars: Var[], overlap: (a: Id, b: Id) => boolean, lettered: (v: string) => boolean): Map<string, { noun: Noun; letter?: string }> {
  const out = new Map<string, { noun: Noun; letter?: string }>();
  const taken = new Set(vars.flatMap((x) => (x.letter ? [x.letter] : [])));
  const free = [...LETTERS].filter((l) => !taken.has(l));
  for (const x of vars) {
    // 黄金顾客也是顾客，“该顾客”就可能指他
    const twins = lettered(x.v) || vars.some((y) => y !== x && overlap(y.kind, x.kind));
    out.set(x.v, { noun: { kind: x.kind }, ...(twins && { letter: x.letter ?? free.shift()! }) });
  }
  return out;
}

const simple = (f: Form): boolean => f.t === 'pred' || f.t === 'has' || f.t === 'isa' || f.t === 'cmp' || (f.t === 'not' && ['pred', 'has', 'isa'].includes(f.f.t));

/** 几条要求说的是同一个“每个顾客”：只引一次，放在一起说。 */
const together = (cs: Claim[], late: boolean): { mode: Claim['mode']; fs: Form[] }[] =>
  late && cs.every((c) => c.mode === 'must') ? [{ mode: 'must', fs: cs.map((c) => c.f) }] : cs.map((c) => ({ mode: c.mode, fs: [c.f] }));

/** 说的是“每个……”“没有……”。rel：只看带着定语的。 */
const sweeping = (c: Cond, rel = false): boolean =>
  (c.t === 'pred' ? c.args : c.t === 'cmp' ? [c.a, c.b] : c.t === 'there' ? [c.np] : []).some((x) => { const r = root(x); return (r.t === 'each' || r.t === 'none') && (!rel || !!r.rel); });

/** 几条要求说的是同一位：该顾客不得提交 O1，且不得推荐小安。合成一条，别的结论跟在后面。说的不是同一位，就没有这种说法。 */
function shared(all: RuleAst['then']): RuleAst['then'] {
  const who = (c: Cond) => (c.t === 'pred' && !c.order ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : undefined);
  const musts = all.filter((x) => x.mode === 'must');
  const subj = musts.length > 1 ? who(musts[0].c) : undefined;
  if (!subj || !['ref', 'name'].includes(subj.t) || !musts.every((x) => JSON.stringify(who(x.c)) === JSON.stringify(subj))) throw new Unsayable();
  const gap: NP = { t: 'gap' };
  const open = (c: Cond): Cond => (c.t === 'pred' ? { ...c, args: [gap, ...c.args.slice(1)] } : c.t === 'has' ? { ...c, of: gap } : { ...c, a: gap } as Cond);
  return [{ mode: 'must', c: { t: 'apply', subj, body: { t: 'and', xs: musts.map((x) => open(x.c)) } } }, ...tail(all.filter((x) => x.mode !== 'must'))];
}

/** 每个结论都是要求，又没法各说各的：必须满足：以下各项都成立：…… */
function boxed(all: RuleAst['then']): RuleAst['then'] {
  if (all.length < 2 || !all.every((x) => x.mode === 'must')) throw new Unsayable();
  return [{ mode: 'must', c: { t: 'and', list: true, xs: all.map((x) => x.c) } }];
}

/**
 * 几个结论怎么排。说得简单的先说；说不进一行的收在一张表里，放在后面：
 * “小安推荐每个顾客，且小安是会员”听着是两条规则，“小安是会员或小安提交 O1，且小安提交 O2”看不出先算哪个。
 * “必须满足：……”会把后面的话都包进去，所以合成一个，放在最后。
 */
function tail(all: RuleAst['then']): RuleAst['then'] {
  // “不要为 O1 退款，且感谢小安”听不出“不要”管到哪里；要做的先说
  const not = (x: RuleAst['then'][number]) => x.mode === 'do' && 'neg' in x.c && !!x.c.neg;
  const then = [...all.filter((x) => !not(x)), ...all.filter(not)];
  if (then.length < 2) return then;
  const hard = (c: Cond) => ['or', 'nor', 'such'].includes(c.t);
  const facts = then.filter((x) => x.mode === 'is');
  const listed = facts.some((x) => hard(x.c) || sweeping(x.c)) ? facts : [];
  const wide = then.filter((x) => x.mode === 'must' && (x.c.t === 'and' || hard(x.c) || sweeping(x.c, true)));
  const list = (mode: Claim['mode'], cs: Cond[]): RuleAst['then'] => (!cs.length ? [] : [{ mode, c: mode === 'must' && cs.length === 1 && !sweeping(cs[0]) ? (cs[0].t === 'and' || cs[0].t === 'or' ? { ...cs[0], list: true } : cs[0]) : { t: 'and', list: true, xs: cs } }]);
  return [...then.filter((x) => !listed.includes(x) && !wide.includes(x)), ...list('is', listed.map((x) => x.c)), ...list('must', wide.map((x) => x.c))];
}

/**
 * “不同的记号，不同的东西”带来的不等，读回来时多半会自己加上，不用说。
 * 加不上的（“比别的订单都多”里的“别的”）要明说：订单甲不是 O1。
 */
function spell<T extends Said>(s: T, style: Style): T {
  const pair = (a: Term, b: Term) => [a, b].map((x) => JSON.stringify(x)).sort().join();
  const met = new Set<string>();
  const each = (x: unknown, f: (y: Record<string, unknown>) => unknown): unknown =>
    Array.isArray(x) ? x.map((y) => each(y, f)) : x && typeof x === 'object' ? f(x as Record<string, unknown>) : x;
  const inside = (x: Record<string, unknown>, f: (y: Record<string, unknown>) => unknown) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, each(v, f)]));
  const meet = (x: unknown, into: Set<string>) => each(x, function scan(y): unknown {
    const f = y as unknown as Form;
    if (f.t === 'pred') f.xs.forEach((a, i) => f.xs.slice(0, i).forEach((b) => into.add(pair(a, b))));
    return inside(y, scan);
  });
  meet(s, met);
  /** 乙推荐某个推荐甲或小博推荐的顾客：只在“或”的一支里碰面，另一支里没有谁替它加上“不是甲”。 */
  const everywhere = (f: Form, p: string): boolean => {
    if (f.t === 'or') return f.fs.every((x) => everywhere(x, p));
    if (f.t === 'and') return f.fs.some((x) => everywhere(x, p));
    const own = new Set<string>();
    meet(f, own);
    return own.has(p);
  };
  const vars = new Set(s.vars.filter((x) => !x.lifted).map((x) => x.v));
  const known = (t: Term) => t.t === 'var' && vars.has(t.v);
  const go = (x: Record<string, unknown>): unknown => {
    const f = x as unknown as Form;
    if (isAuto(f) && f.t === 'cmp') return met.has(pair(f.a, f.b)) || (known(f.a) && known(f.b)) ? f : { t: 'cmp', op: f.op, a: f.a, b: f.b };
    if (f.t === 'num' && f.when) {
      const items = [...parts(f.when), ...parts(f.f)];
      const bare = new Set<Form>(items.flatMap((y) => (isAuto(y) && y.t === 'cmp' && !(known(y.a) && known(y.b)) && met.has(pair(y.a, y.b)) && !items.some((z) => z !== y && everywhere(z, pair(y.a, y.b))) ? [y] : [])));
      const say = (g: Form): Form => and(...parts(g).map((y) => (bare.has(y) && y.t === 'cmp' ? { t: 'cmp', op: y.op, a: y.a, b: y.b } as Form : each(y, go) as Form)));
      if (bare.size) return { ...f, when: say(f.when), f: say(f.f) };
    }
    // “每个订单的总额”直接写进比较里，读回来会避开自己
    if (f.t === 'all' && style === 'in' && f.f.t === 'cmp' && seat(f.f, f.v) >= 0) return { ...f, when: { t: 'and', fs: parts(f.when).map((y) => (isAuto(y) ? y : each(y, go))) } };
    return inside(x, go);
  };
  return each(s, go) as T;
}

/** 提到句首的“每个订单”，和条件里的某订单撞了名：放回结论里说。如果小安提交某订单，则小博不得提交任何订单。 */
function lowered(s: Extract<Sense, { t: 'rule' }>, overlap: (a: Id, b: Id) => boolean): Extract<Sense, { t: 'rule' }> {
  const late = s.vars.filter((x) => x.lifted && s.vars.some((y) => y !== x && overlap(x.kind, y.kind)));
  if (!late.length || s.concls.length > 1) return s;
  const about = (f: Form, x: Var) => mentions(f, x.v);
  const [claim] = s.concls;
  const mine = [...parts(s.body), ...parts(claim.when ?? { t: 'true' })].filter((f) => late.some((x) => about(f, x)));
  // 每个条件跟着它提到的最后一个
  const f = late.reduceRight<Form>((g, x, i) => ({ t: 'all', v: x.v, kind: x.kind, when: and(...mine.filter((y) => about(y, x) && !late.slice(i + 1).some((z) => about(y, z)))), f: g }), claim.f);
  return { ...s, vars: s.vars.filter((x) => !late.includes(x)), body: and(...parts(s.body).filter((y) => !mine.includes(y))), concls: [{ mode: claim.mode, f }] };
}

/** 一句话最直白的说法。 */
export function plainAst(sense: Sense, overlap: (a: Id, b: Id) => boolean, list = false, style: Style = 'in', lettered = false, order: 'tail' | 'shared' | 'boxed' = 'tail', apart = false): RuleAst | AskAst {
  if (sense.t !== 'rule' && sense.t !== 'ask') throw new Unsayable();
  const s = spell(sense.t === 'rule' && style === 'in' && !lettered ? lowered(sense, overlap) : sense, style);
  if (s.t === 'rule') {
    // 你为每个订单退款之后、你为至少 2 个订单退款之后：做完的也可以是几个
    const step = (x?: Form): boolean => (x?.t === 'pred' ? !!x.done : (x?.t === 'all' || x?.t === 'num') && step(parts(x.f).at(-1)));
    const done = parts(s.body).filter(step);
    // 结论里的“每个顾客”包括条件里提到的那一个；提到句首就会变成“另外的每个顾客”，所以留在结论里说
    const late = style === 'such' ? s.vars.filter((x) => x.lifted && s.vars.some((y) => y !== x && overlap(x.kind, y.kind))) : [];
    const about = (f: Form) => late.some((x) => mentions(f, x.v));
    const early = s.vars.filter((x) => !late.includes(x));
    // apart：小安推荐不了自己，所以说的是小安以外的人。平常听得出来；听不出来的，就写明“该顾客不是小安”
    const besides = s.concls.map((c) => parts(c.when ?? { t: 'true' }).filter(isAuto));
    if (apart && besides.some((x) => JSON.stringify(x) !== JSON.stringify(besides[0]))) throw new Unsayable();
    const premises = [...parts(s.body), ...(apart ? besides[0] : [])].filter((x) => apart || !isAuto(x));
    const body = premises.filter((x) => !done.includes(x) && !about(x));
    // 先说可以引入东西的条件；引不出来的，在句首用“对于每个……”引
    const seen = new Set<string>();
    const intro = (v: string): NP => {
      const n = names.get(v);
      if (!n) throw new Unsayable();
      if (seen.has(v)) return ref.of(v);
      seen.add(v);
      return { t: 'new', noun: n.noun, ...(n.letter && { letter: n.letter }) };
    };
    // “如果某订单的总额不低于 O1 的总额”听不出 O1 自己算不算；“对于每个订单，如果该订单的总额……”就是都算
    const bare = (t: Term): Term => (t.t === 'attr' ? bare(t.x) : t);
    const path = (t: Term): string => (t.t === 'attr' ? `${t.f} ${path(t.x)}` : '');
    const touchy = body.some((f) => f.t === 'cmp' && ((['=', '<=', '>='].includes(f.op) && f.a.t === 'attr' && path(f.a) === path(f.b) && (bare(f.a).t === 'var') !== (bare(f.b).t === 'var')) || (f.op === '!=' && bare(f.b).t === 'var')));
    const inline = !done.length && !touchy && body.every(simple) && !late.length && s.vars.every((x) => {
      const first = body.find((f) => mentions(f, x.v));
      return first && first.t !== 'not' && seat(first, x.v) >= 0;
    });
    // 说在句首的，后面说一回就用得上字母；随说随引的，得说两回
    const said = JSON.stringify([s.body, s.concls], (_, x) => (x?.t === 'cmp' && x.auto ? undefined : x));
    const names = call(s.vars, overlap, (v) => lettered && said.split(`"v":"${v}"`).length > (inline ? 2 : 1));
    const used = [...names.values()].map((n) => n.letter);
    const letters = [...LETTERS].filter((l) => !used.includes(l));
    const ref: Names = {
      style, letters,
      of: (v) => {
        const n = names.get(v);
        if (!n) throw new Unsayable();
        return n.letter ? { t: 'ref', letter: n.letter } : { t: 'ref', noun: n.noun };
      },
    };
    const all = inline ? undefined : early.map((x): NP => {
      const n = names.get(x.v)!;
      return n.letter ? { t: 'new', noun: n.noun, letter: n.letter } : { t: 'each', noun: n.noun };
    });
    // 没有别的条件：“对于每个订单，该订单不是损坏的”直接说“任何订单都不是损坏的”
    if (style === 'in' && s.vars.length === 1 && !s.vars[0].letter && s.concls.length === 1 && !body.length && !done.length) {
      const { v, kind } = s.vars[0];
      const { mode, f } = s.concls[0];
      const [t, g] = f.t === 'not' ? (['none', f.f] as const) : (['each', f] as const);
      if (simple(g) && g.t !== 'not' && seat(g, v) >= 0) return { t: 'rule', then: [{ mode, c: seated(g, v, { t, noun: { kind } }, ref) }] };
    }
    const xs = body.map((f) => toCond(f, inline ? { of: intro, style, letters } : ref));
    return {
      t: 'rule',
      ...(all?.length && { all }),
      ...(done.length && { after: done.map((f) => toCond(f, { ...ref, style: 'in' })) }),
      ...(xs.length && { if: xs.length > 1 || list ? { t: 'and', xs, ...(list && { list }) } : xs[0] }),
      then: { tail, shared, boxed }[order](together(s.concls, late.length > 0).map(({ mode, fs }) => ({
        mode,
        c: late.reduceRight<Cond>((c, x, i) => {
          const when = i === late.length - 1 ? premises.filter(about).map((g) => toCond(g, ref)) : [];
          const n = names.get(x.v)!;
          return { t: 'such', all: true, noun: n.noun, letter: n.letter!, ...(when.length && { when: when.length > 1 ? { t: 'and', xs: when } : when[0] }), body: c };
        }, fs.length > 1 ? { t: 'and', list: true, xs: fs.map((f) => toCond(f, ref)) } : toCond(fs[0], ref)),
      }))),
    };
  }
  if (s.t === 'ask' && s.x) {
    const names: Names = { style, letters: [...LETTERS], of: () => { throw new Unsayable(); } };
    return { t: 'ask', form: 'value', np: termToNP(s.x, names) };
  }
  if (s.t === 'ask' && s.f && !s.vars.length) {
    const letters = [...LETTERS];
    const names: Names = { style, letters, of: () => { throw new Unsayable(); } };
    // 逐条列出，“或”管到哪里就看得清
    const marked = (c: Cond): Cond => (list ? JSON.parse(JSON.stringify(c), (_, x) => (x?.t === 'and' || x?.t === 'or' ? { ...x, list: true } : x)) : c);
    if (!s.free) return { t: 'ask', form: s.form, wide: true, c: marked(toCond(s.f, names)) };
    const letter = letters.shift()!;
    const { v, kind } = s.free;
    return { t: 'ask', form: s.form, c: { t: 'such', ask: s.form as 'which', noun: { kind }, letter, body: marked(toCond(s.f, { ...names, of: (w) => (w === v ? { t: 'ref', letter } : names.of(w)) })) } };
  }
  throw new Unsayable();
}


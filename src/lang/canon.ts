/**
 * 逻辑式 → 最直白的 AST。
 *
 * 不用关系从句、不省主语、混用“且/或”就逐条列出。它读起来啰嗦，但任何人读都只有一种意思。
 * 三个地方要用：列出一句话的几种读法、把证明写成话、描述会出矛盾的情形。
 */
import { NEGATED } from './build.ts';
import { Unsayable } from './en.ts';
import type { Lexicon } from './lexicon.ts';
import type { AskAst, Cond, Form, Id, Noun, NP, RuleAst, Sense, Term, Var } from './types.ts';

/** 变量该怎么称呼。hole：正在描述的那个东西（写进定语时它是空位）。 */
interface Names {
  of: (v: string) => NP;
  hole?: string;
}

export function termToNP(t: Term, names: Names): NP {
  switch (t.t) {
    case 'var': return t.v === names.hole ? { t: 'gap' } : names.of(t.v);
    case 'obj': return { t: 'name', id: t.id };
    case 'you': return { t: 'you' };
    case 'const': return { t: 'const', id: t.id };
    case 'val': return { t: 'lit', v: t.v };
    case 'attr': return { t: 'attr', attr: t.f, of: termToNP(t.x, names) };
    case 'calc': {
      if (t.op === '*' && t.b.t === 'val' && t.b.v.t === 'num' && t.b.v.pct && t.a.t !== 'calc' && t.a.t !== 'val') return { t: 'part', n: t.b.v.n, of: termToNP(t.a, names) };
      const a = termToNP(t.a, names);
      const b = termToNP(t.b, names);
      return a.t === 'calc' && a.op === t.op && (t.op === '+' || t.op === '*') ? { ...a, xs: [...a.xs, b] } : { t: 'calc', op: t.op, xs: [a, b] };
    }
    case 'agg': return { t: 'agg', op: t.op, noun: { kind: t.kind }, ...(t.of?.t === 'attr' && { attr: t.of.f }), ...rel(t.f, t.v, names) };
  }
}

const parts = (f: Form): Form[] => (f.t === 'and' ? f.fs : f.t === 'true' ? [] : [f]);
const isAuto = (f: Form) => f.t === 'cmp' && !!f.auto;

/** 关于 v 的几个条件 → 定语。 */
function rel(f: Form, v: string, names: Names): { rel?: Cond } {
  const xs = parts(f).filter((x) => !isAuto(x)).map((x) => toCond(x, { ...names, hole: v }));
  return xs.length ? { rel: xs.length > 1 ? { t: 'and', xs } : xs[0] } : {};
}

const mentions = (x: unknown, v: string): boolean => JSON.stringify(x).includes(`{"t":"var","v":"${v}"}`);
/** v 在这个条件里直接占着的位置（或在它的“……的……”最里面）。 */
function seat(f: Form, v: string): number {
  const at = (t: Term): boolean => (t.t === 'var' ? t.v === v : t.t === 'attr' && at(t.x));
  const xs = f.t === 'pred' ? f.xs : f.t === 'cmp' ? [f.a, f.b] : f.t === 'has' || f.t === 'isa' ? [f.x] : [];
  const hits = xs.flatMap((x, i) => (mentions(x, v) ? [i] : []));
  return hits.length === 1 && at(xs[hits[0]]) ? hits[0] : -1;
}

/** 把带量词的名词短语放进 f 里 v 的位置。 */
function seated(f: Form, v: string, np: NP, names: Names): Cond {
  return toCond(f, { ...names, hole: undefined, of: (w) => (w === v ? np : w === names.hole ? { t: 'gap' } : names.of(w)) });
}

export function toCond(f: Form, names: Names): Cond {
  switch (f.t) {
    case 'true': throw new Unsayable();
    case 'pred': return { t: 'pred', pred: f.p, args: f.xs.map((x) => termToNP(x, names)), ...(f.done && { done: true }) };
    case 'isa': return { t: 'isa', a: termToNP(f.x, names), kind: f.kind };
    case 'has': return { t: 'has', attr: f.f, of: termToNP(f.x, names) };
    case 'cmp': return { t: 'cmp', op: f.op, a: termToNP(f.a, names), b: termToNP(f.b, names) };
    case 'and':
    case 'or': {
      const xs = f.fs.filter((x) => !isAuto(x)).map((x) => toCond(x, names));
      return xs.length > 1 ? { t: f.t, xs } : xs[0];
    }
    case 'not': {
      const g = f.f;
      if (g.t === 'pred' || g.t === 'isa' || g.t === 'has') return { ...toCond(g, names), neg: true } as Cond;
      if (g.t === 'cmp') return toCond({ ...g, op: NEGATED[g.op] }, names);
      if (g.t === 'all') {
        const k = seat(g.f, g.v);
        if (k >= 0) return seated(g.f, g.v, { t: 'notall', noun: { kind: g.kind }, ...rel(g.when, g.v, names) }, names);
      }
      return { t: 'nor', xs: g.t === 'or' ? g.fs.map((x) => toCond(x, names)) : [toCond(g, names)] };
    }
    case 'all': {
      if (seat(f.f, f.v) >= 0) return seated(f.f, f.v, { t: 'each', noun: { kind: f.kind }, ...rel(f.when, f.v, names) }, names);
      if (f.f.t === 'not' && seat(f.f.f, f.v) >= 0) return seated(f.f.f, f.v, { t: 'none', noun: { kind: f.kind }, ...rel(f.when, f.v, names) }, names);
      throw new Unsayable();
    }
    case 'num': {
      if (f.op === '!=') return { t: 'nor', xs: [toCond({ ...f, op: '=' }, names)] };
      const items = [...parts(f.when), ...parts(f.f)].filter((x) => !isAuto(x));
      const make = (r: { rel?: Cond }): NP => (f.op === '<=' && f.n === '0' ? { t: 'none', noun: { kind: f.kind }, ...r } : { t: 'count', op: f.op, n: f.n, noun: { kind: f.kind }, ...r });
      const and = (fs: Form[]): Form => (fs.length === 1 ? fs[0] : { t: 'and', fs });
      // 主干用最后一个能让它落座的条件，其余的写成定语；都不行就说“有……”
      for (let i = items.length - 1; i >= 0; i--) {
        const x = items[i];
        if (x.t !== 'pred' || seat(x, f.v) < 0) continue;
        const others = items.filter((_, k) => k !== i);
        return seated(x, f.v, make(others.length ? rel(and(others), f.v, names) : {}), names);
      }
      return { t: 'there', np: make(items.length ? rel(and(items), f.v, names) : {}) };
    }
  }
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** 给每个变量安排称呼：同一个名词只有一个就叫“该订单”，有几个就用字母。 */
function call(vars: Var[]): Map<string, { noun: Noun; letter?: string }> {
  const out = new Map<string, { noun: Noun; letter?: string }>();
  const taken = new Set(vars.flatMap((x) => (x.letter ? [x.letter] : [])));
  const free = [...LETTERS].filter((l) => !taken.has(l));
  for (const x of vars) {
    const twins = vars.filter((y) => y.kind === x.kind);
    out.set(x.v, { noun: { kind: x.kind }, ...(twins.length > 1 && { letter: x.letter ?? free.shift()! }) });
  }
  return out;
}

const simple = (f: Form): boolean => f.t === 'pred' || f.t === 'has' || f.t === 'isa' || f.t === 'cmp' || (f.t === 'not' && ['pred', 'has', 'isa'].includes(f.f.t));

/** 一句话最直白的说法。 */
export function plainAst(s: Sense, _lex: Lexicon): RuleAst | AskAst {
  if (s.t === 'rule') {
    if (s.concls.some((c) => c.vars.length)) throw new Unsayable();
    const names = call(s.vars);
    const ref: Names = { of: (v) => (names.get(v)!.letter ? { t: 'ref', letter: names.get(v)!.letter } : { t: 'ref', noun: names.get(v)!.noun }) };
    const body = parts(s.body).filter((x) => !isAuto(x));
    // 先说可以引入东西的条件；引不出来的，在句首用“对于每个……”引
    const seen = new Set<string>();
    const intro = (v: string): NP => {
      if (seen.has(v)) return ref.of(v);
      seen.add(v);
      const n = names.get(v)!;
      return { t: 'new', noun: n.noun, ...(n.letter && { letter: n.letter }) };
    };
    const inline = body.every(simple) && s.vars.every((x) => {
      const first = body.find((f) => mentions(f, x.v));
      return first && first.t !== 'not' && seat(first, x.v) >= 0;
    });
    const all = inline ? undefined : s.vars.map((x): NP => {
      const n = names.get(x.v)!;
      return n.letter ? { t: 'new', noun: n.noun, letter: n.letter } : { t: 'each', noun: n.noun };
    });
    const xs = body.map((f) => toCond(f, inline ? { of: intro } : ref));
    return {
      t: 'rule',
      ...(all?.length && { all }),
      ...(xs.length && { if: xs.length > 1 ? { t: 'and', xs } : xs[0] }),
      then: s.concls.map(({ mode, f }) => ({ mode, c: toCond(f, ref) })),
    };
  }
  throw new Unsayable();
}

/** 结论 → 一句断言，变量换成具体的东西。 */
export const ground = (f: Form, name: (v: string) => NP): Cond => toCond(f, { of: name });
export type { Id };

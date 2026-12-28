/** 两种语言的文法共用的 AST 小工具。 */
import type { Ctx, Hit, P } from './grammar.ts';
import type { Part } from './lexicon.ts';
import { Rat } from './rational.ts';
import type { AskAst, Cond, Lit, Noun, NP, Op, RuleAst } from './types.ts';

/** 写成记号的比较，两种语言通用。等号留给“= 另一种语言”。 */
export const SYMBOLS: [string, Op][] = [['>=', '>='], ['≥', '>='], ['<=', '<='], ['≤', '<='], ['>', '>'], ['<', '<']];
export const NEGATED: Record<Op, Op> = { '=': '!=', '!=': '=', '<': '>=', '>=': '<', '>': '<=', '<=': '>' };

/** 把谓语里空着的主语填上。并列谓语共用一个主语，保留成 apply。 */
export function fill(body: Cond, subj: NP): Cond {
  const put = (np: NP): NP => (np.t === 'gap' ? subj : np.t === 'attr' ? { ...np, of: put(np.of) } : np);
  switch (body.t) {
    // “O1 是小安提交的”：空着的是宾语
    case 'pred': return { ...body, args: body.args.map(put) };
    case 'cmp': return { ...body, a: put(body.a) };
    case 'isa': return { ...body, a: put(body.a) };
    case 'has': return { ...body, of: put(body.of) };
    default: return { t: 'apply', subj, body };
  }
}

/** Who places O1 / 谁提交 O1：是哪一种，看动词的主语要什么；问的得是人。 */
export const whoAsks = (c: Ctx, hits: Hit<Cond>[]): Hit<AskAst>[] => hits.flatMap(({ v, i }) => {
  const p = (v.t === 'and' || v.t === 'or' ? v.xs : [v]).find((x) => x.t === 'pred');
  const type = p?.t === 'pred' ? c.lex.preds.get(p.pred)!.places[p.args.findIndex((x) => x.t === 'gap')] : undefined;
  return type?.k === 'obj' && c.lex.animate(type.kind) ? [{ v: { t: 'ask', form: 'which', c: fill(v, { t: 'which', noun: { kind: type.kind } }) }, i }] : [];
});

/**
 * “除非某订单是损坏的，否则该订单……”“An order is refundable if …”：先引出来的东西，等于在最前面说“对于每个订单”。
 */
export function ahead(c: Cond, want: (x: NP) => boolean = (x) => x.t !== 'each'): { all: NP[]; c: Cond } {
  const all: NP[] = [];
  const out = mapNP(c, (x) => {
    if ((x.t !== 'new' && x.t !== 'any' && x.t !== 'each') || !want(x)) return undefined;
    const { noun, rel } = x;
    const letter = x.t === 'new' ? x.letter : undefined;
    all.push(letter ? x : { t: 'each', noun, ...(rel && { rel }) });
    return letter ? { t: 'ref', letter } : { t: 'ref', noun };
  });
  return { all, c: out };
}

/**
 * 除非某订单是损坏的，否则为该订单退款：后面指回来的，才是对每一个说的。
 * “除非某个主管批准 O1，否则……”没有指回来，说的就是有这么一个。
 */
export function unlessFirst(unless: Cond, then: RuleAst['then']): { all: NP[]; unless: Cond } {
  const back = pointed(then);
  const h = ahead(unless, (x) => x.t !== 'each' && back(x));
  return { all: h.all, unless: h.c };
}
/** 那些话里有没有指回这一个：该订单、订单甲、the buyer。like：说法不同也可能指的是它（a gold customer … the customer）。 */
export function pointed(by: unknown, like: (a: Noun, b: Noun) => boolean = () => false): (x: NP) => boolean {
  const text = JSON.stringify(by);
  const nouns = [...text.matchAll(/\{"t":"ref","noun":(\{[^{}]*\})\}/g)].map((m) => JSON.parse(m[1]) as Noun);
  return (x) => 'noun' in x && !!x.noun && (('letter' in x && x.letter ? text.includes(`"letter":"${x.letter}"`) : nouns.some((y) => JSON.stringify(y) === JSON.stringify(x.noun) || like(x.noun!, y))) || text.includes('"t":"role"'));
}
/**
 * “Ann must refer Bob and must place O1 unless …”：一个主语做了两件事，句尾的条件是两件都管，还是只管后一件？
 * 一个“是”说了两样（是可退款的且延误的，除非……）也一样看不出来；不得（既……又……）是一件事。
 */
export const twoDeeds = (then: RuleAst['then']): boolean => then.length > 1 || then.some(({ c }) => c.t === 'apply' && c.body.t === 'and' && root(c.subj).t !== 'none');

/** 数，可以是负的：-5。减号要紧挨着数，前面隔开；“10-5”是减法。 */
export const signed = (number: P<string>): P<string> => (c, i) => {
  const [before, sign, next] = [c.toks[i - 1], c.toks[i], c.toks[i + 1]];
  const minus = sign?.s === '-' && next?.k === 'num' && sign.b === next.a && !(before && before.b === sign.a && ['num', 'word'].includes(before.k));
  return minus ? number(c, i + 1).map((h) => ({ v: `-${h.v}`, i: h.i })) : number(c, i);
};

/**
 * 至少比 X 多 10 新元：≥ X + 10；至少比 X 少 10：≤ X − 10。说了“至少、至多、正好”，就只有一种意思。
 * 多 10% 是 X 的 110%。
 */
export function beyond(limit: '>=' | '<=' | '=', more: boolean, by: Lit, x: NP): Cond | null {
  if (by.t !== 'num') return null;
  const op = more || limit === '=' ? limit : limit === '>=' ? '<=' : '>=';
  const share = by.pct && Rat.of(1).add(more ? Rat.of(by.n) : Rat.of(by.n).neg());
  if (share && share.sign <= 0) return null;
  return { t: 'cmp', op, a: { t: 'gap' }, b: share ? { t: 'part', n: share.toString(), of: x } : { t: 'calc', op: more ? '+' : '-', xs: [x, { t: 'lit', v: by }] } };
}

/** 定语里指着前面说过的东西：住在该病房的病人。 */
export const pointing = (x: NP): boolean => 'rel' in x && !!x.rel && /"t":"ref","noun"/.test(JSON.stringify(x.rel));

/** 有任何住在该病房的病人：有没有这么一个，否定了就是一个都没有。 */
export const some1 = (x: NP): NP => (x.t === 'any' ? { t: 'new', noun: x.noun, ...(x.rel && { rel: x.rel }) } : x);

/** 名词带着的定语从句，记下来写在前面还是后面：它说的可能是外面那一个，也可能是并列的几个。 */
export const hang = <C extends Cond | undefined>(c: C, at: 'before' | 'after'): C => (c ? { ...c, hangs: at } : c);

/** 问句里有没有否定。no：“没有一个……”算不算（中文算：“没有提交任何订单吗”；英文的 no 不算）。 */
export function negative(c: Cond | undefined, no: boolean): boolean {
  if (!c) return false;
  if (c.t === 'and' || c.t === 'or') return c.xs.some((x) => negative(x, no));
  const none = (x: NP) => root(x).t === 'notall' || (no && root(x).t === 'none');
  if (c.t === 'apply') return none(c.subj) || negative(c.body, no);
  if (c.t === 'there') return c.np.t === 'none';
  // 有订单没有延误吗？问的是有没有
  const first = c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : undefined;
  if (first && root(first).t === 'new' && (root(first) as { some?: string }).some === 'there') return false;
  if (c.t === 'such' || c.t === 'nor' || c.t === 'mixed') return c.t !== 'mixed' && c.t !== 'such';
  return !!c.loose || (no && isNeg(c)) || (c.t === 'pred' ? c.args.some(none) : none(c.t === 'has' ? c.of : c.a));
}

/** 名词短语最里面的那个：“每个订单的总额”里的“每个订单”。 */
export const root = (x: NP): NP => (x.t === 'attr' || x.t === 'part' ? root(x.of) : x);
type Pred1 = Extract<Cond, { t: 'pred' }>;
/** 定语里的“每个顾客提交的”，没有写“都”的那一个。 */
export const ownIn = (rel: Cond | undefined): Pred1 | undefined => (rel?.t === 'and' ? rel.xs : [rel]).find((x): x is Pred1 => x?.t === 'pred' && !!x.own);
/** 换掉最里面的那个，外面的“……的总额”保留。 */
export const reroot = (x: NP, y: NP): NP => (x.t === 'attr' ? { t: 'attr', attr: x.attr, of: reroot(x.of, y) } : x.t === 'part' ? { ...x, of: reroot(x.of, y) } : y);
/** “任何订单”换成“每个订单”；别的不动。 */
export const every = (x: NP): NP => {
  const r = root(x);
  return r.t === 'any' ? reroot(x, { ...r, t: 'each' }) : x;
};

/** 在否定的管辖之下，“至少 1 个订单”就是“任何订单”。 */
export const anyOf = (x: NP): NP => {
  const r = root(x);
  return r.t === 'count' && r.op === '>=' && r.n === '1' ? reroot(x, { t: 'any', noun: r.noun, ...(r.rel && { rel: r.rel }) }) : x;
};

/** 可能算不出来的数：一个也没有时的最大、最小，除数可能是 0 的除法。 */
const hollow = (x: NP): boolean => (x.t === 'agg' ? x.op === 'max' || x.op === 'min' : x.t === 'calc' ? (x.op === '/' && x.xs.slice(1).some((y) => y.t !== 'lit')) || x.xs.some(hollow) : (x.t === 'attr' || x.t === 'part') && hollow(x.of));
/** “没有超过最大总额”不能说成“至多是最大总额”：一个也没有时，前一句成立，后一句不成立。 */
export const unturned = (c: Cond): boolean => c.t === 'cmp' && !!c.not && c.op !== '!=' && (hollow(c.a) || hollow(c.b));

/** 否定一个简单谓语；并列的谓语不能直接加“不”。 */
export function negate(c: Cond): Cond | null {
  switch (c.t) {
    case 'pred':
    case 'isa':
    case 'has': {
      const { neg, ...rest } = c;
      return neg ? rest : { ...c, neg: true };
    }
    // “不比任何订单多”就是“至多和每个订单一样多”
    case 'cmp': {
      const { flipped, not, ...rest } = c;
      const r = root(c.b);
      const op = NEGATED[c.op];
      // “不超过 O1 或 O2 的总额”：“不”只管“超过”，还是整个都管？只指着一样东西时，两种说法一样
      const deep = ['count', 'each', 'none', 'notall'].includes(r.t) || (r.t === 'new' && !r.letter) || (r.t === 'list' && op !== '!=');
      return { ...rest, op, b: every(c.b), ...(!not && { not: true }), ...(!flipped && deep && { flipped: true }) };
    }
    case 'there': {
      const np = c.own ? without(c.np) : null;
      return np && { ...c, np };
    }
    default: return null;
  }
}

/** There must not be any order / 不得有超过 2 个订单：不许有，就是必须没有、必须不超过。 */
export const without = (x: NP): NP | null => {
  const { t } = x;
  return t === 'any' || (t === 'new' && !x.letter) ? { t: 'none', noun: x.noun, ...(x.rel && { rel: x.rel }) } : t === 'count' && !x.bare && x.op !== '=' ? { ...x, op: NEGATED[x.op] } : null;
};
/** 不得推荐某顾客：禁止的事，说的是随便哪一个。 */
export function ban(c: Cond): Cond | null {
  const no = negate(c);
  const any = (x: NP): NP => { const r = root(x); return r.t === 'new' && !r.letter ? reroot(x, { t: 'any', noun: r.noun, ...(r.rel && { rel: r.rel }) }) : x; };
  return no && (no.t === 'pred' ? { ...no, args: no.args.map(any) } : no.t === 'cmp' ? { ...no, b: any(no.b) } : no);
}

export const isNeg = (c: Cond): boolean => ('neg' in c && !!c.neg) || (c.t === 'cmp' && c.op === '!=') || (c.t === 'there' && !!c.own && c.np.t === 'none');
/** “没有提交 O1 或推荐小安”：后面几项没有自己的“没有”，前面那个管不管得到，记下来。 */
export function spread(c: Cond): Cond {
  if (c.t !== 'and' && c.t !== 'or') return c;
  const first = c.xs.findIndex(isNeg);
  return first >= 0 && c.xs.slice(first).some((x) => !isNeg(x) && negate(x)) ? { ...c, spread: first + 1 } : c;
}
/** 否定管着后面几项：不（A 或 B）＝ 不 A 且 不 B。 */
export function overAll(c: Cond & { t: 'and' | 'or' }): Cond {
  const { spread: at, ...rest } = c;
  const from = at! - 1;
  let to = from + 1;
  while (to < c.xs.length && !isNeg(c.xs[to])) to++;
  // 不能直接加“不”的，说成“以下不成立”：这种读法不能丢
  const inner: Cond = { t: c.t === 'and' ? 'or' : 'and', xs: [c.xs[from], ...c.xs.slice(from + 1, to).map((x): Cond => negate(x) ?? { t: 'nor', xs: [x], made: true })] };
  const xs = [...c.xs.slice(0, from), inner, ...c.xs.slice(to)];
  return xs.length > 1 ? ({ ...rest, xs } as Cond) : inner;
}

/** 句式里各位置说出来的先后；和编号一致就不写。 */
export function mention(parts: Part[]): { order?: number[] } {
  const order = [0, ...parts.flatMap((p) => ('slot' in p ? [p.slot] : []))];
  return order.every((s, i) => s === i) ? {} : { order };
}

/** 有管辖范围的词组：换了先后，意思就变了。 */
export const scoped = (x: NP): boolean => {
  const r = x.t === 'attr' || x.t === 'part' ? x.of : undefined;
  return r ? scoped(r) : x.t === 'each' || x.t === 'none' || x.t === 'notall' || x.t === 'count';
};

/** 照这种句式说，量词的先后还和原来一样吗？ */
export function sameScope(c: Extract<Cond, { t: 'pred' }>, parts: Part[]): boolean {
  const said = (order: number[]) => order.filter((i) => scoped(c.args[i])).join();
  return said(c.order ?? c.args.map((_, i) => i)) === said(mention(parts).order ?? c.args.map((_, i) => i));
}

/** 从句里宾语的空位：gap2 → gap。 */
export const openGap = (args: NP[]): NP[] => args.map((a) => (a.t === 'gap2' ? { t: 'gap' } : a));

/**
 * A 和 B 和 C；A 或 B。混用“和”“或”时不替作者分组，原样记成 mixed。
 * 只用逗号隔开的几项，跟着后面第一个连词走。
 */
export function chain(p: P<Cond>, conj: P<'and' | 'or' | ','>): P<Cond> {
  return (c, i) => {
    const out: Hit<Cond>[] = [];
    let open = p(c, i).map((h) => ({ xs: [h.v], ops: [] as ('and' | 'or' | ',')[], i: h.i }));
    while (open.length) {
      for (const s of open) {
        if (s.xs.length === 1) out.push({ v: s.xs[0], i: s.i });
        else if (s.ops.at(-1) !== ',') {
          const ops: ('and' | 'or')[] = [];
          for (let k = s.ops.length - 1; k >= 0; k--) ops[k] = s.ops[k] === ',' ? ops[k + 1] : (s.ops[k] as 'and' | 'or');
          out.push({ v: ops.every((o) => o === ops[0]) ? { t: ops[0], xs: s.xs } : { t: 'mixed', xs: s.xs, ops }, i: s.i });
        }
      }
      open = open.flatMap((s) => conj(c, s.i).flatMap((o) => p(c, o.i).map((h) => ({ xs: [...s.xs, h.v], ops: [...s.ops, o.v], i: h.i }))));
    }
    return out;
  };
}

/** “是会员或学生且推荐小安”：一行里“且”“或”都有，又没有括号，看不出先算哪个。摊平了记成 mixed；没有混用就返回 null。 */
export function tangled(c: Cond, pick: (x: Cond) => boolean = () => true): Cond | null {
  if (c.t !== 'and' && c.t !== 'or' && c.t !== 'mixed') return null;
  // both … and … 自成一组，不会弄混；带着“不”的那组，“不”管到哪里另外去分。状态是草稿或已付款且延误：“已付款且延误”也连得起来
  const parts = (x: Cond): { op: 'and' | 'or'; xs: Cond[] } | undefined =>
    !pick(x) ? undefined
    : (x.t === 'and' || x.t === 'or') && x.t !== c.t && !x.either && !x.joint && !x.spread ? { op: x.t, xs: x.xs }
    : x.t === 'cmp' && x.op === '=' && x.b.t === 'list' && x.b.op !== c.t && !x.b.none ? { op: x.b.op, xs: x.b.xs.map((b) => ({ ...x, b })) } : undefined;
  if (!c.xs.some(parts)) return null;
  const ops: ('and' | 'or')[] = [];
  const xs = c.xs.flatMap((x, i) => {
    if (i) ops.push(c.t === 'mixed' ? c.ops[i - 1] : c.t);
    const p = parts(x);
    p?.xs.slice(1).forEach(() => ops.push(p.op));
    return p?.xs ?? [x];
  });
  return { t: 'mixed', xs, ops };
}

/** 几个名字并列。只用逗号隔开的，跟着最后那个连词走；comma：没有连词时逗号算什么（中文的顿号就是“和”）。 */
export function names(item: P<NP>, conj: P<'and' | 'or' | ','>, comma?: 'and'): P<NP> {
  return (c, i) => {
    const out: Hit<NP>[] = [];
    let open = item(c, i).map((h) => ({ xs: [h.v], ops: [] as ('and' | 'or' | ',')[], i: h.i }));
    while (open.length) {
      for (const s of open) {
        const said = new Set(s.ops.filter((o) => o !== ','));
        const op = said.size ? [...said][0] : comma;
        if (s.xs.length > 1 && said.size < 2 && op && (!said.size || s.ops.at(-1) !== ',')) out.push({ v: { t: 'list', op: op as 'and', xs: s.xs }, i: s.i });
      }
      open = open.flatMap((s) => conj(c, s.i).flatMap((o) => item(c, o.i).map((h) => ({ xs: [...s.xs, h.v], ops: [...s.ops, o.v], i: h.i }))));
    }
    return out;
  };
}

/**
 * 逐行的条目：同一缩进的 `- ` 属于同一张表，更深的缩进是嵌套的表。
 * 一项到行尾为止；表后面接着说的话要另起一行。这样“- A 且 B”里的 B 属于谁就没有疑问。
 */
export function bullets(item: P<Cond>, tail: string[]): P<Cond[]> {
  return (c, i) => {
    const first = c.toks[i];
    if (first?.k !== 'bullet') return c.miss(i, '- …');
    const out: Hit<Cond[]>[] = [];
    let open: Hit<Cond[]>[] = [{ v: [], i }];
    while (open.length) {
      const next: Hit<Cond[]>[] = [];
      for (const s of open) {
        const t = c.toks[s.i];
        if (t?.k === 'bullet' && t.ind === first.ind) {
          for (const h of item(c, s.i + 1)) {
            const skip = c.toks[h.i]?.k === 'punct' && tail.includes(c.toks[h.i].s) ? 1 : 0;
            const after = c.toks[h.i + skip];
            if (!after || after.k === 'bullet' || after.nl) next.push({ v: [...s.v, h.v], i: h.i + skip });
          }
        } else if (s.v.length) out.push(s);
      }
      open = next;
    }
    return out;
  };
}

/** 一句话里所有直接的条件（不进关系从句）。 */
export function conds(c: Cond): Cond[] {
  if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'mixed') return c.xs.flatMap(conds);
  if (c.t === 'apply' || c.t === 'such') return conds(c.body);
  return [c];
}

/** 对 AST 里的每个名词短语做替换（自上而下，不改被替换出来的部分）。 */
export function mapNP(c: Cond, f: (np: NP) => NP | undefined): Cond {
  const np = (x: NP): NP => {
    const y = f(x);
    if (y) return y;
    switch (x.t) {
      case 'attr': return { ...x, of: np(x.of) };
      case 'calc': return { ...x, xs: x.xs.map(np) };
      case 'part': return { ...x, of: np(x.of) };
      case 'agg': return { ...x, ...(x.rel && { rel: cond(x.rel) }), ...(x.such && { such: cond(x.such) }) };
      default: return 'rel' in x && x.rel ? { ...x, rel: cond(x.rel) } : x;
    }
  };
  const cond = (x: Cond): Cond => {
    switch (x.t) {
      case 'pred': return { ...x, args: x.args.map(np) };
      case 'cmp': return { ...x, a: np(x.a), b: np(x.b) };
      case 'isa': return { ...x, a: np(x.a) };
      case 'has': return { ...x, of: np(x.of) };
      case 'there': return { ...x, np: np(x.np) };
      case 'apply': return { ...x, subj: np(x.subj), body: cond(x.body) };
      case 'such': return { ...x, ...(x.when && { when: cond(x.when) }), body: cond(x.body) };
      default: return { ...x, xs: x.xs.map(cond) };
    }
  };
  return cond(c);
}

/** 这个词组能不能直接放在“是”的右边：必须指着一个确定的东西或值。 */
export function definite(np: NP): boolean {
  switch (np.t) {
    case 'name':
    case 'ref':
    case 'const':
    case 'lit':
    case 'agg':
    case 'role':
    case 'list': return true;
    case 'new': return np.letter !== undefined;
    case 'attr': return np.of.t === 'new' || definite(np.of);
    case 'part': return definite(np.of);
    case 'calc': return np.xs.every(definite);
    default: return false;
  }
}

/** 几句都要成立；空的不算。 */
export const all = (...xs: (Cond | undefined)[]): Cond => {
  const ys = xs.flatMap((x) => (x ? (x.t === 'and' && !x.spread ? x.xs : [x]) : []));
  return ys.length > 1 ? { t: 'and', xs: ys } : ys[0];
};

/** 一个条件里直接出现的名词短语，按说出来的先后。 */
export function fields(c: Cond): NP[] {
  switch (c.t) {
    case 'pred': return (c.order ?? c.args.map((_, i) => i)).map((i) => c.args[i]);
    case 'cmp': return [c.a, c.b];
    case 'isa': return [c.a];
    case 'has': return [c.of];
    case 'there': return [c.np];
    default: return [];
  }
}
export function refill(c: Cond, xs: NP[]): Cond {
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
/** 定语里的空位换成这个称呼：“小安提交的 __” → “小安提交甲”。里面更小的定语有自己的空位，不动。 */
export function about(rel: Cond | undefined, who: NP): Cond | undefined {
  const np = (x: NP): NP => {
    if (x.t === 'gap') return who;
    if (x.t === 'attr' || x.t === 'part') return { ...x, of: np(x.of) };
    if (x.t === 'calc') return { ...x, xs: x.xs.map(np) };
    return x.t === 'agg' && x.such ? { ...x, such: go(x.such) } : x;
  };
  const go = (c: Cond): Cond => {
    switch (c.t) {
      case 'and':
      case 'or':
      case 'nor':
      case 'mixed': return { ...c, xs: c.xs.map(go) };
      case 'apply': return { ...c, subj: np(c.subj) };
      case 'such': return { ...c, ...(c.when && { when: go(c.when) }), body: go(c.body) };
      default: return refill(c, fields(c).map(np));
    }
  };
  return rel && go(rel);
}

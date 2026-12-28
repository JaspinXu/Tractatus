/**
 * 结构上的歧义。
 *
 * 有些句子只有一棵语法树，读的人却会分成两派：“Every order is not refundable” 是一个都不能退，还是不都能退？
 * 别的受控语言在这里立一条规矩，替作者选一种；不知道这条规矩的人就被误导了。
 * 这里把每一种读法都展开成单独的 AST，交给后面去数：读得通的不止一种，就退回给作者选。
 *
 * 展开出来的每一种都必须搭得起来。搭不起来的会在后面被当成“读不通”丢掉，剩下的那种就成了偷偷选的。
 * 所以“有这么一个”一律起个字母，用“有……使得……”来说：它放在哪里都放得下。
 */
import { hung } from './attach.ts';
import { about, all, fields, fill, isNeg, mapNP, negate, NEGATED, overAll, ownIn, refill, reroot, root, tangled, twoDeeds } from './build.ts';
import { Fault } from './fault.ts';
import type { Lexicon } from './lexicon.ts';
import { Rat } from './rational.ts';
import { kindBy, overheard, recall, subjectOf, twice } from './refer.ts';
import type { AskAst, Ast, Cond, Id, Mode, Noun, NP, Op, RuleAst } from './types.ts';

export interface Reading {
  ast: Ast;
  /** 哪一类歧义；没有就是原句本来的样子。 */
  code?: string;
  /** 定语说的是谁：不写就是紧挨着的那个名词，几就是往外数第几种。 */
  hung?: number;
}
/** 展开读法时用得到的那一点词典。 */
type Words = Pick<Lexicon, 'overlap' | 'isa' | 'fits' | 'animate' | 'attrs' | 'preds' | 'names' | 'verb'>;

/** 一处改写的结果。 */
interface V<T> {
  v: T;
  code?: string;
  /** 要在外面先引入的东西：“某顾客提交的订单的数量”里的“某顾客”，说的是每一位顾客。 */
  ahead?: Cond[];
  /** 它的定语。放在后面说，因为里面可能指回这半句话里才引出来的东西：“某顾客没有退回该顾客提交的某订单”。 */
  after?: Cond[];
}
/**
 * 这半句话站在哪里：
 *   intro  条件里：“某订单”可以引入一样东西，整句话都能指回它；
 *   rel    条件里的定语，也能引入；
 *   concl  结论里；
 *   fixed  在否定、量词的管辖之下：“某订单”只能是“有这么一个”；
 *   sum    计数、合计的定语里：“某顾客”可能是随便哪位，也可能是一位一位地算。
 */
type Pos = 'intro' | 'rel' | 'concl' | 'fixed' | 'sum';

type Many = Extract<Cond, { t: 'and' }> | Extract<Cond, { t: 'or' }>;
type Concl = { mode: Mode; c: Cond; not?: true };
type Item = ({ k: 'if' | 'unless'; c: Cond }) | ({ k: 'then' } & Concl);
/** 能带定语的名词短语。 */
type Full = { noun: Noun; rel?: Cond; letter?: string };

type List = Extract<NP, { t: 'list' }>;

/** 读法太多时不必都展开：已经足够说明这句话说不清了。 */
const MAX = 24;

function product<T>(xs: V<T>[][]): V<T[]>[] {
  let out: V<T[]>[] = [{ v: [] }];
  for (const x of xs) {
    out = out.flatMap((a) => x.map((b) => ({ v: [...a.v, b.v], code: a.code ?? b.code, ahead: [...(a.ahead ?? []), ...(b.ahead ?? [])], after: [...(a.after ?? []), ...(b.after ?? [])] })));
    if (out.length > MAX) out.length = MAX;
  }
  return out;
}
const each = <T, R>(xs: V<T>[], f: (x: T) => R): V<R>[] => xs.map((x) => ({ ...x, v: f(x.v) }));

/** 有管辖范围的词组是哪一种。 */
const kindOf = (x: NP) => {
  const { t } = root(x);
  return t === 'each' || t === 'none' || t === 'notall' || t === 'count' || t === 'any' ? t : undefined;
};

const isNew = (x: NP): boolean => { const r = root(x); return r.t === 'new' && !r.letter; };
/** 会引出东西，或者有管辖范围。 */
const opens = (x: NP) => !!kindOf(x) || ['new', 'which', 'howmany'].includes(root(x).t);

const plain = (n: Full): { noun: Noun; rel?: Cond } => ({ noun: n.noun, ...(n.rel && { rel: n.rel }) });
const none = (n: Full): NP => ({ t: 'none', ...plain(n) });
/** 至少一个。 */
const one = (n: Full): NP => ({ t: 'count', op: '>=', n: '1', ...plain(n) });
/** 不得推荐某会员或某学生：禁止的话里，说的是随便哪个会员、随便哪个学生。 */
const anyOf = (x: List): List => (x.op === 'or' && x.xs.some((y) => y.t === 'new') ? { ...x, xs: x.xs.map((y) => {
  if (y.t !== 'new' || y.letter) return y;
  if (y.some === 'certain') throw new Fault('needs-name', { noun: y.noun });
  return { t: 'any', ...plain(y) };
}) } : x);
const isWhole = (x: NP): boolean => { const r = root(x); return r.t === 'each' && !!r.whole; };
type Full1 = Extract<NP, { noun: Noun; rel?: Cond }>;
/** 这个名词短语里，带着“每个顾客提交的”这种定语的那一个。“任何顾客提交的”另有办法（any），除非后面写了“都”。 */
function apiece(x: NP): Full1 | undefined {
  if (x.t === 'attr' || x.t === 'part') return apiece(x.of);
  if (x.t === 'calc') return x.xs.map(apiece).find(Boolean);
  const own = 'rel' in x ? mark(x) : undefined;
  return own && (own.args.some((y) => root(y).t === 'each') || (x.t === 'agg' && x.per)) ? (x as Full1) : undefined;
}
/** 定语里带着“每个”的那一句。数个数、求合计时，宾语里的“每个”也一样：批准每个订单的员工有几个，是一单一单地数，还是数批准了全部的？ */
const mark = (x: Full1): Extract<Cond, { t: 'pred' }> | undefined =>
  ownIn(x.rel) ?? (x.t === 'agg' ? (x.rel?.t === 'and' ? x.rel.xs : [x.rel]).find((c): c is Extract<Cond, { t: 'pred' }> => c?.t === 'pred' && !c.neg && !c.joint && c.args.slice(1).some((y) => root(y).t === 'each')) : undefined);
/** 换掉里面的某一个名词短语。 */
const swap = (x: NP, from: NP, to: NP): NP =>
  x === from ? to : x.t === 'attr' || x.t === 'part' ? { ...x, of: swap(x.of, from, to) } : x.t === 'calc' ? { ...x, xs: x.xs.map((y) => swap(y, from, to)) } : x;
/** 说的是几样东西的同一个数：O1 和 O2 的总额、所有订单的总额。写在算式里、几成里（……的总额的 20%），也一样有两说。 */
const pooled = (x: NP): Extract<NP, { t: 'attr' }> | undefined =>
  x.t === 'part' ? pooled(x.of) : x.t === 'calc' ? x.xs.map(pooled).find(Boolean) : x.t === 'attr' && (root(x).t === 'list' || isWhole(x)) ? x : undefined;
/** 只说了个数。 */
const bare = (x: NP): boolean => { const r = root(x); return r.t === 'count' && !!r.bare; };
const exactly = (x: NP): NP[] => {
  const { bare: _, ...n } = x as Extract<NP, { t: 'count' }>;
  return [{ ...n, op: '=' }, { ...n, op: '>=' }];
};
const denies = (c: Cond): boolean => 'neg' in c && !!c.neg;
/** 说“不”的：没有提交、不是 5 新元；不得超过、is not more than 也是，翻过来写成了“至多”，说的还是“不”。at most、至多不算。 */
const refuses = (c: Cond): boolean => denies(c) || (c.t === 'cmp' && (c.op === '!=' || (c.op !== '=' && !!(c.loose || c.ban || c.flipped))));
const tight = (c: Cond): Cond => {
  const { loose: _, ...rest } = c;
  return rest as Cond;
};
/** 名字、值：写出来就定了是哪一个。 */
const fixed = (x: NP): boolean => x.t === 'name' || x.t === 'const' || x.t === 'lit';
/** 状态是草稿、状态是已付款：说的是同一样东西，等于不同的值。一样东西不会同时是两样。 */
const rivals = (xs: Cond[]): boolean => {
  const same = (x: Cond) => x.t === 'cmp' && (x.op === '=' || x.op === '!=') && fixed(x.b) ? JSON.stringify(x.a) : undefined;
  return xs.length > 1 && !!same(xs[0]) && xs.every((x) => same(x) === same(xs[0]));
};
/** 算式里随手引出来的一样东西：the total of an order plus 5 SGD。 */
const inSum = (x: NP): NP | undefined =>
  x.t === 'calc' ? x.xs.map((y) => (y.t === 'calc' ? inSum(y) : root(y))).find((y) => y?.t === 'new' && !y.letter) : x.t === 'attr' || x.t === 'part' ? inSum(x.of) : undefined;

class Expand {
  private readonly asking: boolean;
  private readonly lex: Words;
  private n = 0;
  /** 每个字母说的是哪一种东西。 */
  private readonly tags = new Map<string, Id>();
  constructor(ast: Ast, lex: Words) {
    this.asking = ast.t === 'ask';
    this.lex = lex;
    JSON.stringify(ast, (_, x) => { if (x?.letter && x.noun) this.tags.set(x.letter, x.noun.kind); return x; });
  }
  /** 临时的字母，和作者写的不会撞上；呈现时不用它。 */
  private letter(): string { return `~${++this.n}`; }

  /** “小叶和小丁的上级”断成“小叶，和小丁的上级”，词和词对不对得上：上级自己也是员工，或者名单里有的不是员工。 */
  private divides(x: Extract<NP, { t: 'attr' }>, r: List): boolean {
    let y: NP = x;
    while (y.t === 'attr' && y.of.t === 'attr') y = y.of;
    const { of } = this.lex.attrs.get((y as typeof x).attr)!;
    const { type } = this.lex.attrs.get(x.attr)!;
    return (type.k === 'obj' && this.lex.overlap(type.kind, of)) || !r.xs.every((n) => n.t === 'name' && this.lex.isa(this.lex.names.get(n.id)!.kind, of));
  }

  /** O1 和 O2 的总额、the total of the orders that Ann places：各自的，或者加在一起的。只有数加得起来。 */
  private shares(x: Extract<NP, { t: 'attr' }>): NP[] {
    const r = root(x);
    const sum = this.lex.attrs.get(x.attr)!.type.k === 'num';
    if (r.t === 'list') {
      const own = r.xs.map((y) => reroot(x, y));
      // 王工和王工的组长：两处是同一个人，“的组长”就只能跟着后一个
      if (x.split && new Set(r.xs.map((y) => JSON.stringify(y))).size < r.xs.length) return [r.all ? ({ ...x.split, all: r.all } as NP) : x.split];
      // 小安和小博的额度都超过……：说了“都”，就是各自的
      return [
        // the status of neither O1 nor O2：O1 的不是，O2 的也不是
        { t: 'list', op: r.op, xs: own, ...(r.all && { all: r.all }), ...(r.none && { none: true }) },
        ...(sum && r.op === 'and' && r.all !== '都' && !r.none ? [{ t: 'calc', op: '+', xs: own } as NP] : []),
        ...(x.split && this.divides(x, r) ? [r.all ? ({ ...x.split, all: r.all } as NP) : x.split] : []),
      ];
    }
    const n = plain(r as Full);
    const all = r.t === 'each' && r.whole === 'all';
    return [reroot(x, { t: 'each', ...n }), ...(sum && x.of === r ? [{ t: 'agg', op: 'sum', attr: x.attr, ...n, ...(all && { per: true }) } as NP] : [])];
  }

  /** it 写在一句话里的 x 位置上，这句话的几种说法。算式里放不下“每个”和名单，各自的就一样一样地说。 */
  private pool(it: Extract<NP, { t: 'attr' }>, x: NP, make: (y: NP) => Cond): Cond[] {
    const put = (y: NP) => make(swap(x, it, y));
    return this.shares(it).map((y) => {
      const r = root(y);
      if (x !== it && y.t === 'list' && y.none) throw new Fault('list-mixed');
      if (x !== it && y.t === 'list') return { t: y.op, xs: y.xs.map(put), apart: true };
      if (x.t !== 'calc' || y.t !== 'attr' || r.t !== 'each') return put(y);
      const who: NP = { t: 'ref', letter: this.letter() };
      const rel = about(r.rel, who);
      return { t: 'such', all: true, noun: r.noun, letter: who.letter!, ...(rel && { when: rel }), body: put(reroot(y, who)), made: true };
    });
  }

  /** 有这么一个（或这么几个）N，使得 c；c 里第 k 个位置就是它。 */
  private such(n: Full, c: Cond, k: number, how: { all: true } | { op: '>=' | '<=' | '=' | '<' | '>' | '!='; n: string } = { op: '>=', n: '1' }): Cond {
    const letter = this.letter();
    const who: NP = { t: 'ref', letter };
    const body = refill(c, fields(c).map((x, i) => (i === k ? reroot(x, who) : x)));
    const rel = about(n.rel, who);
    if ('all' in how) return { t: 'such', all: true, noun: n.noun, letter, ...(rel && { when: rel }), body, made: true };
    return { t: 'such', ...how, noun: n.noun, letter, body: all(rel, body), made: true };
  }

  /** 先引入它，再说 c：有某订单，该顾客没有提交该订单。 */
  private first(n: Full, c: Cond, k: number, pos: Pos, code: string): V<Cond>[] {
    const letter = n.letter ?? this.letter();
    const who: NP = { t: 'ref', letter };
    const rel = about(n.rel, who);
    // 定语里指着别的东西，就等这半句话把它引出来再说
    const later = rel && JSON.stringify(rel).replaceAll(`{"t":"ref","letter":"${letter}"}`, '').match(/"t":"(ref|role)"/);
    const rest = refill(c, fields(c).map((x, i) => (i === k ? reroot(x, who) : x)));
    return this.expand(rest, pos).map((y) => ({
      v: y.v, code,
      ahead: [{ t: 'there', np: { t: 'new', noun: n.noun, letter }, made: true }, ...(rel && !later ? [rel] : []), ...(y.ahead ?? [])],
      after: [...(rel && later ? [rel] : []), ...(y.after ?? [])],
    }));
  }

  /** 名词短语自己的定语从句里也可能有歧义。 */
  /**
   * 每个顾客提交的订单的数量：每位顾客各算各的，还是只算每个顾客都提交过的？
   * put 把换过的名词短语放回原来的半句话里。
   */
  private apart(h: Full1, put: (y: NP) => Cond, pos: Pos): V<Cond>[] {
    const own = mark(h)!;
    if (h.t === 'which' || h.t === 'howmany') throw new Fault('each-asks', { asked: h.noun, who: (root(own.args[own.own ? 0 : own.args.findIndex((x) => root(x).t === 'each')]) as Full).noun });
    const { own: _, ...shared } = own;
    const at = own.own ? 0 : own.args.findIndex((x) => root(x).t === 'each');
    const who = root(own.args[at]) as Full;
    const from = (c: Cond): Cond => {
      const { per: __, ...rest } = h as Extract<NP, { t: 'agg' }>;
      return put({ ...rest, rel: h.rel === own ? c : { ...(h.rel as Many), xs: (h.rel as Many).xs.map((x) => (x === own ? c : x)) } });
    };
    const by = (x: NP): Cond => ({ ...shared, args: own.args.map((y, i) => (i === at ? reroot(y, x) : y)) });
    const mine = (): Cond => {
      // 每个顾客提交的每个订单都……：就是“任何顾客提交的任何订单都……”
      if (h.t === 'each' && !own.neg) return from(by({ t: 'new', some: 'bare', ...plain(who) }));
      const letter = `~${this.letter()}`;
      const ref: NP = { t: 'ref', letter };
      const when = about(who.rel, ref);
      return { t: 'such', all: true, noun: who.noun, letter, ...(when && { when }), body: from(by(ref)), made: true };
    };
    const all = h.t === 'agg' && h.per;
    // not placed by every customer：否定自己就有两说，已经把“每位各自的”那种包括进去了
    if (own.neg && own.loose && h.t === 'each') return this.cond(from({ ...shared, joint: true }), pos);
    return [...(all ? [] : [from({ ...shared, joint: true })]), mine()].flatMap((x) => this.cond(x, pos).map((y) => ({ ...y, ...(!all && { code: 'each-own' }) })));
  }

  np(x: NP, pos: Pos): V<NP>[] {
    if (x.t === 'attr' || x.t === 'part') return each(this.np(x.of, pos), (of) => ({ ...x, of }));
    if (x.t === 'calc') return each(product(x.xs.map((y) => this.np(y, pos))), (xs) => ({ ...x, xs }));
    if (x.t === 'agg' && x.such) return each(this.cond(x.such, 'fixed'), (such) => ({ ...x, such }));
    if (!('rel' in x) || !x.rel) return [{ v: x }];
    const free = x.t === 'new' ? pos !== 'fixed' && pos !== 'sum' : x.t === 'which' || x.t === 'howmany' || ((x.t === 'each' || x.t === 'none') && pos === 'concl');
    return each(this.cond(x.rel, free ? 'rel' : x.t === 'agg' || pos === 'sum' ? 'sum' : 'fixed'), (rel) => ({ ...x, rel }));
  }

  /** 小安和小博提交的订单的数量是多少？定语里有几种读法，问的就是几个数。 */
  value(x: NP): V<NP>[] {
    const out = this.np(x, 'fixed');
    // 某顾客提交的订单的数量：一位一个数
    const each = out.flatMap((y) => y.ahead ?? []).find((y) => y.t === 'there');
    if (each) throw new Fault('cannot-introduce', { noun: (each.np as Full).noun });
    return out;
  }

  cond(c: Cond, pos: Pos): V<Cond>[] {
    const out = this.expand(c, pos);
    // 这里能引入东西，里面托出来的就在这里引入
    return pos === 'intro' || pos === 'rel' ? out.map((x) => (x.ahead?.length ? { v: all(...x.ahead, x.v, ...(x.after ?? [])), code: x.code } : x)) : out;
  }

  private expand(c: Cond, pos: Pos): V<Cond>[] {
    const again = (code: string, ...cs: Cond[]) => cs.flatMap((x) => this.cond(x, pos).map((y) => ({ ...y, code })));
    switch (c.t) {
      case 'and':
      case 'or': {
        // 状态不得是草稿或已付款：总有一样不是，“不全是”等于没说
        if (c.either === 'list-not' && rivals(c.xs)) return this.cond({ t: 'and', xs: c.xs }, pos);
        // 不是损坏的或延误的：两样都不是；还是不是损坏的，或者延误？后一种里，“不”只管头一样
        if (c.either === 'list-not' && c.t === 'or' && c.xs.every(isNeg)) return again('spread', { t: 'and', xs: c.xs }, { t: 'or', xs: c.xs.map((x, i) => (i ? negate(x)! : x)) });
        if (c.either) return again(c.either, { t: 'and', xs: c.xs }, { t: 'or', xs: c.xs });
        if (c.t === 'and' && c.xs.some((x, i) => x.t === 'cmp' && x.op === '=' && root(x.a).t === 'gap' && c.xs.slice(0, i).some((y) => rivals([y, x]) && (y as typeof x).op === '='))) throw new Fault('one-thing');
        // 提交超过 5 个订单或超过 2 个延误的订单：后半句少了动词
        for (const x of c.xs) if (x.t === 'cmp' && x.a.t === 'gap' && x.b.t === 'count') throw new Fault('say-verb', { pred: (c.xs.find((y) => y.t === 'pred') as { pred: Id } | undefined)?.pred, noun: x.b.noun });
        if (c.shift) {
          const { shift: _, ...rest } = c;
          const ways = this.dropped(rest as Many, pos);
          return ways.length > 1 ? again('shift', ...ways) : this.expand(ways[0], pos);
        }
        if (c.spread) {
          const { spread: _, ...apart } = c;
          if (rivals(c.xs) && c.t === 'and') throw new Fault('one-thing');
          if (rivals(c.xs)) return this.cond(overAll(c), pos);
          return again('spread', apart as Cond, overAll(c));
        }
        // 是草稿，或已付款且 O1 延误：名单里隔着逗号，“且”就不一定管着整个名单
        const wide = tangled(c, (x) => x.t === 'cmp' && x.b.t === 'list' && !!x.b.wide);
        if (wide) return this.expand(wide, pos);
        // 一人说一遍展开来的，每一项自成一组，不和别的混着算
        const flat = c.apart || c.boxed ? null : this.crossed(c);
        if (flat) return again('and-or', ...flat);
        return each(product(c.xs.map((x) => this.cond(x, pos))), (xs) => ({ ...c, xs }));
      }
      case 'such': {
        const { body } = c;
        // 定语和主干是这里拼起来的，不会混
        const core = c.made && body.t === 'and' ? each(product(body.xs.map((x) => this.cond(x, 'fixed'))), (xs): Cond => ({ ...body, xs })) : this.cond(body, 'fixed');
        return each(product<Cond | null>([c.when ? this.cond(c.when, 'fixed') : [{ v: null }], core]), ([when, body]) => ({ ...c, ...(when && { when }), body: body! }));
      }
      case 'nor': {
        // 以下各项都不成立：- 小安和小博是会员。两个都不是，还是不全是？
        const k = c.made ? -1 : c.xs.findIndex((x) => !!listed(x));
        if (k >= 0) return again('list-not', ...listed(c.xs[k])!.map((x) => ({ ...c, xs: c.xs.map((y, i) => (i === k ? x : y)) })));
        return each(product(c.xs.map((x) => this.cond(x, pos))), (xs) => ({ ...c, xs }));
      }
      case 'mixed': return again('and-or', ...groupings(c.xs, c.ops));
      case 'apply': return this.apply(c, pos);
      default: return this.clause(c, pos);
    }
  }

  /**
   * 小安推荐某订单的买家且是会员：中文的后半句省了主语，说的是小安，还是前面那半句里说到的买家？
   * 每半句各有几位可能的主语：原来那位，和在它前面说到的每一样；对不上词的，后面自然读不通。
   * 前面说到的就是个名字（推荐小博且是会员），没有人会听成说的是他。
   */
  private dropped(c: Many, pos: Pos): Cond[] {
    interface Said { j: number; k: number; np: NP; kind: Id; letter?: string }
    const met = c.xs.slice(0, -1).flatMap((x, j): Said[] => (x.t !== 'pred' || x.neg ? [] : x.args.flatMap((np, k): Said[] => {
      const kind = k ? (np.t === 'ref' && np.letter ? this.tags.get(np.letter) : kindBy(np, this.lex)) : undefined;
      if (!kind || np.t === 'name' || !c.xs.slice(j + 1).some((y) => this.suits(y, kind))) return [];
      const r = root(np);
      if (r.t === 'new') return [{ j, k, np, kind, letter: r.letter ?? `~${this.letter()}` }];
      // 推荐至少 1 个顾客且是会员、推荐任何顾客且是会员：是会员的是谁，得写出来
      if (!['ref', 'name', 'role'].includes(r.t)) throw new Fault('who-half', { noun: (r as Full).noun, attr: np.t === 'attr' ? np.attr : undefined });
      return [{ j, k, np, kind }];
    })));
    if (!met.length) return [c];
    const it = ({ np, letter }: Said): NP => (letter ? reroot(np, { t: 'ref', letter }) : np);
    let ways: (Said | null)[][] = [[]];
    c.xs.forEach((x, i) => { ways = ways.flatMap((w) => [null, ...met.filter((y) => y.j < i && this.suits(x, y.kind))].map((y) => [...w, y])).slice(0, MAX); });
    return ways.map((who) => {
      const used = new Set(who.filter((y): y is Said => !!y));
      if (!used.size) return c;
      const news = [...used].filter((y) => y.letter);
      const xs = c.xs.map((x, i): Cond => {
        const mine = news.filter((y) => y.j === i);
        const said = mine.length && x.t === 'pred' ? { ...x, args: x.args.map((y, k) => { const m = mine.find((z) => z.k === k); return m ? reroot(y, pos === 'intro' || pos === 'rel' ? { ...(root(y) as Extract<NP, { t: 'new' }>), letter: m.letter } : { t: 'ref', letter: m.letter }) : y; }) } : x;
        const s = who[i];
        return s ? fill(said, it(s)) : said;
      });
      if (pos === 'intro' || pos === 'rel') return { t: 'and', xs, made: true };
      // 这里引不出东西来，就说成“有这么一个，使得……”
      return news.reduce<Cond>((body, y) => {
        const { noun, rel } = root(y.np) as Full;
        return { t: 'such', op: '>=', n: '1', noun, letter: y.letter!, body: all(about(rel, { t: 'ref', letter: y.letter! }), body), made: true };
      }, { t: 'and', xs, made: true });
    });
  }

  /** 省了主语的半句话，能不能说的是那一种东西。 */
  private suits(c: Cond, kind: Id): boolean {
    const own = (x: NP): Id | undefined => (x.t === 'attr' ? (x.of.t === 'gap' ? this.lex.attrs.get(x.attr)!.of : own(x.of)) : x.t === 'part' ? own(x.of) : undefined);
    const has = (x: NP): boolean => { const of = own(x); return !!of && this.lex.isa(kind, of); };
    switch (c.t) {
      case 'pred': return c.args.some((x, i) => (x.t === 'gap' ? this.lex.fits({ k: 'obj', kind }, this.lex.preds.get(c.pred)!.places[i]) : has(x)));
      case 'cmp': { const b = kindBy(c.b, this.lex); return c.a.t === 'gap' ? !!b && this.lex.overlap(kind, b) : has(c.a); }
      case 'isa': return c.a.t === 'gap' ? this.lex.overlap(kind, c.kind) : has(c.a);
      case 'has': return c.of.t === 'gap' ? this.lex.isa(kind, this.lex.attrs.get(c.attr)!.of) : has(c.of);
      case 'and':
      case 'or':
      case 'nor':
      case 'mixed': return c.xs.every((x) => this.suits(x, kind));
      default: return false;
    }
  }

  /** 一个主语，几个谓语。 */
  private apply(c: Extract<Cond, { t: 'apply' }>, pos: Pos): V<Cond>[] {
    // 如果某顾客的担保人是小安且是会员：是会员的是小安，还是这位顾客？
    if (c.body.t === 'and' && c.body.shift && c.subj.t === 'attr') {
      const [first, ...rest] = c.body.xs;
      const owner = root(c.subj);
      const kind = kindBy(owner, this.lex);
      const { type } = this.lex.attrs.get(c.subj.attr)!;
      if (first.t === 'cmp' && first.op === '=' && first.b.t === 'name' && kind && ['new', 'ref', 'each'].includes(owner.t) && type.k === 'obj' && rest.some((y) => this.suits(y, kind) && this.suits(y, type.kind))) throw new Fault('who-half', { noun: (owner as Partial<Full>).noun ?? { kind } });
    }
    const r = root(c.subj);
    // No customer may both refer neither Ann nor Bob and place O1：和 may refer neither 一样，绕了两层
    if ((r.t === 'none' || r.t === 'notall') && neither(c.body)) throw new Fault('list-mixed');
    const put = (y: NP): Cond => ({ ...c, subj: reroot(c.subj, y) });
    const mine = apiece(c.subj);
    if (mine) return this.apart(mine, (y) => ({ ...c, subj: swap(c.subj, mine, y) }), pos);
    // The totals of O1 and O2 are not 5 SGD or 10 SGD：各自的，还是加在一起的？后面几项说的是同一个
    const it = pooled(c.subj);
    if (it) {
      const ways = this.pool(it, c.subj, (subj) => ({ ...c, subj }));
      return ways.flatMap((y) => this.cond(y, pos)).map((x) => (ways.length > 1 ? { ...x, code: this.lex.attrs.get(it.attr)!.type.k === 'num' ? 'each-or-sum' : 'list-of' } : x));
    }
    // 小安和小博不是会员或学生：先定“不”管到哪里，再一人说一遍
    if (r.t === 'list' && (c.body.t === 'and' || c.body.t === 'or') && (c.body.either || c.body.spread)) {
      const { either, spread: _, ...apart } = c.body;
      const one = rivals(apart.xs);
      if (one && !either && apart.t === 'and') throw new Fault('one-thing');
      const ways = (either ? (either === 'list-not' && one ? (['and'] as const) : (['and', 'or'] as const)).map((t): Cond => ({ t, xs: apart.xs })) : [...(one ? [] : [apart as Cond]), overAll(c.body)]);
      return ways.flatMap((body) => this.apply({ ...c, body }, pos)).map((x) => (ways.length > 1 ? { ...x, code: either ?? 'spread' } : x));
    }
    if (r.t === 'list' && r.none) throw new Fault('list-mixed');
    // 小安和小博是会员，且提交 O1
    if (r.t === 'list' && /"t":"(new|count|any|each|none|notall)"/.test(JSON.stringify(c.body))) throw new Fault('list-mixed');
    if (r.t === 'list' && !r.all && /"t":"list","op":"and"/.test(JSON.stringify(c.body))) throw new Fault('respectively');
    if (r.t === 'list') return this.cond({ t: r.op, xs: r.xs.map((x) => put(x)), apart: true } as Cond, pos);
    if (isWhole(c.subj)) {
      if (/"t":"count"/.test(JSON.stringify(c.body))) throw new Fault('list-mixed');
      return this.apply(put({ t: 'each', ...plain(r as Full) }) as typeof c, pos);
    }
    if (bare(c.subj)) return exactly(r).flatMap((x) => this.apply(put(x) as typeof c, pos)).map((x) => ({ ...x, code: 'how-many' }));
    if (r.t === 'any') return this.apply(put(this.asking || pos === 'fixed' || pos === 'sum' ? one(r) : pos === 'concl' ? { ...r, t: 'each' } : { ...r, t: 'new' }) as typeof c, pos);
    const known = pos === 'concl' ? this.known(c, pos) : undefined;
    if (known) return known;
    if (pos === 'concl' && r.t === 'new' && (r.some === 'there' || r.some === 'certain')) return this.apply(put(one(r)) as typeof c, pos);
    if (pos === 'concl' && r.t === 'new') {
      const letter = this.letter();
      const one: Cond = { t: 'such', op: '>=', n: '1', noun: r.noun, letter, body: all(about(r.rel, { t: 'ref', letter }), put({ t: 'ref', letter })), made: true };
      return [...this.apply(put({ t: 'each', ...plain(r) }) as typeof c, pos), ...this.cond(one, pos)].map((x) => ({ ...x, code: 'bare-a' }));
    }
    // 主语是“每个顾客”时，谓语里的“某订单”已经在它的管辖之下
    const under = !!kindOf(c.subj);
    // 主语只是个名字时，谓语里的“某订单”没有谁管着，先说后说都一样
    const body = this.cond(c.body, under && pos !== 'sum' ? 'fixed' : pos).map((x) => (x.code === 'scope-a' && r.t === 'each' ? { ...x, code: 'scope-each' } : x));
    const out = each(product<NP | Cond>([this.np(c.subj, pos), body]), ([s, b]): Cond => ({ ...c, subj: s as NP, body: b as Cond }));
    // 结论里托出来的是“有这么一个，使得……”，不是“对于每一个”
    return pos !== 'concl' ? out : out.map((x) => (x.ahead?.length ? { v: exists(x.ahead, x.v, x.after), code: x.code } : x));
  }

  private clause(c: Cond, pos: Pos): V<Cond>[] {
    const xs = fields(c);
    const q = xs.map(kindOf);
    const neg = denies(c);
    // 只有一种改写时，分歧不在这里，里面说的是什么就是什么
    const again = (code: string, ...cs: Cond[]) => cs.flatMap((x) => this.cond(x, pos).map((y) => (cs.length > 1 ? { ...y, code } : y)));
    const put = (k: number, y: NP) => refill(c, xs.map((x, m) => (m === k ? reroot(x, y) : x)));
    /** 第 k 个位置“一个都没有”：否定由它来说，动词就不再否定。 */
    const zero = (k: number) => tight(neg ? negate(put(k, none(root(xs[k]) as Full)))! : put(k, none(root(xs[k]) as Full)));
    // No customer may place every order that any customer places：随便谁提交过的都算进来，还是对每一位来说，都不许把他的全提交了？
    const full = q[0] === 'none' ? xs.findIndex((x, k) => k > 0 && root(x).t === 'each' && !!(root(x) as Full).rel) : -1;
    if (full > 0) {
      const r = root(xs[full]) as Full;
      const any = (r.rel!.t === 'and' ? r.rel!.xs : [r.rel!]).flatMap(fields).map(root).find((x): x is Extract<NP, { t: 'any' }> => x.t === 'any');
      const letter = `~${this.letter()}`;
      const as = (y: NP) => put(full, { ...r, rel: mapNP(r.rel!, (x) => (x === any ? y : undefined)) } as NP);
      if (any) return again('any-own', as(one(any)), { t: 'such', all: true, noun: any.noun, letter, ...(any.rel && { when: about(any.rel, { t: 'ref', letter }) }), body: as({ t: 'ref', letter }), made: true });
    }
    // 提交 3 个订单：正好 3 个，还是至少 3 个？
    const some = xs.findIndex(bare);
    if (some >= 0) return again('how-many', ...exactly(root(xs[some])).map((x) => put(some, x)));
    if (c.t === 'there') {
      // 有至少 2 个每个顾客提交的订单：大家共同的，还是各有各的？
      const own = apiece(c.np);
      return own ? this.apart(own, (y) => ({ ...c, np: swap(c.np, own, y) }), pos) : each(this.np(c.np, pos), (np) => ({ ...c, np }));
    }
    // 一个订单的总额加 5 新元必须……：每一个，还是有一个？算式里说不开，先把它引出来
    const loose = pos === 'concl' ? xs.map(inSum).find(Boolean) : undefined;
    if (loose) throw new Fault('quantified-sum', { noun: (loose as Full).noun });
    // 超过它 50%
    if (c.t === 'cmp' && c.b.t === 'part' && c.b.by) {
      const { by, ...of } = c.b;
      const n = Rat.of(of.n);
      const beyond = by === '+' ? Rat.of(1).add(n) : Rat.of(1).sub(n);
      return again('over-by', { ...c, b: of }, ...(beyond.cmp(Rat.of(0)) > 0 ? [{ ...c, b: { ...of, n: beyond.toString() } }] : []));
    }
    // O1 和 O2 的总额 / the total of the orders that Ann places：各自的，还是加在一起的？
    const sum = xs.findIndex(pooled);
    // Ann and Bob are the buyers of O1 and O2：谁对谁？
    const pair = c.t === 'cmp' && sum >= 0 ? [xs[1 - sum], root(xs[sum])] : [];
    if (pair.length && pair.every((x) => x.t === 'list' && x.op === 'and' && !x.all && !x.none)) throw new Fault('respectively');
    if (sum >= 0) {
      const it = pooled(xs[sum])!;
      const ways = this.pool(it, xs[sum], (y) => refill(c, xs.map((x, m) => (m === sum ? y : x))));
      const r = root(it);
      // No customer may refer the buyers of the late orders：和 the late orders 一样，还可能是一位都不许
      if (sum > 0 && q[0] === 'none' && r.t === 'each' && !r.all) return again('not-every', ...ways, put(sum, one(r)));
      return again(this.lex.attrs.get(it.attr)!.type.k === 'num' ? 'each-or-sum' : 'list-of', ...ways);
    }
    const whole = xs.findIndex(isWhole);
    if (whole >= 0) {
      const n = plain(root(xs[whole]) as Full);
      const every = put(whole, { t: 'each', ...n });
      // The customers who refer Ann must place at least 2 orders：每人 2 个，还是一共 2 个？和 Ann and Bob 一样说不清
      const k = whole ? -1 : xs.findIndex((x) => root(x).t === 'count');
      if (k > 0) {
        const r = root(xs[k]) as Extract<NP, { t: 'count' }>;
        const total = this.such(r, tight(neg ? negate(put(0, one(n)))! : put(0, one(n))), k, { op: r.op, n: r.n });
        return again('apiece', every, neg ? { t: 'nor', xs: [total], made: true } : total);
      }
      // The customers who place the late orders：提交了全部的，还是随便哪个都算？
      // How many patients stay in all the wards：每间都住了的有几位，还是一共住了几位？
      const all = !!(root(xs[whole]) as Extract<NP, { t: 'each' }>).all && !xs.some((x) => root(x).t === 'howmany');
      // No customer may place the late orders：不许把它们都提交了，还是一张都不许？
      const no = q[0] === 'none';
      return whole > 0 && (pos !== 'concl' || no) && !neg && !all ? again(no ? 'not-every' : 'any', every, put(whole, one(n))) : this.cond(every, pos);
    }
    // 不得超过至少 2 个订单的总额
    if (c.t === 'cmp' && c.flipped) {
      const { flipped: _, ...x } = c;
      const { not: _n, ...yes } = x;
      const back: Cond = { ...yes, op: NEGATED[c.op] };
      // 主语先说，“不”管不到它
      const not: Cond = opens(c.a) ? { t: 'apply', subj: c.a, body: { t: 'nor', xs: [{ ...back, a: { t: 'gap' } }] }, made: true } : { t: 'nor', xs: [back], made: true };
      return again(kindOf(c.b) === 'count' ? 'not-count' : 'not-far', x, not);
    }
    const known = pos === 'concl' ? this.known(c, pos) : undefined;
    if (known) return known;
    // 每个顾客提交多少个订单？
    const ask = xs.findIndex((x) => ['which', 'howmany'].includes(root(x).t));
    if (ask > 0 && xs.slice(0, ask).some((x) => ['each', 'any', 'new', 'count'].includes(root(x).t))) throw new Fault('each-asks', { asked: (root(xs[ask]) as Full).noun, who: (xs.map(root).find((x) => ['each', 'any', 'new', 'count'].includes(x.t)) as Full).noun });
    const k = xs.findIndex(apiece);
    if (k >= 0) return this.apart(apiece(xs[k])!, (y) => refill(c, xs.map((x, m) => (m === k ? swap(x, apiece(x)!, y) : x))), pos);
    const l = xs.findIndex((x) => x.t === 'list');
    if (l >= 0) return this.list(c, pos, l, again);

    // Every … not …：一个都不，还是不都？
    if (c.loose && q[0] === 'each') {
      const yes = tight(negate(c)!);
      const as = (t: 'none' | 'notall') => refill(yes, [reroot(xs[0], { t, ...plain(root(xs[0]) as Full) }), ...xs.slice(1)]);
      return [...again('every-not', as('none'), as('notall')), ...this.eachMisses(c, xs, pos)];
    }

    const a = q.indexOf('any');
    // 每位护士都必须给每位病人至少 1 剂：主语先说，管着后面；后面两个谁管谁，和主语是谁没有关系
    if (c.t === 'pred' && ['each', 'none', 'notall'].includes(q[0]!) && xs.filter((x, k) => k && (q[k] || isNew(x))).length > 1 && !(a > 0 && pos === 'concl' && !neg && q[0] !== 'none')) {
      const body = refill(c, xs.map((x, k) => (k ? x : { t: 'gap' })));
      // 没有护士可以把每种药都发给哪位病人：“哪位”说在后面，也可以管着前面
      const w = q[0] === 'none' ? xs.findIndex((x, k) => (q[k] === 'any' || isNew(x)) && q.slice(1, k).includes('each')) : -1;
      const ways = [...(w > 0 ? [this.such(root(xs[w]) as Full, body, w)] : []), body];
      if (ways.flatMap((x) => this.cond(x, 'fixed')).length > 1) return again('scope', ...ways.map((x): Cond => ({ t: 'apply', subj: xs[0], body: x, made: true })));
    }
    if (a >= 0) return this.any(c, pos, a, { again, put, zero, q });

    // 双重否定：Ann does not place no order，有人当肯定，有人当加强的否定
    const first = q.indexOf('none');
    const no = q.findIndex((x, k) => x === 'none' && k > (neg ? 0 : first));
    if (no > 0) {
      const n = root(xs[no]) as Full;
      const same = (y: NP, s?: 'each' | 'none') => tight(refill(neg ? negate(c)! : c, xs.map((x, m) => (m === no ? reroot(x, y) : m === first && s ? reroot(x, { t: s, ...plain(root(x) as Full) }) : x))));
      return again('double-not', ...(neg ? [same(one(n)), same(none(n))] : [same(one(n), 'each'), same(one(n), 'none')]));
    }

    // Ann does not place at least 2 orders：不到 2 个，还是有 2 个没提交？（more than、fewer than 没有后一种说法）
    const m = xs.findIndex((x, k) => { const r = root(x); return k > 0 && r.t === 'count' && ['>=', '<=', '='].includes(r.op) && !(r.op === '>=' && r.n === '1'); });
    if (c.t === 'pred' && neg && m > 0 && !c.joint) {
      const n = root(xs[m]) as Extract<NP, { t: 'count' }>;
      const inner = this.such(n, tight(q[0] ? refill(c, xs.map((x, i) => (i ? x : { t: 'gap' }))) : c), m, { op: n.op, n: n.n });
      return again('not-count', { ...tight(c), joint: true }, q[0] ? { t: 'apply', subj: xs[0], body: inner, made: true } : inner);
    }

    // Ann does not place every order：漏了几个，还是一个都没有？
    const e = q.findIndex((x, k) => x === 'each' && k > 0);
    if (c.t === 'pred' && neg && e > 0) {
      const n = root(xs[e]) as Full;
      // Every order must not be placed by every customer：一张一张地说，每张都有人没提交
      const inner = this.such(n, tight(q[0] ? refill(c, xs.map((x, i) => (i ? x : { t: 'gap' }))) : c), e);
      // 没有给某顾客提供每个订单：还可能是没有哪位顾客拿到了全部
      const k = xs.findIndex((x, i) => i > 0 && i !== e && root(x).t === 'new');
      return again('not-every', q[0] ? { t: 'apply', subj: xs[0], body: inner, made: true } : inner, ...(k > 0 && !q[0] ? [zero(k)] : []), zero(e));
    }

    // At least 2 judges score every entry：先数人，还是先看每一篇？
    const i = q.findIndex((x) => x === 'count');
    // offers at least 2 orders to no customer：有 2 个谁也没给，还是没有谁拿到 2 个？
    const j = q.findIndex((x, k) => k > i && (x === 'each' || x === 'count' || (i > 0 && x === 'none')));
    // 两个都只是“有这么一个”，先说谁都一样
    const some1 = (x: NP) => { const r = root(x); return r.t === 'count' && r.op === '>=' && r.n === '1'; };
    if (i >= 0 && j > i && !q.slice(0, i).some(Boolean) && !(some1(xs[i]) && some1(xs[j]) && !q.slice(j + 1).some(Boolean))) {
      const x = root(xs[i]) as Extract<NP, { t: 'count' }>;
      const y = root(xs[j]) as Full1;
      // “不”已经定下来管着后面两个：先把话说全，再说“不是这样”。主语在“不”的外面
      const { joint, ...rest } = c;
      const whole = neg && joint && i > 0 ? tight(negate(rest as Cond)!) : undefined;
      const no = (z: Cond): Cond => (whole ? { t: 'nor', xs: [z], made: true } : z);
      return again('scope', no(this.such(x, whole ?? c, i, { op: x.op, n: x.n })), no(this.such(y, whole ?? c, j, y.t === 'count' ? { op: y.op, n: y.n } : y.t === 'none' ? { op: '<=', n: '0' } : { all: true })));
    }

    // If a nurse visits every patient：同一位护士，还是每位病人都有护士去过？后面指回“该护士”，第二种就读不通。
    // If Marina sends a receipt to at least 2 customers：两个都是宾语时，后面是个数、是“一个都没有”，也一样
    const lead = xs.findIndex((x) => { const r = root(x); return r.t === 'new' && !r.some && !r.letter; });
    const w = q.findIndex((x, k) => k > lead && (x === 'each' || (lead > 0 && (x === 'count' || x === 'none'))));
    if (c.t === 'pred' && !neg && lead >= 0 && w > 0 && !q.slice(0, w).some(Boolean) && (pos === 'intro' || pos === 'rel')) {
      const n = root(xs[w]) as Full1;
      const how = n.t === 'count' ? { op: n.op, n: n.n } : n.t === 'none' ? { op: '<=' as const, n: '0' } : { all: true as const };
      // 后面还有别的“某”，就先把它引出来，剩下的接着分
      const more = xs.some((x, k) => k > lead && root(x).t === 'new');
      const first = more ? this.first({ ...(root(xs[lead]) as Full), letter: `~${this.letter()}` }, c, lead, pos, 'scope') : each(product(xs.map((x) => this.np(x, pos))), (ys) => refill(c, ys));
      return [...first, ...this.cond(this.such(n, put(lead, one(root(xs[lead]) as Full)), w, how), pos)].map((x) => ({ ...x, code: 'scope' }));
    }

    // 总额不低于至少 2 个订单的总额：它自己算不算一个？
    const self = c.t === 'cmp' && this.itself(c, pos);
    if (self) return self;

    // a / 某
    for (let k = 0; k < xs.length; k++) {
      const r = root(xs[k]);
      if (r.t !== 'new') continue;
      if (pos === 'concl' && k === 0 && (r.some === 'there' || r.some === 'certain')) return this.cond(q.slice(1).some(Boolean) ? this.such(r, c, 0) : put(0, one(r)), pos);
      if (pos === 'concl' && k === 0 && !r.some) return again('bare-a', put(0, { t: 'each', ...plain(r) }), this.such(r, c, 0));
      const under = pos === 'fixed' || pos === 'sum' || q.slice(0, k).some(Boolean) || (neg && (k > 0 || pos === 'rel'));
      if (pos !== 'concl' && !under) continue;
      const narrow = neg ? zero(k) : put(k, one(r));
      // 必须高于一个订单的总额、必须推荐一个延误的订单的买家：说的可能是每一个
      const any = pos === 'concl' && k > 0 && !r.some && !neg && xs[k] !== r ? [put(k, { t: 'each', ...plain(r) })] : [];
      if (!under && any.length) return again('bare-a', ...any, narrow);
      if (!under || (r.some === 'bare' && pos !== 'sum')) return this.cond(narrow, pos);
      const code = q.slice(0, k).includes('each') ? 'scope-each' : 'scope-a';
      // 每个员工都没有批准某订单：还可能是各有一个没批准
      const own = neg && k > 0 && q[0] === 'each' ? this.eachMisses(c, xs, pos) : [];
      if (pos === 'concl') return [...own, ...again(code, ...any, narrow, this.such(r, c, k))];
      // 每个商店都给每个顾客提供某订单：还可能是一家店有一个，给了每个顾客
      const mid = (pos === 'fixed' || pos === 'sum') && (neg || q.slice(0, k).some(Boolean));
      return [...own, ...again(code, narrow), ...(mid ? again(code, this.such(r, c, k)) : []), ...this.first(r, c, k, pos, code)];
    }
    // 是损坏的订单：是订单，而且损坏
    if (c.t === 'isa' && c.rel) {
      // 在“没有一个”“不是”的管辖之下，a member 就是随便哪个会员
      const rel = kindOf(c.a) || c.neg ? mapNP(c.rel, (x) => (x.t === 'new' && !x.letter ? one(x) : undefined)) : c.rel;
      const both: Cond = { t: 'and', xs: [{ t: 'isa', a: { t: 'gap' }, kind: c.kind, soft: true }, rel] };
      return this.cond({ t: 'apply', subj: c.a, body: c.neg ? { t: 'nor', xs: [both] } : both, made: true }, pos);
    }
    return each(product(xs.map((x) => this.np(x, pos))), (ys) => refill(c, ys));
  }

  /**
   * O1 的总额不低于至少 2 个订单的总额：和自己比也成立，那么数个数时它自己算不算？
   * 总额不低于 O1 的总额的订单：一样，O1 自己算不算？
   */
  private itself(c: Extract<Cond, { t: 'cmp' }>, pos: Pos): V<Cond>[] | undefined {
    if (!['=', '<=', '>='].includes(c.op) || c.literal) return undefined;
    const xs = [c.a, c.b];
    const what = (x: NP): string => (x.t === 'attr' ? `${x.attr} ${what(x.of)}` : x.t === 'part' ? '%' : '');
    if (!what(xs[0]) || what(xs[0]) !== what(xs[1])) return undefined;
    const code = 'itself';
    const roots = xs.map(root);
    const known = roots.find((x) => x.t === 'name' || x.t === 'ref' || x.t === 'role');
    const at = roots.findIndex((x) => x.t === 'gap' || (x.t === 'new' && !x.letter && (pos === 'intro' || pos === 'rel')));
    if (known && at >= 0) {
      const not = (a: NP): Cond => ({ t: 'cmp', op: '!=', a, b: known });
      const any = roots[at];
      if (any.t === 'new') {
        const letter = `~${this.letter()}`;
        return this.first({ ...any, letter }, c, at, pos, code).flatMap((x) => [{ ...x, v: all(not({ t: 'ref', letter }), x.v) }, x]);
      }
      const same: Cond = { ...c, literal: true };
      return [all(not(any), same), same].flatMap((x) => this.cond(x, pos)).map((x) => ({ ...x, code }));
    }
    // 两边都有个数时，先说的管着后说的
    const k = xs.findLastIndex((x) => ['count', 'none'].includes(root(x).t));
    if (k < 0) return undefined;
    const r = root(xs[k]) as Full1;
    const n = r.t === 'count' ? r : { ...r, op: '<=' as const, n: '0' };
    const it = root(xs[1 - k]);
    // 说在个数后面的“某订单”，还可能在它的管辖之下，留给后面去分
    if (it.t === 'new') return k > 0 && (pos === 'intro' || pos === 'rel') ? this.first(it, c, 1 - k, pos, code) : undefined;
    if (it.t === 'notall') return this.cond({ t: 'nor', xs: [this.such(it, c, 1 - k, { all: true })], made: true }, pos).map((x) => ({ ...x, code }));
    if (it.t === 'each' || it.t === 'none') return this.cond(this.such(it, c, 1 - k, it.t === 'each' ? { all: true } : { op: '<=', n: '0' }), pos).map((x) => ({ ...x, code }));
    if (!['name', 'ref', 'gap', 'role'].includes(it.t)) return undefined;
    const counted = this.such(n, c, k, { op: n.op, n: n.n }) as Extract<Cond, { t: 'such' }>;
    const others: Cond = { ...counted, body: all({ t: 'cmp', op: '!=', a: { t: 'ref', letter: counted.letter }, b: it }, counted.body) };
    return [others, counted].flatMap((x) => this.cond(x, pos)).map((x) => ({ ...x, code }));
  }

  /** 每个员工各有一个订单没有批准。c 是带着否定的原话，主语是“每个”。 */
  private eachMisses(c: Cond, xs: NP[], pos: Pos): V<Cond>[] {
    const k = xs.findIndex((x, i) => i > 0 && root(x).t === 'new');
    if (k < 0 || c.t !== 'pred') return [];
    const mine = this.such(root(xs[k]) as Full, tight(refill(c, fields(c).map((x, i) => (i ? x : { t: 'gap' })))), k);
    return this.cond({ t: 'apply', subj: fields(c)[0], body: mine, made: true }, pos).map((x) => ({ ...x, code: 'scope-a' }));
  }

  /** 几个名字并列：“推荐小安或小博”就是“推荐小安或推荐小博”。 */
  private list(c: Cond, pos: Pos, at: number, again: (code: string, ...cs: Cond[]) => V<Cond>[]): V<Cond>[] {
    const xs = fields(c);
    const { op, xs: names, none: no, ...more } = xs[at] as List;
    // neither Ann nor Bob：两个都不
    if (no) {
      // Neither Ann nor Bob does not place every order、O1 is not placed by neither Ann nor Bob：绕了几层，谁也说不准
      // No customer may refer neither Ann nor Bob：也是两层“不”
      if (at > 0 && ['none', 'notall'].includes(root(xs[0]).t)) throw new Fault('list-mixed');
      if (denies(c) && (at > 0 || xs.some((x, i) => i !== at && (opens(x) || x.t === 'list')))) throw new Fault('list-mixed');
      const yes = refill(c, xs.map((x, i) => (i === at ? { ...more, op, xs: names, all: '都' } : x)));
      const no = negate(yes);
      if (!no) throw new Fault('list-mixed');
      return this.cond(no, pos);
    }
    // less than 3 SGD or 10 SGD：低于 3 的本来就低于 10，写着的 3 不起作用；听的人会想，是不是“低于 3，或者正好 10”
    if (c.t === 'cmp' && op === 'or' && c.op !== '=' && c.op !== '!=' && names.every((x) => x.t === 'lit' || x.t === 'const')) throw new Fault('idle-number');
    // O1 的状态是草稿和已付款、小安和小博是 O1 的买家：一样东西不会同时是两样
    const lone = c.t === 'cmp' && (c.op === '=' || c.op === '!=') && names.every(fixed) && xs[1 - at].t !== 'list';
    // is not draft and paid：不是草稿、可是已付款，还是两样都不是？
    if (lone && op === 'and' && (c.op === '=' || (c.loose && !more.all))) throw new Fault('one-thing');
    // 所以“不是草稿或已付款”只能是两样都不是
    if (lone && c.op === '!=' && kindOf(xs[1 - at]) !== 'notall') {
      if (at > 0 && c.loose && kindOf(xs[0]) === 'each') {
        const yes = tight(negate(c)!) as Extract<Cond, { t: 'cmp' }>;
        const as = (t: 'none' | 'notall'): Cond => ({ ...yes, a: reroot(xs[0], { t, ...plain(root(xs[0]) as Full) }), b: { t: 'list', op: 'or', xs: names } });
        return again('every-not', as('none'), as('notall'));
      }
      const each: Cond[] = names.map((x) => refill(c, xs.map((y, i) => (i === at ? x : opens(xs[1 - at]) ? { t: 'gap' } : y))));
      return this.cond(opens(xs[1 - at]) ? { t: 'apply', subj: xs[1 - at], body: { t: 'and', xs: each } } : { t: 'and', xs: each, apart: true }, pos);
    }
    const many = xs[1];
    // Ann and Bob are O1's buyer and O2's buyer：谁对谁？
    if (at === 0 && c.t === 'cmp' && many.t === 'list' && !many.none && many.op === 'and' && !many.all && op === 'and' && more.all !== '都') throw new Fault('respectively');
    if (at === 0 && c.t === 'cmp' && many.t === 'list' && !many.none && many.xs.every(fixed)) {
      if (c.op === '=' && many.op === 'and') throw new Fault('one-thing');
      if (c.op === '!=' && many.all !== '都') return this.cond({ ...c, b: { ...many, op: 'and', all: '都' } }, pos);
    }
    if (at === 0) return this.people(c, pos, xs[0] as List, again);
    const put = (x: NP, s: NP = xs[0]) => refill(c, xs.map((y, i) => (i === at ? x : i ? y : s)));
    const own = opens;
    if (xs.some((x, i) => i > 0 && i !== at && (own(x) || x.t === 'list'))) throw new Fault('list-mixed');
    // placed by a member or a student：放在别的量词后面，就是随便哪个会员、随便哪个学生
    const loose = names.map((x) => (own(xs[0]) && x.t === 'new' && !x.letter ? one(x) : x));
    // 主语引出来的东西只能引一次
    const all = (how: 'and' | 'or'): Cond => (own(xs[0]) ? { t: 'apply', subj: xs[0], body: { t: how, xs: loose.map((x) => put(x, { t: 'gap' })) } } : { t: how, xs: names.map((x) => put(x)), apart: true });
    // Every order placed by Ann and Bob / Marina 提供给小安和小博的订单：两人都有份的，还是有一人就算？
    const said = more.all === '都';
    const open = xs.some((x) => x.t === 'gap' || ['which', 'howmany'].includes(root(x).t)) || (c.t === 'pred' && c.args[0] === xs[at] && !!kindOf(xs[0]));
    if (op === 'and' && !said && more.all !== 'both' && c.t === 'pred' && c.args[0].t !== 'gap' && open) return again('list-both', all('and'), all('or'));
    // At least 2 customers place O1 and O2：同样的两位，还是每个订单各有两位？
    const not = refuses(c);
    if (op === 'and' && !more.all && !not && kindOf(xs[0]) === 'count') return again('scope', all('and'), { t: 'and', xs: names.map((x) => put(x)), apart: true });
    // 没有推荐小安和小博：两个都没有，还是不全有？
    if (said) return this.cond(all('and'), pos);
    // 超过 O1 的总额和 O2 的总额：两个都超过，还是超过加起来的？
    if (c.t === 'cmp' && op === 'and' && at === 1 && !['=', '!='].includes(c.op)) return again('each-or-sum', all('and'), { ...c, b: { t: 'calc', op: '+', xs: names } });
    // 不得推荐会员或学生：会员一个都不许，学生一个都不许
    const never = (x: NP): Cond => { const no = put(x, { t: 'gap' }); return x.t === 'any' ? refill(negate(no)!, fields(no).map((y, i) => (i === at ? { t: 'none', ...plain(x) } : y))) : no; };
    if (not) return c.ban && op === 'or' ? this.cond({ t: 'apply', subj: xs[0], body: { t: 'and', xs: names.map(never) } }, pos) : again('list-not', all('and'), all('or'));
    if (kindOf(xs[0]) === 'none' && op === 'and') return again('list-not', all('or'), all('and'));
    return this.cond(all(op), pos);
  }

  /** 小安和小博提交……：后面的“某订单”是同一个，还是各有各的？“至少 2 个订单”是一共，还是每人？ */
  private people(c: Cond, pos: Pos, { op, xs: names, all: said }: List, again: (code: string, ...cs: Cond[]) => V<Cond>[]): V<Cond>[] {
    const xs = fields(c);
    const neg = refuses(c);
    const put = (x: NP, k = -1, y?: NP): Cond => refill(c, xs.map((z, i) => (i === 0 ? x : i === k ? reroot(z, y!) : z)));
    /** 每个名字各说一遍。 */
    const apiece = (how: 'and' | 'or', k = -1, y?: NP): Cond => ({ t: how, xs: names.map((x) => put(x, k, y)), ...(how === 'and' && { apart: true }) });
    const k = xs.findIndex((x, i) => i > 0 && opens(x));
    if (k < 0) {
      const other = xs.findIndex((x, i) => i > 0 && x.t === 'list');
      if (other > 0) {
        const { op: also, xs: things, all: both, none: no } = xs[other] as List;
        // O1 or O2 is placed by neither Ann nor Bob
        if (no && neg) throw new Fault('list-mixed');
        if (no) return op === 'or' ? again('list-not', apiece('and'), apiece('or')) : this.cond(apiece(op), pos);
        // Eve and Dan must approve O1 and O2：每人两份都批，还是两人合起来批完这两份？
        if (op === 'and' && !said && !neg && c.t === 'pred' && also === 'and') throw new Fault('respectively', { pred: c.pred });
        const cross = (a: 'and' | 'or', b: 'and' | 'or'): Cond => ({ t: a, xs: names.map((x) => ({ t: b, xs: things.map((y) => put(x, other, y)) })), ...(a === 'and' && { apart: true }) });
        // 小安或小博没有提交 O1 和 O2：两处各有两说，但对两个人的说法是一样的
        if (neg) return again('list-not', ...(op === 'or' || said === 'both' ? (['and', 'or'] as const) : [op]).flatMap((a) => (both === '都' ? [cross(a, 'and')] : [cross(a, 'and'), cross(a, 'or')])));
        // If Ann and Bob place O1 or O2：各提交一张就行，还是得是同一张？
        if (op === 'and' && c.t === 'pred' && also === 'or' && !neg) return again('scope', cross('and', 'or'), { t: 'or', xs: things.map((y) => ({ t: 'and', xs: names.map((x) => put(x, other, y)) })) });
        // Ann or Bob must approve O1 and O2：一个人批两份，还是每份有一个人批就行？
        if (op === 'or' && also === 'and' && !both) return again('alone', cross('or', 'and'), { t: 'and', xs: things.map((y) => ({ t: 'or', xs: names.map((x) => put(x, other, y)) })), apart: true });
      }
      // 小安或小博不是会员、Both Ann and Bob are not members：两个都不是，还是有一个不是？
      if (neg && (op === 'or' || said === 'both')) return again('list-not', apiece('and'), apiece('or'));
      // O1 或 O2 的总额没有超过 100：两个都没有，还是有一个没有？
      if (op === 'or' && c.t === 'cmp' && (c.not || c.flipped || c.nay)) return again('list-not', apiece('and'), apiece('or'));
      // 小安和小博提交的订单：两人都提交的，还是有一人提交就算？
      return op === 'and' && !said && xs.some((x, i) => i > 0 && x.t === 'gap') ? again('list-both', apiece('and'), apiece('or')) : this.cond(apiece(op), pos);
    }
    if (xs.some((x, i) => i > k && opens(x)) || xs.some((x) => x.t === 'gap')) throw new Fault('list-mixed');
    // O1 或 O2 的总额等于某订单的总额：某订单也可能就是 O1，绕不清
    if (c.t === 'cmp' && root(xs[0]).t === 'list' && ['new', 'count'].includes(root(xs[k]).t)) throw new Fault('list-mixed');
    const r = root(xs[k]) as Full & NP;
    const letter = r.letter ?? `~${this.letter()}`;
    const it: NP = { t: 'ref', letter };
    const rel = about(r.rel, it);
    const said1 = (how: 'and' | 'or', no = false): Cond => ({ t: how, xs: names.map((x) => (no ? negate(put(x, k, it))! : put(x, k, it))) });
    const some = (how: 'and' | 'or', q: { op: Op; n: string } = { op: '>=', n: '1' }): Cond => ({ t: 'such', ...q, noun: r.noun, letter, body: all(rel, said1(how)), made: true });
    const every = (how: 'and' | 'or', no = false): Cond => ({ t: 'such', all: true, noun: r.noun, letter, ...(rel && { when: rel }), body: said1(how, no), made: true });
    // 一个都没有
    const nil = (x: NP): Cond => tight(negate(put(x, k, { t: 'none', ...plain(r) }))!);
    /** 小安和小博没有提交每个订单：读法要挑就一起挑，都是“漏了几个”，或者都是“一个都没有”。或，再问一遍是不是两人都这样。 */
    const not = (code: string, some: (x: NP) => Cond): V<Cond>[] => [
      ...again(code, { t: 'and', xs: names.map(some), apart: true }, every('and')),
      ...(op === 'or' ? again('list-not', { t: 'or', xs: names.map(some) }, { t: 'or', xs: names.map(nil) }) : []),
    ];
    switch (r.t) {
      case 'which':
      case 'howmany': {
        const ask = (how: 'and' | 'or'): Cond => ({ t: 'such', ask: r.t as 'which', noun: r.noun, letter, body: all(rel, said1(how)), made: true });
        return op === 'and' && !said ? again('list-both', ask('and'), ask('or')) : this.cond(ask(op), pos);
      }
      case 'new': {
        // 同一个：条件里先引入它，后面还能指回来
        const one = (how: 'and' | 'or'): V<Cond>[] => (pos === 'intro' || pos === 'rel' ? this.cond(all({ t: 'there', np: { t: 'new', noun: r.noun, letter }, made: true }, rel, said1(how)), pos) : this.cond(some(how), pos));
        // 小安或小博没有提交某订单：两人一个都没有，有一人一个都没有，还是有那么一个？
        if (neg && op === 'or') return [...again('list-not', every('and'), { t: 'or', xs: names.map(nil) }), ...one('or').map((x) => ({ ...x, code: 'scope-a' }))];
        if (neg) return [...again('scope-a', every(op, false)), ...one(op).map((x) => ({ ...x, code: 'scope-a' }))];
        return op === 'or' ? one('or') : [...one('and').map((x) => ({ ...x, code: 'scope-each' })), ...again('scope-each', apiece('and', k, { t: 'count', op: '>=', n: '1', ...plain(r) }))];
      }
      case 'none': return neg ? not('double-not', (x) => tight(negate(put(x, k, one(r)))!)) : op === 'and' ? this.cond(every('and', true), pos) : again('list-not', every('and', true), apiece('or'));
      case 'any': {
        if (neg) return op === 'and' ? this.cond(every('and'), pos) : again('list-not', every('and'), apiece('or'));
        const as = (y: NP) => this.people(put(xs[0], k, y), pos, xs[0] as List, again);
        return pos === 'concl' && !this.asking ? [...as({ t: 'each', ...plain(r) }), ...as({ t: 'new', some: 'there', ...plain(r) })].map((x) => ({ ...x, code: 'any' })) : as({ t: 'new', ...plain(r) });
      }
      // Eve and Frank review every loan：每人都审全部，还是合起来审完？
      case 'each': return neg ? not('not-every', (x) => this.such(r, tight(put(x)), k)) : op === 'or' ? again('scope', apiece('or'), every('or')) : said || xs[0].t !== 'list' ? this.cond(every('and'), pos) : again('between', every('and'), every('or'));
      case 'count':
        if (neg) throw new Fault('list-mixed');
        // 小安或小博提交至少 2 个订单：一个人就有 2 个，还是合起来有 2 个？
        return said ? this.cond(apiece(op), pos) : again(op === 'and' ? 'apiece' : 'alone', apiece(op), some('or', { op: r.op, n: r.n }));
      default: throw new Fault('list-mixed');
    }
  }

  /** 某顾客提交的订单都……：不在条件里说“某”，说的就是有那么一位。 */
  private known(c: Cond, pos: Pos): V<Cond>[] | undefined {
    const rels = (c.t === 'apply' ? [c.subj] : fields(c)).flatMap((x) => { const r = root(x); return 'rel' in r && r.rel ? (r.rel.t === 'and' ? r.rel.xs : [r.rel]) : []; });
    const who = rels.flatMap(fields).map(root).find((x): x is Extract<NP, { t: 'new' }> => x.t === 'new' && x.some === 'certain' && !x.letter);
    if (!who) return undefined;
    const letter = `~${this.letter()}`;
    const it: NP = { t: 'ref', letter };
    return this.cond({ t: 'such', op: '>=', n: '1', noun: who.noun, letter, body: all(about(who.rel, it), mapNP(c, (x) => (x === who ? it : undefined))), made: true }, pos);
  }

  /**
   * An employee must not approve an order：禁止的事，说的是随便哪一个。把它们提到句首，后面的 unless 也指得到。
   */
  free(c: Cond, later?: Cond): { c: Cond; all: NP[] } {
    const out: NP[] = [];
    // No nurse may give a dose to more than 3 patients：两个都说多少，谁管谁就有两说。后面的 unless 指着它时，说的就是每一个
    const twofold = c.t === 'pred' && fields(c).some((x, k) => k && ['each', 'count'].includes(kindOf(x)!)) && !/"t":"(ref|role)"/.test(JSON.stringify(later ?? ''));
    // Ann or Bob must not place an order：提到句首就成了“每个订单都有一个人不得提交”
    const s = c.t === 'pred' && root(fields(c)[0]);
    if (s && s.t === 'list' && s.op === 'or') return { c: refill(c, fields(c).map((x) => { const r = root(x); return r.t === 'new' && !r.letter && r.some !== 'certain' ? reroot(x, { t: 'any', ...plain(r) }) : x; })), all: [] };
    // 两样东西的同一个量：“某订单的总额不得低于 O1 的总额”，说的是每一个
    const twins = c.t === 'cmp' && c.a.t === 'attr' && c.b.t === 'attr' && c.a.attr === c.b.attr;
    const up = (x: NP, k: number): NP => {
      const r = root(x);
      if (k && r.t === 'list') return anyOf(r) === r ? x : reroot(x, anyOf(r));
      if (r.t !== 'new' || r.some === 'there' || r.some === 'bare') return x;
      if (twofold && k && !r.letter && !r.some) return reroot(x, { t: 'any', ...plain(r) });
      if (r.some === 'certain') throw new Fault('needs-name', { noun: r.noun });
      if (twins && !r.letter) return reroot(x, { t: 'each', ...plain(r) });
      // 不得推荐推荐该顾客的顾客：定语里指着别的东西，提到句首就指错了
      if (!r.letter && r.rel && /"t":"(ref|role)"/.test(JSON.stringify(r.rel))) return reroot(x, { t: 'any', ...plain(r) });
      const letter = r.letter ?? `~${this.letter()}`;
      out.push({ t: 'new', noun: r.noun, letter, banned: true, ...(r.rel && { rel: r.rel }) });
      return reroot(x, { t: 'ref', letter });
    };
    // 不得批准某订单且是主管：谓语里的“某订单”也是随便哪一个。
    // must not both give a dose and witness the dose：后面还指回它，就把它提到句首
    const low = (x: Cond, later: Cond[] = []): Cond => {
      if (x.t === 'and' || x.t === 'or') return { ...x, xs: x.xs.map((y, i) => low(y, x.xs.slice(i + 1))) };
      if (!['pred', 'cmp', 'isa', 'has'].includes(x.t)) return x;
      return refill(x, fields(x).map((y, k) => {
        const r = root(y);
        if (k && r.t === 'list') return anyOf(r) === r ? y : reroot(y, anyOf(r));
        if (r.t !== 'new' || r.letter || r.some) return y;
        return JSON.stringify(later).includes(`{"t":"ref","noun":${JSON.stringify(r.noun)}}`) ? up(y, k) : reroot(y, { t: 'any', ...plain(r) });
      }));
    };
    const done: Cond = c.t === 'apply' ? { ...c, subj: up(c.subj, 0), body: low(c.body) } : ['pred', 'cmp', 'isa', 'has'].includes(c.t) ? refill(c, fields(c).map(up)) : c;
    // 提到句首以后就是指着一样东西说的，“不”管到哪里都一样
    if (done.t === 'cmp' && root(done.b).t === 'ref') delete done.flipped;
    return { c: out.length || twins ? ({ ...done, made: true } as Cond) : done, all: out };
  }

  /**
   * any / 任何。在否定里是“一个都没有”，在条件和问题里是“有这么一个”，在一句话的开头是“每一个”；
   * 别处（宾语、比较）有人当“每一个”，有人当“随便哪一个”，就列出两种。
   */
  private any(c: Cond, pos: Pos, a: number, { again, put, zero, q }: { again: (code: string, ...cs: Cond[]) => V<Cond>[]; put: (k: number, y: NP) => Cond; zero: (k: number) => Cond; q: (string | undefined)[] }): V<Cond>[] {
    const r = root(fields(c)[a]) as Extract<NP, { t: 'any' }>;
    const before = q.slice(0, a);
    const some = (): Cond => put(a, this.asking || pos === 'fixed' || pos === 'sum' || pos === 'concl' ? one(r) : { t: 'new', ...plain(r) });
    // No customer places any order
    if (before.includes('none') || before.includes('notall')) return this.cond(put(a, one(r)), pos);
    // 每位顾客各算各的，还是合在一起算？
    if (pos === 'sum' && !denies(c)) return [...again('any', put(a, one(r))), ...this.first(r, c, a, pos, 'any')];
    // 任何顾客没有提交的订单、every order that any customer does not place：一位都没有，还是有哪位没有？
    if (a === 0 && pos !== 'concl' && denies(c) && (pos === 'fixed' || r.alone)) return again('any', zero(0), some());
    // Any customer must not place every order：对每一位都这样说，一位一位地看有几种读法
    if (a === 0) return this.cond(pos !== 'concl' ? some() : tight(put(0, { t: 'each', ...plain(r) })), pos);
    // Ann does not place any order；前面还有别的量词时，否定管着整个谓语
    // does not offer exactly 2 orders to any customer：没有哪位顾客拿到 2 个，有 2 个谁也没拿到，还是送出去的不是 2 个？
    const j = before.findIndex((x, k) => k > 0 && (x === 'count' || x === 'each'));
    if (denies(c) && j > 0 && !before[0]) {
      const n = root(fields(c)[j]) as Full1;
      const how = n.t === 'count' ? { op: n.op, n: n.n } : { all: true as const };
      const yes = (x: Cond) => tight(negate(x)!);
      return again('not-count', this.such(r, yes(c), a, { op: '<=', n: '0' }), this.such(n, zero(a), j, how), { t: 'nor', xs: [this.such(n, yes(put(a, one(r))), j, how)], made: true });
    }
    // does not give any dose to more than 3 patients：每一剂都不许，还是病人不许超过 3 位？
    const l = denies(c) && c.t === 'pred' && !before.some(Boolean) ? q.findIndex((x, k) => k > a && (x === 'count' || x === 'each')) : -1;
    if (l > 0) {
      const n = root(fields(c)[l]) as Full1;
      const yes = tight(negate(c)!);
      return again('scope', this.such(r, yes, a, { op: '<=', n: '0' }), { t: 'nor', xs: [this.such(n, tight(negate(put(a, one(r)))!), l, n.t === 'count' ? { op: n.op, n: n.n } : { all: true })], made: true });
    }
    // does not send a receipt to any customer：前面还有个 a，也在否定的管辖之下
    if (denies(c)) return this.cond(before.slice(1).some(Boolean) || fields(c).slice(1, a).some((x) => root(x).t === 'new') ? put(a, one(r)) : zero(a), pos);
    if (c.t === 'cmp' || pos === 'concl') return again('any', put(a, { t: 'each', ...plain(r) }), put(a, one(r)));
    return this.cond(some(), pos);
  }

  /** 至少 2 个员工不得批准 O1：要有 2 个不批准，还是不许有 2 个批准？c 是“不批准”。 */
  tooMany(c: Cond): Cond[] {
    if (c.t === 'apply') {
      const { body } = c;
      const yes = body.t === 'and' || body.t === 'or' ? ({ t: body.either ? body.t : body.t === 'and' ? 'or' : 'and', xs: body.xs.map((x) => negate(x)!) } as Cond) : negate(body);
      return yes ? [c, { t: 'nor', xs: [{ ...c, body: yes }], made: true }] : [c];
    }
    const xs = fields(c);
    const r = root(xs[0]) as Extract<NP, { t: 'count' }>;
    // 宾语里的“某订单”“任何订单”：前一种读法里是一个都没有，后一种里是有这么一个
    const as = (f: (n: Full) => NP) => refill(c, xs.map((x, i) => { const y = root(x); return i && (y.t === 'new' || y.t === 'any') && !(y as Full).letter ? reroot(x, f(y)) : x; }));
    const yes = negate(as(one));
    return yes ? [as((n) => ({ t: 'any', ...plain(n) })), { t: 'nor', xs: [this.such(r, yes, 0, { op: r.op, n: r.n })], made: true }] : [c];
  }

  /** No more than 2 patients may stay in a ward：每间病房至多 2 个，还是住了随便哪间的一共至多 2 个？ */
  atMost(c: Cond): Cond[] {
    const xs = fields(c);
    const k = c.t === 'pred' ? xs.findIndex((x, i) => { const r = root(x); return i > 0 && !('letter' in r && r.letter) && (r.t === 'any' || (r.t === 'new' && !r.some)); }) : -1;
    if (k < 0) return [c];
    const r = root(xs[k]) as Full;
    return [this.such(r, c, k, { all: true }), refill(c, xs.map((x, i) => (i === k ? reroot(x, one(r)) : x)))];
  }

  /** 对于每个顾客提交的每个订单，……：各人各的，还是只说人人都提交过的？前一种里，那位顾客也引了出来，后面指得到。 */
  heads(all: NP[]): NP[][] {
    const k = all.findIndex((x) => !!apiece(x));
    if (k < 0) return [all];
    const h = all[k] as Full1;
    const own = mark(h)!;
    const { own: _, ...shared } = own;
    const at = own.own ? 0 : own.args.findIndex((x) => root(x).t === 'each');
    const who = root(own.args[at]) as Full;
    const letter = `~${this.letter()}`;
    const by = (c: Cond): NP => ({ ...h, rel: h.rel === own ? c : { ...(h.rel as Many), xs: (h.rel as Many).xs.map((x) => (x === own ? c : x)) } });
    const mine = by({ ...shared, args: own.args.map((y, i) => (i === at ? reroot(y, { t: 'ref', letter }) : y)) });
    return [[...all.slice(0, k), by({ ...shared, joint: true }), ...all.slice(k + 1)], [...all.slice(0, k), { t: 'new', letter, ...plain(who) }, mine, ...all.slice(k + 1)]];
  }

  /** 吩咐。不要退任何一个是清楚的；退“一个”是哪一个，说不清（留给后面报错）。 */
  commands(c: Cond): V<Concl>[] {
    const as = (xs: V<Cond>[], mode: Mode = 'do') => each(xs, (x): Concl => ({ mode, c: x }));
    if (c.t !== 'pred') return as(this.cond(c, 'concl'));
    const xs = fields(c);
    const at = (t: NP['t']) => xs.findIndex((x) => root(x).t === t);
    // 不要为 O1 或 O2 退款：两样都不要
    const either = c.neg ? xs.findIndex((x) => { const r = root(x); return r.t === 'list' && r.op === 'or' && !r.none; }) : -1;
    // 不要感谢 O1 或 O2 的买家：O1 的不感谢，O2 的也不
    if (either > 0) return as(this.cond({ t: 'and', xs: anyOf(root(xs[either]) as List).xs.map((y) => refill(c, xs.map((x, i) => (i === either ? reroot(x, y) : x)))), apart: true }, 'concl'));
    if (c.neg && at('list') > 0) throw new Fault('not-every-do');
    if (!c.neg) return at('new') < 0 ? as(this.cond(c, 'concl')) : [{ v: { mode: 'do', c } }];
    // 不要为每个订单退款：一个都不退，还是不必全退？
    if (at('each') > 0) throw new Fault('not-every-do');
    const k = at('new');
    const n = k > 0 ? (root(xs[k]) as Full) : undefined;
    // 起了字母的，后面可能还要用字母叫它
    if (n?.letter) return as(this.cond({ t: 'such', all: true, noun: n.noun, letter: n.letter, ...(n.rel && { when: about(n.rel, { t: 'ref', letter: n.letter }) }), body: refill(c, xs.map((x, m) => (m === k ? reroot(x, { t: 'ref', letter: n.letter }) : x))) }, 'concl'));
    // “不要把一个订单的收据发给某顾客”：第一个是“一个都不”，后面的在它的管辖之下
    return as(this.cond(refill(c, xs.map((x) => { const y = root(x); return y.t === 'new' ? reroot(x, { t: 'any', ...plain(y) }) : x; })), 'concl'));
  }

  /** “A 或 B 且 C”跨了主语：某顾客是会员或提交某订单，且该订单延误。 */
  private crossed(c: Many): Cond[] | null {
    const k = c.xs.findIndex((x) => x.t === 'apply' && (x.body.t === 'and' || x.body.t === 'or') && !x.body.spread && x.body.t !== c.t);
    if (k < 0) return null;
    const a = c.xs[k] as Extract<Cond, { t: 'apply' }>;
    const body = a.body as Many;
    const r = root(a.subj);
    if (kindOf(a.subj) || r.t === 'gap') return null;
    const letter = r.t === 'new' ? r.letter ?? this.letter() : undefined;
    const who: NP = letter ? { t: 'ref', letter } : r;
    const parts = body.xs.map((b): Cond => ({ t: 'apply', subj: reroot(a.subj, who), body: b }));
    const xs = [...c.xs.slice(0, k), ...parts, ...c.xs.slice(k + 1)].map(simple);
    const ops = [...c.xs.slice(0, k).map(() => c.t), ...body.xs.slice(1).map(() => body.t), ...c.xs.slice(k + 1).map(() => c.t)] as ('and' | 'or')[];
    const there = r.t === 'new' ? all({ t: 'there', np: { t: 'new', noun: r.noun, letter }, made: true }, about(r.rel, who)) : undefined;
    return groupings(xs, ops).map((v) => (there ? { t: 'and', xs: [there, v] } : v));
  }
}

/** ahead 里先引入了几样东西，说成“有这么一个 …… 使得”。 */
function exists(ahead: Cond[], v: Cond, after: Cond[] = []): Cond {
  const [first, ...rest] = ahead;
  if (!first) return all(v, ...after);
  if (first.t !== 'there' || first.np.t !== 'new') return all(first, exists(rest, v, after));
  return { t: 'such', op: '>=', n: '1', noun: first.np.noun, letter: first.np.letter!, body: exists(rest, v, after), made: true };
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

/** 里面有 neither Ann nor Bob。 */
const neither = (c: Cond): boolean => (c.t === 'and' || c.t === 'or' ? c.xs.some(neither) : c.t === 'pred' && c.args.some((x) => x.t === 'list' && !!x.none));

/** 这句话里头一处“小安和小博”：都算在内的那种说法，和有一个就算的那种。 */
function listed(c: Cond): [Cond, Cond] | undefined {
  const one = (x: NP): x is List => x.t === 'list' && x.op === 'and' && !x.all && !x.none;
  const both = (put: (x: NP) => Cond, x: List): [Cond, Cond] => [put({ ...x, all: '都' }), put({ ...x, op: 'or' })];
  if (c.t === 'and' || c.t === 'or') {
    const k = c.xs.findIndex((x) => !!listed(x));
    return k < 0 ? undefined : (listed(c.xs[k])!.map((x) => ({ ...c, xs: c.xs.map((y, i) => (i === k ? x : y)) })) as [Cond, Cond]);
  }
  if (c.t === 'apply') return one(c.subj) ? both((subj) => ({ ...c, subj }), c.subj) : undefined;
  const xs = fields(c);
  const k = xs.findIndex(one);
  return k < 0 ? undefined : both((x) => refill(c, xs.map((y, i) => (i === k ? x : y))), xs[k] as List);
}

/** every customer who refers Ann and Bob：断成“这样的每一位，外加 Bob”。是同一类东西才说得通。 */
function beside(ast: Ast, lex: Words): void {
  // O1 和 O2 的买家是小安：都等于同一位，是不是共同的一位也就没有分别
  const settled = new Set<unknown>();
  const told = new Set<unknown>();
  const alike = (xs: NP[]) => { const ks = xs.map((y) => kindBy(y, lex)); return ks.every((k) => k && ks[0] && lex.overlap(k, ks[0])); };
  JSON.stringify(ast, (_, x) => {
    // 学生或小安推荐的顾客：学生本人也算，还是学生推荐的？
    if (x?.t === 'cmp' && (x.op === '=' || x.op === '!=')) { if (fixed(x.b)) settled.add(x.a); if (fixed(x.a)) settled.add(x.b); }
    const kind = x?.rel && (x.noun?.kind ?? x.kind);
    if (kind) for (const c of (x.rel.t === 'and' ? x.rel.xs : [x.rel]) as Cond[]) {
      const who = c.t === 'pred' && c.args.length > 1 ? c.args[0] : undefined;
      if (who?.t === 'list' && who.op === 'or' && who.xs.slice(0, -1).some((y) => y.t === 'new' && y.some === 'bare' && lex.overlap(y.noun.kind, kind))) throw new Fault('or-noun', { noun: (who.xs.find((y) => y.t === 'new') as Full).noun });
    }
    // 病房有至多 2 个该护士照看的病人：“该护士”不是病房，病房和病人是什么关系还是没说
    if (x?.t === 'apply') for (const c of (x.body.t === 'and' || x.body.t === 'or' ? x.body.xs : [x.body]) as Cond[]) {
      if (c.t !== 'there' || !c.own) continue;
      const own = kindBy(x.subj, lex);
      const back = [...JSON.stringify(c.np).matchAll(/"t":"ref","noun":\{"kind":("[^"]+")/g)].map((m) => JSON.parse(m[1]) as Id);
      if (!own || !back.some((k) => lex.isa(own, k))) throw new Fault('has-what');
      told.add(c);
    }
    // 在定语里指不回正在说的那一样：“有 2 个主人是该旅客的行李、且……的行李”
    if (x?.t === 'there' && x.own && !told.has(x)) throw new Fault('has-what');
    // the sponsor of Ann and Bob：同一位担保人，还是各有各的？
    if (x?.t === 'attr' && x.one && !settled.has(x) && lex.attrs.get(x.attr)!.type.k === 'obj' && x.of.xs.every((y: NP) => { const k = kindBy(y, lex); return k && lex.isa(k, lex.attrs.get(x.attr)!.of); })) throw new Fault('one-of-both', { attr: x.attr });
    if (x?.t !== 'list' || !x.also) return x;
    const xs = (x as List).xs;
    // 紧跟在定语后面的那个名字，才可能是定语里的
    const after = xs.find((y, i) => y.t === 'name' && i > 0 && 'rel' in xs[i - 1] && !!(xs[i - 1] as Full).rel);
    throw new Fault(alike(xs) ? 'and-also' : 'and-unlike', { name: after?.t === 'name' ? after.id : undefined });
  });
}

/** 必须推荐至少 1 个顾客且是会员：“必须”管着两件事，两件都是他该做到的。 */
const same = (c: Cond): Cond => (c.t === 'apply' ? { ...c, body: same(c.body) } : c.t === 'and' && c.shift ? { ...c, shift: undefined } : c);
/** 除了“后半句说的是谁”，没有别的分歧。 */
const alone = (xs: { code?: string }[]): boolean => xs.filter((x) => x.code !== 'shift').length <= 1;
/**
 * No order's total may be more than 5 SGD or 10 SGD：就是 every order's total must not be more than …，有几种读法也一样。
 * 比大小的“不”要翻到“超过”里面去，翻之前先把主语说成“每一个”，后面才数得清。
 */
const forbidden = (c: Cond, who: Full): Cond => (c.t === 'cmp' ? negate({ ...c, a: reroot(c.a, { t: 'each', ...plain(who) }) })! : c);
/** “小安必须提交某订单”：听起来是心里有数的那一个。 */
function unnamed(c: Cond): void {
  const look = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    const y = x as Extract<NP, { t: 'new' }>;
    if (y.t === 'new' && y.some === 'certain' && !y.letter) throw new Fault('needs-name', { noun: y.noun, which: true });
    Object.values(x).forEach(look);
  };
  look(c);
}
/**
 * 任何额度低于某订单的总额的顾客都不得提交该订单：定语里的“某”，后面用“该”指了回来，
 * 说的就是随便哪一个，和条件里的“某”一样，不是心里有数的那一个。
 */
function anySuch(c: Cond): Cond {
  const text = JSON.stringify(c);
  const plain = (x: unknown, rest: string): unknown => {
    if (Array.isArray(x)) return x.map((y) => plain(y, rest));
    if (!x || typeof x !== 'object') return x;
    const y = x as { t?: string; some?: string; noun?: Noun; rel?: Cond };
    const back = y.t === 'new' && y.some === 'certain' && rest.includes(`{"t":"ref","noun":${JSON.stringify(y.noun)}}`);
    return Object.fromEntries(Object.entries(y).flatMap(([k, v]) => (back && k === 'some' ? [] : [[k, plain(v, k === 'rel' && ['each', 'any', 'none'].includes(y.t!) ? text.replace(JSON.stringify(v), '') : rest)]])));
  };
  return text.includes('"some":"certain"') ? (plain(c, '') as Cond) : c;
}

/**
 * “小安必须提交订单甲”：甲是随便哪一个的代号，留着后面指回来用；只说了一次，写的人想的多半是叫“甲”的那一张。
 * “如果顾客甲推荐顾客乙”不一样：两个字母是为了分清两位。
 */
function onceOnly(ast: RuleAst | AskAst, lex: Words): void {
  const met: Extract<NP, { t: 'new' }>[] = [];
  const times = new Map<string, number>();
  const walk = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    const y = x as { t?: string; letter?: string };
    if (y.t === 'new' && y.letter) met.push(x as (typeof met)[number]);
    if (y.letter) times.set(y.letter, (times.get(y.letter) ?? 0) + 1);
    Object.values(x).forEach(walk);
  };
  walk(ast.t === 'rule' ? { ...ast, all: undefined } : ast);
  for (const x of met) if (times.get(x.letter!) === 1 && !met.some((y) => y.letter !== x.letter && lex.overlap(x.noun.kind, y.noun.kind))) throw new Fault('letter-once', { noun: x.noun, letter: x.letter });
}

/**
 * place orders with a total of more than 100 SGD：每个都超过，还是合起来超过？
 * damaged and late orders：两样都是的，还是损坏的和延误的都算？单数就只有一种意思。
 */
function heaped(ast: RuleAst | AskAst, lex: Words): void {
  JSON.stringify(ast, (_, x) => {
    const rel = x && typeof x === 'object' ? (x as { rel?: Cond }).rel : undefined;
    if (!rel) return x;
    const piles = [rel, ...(rel.t === 'and' ? rel.xs : [])].flatMap((c) => (c.pile ? [c.pile] : []));
    const { noun } = x as { noun: Noun };
    if (piles.includes('and')) throw new Fault('both-or-each', { noun });
    // with a due date of 2027-01-05：日子加不到一起，只能是各自的
    const adds = [rel, ...(rel.t === 'and' ? rel.xs : [])].some((c) => c.pile === 'with' && c.t === 'cmp' && c.a.t === 'attr' && lex.attrs.get(c.a.attr)!.type.k === 'num');
    if (piles.includes('with') && adds && (x.t === 'any' || (x.t === 'count' && x.n !== '1'))) throw new Fault('each-or-total', { noun });
    return x;
  });
}

/** 顺着语法树看每一个节点。 */
const visit = (ast: RuleAst | AskAst, look: (x: any) => void): void => void JSON.stringify(ast, (_, x) => { if (x && typeof x === 'object') look(x); return x; });

/**
 * 挂错了地方的定语。
 *   every customer who places an order who is late：who 说的是人，紧挨着的却是订单。
 *   每个不是怀孕的代表的员工：“不是”管到哪里？
 *   有顾客提交的订单都延误：有那么一位，他提交的都延误；还是有人提交过的都延误？没有顾客提交的订单都延误，也一样。
 */
function aboutWhom(ast: RuleAst | AskAst, lex: Words): void {
  visit(ast, ({ t, rel, noun }: { t: string; rel?: Cond; noun?: Noun }) => {
    if (!rel || !noun) return;
    const xs = [rel, ...(rel.t === 'and' || rel.t === 'or' ? rel.xs : [])];
    // whose buyer is a member who refers Ann：说的是买家，买家是人
    const whom = (c: Cond): Id => {
      const s = (c.t === 'pred' ? c.args : fields(c)).find((y) => root(y).t === 'gap');
      const type = s?.t === 'attr' ? lex.attrs.get(s.attr)!.type : undefined;
      return type?.k === 'obj' ? type.kind : noun.kind;
    };
    if (xs.some((c) => c.who && !lex.animate(whom(c)))) throw new Fault('who-thing', { noun });
    if (xs.some((c) => c.murky)) throw new Fault('not-what', { noun });
    const some = t === 'each' ? xs.find((c) => c.there && c.led) : undefined;
    if (some?.t === 'pred') throw new Fault(some.neg && root(some.args[0]).t !== 'count' ? 'none-own' : 'there-own', { noun, who: (root(some.args[0]) as Full).noun });
  });
}

/** 是谁对谁：Ann and Bob are O1's buyer and O2's buyer，一人一个；O1's buyer and Bob，一样东西不会同时是两样。 */
function whoIsWho(ast: RuleAst | AskAst): void {
  /** is 说过一次，后面跟着的又一个“是”：… and O2's buyer。 */
  const tacit = (c: Cond): c is Extract<Cond, { t: 'cmp' }> => c.t === 'cmp' && c.op === '=' && !!c.tacit;
  const equal = (c?: Cond): boolean => c?.t === 'cmp' && c.op === '=';
  visit(ast, (x) => {
    if (x.t === 'apply' && x.subj.t === 'list' && x.subj.op === 'and' && !x.subj.all && !x.subj.none && x.body.t === 'and' && x.body.xs.every(equal) && x.body.xs.slice(1).some(tacit)) throw new Fault('respectively');
    if (x.t === 'and' && x.xs.some((c: Cond, i: number) => i > 0 && equal(x.xs[i - 1]) && tacit(c) && ['name', 'ref'].includes(c.b.t))) throw new Fault('one-thing');
  });
}

/**
 * 数的是什么，怎么数。
 *   How many orders' buyers does Ann refer：数的是订单，还是买家？
 *   至少 1 个顾客提交的订单的数量超过 2、买家是某会员的订单不得超过 5 个：一位一位地算，还是合在一起算？
 *   小安或小博提交的订单不得超过 5 个：也一样。
 *   O1 的总额的一倍：一样多，还是多出一倍来？
 */
function tallied(ast: RuleAst | AskAst, lex: Words): void {
  if (ast.t === 'ask' && ast.form === 'howmany' && ast.c) for (const x of ast.c.t === 'apply' ? [ast.c.subj] : fields(ast.c)) {
    const r = root(x);
    if (x.t === 'attr' && r.t === 'howmany' && lex.attrs.get(x.attr)!.type.k === 'obj') throw new Fault('count-what', { attr: x.attr, noun: r.noun, n: '2' });
  }
  visit(ast, (x) => {
    if (x.double) throw new Fault('one-fold');
    if (x.t !== 'agg') return;
    if (x.shared) throw new Fault('or-total', { noun: x.noun });
    const own = (x.rel ? [x.rel, ...('xs' in x.rel ? x.rel.xs : [])] as Cond[] : []).find((c) => c.each1);
    if (!own) return;
    const who = own.t === 'isa' ? { kind: own.kind, ...(own.rel?.t === 'pred' && own.rel.args.length === 1 && { prop: own.rel.pred }) } : (fields(own).map(root).find((y) => y.t === 'count') as Full).noun;
    throw new Fault('per-one', { who, noun: x.noun, isa: own.t === 'isa' });
  });
}

/** 如果某顾客提交某订单且每个订单都是损坏的：是他提交的每一个，还是世上的每一个？ */
function allWhose(ast: RuleAst | AskAst): void {
  visit(ast, (x) => {
    if (x.t !== 'and') return;
    const seen = new Set<Id>();
    for (const c of x.xs as Cond[]) {
      const s = c.t === 'apply' ? root(c.subj) : c.t === 'there' ? undefined : fields(c).map(root)[0];
      if (s && ['each', 'none', 'notall'].includes(s.t) && !(s as Full).rel && seen.has((s as Full).noun.kind)) throw new Fault('all-whose', { noun: (s as Full).noun });
      if (c.t === 'pred' && c.args.length > 1) for (const y of c.args.map(root)) if (y.t === 'new' || y.t === 'count') seen.add(y.noun.kind);
    }
  });
}

/** Ann refers Bob with a shop of Marina：有这家商店的是小安，还是 Bob？Bob 没有商店，才看得清说的是谁。 */
function withWhom(ast: RuleAst | AskAst, lex: Words): void {
  const last = (c: Cond): NP | undefined => ('xs' in c ? last(c.xs.at(-1)!) : fields(c).filter((x) => root(x).t !== 'gap').at(-1));
  visit(ast, (x) => {
    const at = x.t === 'and' && x.joint ? (x.xs as Cond[]).findIndex((c, i) => i > 0 && (c.with || x.with)) : -1;
    if (at < 0) return;
    const [a, b] = [x.xs[at - 1], x.xs[at]] as [Cond, Cond];
    const own = b.t === 'and' ? b.xs[0] : b;
    const who = last(a);
    if (own.t !== 'cmp' || own.a.t !== 'attr' || !who || !['name', 'ref', 'attr'].includes(who.t)) return;
    const of = who.t === 'name' ? lex.names.get(who.id)!.kind : who.t === 'ref' ? who.noun?.kind : who.t === 'attr' ? (lex.attrs.get(who.attr)!.type as { kind?: Id }).kind : undefined;
    if (!of || lex.overlap(of, lex.attrs.get(own.a.attr)!.of)) throw new Fault('with-whom', { who, attr: own.a.attr });
  });
}

/** 执飞该航班的机长不得超过 2 个且乘务员不得超过 1 个：后一个数的是执飞它的乘务员，还是所有的？一句话只说这一件事，就没有这个问题。 */
function whoseCount(ast: RuleAst | AskAst): void {
  let bare: Noun | undefined;
  let others = 0;
  JSON.stringify(ast, (_, x) => {
    if (x?.t === 'agg' && x.bare) bare ??= x.noun as Noun;
    else if (x?.t === 'pred' || x?.t === 'there' || (x?.t === 'agg' && !x.bare)) others++;
    return x;
  });
  if (bare && (others || (ast.t === 'rule' && (ast.all || ast.if || ast.after)))) throw new Fault('count-whose', { noun: bare });
}

/**
 * At least 1 order that a customer places must be offered to the customer：没有提交过订单的顾客，也得有一个吗？
 * 数的是“某顾客提交的订单”，后面又指回那位顾客，就只剩“每位顾客都得有”一种搭得起来；听的人多半只想到提交过订单的那些。
 */
function countPer(c: Cond): void {
  // 按说出来的先后：后面指回来的才算，前面说过的“该订单”是另一张
  const said: unknown[] = c.t === 'apply' ? [c.subj, c.body] : c.t === 'pred' && c.order ? c.order.map((i) => c.args[i]) : fields(c);
  said.forEach((x, i) => {
    const r = root(x as NP);
    if (r.t !== 'count' || !r.rel || !['>=', '>', '='].includes(r.op)) return;
    const who = (r.rel.t === 'and' ? r.rel.xs : [r.rel]).flatMap(fields).map(root).find((y): y is Extract<NP, { t: 'new' }> => y.t === 'new' && !y.letter);
    if (who && JSON.stringify(said.slice(i + 1)).includes(`{"t":"ref","noun":${JSON.stringify(who.noun)}}`)) throw new Fault('count-per', { noun: who.noun, of: r.noun, n: r.n });
  });
}

/** 一句话的所有读法。只有一种时就是它自己。 */
export function readings(raw: Ast, lex: Words): Reading[] {
  if (raw.t !== 'rule' && raw.t !== 'ask') return [{ ast: raw }];
  return hung(raw, lex).flatMap((x, i) => senses(x as RuleAst | AskAst, lex).map((y) => ({ ...y, ...(i && { hung: i }) })));
}

function senses(said: RuleAst | AskAst, lex: Words): Reading[] {
  const raw = said.t === 'rule' ? { ...said, then: said.then.map((x) => ({ ...x, c: anySuch(x.c) })) } : said;
  if (raw.t === 'rule' && raw.split) throw new Fault('unless-and', { word: raw.tail ? 'if' : 'unless' });
  if (raw.t === 'rule' && raw.tail && twoDeeds(raw.then)) throw new Fault('if-two');
  if (raw.t === 'rule' && raw.last && twoDeeds(raw.then)) throw new Fault('unless-two');
  // 不要为 O1 退款，且感谢小安：“不要”管到哪里？
  if (raw.t === 'rule') raw.then.forEach((x, i) => { const y = raw.then[i + 1]; if (x.mode === 'do' && y?.mode === 'do' && denies(x.c) && !denies(y.c)) throw new Fault('not-and'); });
  beside(raw, lex);
  // Eve must approve O1 and refund O1、则小安是会员，且感谢小博：后面这个动词前面没有主语，听着像是前面那一位去做
  if (raw.t === 'rule') raw.then.forEach(({ bare }, i) => { if (bare && overheard(raw.then[i - 1], bare, lex)) throw new Fault('who-does'); });
  const ast = recall(raw);
  onceOnly(ast, lex);
  if (ast.t === 'rule') for (const x of ast.then) if (x.mode === 'must') countPer(x.c);
  heaped(ast, lex);
  aboutWhom(ast, lex);
  withWhom(ast, lex);
  whoIsWho(ast);
  allWhose(ast);
  tallied(ast, lex);
  whoseCount(ast);
  twice(ast, (a, b) => lex.overlap(a, b));
  const e = new Expand(ast, lex);
  // O1 和 O2 的总额是多少？一次只能问一个数
  if (ast.t === 'ask' && ast.np && (root(ast.np).t === 'list' || isWhole(ast.np) || apiece(ast.np))) throw new Fault('one-value');
  if (ast.t === 'ask' && ast.not) throw new Fault('not-asked');
  if (ast.t === 'ask') {
    const out: Reading[] = ast.c ? e.cond(ast.c, 'intro').map((x) => ({ ast: { ...ast, c: x.v }, code: x.code })) : ast.np ? e.value(ast.np).map((x) => ({ ast: { ...ast, np: x.v }, code: x.code })) : [{ ast }];
    if (ast.c && alone(out)) unnamed(ast.c);
    return out;
  }
  const front: NP[] = [];
  const items: V<Item>[][] = [
    ...(ast.if ? [each(e.cond(ast.if, 'intro'), (c): Item => ({ k: 'if', c }))] : []),
    ...ast.then.map((y) => {
      const x = y.mode === 'must' ? { ...y, c: same(y.c) } : y;
      const who = x.mode === 'must' ? subjectOf(x.c) : undefined;
      if (who?.t === 'notall') throw new Fault('not-must', { noun: who.noun });
      if (x.idle || (who?.t === 'list' && who.none && !x.may)) throw new Fault('not-must', { noun: 'noun' in who! ? who.noun : undefined, none: true });
      // 至多 1 个员工必须批准：不许再多，还是只要求 1 个？
      if (who?.t === 'count' && (who.op === '<=' || who.op === '<') && x.c.t !== 'there' && !x.may) throw new Fault('most-must', { noun: who.noun, n: who.n });
      if (x.may && who?.t === 'count') return e.atMost(x.c).map((c) => ({ ...x, c }));
      if (!x.not) return [x];
      if (who?.t === 'count') return e.tooMany(x.c).map((c) => ({ ...x, c }));
      const { c, all } = e.free(who?.t === 'none' ? forbidden(x.c, who) : x.c, ast.unless);
      front.push(...all);
      return [{ ...x, c: { ...c, ban: true as const } }];
    }).map((xs) => xs.flatMap((x) => each(x.mode === 'do' ? e.commands(x.c) : each(e.cond(x.c, 'concl'), (c): Concl => ({ mode: x.mode, c })), (y): Item => ({ k: 'then', ...y }))
      .map((y) => (xs.length > 1 ? { ...y, code: xs[0].not ? 'not-count' : 'any' } : y)))),
    ...(ast.unless ? [each(e.cond(ast.unless, 'intro'), (c): Item => ({ k: 'unless', c }))] : []),
  ];
  // 句首的“对于每个……”和从禁止的话里提出来的“不是损坏的或延误的订单”，自己的定语也可能有两说
  const own = (xs: NP[]): V<NP[]>[] => product(xs.map((x) => e.np(x, 'intro')));
  const split0 = e.heads(ast.all ?? []);
  const fronts = split0.flatMap((f) => own(f).map((x) => ({ ...x, code: split0.length > 1 ? 'each-own' : x.code })));
  const lifts = own(front);
  // 在你为某个不是损坏的或延误的订单退款之后。只看定语：为 O1 和 O2 退款之后，那是另一回事（list-apart）
  const step = (c: Cond): V<Cond>[] => (c.t === 'and' || c.t === 'or' ? each(product(c.xs.map(step)), (xs) => ({ ...c, xs })) : c.t !== 'pred' ? [{ v: c }] : c.args.some((x) => !!apiece(x) || bare(x)) ? e.cond(c, 'intro') : each(product(c.args.map((x) => e.np(x, 'intro'))), (args) => ({ ...c, args })));
  const steps = ast.after ? product(ast.after.map(step)) : [{ v: undefined }];
  const out = fronts.flatMap((f) => lifts.flatMap((l) => steps.flatMap((s: V<Cond[] | undefined>) => product(items).map((x) => ({ ...x, code: f.code ?? l.code ?? s.code ?? x.code, heads: f.v, front: l.v, done: s.v })))));
  // 条件之外的“某”：心里有数的那一个，还是随便哪个都行？
  if (alone(out)) for (const x of ast.then) if (x.mode === 'must') unnamed(x.c);
  /** 小安必须提交 O1 和 O2，除非……：本来就是一个结论，不拆成两个，“除非”两个都管。 */
  const split = (c: Cond, one = ast.then.length === 1 && !!ast.unless): Cond[] => {
    if (c.t !== 'and' || !c.apart) return [c];
    if (!one) return c.xs;
    const [who, ...rest] = c.xs.map(subjectOf);
    const same = who && rest.every((x) => JSON.stringify(x) === JSON.stringify(who));
    return [same ? { t: 'apply', subj: who, body: { t: 'and', xs: c.xs.map((x) => refill(x, fields(x).map((y, i) => (i ? y : { t: 'gap' })))) } } : { t: 'and', xs: c.xs }];
  };
  /**
   * “则该顾客是会员，且顾客提交的订单的数量不得超过 5”：后一个结论里的“顾客”读成“每一位”时要托到前面去，
   * 可是前一个结论里的“该顾客”说在它前头，指不到它。这样读不通，不算一种读法。
   * 同一个结论里也一样：“该订单的买家必须推荐至少 1 个提交某订单的会员”，“该订单”说在前面，指不到后面才有的那张。
   */
  const early = (c: Cond, letter: string, same: (y: { noun?: Noun }) => boolean): boolean => {
    const said: unknown[] = c.t === 'apply' ? [c.subj, c.body] : c.t === 'pred' && c.order ? c.order.map((i) => c.args[i]) : c.t === 'and' || c.t === 'or' ? c.xs : fields(c);
    const at = said.findIndex((y) => holds(y, (z) => z.letter === letter));
    return at > 0 && said.slice(0, at).some((y) => holds(y, (z) => z.t === 'ref' && !z.letter && same(z)));
  };
  const holds = (x: unknown, is: (y: { t?: string; letter?: string; noun?: Noun }) => boolean): boolean => !!x && typeof x === 'object' && (is(x) || Object.values(x).some((y) => holds(y, is)));
  const backward = (items: Item[], ahead: Cond[] = []): boolean => ahead.some((c) => {
    const np = c.t === 'there' && c.np.t === 'new' ? c.np : undefined;
    const at = np?.letter ? items.findIndex((x) => holds(x.c, (y) => y.letter === np.letter)) : -1;
    const same = (y: { noun?: Noun }) => !!y.noun && lex.overlap(y.noun.kind, np!.noun.kind);
    return at >= 0 && (items.slice(0, at).some((x) => holds(x.c, (y) => y.t === 'ref' && !y.letter && same(y))) || (items[at].k === 'then' && early(items[at].c, np!.letter!, same)))
      && !holds([ast.all, ast.after, items.slice(0, at).map((x) => x.c)], (y) => y.t === 'new' && same(y));
  });
  return out.filter((x) => !backward(x.v, x.ahead)).map(({ v, code, ahead, after, heads, front, done }) => {
    const { if: _, unless: __, ...rest } = ast;
    const rule: RuleAst = { ...rest, ...((ast.all || front.length) && { all: [...heads, ...front] }), ...(done && { after: done }), then: v.flatMap((x) => (x.k === 'then' ? split(x.c).map((c) => ({ mode: x.mode, c })) : [])) };
    for (const x of v) if (x.k !== 'then') rule[x.k] = x.c;
    // 结论里托出来的，放到条件的最后引入
    if (ahead?.length) rule.if = all(rule.if, ...ahead, ...(after ?? []));
    return { ast: tuck(rule), code };
  });
}

/**
 * “每个订单都必须由某员工批准，除非该订单……”。读成“有那么一位员工”时，“每个订单”落在里面，
 * 句尾的“该订单”就指不到了。这不是读不通，只是放错了地方：把“除非”跟着挪进去。
 */
function tuck(ast: RuleAst): RuleAst {
  const { unless, ...rest } = ast;
  const [first] = ast.then;
  const c = first.c;
  if (!unless || ast.then.length > 1 || c.t !== 'such' || c.op !== '>=' || !c.made) return ast;
  const parts = c.body.t === 'and' ? c.body.xs : [c.body];
  const last = parts.at(-1)!;
  const s = subjectOf(last);
  if (s?.t !== 'each') return ast;
  const it: NP = { t: 'ref', letter: '~~0' };
  const same = (x: NP) => x.t === 'ref' && !x.letter && x.noun?.kind === s.noun.kind && x.noun.prop === s.noun.prop;
  const not: Cond = { t: 'nor', xs: [mapNP(unless, (x) => (same(x) ? it : undefined))] };
  const inner = last.t === 'apply' ? { ...last, subj: reroot(last.subj, it) } : refill(last, fields(last).map((x, i) => (i ? x : reroot(x, it))));
  const every: Cond = { t: 'such', all: true, noun: s.noun, letter: '~~0', when: all(about(s.rel, it), not), body: inner, made: true };
  return { ...rest, then: [{ ...first, c: { ...c, body: all(...parts.slice(0, -1), every) } }] };
}

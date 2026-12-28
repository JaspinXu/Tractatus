/** 中文表层：文法（文字 → AST）、定义句、呈现（AST → 文字）。 */
import { anyOf, ban, beyond, bullets, chain, definite, every, fill, hang, isNeg, mention, names, negate, NEGATED, negative, openGap, ownIn, pointing, reroot, root, sameScope, scoped, signed, some1, spread, SYMBOLS, tangled, unlessFirst, unturned, whoAsks, without } from './build.ts';
import { Unsayable } from './en.ts';
import { Fault } from './fault.ts';
import { alt, bind, Ctx, eachPred, kw, many, map, match, only, opt, rule, seq, tok, whole, words, type Hit, type P } from './grammar.ts';
import { THING, YOU, type Draft, type Lexicon, type Part, type Pred, type VerbForm } from './lexicon.ts';
import { numberZh as number } from './numerals.ts';
import { Rat } from './rational.ts';
import { adrift, overheard, subjectOf } from './refer.ts';
import { join, pieces, type Tok } from './text.ts';
import { boxed, oddName, oddVerb, plain, reletter } from './naming.ts';
import { TRAPS } from './traps.ts';
import type { AnswerAst, AskAst, Ast, Cond, DefAst, Id, Lit, Noun, NP, Op, RuleAst, Type } from './types.ts';

const STEMS = '甲乙丙丁戊己庚辛壬癸';
/** “是损坏的”“是会员”：谓词本身带系词。 */
const isBe = (f: VerbForm) => 'lit' in f.parts[0] && f.parts[0].lit.startsWith('是');

const isBa = (p: Part) => 'lit' in p && p.lit === '把';

// ── 文法 ───────────────────────────────────────────────────────────────

interface NounPhrase {
  noun: Noun;
  rel?: Cond;
}
const CL = words('个', '位', '名', '张', '件', '份', '条', '本', '台', '只', '家', '笔', '项');
const conj: P<'and' | 'or' | ','> = (() => {
  const and = words('且', '并且', '而且', '并');
  // “或是”就是“或”：推荐小安或是小博
  const or = words('或', '或者', '或是', '或者是');
  return alt(
    map(and, () => 'and' as const),
    map(or, () => 'or' as const),
    seq([kw(','), and], () => 'and' as const),
    seq([kw(','), or], () => 'or' as const),
    map(kw(','), () => ',' as const),
  );
})();

const noun: P<Noun> = (c, i) => {
  const hits = c.lex.nouns('zh', 'sg', c.toks, i);
  return hits.length ? hits : c.miss(i, '‹名词›');
};
const attrNoun: P<Id> = (c, i) => {
  const hits = c.lex.attrNouns('zh', 'sg', c.toks, i);
  return hits.length ? hits : c.miss(i, '‹属性›');
};
const letter = tok('‹甲乙丙›', (t) => {
  const k = t.k === 'han' ? STEMS.indexOf(t.s) : -1;
  if (k >= 0) return 'ABCDEFGHIJ'[k];
  return t.k === 'word' && /^[A-Z]$/.test(t.raw) ? t.raw : undefined;
});
const exact = (s: string) => Rat.of(s).toString();

const unit: P<Id> = (c, i) => {
  const hits = c.lex.unitWords('zh', c.toks, i);
  return hits.length ? hits : c.miss(i, '‹单位›');
};
/** 在 bind 里面才用到的关键词先在这里登记：诊断要在读第一句话之前就认得它们。 */
const PERCENT = kw('%');
const ALL = kw('都');
const WHETHER = kw('是否');
const MUST = kw('必须');
const SO = words(', 且', ', 并且', '且', '并且', '并');
const MUST_NOT = words('不得', '不可');
const OPEN = kw('(');
const CLOSE = kw(')');
export const literal: P<Lit> = alt<Lit>(
  bind(alt(signed(number), seq([kw('负'), number], (_, n) => `-${n}`)), (n) => alt<Lit>(
    (_c, i) => [{ v: { t: 'num', n: exact(n) }, i }],
    map(PERCENT, () => ({ t: 'num', n: Rat.of(n).div(Rat.of(100)).toString(), pct: true })),
    (c, i) => {
      const hits = c.lex.unitWords('zh', c.toks, i);
      return hits.length ? hits.map((h) => ({ v: { t: 'num', n: exact(n), unit: h.v }, i: h.i })) : c.miss(i, '‹单位›');
    },
  )),
  seq([kw('百分之'), number], (_, n) => ({ t: 'num', n: Rat.of(n).div(Rat.of(100)).toString(), pct: true })),
  // 每天 2 新元 / 2 新元每天
  seq([kw('每'), unit, number, unit], (_, per, n, u) => ({ t: 'num', n: exact(n), unit: u, per })),
  seq([number, unit, kw('每'), unit], (n, u, _, per) => ({ t: 'num', n: exact(n), unit: u, per })),
  tok('“……”', (t) => (t.k === 'text' ? { t: 'text', s: t.s } : undefined)),
  tok('‹日期›', (t) => (t.k === 'date' ? { t: 'date', d: t.s } : undefined)),
);

const LIMIT = alt(map(words('至少', '不少于'), () => '>=' as const), map(words('至多', '最多', '不超过'), () => '<=' as const), map(words('正好', '恰好', '刚好'), () => '=' as const));
/** 多、少。不登记成文法用的词：“小红”“大山”里的“小”“大”不是。 */
const FURTHER = tok('多', (t) => (/^[多高大晚长少低小早短]$/.test(t.s) ? { more: /[多高大晚长]/.test(t.s), when: /[早晚]/.test(t.s) } : undefined));
const quantity: P<{ op: Op; n: string }> = seq(
  [
    alt(
      map(words('至少', '不少于'), (): Op => '>='),
      map(words('至多', '最多', '不超过', '不多于'), (): Op => '<='),
      map(words('恰好', '正好'), (): Op => '='),
      map(words('超过', '多于'), (): Op => '>'),
      map(words('少于', '不到', '不足', '不满'), (): Op => '<'),
    ),
    number,
    CL,
  ],
  (op, n) => ({ op, n: exact(n) }),
);

/** 紧挨着，中间什么也没有。 */
const next: P<string> = (_c, i) => [{ v: '', i }];
/** 名词，前面可以叠几个定语：“小安提交的损坏的订单”。 */
const N: P<NounPhrase> = rule('zh.N', () => {
  // 损坏的、延误的订单，损坏、延误订单：两样都有的，还是两种都算？
  const comma = tok('、', (t) => (t.raw === '、' ? '' : undefined));
  const listed = (p: P<Cond>) => map(only(many(p, comma), (rs) => rs.length > 1), (rs): Cond[] => [{ t: 'and', xs: rs, either: 'list-both' }]);
  return seq([opt(alt(many(rel, next), listed(alt(rel, compound)))), opt(alt(many(compound, next), listed(compound))), alt(map(noun, (noun): NounPhrase => ({ noun })), non)], (rs, cs, n): NounPhrase => {
    // 损坏的或延误的总额超过 100 新元的订单：后一个定语管着两样，还是只管“延误的”？
    const mix = rs && rs.length > 1 ? tangled({ t: 'and', xs: rs }) : null;
    const xs = [...(mix ? [mix] : rs ?? []).map((r) => hang(r, 'before')), ...(cs ?? []), ...(n.rel ? [n.rel] : [])];
    return { noun: n.noun, ...(xs.length && { rel: stack(xs) }) };
  });
});
/** 非会员：不是会员的顾客。 */
const non: P<NounPhrase> = seq([kw('非'), only(noun, (n) => !!n.prop)], (_, n) => ({ noun: { kind: n.kind }, rel: { t: 'pred', pred: n.prop!, args: [{ t: 'gap' }], neg: true } }));
/** 几个定语叠在一起，每个都要成立。 */
const stack = (rs: Cond[]): Cond => (rs.length > 1 ? { t: 'and', xs: rs.flatMap((r) => (r.t === 'and' && !r.spread && !r.either ? r.xs.map((x) => (r.hangs ? hang(x, r.hangs) : x)) : [r])) } : rs[0]);

/** 某、每个、任何……：接上名词短语，说清是哪些。 */
type Det = (n: NounPhrase) => NP;
/** 所有订单：有“都”就是一个一个说；没有“都”，说总额、说一共几个，就有两说。 */
const WHOLE = words('所有的', '所有', '全部的', '全部', '全体', '一切');
const which: P<Det> = (() => {
  const say = (t: 'new' | 'each' | 'any' | 'which' | 'howmany', p: P<unknown>) => map(p, (): Det => (n) => ({ t, ...n }));
  const with1 = (w: string, cl: P<unknown>) => seq([kw(w), cl], () => '');
  return alt<Det>(
    say('new', with1('一', CL)),
    map(with1('某', opt(CL)), (): Det => (n) => ({ t: 'new', some: 'certain', ...n })),
    say('each', with1('每', opt(CL))),
    map(WHOLE, (): Det => (n) => ({ t: 'each', whole: true, all: true, ...n })),
    say('any', words('任何', '任意', '任一')),
    say('which', words('哪些', '哪个')),
    // 提交几个订单？
    say('howmany', alt(with1('多少', opt(CL)), with1('几', CL))),
    map(quantity, (q): Det => (n) => ({ t: 'count', ...q, ...n })),
  );
})();
/** 小安提交的每个订单：定语说在“每个”前面，和“每个小安提交的订单”是一回事。 */
const fronted: P<NP> = rule('zh.FRONTED', () =>
  seq([many(rel, next), which, N], (rs, det, n) => det({ noun: n.noun, rel: stack([...rs.map((r) => hang(r, 'before')), ...(n.rel ? [n.rel] : [])]) })));

/**
 * “没有员工批准的订单”：“没有”管的是“员工”，还是“订单”？前一种读法里，“订单”前面没有写明是哪些，按说不收；
 * 可是只留下后一种，就成了偷偷替作者选。所以句首是这些词、又带着定语的，两种都算。
 */
const LEADS = ['没有', '每', '某', '任何', '所有', '全部', '不是每个', '并非每个', '不是所有', '并非所有', '哪些', '哪个', '多少'].map(pieces);
const unsaid: P<NP> = rule('zh.UNSAID', () => {
  const lead: P<unknown> = alt<unknown>(quantity, seq([number, CL], (n) => n));
  return (c, i) => (LEADS.some((w) => match(c.toks, i, w) > 0) || lead(c, i).length ? N(c, i).filter((h) => h.v.rel).map((h) => ({ v: { t: 'any', ...h.v, unsaid: [i, h.i] }, i: h.i })) : []);
});

/** 订单总额、贷款金额：后面是数或日期时，“的”可以不说。别的不行：“小安经理”不是“小安的经理”。 */
const amount: P<Id> = (c, i) => attrNoun(c, i).filter((h) => ['num', 'date'].includes(c.lex.attrs.get(h.v)!.type.k));
const ofAttr: P<Id> = alt(seq([kw('的'), attrNoun], (_, a) => a), amount);
const COUNTED = words('的数量', '数量', '的个数', '个数', '的总数', '总数');
/** 使得（……）的订单甲 */
const suchThat: P<{ such: Cond | undefined; noun: Noun; letter: string }> = seq([kw('使得'), kw('('), S_, kw(')'), kw('的'), noun, letter], (_, __, such, ___, ____, n, l) => ({ such, noun: n, letter: l }));
/** 所有订单的总额之和：“所有”说不说都一样。 */
const Ns: P<NounPhrase> = alt(N, seq([WHOLE, N], (_, n) => n), seq([many((c: Ctx, i: number) => rel(c, i), next), WHOLE, N], (rs, _, n) => ({ noun: n.noun, rel: stack([...rs.map((r) => hang(r, 'before')), ...(n.rel ? [n.rel] : [])]) })));
const agg: P<NP> = rule('zh.AGG', () => alt<NP>(
  seq([suchThat, kw('的数量')], (n) => ({ t: 'agg', op: 'number', ...n })),
  seq([suchThat, kw('的'), attrNoun, kw('之和')], (n, _, attr) => ({ t: 'agg', op: 'sum', attr, ...n })),
  seq([suchThat, words('的最大', '的最高'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'max', attr, ...n })),
  seq([suchThat, words('的最小', '的最低'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'min', attr, ...n })),
  seq([Ns, COUNTED], (n) => ({ t: 'agg', op: 'number', ...n })),
  seq([Ns, ofAttr, kw('之和')], (n, attr) => ({ t: 'agg', op: 'sum', attr, ...n })),
  seq([Ns, words('的最大', '的最高', '最大', '最高'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'max', attr, ...n })),
  seq([Ns, words('的最小', '的最低', '最小', '最低'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'min', attr, ...n })),
));

const np0: P<NP> = rule('zh.NP0', () => alt<NP>(
  (c, i) => {
    const hits = c.lex.nameWords(c.toks, i);
    return hits.length ? hits.map((h) => ({ v: { t: 'name', id: h.v } as NP, i: h.i })) : c.miss(i, '‹名字›');
  },
  (c, i) => c.lex.constWords('zh', c.toks, i).map((h) => ({ v: { t: 'const', id: h.v } as NP, i: h.i })),
  map(letter, (l) => ({ t: 'ref', letter: l })),
  map(kw('你'), () => ({ t: 'you' })),
  seq([kw('该'), noun], (_, n) => ({ t: 'ref', noun: n })),
  seq([kw('该'), attrNoun], (_, attr) => ({ t: 'role', attr })),
  seq([which, N], (det, n) => det(n)),
  fronted,
  unsaid,
  seq([opt(seq([kw('某'), opt(CL)], (_, __) => '')), N, letter], (_, n, l) => ({ t: 'new', letter: l, ...n })),
  seq([words('不是每个', '并非每个', '不是所有', '并非所有', '不是全部', '并非全部'), opt(kw('的')), N], (_, __, n) => ({ t: 'notall', ...n })),
  // 3 个订单：正好 3 个，还是至少 3 个？
  // “一个订单”说的是“某个”，不在这里数
  seq([(c: Ctx, i: number) => (c.toks[i]?.s === '一' ? number(c, i).filter((h) => h.i > i + 1) : number(c, i)), CL, N], (n, _, x) => ({ t: 'count', op: '=', n: exact(n), bare: true, ...x })),
  map(literal, (v) => ({ t: 'lit', v })),
  agg,
));

/** ……的……的……，每个长度都算；“……的 10%”也在这里。 */
const np1: P<NP> = rule('zh.NP1', () => (c, i) => {
  const step = seq([kw('的'), attrNoun], (_, a) => a);
  const out: Hit<NP>[] = [...np0(c, i)];
  for (let k = 0; k < out.length; k++) {
    const { v, i: j } = out[k];
    if (v.t === 'lit') continue;
    const noun = 'noun' in v && !!v.noun && !('letter' in v && v.letter);
    for (const h of (noun || ['attr', 'role', 'name'].includes(v.t) ? ofAttr : step)(c, j)) out.push({ v: { t: 'attr', attr: h.v, of: v }, i: h.i });
  }
  return out;
});
/** (O2 的总额 + 5 新元) 的 10% */
const whole1: P<NP> = alt(np1, seq([kw('('), (c: Ctx, i: number) => calc(c, i), kw(')')], (_, x) => x), (c: Ctx, i: number) => alt(sumOf, sumOf2)(c, i));
const part: P<NP> = rule('zh.PART', () => alt<NP>(
  // O1 的总额的 10% 的一半
  seq([alt(whole1, part), kw('的'), alt(seq([number, kw('%')], (n) => n), seq([kw('百分之'), number], (_, n) => n))], (of, _, n) => ({ t: 'part', n: Rat.of(n).div(Rat.of(100)).toString(), of })),
  seq([alt(whole1, part), kw('的一半')], (of) => ({ t: 'part', n: '1/2', of })),
  // “……的一倍”是它这么多，还是多出一倍来？问（double），不收
  seq([whole1, kw('的'), number, kw('倍')], (of, _, n) => ({ t: 'calc', op: '*', ...(exact(n) === '1' && { double: true }), xs: [{ t: 'lit', v: { t: 'num', n: exact(n) } }, of] })),
));
const SIGNS = { '+': words('+', '加', '加上'), '-': words('-', '减', '减去'), '*': words('*', '乘以'), '/': words('/', '除以') };
/**
 * 几种运算要混用就加括号；只有一种算法的不用加：
 * 先加后减（甲 + 乙 - 丙）；几成写在最前（O1 的总额的 1% 加 5 新元；写在后面，5 新元加 O1 的总额的 1%，就有两种了）。
 * “……之和”也一样：“O3 的总额减 O1 的总额和 O2 的总额之和”，O2 的总额是减去，还是加上？
 */
const calc: P<NP> = rule('zh.CALC', () => {
  const operand: P<NP> = alt<NP>(np1, sumOf, seq([kw('('), alt(calc, part), kw(')')], (_, x) => x));
  const [plus, minus] = [SIGNS['+'], SIGNS['-']];
  const sum = (xs: NP[]): NP => (xs.length > 1 ? { t: 'calc', op: '+', xs } : xs[0]);
  const added = seq([alt(operand, sumOf2, part), opt(seq([plus, many(alt(operand, sumOf2), plus)], (_, xs) => xs))], (x, xs) => [x, ...(xs ?? [])]);
  const chain = (op: '*' | '/') => seq([alt(operand, sumOf2), SIGNS[op], only(many(operand, SIGNS[op]), (xs) => op === '*' || xs.length === 1)], (x, _, xs): NP => ({ t: 'calc', op, xs: [x, ...xs] }));
  return alt<NP>(
    map(only(added, (xs) => xs.length > 1), sum),
    seq([added, minus, many(operand, minus)], (a, _, b) => ({ t: 'calc', op: '-', xs: [sum(a), ...b] })),
    chain('*'), chain('/'),
  );
});
/** 小叶和小丁的上级 */
const named: P<NP> = seq([(c: Ctx, i: number) => several(c, i), kw('的'), many(attrNoun, kw('的'))], (s, _, as): NP => {
  const of = (x: NP) => as.reduce<NP>((y, attr) => ({ t: 'attr', attr, of: y }), x);
  // 小叶和小丁的上级：也可能是小叶，和小丁的上级
  return s.t === 'list' ? ({ ...of(s), split: { ...s, xs: [...s.xs.slice(0, -1), of(s.xs.at(-1)!)] } } as NP) : of(s);
});
const listed = (p: P<NP>) => only(p, (s) => s.t === 'list' && s.op === 'and') as P<Extract<NP, { t: 'list' }>>;
/** O1 和 O2 的总额之和 */
const sumOf: P<NP> = rule('zh.SUM', () => seq([listed(several), kw('的'), attrNoun, kw('之和')], (s, _, attr) => ({ t: 'calc', op: '+', xs: s.xs.map((of) => ({ t: 'attr', attr, of })) })));
/** O1 的总额和 O2 的总额之和 */
const sumOf2: P<NP> = rule('zh.SUM2', () => seq([listed(names(np1, SEP)), kw('之和')], (s) => ({ t: 'calc', op: '+', xs: s.xs })));
/** O1 和 O2 的总额；小安提交的订单的总额：没写明是哪些、也没有“都”，可能是各自的，也可能是加在一起的。 */
const theirs: P<NP> = rule('zh.THEIRS', () => {
  const whole: P<NP> = (c, i) =>
    seq([only(N, (n) => !!n.rel), only(ofAttr, (a) => c.lex.attrs.get(a)!.type.k === 'num')], (n, attr): NP => ({ t: 'attr', attr, of: { t: 'each', whole: true, ...n } }))(c, i);
  return alt(named, whole, sumOf, sumOf2);
});
const np: P<NP> = rule('zh.NP', () => alt<NP>(np1, calc, part, theirs));
/** 名字之间：和、或、顿号。 */
const SEP = alt(map(words('和', '与', '及', '以及', ', 和', ', 以及'), () => 'and' as const), map(words('或', '或者', '或是', '或者是', ', 或', ', 或者'), () => 'or' as const), map(kw(','), () => ',' as const));
/** 小安、小博和小林 / 草稿或已付款 */
const several: P<NP> = rule('zh.SEVERAL', () => {
  const one = alt<NP>(
    (c, i) => c.lex.nameWords(c.toks, i).map((h) => ({ v: { t: 'name', id: h.v }, i: h.i })),
    (c, i) => c.lex.constWords('zh', c.toks, i).map((h) => ({ v: { t: 'const', id: h.v }, i: h.i })),
    map(only(literal, (v) => v.t !== 'num'), (v) => ({ t: 'lit', v })),
  );
  // 是草稿，或已付款：隔着逗号，后面再接“且”就看不出归谁
  return (c, i) => names(one, SEP, 'and')(c, i).map((h) => (c.toks.slice(i, h.i).some((t) => t.s === ',' && t.raw !== '、') ? { ...h, v: { ...h.v, wide: true } as NP } : h));
});
/** 每个延误的订单和 O1：两样东西不能共用一个动词，这样断只用来说明该怎么写。 */
const coord: P<NP> = rule('zh.COORD', () => {
  const name: P<NP> = (c, i) => c.lex.nameWords(c.toks, i).map((h) => ({ v: { t: 'name', id: h.v }, i: h.i }));
  const apart = only(names(alt(only(np0, (x) => ['each', 'any', 'count'].includes(x.t)), name), SEP, 'and'), (x) => x.t === 'list' && x.op === 'and' && x.xs.some((y) => y.t !== 'name'));
  // 每个主管或不忙的员工、某会员或是学生
  const under = seq([which, N, only(SEP, (o) => o !== ','), N], (det, a, op, b): NP => ({ t: 'list', op: op as 'and', xs: [det(a), det(b)] }));
  return map(alt(apart, under), (x) => ({ ...x, also: true }) as NP);
});
/** 推荐某会员或某学生：就是把动词各说一遍。 */
const either: P<NP> = rule('zh.EITHER', () => {
  const one = only(np0, (x) => x.t === 'name' || (x.t === 'new' && !x.letter));
  return only(names(one, SEP), (x) => x.t === 'list' && x.op === 'or' && x.xs.some((y) => y.t === 'new'));
});
const np2: P<NP> = alt(np, several, coord);
const object: P<NP> = alt(np2, either);

/** 每个顾客提交的订单的数量都……：“都”说的是每位顾客。 */
const perEach = (x: NP): boolean => x.t === 'agg' && !!ownIn(x.rel);
/** “都”前面要不止一样东西：每个、任何、至少 2 个、小安和小博。 */
const plural = (x: NP): boolean => {
  const r = root(x);
  if (perEach(x)) return true;
  return (r.t === 'each' && (!r.whole || !!r.all)) || ['any', 'notall', 'count', 'which', 'howmany'].includes(r.t) || (r.t === 'list' && r.op === 'and');
};
const all = (s: NP): P<boolean> => (plural(s) ? map(opt(ALL), (x) => !!x) : (_c, i) => [{ v: false, i }]);
/** 小安提交的订单都……：说了“都”，就是每一个。 */
/** “有顾客提交的订单都……”：句子一开头就是“有……”，记下来，是哪一种意思后面去问。 */
const begun = (c: Cond): Cond => (c.there ? { ...c, led: true } : c.t === 'and' ? { ...c, xs: c.xs.map((x, i) => (i ? x : begun(x))) } : c);
const those: P<NP> = (c, i) => seq([map(N, (n) => ({ ...n, ...(n.rel && { rel: begun(n.rel) }) })), opt(alt(seq([kw('的'), many(attrNoun, kw('的'))], (_, as) => as), map(amount, (a) => [a])))], (n, as = []): NP => {
  // 每个顾客提交的订单的总额都……：每个订单的，还是每位顾客加在一起的？
  const sum = as.length === 1 && c.lex.attrs.get(as[0])!.type.k === 'num' && !!ownIn(n.rel);
  return as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), { t: 'each', ...n, ...(sum && { whole: 'all' }) });
})(c, i);
/** 小安提交的订单都……、凡是会员都……。 */
const every1: P<NP> = alt(seq([those, ALL], (x) => x), seq([words('凡是', '凡'), those, opt(kw(',')), ALL], (_, x) => x));
/** 所有订单都……：有了“都”，说的就是每一个。 */
const eachOf = (x: NP): NP => { const r = root(x); return r.t === 'each' && r.all ? reroot(x, { t: 'each', noun: r.noun, ...(r.rel && { rel: r.rel }) }) : x; };
const subject = (s: NP) => s.t !== 'you';
/** 当得了主语的；“你”只在问句里当得了。 */
const able = (p: P<NP>): P<NP> => (c, i) => p(c, i).filter((h) => c.yours || subject(h.v));

/** skip 是从句里挖掉的空位。“把”跟着宾语走：把订单寄到地址，Marina 寄到家的订单。 */
function pattern(all: Part[], skip?: number, loose = false): P<NP[]> {
  const slot = all.findIndex((p) => 'slot' in p && p.slot === skip);
  const parts = slot > 0 && isBa(all[slot - 1]) ? all.filter((_, k) => k !== slot - 1) : all;
  return (c, i) => {
    let open: { args: NP[]; i: number }[] = [{ args: [{ t: 'gap' }], i }];
    for (const p of parts) {
      const next: typeof open = [];
      for (const s of open) {
        if ('lit' in p) {
          const j = p.lit ? match(c.toks, s.i, pieces(p.lit)) : s.i;
          if (j >= 0) next.push({ args: s.args, i: j });
          else c.miss(s.i, p.lit);
        } else {
          const plain = loose ? N(c, s.i).map((h): Hit<NP> => ({ v: { t: 'any', ...h.v, unsaid: [s.i, h.i], banned: true }, i: h.i })) : [];
          for (const h of p.slot === skip ? [{ v: { t: 'gap2' } as NP, i: s.i }] : [...object(c, s.i), ...plain]) {
            const args = [...s.args];
            args[p.slot] = h.v;
            next.push({ args, i: h.i });
          }
        }
      }
      if (!next.length) return [];
      open = next;
    }
    return open.map((s) => ({ v: s.args, i: s.i }));
  };
}

/** 不得批准该工程师提交的版本：后面的名词前面什么也没写。 */
const unnamed: P<Cond> = rule('zh.UNNAMED', () => eachPred('zh', (p, v) => [
  map(only(pattern(v.parts, undefined, true), (args) => args.some((x) => x.t === 'any' && x.banned)), (args): Cond => ({ t: 'pred', pred: p.id, args, ...mention(v.parts) })),
]));
/** 至少提交 1 个订单：说数目的副词放在动词前面，管的是后面那个数。 */
const ADVERB: P<Op> = alt(map(kw('至少'), (): Op => '>='), map(words('至多', '最多'), (): Op => '<='), map(words('恰好', '正好'), (): Op => '='));
const bare = (x: NP) => x.t === 'count' && !!x.bare;
/** 至少申请一个假期、必须提交一个订单：这里的“一个”是数目，不是“某个”。 */
const oneOf = (x: NP): NP => { const r = root(x); return r.t === 'new' && !r.some && !r.letter ? reroot(x, { t: 'count', op: '=', n: '1', bare: true, noun: r.noun, ...(r.rel && { rel: r.rel }) }) : x; };
const counted = (x: NP, op: Op): NP => {
  const { bare: _, ...n } = x as Extract<NP, { t: 'count' }>;
  return { ...n, op };
};
/** 有至少 2 个订单 / 至少有 2 个订单 */
const some = (has: '有' | '存在'): P<NP> => alt(
  seq([kw(has), only(np0, (s) => s.t === 'count')], (_, x) => x),
  // 有至少 2 个订单的买家…… / 有订单的总额……
  seq([kw(has), only(np0, (s) => s.t === 'count'), kw('的'), many(attrNoun, kw('的'))], (_, x, __, as) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), x)),
  seq([words(has, `${has}一个`), N, kw('的'), many(attrNoun, kw('的'))], (_, n, __, as) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), { t: 'new', some: 'there', ...n })),
  seq([ADVERB, kw(has), only(np0, bare)], (op, _, x) => counted(x, op)),
);
const having = some('有');
/** 说的不止一个，后面才说得上“都”。 */
const several2 = (s: NP): boolean => { const r = root(s); return r.t === 'count' && !(r.n === '1' && ['=', '>='].includes(r.op)); };
const existing = some('存在');

const NOT = words('没有', '不', '未', '并未', '并不', '没');
const BU = kw('不');
const verb = (skip?: 'one'): P<Cond> => eachPred('zh', (p, v) => {
  const slots = skip ? p.places.map((_, k) => k).slice(1) : [undefined];
  const order = mention(v.parts);
  return slots.map((k) => alt(
    map(pattern(v.parts, k), (args): Cond => ({ t: 'pred', pred: p.id, args, ...order })),
    seq([isBe(v) ? BU : NOT, pattern(v.parts, k)], (_, args): Cond => ({ t: 'pred', pred: p.id, args, ...order, neg: true })),
    seq([ADVERB, only(map(pattern(v.parts, k), (args) => args.map(oneOf)), (args) => args.filter(bare).length === 1)], (op, args): Cond => ({ t: 'pred', pred: p.id, args: args.map((x) => (bare(x) ? counted(x, op) : x)), ...order })),
  ));
});
/** 只有一个词的性质：在这里写成 say 的样子，读成“它怎么样”。 */
const oneWord = (say: (lit: string, v: VerbForm) => string | undefined, silent = true): P<Cond> => eachPred('zh', (p, v) => {
  const first = v.parts[0];
  const word = v.parts.length === 1 && 'lit' in first ? say(first.lit, v) : undefined;
  if (!word) return [];
  const seq = pieces(word);
  const quality: Cond = { t: 'pred', pred: p.id, args: [{ t: 'gap' }] };
  return [(c, i) => {
    const j = match(c.toks, i, seq);
    return j >= 0 ? [{ v: quality, i: j }] : silent ? [] : c.miss(i, word);
  }];
});

const COMPARE: [string, Op][] = [
  ...SYMBOLS,
  ['超过', '>'], ['大于', '>'], ['多于', '>'], ['高于', '>'], ['晚于', '>'],
  ['不超过', '<='], ['至多为', '<='], ['至多是', '<='], ['至多', '<='], ['最多', '<='], ['不大于', '<='], ['不多于', '<='], ['不高于', '<='], ['小于等于', '<='], ['不晚于', '<='],
  ['低于', '<'], ['小于', '<'], ['少于', '<'], ['早于', '<'], ['不到', '<'], ['不足', '<'], ['不满', '<'], ['未满', '<'], ['达不到', '<'],
  ...['没有', '没', '未'].flatMap((no) => ([['超过', '<='], ['高于', '<='], ['多于', '<='], ['低于', '>='], ['少于', '>='], ['达到', '<']] as const).map(([w, op]): [string, Op] => [no + w, op])),
  ['不低于', '>='], ['至少为', '>='], ['至少是', '>='], ['至少', '>='], ['不少于', '>='], ['不小于', '>='], ['大于等于', '>='], ['大于或等于', '>='], ['小于或等于', '<='], ['不早于', '>='], ['达到', '>='], ['满', '>='],
];
const gap: NP = { t: 'gap' };
/** 不超过、不低于是“不”加上一个比较；不到、不足、未满本身就是一个词。 */
const notWord = (w: string): boolean => /^[不没未]/.test(w) && !['不到', '不足', '不满', '未满'].includes(w);

/** 超过 5 个、是 3 个：说的是有几个。 */
const tally: P<Cond> = alt<Cond>(
  ...COMPARE.map(([w, op]) => seq([kw(w), number, CL], (_, n): Cond => ({ t: 'cmp', op, a: gap, b: { t: 'lit', v: { t: 'num', n: exact(n) } }, ...(notWord(w) && { flipped: true }) }))),
  seq([words('是', '为', '等于', '有'), number, CL], (_, n): Cond => ({ t: 'cmp', op: '=', a: gap, b: { t: 'lit', v: { t: 'num', n: exact(n) } } })),
  // 至少有 5 个
  seq([(c: Ctx, i: number) => ADVERB(c, i), kw('有'), number, CL], (op, _, n): Cond => ({ t: 'cmp', op, a: gap, b: { t: 'lit', v: { t: 'num', n: exact(n) } } })),
);
/**
 * 小安提交的订单超过 5 个：说的是它们的数量。都：各人各算各的。
 * 小安或小博提交的订单不得超过 5 个：两人加起来，还是一人 5 个？说“订单的数量”就是一个数。
 */
const howMany = (n: NounPhrase, all: unknown, c: Cond): Cond => attach({ t: 'agg', op: 'number', ...n, ...(!n.rel && { bare: true }), ...(n.rel?.t === 'pred' && n.rel.args.some((x) => x.t === 'list' && x.op === 'or') && { shared: true }) }, c, !!all);
/** 小安提交的订单不得超过 2 个订单：后面再说一遍是什么，还是一回事。 */
const tallied = <T>(p: P<Cond>, f: (n: NounPhrase, all: unknown, c: Cond) => T): P<T> =>
  map(only(seq([Ns, opt(ALL), p, opt(noun)], (n, a, c, again) => ({ n, a, c, again })), (x) => !x.again || (x.again.kind === x.n.noun.kind && x.again.prop === x.n.noun.prop)), (x) => f(x.n, x.a, x.c));
/** 没有超过、未达到：是说“不”；“不超过”是一个词，说的是“至多”。 */
const denying = (w: string): { not?: true } => (/^[没未]/.test(w) ? { not: true } : {});
/** 早于、晚于：说的是日子。 */
const dated = (w: string): { when?: 'date' } => (/[早晚]/.test(w) ? { when: 'date' } : {});
const late = (c: Cond | null, when: boolean): Cond | null => (c && when ? ({ ...c, when: 'date' } as Cond) : c);
const copula: P<Cond> = alt<Cond>(
  // “不超过任何订单的总额”：否定里的“任何”，就是每一个
  // 超过 O1 的总额或 O2 的总额
  ...COMPARE.map(([w, op]) => seq([kw(w), names(np1, SEP, 'and')], (_, b): Cond => ({ t: 'cmp', op, a: gap, b, ...(notWord(w) && { flipped: true }), ...denying(w), ...dated(w) }))),
  ...COMPARE.map(([w, op]) => seq([kw(w), np], (_, b): Cond => {
    const no = notWord(w);
    // 不超过 O1 或 O2 的总额：两个都不超过，还是不超过其中一个就行？
    return { t: 'cmp', op, a: gap, b: no ? every(b) : b, ...(no && { nay: true }), ...(no && root(b).t === 'list' && { flipped: true }), ...denying(w), ...dated(w) };
  })),
  // 订单的数量超过 5 个
  tally,
  // 超过 O1 的总额 50%：是它的 50%，还是比它多 50%？
  ...COMPARE.filter(([w]) => /^不?(超过|大于|多于|高于|低于|小于|少于)$/.test(w)).flatMap(([w, op]) => {
    const by = /[低小少]于/.test(w) ? '-' : '+';
    const beyond = (sign: string, unit: Rat) => seq([kw(w), np1, number, kw(sign)], (_, of, n): Cond => ({ t: 'cmp', op, a: gap, b: { t: 'part', n: Rat.of(n).mul(unit).toString(), of, by } }));
    // “低 3 倍”是多少，谁也说不准，不认
    return [beyond('%', Rat.of('1/100')), ...(by === '+' ? [beyond('倍', Rat.of(1))] : [])];
  }),
  // 至少比 O2 的总额多 10 新元 / 比 O2 的总额至少多 10 新元
  only(alt(
    seq([LIMIT, kw('比'), np1, FURTHER, literal], (limit, _, x, { more, when }, by) => late(beyond(limit, more, by, x), when)),
    seq([kw('比'), np1, LIMIT, FURTHER, literal], (_, x, limit, { more, when }, by) => late(beyond(limit, more, by, x), when)),
  ), (c) => c !== null) as P<Cond>,
  seq([words('是', '等于', '为'), only(np2, definite)], (_, b) => ({ t: 'cmp', op: '=', a: gap, b })),
  seq([words('不是', '不等于', '不为'), only(np2, definite)], (_, b) => negate({ t: 'cmp', op: '=', a: gap, b })!),
  seq([kw('是'), only(noun, (n) => !n.prop)], (_, n) => ({ t: 'isa', a: gap, kind: n.kind })),
  seq([kw('不是'), only(noun, (n) => !n.prop)], (_, n) => ({ t: 'isa', a: gap, kind: n.kind, neg: true })),
  seq([kw('有'), attrNoun], (_, attr) => ({ t: 'has', attr, of: gap })),
  seq([kw('没有'), attrNoun], (_, attr) => ({ t: 'has', attr, of: gap, neg: true })),
  // 有超过 2 个住在该病房的病人：两者是什么关系，后面说了
  seq([kw('有'), only(np0, (x) => (x.t === 'count' || x.t === 'any' || (x.t === 'new' && !x.letter)) && pointing(x))], (_, x) => ({ t: 'there', np: some1(x), own: true })),
  seq([kw('有'), only(N, (n) => !!n.rel && pointing({ t: 'none', ...n }))], (_, n) => ({ t: 'there', np: { t: 'new', ...n }, own: true })),
  seq([words('没有任何', '没有'), only(N, (n) => !!n.rel && pointing({ t: 'none', ...n }))], (_, n) => ({ t: 'there', np: { t: 'none', ...n }, own: true })),
);

/** 是会员或学生 / 不是损坏的或延误的：“是”说一次就够。 */
const quality = oneWord((lit, v) => (isBe(v) ? lit.slice(1) : `${lit}的`));
/** O1 是延误的：定义时说的是“延误”，加上“是……的”还是一回事。 */
const likewise = oneWord((lit, v) => (isBe(v) ? undefined : `${lit}的`));
/** 会员或学生 / 会员或黄金顾客 / 小安提交的或小博提交的 */
const several1: P<Cond> = rule('zh.QUALITIES', () => {
  const item = alt<Cond>(quality, map(only(noun, (n) => !n.prop), (n) => ({ t: 'isa', a: gap, kind: n.kind })), seq([opt(kw('由')), by, kw('的')], (_, c) => c), map(only(literal, (v) => v.t === 'num'), (v) => ({ t: 'cmp', op: '=', a: gap, b: { t: 'lit', v } })));
  return only(chain(item, conj), (c) => c.t === 'and' || c.t === 'or');
});
/** 不（甲或乙）：两样都不，还是不全？ */
const neither = (c: Cond): Cond => ({ ...(c as Cond & { t: 'and' }), xs: (c as { xs: Cond[] }).xs.map((x) => negate(x)!), either: 'list-not' });
const shared: P<Cond> = alt(
  seq([kw('是'), several1], (_, c) => c),
  seq([kw('不是'), several1], (_, c) => neither(c)),
  // 是损坏且延误的：“是……的”套着两样
  seq([kw('是'), (c: Ctx, i: number) => snug(c, i), kw('的')], (_, c) => c),
  seq([kw('不是'), only((c: Ctx, i: number) => snug(c, i), (c) => c.t !== 'mixed'), kw('的')], (_, c) => neither(c)),
  // 是损坏的、延误的：两样都要，还是有一样就行？
  seq([kw('是'), only(many(quality, tok('、', (t) => (t.raw === '、' ? '' : undefined))), (xs) => xs.length > 1)], (_, xs): Cond => ({ t: 'and', xs, either: 'list-both' })),
);

const gapped: P<Cond> = rule('zh.GAP', () => verb('one'));
/** 从句自己的主语。“顾客提交的订单”里的“顾客”可以不带“某”。 */
const doer: P<NP> = rule('zh.DOER', () => {
  const owned = opt(seq([kw('的'), many(attrNoun, kw('的'))], (_, as) => as));
  const bare = seq([N, owned], (n, as = []) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), { t: 'new', some: 'bare', ...n }));
  // 会员或学生提交的、小安或会员提交的
  const one = alt(only(np1, (x) => x.t === 'name'), map(N, (n): NP => ({ t: 'new', some: 'bare', ...n })));
  // 你编辑的文件：你做的事是一步，不是一种状态
  return alt(able(np1), several, named, bare, only(names(one, SEP, 'and'), (x) => x.t === 'list' && x.xs.some((y) => y.t !== 'name')));
});
/** O1 是小安提交的：说的就是小安提交 O1。先说的是 O1，后说的是小安。 */
const by: P<Cond> = rule('zh.BY', () => bind(doer, (one) => seq([all(one), gapped], (a, c): Cond => {
    if (c.t !== 'pred') return c;
    const each = a ? every(one) : one;
    // 是任何顾客都没有提交的：一个顾客都没有
    const none = c.neg && each.t === 'each';
    const s: NP = none ? { ...each, t: 'none' } : each;
    const k = c.args.findIndex((x) => x.t === 'gap2');
    const order = c.order ?? c.args.map((_, i) => i);
    return { ...(none ? negate(c)! : c), args: openGap([s, ...c.args.slice(1)]), order: [k, ...order.filter((i) => i !== k)] } as Cond;
})));
const passive: P<Cond> = rule('zh.PASSIVE', () => {
  return alt(
    seq([kw('是'), opt(kw('由')), by, kw('的')], (_, __, c) => c),
    seq([kw('不是'), opt(kw('由')), by, kw('的')], (_, __, c) => negate(c)!),
    // O1 被小安提交 / 由至少 2 个员工批准 / 有至少 2 个员工批准
    seq([words('被', '由'), by], (_, c) => c),
    // 有顾客没有提交的订单：有那么一位没有提交，不是没有哪位提交
    seq([kw('有'), only(by, (c) => c.t === 'pred' && ['count', 'new'].includes(root(c.args[0]).t))], (_, c) => {
      const [s, ...rest] = (c as Extract<Cond, { t: 'pred' }>).args;
      const r = root(s);
      const some: NP = r.t === 'new' && !r.letter ? reroot(s, { t: 'count', op: '>=', n: '1', noun: r.noun, ...(r.rel && { rel: r.rel }) }) : s;
      // 先说的是“有哪位”，“没有”在它后面
      const { order, ...x } = c as Extract<Cond, { t: 'pred' }>;
      return { ...x, ...(order && !x.neg && { order }), args: [some, ...rest], there: true } as Cond;
    }),
    seq([words('没有被', '没被', '未被', '不被'), by], (_, c) => negate(c)!),
    // 没有员工批准
    seq([words('没有任何', '没有一个', '没有'), only(by, (c) => c.t === 'pred' && c.args[0].t === 'new' && c.args[0].some === 'bare' && !c.neg)], (_, c) => ({ ...negate(c)!, there: true }) as Cond),
  );
});
/** 是损坏的订单 / 是推荐小安的顾客 */
const someKind: P<Cond> = rule('zh.WHAT', () => {
  const say = (n: NounPhrase): Cond => {
    const prop: Cond[] = n.noun.prop ? [{ t: 'pred', pred: n.noun.prop, args: [gap] }] : [];
    // O1 是损坏的、延误的订单：说一样东西是什么样，顿号就是“且”
    const rel: Cond[] = !n.rel ? [] : n.rel.t === 'and' && n.rel.either ? n.rel.xs : [n.rel];
    return { t: 'isa', a: gap, kind: n.noun.kind, rel: stack([...prop, ...rel]) };
  };
  return alt(
    seq([opt(words('一个', '某个', '某')), only(N, (n) => !!n.rel)], (_, n) => say(n)),
    // “上级是某员工”：员工的上级本来就是员工，说了等于没说，由后面去指出
    seq([words('一个', '某个', '某'), only(N, (n) => !n.rel && !n.noun.prop)], (_, n): Cond => ({ t: 'isa', a: gap, kind: n.noun.kind, each1: true })),
    // “是会员”本身就是一个谓词，不用再算一遍
    seq([words('一个', '某个', '某'), only(N, (n) => !n.rel && !!n.noun.prop)], (_, n) => ({ ...say(n), each1: true }) as Cond),
  );
});
/** 不是怀孕的代表：说一个人的时候很清楚；当定语用（不是怀孕的代表的员工），“不是”管到哪里就有两说。 */
const described: P<Cond> = alt(seq([kw('是'), someKind], (_, c) => c), seq([kw('不是'), someKind], (_, c) => ({ ...negate(c)!, ...(c.t === 'isa' && c.rel?.t === 'and' && { murky: true }) }) as Cond));

const vp1: P<Cond> = rule('zh.VP1', () => alt(verb(), copula, passive, described, seq([kw('是'), likewise], (_, c) => c), seq([kw('不是'), likewise], (_, c) => negate(c)!)));
/** 既是损坏的，又延误 / 既不是会员，也没有推荐小安 */
const pairs: P<Cond> = seq([kw('既'), vp1, words(', 又', '又', ', 也', '也'), vp1], (_, a, __, b) => ({ t: 'and', xs: [a, b] }));
/**
 * “推荐小安或是小博”不是“推荐小安，或者就是小博本人”；“超过 O1 的总额或是 O2 的总额”也不是“等于 O2 的总额”。
 * “延误或状态是草稿”说清了是谁的什么，没有这个问题。
 */
const stray = (c: Cond): boolean => c.t === 'or' && c.xs.some((x, i) => {
  const before = c.xs[i - 1];
  return i > 0 && x.t === 'cmp' && x.op === '=' && x.a.t === 'gap' && !(before.t === 'cmp' && ['=', '!='].includes(before.op)) && (x.b.t === 'name' || before.t === 'cmp');
});
/** 小安提交某订单且延误：延误的是小安，还是那个订单？中文的后半句可以省掉主语，是哪一个留给 readings.ts 去看。 */
const shift = (c: Cond): Cond => (c.t === 'and' && c.xs.slice(0, -1).some((x, i) => (x.t === 'pred' && !x.neg && x.args.length > 1) || (!i && x.t === 'cmp' && x.op === '=' && x.b.t === 'name')) ? { ...c, shift: true } : c);
const phrase = (c: Cond): Cond => shift(spread(c));
/** 是会员或学生且推荐小安：先算哪个？ */
const knotted = only(map(only(chain(alt(vp1, shared), conj), (c) => !stray(c)), tangled), (c) => c !== null) as P<Cond>;
const vp: P<Cond> = rule('zh.VP', () => alt(map(only(chain(vp1, conj), (c) => !stray(c)), phrase), shared, map(pairs, shift), knotted));

/** “损坏的订单”：性质放在名词前面时不说“是”。 */
const adjective = oneWord((lit) => /^是(.+的)$/.exec(lit)?.[1], false);

/** “损坏订单”“会员顾客”“延误订单”：两个词直接连起来，不说“的”。 */
const word = oneWord((lit) => lit.replace(/^是(.+?)的?$/, '$1'));
/** 损坏、延误。会员是名词：“小安推荐的会员或学生的”里，“会员”先跟前面的连上了。 */
const tight = oneWord((lit, v) => (isBe(v) ? /^是(.+)的$/.exec(lit)?.[1] : lit));
/** 损坏且延误、损坏或延误：几个词紧挨着。 */
const snug: P<Cond> = rule('zh.SNUG', () => only(chain(tight, conj), (c) => c.t === 'and' || c.t === 'or' || c.t === 'mixed'));
const compound: P<Cond> = (() => {
  // 非会员顾客：“非”只管紧跟着的那个词
  return alt(word, seq([kw('非'), word], (_, x) => negate(x)!));
})();

/** 定语：以“的”收尾。“是损坏的”自带的“的”就当收尾，不再重复。 */
const rel: P<Cond> = rule('zh.REL', () => {
  const chainOf: P<(np: NP) => NP> = map(many(attrNoun, kw('的')), (as) => (x: NP) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), x));
  const one = alt<Cond>(
    vp1,
    shared,
    pairs,
    adjective,
    bind(doer, (s) => seq([all(s), gapped], (all, c): Cond => {
      if (c.t !== 'pred') return c;
      const by = (x: NP): Cond => ({ ...c, args: openGap([x, ...c.args.slice(1)]), ...(!all && (['each', 'any'].includes(root(x).t) || (root(x) as { some?: string }).some === 'bare') && { own: true }), ...(root(x).t === 'count' && { each1: true }) });
      // 小安和小博都提交的订单
      return all && s.t === 'list' ? { t: 'and', xs: s.xs.map(by) } : by(all ? every(eachOf(s)) : c.neg ? alone(s) : s);
    })),
    seq([chainOf, vp1], (of, c) => fill(c, of(gap))),
    // 损坏或延误的：紧挨着的两个词自成一组
    seq([snug, kw('的')], (c) => (c.t === 'mixed' ? c : { ...c, joint: true, near: true }) as Cond),
    // 买家是会员或学生的
    seq([chainOf, alt(shared, pairs)], (of, c) => ({ ...c, ...('xs' in c && { xs: c.xs.map((x) => fill(x, of(gap))) }) }) as Cond),
    // 买家是会员且是学生或黄金顾客的：先算哪个？
    seq([chainOf, knotted], (of, c) => ({ ...c, xs: (c as { xs: Cond[] }).xs.map((x) => fill(x, of(gap))) }) as Cond),
    // 总额不低于 5 新元且不超过 10 新元的：后半句说的是总额，还是订单？
    seq([chainOf, only(chain(vp1, conj), (c) => (c.t === 'and' || c.t === 'or') && !stray(c))], (of, c) => ({ ...c, xs: (c as { xs: Cond[] }).xs.map((x) => fill(x, of(gap))) }) as Cond),
  );
  // “损坏的”自己带着“的”，不再加一个
  const de = kw('的');
  const item: P<Cond> = (c, i) => one(c, i).flatMap((h) => (c.toks[h.i - 1].s === '的' ? [h] : [h, ...de(c, h.i).map((d) => ({ v: h.v, i: d.i }))]));
  // 总额超过 100 新元且损坏或延误的：“损坏或延误”前面有“且”接着，就看不出先算哪个
  const loose = (x: Cond): Cond => (!x.near && (x.t === 'and' || x.t === 'or') ? { ...x, xs: x.xs.map((y) => { if (!y.near) return y; const { joint: _, near: __, ...rest } = y; return rest as Cond; }) } : x);
  return (c, i) => map(only(chain(item, conj), (x) => !stray(x)), (x) => tangled(loose(x)) ?? spread(x))(c, i).filter((h) => c.toks[h.i - 1].s === '的' || (c.miss(h.i, '的'), false));
});

/**
 * 主语配谓语。“任何顾客都……”就是“每个顾客都……”；“每个顾客都没有……”是对每一位说“没有……”。
 * all：有“都”，或者有“必须”“不得”，说的一定是全体。said：“都”是写出来的。
 * “小叶和小丁的上级都……”：有了“都”，也还看不出是两位的上级，还是小叶本人和小丁的上级。
 */
function attach(who: NP, body: Cond, all: boolean, said = all): Cond {
  const subj = said ? eachOf(who) : who;
  const s = said && perEach(subj) ? ({ ...subj, per: true } as NP) : said && root(subj).t === 'list' ? ({ ...reroot(subj, { ...root(subj), all: '都' } as NP), ...(subj.t === 'attr' && subj.split && { split: subj.split }) } as NP) : all ? every(subj) : subj;
  // “任何顾客没有提交 O1”少了“都”：一位都没有，还是有哪位没有？
  return fill(body, isNeg(body) ? alone(s) : s);
}
const alone = (s: NP): NP => { const r = root(s); return r.t === 'any' ? reroot(s, { ...r, alone: true }) : s; };
/** 每个顾客不都是会员 / 小安和小博不都是会员：不是个个都。 */
const notAll: P<Cond> = rule('zh.NOTALL', () => only(
  seq([alt(only(np2, plural), those), words('不都', '不全都', '并不都'), vp1], (s, _, b): Cond | null => {
    const r = root(s);
    if (r.t === 'list') return negate(b) && { t: 'or', xs: r.xs.map((x) => fill(negate(b)!, reroot(s, x))) };
    return r.t === 'each' || r.t === 'any' ? fill(b, reroot(s, { t: 'notall', noun: r.noun, ...(r.rel && { rel: r.rel }) })) : null;
  }), (c) => c !== null) as P<Cond>);
/** 没有顾客…… / 没有哪个订单的总额……：只放在句首，中文不说“推荐没有顾客”。 */
const noneOf = (...no: string[]): P<NP> => seq([words(...no), N, opt(alt(seq([kw('的'), many(attrNoun, kw('的'))], (_, as) => as), map(amount, (a) => [a])))], (_, n, as = []) =>
  as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), { t: 'none', ...n }));
const nobody = noneOf('没有任何', '没有哪个', '没有一个', '没有');
/** “有、没有”开头，没写是谁有。 */
const led = <T extends Cond>(c: T): T => ({ ...c, led: true });
const clauseOf = (ok: (s: NP) => boolean): P<Cond> => alt(
  notAll,
  seq([nobody, vp], (s, b) => led(attach(s, b, false))),
  seq([noneOf('不存在任何', '不存在'), vp], (s, b) => attach(s, b, false)),
  bind(only(np2, ok), (s) => seq([all(s), vp], (all, b) => attach(s, b, all))),
  seq([every1, vp], (s, b) => attach(s, b, true)),
  tallied(tally, howMany),
  // 如果有至少 2 个订单延误，则……
  // 有订单的总额都超过 100：“都”说的不止一个，“有订单”说的是有一个
  map(only(seq([having, opt(ALL), vp], (s, all, b) => ({ s, all, b })), ({ s, all }) => !all || several2(s)), ({ s, all, b }) => led(attach(s, b, !!all))),
  map(only(seq([existing, opt(ALL), vp], (s, all, b) => ({ s, all, b })), ({ s, all }) => !all || several2(s)), ({ s, all, b }) => attach(s, b, !!all)),
  // 如果有订单延误，则为该订单退款
  seq([words('有', '有一个'), N, vp], (_, n, b) => led(fill(b, { t: 'new', some: 'there', ...some2(n) }))),
  seq([words('存在', '存在一个'), N, vp], (_, n, b) => fill(b, { t: 'new', some: 'there', ...n })),
);
const clause: P<Cond> = rule('zh.CLAUSE', () => (c, i) => clauseOf(c.yours ? () => true : subject)(c, i));

function S_(c: Ctx, i: number) { return S(c, i); }
/** 有顾客没有提交的订单：谁都没有提交的，还是有哪位没有提交的？前面有个“有”，两种都听得出来；和“有某顾客没有提交的订单”一样地问。 */
const some2 = (n: NounPhrase): NounPhrase => {
  const doubt = (c: Cond): Cond => {
    if (c.t === 'and') return { ...c, xs: c.xs.map((x, i) => (i ? x : doubt(x))) };
    const s = c.t === 'pred' && c.neg ? root(c.args[0]) : undefined;
    return c.t === 'pred' && s?.t === 'new' && s.some === 'bare' ? { ...c, args: [reroot(c.args[0], { ...s, some: 'certain' }), ...c.args.slice(1)] } : c;
  };
  return n.rel ? { ...n, rel: doubt(n.rel) } : n;
};
/** 有……、没有……；“存在、不存在”说的一定是世上有没有，不会是谁有。 */
const has = map(kw('有'), () => led), is = map(kw('存在'), () => <T,>(c: T) => c);
const there: P<Cond> = alt<Cond>(
  seq([alt(has, is), only(np0, (s) => s.t === 'count' || s.t === 'new')], (f, x) => f<Cond>({ t: 'there', np: x })),
  seq([ADVERB, alt(has, is), only(np0, bare)], (op, f, x) => f<Cond>({ t: 'there', np: counted(x, op) })),
  // 如果有延误的订单
  seq([alt(has, is), only(N, (n) => !!n.rel)], (f, n) => f<Cond>({ t: 'there', np: { t: 'new', ...some2(n) } })),
  seq([words('没有任何', '没有一个', '没有'), N], (_, n) => led<Cond>({ t: 'there', np: { t: 'none', ...n } })),
  seq([words('不存在任何', '不存在'), N], (_, n) => ({ t: 'there', np: { t: 'none', ...n } })),
);
/** 商店甲、使得（……）的商店甲 */
const eachOne = alt(suchThat, seq([noun, letter], (noun, letter) => ({ noun, letter, such: undefined as Cond | undefined })));
/** 别的句式放不下时：对于每个商店甲，…… / 有至少 2 个商店甲使得…… */
const such: P<Cond> = alt<Cond>(
  seq([kw('对于每个'), eachOne, kw(','), S_], (_, { noun, letter, such }, __, body) => ({ t: 'such', all: true, noun, letter, ...(such && { when: such }), body })),
  seq([alt(has, is), opt(kw('一个')), noun, letter, kw('使得'), S_], (f, _, noun, letter, __, body) => f<Cond>({ t: 'such', op: '>=', n: '1', noun, letter, body })),
  seq([alt(map(kw('没有任何'), () => led), map(kw('不存在任何'), () => <T,>(c: T) => c)), noun, letter, kw('使得'), S_], (f, noun, letter, _, body) => f<Cond>({ t: 'such', op: '<=', n: '0', noun, letter, body })),
  seq([alt(has, is), quantity, noun, letter, kw('使得'), S_], (f, q, noun, letter, _, body) => f<Cond>({ t: 'such', ...q, noun, letter, body })),
);
/** 括号里自成一组：该订单延误，且（该订单是损坏的，或……）。 */
const group: P<Cond> = seq([kw('('), only(S_, (c) => c.t === 'and' || c.t === 'or' || c.t === 'such'), kw(')')], (_, c) => c);
const S1: P<Cond> = rule('zh.S1', () => alt(clause, there, such, group, block));
/**
 * “甲、乙或丙”“甲，乙，或丙”是三样里有一样；“甲，乙或丙”呢？逗号隔开的甲，也可能是另外要成立的一条。
 * “甲，乙且丙”怎么看都是三样都要。
 */
const comma = (raw: boolean) => tok('，', (t) => (t.s === ',' && (t.raw === '、') === raw ? (',' as const) : undefined));
const tight1: typeof conj = alt((c, i) => conj(c, i).filter((h) => h.v !== ','), comma(true));
const loose1: typeof conj = alt((c, i) => (c.toks[i]?.s === ',' ? conj(c, i).filter((h) => h.v !== ',') : []), comma(false));
const S: P<Cond> = rule('zh.S', () => alt(chain(S1, tight1), only(chain(S1, loose1), (c) => 'xs' in c && c.xs.length > 2), only(chain(S1, conj), (c) => c.t === 'and' && c.xs.length > 2)));
const block: P<Cond> = rule('zh.BLOCK', () => {
  const list = bullets(S, [',', ';']);
  const head = (t: 'and' | 'or' | 'nor', ...ws: string[]) => seq([words(...ws), kw(':'), list], (_, __, xs): Cond => ({ t, xs, boxed: true }));
  return alt(
    head('and', ...['各项', '条件', '各条', '各项条件', ''].flatMap((w) => ['都', '均', '全部'].map((all) => `以下${w}${all}成立`))),
    head('or', ...['任一项', '任一条件', '任一条', '任意一项', '任何一项', '任意一条', '之一'].map((w) => `以下${w}成立`)),
    head('nor', ...['各项', '条件', '各条', ''].flatMap((w) => ['都', '均'].map((all) => `以下${w}${all}不成立`))),
  );
});

type Concl = RuleAst['then'][number];
const you: NP = { t: 'you' };
const action: P<Cond> = (c, i) => verb()(c, i).filter((h) => h.v.t === 'pred' && !h.v.neg && c.lex.preds.get(h.v.pred)!.action);
const DONT = words('不要', '不得', '不可', '禁止', '别');
const bareAction: P<Cond> = (c, i) => unnamed(c, i).filter((h) => h.v.t === 'pred' && c.lex.preds.get(h.v.pred)!.action);
const order: P<Concl> = alt(
  seq([opt(kw('请')), action], (_, x): Concl => ({ mode: 'do', c: fill(x, you), bare: 'zh' })),
  seq([DONT, alt(action, bareAction)], (_, x): Concl => ({ mode: 'do', c: fill(negate(x)!, you), bare: 'zh' })),
  seq([kw('你必须'), action], (_, x): Concl => ({ mode: 'do', c: fill(x, you) })),
  seq([words('你不得', '你不可'), alt(action, bareAction)], (_, x): Concl => ({ mode: 'do', c: fill(negate(x)!, you) })),
);
/** 必须提交一个订单：正好一个，还是至少一个？和“1 个订单”一样说不清。 */
const ones = (c: Cond): Cond => {
  if (c.t === 'and' || c.t === 'or') return { ...c, xs: c.xs.map(ones) };
  if (c.t === 'apply') return { ...c, body: ones(c.body) };
  return c.t === 'pred' && !c.neg ? { ...c, args: c.args.map((x, i) => (i ? oneOf(x) : x)) } : c;
};
const must: P<Concl> = map(alt<Concl>(
  bind(only(np2, subject), (s) => alt<Concl>(
    seq([all(s), MUST, vp], (a, __, c): Concl => ({ mode: 'must', c: attach(s, c, true, a) })),
    seq([all(s), MUST_NOT, unnamed], (a, __, c): Concl => ({ mode: 'must', not: true, c: attach(s, negate(c)!, true, a) })),
    // 必须提交 O1 且不得推荐小安
    seq([all(s), only(many(alt(seq([MUST, vp1], (_, c) => ({ c, not: false })), map(only(seq([MUST_NOT, vp1], (_, c) => ban(c)), Boolean), (c) => ({ c: c!, not: true }))), SO), (xs) => xs.length > 1)],
      (a, xs): Concl => ({ mode: 'must', ...(xs.every((x) => x.not) && { not: true }), c: attach(s, { t: 'and', xs: xs.map((x) => x.c) }, true, a) })),
    seq([all(s), MUST_NOT, only(vp1, (c) => negate(c) !== null)], (a, __, c): Concl => ({ mode: 'must', not: true, c: attach(s, negate(c)!, true, a) })),
    // 不得是损坏的或延误：两样都不许，还是不许都……？
    // 不得提交订单或推荐会员：禁止的话里不写“任何”，也是样样都不许
    seq([all(s), MUST_NOT, only(chain(alt(vp1, unnamed), conj), (c) => c.t === 'or' && c.xs.every((x) => !!negate(x)))], (a, __, c): Concl => ({ mode: 'must', not: true, c: attach(s, { t: 'and', xs: (c as { xs: Cond[] }).xs.map((x) => negate(x)!) }, true, a) })),
    seq([all(s), MUST_NOT, only(chain(vp1, conj), (c) => (c.t === 'and' || c.t === 'or') && c.xs.every((x) => !!negate(x)))], (a, __, c): Concl => ({ mode: 'must', not: true, c: attach(s, c.t === 'or' ? { t: 'and', xs: c.xs.map((x) => negate(x)!) } : neither(c), true, a) })),
    // 不得是会员或学生
    seq([all(s), MUST_NOT, kw('是'), several1], (a, __, ___, c): Concl => ({ mode: 'must', not: true, c: attach(s, c.t === 'or' ? { t: 'and', xs: c.xs.map((x) => negate(x)!) } : neither(c), true, a) })),
    // 每个订单都必须有至少 2 个员工批准该订单
    seq([all(s), MUST, having, vp1], (_, __, x, c): Concl => ({ mode: 'must', c: { t: 'apply', subj: every(s), body: attach(x, c, false) } })),
    // 不得（推荐小安且推荐小博）：不许两样都做
    ...(['any', 'each'].includes(root(s).t) ? [seq([all(s), MUST_NOT, OPEN, only(chain(vp1, conj), (c) => c.t === 'and' || c.t === 'or'), CLOSE], (_, __, ___, c): Concl => ({ mode: 'must', not: true, c: fill(c, reroot(s, { ...root(s), t: 'none' } as NP)) }))] : []),
  )),
  seq([every1, MUST, vp], (s, _, c): Concl => ({ mode: 'must', c: attach(s, c, true) })),
  // 小安提交的订单不得超过 5 个
  tallied(seq([MUST, tally], (_, c) => c), (n, a, c): Concl => ({ mode: 'must', c: howMany(n, a, c) })),
  tallied(seq([MUST_NOT, only(tally, (c) => !!negate(c))], (_, c) => c), (n, a, c): Concl => ({ mode: 'must', not: true, c: howMany(n, a, negate(c)!) })),
  seq([every1, MUST_NOT, only(vp1, (c) => negate(c) !== null)], (s, _, c): Concl => ({ mode: 'must', not: true, c: attach(s, negate(c)!, true) })),
  seq([every1, MUST_NOT, unnamed], (s, _, c): Concl => ({ mode: 'must', not: true, c: attach(s, negate(c)!, true) })),
  // 不得有任何延误的订单 / 不得有超过 2 个顾客
  seq([MUST_NOT, alt(has, is), only(np0, (x) => !!without(x))], (_, f, x): Concl => ({ mode: 'must', c: f<Cond>({ t: 'there', np: without(x)! }) })),
  // 不得有超过 5 个订单延误
  seq([MUST_NOT, alt(has, is), only(np0, (x) => x.t === 'count' && !!without(x)), vp1], (_, f, x, c): Concl => ({ mode: 'must', may: true, c: f<Cond>(fill(c, without(x)!)) })),
  // 不得有顾客提交 O1、必须有员工批准 O1
  seq([MUST_NOT, alt(has, is), opt(words('任何', '一个')), N, vp1], (_, f, __, n, c): Concl => ({ mode: 'must', not: true, may: true, c: f(fill(c, { t: 'none', ...n })) })),
  seq([MUST, alt(has, is), N, vp], (_, f, n, c): Concl => ({ mode: 'must', c: f(fill(c, { t: 'new', some: 'there', ...n })) })),
  // 必须有一个延误的订单：正好一个，还是至少一个？
  seq([MUST, alt(has, is), kw('一个'), N, opt(vp)], (_, f, __, n, c): Concl => { const np: NP = { t: 'count', op: '=', n: '1', bare: true, ...n }; return { mode: 'must', c: f<Cond>(c ? fill(c, np) : { t: 'there', np }) }; }),
  // 没有员工必须批准 O1：只是说没有这个要求
  seq([nobody, alt(MUST, MUST_NOT), vp], (s, _, c): Concl => ({ mode: 'must', idle: true, c: fill(c, s) })),
  seq([MUST, having, opt(vp)], (_, x, b) => ({ mode: 'must', c: led<Cond>(b ? attach(x, b, false) : { t: 'there', np: x }) })),
  seq([MUST, existing, opt(vp)], (_, x, b) => ({ mode: 'must', c: b ? attach(x, b, false) : { t: 'there', np: x } })),
  seq([kw('必须满足'), kw(':'), S_], (_, __, c) => ({ mode: 'must', c })),
), (x) => (x.not || x.may ? x : { ...x, c: ones(x.c) }));

/** 则对于每个顾客乙，…… */
const forEvery: P<Concl> = seq(
  [kw('对于每个'), eachOne, kw(','), alt((c: Ctx, i: number) => concl(c, i), (c: Ctx, i: number) => map(orClaim, ([x]) => x)(c, i))],
  (_, { noun, letter, such }, __, x) => ({ mode: x.mode, c: { t: 'such', all: true, noun, letter, ...(such && { when: such }), body: x.c } }),
);
const concl: P<Concl> = rule('zh.CONCL', () => alt(forEvery, map(alt(clause, there, only(such, (c) => c.t === 'such' && !c.all)), (c): Concl => ({ mode: 'is', c })), map(block, (c): Concl => ({ mode: 'is', c })), must, order));
const andSep = (() => {
  const and = words('且', '并且', '并', '同时');
  return alt(and, seq([kw(','), and], () => ''));
})();
/** “A 或 B”不能断言，但要读得懂，才说得出为什么不能。 */
const orClaim: P<Concl[]> = map(only(S, (c) => c.t === 'or' || c.t === 'mixed'), (c) => [{ mode: 'is', c }]);
const concls = alt(many(concl, andSep), orClaim);

type Lead = { all?: NP[]; after?: Cond[]; if?: Cond; unless?: Cond; early?: boolean };
const lead: P<Lead> = (() => {
  const each: P<NP> = alt(
    only(np0, (s) => s.t === 'each'),
    seq([kw('每'), opt(CL), N, letter], (_, __, n, l): NP => ({ t: 'new', letter: l, ...n })),
  );
  const all = seq([words('对于', '对'), many(each, words('和', '与', ',')), kw(',')], (_, xs) => xs);
  const done = map(only(action, (c) => c.t === 'pred' && !c.args.some((x) => root(x).t === 'none')), (c) => ({ ...fill(c, you), done: true }) as Cond);
  const after = seq([opt(kw('在')), kw('你'), many(done, words('并', '且')), words('之后', '以后', '后'), kw(',')], (_, __, xs) => xs);
  // “除非”也可以说在前面：如果甲，除非乙，则丙 / 除非乙，否则丙
  const ifs = seq([words('如果', '若', '假如', '当'), S, opt(seq([kw(','), kw('除非'), S], (_, __, c) => c)), words(', 则', ', 那么', ', 就', '则', '那么', '就', ',', ':')], (_, c, u) => ({ c, u }));
  const but = seq([kw('除非'), S, words(', 否则', '否则', ',')], (_, c) => c);
  // 对于每个员工，如果没有申请任何假期，则……：前面只说了一样东西，省掉的主语就是它
  const topic: P<Lead> = bind(only(all, (xs) => xs.length === 1), ([x]) => seq(
    [words('如果', '若', '假如', '当'), vp, opt(seq([SO, S], (_, c) => c)), words(', 则', ', 那么', ', 就', '则', '那么', '就', ',', ':')],
    (_, first, rest): Lead => {
      const { noun, letter } = x as Extract<NP, { t: 'new' }>;
      const c = fill(first, letter ? { t: 'ref', letter } : { t: 'ref', noun });
      return { all: [x], if: rest ? ({ t: 'and', xs: [c, ...(rest.t === 'and' ? rest.xs : [rest])] } as Cond) : c };
    },
  ));
  return alt(topic, map(only(seq([opt(all), opt(after), opt(ifs), opt(but)], (all, after, i, u) => ({ all, after, i, u })), (x) => !(x.i?.u && x.u)), ({ all, after, i, u }) => {
    const no = i?.u ?? u;
    return { ...(all && { all }), ...(after && { after }), ...(i && { if: i.c }), ...(no && { unless: no }), ...(u && !i && { early: true }) };
  }));
})();
const unless = seq([opt(kw(',')), kw('除非'), S], (_, __, c) => c);
/** 除非 O1 延误，且小丁是主管：后半句也可以是另一个结论。这棵树只用来说明它说不清。 */
const split: P<RuleAst> = seq([lead, concls, unless, kw(','), words('且', '并且', '同时'), concls], (l, a, u, _, __, b): RuleAst => ({ t: 'rule', ...(l.if && { if: l.if }), then: [...a, ...b], unless: u, split: true }));
const statement: P<RuleAst> = alt(split, map(only(seq([lead, concls, opt(unless)], (l, then, u) => ({ l, then, u })), (x) => !(x.l.unless && x.u)), ({ l: { early, ...l }, then, u }): RuleAst => {
  // 除非某订单是损坏的，否则该订单……
  const h = early ? unlessFirst(l.unless!, then) : undefined;
  return { t: 'rule', ...l, ...(h?.all.length && { all: [...(l.all ?? []), ...h.all] }), then, ...(u ? { unless: u, last: true } : h && { unless: h.unless }) };
}));

/** 谁的额度：有这个属性的是哪些人。 */
const whoseOwn: P<NP> = (c, i) => attrNoun(c, i).flatMap(({ v, i }) => {
  const { of } = c.lex.attrs.get(v)!;
  return c.lex.animate(of) ? [{ v: { t: 'attr', attr: v, of: { t: 'which', noun: { kind: of } } } as NP, i }] : [];
});
/** 有几个会员推荐的顾客：数的是顾客。不能拿定语里的会员去接“几个”，读成有几个会员推荐过顾客。 */
const buried = (c: Cond, w: 'which' | 'howmany'): boolean => c.t === 'there' && 'rel' in c.np && !!c.np.rel && contains(c.np.rel, w);
const WHY = words('为什么', '为何'), TOTAL = words('一共', '总共', '共'), HOWMANY = alt(seq([kw('多少'), opt(CL)], (x) => x), seq([kw('几'), CL], (x) => x));
/** 说了是哪些的：小安提交的订单、会员。 */
const told = (n: NounPhrase): boolean => !!n.rel || !!n.noun.prop;
/** 会员有哪些、小安提交的订单是哪些：哪些是这样的。 */
const suchAre = ({ noun, rel }: NounPhrase): AskAst => {
  const which: NP = { t: 'which', noun: { kind: noun.kind } };
  return { t: 'ask', form: 'which', c: rel ? fill(rel, { t: 'which', noun }) : { t: 'pred', pred: noun.prop!, args: [which] } };
};
const contains = (c: Cond, t: 'which' | 'howmany'): boolean => JSON.stringify(c).includes(`"t":"${t}"`);
const question: P<AskAst> = (() => {
  const full = rule('zh.QCLAUSE', () => chain(alt(clauseOf(() => true), there, only(such, (c) => c.t === 'such' && !c.all)), conj));
  const whether = (c: Cond): AskAst => ({ t: 'ask', form: 'whether', c, ...(negative(c, true) && { not: true }) });
  const equal: P<Cond> = map(only(np2, definite), (b): Cond => ({ t: 'cmp', op: '=', a: gap, b }));
  /** 谁提交 O1？/ O1 是谁提交的？ */
  // 谁都提交 O1？问的是不是人人都提交，不是哪些人
  const whoDoes: P<Cond> = seq([kw('谁'), vp], (_, x) => x);
  const doneBy: P<Cond> = seq([np1, kw('是谁'), gapped, kw('的')], (x, _, g): Cond => (g.t === 'pred' ? { ...g, args: g.args.map((a) => (a.t === 'gap2' ? x : a)) } : g));
  /** 小安是否提交 O1 / 小安是不是会员 / 有没有延误的订单 */
  // 哪些订单是不是损坏的：问的是哪些，还是是不是？只能问一样
  const direct = only(alt<AskAst>(
    // 是否每个订单都延误？
    seq([alt(WHETHER, kw('是不是')), full], (_, c) => whether(c)),
    bind(np2, (s) => seq([WHETHER, all(s), vp], (_, a, b) => whether(attach(s, b, a)))),
    seq([those, WHETHER, ALL, vp], (s, _, __, b) => whether(attach(s, b, true))),
    seq([np2, kw('是不是'), alt(vp, quality, several1, equal, someKind, seq([by, kw('的')], (c) => c))], (s, _, b) => whether(attach(s, b, false))),
    seq([np2, kw('有没有'), verb()], (s, _, b) => whether(attach(s, b, false))),
    // 有没有订单没有延误？问的是有没有，里面的“没有”不碍事
    seq([kw('有没有'), N, opt(vp)], (_, n, b): AskAst => ({ t: 'ask', form: 'whether', c: b ? fill(b, { t: 'new', some: 'there', ...some2(n) }) : { t: 'there', np: { t: 'new', ...some2(n) } } })),
    // 有没有订单的总额超过 100 新元？
    seq([kw('有没有'), N, kw('的'), many(attrNoun, kw('的')), vp], (_, n, __, as, b): AskAst => ({ t: 'ask', form: 'whether', c: fill(b, as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), { t: 'new', some: 'there', ...n })) })),
  ), (x) => !!x.c && !contains(x.c, 'which') && !contains(x.c, 'howmany'));
  const wide = (w: string, ask: 'which' | 'howmany'): P<AskAst> =>
    seq([kw(w), noun, letter, kw('使得'), S_], (_, noun, letter, __, body) => ({ t: 'ask', form: ask, c: { t: 'such', ask, noun, letter, body } }));
  return alt<AskAst>(
    seq([kw('是否满足'), kw(':'), S_], (_, __, c) => ({ t: 'ask', form: 'whether', c })),
    seq([kw('为什么满足'), kw(':'), S_], (_, __, c) => ({ t: 'ask', form: 'why', c })),
    wide('哪些', 'which'),
    wide('多少个', 'howmany'),
    direct,
    // 谁的额度超过 5 新元？
    bind(seq([kw('谁的'), whoseOwn], (_, x) => x), (s) => map(vp, (b): AskAst => ({ t: 'ask', form: 'which', c: fill(b, s) }))),
    (c, i) => whoAsks(c, whoDoes(c, i)),
    (c, i) => whoAsks(c, doneBy(c, i)),
    // 小安提交的订单有哪些？
    seq([only(N, told), words('有哪些', '是哪些', '有哪几个', '是哪几个')], suchAre),
    // 有哪些会员推荐的顾客？列的是顾客
    seq([words('有哪些', '有哪几个'), only(N, told)], (_, n) => suchAre(n)),
    // 推荐小安的顾客是谁？
    (c, i) => seq([only(N, (n) => told(n) && c.lex.animate(n.noun.kind)), kw('是谁')], suchAre)(c, i),
    // 小安提交的订单一共有多少个？一共有几个订单？
    seq([N, opt(TOTAL), kw('有'), HOWMANY], (n): AskAst => ({ t: 'ask', form: 'value', np: { t: 'agg', op: 'number', ...n } })),
    seq([opt(TOTAL), kw('有'), HOWMANY, N], (_, __, ___, n): AskAst => ({ t: 'ask', form: 'value', np: { t: 'agg', op: 'number', ...n } })),
    seq([only(full, (c) => !contains(c, 'which') && !contains(c, 'howmany')), kw('吗')], (c) => whether(c)),
    seq([WHY, full], (_, c) => ({ t: 'ask', form: 'why', c })),
    // O1 为什么延误？
    bind(np2, (s) => seq([WHY, all(s), vp], (_, a, b): AskAst => ({ t: 'ask', form: 'why', c: attach(s, b, a) }))),
    seq([opt(kw('有')), only(full, (c) => contains(c, 'howmany') && !buried(c, 'howmany'))], (_, c) => ({ t: 'ask', form: 'howmany', c })),
    seq([opt(kw('有')), only(full, (c) => contains(c, 'which') && !buried(c, 'which'))], (_, c) => ({ t: 'ask', form: 'which', c })),
    seq([only(np, definite), alt(seq([kw('是'), words('多少', '什么', '谁')], () => ''), kw('多少'))], (x) => ({ t: 'ask', form: 'value', np: x })),
  );
})();

const answer: P<AnswerAst> = alt<AnswerAst>(
  map(words('是', '是的', '对'), () => ({ t: 'answer', a: { t: 'yes' } })),
  map(words('否', '不', '不是'), () => ({ t: 'answer', a: { t: 'no' } })),
  map(words('没有', '无'), () => ({ t: 'answer', a: { t: 'none' } })),
  map(literal, (v) => ({ t: 'answer', a: { t: 'lit', v } })),
  map(many((c, i) => c.lex.nameWords(c.toks, i), words(',', '和')), (ids) => ({ t: 'answer', a: { t: 'names', ids } })),
);

/** 老周是不是请假的机长：是在问。当成说话来读，就成了“老周是（不是请假的）机长”。“凡是不是会员的”不是在问。 */
const whetherAt = (t: Tok[]): number => t.findIndex((x, i) => x.s === '是' && t[i - 1]?.s !== '凡' && t[i + 1]?.s === '不' && t[i + 2]?.s === '是');

export function parse(c: Ctx, end: '.' | '?', afterAsk: boolean): Ast[] {
  if (whetherAt(c.toks) >= 0 && (end !== '?' || c.toks.at(-1)?.s === '吗')) return [];
  if (end === '?') return (c.yours = true), whole(question, c);
  return [...(afterAsk ? whole(answer, c) : []), ...whole(statement, c)];
}

// ── 定义句 ─────────────────────────────────────────────────────────────

/** 句法骨架用的词，不能是新词的开头或整个新词。 */
const RESERVED = ['如果', '每个', '任何', '该', '某', '没有', '必须', '不得', '除非', '哪些', '多少', '以下'];

/** linked：在“=”后面，说的是刚定义过的那个词，所以名字已经认得也没关系。 */
function define(t: Tok[], lex: Lexicon, linked = false): Draft | null {
  const is = (i: number, s: string) => match(t, i, pieces(s)) >= 0;
  const find = (s: string, from = 0) => t.findIndex((_, i) => i >= from && is(i, s));
  const fresh = (a: number, b: number): string => {
    if (b <= a) throw new Fault('cannot-read', { want: ['‹新词›'] }, a);
    for (let i = a; i < b; i++) if (t[i].k === 'punct' || t[i].k === 'bullet') throw new Fault('bad-word', { word: t[i].raw }, i);
    const w = join(t.slice(a, b));
    if (RESERVED.some((r) => is(a, r))) throw new Fault('bad-word', { word: w }, a);
    return w;
  };
  const kindTo = (i: number, end: number): Id => {
    const h = lex.nouns('zh', 'sg', t, i).find((x) => x.i === end);
    if (!h) throw new Fault('undefined', { word: join(t.slice(i, end)) || '？' }, i);
    if (h.v.prop) throw new Fault('prop-as-kind', { word: join(t.slice(i, end)) }, i);
    return h.v.kind;
  };
  const kindAt = (i: number) => lex.nouns('zh', 'sg', t, i).filter((h) => !h.v.prop).sort((x, y) => y.i - x.i)[0];
  const unitTo = (i: number, end: number): Id => {
    const h = lex.unitWords('zh', t, i).find((x) => x.i === end);
    if (!h) throw new Fault('undefined', { word: join(t.slice(i, end)) }, i);
    return h.v;
  };
  const split = (from: number, to: number, seps: string[]): string[] => {
    const out: string[] = [];
    let a = from;
    // 销售、研发和测试、行政：前后都有顿号的，中间的“和”是那一项自己的
    const last = t.findLastIndex((x, i) => i < to && x.s === ',' && x.k !== 'text');
    const joins = (x: Tok) => x.k !== 'text' && x.s !== ',' && seps.includes(x.s);
    const tail = t.findIndex((x, i) => i > last && i < to && joins(x));
    if (tail > last + 1 && t.some((x, i) => i >= from && i < last && joins(x))) throw new Fault('odd-word', { word: t[tail].raw }, tail);
    for (let i = from; i <= to; i++) {
      if (i < to && !(seps.includes(t[i].s) && t[i].k !== 'text' && (t[i].s === ',' || i > last))) continue;
      if (i > a) out.push(fresh(a, i));
      a = i + 1;
    }
    return out;
  };
  /**
   * 句首到第 end 个记号之前，隔开的几个名字。隔着“和、与、及”，拆出来的只有一个字，或者连着读是个词（和平、和堂），
   * 就不一定是隔开：glue 记着这个字。甲、乙这样的一个字也是名字。
   */
  const several = (end: number): { name: string; glue?: string }[] => {
    const lone = (w: string) => /^\p{Script=Han}$/u.test(w) && !STEMS.includes(w);
    const out: { name: string; and?: string; word?: boolean }[] = [];
    let from = 0;
    for (let i = 0; i <= end; i++) {
      const and = i === end || t[i].k !== 'han' ? undefined : is(i, '以及') ? '以及' : ['和', '与', '及'].includes(t[i].s) ? t[i].s : undefined;
      const next = i + (and?.length ?? 1);
      // 埃及、埃及和法国：两边都得有字，才是隔开
      const parts = !!and && i > from && next < end && t[next].s !== ',' && !['和', '与', '及'].includes(t[next].s);
      if (i < end && !parts && !(t[i].s === ',' && t[i].k !== 'text')) continue;
      if (i > from) out.push({ name: fresh(from, i), ...(parts && { and, word: and === '和' && /[平谐解睦气田胃风服煦蔼约亲善顺美畅堂记泰兴丰源盛成康胜光欣悦乐]/.test(t[next].s) }) });
      from = next;
      i = parts ? next - 1 : i;
    }
    return out.map(({ name, and, word }, k) => ({ name, ...(and && (word || lone(name) || lone(out[k + 1].name)) && { glue: and }) }));
  };
  const stem = (x?: Tok) => (x ? (x.k === 'han' && STEMS.includes(x.s) ? 'ABCDEFGHIJ'[STEMS.indexOf(x.s)] : x.k === 'word' && /^[A-Z]$/.test(x.raw) ? x.raw : undefined) : undefined);

  if (whetherAt(t) >= 0) return null;
  const kindOf = find('是一种');
  if (kindOf > 0) {
    const form = { sg: fresh(0, kindOf) };
    if (is(kindOf + 3, '单位') && kindOf + 5 === t.length && !kindAt(kindOf + 3)) return { d: 'unit', form };
    // 延误的订单是一种订单：本来就说得出，再定义一遍，同一个说法就有两种意思了
    if (!linked && !t.slice(0, kindOf).some((x) => x.k === 'text') && N(new Ctx(t.slice(0, kindOf), lex), 0).some((h) => h.i === kindOf && h.v.rel)) throw new Fault('sayable', { word: form.sg }, 0);
    return { d: 'kind', form, parent: kindTo(kindOf + 3, t.length) };
  }
  const oneOf = find('是以下之一');
  if (oneOf > 0) return { d: 'enum', form: { sg: fresh(0, oneOf) }, values: split(oneOf + 5 + (t[oneOf + 5]?.s === ':' ? 1 : 0), t.length, [',', '和', '或']) };
  if (t[0].k === 'num' && t[0].s === '1') {
    const isAt = find('是');
    if (isAt > 1 && t[isAt + 1]?.k === 'num') return { d: 'unit', form: { sg: fresh(1, isAt) }, n: exact(t[isAt + 1].s), base: unitTo(isAt + 2, t.length) };
  }

  if (is(0, '你可以')) {
    if (is(3, '查询')) {
      const h = seq([noun, kw('的'), attrNoun], (n, _, attr) => ({ attr, n }))(new Ctx(t, lex), 5).find((x) => x.i === t.length && lex.isa(x.v.n.kind, lex.attrs.get(x.v.attr)!.of));
      if (h) return { d: 'look', id: h.v.attr };
    }
    // 你可以判断某书是否破损：判断的是哪一种东西，前面写不写“某”都行
    if (is(3, '判断')) {
      const from = 5 + (['某个', '一个', '某'].map((w) => (is(5, w) ? pieces(w).length : 0)).find(Boolean) ?? 0);
      const at = find('是否', from);
      if (at > from) {
        const k = lex.nouns('zh', 'sg', t, from).find((h) => h.i === at);
        if (!k) throw new Fault('undefined', { word: join(t.slice(from, at)), kind: true }, from);
        const rest = join(t.slice(at + 2));
        const p = [...lex.preds.values()].find((p) => {
          const v = lex.verb(p, 'zh');
          const s = v.parts.map((x) => ('lit' in x ? x.lit : lex.noun(lex.kinds.get((p.places[x.slot] as { kind: Id }).kind)!, 'zh').sg)).join('');
          return p.places[0].k === 'obj' && lex.isa(k.v.kind, p.places[0].kind) && (s === rest || s === `是${rest}的` || s === `是${rest}`);
        });
        if (!p) throw new Fault('undefined', { word: rest, prop: k.v.kind }, at + 2);
        return { d: 'judge', id: p.id };
      }
    }
    return verbDraft(3, YOU, true);
  }

  const canAt = find('可以');
  // 机长不可以执飞 F1：禁止用“不得”
  if (canAt > 0 && t[canAt - 1].s === '不') return null;
  if (canAt > 0) {
    // “如果某顾客可以……”不是定义，留给后面去说“可以”的问题
    if (['如果', '若', '每', '任何', '该', '某', '对于', '在你', '不是', '没有', '所有', '只有'].some((w) => is(0, w))) return null;
    // 值班的员工可以进入某房间：说的是许可，不是在定义一个叫“值班的员工”的词
    if (!t.slice(0, canAt).some((x) => x.k === 'text') && N(new Ctx(t.slice(0, canAt), lex), 0).some((h) => h.i === canAt && !!h.v.rel)) throw new Fault('trap', { word: '可以', trap: TRAPS.zh.find((x) => x.words.includes('可以'))! }, canAt);
    const mark = kindAt(0)?.i === canAt - 1 ? stem(t[canAt - 1]) : undefined;
    const kind = kindTo(0, canAt - (mark ? 1 : 0));
    if (is(canAt + 2, '有')) return attrDraft(canAt + 3, kind, false);
    return verbDraft(canAt + 2, { k: 'obj', kind }, false, mark);
  }
  // 小丽是关员：两边都没有定义过，多半是在给小丽起名字，缺的是“关员”这种东西
  const isAt = t.findIndex((x) => x.s === '是' && x.k === 'han');
  const strange = (from: number, to: number) => to > from && t.slice(from, to).every((x, k) => (x.k === 'han' || x.k === 'word') && !['的', '不', '都', '也', '每', '某', '该', '任'].includes(x.s) && !lex.nouns('zh', 'sg', t, from + k).length && !lex.nameWords(t, from + k).length);
  if (!linked && isAt > 0 && t.length - isAt > 2 && t.length - isAt < 8 && t.slice(0, isAt).every((x) => x.k !== 'text') && strange(isAt + 1, t.length) && t.slice(0, isAt).every((x, k) => x.s === ',' || strange(k, k + 1)) && !literal(new Ctx(t, lex), isAt + 1).some((h) => h.i === t.length)) throw new Fault('undefined', { word: join(t.slice(isAt + 1)), kind: true }, isAt + 1);
  const subject = kindAt(0);
  if (subject && is(subject.i, '有')) return attrDraft(subject.i + 1, subject.v.kind, true);

  // 小安是顾客；O1、O2 是订单；退款期是 30 天
  const ctx = new Ctx(t, lex);
  for (let i = 1; i < t.length - 1; i++) {
    if (!is(i, '是') || t.slice(0, i).some((x) => x.k === 'han' && x.s === '的')) continue;
    // 小安不得是黄金顾客：说的是要求，不是给“小安不得”起名字。成都是城市：“都”是名字里的字
    const lead = (w: string) => i - pieces(w).length;
    if (t.slice(0, i).some((_, k) => is(k, '必须') || is(k, '不得'))) continue;
    // 任何白马都不是马：“不是”前面说的是哪些，也不是在起名字
    if (['都', '也', '就', '仍', '还', '均', '不可', '一定', '不', '都不', '也不', '并不', '均不'].some((w) => lead(w) > 0 && is(lead(w), w) && (np(new Ctx(t.slice(0, lead(w)), lex), 0).some((h) => h.i === lead(w)) || (w.endsWith('不') && kindAt(0)?.i === lead(w))))) continue;
    if (!linked && !t.slice(0, i).some((x) => x.k === 'text') && np(new Ctx(t.slice(0, i), lex), 0).some((h) => h.i === i)) continue;
    const named = lex.nouns('zh', 'sg', t, i + 1).some((h) => h.i === t.length && !h.v.prop) ? several(i) : [];
    // 张和平是人：是一个名字，还是两个？
    if (named.some((x) => x.glue)) {
      const whole = named.reduce<string[][]>((out, x, k) => (named[k - 1]?.glue ? [...out.slice(0, -1), [...out.at(-1)!, named[k - 1].glue!, x.name]] : [...out, [x.name]]), []);
      const first = whole.find((x) => x.length > 1)!;
      throw new Fault('name-and', { word: first.join(''), names: first.filter((_, k) => k % 2 === 0), one: whole.map((x) => (x.length > 1 ? `「${x.join('')}」` : x[0])).join('、'), many: named.map((x) => x.name).join('、'), kind: kindTo(i + 1, t.length) }, 0);
    }
    const v = named.length ? undefined : literal(ctx, i + 1).find((h) => h.i === t.length);
    if (!named.length && !v) continue;
    return v ? { d: 'const', form: fresh(0, i), v: v.v } : { d: 'name', names: named.map((x) => x.name), kind: kindTo(i + 1, t.length) };
  }
  return null;

  function attrDraft(i: number, of: Id, total: boolean): Draft {
    // 包裹有一个寄件人：属性本来就只有一个值，“一个”不是名字的一部分；有两个收件人，就不是属性了
    const many = /^(?:([两二三四五六七八九十几多]|\d+|若干)[个名位条张份]?|多[个名位条张份])(?=.)/.exec(join(t.slice(i)));
    if (many && t[i].k !== 'text' && /[个名位条张份]$/.test(many[0])) throw new Fault('many-values', { word: many[0] }, i);
    if (t[i].k !== 'text' && t[i].s === '一' && ['个', '名', '位'].includes(t[i + 1]?.s)) i += 2;
    let end = t.findIndex((x, k) => k >= i && x.s === ',');
    if (end < 0) end = t.length;
    const word = join(t.slice(i, end));
    if (!word) throw new Fault('cannot-read', { want: ['‹属性›'] }, i);
    const form = { sg: word };
    if (end === t.length) {
      const h = lex.nouns('zh', 'sg', t, i).find((x) => x.i === end && !x.v.prop);
      if (!h) throw new Fault('attr-type', { word }, i);
      return { d: 'attr', form, of, type: lex.typeOf(h.v.kind), total };
    }
    if (is(end + 1, '以') && t.at(-1)!.s === '计') {
      if (is(end + 2, '百分比') && end + 6 === t.length) return { d: 'attr', form, of, type: { k: 'num', dim: null }, total, pct: true };
      const unit = unitTo(end + 2, t.length - 1);
      return { d: 'attr', form, of, type: { k: 'num', dim: lex.units.get(unit)!.dim }, total, unit };
    }
    if (is(end + 1, '是')) return { d: 'attr', form, of, type: lex.typeOf(kindTo(end + 2, t.length)), total };
    throw new Fault('cannot-read', { want: ['，以……计', '，是……'] }, end);
  }

  /** 已知的名词是空位，其余的字是动词的一部分；用「」括起来的一定是动词的一部分。 */
  function verbDraft(i: number, subject: Type, action: boolean, subjLetter?: string): Draft {
    const parts: Part[] = [];
    const places: { type: Type; letter?: string }[] = [{ type: subject, ...(subjLetter && { letter: subjLetter }) }];
    let lit: Tok[] = [];
    const flush = () => {
      // 顾客可以必须……：把要求写进动词里了
      const must = lit.findIndex((x, k) => ['必', '不'].includes(x.s) && ['须', '得'].includes(lit[k + 1]?.s) && x.k !== 'text');
      if (must >= 0) throw new Fault('bad-word', { word: join(lit.slice(must, must + 2)) }, t.indexOf(lit[must]));
      if (lit.length) parts.push({ lit: join(lit) });
      lit = [];
    };
    const start = i;
    while (i < t.length) {
      const x = t[i];
      const lead = ['另一个', '某个', '一个', '某'].find((w) => is(i, w));
      const from = lead ? i + pieces(lead).length : i;
      const h = kindAt(from);
      if (h && (lead || i > start)) {
        const mark = stem(t[h.i]);
        // “把药发给病人”里的“药”，前面有“把”，一定是个位置
        if (h.i - from === 1 && !lead && !mark && t[from].k === 'han' && !['把', '将', '给', '向', '从', '由', '对', '到', '往', '跟'].includes(t[i - 1]?.s)) throw new Fault('place-or-word', { word: x.raw }, i);
        // “贷款可以是不良贷款”：贷款不会再牵上另一笔贷款，“不良贷款”就是一个词
        if (!lead && !mark && h.i === t.length && lit[0]?.s === '是' && lit.length > 1 && subject.k === 'obj' && lex.isa(subject.kind, h.v.kind)) {
          lit.push(...t.slice(i, h.i));
          i = h.i;
          continue;
        }
        // “订单可以是加急服务”：是“加急〔服务〕”，还是“加急服务”这个词？
        if (!lead && !mark && h.i === t.length && !parts.length && lit.length > 1 && lit[0].s === '是') throw new Fault('place-or-word', { word: join(t.slice(from, h.i)) }, i);
        flush();
        parts.push({ slot: places.length });
        places.push({ type: lex.typeOf(h.v.kind), ...(mark && { letter: mark }) });
        i = h.i + (mark ? 1 : 0);
        continue;
      }
      if (x.k === 'num' || x.k === 'date') throw new Fault('value-in-definition', { word: x.raw }, i);
      // 顾客可以推荐小安：说的是能推荐顾客，不是另立一个词叫“推荐小安”。一个字的名字不算（家：搬家）
      const who = x.k === 'text' ? undefined : lex.nameWords(t, i).find((h) => h.i - i > 1 || !/\p{Script=Han}/u.test(x.raw));
      if (who) throw new Fault('value-in-definition', { word: join(t.slice(i, who.i)) }, i);
      if (x.k === 'punct' || x.k === 'bullet') throw new Fault('bad-word', { word: x.raw }, i);
      lit.push(x);
      i++;
    }
    flush();
    if (!parts.length) throw new Fault('cannot-read', { want: ['‹动词›'] }, start);
    const first = parts[0];
    if (parts.length > 1 && 'lit' in first && first.lit === '是' && 'slot' in parts[1]) {
      if (parts.length === 2) throw new Fault('kind-as-prop', { word: join(t.slice(start + 1)) }, start + 1);
    }
    const only = parts.length === 1 && 'lit' in first && /^是.*[^的]$/.test(first.lit) ? first.lit.slice(1) : undefined;
    return { d: 'pred', form: { parts, ...(only && { noun: { sg: only } }) }, places, action };
  }
}

// ── 呈现 ───────────────────────────────────────────────────────────────

const OPS: Record<Op, string> = { '=': '是', '!=': '不是', '<': '低于', '<=': '不超过', '>': '超过', '>=': '不低于' };
const DATES: Record<Op, string> = { '=': '是', '!=': '不是', '<': '早于', '<=': '不晚于', '>': '晚于', '>=': '不早于' };
const COUNT: Record<Op, string> = { '=': '恰好', '!=': '', '<': '少于', '<=': '至多', '>': '超过', '>=': '至少' };
/** 说的是状态而不是发生过的事，否定用“不”；其余用“没有”。读的时候两种都认。 */
const STATIVE = /^(喜欢|爱|信任|属于|包含|包括|需要|知道|认识|允许|支持|依赖|相信|同意|想|能|会|可|愿|免|在|住|归|适用|符合|满足|影响)/;

/** 汉字和拉丁字母、数字（负数连着负号）之间留一个空格。 */
export const pangu = (s: string) =>
  s.replace(/(\p{Script=Han})(-?[A-Za-z0-9])/gu, '$1 $2').replace(/([A-Za-z0-9%])(\p{Script=Han})/gu, '$1 $2');

export class SayZh {
  readonly lex: Lexicon;
  constructor(lex: Lexicon) { this.lex = lex; }

  noun(n: Noun): string { return n.prop ? this.lex.verb(this.lex.preds.get(n.prop)!, 'zh').noun!.sg : this.lex.noun(this.lex.kinds.get(n.kind)!, 'zh').sg; }
  attr(id: Id): string { return this.lex.noun(this.lex.attrs.get(id)!, 'zh').sg; }
  letter(l: string): string { return STEMS['ABCDEFGHIJ'.indexOf(l)] ?? l; }

  lit(v: Lit): string {
    if (v.t === 'text') return `“${v.s}”`;
    if (v.t === 'date') return v.d;
    const n = Rat.of(v.n);
    if (v.pct) return `${n.mul(Rat.of(100)).show()}%`;
    const per = v.per ? `每${this.lex.noun(this.lex.units.get(v.per)!, 'zh').sg} ` : '';
    return v.unit ? `${per}${n.show()} ${this.lex.noun(this.lex.units.get(v.unit)!, 'zh').sg}` : n.show();
  }

  /** 名词带定语。 */
  full(n: { noun: Noun; rel?: Cond }): string { return (n.rel ? this.rel(n.rel) : '') + this.noun(n.noun); }
  /** 说清是哪些。定语里自带主语的说在前面：“小安提交的每个损坏的订单”。 */
  private which(det: string | ((rel: boolean) => string), n: { noun: Noun; rel?: Cond }): string {
    const xs = n.rel?.t === 'and' ? n.rel.xs : n.rel ? [n.rel] : [];
    const inner = (c: Cond): boolean => (c.t === 'and' || c.t === 'or' ? c.xs.some(inner) : this.inner(c));
    const join = (cs: Cond[]): Cond | undefined => (cs.length > 1 ? { t: 'and', xs: cs } : cs[0]);
    const [front, back] = [join(xs.filter(inner)), join(xs.filter((c) => !inner(c)))];
    return `${front ? this.rel(front) : ''}${typeof det === 'string' ? det : det(!!back)}${this.full({ noun: n.noun, ...(back && { rel: back }) })}`;
  }

  /** “有”后面先说几个：“有至少 1 个小安提交的订单”。 */
  private some(x: NP): string { return x.t === 'count' && COUNT[x.op] ? `${COUNT[x.op]} ${x.n} 个${this.full(x)}` : this.np(x); }

  np(x: NP): string {
    switch (x.t) {
      case 'name': return this.lex.word(this.lex.names.get(x.id)!, 'zh');
      case 'const': return this.lex.word(this.lex.consts.get(x.id)!, 'zh');
      case 'you': return '你';
      case 'lit': return this.lit(x.v);
      case 'new': return x.letter ? `${this.full(x)}${this.letter(x.letter)}` : x.some === 'there' ? `${this.has(x)}${this.full(x)}` : this.which((rel) => (rel ? '某个' : '某'), x);
      case 'ref': return x.letter ? this.letter(x.letter) : `该${this.noun(x.noun!)}`;
      case 'role': return `该${this.attr(x.attr)}`;
      case 'each': return this.which('每个', x);
      case 'none':
      case 'any': return this.which('任何', x);
      case 'notall': return `不是每个${this.full(x)}`;
      case 'which': return this.which('哪些', x);
      case 'howmany': return this.which('多少个', x);
      case 'count': {
        if (x.bare) return `${x.n} 个${this.full(x)}`;
        if (!COUNT[x.op]) throw new Unsayable();
        return this.which(`${COUNT[x.op]} ${x.n} 个`, x);
      }
      case 'attr': return `${this.np(x.of)}的${this.attr(x.attr)}`;
      case 'list': {
        if (x.none) throw new Unsayable();
        return x.xs.map((y) => this.np(y)).reduce((a, b) => glue(glue(a, x.op === 'and' ? '和' : '或'), b));
      }
      case 'calc': {
        // 先加后减、几成写在最前，不用括号也只有一种算法
        const bare = (y: NP, i: number) => !i && ((x.op === '-' && y.t === 'calc' && y.op === '+') || ((x.op === '+' || x.op === '-') && y.t === 'part'));
        return x.xs.map((y, i) => ((y.t === 'calc' || y.t === 'part') && !bare(y, i) ? `(${this.np(y)})` : this.np(y))).join(` ${x.op === '*' ? '×' : x.op} `);
      }
      case 'part': return `${this.np(x.of)}的 ${Rat.of(x.n).mul(Rat.of(100)).show()}%`;
      case 'agg': {
        // 数个数的时候，“顾客提交的”可能是一位一位地数，得说“至少 1 个顾客提交的”
        const was = this.exact;
        this.exact = true;
        const n = x.such ? `使得（${this.inline(x.such)}）的${this.noun(x.noun)}${this.letter(x.letter!)}` : this.full(x);
        this.exact = was;
        if (x.op === 'number') return `${n}的数量`;
        if (x.op === 'sum') return `${n}的${this.attr(x.attr!)}之和`;
        return `${n}的${x.op === 'max' ? '最大' : '最小'}${this.attr(x.attr!)}`;
      }
      default: throw new Unsayable();
    }
  }

  /** 定语，以“的”收尾。 */
  rel(raw: Cond): string {
    const c = posFirst(raw);
    if (c.t === 'and') {
      if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
      // 有一项是“小安提交的”这种，每一项各带各的“的”
      if (c.xs.some((x) => this.inner(x))) return c.xs.map((x) => this.rel(x)).join('且');
      return de(c.xs.map((x) => this.modifier(x)).join('且'));
    }
    if (c.t === 'or') {
      if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
      // 是小安或是小博的顾客：“是小安的”听着像“属于小安的”
      if (c.xs.every((x) => x.t === 'cmp' && !this.inner(x))) return de(c.xs.map((x) => this.modifier(x)).join('或'));
      return c.xs.map((x) => de(this.modifier(x))).join('或');
    }
    return de(this.modifier(c));
  }
  /** 从句有自己的主语吗（“小安提交的”）。 */
  private inner(c: Cond): boolean {
    let s = c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : undefined;
    while (s?.t === 'attr') s = s.of;
    return s?.t !== 'gap';
  }
  private modifier(c: Cond): string {
    const subj = c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : undefined;
    if (!subj) throw new Unsayable();
    if (subj.t === 'gap') {
      const text = this.vp(c);
      return c.t === 'pred' && !c.neg && /^是.+的$/.test(text) && c.args.length === 1 ? text.slice(1) : text;
    }
    const path: string[] = [];
    let at: NP = subj;
    while (at.t === 'attr') {
      path.unshift(this.attr(at.attr));
      at = at.of;
    }
    if (at.t === 'gap') return `${path.join('的')}${this.vp(c)}`;
    // “你没有为退款的订单”：空出来的位置夹在动词中间，读着就断了；“把”字句里的可以拿掉“把”
    if (c.t === 'pred' && !this.lex.verb(this.lex.preds.get(c.pred)!, 'zh').parts.slice(0, -1).every((p, i, ps) => 'lit' in p || c.args[p.slot].t !== 'gap' || (i === 1 && isBa(ps[0])))) throw new Unsayable();
    // 任何员工都没有批准的
    if (root(subj).t === 'none') {
      const no = negate(under(c));
      if (!no || c.t !== 'pred' || c.neg) throw new Unsayable();
      return `${this.np(subj)}都${this.vp(no)}`;
    }
    // “至少 1 个顾客提交的”就是“顾客提交的”
    const r = root(subj);
    const any = !this.exact && ((r.t === 'count' && r.op === '>=' && r.n === '1' && !('neg' in c && c.neg)) || (r.t === 'new' && r.some === 'bare' && !this.called.has(r.noun.kind)));
    const bare = (x: NP): string => (x.t === 'attr' ? `${bare(x.of)}的${this.attr(x.attr)}` : this.full(x as { noun: Noun; rel?: Cond }));
    // 说数目的时候，“至少 1 个顾客提交的订单的数量”听着是有一位顾客，他的订单有这么多；合在一起数的，说“被……提交的”
    const who = any ? bare(subj) : `${this.exact && r.t === 'count' ? '被' : ''}${this.np(subj)}`;
    if (c.t === 'pred' && c.args.filter((a) => a.t === 'gap').length === 1) return glue(who, `${root(subj).t === 'each' || (subj.t === 'list' && subj.op === 'and') ? '都' : ''}${this.vp(c)}`);
    throw new Unsayable();
  }

  private pattern(parts: Part[], args: NP[]): string {
    const empty = (p?: Part) => !!p && 'slot' in p && (args[p.slot].t === 'gap' || args[p.slot].t === 'gap2');
    return parts.map((p, i) => ('slot' in p ? (empty(p) ? '' : this.np(args[p.slot])) : isBa(p) && empty(parts[i + 1]) ? '' : p.lit)).reduce((a, b) => glue(a, b), '');
  }

  vp(c: Cond): string {
    switch (c.t) {
      case 'pred': {
        const v = this.lex.verb(this.lex.preds.get(c.pred)!, 'zh');
        if (!sameScope(c, v.parts)) throw new Unsayable();
        const none = c.args.findIndex((a, i) => i > 0 && a.t === 'none');
        if (none < 0) return (c.neg ? this.no(v) : '') + this.pattern(v.parts, c.args);
        if (c.neg) throw new Unsayable();
        const order = c.order ?? c.args.map((_, i) => i);
        if (order.slice(1, order.indexOf(none)).some((i) => scoped(c.args[i]))) throw new Unsayable();
        return this.no(v) + this.pattern(v.parts, denied(c, 1));
      }
      case 'cmp': {
        const words = this.isDate(c.a) || this.isDate(c.b) ? DATES : OPS;
        if (!unturned(c)) return glue(words[c.op], this.np(c.b));
        // 没有超过、没有低于；“没有不低于”不是人话，换别的说法
        if (c.op !== '<=' && c.op !== '>=') throw new Unsayable();
        return glue(`没有${words[NEGATED[c.op]]}`, this.np(c.b));
      }
      case 'isa': return `${c.neg ? '不是' : '是'}${this.noun({ kind: c.kind })}`;
      case 'has': return `${c.neg ? '没有' : '有'}${this.attr(c.attr)}`;
      case 'and':
      case 'or': {
        if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
        return (posFirst(c) as typeof c).xs.map((x) => this.vp(x)).join(c.t === 'and' ? '且' : '或');
      }
      default: throw new Unsayable();
    }
  }
  private no(v: VerbForm): string {
    const first = v.parts[0];
    return 'lit' in first && (first.lit.startsWith('是') || STATIVE.test(first.lit)) ? '不' : '没有';
  }

  isDate(x: NP): boolean {
    if (x.t === 'lit') return x.v.t === 'date';
    if (x.t === 'const') return this.lex.consts.get(x.id)!.type.k === 'date';
    if (x.t === 'attr') return this.lex.attrs.get(x.attr)!.type.k === 'date';
    return x.t === 'calc' && x.op !== '-' && x.xs.some((y) => this.isDate(y));
  }

  subject(c: Cond): NP {
    switch (c.t) {
      case 'pred': return c.args[0];
      case 'cmp':
      case 'isa': return c.a;
      case 'has': return c.of;
      case 'apply': return c.subj;
      default: throw new Unsayable();
    }
  }

  /** 前面已经说到了谁，“有、没有”就有两说，改说“存在、不存在”。 */
  private far = new Set<unknown>();
  private has(x: unknown): string { return this.far.has(x) ? '存在' : '有'; }
  private hasNo(x: unknown): string { return this.far.has(x) ? '不存在' : '没有'; }
  /** 说的是世上有没有。 */
  world(c: Cond, must = false): string {
    this.far = new Set<unknown>([owner(c)]);
    return pangu(must ? this.concl({ mode: 'must', c }) : this.clause(c));
  }
  private survey(ast: RuleAst | AskAst): void {
    this.far = new Set<unknown>([...adrift(ast, (id) => this.lex.solid(id)).keys()].map(owner));
  }

  clause(c: Cond, indent = '', list = false): string {
    if (c.t === 'there') return c.np.t === 'none' ? `${this.hasNo(c)}任何${this.full(c.np)}` : c.np.t === 'new' && !c.np.letter ? `${this.has(c)}一个${this.full(c.np)}` : `${this.has(c)}${this.some(c.np)}`;
    if (c.t === 'such') return this.suchThat(c, this.cond(c.body, indent, list));
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'mixed') throw new Unsayable();
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    const q = root(s).t;
    if (q === 'none') {
      const low = under(body);
      const no = negate(low);
      if (!no || ('neg' in body && body.neg)) throw new Unsayable();
      // “任何顾客都没有提交 O1 或 O2”有两说，“没有顾客提交 O1 或 O2”只有一说
      const deep = (low.t === 'pred' ? low.args.slice(1) : low.t === 'cmp' ? [low.b] : []).some((x) => ['list', 'count', 'each', 'new'].includes(root(x).t));
      return deep ? `${this.np(s).replace(/^任何/, this.hasNo(root(s)))}${this.vp(low)}` : `${this.np(s)}都${this.vp(no)}`;
    }
    // “每个订单都不是……”说成“任何订单都不是……”
    if (q === 'each' && nay(body)) return `${this.np(anyone(s))}都${this.vp(body)}`;
    return glue(this.np(s), `${q === 'each' || q === 'notall' ? '都' : ''}${this.vp(body)}`);
  }

  private suchThat(c: Cond & { t: 'such' }, body: string): string {
    const who = `${this.noun(c.noun)}${this.letter(c.letter)}`;
    if (c.all) return `对于每个${this.given(c)}${who}，${body}`;
    const one = c.op === '>=' && c.n === '1';
    const none = c.op === '<=' && c.n === '0';
    return `${none ? `${this.hasNo(c)}任何` : `${this.has(c)}${one ? '一个' : `${COUNT[c.op!]} ${c.n} 个`}`}${who}使得${body}`;
  }

  cond(c: Cond, indent = '', list = false): string {
    if (c.t !== 'and' && c.t !== 'or' && c.t !== 'nor') return this.clause(c, indent, list);
    const flat = (x: Cond) => x.t !== 'such' && x.t !== 'and' && x.t !== 'or' && x.t !== 'nor' && !(x.t === 'apply' && (x.body.t === 'and' || x.body.t === 'or') && x.body.t !== c.t);
    if (c.t !== 'nor' && !(list ||= 'list' in c && !!c.list) && c.xs.every(flat)) return c.xs.map((x) => this.clause(x)).join(c.t === 'and' ? '，且' : '，或');
    const head = c.t === 'and' ? '以下各项都成立' : c.t === 'or' ? '以下任一项成立' : '以下各项都不成立';
    return `${head}：\n${c.xs.map((x) => `${indent}- ${this.cond(x, `${indent}  `, list)}`).join('\n')}\n${indent}`.trimEnd();
  }

  /** 写在一行里：嵌套的“且/或”用括号。 */
  inline(c: Cond): string {
    if (c.t === 'and' || c.t === 'or') return c.xs.map((x) => (x.t === 'and' || x.t === 'or' || x.t === 'such' ? `（${this.inline(x)}）` : this.inline(x))).join(c.t === 'and' ? '，且' : '，或');
    if (c.t === 'nor') throw new Unsayable();
    return c.t === 'such' ? this.suchThat(c, c.body.t === 'and' || c.body.t === 'or' ? `（${this.inline(c.body)}）` : this.inline(c.body)) : this.clause(c);
  }

  private given(c: Cond & { t: 'such' }): string { return c.when ? `使得（${this.inline(c.when)}）的` : ''; }

  /** yours：前面有别的主语，要写明是“你”。 */
  concl({ mode, c }: Concl, yours = false): string {
    if (c.t === 'such' && c.all && c.body.t !== 'such') return `对于每个${this.given(c)}${this.noun(c.noun)}${this.letter(c.letter)}，${this.concl({ mode, c: c.body })}`;
    if (mode === 'is') return c.t === 'or' || c.t === 'and' ? this.cond(c) : this.clause(c);
    if (mode === 'do') {
      if (c.t !== 'pred') throw new Unsayable();
      const v = this.lex.verb(this.lex.preds.get(c.pred)!, 'zh');
      const none = c.args.some((a) => a.t === 'none');
      if (c.neg && none) throw new Unsayable();
      const no = c.neg || none;
      return `${yours ? (no ? '你不得' : '你必须') : no ? '不要' : ''}${this.pattern(v.parts, denied(c, 1))}`;
    }
    if (c.t === 'there') return c.np.t === 'none' ? `不得${this.has(c)}任何${this.full(c.np)}` : c.np.t === 'count' ? (c.np.op === '<=' && c.np.n !== '0' ? `不得${this.has(c)}${this.some({ ...c.np, op: '>' })}` : `必须${this.has(c)}${this.some(c.np)}`) : c.np.t === 'new' && !c.np.letter ? `必须${this.has(c)}至少 1 个${this.full(c.np)}` : `必须满足：${this.clause(c)}`;
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'such') return `必须满足：${this.cond(c)}`;
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    const q = root(s).t;
    const all = q === 'each' || q === 'none' ? '都' : '';
    if (q === 'none') return `${this.np(s)}都不得${body.t === 'and' || body.t === 'or' ? `（${this.vp(body)}）` : this.vp(under(body))}`;
    // 小安不得推荐任何会员
    const barred = (x: Cond): x is Extract<Cond, { t: 'pred' }> => x.t === 'pred' && !x.neg && x.args.some((a, i) => i > 0 && a.t === 'none');
    const bar = (x: Extract<Cond, { t: 'pred' }>) => `不得${this.pattern(this.lex.verb(this.lex.preds.get(x.pred)!, 'zh').parts, denied(x, 1))}`;
    // 必须提交至多 2 个订单，听着像是非提交不可；说成不得提交超过 2 个
    const over = (x: NP): NP => (x.t === 'count' && x.op === '<=' && x.n !== '0' ? { ...x, op: '>' } : x);
    const capped = (x: Cond): x is Extract<Cond, { t: 'pred' }> => x.t === 'pred' && !x.neg && x.args.some((a, i) => i > 0 && over(a) !== a) && !x.args.some((a, i) => i > 0 && ['each', 'none', 'notall'].includes(root(a).t));
    const cap = (x: Extract<Cond, { t: 'pred' }>) => `不得${this.pattern(this.lex.verb(this.lex.preds.get(x.pred)!, 'zh').parts, denied({ ...x, args: x.args.map(over) }, 1))}`;
    // 必须提交 O1 且不得推荐小安：“不”只管自己那一项
    const duty = (x: Cond) => (isNeg(x) || unturned(x) ? `不得${this.vp(negate(x)!)}` : barred(x) ? bar(x) : capped(x) ? cap(x) : `必须${this.vp(x)}`);
    if (body.t === 'and' && body.xs.some((x) => isNeg(x) || unturned(x) || barred(x) || capped(x))) return glue(this.np(body.xs.every((x) => nay(x) || barred(x)) ? anyone(s) : s), `${all}${body.xs.map(duty).join('且')}`);
    const neg = ('neg' in body && body.neg) || unturned(body);
    if (barred(body)) return glue(this.np(anyone(s)), `${all}${bar(body)}`);
    if (capped(body)) return glue(this.np(s), `${all}${cap(body)}`);
    return glue(this.np(neg ? anyone(s) : s), `${all}${neg ? '不得' : '必须'}${this.vp(neg ? negate(body)! : body)}`);
  }

  rule(r: RuleAst): string {
    this.survey({ t: 'rule', ...(r.all && { all: r.all }), ...(r.if && { if: r.if }), then: r.then, ...(r.unless && { unless: r.unless }) });
    const lead: string[] = [];
    if (r.all) lead.push(`对于${r.all.map((x) => (x.t === 'new' ? `每个${this.np(x)}` : this.np(x))).join('和')}，`);
    if (r.after) lead.push(`在你${r.after.map((c) => this.vp(c)).join('并')}之后，`);
    if (r.if) {
      const c = this.cond(r.if);
      lead.push(`如果${c}${c.includes('\n') ? '\n则' : '，则'}`);
    }
    // 列表之后接着说，要另起一行
    const then = r.then.map((x, i) => this.concl(x, overheard(r.then[i - 1], 'zh', this.lex))).reduce((a, b) => `${a}${a.includes('\n') ? '\n' : '，'}且${b}`);
    // “除非甲，且乙”里的乙，听着也可以是另一个结论；去掉逗号就跟着“除非”了
    const u = r.unless && this.cond(r.unless);
    const but = r.unless?.t === 'and' && !u!.includes('\n') ? r.unless.xs.map((x) => this.clause(x)).reduce(glueAnd) : u;
    return `${lead.join('')}${then}${but ? `${then.includes('\n') ? '\n' : '，'}除非${but}` : ''}`;
  }

  ask(a: AskAst): string {
    return this.asked(a.c && ['pred', 'cmp', 'has', 'isa', 'apply'].includes(a.c.t) ? { ...a, c: this.soft(a.c, true) } : a);
  }
  /**
   * 问句里的 a customer：“某顾客”听起来是心里有数的那一位。主语说“有顾客”，宾语说“任何订单”，
   * 定语里的主语什么也不加（会员提交的哪些订单）。
   */
  private soft(c: Cond, top: boolean): Cond {
    const np = (x: NP, subject: boolean): NP => {
      if (x.t === 'attr' || x.t === 'part') return { ...x, of: np(x.of, subject) };
      if (x.t === 'calc') return { ...x, xs: x.xs.map((y) => np(y, subject)) };
      const y = 'rel' in x && x.rel ? { ...x, rel: this.soft(x.rel, false) } : x;
      return y.t === 'new' && !y.letter && !y.some ? ({ ...y, ...(!subject ? { t: 'any' } : { some: top ? 'there' : 'bare' }) } as NP) : y;
    };
    switch (c.t) {
      case 'pred': return { ...c, args: c.args.map((x, i) => np(x, i === 0)) };
      case 'cmp': return { ...c, a: np(c.a, true), b: np(c.b, false) };
      case 'isa': return { ...c, a: np(c.a, true) };
      case 'has': return { ...c, of: np(c.of, true) };
      case 'apply': return { ...c, subj: np(c.subj, true), body: this.soft(c.body, top) };
      case 'and':
      case 'or': return { ...c, xs: c.xs.map((x) => this.soft(x, top)) };
      default: return c;
    }
  }
  private asked(a: AskAst): string {
    this.survey(a);
    if (a.form === 'value') return `${this.np(a.np!)}是${this.isNumber(a.np!) ? '多少' : this.person(a.np!) ? '谁' : '什么'}`;
    const c = a.c!;
    if (c.t === 'such' && c.ask) return `${c.ask === 'which' ? '哪些' : '多少个'}${this.noun(c.noun)}${this.letter(c.letter)}使得${this.cond(c.body)}`;
    if (c.t === 'such' || c.t === 'nor' || a.wide) return `${a.form === 'why' ? '为什么' : '是否'}满足：${this.cond(c)}`;
    const text = c.t === 'and' || c.t === 'or' ? c.xs.map((x) => this.clause(x)).join(c.t === 'and' ? '，且' : '，或') : this.clause(c);
    return a.form === 'whether' ? `${text}吗` : a.form === 'why' ? `为什么${text}` : text;
  }
  private person(x: NP): boolean {
    const type = x.t === 'attr' ? this.lex.attrs.get(x.attr)!.type : undefined;
    return type?.k === 'obj' && this.lex.animate(type.kind);
  }
  private isNumber(x: NP): boolean {
    if (x.t === 'attr') return this.lex.attrs.get(x.attr)!.type.k === 'num';
    if (x.t === 'const') return this.lex.consts.get(x.id)!.type.k === 'num';
    return x.t !== 'name' && x.t !== 'ref' && !this.isDate(x);
  }

  answer({ a }: AnswerAst): string {
    if (a.t === 'names') return a.ids.map((id) => this.np({ t: 'name', id })).join('、');
    return a.t === 'lit' ? this.lit(a.v) : { yes: '是', no: '不是', none: '没有' }[a.t];
  }

  def(d: DefAst): string {
    const L = this.lex;
    const kindWord = (id: Id) => this.noun({ kind: id });
    /** 不像一个词的，括起来才读得回去。 */
    const own = (w: string, x: { at: number }, as: 'kind' | 'unit' | 'attr') => (plain({ d: as, form: { sg: w } } as Draft, 'zh', L, x.at) ? w : `「${w}」`);
    switch (d.d) {
      case 'kind': return `${own(kindWord(d.id), L.kinds.get(d.id)!, 'kind')}是一种${kindWord(L.kinds.get(d.id)!.parent ?? THING)}`;
      case 'enum': return `${kindWord(d.id)}是以下之一：${L.kinds.get(d.id)!.values!.map((id) => this.np({ t: 'name', id })).map((n) => (/[和或、]/.test(n) ? `「${n}」` : n)).join('、')}`;
      case 'unit': {
        const u = L.units.get(d.id)!;
        const w = L.noun(u, 'zh').sg;
        return u.dim === u.id ? `${own(w, u, 'unit')}是一种单位` : `1 ${w}是 ${this.lit({ t: 'num', n: u.factor, unit: u.dim })}`;
      }
      case 'const': {
        const c = L.consts.get(d.id)!;
        const w = L.word(c, 'zh');
        return `${oddName([w], 'zh', L) ? `「${w}」` : w}是${/^[\d“]/.test(this.lit(c.v)) ? ' ' : ''}${this.lit(c.v)}`.replace(/ “/, '“');
      }
      // 名字里自己带着“和”的，括起来
      case 'name': return `${d.ids.map((id) => this.np({ t: 'name', id })).map((n) => (/[和与及、]/.test(n) || oddName([n], 'zh', L) ? `「${n}」` : n)).join('、')}是${kindWord(L.names.get(d.ids[0])!.kind)}`;
      case 'attr': {
        const a = L.attrs.get(d.id)!;
        const f = this.attr(d.id);
        const head = `${kindWord(a.of)}${a.total ? '有' : '可以有'}${own(f, a, 'attr')}`;
        if (a.pct) return `${head}，以百分比计`;
        if (a.unit) return `${head}，以${L.noun(L.units.get(a.unit)!, 'zh').sg}计`;
        const type = kindWord(a.type.k === 'obj' ? a.type.kind : `k:${a.type.k === 'num' ? 'number' : a.type.k}`);
        return type === f ? head : `${head}，是${type}`;
      }
      case 'pred': {
        const p = L.preds.get(d.id)!;
        const parts = L.verb(p, 'zh').parts;
        const same = p.places.some((t, i) => i > 0 && p.places.some((u, j) => j !== i && JSON.stringify(t) === JSON.stringify(u)));
        const odd = (lit: string, i: number) => [...L.kinds.values()].some((k) => lit.includes(L.noun(k, 'zh').sg)) || oddVerb(lit, 'zh', L, { first: !i, next: i + 1 < parts.length, many: parts.length > 1 });
        const said = parts.map((x, i) => ('lit' in x && odd(x.lit, i) ? `「${x.lit}」` : undefined));
        const whole = said.some(Boolean) || plain({ d: 'pred', form: L.verb(p, 'zh'), places: p.places.map((type) => ({ type })), action: p.action }, 'zh', L, p.at);
        const text = parts.map((x, i) => {
          if ('lit' in x) return said[i] ?? (!i && !whole ? boxed(x.lit, 'zh') : x.lit);
          const w = this.place(p, x.slot);
          // “是 parent of 某 person”：不写“某”，看着像“parent of person”是一个词
          const lead = w.length === 1 || (parts.length === 2 && 'lit' in parts[0] && /^是./.test(parts[0].lit) && !p.letters?.[x.slot]);
          return lead ? `${same ? '另一个' : '某'}${w}` : w;
        }).reduce((a, b) => glue(a, b), '');
        return `${p.action ? '你' : this.place(p, 0)}可以${text}`;
      }
      case 'look': return `你可以查询${kindWord(L.attrs.get(d.id)!.of)}的${this.attr(d.id)}`;
      case 'judge': {
        const p = L.preds.get(d.id)!;
        const text = this.pattern(L.verb(p, 'zh').parts, p.places.map((t) => ({ t: 'ref', noun: { kind: t.k === 'obj' ? t.kind : `k:${t.k}` } }))).replaceAll('该', '');
        return `你可以判断${this.place(p, 0)}是否${text.replace(/^是(.+)的$/, '$1').replace(/^是/, '')}`;
      }
    }
  }
  private place(p: Pred, i: number): string {
    const t = p.places[i];
    const n = this.noun({ kind: t.k === 'obj' ? t.kind : `k:${t.k === 'num' ? 'number' : t.k}` });
    return p.letters?.[i] ? `${n}${this.letter(p.letters[i]!)}` : n;
  }

  private exact = false;
  /** 后面还要用“该顾客”指回来的，前面就得说“某顾客”。 */
  private called = new Set<Id>();
  say(ast: Ast): string {
    this.called = new Set([...JSON.stringify(ast).matchAll(/"t":"ref","noun":\{"kind":"([^"]+)"/g)].map((m) => m[1]));
    const s = ast.t === 'rule' ? this.rule(ast) : ast.t === 'ask' ? this.ask(ast) : ast.t === 'answer' ? this.answer(ast) : this.def(ast);
    return pangu(s) + (ast.t === 'ask' ? '？' : '。');
  }
}

/**
 * “没有把任何订单寄到任何地址”：在“一个都没有”管辖之下的“至少一个”也说“任何”。
 * from：从第几个位置起已经在否定的管辖之下；主语就是“一个都没有”时不用写。
 */
function denied(c: Extract<Cond, { t: 'pred' }>, from?: number): NP[] {
  const order = c.order ?? c.args.map((_, i) => i);
  const none = from === undefined ? 0 : order.findIndex((i) => c.args[i].t === 'none');
  return c.args.map((a, i) => (none >= 0 && order.indexOf(i) > none ? anyOf(a) : a));
}
/** “没有提交 O1 且是会员”里“没有”管到哪里有两说；把否定的放到后面，“是会员且没有提交 O1”就没有了。 */
const posFirst = (c: Cond): Cond => (c.t === 'and' || c.t === 'or' ? { ...c, xs: [...c.xs.filter((x) => !isNeg(x)), ...c.xs.filter(isNeg)] } : c);
const glueAnd = (a: string, b: string) => `${a}且${b}`;
/** “有”字记在哪里：有主语的记在主语上。 */
const owner = (c: Cond): unknown => (c.t === 'there' || c.t === 'such' ? c : subjectOf(c));
/** 谓语是否定的。 */
const nay = (c: Cond): boolean => isNeg(c) || (c.t === 'pred' && c.args.some((a, i) => i > 0 && a.t === 'none'));
/** 否定的话里，“每个订单都……”说成“任何订单都……”。 */
const anyone = (s: NP): NP => { const r = root(s); return r.t === 'each' ? reroot(s, { ...r, t: 'any' }) : s; };
/** 主语是“任何……”时，谓语整个在否定的管辖之下。 */
const under = (c: Cond): Cond => (c.t === 'pred' ? { ...c, args: denied(c) } : c.t === 'cmp' ? { ...c, b: anyOf(c.b) } : c);
const de = (s: string) => (s.endsWith('的') ? s : `${s}的`);
/** 两段都是拉丁字母时中间要有空格。 */
const glue = (a: string, b: string) => (a && b && /[A-Za-z0-9%]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? `${a} ${b}` : a + b);

export const zh = {
  lang: 'zh' as const,
  parse,
  define,
  say: (ast: Ast, lex: Lexicon) => new SayZh(lex).say(reletter(ast, 'zh', lex)),
  /** 提示下一个词时，值得提示的文法用词，按常用的先后；同义的只提示一个。 */
  common: ['如果', '每', '任何', '哪些', '多少个', '为什么', '对于每个', '在', '不要', '某', '该', '的', '都', '且', '或', ', 则', ', 且', ', 或', '除非', '没有', '不', '是', '不是', '有', '不超过', '超过', '不低于', '低于', '早于', '晚于', '不早于', '不晚于', '至少', '至多', '恰好', '必须', '不得', '必须有', '的数量', '之和', '的最大', '的最小', '吗', '之后', '以下各项都成立', '以下任一项成立', '以下各项都不成立', '使得', '%', '+', '-', '×', '/'],
  phrase: (c: Cond, lex: Lexicon) => pangu(new SayZh(lex).clause(reletter(c, 'zh', lex))),
};

/** 中文表层：文法（文字 → AST）、定义句、呈现（AST → 文字）。 */
import { anyOf, bullets, chain, definite, every, fill, isNeg, mention, names, negate, openGap, reroot, root, sameScope, scoped, spread } from './build.ts';
import { Unsayable } from './en.ts';
import { Fault } from './fault.ts';
import { alt, bind, Ctx, kw, many, map, match, only, opt, rule, seq, tok, whole, words, type Hit, type P } from './grammar.ts';
import { THING, YOU, type Draft, type Lexicon, type Part, type Pred, type VerbForm } from './lexicon.ts';
import { Rat } from './rational.ts';
import { join, pieces, type Tok } from './text.ts';
import type { AnswerAst, AskAst, Ast, Cond, DefAst, Id, Lit, Mode, Noun, NP, Op, RuleAst, Type } from './types.ts';

const STEMS = '甲乙丙丁戊己庚辛壬癸';
/** “是损坏的”“是会员”：谓词本身带系词。 */
const isBe = (f: VerbForm) => 'lit' in f.parts[0] && f.parts[0].lit.startsWith('是');

// ── 文法 ───────────────────────────────────────────────────────────────

interface NounPhrase {
  noun: Noun;
  rel?: Cond;
}
const CL = words('个', '位', '名', '张', '件', '份', '条', '本', '台', '只', '家', '笔', '次', '项');
const conj: P<'and' | 'or' | ','> = (() => {
  const and = words('且', '并且', '而且', '并');
  const or = words('或', '或者');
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
const number = tok('‹数字›', (t) => (t.k === 'num' ? t.s : undefined));
const exact = (s: string) => Rat.of(s).toString();

const unit: P<Id> = (c, i) => {
  const hits = c.lex.unitWords('zh', c.toks, i);
  return hits.length ? hits : c.miss(i, '‹单位›');
};
export const literal: P<Lit> = alt<Lit>(
  bind(number, (n) => alt<Lit>(
    (_c, i) => [{ v: { t: 'num', n: exact(n) }, i }],
    map(kw('%'), () => ({ t: 'num', n: Rat.of(n).div(Rat.of(100)).toString(), pct: true })),
    (c, i) => {
      const hits = c.lex.unitWords('zh', c.toks, i);
      return hits.length ? hits.map((h) => ({ v: { t: 'num', n: exact(n), unit: h.v }, i: h.i })) : c.miss(i, '‹单位›');
    },
  )),
  // 每天 2 新元
  seq([kw('每'), unit, number, unit], (_, per, n, u) => ({ t: 'num', n: exact(n), unit: u, per })),
  tok('“……”', (t) => (t.k === 'text' ? { t: 'text', s: t.s } : undefined)),
  tok('‹日期›', (t) => (t.k === 'date' ? { t: 'date', d: t.s } : undefined)),
);

const quantity: P<{ op: Op; n: string }> = seq(
  [
    alt(
      map(words('至少', '不少于'), (): Op => '>='),
      map(words('至多', '最多', '不超过', '不多于'), (): Op => '<='),
      map(words('恰好', '正好'), (): Op => '='),
      map(words('超过', '多于'), (): Op => '>'),
      map(words('少于', '不到'), (): Op => '<'),
    ),
    number,
    CL,
  ],
  (op, n) => ({ op, n: exact(n) }),
);

/** 名词，前面可以叠几个定语：“小安提交的损坏的订单”。 */
const N: P<NounPhrase> = rule('zh.N', () => {
  const next: P<string> = (_c, i) => [{ v: '', i }];
  const all = (rs: Cond[]): Cond => (rs.length > 1 ? { t: 'and', xs: rs.flatMap((r) => (r.t === 'and' && !r.spread ? r.xs : [r])) } : rs[0]);
  return seq([opt(many(rel, alt(kw('、'), next))), opt(many(compound, next)), noun], (rs, cs, n): NounPhrase => (rs || cs ? { noun: n, rel: all([...(rs ?? []), ...(cs ?? [])]) } : { noun: n }));
});

/** 使得（……）的订单甲 */
const suchThat: P<{ such: Cond | undefined; noun: Noun; letter: string }> = seq([kw('使得'), kw('('), S_, kw(')'), kw('的'), noun, letter], (_, __, such, ___, ____, n, l) => ({ such, noun: n, letter: l }));
const agg: P<NP> = rule('zh.AGG', () => alt<NP>(
  seq([suchThat, kw('的数量')], (n) => ({ t: 'agg', op: 'number', ...n })),
  seq([suchThat, kw('的'), attrNoun, kw('之和')], (n, _, attr) => ({ t: 'agg', op: 'sum', attr, ...n })),
  seq([suchThat, words('的最大', '的最高'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'max', attr, ...n })),
  seq([suchThat, words('的最小', '的最低'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'min', attr, ...n })),
  seq([N, kw('的数量')], (n) => ({ t: 'agg', op: 'number', ...n })),
  seq([N, kw('的'), attrNoun, kw('之和')], (n, _, attr) => ({ t: 'agg', op: 'sum', attr, ...n })),
  seq([N, words('的最大', '的最高'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'max', attr, ...n })),
  seq([N, words('的最小', '的最低'), attrNoun], (n, _, attr) => ({ t: 'agg', op: 'min', attr, ...n })),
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
  seq([kw('某'), opt(CL), N], (_, __, n) => ({ t: 'new', ...n })),
  seq([kw('一个'), N], (_, n) => ({ t: 'new', ...n })),
  seq([N, letter], (n, l) => ({ t: 'new', letter: l, ...n })),
  seq([kw('每'), opt(CL), N], (_, __, n) => ({ t: 'each', ...n })),
  seq([words('不是每个', '并非每个'), N], (_, n) => ({ t: 'notall', ...n })),
  seq([words('没有任何', '没有'), N], (_, n) => ({ t: 'none', ...n })),
  seq([kw('任何'), N], (_, n) => ({ t: 'any', ...n })),
  seq([words('哪些', '哪个'), N], (_, n) => ({ t: 'which', ...n })),
  seq([kw('多少'), CL, N], (_, __, n) => ({ t: 'howmany', ...n })),
  seq([quantity, N], (q, n) => ({ t: 'count', ...q, ...n })),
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
    for (const h of step(c, j)) out.push({ v: { t: 'attr', attr: h.v, of: v }, i: h.i });
  }
  return out;
});
const part: P<NP> = alt<NP>(
  seq([np1, kw('的'), number, kw('%')], (of, _, n) => ({ t: 'part', n: Rat.of(n).div(Rat.of(100)).toString(), of })),
  seq([np1, kw('的一半')], (of) => ({ t: 'part', n: '1/2', of })),
  seq([np1, kw('的'), number, kw('倍')], (of, _, n) => ({ t: 'calc', op: '*', xs: [{ t: 'lit', v: { t: 'num', n: exact(n) } }, of] })),
);
const SIGNS = { '+': words('+', '加'), '-': words('-', '减'), '*': words('*', '乘以'), '/': words('/', '除以') };
const calc: P<NP> = rule('zh.CALC', () => (c, i) => {
  const operand: P<NP> = alt<NP>(np1, seq([kw('('), alt(calc, part), kw(')')], (_, x) => x));
  return (['+', '-', '*', '/'] as const).flatMap((op) =>
    only(many(operand, SIGNS[op]), (xs) => xs.length > 1 && (op !== '/' || xs.length === 2))(c, i).map((h) => ({ v: { t: 'calc', op, xs: h.v } as NP, i: h.i })));
});
const np: P<NP> = rule('zh.NP', () => alt<NP>(np1, calc, part));
/** 小安、小博和小林 / 草稿或已付款 */
const several: P<NP> = rule('zh.SEVERAL', () => {
  const one = alt<NP>(
    (c, i) => c.lex.nameWords(c.toks, i).map((h) => ({ v: { t: 'name', id: h.v }, i: h.i })),
    (c, i) => c.lex.constWords('zh', c.toks, i).map((h) => ({ v: { t: 'const', id: h.v }, i: h.i })),
    map(only(literal, (v) => v.t !== 'num'), (v) => ({ t: 'lit', v })),
  );
  const sep = alt(map(words('和', '与', '及', '以及'), () => 'and' as const), map(words('或', '或者'), () => 'or' as const), map(kw(','), () => ',' as const));
  return names(one, sep, 'and');
});
const np2: P<NP> = alt(np, several);
/** “小安或小博是会员”说不清是哪一位，做主语的并列只收“和”。 */
const subject = (s: NP) => s.t !== 'you' && !(s.t === 'list' && s.op === 'or');

function pattern(parts: Part[], skip?: number): P<NP[]> {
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
          for (const h of p.slot === skip ? [{ v: { t: 'gap2' } as NP, i: s.i }] : np2(c, s.i)) {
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

const NOT = words('没有', '不', '未', '并未', '并不', '没');
const verb = (skip?: 'one'): P<Cond> => (c, i) =>
  [...c.lex.preds.values()].flatMap((p) => {
    const v = c.lex.verb(p, 'zh');
    const slots = skip ? p.places.map((_, k) => k).slice(1) : [undefined];
    const order = mention(v.parts);
    return slots.flatMap((k) => alt(
      map(pattern(v.parts, k), (args): Cond => ({ t: 'pred', pred: p.id, args, ...order })),
      seq([isBe(v) ? kw('不') : NOT, pattern(v.parts, k)], (_, args): Cond => ({ t: 'pred', pred: p.id, args, ...order, neg: true })),
    )(c, i));
  });

const COMPARE: [string, Op][] = [
  ['超过', '>'], ['大于', '>'], ['多于', '>'], ['高于', '>'], ['晚于', '>'],
  ['不超过', '<='], ['至多为', '<='], ['至多是', '<='], ['至多', '<='], ['最多', '<='], ['不大于', '<='], ['不多于', '<='], ['不高于', '<='], ['小于等于', '<='], ['不晚于', '<='],
  ['低于', '<'], ['小于', '<'], ['少于', '<'], ['早于', '<'], ['不到', '<'],
  ['不低于', '>='], ['至少为', '>='], ['至少是', '>='], ['至少', '>='], ['不少于', '>='], ['不小于', '>='], ['大于等于', '>='], ['不早于', '>='],
];
const gap: NP = { t: 'gap' };

const copula: P<Cond> = alt<Cond>(
  // “不超过任何订单的总额”：否定里的“任何”，就是每一个
  ...COMPARE.map(([w, op]) => seq([kw(w), np], (_, b): Cond => ({ t: 'cmp', op, a: gap, b: w.startsWith('不') && w !== '不到' ? every(b) : b }))),
  seq([words('是', '等于', '为'), only(np2, definite)], (_, b) => ({ t: 'cmp', op: '=', a: gap, b })),
  seq([words('不是', '不等于', '不为'), only(np2, definite)], (_, b) => ({ t: 'cmp', op: '!=', a: gap, b })),
  seq([kw('是'), only(noun, (n) => !n.prop)], (_, n) => ({ t: 'isa', a: gap, kind: n.kind })),
  seq([kw('不是'), only(noun, (n) => !n.prop)], (_, n) => ({ t: 'isa', a: gap, kind: n.kind, neg: true })),
  seq([kw('有'), attrNoun], (_, attr) => ({ t: 'has', attr, of: gap })),
  seq([kw('没有'), attrNoun], (_, attr) => ({ t: 'has', attr, of: gap, neg: true })),
);

const vp1: P<Cond> = rule('zh.VP1', () => alt(verb(), copula));
const vp: P<Cond> = rule('zh.VP', () => map(chain(vp1, conj), spread));
const gapped: P<Cond> = rule('zh.GAP', () => verb('one'));

/** “损坏的订单”：性质放在名词前面时不说“是”。 */
const adjective: P<Cond> = (c, i) =>
  [...c.lex.preds.values()].flatMap((p) => {
    const v = c.lex.verb(p, 'zh');
    const first = v.parts[0];
    if (v.parts.length !== 1 || !('lit' in first) || !/^是.+的$/.test(first.lit)) return [];
    const j = match(c.toks, i, pieces(first.lit.slice(1)));
    return j < 0 ? c.miss(i, first.lit.slice(1)) : [{ v: { t: 'pred', pred: p.id, args: [gap] } as Cond, i: j }];
  });

/** “损坏订单”“会员顾客”“延误订单”：两个词直接连起来，不说“的”。 */
const compound: P<Cond> = (c, i) =>
  [...c.lex.preds.values()].flatMap((p) => {
    const v = c.lex.verb(p, 'zh');
    const first = v.parts[0];
    if (v.parts.length !== 1 || !('lit' in first)) return [];
    const j = match(c.toks, i, pieces(first.lit.replace(/^是(.+?)的?$/, '$1')));
    return j < 0 ? [] : [{ v: { t: 'pred', pred: p.id, args: [gap] } as Cond, i: j }];
  });

/** 定语：以“的”收尾。“是损坏的”自带的“的”就当收尾，不再重复。 */
const rel: P<Cond> = rule('zh.REL', () => {
  const chainOf: P<(np: NP) => NP> = map(many(attrNoun, kw('的')), (as) => (x: NP) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), x));
  const one = alt<Cond>(
    vp1,
    adjective,
    bind(np1, (s) => seq([opt(kw('都')), gapped], (all, c): Cond => (c.t === 'pred' ? { ...c, args: openGap([all ? every(s) : s, ...c.args.slice(1)]) } : c))),
    seq([chainOf, vp1], (of, c) => fill(c, of(gap))),
  );
  const item: P<Cond> = seq([one, opt(kw('的'))], (c) => c);
  return (c, i) => map(chain(item, conj), spread)(c, i).filter((h) => c.toks[h.i - 1].s === '的' || (c.miss(h.i, '的'), false));
});

/**
 * 主语配谓语。“任何顾客都……”就是“每个顾客都……”；“每个顾客都没有……”就是“没有一个顾客……”。
 * all：有“都”，或者有“必须”“不得”，说的一定是全体。
 */
function attach(subj: NP, body: Cond, all: boolean): Cond {
  const s = all ? every(subj) : subj;
  const r = root(s);
  if (r.t === 'each' && (('neg' in body && body.neg) || (body.t === 'cmp' && body.op === '!='))) {
    const yes = fill(negate(body)!, reroot(s, { ...r, t: 'none' }));
    // 每个员工都没有批准每个订单：不全批准，还是一个都没批准？
    return body.t === 'pred' && body.args.some((x) => root(x).t === 'each') ? { ...yes, loose: true } : yes;
  }
  return fill(body, s);
}
const clauseOf = (ok: (s: NP) => boolean): P<Cond> => alt(
  bind(only(np2, ok), (s) => seq([opt(kw('都')), vp], (all, b) => attach(s, b, !!all))),
  // 如果有订单延误，则为该订单退款
  seq([kw('有'), N, vp], (_, n, b) => fill(b, { t: 'new', some: true, ...n })),
);
const clause: P<Cond> = rule('zh.CLAUSE', () => clauseOf(subject));

function S_(c: Ctx, i: number) { return S(c, i); }
const there: P<Cond> = alt<Cond>(
  seq([words('有', '存在'), only(np0, (s) => s.t === 'count' || s.t === 'new')], (_, x) => ({ t: 'there', np: x })),
  seq([words('没有任何', '没有', '不存在任何', '不存在'), N], (_, n) => ({ t: 'there', np: { t: 'none', ...n } })),
);
/** 别的句式放不下时：对于每个商店甲，…… / 有至少 2 个商店甲使得…… */
const such: P<Cond> = alt<Cond>(
  seq([kw('对于每个'), noun, letter, kw(','), S_], (_, noun, letter, __, body) => ({ t: 'such', all: true, noun, letter, body })),
  seq([kw('有一个'), noun, letter, kw('使得'), S_], (_, noun, letter, __, body) => ({ t: 'such', op: '>=', n: '1', noun, letter, body })),
  seq([kw('没有任何'), noun, letter, kw('使得'), S_], (_, noun, letter, __, body) => ({ t: 'such', op: '<=', n: '0', noun, letter, body })),
  seq([kw('有'), quantity, noun, letter, kw('使得'), S_], (_, q, noun, letter, __, body) => ({ t: 'such', ...q, noun, letter, body })),
);
/** 括号里自成一组：该订单延误，且（该订单是损坏的，或……）。 */
const group: P<Cond> = seq([kw('('), only(S_, (c) => c.t === 'and' || c.t === 'or' || c.t === 'such'), kw(')')], (_, c) => c);
const S1: P<Cond> = rule('zh.S1', () => alt(clause, there, such, group, block));
const S: P<Cond> = rule('zh.S', () => chain(S1, conj));
const block: P<Cond> = rule('zh.BLOCK', () => {
  const list = bullets(S, [',', ';']);
  const head = (t: 'and' | 'or' | 'nor', ...ws: string[]) => seq([words(...ws), kw(':'), list], (_, __, xs): Cond => ({ t, xs }));
  return alt(
    head('and', '以下各项都成立', '以下条件都成立', '以下各条都成立'),
    head('or', '以下任一项成立', '以下任一条件成立', '以下任一条成立'),
    head('nor', '以下各项都不成立', '以下条件都不成立', '以下各条都不成立'),
  );
});

type Concl = { mode: Mode; c: Cond };
const you: NP = { t: 'you' };
const action: P<Cond> = (c, i) => verb()(c, i).filter((h) => h.v.t === 'pred' && !h.v.neg && c.lex.preds.get(h.v.pred)!.action);
const DONT = words('不要', '不得', '不可', '禁止', '别');
const order: P<Concl> = alt(
  seq([opt(kw('请')), action], (_, x): Concl => ({ mode: 'do', c: fill(x, you) })),
  seq([DONT, action], (_, x): Concl => ({ mode: 'do', c: fill(negate(x)!, you) })),
  seq([kw('你必须'), action], (_, x): Concl => ({ mode: 'do', c: fill(x, you) })),
  seq([words('你不得', '你不可'), action], (_, x): Concl => ({ mode: 'do', c: fill(negate(x)!, you) })),
);
const must: P<Concl> = alt<Concl>(
  bind(only(np2, subject), (s) => alt<Concl>(
    seq([opt(kw('都')), kw('必须'), vp], (_, __, c): Concl => ({ mode: 'must', c: attach(s, c, true) })),
    seq([opt(kw('都')), words('不得', '不可'), only(vp1, (c) => negate(c) !== null)], (_, __, c): Concl => ({ mode: 'must', c: attach(s, negate(c)!, true) })),
    // 不得（推荐小安且推荐小博）：不许两样都做
    ...(['any', 'each'].includes(root(s).t) ? [seq([opt(kw('都')), words('不得', '不可'), kw('('), only(chain(vp1, conj), (c) => c.t === 'and' || c.t === 'or'), kw(')')], (_, __, ___, c): Concl => ({ mode: 'must', c: fill(c, reroot(s, { ...root(s), t: 'none' } as NP)) }))] : []),
  )),
  seq([kw('必须有'), only(np0, (s) => s.t === 'count')], (_, x) => ({ mode: 'must', c: { t: 'there', np: x } })),
  seq([kw('必须满足'), kw(':'), S_], (_, __, c) => ({ mode: 'must', c })),
);

/** 则对于每个顾客乙，…… */
const forEvery: P<Concl> = seq(
  [kw('对于每个'), alt(suchThat, seq([noun, letter], (noun, letter) => ({ noun, letter, such: undefined as Cond | undefined }))), kw(','), (c: Ctx, i: number) => concl(c, i)],
  (_, { noun, letter, such }, __, x) => ({ mode: x.mode, c: { t: 'such', all: true, noun, letter, ...(such && { when: such }), body: x.c } }),
);
const concl: P<Concl> = rule('zh.CONCL', () => alt(forEvery, map(alt(clause, there, only(such, (c) => c.t === 'such' && !c.all)), (c): Concl => ({ mode: 'is', c })), must, order));
const andSep = (() => {
  const and = words('且', '并且', '并', '同时');
  return alt(and, seq([kw(','), and], () => ''));
})();
/** “A 或 B”不能断言，但要读得懂，才说得出为什么不能。 */
const orClaim: P<Concl[]> = map(only(S, (c) => c.t === 'or'), (c) => [{ mode: 'is', c }]);
const concls = alt(many(concl, andSep), orClaim);

const lead: P<{ all?: NP[]; after?: Cond[]; if?: Cond }> = (() => {
  const each: P<NP> = alt(
    only(np0, (s) => s.t === 'each'),
    seq([kw('每'), opt(CL), N, letter], (_, __, n, l): NP => ({ t: 'new', letter: l, ...n })),
  );
  const all = seq([words('对于', '对'), many(each, words('和', '与', ',')), kw(',')], (_, xs) => xs);
  const done = map(action, (c) => ({ ...fill(c, you), done: true }) as Cond);
  const after = seq([opt(kw('在')), kw('你'), many(done, words('并', '且')), words('之后', '以后', '后'), kw(',')], (_, __, xs) => xs);
  const ifs = seq([words('如果', '若', '假如', '当'), S, words(', 则', ', 那么', '则', '那么', ',')], (_, c) => c);
  return seq([opt(all), opt(after), opt(ifs)], (all, after, c) => ({ ...(all && { all }), ...(after && { after }), ...(c && { if: c }) }));
})();
const unless = seq([opt(kw(',')), kw('除非'), S], (_, __, c) => c);
const statement: P<RuleAst> = seq([lead, concls, opt(unless)], (l, then, u): RuleAst => ({ t: 'rule', ...l, then, ...(u && { unless: u }) }));

const contains = (c: Cond, t: 'which' | 'howmany'): boolean => JSON.stringify(c).includes(`"t":"${t}"`);
const question: P<AskAst> = (() => {
  const full = rule('zh.QCLAUSE', () => chain(alt(clauseOf((s) => !(s.t === 'list' && s.op === 'or')), there), conj));
  const wide = (w: string, ask: 'which' | 'howmany'): P<AskAst> =>
    seq([kw(w), noun, letter, kw('使得'), S_], (_, noun, letter, __, body) => ({ t: 'ask', form: ask, c: { t: 'such', ask, noun, letter, body } }));
  return alt<AskAst>(
    seq([kw('是否满足'), kw(':'), S_], (_, __, c) => ({ t: 'ask', form: 'whether', c })),
    seq([kw('为什么满足'), kw(':'), S_], (_, __, c) => ({ t: 'ask', form: 'why', c })),
    wide('哪些', 'which'),
    wide('多少个', 'howmany'),
    seq([only(full, (c) => !contains(c, 'which') && !contains(c, 'howmany')), kw('吗')], (c) => ({ t: 'ask', form: 'whether', c })),
    seq([words('为什么', '为何'), full], (_, c) => ({ t: 'ask', form: 'why', c })),
    seq([opt(kw('有')), only(full, (c) => contains(c, 'howmany'))], (_, c) => ({ t: 'ask', form: 'howmany', c })),
    map(only(full, (c) => contains(c, 'which')), (c) => ({ t: 'ask', form: 'which', c })),
    seq([only(np, definite), kw('是'), words('多少', '什么', '谁')], (x) => ({ t: 'ask', form: 'value', np: x })),
  );
})();

const answer: P<AnswerAst> = alt<AnswerAst>(
  map(words('是', '是的', '对'), () => ({ t: 'answer', a: { t: 'yes' } })),
  map(words('否', '不', '不是'), () => ({ t: 'answer', a: { t: 'no' } })),
  map(words('没有', '无'), () => ({ t: 'answer', a: { t: 'none' } })),
  map(literal, (v) => ({ t: 'answer', a: { t: 'lit', v } })),
  map(many((c, i) => c.lex.nameWords(c.toks, i), words(',', '和')), (ids) => ({ t: 'answer', a: { t: 'names', ids } })),
);

export function parse(c: Ctx, end: '.' | '?', afterAsk: boolean): Ast[] {
  if (end === '?') return whole(question, c);
  return [...(afterAsk ? whole(answer, c) : []), ...whole(statement, c)];
}

// ── 定义句 ─────────────────────────────────────────────────────────────

/** 句法骨架用的词，不能是新词的开头或整个新词。 */
const RESERVED = ['如果', '每个', '任何', '该', '某', '没有', '必须', '不得', '除非', '哪些', '多少', '以下'];

function define(t: Tok[], lex: Lexicon): Draft | null {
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
    for (let i = from; i <= to; i++) {
      if (i < to && !(seps.includes(t[i].s) && t[i].k !== 'text')) continue;
      if (i > a) out.push(fresh(a, i));
      a = i + 1;
    }
    return out;
  };
  const stem = (x?: Tok) => (x ? (x.k === 'han' && STEMS.includes(x.s) ? 'ABCDEFGHIJ'[STEMS.indexOf(x.s)] : x.k === 'word' && /^[A-Z]$/.test(x.raw) ? x.raw : undefined) : undefined);

  const kindOf = find('是一种');
  if (kindOf > 0) {
    const form = { sg: fresh(0, kindOf) };
    if (is(kindOf + 3, '单位') && kindOf + 5 === t.length) return { d: 'unit', form };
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
    if (is(3, '判断')) {
      const at = find('是否', 5);
      const k = at > 5 ? lex.nouns('zh', 'sg', t, 5).find((h) => h.i === at) : undefined;
      if (k) {
        const rest = join(t.slice(at + 2));
        const p = [...lex.preds.values()].find((p) => {
          const v = lex.verb(p, 'zh');
          const s = v.parts.map((x) => ('lit' in x ? x.lit : lex.noun(lex.kinds.get((p.places[x.slot] as { kind: Id }).kind)!, 'zh').sg)).join('');
          return p.places[0].k === 'obj' && lex.isa(k.v.kind, p.places[0].kind) && (s === rest || s === `是${rest}的` || s === `是${rest}`);
        });
        if (!p) throw new Fault('undefined', { word: rest }, at + 2);
        return { d: 'judge', id: p.id };
      }
    }
    return verbDraft(3, YOU, true);
  }

  const canAt = find('可以');
  if (canAt > 0) {
    // “如果某顾客可以……”不是定义，留给后面去说“可以”的问题
    if (['如果', '若', '每', '任何', '该', '某', '对于', '在你', '不是', '没有', '所有', '只有'].some((w) => is(0, w))) return null;
    const mark = kindAt(0)?.i === canAt - 1 ? stem(t[canAt - 1]) : undefined;
    const kind = kindTo(0, canAt - (mark ? 1 : 0));
    if (is(canAt + 2, '有')) return attrDraft(canAt + 3, kind, false);
    return verbDraft(canAt + 2, { k: 'obj', kind }, false, mark);
  }
  const subject = kindAt(0);
  if (subject && is(subject.i, '有')) return attrDraft(subject.i + 1, subject.v.kind, true);

  // 小安是顾客；O1、O2 是订单；退款期是 30 天
  const ctx = new Ctx(t, lex);
  for (let i = 1; i < t.length - 1; i++) {
    if (!is(i, '是') || t.slice(0, i).some((x) => x.k === 'han' && x.s === '的')) continue;
    if (np(new Ctx(t.slice(0, i), lex), 0).some((h) => h.i === i)) continue;
    if (lex.nouns('zh', 'sg', t, i + 1).some((h) => h.i === t.length && !h.v.prop)) return { d: 'name', names: split(0, i, [',', '和']), kind: kindTo(i + 1, t.length) };
    const v = literal(ctx, i + 1).find((h) => h.i === t.length);
    if (v) return { d: 'const', form: fresh(0, i), v: v.v };
  }
  return null;

  function attrDraft(i: number, of: Id, total: boolean): Draft {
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
        if (h.i - from === 1 && !lead && !mark && t[from].k === 'han') throw new Fault('place-or-word', { word: x.raw }, i);
        // “订单可以是加急订单”：是“加急〔订单〕”，还是“加急订单”这个词？
        if (!lead && !mark && h.i === t.length && !parts.length && lit.length > 1 && lit[0].s === '是') throw new Fault('place-or-word', { word: join(t.slice(from, h.i)) }, i);
        flush();
        parts.push({ slot: places.length });
        places.push({ type: lex.typeOf(h.v.kind), ...(mark && { letter: mark }) });
        i = h.i + (mark ? 1 : 0);
        continue;
      }
      if (x.k === 'num' || x.k === 'date') throw new Fault('value-in-definition', { word: x.raw }, i);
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

/** 汉字和拉丁字母、数字之间留一个空格。 */
export const pangu = (s: string) =>
  s.replace(/(\p{Script=Han})([A-Za-z0-9])/gu, '$1 $2').replace(/([A-Za-z0-9%])(\p{Script=Han})/gu, '$1 $2');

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

  np(x: NP): string {
    switch (x.t) {
      case 'name': return this.lex.word(this.lex.names.get(x.id)!, 'zh');
      case 'const': return this.lex.word(this.lex.consts.get(x.id)!, 'zh');
      case 'you': return '你';
      case 'lit': return this.lit(x.v);
      case 'new': return x.letter ? `${this.full(x)}${this.letter(x.letter)}` : `${x.rel ? '某个' : '某'}${this.full(x)}`;
      case 'ref': return x.letter ? this.letter(x.letter) : `该${this.noun(x.noun!)}`;
      case 'role': return `该${this.attr(x.attr)}`;
      case 'each': return `每个${this.full(x)}`;
      case 'none':
      case 'any': return `任何${this.full(x)}`;
      case 'notall': return `不是每个${this.full(x)}`;
      case 'which': return `哪些${this.full(x)}`;
      case 'howmany': return `多少个${this.full(x)}`;
      case 'count': {
        if (x.bare) return `${x.n} 个${this.full(x)}`;
        if (!COUNT[x.op]) throw new Unsayable();
        return `${COUNT[x.op]} ${x.n} 个${this.full(x)}`;
      }
      case 'attr': return `${this.np(x.of)}的${this.attr(x.attr)}`;
      case 'calc': return x.xs.map((y) => (y.t === 'calc' || y.t === 'part' ? `(${this.np(y)})` : this.np(y))).join(` ${x.op === '*' ? '×' : x.op} `);
      case 'part': return `${this.np(x.of)}的 ${Rat.of(x.n).mul(Rat.of(100)).show()}%`;
      case 'agg': {
        const n = x.such ? `使得（${this.inline(x.such)}）的${this.noun(x.noun)}${this.letter(x.letter!)}` : this.full(x);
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
      // 有一项是“小安提交的”这种，就一层一层往前叠；否则用“且”连起来
      if (c.xs.some((x) => this.inner(x))) return c.xs.map((x) => this.rel(x)).join('、');
      return de(c.xs.map((x) => this.modifier(x)).join('且'));
    }
    if (c.t === 'or') {
      if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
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
    // “你没有为退款的订单”：空出来的位置夹在动词中间，读着就断了
    if (c.t === 'pred' && !this.lex.verb(this.lex.preds.get(c.pred)!, 'zh').parts.slice(0, -1).every((p) => 'lit' in p || c.args[p.slot].t !== 'gap')) throw new Unsayable();
    if (c.t === 'pred' && c.args.filter((a) => a.t === 'gap').length === 1) return glue(this.np(subj), `${root(subj).t === 'each' ? '都' : ''}${this.vp(c)}`);
    throw new Unsayable();
  }

  private pattern(parts: Part[], args: NP[]): string {
    return parts.map((p) => ('lit' in p ? p.lit : args[p.slot].t === 'gap' || args[p.slot].t === 'gap2' ? '' : this.np(args[p.slot]))).reduce((a, b) => glue(a, b), '');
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
      case 'cmp': return glue(this.isDate(c.a) || this.isDate(c.b) ? DATES[c.op] : OPS[c.op], this.np(c.b));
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

  clause(c: Cond, indent = '', list = false): string {
    if (c.t === 'there') return c.np.t === 'none' ? `没有任何${this.full(c.np)}` : c.np.t === 'new' && !c.np.letter ? `有一个${this.full(c.np)}` : `有${this.np(c.np)}`;
    if (c.t === 'such') {
      const who = `${this.noun(c.noun)}${this.letter(c.letter)}`;
      const body = this.cond(c.body, indent, list);
      if (c.all) return `对于每个${who}，${body}`;
      const one = c.op === '>=' && c.n === '1';
      const none = c.op === '<=' && c.n === '0';
      return `${none ? '没有任何' : one ? '有一个' : `有${COUNT[c.op!]} ${c.n} 个`}${who}使得${body}`;
    }
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'mixed') throw new Unsayable();
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    const q = root(s).t;
    if (q === 'none') {
      const no = negate(under(body));
      if (!no || ('neg' in body && body.neg)) throw new Unsayable();
      return `${this.np(s)}都${this.vp(no)}`;
    }
    return glue(this.np(s), `${q === 'each' || q === 'notall' ? '都' : ''}${this.vp(body)}`);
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
    return this.clause(c);
  }

  concl({ mode, c }: Concl): string {
    if (c.t === 'such' && c.all && c.body.t !== 'such') return `对于每个${c.when ? `使得（${this.inline(c.when)}）的` : ''}${this.noun(c.noun)}${this.letter(c.letter)}，${this.concl({ mode, c: c.body })}`;
    if (mode === 'is') return c.t === 'or' ? this.cond(c) : this.clause(c);
    if (mode === 'do') {
      if (c.t !== 'pred') throw new Unsayable();
      const v = this.lex.verb(this.lex.preds.get(c.pred)!, 'zh');
      const none = c.args.some((a) => a.t === 'none');
      if (c.neg && none) throw new Unsayable();
      return `${c.neg || none ? '不要' : ''}${this.pattern(v.parts, denied(c, 1))}`;
    }
    if (c.t === 'there') return c.np.t === 'count' ? `必须有${this.np(c.np)}` : `必须满足：${this.clause(c)}`;
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'such') return `必须满足：${this.cond(c)}`;
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    const q = root(s).t;
    const all = q === 'each' || q === 'none' ? '都' : '';
    if (q === 'none') return `${this.np(s)}都不得${body.t === 'and' || body.t === 'or' ? `（${this.vp(body)}）` : this.vp(under(body))}`;
    const neg = 'neg' in body && body.neg;
    return glue(this.np(s), `${all}${neg ? '不得' : '必须'}${this.vp(neg ? negate(body)! : body)}`);
  }

  rule(r: RuleAst): string {
    const lead: string[] = [];
    if (r.all) lead.push(`对于${r.all.map((x) => (x.t === 'new' ? `每个${this.np(x)}` : this.np(x))).join('和')}，`);
    if (r.after) lead.push(`在你${r.after.map((c) => this.vp(c)).join('并')}之后，`);
    if (r.if) {
      const c = this.cond(r.if);
      lead.push(`如果${c}${c.includes('\n') ? '\n则' : '，则'}`);
    }
    // 列表之后接着说，要另起一行
    const then = r.then.map((x) => this.concl(x)).reduce((a, b) => `${a}${a.includes('\n') ? '\n' : '，'}且${b}`);
    return `${lead.join('')}${then}${r.unless ? `${then.includes('\n') ? '\n' : '，'}除非${this.cond(r.unless)}` : ''}`;
  }

  ask(a: AskAst): string {
    if (a.form === 'value') return `${this.np(a.np!)}是${this.isNumber(a.np!) ? '多少' : '什么'}`;
    const c = a.c!;
    if (c.t === 'such' && c.ask) return `${c.ask === 'which' ? '哪些' : '多少个'}${this.noun(c.noun)}${this.letter(c.letter)}使得${this.cond(c.body)}`;
    if (c.t === 'such' || c.t === 'nor' || a.wide) return `${a.form === 'why' ? '为什么' : '是否'}满足：${this.cond(c)}`;
    const text = c.t === 'and' || c.t === 'or' ? c.xs.map((x) => this.clause(x)).join(c.t === 'and' ? '，且' : '，或') : this.clause(c);
    return a.form === 'whether' ? `${text}吗` : a.form === 'why' ? `为什么${text}` : text;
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
    switch (d.d) {
      case 'kind': return `${kindWord(d.id)}是一种${kindWord(L.kinds.get(d.id)!.parent ?? THING)}`;
      case 'enum': return `${kindWord(d.id)}是以下之一：${L.kinds.get(d.id)!.values!.map((id) => this.np({ t: 'name', id })).join('、')}`;
      case 'unit': {
        const u = L.units.get(d.id)!;
        const w = L.noun(u, 'zh').sg;
        return u.dim === u.id ? `${w}是一种单位` : `1 ${w}是 ${this.lit({ t: 'num', n: u.factor, unit: u.dim })}`;
      }
      case 'const': {
        const c = L.consts.get(d.id)!;
        return `${L.word(c, 'zh')}是${/^[\d“]/.test(this.lit(c.v)) ? ' ' : ''}${this.lit(c.v)}`.replace(/ “/, '“');
      }
      case 'name': return `${d.ids.map((id) => this.np({ t: 'name', id })).join('、')}是${kindWord(L.names.get(d.ids[0])!.kind)}`;
      case 'attr': {
        const a = L.attrs.get(d.id)!;
        const f = this.attr(d.id);
        const head = `${kindWord(a.of)}${a.total ? '有' : '可以有'}${f}`;
        if (a.pct) return `${head}，以百分比计`;
        if (a.unit) return `${head}，以${L.noun(L.units.get(a.unit)!, 'zh').sg}计`;
        const type = kindWord(a.type.k === 'obj' ? a.type.kind : `k:${a.type.k === 'num' ? 'number' : a.type.k}`);
        return type === f ? head : `${head}，是${type}`;
      }
      case 'pred': {
        const p = L.preds.get(d.id)!;
        const parts = L.verb(p, 'zh').parts;
        const same = p.places.some((t, i) => i > 0 && p.places.some((u, j) => j !== i && JSON.stringify(t) === JSON.stringify(u)));
        const text = parts.map((x) => {
          if ('lit' in x) return [...L.kinds.values()].some((k) => x.lit.includes(L.noun(k, 'zh').sg)) ? `「${x.lit}」` : x.lit;
          const w = this.place(p, x.slot);
          return w.length === 1 ? `${same ? '另一个' : '某'}${w}` : w;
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

  say(ast: Ast): string {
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
/** 主语是“任何……”时，谓语整个在否定的管辖之下。 */
const under = (c: Cond): Cond => (c.t === 'pred' ? { ...c, args: denied(c) } : c.t === 'cmp' ? { ...c, b: anyOf(c.b) } : c);
const de = (s: string) => (s.endsWith('的') ? s : `${s}的`);
/** 两段都是拉丁字母时中间要有空格。 */
const glue = (a: string, b: string) => (a && b && /[A-Za-z0-9%]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? `${a} ${b}` : a + b);

export const zh = {
  lang: 'zh' as const,
  parse,
  define,
  say: (ast: Ast, lex: Lexicon) => new SayZh(lex).say(ast),
  /** 提示下一个词时，值得提示的文法用词，按常用的先后；同义的只提示一个。 */
  common: ['如果', '每', '任何', '哪些', '多少个', '为什么', '对于每个', '在', '不要', '某', '该', '的', '都', '且', '或', ', 则', ', 且', ', 或', '除非', '没有', '不', '是', '不是', '有', '不超过', '超过', '不低于', '低于', '早于', '晚于', '不早于', '不晚于', '至少', '至多', '恰好', '必须', '不得', '必须有', '的数量', '之和', '的最大', '的最小', '吗', '之后', '以下各项都成立', '以下任一项成立', '以下各项都不成立', '使得', '%', '+', '-', '×', '/'],
  phrase: (c: Cond, lex: Lexicon) => pangu(new SayZh(lex).clause(c)),
};

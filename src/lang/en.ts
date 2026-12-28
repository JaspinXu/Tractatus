/** 英文表层：文法（文字 → AST）、定义句、呈现（AST → 文字）。 */
import { ahead, anyOf, ban, beyond, bullets, chain, definite, fill, hang, isNeg, mention, names, negate, NEGATED, negative, openGap, pointed, pointing, reroot, root, sameScope, signed, some1, spread, SYMBOLS, tangled, unlessFirst, unturned, whoAsks, without } from './build.ts';
import { Fault } from './fault.ts';
import { alt, bind, Ctx, eachPred, kw, many, map, match, only, opt, rule, seq, tok, whole, words, type P } from './grammar.ts';
import { THING, YOU, type Draft, type Lexicon, type NounForm, type Part, type Pred, type VerbForm } from './lexicon.ts';
import { article, past, plural, third, unitPlural } from './forms.ts';
import { numberEn as number } from './numerals.ts';
import { Rat } from './rational.ts';
import { overheard } from './refer.ts';
import { join, pieces, type Tok } from './text.ts';
import { boxed, oddName, plain, reletter } from './naming.ts';
import { TRAPS } from './traps.ts';
import type { AnswerAst, AskAst, Ast, Cond, DefAst, Id, Lit, Noun, NP, Op, RuleAst, Type } from './types.ts';

// ── 词形变化 ───────────────────────────────────────────────────────────

/** sg places/is；pl place/are；base (must) place/be a member、bases (must) be members；do (does …) place；be (is …) a member、bes (are …) members，系词已经说过了。 */
type VForm = 'sg' | 'pl' | 'base' | 'bases' | 'do' | 'be' | 'bes';
const BE: Record<VForm, string | null> = { sg: 'is', pl: 'are', base: 'be', bases: 'be', do: null, be: '', bes: '' };
/** 系词说过之后，后面用哪种形式。 */
const AFTER_BE = { sg: 'be', pl: 'bes', base: 'be', bases: 'bes' } as const;
/** 说的是几个：are members。 */
const isPlural = (form: VForm) => form === 'pl' || form === 'bes' || form === 'bases';
const NOT: Record<'sg' | 'pl', { be: string; do: string }> = { sg: { be: 'is not', do: 'does not' }, pl: { be: 'are not', do: 'do not' } };

/** 一个动词在句子里会出现的各种样子。 */
export const inflections = (f: VerbForm): string[] => (['sg', 'pl', 'base'] as const).flatMap((x) => (inflect(f, x) ?? []).flatMap((p) => ('lit' in p ? pieces(p.lit) : [])));

const isBe = (f: VerbForm) => 'lit' in f.parts[0] && /^be\b/.test(f.parts[0].lit);

/** 谓词在某种词形下的句式；这种词形说不出来就返回 null。 */
function inflect(f: VerbForm, form: VForm): Part[] | null {
  const [first, ...rest] = f.parts;
  if (!('lit' in first)) return form === 'be' || form === 'bes' ? null : f.parts;
  const [head, ...tail] = first.lit.split(' ');
  if (head === 'be') {
    const be = BE[form];
    if (be === null) return null;
    let t = tail.join(' ');
    if (isPlural(form) && /^an? /.test(t)) t = plural(t.replace(/^an? /, ''));
    return [{ lit: `${be} ${t}`.trim() }, ...rest];
  }
  if (form === 'be' || form === 'bes') return null;
  return [{ lit: [form === 'sg' ? third(head) : head, ...tail].join(' ') }, ...rest];
}

// ── 文法 ───────────────────────────────────────────────────────────────

interface Sub {
  np: NP;
  pl: boolean;
}
interface NounPhrase {
  noun: Noun;
  rel?: Cond;
}

const sg = (np: NP): Sub => ({ np, pl: false });
const A = words('a', 'an');
const THE = kw('the');
const conj: P<'and' | 'or' | ','> = alt(
  map(kw('and'), () => 'and' as const),
  map(kw('or'), () => 'or' as const),
  seq([kw(','), kw('and')], () => 'and' as const),
  seq([kw(','), kw('or')], () => 'or' as const),
  map(kw(','), () => ',' as const),
);

const noun = (n: 'sg' | 'pl'): P<Noun> => (c, i) => {
  const hits = c.lex.nouns('en', n, c.toks, i);
  return hits.length ? hits : c.miss(i, '‹noun›');
};
const attrNoun = (n: 'sg' | 'pl'): P<Id> => (c, i) => {
  const hits = c.lex.attrNouns('en', n, c.toks, i);
  return hits.length ? hits : c.miss(i, '‹attribute›');
};
const OWN = alt(kw("'s"), kw("'"));
/** which order's total、which orders' totals、how many orders' buyers' limits */
const itsOwn = (q: Sub): P<Sub> => seq(
  [OWN, many(alt(map(attrNoun('sg'), (attr) => ({ attr, pl: false })), map(attrNoun('pl'), (attr) => ({ attr, pl: true }))), OWN)],
  (_, xs) => ({ np: xs.reduce<NP>((of, { attr }) => ({ t: 'attr', attr, of }), q.np), pl: xs.at(-1)!.pl }),
);
const letter = tok('‹letter›', (t) => (t.k === 'word' && /^[A-Z]$/.test(t.raw) ? t.raw : undefined));
const exact = (s: string) => Rat.of(s).toString();

const unit: P<Id> = (c, i) => {
  const hits = c.lex.unitWords('en', c.toks, i);
  return hits.length ? hits : c.miss(i, '‹unit›');
};
/** 在 bind 里面才用到的关键词先在这里登记：诊断要在读第一句话之前就认得它们。 */
const PERCENT = kw('%');
const PER = kw('per');
const MUST = kw('must');
const MUST_NOT = kw('must not');
export const literal: P<Lit> = alt<Lit>(
  bind(signed(number), (n) => alt<Lit>(
    (_c, i) => [{ v: { t: 'num', n: exact(n) }, i }],
    map(PERCENT, () => ({ t: 'num', n: Rat.of(n).div(Rat.of(100)).toString(), pct: true })),
    (c, i) => {
      const hits = c.lex.unitWords('en', c.toks, i);
      return hits.length ? hits.map((h) => ({ v: { t: 'num', n: exact(n), unit: h.v }, i: h.i })) : c.miss(i, '‹unit›');
    },
    // 2 SGD per day
    seq([unit, PER, unit], (u, _, per) => ({ t: 'num', n: exact(n), unit: u, per })),
  )),
  // SGD 100：货币写在前面，还是同一个数
  seq([unit, number], (u, n) => ({ t: 'num', n: exact(n), unit: u })),
  tok('“…”', (t) => (t.k === 'text' ? { t: 'text', s: t.s } : undefined)),
  tok('‹date›', (t) => (t.k === 'date' ? { t: 'date', d: t.s } : undefined)),
);

const LIMIT = alt(map(words('at least', 'no less than'), () => '>=' as const), map(words('at most', 'no more than'), () => '<=' as const), map(kw('exactly'), () => '=' as const));
/** later 说的是日子，older 说的是年头长短：一个日子 older，是更早，不是更晚。 */
const MORE: P<{ more: boolean; when?: 'date' | 'age' | 'span' }> = tok('more', (t) => (/^(?:more|higher|greater|larger|later|longer|older|less|fewer|lower|smaller|earlier|shorter|younger)$/.test(t.s)
  ? { more: /^(?:more|higher|greater|larger|later|longer|older)$/.test(t.s), ...(/^(?:later|earlier)$/.test(t.s) ? { when: 'date' as const } : /^(?:older|younger)$/.test(t.s) ? { when: 'age' as const } : /^(?:longer|shorter)$/.test(t.s) && { when: 'span' as const }) }
  : undefined));
const quantity: P<{ op: Op; n: string }> = seq(
  [
    alt(
      map(words('at least', 'no fewer than', 'no less than'), (): Op => '>='),
      map(words('at most', 'no more than'), (): Op => '<='),
      map(kw('exactly'), (): Op => '='),
      map(kw('more than'), (): Op => '>'),
      map(words('fewer than', 'less than'), (): Op => '<'),
    ),
    number,
  ],
  (op, n) => ({ op, n: exact(n) }),
);

/** damaged、over-limit：说一个词的性质，可以直接放在名词前面。 */
const adjective: P<Cond> = eachPred('en', (p, v) => {
  const word = v.parts.length === 1 && 'lit' in v.parts[0] ? /^be (?:an? )?([\w-]+)$/.exec(v.parts[0].lit)?.[1].toLowerCase() : undefined;
  const quality: Cond = { t: 'pred', pred: p.id, args: [{ t: 'gap' }] };
  // non-member customers
  return word ? [(c, i) => (c.toks[i]?.s === `non-${word}` ? [{ v: { ...quality, neg: true } as Cond, i: i + 1 }] : !v.noun && c.toks[i]?.s === word ? [{ v: quality, i: i + 1 }] : [])] : [];
});
/** every non-member：不是会员的顾客。 */
const non = (n: 'sg' | 'pl'): P<NounPhrase> => (c, i) => {
  const t = c.toks[i];
  if (t?.k !== 'word' || !t.s.startsWith('non-')) return [];
  const rest = { ...t, s: t.s.slice(4), raw: t.raw.slice(4) };
  return c.lex.nouns('en', n, [rest], 0).filter((h) => h.i === 1 && h.v.prop).map((h) => ({ v: { noun: { kind: h.v.kind }, rel: { t: 'pred', pred: h.v.prop!, args: [{ t: 'gap' }], neg: true } }, i: i + 1 }));
};
const adjectives: P<Cond> = alt(
  map(many(adjective, alt((_c, i) => [{ v: '', i }], kw(','))), (xs): Cond => (xs.length > 1 ? { t: 'and', xs } : xs[0])),
  map(only(chain(adjective, conj), (c) => c.t === 'and' || c.t === 'or'), (c): Cond => (c.t === 'and' ? { ...c, pile: 'and' } : c)),
);
/** damaged and late orders：两样都是的，还是损坏的和延误的都算？单数没有这个问题。 */
const piled = (c: Cond | undefined, n: 'sg' | 'pl'): Cond | undefined => {
  if (!c?.pile || n === 'pl') return c;
  const { pile: _, ...rest } = c;
  return rest as Cond;
};
const both = (a?: Cond, b?: Cond): { rel?: Cond } => (a && b ? { rel: { t: 'and', xs: [a, b] } } : a || b ? { rel: a ?? b } : {});
const N = (n: 'sg' | 'pl'): P<NounPhrase> => rule(`en.N.${n}`, () => alt<NounPhrase>(
  seq([opt(adjectives), noun(n), opt(rel(n))], (adj, noun, rel) => ({ noun, ...both(piled(adj, n), hang(rel, 'after')) })),
  seq([opt(adjectives), non(n), opt(rel(n))], (adj, x, rel) => ({ noun: x.noun, ...both(both(piled(adj, n), x.rel).rel, hang(rel, 'after')) })),
));

/** 是一个什么样的东西。当名词用的性质（a member who …）也是它的样子。 */
const described = (n: NounPhrase): Cond => {
  const prop: Cond[] = n.noun.prop ? [{ t: 'pred', pred: n.noun.prop, args: [{ t: 'gap' }] }] : [];
  return { t: 'isa', a: { t: 'gap' }, kind: n.noun.kind, rel: prop.length ? { t: 'and', xs: [...prop, n.rel!] } : n.rel! };
};
const suchThat: P<Cond> = seq([kw('such that'), kw('('), S_, kw(')')], (_, __, c) => c);
const ALL = words('all of the', 'all the', 'all'), OF_THE = words('of all the', 'of all', 'of the');
const agg: P<NP> = rule('en.AGG', () => alt<NP>(
  seq([kw('the number of'), noun('pl'), letter, suchThat], (_, noun, letter, such) => ({ t: 'agg', op: 'number', noun, letter, such })),
  seq([alt<{ op: 'sum' | 'max' | 'min'; attr: Id }>(seq([kw('the sum of the'), attrNoun('pl')], (_, attr) => ({ op: 'sum', attr })), seq([kw('the largest'), attrNoun('sg')], (_, attr) => ({ op: 'max', attr })), seq([kw('the smallest'), attrNoun('sg')], (_, attr) => ({ op: 'min', attr }))), kw('of the'), noun('pl'), letter, suchThat], (a, _, noun, letter, such) => ({ t: 'agg', ...a, noun, letter, such })),
  seq([kw('the number of'), opt(ALL), N('pl')], (_, __, n) => ({ t: 'agg', op: 'number', ...n })),
  // the sum of the totals of O1 and O2
  seq([kw('the sum of the'), attrNoun('pl'), kw('of'), only(several, (s) => s.pl)], (_, attr, __, s) => ({ t: 'calc', op: '+', xs: (s.np as Extract<NP, { t: 'list' }>).xs.map((of) => ({ t: 'attr', attr, of })) })),
  seq([kw('the sum of the'), attrNoun('pl'), OF_THE, N('pl')], (_, attr, __, n) => ({ t: 'agg', op: 'sum', attr, ...n })),
  seq([kw('the largest'), attrNoun('sg'), OF_THE, N('pl')], (_, attr, __, n) => ({ t: 'agg', op: 'max', attr, ...n })),
  seq([kw('the smallest'), attrNoun('sg'), OF_THE, N('pl')], (_, attr, __, n) => ({ t: 'agg', op: 'min', attr, ...n })),
));

const np0: P<Sub> = rule('en.NP0', () => alt<Sub>(
  (c, i) => {
    const hits = c.lex.nameWords(c.toks, i);
    return hits.length ? hits.map((h) => ({ v: sg({ t: 'name', id: h.v }), i: h.i })) : c.miss(i, '‹name›');
  },
  (c, i) => c.lex.constWords('en', c.toks, i).map((h) => ({ v: sg({ t: 'const', id: h.v }), i: h.i })),
  map(letter, (l) => sg({ t: 'ref', letter: l })),
  map(kw('you'), () => ({ np: { t: 'you' }, pl: true })),
  seq([THE, noun('sg')], (_, noun) => sg({ t: 'ref', noun })),
  seq([A, N('sg')], (_, n) => sg({ t: 'new', ...n })),
  seq([opt(A), opt(adjectives), noun('sg'), letter, opt(rel('sg'))], (_, adj, noun, letter, rel) => sg({ t: 'new', noun, letter, ...both(piled(adj, 'sg'), hang(rel, 'after')) })),
  seq([THE, attrNoun('sg')], (_, attr) => sg({ t: 'role', attr })),
  // the orders that Ann places：说的是那些的全部
  seq([THE, only(N('pl'), (n) => !!n.rel)], (_, n) => ({ np: { t: 'each', whole: true, ...n }, pl: true })),
  seq([ALL, N('pl')], (_, n) => ({ np: { t: 'each', whole: true, all: true, ...n }, pl: true })),
  seq([kw('every'), N('sg')], (_, n) => sg({ t: 'each', ...n })),
  seq([kw('not every'), N('sg')], (_, n) => sg({ t: 'notall', ...n })),
  seq([words('not all of the', 'not all the', 'not all'), N('pl')], (_, n) => ({ np: { t: 'notall', ...n }, pl: true })),
  seq([kw('no'), N('sg')], (_, n) => sg({ t: 'none', ...n })),
  seq([kw('no'), N('pl')], (_, n) => ({ np: { t: 'none', ...n }, pl: true })),
  seq([kw('any'), N('sg')], (_, n) => sg({ t: 'any', ...n })),
  seq([kw('any'), N('pl')], (_, n) => ({ np: { t: 'any', ...n }, pl: true })),
  bind(quantity, (q) => alt<Sub>(
    map(only(N('sg'), () => q.n === '1'), (n) => sg({ t: 'count', ...q, ...n })),
    map(N('pl'), (n) => ({ np: { t: 'count', ...q, ...n }, pl: true })),
  )),
  // 3 orders：正好 3 个，还是至少 3 个？
  seq([only(number, (n) => n === '1'), N('sg')], (n, x) => sg({ t: 'count', op: '=', n, bare: true, ...x })),
  seq([number, N('pl')], (n, x) => ({ np: { t: 'count', op: '=', n: exact(n), bare: true, ...x }, pl: true })),
  map(literal, (v) => sg({ t: 'lit', v })),
  map(agg, sg),
  // the limit of O1's buyer：是买家的额度；“O1 的额度”的买家，词和词对不上
  seq([THE, attrNoun('sg'), kw('of'), alt((c: Ctx, i: number) => np1(c, i), several)], (_, attr, __, { np }) => sg({ t: 'attr', attr, of: np, ...(np.t === 'list' && np.op === 'and' && { one: true }) } as NP)),
  // the boss of Eve and Dan are …：是 Eve 的上级，和 Dan
  seq([THE, attrNoun('sg'), kw('of'), only(several, (s) => s.np.t === 'list' && !s.np.all && !s.np.none)], (_, attr, __, { np, pl }) => {
    const { xs: [first, ...rest], ...list } = np as Extract<NP, { t: 'list' }>;
    return { np: { ...list, xs: [{ t: 'attr', attr, of: first }, ...rest] }, pl };
  }),
  // the totals of O1 and O2
  seq([THE, attrNoun('pl'), kw('of'), alt(only(several, (s) => s.pl), only(np0, (s) => s.pl && (s.np.t === 'attr' || (s.np.t === 'each' && !!s.np.whole))))], (_, attr, __, of) => ({ np: { t: 'attr', attr, of: of.np }, pl: true })),
));

/** 以 that、who 从句收尾的。 */
const trailing = (x: NP): boolean => {
  const r = root(x);
  const rel = 'rel' in r ? r.rel : undefined;
  return !!rel && (rel.t === 'and' ? [rel, ...rel.xs] : [rel]).some((y) => y.hangs === 'after');
};
/** Ann's … 's …，每个长度都算。every employee who helps Eve's boss：'s 跟着紧挨着的名字，不跟着整个从句。 */
const np1: P<Sub> = rule('en.NP1', () => (c, i) => {
  // Reds' score：名字自己以 s 结尾
  const own: P<string> = (c, i) => [...kw("'s")(c, i), ...(/s$/i.test(c.toks[i - 1]?.raw ?? '') ? kw("'")(c, i) : [])];
  const step = seq([own, attrNoun('sg')], (_, a) => a);
  const out = [...np0(c, i)];
  for (let k = 0; k < out.length; k++) if (!trailing(out[k].v.np)) for (const h of step(c, out[k].i)) out.push({ v: sg({ t: 'attr', attr: h.v, of: out[k].v.np }), i: h.i });
  return out;
});

/** 10% of (O1's total + 5 SGD) */
const whole1: P<NP> = alt(map(np1, (s) => s.np), seq([kw('('), (c: Ctx, i: number) => calc(c, i), kw(')')], (_, x) => x));
const share: P<NP> = rule('en.SHARE', () => alt<NP>(
  // half of 10% of O1's total
  seq([number, kw('%'), kw('of'), alt(whole1, share)], (n, _, __, of) => ({ t: 'part', n: Rat.of(n).div(Rat.of(100)).toString(), of })),
  seq([kw('half of'), alt(whole1, share)], (_, of) => ({ t: 'part', n: '1/2', of })),
));
const part: P<NP> = alt<NP>(
  share,
  seq([kw('twice'), np1], (_, of) => ({ t: 'calc', op: '*', xs: [{ t: 'lit', v: { t: 'num', n: '2' } }, of.np] })),
);

const SIGNS = { '+': words('+', 'plus'), '-': words('-', 'minus'), '*': words('*', 'times'), '/': words('/', 'divided by') };
/**
 * 几种运算要混用就加括号，不靠“先乘除后加减”；只有一种算法的不用加：
 * 先加后减（A + B - C）；几成写在最后（5 SGD plus 1% of O1's total；写在前面，1% of O1's total plus 5 SGD，就有两种了）。
 */
const calc: P<NP> = rule('en.CALC', () => {
  const operand: P<NP> = alt(map(np1, (s) => s.np), seq([kw('('), alt(calc, part), kw(')')], (_, x) => x));
  const [plus, minus] = [SIGNS['+'], SIGNS['-']];
  const sum = (xs: NP[]): NP => (xs.length > 1 ? { t: 'calc', op: '+', xs } : xs[0]);
  const chain = (op: '*' | '/') => map(only(many(operand, SIGNS[op]), (xs) => xs.length > 1 && (op === '*' || xs.length === 2)), (xs): NP => ({ t: 'calc', op, xs }));
  return alt<NP>(
    map(only(alt(many(operand, plus), seq([many(operand, plus), plus, share], (xs, _, x) => [...xs, x])), (xs) => xs.length > 1), sum),
    seq([many(operand, plus), minus, alt(many(operand, minus), map(share, (x) => [x]), seq([many(operand, minus), minus, share], (xs, _, x) => [...xs, x]))], (a, _, b) => ({ t: 'calc', op: '-', xs: [sum(a), ...b] })),
    chain('*'), chain('/'),
  );
});

const np: P<Sub> = rule('en.NP', () => alt(np1, map(calc, sg), map(part, sg)));
/** Ann, Bob and Cat / draft or paid */
const several: P<Sub> = rule('en.SEVERAL', () => {
  const one = alt<NP>(
    (c, i) => c.lex.nameWords(c.toks, i).map((h) => ({ v: { t: 'name', id: h.v }, i: h.i })),
    (c, i) => c.lex.constWords('en', c.toks, i).map((h) => ({ v: { t: 'const', id: h.v }, i: h.i })),
    map(only(literal, (v) => v.t !== 'num'), (v) => ({ t: 'lit', v })),
  );
  const list = map(names(one, conj), (x): Sub => ({ np: x, pl: x.t === 'list' && x.op === 'and' }));
  return alt(
    list,
    seq([kw('both'), only(list, (s) => s.pl)], (_, s) => ({ ...s, np: { ...s.np, all: 'both' } as NP })),
    seq([kw('neither'), only(many(one, kw('nor')), (xs) => xs.length > 1)], (_, xs) => sg({ t: 'list', op: 'and', xs, none: true })),
  );
});
/** every customer who refers Ann and Bob：Bob 也可能是外加的一位。两样东西不能共用一个动词，这样断只用来说明它说不清。 */
const coord: P<Sub> = rule('en.COORD', () => {
  const some = map(only(np0, (s) => ['each', 'any', 'count', 'new'].includes(s.np.t) && !('letter' in s.np && s.np.letter)), (s) => s.np);
  // Bob、the buyer of O1
  const name = map(only(np1, (s) => root(s.np).t === 'name'), (s) => s.np);
  return map(only(names(alt(some, name), conj), (x) => x.t === 'list' && x.op === 'and' && x.xs.some((y) => root(y).t !== 'name')), (np) => ({ np: { ...np, also: true } as NP, pl: true }));
});
/** refers a member or a student：和 by a member or a student 一样，就是把动词各说一遍。 */
const either: P<Sub> = rule('en.EITHER', () => {
  const one = map(only(np0, (s) => s.np.t === 'name' || (s.np.t === 'new' && !s.np.letter)), (s) => s.np);
  // a customer who is a member or a student：a student 接着 is a member 说；另起一样，意思也还是这个
  const open = (c: Ctx, x: NP): boolean => {
    const rel = x.t === 'new' ? x.rel : undefined;
    const last = rel?.t === 'and' || rel?.t === 'or' ? rel.xs.at(-1) : rel;
    return (last?.t === 'isa' && !last.neg) || (last?.t === 'pred' && !last.neg && !!c.lex.verb(c.lex.preds.get(last.pred)!, 'en').noun);
  };
  return (c, i) => map(only(names(one, conj), (x) => x.t === 'list' && x.op === 'or' && x.xs.some((y) => y.t === 'new') && !x.xs.slice(0, -1).some((y) => open(c, y))), sg)(c, i);
});
const np2: P<Sub> = alt(np, several, coord);
const object: P<Sub> = alt(np2, either);

/** 句式：固定的字对上，空位里放名词短语；skip 是从句里挖掉的那个空位。 */
function pattern(parts: Part[], skip?: number, loose = false): P<NP[]> {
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
          const plain = loose ? N('pl')(c, s.i).map((h) => ({ v: { np: { t: 'any', ...h.v, banned: true } as NP, pl: true }, i: h.i })) : [];
          for (const h of p.slot === skip ? [{ v: sg({ t: 'gap2' }), i: s.i }] : [...object(c, s.i), ...plain]) {
            const args = [...s.args];
            args[p.slot] = h.v.np;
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

/** 用户定义的动词和性质。 */
const verb = (form: VForm, skip?: 'one'): P<Cond> => eachPred('en', (p, v) => {
  const slots = skip ? p.places.map((_, k) => k).slice(1) : [undefined];
  return slots.flatMap((k) => {
    const out: P<Cond>[] = [];
    const yes = inflect(v, form);
    const order = mention(v.parts);
    if (yes) out.push(map(pattern(yes, k), (args) => ({ t: 'pred', pred: p.id, args, ...order })));
    if (form === 'sg' || form === 'pl') {
      const no = inflect(v, isBe(v) ? AFTER_BE[form] : 'do');
      if (no) out.push(seq([kw(NOT[form][isBe(v) ? 'be' : 'do']), pattern(no, k)], (_, args) => ({ t: 'pred', pred: p.id, args, ...order, neg: true, loose: true })));
    }
    return out;
  });
});

/** must not place late orders、do not refund late orders：前面什么也没写，禁止的就是随便哪一个。 */
const unnamed = (form: 'base' | 'bases'): P<Cond> => rule(`en.UNNAMED.${form}`, () => eachPred('en', (p, v) => {
  const yes = inflect(v, form);
  return yes ? [map(only(pattern(yes, undefined, true), (args) => args.some((x) => x.t === 'any' && x.banned)), (args): Cond => ({ t: 'pred', pred: p.id, args, ...mention(v.parts) }))] : [];
}));

const COMPARE: [string, Op][] = [
  ...SYMBOLS,
  ['at most', '<='], ['at least', '>='], ['more than', '>'], ['less than', '<'], ['fewer than', '<'], ['exactly', '='],
  ['greater than or equal to', '>='], ['more than or equal to', '>='], ['less than or equal to', '<='], ['greater than', '>'], ['higher than', '>'], ['lower than', '<'], ['smaller than', '<'], ['no more than', '<='], ['no less than', '>='], ['equal to', '='],
  ['on or before', '<='], ['on or after', '>='], ['before', '<'], ['after', '>'], ['later than', '>'], ['earlier than', '<'], ['no later than', '<='], ['no earlier than', '>='],
];

/** before、later than：说的是日子。 */
const dated = (w: string): { when?: 'date' } => (/before|after|later|earlier/.test(w) ? { when: 'date' } : {});

/** placed by Ann：被动句说出了是谁，就和 Ann places 是一回事。先说的是订单，后说的是她。 */
const passive: P<Cond> = rule('en.PASSIVE', () => {
  // by Ann or by a member
  const one = alt(map(only(np1, (s) => s.np.t === 'name'), (s) => s.np), seq([A, N('sg')], (_, n): NP => ({ t: 'new', ...n })));
  const doer = map(only(np1, (s) => !['lit', 'const', 'you'].includes(root(s.np).t)), (s) => s.np);
  const neither = map(only(several, (s) => s.np.t === 'list' && !!s.np.none), (s) => s.np);
  const both = map(only(several, (s) => s.np.t === 'list' && s.np.all === 'both'), (s) => s.np);
  const by = seq([kw('by'), alt(doer, neither, both, names(one, seq([conj, opt(kw('by'))], (o) => o)))], (_, x) => x);
  return eachPred('en', (p, v) => {
    const [first, object, ...rest] = v.parts;
    if (isBe(v) || !('lit' in first) || !object || !('slot' in object)) return [];
    const [head, ...tail] = first.lit.split(' ');
    const others = rest.flatMap((x) => ('slot' in x ? [x.slot] : []));
    const say = (doer: NP, args: NP[], order: number[]): Cond => ({
      t: 'pred', pred: p.id, args: openGap([doer, ...args.slice(1)]), ...(root(doer).t === 'each' && { own: true }), order: [object.slot, ...order],
    });
    return past(head).flatMap((w) => {
      const verb: Part = { lit: [w, ...tail].join(' ') };
      // 对不上就悄悄走开：过去分词的拼法有拿不准的，不拿去提示
      const here = (p: P<Cond>): P<Cond> => (c, i) => (match(c.toks, i, pieces((verb as { lit: string }).lit)) < 0 ? [] : p(c, i));
      return [
        here(seq([pattern([verb, object, ...rest], object.slot), by], (args, doer) => say(doer, args, [...others, 0]))),
        // offered by Marina to Ann
        ...(rest.length ? [here(seq([pattern([verb, object], object.slot), by, pattern(rest)], (args, doer, more) => say(doer, args.map((x, i) => x ?? more[i]).concat(more.slice(args.length)), [0, ...others])))] : []),
      ];
    });
  });
});

/** 系词句：比较、相等、属于某一种。 */
const copula = (form: VForm): P<Cond> => {
  const be = BE[form];
  if (be === null) return () => [];
  const body: P<Cond> = alt<Cond>(
    ...COMPARE.map(([w, op]) => seq([kw(w), np], (_, b): Cond => ({ t: 'cmp', op, a: { t: 'gap' }, b: b.np, ...dated(w) }))),
    // is more than O1's total and O2's total
    ...COMPARE.map(([w, op]) => seq([kw(w), names(map(np1, (s) => s.np), conj)], (_, b): Cond => ({ t: 'cmp', op, a: { t: 'gap' }, b, ...dated(w) }))),
    // is at least 10 SGD more than O2's total。
    // at least 10 SGD less than O2's total：至少少 10，还是不低于“比它少 10”的那个数？
    ...([(limit, more, by, x) => beyond(limit, more, by, x), (limit, more, by, x) => { const c = more || limit === '=' ? null : beyond('=', false, by, x); return c && { ...c, op: limit } as Cond; }] as ((...a: Parameters<typeof beyond>) => Cond | null)[]).map((f) =>
      only(seq([LIMIT, literal, MORE, kw('than'), map(np1, (s) => s.np)], (limit, by, { more, when }, _, x) => { const c = f(limit, more, by, x); return c && when ? ({ ...c, when } as Cond) : c; }), (c) => c !== null) as P<Cond>),
    map(only(np2, (s) => definite(s.np)), (b): Cond => ({ t: 'cmp', op: '=', a: { t: 'gap' }, b: b.np, ...(!be && { tacit: true }) })),
    isPlural(form)
      ? map(only(noun('pl'), (n) => !n.prop), (n): Cond => ({ t: 'isa', a: { t: 'gap' }, kind: n.kind }))
      : seq([A, only(noun('sg'), (n) => !n.prop)], (_, n): Cond => ({ t: 'isa', a: { t: 'gap' }, kind: n.kind })),
    passive,
    // is a damaged order / are customers who refer Ann
    isPlural(form) ? map(only(N('pl'), (n) => !!n.rel), described) : seq([A, only(N('sg'), (n) => !!n.rel)], (_, n) => described(n)),
  );
  if (!be) return body;
  const yes = seq([kw(be), body], (_, c) => c);
  return form === 'base' || form === 'bases' ? yes : alt(yes, seq([kw(`${be} not`), body], (_, c): Cond => ({ ...negate(c)!, loose: true })));
};

/** a total of more than 100 SGD：总额超过 100。 */
const amount: P<Cond> = rule('en.AMOUNT', () => {
  const cmp = (attr: Id, op: Op, b: NP): Cond => ({ t: 'cmp', op, a: { t: 'attr', attr, of: { t: 'gap' } }, b });
  return bind(seq([A, attrNoun('sg'), kw('of')], (_, attr) => attr), (attr) => {
    const limits = alt(...COMPARE.map(([w, op]) => seq([kw(w), np], (_, s) => cmp(attr, op, s.np))));
    return alt(
      map(only(np, (s) => definite(s.np)), (s) => cmp(attr, '=', s.np)),
      limits,
      // a total of at least 5 SGD and at most 10 SGD
      seq([limits, kw('and'), limits], (a, _, b): Cond => ({ t: 'and', xs: [a, b], joint: true })),
    );
  });
});
const having = (form: VForm): P<Cond> => {
  if (form === 'be' || form === 'bes') return () => [];
  const have = form === 'sg' ? 'has' : 'have';
  const has = (attr: Id, neg?: boolean): Cond => (neg ? { t: 'has', attr, of: { t: 'gap' }, neg } : { t: 'has', attr, of: { t: 'gap' } });
  return alt(
    seq([kw(have), A, attrNoun('sg')], (_, __, a) => has(a)),
    seq([kw(`${have} no`), attrNoun('sg')], (_, a) => has(a, true)),
    seq([kw(have), amount], (_, c) => c),
    // has at most 2 patients who stay in the ward：两者是什么关系，后面说了
    seq([kw(have), only(np0, (s) => ['count', 'none', 'new', 'any'].includes(s.np.t) && pointing(s.np))], (_, s): Cond => ({ t: 'there', np: some1(s.np), own: true })),
    ...(form === 'sg' || form === 'pl' ? [seq([kw(`${NOT[form].do} have`), A, attrNoun('sg')], (_, __, a): Cond => ({ ...has(a, true), loose: true }))] : []),
  );
};

/** exceeds、equals、reaches：不用系词的比较。 */
const exceeding = (form: VForm): P<Cond> => {
  if (form === 'be' || form === 'bes') return () => [];
  const no = (w: string, op: Op) => (form === 'sg' || form === 'pl' ? [seq([kw(`${NOT[form].do} ${w}`), np], (_, b): Cond => ({ ...negate({ t: 'cmp', op, a: { t: 'gap' }, b: b.np })!, loose: true }))] : []);
  // the total > 100 SGD
  const signs = form === 'sg' || form === 'pl' ? SYMBOLS.map(([w, op]) => seq([kw(w), np], (_, b): Cond => ({ t: 'cmp', op, a: { t: 'gap' }, b: b.np }))) : [];
  return alt(...signs, ...([['exceed', '>'], ['equal', '='], ['reach', '>=']] as const).flatMap(([w, op]) => [seq([kw(form !== 'sg' ? w : w === 'reach' ? 'reaches' : `${w}s`), np], (_, b): Cond => ({ t: 'cmp', op, a: { t: 'gap' }, b: b.np })), ...no(w, op)]));
};

const vp1 = (form: VForm): P<Cond> => rule(`en.VP1.${form}`, () => alt(verb(form), copula(form), having(form), exceeding(form)));
/**
 * “every order that is late and O1”里，O1 是另外一样东西，不是说这个订单“就是 O1”。
 * “approved by 2 managers or Eve”也一样：后面的 Eve 接着 by，不是说订单就是她。
 */
const apposed = (c: Cond): boolean => (c.t === 'and' || c.t === 'or' || c.t === 'mixed') && c.xs.some((x, i) => {
  const before = c.xs[i - 1];
  if (!i || x.t !== 'cmp' || x.op !== '=') return false;
  // must not be a member or Bob and Ann：连着两个名字也一样
  const named = x.b.t === 'name' || x.b.t === 'ref' || (x.b.t === 'list' && !!x.tacit);
  if (before.t === 'cmp') return false;
  if (before.t === 'pred' && before.args.length > 1) return named || x.b.t === 'attr';
  // is late or O2：是说它就是 O2，还是说 O2 也延误？
  return named && (c.t !== 'or' || !!x.tacit);
});
/** does not place O1 or refer Bob / is not damaged or late：后面的动词没有自己的 not，前面那个管不管得到，有两说。 */
const parallel = (form: VForm): P<Cond> => only(chain(vp1(form), conj), (c) => (c.t === 'and' || c.t === 'or') && !apposed(c));
const under = (form: 'sg' | 'pl', aux: 'be' | 'do'): P<Cond> =>
  seq([kw(NOT[form][aux]), only(parallel(aux === 'be' ? AFTER_BE[form] : 'do'), (c) => deniable((c as { xs: Cond[] }).xs[0]))], (_, c) => ({ ...c, xs: (c as { xs: Cond[] }).xs.map((x, i) => (i ? x : negate(x)!)), spread: 1 }) as Cond);
/** is late and refundable、is not damaged and not refundable：系词说一次就够。 */
const together = (form: 'sg' | 'pl' | 'base' | 'bases'): P<Cond> => {
  const after = AFTER_BE[form];
  const item = alt(vp1(after), seq([kw('not'), only(vp1(after), (c) => !!negate(c))], (_, c) => negate(c)!));
  // “more than 100 SGD and 200 SGD”里的 200 跟着 more than，不是“等于 200”
  const stray = (c: Cond, i: number, xs: Cond[]) => i > 0 && c.t === 'cmp' && c.op === '=' && xs.slice(0, i).some((x) => x.t === 'cmp' && x.op !== '=' && x.op !== '!=');
  return seq([kw(BE[form]!), only(chain(item, conj), (c) => c.t === 'mixed' || ((c.t === 'and' || c.t === 'or') && !c.xs.some(stray) && !apposed(c)))], (_, c) => spread(c));
};
/** 能直接加“不”的半句。 */
const deniable = (c: Cond): boolean => !!negate(c);
/** is both damaged and late / is neither damaged nor late / neither places O1 nor refers Ann */
const pairs = (form: 'sg' | 'pl' | 'base' | 'bases'): P<Cond> => {
  const after = AFTER_BE[form];
  const neither = (f: VForm) => seq([kw('neither'), many(only(vp1(f), (c) => !!negate(c)), kw('nor'))], (_, xs): Cond => ({ t: 'and', xs: xs.map((x) => negate(x)!) }));
  return alt(
    seq([kw(BE[form]!), kw('both'), only(parallel(after), (c) => c.t === 'and' && c.xs.every(deniable))], (_, __, c): Cond => ({ ...c, joint: true })),
    seq([kw('both'), only(parallel(form), (c) => c.t === 'and')], (_, c): Cond => ({ ...c, joint: true })),
    seq([kw(BE[form]!), neither(after)], (_, c) => c),
    // is not both damaged and refundable
    ...(form === 'sg' || form === 'pl' ? [seq([kw(NOT[form].be), kw('both'), only(parallel(after), (c) => c.t === 'and')], (_, __, c): Cond => ({ t: 'or', xs: (c as { xs: Cond[] }).xs.map((x) => negate(x)!) }))] : []),
    neither(form),
  );
};
/** (be) both damaged and late */
const twofold = (form: 'base' | 'bases'): P<Cond & { t: 'and' }> => {
  const and = (f: VForm) => only(parallel(f), (c) => c.t === 'and') as P<Cond & { t: 'and' }>;
  return alt(seq([kw(BE[form]!), kw('both'), and(AFTER_BE[form])], (_, __, c) => c), seq([kw('both'), and(form)], (_, c) => c));
};
/** Is O1 both damaged and late? / Is O1 damaged and not late? */
const asked = (form: 'be' | 'bes' | 'do'): P<Cond> => alt(
  seq([kw('both'), only(parallel(form), (c) => c.t === 'and')], (_, c): Cond => ({ ...c, joint: true })),
  only(chain(alt(vp1(form), map(only(seq([kw('not'), vp1(form)], (_, c) => negate(c)), Boolean), (c): Cond => c!)), conj), (c) => (c.t === 'and' || c.t === 'or') && !isNeg(c.xs[0]) && c.xs.some(isNeg)),
);
/** is a member or a student and refers Ann：先算哪个？ */
const knotted = (form: 'sg' | 'pl' | 'base' | 'bases'): P<Cond> =>
  only(map(chain(alt(vp1(form), rule(`en.TOGETHER.${form}`, () => only(together(form), (c) => c.t !== 'mixed'))), conj), tangled), (c) => c !== null) as P<Cond>;
const vp = (form: VForm): P<Cond> => rule(`en.VP.${form}`, () => alt(
  only(chain(vp1(form), conj), (c) => !apposed(c)),
  ...(form === 'be' || form === 'bes' || form === 'do' ? [asked(form)] : []),
  ...(form === 'sg' || form === 'pl' || form === 'base' || form === 'bases' ? [together(form), pairs(form), knotted(form)] : []),
  ...(form === 'sg' || form === 'pl' ? [under(form, 'be'), under(form, 'do')] : []),
  // checks a patient with an age of …：说的也可能是去检查的那位
  seq([vp1(form), kw('with'), amount], (a, _, b): Cond => ({ t: 'and', xs: [a, b], joint: true, with: true })),
));

/** 宾语被挖空的从句：Ann places __。 */
const gapped = (form: VForm): P<Cond> => rule(`en.GAP.${form}`, () => verb(form, 'one'));
const withSubject = (c: Cond, subj: NP): Cond => (c.t === 'pred' ? { ...c, args: openGap([subj, ...c.args.slice(1)]), ...(root(subj).t === 'each' && { own: true }) } : c);

/**
 * 两个从句叠着，中间什么也没有：that Ann places that is late。
 * 前一个从句以名词收尾时，后一个就挂在那个名词上（a customer who refers a customer who …），没有人会挂到外面去。
 */
const next: P<string> = (c, i) => (c.toks.slice(Math.max(0, i - 3), i).some((_, k) => { const at = Math.max(0, i - 3) + k; return (['sg', 'pl'] as const).some((n) => c.lex.nouns('en', n, c.toks, at).some((h) => h.i === i)); }) ? [] : [{ v: '', i }]);
function rel(n: 'sg' | 'pl'): P<Cond> {
  return rule(`en.REL.${n}`, () => {
    // every customer who places an order who is late：前面说到过人，who 说的就只能是人，挂到订单上不算
    const person = (c: Ctx, i: number): boolean => c.toks.slice(0, i).some((_, k) => c.lex.nameWords(c.toks, k).some((h) => c.lex.animate(c.lex.names.get(h.v)!.kind)) || (['sg', 'pl'] as const).some((n) => c.lex.nouns('en', n, c.toks, k).some((h) => c.lex.animate(h.v.kind))));
    const people = words('who', 'whom');
    const who: P<true | undefined> = alt(map(words('that', 'which'), () => undefined), (c, i) => people(c, i).map((h) => ({ v: person(c, i) ? true : undefined, i: h.i })));
    const named = (w: true | undefined, c: Cond): Cond => (w ? { ...c, who: true } : c);
    const chainOf: P<(np: NP) => NP> = map(many(attrNoun('sg'), kw("'s")), (as) => (np: NP) => as.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), np));
    // that a member or a student places
    const some = alt(map(only(np1, (s) => s.np.t === 'name'), (s) => s.np), seq([A, N('sg')], (_, n): NP => ({ t: 'new', ...n })));
    const mixed = map(only(names(some, conj), (x) => x.t === 'list' && x.xs.some((y) => y.t !== 'name')), (x): Sub => ({ np: x, pl: x.t === 'list' && x.op === 'and' }));
    // a file that you edit：你做的事是一步，不是一种状态
    const clauseWithout = bind(alt(able(np1), several, mixed), (s) => map(gapped(s.pl ? 'pl' : 'sg'), (c) => withSubject(c, s.np)));
    // every order that Ann places and Bob places：两人都有份的，还是有一人就算？
    const both = (c: Cond): Cond => {
      const xs = c.t === 'and' ? c.xs : [];
      const [a] = xs;
      const gap = (x: Cond) => (x.t === 'pred' && !x.neg ? x.args.findIndex((y) => y.t === 'gap') : -1);
      return a?.t === 'pred' && gap(a) > 0 && xs.every((x) => x.t === 'pred' && x.pred === a.pred && gap(x) === gap(a)) ? ({ ...c, either: 'list-both' } as Cond) : c;
    };
    // 每一段都有自己的 that、whose，段里的 or 就不会和段外的 and 混
    const unit = (c: Cond): Cond => (c.t === 'and' || c.t === 'or' ? { ...c, joint: true } : c);
    const one = alt<Cond>(
      seq([who, vp(n)], (w, c) => named(w, unit(c))),
      seq([who, clauseWithout], (w, c) => named(w, c)),
      seq([kw('whose'), chainOf, vp1('sg')], (_, of, c) => fill(c, of({ t: 'gap' }))),
      // whose total is at least 5 SGD and at most 10 SGD：is 只说一次，后面几项说的都是总额
      seq([kw('whose'), chainOf, alt(together('sg'), under('sg', 'be'), pairs('sg'))], (_, of, c) => unit({ ...c, xs: (c as { xs: Cond[] }).xs.map((x) => fill(x, of({ t: 'gap' }))) } as Cond)),
      // whose buyer refers Ann and is late：后半句说的是买家，还是订单？
      seq([kw('whose'), chainOf, parallel('sg')], (_, of, c) => unit({ ...c, xs: (c as { xs: Cond[] }).xs.map((x) => fill(x, of({ t: 'gap' }))) } as Cond)),
      seq([kw('whose'), chainOf, parallel('sg')], (_, of, c) => ({ ...c, xs: (c as { xs: Cond[] }).xs.map((x, i) => (i ? x : fill(x, of({ t: 'gap' })))) }) as Cond),
      // an order with a total of more than 100 SGD
      seq([kw('with'), amount], (_, c): Cond => ({ ...c, with: true, ...(n === 'pl' && { pile: 'with' }) })),
      passive,
      seq([kw('not'), passive], (_, c): Cond => ({ ...negate(c)!, loose: true })),
      // placed by a member that is late：that 说的可能是前面那个订单，不是会员
      seq([passive, who, vp(n)], (a, w, b): Cond => ({ t: 'and', xs: [a, named(w, b)] })),
      // that Ann places and is late、placed by Ann and is late：后半句没有另起 that，说的也可能是外面那一个
      bind(alt(seq([who, clauseWithout], (_, c) => c), passive), (a) => seq([alt(map(kw('and'), () => 'and' as const), map(kw('or'), () => 'or' as const)), vp1(n)], (t, b): Cond => ({ t, xs: [a, b] }))),
      // that Ann places or Bob places
      seq([who, only(chain(clauseWithout, conj), (c) => c.t === 'and' || c.t === 'or')], (_, c) => both(c)),
    );
    // “every order Ann places”：that 可以不说，但只能说一项，不然接到哪里就看不清了
    const linked = map(chain(one, conj), (c) => tangled(c, (x) => x.t !== 'cmp') ?? c);
    // that Ann places that is late：两个从句叠着，都要成立
    const stacked = map(only(many(linked, next), (xs) => xs.length > 1), (xs): Cond => tangled({ t: 'and', xs }, (x) => x.t !== 'cmp') ?? { t: 'and', xs, joint: true });
    // a customer who refers a customer with a limit of …：with 说的也可能是外面那一位
    const outer = seq([linked, kw('with'), amount], (a, _, b): Cond => ({ t: 'and', xs: [a, b], joint: true, with: true }));
    return map(alt(linked, stacked, clauseWithout, outer), both);
  });
}

const subject = (s: Sub) => s.np.t !== 'you';
/** 当得了主语的；“你”只在问句里当得了。 */
const able = (p: P<Sub>): P<Sub> => (c, i) => p(c, i).filter((h) => c.yours || subject(h.v));
const clause: P<Cond> = rule('en.CLAUSE', () => bind(able(np2), (s) => map(vp(s.pl ? 'pl' : 'sg'), (c) => fill(c, s.np))));

function S_(c: Ctx, i: number) { return S(c, i); }
const some = (s: Sub) => s.np.t === 'new' || s.np.t === 'none' || s.np.t === 'count';
const there: P<Cond> = alt(
  seq([kw('there is'), only(np0, (s) => some(s) && !s.pl)], (_, s): Cond => ({ t: 'there', np: s.np })),
  seq([kw('there are'), only(np0, (s) => some(s) && s.pl)], (_, s): Cond => ({ t: 'there', np: s.np })),
);

/** 别的句式放不下时：for every shop A, … / there are at least 2 shops A such that … */
const such: P<Cond> = alt<Cond>(
  seq([kw('for every'), noun('sg'), letter, opt(suchThat), kw(','), S_], (_, noun, letter, when, __, body) => ({ t: 'such', all: true, noun, letter, ...(when && { when }), body })),
  seq([words('there is a', 'there is an'), noun('sg'), letter, kw('such that'), S_], (_, noun, letter, __, body) => ({ t: 'such', op: '>=', n: '1', noun, letter, body })),
  seq([kw('there is no'), noun('sg'), letter, kw('such that'), S_], (_, noun, letter, __, body) => ({ t: 'such', op: '<=', n: '0', noun, letter, body })),
  bind(seq([words('there are', 'there is'), quantity], (_, q) => q), (q) => seq([alt(noun('pl'), noun('sg')), letter, kw('such that'), S_], (noun, letter, _, body): Cond => ({ t: 'such', ...q, noun, letter, body }))),
);
/** 括号里自成一组：the order is late and (the order is damaged or …)。 */
const group: P<Cond> = seq([kw('('), only(S_, (c) => c.t === 'and' || c.t === 'or' || c.t === 'such'), kw(')')], (_, c) => c);
const S1: P<Cond> = rule('en.S1', () => alt(clause, there, such, group, block));
const S: P<Cond> = rule('en.S', () => chain(S1, conj));
const block: P<Cond> = rule('en.BLOCK', () => {
  const list = bullets(S, [',', ';']);
  const head = (w: string, t: 'and' | 'or' | 'nor') => seq([words(`${w} of these hold`, `${w} of these holds`), kw(':'), list], (_, __, xs): Cond => ({ t, xs, boxed: true }));
  return alt(head('all', 'and'), head('any', 'or'), head('none', 'nor'));
});

type Concl = RuleAst['then'][number];
const act = (form: 'base'): P<Cond> => only(verb(form), (c) => c.t === 'pred');
const you: NP = { t: 'you' };
const isAction = (c: Ctx, x: Cond) => x.t === 'pred' && c.lex.preds.get(x.pred)!.action;
const actions = (p: P<Cond>, bare?: 'en'): P<Concl> => (c, i) => p(c, i).filter((h) => isAction(c, h.v)).map((h) => ({ v: { mode: 'do', c: fill(h.v, you), ...(bare && { bare }) }, i: h.i }));
const order: P<Concl> = alt(
  actions(alt(act('base'), seq([kw('do not'), alt(act('base'), unnamed('base'))], (_, x) => negate(x)!)), 'en'),
  actions(alt(seq([kw('you must'), act('base')], (_, x) => x), seq([kw('you must not'), alt(act('base'), unnamed('base'))], (_, x) => negate(x)!))),
);

const andSep = alt(kw('and'), seq([kw(','), kw('and')], () => ''));
/** must place O1 and must not refer Ann：一个主语，几条要求 */
const duties = (f: VForm): P<Concl> => map(
  only(many(alt(seq([MUST, vp1(f)], (_, c) => ({ c, not: false })), map(only(seq([MUST_NOT, vp1(f)], (_, c) => ban(c)), Boolean), (c) => ({ c: c!, not: true }))), andSep), (xs) => xs.length > 1),
  (xs): Concl => ({ mode: 'must', ...(xs.every((x) => x.not) && { not: true }), c: { t: 'and', xs: xs.map((x) => x.c) } }),
);
const must: P<Concl> = alt(
  bind(only(np2, (s) => subject(s) && root(s.np).t !== 'none'), (s) => alt(
    seq([MUST, vp(s.pl ? 'bases' : 'base')], (_, c): Concl => ({ mode: 'must', c: fill(c, s.np) })),
    map(duties(s.pl ? 'bases' : 'base'), (x): Concl => ({ ...x, c: fill(x.c, s.np) })),
    seq([MUST_NOT, only(alt(vp1(s.pl ? 'bases' : 'base'), unnamed(s.pl ? 'bases' : 'base')), deniable)], (_, c): Concl => ({ mode: 'must', not: true, c: fill(negate(c)!, s.np) })),
    // must not place orders or refer a member：禁止的话里名词可以光着，样样都不许
    seq([MUST_NOT, only(chain(alt(vp1(s.pl ? 'bases' : 'base'), unnamed(s.pl ? 'bases' : 'base')), conj), (c) => c.t === 'or' && c.xs.every((x) => !!negate(x)))], (_, c): Concl => ({ mode: 'must', not: true, c: fill({ t: 'and', xs: (c as { xs: Cond[] }).xs.map((x) => negate(x)!) }, s.np) })),
    // must not be both damaged and late：不许两样都有
    seq([MUST_NOT, only(twofold(s.pl ? 'bases' : 'base'), (c) => c.xs.every(deniable))], (_, c): Concl => ({ mode: 'must', not: true, c: fill({ t: 'or', xs: c.xs.map((x) => negate(x)!) }, s.np) })),
    // must not be damaged and refundable：两样都不许，还是不许都……？
    seq([MUST_NOT, only(alt(only(together(s.pl ? 'bases' : 'base'), (c) => c.t !== 'mixed'), parallel(s.pl ? 'bases' : 'base')), (c) => (c as { xs: Cond[] }).xs.every(deniable))], (_, c): Concl => {
      // must not be damaged or late：两样都不许
      const xs = (c as { xs: Cond[] }).xs.map((x) => negate(x)!);
      return { mode: 'must', not: true, c: fill(c.t === 'or' ? { t: 'and', xs } : { ...(c as Cond & { t: 'and' }), xs, either: 'list-not' }, s.np) };
    }),
  )),
  // No order may be damaged and late：两样都不许，还是不许两样都有？
  seq([only(np2, (s) => { const r = root(s.np); return r.t === 'none' || (r.t === 'list' && !!r.none); }), kw('may'), alt(map(vp('base'), (c): Cond => (c.t === 'and' && !c.joint ? { ...c, either: 'list-not' } : c)), unnamed('base'), only(chain(alt(vp1('base'), unnamed('base')), conj), (c) => c.t === 'or'))], (s, _, c): Concl => ({ mode: 'must', not: true, may: true, c: fill(c, s.np) })),
  // No more than 5 orders may be late：至多 5 个
  bind(only(np0, (s) => s.np.t === 'count' && ['<=', '<'].includes(s.np.op)), (s) => seq([kw('may'), vp(s.pl ? 'bases' : 'base')], (_, c): Concl => ({ mode: 'must', may: true, c: fill(c, s.np) }))),
  // No customer must …：只是说没有这个要求
  seq([only(np1, (s) => root(s.np).t === 'none'), alt(MUST, MUST_NOT), vp('base')], (s, _, c): Concl => ({ mode: 'must', idle: true, c: fill(c, s.np) })),
  seq([kw('there must be'), only(np0, some)], (_, s): Concl => ({ mode: 'must', c: { t: 'there', np: s.np } })),
  seq([kw('there must not be'), only(np0, (s) => !!without(s.np))], (_, s): Concl => ({ mode: 'must', c: { t: 'there', np: without(s.np)! } })),
  seq([kw('it must hold that'), S_], (_, c): Concl => ({ mode: 'must', c })),
);

/** then for every customer B, … */
const forEvery: P<Concl> = seq([kw('for every'), noun('sg'), letter, opt(suchThat), kw(','), alt((c: Ctx, i: number) => concl(c, i), (c: Ctx, i: number) => map(orClaim, ([x]) => x)(c, i))], (_, noun, letter, when, __, x) => ({ mode: x.mode, c: { t: 'such', all: true, noun, letter, ...(when && { when }), body: x.c } }));
const concl: P<Concl> = rule('en.CONCL', () => alt(forEvery, map(alt(clause, there, only(such, (c) => c.t === 'such' && !c.all)), (c): Concl => ({ mode: 'is', c })), map(block, (c): Concl => ({ mode: 'is', c })), must, order));
/** “A or B”不能断言，但要读得懂，才说得出为什么不能。 */
const orClaim: P<Concl[]> = map(only(S, (c) => c.t === 'or' || c.t === 'mixed'), (c) => [{ mode: 'is', c }]);
const concls = alt(many(concl, andSep), orClaim);
const unless = seq([opt(kw(',')), kw('unless'), S], (_, __, c) => c);

const after: P<Cond[]> = (() => {
  // After you refund no order：什么也没做，不是一步
  const done: P<Cond> = (c, i) => act('base')(c, i).filter((h) => isAction(c, h.v) && !(h.v as Extract<Cond, { t: 'pred' }>).args.some((x) => root(x).t === 'none')).map((h) => ({ v: { ...fill(h.v, you), done: true } as Cond, i: h.i }));
  return seq([kw('after you'), many(done, kw('and')), kw(',')], (_, xs) => xs);
})();
const lead: P<{ all?: NP[]; after?: Cond[]; if?: Cond; unless?: Cond; early?: boolean }> = (() => {
  const each = alt(
    map(only(np0, (s) => s.np.t === 'each'), (s) => s.np),
    seq([kw('every'), noun('sg'), letter, opt(rel('sg'))], (_, noun, letter, rel): NP => ({ t: 'new', noun, letter, ...(rel && { rel }) })),
  );
  const all = seq([kw('for'), many(each, words('and', ',')), kw(',')], (_, xs) => xs);
  // “除非”也可以说在前面：If A, unless B, then C / Unless B, C
  const ifs = seq([kw('if'), S, opt(seq([kw(','), kw('unless'), S], (_, __, c) => c)), words(', then', 'then', ',', ':')], (_, c, u) => ({ c, u }));
  const but = seq([opt(kw(',')), kw('unless'), S, kw(',')], (_, __, c) => c);
  return map(only(seq([opt(all), opt(after), opt(ifs), opt(but)], (all, after, i, u) => ({ all, after, i, u })), (x) => !(x.i?.u && x.u)), ({ all, after, i, u }) => {
    const no = i?.u ?? u;
    return { ...(all && { all }), ...(after && { after }), ...(i && { if: i.c }), ...(no && { unless: no }), ...(u && !i && { early: true }) };
  });
})();

/** No order may be refundable if the order is late：说的是每一个那样的订单，都不。 */
function eachOf(x: Concl, when: Cond, all: NP[]): Concl {
  const { c } = x;
  const s = c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : c.t === 'apply' ? c.subj : undefined;
  const no = s && root(s);
  if (!s || no?.t !== 'none' || !JSON.stringify(when).includes(`{"t":"ref","noun":${JSON.stringify(no.noun)}}`)) return x;
  const it = reroot(s, { t: 'ref', noun: no.noun });
  // may be damaged or late：两样都不；may be damaged and late：两样都不，还是不许两样都有，留给后面去分
  const each = c.t === 'apply' && (c.body.t === 'and' || c.body.t === 'or') ? c.body.xs.map(negate) : [];
  const not = c.t === 'pred' ? negate({ ...c, args: [it, ...c.args.slice(1)] })
    : c.t === 'has' ? negate({ ...c, of: it })
    : c.t !== 'apply' ? negate({ ...c, a: it } as Cond)
    : each.length && each.every((y) => y !== null) ? { ...c, subj: it, body: { ...c.body, t: c.body.t === 'or' || !(c.body as { joint?: true }).joint ? 'and' : 'or', xs: each } as Cond } : null;
  if (!not) return x;
  all.push({ t: 'each', noun: no.noun, ...(no.rel && { rel: no.rel }) });
  const { may: _, ...rest } = x;
  return { ...rest, c: not };
}
/** After you refund an order, thank the buyer if the buyer is a member：条件写在最后。 */
const tailed: P<RuleAst> = (ctx, i) => seq([opt(after), concls, opt(kw(',')), kw('if'), S, opt(unless)], (done, then, _, __, c, u): RuleAst => {
    const all: NP[] = [];
    const back = pointed([c, u], (a, b) => ctx.lex.overlap(a.kind, b.kind));
    const out = then.map((y) => {
      const x = eachOf(y, c, all);
      // Refund an order if the order is late：后面指回来的，才是对每一个说的。Ann must place an order if O1 is late：有一个就行
      const h = ahead(x.c, back);
      all.push(...h.all);
      return { ...x, c: h.c };
    });
    return { t: 'rule', ...(all.length && { all }), ...(done && { after: done }), if: c, then: out, ...(u && { unless: u }), tail: true };
  })(ctx, i);
const statement: P<RuleAst> = alt<RuleAst>(
  // unless O1 is late, and Dan is a manager：后半句也可以是另一个结论。这棵树只用来说明它说不清
  seq([lead, concls, unless, kw(','), kw('and'), concls], (l, a, u, _, __, b): RuleAst => ({ t: 'rule', ...(l.if && { if: l.if }), then: [...a, ...b], unless: u, split: true })),
  map(only(seq([lead, concls, opt(unless)], (l, then, u) => ({ l, then, u })), (x) => !(x.l.unless && x.u)), ({ l: { early, ...l }, then, u }) => {
    // Unless an order is damaged, the order is late
    const h = early ? unlessFirst(l.unless!, then) : undefined;
    return { t: 'rule', ...l, ...(h?.all.length && { all: [...(l.all ?? []), ...h.all] }), then, ...(u ? { unless: u, last: true } : h && { unless: h.unless }) };
  }),
  // Refund O1 if Ann is a member, and O2 is late：后半句也可以是另一句话
  seq([opt(after), concls, opt(kw(',')), kw('if'), S, kw(','), kw('and'), only(concls, (xs) => xs[0].mode === 'is')], (done, a, _, __, c, ___, ____, b): RuleAst => ({ t: 'rule', ...(done && { after: done }), if: c, then: [...a, ...b], tail: true, split: true })),
  tailed,
);

/** 倒装：Is O1 refundable / Does Ann place O1。 */
const inverted: P<Cond> = rule('en.INV', () => {
  const ask = (aux: string, plural: boolean | null, form: VForm) =>
    seq([kw(aux), opt(kw('not')), only(np2, (s) => plural === null || s.pl === plural), opt(kw('not')), vp(form)], (_, isnt, s, no, c) => {
      // Isn't Ann a member?
      const not = isnt ?? no;
      // Is every order not damaged? 和陈述句一样，有两说
      const body = not ? negate(c) : c;
      return body && fill(not ? { ...body, loose: true } : body, s.np);
    });
  const one = only(alt<Cond | null>(
    ask('is', false, 'be'), ask('are', true, 'bes'), ask('does', false, 'do'), ask('do', true, 'do'),
    seq([kw('is there'), only(np0, (s) => some(s) && !s.pl)], (_, s): Cond => ({ t: 'there', np: s.np })),
    seq([kw('are there'), only(np0, (s) => some(s) && s.pl)], (_, s): Cond => ({ t: 'there', np: s.np })),
    seq([words('is there a', 'is there an'), noun('sg'), letter, kw('such that'), S_], (_, noun, letter, __, body): Cond => ({ t: 'such', op: '>=', n: '1', noun, letter, body })),
    seq([kw('are there'), quantity, noun('pl'), letter, kw('such that'), S_], (_, q, noun, letter, __, body): Cond => ({ t: 'such', ...q, noun, letter, body })),
  ), (c) => c !== null) as P<Cond>;
  return chain(one, alt(map(kw('and'), () => 'and' as const), map(kw('or'), () => 'or' as const)));
});

/** whose limit：有这个属性的是哪些人。 */
const whoseOwn: P<Sub> = (c, i) => (['sg', 'pl'] as const).flatMap((n) => attrNoun(n)(c, i).flatMap(({ v, i }) => {
  const { of } = c.lex.attrs.get(v)!;
  return c.lex.animate(of) ? [{ v: { np: { t: 'attr', attr: v, of: { t: 'which', noun: { kind: of } } } as NP, pl: n === 'pl' }, i }] : [];
}));
const question: P<AskAst> = (() => {
  const wh = (w: string, t: 'which' | 'howmany', n: 'sg' | 'pl') => seq([kw(w), N(n)], (_, x): Sub => ({ np: { t, ...x }, pl: n === 'pl' }));
  const open = (q: Sub, form: 'which' | 'howmany'): P<AskAst> => {
    const who = alt(np1, several);
    const put = (c: Cond, subj: NP): AskAst => ({ t: 'ask', form, c: c.t === 'pred' ? { ...c, args: [subj, ...c.args.slice(1)].map((a) => (a.t === 'gap2' ? q.np : a)) } : c });
    return alt(
      map(vp(q.pl ? 'pl' : 'sg'), (c): AskAst => ({ t: 'ask', form, c: fill(c, q.np) })),
      seq([kw('does'), only(who, (s) => !s.pl), opt(kw('not')), gapped('do')], (_, s, not, c) => put(not ? negate(c)! : c, s.np)),
      seq([kw('do'), only(who, (s) => s.pl), opt(kw('not')), gapped('do')], (_, s, not, c) => put(not ? negate(c)! : c, s.np)),
      seq([kw('is'), only(who, (s) => !s.pl), opt(kw('not')), gapped('be')], (_, s, not, c) => put(not ? negate(c)! : c, s.np)),
    );
  };
  const wide = (w: string, ask: 'which' | 'howmany'): P<AskAst> =>
    seq([kw(w), alt(seq([noun('pl'), letter, kw('are')], (noun, letter) => ({ noun, letter })), seq([noun('sg'), letter, kw('is')], (noun, letter) => ({ noun, letter }))), kw('such that'), S_], (_, { noun, letter }, __, body) => ({ t: 'ask', form: ask, c: { t: 'such', ask, noun, letter, body } }));
  return alt<AskAst>(
    seq([kw('is it so that'), S_], (_, c) => ({ t: 'ask', form: 'whether', c })),
    seq([kw('why is it so that'), S_], (_, c) => ({ t: 'ask', form: 'why', c })),
    wide('which', 'which'),
    wide('how many', 'howmany'),
    map(inverted, (c) => ({ t: 'ask', form: 'whether', c, ...(negative(c, true) && { not: true }) })),
    seq([kw('why'), inverted], (_, c) => ({ t: 'ask', form: 'why', c })),
    (c, i) => whoAsks(c, seq([kw('who'), vp('sg')], (_, x) => x)(c, i)),
    seq([words('what is', 'who is'), only(np, (s) => definite(s.np) || !!(root(s.np) as { whole?: unknown }).whole)], (_, s) => ({ t: 'ask', form: 'value', np: s.np })),
    // What orders are late? 和 which 是一回事
    bind(alt(...['which', 'what'].flatMap((w) => [wh(w, 'which', 'pl'), wh(w, 'which', 'sg')])), (q) => alt(open(q, 'which'), bind(itsOwn(q), (s) => open(s, 'which')))),
    bind(wh('how many', 'howmany', 'pl'), (q) => alt(open(q, 'howmany'), bind(itsOwn(q), (s) => open(s, 'howmany')))),
    // Whose limit is more than 5 SGD? 问的是人，才说 whose
    bind(seq([kw('whose'), whoseOwn], (_, x) => x), (s) => open(s, 'which')),
  );
})();

const answer: P<AnswerAst> = alt<AnswerAst>(
  map(kw('yes'), () => ({ t: 'answer', a: { t: 'yes' } })),
  map(kw('no'), () => ({ t: 'answer', a: { t: 'no' } })),
  map(kw('none'), () => ({ t: 'answer', a: { t: 'none' } })),
  map(literal, (v) => ({ t: 'answer', a: { t: 'lit', v } })),
  map(many((c, i) => c.lex.nameWords(c.toks, i), alt(kw(','), kw('and'), seq([kw(','), kw('and')], () => ''))), (ids) => ({ t: 'answer', a: { t: 'names', ids } })),
);

export function parse(c: Ctx, end: '.' | '?', afterAsk: boolean): Ast[] {
  if (end === '?') return (c.yours = true), whole(question, c);
  return [...(afterAsk ? whole(answer, c) : []), ...whole(statement, c)];
}

// ── 定义句 ─────────────────────────────────────────────────────────────

/** 句法骨架用的词，不能拿来当别的词的一部分。 */
const RESERVED = new Set('a an the every no not if then unless and or that who which whom whose must may there you every each'.split(' '));

/** linked：在“=”后面，说的是刚定义过的那个词，所以名字已经认得也没关系。 */
function define(t: Tok[], lex: Lexicon, linked = false): Draft | null {
  const is = (i: number, s: string) => match(t, i, pieces(s)) >= 0;
  const find = (s: string) => t.findIndex((_, i) => is(i, s));
  const raw = (a: number, b: number) => join(t.slice(a, b));
  /** A座、浙A：紧挨着汉字的字母是名字的一部分，不是冠词。 */
  const stuck = (i: number) => [[t[i - 1], t[i]], [t[i], t[i + 1]]].some(([x, y]) => x && y && x.b === y.a && (x.k === 'han') !== (y.k === 'han'));
  const art = (i: number) => t[i]?.k === 'word' && (t[i].s === 'a' || t[i].s === 'an') && !stuck(i);
  const isArt = art(0);

  /** [a,b) 这段词是一个新词。 */
  const fresh = (a: number, b: number): string => {
    if (b <= a) throw new Fault('cannot-read', { want: ['‹new word›'] }, a);
    // 用引号括起来的，整个是一个词
    if (b === a + 1 && t[a].k === 'text') return t[a].s;
    for (let i = a; i < b; i++) {
      if (t[i].k === 'punct' || t[i].k === 'text' || t[i].k === 'bullet' || (RESERVED.has(t[i].s) && !stuck(i))) throw new Fault('bad-word', { word: t[i].raw }, i);
    }
    return raw(a, b);
  };
  const kindAt = (i: number, n: 'sg' | 'pl' = 'sg') => lex.nouns('en', n, t, i).filter((h) => !h.v.prop).sort((x, y) => y.i - x.i)[0];
  const kindTo = (i: number, end: number, n: 'sg' | 'pl' = 'sg'): Id => {
    const h = lex.nouns('en', n, t, i).find((x) => x.i === end);
    if (!h) throw new Fault('undefined', { word: raw(i, end) || '?' }, i);
    if (h.v.prop) throw new Fault('prop-as-kind', { word: raw(i, end) }, i);
    return h.v.kind;
  };
  const unitTo = (i: number, end: number): Id => {
    const h = lex.unitWords('en', t, i).find((x) => x.i === end);
    if (!h) throw new Fault('undefined', { word: raw(i, end) }, i);
    return h.v;
  };
  /** 名字后面可以注明不规则的复数：A person (plural people) is … */
  const nounForm = (a: number, b: number): NounForm => {
    const p = t.findIndex((x, i) => i > a && i < b && x.s === '(');
    const word = fresh(a, p < 0 ? b : p);
    return { sg: word, pl: p >= 0 && is(p + 1, 'plural') ? raw(p + 2, b - 1) : plural(word) };
  };
  const names = (end: number): string[] => {
    const out: string[] = [];
    let from = 0;
    for (let i = 0; i <= end; i++) {
      if (i < end && (t[i].k === 'text' || (t[i].s !== ',' && t[i].s !== 'and'))) continue;
      // “Smith and Sons” 整个是一个名字
      if (i > from) out.push(i === from + 1 && t[from].k === 'text' ? t[from].s : fresh(from, i));
      from = i + 1;
    }
    return out;
  };

  const kindOf = find('is a kind of');
  if (kindOf > 0) {
    if (!isArt) throw new Fault('kind-article', { word: raw(0, kindOf) }, 0);
    // A late order is a kind of order：本来就说得出，再定义一遍，同一个说法就有两种意思了
    if (!linked && !t.slice(0, kindOf).some((x) => x.k === 'text') && np(new Ctx(t.slice(0, kindOf), lex), 0).some((h) => h.i === kindOf && h.v.np.t === 'new' && !!h.v.np.rel)) throw new Fault('sayable', { word: raw(1, kindOf) }, 1);
    return { d: 'kind', form: nounForm(1, kindOf), parent: kindTo(kindOf + 4, t.length) };
  }
  const oneOf = find('is one of');
  if (oneOf > 0 && isArt) {
    const from = oneOf + 3 + (t[oneOf + 3]?.s === ':' ? 1 : 0);
    const values: string[] = [];
    let a = from;
    // sales, research and development, admin：前后都有逗号的，中间的 and 是那一项自己的
    const last = t.findLastIndex((x) => x.s === ',' && x.k === 'punct');
    // paper and cardboard, lost or stolen：前面一项里带着 and，最后这个 or 就也可能是那一项自己的
    const inner = t.findIndex((x, i) => i >= from && i < last && (x.s === 'and' || x.s === 'or'));
    const tail = t.findIndex((x, i) => i > last && (x.s === 'and' || x.s === 'or'));
    if (inner >= 0 && tail > last + 1) throw new Fault('odd-word', { word: t[tail].raw }, tail);
    for (let i = from; i <= t.length; i++) {
      if (i < t.length && t[i].s !== ',' && ((t[i].s !== 'and' && t[i].s !== 'or') || i < last)) continue;
      if (i > a) values.push(i <= last && !(i === a + 1 && t[a].k === 'text') ? raw(a, i) : fresh(a, i));
      a = i + 1;
    }
    return { d: 'enum', form: nounForm(1, oneOf), values };
  }
  const unitAt = find('is a unit');
  if (unitAt > 0 && unitAt + 3 === t.length) {
    const w = fresh(isArt ? 1 : 0, unitAt);
    return { d: 'unit', form: { sg: w, pl: unitPlural(w) } };
  }
  if (t[0].k === 'num' && t[0].s === '1' && t[1]?.k === 'word') {
    const isAt = find('is');
    if (isAt > 1 && t[isAt + 1]?.k === 'num') {
      const w = fresh(1, isAt);
      return { d: 'unit', form: { sg: w, pl: unitPlural(w) }, n: exact(t[isAt + 1].s), base: unitTo(isAt + 2, t.length) };
    }
  }

  if (is(0, 'you can')) {
    if (is(2, 'look up the')) {
      const h = seq([attrNoun('sg'), kw('of'), A, noun('sg')], (attr, _, __, n) => ({ attr, n }))(new Ctx(t, lex), 5).find((x) => x.i === t.length && lex.isa(x.v.n.kind, lex.attrs.get(x.v.attr)!.of));
      if (!h) throw new Fault('undefined', { word: raw(5, t.length) }, 5);
      return { d: 'look', id: h.v.attr };
    }
    if (is(2, 'judge whether')) {
      const c = new Ctx(t.slice(4), lex);
      const got = whole(clause, c).find((x) => x.t === 'pred' && x.args.every((a) => a.t === 'new' && !a.rel) && !x.neg);
      if (!got || got.t !== 'pred') {
        // You can judge whether a volume is damaged：缺的是“damaged”这个词
        const n = art(4) ? kindAt(5) : undefined;
        if (n && is(n.i, 'is') && n.i + 1 < t.length) throw new Fault('undefined', { word: raw(n.i + 1, t.length), prop: n.v.kind }, n.i + 1);
        throw new Fault('undefined', { word: raw(4, t.length) }, 4);
      }
      return { d: 'judge', id: got.pred };
    }
    return verbDraft(2, YOU, true);
  }

  // A customer can …；Person A can …
  const canAt = find('can');
  // A user who owns a file can read the file：说的是许可，不是在定义一个叫 user who owns a file 的词
  if (canAt > 1 && isArt && !t.slice(0, canAt).some((x) => x.k === 'text') && N('sg')(new Ctx(t.slice(0, canAt), lex), 1).some((h) => h.i === canAt && !!h.v.rel)) throw new Fault('trap', { word: 'can', trap: TRAPS.en.find((x) => x.words.includes('can'))! }, canAt);
  if (canAt > 0 && !['if', 'every', 'for', 'after', 'the', 'no', 'not', 'there', 'all', 'only', 'any', 'each'].includes(t[0].s)) {
    const lettered = !isArt && t[canAt - 1].k === 'word' && /^[A-Z]$/.test(t[canAt - 1].raw);
    if (!isArt && !lettered) throw new Fault('can-article', { word: raw(0, canAt) }, 0);
    const kind = kindTo(isArt ? 1 : 0, canAt - (lettered ? 1 : 0));
    if (is(canAt, 'can have') && art(canAt + 2)) return attrDraft(canAt + 3, kind, false);
    return verbDraft(canAt + 1, { k: 'obj', kind }, false, lettered ? t[canAt - 1].raw : undefined);
  }
  if (isArt) {
    const hasAt = find('has');
    const kind = hasAt > 1 && art(hasAt + 1) ? lex.nouns('en', 'sg', t, 1).find((h) => h.i === hasAt) : undefined;
    if (kind) {
      if (kind.v.prop) throw new Fault('prop-as-kind', { word: raw(1, hasAt) }, 1);
      return attrDraft(hasAt + 2, kind.v.kind, true);
    }
  }

  // Ann is a customer；O1 and O2 are orders；The refund window is 30 days
  const isAt = t.findIndex((x) => x.k === 'word' && (x.s === 'is' || x.s === 'are'));
  if (isAt > 0) {
    const known = !linked && !t.slice(0, isAt).some((x) => x.k === 'text') && np(new Ctx(t.slice(0, isAt), lex), 0).some((h) => h.i === isAt);
    // Bank of China is a shop：名字里带着 of，不括起来就分不清是不是“谁的什么”
    if (!known && !RESERVED.has(t[0].s) && /^\p{Lu}/u.test(t[0].raw) && !lex.knows('en', t[0].s) && t.slice(0, isAt).some((x) => x.s === 'of') && t.slice(0, isAt).every((x) => x.k === 'word') && t[isAt].s === 'is' && art(isAt + 1)) {
      const kind = lex.nouns('en', 'sg', t, isAt + 2).find((h) => h.i === t.length && !h.v.prop);
      if (kind) throw new Fault('not-a-name', { word: raw(0, isAt), rest: raw(isAt + 2, t.length), kind: kind.v.kind }, 0);
    }
    if (!known && t.slice(0, isAt).every((x) => x.s !== "'s" && x.s !== 'of')) {
      const pl = t[isAt].s === 'are';
      const plain = t.slice(0, isAt).every((x, i) => (x.k !== 'punct' || x.s === ',') && x.k !== 'bullet' && (x.s === 'and' || x.s === ',' || !RESERVED.has(x.s) || stuck(i) || (i === 0 && x.s === 'the')));
      const from = pl ? isAt + 1 : isAt + 2;
      const kind = plain && (pl || art(isAt + 1)) ? lex.nouns('en', pl ? 'pl' : 'sg', t, from).find((h) => h.i === t.length) : undefined;
      const named = kind && !kind.v.prop ? names(isAt) : [];
      // Smith and Sons is a company：动词是单数，说的是一个，还是两个？
      if (kind && named.length > 1 && !pl) throw new Fault('name-and', { word: raw(0, isAt), names: named, kind: kind.v.kind }, 0);
      if (kind && named.length) return { d: 'name', names: named, kind: kind.v.kind };
      if (kind || !plain) return null;
      const v = literal(new Ctx(t, lex), isAt + 1).find((h) => h.i === t.length);
      // Today 只是因为在句首才大写
      if (v && !pl) return { d: 'const', form: (t[0].s === 'the' ? 'the ' : '') + fresh(t[0].s === 'the' ? 1 : 0, isAt).replace(/^(?:Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase()), v: v.v };
    }
  }
  return null;

  function attrDraft(i: number, of: Id, total: boolean): Draft {
    let end = t.findIndex((x, k) => k >= i && (x.s === 'in' || x.s === ','));
    if (end < 0) end = t.length;
    const word = t.slice(i, end).some((x) => x.k !== 'word') ? fresh(i, end) : raw(i, end);
    const form = { sg: word, pl: plural(word) };
    if (end === t.length) {
      const h = lex.nouns('en', 'sg', t, i).find((x) => x.i === end && !x.v.prop);
      if (!h) throw new Fault('attr-type', { word }, i);
      return { d: 'attr', form, of, type: lex.typeOf(h.v.kind), total };
    }
    if (t[end].s === 'in') {
      if (is(end + 1, 'percent') && end + 2 === t.length) return { d: 'attr', form, of, type: { k: 'num', dim: null }, total, pct: true };
      const unit = unitTo(end + 1, t.length);
      return { d: 'attr', form, of, type: { k: 'num', dim: lex.units.get(unit)!.dim }, total, unit };
    }
    if (!is(end, ', which is a') && !is(end, ', which is an')) throw new Fault('cannot-read', { want: [', which is a …'] }, end);
    return { d: 'attr', form, of, type: lex.typeOf(kindTo(end + 4, t.length)), total };
  }

  /** 冠词加已知名词的地方是空位，其余的字是动词的一部分。 */
  function verbDraft(i: number, subject: Type, action: boolean, subjLetter?: string): Draft {
    const parts: Part[] = [];
    const places: { type: Type; letter?: string }[] = [{ type: subject, ...(subjLetter && { letter: subjLetter }) }];
    let lit: string[] = [];
    // 夹在英文里的汉字连着写：be 损坏的
    const joined = () => lit.join(' ').replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, '$1');
    const flush = () => {
      if (lit.length) parts.push({ lit: joined() });
      lit = [];
    };
    const start = i;
    while (i < t.length) {
      const x = t[i];
      const open = x.k === 'word' && (x.s === 'a' || x.s === 'an' || x.s === 'another');
      const h = kindAt(open ? i + 1 : i);
      const mark = h && t[h.i]?.k === 'word' && /^[A-Z]$/.test(t[h.i].raw) ? t[h.i].raw : undefined;
      if (h && (open || mark)) {
        if (lit.join(' ') === 'be' && !parts.length && !mark) throw new Fault('kind-as-prop', { word: raw(i + 1, h.i) }, i);
        flush();
        parts.push({ slot: places.length });
        places.push({ type: lex.typeOf(h.v.kind), ...(mark && { letter: mark }) });
        i = h.i + (mark ? 1 : 0);
        continue;
      }
      if (open && !(lit[0] === 'be' && !parts.length && lit.length === 1)) throw new Fault('undefined', { word: t[i + 1]?.raw ?? '?', place: true }, i + 1);
      // 用引号括起来的，一定是动词的一部分
      if (x.k === 'text') {
        lit.push(x.s);
        i++;
        continue;
      }
      if (x.k === 'num' || x.k === 'date') throw new Fault('value-in-definition', { word: x.raw }, i);
      // A customer can cancel the order / cancel orders：要填的位置，前面写 a
      const things = x.s === 'the' ? kindAt(i + 1) : lex.nouns('en', 'pl', t, i).find((n) => !n.v.prop && n.i === i + 1);
      if (things && lit.length && !open && lit[0] !== 'be') throw new Fault('slot-article', { noun: { kind: things.v.kind }, word: raw(i, things.i) }, i);
      // A customer can refer Ann：说的是能推荐顾客，不是另立一个词叫 refer Ann
      const [who] = lex.nameWords(t, i);
      if (who) throw new Fault('value-in-definition', { word: raw(i, who.i) }, i);
      if (x.k === 'punct' || x.k === 'bullet' || (RESERVED.has(x.s) && !open && x.s !== 'the')) throw new Fault('bad-word', { word: x.raw }, i);
      lit.push(x.raw);
      i++;
    }
    flush();
    if (!parts.length || !('lit' in parts[0])) throw new Fault('cannot-read', { want: ['‹verb›'] }, start);
    const only = parts.length === 1 && /^be an? /.test(parts[0].lit) ? parts[0].lit.replace(/^be an? /, '') : undefined;
    return { d: 'pred', form: { parts, ...(only && { noun: { sg: only, pl: plural(only) } }) }, places, action };
  }
}

// ── 呈现 ───────────────────────────────────────────────────────────────

/** 这句话在这种句式里说不出来，要换一种句式。 */
export class Unsayable extends Error {}

const OPS: Record<Op, string> = { '=': '', '!=': 'not', '<': 'less than', '<=': 'at most', '>': 'more than', '>=': 'at least' };
const COUNT: Record<Op, string> = { '=': 'exactly', '!=': '', '<': 'fewer than', '<=': 'at most', '>': 'more than', '>=': 'at least' };
const DATES: Record<Op, string> = { '=': '', '!=': 'not', '<': 'before', '<=': 'on or before', '>': 'after', '>=': 'on or after' };

export class Say {
  readonly lex: Lexicon;
  constructor(lex: Lexicon) { this.lex = lex; }

  noun(n: Noun, num: 'sg' | 'pl' = 'sg'): string {
    const f = n.prop ? this.lex.verb(this.lex.preds.get(n.prop)!, 'en').noun! : this.lex.noun(this.lex.kinds.get(n.kind)!, 'en');
    return f[num] ?? f.sg;
  }
  attr(id: Id, num: 'sg' | 'pl' = 'sg'): string {
    const f = this.lex.noun(this.lex.attrs.get(id)!, 'en');
    return f[num] ?? f.sg;
  }

  lit(v: Lit): string {
    if (v.t === 'text') return `"${v.s}"`;
    if (v.t === 'date') return v.d;
    const n = Rat.of(v.n);
    if (v.pct) return `${n.mul(Rat.of(100)).show()}%`;
    if (!v.unit) return n.show();
    const f = this.lex.noun(this.lex.units.get(v.unit)!, 'en');
    return `${n.show()} ${n.toString() === '1' ? f.sg : f.pl ?? f.sg}${v.per ? ` per ${this.lex.noun(this.lex.units.get(v.per)!, 'en').sg}` : ''}`;
  }

  plural(np: NP): boolean {
    return np.t === 'you' || (np.t === 'count' && !(np.n === '1' && np.op !== '<')) || ['which', 'howmany'].includes(root(np).t) || (np.t === 'list' && np.op === 'and');
  }

  np(x: NP): string {
    const full = (n: { noun: Noun; rel?: Cond }, num: 'sg' | 'pl') => this.noun(n.noun, num) + (n.rel ? ` ${this.rel(n.rel, n.noun, num)}` : '');
    const more = full;
    switch (x.t) {
      case 'name': return this.lex.word(this.lex.names.get(x.id)!, 'en');
      case 'const': return this.lex.word(this.lex.consts.get(x.id)!, 'en');
      case 'you': return 'you';
      case 'lit': return this.lit(x.v);
      case 'new': {
        const n = this.noun(x.noun);
        const tail = x.rel ? ` ${this.rel(x.rel, x.noun, 'sg')}` : '';
        return x.letter ? `${n} ${x.letter}${tail}` : `${article(n)} ${n}${tail}`;
      }
      case 'ref': return x.letter ?? `the ${this.noun(x.noun!)}`;
      case 'role': return `the ${this.attr(x.attr)}`;
      case 'each': return `every ${more(x, 'sg')}`;
      case 'none': return `no ${more(x, 'sg')}`;
      case 'any': return `any ${more(x, 'sg')}`;
      case 'notall': return `not every ${more(x, 'sg')}`;
      case 'which': return `which ${more(x, 'pl')}`;
      case 'howmany': return `how many ${more(x, 'pl')}`;
      case 'count': {
        if (x.bare) return x.n === '0' ? `no ${more(x, 'sg')}` : `${x.n} ${more(x, x.n === '1' ? 'sg' : 'pl')}`;
        if (!COUNT[x.op]) throw new Unsayable();
        return `${COUNT[x.op]} ${x.n} ${more(x, this.plural(x) ? 'pl' : 'sg')}`;
      }
      case 'attr': {
        // the rate of the hotel of every trip that has a hotel：'s 接不到从句后面
        const r = root(x.of);
        const long = 'rel' in r && !!r.rel;
        if (long && (r.t === 'notall' || r.t === 'which' || r.t === 'howmany')) throw new Unsayable();
        // which orders' totals
        if (r.t === 'which' || r.t === 'howmany') { const of = this.np(x.of); return `${of}${of.endsWith('s') ? "'" : "'s"} ${this.attr(x.attr, 'pl')}`; }
        return long || r.t === 'agg' || r.t === 'count' ? `the ${this.attr(x.attr)} of ${this.np(x.of)}` : `${this.np(x.of)}'s ${this.attr(x.attr)}`;
      }
      // 只有两个才说得出 both
      case 'list': {
        if (x.none || (x.op === 'and' && (!x.all || x.xs.length > 2))) throw new Unsayable();
        return `${x.op === 'and' ? 'both ' : ''}${x.xs.map((y) => this.np(y)).join(` ${x.op} `)}`;
      }
      case 'calc': {
        // 先加后减、几成写在最后，不用括号也只有一种算法
        // (A + 10% of B) - 2：不括起来，10% 就可能是 B - 2 的
        const bare = (y: NP, i: number) => (x.op === '-' && !i && y.t === 'calc' && y.op === '+' && y.xs.at(-1)!.t !== 'part') || ((x.op === '+' || x.op === '-') && i === x.xs.length - 1 && y.t === 'part');
        return x.xs.map((y, i) => ((y.t === 'calc' || y.t === 'part') && !bare(y, i) ? `(${this.np(y)})` : this.np(y))).join(` ${x.op === '*' ? '×' : x.op} `);
      }
      case 'part': return `${Rat.of(x.n).mul(Rat.of(100)).show()}% of ${this.np(x.of)}`;
      case 'agg': {
        const more = (n: { noun: Noun; rel?: Cond }, num: 'sg' | 'pl') => (x.such ? `${this.noun(x.noun, 'pl')} ${x.letter} such that (${this.inline(x.such)})` : full(n, num));
        if (x.op === 'number') return `the number of ${more(x, 'pl')}`;
        if (x.op === 'sum') return `the sum of the ${this.attr(x.attr!, 'pl')} of the ${more(x, 'pl')}`;
        return `the ${x.op === 'max' ? 'largest' : 'smallest'} ${this.attr(x.attr!)} of the ${more(x, 'pl')}`;
      }
      default: throw new Unsayable();
    }
  }

  /** 关系从句。每一项都重复 that / who，免得“and”接到别处去。 */
  rel(c: Cond, head: Noun, num: 'sg' | 'pl'): string {
    if (c.t === 'and' || c.t === 'or') {
      if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
      return c.xs.map((x) => this.rel(x, head, num)).join(` ${c.t} `);
    }
    const who = this.lex.animate(head.kind) ? 'who' : 'that';
    const subj = c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'has' ? c.of : undefined;
    if (!subj) throw new Unsayable();
    if (subj.t === 'gap') return `${who} ${this.vp(c, num)}`;
    const path: string[] = [];
    let at: NP = subj;
    while (at.t === 'attr') {
      path.unshift(this.attr(at.attr));
      at = at.of;
    }
    if (at.t === 'gap') return `whose ${path.join("'s ")} ${this.vp(c, 'sg')}`;
    if (c.t === 'pred' && c.args.filter((a) => a.t === 'gap').length === 1) return `that ${this.np(subj)} ${this.vp(c, this.plural(subj) ? 'pl' : 'sg')}`;
    throw new Unsayable();
  }

  /** 填进句式。空位（gap）什么都不写。 */
  private pattern(parts: Part[], args: NP[]): string {
    return parts.map((p) => ('lit' in p ? p.lit : args[p.slot].t === 'gap' || args[p.slot].t === 'gap2' ? '' : this.np(args[p.slot]))).filter(Boolean).join(' ');
  }

  /** 谓语，主语不写。denies：主语已经是 no …，后面的“至少一个”要说 any。 */
  vp(c: Cond, form: VForm, denies = false): string {
    const be = BE[form];
    const not = (kind: 'be' | 'do') => (form === 'sg' || form === 'pl' ? NOT[form][kind] : 'not');
    switch (c.t) {
      case 'pred': {
        const v = this.lex.verb(this.lex.preds.get(c.pred)!, 'en');
        if (!sameScope(c, v.parts)) throw new Unsayable();
        const args = denied(c, denies || !!c.neg);
        if (!c.neg) {
          const p = inflect(v, form);
          if (!p) throw new Unsayable();
          return this.pattern(p, args);
        }
        if (isBe(v)) {
          if (be === null) throw new Unsayable();
          return `${form === 'base' || form === 'bases' ? 'not be' : not('be')} ${this.pattern(inflect(v, isPlural(form) ? 'bes' : 'be')!, args)}`;
        }
        if (form === 'be' || form === 'bes') throw new Unsayable();
        return `${not('do')} ${this.pattern(inflect(v, 'do')!, args)}`;
      }
      case 'cmp': {
        if (be === null) throw new Unsayable();
        const date = this.isDate(c.b) || this.isDate(c.a);
        const no = unturned(c);
        const is = !no ? [be] : form === 'base' || form === 'bases' ? ['not', be] : [be, 'not'];
        return [...is, (date ? DATES : OPS)[no ? NEGATED[c.op] : c.op], this.np(denies ? anyOf(c.b) : c.b)].filter(Boolean).join(' ');
      }
      case 'isa': {
        if (be === null) throw new Unsayable();
        const n = this.noun({ kind: c.kind }, isPlural(form) ? 'pl' : 'sg');
        // must not be a gold customer：“不”在 be 前面
        const no = !c.neg ? [be] : form === 'base' || form === 'bases' ? ['not', be] : [be, 'not'];
        return [...no, isPlural(form) ? '' : article(n), n].filter(Boolean).join(' ');
      }
      case 'has': {
        if (form === 'be' || form === 'bes') throw new Unsayable();
        const n = this.attr(c.attr);
        return `${form === 'sg' ? 'has' : 'have'} ${c.neg ? 'no' : article(n)} ${n}`;
      }
      case 'and':
      case 'or': {
        if (c.xs.some((x) => x.t === 'and' || x.t === 'or')) throw new Unsayable();
        return c.xs.map((x) => this.vp(x, form, denies)).join(` ${c.t} `);
      }
      default: throw new Unsayable();
    }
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
    if (c.t === 'there') return `there ${this.plural(c.np) ? 'are' : 'is'} ${this.np(c.np)}`;
    if (c.t === 'such') return this.suchThat(c, this.cond(c.body, indent, list));
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'mixed') throw new Unsayable();
    const s = this.subject(c);
    return `${this.np(s)} ${this.vp(c.t === 'apply' ? c.body : c, this.plural(s) ? 'pl' : 'sg', root(s).t === 'none')}`;
  }

  private suchThat(c: Cond & { t: 'such' }, body: string): string {
    const n = this.noun(c.noun);
    if (c.all) return `for every ${n} ${c.letter}${this.given(c)}, ${body}`;
    const one = c.op === '>=' && c.n === '1';
    const none = c.op === '<=' && c.n === '0';
    if (one || none) return `there is ${none ? 'no' : article(n)} ${n} ${c.letter} such that ${body}`;
    return `there ${c.n === '1' ? 'is' : 'are'} ${this.np({ t: 'count', op: c.op!, n: c.n!, noun: c.noun })} ${c.letter} such that ${body}`;
  }

  /** 条件：同一种连词写在一行；一混用就改成逐条列出。 */
  cond(c: Cond, indent = '', list = false): string {
    if (c.t !== 'and' && c.t !== 'or' && c.t !== 'nor') return this.clause(c, indent, list);
    const flat = (x: Cond) => x.t !== 'such' && x.t !== 'and' && x.t !== 'or' && x.t !== 'nor' && !(x.t === 'apply' && (x.body.t === 'and' || x.body.t === 'or') && x.body.t !== c.t);
    if (c.t !== 'nor' && !(list ||= 'list' in c && !!c.list) && c.xs.every(flat)) return c.xs.map((x) => this.clause(x)).join(` ${c.t} `);
    const head = c.t === 'and' ? 'all of these hold' : c.t === 'or' ? 'any of these holds' : 'none of these holds';
    return `${head}:\n${c.xs.map((x) => `${indent}- ${this.cond(x, `${indent}  `, list)}`).join('\n')}\n${indent}`.trimEnd();
  }

  /** 写在一行里：嵌套的“且/或”用括号。 */
  inline(c: Cond): string {
    if (c.t === 'and' || c.t === 'or') return c.xs.map((x) => (x.t === 'and' || x.t === 'or' || x.t === 'such' ? `(${this.inline(x)})` : this.inline(x))).join(` ${c.t} `);
    if (c.t === 'nor') throw new Unsayable();
    return c.t === 'such' ? this.suchThat(c, c.body.t === 'and' || c.body.t === 'or' ? `(${this.inline(c.body)})` : this.inline(c.body)) : this.clause(c);
  }

  private given(c: Cond & { t: 'such' }): string { return c.when ? ` such that (${this.inline(c.when)})` : ''; }

  /** yours：前面有别的主语，要写明是“你”。 */
  concl({ mode, c: said }: Concl, yours = false): string {
    const c = mode === 'do' ? said : noAny(said);
    if (c.t === 'such' && c.all && c.body.t !== 'such') return `for every ${this.noun(c.noun)} ${c.letter}${this.given(c)}, ${this.concl({ mode, c: c.body })}`;
    if (mode === 'is') return c.t === 'or' || c.t === 'and' ? this.cond(c) : this.clause(c);
    if (mode === 'do') {
      if (c.t !== 'pred') throw new Unsayable();
      // 一个都不要退：Do not refund any order
      const none = c.args.findIndex((x) => x.t === 'none');
      if (none >= 0 && c.neg) throw new Unsayable();
      const x: Cond = none < 0 ? c : { ...c, neg: true, args: denied(c, false).map((y, i): NP => (i === none ? { ...y, t: 'any' } as NP : y)) };
      return yours ? `you must ${this.vp(x, 'base')}` : this.vp(x, 'base').replace(/^not /, 'do not ');
    }
    if (c.t === 'there') return `there must be ${this.np(c.np)}`;
    if (c.t === 'and' || c.t === 'or' || c.t === 'nor' || c.t === 'such') return `it must hold that ${this.cond(c)}`;
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    // both 说清楚：不许的是两样都有
    if (root(s).t === 'none') {
      const said = this.vp(body, 'base', true);
      const both = body.t !== 'and' ? said : body.xs.every((x) => /^be /.test(this.vp(x, 'base', true))) ? `be both ${said.replace(/(^| and )be /g, '$1')}` : `both ${said}`;
      return `${this.np(s)} may ${both}`;
    }
    const form = this.plural(s) ? 'bases' : 'base';
    const duty = (x: Cond) => (x.t === 'cmp' && x.op === '!=' ? `must not ${this.vp({ ...x, op: '=' }, form)}` : `must ${this.vp(x, form)}`);
    // must place O1 and must not refer Ann：“不”只管自己那一项
    if (body.t === 'and' && body.xs.some(isNeg)) return `${this.np(s)} ${body.xs.map(duty).join(' and ')}`;
    return `${this.np(s)} ${duty(body)}`;
  }

  rule(r: RuleAst): string {
    const lead: string[] = [];
    if (r.all) lead.push(`for ${r.all.map((x) => (x.t === 'new' ? `every ${this.np(x)}` : this.np(x))).join(' and ')},`);
    if (r.after) lead.push(`after you ${r.after.map((c) => this.vp(c, 'base')).join(' and ')},`);
    if (r.if) {
      const c = this.cond(r.if);
      lead.push(`if ${c}${c.includes('\n') ? '\nthen' : ', then'}`);
    }
    // 列表之后接着说，要另起一行
    const then = r.then.map((x, i) => this.concl(x, overheard(r.then[i - 1], 'en', this.lex))).reduce((a, b) => `${a}${a.includes('\n') ? '\n' : ' '}and ${b}`);
    const u = r.unless ? `${then.includes('\n') ? '\n' : ', '}unless ${this.cond(r.unless)}` : '';
    return `${[...lead, then].join(' ')}${u}`;
  }

  invert(c: Cond): string {
    if (c.t === 'and' || c.t === 'or') return c.xs.map((x) => this.invert(x)).join(` ${c.t} `);
    if (c.t === 'there') return `${this.plural(c.np) ? 'are' : 'is'} there ${this.np(c.np)}`;
    const s = this.subject(c);
    const body = c.t === 'apply' ? c.body : c;
    const plural = this.plural(s);
    const be = (x: Cond): boolean => (x.t === 'and' || x.t === 'or' ? x.xs.every(be) : x.t === 'cmp' || x.t === 'isa' || (x.t === 'pred' && isBe(this.lex.verb(this.lex.preds.get(x.pred)!, 'en'))));
    if (be(body)) return `${plural ? 'are' : 'is'} ${this.np(s)} ${this.vp(body, plural ? 'bes' : 'be')}`;
    return `${plural ? 'do' : 'does'} ${this.np(s)} ${this.vp(body, 'do')}`;
  }

  ask(a: AskAst): string {
    if (a.form === 'value') return `${this.person(a.np!) ? 'who' : 'what'} is ${this.np(a.np!)}`;
    const c = a.c!;
    if (c.t === 'such' && c.ask) return `${c.ask === 'which' ? 'which' : 'how many'} ${this.noun(c.noun, 'pl')} ${c.letter} are such that ${this.cond(c.body)}`;
    if (c.t === 'such' || c.t === 'nor' || a.wide) return `${a.form === 'why' ? 'why ' : ''}is it so that ${this.cond(c)}`;
    if (a.form === 'whether') return this.invert(c);
    if (a.form === 'why') return `why ${this.invert(c)}`;
    if (c.t !== 'pred') return this.clause(c);
    const k = c.args.findIndex((x) => ['which', 'howmany'].includes(root(x).t));
    if (k <= 0) return this.clause(c);
    const q = this.np(c.args[k]);
    return `${q} ${this.invert({ ...c, args: c.args.map((x, i) => (i === k ? { t: 'gap2' } : x)) })}`;
  }

  /** 问的是人就说 who。 */
  private person(x: NP): boolean {
    const type = x.t === 'attr' ? this.lex.attrs.get(x.attr)!.type : undefined;
    return type?.k === 'obj' && this.lex.animate(type.kind);
  }

  answer({ a }: AnswerAst): string {
    if (a.t === 'names') return list(a.ids.map((id) => this.np({ t: 'name', id })));
    return a.t === 'lit' ? this.lit(a.v) : a.t;
  }

  def(d: DefAst): string {
    const L = this.lex;
    const withArt = (s: string) => `${article(s)} ${s}`;
    /** 不像一个词的，括起来才读得回去。 */
    const own = (w: string, x: { at: number }, as: 'kind' | 'unit' | 'attr') => (plain({ d: as, form: { sg: w } } as Draft, 'en', L, x.at) ? withArt(w) : `${article(w)} "${w}"`);
    switch (d.d) {
      case 'kind': {
        const k = L.kinds.get(d.id)!;
        const f = L.noun(k, 'en');
        const odd = f.pl && f.pl !== plural(f.sg) && f.pl !== f.sg ? ` (plural ${f.pl})` : '';
        return `${own(f.sg, k, 'kind')}${odd} is a kind of ${L.noun(L.kinds.get(k.parent ?? THING)!, 'en').sg}`;
      }
      case 'enum': {
        const k = L.kinds.get(d.id)!;
        return `${withArt(L.noun(k, 'en').sg)} is one of: ${k.values!.map((id) => this.np({ t: 'name', id })).map((n) => (/\b(?:and|or)\b|,/.test(n) ? `"${n}"` : n)).join(', ')}`;
      }
      case 'unit': {
        const u = L.units.get(d.id)!;
        const f = L.noun(u, 'en');
        if (u.dim === u.id) return `${/^[A-Z0-9]+$/.test(f.sg) ? f.sg : own(f.sg, u, 'unit')} is a unit`;
        const base = L.units.get(u.dim)!;
        return `1 ${f.sg} is ${this.lit({ t: 'num', n: u.factor, unit: base.id })}`;
      }
      case 'const': {
        const c = L.consts.get(d.id)!;
        return `${L.word(c, 'en')} is ${this.lit(c.v)}`;
      }
      case 'name': {
        // 名字里自己带着 and 的，用引号括起来
        const ns = d.ids.map((id) => this.np({ t: 'name', id })).map((n) => (/\band\b|,|\bof\b/.test(n) || oddName([n], 'en', L) ? `“${n}”` : n));
        const kind = { kind: L.names.get(d.ids[0])!.kind };
        return ns.length > 1 ? `${list(ns)} are ${this.noun(kind, 'pl')}` : `${ns[0]} is ${withArt(this.noun(kind))}`;
      }
      case 'attr': {
        const a = L.attrs.get(d.id)!;
        const f = this.attr(d.id);
        const head = `${withArt(this.noun({ kind: a.of }))} ${a.total ? 'has' : 'can have'} ${own(f, a, 'attr')}`;
        if (a.pct) return `${head} in percent`;
        if (a.unit) return `${head} in ${L.noun(L.units.get(a.unit)!, 'en').pl}`;
        const type = this.noun({ kind: a.type.k === 'obj' ? a.type.kind : `k:${a.type.k === 'num' ? 'number' : a.type.k}` });
        return type === f ? head : `${head}, which is ${withArt(type)}`;
      }
      case 'pred': {
        const p = this.lettered(L.preds.get(d.id)!);
        const whole = plain({ d: 'pred', form: L.verb(p, 'en'), places: p.places.map((type) => ({ type })), action: p.action }, 'en', L, p.at);
        return `${p.action ? 'you' : this.place(p, 0)} can ${this.places(p, whole)}`;
      }
      case 'look': {
        const a = L.attrs.get(d.id)!;
        return `you can look up the ${this.attr(d.id)} of ${withArt(this.noun({ kind: a.of }))}`;
      }
      case 'judge': {
        const p = L.preds.get(d.id)!;
        return `you can judge whether ${this.clause({ t: 'pred', pred: p.id, args: p.places.map((t) => ({ t: 'new', noun: { kind: t.k === 'obj' ? t.kind : THING } })) })}`;
      }
    }
  }
  private place(p: Pred, i: number): string {
    const t = p.places[i];
    const n = this.noun({ kind: t.k === 'obj' ? t.kind : `k:${t.k === 'num' ? 'number' : t.k}` });
    return p.letters?.[i] ? `${n} ${p.letters[i]}` : `${article(n)} ${n}`;
  }
  private places(p: Pred, whole = true): string {
    return this.lex.verb(p, 'en').parts.map((x, i) => ('lit' in x ? (i || whole ? x.lit : boxed(x.lit, 'en')) : this.place(p, x.slot))).join(' ');
  }
  /** be 某人员 的家长：“be a 人员”会被当成“是一种人员”，所以给两个位置都起字母。 */
  private lettered(p: Pred): Pred {
    const [first, second] = this.lex.verb(p, 'en').parts;
    const plain = 'lit' in first && first.lit === 'be' && second && 'slot' in second && !p.letters?.[second.slot];
    return plain ? { ...p, letters: p.places.map((_, i) => p.letters?.[i] ?? 'ABCDEFGH'[i]) } : p;
  }

  say(ast: Ast): string {
    const s = ast.t === 'rule' ? this.rule(ast) : ast.t === 'ask' ? this.ask(ast) : ast.t === 'answer' ? this.answer(ast) : this.def(ast);
    return s[0].toUpperCase() + s.slice(1) + (ast.t === 'ask' ? '?' : '.');
  }
}

/** 每个都不……任何……：英文把“不”提到前面说，No spear pierces any shield，不说 Every spear pierces no shield。 */
function noAny(c: Cond): Cond {
  if (c.t !== 'pred' || c.neg || c.order) return c;
  const [s, ...rest] = c.args;
  const none = rest.filter((x) => x.t === 'none');
  if (s?.t !== 'each' || none.length !== 1 || rest.some((x) => x !== none[0] && !['name', 'ref', 'role', 'lit', 'const'].includes(x.t))) return c;
  return { ...c, args: [{ ...s, t: 'none' } as NP, ...rest.map((x) => (x === none[0] ? { ...x, t: 'count', op: '>=', n: '1' } as NP : x))] };
}

/** 在否定的管辖之下，“至少一个”说成 any：No shop sends any order to any address。 */
function denied(c: Extract<Cond, { t: 'pred' }>, all: boolean): NP[] {
  const order = c.order ?? c.args.map((_, i) => i);
  const none = all ? -1 : order.findIndex((i) => c.args[i].t === 'none');
  if (!all && none < 0) return c.args;
  return c.args.map((a, i) => (order.indexOf(i) > none ? anyOf(a) : a));
}

const list = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

export const en = {
  lang: 'en' as const,
  parse,
  define,
  say: (ast: Ast, lex: Lexicon) => new Say(lex).say(reletter(ast, 'en', lex)),
  /** 提示下一个词时，值得提示的文法用词，按常用的先后。 */
  common: ['if', 'every', 'no', 'any', 'which', 'how many', 'what is', 'is', 'does', 'why', 'for every', 'after you', 'do not', 'that', 'who', 'whose', "'s", 'the', 'a', ', then', 'and', 'or', ', unless', 'then', 'at least', 'at most', 'more than', 'less than', 'fewer than', 'exactly', 'before', 'after', 'on or before', 'on or after', 'is not', 'does not', 'has', 'has no', 'must', 'must not', 'may', 'there is', 'there are', 'there must be', 'the number of', 'the sum of the', 'the largest', 'the smallest', 'of', 'all of these hold', 'any of these holds', 'none of these hold', 'such that', '%', '+', '-', '×', '/'],
  /** 半句话：不带句号。 */
  phrase: (c: Cond, lex: Lexicon) => new Say(lex).clause(reletter(c, 'en', lex)),
};

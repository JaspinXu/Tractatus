/**
 * 4.51 设想把基本的说法统统给出来，剩下的只是问：能用它们拼出什么。
 *
 * 把说法排成几张大表，每一格都读一遍，由 judge.ts 里另写的语义来裁判：
 *   收下的：意思必须就是照字面先后读出来的那一种；
 *   拒绝的：列出来的读法里必须有它。
 *
 * 格子多，两种语言各开一个文件（grid.en.test.ts、grid.zh.test.ts），好一起跑。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Lang } from '../src/lang/types.ts';
import { allOf, type As, cap, type Cell, customers, CUSTOMERS, type Det, EN, every, heads, type Holds, is, judge, type Kind, many, MIXED, ORDERS, orders, PLACED, said, SHOPS, shops, some, type Who, type World, ZH } from './judge.ts';

// ── 谁 × 提交 × 哪些订单 ──

/** 怎么说。not：带着“不”；back：先说订单（被动）；all：中文写了“都”；only：只对这几种人说得通。 */
interface Way { say: (c: string, o: string) => string; as: As; not?: true; back?: true; all?: true; only?: Kind[] }
const places = (c: string) => (many(c) ? 'place' : 'places');
const doesnt = (c: string) => (many(c) ? 'do not place' : 'does not place');
const waysEn: Way[] = [
  { as: 'fact', say: (c, o) => EN.fact(`${c} ${places(c)} ${o}`) },
  { as: 'fact', not: true, say: (c, o) => EN.fact(`${c} ${doesnt(c)} ${o}`) },
  { as: 'must', say: (c, o) => EN.must(`${c} must place ${o}`) },
  { as: 'must', not: true, say: (c, o) => EN.must(`${c} must not place ${o}`) },
  { as: 'must', only: ['no', 'neither'], say: (c, o) => EN.must(`${c} may place ${o}`) },
  { as: 'if', say: (c, o) => EN.if(`${c} ${places(c)} ${o}`) },
  { as: 'if', not: true, say: (c, o) => EN.if(`${c} ${doesnt(c)} ${o}`) },
  { as: 'unless', say: (c, o) => EN.unless(`${c} ${places(c)} ${o}`) },
  { as: 'unless', say: (c, o) => `Unless ${c} ${places(c)} ${o}, O2 must be refundable.` },
  { as: 'ask', say: (c, o) => `${many(c) ? 'Do' : 'Does'} ${c} place ${o}?` },
  { as: 'fact', back: true, say: (c, o) => EN.fact(`${o} ${is(o)} placed by ${c}`) },
  { as: 'fact', back: true, not: true, say: (c, o) => EN.fact(`${o} ${is(o)} not placed by ${c}`) },
  { as: 'must', back: true, say: (c, o) => EN.must(`${o} must be placed by ${c}`) },
  { as: 'must', back: true, not: true, say: (c, o) => EN.must(`${o} must not be placed by ${c}`) },
  { as: 'if', back: true, say: (c, o) => EN.if(`${o} ${is(o)} placed by ${c}`) },
];
const zhWays = (d: '' | '都'): Way[] => [
  { as: 'fact', say: (c, o) => ZH.fact(`${c}${d}提交 ${o}`) },
  { as: 'fact', not: true, say: (c, o) => ZH.fact(`${c}${d}没有提交 ${o}`) },
  { as: 'must', say: (c, o) => ZH.must(`${c}${d}必须提交 ${o}`) },
  { as: 'must', not: true, say: (c, o) => ZH.must(`${c}${d}不得提交 ${o}`) },
  { as: 'if', say: (c, o) => ZH.if(`${c}${d}提交 ${o}`) },
  { as: 'if', not: true, say: (c, o) => ZH.if(`${c}${d}没有提交 ${o}`) },
  { as: 'unless', say: (c, o) => ZH.unless(`${c}${d}提交 ${o}`) },
  { as: 'unless', say: (c, o) => `除非${c}${d}提交 ${o}，否则 O2 必须是可退款的。` },
  { as: 'ask', say: (c, o) => ZH.ask(`${c}${d}提交 ${o} `) },
];
const waysZh: Way[] = [
  ...zhWays(''),
  { as: 'fact', back: true, say: (c, o) => ZH.fact(`${o} 由${c}提交`) },
  { as: 'must', back: true, say: (c, o) => ZH.must(`${o} 必须由${c}提交`) },
  { as: 'if', back: true, say: (c, o) => ZH.if(` ${o} 由${c}提交`) },
  ...zhWays('都').map((way): Way => ({ ...way, all: true, only: ['every', 'any', 'and', 'or'] })),
];

/** 照字面先后读：先说的管得宽，“不”紧跟着先说的那一个。 */
function literal(way: Way, [, ck, cq]: Who, [, ok, oq]: Who): (w: World) => boolean {
  // 句子开头的 any、写了“都”的“任何”是每一个；禁止里的 a 也是随便哪一个
  const head = (k: Kind, q: Det, first: boolean) => (first && ((k === 'any' && (said(way.as) || way.all)) || (k === 'a' && way.not && way.as === 'must')) ? every : q);
  const [C, O] = [head(ck, cq, !way.back), head(ok, oq, !!way.back)];
  const not = (b: boolean) => (way.not ? !b : b);
  return (w) => (way.back ? O((o) => not(C((c) => w.place(c, o), CUSTOMERS)), ORDERS) : C((c) => not(O((o) => w.place(c, o), ORDERS)), CUSTOMERS));
}

function placing(lang: Lang): void {
  const os = orders[lang].filter(([, k]) => lang === 'en' || (k !== 'no' && k !== 'not every'));
  const cells = (lang === 'en' ? waysEn : waysZh).flatMap((way) => customers[lang].filter(([, k]) => !way.only || way.only.includes(k)).flatMap((c) => os.map((o) => ({ way, c, o, as: way.as, text: way.say(c[0], o[0]).replace(/  +/g, ' ').replace('如果 ', '如果'), want: [literal(way, c, o)] }))));
  const got = judge(`${lang}：谁提交哪些订单`, cells, PLACED);
  const taken = new Map(cells.map((x, i) => [x, !got[i].problem]));

  test(`${lang}：对一个人说不清的话，对每个人、对几个人说也说不清`, () => {
    const unclear = cells.filter((x, i) => x.c[1] === 'name' && got[i].problem?.code === 'many-senses');
    assert.ok(unclear.length > 10);
    for (const x of unclear) {
      for (const y of cells.filter((y) => y.way === x.way && y.o === x.o && ['every', 'and', 'both', 'or', 'count'].includes(y.c[1]))) assert.equal(taken.get(y), false, `${x.text} 说不清，${y.text} 却收下了`);
    }
  });
}

// ── 谁提交的哪些订单，怎么样 ──

function late(lang: Lang): void {
  const cells = heads.flatMap(([en, zh, kind, q]) => customers[lang].flatMap(([who, k, by]) => [false, true].flatMap((not) => ['', '都'].flatMap((d): Cell[] => {
    if (lang === 'en' ? d : zh === null || k === 'no' || k === 'not every' || (d && !['every', 'any', 'and'].includes(k))) return [];
    // 中文定语里的“某”可以不说；“顾客没有提交的”是一位都没有
    const bare = lang === 'zh' && k === 'a';
    const rel = (w: World): Holds => (o) => (bare && not ? !some((c) => w.place(c, o), CUSTOMERS) : (d && k === 'any' ? every : by)((c) => not !== w.place(c, o), CUSTOMERS));
    const whole = lang === 'zh' ? ['every', 'any', 'the'].includes(kind) : false;
    const cell = (as: As, text: string): Cell => ({ text, as, want: [(w) => (kind === 'any' && (said(as) || whole) ? allOf : q)(rel(w), w.late)] });
    if (lang === 'en') {
      const s = `${en} that ${who} ${not ? doesnt(who) : places(who)}`;
      return [cell('fact', EN.fact(`${s} ${is(en)} late`)), cell('must', EN.must(`${s} must be late`)), cell('if', EN.if(`${s} ${is(en)} late`)), cell('unless', EN.unless(`${s} ${is(en)} late`)), cell('ask', `${cap(is(en))} ${s} late?`)];
    }
    const s = `${bare ? '顾客' : who}${d}${not ? '没有' : ''}提交的${zh}订单${whole ? '都' : ''}`;
    return [cell('fact', ZH.fact(`${s}延误`)), cell('must', ZH.must(`${s}必须延误`)), cell('if', ZH.if(`${s}延误`)), cell('unless', ZH.unless(`${s}延误`)), cell('ask', ZH.ask(`${s}延误`))];
  }))));
  judge(`${lang}：谁提交的哪些订单延误`, cells, MIXED);
}

// ── 把哪些订单提供给谁：两个都是宾语 ──

function offers(lang: Lang): void {
  const plain = ([, k]: Who) => !['both', 'neither', 'not every'].includes(k) && (lang === 'en' || k !== 'no');
  const cells = orders[lang].filter(plain).flatMap((o) => customers[lang].filter(plain).flatMap((c) => [false, true].flatMap((not) => {
    // 双重否定不在这张表里问
    if (not && [o, c].some(([, k]) => k === 'no')) return [];
    const cell = (as: As, text: string): Cell => {
      const q = ([, k, det]: Who) => (k === 'any' && !not && o[1] !== 'no' && said(as) ? every : det);
      // 中文先说给谁，英文先说给什么；先说的管得宽，“不”管着整句
      const [O, C] = [q(o), q(c)];
      return { text, as, want: [(w) => not !== (lang === 'en' ? O((x) => C((y) => w.offer(x, y), CUSTOMERS), ORDERS) : C((y) => O((x) => w.offer(x, y), ORDERS), CUSTOMERS))] };
    };
    // 禁止里的 a 是随便哪一个，“不”就不再管着它
    const free = not && lang === 'en' && [o, c].some(([, k]) => k === 'a');
    if (lang === 'en') return [cell('fact', EN.fact(`Marina ${not ? 'does not offer' : 'offers'} ${o[0]} to ${c[0]}`)), ...(free ? [] : [cell('must', EN.must(`Marina must ${not ? 'not ' : ''}offer ${o[0]} to ${c[0]}`))]), cell('if', EN.if(`Marina ${not ? 'does not offer' : 'offers'} ${o[0]} to ${c[0]}`))];
    const say = (no: string) => `Marina ${no}给${c[0]}提供 ${o[0]}`;
    return [cell('fact', ZH.fact(say(not ? '没有' : ''))), cell('must', ZH.must(say(not ? '不得' : '必须'))), cell('if', ZH.if(` ${say(not ? '没有' : '')}`).replace('如果 ', '如果 '))];
  })));
  judge(`${lang}：把哪些订单提供给谁`, cells, MIXED, 0.1);
}

// ── 哪些商店把哪些订单提供给谁：三个都说多少 ──

function offering(lang: Lang): void {
  const plain = ([, k]: Who) => ['name', 'a', 'every', 'any', 'count'].includes(k) || (lang === 'en' && k === 'no');
  // “所有”和“每个”是一回事，在前两张表里都查过了；三个位置都放，格子就太多了
  const things = (xs: Who[]) => xs.filter(plain).filter(([t]) => !/at most|至多|^all|^所有/.test(t));
  /** Marina 时怎么样，换成“每个商店”“没有商店”“至少 2 个商店”也该怎么样。 */
  const cells = shops[lang].filter(([t, k]) => ['name', 'every', 'no'].includes(k) || /at least|至少/.test(t)).flatMap((s) => things(orders[lang]).flatMap((o) => things(customers[lang]).flatMap((c) => [false, true].flatMap((not) => {
    // 双重否定不在这张表里问
    if ([s, o, c].filter(([, k]) => k === 'no').length + +not > 1) return [];
    const [no, whole] = [s[1] === 'no', lang === 'zh' && s[1] === 'every'];
    // 在“没有商店”的管辖之下，“任何”“一个”就是随便哪一个，没有别的说法
    const plain = no && [o, c].every(([, k]) => ['name', 'a', 'any'].includes(k));
    const cell = (as: As, text: string): Cell & { key: string; who: string } => {
      const q = ([, k, det]: Who) => (k === 'any' && !not && !no && o[1] !== 'no' && said(as) ? every : det);
      const [S, O, C] = [s[2], q(o), q(c)];
      const inner = (w: World, z: string) => (lang === 'en' ? O((x) => C((y) => w.offer(x, y, z), CUSTOMERS), ORDERS) : C((y) => O((x) => w.offer(x, y, z), ORDERS), CUSTOMERS));
      return { text, as, key: plain ? '' : JSON.stringify([o[0], c[0], not, as]), who: s[0], want: [(w) => S((z) => not !== inner(w, z), SHOPS)] };
    };
    if (lang === 'en') {
      const plural = many(s[0]);
      const be = not ? (plural ? 'do not offer' : 'does not offer') : plural ? 'offer' : 'offers';
      return [cell('fact', EN.fact(`${s[0]} ${be} ${o[0]} to ${c[0]}`)), cell('must', EN.must(`${s[0]} ${no ? 'may' : 'must'} ${not ? 'not ' : ''}offer ${o[0]} to ${c[0]}`)), cell('if', EN.if(`${s[0]} ${be} ${o[0]} to ${c[0]}`))];
    }
    const say = (n: string) => `${s[0]}${whole ? '都' : ''}${n}给${c[0]}提供 ${o[0]}`.replace(/^Marina/, 'Marina ');
    return [cell('fact', ZH.fact(say(not ? '没有' : ''))), ...(no ? [] : [cell('must', ZH.must(say(not ? '不得' : '必须')))]), cell('if', ZH.if(` ${say(not ? '没有' : '')}`).replace(/如果 (?!M)/, '如果'))];
  }))));
  const got = judge(`${lang}：哪些商店把哪些订单提供给谁`, cells, MIXED, 0.05);

  test(`${lang}：对一家商店说不清的话，对每一家、对几家说也说不清`, () => {
    const unclear = new Set(cells.filter((x, i) => x.who === 'Marina' && got[i].problem?.code === 'many-senses').map((x) => x.key));
    assert.ok(unclear.size > 10);
    assert.deepEqual(cells.filter((x, i) => unclear.has(x.key) && !got[i].problem).map((x) => x.text), []);
  });
}

export function grid(lang: Lang): void {
  placing(lang);
  late(lang);
  offers(lang);
  offering(lang);
}

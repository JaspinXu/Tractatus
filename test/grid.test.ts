/**
 * 4.51 设想把基本的说法统统给出来，剩下的只是问：能用它们拼出什么。
 *
 * 把“谁（一个、每个、没有、至少 2 个、小安和小博……）”“哪些订单”“怎么说（陈述、要求、禁止、条件、除非、问句、被动）”排成一张大表，
 * 每一格都读一遍。裁判是这里另写的一套小语义，不用编译器自己的求值：3 位顾客、3 个订单，谁提交了什么一共 512 种情形，挨个比。
 *   收下的：意思必须就是照字面先后读出来的那一种；
 *   拒绝的：列出来的读法里必须有它；
 *   对一个人说不清的话，对每个人、对几个人说也说不清。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Form, Sense, Term } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

type Holds = (x: string) => boolean;
type World = (c: string, o: string) => boolean;
type Kind = 'name' | 'a' | 'every' | 'no' | 'any' | 'count' | 'and' | 'both' | 'or' | 'neither' | 'not every';
/** 一个名词短语：写出来的样子、它是哪一种、它说的是什么。 */
type Who = [text: string, kind: Kind, q: (f: Holds, all: string[]) => boolean];

const CUSTOMERS = ['Ann', 'Bob', '?c'];
const ORDERS = ['O1', 'O2', '?o'];
const WORLDS = Array.from({ length: 512 }, (_, w): World => (c, o) => !!((w >> (CUSTOMERS.indexOf(c) * 3 + ORDERS.indexOf(o))) & 1));
const table = (f: (w: World) => boolean) => WORLDS.map((w) => (f(w) ? '1' : '0')).join('');

const some = (f: Holds, xs: string[]) => xs.some(f);
const every = (f: Holds, xs: string[]) => xs.every(f);
const count = (ok: (n: number) => boolean) => (f: Holds, xs: string[]) => ok(xs.filter(f).length);
const nouns = (en: boolean, [one, many]: [string, string], [x, y]: [string, string]): Who[] => {
  const n = (det: string, zh: string, plural = false) => (en ? `${det} ${plural ? many : one}` : `${zh}${one}`);
  return [
    [x, 'name', (f) => f(x === '小安' ? 'Ann' : x)],
    [n(/^o/.test(one) ? 'an' : 'a', '某'), 'a', some],
    [n('every', '每个'), 'every', every],
    [n('no', '没有'), 'no', (f, xs) => !xs.some(f)],
    [n('any', '任何'), 'any', some],
    [n('at least 2', '至少 2 个', true), 'count', count((k) => k >= 2)],
    [n('at most 1', '至多 1 个'), 'count', count((k) => k <= 1)],
    [n('exactly 2', '恰好 2 个', true), 'count', count((k) => k === 2)],
    [en ? `${x} and ${y}` : `${x}和 ${y}`, 'and', (f) => f(x === '小安' ? 'Ann' : x) && f(y)],
    [en ? `${x} or ${y}` : `${x}或 ${y}`, 'or', (f) => f(x === '小安' ? 'Ann' : x) || f(y)],
    ...(en ? [[`both ${x} and ${y}`, 'both', (f) => f(x) && f(y)] as Who] : []),
    ...(en ? [[`neither ${x} nor ${y}`, 'neither', (f) => !f(x) && !f(y)] as Who] : []),
    [n('not every', '不是每个'), 'not every', (f, xs) => !xs.every(f)],
  ];
};

/** 怎么说。not：带着“不”；back：先说订单（被动）；all：中文写了“都”。 */
interface Way { say: (c: string, o: string) => string; as: 'fact' | 'must' | 'if' | 'unless' | 'ask'; not?: true; back?: true; all?: true; only?: Kind[] }
const many = (s: string) => /customers|orders| and /.test(s);
const EN: Record<string, Way> = {
  fact: { as: 'fact', say: (c, o) => `${c} ${many(c) ? 'place' : 'places'} ${o}.` },
  not: { as: 'fact', not: true, say: (c, o) => `${c} ${many(c) ? 'do' : 'does'} not place ${o}.` },
  must: { as: 'must', say: (c, o) => `${c} must place ${o}.` },
  'must not': { as: 'must', not: true, say: (c, o) => `${c} must not place ${o}.` },
  may: { as: 'must', only: ['no', 'neither'], say: (c, o) => `${c} may place ${o}.` },
  if: { as: 'if', say: (c, o) => `If ${c} ${many(c) ? 'place' : 'places'} ${o}, then Marina offers O2 to Bob.` },
  'if not': { as: 'if', not: true, say: (c, o) => `If ${c} ${many(c) ? 'do' : 'does'} not place ${o}, then Marina offers O2 to Bob.` },
  unless: { as: 'unless', say: (c, o) => `Marina must offer O2 to Bob, unless ${c} ${many(c) ? 'place' : 'places'} ${o}.` },
  'unless first': { as: 'unless', say: (c, o) => `Unless ${c} ${many(c) ? 'place' : 'places'} ${o}, Marina must offer O2 to Bob.` },
  ask: { as: 'ask', say: (c, o) => `${many(c) ? 'Do' : 'Does'} ${c} place ${o}?` },
  passive: { as: 'fact', back: true, say: (c, o) => `${o} ${many(o) ? 'are' : 'is'} placed by ${c}.` },
  'not passive': { as: 'fact', back: true, not: true, say: (c, o) => `${o} ${many(o) ? 'are' : 'is'} not placed by ${c}.` },
  'must passive': { as: 'must', back: true, say: (c, o) => `${o} must be placed by ${c}.` },
  'must not passive': { as: 'must', back: true, not: true, say: (c, o) => `${o} must not be placed by ${c}.` },
  'if passive': { as: 'if', back: true, say: (c, o) => `If ${o} ${many(o) ? 'are' : 'is'} placed by ${c}, then Marina offers O2 to Bob.` },
};
const ZH: Record<string, Way> = Object.fromEntries(['', '都'].flatMap((d): [string, Way][] => {
  const all = d ? { all: true as const, only: ['every', 'any', 'and', 'or'] as Kind[] } : {};
  return ([
    ['陈述', { as: 'fact', say: (c, o) => `${c}${d}提交 ${o}。` }],
    ['没有', { as: 'fact', not: true, say: (c, o) => `${c}${d}没有提交 ${o}。` }],
    ['必须', { as: 'must', say: (c, o) => `${c}${d}必须提交 ${o}。` }],
    ['不得', { as: 'must', not: true, say: (c, o) => `${c}${d}不得提交 ${o}。` }],
    ['如果', { as: 'if', say: (c, o) => `如果${c}${d}提交 ${o}，则 Marina 给 Bob 提供 O2。` }],
    ['如果没有', { as: 'if', not: true, say: (c, o) => `如果${c}${d}没有提交 ${o}，则 Marina 给 Bob 提供 O2。` }],
    ['除非', { as: 'unless', say: (c, o) => `Marina 必须给 Bob 提供 O2，除非${c}${d}提交 ${o}。` }],
    ['除非在前', { as: 'unless', say: (c, o) => `除非${c}${d}提交 ${o}，否则 Marina 必须给 Bob 提供 O2。` }],
    ['问', { as: 'ask', say: (c, o) => `${c}${d}提交 ${o} 吗？` }],
    ...(d ? [] : [
      ['由', { as: 'fact', back: true, say: (c, o) => `${o} 由${c}提交。` }],
      ['必须由', { as: 'must', back: true, say: (c, o) => `${o} 必须由${c}提交。` }],
      ['如果由', { as: 'if', back: true, say: (c, o) => `如果 ${o} 由${c}提交，则 Marina 给 Bob 提供 O2。` }],
    ] as [string, Way][]),
  ] as [string, Way][]).map(([name, way]) => [d ? `${name}（都）` : name, { ...way, ...all }]);
}));

/** 照字面先后读：先说的管得宽，“不”紧跟着先说的那一个。 */
function literal(way: Way, [, ck, cq]: Who, [, ok, oq]: Who): string {
  const said = way.as === 'fact' || way.as === 'must';
  // 句子开头的 any、写了“都”的“任何”是每一个；禁止里的 a 也是随便哪一个
  const head = (k: Kind, q: Who[2], first: boolean) => (first && ((k === 'any' && (said || way.all)) || (k === 'a' && way.not && way.as === 'must')) ? every : q);
  const [C, O] = [head(ck, cq, !way.back), head(ok, oq, !!way.back)];
  const not = (b: boolean) => (way.not ? !b : b);
  return table((w) => (way.back ? O((o) => not(C((c) => w(c, o), CUSTOMERS)), ORDERS) : C((c) => not(O((o) => w(c, o), ORDERS)), CUSTOMERS)));
}

/** 编译出来的意思在一种情形里成不成立。提供 O2 那件事当作没有：条件句整句成立，就是条件不成立。 */
function holds(s: Sense, w: World, as: Way['as']): boolean {
  type Env = Record<string, string>;
  const all = (kind: string) => (kind.includes('customer') ? CUSTOMERS : ORDERS);
  const at = (t: Term, e: Env): string => (t.t === 'var' ? e[t.v] : t.t === 'obj' ? t.id.replace(/^.*:/, '') : '');
  const form = (f: Form, e: Env): boolean => {
    switch (f.t) {
      case 'true': return true;
      case 'pred': return f.p.includes('place') && w(at(f.xs[0], e), at(f.xs[1], e));
      case 'cmp': return (at(f.a, e) === at(f.b, e)) === (f.op === '=');
      case 'not': return !form(f.f, e);
      case 'and': return f.fs.every((x) => form(x, e));
      case 'or': return f.fs.some((x) => form(x, e));
      case 'all': return all(f.kind).every((x) => !form(f.when, { ...e, [f.v]: x }) || form(f.f, { ...e, [f.v]: x }));
      case 'num': {
        const k = all(f.kind).filter((x) => form(f.when, { ...e, [f.v]: x }) && form(f.f, { ...e, [f.v]: x })).length;
        return f.op === '>=' ? k >= +f.n : f.op === '<=' ? k <= +f.n : k === +f.n;
      }
      default: throw new Error(f.t);
    }
  };
  if (s.t === 'ask') return form(s.f!, {});
  if (s.t !== 'rule') throw new Error(s.t);
  const envs = s.vars.reduce<Env[]>((es, v) => es.flatMap((e) => all(v.kind).map((x) => ({ ...e, [v.v]: x }))), [{}]);
  const whole = envs.every((e) => !form(s.body, e) || s.concls.every((c) => form(c.f, e)));
  return as === 'if' ? !whole : whole;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** 意思是清楚的，只是不能这样断言。 */
const CLAIMS = new Set(['needs-name', 'names-settle', 'or-claim', 'bound-claim', 'bound-count', 'kind-claim']);
const from = compile(WORDS).items.length;
/** 一批句子各是什么意思；读不出来的是 null。 */
function read(texts: string[]) {
  const p = compile(`${WORDS}\n${texts.join('\n')}`);
  const bad = new Map(p.problems.map((x) => [x.item, x]));
  assert.equal(p.items.length, from + texts.length);
  return texts.map((_, i) => ({ sense: p.items[from + i].sense, logic: p.items[from + i].logic, problem: bad.get(from + i) }));
}

for (const [lang, ways, cs, os] of [
  ['en', EN, nouns(true, ['customer', 'customers'], ['Ann', 'Bob']), nouns(true, ['order', 'orders'], ['O1', 'O2'])],
  ['zh', ZH, nouns(false, ['顾客', '顾客'], ['小安', 'Bob']), nouns(false, ['订单', '订单'], ['O1', 'O2']).filter(([, k]) => k !== 'no' && k !== 'not every')],
] as const) {
  const cells = Object.entries(ways).flatMap(([name, way]) => cs.filter(([, k]) => !way.only || way.only.includes(k)).flatMap((c) => os.map((o) => ({ name, way, c, o, text: cap(way.say(c[0], o[0])), want: literal(way, c, o) }))));
  const got = read(cells.map((x) => x.text));

  test(`${lang}：${cells.length} 格，收下的都是照字面读出来的那个意思`, () => {
    let taken = 0;
    cells.forEach((x, i) => {
      const { sense, logic, problem } = got[i];
      if (problem || !sense) return;
      taken++;
      assert.equal(table((w) => holds(sense, w, x.way.as)), x.want, `${x.text} ⟹ ${logic}`);
    });
    assert.ok(taken > cells.length / 4, `只收了 ${taken} 句`);
  });

  test(`${lang}：说不清的，列出来的读法里有照字面读出来的那一种`, () => {
    const split = cells.map((x, i) => ({ ...x, readings: got[i].problem?.readings ?? [] })).filter((x) => x.readings.length);
    const back = read(split.flatMap((x) => x.readings.map((r) => r.text)));
    let k = 0;
    for (const { text, way, want, readings } of split) {
      const said = readings.map((r) => {
        const { sense, problem } = back[k++];
        assert.ok(sense && (!problem || CLAIMS.has(problem.code)), `${text} → ${r.text}：${problem?.text}`);
        return table((w) => holds(sense, w, way.as));
      });
      assert.ok(said.includes(want), `${text} → ${readings.map((r) => r.text).join(' | ')}`);
    }
    assert.ok(split.length > cells.length / 4);
  });

  test(`${lang}：对一个人说不清的话，对每个人、对几个人说也说不清`, () => {
    const taken = (x: (typeof cells)[number]) => !got[cells.indexOf(x)].problem;
    const unclear = cells.filter((x, i) => x.c[1] === 'name' && got[i].problem?.code === 'many-senses');
    assert.ok(unclear.length > 10);
    for (const x of unclear) {
      for (const y of cells.filter((y) => y.way === x.way && y.o === x.o && ['every', 'and', 'both', 'or', 'count'].includes(y.c[1]))) assert.equal(taken(y), false, `${x.text} 说不清，${y.text} 却收下了`);
    }
  });
}

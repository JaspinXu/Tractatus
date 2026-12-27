/**
 * 6.231 算式也有断法：10% of A plus B，是先加还是先取几成？
 *
 * 和 brackets.test.ts 一个办法：只造算式，不解析，每一种拼法都带着算出来的数。
 * 同一串字拼得出两个不同的数，就不许收下；只有一个数的，收下的就得是它。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Term } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

/** 两张订单的总额各是多少；挑不凑巧的数，算法不同结果就不同。 */
const CASES = [[70, 11], [13, 200], [1000, 37], [0.5, 90]] as const;
const val = (f: (a: number, b: number) => number) => CASES.map(([a, b]) => f(a, b));

/** money：是钱还是光秃秃的数；solo：单独一项，前后接什么都不会拆开；chain：用哪种运算连起来的。 */
interface E { s: string; money: boolean; v: number[]; solo?: true; chain?: string }

const each = (a: E, f: (x: number) => number): number[] => a.v.map(f);
const both = (a: E, b: E, f: (x: number, y: number) => number): number[] => a.v.map((x, i) => f(x, b.v[i]));

function build(en: boolean) {
  const signs = en
    ? { '+': [' + ', ' plus '], '-': [' - ', ' minus '], '*': [' × ', ' times '], '/': [' / ', ' divided by '] }
    : { '+': [' + ', '加'], '-': [' - ', '减'], '*': [' × ', '乘以'], '/': [' / ', '除以'] };
  const atoms: E[] = [
    { s: en ? "O1's total" : 'O1 的总额', money: true, v: val((a) => a), solo: true }, { s: en ? "O2's total" : 'O2 的总额', money: true, v: val((_, b) => b), solo: true },
    { s: en ? '5 SGD' : '5 新元', money: true, v: val(() => 5), solo: true }, { s: '2', money: false, v: val(() => 2), solo: true },
  ];
  const seen: E[][] = [atoms];
  const of = (n: number): E[] => (seen[n] ??= [
    ...of(n - 1).flatMap((x): E[] => [
      ...(x.solo ? [] : [{ s: `(${x.s})`, money: x.money, v: x.v, solo: true as const }]),
      ...(x.money ? (en
        ? [{ s: `10% of ${x.s}`, v: each(x, (y) => y * 0.1) }, { s: `half of ${x.s}`, v: each(x, (y) => y / 2) }, { s: `3 times ${x.s}`, v: each(x, (y) => y * 3) }]
        : [{ s: `${x.s}的 10%`, v: each(x, (y) => y * 0.1) }, { s: `${x.s}的一半`, v: each(x, (y) => y / 2) }, { s: `${x.s}的 3 倍`, v: each(x, (y) => y * 3) }]).map((y): E => ({ ...y, money: true })) : []),
    ]),
    ...Array.from({ length: n }, (_, k) => k).flatMap((k) => of(k).flatMap((a) => of(n - 1 - k).flatMap((b): E[] => {
      const join = (op: keyof typeof signs, money: boolean, v: number[]): E[] => signs[op].map((w) => ({ s: a.s + w + b.s, money, v, chain: op }));
      return [
        ...(a.money === b.money ? join('+', a.money, both(a, b, (x, y) => x + y)) : []),
        // 连着减、连着除，谁都从左往右算
        ...(a.money === b.money && b.chain !== '-' ? join('-', a.money, both(a, b, (x, y) => x - y)) : []),
        ...(a.money && b.money ? [] : join('*', a.money || b.money, both(a, b, (x, y) => x * y))),
        ...(!b.money && b.chain !== '/' ? join('/', a.money, both(a, b, (x, y) => x / y)) : []),
        ...(!en && a.money && b.money && !a.chain && !b.chain ? [{ s: `${a.s}和 ${b.s}之和`, money: true, v: both(a, b, (x, y) => x + y) }] : []),
      ];
    }))),
  ]);
  return Array.from({ length: 4 }, (_, n) => of(n)).flat().filter((x) => x.money && !x.solo);
}

const p = compile(WORDS);
const from = p.items.length;
/** 编译出来的算式在一种情形里等于多少。 */
function worth(t: Term, [a, b]: readonly [number, number]): number {
  switch (t.t) {
    case 'val': return t.v.t === 'num' ? t.v.n.split('/').map(Number).reduce((x, y) => x / y) : NaN;
    case 'attr': return JSON.stringify(t.x).includes('O1') ? a : b;
    case 'calc': {
      const [x, y] = [worth(t.a, [a, b]), worth(t.b, [a, b])];
      return { '+': x + y, '-': x - y, '*': x * y, '/': x / y }[t.op];
    }
    default: return NaN;
  }
}
const show = (v: number[]) => v.map((x) => x.toFixed(6)).join(' ');

for (const lang of ['en', 'zh'] as const) {
  const said = new Map<string, Set<string>>();
  for (const x of build(lang === 'en')) {
    const s = lang === 'en' ? `If ${x.s} is more than 100 SGD, then O2 is late.` : `如果 ${x.s} 超过 100 新元，则 O2 延误。`;
    said.set(s, (said.get(s) ?? new Set()).add(show(x.v)));
  }
  const step = process.env.BRACKETS ? 1 : 7;
  const some = [...said].filter((_, i) => i % step === 0);
  const taken = some.filter(([s]) => p.means(s) !== null);

  test(`${lang}：${said.size} 个算式，有两种算法的不收`, () => {
    assert.ok([...said.values()].filter((m) => m.size > 1).length > 1000);
    assert.deepEqual(taken.filter(([, m]) => m.size > 1).map(([s]) => s), []);
  });
  test(`${lang}：只有一种算法的，收下的就是它`, () => {
    const q = compile(`${WORDS}\n${taken.map(([s]) => s).join('\n')}`);
    taken.forEach(([s, m], i) => {
      const { sense, logic } = q.items[from + i];
      const c = sense?.t === 'rule' && sense.body.t === 'cmp' ? sense.body : assert.fail(s);
      assert.equal(show(CASES.map((x) => worth(c.a, x))), [...m][0], `${s} ⟹ ${logic}`);
    });
    assert.ok(taken.length > some.length / 20, `只收了 ${taken.length} / ${some.length}`);
  });
}

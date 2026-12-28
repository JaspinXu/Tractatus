/**
 * 矛盾查找器对不对，用笨办法核：随机造几条规则，把小世界一个不漏地枚举一遍。
 * 枚举撞得上而它没找到，是漏报；它找到而枚举撞不上，是误报。
 *
 * WORLDS=4000 跑久一点；SEED=2 换一批，几个进程就能一起跑。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, conflicts } from '../src/index.ts';
import { lawsOf } from '../src/logic/judge.ts';
import { World, type Told } from '../src/logic/world.ts';

const HEAD = `
A customer is a kind of thing. An order is a kind of thing.
A customer can be a member. A customer can place an order.
An order can be damaged. An order can be a final sale. An order can be insured. An order can be refundable.
An order has an age in days.
`;
const AGES = [10, 15, 17, 20, 25];

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rules(rnd: () => number): string {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const rule = (): string => {
    const head = pick(['refundable', 'refundable', 'insured']);
    const conds: string[] = [];
    const n = 1 + Math.floor(rnd() * 3);
    let customer = false;
    for (let i = 0; i < n; i++) {
      const c = pick(['damaged', 'sale', 'age', 'age', 'places', 'insured', 'not']);
      if (c === 'damaged') conds.push('the order is damaged');
      if (c === 'sale') conds.push('the order is a final sale');
      if (c === 'age') conds.push(`the order's age is ${pick(['at most', 'less than', 'at least', 'more than'])} ${pick([15, 20])} days`);
      if (c === 'places' && !customer) {
        customer = true;
        conds.push('a customer places the order');
        if (rnd() < 0.5) conds.push('the customer is a member');
      }
      if (c === 'insured' && head === 'refundable') conds.push('the order is insured');
      if (c === 'not') conds.push(head === 'refundable' && rnd() < 0.4 ? 'the order is not insured' : 'the order is not damaged');
    }
    const then = `the order is ${rnd() < 0.42 ? 'not ' : ''}${head}`;
    if (!conds.length) return `For every order, ${then}.`;
    return `For every order, if ${conds.join(' and ')}, then ${then}.`;
  };
  return Array.from({ length: 2 + Math.floor(rnd() * 3) }, rule).join('\n');
}

const runs = Number(process.env.WORLDS ?? 60);
const batch = Number(process.env.SEED ?? 0) * 1_000_000;
test(`${runs} 组随机规则，和穷举小世界的结果一致`, () => {
  let clashing = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const text = rules(random(batch + seed));
    const p = compile(`${HEAD}\n${text}`);
    assert.deepEqual(p.problems.map((x) => x.text), [], text);
    const found = conflicts(p).filter((c) => c.kind === 'clash');
    const laws = lawsOf(p);
    const things = [{ v: 'c', kind: 'k:customer' }, { v: 'o', kind: 'k:order' }];
    let hit: string | undefined;
    // 没有规则能推出“投保”时，它就是可以直接给的事实
    const basic = !laws.some(({ rule: { head } }) => head.t === 'pred' && !head.neg && head.p === 'p:insured');
    for (let bits = 0; bits < (basic ? 32 : 16) && !hit; bits++) for (const age of AGES) {
      const told: Told[] = [{ f: 'a:order.age', x: 'o', val: `#${age}` }];
      if (bits & 1) told.push({ p: 'p:damaged', xs: ['o'] });
      if (bits & 2) told.push({ p: 'p:final sale', xs: ['o'] });
      if (bits & 4) told.push({ p: 'p:place', xs: ['c', 'o'] });
      if (bits & 8) told.push({ p: 'p:member', xs: ['c'] });
      if (bits & 16) told.push({ p: 'p:insured', xs: ['o'] });
      const w = new World(p.lex, laws, things, told);
      // 给的事实自己就和规则相反，这样的情形不会有；要找的是规则推出来的“是”撞上“不”
      if (w.clashes.length && w.clashes.every((c) => c.yes.why.law)) hit = JSON.stringify(told);
    }
    if (hit) clashing++;
    assert.equal(found.length > 0, !!hit, `${text}\n枚举：${hit ?? '撞不上'}\n查找：${found.map((c) => c.scene).join(' | ') || '没找到'}`);
  }
  assert.ok(clashing > runs / 5 && clashing < runs, `${clashing}/${runs} 组有矛盾，两种情况都要覆盖到`);
});

/**
 * 要求和要求：随机造几条，说的都是同一位顾客。顾客是什么样的人是给定的，别的都可以由着他去做；
 * 有那么一种人，无论怎么做都做不到两条，就是没法同时做到。
 */
interface Must { text: string; who: string[]; ok: (w: Doing) => boolean }
/** 他每一种订单各提交几个（按有没有损坏、投没投保分四种），推不推荐 Ann，额度是多少。 */
interface Doing { n: number[]; refer: boolean; limit: number }

function musts(rnd: () => number): Must[] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const one = (): Must => {
    const who = ['a member', 'trusted'].filter(() => rnd() < 0.35);
    const every = (no = 'Every') => `${no} customer${who.map((w, i) => `${i ? ' and' : ''} who is ${w}`).join('')}`;
    const what = ['damaged', 'insured'].filter(() => rnd() < 0.35);
    const that = what.map((w, i) => `${i ? ' and' : ''} that are ${w}`).join('');
    const sum = (d: Doing) => d.n.reduce((s, k, i) => (what.every((w) => (w === 'damaged' ? i & 1 : i & 2)) ? s + k : s), 0);
    const n = 1 + Math.floor(rnd() * 3);
    switch (pick(['least', 'least', 'most', 'none', 'refer', 'limit', 'limit'])) {
      case 'least': return { who, text: `${every()} must place at least ${n} orders${that}.`, ok: (d) => sum(d) >= n };
      case 'most': return { who, text: `${every('No')} may place more than ${n} orders${that}.`, ok: (d) => sum(d) <= n };
      case 'none': return { who, text: `${every('No')} may place any order${that.replaceAll('that are', 'that is')}.`, ok: (d) => sum(d) === 0 };
      case 'refer': {
        const not = rnd() < 0.5;
        return { who, text: `${every()} must${not ? ' not' : ''} trust Ann.`, ok: (d) => d.refer !== not };
      }
      default: {
        const [op, ok] = pick<[string, (a: number, b: number) => boolean]>([['at least', (a, b) => a >= b], ['at most', (a, b) => a <= b], ['more than', (a, b) => a > b], ['less than', (a, b) => a < b], ['exactly', (a, b) => a === b]]);
        const k = pick([2, 3, 4]);
        return { who, text: `${every()}'s limit must be ${op} ${k}.`.replace(/^Every customer(.+)'s limit/, 'The limit of every customer$1'), ok: (d) => ok(d.limit, k) };
      }
    }
  };
  return Array.from({ length: 2 + Math.floor(rnd() * 2) }, one);
}
/** 各种做法：每种订单 0 到 3 个，额度在几个界限上下都取到。 */
const DOINGS: Doing[] = Array.from({ length: 256 }, (_, i) => [i & 3, (i >> 2) & 3, (i >> 4) & 3, i >> 6]).flatMap((n) => [true, false].flatMap((refer) => [1, 2, 2.5, 3, 3.5, 4, 5].map((limit) => ({ n, refer, limit }))));

test(`${runs * 3} 组随机要求，没法同时做到的一对不漏，做得到的一对不报`, () => {
  let torn = 0;
  for (let seed = 1; seed <= runs * 3; seed++) {
    const all = musts(random(batch + seed + 5000));
    const words = `A customer is a kind of thing. An order is a kind of thing. A customer can be a member. A customer can be trusted. A customer can place an order. A customer can trust a customer.
A customer has a limit, which is a number. An order can be damaged. An order can be insured. Ann is a customer.`;
    const p = compile(`${words}\n${all.map((x) => x.text).join('\n')}`);
    const first = p.items.length - all.length;
    assert.deepEqual(p.problems.map((x) => x.text), [], all.map((x) => x.text).join('\n'));
    const found = new Set(conflicts(p).filter((c) => c.kind === 'torn').map((c) => c.items.map((i) => i - first).sort().join()));
    all.forEach((a, i) => all.slice(0, i).forEach((b, j) => {
      // 两条都管得着的那种人总是有的；看他怎么做都不行吗
      const never = !DOINGS.some((d) => a.ok(d) && b.ok(d));
      if (never) torn++;
      assert.equal(found.has([j, i].join()), never, `${b.text}\n${a.text}`);
    }));
  }
  assert.ok(torn > runs / 5, `只有 ${torn} 对做不到`);
});

/**
 * 几条凑在一起：随机造三到五条，把所有“做不到、去掉哪一条就做得到”的组合一个不漏地枚举出来，和找到的一模一样才算对。
 * 点了名的 O1、O2 有没有损坏、投没投保，年纪多大，是给定的；提交哪几种订单、额度和费用是多少，由着他去做。
 */
interface Part { text: string; about: 'orders' | 'sums'; ok: (d: Act, g: Fixed) => boolean }
interface Act { n: number[]; named: [boolean, boolean]; limit: number; fee: number }
interface Fixed { named: [number, number]; age: number }

function parts(rnd: () => number): Part[] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const who = () => pick(['', '', '', ' who is a member', ' who is trusted']);
  const cmp = pick<'orders' | 'sums'>(['orders', 'orders', 'sums']);
  const orders = (): Part => {
    const what = ['damaged', 'insured'].flatMap((w, i) => (rnd() < 0.4 ? [{ w, i, not: rnd() < 0.35 }] : []));
    const is = (kind: number) => what.every(({ i, not }) => !!(kind & (1 << i)) !== not);
    const that = (be: string) => what.map(({ w, not }, i) => `${i ? ' and' : ''} that ${be}${not ? ' not' : ''} ${w}`).join('');
    const sum = (d: Act, g: Fixed) => d.n.reduce((s, k, i) => s + (is(i) ? k : 0), 0) + d.named.filter((yes, i) => yes && is(g.named[i])).length;
    const n = 1 + Math.floor(rnd() * 3);
    const o = pick([0, 1] as const);
    switch (pick(['least', 'least', 'most', 'most', 'none', 'one', 'one', 'not', 'or'])) {
      case 'least': return { about: 'orders', text: `Every customer${who()} must place at least ${n} orders${that('are')}.`, ok: (d, g) => sum(d, g) >= n };
      case 'most': return { about: 'orders', text: `No customer${who()} may place more than ${n} orders${that('are')}.`, ok: (d, g) => sum(d, g) <= n };
      case 'none': return { about: 'orders', text: `No customer${who()} may place any order${that('is')}.`, ok: (d, g) => sum(d, g) === 0 };
      case 'one': return { about: 'orders', text: `Every customer${who()} must place O${o + 1}.`, ok: (d) => d.named[o] };
      case 'not': return { about: 'orders', text: `No customer${who()} may place O${o + 1}.`, ok: (d) => !d.named[o] };
      default: return { about: 'orders', text: `For every customer${who()}, it must hold that the customer places O1 or the customer places O2.`, ok: (d) => d.named[0] || d.named[1] };
    }
  };
  const sums = (): Part => {
    const [up, k] = [rnd() < 0.5, 1 + Math.floor(rnd() * 5)];
    const what = pick(['limit', 'fee', 'both'] as const);
    const of = (d: Act) => (what === 'both' ? d.limit + d.fee : d[what]);
    const age = what !== 'both' && rnd() < 0.3;
    return {
      about: 'sums',
      text: `For every customer${who()}, the customer's ${what === 'both' ? "limit + the customer's fee" : what} must be ${up ? 'at least' : 'at most'} ${age ? "the customer's age" : k}.`,
      ok: (d, g) => (up ? of(d) >= (age ? g.age : k) : of(d) <= (age ? g.age : k)),
    };
  };
  return Array.from({ length: 3 + Math.floor(rnd() * 3) }, cmp === 'orders' ? orders : sums);
}
/** 每种订单 0 到 3 个（按有没有损坏、投没投保分四种），O1、O2 各交不交。 */
const PLACED: Act[] = Array.from({ length: 1024 }, (_, i) => ({ n: [i & 3, (i >> 2) & 3, (i >> 4) & 3, (i >> 6) & 3], named: [!!(i & 256), !!(i & 512)], limit: 0, fee: 0 }));
const HALVES = Array.from({ length: 33 }, (_, i) => i / 2 - 8);
const SUMS: Act[] = HALVES.flatMap((limit) => HALVES.map((fee): Act => ({ n: [0, 0, 0, 0], named: [false, false], limit, fee })));
const GIVEN: Record<Part['about'], Fixed[]> = {
  orders: Array.from({ length: 16 }, (_, i) => ({ named: [i & 3, i >> 2], age: 0 })),
  sums: Array.from({ length: 9 }, (_, age) => ({ named: [0, 0], age })),
};

test(`${runs * 5} 组三到五条的随机要求，凑在一起才做不到的一组不漏，做得到的一组不报`, () => {
  const sizes = new Map<number, number>();
  for (let seed = 1; seed <= runs * 5; seed++) {
    const all = parts(random(batch + seed + 90000));
    const text = all.map((x) => x.text).join('\n');
    const p = compile(`A customer is a kind of thing. An order is a kind of thing. A customer can be a member. A customer can be trusted. A customer can place an order.
A customer has a limit, which is a number. A customer has a fee, which is a number. A customer has an age, which is a number. An order can be damaged. An order can be insured. O1 and O2 are orders.
${text}`);
    const first = p.items.length - all.length;
    assert.deepEqual(p.problems.map((x) => x.text), [], text);
    const found = conflicts(p).filter((c) => c.kind === 'torn').map((c) => c.items.map((i) => i - first).sort().join());
    // 每条要求在每种给定的情形下，哪些做法做得到：一种做法占一位，几条合起来就是按位与
    const can = all.map((x) => GIVEN[x.about].map((g) => {
      const acts = x.about === 'orders' ? PLACED : SUMS;
      const bits = new Uint32Array(Math.ceil(acts.length / 32));
      acts.forEach((d, i) => { if (x.ok(d, g)) bits[i >> 5] |= 1 << (i & 31); });
      return bits;
    }));
    const least: number[][] = [];
    const sets = Array.from({ length: 1 << all.length }, (_, bits) => all.flatMap((_, i) => ((bits >> i) & 1 ? [i] : []))).filter((x) => x.length > 1).sort((a, b) => a.length - b.length);
    for (const at of sets) {
      if (least.some((x) => x.every((i) => at.includes(i)))) continue;
      if (can[at[0]].some((_, g) => can[at[0]][g].every((_, w) => !at.reduce((x, i) => x & can[i][g][w], -1)))) least.push(at);
    }
    for (const x of least) sizes.set(x.length, (sizes.get(x.length) ?? 0) + 1);
    assert.deepEqual(found.sort(), least.map((x) => x.join()).sort(), text);
  }
  assert.ok((sizes.get(3) ?? 0) > runs / 10, `三条凑在一起的只有 ${sizes.get(3)} 组`);
});

/**
 * 几笔、每笔多少、合计多少连在一起：每一笔的数落在几个界限之间的哪一段（七段），是不是损坏的（两种），
 * 把至多六笔的每一种搭配都试一遍，看合计够不够得着。数可以是负的，也可以不是整数。
 * 求解器把“几笔”当成可以有半笔，所以可能漏；报出来的一处也不许错。
 */
interface Rule3 { text: string; every?: (c: Class) => boolean; many?: (ns: number[]) => boolean; sum?: ['at least' | 'at most', number] }
interface Class { bad: boolean; low: number; high: number }
const BANDS: [number, number][] = [[-Infinity, 1], [1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, Infinity]];
const CLASSES: Class[] = [false, true].flatMap((bad) => BANDS.map(([low, high]) => ({ bad, low, high })));
const PICKS: number[][] = (() => {
  const out: number[][] = [];
  const go = (from: number, left: number, ns: number[]): void => {
    out.push(ns);
    for (let i = from; left && i < CLASSES.length; i++) go(i, left - 1, ns.map((n, k) => (k === i ? n + 1 : n)));
  };
  go(0, 6, CLASSES.map(() => 0));
  return out;
})();

function amounts(rnd: () => number): Rule3[] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const one = (): Rule3 => {
    const [k, up, n] = [1 + Math.floor(rnd() * 3), rnd() < 0.5, 1 + Math.floor(rnd() * 3)];
    const bad = rnd() < 0.35;
    // 这一段里的数，都不低于（不超过）k 吗：开区间的两头够不着
    const at = (c: Class) => (up ? c.low >= k : c.high <= k);
    const some = rnd() < 0.5;
    const which = (c: Class) => (!bad || c.bad) && (!some || at(c));
    const that = `${bad ? ' damaged' : ''} orders${some ? ` whose total is ${up ? 'at least' : 'at most'} ${k} SGD` : ''}`;
    const total = (ns: number[]) => ns.reduce((sum, m, i) => sum + (which(CLASSES[i]) ? m : 0), 0);
    switch (pick(['least', 'least', 'most', 'every', 'every', 'sum', 'sum', 'sum'])) {
      case 'least': return { text: `Every customer must place at least ${n}${that}.`, many: (ns) => total(ns) >= n };
      case 'most': return { text: `No customer may place more than ${n}${that}.`, many: (ns) => total(ns) <= n };
      case 'every': return { text: `The total of every${bad ? ' damaged' : ''} order must be ${up ? 'at least' : 'at most'} ${k} SGD.`, every: (c) => (bad && !c.bad) || at(c) };
      default: {
        const K = 1 + Math.floor(rnd() * 6);
        return { text: `For every customer, the sum of the totals of the orders that the customer places must be ${up ? 'at least' : 'at most'} ${K} SGD.`, sum: [up ? 'at least' : 'at most', K] };
      }
    }
  };
  return Array.from({ length: 3 + Math.floor(rnd() * 2) }, one);
}
/** 这几条能不能都做到。 */
function feasible(rules: Rule3[]): boolean {
  const ok = CLASSES.map((c) => rules.every((r) => !r.every || r.every(c)));
  // 随便来一个订单，它的总额就没有一个数是都行的
  if ([false, true].some((bad) => !CLASSES.some((c, i) => c.bad === bad && ok[i]))) return false;
  const least = Math.max(-Infinity, ...rules.flatMap((r) => (r.sum?.[0] === 'at least' ? [r.sum[1]] : [])));
  const most = Math.min(Infinity, ...rules.flatMap((r) => (r.sum?.[0] === 'at most' ? [r.sum[1]] : [])));
  if (least > most) return false;
  return PICKS.some((ns) => {
    if (ns.some((n, i) => n && !ok[i]) || rules.some((r) => r.many && !r.many(ns))) return false;
    let [low, high, lowIn, highIn] = [0, 0, true, true];
    ns.forEach((n, i) => {
      if (!n) return;
      const { low: a, high: b } = CLASSES[i];
      low += n * a;
      high += n * b;
      if (a !== b) lowIn = highIn = false;
    });
    return (low < most || (low === most && lowIn)) && (high > least || (high === least && highIn));
  });
}

test(`${runs * 3} 组说到合计的随机要求：报出来的一处不错，漏掉的不多`, () => {
  let [real, missed] = [0, 0];
  for (let seed = 1; seed <= runs * 3; seed++) {
    const all = amounts(random(batch + seed + 300000));
    const text = all.map((x) => x.text).join('\n');
    const p = compile(`A customer is a kind of thing. An order is a kind of thing. SGD is a unit. A customer can place an order. An order can be damaged. An order has a total in SGD.\n${text}`);
    const first = p.items.length - all.length;
    assert.deepEqual(p.problems.map((x) => x.text), [], text);
    const found = new Set(conflicts(p).filter((c) => c.kind === 'torn').map((c) => c.items.map((i) => i - first).sort().join()));
    const least: number[][] = [];
    for (const at of Array.from({ length: 1 << all.length }, (_, bits) => all.flatMap((_, i) => ((bits >> i) & 1 ? [i] : []))).filter((x) => x.length > 1).sort((a, b) => a.length - b.length)) {
      if (!least.some((x) => x.every((i) => at.includes(i))) && !feasible(at.map((i) => all[i]))) least.push(at);
    }
    const never = new Set(least.map((x) => x.join()));
    for (const x of found) assert.ok(never.has(x), `误报 ${x}\n${text}`);
    real += never.size;
    missed += [...never].filter((x) => !found.has(x)).length;
  }
  assert.ok(real > runs / 4, `只有 ${real} 组做不到`);
  if (process.env.WORLDS) console.log(`${real} 组做不到，漏了 ${missed} 组`);
  assert.ok(missed <= real * 0.15, `${real} 组里漏了 ${missed} 组`);
});


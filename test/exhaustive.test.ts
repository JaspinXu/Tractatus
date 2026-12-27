/**
 * 矛盾查找器对不对，用笨办法核：随机造几条规则，把小世界一个不漏地枚举一遍。
 * 枚举撞得上而它没找到，是漏报；它找到而枚举撞不上，是误报。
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
test(`${runs} 组随机规则，和穷举小世界的结果一致`, () => {
  let clashing = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const text = rules(random(seed));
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
    const all = musts(random(seed + 5000));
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

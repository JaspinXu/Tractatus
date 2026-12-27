/**
 * 推得对不对：引擎用了索引、半朴素迭代和挑次序，快，也容易藏错。
 * 这里另写一个又慢又笨的：把每个变量在所有东西里挨个试，一层一层反复推，直到不再有新的。
 * 随机造事实和规则，两边推出来的世界必须一模一样，问句的答案也要一样。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, judge } from '../src/index.ts';
import type { Form, Rule, Term } from '../src/lang/types.ts';

const WORDS = `A customer is a kind of thing. A gold customer is a kind of customer. An order is a kind of thing. SGD is a unit.
A customer can be a member. A customer can be trusted. A customer can refer a customer. A customer can place an order.
An order can be late. An order can be refundable. An order can be free.
An order has a total in SGD. An order can have a coupon, which is a number. An order has a fee in SGD. An order has a buyer, which is a customer.
Ann, Bob and Cat are customers. Gus is a gold customer. O1, O2, O3 and O4 are orders.`;
const C = ['Ann', 'Bob', 'Cat', 'Gus'];
const O = ['O1', 'O2', 'O3', 'O4'];

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function text(rnd: () => number): string[] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const some = (n: number, f: () => string) => Array.from({ length: Math.floor(rnd() * (n + 1)) }, f);
  const n = () => pick([1, 2, 2, 3]);
  const limit = () => pick(['at least', 'at most', 'exactly', 'more than', 'fewer than']);
  const facts = [
    ...C.filter(() => rnd() < 0.4).map((c) => `${c} is a member.`),
    ...some(6, () => { const [a, b] = [pick(C), pick(C)]; return a === b ? '' : `${a} refers ${b}.`; }),
    ...some(8, () => `${pick(C)} places ${pick(O)}.`),
    ...O.filter(() => rnd() < 0.4).map((o) => `${o} is late.`),
    ...O.filter(() => rnd() < 0.8).map((o) => `${o}'s total is ${pick([5, 10, 20, 50])} SGD.`),
    ...O.filter(() => rnd() < 0.5).map((o) => `${o}'s coupon is ${pick([1, 2, 3])}.`),
    ...O.filter(() => rnd() < 0.8).map((o) => `${o}'s buyer is ${pick(C)}.`),
  ];
  // 一层一层来：可信（可以递归）→ 可退款（可以递归，可以说“不可信”）→ 费用 → 免费
  const trusted = [
    'If customer A refers customer B and B is trusted, then A is trusted.',
    'Every gold customer is trusted.',
    `If a customer places ${limit()} ${n()} orders, then the customer is trusted.`,
    'If a customer is a member and the customer does not place any order that is late, then the customer is trusted.',
    `If the sum of the totals of the orders that a customer places is ${pick(['more than', 'at most'])} ${pick([10, 30])} SGD, then the customer is trusted.`,
    'If a customer refers every member, then the customer is trusted.',
    'If a customer places an order whose buyer is not the customer, then the customer is trusted.',
  ];
  const refundable = [
    "If an order's buyer is trusted and the order is not late, then the order is refundable.",
    'If a customer who is not trusted places an order, then the order is refundable.',
    'If a customer places order A and the customer places order B and A is refundable, then B is refundable.',
    'If an order has a coupon and the order\'s coupon is at least 2, then the order is refundable.',
    `If ${limit()} ${n()} customers who are trusted place an order, then the order is refundable.`.replace('an order', 'O2').replace('the order', 'O2'),
    "If an order's total is the largest total of the orders that are late, then the order is refundable.",
    'Every order that no customer places is refundable.',
  ];
  const fee = ["If an order is refundable, then the order's fee is 0 SGD.", "If an order is not refundable, then the order's fee is 10% of the order's total.", "If an order is late and the order is not refundable, then the order's fee is 10% of the order's total."];
  const free = ["If an order's fee is less than 1 SGD, then the order is free.", 'If the number of orders that are refundable is at least 2, then O1 is free.', "If an order's fee is not 0 SGD and the order's buyer refers a customer, then the order is free."];
  const take = (xs: string[], p: number) => xs.filter(() => rnd() < p);
  return [...new Set([...facts, ...take(trusted, 0.45), ...take(refundable, 0.45), ...(rnd() < 0.7 ? [fee[0], pick(fee.slice(1))] : []), ...take(free, 0.5)])].filter(Boolean);
}

// ── 又慢又笨的那个 ──

type Env = Record<string, string>;
class Slow {
  rel = new Map<string, Set<string>>();
  attr = new Map<string, string>();
  readonly gold = new Set(['Gus']);
  all(kind: string): string[] { return kind.includes('gold') ? ['Gus'] : kind.includes('customer') ? C : O; }
  has(p: string, xs: string[]) { return !!this.rel.get(p)?.has(xs.join()); }

  /** 数一律换成“分”，免得小数算不准；东西就是名字。算不出来是 undefined。 */
  term(t: Term, e: Env): string | number | undefined {
    switch (t.t) {
      case 'var': return e[t.v];
      case 'obj': return t.id.slice(2);
      case 'val': return t.v.t === 'num' ? t.v.n.split('/').map(Number).reduce((a, b) => a / b) : undefined;
      case 'attr': {
        const v = this.attr.get(`${t.f} ${this.term(t.x, e)}`);
        return v === undefined ? undefined : /^-?[\d.]+$/.test(v) ? Number(v) : v;
      }
      case 'calc': {
        const [a, b] = [this.term(t.a, e), this.term(t.b, e)];
        return typeof a === 'number' && typeof b === 'number' ? { '+': a + b, '-': a - b, '*': a * b, '/': a / b }[t.op] : undefined;
      }
      case 'agg': {
        const xs = this.all(t.kind).filter((x) => this.form(t.f, { ...e, [t.v]: x }));
        if (t.op === 'number') return xs.length;
        const vs = xs.map((x) => this.term(t.of!, { ...e, [t.v]: x }));
        // 每张订单都有总额，缺了一张就算不出来
        if (vs.some((v) => v === undefined)) return undefined;
        const ns = vs as number[];
        return t.op === 'sum' ? ns.reduce((a, b) => a + b, 0) : ns.length ? Math[t.op](...ns) : undefined;
      }
      default: throw new Error(t.t);
    }
  }
  form(f: Form, e: Env): boolean {
    switch (f.t) {
      case 'true': return true;
      case 'pred': { const xs = f.xs.map((x) => this.term(x, e)); return xs.every((x) => x !== undefined) && this.has(f.p, xs as string[]); }
      case 'isa': return this.all(f.kind).includes(this.term(f.x, e) as string);
      case 'has': return this.attr.has(`${f.f} ${this.term(f.x, e)}`);
      case 'not': return !this.form(f.f, e);
      case 'and': return f.fs.every((x) => this.form(x, e));
      case 'or': return f.fs.some((x) => this.form(x, e));
      case 'all': return this.all(f.kind).every((x) => !this.form(f.when, { ...e, [f.v]: x }) || this.form(f.f, { ...e, [f.v]: x }));
      case 'num': {
        const k = this.all(f.kind).filter((x) => this.form(f.when, { ...e, [f.v]: x }) && this.form(f.f, { ...e, [f.v]: x })).length;
        return { '>=': k >= +f.n, '<=': k <= +f.n, '=': k === +f.n, '>': k > +f.n, '<': k < +f.n, '!=': k !== +f.n }[f.op];
      }
      case 'cmp': {
        const [a, b] = [this.term(f.a, e), this.term(f.b, e)];
        if (a === undefined || b === undefined) return false;
        const near = typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b;
        return { '=': near, '!=': !near, '<': !near && a < b, '<=': near || a < b, '>': !near && a > b, '>=': near || a > b }[f.op];
      }
    }
  }
  /** 一层规则，反复推到不再变。同一个属性推出两个值的，记下来就算了。 */
  run(rules: Rule[]): void {
    for (let more = true; more; ) {
      more = false;
      for (const r of rules) {
        const envs = r.vars.reduce<Env[]>((es, v) => es.flatMap((e) => this.all(v.kind).map((x) => ({ ...e, [v.v]: x }))), [{}]);
        for (const e of envs) {
          if (r.head.t === 'need' || !this.form(r.body, e)) continue;
          if (r.head.t === 'pred') {
            const key = r.head.xs.map((x) => this.term(x, e)).join();
            const set = this.rel.get(r.head.p) ?? new Set();
            if (!set.has(key)) (more = true, this.rel.set(r.head.p, set.add(key)));
          } else {
            const [x, v] = [this.term(r.head.x, e), this.term(r.head.val!, e)];
            const key = `${r.head.f} ${x}`;
            if (v !== undefined && !this.attr.has(key)) (more = true, this.attr.set(key, String(v)));
          }
        }
      }
    }
  }
}

const runs = Number(process.env.WORLDS ?? 60) * 4;
test(`${runs} 组随机的事实和规则，和又慢又笨的推法结果一样`, () => {
  let derived = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const said = text(random(seed + 900));
    const p = compile(`${WORDS}\n${said.join('\n')}`);
    // 同一个属性给了两个值之类的，不在讨论之列
    if (p.problems.length) assert.fail(`${p.problems[0].text}\n${p.items[p.problems[0].item].text}`);
    const r = judge(p);
    if (r.clashes.length) continue;
    const slow = new Slow();
    const rules = p.items.flatMap((x) => x.rules ?? []);
    const layer = (r1: Rule) => (r1.body.t === 'true' && !r1.vars.length ? 0 : r1.head.t === 'pred' ? { 'p:trusted': 1, 'p:refundable': 2, 'p:free': 4 }[r1.head.p] ?? 0 : 3);
    for (const k of [0, 1, 2, 3, 4]) slow.run(rules.filter((x) => layer(x) === k));

    const fast = new Map<string, Set<string>>();
    for (const t of r.world.facts.tuples) fast.set(t.node, (fast.get(t.node) ?? new Set()).add(t.xs.map((x) => x.slice(2)).join()));
    const show = (m: Map<string, Set<string>>) => Object.fromEntries([...m].filter(([, s]) => s.size).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, s]) => [k, [...s].sort()]));
    assert.deepEqual(show(fast), show(slow.rel), said.join('\n'));
    const num = (v: string) => (v[0] === '#' ? Number(v.slice(1).split('/').map(Number).reduce((a, b) => a / b)) : v.slice(2));
    const slots = Object.fromEntries(r.world.facts.slots.map((s) => [`${s.f} ${s.x.slice(2)}`, num(s.val)]).sort());
    const mine = Object.fromEntries([...slow.attr].map(([k, v]) => [k, /^-?[\d.]+$/.test(v) ? Number(v) : v]).sort());
    assert.deepEqual(Object.keys(slots), Object.keys(mine), said.join('\n'));
    for (const [k, v] of Object.entries(slots)) assert.ok(typeof v === 'number' ? Math.abs(v - (mine[k] as number)) < 1e-9 : v === mine[k], `${k}: ${v} ≠ ${mine[k]}\n${said.join('\n')}`);
    derived += r.world.facts.tuples.filter((t) => t.why.law && p.items[t.why.law.item].rules![0].vars.length).length;
  }
  assert.ok(derived > runs, `一共只推出 ${derived} 件事`);
});

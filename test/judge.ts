/**
 * 裁判：另写的一套小语义，不用编译器自己的求值。
 *
 * 世界很小：3 位顾客、3 个订单，谁提交了什么、哪些延误、哪些损坏、总额各是多少。
 * 一句话的意思，就是它在每一种情形里成不成立（4.4、4.431）；两句话在所有情形里都一样，意思就一样。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Form, Sense, Term } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

export type Holds = (x: string) => boolean;
export interface World { place: (c: string, o: string) => boolean; offer: (o: string, c: string, s?: string) => boolean; late: Holds; damaged: Holds; member: Holds; total: (o: string) => number }

export const CUSTOMERS = ['Ann', 'Bob', '?c'];
export const ORDERS = ['O1', 'O2', '?o'];
export const SHOPS = ['Marina', '?s'];

/** 谁提交了什么，一共 512 种，一种不落。 */
export const PLACED: World[] = Array.from({ length: 512 }, (_, w) => ({
  place: (c, o) => !!((w >> (CUSTOMERS.indexOf(c) * 3 + ORDERS.indexOf(o))) & 1),
  offer: () => false, late: () => false, damaged: () => false, member: () => false, total: () => 0,
}));
/** 别的也变着来，太多了列不全：取 800 种，每次都是同样的 800 种。 */
export const MIXED: World[] = (() => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: 800 }, (_, i) => {
    const often = [0.2, 0.4, 0.5, 0.6, 0.8][i % 5];
    const pick = (xs: string[]) => { const s = new Set(xs.filter(() => random() < often)); return (x: string) => s.has(x); };
    const placed = pick(CUSTOMERS.flatMap((c) => ORDERS.map((o) => `${c} ${o}`)));
    const offered = pick(SHOPS.flatMap((s) => CUSTOMERS.flatMap((c) => ORDERS.map((o) => `${s} ${c} ${o}`))));
    const totals = new Map(ORDERS.map((o) => [o, 1 + Math.floor(random() * 3)]));
    return { place: (c, o) => placed(`${c} ${o}`), offer: (o, c, s = 'Marina') => offered(`${s} ${c} ${o}`), late: pick(ORDERS), damaged: pick(ORDERS), member: pick(CUSTOMERS), total: (o) => totals.get(o)! };
  });
})();

/** 名词短语说的是多少：对 xs 里的多少个成立。 */
export type Det = (f: Holds, xs: string[]) => boolean;
export const every: Det = (f, xs) => xs.every(f);
export const some: Det = (f, xs) => xs.some(f);
const no: Det = (f, xs) => !xs.some(f);
const count = (ok: (n: number) => boolean): Det => (f, xs) => ok(xs.filter(f).length);

/** 说在哪里：当事实、当要求、在条件里、在“除非”后面、问。 */
export type As = 'fact' | 'must' | 'if' | 'unless' | 'ask';
/** 一格：一句话，和它照字面该是什么意思。有的地方有两种都算照字面的读法。 */
export interface Cell { text: string; as: As; want: ((w: World) => boolean)[] }

/**
 * 编译出来的意思在一种情形里成不成立。条件句后面那件事（O2 可退款）当作没有：整句成立，就是条件不成立。
 * 式子先变成一串函数再去问八百种情形，不然光是反复读式子就要一分钟。
 */
function holds(s: Sense, as: As): (w: World) => boolean {
  const env = new Map<string, string>();
  const all = (kind: string) => (kind.includes('customer') ? CUSTOMERS : kind.includes('shop') ? SHOPS : ORDERS);
  const each = (v: string, x: string, f: () => boolean) => (env.set(v, x), f());
  const at = (t: Term): ((w: World) => string | number) => {
    switch (t.t) {
      case 'var': return () => env.get(t.v)!;
      case 'obj': { const id = t.id.replace(/^.*:/, ''); return () => id; }
      case 'val': { const n = t.v.t === 'num' ? +t.v.n : ''; return () => n; }
      case 'attr': { const x = at(t.x); return (w) => w.total(x(w) as string); }
      case 'calc': { const [a, b] = [at(t.a), at(t.b)]; return (w) => (a(w) as number) + (b(w) as number); }
      // 所有订单的总额：也可能是加在一起的
      case 'agg': { const [f, of] = [form(t.f), t.of && at(t.of)]; return (w) => all(t.kind).reduce((n, x) => (each(t.v, x, () => f(w)) ? n + (of ? (of(w) as number) : 1) : n), 0); }
      default: throw new Error(t.t);
    }
  };
  const form = (f: Form): ((w: World) => boolean) => {
    switch (f.t) {
      case 'true': return () => true;
      case 'pred': {
        const [a, b, c] = f.xs.map(at) as ((w: World) => string)[];
        const p = ['place', 'offer', 'late', 'damaged', 'member'].find((x) => f.p.includes(x)) as 'late' | undefined;
        return f.p.includes('place') ? (w) => w.place(a(w), b(w)) : f.p.includes('offer') ? (w) => w.offer(b(w), c(w), a(w)) : p ? (w) => w[p](a(w)) : () => false;
      }
      case 'cmp': {
        const [a, b] = [at(f.a), at(f.b)];
        const ok = { '=': (x: unknown, y: unknown) => x === y, '!=': (x: unknown, y: unknown) => x !== y, '<': (x: any, y: any) => x < y, '<=': (x: any, y: any) => x <= y, '>': (x: any, y: any) => x > y, '>=': (x: any, y: any) => x >= y }[f.op];
        return (w) => ok(a(w), b(w));
      }
      case 'not': { const g = form(f.f); return (w) => !g(w); }
      case 'and': { const fs = f.fs.map(form); return (w) => fs.every((g) => g(w)); }
      case 'or': { const fs = f.fs.map(form); return (w) => fs.some((g) => g(w)); }
      case 'all': { const [when, g] = [form(f.when), form(f.f)]; return (w) => all(f.kind).every((x) => each(f.v, x, () => !when(w) || g(w))); }
      case 'num': {
        const [when, g] = [form(f.when), form(f.f)];
        return (w) => {
          const k = all(f.kind).filter((x) => each(f.v, x, () => when(w) && g(w))).length;
          return f.op === '>=' ? k >= +f.n : f.op === '<=' ? k <= +f.n : k === +f.n;
        };
      }
      default: throw new Error(f.t);
    }
  };
  if (s.t === 'ask') return form(s.f!);
  if (s.t !== 'rule') throw new Error(s.t);
  const [body, concls] = [form(s.body), s.concls.map((c) => form(c.f))];
  const whole = (w: World, k = 0): boolean => (k === s.vars.length ? !body(w) || concls.every((c) => c(w)) : all(s.vars[k].kind).every((x) => each(s.vars[k].v, x, () => whole(w, k + 1))));
  return (w) => (as === 'if') !== whole(w);
}

const table = (worlds: World[], f: (w: World) => boolean) => worlds.map((w) => (f(w) ? '1' : '0')).join('');
/** 意思是清楚的，只是不能这样断言。 */
const CLAIMS = new Set(['needs-name', 'names-settle', 'or-claim', 'bound-claim', 'bound-count', 'kind-claim']);
const from = compile(WORDS).items.length;

type Read = ReturnType<typeof read>[number];
/** 一批句子各是什么意思。 */
function read(texts: string[]) {
  const p = compile(`${WORDS}\n${texts.join('\n')}`);
  const bad = new Map(p.problems.map((x) => [x.item, x]));
  assert.equal(p.items.length, from + texts.length);
  return texts.map((_, i) => ({ sense: p.items[from + i].sense, logic: p.items[from + i].logic, problem: bad.get(from + i) }));
}

/** 收下的，意思必须是照字面读出来的那个。返回收下了几句。 */
function fair(cells: Cell[], got: Read[], worlds: World[]): number {
  let taken = 0;
  cells.forEach(({ text, as, want }, i) => {
    const { sense, logic, problem } = got[i];
    if (problem || !sense) return;
    taken++;
    const said = table(worlds, holds(sense, as));
    assert.ok(want.some((f) => table(worlds, f) === said), `${text} ⟹ ${logic}`);
  });
  return taken;
}

/** 说不清的，列出来的读法都说得出、读得回，里面有照字面读出来的那一种。返回有几句。 */
function listed(cells: Cell[], got: Read[], worlds: World[]): number {
  const split = cells.map((x, i) => ({ ...x, readings: got[i].problem?.readings ?? [] })).filter((x) => x.readings.length);
  const back = read(split.flatMap((x) => x.readings.map((r) => r.text)));
  let k = 0;
  for (const { text, as, want, readings } of split) {
    const said = readings.map((r) => {
      const { sense, problem } = back[k++];
      assert.ok(sense && (!problem || CLAIMS.has(problem.code)), `${text} → ${r.text}：${problem?.text}`);
      return table(worlds, holds(sense, as));
    });
    // 只列得下四种，再多就不一定在里面了
    if (readings.length < 4) assert.ok(want.some((f) => said.includes(table(worlds, f))), `${text} → ${readings.map((r) => r.text).join(' | ')}`);
  }
  return split.length;
}

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** 一句话说在哪里。 */
export const EN: Record<As, (s: string) => string> = {
  fact: (s) => `${cap(s)}.`, must: (s) => `${cap(s)}.`, ask: (s) => `${cap(s)}?`,
  if: (s) => `If ${s}, then O2 is refundable.`, unless: (s) => `O2 must be refundable, unless ${s}.`,
};
export const ZH: Record<As, (s: string) => string> = {
  fact: (s) => `${s}。`, must: (s) => `${s}。`, ask: (s) => `${s}吗？`,
  if: (s) => `如果${s}，则 O2 是可退款的。`, unless: (s) => `O2 必须是可退款的，除非${s}。`,
};
export const many = (s: string) => /(?<!whose )(customers|orders|shops)\b| and /.test(s);
export const said = (as: As) => as === 'fact' || as === 'must';

export type Kind = 'name' | 'a' | 'every' | 'no' | 'any' | 'count' | 'and' | 'both' | 'or' | 'neither' | 'not every';
/** 一个名词短语：写出来的样子、它是哪一种、说的是多少。 */
export type Who = [text: string, kind: Kind, q: Det];
const id = (x: string) => (x === '小安' ? 'Ann' : x);
const nouns = (en: boolean, [one, plural]: [string, string], [x, y]: [string, string]): Who[] => {
  const n = (det: string, zh: string, more = false) => (en ? `${det} ${more ? plural : one}` : `${zh}${one}`);
  return [
    [x, 'name', (f) => f(id(x))],
    [n(/^o/.test(one) ? 'an' : 'a', '某'), 'a', some],
    [n('every', '每个'), 'every', every],
    [n('all', '所有', true), 'every', every],
    [n('no', '没有'), 'no', no],
    [n('any', '任何'), 'any', some],
    [n('at least 2', '至少 2 个', true), 'count', count((k) => k >= 2)],
    [n('at most 1', '至多 1 个'), 'count', count((k) => k <= 1)],
    [n('exactly 2', '恰好 2 个', true), 'count', count((k) => k === 2)],
    [en ? `${x} and ${y}` : `${x}和 ${y}`, 'and', (f) => f(id(x)) && f(y)],
    [en ? `${x} or ${y}` : `${x}或 ${y}`, 'or', (f) => f(id(x)) || f(y)],
    ...(en ? [[`both ${x} and ${y}`, 'both', (f) => f(x) && f(y)], [`neither ${x} nor ${y}`, 'neither', (f) => !f(x) && !f(y)]] as Who[] : []),
    [n('not every', '不是每个'), 'not every', (f, xs) => !xs.every(f)],
  ];
};
export const shops = { en: nouns(true, ['shop', 'shops'], ['Marina', 'Marina']), zh: nouns(false, ['商店', '商店'], ['Marina', 'Marina']) };
export const customers = { en: nouns(true, ['customer', 'customers'], ['Ann', 'Bob']), zh: nouns(false, ['顾客', '顾客'], ['小安', 'Bob']) };
export const orders = { en: nouns(true, ['order', 'orders'], ['O1', 'O2']), zh: nouns(false, ['订单', '订单'], ['O1', 'O2']) };
export const is = (s: string) => (many(s) ? 'are' : 'is');

/** 带着定语的那些订单 r，怎么样 p。 */
export const heads: [en: string, zh: string | null, kind: Kind | 'the', q: (r: Holds, p: Holds) => boolean][] = [
  ['every order', '每个', 'every', (r, p) => ORDERS.every((o) => !r(o) || p(o))],
  ['the orders', '', 'the', (r, p) => ORDERS.every((o) => !r(o) || p(o))],
  ['all orders', '所有', 'every', (r, p) => ORDERS.every((o) => !r(o) || p(o))],
  ['no order', null, 'no', (r, p) => !ORDERS.some((o) => r(o) && p(o))],
  ['an order', '某', 'a', (r, p) => ORDERS.some((o) => r(o) && p(o))],
  ['any order', '任何', 'any', (r, p) => ORDERS.some((o) => r(o) && p(o))],
  ['at least 2 orders', '至少 2 个', 'count', (r, p) => ORDERS.filter((o) => r(o) && p(o)).length >= 2],
];
export const allOf = (r: Holds, p: Holds) => ORDERS.every((o) => !r(o) || p(o));

/** 一张表：每一格都读，两样都查。 */
export function judge(name: string, cells: Cell[], worlds: World[], few = 0.25, unclear = 0.1) {
  const got = read(cells.map((x) => x.text));
  test(`${name}：${cells.length} 格，收下的都是照字面读出来的那个意思`, () => {
    const taken = fair(cells, got, worlds);
    assert.ok(taken > cells.length * few, `只收了 ${taken} 句`);
  });
  test(`${name}：说不清的，列出来的读法里有照字面读出来的那一种`, () => assert.ok(listed(cells, got, worlds) > cells.length * unclear));
  return got;
}

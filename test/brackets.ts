/**
 * 3.3421 同一串字，换一种断法，会不会是另一个意思？
 *
 * 另写一套小文法，和编译器互不相干：它不解析，只造句，把“谁”“怎么样”按每一种接法拼起来，
 * 拼的时候就带着意思。同一串字拼得出两种不同的意思，这句话就不许收下；只拼得出一种，收下的就得是它。
 * 词典里只有一种东西（员工，员工的上级也是员工），词的种类就帮不上忙，歧义全得靠结构看出来。
 *
 * 句子多，两种语言各开一个文件（brackets.en.test.ts、brackets.zh.test.ts），好一起跑。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Form, Lang, Sense, Term } from '../src/lang/types.ts';

const WORDS = `An employee is a kind of thing. = 员工是一种事物。
An employee can be ready. = 员工可以是就绪的。
An employee can be busy. = 员工可以是忙碌的。
An employee can be a manager. = 员工可以是主管。
An employee can be done. = 员工可以是完成的。
An employee can help an employee. = 员工可以帮助员工。
An employee has a boss, which is an employee. = 员工有上级，是员工。
Ann, Bob and Cat are employees. = 小安、小博、小林是员工。`;
const from = compile(WORDS).items.length;

// ── 几种情形 ──

type X = 'Ann' | 'Bob' | '?';
const ALL: X[] = ['Ann', 'Bob', '?'];
/** 谁也不帮自己。 */
interface World { ready: Set<X>; busy: Set<X>; manager: Set<X>; help: Set<string>; boss: Record<X, X> }
const WORLDS: World[] = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: 150 }, (_, i) => {
    const often = [0.25, 0.5, 0.5, 0.75][i % 4];
    const some = <T,>(xs: T[]) => new Set(xs.filter(() => random() < often));
    return { ready: some(ALL), busy: some(ALL), manager: some(ALL), help: some(ALL.flatMap((a) => ALL.filter((b) => b !== a).map((b) => `${a} ${b}`))), boss: Object.fromEntries(ALL.map((x) => [x, ALL[Math.floor(random() * 3)]])) as Record<X, X> };
  });
})();

/** 编译出来的意思。条件句后面那件事当作没有：整句成立，就是条件不成立。 */
function holds(s: Sense, w: World, asIf: boolean): boolean {
  type Env = Record<string, X>;
  const at = (t: Term, e: Env): X => (t.t === 'var' ? e[t.v] : t.t === 'obj' ? (t.id.replace(/^.*:/, '') as X) : t.t === 'attr' ? w.boss[at(t.x, e)] : assert.fail(t.t));
  const form = (f: Form, e: Env): boolean => {
    switch (f.t) {
      case 'true': return true;
      case 'pred': {
        const xs = f.xs.map((x) => at(x, e));
        const p = (['ready', 'busy', 'manager'] as const).find((k) => f.p.includes(k));
        return f.p.includes('help') ? w.help.has(xs.join(' ')) : !!p && w[p].has(xs[0]);
      }
      case 'cmp': return (at(f.a, e) === at(f.b, e)) === (f.op === '=');
      case 'not': return !form(f.f, e);
      case 'and': return f.fs.every((x) => form(x, e));
      case 'or': return f.fs.some((x) => form(x, e));
      case 'all': return ALL.every((x) => !form(f.when, { ...e, [f.v]: x }) || form(f.f, { ...e, [f.v]: x }));
      case 'num': {
        const k = ALL.filter((x) => form(f.when, { ...e, [f.v]: x }) && form(f.f, { ...e, [f.v]: x })).length;
        return f.op === '>=' ? k >= +f.n : f.op === '<=' ? k <= +f.n : k === +f.n;
      }
      default: return assert.fail(f.t);
    }
  };
  if (s.t !== 'rule') return assert.fail(s.t);
  const envs = s.vars.reduce<Env[]>((es, v) => es.flatMap((e) => ALL.map((x) => ({ ...e, [v.v]: x }))), [{}]);
  const whole = envs.every((e) => !form(s.body, e) || s.concls.every((c) => (c.when && !form(c.when, e)) || form(c.f, e)));
  return asIf ? !whole : whole;
}

// ── 造句：每一块都带着意思 ──

/** 说的是哪一位。any：随便哪一位（“每个员工”里的，或者他的上级），不是说定了的（小安、小安的上级）。 */
interface V { x: X; any: boolean }
/**
 * null：这一位不在话下。同一个关系里不同的记号指不同的东西，“每个员工都帮助小安”没有说小安自己；
 * “帮助小安的员工”也不包括她。
 */
type Holds = boolean | null;
type Is = (w: World, v: V) => Holds;
/** 谁：对哪些员工这样说才成立。more 是复数；one 是说定了的一位（名字、小安的上级），这样的才拿“或”连起来：“每个……的员工，或小博”没有人说。 */
interface Who { s: string; more: boolean; q: (w: World, f: (v: V) => Holds) => Holds; one?: boolean }
/** 怎么样：英文的单数、复数、原形；中文只用头一个。 */
interface How { s: [string, string, string]; is: Is }
interface Rel { s: [string, string]; is: Is }

const and = (a: Holds, b: Holds): Holds => (a === false || b === false ? false : a === null || b === null ? null : true);
const or = (a: Holds, b: Holds): Holds => (a === true || b === true ? true : a === null && b === null ? null : false);
const both = (a: Is, b: Is): Is => (w, v) => and(a(w, v), b(w, v));
const either = (a: Is, b: Is): Is => (w, v) => or(a(w, v), b(w, v));
const help = (w: World, a: V, b: V): Holds => (a.x === b.x && (a.any || b.any) ? null : w.help.has(`${a.x} ${b.x}`));
const has = (p: 'ready' | 'busy' | 'manager'): Is => (w, v) => w[p].has(v.x);
const any: Is = () => true;
const some = (r: Is, w: World): V[] => ALL.map((x): V => ({ x, any: true })).filter((v) => r(w, v) === true);
const each = (r: Is): Who['q'] => (w, f) => some(r, w).every((v) => f(v) !== false);
const two = (r: Is): Who['q'] => (w, f) => some(r, w).filter((v) => f(v) === true).length >= 2;
const boss = (w: World, v: V): V => ({ x: w.boss[v.x], any: v.any });
const bossOf = (q: Who['q']): Who['q'] => (w, f) => q(w, (v) => f(boss(w, v)));
/** 每个员工的上级里，说的是那位上级怎么样的。 */
const thoseBosses = (r: Is): Who['q'] => (w, f) => some(any, w).every((v) => r(w, boss(w, v)) !== true || f(boss(w, v)) !== false);

const upto = <T,>(n: number, f: (k: number) => T[]) => Array.from({ length: n + 1 }, (_, k) => f(k)).flat();
/** a、b 两块一共用 n 处接头，再加上把它们接起来的那一处。 */
const pairs = <A, B, R>(n: number, a: (k: number) => A[], b: (k: number) => B[], f: (x: A, y: B) => R[]): R[] => (n < 1 ? [] : upto(n - 1, (k) => a(k).flatMap((x) => b(n - 1 - k).flatMap((y) => f(x, y)))));
const memo = <T,>(f: (n: number) => T[]) => { const seen = new Map<number, T[]>(); return (n: number): T[] => { if (!seen.has(n)) seen.set(n, f(n)); return seen.get(n)!; }; };
const names = (en: boolean): Who[] => ([['Ann', '小安'], ['Bob', '小博']] as const).map(([x, z]) => ({ s: en ? x : z, more: false, one: true, q: (_, f) => f({ x, any: false }) }));
const three = (f: (s: string, i: number) => string, a: How['s']): How['s'] => a.map(f) as How['s'];

const EN = (() => {
  const who = memo((n: number): Who[] => [
    ...(n === 0 ? [...names(true), { s: 'every employee', more: false, q: each(any) }, { s: 'all employees', more: true, q: each(any) }, { s: 'at least 2 employees', more: true, q: two(any) }] : []),
    ...(n > 0 ? rel(n - 1).flatMap((r): Who[] => [
      { s: `every employee ${r.s[0]}`, more: false, q: each(r.is) }, { s: `all employees ${r.s[1]}`, more: true, q: each(r.is) }, { s: `at least 2 employees ${r.s[1]}`, more: true, q: two(r.is) },
      // the boss of every employee that …：说的也可能是那位上级
      { s: `the boss of every employee ${r.s[0]}`, more: false, q: thoseBosses(r.is) }, { s: `the bosses of all employees ${r.s[1]}`, more: true, q: thoseBosses(r.is) },
    ]) : []),
    ...(n > 0 ? who(n - 1).flatMap((x): Who[] => [
      { s: `the boss of ${x.s}`, more: false, one: x.one, q: bossOf(x.q) }, ...(x.more ? [{ s: `the bosses of ${x.s}`, more: true, q: bossOf(x.q) }] : []),
      // every employee that helps Ann's boss：'s 只跟着 Ann，没有人会接到整个从句上
      ...(/\b(that|whose)\b/.test(x.s) ? [] : [{ s: `${x.s}'s boss`, more: false, one: x.one, q: bossOf(x.q) }]),
    ]) : []),
    ...pairs(n, who, who, (a, b): Who[] => [{ s: `${a.s} and ${b.s}`, more: true, q: (w, f) => and(a.q(w, f), b.q(w, f)) }, ...(a.one && b.one ? [{ s: `${a.s} or ${b.s}`, more: false, one: true, q: (w, f) => or(a.q(w, f), b.q(w, f)) } as Who] : [])]),
  ]);
  const how = memo((n: number): How[] => [
    ...(n === 0 ? (['ready', 'busy'] as const).flatMap((p): How[] => [{ s: [`is ${p}`, `are ${p}`, `be ${p}`], is: has(p) }, { s: [`is not ${p}`, `are not ${p}`, ''], is: (w, v) => !w[p].has(v.x) }]) : []),
    ...(n === 1 ? [{ s: ['is ready and busy', 'are ready and busy', 'be ready and busy'], is: both(has('ready'), has('busy')) }, { s: ['is ready or busy', 'are ready or busy', 'be ready or busy'], is: either(has('ready'), has('busy')) }] as How[] : []),
    ...who(n).map((y): How => ({ s: [`helps ${y.s}`, `help ${y.s}`, `help ${y.s}`], is: (w, v) => y.q(w, (z) => help(w, v, z)) })),
    ...pairs(n, how, how, (a, b): How[] => [{ s: three((s, i) => `${s} and ${b.s[i]}`, a.s), is: both(a.is, b.is) }, { s: three((s, i) => `${s} or ${b.s[i]}`, a.s), is: either(a.is, b.is) }]),
  ]);
  /** that Ann helps */
  const helped = (y: Who): Rel => ({ s: Array(2).fill(`that ${y.s} ${y.more ? 'help' : 'helps'}`) as Rel['s'], is: (w, v) => y.q(w, (z) => help(w, z, v)) });
  const rel = memo((n: number): Rel[] => [
    ...how(n).flatMap((v): Rel[] => [{ s: [`that ${v.s[0]}`, `that ${v.s[1]}`], is: v.is }, { s: [`whose boss ${v.s[0]}`, `whose boss ${v.s[0]}`], is: (w, x) => v.is(w, boss(w, x)) }]),
    ...who(n).map(helped),
    ...pairs(n, rel, rel, (a, b): Rel[] => [
      { s: a.s.map((s, i) => `${s} and ${b.s[i]}`) as Rel['s'], is: both(a.is, b.is) },
      // 两个从句叠着。前一个以名词收尾，后一个就挂在那个名词上，不算在这里
      ...(/(employees?|boss)$/.test(a.s[0]) ? [] : [{ s: a.s.map((s, i) => `${s} ${b.s[i]}`) as Rel['s'], is: both(a.is, b.is) }]),
    ]),
    // that Ann helps and is ready：后半句没有另起 that
    ...pairs(n, who, how, (y, v): Rel[] => { const h = helped(y); return [{ s: h.s.map((s, i) => `${s} and ${v.s[i]}`) as Rel['s'], is: both(h.is, v.is) }]; }),
  ]);
  return { who, how, must: (a: Who, v: How) => (v.s[2] ? `${a.s} must ${v.s[2]}.` : ''), if: (a: Who, v: How) => `if ${a.s} ${v.s[a.more ? 1 : 0]}, then Cat is done.` };
})();

const ZH = (() => {
  const who = memo((n: number): Who[] => [
    ...(n === 0 ? [...names(false), { s: '每个员工', more: true, q: each(any) }, { s: '所有员工', more: true, q: each(any) }, { s: '至少 2 个员工', more: true, q: two(any) }] : []),
    ...(n > 0 ? rel(n - 1).flatMap((r): Who[] => [
      { s: `每个${r.s[0]}员工`, more: true, q: each(r.is) }, { s: `${r.s[0]}每个员工`, more: true, q: each(r.is) }, { s: `至少 2 个${r.s[0]}员工`, more: true, q: two(r.is) },
      { s: `所有${r.s[0]}员工`, more: true, q: each(r.is) }, { s: `${r.s[0]}所有员工`, more: true, q: each(r.is) },
      { s: `每个${r.s[0]}员工的上级`, more: true, q: thoseBosses(r.is) }, { s: `所有${r.s[0]}员工的上级`, more: true, q: thoseBosses(r.is) },
    ]) : []),
    // 每个主管或小安帮助的员工：主管本人也算，还是主管帮助的？
    ...(n > 1 ? rel(n - 2).map((r): Who => ({ s: `每个主管或${r.s[0]}员工`, more: true, q: each(either(has('manager'), r.is)) })) : []),
    ...(n > 0 ? who(n - 1).map((x): Who => ({ s: `${x.s}的上级`, more: x.more, one: x.one, q: bossOf(x.q) })) : []),
    ...pairs(n, who, who, (a, b): Who[] => [{ s: `${a.s}和${b.s}`, more: true, q: (w, f) => and(a.q(w, f), b.q(w, f)) }, ...(a.one && b.one ? [{ s: `${a.s}或${b.s}`, more: false, one: true, q: (w, f) => or(a.q(w, f), b.q(w, f)) } as Who] : [])]),
  ]);
  const how = memo((n: number): How[] => [
    ...(n === 0 ? ([['ready', '就绪'], ['busy', '忙碌']] as const).flatMap(([p, z]): How[] => [{ s: [`是${z}的`, '', ''], is: has(p) }, { s: [`不是${z}的`, '', ''], is: (w, v) => !w[p].has(v.x) }]) : []),
    ...(n === 1 ? [{ s: ['是就绪的或忙碌的', '', ''], is: either(has('ready'), has('busy')) }, { s: ['是就绪或忙碌的', '', ''], is: either(has('ready'), has('busy')) }, { s: ['是就绪且忙碌的', '', ''], is: both(has('ready'), has('busy')) }] as How[] : []),
    ...who(n).map((y): How => ({ s: [`帮助${y.s}`, '', ''], is: (w, v) => y.q(w, (z) => help(w, v, z)) })),
    ...pairs(n, how, how, (a, b): How[] => [{ s: [`${a.s[0]}且${b.s[0]}`, '', ''], is: both(a.is, b.is) }, { s: [`${a.s[0]}或${b.s[0]}`, '', ''], is: either(a.is, b.is) }]),
  ]);
  const de = (s: string) => (s.endsWith('的') ? s : `${s}的`);
  // 定语里性质不带“是”：就绪的、就绪或忙碌的、帮助小安且就绪或忙碌的
  const near = memo((n: number): How[] => [
    ...(n === 0 ? ([['ready', '就绪'], ['busy', '忙碌']] as const).map(([p, z]): How => ({ s: [z, '', ''], is: has(p) })) : []),
    ...how(n),
    ...pairs(n, near, near, (a, b): How[] => [{ s: [`${a.s[0]}且${b.s[0]}`, '', ''], is: both(a.is, b.is) }, { s: [`${a.s[0]}或${b.s[0]}`, '', ''], is: either(a.is, b.is) }]),
  ]);
  const rel = memo((n: number): Rel[] => [
    ...near(n).map((v): Rel => ({ s: [de(v.s[0]), ''], is: v.is })),
    ...how(n).flatMap((v): Rel[] => [{ s: [`上级${de(v.s[0])}`, ''], is: (w, x) => v.is(w, boss(w, x)) }]),
    ...who(n).map((y): Rel => ({ s: [`${y.s}帮助的`, ''], is: (w, v) => y.q(w, (z) => help(w, z, v)) })),
    // 主管或小安帮助的
    ...(n > 0 ? who(n - 1).filter((y) => y.one).map((y): Rel => ({ s: [`主管或${y.s}帮助的`, ''], is: (w, v) => or(some(has('manager'), w).some((z) => help(w, z, v) === true), y.q(w, (z) => help(w, z, v))) })) : []),
    // 两个定语叠着：都要成立
    ...pairs(n, rel, rel, (a, b): Rel[] => [{ s: [a.s[0] + b.s[0], ''], is: both(a.is, b.is) }]),
  ]);
  return { who, how, must: (a: Who, v: How) => `${a.s}必须${v.s[0]}。`, if: (a: Who, v: How) => `如果${a.s}${v.s[0]}，则小林是完成的。` };
})();

// ── 对一遍 ──

/**
 * 每一种都查要一个多小时，平时隔几句抽一句。BRACKETS=1 一句不漏；分给几个进程一起查：
 * BRACKETS=zh:1/4 只查中文的第 1 份（共 4 份）。
 */
const [, only, part = '1', of = '1'] = /^(?:(en|zh):)?(?:(\d+)\/(\d+))?/.exec(process.env.BRACKETS ?? '') ?? [];
const MANY = process.env.BRACKETS ? Infinity : 1500;
const sample = <T,>(xs: T[]): T[] => { const step = MANY === Infinity ? +of : Math.max(1, Math.ceil(xs.length / MANY)); return xs.filter((_, i) => i % step === (MANY === Infinity ? +part - 1 : 0)); };

export function brackets(lang: Lang): void {
  if (only && lang !== only) return;
  const G = { en: EN, zh: ZH }[lang];
  /** 一句话 → 它的几种意思（在每种情形里成不成立）。 */
  const said = new Map<string, Set<string>>();
  for (const [a, v] of upto(2, (n) => upto(n, (k) => G.who(k).flatMap((x) => G.how(n - k).map((y): [Who, How] => [x, y]))))) {
    let table: string | undefined;
    for (const text of [G.must(a, v), G.if(a, v)]) {
      // 同一个名字说两遍（帮助小博或小博）没有人这样说
      if (!text || /must (?:\S+ )*(?:is|are|not)\b/.test(text) || /(Ann|Bob|小安|小博).*\1/.test(text)) continue;
      table ??= WORLDS.map((w) => (a.q(w, (x) => v.is(w, x)) === false ? '0' : '1')).join('');
      const s = text[0].toUpperCase() + text.slice(1);
      said.set(s, (said.get(s) ?? new Set()).add(table));
    }
  }
  const p = compile(WORDS);
  const taken = (xs: [string, Set<string>][]) => xs.filter(([s]) => p.means(s) !== null);
  const twofold = [...said].filter(([, m]) => m.size > 1);
  const plain = [...said].filter(([, m]) => m.size === 1);

  test(`${lang}：${twofold.length} 句断得出两种意思，一句也不收`, () => {
    assert.ok(twofold.length > 1000);
    assert.deepEqual(taken(sample(twofold)).map(([s]) => s), []);
  });
  test(`${lang}：${plain.length} 句只有一种意思，收下的就是它`, () => {
    const some = sample(plain);
    const kept = taken(some);
    const q = compile(`${WORDS}\n${kept.map(([s]) => s).join('\n')}`);
    const wrong = kept.flatMap(([s, m], i) => {
      const { sense, logic } = q.items[from + i];
      return WORLDS.map((w) => (holds(sense!, w, /^(If|如果)/.test(s)) ? '1' : '0')).join('') === [...m][0] ? [] : [`${s} ⟹ ${logic}`];
    });
    assert.deepEqual(wrong.slice(0, 20), [], `一共 ${wrong.length} 句对不上`);
    assert.ok(kept.length > some.length / 10, `只收了 ${kept.length} 句`);
  });
}

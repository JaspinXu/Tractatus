/**
 * 有的数没有给出，回答和判断还靠得住吗。
 *
 * 引擎里比不出来的都算不成立。于是“除非某员工的月薪超过 4000 元，否则该员工是实习生”，李四的月薪没有给出，
 * 问他是不是实习生，就会答“不是”：说过头了，他可能正是。违没违反要求、该不该动手，也一样。
 *
 * 办法和找矛盾是一个：真的去试。把没给的数补上几种，各算一遍；补法不同结果也不同，就是看不出来。
 * 再在两种补法之间二分，一个一个换过去，换到哪一个数结果变了，缺的就是它。
 * 所以说“看不出来”的时候，手里一定有两种补法为证。补出来和文字自己说的打架的（文字写明了逾期 14 天，补的日期却算出 20 天），不作数。
 */
import type { Program } from '../lang/compile.ts';
import { Rat } from '../lang/rational.ts';
import type { Form, Id, Lit } from '../lang/types.ts';
import { dayOf, type Env, type Law, type Thing, type Told, type V, type World } from './world.ts';

/** 没给的是谁：最多试这么多位。 */
const MANY = 200;
/** 不超过这么多位，就不按种类挑，全都试。 */
const ALL = 40;

/** 哪样东西的哪个属性没有给出。 */
export interface Gap { f: Id; x: V }

/** 一个世界里要对照的几样：每个问题答什么；违反了哪条、撞在哪里、要做什么（有就是有，没有就是没有）。 */
export interface Seen {
  answers: Map<number, V[]>;
  marks: Map<string, Mark>;
}
export interface Mark {
  t: 'broken' | 'clash' | 'todo';
  item: number;
  /** 要做的是什么。 */
  act?: Id;
  /** 说的是哪几样东西。 */
  about: V[];
}

export interface Doubts {
  /** 看不出来的问题：怎么补都有的（sure）、有的补法才有的（open），差在哪一个数上。 */
  answers: Map<number, { gaps: Gap[]; sure: V[]; open: V[] }>;
  /** 怎么补都是一个答案，而引擎自己推不出来的（“超过 30 的算大的”“除非超过 50，都算大的”），就是那个答案。 */
  settled: Map<number, V[]>;
  /** 有的补法才有的那几样，差在哪一个数上。gone：怎么补都没有。怎么补都有、引擎却推不出来的，也要等那个数。 */
  marks: Map<string, { mark: Mark; gap?: Gap; gone?: true }>;
  /** 怎么补都要做的事，引擎不知道那个数，自己推不出来：超过 5 要退款，不超过 5 也要退款。 */
  always: Mark[];
  /** 怎么补都和文字自己说的打架：缺的是哪一个，拿哪一种补法给人看。 */
  doomed?: { gap: Gap; told: Told[] };
}

/** 一条规则推出、要求的是什么。 */
const headOf = ({ rule: { head } }: Law): Id | undefined => (head.t === 'pred' ? head.p : head.t === 'attr' ? head.f : undefined);
const idsIn = (x: unknown): Id[] => [...JSON.stringify(x).matchAll(/"[pf]":"([^"]+)"/g)].map((m) => m[1]);

/**
 * look：把补的这几个数告诉引擎，看世界是什么样。base：什么都不补的时候。size：有多少件事实。
 * 一个问题、一条要求只和一部分没给的数有关系，各自只试那几个，就试得全。
 */
/** 从这几个词出发，顺着规则往回找，会用到哪些词。 */
function reaching(laws: Law[]): (from: Id[]) => Set<Id> {
  const makers = new Map<Id, Id[]>();
  for (const l of laws) { const id = headOf(l); if (id) makers.set(id, [...(makers.get(id) ?? []), ...idsIn([l.rule.body, l.rule.head])]); }
  return (from) => {
    const seen = new Set<Id>();
    const go = (id: Id): void => { if (!seen.has(id)) seen.add(id), makers.get(id)?.forEach(go); };
    from.forEach(go);
    return seen;
  };
}

/**
 * 补上这几个数，世界是什么样。费用这样有规则可算的，先让规则去算（补了总额，费用就有了）；算不出来的，才用补的；
 * 总额补成这样、费用反倒没有着落的，也得有个数。先算的先补，后面的才算得出来。
 */
export function filling(p: Program, laws: Law[], guess: (g: Gap) => V[], world: (told: Told[]) => World): (told: Told[]) => World {
  const reach = reaching(laws);
  const worked = [...new Set(laws.flatMap((l) => (l.rule.head.t === 'attr' && !l.rule.head.neg && (l.rule.vars.length || l.rule.body.t !== 'true') && p.lex.attrs.get(l.rule.head.f)!.total && p.lex.attrs.get(l.rule.head.f)!.looked === undefined ? [l.rule.head.f] : [])))];
  const order: Id[] = [];
  while (order.length < worked.length) {
    const left = worked.filter((f) => !order.includes(f));
    order.push(left.find((f) => left.every((g) => g === f || !reach([f]).has(g))) ?? left[0]);
  }
  return (told) => {
    const slots = told.flatMap((t) => ('f' in t ? [t] : []));
    let mine: Told[] = slots.filter((t) => !worked.includes(t.f));
    let w = world(mine);
    let mix = [...slots.map((t) => t.val).join()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1000003, 7);
    for (const f of order) {
      const more = w.of(p.lex.attrs.get(f)!.of).filter((x) => !w.slot(f, x)).flatMap((x): Told[] => {
        const own = slots.find((t) => t.f === f && t.x === x);
        const vals = own ? [] : guess({ f, x });
        const val = own?.val ?? vals[mix++ % (vals.length || 1)];
        return val === undefined ? [] : [{ f, x, val }];
      });
      if (more.length) w = world((mine = [...mine, ...more]));
    }
    return w;
  };
}

/** 一种补法（每个没给的数补第几个候选），和补上以后世界的样子。 */
interface Trial { pick: number[]; seen: Seen }

export function doubt(p: Program, laws: Law[], gaps: Gap[], guess: (g: Gap) => V[], look: (told: Told[]) => Seen, base: Seen, size: number): Doubts {
  const out: Doubts = { answers: new Map(), settled: new Map(), marks: new Map(), always: [] };
  // 只有一位经理时，主管就是他：没有别的补法，也得补上，不能当作没有主管
  const slots = gaps.map((g) => ({ g, vals: guess(g) })).filter((s) => s.vals.length);
  if (!slots.length) return out;

  const from0 = reaching(laws);
  const reach = (ids: Id[]): number[] => { const seen = from0(ids); return slots.flatMap((s, i) => (seen.has(s.g.f) ? [i] : [])); };

  /** 能当它的一共有几位。 */
  const crowd = (g: Gap): number => { const { type } = p.lex.attrs.get(g.f)!; return type.k === 'obj' && [...p.lex.names.values()].filter((n) => p.lex.isa(n.kind, type.kind)).length > ALL ? Infinity : 0; };
  const known = new Map<string, Seen>();
  const told = (pick: number[], only: (i: number) => boolean = () => true) => slots.flatMap(({ g, vals }, i) => (only(i) ? [{ ...g, val: vals[pick[i]] }] : []));
  const at = (pick: number[]): Seen => {
    const key = pick.join();
    let s = known.get(key);
    if (!s) known.set(key, (s = look(told(pick))));
    return s;
  };

  // 一共没有几种补法，就都试；太多，先试大家一起小、一起大、一起落在规则说到的那个数上，再是各补各的。事实越多，试得越少
  const most = Math.max(6, Math.min(400, Math.floor(60000 / (size + 1))));
  /** odd：补成这样，就和文字自己说的打架。 */
  const plans = new Map<string, { every: boolean; all: Trial[]; odd: Trial[] }>();
  const plan = (mine: number[]) => {
    const key = mine.join();
    const old = plans.get(key);
    if (old) return old;
    // 只牵涉到一两个，倒推出来的数也都试得过来；三个以上，每个先挑要紧的那几种
    const each = Math.max(5, Math.floor(most ** (1 / mine.length)));
    const wide = (i: number) => Math.min(slots[i].vals.length, mine.length > 2 ? Math.max(each, 12) : each);
    // 是哪一位，没有“差不多”可言：有一位没试到，就不算都试过
    const thing = (i: number) => p.lex.attrs.get(slots[i].g.f)!.type.k === 'obj';
    const every = mine.reduce((n, i) => n * wide(i), 1) <= most;
    const whole = every && mine.every((i) => !thing(i) || (wide(i) === slots[i].vals.length && slots[i].vals.length < MANY));
    let picks: number[][] = [slots.map(() => 0)];
    if (every) for (const i of mine) picks = picks.flatMap((x) => Array.from({ length: wide(i) }, (_, k) => x.with(i, k)));
    else {
      picks = Array.from({ length: Math.min(most >> 1, Math.max(...mine.map(wide))) }, (_, k) => slots.map((_, i) => (mine.includes(i) ? k % wide(i) : 0)));
      for (let seed = 1; picks.length < most; ) picks.push(slots.map((_, i) => (mine.includes(i) ? (seed = (seed * 48271) % 2147483647) % wide(i) : 0)));
    }
    const fits = (s: Seen) => [...s.marks].every(([key, m]) => m.t !== 'clash' || base.marks.has(key));
    const trials = picks.map((pick) => ({ pick, seen: at(pick) }));
    const all = trials.filter((x) => fits(x.seen));
    const now = { every: whole, all, odd: trials.filter((x) => !all.includes(x)) };
    plans.set(key, now);
    return now;
  };

  /** 要对照的每一样，和它牵涉到的那几个数。先都试一遍：每一次试都把没给的数全补上了，别处试出来的不同，也算数。 */
  const from = (m: Mark) => m.act ?? m.item;
  // 要求和“不”，一句一句地看；要做的事，一个动作一个动作地看
  const sources = new Map<Id | number, Id[]>();
  for (const l of laws) if (l.rule.head.t === 'need' || l.rule.head.t === 'attr' || l.rule.head.neg) sources.set(l.item, [...(sources.get(l.item) ?? []), ...idsIn(l.rule)]);
  for (const a of p.lex.preds.values()) if (a.action) sources.set(a.id, [a.id]);
  const about = new Map([...[...base.answers.keys()].map((item) => [`? ${item}`, idsIn(p.items[item].sense)] as const), ...[...sources].map(([k, ids]) => [`! ${k}`, ids] as const)].map(([k, ids]) => [k, reach(ids)]));
  for (const mine of about.values()) if (mine.length) {
    const { all, odd } = plan(mine);
    if (all.length || !odd.length || out.doomed) continue;
    // 每个常去店是北店的都不是会员：试余额的时候，常去店一直填着北店，撞上的不是余额。把撞上的那条牵涉到的几个都试过，还是撞，才算
    for (const [key, m] of odd[0].seen.marks) {
      if (m.t !== 'clash' || base.marks.has(key)) continue;
      const need = reach(laws.filter((l) => l.item === m.item || (l.rule.head.t === 'pred' && !l.rule.head.neg && key.includes(` ${l.rule.head.p} `))).flatMap((l) => idsIn(l.rule)));
      const all = need.length ? [...plan(need).all, ...plan(need).odd] : [];
      const hit = (s: Seen) => [...s.marks].some(([k, y]) => y.t === 'clash' && y.item === m.item && !base.marks.has(k));
      if (all.length && plan(need).every && all.every((x) => hit(x.seen))) { out.doomed = { gap: slots[need[0]].g, told: told(all[0].pick) }; break; }
    }
  }
  const pool = [...new Map([...plans.values()].flatMap((x) => x.all).map((x) => [x.pick.join(), x])).values()];
  /** 自己那几种试完了，再看别处试过的。事实很多时每处只试几种，不必再翻。 */
  const more = (own: Trial[]): Trial[] => (most < 60 ? own : [...own, ...pool]);

  type Of = (s: Seen) => unknown;
  /**
   * 有两种补法结果不同，就从一种换到另一种，一半一半地换：换到哪一个数，结果就变了。
   * 缺的多了，每件事都这样找太慢：说的是 O17，O17 又正好缺一个数，就是它。
   */
  const differ = (all: Trial[], of: Of, mine: number[], about: V[] = []): Gap | undefined => {
    const a = all[0].pick;
    const b = more(all).find((x) => of(x.seen) !== of(all[0].seen))?.pick;
    if (!b) return undefined;
    const own = mine.length > 20 ? mine.filter((i) => about.includes(slots[i].g.x)) : [];
    if (own.length === 1) return slots[own[0]].g;
    let [lo, hi] = [0, slots.length];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (of(at([...b.slice(0, mid), ...a.slice(mid)])) === of(at(a))) lo = mid;
      else hi = mid;
    }
    return slots[lo].g;
  };
  /** 一个一个补上去，补到哪一个数它才有。 */
  const waits = (pick: number[], key: string): Gap => {
    let [lo, hi] = [0, slots.length];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (look(told(pick, (i) => i < mid)).marks.has(key)) hi = mid;
      else lo = mid;
    }
    return slots[lo].g;
  };

  for (const [item, xs] of base.answers) {
    const mine = about.get(`? ${item}`)!;
    if (!mine.length) continue;
    const { every: tried, all, odd } = plan(mine);
    if (!all.length) continue;
    const { sense } = p.items[item];
    const names = sense?.t === 'ask' && (!!sense.x || (!!sense.free && sense.form !== 'howmany'));
    const few = !names ? undefined : mine.find((i) => p.lex.attrs.get(slots[i].g.f)!.type.k === 'obj' && slots[i].vals.length < crowd(slots[i].g));
    const every = tried && few === undefined;
    // 小安是会员；余额超过 100 的不是会员。余额没给，“她的余额超过 100 吗”：只因为超过了就和文字打架，才推得出“不是”。
    // 没有哪句话说过她有多少，还是说看不出来。引擎不靠这个数就推得出的（xs），不受影响
    const of = (s: Seen) => [...s.answers.get(item)!].sort().join('\n');
    const known = (s: Seen) => [...s.answers.get(item)!].filter((x) => !xs.includes(x)).sort().join('\n');
    const apart = odd.find((x) => known(x.seen) !== known(all[0].seen));
    const gap = differ(all, of, mine) ?? (apart && differ([all[0], apart], known, mine));
    const lists = [...more(all).map((x) => x.seen.answers.get(item)!), ...(apart ? odd.map((x) => [...new Set([...x.seen.answers.get(item)!, ...xs])]) : [])];
    if (!gap) {
      // 只试了一部分，就还不能说怎么补都是它
      if (of(base) !== of(all[0].seen)) every ? out.settled.set(item, lists[0]) : out.answers.set(item, { gaps: [slots[few === undefined ? mine[0] : few].g], sure: [], open: [...new Set([...xs, ...lists[0]])] });
      continue;
    }
    const sure = lists[0].filter((x) => lists.every((ys) => ys.includes(x)));
    const open = [...new Set([...xs, ...lists.flat()])].filter((x) => !sure.includes(x));
    // O2、O3 看不出来：O2 缺 O2 的日期，O3 缺 O3 的
    const own = sense?.t === 'ask' && sense.free ? open.map((x) => mine.filter((i) => slots[i].g.x === x)).map((is) => (is.length === 1 ? slots[is[0]].g : gap)) : [];
    out.answers.set(item, { gaps: [...new Map((open.length > 5 || !own.length ? [gap] : own).map((g) => [`${g.f} ${g.x}`, g])).values()], sure, open });
  }

  for (const source of sources.keys()) {
    const mine = about.get(`! ${source}`)!;
    if (!mine.length) continue;
    const { all, odd, every } = plan(mine);
    if (!all.length) continue;
    const marks = new Map([...more(all).flatMap((x) => [...x.seen.marks]), ...base.marks].filter(([, m]) => from(m) === source));
    for (const [key, mark] of marks) {
      const has = (s: Seen) => s.marks.has(key);
      // 为 O1 退款。不要为 O1 退款，除非它的总额超过 5 新元：总额没给，退不退就看不出来，不能只挑不打架的那几种补法
      const apart = mark.t === 'clash' ? undefined : odd.find((x) => has(x.seen) !== has(all[0].seen));
      if (mark.t === 'todo' && every && !base.marks.has(key) && [...all, ...odd].every((x) => has(x.seen))) { out.always.push(mark); continue; }
      const gap = differ(all, has, mine, mark.about) ?? (apart && differ([all[0], apart], has, mine, mark.about)) ?? (base.marks.has(key) ? undefined : waits(all[0].pick, key));
      if (gap) out.marks.set(key, { mark, gap });
      else if (!all[0].seen.marks.has(key)) out.marks.set(key, { mark, gone: true });
    }
  }
  return out;
}

/**
 * 没给的可能是什么。数：规则和问题里说到的那几个和紧挨着的，很小的（负的也算：温度、余额都会是负的），很大的，和别人一样的；
 * “花费 + 5 是 37”“2 × 花费不低于 100”，得倒推回来，所以把这些数两两加减乘除一遍。日期也一样，前后差几天。
 * 东西：同一种的每一样，先挑说到过的；文本：说到过的，和一个没说到过的。先列要紧的，太多了就只取前面的。
 */
export function guesses(p: Program, laws: Law[], things: Thing[], asks: Form[], { slots: known, tuples }: World['facts']): (g: Gap) => V[] {
  const said = [...laws.map((l) => l.rule), ...asks].map((x) => JSON.stringify(x));
  const cache = new Map<Id, V[]>();
  const lits = (near: (s: string) => boolean): Lit[] => {
    const found = said.filter(near).flatMap((s) => [
      ...[...s.matchAll(/"t":"val","v":(\{[^{}]*\})/g)].map((m) => JSON.parse(m[1]) as Lit),
      ...[...s.matchAll(/"t":"const","id":("[^"]*")/g)].map((m) => p.lex.consts.get(JSON.parse(m[1]))!.v),
    ]);
    return [...new Map(found.map((v) => [JSON.stringify(v), v])).values()];
  };
  const nums = (vs: Lit[]) => vs.flatMap((v) => (v.t === 'num' ? [p.lex.base(v)] : []));
  const seen = (k: 'num' | 'date') => known.filter((s) => p.lex.attrs.get(s.f)!.type.k === k).map((s) => s.val);
  // O1 的买家不是小安：明说了不是的，就不用试他
  const not = new Set(laws.flatMap(({ rule: { vars, body, head } }) => (!vars.length && body.t === 'true' && head.t === 'attr' && head.neg && head.x.t === 'obj' && head.val?.t === 'obj' ? [`${head.f} ${head.x.id} ${head.val.id}`] : [])));
  const every = (f: Id): V[] => {
    const old = cache.get(f);
    if (old) return old;
    const { type } = p.lex.attrs.get(f)!;
    const mentions = (s: string) => s.includes(`"f":${JSON.stringify(f)}`);
    const [near, far] = [lits(mentions).slice(0, 6), lits((s) => !mentions(s)).slice(0, 6)];
    // 别的东西给出的，挑最小和最大的那两个：比大小、并列第一，看的是它们
    const others = type.k === 'num' || type.k === 'date' ? known.filter((s) => s.f === f).map((s) => s.val) : [];
    const size = (v: V) => (type.k === 'num' ? Rat.of(v.slice(1)).toNumber() : Number(v.slice(1)));
    const ends = others.length ? [others.reduce((a, b) => (size(b) < size(a) ? b : a)), others.reduce((a, b) => (size(b) > size(a) ? b : a))] : [];
    let out: V[] = [];
    if (type.k === 'num') {
      // 费用是总额的 10%：10% 不是总额要比的数，留着倒推用
      const [ns, shares] = [nums(near.filter((v) => !(v.t === 'num' && v.pct))), nums(near.filter((v) => v.t === 'num' && !!v.pct))];
      const big = ns.reduce((m, n) => (n.cmp(m) > 0 ? n : m), Rat.of(1)).mul(Rat.of(1000000));
      const more = [...ns, ...shares, ...nums(far), ...[...new Set(seen('num'))].slice(0, 8).map((v) => Rat.of(v.slice(1)))];
      const back = more.flatMap((a) => more.flatMap((b) => [a.sub(b), a.add(b), ...(b.sign ? [a.div(b), a.mul(b)] : [])]));
      out = [...[Rat.of(0), big, big.neg(), ...corners(ns)].map((n) => `#${n}`), ...ends, ...corners(nums(far)).map((n) => `#${n}`), ...back.map((n) => `#${n}`)];
    } else if (type.k === 'date') {
      const ds = [...near, ...far].flatMap((v) => (v.t === 'date' ? [dayOf(v.d)] : []));
      const base = [20000, ...ds, ...[...new Set(seen('date'))].slice(0, 6).map((v) => Number(v.slice(1)))];
      const spans = nums([...near, ...far]).filter((n) => n.isInt).map((n) => n.toNumber()).filter((n) => Math.abs(n) < 40000);
      out = [0, 60000, ...ds.flatMap((d) => [d, d - 1, d + 1]), ...base, ...base.flatMap((d) => spans.flatMap((n) => [d + n, d - n, d + n + 1, d - n - 1]))].map((d) => `@${d}`);
      out.splice(2, 0, ...ends);
    } else if (type.k === 'text') {
      out = [...near.flatMap((v) => (v.t === 'text' ? [`=${v.s}`] : [])), '=…'];
    } else {
      const mine = things.filter((t) => p.lex.isa(t.kind, type.kind)).map((t) => t.v);
      const spoken = mine.filter((v) => said.some((s) => s.includes(`"id":${JSON.stringify(v)}`)));
      // 两位顾客要是处处说得一样，补谁都一样：规则没有点名的，每一种只要一位。先挑大处就不同的（是会员的、推荐过人的）
      const about = new Map(mine.map((v) => [v, { rough: new Set<string>([things.find((t) => t.v === v)!.kind]), fine: [] as string[] }]));
      for (const { node: id, xs } of tuples) xs.forEach((x, i) => { const y = about.get(x); if (y) { y.rough.add(`${id} ${i}`); y.fine.push(`${id} ${xs.map((z) => (z === x ? '*' : z)).join()}`); } });
      for (const s of known) {
        about.get(s.x)?.fine.push(`${s.f} ${s.val === s.x ? '*' : s.val}`);
        if (s.val !== s.x) about.get(s.val)?.fine.push(`${s.x} ${s.f}`);
      }
      const rest = mine.filter((v) => !spoken.includes(v)).reverse();
      const once = (of: (v: V) => string) => [...new Map(rest.map((v) => [of(v), v])).values()].reverse();
      const some = [...spoken, ...once((v) => [...about.get(v)!.rough].sort().join()), ...once((v) => about.get(v)!.fine.sort().join())];
      // 问的要是“是谁”，说得一样的两位也是两个答案：几十位以内，一位一位都试；再多才按种类挑
      out = [...new Set(mine.length <= ALL ? [...some, ...mine] : some)].slice(0, MANY);
    }
    cache.set(f, (out = [...new Set(out)]));
    return out;
  };
  return ({ f, x }) => (not.size ? every(f).filter((v) => !not.has(`${f} ${x} ${v}`)) : every(f));
}

/**
 * 比大小，看的是落在哪一段；加起来比，每一段里最能左右结果的又是两头。所以取每一段的两头：这几个数，和紧挨着它的前后两个。
 * 两个数隔得近（0.1 和 0.2），前后就取中间的。缺的多了，每个只试得了前面几种，所以先排那几个数本身。
 */
const corners = (ns: Rat[]): Rat[] => {
  const all = [...new Map(ns.map((n) => [String(n), n])).values()].sort((a, b) => a.cmp(b));
  const step = (n: Rat, m: Rat | undefined) => { const gap = m && (m.cmp(n) > 0 ? m.sub(n) : n.sub(m)); return gap && gap.cmp(Rat.of(2)) < 0 ? gap.div(Rat.of(2)) : Rat.of(1); };
  return [...all, ...all.map((n, i) => n.add(step(n, all[i + 1]))), ...all.map((n, i) => n.sub(step(n, all[i - 1] ?? Rat.of(0))))];
};

/** 把变量换成说的那一样东西；“且”“或”连着的几项不计先后。 */
export function closed(x: unknown, env: Env): string {
  if (Array.isArray(x)) return `[${x.map((y) => closed(y, env)).join()}]`;
  if (!x || typeof x !== 'object') return JSON.stringify(x) ?? '';
  const y = x as { t?: string; v?: string; fs?: Form[] };
  if (y.t === 'var' && env.has(y.v!)) return `<${env.get(y.v!)}>`;
  if ((y.t === 'and' || y.t === 'or') && y.fs) return `${y.t}[${y.fs.map((z) => closed(z, env)).sort().join()}]`;
  return `{${Object.entries(y).map(([k, z]) => `${k}:${closed(z, env)}`).join()}}`;
}

/** 违反了哪条、撞在哪里：换一个世界，同一处还是同一个记号。 */
export const markOf = {
  broken: (b: World['broken'][number]) => `b ${b.law.item} ${closed(b.law.rule.head, b.env)}`,
  clash: (c: World['clashes'][number]) => `c ${c.no.law!.item} ${'f' in c.yes ? `${c.yes.f} ${c.yes.x}` : `${c.yes.node} ${c.yes.xs.join()}`}`,
  todo: (id: Id, xs: V[]) => `t ${id} ${xs.join()}`,
};

/**
 * 一组线性不等式有没有解，有就给一组好看的解。
 *
 * Fourier–Motzkin 消元：每次消去一个未知数，把它的每个下界和每个上界两两相接。
 * 最坏情况是指数级的，但一条规则里通常只有两三个数；换来的是没有误差、不依赖外部求解器。
 */
import { Rat, ZERO } from '../lang/rational.ts';

/** Σ c·x + k。 */
export interface Lin {
  c: Map<string, Rat>;
  k: Rat;
}
/** e < 0，e ≤ 0，或者 e = 0。 */
export interface Con {
  e: Lin;
  op: '<' | '<=' | '=';
}

export const constant = (k: Rat): Lin => ({ c: new Map(), k });
export const unknown = (x: string, by = Rat.of(1)): Lin => ({ c: new Map([[x, by]]), k: ZERO });
export function plus(a: Lin, b: Lin, by = Rat.of(1)): Lin {
  const c = new Map(a.c);
  for (const [x, v] of b.c) {
    const n = (c.get(x) ?? ZERO).add(v.mul(by));
    if (n.sign) c.set(x, n);
    else c.delete(x);
  }
  return { c, k: a.k.add(b.k.mul(by)) };
}
export const scale = (a: Lin, by: Rat): Lin => plus(constant(ZERO), a, by);

interface Bound {
  e: Lin;
  strict: boolean;
}

/** 消去 xs：剩下的式子只说别的数，它们有解，原来的就有解，反过来也是。式子多到不值得算，返回 null。 */
export function project(cons: Con[], xs: Iterable<string>): Con[] | null {
  let open = cons.flatMap((q): Con[] => (q.op === '=' ? [{ e: q.e, op: '<=' }, { e: scale(q.e, Rat.of(-1)), op: '<=' }] : [q]));
  for (const x of xs) {
    const at = (q: Con) => q.e.c.get(x)?.sign ?? 0;
    const next = open.filter((q) => !at(q));
    for (const a of open.filter((q) => at(q) > 0)) for (const b of open.filter((q) => at(q) < 0)) {
      next.push({ e: plus(scale(a.e, b.e.c.get(x)!.neg()), b.e, a.e.c.get(x)!), op: a.op === '<' || b.op === '<' ? '<' : '<=' });
    }
    const seen = new Set<string>();
    open = next.filter(({ e, op }) => {
      const id = `${op}${e.k}${[...e.c].map(([y, c]) => `${y}*${c}`).sort().join()}`;
      return !seen.has(id) && seen.add(id);
    });
    if (open.length > 800) return null;
  }
  return open;
}

/** 解出每个未知数；无解返回 null。whole：哪些只能是整数（日期）。 */
export function solve(cons: Con[], xs: string[], whole: ReadonlySet<string> = new Set()): Map<string, Rat> | null {
  let open = cons;
  const back: { x: string; eq?: Lin; low: Bound[]; high: Bound[] }[] = [];
  for (const x of xs) {
    const eq = open.find((q) => q.op === '=' && q.e.c.has(x));
    if (eq) {
      // x = −(其余)/系数，代进别的式子
      const a = eq.e.c.get(x)!;
      const rest = plus(eq.e, unknown(x, a), Rat.of(-1));
      const value = scale(rest, Rat.of(-1).div(a));
      open = open.filter((q) => q !== eq).map((q) => {
        const b = q.e.c.get(x);
        return b ? { op: q.op, e: plus(plus(q.e, unknown(x, b), Rat.of(-1)), value, b) } : q;
      });
      back.push({ x, eq: value, low: [], high: [] });
      continue;
    }
    const low: Bound[] = [];
    const high: Bound[] = [];
    const rest: Con[] = [];
    for (const q of open) {
      const a = q.e.c.get(x);
      if (!a) {
        rest.push(q);
        continue;
      }
      const e = scale(plus(q.e, unknown(x, a), Rat.of(-1)), Rat.of(-1).div(a));
      (a.sign > 0 ? high : low).push({ e, strict: q.op === '<' });
    }
    for (const l of low) for (const h of high) rest.push({ e: plus(l.e, h.e, Rat.of(-1)), op: l.strict || h.strict ? '<' : '<=' });
    if (rest.length > 4000) return null;
    open = rest;
    back.push({ x, low, high });
  }
  for (const { e, op } of open) if (op === '<' ? e.k.sign >= 0 : op === '<=' ? e.k.sign > 0 : e.k.sign !== 0) return null;

  const out = new Map<string, Rat>();
  const at = (e: Lin) => [...e.c].reduce((s, [y, v]) => s.add(v.mul(out.get(y) ?? ZERO)), e.k);
  for (const { x, eq, low, high } of back.reverse()) {
    if (eq) {
      out.set(x, at(eq));
      continue;
    }
    const pick = (bs: Bound[], dir: 1 | -1) => bs.reduce<{ v: Rat; strict: boolean } | undefined>((m, b) => {
      const v = at(b.e);
      const c = m ? v.cmp(m.v) * dir : 1;
      return c > 0 || (c === 0 && b.strict) ? { v, strict: b.strict } : m;
    }, undefined);
    out.set(x, nice(pick(low, 1), pick(high, -1), whole.has(x)));
  }
  return out;
}

/** 区间里最“整”的数：给人看的例子，200 比 100.5 好懂。 */
function nice(low?: { v: Rat; strict: boolean }, high?: { v: Rat; strict: boolean }, whole = false): Rat {
  // 日期就取最早的那一天
  if (whole) {
    const [a, b] = [low?.v.floor(), high?.v.floor()];
    if (a !== undefined) return new Rat(low!.strict || !low!.v.isInt ? a + 1n : a);
    return b === undefined ? ZERO : new Rat(high!.strict && high!.v.isInt ? b - 1n : b);
  }
  const inside = (r: Rat) => {
    const a = low ? r.cmp(low.v) : 1;
    const b = high ? high.v.cmp(r) : 1;
    return (a > 0 || (a === 0 && !low!.strict)) && (b > 0 || (b === 0 && !high!.strict));
  };
  const mid = low && high ? low.v.add(high.v).div(Rat.of(2)) : low ? low.v : high ? high.v : ZERO;
  const size = Math.max(Math.abs((low?.v ?? ZERO).toNumber()), Math.abs((high?.v ?? ZERO).toNumber()), 1);
  let step = new Rat(10n ** BigInt(Math.floor(Math.log10(size))));
  for (let i = 0; i < 24; i++) {
    // 从中间往两边找这个步长的倍数
    const from = mid.div(step).floor();
    for (const d of [0n, 1n, -1n, 2n, -2n]) {
      const r = new Rat(from + d).mul(step);
      if (r.sign !== 0 && inside(r)) return r;
    }
    step = step.div(Rat.of(i % 3 === 1 ? '5/2' : 2));
  }
  if (inside(ZERO)) return ZERO;
  if (low && high) return mid;
  return low ? low.v : high!.v;
}

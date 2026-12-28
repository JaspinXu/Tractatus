/**
 * 定语说的是谁？
 *   the boss of an employee who is a manager / 是主管的员工的上级：是主管的，是这位员工，还是他的上级？
 *   a member or a student who refers Ann / 推荐小安的会员或学生：推荐小安的，是紧挨着的那种人，还是两种都要？
 * 语法树只记得挂在哪个词上；这里把说得通的另外几种也摆出来。
 */
import { about } from './build.ts';
import type { Lexicon } from './lexicon.ts';
import type { Ast, Cond, Id, NP } from './types.ts';

type List = Extract<NP, { t: 'list' }>;
type Words = Pick<Lexicon, 'attrs' | 'preds' | 'verb' | 'animate'>;
const MAX = 24;

/** 每一种接法各成一句。头一种是照紧挨着的那个词接的。说的是上级时，写成“其上级是主管的员工”；叠着几个定语时，说在外面的才够得着上级。 */
export function hung(ast: Ast, lex: Words): Ast[] {
  if (!JSON.stringify(ast).includes('"hangs"')) return [ast];
  const mix = <T>(xs: T[][]): T[][] => xs.reduce<T[][]>((out, x) => out.flatMap((a) => x.map((b) => [...a, b])).slice(0, MAX), [[]]);
  const join = (xs: Cond[]): Cond | undefined => (xs.length > 1 ? { t: 'and', xs } : xs[0]);
  /** 一个词的定语，分成挂在它身上的从句，和别的。 */
  const parts = (rel: Cond | undefined) => {
    const xs = !rel ? [] : rel.hangs ? [rel] : rel.t === 'and' ? rel.xs : [];
    return { xs, loose: xs.filter((x) => x.hangs) };
  };
  const climb = (n: NP, path: Id[]): NP[] => {
    const { xs, loose } = parts('rel' in n ? n.rel : undefined);
    const out = [n];
    let at: NP = { t: 'gap' };
    for (const attr of path) {
      at = { t: 'attr', attr, of: at };
      const { type } = lex.attrs.get(attr)!;
      if (type.k !== 'obj') continue;
      const who = at;
      // the room of every visitor who is late：who 说的是人，不会是房间
      loose.forEach((_, k) => (type.kind && !lex.animate(type.kind) && loose.slice(0, k + 1).some((x) => x.who)) || out.push({ ...n, rel: join(xs.map((x) => (loose.slice(0, k + 1).includes(x) ? about(x, who)! : x))) } as NP));
    }
    return out.map((y) => path.reduce<NP>((of, attr) => ({ t: 'attr', attr, of }), y));
  };
  /** 会员或推荐小安的学生 → 推荐小安的（会员或学生）。 */
  const spread = (x: List): NP[] => {
    const news = x.xs.filter((y): y is Extract<NP, { t: 'new' }> => y.t === 'new');
    const from = news.find((y, i) => parts(y.rel).loose.some((z) => (z.hangs === 'after' ? i === news.length - 1 : i === 0)));
    if (!from || news.length < 2) return [x];
    const { loose } = parts(from.rel);
    // 某延误的订单或某订单：后一个自己带着“某”，前面的定语管不到它
    const reach = (y: NP): y is Extract<NP, { t: 'new' }> => y.t === 'new' && y !== from && (y.some === 'bare' || loose[0].hangs === 'after');
    return x.xs.some(reach) ? [x, { ...x, xs: x.xs.map((y) => (reach(y) ? { ...y, rel: join([...(y.rel ? [y.rel] : []), ...loose]) } : y)) }] : [x];
  };
  /** is a member or a student who refers Ann、是推荐小安的会员或是学生 */
  const over = (x: Extract<Cond, { t: 'or' }>): Cond[] => {
    // 英文的从句说在后面，挂在最后一个词上；中文的说在前面，挂在头一个词上
    const hung = x.xs.find((y, i) => y.t === 'isa' && parts(y.rel).loose.some((z) => (z.hangs === 'after' ? i === x.xs.length - 1 : i === 0)));
    // is Ann or a student who …：名字不用定语来说清是哪一个
    const kindly = (y: Cond) => y.t === 'isa' || (y.t === 'pred' && !!lex.verb(lex.preds.get(y.pred)!, 'en').noun);
    if (hung?.t !== 'isa' || !x.xs.every(kindly)) return [x];
    const { xs, loose } = parts(hung.rel);
    const { rel: _, ...bare } = hung;
    const rest = join(xs.filter((y) => !loose.includes(y)));
    return [x, { t: 'and', apart: true, xs: [{ ...x, xs: x.xs.map((y) => (y === hung ? { ...bare, ...(rest && { rel: rest }) } : y)) }, ...loose.map((y) => about(y, hung.a)!)] }];
  };
  const go = (x: unknown): unknown[] => {
    if (Array.isArray(x)) return mix(x.map(go));
    if (!x || typeof x !== 'object') return [x];
    let r = x as NP;
    const path: Id[] = [];
    for (; r.t === 'attr'; r = r.of) path.unshift(r.attr);
    const { split } = x as { split?: NP };
    if (path.length) return go(r).flatMap((n) => climb(n as NP, path)).map((y) => (split ? { ...y, split } : y));
    const keys = Object.keys(x);
    const same = mix(keys.map((k) => go((x as Record<string, unknown>)[k]))).map((vs) => Object.fromEntries(keys.map((k, i) => [k, vs[i]])));
    const { t } = x as { t?: string };
    return t === 'list' ? same.flatMap((y) => spread(y as List)) : t === 'or' ? same.flatMap((y) => over(y as Extract<Cond, { t: 'or' }>)) : same;
  };
  return go(ast) as Ast[];
}

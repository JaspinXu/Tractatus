/**
 * “如果某顾客提交的订单都是可疑的，则冻结该顾客”：一个订单也没有的顾客，“都”也成立，也会被冻结。
 * 逻辑上本来如此（5.xx 的“全称”不说有没有），写规则的人却多半没想到。不拦，只提醒一句。
 */
import type { Form, Rule } from '../lang/types.ts';
import type { Law } from './world.ts';
import type { Teller } from './why.ts';

type All = Extract<Form, { t: 'all' }>;
const flat = (f: Form): Form[] => (f.t === 'and' ? f.fs.flatMap(flat) : f.t === 'true' ? [] : [f]);
const isAuto = (f: Form): boolean => f.t === 'cmp' && !!f.auto;
/** 说的是和谁有关系的那些（某顾客提交的订单），才会有的人有、有的人没有。 */
const related = (f: All): boolean => flat(f.when).some((x) => x.t === 'pred' && x.xs.length > 1);
/** 有几个、一个也没有。 */
export const count = (f: All, op: '>=' | '<=', n: string): Form => ({ t: 'num', v: f.v, kind: f.kind, when: { t: 'true' }, f: f.when, op, n });

/** 一条规则的条件里，对“一个也没有”也成立、而又没说有的那些“每个都”。 */
function hollow(rule: Rule): All[] {
  const all = flat(rule.body);
  const said = all.filter((f) => f.t === 'pred').map((f) => JSON.stringify(f));
  return all.filter((f): f is All => f.t === 'all' && related(f) && !flat(f.when).some(isAuto) && !all.some((g) => {
    if (g.t !== 'num' || (g.op !== '>=' && g.op !== '=') || g.n === '0') return false;
    // 提交至少 1 个订单、提交至少 2 个损坏的订单：都说明有
    const mine = new Set(flat(f.when).map((x) => JSON.stringify(x)));
    const theirs = [...flat(g.when), ...flat(g.f)].map((x) => JSON.stringify(x).replaceAll(`"v":"${g.v}"`, `"v":"${f.v}"`));
    return [...mine].every((x) => theirs.includes(x));
  }) && !rule.vars.some((v) => flat(f.when).every((x) => said.includes(JSON.stringify(x).replaceAll(`"v":"${f.v}"`, `"v":"${v.v}"`)))));
}

export function notes(laws: Law[], at: (item: number) => Teller): { text: string; items: number[] }[] {
  const out: { text: string; items: number[] }[] = [];
  const seen = new Set<string>();
  for (const { item, rule } of laws) for (const f of hollow(rule)) {
    const t = at(item);
    const say = (g: Form) => t.phrase(g, new Map(), rule.vars);
    const [none, some] = [say(count(f, '<=', '0')), say(count(f, '>=', '1'))];
    const text = t.t(
      `When ${t.mid(none)}, “every” holds as well, so the rule applies there too. To leave that out, add to the condition: ${t.mid(some).replace(/^an? /, 'the ')}.`,
      `${none}时，“都”也算成立，这条规则照样生效。不想这样，就在条件里加一句：${some.replace(/^某个?/, '该')}。`);
    if (seen.has(`${item} ${text}`)) continue;
    seen.add(`${item} ${text}`);
    out.push({ text, items: [item] });
  }
  return out;
}

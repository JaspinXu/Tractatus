/**
 * 了结一处矛盾。两条规则撞上了，谁让谁，只有作者说了算；
 * 定了之后怎么改是机械的：让步的那条加上“除非（赢的那条的条件）”。每个办法都重新核对过，矛盾确实消失才给出来。
 */
import { toCond } from '../lang/canon.ts';
import type { Item, Program } from '../lang/compile.ts';
import { and, elaborate } from '../lang/elaborate.ts';
import { Unsayable } from '../lang/en.ts';
import { Fault } from '../lang/fault.ts';
import type { Cond, Form, Lang, NP, RuleAst, Sense, Term, Var } from '../lang/types.ts';
import { conflicts, type Conflict } from './conflict.ts';
import { toRules } from './rules.ts';

export interface Way {
  /** 哪一句赢。 */
  wins: number;
  /** 改哪一句，改成什么。 */
  item: number;
  text: Record<Lang, string>;
}

type RuleSense = Extract<Sense, { t: 'rule' }>;

/** 一条规则说的是谁：关系的各个位置，或者属性的主人。 */
function about(f: Form): Term[] | null {
  if (f.t === 'not') return about(f.f);
  if (f.t === 'pred') return f.xs;
  if (f.t === 'cmp' && f.a.t === 'attr') return [f.a.x];
  return f.t === 'has' ? [f.x] : null;
}

/** 让 loser 让步：加上“除非（winner 的条件）”。 */
function yields(loser: Item, winner: Item): RuleAst | null {
  if (loser.ast?.t !== 'rule' || loser.sense?.t !== 'rule' || winner.sense?.t !== 'rule') return null;
  const [mine, theirs] = [loser.sense, winner.sense] as [RuleSense, RuleSense];
  if (mine.concls.length !== 1 || theirs.concls.length !== 1) return null;
  const [xs, ys] = [about(mine.concls[0].f), about(theirs.concls[0].f)];
  if (!xs || !ys || xs.length !== ys.length || theirs.body.t === 'true') return null;
  // 两句话说的是同一样东西：对方的变量换成自己的
  const to = new Map<string, Term>();
  for (let i = 0; i < ys.length; i++) {
    const [x, y] = [xs[i], ys[i]];
    if (y.t === 'var') to.set(y.v, x);
    else if (JSON.stringify(x) !== JSON.stringify(y)) return null;
  }
  const rename = <T,>(f: T): T => JSON.parse(JSON.stringify(f), (_, t) => (t?.t === 'var' ? to.get(t.v) ?? { t: 'var', v: `w${t.v}` } : t));
  const body = rename(theirs.body.t === 'and' ? and(...theirs.body.fs.filter((f) => !(f.t === 'cmp' && f.auto))) : theirs.body);
  // 对方还引出过别的东西，就说“有这么一个”
  const rest = theirs.vars.filter((v) => !to.has(v.v));
  const cond = rest.reduceRight<Form>((f, v) => ({ t: 'num', v: `w${v.v}`, kind: v.kind, when: { t: 'true' }, f, op: '>=', n: '1' }), body);
  const name = (v: string): NP => {
    const x: Var | undefined = mine.vars.find((y) => y.v === v);
    if (!x) throw new Unsayable();
    return x.letter ? { t: 'ref', letter: x.letter } : { t: 'ref', noun: x.noun ?? { kind: x.kind } };
  };
  let extra: Cond | undefined;
  for (const style of ['in', 'such'] as const) {
    try {
      extra ??= toCond(cond, { of: name, style, letters: [...'PQRSTUVW'] });
    } catch (e) {
      if (!(e instanceof Unsayable)) throw e;
    }
  }
  if (!extra) return null;
  const old = loser.ast.unless;
  return { ...loser.ast, unless: old ? { t: 'or', xs: [...(old.t === 'or' ? old.xs : [old]), extra] } : extra };
}

export function settle(p: Program, c: Conflict): Way[] {
  if (!c.sides) return [];
  const [yes, no] = c.sides;
  const out: Way[] = [];
  const before = conflicts(p).length;
  for (const [loser, winner] of c.kind === 'broken' ? [[yes, no]] : [[yes, no], [no, yes]]) {
    const ast = yields(p.items[loser], p.items[winner]);
    if (!ast) continue;
    try {
      const sense = elaborate(ast, p.lex) as RuleSense;
      const text = { en: p.say({ ast, sense }, 'en'), zh: p.say({ ast, sense }, 'zh') };
      // 只换掉这一条，别的都不动，再找一遍
      const items = p.items.map((x, i) => (i === loser ? { ...x, ast, sense, rules: toRules(sense) } : x));
      const left = conflicts(Object.assign(Object.create(Object.getPrototypeOf(p)) as Program, p, { items }));
      const gone = !left.some((d) => d.sides?.[0] === yes && d.sides[1] === no);
      if (gone && left.length < before) out.push({ wins: winner, item: loser, text });
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
    }
  }
  return out;
}

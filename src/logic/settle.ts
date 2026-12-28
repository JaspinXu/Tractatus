/**
 * 了结一处矛盾。两条规则撞上了，谁让谁，只有作者说了算；
 * 定了之后怎么改是机械的：让步的那条加上“除非（赢的那条的条件）”。每个办法都重新核对过，矛盾确实消失才给出来。
 */
import { toCond } from '../lang/canon.ts';
import type { Item, Program } from '../lang/compile.ts';
import { and, elaborate } from '../lang/elaborate.ts';
import { Unsayable } from '../lang/en.ts';
import { Fault } from '../lang/fault.ts';
import { identify } from '../lang/identity.ts';
import type { Form, Lang, NP, RuleAst, Sense, Term, Var } from '../lang/types.ts';
import { conflicts, rulesOf, type Conflict } from './conflict.ts';
import { toRules } from './rules.ts';
import { World } from './world.ts';

export interface Way {
  /** 哪一句赢。 */
  wins: number;
  /** 改哪一句，改成什么。 */
  item: number;
  text: Record<Lang, string>;
}

type RuleSense = Extract<Sense, { t: 'rule' }>;

/** 一条规则说的是谁：关系的各个位置，或者属性的主人。只说了几个、没说是哪一个的位置，是 null。 */
function about(f: Form): (Term | null)[] | null {
  if (f.t === 'not') return about(f.f);
  if (f.t === 'pred') return f.xs;
  if (f.t === 'num' || f.t === 'all') return about(f.f)?.map((x) => (x?.t === 'var' && x.v === f.v ? null : x)) ?? null;
  if (f.t === 'cmp' && f.a.t === 'attr') return [f.a.x];
  return f.t === 'has' ? [f.x] : null;
}

/** 让 loser 让步：加上“除非（winner 的条件）”。同一个意思有几种说法，顺口的在前。 */
function yields(p: Program, loser: Item, winner: Item): RuleAst[] {
  if (loser.ast?.t !== 'rule' || loser.sense?.t !== 'rule' || winner.sense?.t !== 'rule') return [];
  const [mine, theirs] = [loser.sense, winner.sense] as [RuleSense, RuleSense];
  if (mine.concls.length !== 1 || theirs.concls.length !== 1) return [];
  const [xs, ys] = [about(mine.concls[0].f), about(theirs.concls[0].f)];
  if (!xs || !ys || xs.length !== ys.length) return [];
  // 两句话说的是同一样东西：对方的变量换成自己的
  const to = new Map<string, Term>();
  // 对方说的是会员，这边说的是每一位顾客：让步的只有会员
  const kinds: Form[] = [];
  // 对方说的是随便哪一门课，这边只数个数：那个位置对不上，也不用对
  const any = new Set<string>();
  // 两边说的都是“某位客人的房间”，客人却未必是同一位：得写明是同一间
  const same: [Term, Term][] = [];
  for (let i = 0; i < ys.length; i++) {
    const [x, y] = [xs[i], ys[i]];
    if (!x || !y) {
      if (y?.t === 'var') any.add(y.v);
      continue;
    }
    if (y.t === 'var') {
      const kind = theirs.vars.find((v) => v.v === y.v)!.kind;
      const own = x.t === 'var' ? mine.vars.find((v) => v.v === x.v)?.kind : x.t === 'obj' ? p.lex.names.get(x.id)!.kind : undefined;
      if (!to.has(y.v) && own && !p.lex.isa(own, kind)) kinds.push({ t: 'isa', x, kind });
      to.set(y.v, x);
    }
    else if (x.t === 'obj' && y.t === 'obj' ? x.id !== y.id : !('x' in y) && !('x' in x)) return [];
    else if (x.t !== 'obj' || y.t !== 'obj') same.push([y, x]);
  }
  const rename = <T,>(f: T): T => JSON.parse(JSON.stringify(f), (_, t) => (t?.t === 'var' ? to.get(t.v) ?? { t: 'var', v: `w${t.v}` } : t));
  const told = (theirs.body.t === 'and' ? theirs.body.fs : [theirs.body]).filter((f) => !(f.t === 'cmp' && f.auto) && ![...any].some((v) => JSON.stringify(f).includes(`"v":"${v}"`)));
  if (!told.length && !kinds.length && !same.length) return [];
  const body = and(...kinds, rename(and(...told)), ...same.map(([y, x]): Form => ({ t: 'cmp', op: '=', a: rename(y), b: x })));
  // 对方还引出过别的东西，就说“有这么一个”
  const rest = theirs.vars.filter((v) => !to.has(v.v) && !any.has(v.v));
  const cond = rest.reduceRight<Form>((f, v) => ({ t: 'num', v: `w${v.v}`, kind: v.kind, when: { t: 'true' }, f, op: '>=', n: '1' }), body);
  const name = (v: string): NP => {
    const x: Var | undefined = mine.vars.find((y) => y.v === v);
    if (!x) throw new Unsayable();
    return x.letter ? { t: 'ref', letter: x.letter } : { t: 'ref', noun: x.noun ?? { kind: x.kind } };
  };
  const letters = [...'PQRSTUVW'];
  // 除非该理赔针对某保单，且该理赔的损失额超过该保单的免赔额：先用“某”引出来，再用“该”指回去
  const met = new Set<string>();
  const intro = (v: string): NP => {
    const x = rest.find((y) => `w${y.v}` === v);
    if (!x) return name(v);
    const noun = { kind: x.kind };
    if (met.has(v)) return { t: 'ref', noun };
    met.add(v);
    return { t: 'new', noun };
  };
  const { ast } = loser as Item & { ast: RuleAst };
  const old = ast.unless;
  return [
    ...(rest.length && new Set(rest.map((x) => x.kind)).size === rest.length ? [() => toCond(body, { of: intro, letters })] : []),
    () => toCond(cond, { of: name, style: 'in', letters }),
    () => toCond(cond, { of: name, style: 'such', letters }),
  ].flatMap((make): RuleAst[] => {
    try {
      const extra = make();
      return [{ ...ast, unless: old ? { t: 'or', xs: [...(old.t === 'or' ? old.xs : [old]), extra] } : extra }];
    } catch (e) {
      if (e instanceof Unsayable) return [];
      throw e;
    }
  });
}

/** 几种说法里头一个说得通的；意思要和最直白的那一种（最后一个）一样。 */
function wording(p: Program, asts: RuleAst[]): { ast: RuleAst; sense: RuleSense; text: Record<Lang, string> } | null {
  const said = asts.flatMap((ast) => {
    try {
      return [{ ast, sense: elaborate(ast, p.lex) as RuleSense }];
    } catch (e) {
      if (e instanceof Fault) return [];
      throw e;
    }
  });
  const exact = said.at(-1) && identify(said.at(-1)!.sense, p.lex).key;
  for (const x of said) {
    if (identify(x.sense, p.lex).key !== exact) continue;
    try {
      return { ...x, text: { en: p.say(x, 'en'), zh: p.say(x, 'zh') } };
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
    }
  }
  return null;
}

/** 这句话在这个情形里管得着。 */
function applies(w: World, item: number): boolean {
  return w.laws.filter((l) => l.item === item).some((law) => {
    let yes = false;
    w.bindings(law.rule, () => (yes = true));
    return yes;
  });
}
/** 不光管得着，而且说了算。 */
function stands(w: World, item: number): boolean {
  const mine = w.laws.filter((l) => l.item === item);
  return mine.length > 0 && mine.every((law) => {
    const { head } = law.rule;
    let applies = false;
    let kept = true;
    w.bindings(law.rule, (env) => {
      applies = true;
      if (head.t === 'need') kept &&= w.holds(head.f, env);
      else if (head.t === 'pred') {
        const xs = w.values(head.xs, env);
        kept &&= !xs || !!w.tuple(head.p, xs, head.done) !== !!head.neg;
      } else {
        const [x, val] = [w.term(head.x, env), head.val && w.term(head.val, env)];
        const slot = x === undefined ? undefined : w.slot(head.f, x);
        kept &&= head.neg ? !slot || (val !== undefined && slot.val !== val) : slot?.val === val;
      }
    });
    return applies && kept;
  });
}

export function settle(p: Program, c: Conflict): Way[] {
  // 自己和自己撞上，没有谁让谁
  if (!c.sides || c.sides[0] === c.sides[1]) return [];
  const [yes, no] = c.sides;
  const out: Way[] = [];
  const before = conflicts(p).length;
  for (const [loser, winner] of c.kind === 'broken' || c.kind === 'ruled' ? [[yes, no]] : [[yes, no], [no, yes]]) {
    const said = wording(p, yields(p, p.items[loser], p.items[winner]));
    if (!said) continue;
    const { ast, sense, text } = said;
    try {
      // 只换掉这一条，别的都不动，再找一遍
      const items = p.items.map((x, i) => (i === loser ? { ...x, ast, sense, rules: toRules(sense) } : x));
      const changed = Object.assign(Object.create(Object.getPrototypeOf(p)) as Program, p, { items });
      // 改完以后，赢的那条在原来那个情形里得真的说了算：别为了不撞，把两条都改没了。要求不推出什么，只看让步的那条是不是不管了
      const w = c.made && new World(p.lex, rulesOf(changed), c.made.things, c.made.told);
      if (w && !(c.kind === 'torn' ? !applies(w, loser) : stands(w, winner))) continue;
      const left = conflicts(changed);
      const gone = !left.some((d) => d.sides?.[0] === yes && d.sides[1] === no);
      if (gone && left.length < before) out.push({ wins: winner, item: loser, text });
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
    }
  }
  return out;
}

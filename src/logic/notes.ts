/**
 * “如果某顾客提交的订单都是可疑的，则冻结该顾客”：一个订单也没有的顾客，“都”也成立，也会被冻结。
 * 逻辑上本来如此（5.xx 的“全称”不说有没有），写规则的人却多半没想到。不拦，只提醒一句。
 */
import type { Program } from '../lang/compile.ts';
import { plainAst } from '../lang/canon.ts';
import { past } from '../lang/forms.ts';
import { called, isBe, sameKind, within } from '../lang/naming.ts';
import { SURFACES } from '../lang/surfaces.ts';
import type { Form, Id, Lang, Rule, Sense } from '../lang/types.ts';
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

/**
 * 黄金会员和会员、把文件发给顾客和发文件：字里套着字，在这里却是两个词，说了前一个不等于说了后一个。
 * 后一个有人问、有人管，又没有哪句话把两个连起来，就提醒一句，连怎么写都写好。
 */
function kin(p: Program, at: (item: number) => Teller): { text: string; items: number[] }[] {
  const { lex } = p;
  const out: { text: string; items: number[] }[] = [];
  const said = p.items.flatMap((x) => (x.sense && x.sense.t !== 'def' ? [x.sense] : []));
  const has = (x: unknown, id: Id) => JSON.stringify(x).includes(`"${id}"`);
  const linked = (a: Id, b: Id) => said.some((s) => has(s, a) && has(s, b));
  const denies = (f: Form): boolean => f.t === 'not' || (f.t === 'num' && f.op === '<=');
  const asked = (id: Id) => said.some((s) => (s.t === 'ask' ? has(s, id) : s.t === 'rule' && (has(s.body, id) || s.concls.some((c) => (c.mode === 'must' || denies(c.f)) && has(c.f, id)))));
  const given = (id: Id) => said.some((s) => s.t === 'rule' && s.concls.some((c) => c.mode !== 'must' && !denies(c.f) && has(c.f, id)));
  const both = (lang: Lang, a: { forms: Partial<Record<Lang, unknown>> }, b: { forms: Partial<Record<Lang, unknown>> }) => !!a.forms[lang] && !!b.forms[lang];
  for (const big of lex.preds.values()) for (const small of lex.preds.values()) {
    const lang = p.items[big.at]?.lang ?? 'en';
    if (big === small || !both(lang, big, small) || !given(big.id) || !asked(small.id) || linked(big.id, small.id)) continue;
    const [b, s] = [big.forms[lang]!.parts, small.forms[lang]!.parts];
    if (isBe(b, lang) !== isBe(s, lang) || !sameKind(lex, big.places[0], small.places[0]) || big.places.some((x) => x.k !== 'obj') || (lang === 'zh' && called(s, lang).length < 2)) continue;
    const got = within(s, b, lang, (i, j) => sameKind(lex, small.places[i], big.places[j]));
    if (!got) continue;
    const vars = big.places.map((x, i) => { const kind = (x as { kind: Id }).kind; return { v: `x${i}`, kind, noun: { kind } }; });
    const pred = (id: Id, at: (i: number) => number, n: number): Form => ({ t: 'pred', p: id, xs: Array.from({ length: n }, (_, i) => ({ t: 'var', v: `x${at(i)}` })) });
    const link: Sense = { t: 'rule', vars, body: pred(big.id, (i) => i, big.places.length), concls: [{ mode: 'is', f: pred(small.id, (i) => got.at.get(i)!, small.places.length) }] };
    const rule = SURFACES[lang].say(plainAst(link, (x, y) => lex.overlap(x, y)), lex);
    const [w, v] = [called(b, lang), called(s, lang)];
    out.push({ items: [big.at], text: at(big.at).t(
      `“${w}” has “${v}” in it, yet here they are two words: saying the one does not say the other. If it should, add a rule: ${rule}`,
      `“${w}”里有“${v}”，可是在这里是两个词，说了前一个，不等于说了后一个。要是算，就加一条规则：${rule}`) });
  }
  // A manager can approve a claim、A claim can be approved：批准了，不等于就是 approved 的
  for (const act of lex.preds.values()) for (const state of lex.preds.values()) {
    const [v, s] = [act.forms.en?.parts, state.forms.en?.parts];
    if (act === state || act.action || !v || !s || act.places.length < 2 || state.places.length !== 1 || !('lit' in v[0]) || !('lit' in s[0]) || !v[1] || 'lit' in v[1]) continue;
    const word = /^be ([\w-]+)$/.exec(s[0].lit)?.[1];
    if (!word || !past(v[0].lit).includes(word) || !sameKind(lex, act.places[1], state.places[0]) || !given(act.id) || !asked(state.id) || linked(act.id, state.id)) continue;
    const vars = act.places.map((x, i) => { const kind = (x as { kind: Id }).kind; return { v: `x${i}`, kind, noun: { kind } }; });
    const link: Sense = { t: 'rule', vars, body: { t: 'pred', p: act.id, xs: vars.map((x) => ({ t: 'var', v: x.v })) }, concls: [{ mode: 'is', f: { t: 'pred', p: state.id, xs: [{ t: 'var', v: 'x1' }] } }] };
    const rule = SURFACES.en.say(plainAst(link, (x, y) => lex.overlap(x, y)), lex);
    out.push({ items: [state.at], text: at(state.at).t(
      `“${v[0].lit}” and “${word}” are two words here: saying the one does not say the other. If it should, add a rule: ${rule}`,
      `“${v[0].lit}”和“${word}”在这里是两个词，说了前一个，不等于说了后一个。要是算，就加一条规则：${rule}`) });
  }
  // 老顾客、顾客都是“一种事物”：说每个顾客的话，管不到老顾客
  for (const big of lex.kinds.values()) for (const small of lex.kinds.values()) {
    const lang = p.items[big.at]?.lang ?? 'en';
    if (big === small || !both(lang, big, small) || lex.overlap(big.id, small.id) || big.values || small.values || !said.some((s) => has(s, small.id))) continue;
    const [w, v] = [big.forms[lang]!.sg, small.forms[lang]!.sg];
    if (!w.endsWith(lang === 'zh' ? v : ` ${v}`) || v.length < 2) continue;
    out.push({ items: [big.at], text: at(big.at).t(
      `Here a ${w} is not a kind of ${v}, so what is said of every ${v} does not reach it. If it should, write “… is a kind of ${v}.”`,
      `在这里，${w}不是一种${v}：说每个${v}的话，管不到${w}。要是算，就写“${w}是一种${v}。”`) });
  }
  return out;
}

export function notes(p: Program, laws: Law[], at: (item: number) => Teller): { text: string; items: number[] }[] {
  const out = kin(p, at);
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

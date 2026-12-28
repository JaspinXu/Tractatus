/** 把一篇文字从头到尾核一遍：世界是什么样、有没有矛盾、要求做到没有、问题的答案、该做的事。 */
import { compile, type Program, type Problem } from '../lang/compile.ts';
import { Fault } from '../lang/fault.ts';
import type { Form, Id, Lang, Sense, Term } from '../lang/types.ts';
import { closed, doubt, filling, guesses, markOf, type Gap, type Mark, type Seen } from './doubt.ts';
import { count, notes } from './notes.ts';
import { Teller } from './why.ts';
import { World, type Env, type Law, type Need, type Thing, type Told, type V } from './world.ts';

export interface Answer {
  /** 第几个句子（items 的下标）。 */
  item: number;
  /** 是非问的答案。缺了数、看不出来的时候没有。 */
  yes?: boolean;
  /** 哪些、多少、是多少。问哪些的，缺了数时这里只有怎么补都算的那几个。 */
  values?: V[];
  /** 缺了数，看不出来：问哪些的，是看不出来算不算的那几个；别的问题是空的。 */
  open?: V[];
  text: string;
}
export interface Finding {
  text: string;
  /** 牵涉到的句子。 */
  items: number[];
}
export interface Todo {
  /** 哪个动作，对谁。 */
  act: Id;
  args: V[];
  text: string;
  /** 哪句话要求的。 */
  item: number;
}
export interface Report {
  program: Program;
  world: World;
  /** 又是又不是。 */
  clashes: Finding[];
  /** 没做到的要求。 */
  broken: Finding[];
  /** 按定义总该有、却没给的属性。 */
  missing: (Finding & { f: Id; x: V })[];
  /** 还有要去查、去判断的事时，这些答案只是到目前为止的。 */
  answers: Answer[];
  /** 有的数没有给出，要求做没做到、是不是撞上了、该不该动手，就看不出来：补法不同，结果不同。 */
  unsure: Finding[];
  /** 写在问题后面的答案，和算出来的不一样。 */
  failed: Finding[];
  /** 不算毛病，只是写的人多半没想到的。 */
  notes: Finding[];
  /** 该做的事。还有不知道的事时是空的：没弄清楚之前不动手。sound 才能真的去做。 */
  todo: Todo[];
  /** 还需要知道什么：文字里写明“你可以查询 / 判断”的那些，而且确实用得着。 */
  needs: { need: Need; text: string }[];
  /** 读不懂的句子，和自己否定自己的规则。 */
  problems: Problem[];
  /** 都读得懂，没有又是又不是，要求也都做到了（不是看不出来）：这样才动手。 */
  sound: boolean;
  ok: boolean;
}

export const lawsOf = (p: Program): Law[] => p.items.flatMap((x, item) => (x.rules ?? []).map((rule) => ({ item, rule })));
export const thingsOf = (p: Program): Thing[] => [...p.lex.names.values()].map((n) => ({ v: n.id, kind: n.kind }));

export interface JudgeOptions {
  /** 外面告诉的事实：工具查到的、判断过的、已经做完的。 */
  told?: Told[];
  /** 问过了，答案是“不”或“没有”的（needKey）。 */
  no?: ReadonlySet<string>;
  /** 都用这种语言说；不写就跟着每句话自己的语言。 */
  lang?: Lang;
}

export function judge(p: Program, opts: JudgeOptions = {}): Report {
  const [laws, things] = [lawsOf(p), thingsOf(p)];
  const world = new World(p.lex, laws, things, opts.told, opts.no);
  const lang = (item: number): Lang => opts.lang ?? p.ui ?? p.items[item]?.lang ?? 'en';
  const tell = { en: new Teller(p, world, 'en'), zh: new Teller(p, world, 'zh') };
  const at = (item: number) => tell[lang(item)];
  const problems = [...p.problems];

  for (const x of world.paradoxes) {
    const item = x.items[0];
    const f = new Fault('paradox', { word: nodeWord(p, x.nodes[0], lang(item)), nos: x.items.map((i) => p.items[i].no).join(', ') });
    p.report(f, p.items[item]);
    problems.push(p.problems.pop()!);
  }

  const missing: Report['missing'] = [];
  const used = new Set(p.items.flatMap((x) => (x.sense && x.sense.t !== 'def' ? attrsIn(x.sense) : [])));
  for (const a of p.lex.attrs.values()) {
    if (!a.total || !used.has(a.id) || a.looked !== undefined) continue;
    for (const x of world.of(a.of)) {
      if (world.slot(a.id, x)) continue;
      const item = p.items.findIndex((i) => i.ast?.t === 'def' && i.ast.d === 'name' && i.ast.ids.includes(x));
      const t = at(Math.max(0, item));
      missing.push({ f: a.id, x, text: `${t.absent(a.id, x)}${t.stop}`, items: item < 0 ? [] : [item] });
    }
  }

  // 没给的数补上不同的，结果会不会不同
  const asks = p.items.flatMap((x, item) => (x.sense?.t === 'ask' && x.sense.form !== 'why' ? [{ item, s: x.sense }] : []));
  const look = (w: World): Seen => ({
    answers: new Map(asks.map(({ item, s }) => [item, outcome(w, s)])),
    marks: new Map<string, Mark>([
      ...w.broken.map((b): [string, Mark] => [markOf.broken(b), { t: 'broken', item: b.law.item, about: [...b.env.values()] }]),
      ...w.clashes.map((c): [string, Mark] => [markOf.clash(c), { t: 'clash', item: c.no.law!.item, about: 'f' in c.yes ? [c.yes.x] : c.yes.xs }]),
      ...doing(w).map(({ id, t }): [string, Mark] => [markOf.todo(id, t.xs), { t: 'todo', item: t.why.law!.item, act: id, about: t.xs }]),
    ]),
  });
  const gaps = missing.map(({ f, x }): Gap => ({ f, x }));
  const guess = guesses(p, laws, things, asks.flatMap(({ s }) => (s.f ? [s.f] : [])), world.facts);
  const fill = filling(p, laws, guess, (told) => new World(p.lex, laws, things, [...(opts.told ?? []), ...told], opts.no));
  const unknown = gaps.length ? doubt(p, laws, gaps, guess, (told) => look(fill(told)), look(world), world.facts.tuples.length + world.facts.slots.length) : undefined;
  const sureOf = (key: string) => !unknown?.marks.has(key);
  /** 主管没有给出，一位经理也没有说到：是谁都补不出来，靠他才定得下来的，也看不出来。 */
  const blank = new Set(gaps.filter((g) => !guess(g).length).map((g) => `${g.f} ${g.x}`));
  const lost = (f: Form, env: Env): Gap | undefined => {
    const go = (x: Term): Gap | undefined => {
      if (x.t === 'calc') return go(x.a) ?? go(x.b);
      if (x.t !== 'attr') return undefined;
      const of = world.term(x.x, env);
      return go(x.x) ?? (of !== undefined && blank.has(`${x.f} ${of}`) ? { f: x.f, x: of } : undefined);
    };
    if (f.t === 'not') return lost(f.f, env);
    return (f.t === 'pred' ? f.xs : f.t === 'cmp' ? [f.a, f.b] : f.t === 'isa' || f.t === 'has' ? [f.x] : []).map(go).find(Boolean);
  };
  const met2 = new Set<string>();
  const adrift = new Map(blank.size ? world.broken.flatMap((b) => { const gap = b.law.rule.head.t === 'need' ? lost(b.law.rule.head.f, b.env) : undefined; return gap ? [[markOf.broken(b), { mark: { t: 'broken' as const, item: b.law.item, about: [...b.env.values()] }, gap }] as const] : []; }) : []);
  const unsure = [...(unknown?.marks.values() ?? []), ...adrift.values()].flatMap(({ mark, gap }): (Finding & { t: Mark['t'] })[] => {
    if (!gap) return [];
    const t = at(mark.item);
    const lost = t.absent(gap.f, gap.x);
    const what = mark.t === 'todo' ? t.t(`Whether to ${t.mid(t.order(mark.act!, mark.about).slice(0, -1))} cannot be told`, `要不要${t.order(mark.act!, mark.about).slice(0, -1)}，看不出来`)
      : mark.t === 'clash' ? t.t('Whether this clashes cannot be told', '会不会撞上，看不出来') : t.t('Whether this is met cannot be told', '做没做到，看不出来');
    const text = t.t(`${what}: ${t.mid(lost)}.`, `${what}：${lost}。`);
    const key = `${mark.item} ${text}`;
    return met2.has(key) || !met2.add(key) ? [] : [{ t: mark.t, text, items: [mark.item] }];
  });

  const clashes = world.clashes.filter((c) => sureOf(markOf.clash(c))).map((c): Finding => {
    const item = c.no.law!.item;
    const t = at(item);
    const yes = c.yes.why.law?.item;
    const first = 'f' in c.yes ? t.slotText(c.yes) : t.tupleText(c.yes);
    const second = 'f' in c.yes
      ? c.val2 !== undefined
        ? t.slotText({ ...c.yes, val: c.val2 })
        : t.clause(c.none ? { t: 'has', attr: c.yes.f, of: t.np(c.yes.x), neg: true } : { t: 'cmp', op: '!=', a: { t: 'attr', attr: c.yes.f, of: t.np(c.yes.x) }, b: t.np(c.yes.val, { t: 'attr', f: c.yes.f, x: { t: 'you' } }) })
      : t.clause({ t: 'pred', pred: c.yes.node.replace('✓', ''), args: c.yes.xs.map((x) => t.np(x)), neg: true });
    const text = lang(item) === 'en' ? `${first}, and ${t.mid(second)}.` : `${first}，可是又说${second}。`;
    return { text, items: [...(yes === undefined ? [] : [yes]), item] };
  });

  // “甲不信任乙，或乙不信任甲”：甲乙对调过来还是同一处
  const met = new Set<string>();
  const once = world.broken.filter((b) => sureOf(markOf.broken(b)) && !adrift.has(markOf.broken(b))).filter(({ law, env }) => {
    const key = `${law.item} ${closed(law.rule.head, env)}`;
    return !met.has(key) && !!met.add(key);
  });
  const broken = once.map(({ law, env }): Finding => {
    const { head } = law.rule;
    const t = at(law.item);
    const f = head.t === 'need' ? head.f : undefined;
    // 缺了一个数，可是补什么都做不到：前面那几个加起来就已经超了
    const lost = f?.t === 'cmp' ? t.lacks(f.a, env) ?? t.lacks(f.b, env) : undefined;
    return { text: lost && unknown ? t.t(`${lost}, but whatever it is, this is not met.`, `${lost}，可是不管是多少，都没有做到。`) : `${f ? t.state(f, env) : ''}${t.stop}`, items: [law.item] };
  });

  const answers: Answer[] = [];
  const failed: Finding[] = [];
  p.items.forEach((x, item) => {
    if (x.sense?.t === 'ask') {
      const none = x.sense.form === 'whether' && x.sense.f && !outcome(world, x.sense).length ? lost(x.sense.f, new Map()) : undefined;
      answers.push({ item, ...reply(world, at(item), x.sense, unknown?.answers.get(item) ?? (none && { gaps: [none], sure: [], open: [] }), unknown?.settled.get(item)) });
    }
    if (x.sense?.t === 'answer') {
      const got = answers.at(-1);
      if (!got || got.item !== item - 1) return;
      const want = x.sense.a;
      const same = got.open ? false : want.t === 'yes' ? got.yes === true
        : want.t === 'no' ? got.yes === false
        : want.t === 'none' ? got.values?.length === 0
        : want.t === 'names' ? !!got.values && [...got.values].sort().join() === [...want.ids].sort().join()
        : got.values?.length === 1 && got.values[0] === world.encode(want.v);
      if (!same) {
        // “B1。”看不出是哪种语言，跟着问句走
        const own = lang(got.item);
        const said = p.say(x, own);
        failed.push({ text: own === 'en' ? `The answer is “${got.text}”, not “${said}”.` : `答案是“${got.text}”，不是“${said}”`, items: [got.item, item] });
      }
    }
  });

  const names = new Map([...p.lex.names.keys()].map((id, i) => [id, i]));
  const todo = doing(world).filter(({ id, t }) => sureOf(markOf.todo(id, t.xs)))
    .map(({ id, t }): Todo => ({ act: id, args: t.xs, text: at(t.why.law!.item).order(id, t.xs), item: t.why.law!.item }))
    .sort((a, b) => a.item - b.item || a.args.map((x, i) => (names.get(x) ?? 0) - (names.get(b.args[i]) ?? 0)).find((d) => d) || 0);

  const ui = at(Math.max(0, p.items.findIndex((x) => x.sense)));
  const needs = [...world.needs.values()].map((need) => ({ need, text: ui.question(need) }));
  if (needs.length) todo.length = 0;
  // 该不该做某一件看不出来，不耽误别的；要求做没做到都看不出来，就先不动手
  const sound = !problems.length && !clashes.length && !broken.length && !unsure.some((x) => x.t !== 'todo');
  return { program: p, world, clashes, broken, missing, unsure: unsure.map(({ text, items }) => ({ text, items })), answers, failed, notes: notes(p, world.laws, at), todo, needs, problems, sound, ok: sound && !failed.length };
}

function nodeWord(p: Program, node: string, lang: Lang): string {
  const id = node.replace('✓', '');
  const a = p.lex.attrs.get(id);
  if (a) return p.lex.noun(a, lang).sg;
  return p.lex.verb(p.lex.preds.get(id)!, lang).parts.map((x) => ('lit' in x ? x.lit : '…')).join(lang === 'en' ? ' ' : '').replace(/^be /, '');
}

function attrsIn(s: Sense): Id[] {
  return [...JSON.stringify(s).matchAll(/"f":"(a:[^"]+)"/g)].map((m) => m[1]);
}

type Ask = Extract<Sense, { t: 'ask' }>;
/** 要做、没做过、也没有说不要做的。又说要做又说不要做的，等理清了再说。 */
const doing = (w: World) => [...w.lex.preds.values()].filter((a) => a.action).flatMap((a) => w.rel(a.id).all.filter((t) => t.why.law && !w.tuple(a.id, t.xs, true) && !w.denial(a.id, t.xs)).map((t) => ({ id: a.id, t })));

/** 问题的答案，光是值：是多少、有哪些；是非问，“是”就是有一个。 */
function outcome(w: World, s: Ask): V[] {
  const asking = w.asking;
  w.asking = false;
  try {
    if (s.x) return [w.term(s.x, new Map()) ?? []].flat();
    if (s.free) {
      const xs = w.each(s.free.v, s.free.kind, [s.f!, ...locals(s)], new Map());
      return s.form === 'howmany' ? [`#${xs.length}`] : xs;
    }
    let yes = false;
    w.bindings({ vars: s.vars, body: s.f!, head: { t: 'need', f: s.f! }, mode: 'must' }, () => (yes = true));
    return yes ? ['yes'] : [];
  } finally {
    w.asking = asking;
  }
}

/** open：缺了哪一个数，看不出来；怎么补都有的是哪几个。settled：怎么补都是这个答案。 */
function reply(w: World, t: Teller, s: Ask, open?: { gaps: Gap[]; sure: V[]; open: V[] }, settled?: V[]): Omit<Answer, 'item'> {
  const none = t.lang === 'en' ? 'None.' : '没有。';
  if (open) {
    const lost = open.gaps.map((g, i) => (i ? t.mid(t.absent(g.f, g.x)) : t.absent(g.f, g.x))).join(t.t(', and ', '，'));
    const dark = t.t(`Cannot be told: ${t.mid(lost)}.`, `看不出来：${lost}。`);
    if (!s.free || s.form === 'howmany') return { open: [], text: dark };
    const few = open.open.length <= 5;
    const rest = few ? t.list(open.open) : t.t(`${open.open.length} more`, `还有 ${open.open.length} 个`);
    return { values: open.sure, open: open.open, text: `${open.sure.length ? `${t.list(open.sure)}${t.stop}${t.t(' ', '')}` : ''}${t.t(`${rest}: cannot be told, as ${t.mid(lost)}.`, `${rest}看不出来：${lost}。`)}` };
  }
  if (settled && !s.x && !s.free) return { yes: settled.length > 0, text: settled.length ? t.t('Yes.', '是。') : t.t('No.', '不是。') };
  if (s.x) {
    const v = settled ? settled[0] : w.term(s.x, new Map());
    const lost = v === undefined ? t.lacks(s.x, new Map()) : undefined;
    return { values: v === undefined ? [] : [v], text: v === undefined ? (lost ? `${lost}${t.stop}` : none) : `${t.value(v, s.x)}${t.stop}` };
  }
  const f = s.f!;
  if (s.free) {
    if (s.form === 'howmany') {
      const [n] = settled ?? [`#${w.each(s.free.v, s.free.kind, [f, ...locals(s)], new Map()).length}`];
      return { values: [n], text: `${n.slice(1)}${t.stop}` };
    }
    const xs = settled ?? w.each(s.free.v, s.free.kind, [f, ...locals(s)], new Map());
    return { values: xs, text: xs.length ? `${t.list(xs)}${t.stop}` : none };
  }
  let env: Env | undefined;
  w.bindings({ vars: s.vars, body: f, head: { t: 'need', f }, mode: 'must' }, (e) => {
    env = new Map(e);
    return true;
  });
  if (s.form === 'why') {
    w.asking = false;
    const text = t.explain(f, env ?? new Map());
    w.asking = true;
    return { yes: !!env, text };
  }
  // 小安提交的订单都延误吗？她一个也没提交：答“是”，也说明白
  const g = f.t === 'all' && env ? count(f, '<=', '0') : undefined;
  if (g && w.holds(g, new Map())) return { yes: true, text: t.t(`Yes: ${t.phrase(g, new Map())}.`, `是：${t.phrase(g, new Map())}。`) };
  // 比不出来的，说清是因为缺了什么
  const lost = !env && f.t === 'cmp' ? t.lacks(f.a, new Map()) ?? t.lacks(f.b, new Map()) : undefined;
  return { yes: !!env, text: env ? (t.lang === 'en' ? 'Yes.' : '是。') : `${t.lang === 'en' ? 'No.' : '不是。'}${lost ? `${t.lang === 'en' ? ' ' : ''}${lost}${t.stop}` : ''}` };
}
/** 问句里顺带引入的东西，只要有就行。 */
const locals = (s: Extract<Sense, { t: 'ask' }>): Form[] => s.vars.map((x): Form => ({ t: 'cmp', op: '=', a: { t: 'var', v: x.v }, b: { t: 'var', v: x.v } }));

/** 在一篇文字之后问一句。 */
export function ask(p: Program, question: string, opts: JudgeOptions = {}): Answer & { problem?: Problem } {
  const q = compile(`${p.src}\n\n${question}`, { ui: p.ui });
  const extra = q.problems.find((x) => x.item >= p.items.length);
  if (extra) return { item: -1, text: extra.text, problem: extra };
  const r = judge(q, opts);
  return r.answers.filter((a) => a.item >= p.items.length).at(-1) ?? { item: -1, text: '' };
}

/** 一句话说的值。 */

/** 把一篇文字从头到尾核一遍：世界是什么样、有没有矛盾、要求做到没有、问题的答案、该做的事。 */
import { compile, type Program, type Problem } from '../lang/compile.ts';
import { Fault } from '../lang/fault.ts';
import type { Form, Id, Lang, Sense } from '../lang/types.ts';
import { count, notes } from './notes.ts';
import { Teller } from './why.ts';
import { World, type Env, type Law, type Need, type Thing, type Told, type V } from './world.ts';

export interface Answer {
  /** 第几个句子（items 的下标）。 */
  item: number;
  /** 是非问的答案。 */
  yes?: boolean;
  /** 哪些、多少、是多少。 */
  values?: V[];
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
  /** 都读得懂，没有又是又不是，要求也都做到了：这样才动手。 */
  sound: boolean;
  ok: boolean;
}

export const lawsOf = (p: Program): Law[] => p.items.flatMap((x, item) => (x.rules ?? []).map((rule) => ({ item, rule })));
export const thingsOf = (p: Program): Thing[] => [...p.lex.names.values()].map((n) => ({ v: n.id, kind: n.kind }));

/** 把变量换成说的那一样东西；“且”“或”连着的几项不计先后。 */
function closed(x: unknown, env: Env): string {
  if (Array.isArray(x)) return `[${x.map((y) => closed(y, env)).join()}]`;
  if (!x || typeof x !== 'object') return JSON.stringify(x) ?? '';
  const y = x as { t?: string; v?: string; fs?: Form[] };
  if (y.t === 'var' && env.has(y.v!)) return `<${env.get(y.v!)}>`;
  if ((y.t === 'and' || y.t === 'or') && y.fs) return `${y.t}[${y.fs.map((z) => closed(z, env)).sort().join()}]`;
  return `{${Object.entries(y).map(([k, z]) => `${k}:${closed(z, env)}`).join()}}`;
}

export interface JudgeOptions {
  /** 外面告诉的事实：工具查到的、判断过的、已经做完的。 */
  told?: Told[];
  /** 问过了，答案是“不”或“没有”的（needKey）。 */
  no?: ReadonlySet<string>;
  /** 都用这种语言说；不写就跟着每句话自己的语言。 */
  lang?: Lang;
}

export function judge(p: Program, opts: JudgeOptions = {}): Report {
  const world = new World(p.lex, lawsOf(p), thingsOf(p), opts.told, opts.no);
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

  const clashes = world.clashes.map((c): Finding => {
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
  const once = world.broken.filter(({ law, env }) => {
    const key = `${law.item} ${closed(law.rule.head, env)}`;
    return !met.has(key) && !!met.add(key);
  });
  const broken = once.map(({ law, env }): Finding => {
    const { head } = law.rule;
    const t = at(law.item);
    return { text: `${head.t === 'need' ? t.state(head.f, env) : ''}${t.stop}`, items: [law.item] };
  });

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

  const answers: Answer[] = [];
  const failed: Finding[] = [];
  p.items.forEach((x, item) => {
    if (x.sense?.t === 'ask') answers.push({ item, ...reply(world, at(item), x.sense) });
    if (x.sense?.t === 'answer') {
      const got = answers.at(-1);
      if (!got || got.item !== item - 1) return;
      const want = x.sense.a;
      const same = want.t === 'yes' ? got.yes === true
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
  const todo = [...p.lex.preds.values()].filter((a) => a.action).flatMap((a) => world.rel(a.id).all.map((t) => ({ a, t })))
    // 做过的不再做；又说要做又说不要做的，等理清了再说
    .filter(({ a, t }) => !world.tuple(a.id, t.xs, true) && !world.denial(a.id, t.xs))
    .map(({ a, t }): Todo => ({ act: a.id, args: t.xs, text: at(t.why.law!.item).order(a.id, t.xs), item: t.why.law!.item }))
    .sort((a, b) => a.item - b.item || a.args.map((x, i) => (names.get(x) ?? 0) - (names.get(b.args[i]) ?? 0)).find((d) => d) || 0);

  const ui = at(Math.max(0, p.items.findIndex((x) => x.sense)));
  const needs = [...world.needs.values()].map((need) => ({ need, text: ui.question(need) }));
  if (needs.length) todo.length = 0;
  const sound = !problems.length && !clashes.length && !broken.length;
  return { program: p, world, clashes, broken, missing, answers, failed, notes: notes(world.laws, at), todo, needs, problems, sound, ok: sound && !failed.length };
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

function reply(w: World, t: Teller, s: Extract<Sense, { t: 'ask' }>): Omit<Answer, 'item'> {
  const none = t.lang === 'en' ? 'None.' : '没有。';
  if (s.x) {
    const v = w.term(s.x, new Map());
    const lost = v === undefined ? t.lacks(s.x, new Map()) : undefined;
    return { values: v === undefined ? [] : [v], text: v === undefined ? (lost ? `${lost}${t.stop}` : none) : `${t.value(v, s.x)}${t.stop}` };
  }
  const f = s.f!;
  if (s.free) {
    const xs = w.each(s.free.v, s.free.kind, [f, ...locals(s)], new Map());
    if (s.form === 'howmany') return { values: [`#${xs.length}`], text: `${xs.length}${t.stop}` };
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

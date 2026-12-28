/**
 * 一篇文字 → 一份程序。
 *
 * 逐句往下读：每句话只能用它前面已经定义的词，所以后面加的定义不会改变前面句子的意思。
 * 每句话都用两种语言的文法各读一遍，把所有读得通的意思收集起来，恰好一个才收下（3.25）。
 */
import { plainAst, type Style } from './canon.ts';
import { elaborate } from './elaborate.ts';
import { diagnose } from './diagnose.ts';
import { Unsayable } from './en.ts';
import { Fault } from './fault.ts';
import { Ctx } from './grammar.ts';
import { identify } from './identity.ts';
import { bones } from './bones.ts';
import { Lexicon } from './lexicon.ts';
import { explain } from './messages.ts';
import { vet } from './naming.ts';
import { readings, type Reading } from './readings.ts';
import { adrift, shared } from './refer.ts';
import { EN_WORDS } from './look.ts';
import { blocks, lineCol, pieces, type Tok } from './text.ts';
import type { Ast, Id, Lang, Noun, NP, Rule, Sense } from './types.ts';
import { SURFACES } from './surfaces.ts';
import { toRules } from '../logic/rules.ts';

export interface Item {
  /** 第几节第几句："2.3"；没有分节就是 "3"。 */
  no: string;
  lang: Lang;
  /** 原文位置。 */
  a: number;
  b: number;
  text: string;
  /** 读懂了才有。 */
  ast?: Ast;
  sense?: Sense;
  /** 意思的指纹，和它依据的规范形。 */
  id?: string;
  key?: string;
  logic?: string;
  rules?: Rule[];
  /** “=”后面的另一种语言。 */
  link?: { lang: Lang; a: number; b: number; text: string };
  note?: string;
}

export interface Problem {
  code: string;
  text: string;
  /** 《逻辑哲学论》里对应的命题。 */
  ref: string;
  a: number;
  b: number;
  line: number;
  col: number;
  /** 第几个句子（items 的下标）。 */
  item: number;
  /** 几种读法，写成没有歧义的句子；text 用原句的语言。open：意思清楚，但还不能当事实断言，这里说缺什么。 */
  readings?: { id: string; text: string; en: string; zh: string; open?: string }[];
}

export interface Heading {
  level: number;
  text: string;
  no: string;
  a: number;
  b: number;
  /** 它后面的第一个句子。 */
  item: number;
}

export interface Options {
  /** 诊断用哪种语言；不写就跟着句子走。 */
  ui?: Lang;
}

interface Read {
  lang: Lang;
  ast: Ast;
  sense: Sense;
  key: string;
  id: string;
}

type Weak = { noun: Noun; unsaid: [number, number] };
type Found = Read & { code?: string; hung?: number; weak?: Weak };
/**
 * 语法树里没写明是哪些的那个名词短语。
 * 禁止的话里不写也说得清（不得提交延误的订单）；可要是前面已经说到过一个订单，说的也可能是它。
 */
function unsaid(ast: Ast, lex: Lexicon): Weak | undefined {
  let out: Weak | undefined;
  const all: { kind: Id; x: NP }[] = [];
  /** 同一个动词的别的位置：说的不会是它自己。 */
  const beside = new Map<NP, NP[]>();
  // 小安不得提交 O1 或推荐顾客：小安是两个动词共同的主语，推荐的也不会是她
  const led = new Map<unknown, NP>();
  JSON.stringify(ast, (_, x) => {
    if (x?.t === 'apply') led.set(x.body, x.subj);
    if ((x?.t === 'and' || x?.t === 'or') && led.has(x)) for (const y of x.xs) led.set(y, led.get(x)!);
    if (x?.t === 'pred') for (const y of x.args) beside.set(y, led.has(x) ? [...x.args, led.get(x)!] : x.args);
    const kind = x?.t === 'name' ? lex.names.get(x.id)?.kind : ['new', 'ref', 'each', 'any', 'none', 'count', 'notall'].includes(x?.t) ? x.noun?.kind : undefined;
    if (kind) all.push({ kind, x });
    return x;
  });
  for (const { kind, x } of all) {
    const y = x as Extract<NP, { t: 'any' }>;
    if (!y.unsaid) continue;
    const met = all.some((z) => z.x !== x && lex.overlap(z.kind, kind) && !beside.get(x)?.includes(z.x));
    if (!y.banned || met) out = y as unknown as Weak;
  }
  return out;
}
/**
 * 说得通、只是还没说清的：指着两样东西，或者一个词组归谁有两说；还有说得通、只是一句话装不下的（two-in-one）。
 * 有一种读法是这样的，另外哪怕只剩一种，也要整句退回：悄悄丢掉它，就是替作者选了。
 */
const DOUBT = new Set(['two-referents', 'not-every-do', 'respectively', 'each-asks', 'needs-name', 'both-or-each', 'each-or-total', 'count-whose', 'most-must', 'which-one', 'if-two', 'unless-two', 'unless-and', 'not-and', 'count-what', 'count-total', 'count-per', 'and-also', 'who-does', 'who-half', 'bars-itself', 'idle-number', 'or-noun', 'one-of-both', 'not-what', 'with-whom', 'there-own', 'none-own', 'bars-some', 'all-whose', 'per-one', 'has-whose', 'list-mixed', 'two-in-one', 'and-or-mix', 'letter-taken']);
const MISFIT = new Set(['wrong-kind', 'no-attribute', 'not-comparable', 'say-attr', 'never-kind', 'not-itself', 'same-again', 'not-a-number', 'and-unlike', 'whose']);
/** 2026-02-30 写得像个日期，却没有这一天。 */
export const realDay = (s: string): boolean => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; };
const hasHan = (toks: Tok[]) => toks.some((t) => t.k === 'han');
export class Program {
  readonly src: string;
  readonly lex = new Lexicon();
  readonly items: Item[] = [];
  readonly heads: Heading[] = [];
  /** `>` 开头、给人看的注。 */
  readonly notes: { text: string; a: number; b: number }[] = [];
  readonly problems: Problem[] = [];
  private readonly faults = new Map<Problem, Fault>();
  readonly ui?: Lang;

  constructor(src: string, opts: Options = {}) {
    this.src = src;
    this.ui = opts.ui;
    let section = 0;
    let n = 0;
    for (const b of blocks(src)) {
      if (b.t === 'head') {
        if (b.level <= 2) {
          section++;
          n = 0;
        }
        this.heads.push({ level: b.level, text: b.text, no: b.level <= 2 ? `${section}` : '', a: b.a, b: b.b, item: this.items.length });
        continue;
      }
      if (b.t === 'note') {
        this.notes.push(b);
        const prev = this.items.at(-1);
        if (prev?.ast?.t === 'def') prev.note = prev.note ? `${prev.note}\n${b.text}` : b.text;
        continue;
      }
      if (b.link) {
        this.link(b.toks, b.end, b.a, b.b);
        continue;
      }
      n++;
      const text = src.slice(b.a, b.b);
      const item: Item = { no: section ? `${section}.${n}` : `${n}`, lang: this.tongue(b.toks, text), a: b.a, b: b.b, text };
      this.items.push(item);
      this.guard(item, b.toks, () => {
        if (!b.end) throw new Fault('unfinished');
        const got = this.read(b.toks, b.end, this.items.length - 1, item.lang);
        Object.assign(item, got);
        if (got.sense.t === 'rule') item.rules = toRules(got.sense);
      });
    }
    // 词典收全之后再取指纹：指纹里的词用英文叫法，而英文可能写在后面的“=”里
    for (const x of this.items) if (x.sense) Object.assign(x, identify(x.sense, this.lex), { logic: bones(x.sense, this.lex) });
  }

  get ok(): boolean { return !this.problems.length; }

  private guard(item: Item, toks: Tok[], f: () => void): void {
    try {
      f();
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
      this.report(e, item, toks);
    }
  }

  report(e: Fault, item: Item, toks: Tok[] = []): void {
    const args = { ...e.args };
    if (typeof args.at === 'number') args.no = (args.at as number) >= 0 ? this.items[args.at as number]?.no : undefined;
    const lang = this.ui ?? item.lang;
    const fault = new Fault(e.code, args);
    const { text, ref } = explain(fault, this.lex, lang);
    const t = e.tok === undefined ? undefined : toks[Math.min(e.tok, toks.length - 1)];
    const a = t ? t.a : item.a;
    const b = t ? t.b : item.b;
    const problem: Problem = {
      code: e.code, text, ref, a, b, ...lineCol(this.src, a), item: this.items.indexOf(item),
      ...(args.readings ? { readings: args.readings as Problem['readings'] } : {}),
    };
    this.problems.push(problem);
    this.faults.set(problem, fault);
  }

  /** 同一条诊断，换一种语言说。 */
  tell(x: Problem, lang: Lang): string {
    const f = this.faults.get(x);
    return f ? explain(f, this.lex, lang).text : x.text;
  }

  /** 这句话是哪种语言。只有名字和数的（“B1。”“4。”）看不出来：是回答就跟着问句，不然看句号。 */
  private tongue(toks: Tok[], text: string): Lang {
    if (hasHan(toks)) return 'zh';
    if (toks.some((t) => t.k === 'word' && EN_WORDS.has(t.s) && t.s !== 'and')) return 'en';
    const asked = this.items.at(-1);
    return asked?.text.match(/[?？]$/) ? asked.lang : /[。？]$/.test(text) ? 'zh' : 'en';
  }

  /** 读一句话：恰好一个意思才返回，否则抛 Fault。at 是它在 items 里的下标，lang 是先当哪种语言读。 */
  private read(toks: Tok[], end: '.' | '?', at: number, lang: Lang): Read {
    const day = toks.findIndex((t) => t.k === 'date' && !realDay(t.s));
    if (day >= 0) throw new Fault('no-such-day', { word: toks[day].raw }, day);
    const order: Lang[] = lang === 'zh' ? ['zh', 'en'] : ['en', 'zh'];
    let first: Fault | undefined;
    // 问题没读懂，后面的“2。”就没有可对的，不必再怪它一次
    const asked = this.items.at(-2);
    if (end === '.' && asked && !asked.ast && /[?？]$/.test(asked.text) && order.some((lang) => SURFACES[lang].parse(new Ctx(toks, this.lex), end, true).some((x) => x.t === 'answer'))) throw new Fault('answer-lost', { no: asked.no });
    if (end === '.') {
      for (const lang of order) {
        try {
          const d = SURFACES[lang].define(toks, this.lex);
          if (!d) continue;
          vet(d, lang, this.lex, toks);
          const ast = this.lex.define(d, lang, at);
          const sense = elaborate(ast, this.lex);
          return { lang, ast, sense, ...identify(sense, this.lex) };
        } catch (e) {
          if (!(e instanceof Fault)) throw e;
          first ??= e;
        }
      }
    }
    const { found, fault, ctx } = this.senses(toks, end, order);
    // 整句都成了“没写明是哪些”的那个词组，是把“是会员”也读了进去：毛病在前面，另外去找
    if (found.length === 1 && found[0].weak && !(found[0].weak.unsaid[0] === 0 && found[0].weak.unsaid[1] === toks.length)) throw this.bare(toks, found[0].weak);
    if (found.length === 1 && !found[0].weak) return found[0];
    if (found.length > 1) throw this.many(found, found[0].lang);
    // 如果……，则该顾客是黄金顾客：是一条规则，不是要给前面那一串起名字
    if (fault && (['if', 'unless', '除'].includes(toks[0].s) || (toks[0].s === '如' && toks[1]?.s === '果'))) throw fault;
    throw first ?? fault ?? diagnose(ctx, this.lex, this.src, order[0], end);
  }

  /** 说得通的只有“没有员工批准的订单”当主语这一种，那就还是老问题：没写明是哪些。 */
  private bare(toks: Tok[], { noun, unsaid: [a, b] }: Weak): Fault {
    const n = pieces(this.lex.noun(this.lex.kinds.get(noun.kind)!, 'zh').sg).length;
    const text = (i: number, j: number) => this.src.slice(toks[i].a, toks[j - 1].b);
    return new Fault('bare-noun', { word: text(a, b), noun, own: b - n > a ? text(a, b - n) : undefined }, a);
  }

  /** 不止一种读法。处处都说不清时只列几种：读法是成倍增加的，全列出来反而没法看。 */
  private many(found: Found[], lang: Lang): Fault {
    const most = 4;
    // 分歧只有一处，才说得出是什么分歧
    const hung = new Set(found.map((f) => f.hung));
    const codes = new Set(hung.size === 1 ? found.map((f) => f.code) : hung.size === found.length ? ['hangs'] : [undefined, '']);
    // 只写得成逻辑记号的，放到最后，有别的可列就不列它
    const said: ReturnType<Program['reading']>[] = [];
    const raw: typeof said = [];
    for (const f of found) {
      if (said.length === most) break;
      const r = this.reading(f, lang);
      (/[∀∃¬□]/.test(r.text) ? raw : said).push(r);
    }
    return new Fault('many-senses', { n: found.length, more: found.length > most, ...(codes.size === 1 && { split: [...codes][0] }), readings: [...said, ...raw].slice(0, most) });
  }

  /** 所有读得通的意思，意思相同的只留一个。 */
  private senses(toks: Tok[], end: '.' | '?', order: Lang[], yours = false): { found: Found[]; fault?: Fault; ctx: Ctx } {
    const found = new Map<string, Found>();
    let fault: Fault | undefined;
    let main: Ctx | undefined;
    // 词和词对不上的，多半是断句断错了；别的断法说得出更要紧的毛病，就报那一个
    let doubt: Fault | undefined;
    const blame = (e: Fault) => {
      if (!fault || (MISFIT.has(fault.code) && !MISFIT.has(e.code)) || (DOUBT.has(e.code) && !DOUBT.has(fault.code))) fault = e;
      if (DOUBT.has(e.code)) doubt ??= e;
    };
    const afterAsk = this.items.at(-2)?.ast?.t === 'ask';
    for (const lang of order) {
      const ctx = new Ctx(toks, this.lex);
      ctx.yours = yours;
      main ??= ctx;
      for (const tree of SURFACES[lang].parse(ctx, end, afterAsk)) {
        const taken = this.taken(tree, toks);
        if (taken) {
          blame(taken);
          continue;
        }
        const weak = unsaid(tree, this.lex);
        const loose = tree.t === 'rule' || tree.t === 'ask' ? [...adrift(tree, (id) => this.lex.solid(id))].find(([c]) => c.led) : undefined;
        let all: Reading[] = [];
        try {
          all = readings(tree, this.lex);
        } catch (e) {
          if (!(e instanceof Fault)) throw e;
          blame(e);
        }
        for (const reading of all) {
          let ast: Ast | null = reading.ast;
          // 提一样到句首就再试一次；两样都在“或”里引出来的，就提两次
          for (let i = 0; ast && i < 4; i++) {
            try {
              const sense = elaborate(ast, this.lex);
              if (loose) throw new Fault('has-whose', { c: loose[0], who: loose[1], must: tree.t === 'rule' && tree.then.some((x) => x.mode === 'must' && x.c === loose[0]) });
              const { key, id } = identify(sense, this.lex);
              if (!found.has(key) || (found.get(key)!.weak && !weak)) found.set(key, { lang, ast, sense, key, id, code: reading.code, hung: reading.hung, ...(weak && { weak }) });
              break;
            } catch (e) {
              if (!(e instanceof Fault)) throw e;
              // 提到句首以后就指得到了，那么要紧的是新的这一处
              if (i && fault?.code === 'out-of-reach' && e.code !== 'out-of-reach') fault = undefined;
              // “甲或乙且丙，则该订单……”：换一种先后就指不到该订单了。那也是一种读法，不能因此当它没有
              const mixed = reading.code === 'and-or' && e.code === 'out-of-reach' && ast.t === 'rule' && !shared(ast, e.args.noun as Noun | undefined, e.args.letter as string | undefined);
              blame(mixed ? new Fault('and-or-mix') : e);
              ast = e.code === 'out-of-reach' && ast.t === 'rule' ? shared(ast, e.args.noun as Noun | undefined, e.args.letter as string | undefined) : null;
            }
          }
        }
      }
    }
    // 这种读法说得通，只是里面还有一处说不清：不能当它读不通，拿剩下的那一种交差
    if (found.size === 1 && doubt) return { found: [], fault: doubt, ctx: main! };
    return { found: [...found.values()], fault, ctx: main! };
  }

  /** “甲”已经是一位顾客的名字，“如果顾客甲……”里又拿它当字母：说的是那一位，还是随便哪一位？ */
  private taken(tree: Ast, toks: Tok[]): Fault | undefined {
    const at = toks.findIndex((t, i) => {
      const han = '甲乙丙丁戊己庚辛壬癸'.indexOf(t.raw);
      const letter = han >= 0 ? 'ABCDEFGHIJ'[han] : /^[A-Z]$/.test(t.raw) ? t.raw : undefined;
      if (!letter || !this.lex.nameWords(toks, i).some((h) => h.i === i + 1)) return false;
      const introduces = (x: unknown): boolean => !!x && typeof x === 'object' && (((x as { letter?: string }).letter === letter && (x as { t?: string }).t !== 'ref') || Object.values(x).some(introduces));
      return introduces(tree);
    });
    return at >= 0 ? new Fault('letter-taken', { word: toks[at].raw }, at) : undefined;
  }

  /** “=”：前一句的另一种语言。定义把词形补上；其余的句子必须意思相同。 */
  private link(toks: Tok[], end: '.' | '?' | '', a: number, b: number): void {
    const item = this.items.at(-1);
    const lang: Lang = hasHan(toks) ? 'zh' : 'en';
    const spot: Item = { no: item?.no ?? '', lang, a, b, text: this.src.slice(a, b) };
    const at = this.items.length - 1;
    try {
      if (!item) throw new Fault('link-alone');
      if (!end) throw new Fault('unfinished');
      item.link = { lang, a, b, text: spot.text };
      if (!item.ast) return;
      if (item.ast.t === 'def') {
        const d = SURFACES[lang].define(toks, this.lex, true);
        if (!d) throw new Fault('link-differs');
        vet(d, lang, this.lex, toks);
        this.lex.link(item.ast, d, lang);
      } else {
        const got = this.senses(toks, end, [lang]);
        if (!got.found.length) throw got.fault ?? diagnose(got.ctx, this.lex, this.src, lang, end);
        const same = got.found.find((f) => f.key === identify(item.sense!, this.lex).key);
        if (!same) throw new Fault('link-differs');
        if (got.found.length > 1) throw this.many(got.found, lang);
      }
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
      this.report(e, spot, toks);
      this.problems.at(-1)!.item = at;
    }
  }

  // ── 呈现 ──

  /** 用一种语言把一句话说出来，并且重新读一遍，确认意思没有变。 */
  say(item: Pick<Item, 'ast' | 'sense'>, lang: Lang): string {
    if (!item.ast || !item.sense) throw new Error('this sentence has no meaning yet');
    return this.voice(item.ast, item.sense, lang);
  }

  private voice(ast: Ast, sense: Sense, lang: Lang): string {
    if (ast.t === 'def' || ast.t === 'answer') return SURFACES[lang].say(ast, this.lex);
    const want = identify(sense, this.lex).key;
    const tried: string[] = [];
    const plain = (list: boolean, style: Style, lettered = false, order?: 'shared' | 'boxed', apart = false) => plainAst(sense, (a, b) => this.lex.overlap(a, b), list, style, lettered, order, apart);
    const made = JSON.stringify(ast).includes('"made":true');
    const some = sense.t === 'ask' || (sense.t === 'rule' && sense.concls.some(({ f }) => f.t === 'num' && f.op === '>=' && f.n === '1'));
    // 先照原来的句式说；说出来有歧义，或者这种语言没有这种句式，就换成最直白的说法；还不行就逐条列出
    const ways = [
      ...(made ? [] : [() => ast]),
      ...(made && some ? [() => soften(plain(false, 'there'))] : []),
      ...(sense.t === 'rule' && sense.concls.length > 1 ? [() => plain(false, 'in', false, 'shared')] : []),
      ...(['in', 'there', 'mix', 'such'] as const).flatMap((style) => [() => plain(false, style), () => plain(true, style)]),
      // 车库有汽车，“该汽车”说的也可能是车库的那辆：一律用字母叫
      ...(['in', 'such'] as const).flatMap((style) => [() => plain(false, style, true), () => plain(true, style, true)]),
      // 不得提交任何不是该订单的订单且不得提交 O1：“该订单”说不清时，用字母说
      ...(sense.t === 'rule' && sense.concls.length > 1 ? [() => plain(false, 'in', true, 'shared'), () => plain(true, 'in', true, 'shared')] : []),
      () => plain(false, 'such', false, 'boxed'),
      ...(sense.t === 'rule' ? (['in', 'there', 'mix', 'such'] as const).flatMap((style) => [() => plain(false, style, false, undefined, true), () => plain(true, style, false, undefined, true)]) : []),
      ...(made ? [() => ast] : []),
    ];
    for (const make of ways) {
      try {
        const text = SURFACES[lang].say(make(), this.lex);
        // 换一种说法，说出来常常还是同一句，不必再读
        if (tried.includes(text)) continue;
        if (this.means(text) === want) return text;
        tried.push(text);
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    throw new Fault('internal', { lang, tried });
  }

  /** 一句话的规范形；读不出唯一的意思就返回 null。yours：“你做的事”也当成一种情形来读。 */
  means(text: string, yours = false): string | null {
    const b = blocks(text).filter((x) => x.t === 'sentence');
    if (b.length !== 1 || !b[0].end) return null;
    const { found } = this.senses(b[0].toks, b[0].end, hasHan(b[0].toks) ? ['zh', 'en'] : ['en', 'zh'], yours);
    return found.length === 1 && !found[0].weak ? found[0].key : null;
  }

  private reading(f: Read, lang: Lang) {
    const [en, zh] = [this.plainly(f, 'en'), this.plainly(f, 'zh')];
    let open: Fault | undefined;
    try {
      if (f.sense.t === 'rule') toRules(f.sense);
    } catch (e) {
      if (e instanceof Fault) open = e;
    }
    if (en.told || zh.told) open = new Fault('only-said', { logic: [en, zh].some((x) => x.told === 'logic') });
    return { id: f.id, text: (lang === 'en' ? en : zh).text, en: en.text, zh: zh.text, ...(open && { open: explain(open, this.lex, this.ui ?? lang).text }) };
  }

  /** told：这种说法只说给人看，照抄回去是不收的。 */
  private plainly(f: Read, lang: Lang): { text: string; told?: 'must' | 'logic' } {
    try {
      return { text: this.voice(f.ast, f.sense, lang) };
    } catch (e) {
      if (!(e instanceof Fault)) throw e;
      const must = this.asMust(f.sense, lang);
      return must ? { text: must, told: 'must' } : { text: bones(f.sense, this.lex), told: 'logic' };
    }
  }

  /** 吩咐里没说是哪一个的（至少留 2 个订单不退、感谢某会员或某学生），照要求的样子说给人看：必须有至少 2 个你没有退款的订单。 */
  private asMust(sense: Sense, lang: Lang): string | undefined {
    if (sense.t !== 'rule' || !sense.concls.some((c) => c.mode === 'do')) return undefined;
    const said: Sense = { ...sense, concls: sense.concls.map((c) => ({ ...c, mode: 'must' })) };
    const want = [said, sense].map((x) => identify(x, this.lex).key);
    for (const lettered of [false, true]) for (const style of ['in', 'there', 'mix', 'such'] as const) for (const list of [false, true]) {
      try {
        const text = SURFACES[lang].say(plainAst(said, (a, b) => this.lex.overlap(a, b), list, style, lettered), this.lex);
        // 不能照抄，也得只有一种读法
        if (want.includes(this.means(text, true) ?? '')) return text;
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    return undefined;
  }
}

/** “有至少 1 个……的订单”说成“有一个……的订单”。 */
function soften<T extends Ast>(ast: T): T {
  return JSON.parse(JSON.stringify(ast), (_, x) => {
    if (x?.t !== 'there' || x.np?.t !== 'count' || x.np.op !== '>=' || x.np.n !== '1') return x;
    const { op: _op, n: _n, ...np } = x.np;
    return { ...x, np: { ...np, t: 'new' } };
  }) as T;
}

export const compile = (src: string, opts?: Options) => new Program(src, opts);

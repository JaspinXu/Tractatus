/**
 * 一篇文字 → 一份程序。
 *
 * 逐句往下读：每句话只能用它前面已经定义的词，所以后面加的定义不会改变前面句子的意思。
 * 每句话都用两种语言的文法各读一遍，把所有读得通的意思收集起来，恰好一个才收下（3.25）。
 */
import { plainAst, type Style } from './canon.ts';
import { elaborate } from './elaborate.ts';
import { en, inflections, Unsayable } from './en.ts';
import { Fault } from './fault.ts';
import { Ctx, keywords, match } from './grammar.ts';
import { identify } from './identity.ts';
import { bones } from './bones.ts';
import { Lexicon } from './lexicon.ts';
import { explain } from './messages.ts';
import { readings, shared, type Reading } from './readings.ts';
import { blocks, lex as lexWords, lineCol, pieces, type Tok } from './text.ts';
import { TRAPS } from './traps.ts';
import type { Ast, Id, Lang, Noun, Rule, Sense } from './types.ts';
import { zh } from './zh.ts';
import { toRules } from '../logic/rules.ts';

export const SURFACES = { en, zh };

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

const hasHan = (toks: Tok[]) => toks.some((t) => t.k === 'han');
/** 英文按词、中文按短语，记住文法自己用的词。 */
const EN_WORDS = new Set(keywords().filter((s) => !/\p{Script=Han}/u.test(s)).flatMap(pieces));
const ZH_WORDS = keywords().filter((s) => /\p{Script=Han}/u.test(s));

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
      const item: Item = { no: section ? `${section}.${n}` : `${n}`, lang: hasHan(b.toks) ? 'zh' : 'en', a: b.a, b: b.b, text: src.slice(b.a, b.b) };
      this.items.push(item);
      this.guard(item, b.toks, () => {
        if (!b.end) throw new Fault('unfinished');
        const got = this.read(b.toks, b.end, this.items.length - 1);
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

  /** 读一句话：恰好一个意思才返回，否则抛 Fault。at 是它在 items 里的下标。 */
  read(toks: Tok[], end: '.' | '?', at: number): Read {
    const order: Lang[] = hasHan(toks) ? ['zh', 'en'] : ['en', 'zh'];
    let first: Fault | undefined;
    if (end === '.') {
      for (const lang of order) {
        try {
          const d = SURFACES[lang].define(toks, this.lex);
          if (!d) continue;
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
    if (found.length === 1) return found[0];
    if (found.length > 1) throw this.many(found, found[0].lang);
    throw first ?? fault ?? this.unreadable(ctx, order[0]);
  }

  /** 不止一种读法。处处都说不清时只列几种：读法是成倍增加的，全列出来反而没法看。 */
  private many(found: (Read & { code?: string })[], lang: Lang): Fault {
    const most = 4;
    const codes = new Set(found.map((f) => f.code));
    return new Fault('many-senses', { n: found.length, more: found.length > most, ...(codes.size === 1 && { split: found[0].code }), readings: found.slice(0, most).map((f) => this.reading(f, lang)) });
  }

  /** 所有读得通的意思，意思相同的只留一个。 */
  private senses(toks: Tok[], end: '.' | '?', order: Lang[]): { found: (Read & { code?: string })[]; fault?: Fault; ctx: Ctx } {
    const found = new Map<string, Read & { code?: string }>();
    let fault: Fault | undefined;
    let main: Ctx | undefined;
    const afterAsk = this.items.at(-2)?.ast?.t === 'ask';
    for (const lang of order) {
      const ctx = new Ctx(toks, this.lex);
      main ??= ctx;
      for (const tree of SURFACES[lang].parse(ctx, end, afterAsk)) {
        let all: Reading[] = [];
        try {
          all = readings(tree);
        } catch (e) {
          if (!(e instanceof Fault)) throw e;
          fault ??= e;
        }
        for (const reading of all) {
          let ast: Ast | null = reading.ast;
          // 提一样到句首就再试一次；两样都在“或”里引出来的，就提两次
          for (let i = 0; ast && i < 4; i++) {
            try {
              const sense = elaborate(ast, this.lex);
              const { key, id } = identify(sense, this.lex);
              if (!found.has(key)) found.set(key, { lang, ast, sense, key, id, code: reading.code });
              break;
            } catch (e) {
              if (!(e instanceof Fault)) throw e;
              fault ??= e;
              ast = e.code === 'out-of-reach' && ast.t === 'rule' ? shared(ast, e.args.noun as Noun | undefined, e.args.letter as string | undefined) : null;
            }
          }
        }
      }
    }
    return { found: [...found.values()], fault, ctx: main! };
  }

  /** 接不下去的时候，找出是哪个词的缘故：易歧义的词、没定义的词，或者就是句式不对。 */
  private unreadable(c: Ctx, lang: Lang): Fault {
    const { toks } = c;
    const text = (a: number, b: number) => this.src.slice(toks[a].a, toks[b - 1].b);
    const starts = (i: number, w: string) => {
      const seq = pieces(w);
      return seq.length > 0 && seq.every((x, k) => toks[i + k]?.s === x && toks[i + k].k !== 'text') ? seq.length : 0;
    };
    for (let i = 0; i < toks.length - 2; i++) {
      const mark = toks[i + 1].raw;
      if (toks[i].k !== 'num' || (mark !== '/' && mark !== ',')) continue;
      let j = i;
      while (toks[j + 1]?.raw === mark && toks[j + 1].a === toks[j].b && toks[j + 2]?.k === 'num' && toks[j + 2].a === toks[j + 1].b) j += 2;
      if (j > i) return new Fault(mark === '/' ? 'odd-date' : 'odd-number', { word: text(i, j + 1) }, i);
    }
    const trapAt = (i: number) => {
      let best: { n: number; word: string; trap: unknown } | undefined;
      for (const trap of TRAPS[lang]) for (const w of trap.words) {
        const n = starts(i, w);
        if (n > (best?.n ?? 0)) best = { n, word: w, trap };
      }
      return best;
    };
    const sign = (i: number) => SIGNS.some((w) => starts(i, w) > 0);
    const known = (i: number): number => {
      const hits = [
        ...this.lex.nouns(lang, 'sg', toks, i), ...this.lex.nouns(lang, 'pl', toks, i), ...this.lex.attrNouns(lang, 'sg', toks, i), ...this.lex.attrNouns(lang, 'pl', toks, i),
        ...this.lex.nameWords(toks, i), ...this.lex.constWords(lang, toks, i), ...this.lex.unitWords(lang, toks, i),
      ].map((h) => h.i - i);
      for (const p of this.lex.preds.values()) for (const x of this.lex.verb(p, lang).parts) if ('lit' in x) hits.push(starts(i, x.lit), starts(i, x.lit.replace(/^是(.+)的$/, '$1')));
      return Math.max(0, ...hits);
    };
    const far = Math.max(0, Math.min(c.far, toks.length - 1));
    if (sign(far) && toks.slice(0, far).some((t, i) => sign(i) || t.s === '%' || (lang === 'zh' && t.s === '倍'))) return new Fault('mixed-sum', {}, far);
    if (lang === 'en') {
      // 5 SGD for every week：满一周才算，还是按比例？
      const each = toks.findIndex((t, i) => t.k === 'num' && this.lex.unitWords('en', toks, i + 1).some((h) => toks[h.i]?.s === 'for' && ['every', 'each'].includes(toks[h.i + 1]?.s)));
      if (each >= 0) {
        const to = this.lex.unitWords('en', toks, each + 1)[0].i + 2;
        const unit = this.lex.unitWords('en', toks, to)[0];
        return new Fault('for-every', { word: text(each, unit?.i ?? to) }, each);
      }
      const verbs = new Set([...this.lex.preds.values()].flatMap((p) => inflections(this.lex.verb(p, 'en'))));
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.k !== 'word' && t.k !== 'punct') continue;
        const isKnown = t.k === 'punct' || EN_WORDS.has(t.s) || verbs.has(t.s) || this.lex.knows('en', t.s) || (/^[A-Z]$/.test(t.raw) && t.raw !== 'I');
        const trap = trapAt(i);
        if (trap && (!isKnown || (i >= far - 1 && i <= far + 1 && !known(i)))) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
        if (!isKnown) {
          const pred = this.passive(t.s);
          return pred ? new Fault('passive', { word: t.raw, pred }, i) : new Fault('undefined', { word: t.raw, near: this.near(t.raw) }, i);
        }
      }
      const again = toks.findIndex((t, i) => t.s === 'the' && !this.lex.nouns('en', 'sg', toks, i + 1).length && this.lex.nouns('en', 'sg', toks, i + 2).length > 0 && i + 1 <= far && i + 3 > far);
      if (again >= 0) {
        const h = this.lex.nouns('en', 'sg', toks, again + 2)[0];
        return new Fault('the-which', { word: text(again, h.i), noun: h.v }, again);
      }
      const bare = this.missing(c, 'en');
      if (bare) return bare;
    } else {
      // 汉字之间没有空格：从接不下去的地方往后，直到下一个认识的词为止，就是那个没定义的词
      const phrase = (i: number) => Math.max(0, ...ZH_WORDS.map((w) => starts(i, w)));
      for (let i = 0; i < toks.length; ) {
        const n = Math.max(known(i), phrase(i));
        const trap = i >= far - 2 ? trapAt(i) : undefined;
        if (trap && trap.n >= n && (!n || i >= far - 1)) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
        i += n || 1;
      }
      const bare = this.missing(c, 'zh');
      if (bare) return bare;
      // “订单延误或者损坏”：定义的是“是损坏的”
      for (const p of this.lex.preds.values()) {
        const first = this.lex.verb(p, 'zh').parts[0];
        const inner = 'lit' in first ? /^是(.+)的$/.exec(first.lit)?.[1] : undefined;
        if (!inner) continue;
        const at = toks.findIndex((_, i) => i >= far - pieces(inner).length && i <= far && starts(i, inner) > 0 && toks[i - 1]?.s !== '是' && toks[i + starts(i, inner)]?.s !== '的');
        if (at >= 0) return new Fault('say-is', { word: inner, full: (first as { lit: string }).lit }, at);
      }
      let j = far;
      while (j < toks.length && (toks[j].k === 'han' || toks[j].k === 'word') && !known(j) && (j === far || !phrase(j))) j++;
      if (j > far && !phrase(far)) return new Fault('undefined', { word: text(far, j), near: this.near(text(far, j)) }, far);
    }

    const want = [...c.want].filter(Boolean).slice(0, 8);
    return new Fault('cannot-read', { rest: c.far >= toks.length ? '' : text(far, Math.min(toks.length, far + (lang === 'zh' ? 6 : 3))), want }, far);
  }

  /** placed、sent、approved：是哪个动词的被动说法？ */
  private passive(word: string): Id | undefined {
    const odd: Record<string, string> = { sent: 'send', paid: 'pay', made: 'make', given: 'give', bought: 'buy', sold: 'sell', taken: 'take', written: 'write', shown: 'show', kept: 'keep', held: 'hold', lent: 'lend', built: 'build', brought: 'bring' };
    const is = (v: string) => word === `${v}ed` || word === `${v}d` || word === `${v}${v.at(-1)}ed` || word === v.replace(/y$/, 'ied') || odd[word] === v;
    return [...this.lex.preds.values()].find((p) => {
      const first = this.lex.verb(p, 'en').parts[0];
      return p.places.length > 1 && 'lit' in first && !/^be\b/.test(first.lit) && is(first.lit.split(' ')[0]);
    })?.id;
  }

  /**
   * 名词前面少了“某、该、每个”，属性前面少了“谁的”，是初学的人最常犯的错。
   * 补上试试：补了就能整句读通，毛病就出在这里。
   */
  private missing(c: Ctx, lang: Lang): Fault | undefined {
    const L = this.lex;
    const end = this.src[c.toks.at(-1)!.b] === '?' || this.src[c.toks.at(-1)!.b] === '？' ? '?' : '.';
    const reach = (ts: Tok[]) => {
      const x = new Ctx(ts, L);
      return SURFACES[lang].parse(x, end, false).length ? Infinity : x.far;
    };
    const spell = (s: string, at: Tok): Tok[] => lexWords(s).map((t) => ({ ...t, a: at.a, b: at.a }));
    let toks = c.toks;
    let far = c.far;
    let first: Fault | undefined;
    for (let round = 0; round < 4; round++) {
      let best: { far: number; toks: Tok[]; fault: Fault; i: number } | undefined;
      for (let i = Math.max(0, far - 9); i <= Math.min(far, toks.length - 1); i++) {
        const at = toks[i].b === toks[i].a ? undefined : toks[i];
        if (!at) continue;
        // 前面已经写明的不用再补
        if (lang === 'zh' && (toks[i].s === '个' || DETERMINERS.some((w) => match(toks, i, pieces(w)) >= 0))) continue;
        const own = L.attrNouns(lang, 'sg', toks, i)[0];
        const tries: [string, () => Fault][] = [];
        const upTo = (j: number) => this.src.slice(at.a, toks[j - 1].b);
        if (own) {
          const attr = own.v;
          const of = L.attrs.get(attr)!.of;
          tries.push([lang === 'en' ? `the ${L.noun(L.kinds.get(of)!, 'en').sg}'s` : `该${L.noun(L.kinds.get(of)!, 'zh').sg}的`, () => new Fault('bare-attr', { word: upTo(own.i), attr, of })]);
        }
        // 名词可能带着定语：“批准损坏的订单”，补在定语前面
        const n = lang === 'en' ? [...L.nouns('en', 'sg', toks, i).map((h) => ({ ...h, pl: false })), ...L.nouns('en', 'pl', toks, i).map((h) => ({ ...h, pl: true }))][0] : toks.findIndex((_, k) => k >= i && k < i + 12 && L.nouns('zh', 'sg', toks, k).length > 0);
        if (typeof n === 'number') {
          if (n >= 0) {
            const h = L.nouns('zh', 'sg', toks, n)[0];
            for (const d of ['某', '任何']) tries.push([d, () => new Fault('bare-noun', { word: upTo(h.i), noun: h.v })]);
          }
        } else if (n) for (const d of n.pl ? ['no', 'at least 2'] : ['a', 'the']) tries.push([d, () => new Fault('bare-noun', { word: upTo(n.i), noun: n.v })]);
        for (const [d, fault] of tries) {
          const add = spell(d, at);
          const next = [...toks.slice(0, i), ...add, ...toks.slice(i)];
          const got = reach(next) - add.length;
          if (got > (best?.far ?? far)) best = { far: got, toks: next, fault: fault(), i };
        }
      }
      if (!best) return undefined;
      if (!first) {
        const at = toks[best.i].a;
        first = new Fault(best.fault.code, best.fault.args, c.toks.findIndex((t) => t.a === at));
      }
      if (best.far === Infinity) return first;
      [toks, far] = [best.toks, best.far + (best.toks.length - toks.length)];
    }
    return undefined;
  }

  /**
   * 写到这里，接下来能写什么。文法走到句尾时本来想要的东西，就是答案；
   * 最后一个词没写完时，把它当作开头去找。返回的是整个词组（“is damaged”），由 complete 接上去。
   */
  suggest(text: string, lang: Lang): string[] {
    const toks = lexWords(text);
    const L = this.lex;
    const fill: Record<string, () => string[]> = {
      noun: () => [...L.kinds.values()].filter((k) => !k.value && k.at >= 0).map((k) => L.noun(k, lang).sg),
      attribute: () => [...L.attrs.values()].map((a) => L.noun(a, lang).sg),
      name: () => [...L.names.values()].filter((n) => !L.kinds.get(n.kind)?.values).map((n) => L.word(n, lang)),
      unit: () => [...L.units.values()].filter((u) => u.at >= 0 || u.id === 'u:day').map((u) => (lang === 'en' ? L.noun(u, lang).pl! : L.noun(u, lang).sg)),
    };
    const kinds: Record<string, string> = { 名词: 'noun', 属性: 'attribute', 名字: 'name', 单位: 'unit' };
    const common = SURFACES[lang].common;
    const after = (n: number): string[] => {
      const c = new Ctx(toks.slice(0, n), L);
      for (const end of ['.', '?'] as const) SURFACES[lang].parse(c, end, false);
      const words = new Set<string>();
      const glue = new Set<string>();
      if (c.far >= n) {
        for (const w of c.want) {
          const kind = /^‹(.+)›$/.exec(w)?.[1];
          if (kind) (fill[kinds[kind] ?? kind]?.() ?? []).forEach((x) => words.add(x));
          else if (common.includes(w)) glue.add(w);
          else if (w && !keywordSet.has(w) && !/[…“”]/.test(w) && this.apt(w, toks.slice(0, n), lang)) words.add(w);
        }
      }
      // 定义句不归文法管，单独提示
      const all = toks.slice(0, n);
      const noun = (from: number) => all.length > from && L.nouns(lang, 'sg', all, from).some((h) => h.i === all.length && !h.v.prop);
      if (lang === 'en' && (all[0]?.s === 'a' || all[0]?.s === 'an') && noun(1)) ['can', 'can be', 'has a'].forEach((x) => words.add(x));
      if (lang === 'zh' && noun(0)) ['可以', '可以是', '有'].forEach((x) => words.add(x));
      const keys = [...glue].sort((x, y) => common.indexOf(x) - common.indexOf(y));
      return n ? [...words, ...keys] : [...keys, ...fill.name(), ...(lang === 'en' ? ['a'] : fill.noun())];
    };
    // 英文里末尾有空格，说明最后一个词写完了：“the ”后面是名词，不是 there
    const open = lang === 'en' && (!toks.length || /\s$/.test(text));
    const next = open || lang === 'zh' ? after(toks.length) : [];
    for (let k = Math.min(lang === 'zh' ? 6 : 3, toks.length); k > 0; k--) {
      const part = toks.slice(-k).map((t) => t.s).join(lang === 'en' ? ' ' : '') + (open ? ' ' : '');
      const hits = after(toks.length - k).filter((w) => w.toLowerCase().startsWith(part) && w.toLowerCase() !== part);
      if (hits.length) return unique(open ? [...next, ...hits] : hits, lang === 'en' && k === toks.length && !open);
    }
    return unique(next, lang === 'en' && !toks.length);
  }

  /** 这个谓语接在这里说得通吗：看离得最近的名词是不是它的主语该有的那一种。 */
  private apt(word: string, before: Tok[], lang: Lang): boolean {
    const L = this.lex;
    const mine = [...L.preds.values()].filter((p) => {
      const first = L.verb(p, lang).parts[0];
      return 'lit' in first && (lang === 'en' ? inflections(L.verb(p, 'en')).includes(pieces(word)[0]) && pieces(first.lit).slice(1).every((x) => pieces(word).includes(x)) : first.lit === word || first.lit === `是${word}`);
    });
    if (!mine.length) return true;
    let last: string | undefined;
    for (let i = 0; i < before.length; i++) {
      if (before[i].s === 'you' || before[i].s === '你' || before[i].s === 'then' || before[i].s === '则' || before[i].s === 'not') last = 'k:#you';
      const hit = [...L.nouns(lang, 'sg', before, i), ...L.nouns(lang, 'pl', before, i)][0]?.v.kind ?? L.nameWords(before, i).map((h) => L.names.get(h.v)!.kind)[0];
      if (hit) last = hit;
    }
    const you = 'k:#you';
    return mine.some((p) => {
      const s = p.places[0];
      if (s.k !== 'obj') return true;
      return s.kind === you ? !last || last === you : !!last && last !== you && L.overlap(s.kind, last);
    });
  }

  /** 拼写最接近的已知词。 */
  private near(word: string): string | undefined {
    const L = this.lex;
    const all = [
      ...[...L.kinds.values(), ...L.attrs.values(), ...L.units.values()].flatMap((e) => Object.values(e.forms).flatMap((f) => [f.sg, f.pl ?? ''])),
      ...[...L.names.values(), ...L.consts.values()].flatMap((e) => Object.values(e.forms)),
      ...[...L.preds.values()].flatMap((p) => Object.values(p.forms).flatMap((f) => f.parts.flatMap((x) => ('lit' in x ? [x.lit.replace(/^be (an? )?|^是|的$/g, '')] : [])))),
    ].filter(Boolean);
    const w = word.toLowerCase();
    let best: string | undefined;
    let least = Math.max(1, Math.floor(w.length / 3)) + 1;
    for (const x of new Set(all)) {
      const d = distance(w, x.toLowerCase());
      // 两三个字的中文词差一个字就是另一个词了
      if (d < least && d * 3 <= Math.max(w.length, x.length)) [best, least] = [x, d];
    }
    return best;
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
        const d = SURFACES[lang].define(toks, this.lex);
        if (!d) throw new Fault('link-differs');
        this.lex.link(item.ast, d, lang);
      } else {
        const got = this.senses(toks, end, [lang]);
        if (!got.found.length) throw got.fault ?? this.unreadable(got.ctx, lang);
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
    const plain = (list: boolean, style: Style) => plainAst(sense, (a, b) => this.lex.overlap(a, b), list, style);
    const made = JSON.stringify(ast).includes('"made":true');
    const some = sense.t === 'ask' || (sense.t === 'rule' && sense.concls.some(({ f }) => f.t === 'num' && f.op === '>=' && f.n === '1'));
    // 先照原来的句式说；说出来有歧义，或者这种语言没有这种句式，就换成最直白的说法；还不行就逐条列出
    const ways = [
      ...(made ? [] : [() => ast]),
      ...(made && some ? [() => soften(plain(false, 'there'))] : []),
      ...(['in', 'there', 'such'] as const).flatMap((style) => [() => plain(false, style), () => plain(true, style)]),
      ...(made ? [() => ast] : []),
    ];
    for (const make of ways) {
      try {
        const text = SURFACES[lang].say(make(), this.lex);
        if (this.means(text) === want) return text;
        tried.push(text);
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    throw new Fault('internal', { lang, tried });
  }

  /** 一句话的规范形；读不出唯一的意思就返回 null。 */
  means(text: string): string | null {
    const b = blocks(text).filter((x) => x.t === 'sentence');
    if (b.length !== 1 || !b[0].end) return null;
    const { found } = this.senses(b[0].toks, b[0].end, hasHan(b[0].toks) ? ['zh', 'en'] : ['en', 'zh']);
    return found.length === 1 ? found[0].key : null;
  }

  private reading(f: Read, lang: Lang) {
    const [en, zh] = [this.plainly(f, 'en'), this.plainly(f, 'zh')];
    let open: string | undefined;
    try {
      if (f.sense.t === 'rule') toRules(f.sense);
    } catch (e) {
      if (e instanceof Fault) open = explain(e, this.lex, this.ui ?? lang).text;
    }
    return { id: f.id, text: lang === 'en' ? en : zh, en, zh, ...(open && { open }) };
  }

  private plainly(f: Read, lang: Lang): string {
    try {
      return this.voice(f.ast, f.sense, lang);
    } catch {
      return bones(f.sense, this.lex);
    }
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

const SIGNS = ['+', '-', '*', '/', 'plus', 'minus', 'times', 'divided by', '加', '减', '乘以', '除以'];
const DETERMINERS = ['某', '该', '每', '任何', '没有', '不是每个', '哪些', '哪个', '多少', '一个', '至少', '至多', '恰好', '超过', '少于', '对于'];
const keywordSet = new Set(keywords());
const unique = (xs: string[], cap: boolean) => [...new Set(cap ? xs.map((x) => x[0].toUpperCase() + x.slice(1)) : xs)];

/** 把提示的词组接到已经写下的文字后面，重叠的部分不重复。 */
export function complete(text: string, phrase: string, lang: Lang): string {
  const low = text.toLowerCase().trimEnd();
  for (let k = Math.min(phrase.length, low.length); k > 0; k--) {
    const tail = low.slice(-k);
    if (phrase.toLowerCase().startsWith(tail) && (lang === 'zh' || low.length === k || /[^a-z0-9]/.test(low.at(-k - 1)!))) return text.trimEnd().slice(0, -k) + phrase;
  }
  const space = lang === 'en' && !/^[,'%]/.test(phrase) && low && !/[(]$/.test(low);
  return `${text.trimEnd()}${space ? ' ' : ''}${phrase}`;
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

export const compile = (src: string, opts?: Options) => new Program(src, opts);

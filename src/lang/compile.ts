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
import { Ctx, keywords } from './grammar.ts';
import { identify } from './identity.ts';
import { bones } from './bones.ts';
import { Lexicon } from './lexicon.ts';
import { explain } from './messages.ts';
import { readings } from './readings.ts';
import { blocks, lineCol, pieces, type Tok } from './text.ts';
import { TRAPS } from './traps.ts';
import type { Ast, Lang, Rule, Sense } from './types.ts';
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
  level: 'error' | 'warning';
  text: string;
  /** 《逻辑哲学论》里对应的命题。 */
  ref: string;
  a: number;
  b: number;
  line: number;
  col: number;
  /** 第几个句子（items 的下标）。 */
  item: number;
  /** 几种读法，写成没有歧义的句子。 */
  readings?: { id: string; text: string }[];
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

  get ok(): boolean { return !this.problems.some((p) => p.level === 'error'); }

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
    const { text, ref } = explain(new Fault(e.code, args), this.lex, lang);
    const t = e.tok === undefined ? undefined : toks[Math.min(e.tok, toks.length - 1)];
    const a = t ? t.a : item.a;
    const b = t ? t.b : item.b;
    this.problems.push({
      code: e.code, level: 'error', text, ref, a, b, ...lineCol(this.src, a), item: this.items.indexOf(item),
      ...(args.readings ? { readings: args.readings as Problem['readings'] } : {}),
    });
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
    if (found.length > 1) {
      const { lang } = found[0];
      throw new Fault('many-senses', { n: found.length, trap: found.find((f) => f.code)?.code, readings: found.map((f) => ({ id: f.id, text: this.plainly(f, lang) })) });
    }
    throw first ?? fault ?? this.unreadable(ctx, order[0]);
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
        for (const { ast, code } of readings(tree)) {
          try {
            const sense = elaborate(ast, this.lex);
            const { key, id } = identify(sense, this.lex);
            if (!found.has(key)) found.set(key, { lang, ast, sense, key, id, code });
          } catch (e) {
            if (!(e instanceof Fault)) throw e;
            fault ??= e;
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
    const known = (i: number): number => {
      const hits = [
        ...this.lex.nouns(lang, 'sg', toks, i), ...this.lex.nouns(lang, 'pl', toks, i), ...this.lex.attrNouns(lang, 'sg', toks, i), ...this.lex.attrNouns(lang, 'pl', toks, i),
        ...this.lex.nameWords(toks, i), ...this.lex.constWords(lang, toks, i), ...this.lex.unitWords(lang, toks, i),
      ].map((h) => h.i - i);
      for (const p of this.lex.preds.values()) for (const x of this.lex.verb(p, lang).parts) if ('lit' in x) hits.push(starts(i, x.lit), starts(i, x.lit.replace(/^是(.+)的$/, '$1')));
      return Math.max(0, ...hits);
    };
    const far = Math.max(0, Math.min(c.far, toks.length - 1));
    if (lang === 'en') {
      const verbs = new Set([...this.lex.preds.values()].flatMap((p) => inflections(this.lex.verb(p, 'en'))));
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.k !== 'word' && t.k !== 'punct') continue;
        const isKnown = t.k === 'punct' || EN_WORDS.has(t.s) || verbs.has(t.s) || this.lex.knows('en', t.s) || (/^[A-Z]$/.test(t.raw) && t.raw !== 'I');
        const trap = trapAt(i);
        if (trap && (!isKnown || (i >= far - 1 && i <= far + 1 && !known(i)))) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
        if (!isKnown) return new Fault('undefined', { word: t.raw, near: this.near(t.raw) }, i);
      }
    } else {
      // 汉字之间没有空格：从接不下去的地方往后，直到下一个认识的词为止，就是那个没定义的词
      const phrase = (i: number) => Math.max(0, ...ZH_WORDS.map((w) => starts(i, w)));
      for (let i = 0; i < toks.length; ) {
        const n = Math.max(known(i), phrase(i));
        const trap = i >= far - 2 ? trapAt(i) : undefined;
        if (trap && trap.n >= n && (!n || i >= far - 1)) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
        i += n || 1;
      }
      let j = far;
      while (j < toks.length && (toks[j].k === 'han' || toks[j].k === 'word') && !known(j) && (j === far || !phrase(j))) j++;
      if (j > far) return new Fault('undefined', { word: text(far, j), near: this.near(text(far, j)) }, far);
    }
    if (['+', '-', '*', '/'].includes(toks[far].s) && toks.slice(0, far).some((t) => t.k === 'punct' && ['+', '-', '*', '/', '%'].includes(t.s))) return new Fault('mixed-sum', {}, far);
    const want = [...c.want].filter(Boolean).slice(0, 8);
    return new Fault('cannot-read', { rest: c.far >= toks.length ? '' : text(far, Math.min(toks.length, far + (lang === 'zh' ? 6 : 3))), want }, far);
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
        if (got.found.length > 1) throw new Fault('many-senses', { n: got.found.length, readings: got.found.map((f) => ({ id: f.id, text: this.plainly(f, lang) })) });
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
    // 先照原来的句式说；说出来有歧义，或者这种语言没有这种句式，就换成最直白的说法；还不行就逐条列出
    for (const make of [() => ast, () => plain(false, 'in'), () => plain(true, 'in'), () => plain(true, 'there'), () => plain(true, 'such')]) {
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

  private plainly(f: Read, lang: Lang): string {
    try {
      return this.voice(f.ast, f.sense, lang);
    } catch {
      return bones(f.sense, this.lex);
    }
  }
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

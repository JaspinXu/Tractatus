/**
 * 一句读不懂的话，和查毛病要用的几样工具：读到了哪里、哪些词认得、换几个词再读能不能读通。
 */
import { elaborate } from './elaborate.ts';
import { inflections } from './en.ts';
import { Fault } from './fault.ts';
import { Ctx, keywords } from './grammar.ts';
import type { Lexicon, Pred } from './lexicon.ts';
import { readings } from './readings.ts';
import { SURFACES } from './surfaces.ts';
import { lex as lexWords, pieces, type Tok } from './text.ts';
import { TRAPS, type Trap } from './traps.ts';
import type { Id, Lang } from './types.ts';

/** 英文按词、中文按短语，记住文法自己用的词。 */
export const EN_WORDS = new Set(keywords().filter((s) => !/\p{Script=Han}/u.test(s)).flatMap(pieces));
const ZH_WORDS = keywords().filter((s) => /\p{Script=Han}/u.test(s));

export class Look {
  readonly c: Ctx;
  readonly toks: Tok[];
  readonly L: Lexicon;
  readonly src: string;
  readonly lang: Lang;
  readonly end: string;
  /** 读到第几个记号接不下去的；读到了句尾，就算最后一个。 */
  readonly far: number;
  readonly atEnd: boolean;

  constructor(c: Ctx, L: Lexicon, src: string, lang: Lang, end: string) {
    this.c = c;
    this.toks = c.toks;
    this.L = L;
    this.src = src;
    this.lang = lang;
    this.end = end;
    this.far = Math.max(0, Math.min(c.far, c.toks.length - 1));
    this.atEnd = c.far >= c.toks.length;
  }

  get en(): boolean { return this.lang === 'en'; }
  /** 两种语言各写各的，取用得上的那一个。 */
  pick<T>(en: T, zh: T): T { return this.en ? en : zh; }
  /** 原文里的第 a 到第 b 个记号（不含 b）。 */
  text(a: number, b: number): string { return this.src.slice(this.toks[a].a, this.toks[Math.min(b, this.toks.length) - 1].b); }
  /** 从 i 起是不是这几个字；是就返回占了几个记号。 */
  starts(i: number, w: string): number {
    const seq = pieces(w);
    return seq.length > 0 && seq.every((x, k) => this.toks[i + k]?.s === x && this.toks[i + k].k !== 'text') ? seq.length : 0;
  }
  has(i: number, ...ws: string[]): boolean { return ws.some((w) => this.starts(i, w) > 0); }
  find(...ws: string[]): number { return this.toks.findIndex((_, i) => this.has(i, ...ws)); }
  /** 第 i 个记号离读不下去的地方近不近。 */
  near(i: number, before = 2, after = 1): boolean { return i >= this.far - before && i <= this.far + after; }

  // ── 词典里的词 ──

  nouns(i: number) { return [...this.L.nouns(this.lang, 'sg', this.toks, i), ...this.L.nouns(this.lang, 'pl', this.toks, i)]; }
  attrs(i: number) { return this.L.attrNouns(this.lang, 'sg', this.toks, i); }
  /** 正好在 i 之前结束的名词。 */
  nounBefore(i: number) { return this.toks.slice(0, i).flatMap((_, k) => this.nouns(k)).find((h) => h.i === i); }
  attrBefore(i: number) { return this.toks.slice(0, i).flatMap((_, k) => this.attrs(k)).find((h) => h.i === i); }
  /** 正好在 i 之前结束的是哪一种东西：名词，或者一个名字。 */
  kindBefore(i: number): Id | undefined {
    return this.nounBefore(i)?.v.kind ?? this.toks.slice(0, i).flatMap((_, k) => this.L.nameWords(this.toks, k)).filter((h) => h.i === i).map((h) => this.L.names.get(h.v)!.kind)[0];
  }
  kindAt(i: number): Id | undefined { return this.nouns(i)[0]?.v.kind ?? this.L.nameWords(this.toks, i).map((h) => this.L.names.get(h.v)!.kind)[0]; }
  verbs(): Pred[] { return [...this.L.preds.values()]; }
  /** 动词开头的那几个字。 */
  head(p: Pred): string | undefined { const [x] = this.L.verb(p, this.lang).parts; return x && 'lit' in x ? x.lit : undefined; }

  /** 从 i 起认得的词有多长。 */
  known(i: number): number {
    const { L, lang, toks } = this;
    const hits = [...this.nouns(i), ...this.attrs(i), ...L.attrNouns(lang, 'pl', toks, i), ...L.nameWords(toks, i), ...L.constWords(lang, toks, i), ...L.unitWords(lang, toks, i)].map((h) => h.i - i);
    for (const p of this.verbs()) for (const x of L.verb(p, lang).parts) if ('lit' in x) hits.push(this.starts(i, x.lit), this.starts(i, x.lit.replace(/^是(.+)的$/, '$1')));
    return Math.max(0, ...hits);
  }
  /** 中文：从 i 起是文法自己用的词。 */
  phrase(i: number): number { return Math.max(0, ...ZH_WORDS.map((w) => this.starts(i, w))); }
  trap(i: number): { n: number; trap: Trap } | undefined {
    let best: { n: number; trap: Trap } | undefined;
    for (const trap of TRAPS[this.lang]) for (const w of trap.words) {
      const n = this.starts(i, w);
      if (n > (best?.n ?? 0)) best = { n, trap };
    }
    return best;
  }
  private inflected?: Set<string>;
  /** 英文：这个词认得，或者是文法自己用的。 */
  isWord(t: Tok): boolean {
    this.inflected ??= new Set(this.verbs().flatMap((p) => inflections(this.L.verb(p, 'en'))));
    return t.k === 'punct' || EN_WORDS.has(t.s) || (t.s.startsWith('non-') && this.L.knows('en', t.s.slice(4))) || this.inflected.has(t.s) || this.L.knows('en', t.s) || (/^[A-Z]$/.test(t.raw) && t.raw !== 'I');
  }
  private strange?: Set<number>;
  /** 第 i 个记号是没有定义过的词，也不是易歧义的词。 */
  isStrange(i: number): boolean {
    if (!this.strange) {
      this.strange = new Set();
      for (let k = 0; k < this.toks.length; ) {
        const t = this.toks[k];
        const n = Math.max(this.trap(k)?.n ?? 0, this.en ? +(!['word', 'punct'].includes(t.k) || this.isWord(t)) : Math.max(this.known(k), this.phrase(k), +(t.k !== 'han' && t.k !== 'word')));
        if (!n) this.strange.add(k);
        k += n || 1;
      }
    }
    return this.strange.has(i);
  }

  // ── 换几个词再读一遍 ──

  /** 能读到哪里；整句读通就是无穷远。 */
  reach(ts: Tok[]): number {
    const x = new Ctx(ts, this.L);
    return SURFACES[this.lang].parse(x, this.end === '?' ? '?' : '.', false).length ? Infinity : x.far;
  }
  /** 在第 i 个记号前面补几个词。补的词在原文里不占位置。 */
  put(i: number, words: string, toks = this.toks): Tok[] {
    const at = toks[Math.min(i, toks.length - 1)];
    return [...toks.slice(0, i), ...lexWords(words).map((t) => ({ ...t, a: at.a, b: at.a })), ...toks.slice(i)];
  }
  /** 换成这几个词，就是一句收得下的话：一处毛病也没有。 */
  fine(ts: Tok[]): boolean {
    return SURFACES[this.lang].parse(new Ctx(ts, this.L), '.', false).some((tree) => {
      try {
        return readings(tree, this.L).some((r) => !!elaborate(r.ast, this.L));
      } catch (e) {
        if (e instanceof Fault) return false;
        throw e;
      }
    });
  }
  /** 不光读得下来，词和词也对得上。 */
  sound(ts: Tok[]): boolean {
    return SURFACES[this.lang].parse(new Ctx(ts, this.L), '.', false).some((tree) => {
      try {
        return readings(tree, this.L).some((r) => {
          try {
            return !!elaborate(r.ast, this.L);
          } catch (e) {
            if (e instanceof Fault) return !['wrong-kind', 'no-attribute', 'not-comparable', 'say-attr', 'never-kind'].includes(e.code);
            throw e;
          }
        });
      } catch (e) {
        if (e instanceof Fault) return true;
        throw e;
      }
    });
  }

  /** 有哪个动词把两种东西连在一起，就拿它举例：该顾客提交的订单。 */
  joins(owner: Id, thing: Id): string | undefined {
    const { L } = this;
    const seat = (p: Pred, kind: Id, from = 0) => p.places.findIndex((t, i) => i >= from && t.k === 'obj' && t.kind !== 'k:#you' && L.isa(kind, t.kind));
    const pred = this.verbs().find((p) => seat(p, owner) === 0 && seat(p, thing, 1) > 0);
    return pred && SURFACES[this.lang].phrase({
      t: 'there',
      np: {
        t: 'new', noun: { kind: thing },
        rel: { t: 'pred', pred: pred.id, args: pred.places.map((t, i) => (i === 0 ? { t: 'ref', noun: { kind: owner } } : i === seat(pred, thing, 1) ? { t: 'gap' } : { t: 'new', noun: { kind: t.k === 'obj' ? t.kind : 'k:thing' } })) },
      },
    }, L).replace(/^there is an? |^有一个/, '');
  }

  /** 拼写最接近的已知词。 */
  like(word: string): string | undefined {
    const { L } = this;
    const all = [
      ...[...L.kinds.values(), ...L.attrs.values(), ...L.units.values()].flatMap((e) => Object.values(e.forms).flatMap((f) => [f.sg, f.pl ?? ''])),
      ...[...L.names.values(), ...L.consts.values()].flatMap((e) => Object.values(e.forms)),
      ...this.verbs().flatMap((p) => Object.values(p.forms).flatMap((f) => f.parts.flatMap((x) => ('lit' in x ? [x.lit.replace(/^be (an? )?|^是|的$/g, '')] : [])))),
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

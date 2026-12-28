/**
 * 词典。词语先定义，再使用；同一个词不能有两个会相撞的定义（3.325）。
 * 每个词条可以有英文、中文两种词形；缺一种时退回另一种的原词，意思仍然准确，只是读起来夹着外文。
 */
import { Fault } from './fault.ts';
import { article, isPerson, plural, unitPlural } from './forms.ts';
import { match, type Hit } from './grammar.ts';
import { Rat } from './rational.ts';
import { lex, pieces, type Tok } from './text.ts';
import { LANGS, type DefAst, type Id, type Lang, type Lit, type Noun, type Type } from './types.ts';

export type Forms<T> = Partial<Record<Lang, T>>;

/** 英文名词分单复数，中文只用 sg。 */
export interface NounForm {
  sg: string;
  pl?: string;
}

/** 谓词的句式：主语之后的部分，由固定的字和空位交替组成。0 号位是主语，不写在 parts 里。 */
export type Part = { lit: string } | { slot: number };
export interface VerbForm {
  parts: Part[];
  /** “be a member / 是会员”：除去系词就是一个名词，可以说 every member / 每个会员。 */
  noun?: NounForm;
}

interface Entry {
  id: Id;
  /** 在第几句定义；内置的词是 -1。 */
  at: number;
  note?: string;
}
export interface Kind extends Entry {
  parent: Id | null;
  forms: Forms<NounForm>;
  /** 列举出来的事物：“状态是以下之一：……”。 */
  values?: Id[];
  /** number / text / date 这类值，不是事物。 */
  value?: Type;
}
export interface Pred extends Entry {
  places: Type[];
  letters?: (string | undefined)[];
  /** You can … / 你可以……：由执行者去做的事。 */
  action: boolean;
  judged?: number;
  forms: Forms<VerbForm>;
}
export interface Attr extends Entry {
  of: Id;
  type: Type;
  /** has：人人都有；can have：可能没有。 */
  total: boolean;
  unit?: Id;
  pct?: boolean;
  looked?: number;
  forms: Forms<NounForm>;
}
export interface Unit extends Entry {
  dim: Id;
  factor: string;
  forms: Forms<NounForm>;
}
export interface Name extends Entry {
  kind: Id;
  forms: Forms<string>;
}
export interface Const extends Entry {
  type: Type;
  v: Lit;
  forms: Forms<string>;
}

/** 一条定义句解析后的样子，还没进词典。 */
export type Draft =
  | { d: 'kind'; form: NounForm; parent: Id }
  | { d: 'enum'; form: NounForm; values: string[] }
  | { d: 'pred'; form: VerbForm; places: { type: Type; letter?: string }[]; action: boolean }
  | { d: 'attr'; form: NounForm; of: Id; type: Type; total: boolean; unit?: Id; pct?: boolean }
  | { d: 'unit'; form: NounForm; n?: string; base?: Id }
  | { d: 'name'; names: string[]; kind: Id }
  | { d: 'const'; form: string; v: Lit }
  | { d: 'look' | 'judge'; id: Id };

export const THING = 'k:thing';
export const YOU = { k: 'obj', kind: 'k:#you' } as const satisfies Type;
export const DAY = 'u:day';

const slug = (s: string) => s.trim().replace(/\s+/g, ' ');
const other = (lang: Lang): Lang => (lang === 'en' ? 'zh' : 'en');

export const sameType = (a: Type, b: Type) => JSON.stringify(a) === JSON.stringify(b);

/** 句式的文字骨架，比较两个词是不是同一个写法。 */
const skeleton = (f: VerbForm) => f.parts.map((p) => ('lit' in p ? p.lit.toLowerCase() : '_')).join(' ');

export class Lexicon {
  readonly kinds = new Map<Id, Kind>();
  readonly preds = new Map<Id, Pred>();
  readonly attrs = new Map<Id, Attr>();
  readonly units = new Map<Id, Unit>();
  readonly names = new Map<Id, Name>();
  readonly consts = new Map<Id, Const>();
  private index = new Map<string, Map<string, { seq: string[]; raw: string[]; v: unknown }[]>>();

  constructor() {
    const kind = (id: Id, en: string, pl: string, zh: string, value?: Type) =>
      this.kinds.set(id, { id, at: -1, parent: null, value, forms: { en: { sg: en, pl }, zh: { sg: zh } } });
    kind(THING, 'thing', 'things', '事物');
    kind('k:number', 'number', 'numbers', '数字', { k: 'num', dim: null });
    kind('k:text', 'text', 'texts', '文本', { k: 'text' });
    kind('k:date', 'date', 'dates', '日期', { k: 'date' });
    const unit = (id: string, factor: string, zh: string) =>
      this.units.set(`u:${id}`, { id: `u:${id}`, at: -1, dim: DAY, factor, forms: { en: { sg: id, pl: `${id}s` }, zh: { sg: zh } } });
    unit('day', '1', '天');
    unit('week', '7', '周');
    unit('hour', '1/24', '小时');
    unit('minute', '1/1440', '分钟');
    unit('second', '1/86400', '秒');
  }

  // ── 种类 ──

  /** a 是不是（某种）b。 */
  isa(a: Id, b: Id): boolean {
    for (let k: Id | null = a; k; k = this.kinds.get(k)?.parent ?? null) if (k === b) return true;
    return b === THING && !this.kinds.get(a)?.value && a !== 'k:#you';
  }
  /** 说的是人吗。 */
  animate(kind: Id): boolean {
    for (let k: Id | null = kind; k; k = this.kinds.get(k)?.parent ?? null) if (Object.values(this.kinds.get(k)?.forms ?? {}).some((f) => isPerson(f.sg))) return true;
    return false;
  }
  /** 这个名字叫的是一样东西，不是“草稿”这样的值。 */
  solid(name: Id): boolean { return !this.kinds.get(this.names.get(name)!.kind)?.value; }
  overlap(a: Id, b: Id) { return this.isa(a, b) || this.isa(b, a); }
  /** got 能不能放进要求 want 的位置。 */
  fits(got: Type, want: Type): boolean {
    if (got.k === 'obj' && want.k === 'obj') return this.isa(got.kind, want.kind);
    return sameType(got, want);
  }
  /** 名词作为一个位置时的类型。 */
  typeOf(kind: Id): Type { return this.kinds.get(kind)?.value ?? { k: 'obj', kind }; }

  // ── 词形 ──

  noun(e: { forms: Forms<NounForm> }, lang: Lang): NounForm {
    const own = e.forms[lang];
    if (own) return own;
    const o = e.forms[other(lang)]!;
    // SGD 这样的货币代号不分单复数
    return { sg: o.sg, pl: 'dim' in e ? unitPlural(o.sg) : plural(o.sg) };
  }
  /** 没写对照的词，从另一种语言借过来的样子。 */
  private borrowed = new WeakMap<VerbForm, VerbForm>();
  verb(p: Pred, lang: Lang): VerbForm {
    const own = p.forms[lang];
    if (own) return own;
    const o = p.forms[other(lang)]!;
    const known = this.borrowed.get(o);
    if (known) return known;
    const [first, ...rest] = o.parts;
    if (!('lit' in first)) return o;
    const noun = o.noun && { sg: o.noun.sg, pl: plural(o.noun.sg) };
    // be damaged ↔ 是damaged的；be a member ↔ 是member；be the owner of … ↔ 是the owner of……
    const [be, 是] = [/^be /, /^是/];
    const swap = lang === 'zh'
      ? noun ? `是${noun.sg}` : first.lit.replace(be, '是').replace(/^be$/, '是') + (be.test(first.lit) && !rest.length ? '的' : '')
      : noun ? `be ${article(noun.sg)} ${noun.sg}` : first.lit.replace(是, rest.length && first.lit === '是' ? 'be' : 'be ').replace(/^(be .+)的$/, rest.length ? '$&' : '$1');
    const form: VerbForm = { parts: [{ lit: swap }, ...rest], noun };
    this.borrowed.set(o, form);
    return form;
  }
  word(e: { forms: Forms<string> }, lang: Lang): string { return e.forms[lang] ?? e.forms[other(lang)]!; }

  /** 动词各位置的规范次序：照英文句式里说出来的先后（没有英文就照中文），和定义先用哪种语言写无关。 */
  seats(id: Id): number[] {
    const p = this.preds.get(id)!;
    return [0, ...(p.forms.en ?? p.forms.zh)!.parts.flatMap((x) => ('slot' in x ? [x.slot] : []))];
  }

  /** 与语言无关的叫法：有英文用英文。两篇互为译文的文字因此得到同样的指纹。 */
  key(id: Id): string {
    const e = this.kinds.get(id) ?? this.attrs.get(id) ?? this.units.get(id);
    if (e) {
      const own = (e.forms.en ?? e.forms.zh)!.sg;
      return 'of' in e ? `${this.key((e as Attr).of)}.${own}` : own;
    }
    const p = this.preds.get(id);
    if (p) {
      const f = this.verb(p, 'en');
      const at = (t: Type) => (t.k === 'obj' ? (t.kind === 'k:#you' ? 'you' : this.key(t.kind)) : t.k);
      return `${at(p.places[0])} ${f.parts.map((x) => ('lit' in x ? x.lit : `[${at(p.places[x.slot])}]`)).join(' ')}`;
    }
    const w = this.names.get(id) ?? this.consts.get(id);
    return w ? (w.forms.en ?? w.forms.zh)! : id;
  }

  // ── 查词：从 i 开始能读出哪些词，各种长度都返回 ──

  private find<T>(cat: string, build: () => [form: string, v: T][], toks: Tok[], i: number, exact = false): Hit<T>[] {
    if (!this.index.has(cat)) {
      this.index.set(cat, new Map());
      for (const [form, v] of build()) this.enter(cat, form, v);
    }
    const hits: Hit<T>[] = [];
    // 「老顾客」提交 O1：定义时括起来的，用的时候也可以括着
    if (toks[i]?.k === 'text') {
      const said = lex(toks[i].s).map((t) => t.raw).join(' ');
      for (const e of [...this.index.get(cat)!.values()].flat()) if (e.raw.join(' ') === said) hits.push({ v: e.v as T, i: i + 1 });
      return hits;
    }
    for (const e of this.index.get(cat)!.get(toks[i]?.s ?? '') ?? []) {
      const j = match(toks, i, e.seq);
      if (j < 0) continue;
      // 专名区分大小写；句首的大写不算
      if (exact && e.raw.some((r, k) => toks[i + k].raw !== r && i + k > 0)) continue;
      hits.push({ v: e.v as T, i: j });
    }
    return hits;
  }

  private enter(cat: string, form: string, v: unknown): void {
    const idx = this.index.get(cat);
    if (!idx) return;
    const ts = lex(form);
    const item = { seq: ts.map((t) => t.s), raw: ts.map((t) => t.raw), v };
    const row = idx.get(item.seq[0]);
    if (row) row.push(item);
    else idx.set(item.seq[0], [item]);
  }

  /** 名词：种类，或者能当名词用的性质。 */
  nouns(lang: Lang, num: 'sg' | 'pl', toks: Tok[], i: number): Hit<Noun>[] {
    return this.find<Noun>(`n:${lang}:${num}`, () => {
      const out: [string, Noun][] = [];
      for (const k of this.kinds.values()) out.push([this.noun(k, lang)[num] ?? this.noun(k, lang).sg, { kind: k.id }]);
      for (const p of this.preds.values()) {
        const n = this.verb(p, lang).noun;
        const s = p.places[0];
        if (n && s.k === 'obj') out.push([n[num] ?? n.sg, { kind: s.kind, prop: p.id }]);
      }
      return out;
    }, toks, i);
  }
  attrNouns(lang: Lang, num: 'sg' | 'pl', toks: Tok[], i: number): Hit<Id>[] {
    return this.find<Id>(`a:${lang}:${num}`, () => [...this.attrs.values()].map((a) => [this.noun(a, lang)[num] ?? this.noun(a, lang).sg, a.id]), toks, i);
  }
  unitWords(lang: Lang, toks: Tok[], i: number): Hit<Id>[] {
    return this.find<Id>(`u:${lang}`, () => [...this.units.values()].flatMap((u) => {
      const f = this.noun(u, lang);
      return [...new Set([f.sg, f.pl ?? f.sg])].map((s): [string, Id] => [s, u.id]);
    }), toks, i);
  }
  /** 专名在哪种语言里都认得它的每一种写法。 */
  nameWords(toks: Tok[], i: number): Hit<Id>[] {
    return this.find<Id>('w', () => [...this.names.values()].flatMap((n) => [...new Set(Object.values(n.forms))].map((s): [string, Id] => [s, n.id])), toks, i, true);
  }
  constWords(lang: Lang, toks: Tok[], i: number): Hit<Id>[] {
    return this.find<Id>(`c:${lang}`, () => [...this.consts.values()].map((x) => [this.word(x, lang), x.id]), toks, i);
  }

  /** 这个记号是不是某个已定义的词的一部分（用来判断“没定义过的词”）。 */
  knows(lang: Lang, s: string): boolean {
    const has = (form: string) => pieces(form).includes(s);
    for (const e of [...this.kinds.values(), ...this.attrs.values(), ...this.units.values()]) {
      const f = this.noun(e, lang);
      if (has(f.sg) || has(f.pl ?? '')) return true;
    }
    for (const n of [...this.names.values(), ...this.consts.values()]) if (LANGS.some((l) => n.forms[l] && has(n.forms[l]!))) return true;
    for (const p of this.preds.values()) if (this.verb(p, lang).parts.some((x) => 'lit' in x && has(x.lit)) || has(this.verb(p, lang).noun?.pl ?? '')) return true;
    return false;
  }

  // ── 收录 ──

  /** 收录一条定义，返回它的 AST。 */
  define(d: Draft, lang: Lang, at: number): DefAst {
    const ast = this.add(d, lang, at);
    // 名字往往成千上万，各自补进索引（见 name）；别的定义不多，索引重建就是
    if (ast.d !== 'name') this.index.clear();
    return ast;
  }

  private add(d: Draft, lang: Lang, at: number): DefAst {
    switch (d.d) {
      case 'kind': {
        this.free(lang, d.form.sg);
        const id = `k:${slug(d.form.sg)}`;
        this.kinds.set(id, { id, at, parent: d.parent, forms: { [lang]: d.form } });
        return { t: 'def', d: 'kind', id };
      }
      case 'enum': {
        this.free(lang, d.form.sg);
        const id = `k:${slug(d.form.sg)}`;
        const values = d.values.map((s) => this.name(s, id, lang, at));
        this.kinds.set(id, { id, at, parent: THING, values, forms: { [lang]: d.form } });
        return { t: 'def', d: 'enum', id };
      }
      case 'pred': {
        const same = [...this.preds.values()].find(
          (p) => skeleton(this.verb(p, lang)) === skeleton(d.form) && p.places.every((t, i) => !d.places[i] || this.clash(t, d.places[i].type)),
        );
        if (same) throw new Fault('already-defined', { word: showVerb(d.form), at: same.at });
        if (d.form.noun) this.free(lang, d.form.noun.sg);
        const base = `p:${slug(d.form.parts.map((p) => ('lit' in p ? p.lit : '_')).join(' ').replace(/^be (an? )?/, '').replace(/( _)+$/, ''))}`;
        const s = d.places[0].type;
        const id = this.preds.has(base) ? `${base}@${s.k === 'obj' ? s.kind.slice(2) : s.k}` : base;
        this.preds.set(id, {
          id, at, places: d.places.map((p) => p.type), letters: d.places.map((p) => p.letter), action: d.action, forms: { [lang]: d.form },
        });
        return { t: 'def', d: 'pred', id };
      }
      case 'attr': {
        const same = [...this.attrs.values()].find((a) => this.noun(a, lang).sg.toLowerCase() === d.form.sg.toLowerCase() && this.overlap(a.of, d.of));
        if (same) throw new Fault('already-defined', { word: d.form.sg, at: same.at });
        const id = `a:${d.of.slice(2)}.${slug(d.form.sg)}`;
        this.attrs.set(id, { id, at, of: d.of, type: d.type, total: d.total, unit: d.unit, pct: d.pct, forms: { [lang]: d.form } });
        return { t: 'def', d: 'attr', id };
      }
      case 'unit': {
        this.free(lang, d.form.sg);
        const id = `u:${slug(d.form.sg)}`;
        const base = d.base ? this.units.get(d.base)! : undefined;
        const factor = base ? Rat.of(d.n!).mul(Rat.of(base.factor)).toString() : '1';
        this.units.set(id, { id, at, dim: base?.dim ?? id, factor, forms: { [lang]: d.form } });
        return { t: 'def', d: 'unit', id };
      }
      case 'name':
        return { t: 'def', d: 'name', ids: d.names.map((s) => this.name(s, d.kind, lang, at)) };
      case 'const': {
        this.free(lang, d.form);
        const id = `c:${slug(d.form)}`;
        this.consts.set(id, { id, at, type: this.litType(d.v), v: d.v, forms: { [lang]: d.form } });
        return { t: 'def', d: 'const', id };
      }
      case 'look':
        this.attrs.get(d.id)!.looked = at;
        return { t: 'def', d: 'look', id: d.id };
      case 'judge':
        this.preds.get(d.id)!.judged = at;
        return { t: 'def', d: 'judge', id: d.id };
    }
  }

  private clash(a: Type, b: Type) { return a.k === 'obj' && b.k === 'obj' ? this.overlap(a.kind, b.kind) : sameType(a, b); }

  /** 这个写法还没有被别的词占用。 */
  private free(lang: Lang, form: string): void {
    const toks = lex(form);
    const taken = (hits: Hit<unknown>[]) => hits.find((h) => h.i === toks.length)?.v;
    const n = taken(this.nouns(lang, 'sg', toks, 0)) as Noun | undefined;
    const id = n ? n.prop ?? n.kind : (taken(this.unitWords(lang, toks, 0)) ?? taken(this.nameWords(toks, 0)) ?? taken(this.constWords(lang, toks, 0))) as Id | undefined;
    if (!id) return;
    const e = this.kinds.get(id) ?? this.preds.get(id) ?? this.units.get(id) ?? this.names.get(id) ?? this.consts.get(id)!;
    throw new Fault('already-defined', { word: form, at: e.at });
  }

  private name(form: string, kind: Id, lang: Lang, at: number): Id {
    this.free(lang, form);
    const id = `n:${slug(form)}`;
    this.names.set(id, { id, at, kind, forms: { [lang]: form } });
    this.enter('w', form, id);
    return id;
  }

  litType(v: Lit): Type {
    if (v.t !== 'num') return { k: v.t };
    return { k: 'num', dim: v.unit ? this.units.get(v.unit)!.dim : null, ...(v.per && { per: this.units.get(v.per)!.dim }) };
  }
  /** 一个数换算到基本单位：2 小时是 1/12 天；每小时 1 新元是每天 24 新元。 */
  base(v: Extract<Lit, { t: 'num' }>): Rat {
    const of = (u: Id | undefined) => Rat.of(u ? this.units.get(u)!.factor : 1);
    return Rat.of(v.n).mul(of(v.unit)).div(of(v.per));
  }

  /**
   * “=” 后面的另一种语言：3.343 定义是把一种语言译成另一种语言的规则。
   * 两边必须是同一种定义，位置能一一对上，否则就不是同一个词。
   */
  link(ast: DefAst, d: Draft, lang: Lang): void {
    this.pair(ast, d, lang);
    if (ast.d !== 'name') this.index.clear();
  }

  private pair(ast: DefAst, d: Draft, lang: Lang): void {
    const bad = () => new Fault('link-differs');
    if (ast.d === 'name' || d.d === 'name') {
      if (ast.d !== 'name' || d.d !== 'name' || ast.ids.length !== d.names.length) throw bad();
      ast.ids.forEach((id, i) => {
        const n = this.names.get(id)!;
        if (n.kind !== d.kind) throw bad();
        if (!Object.values(n.forms).includes(d.names[i])) {
          this.free(lang, d.names[i]);
          this.enter('w', d.names[i], id);
        }
        n.forms[lang] = d.names[i];
      });
      return;
    }
    if (ast.d !== d.d) throw bad();
    switch (d.d) {
      case 'kind': {
        const k = this.kinds.get(ast.id)!;
        if (k.parent !== d.parent) throw bad();
        k.forms[lang] = d.form;
        return;
      }
      case 'enum': {
        const k = this.kinds.get(ast.id)!;
        if (k.values!.length !== d.values.length) throw bad();
        k.forms[lang] = d.form;
        k.values!.forEach((id, i) => (this.names.get(id)!.forms[lang] = d.values[i]));
        return;
      }
      case 'attr': {
        const a = this.attrs.get(ast.id)!;
        if (a.of !== d.of || a.total !== d.total || !sameType(a.type, d.type)) throw bad();
        a.forms[lang] = d.form;
        return;
      }
      case 'unit': {
        const u = this.units.get(ast.id)!;
        const base = d.base ? this.units.get(d.base)! : undefined;
        if (base ? base.dim !== u.dim || Rat.of(d.n!).mul(Rat.of(base.factor)).toString() !== u.factor : u.dim !== u.id) throw bad();
        u.forms[lang] = d.form;
        return;
      }
      case 'const': {
        const c = this.consts.get(ast.id)!;
        if (JSON.stringify(c.v) !== JSON.stringify(d.v)) throw bad();
        c.forms[lang] = d.form;
        return;
      }
      case 'look':
      case 'judge':
        if (ast.id !== d.id) throw bad();
        return;
      case 'pred': {
        const p = this.preds.get(ast.id)!;
        if (p.places.length !== d.places.length || p.action !== d.action || !sameType(p.places[0], d.places[0].type)) throw bad();
        p.forms[lang] = { ...d.form, parts: d.form.parts.map((x) => ('slot' in x ? { slot: this.align(p, d.places, x.slot) } : x)) };
      }
    }
  }

  /** 译文里的第 j 个位置，对应原文的第几个位置？主语对主语，其余按种类对；对不准就要求写字母。 */
  private align(p: Pred, places: { type: Type; letter?: string }[], j: number): number {
    const mine = places[j];
    const same = p.places.map((_, i) => i).filter((i) => i > 0 && sameType(p.places[i], mine.type));
    const lettered = same.filter((i) => mine.letter && p.letters?.[i] === mine.letter);
    if (lettered.length === 1) return lettered[0];
    if (same.length === 1) return same[0];
    if (!same.length) throw new Fault('link-differs');
    throw new Fault('link-letters');
  }
}

const showVerb = (f: VerbForm) => f.parts.map((p) => ('lit' in p ? p.lit : '…')).join(' ');

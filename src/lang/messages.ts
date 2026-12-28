/**
 * 诊断文字，中英各一份。每条都说两件事：哪里说不清，该怎么写。
 * ref 是《逻辑哲学论》里对应的命题。
 */
import type { Fault } from './fault.ts';
import { DAY, sameType, type Lexicon } from './lexicon.ts';
import { TRAPS, type Trap } from './traps.ts';
import { all, reroot, root } from './build.ts';
import { article, third } from './forms.ts';
import type { Cond, Id, Lang, Noun, NP, Type } from './types.ts';
import { pangu, SayZh } from './zh.ts';
import { Say, Unsayable } from './en.ts';

/** 把词条、类型说成人话。 */
class Show {
  readonly lex: Lexicon;
  readonly lang: Lang;
  private en: Say;
  private zh: SayZh;
  constructor(lex: Lexicon, lang: Lang) {
    this.lex = lex;
    this.lang = lang;
    this.en = new Say(lex);
    this.zh = new SayZh(lex);
  }
  noun(n: Noun): string { return this.lang === 'en' ? this.en.noun(n) : this.zh.noun(n); }
  nouns(n: Noun): string { return this.lang === 'en' ? this.lex.noun(this.lex.kinds.get(n.kind)!, 'en').pl ?? this.noun(n) : this.zh.noun(n); }
  a(n: Noun): string {
    if (this.lang === 'zh') return this.zh.noun(n);
    return this.en.np({ t: 'new', noun: n });
  }
  /** 举例子用的一种东西：作者定义的头一种。 */
  some(): string {
    const kind = [...this.lex.kinds.values()].find((k) => k.at >= 0 && !k.value && !k.values)?.id;
    return kind ? this.noun({ kind }) : this.lang === 'en' ? 'customer' : '顾客';
  }
  name(id: Id): string { return this.lang === 'en' ? this.en.np({ t: 'name', id }) : this.zh.np({ t: 'name', id }); }
  attrs(id: Id): string { return this.lex.noun(this.lex.attrs.get(id)!, 'en').pl ?? this.attr(id); }
  attr(id: Id): string { return this.lang === 'en' ? this.en.attr(id) : this.zh.attr(id); }
  type(t: Type): string {
    if (t.k === 'obj') return t.kind === 'k:#you' ? (this.lang === 'en' ? 'you' : '你') : this.a({ kind: t.kind });
    if (t.k === 'num') {
      if (!t.dim) return this.lang === 'en' ? 'a plain number' : '不带单位的数';
      const u = this.lex.noun(this.lex.units.get(t.dim)!, this.lang);
      const per = t.per ? this.lex.noun(this.lex.units.get(t.per)!, this.lang).sg : '';
      // 写的是 8 小时，说“以天计的数”就不像在说它
      if (t.dim === DAY && !per) return this.lang === 'en' ? 'a length of time' : '一段时间';
      return this.lang === 'en' ? `a number of ${u.pl ?? u.sg}${per && ` per ${per}`}` : `以${per && `每${per}多少`}${u.sg}计的数`;
    }
    return this.lang === 'en' ? { text: 'a text', date: 'a date' }[t.k] : { text: '文本', date: '日期' }[t.k];
  }
  /** 这种东西有哪些数可以拿来和 b 比。 */
  numbers(a: Type, b: Type): string[] {
    return a.k === 'obj' && b.k === 'num' ? [...this.lex.attrs.values()].filter((x) => this.lex.isa(a.kind, x.of) && sameType(x.type, b)).map((x) => this.attr(x.id)) : [];
  }
  unit(id: Id): string {
    const u = this.lex.noun(this.lex.units.get(id)!, this.lang);
    return this.lang === 'en' ? u.pl ?? u.sg : u.sg;
  }
  unit1(id: Id): string { return this.lex.noun(this.lex.units.get(id)!, this.lang).sg; }
  /** 把这一样性质说在他身上：O2 is late、小博是会员。 */
  example1(id: Id, who: Id): string { return (this.lang === 'en' ? this.en : this.zh).clause({ t: 'pred', pred: id, args: [{ t: 'name', id: who }] }); }
  /** 说到的那一位怎么叫。 */
  np(x: NP): string { return (this.lang === 'en' ? this.en : this.zh).np(x); }
  /** 动词开头的那几个字：place、提交。 */
  head(id: Id): string {
    const x = this.lex.verb(this.lex.preds.get(id)!, this.lang).parts.find((p) => 'lit' in p && !!p.lit);
    return x && 'lit' in x ? x.lit : '';
  }
  /** 这个动词造的一个半句话：a customer places an order。只用在英文句子的诊断里。 */
  example(id: Id): string { return this.en.clause({ t: 'pred', pred: id, args: this.lex.preds.get(id)!.places.map(filler) }); }
  /** 说全了是什么样：某员工批准某订单、你为某订单退款。中文句子的诊断用。 */
  whole(id: Id): string {
    return (this.lang === 'en' ? this.en : this.zh).clause({ t: 'pred', pred: id, args: this.lex.preds.get(id)!.places.map(filler) });
  }
  /** “某顾客是会员，且没有任何订单”：是该顾客没有（mine），还是哪里都没有（world）？各该怎么写。 */
  whose(said: Cond, who: NP, must = false): { who: string; no: boolean; mine?: string; world?: string } {
    // 不得有超过 5 个订单延误：说回来是“必须存在至多 5 个延误的订单”
    const top = said.t === 'pred' && said.args[0].t === 'count' ? said.args[0] : undefined;
    const c: Cond = must && top && (top.op === '<=' || top.op === '<') ? { t: 'there', np: { ...top, rel: all(top.rel, { ...said, args: [{ t: 'gap' }, ...(said as Extract<Cond, { t: 'pred' }>).args.slice(1)] } as Cond) } } : said;
    const { lex, lang } = this;
    const say = lang === 'en' ? this.en : this.zh;
    // 有的话只有整句才说得出来，那就不举例
    const tried = (f: () => string): string | undefined => { try { return f(); } catch (e) { if (e instanceof Unsayable) return undefined; throw e; } };
    const world = tried(() => (lang === 'zh' ? this.zh.world(c, must) : must ? this.en.concl({ mode: 'must', c }) : this.en.clause(c)));
    const kind = who.t === 'name' ? lex.names.get(who.id)!.kind : 'noun' in who ? who.noun?.kind : undefined;
    const he: NP = who.t === 'name' || who.t === 'you' || !kind ? who : { t: 'ref', noun: { kind } };
    const s = c.t === 'there' ? c.np : c.t === 'pred' ? c.args[0] : c.t === 'cmp' || c.t === 'isa' ? c.a : c.t === 'apply' ? c.subj : c.t === 'has' ? c.of : undefined;
    const it = s && root(s);
    const no = it?.t === 'none' || (c.t === 'such' && c.op === '<=');
    const of = it && 'noun' in it ? it.noun?.kind : undefined;
    // 两者是什么关系：找一个说得上这两样东西的动词。顾客提交订单；没有的话，病人住在病房也行
    const seat = (p: { places: Type[] }, x: Id | undefined, not = -1) => p.places.findIndex((t, i) => i !== not && t.k === 'obj' && !!x && lex.isa(x, t.kind));
    const verbs = [...lex.preds.values()].filter((p) => !p.action);
    const pred = verbs.find((p) => seat(p, kind) === 0 && seat(p, of, 0) > 0) ?? verbs.find((p) => seat(p, of) === 0 && seat(p, kind, 0) > 0);
    const link = (x: NP): Cond | undefined => {
      if (!pred) return undefined;
      const i = seat(pred, kind) === 0 ? 0 : seat(pred, kind, 0);
      const j = seat(pred, of, i);
      return { t: 'pred', pred: pred.id, args: pred.places.map((t, k) => (k === i ? he : k === j ? x : filler(t))) };
    };
    let mine: Cond | undefined;
    if (c.t === 'there') mine = link(it!.t === 'new' ? { ...(it as Extract<NP, { t: 'new' }>), t: 'count', op: '>=', n: '1' } : it!);
    else if (s && it && 'noun' in it) {
      const { rel } = it as { rel?: Cond };
      const more = link({ t: 'gap' });
      const y = reroot(s, { ...it, rel: rel && more ? { t: 'and', xs: [more, rel] } : more } as NP);
      mine = more && (c.t === 'pred' ? { ...c, args: [y, ...c.args.slice(1)] } : c.t === 'cmp' || c.t === 'isa' ? { ...c, a: y } : c.t === 'apply' ? { ...c, subj: y } : c.t === 'has' ? { ...c, of: y } : undefined);
    }
    const own = mine && tried(() => { const said = must ? say.concl({ mode: 'must', c: mine }) : say.clause(mine); return lang === 'zh' ? pangu(said) : said; });
    // 英文的 Ann and Bob 单说有两说，要写 both；这里只是叫出名字
    const called = he.t === 'list' ? he.xs.map((x) => say.np(x)).join(lang === 'en' ? ` ${he.op} ` : he.op === 'and' ? '和' : '或') : tried(() => say.np(he)) ?? '';
    return { who: called, no, ...(world && { world }), ...(own && { mine: own }) };
  }
  /** 某顾客有超过 3 个订单 → 该顾客提交超过 3 个订单。 */
  relate({ who, c, said }: { who?: NP; c?: Extract<Cond, { t: 'there' }>; said?: string }): string | undefined {
    const mine = c && who && this.whose(c, who).mine;
    return mine && said ? mine.replace(pangu((this.lang === 'en' ? this.en : this.zh).np(c.np)), said) : mine;
  }
  /** 这个没定义的词，该怎么定义。 */
  define({ word, kind, name, prop, noun, verb, attr }: Args): string | undefined {
    const en = this.lang === 'en';
    const a = (k: Id): string => cap(this.a({ kind: k }));
    if (name) return en ? `“${word} is ${this.a({ kind: name })}”` : `“${word}是${this.noun({ kind: name })}。”`;
    if (kind) return en ? `“${cap(article(word))} ${word} is a kind of thing”` : `“${word}是一种事物。”`;
    if (prop) return en ? `“${a(prop)} can be ${word}”` : `“${this.noun({ kind: prop })}可以是${word}${noun ? '' : '的'}。”`;
    if (verb) return en ? `“${a(verb[0]!)} can ${this.base(word)}${verb[1] ? ` ${this.a({ kind: verb[1] })}` : ''}”` : `“${this.noun({ kind: verb[0]! })}可以${word}${verb[1] ? `某${this.noun({ kind: verb[1] })}` : ''}。”`;
    if (!attr) return undefined;
    const has = `${en ? `${a(attr.of)} has ${article(word)} ` : `${this.noun({ kind: attr.of })}有`}${word}`;
    return en ? `“${has}${attr.unit ? ` in ${this.unit(attr.unit)}` : `, which is ${attr.kind ? this.a({ kind: attr.kind }) : attr.date ? 'a date' : 'a number'}`}”` : `“${has}，${attr.unit ? `以${this.unit(attr.unit)}计` : `是${attr.kind ? this.noun({ kind: attr.kind }) : attr.date ? '日期' : '数字'}`}。”`;
  }
  /** audits → audit。 */
  base(w: string): string { return [w.replace(/ies$/, 'y'), w.replace(/es$/, ''), w.replace(/s$/, '')].find((x) => x !== w && third(x) === w) ?? w; }
  verb(id: Id): string {
    const p = this.lex.preds.get(id)!;
    const parts = this.lex.verb(p, this.lang).parts;
    return pangu(parts.map((x) => ('lit' in x ? x.lit : '…')).join(this.lang === 'en' ? ' ' : ''));
  }
}

/** 举例子时，这个位置上放什么。 */
function filler(t: Type): NP {
  switch (t.k) {
    case 'obj': return t.kind === 'k:#you' ? { t: 'you' } : { t: 'new', noun: { kind: t.kind } };
    case 'date': return { t: 'lit', v: { t: 'date', d: '2027-01-31' } };
    case 'num': return { t: 'lit', v: { t: 'num', n: '5', ...(t.dim && { unit: t.dim }), ...(t.per && { per: t.per }) } };
    case 'text': return { t: 'lit', v: { t: 'text', s: '…' } };
  }
}

type Args = Record<string, any>;
interface Text {
  ref: string;
  en: (a: Args, s: Show) => string;
  zh: (a: Args, s: Show) => string;
}

const q = (s: string) => `“${s}”`;
/** 两段原文接起来：汉字挨着汉字不空格。 */
const apart = (x: string, y: string) => (/\p{Script=Han}$/u.test(x) && /^\p{Script=Han}/u.test(y) ? x + y : `${x} ${y}`);
/** 话已经收住了（问号，或者引号里已有句号），就不再加一个。 */
const stop = (s: string, mark: string) => (/[?？]$|[.。]”$/.test(s) ? s : s + mark);
/** 拿一样东西和光秃秃的一个数比：多半说的是有几个。 */
const howMany = (a: Args): boolean => a.a.k === 'obj' && a.b.k === 'num' && !a.b.dim;
const each = (xs: string[], or: string) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(or === '、' ? '、' : ', ')}${or === '、' ? '、' : ' or '}${xs.at(-1)}`);

/** 两种读法分在哪里。 */
const SPLIT: Record<string, Record<Lang, string>> = {
  'every-not': { en: 'none of them, or not all of them?', zh: '一个都不，还是不都？' },
  'not-every': { en: 'some are left out, or all of them?', zh: '漏了几个，还是一个都没有？' },
  'double-not': { en: 'do the two negatives cancel out?', zh: '两个否定互相抵消，还是都算？' },
  'scope-each': { en: 'the same one for all, or one each?', zh: '同一个，还是各有各的？' },
  'scope-a': { en: 'one particular thing, or any at all?', zh: '特定的一个，还是随便哪个？' },
  'bare-a': { en: 'every one, or one of them?', zh: '每一个，还是其中一个？' },
  scope: { en: 'the same ones throughout, or others each time?', zh: '始终是同一批，还是每次可以不同？' },
  'list-not': { en: 'neither of them, or not both?', zh: '两个都不，还是不全？' },
  'list-both': { en: 'must both hold for each one, or is either enough?', zh: '两样都要，还是有一样就行？' },
  any: { en: 'every one of them, or some one?', zh: '每一个，还是随便哪一个？' },
  apiece: { en: 'that many each, or that many between them?', zh: '每人这么多，还是一共这么多？' },
  alone: { en: 'one of them alone, or the two between them?', zh: '一个人就做到，还是合起来算？' },
  between: { en: 'each of them all of it, or all of it between them?', zh: '每人都做全，还是合起来做全？' },
  'not-count': { en: 'does the “not” reach the number after it?', zh: '“不”管不管得到后面的数目？' },
  'not-far': { en: 'how far does the “not” reach?', zh: '“不”管到哪里？' },
  'each-own': { en: 'each one’s own, or only what they all share?', zh: '各算各的，还是只算每个都有份的？' },
  'list-of': { en: 'does “the … of” go with each of them, or only with the nearest?', zh: '“的……”跟着名单里每一个，还是只跟着最后一个？' },
  'each-or-sum': { en: 'each one’s own, or all of them added up?', zh: '各自的，还是加在一起的？' },
  'any-own': { en: 'those of anybody at all, or taken person by person?', zh: '随便谁的都算进来，还是一位一位地看？' },
  'over-by': { en: 'that share of it, or that much beyond it?', zh: '是它的这么多，还是比它多（少）这么多？' },
  'how-many': { en: 'exactly that many, or at least that many?', zh: '正好这么多，还是至少这么多？' },
  shift: { en: 'is the second half about the first one named, or about the one just brought in?', zh: '后半句说的是前面那位，还是刚引出来的这一位？' },
  hangs: { en: 'which of them does the “who …” or “that …” part describe?', zh: '定语说的是紧挨着的那一个，还是外面那一个？' },
  itself: { en: 'does the thing itself count as one of them?', zh: '它自己算不算在内？' },
  spread: { en: 'does “not” cover all of these, or only the first?', zh: '“不”管着后面每一项，还是只管第一项？' },
  'and-or': { en: 'which goes first, “and” or “or”?', zh: '“且”和“或”哪个先算？' },
};
const split = (a: Args, lang: Lang) => (SPLIT[a.split] ? `${lang === 'en' ? ': ' : '：'}${SPLIT[a.split][lang]}` : lang === 'en' ? '.' : '。');

const TEXTS: Record<string, Text> = {
  // 读不懂
  'cannot-read': {
    ref: '4.002',
    en: (a) => `I can read this up to ${a.rest ? `${q(a.rest)}` : 'its end'}, and no further.${a.want?.length ? ` Here I could go on with: ${each(a.want, 'or')}.` : ''}`,
    zh: (a) => `读到${a.rest ? q(a.rest) : '句尾'}就接不下去了。${a.want?.length ? `这里可以接：${each(a.want, '、')}。` : ''}`,
  },
  unfinished: {
    ref: '4.002',
    en: () => 'There is no full stop, so I cannot tell whether this sentence is finished.',
    zh: () => '没有句号，看不出这句话说完了没有。',
  },
  trap: {
    ref: '3.323',
    en: (a) => `${q(a.word)} is left out of this language: ${stop((a.trap as Trap).why.en, '.')} Write ${stop((a.trap as Trap).say.en, '.')}`,
    zh: (a) => `这门语言里没有${q(a.word)}：${stop((a.trap as Trap).why.zh, '。')}可以这样写：${stop((a.trap as Trap).say.zh, '。')}`,
  },
  phrase: {
    ref: '4.002',
    en: (a) => `I stop at ${q(a.word)}: ${stop((a.trap as Trap).why.en, '.')} Write ${stop((a.trap as Trap).say.en, '.')}`,
    zh: (a) => `读到${q(a.word)}停住了：${stop((a.trap as Trap).why.zh, '。')}可以这样写：${stop((a.trap as Trap).say.zh, '。')}`,
  },
  'odd-date': {
    ref: '3.323',
    en: (a) => `${q(a.word)}: which number is the month? Write the date as 2026-04-03.`,
    zh: (a) => `${q(a.word)}：哪个数是月份？日期写成 2026-04-03 这样。`,
  },
  'no-such-day': {
    ref: '2.0141',
    en: (a) => `There is no such day as ${a.word}. Dates are written year-month-day.`,
    zh: (a) => `没有 ${a.word} 这一天。日期写成“年-月-日”。`,
  },
  'odd-number': {
    ref: '3.323',
    en: (a) => (a.space ? `${q(a.word)}: is this one number or two? Write it without the space: ${a.word.replace(/\s/g, '')}.` : a.said ? `${q(a.word)}: said this way, listeners do not agree on the number. Write it in digits.` : a.dot ? `${q(a.word)}: in some countries this dot separates thousands. Write ${q(a.word.replace('.', ''))} or ${q(a.word.replace(/\.?0+$/, ''))}.` : `${q(a.word)}: in some countries this comma is a decimal point. Write the number without it.`),
    zh: (a) => (a.space ? `${q(a.word)}：是一个数，还是两个？中间不要空格：${a.word.replace(/\s/g, '')}。` : a.said ? `${q(a.word)}：这样念，各人听成的数不一样（两万五是 25000，还是 20005？）。写成数字。` : a.dot ? `${q(a.word)}：在有些国家，这个点是用来分千位的。写成 ${a.word.replace('.', '')} 或者 ${a.word.replace(/\.?0+$/, '')}。` : `${q(a.word)}：在有些国家，这个逗号是小数点。数字里不要写逗号。`),
  },
  'ask-must': {
    ref: '6.5',
    en: () => 'A question asks how things are. What must be so is for the text to say; `check` reports it when it is not. Ask without “must”.',
    zh: () => '问句问的是事情是不是这样。该不该由文字自己写明，没做到时会报出来。去掉“必须”“不得”再问。',
  },
  'list-place': {
    ref: '3.31',
    en: () => 'A list of conditions cannot stand inside a noun phrase. Put it after “if” or “unless”: “If any of these holds: …, then …”.',
    zh: () => '分条列出的条件不能塞进定语里。写在“如果”或者“除非”后面：“如果以下任一项成立：……则……”。',
  },

  // 词
  undefined: {
    ref: '5.4733',
    en: (a, s) => `${q(a.word)} has not been given a meaning.${a.near ? ` Did you mean ${q(a.near)}?` : ''} Define a word before using it: ${s.define(a) ?? `“${a.word} is a …”, “A … is a kind of thing.” or “A … can …”`}.`,
    zh: (a, s) => `还没有给${q(a.word)}定下意思。${a.near ? `是不是想写${q(a.near)}？` : ''}词要先定义再用：${s.define(a) ?? `“${a.word}是……。”“……是一种事物。”或“……可以……。”`}`.replace(/([^”])$/, '$1。'),
  },
  'already-defined': {
    ref: '3.325',
    en: (a) => `${q(a.word)} already has a meaning${a.no ? ` (sentence ${a.no})` : ' (it is built in)'}. One sign, one meaning: pick another word.`,
    zh: (a) => `${q(a.word)}已经有意思了${a.no ? `（第 ${a.no} 句）` : '（内置的词）'}。一个记号只有一个意思，请换一个词。`,
  },
  'bad-word': {
    ref: '3.325',
    en: (a) => `${q(a.word)} holds sentences together, so it cannot be part of a new word.`,
    zh: (a) => `${q(a.word)}是用来连接句子的，不能当作新词或新词的一部分。`,
  },
  'kind-article': {
    ref: '2.0141',
    en: (a) => `Write “A ${a.word} is a kind of …”.`,
    zh: (a) => `英文定义要写成 “A ${a.word} is a kind of …”。`,
  },
  'can-article': {
    ref: '2.0141',
    en: (a) => `“can” introduces a new word, and says which kind of thing it is said of: “A customer can …”. ${q(a.word)} is not a kind. To forbid something, write “No … may …”; what is not forbidden is allowed.`,
    zh: (a) => `can 用来定义新词，前面要写是哪一种事物：“A customer can …”。${q(a.word)}不是一种事物。要禁止就写 “No … may …”，没禁止的就是允许。`,
  },
  'prop-as-kind': {
    ref: '2.0141',
    en: (a) => `${q(a.word)} is something a thing may or may not be, not a kind of thing. Definitions name kinds.`,
    zh: (a) => `${q(a.word)}是一种可有可无的性质，不是一种事物。定义里要写事物的种类。`,
  },
  'kind-as-prop': {
    ref: '2.0141',
    en: (a) => `${q(a.word)} is a kind of thing. What kind a thing is never changes, so nothing “can be” one.`,
    zh: (a) => `${q(a.word)}是一种事物。一样东西是哪一种，从来不会变，所以不能说“可以是”。`,
  },
  'attr-type': {
    ref: '2.0141',
    en: (a) => `What is ${q(a.word)}? Say it: “…, which is a number”, “…, which is a text”, “… in days”, or define ${q(a.word)} as a kind of thing first.`,
    zh: (a) => `${q(a.word)}是什么？要说出来：“……，是数字”“……，是文本”“……，以天计”，或者先把${q(a.word)}定义成一种事物。`,
  },
  'value-in-definition': {
    ref: '2.0141',
    en: (a) => `A definition only says which things a word connects. Put ${q(a.word)} into a rule.`,
    zh: (a) => `定义只说一个词连接哪些东西。${q(a.word)}要写到规则里去。`,
  },
  sayable: {
    ref: '3.325',
    en: (a) => `“${a.word}” can be said already, from words you have defined. There is nothing to define; for a different kind of thing, pick another word.`,
    zh: (a) => `“${a.word}”用已经定义过的词就说得出来，不用再定义。要是另外一种东西，换一个词。`,
  },
  'odd-word': {
    ref: '3.203',
    en: (a) => `“${a.word}” does not belong inside a new word. A definition gives the word by itself; which ones, how many and how often go into a rule. If it really is part of the word, put the word in quotes.`,
    zh: (a) => `新词里不该有“${a.word}”。定义只给出这个词本身；是哪些、有几个、什么时候，写到规则里去。真是词的一部分，就用「」把词括起来。`,
  },
  'many-values': {
    ref: '2.01231',
    en: (a) => `“${a.word}”: an attribute has one value at most. If there can be several, it is a relation: make it a verb (“A customer can sign for a parcel.”) and say how many in a rule.`,
    zh: (a) => `“${a.word}”：属性至多一个值。可以有好几个的，不是属性，是关系：定义成动词（“顾客可以签收包裹”），要几个，写到规则里。`,
  },
  'turned-word': {
    ref: '3.203',
    en: (a) => `“${a.word}” is “${a.base}” turned round. As two words they would have nothing to do with each other: a thing could be both, and nobody would notice. Define “${a.base}” alone and deny it where you need to (“is not …”, “does not …”). If “${a.word}” really is a word of its own, put it in quotes.`,
    zh: (a) => `“${a.word}”就是把“${a.base}”反过来说。当成两个词，它们就互不相干：一样东西两样都是，也没有人看得出来。只定义“${a.base}”，要说不是就直接说“不是……”“没有……”。真是另一个词，就用「」把词括起来。`,
  },
  'word-inside': {
    ref: '3.203',
    en: (a) => `“${a.word}” has “${a.base}” inside it. As two words they would have nothing to do with each other: a rule about “${a.base}” would say nothing about “${a.word}”. Which ones, when and how go into a rule. If “${a.word}” really is a word of its own, put it in quotes, and say in a rule how the two are related.`,
    zh: (a) => `“${a.word}”里面有定义过的“${a.base}”。当成两个词，它们就互不相干：不许“${a.base}”，管不到“${a.word}”。哪些、什么时候、怎么做，写到规则里去。真要另立一个词，就用「」把它括起来，再写一条规则说清两个词的关系。`,
  },
  'slot-article': {
    ref: '2.0141',
    en: (a, s) => `A definition says each place with “a”: write “${s.a(a.noun)}”, not “${a.word}”. Which ones, and how many, is for the rules to say.`,
    zh: (a, s) => `定义里每个位置前面写 a：写“${s.a(a.noun)}”，不写“${a.word}”。是哪些、有几个，到规则里去说。`,
  },
  'name-and': {
    ref: '3.203',
    en: (a, s) => `Is “${a.word}” one name, or ${a.names.length}? For one, put it in quotes: “"${a.word}" is ${s.a({ kind: a.kind })}.” For ${a.names.length}: “${a.names.join(' and ')} are ${s.nouns({ kind: a.kind })}.”`,
    zh: (a, s) => `“${a.word}”是一个名字，还是 ${a.names.length} 个？是一个，就括起来：“${a.one ?? `「${a.word}」`}是${s.noun({ kind: a.kind })}。”是 ${a.names.length} 个，就用顿号隔开：“${a.many ?? a.names.join('、')}是${s.noun({ kind: a.kind })}。”`,
  },
  'not-a-name': {
    ref: '3.203',
    en: (a, s) => `Is “${a.word}” a name? If it is, put it in quotes: “"${a.word}" is ${a.kind ? s.a({ kind: a.kind }) : a.rest}.” If this is about every one of them, make it a rule: “Every … is …”. A name is written alone, without “also”, “only” or “usually”.`,
    zh: (a) => `“${a.word}”是一个名字吗？是名字就括起来：“「${a.word}」是${/^[\w\d]/.test(a.rest) ? ' ' : ''}${a.rest}。”要是说每一个，就写成规则：“每个……都是……”。名字单独写，前后不带“都”“也”“通常”这样的字。`,
  },
  'place-or-word': {
    ref: '3.325',
    en: (a) => `Is ${q(a.word)} a place to fill, or part of the verb? Write “某${a.word}” for a place, or put the verb in 「」.`,
    zh: (a) => `${q(a.word)}在这里是一个要填的位置，还是动词的一部分？是位置就写“某${a.word}”，是动词的一部分就用「」括起来。`,
  },

  // 对照
  'link-differs': {
    ref: '3.343',
    en: () => 'The two sides of “=” do not say the same thing. A definition is a rule of translation: both sides must match place by place.',
    zh: () => '“=”两边说的不是一回事。定义就是翻译的规则：两边要一个位置对一个位置。',
  },
  'link-letters': {
    ref: '3.343',
    en: () => 'Two places hold the same kind of thing, so I cannot tell which is which in the other language. Mark them with letters on both sides: “Person A can teach person B a course.”',
    zh: () => '有两个位置放的是同一种事物，换了语言就分不清谁是谁。两边都标上字母：“人甲可以教人乙课程。”',
  },
  'link-alone': {
    ref: '3.343',
    en: () => '“=” gives the sentence before it in another language, but there is no sentence before it.',
    zh: () => '“=”后面写的是前一句的另一种语言，可是前面没有句子。',
  },

  // 几种读法
  'many-senses': {
    ref: '3.25',
    en: (a) => (a.more ? `Several parts of this sentence are unclear; together they give ${a.n} readings or more. Settle one part at a time. For example:` : `This sentence has ${a.n} readings${split(a, 'en')} Say the one you mean:`),
    zh: (a) => (a.more ? `这句话有好几处说不清，合起来至少有 ${a.n} 种读法。请一处一处写清楚，例如：` : `这句话有 ${a.n} 种读法${split(a, 'zh')}请写成你要说的那一种：`),
  },

  // 形式
  'wrong-kind': {
    ref: '2.0141',
    en: (a, s) => (a.attr ? `${q(s.verb(a.pred))} is said of the ${s.noun({ kind: a.of })}, not of its ${s.attr(a.attr)}. The second half has a new subject, so name it: “… and the ${s.noun({ kind: a.of })} …”.` : `${q(s.verb(a.pred))} takes ${s.type(a.want)} in place ${a.place + 1}, not ${s.type(a.got)}.`),
    zh: (a, s) => (a.attr ? `${q(s.verb(a.pred))}说的是${s.noun({ kind: a.of })}，不是${s.noun({ kind: a.of })}的${s.attr(a.attr)}。后半句换了主语，要说出来：“……，且该${s.noun({ kind: a.of })}……”。` : `${q(s.verb(a.pred))}的第 ${a.place + 1} 个位置要放${s.type(a.want)}，不能放${s.type(a.got)}。`),
  },
  'no-attribute': {
    ref: '2.0141',
    en: (a, s) => (a.said ? `This half is still about the ${s.attr(a.said)}. If it is the ${s.noun(a.whose)} that ${a.neg ? 'has no' : 'has a'} ${s.attr(a.attr)}, say so: “… and the ${s.noun(a.whose)} ${a.neg ? 'has no' : 'has a'} ${s.attr(a.attr)}”.` : `${cap(s.type(a.type))} has no ${s.attr(a.attr)}.`),
    zh: (a, s) => (a.said ? `后半句说的还是${s.attr(a.said)}。${a.neg ? '没有' : '有'}${s.attr(a.attr)}的是${s.noun(a.whose)}，就写明：“……且该${s.noun(a.whose)}${a.neg ? '没有' : '有'}${s.attr(a.attr)}”。` : `${s.type(a.type)}没有“${s.attr(a.attr)}”这个属性。`),
  },
  'value-as-thing': {
    ref: '2.0141',
    en: (a, s) => `Numbers, texts and dates are values, not things: ${q(s.noun(a.word))} cannot be counted off one by one.`,
    zh: (a, s) => `数字、文本、日期是值，不是事物，不能说“某个${s.noun(a.word)}”“每个${s.noun(a.word)}”。`,
  },
  'whole-number': {
    ref: '2.0141',
    en: (a) => `Things are counted in whole numbers, not ${a.n}.`,
    zh: (a) => `东西是一个一个数的，不能是 ${a.n} 个。`,
  },
  'not-a-number': {
    ref: '2.0141',
    en: (a, s) => `This needs a number, not ${s.type(a.type)}.`,
    zh: (a, s) => `这里要的是数，不是${s.type(a.type)}。`,
  },
  'plus-percent': {
    ref: '3.24',
    en: (a) => `${a.word} of what? For that much ${a.op === '+' ? 'more' : 'less'} than the thing itself, write “${a.more}% of …”; for a share of something, “… ${a.op} ${a.word} of …”.`,
    zh: (a) => `${a.word}是谁的 ${a.word}？说比它本身${a.op === '+' ? '多' : '少'}这么多，写“……的 ${a.more}%”；说别的东西的几成，写“……${a.op === '+' ? '加' : '减'}……的 ${a.word}”。`,
  },
  'list-join': {
    ref: '3.31',
    en: (a) => `An item ends without “${a.word}”: the line above the list (“all of these hold”, “any of these holds”) already says how the items are joined.`,
    zh: (a) => `每一项末尾不写“${a.word}”：项与项怎么连，列表上面那一行（“以下各项都成立”“以下任一项成立”）已经说了。`,
  },
  'units-differ': {
    ref: '2.0141',
    en: (a, s) => `${cap(s.type(a.a))} and ${s.type(a.b)} do not go together.`,
    zh: (a, s) => `${s.type(a.a)}和${s.type(a.b)}放不到一起。`,
  },
  'needs-rate': {
    ref: '2.0141',
    en: (a, s) => `${cap(s.type(a.a))} times ${s.type(a.b)} is neither. For so many ${s.unit(a.a.dim)} a ${s.unit1(a.b.dim)}, write “2 ${s.unit(a.a.dim)} per ${s.unit1(a.b.dim)} × …”.`,
    zh: (a, s) => `${s.type(a.a)}乘${s.type(a.b)}，得出来的什么也不是。每${s.unit1(a.b.dim)}多少${s.unit(a.a.dim)}，写成“每${s.unit1(a.b.dim)} 2 ${s.unit(a.a.dim)} × ……”。`,
  },
  'unit-missing': {
    ref: '2.0141',
    en: (a, s) => `A number of what? The other side is measured in ${s.unit((a.a.dim ?? a.b.dim) as Id)}; write the unit.`,
    zh: (a, s) => `这个数是多少什么？另一边以${s.unit((a.a.dim ?? a.b.dim) as Id)}计，请写上单位。`,
  },
  'mixed-sum': {
    ref: '3.25',
    en: () => 'Which part is worked out first? Different operations in one sum need brackets: “(5% of the total) + 2 SGD”.',
    zh: () => '先算哪一部分？几种运算写在一起要加括号：“（总额的 5%）+ 2 新元”。',
  },
  'say-and': {
    ref: '4.002',
    en: (a) => `Two conditions stand side by side. Say “and” before “${a.word}”, or “or” if either is enough.`,
    zh: (a) => `两个条件挨在一起。都要成立，就在${q(a.word)}前面写“且”；有一个就行，写“或”。`,
  },
  'noun-name': {
    ref: '4.1272',
    en: (a) => `What ${q(a.word)} is has been said already. Write the name alone: ${q(a.word)}.`,
    zh: (a) => `${q(a.word)}是什么，前面已经说过了。直接写名字：${q(a.word)}。`,
  },
  'each-apart': {
    ref: '3.25',
    en: (a, s) => `One by one, or added up? Say each in full: “the ${s.attr(a.a)} of … is … ${a.or ? 'or' : 'and'} the ${s.attr(a.b)} of … is …”; to add them up, “the ${s.attr(a.a)} of … + the ${s.attr(a.b)} of …”.`,
    zh: (a, s) => `一个一个说，还是加在一起？各说一遍：“……的${s.attr(a.a)}……，${a.or ? '或' : '且'}……的${s.attr(a.b)}……”；要加起来，就写“……的${s.attr(a.a)} + ……的${s.attr(a.b)}”。`,
  },
  'by-whom': {
    ref: '4.032',
    en: (a, s) => `${q(a.word)}: by whom, and to what? Say it in full, for example “${s.whole(a.pred)}”.`,
    zh: (a, s) => `${q(a.word)}：是谁做，对什么做？写完整，例如“${s.whole(a.pred)}”。`,
  },
  dative: {
    ref: '4.032',
    en: (a) => `Say who gets it with “${a.word}”: “${a.say}”.`,
    zh: (a) => `给谁、对谁，用“${a.word}”说出来：“${a.say}”。`,
  },
  'object-first': {
    ref: '4.032',
    en: (a) => `Put ${q(a.thing)} next to its verb: ${q(a.say)}.`,
    zh: (a) => `把${q(a.thing)}放回动词那里说：${q(a.say)}。`,
  },
  'list-apart': {
    ref: '3.25',
    en: () => 'Say it of each in turn, with its own verb: “After you refund O1 and refund O2, …”.',
    zh: () => '一样一样地说，动词各说一遍：“在你为 O1 退款且为 O2 退款之后，……”。',
  },
  'list-stop': {
    ref: '4.002',
    en: () => 'A list item ends with its line, not with a full stop. The full stop comes when the whole sentence is over: after “then …”, or after the last item.',
    zh: () => '分条的每一项写到行尾为止，不加句号。整句话说完了才写：写在“则……”后面，或者最后一项后面。',
  },
  'and-do': {
    ref: '3.25',
    en: (a) => `Does “${a.word} …” depend on the condition too? If so, put the condition first: “If …, then … and …”. If not, make it a sentence of its own.`,
    zh: (a) => `“${a.word}……”也归前面的条件管吗？归它管，就把条件写在前面：“如果……，则……，且……”；不归它管，就另起一句。`,
  },
  'or-do': {
    ref: '3.25',
    en: () => 'Who decides which of the two is done? Say when to do which: “If …, then …”, one sentence for each.',
    zh: () => '两件事做哪一件，由谁来定？写明什么时候做哪一件：“如果……，则……”，一件一句。',
  },
  'attr-kind': {
    ref: '2.0141',
    en: (a, s) => `“${s.attr(a.attr)}” is something ${s.a({ kind: a.of })} has, not a kind of thing. Write “the ${s.attr(a.attr)} of every ${s.noun({ kind: a.of })} that …”, or name the kind: “every ${s.noun({ kind: a.type.kind })} who …”.`,
    zh: (a, s) => `“${s.attr(a.attr)}”是${s.noun({ kind: a.of })}的一个属性，不是一种事物。写“每个……的${s.noun({ kind: a.of })}的${s.attr(a.attr)}”，或者写明是哪一种：“每个……的${s.noun({ kind: a.type.kind })}”。`,
  },
  'not-yours': {
    ref: '4.032',
    en: (a, s) => `${q(a.word)} is something ${s.a(a.who)} does, not you. Say who: “${s.whole(a.pred)}”; or, if you can do it, define that first: “You can ${s.verb(a.pred)}.”`,
    zh: (a, s) => `${q(a.word)}是${s.noun(a.who)}做的事，不是你做的。写明是谁：“${s.whole(a.pred)}”；要是你也能做，先定义：“你可以${s.verb(a.pred)}。”`,
  },
  'sum-each': {
    ref: '3.25',
    en: (a) => `One thing at a time has nothing to be added up. For the total of them all, leave the ${q(a.word)} out.`,
    zh: (a) => `一个一个地说，就没有东西可加。要说全部的合计，去掉${q(a.word)}：“${a.rest}”。`,
  },
  respectively: {
    ref: '3.1432',
    en: (a, s) => (a.pred ? `Each of them with each, or shared out between them? If each, say “both … and … ${s.head(a.pred)} …”; if not, say it one by one: “Ann ${s.head(a.pred)} … and Bob ${s.head(a.pred)} …”.` : 'Which goes with which? Say it one by one: “O1\'s buyer is Ann and O2\'s buyer is Bob”.'),
    zh: (a, s) => (a.pred ? `每一个都对着每一个，还是几个合起来分着做？每人都要，就加上“都”：“……和……都${s.head(a.pred)}……”；不是，就一个一个地说：“小安${s.head(a.pred)}……，且小博${s.head(a.pred)}……”。` : '谁对谁？一个一个地说：“O1 的买家是小安，且 O2 的买家是小博”。'),
  },
  'rel-on-one': {
    ref: '3.3',
    en: (a) => `“${a.word} …” would say which one is meant, but that is settled already. Make it a condition of its own: “If … and …, then …”.`,
    zh: (a) => `“${a.word} …”是用来说清哪一个的，可是前面已经说定了。把它单独写成条件：“If … and …, then …”。`,
  },
  'list-head': {
    ref: '3.31',
    en: () => 'A list opens in one of three ways: “all of these hold:”, “any of these holds:”, “none of these holds:”. To count them, say what is counted: “at least 2 orders …”.',
    zh: () => '分条列出只有三种开头：“以下各项都成立：”“以下任一项成立：”“以下各项都不成立：”。要数个数，就写明数的是什么：“至少 2 个订单……”。',
  },
  'and-also': {
    ref: '3.25',
    en: (a, s) => (a.name ? `Is ${s.name(a.name)} one more beside them, or part of the description before it? One more: say each with its own verb. Part of the description: “both … and …”.` : 'Two things cannot share one verb. Say each with its own.'),
    zh: (a, s) => (a.name ? `${s.name(a.name)} 是外加的一个，还是前面定语里的？外加的，就各说一遍，动词也各说一遍；是定语里的，就在定语里加上“都”。` : '两样东西不能共用一个动词。各说一遍，动词也各说一遍。'),
  },
  'and-unlike': {
    ref: '2.0141',
    en: () => 'These are different kinds of things and cannot share one verb. Say each with its own.',
    zh: () => '这几样不是同一类东西，不能共用一个动词。各说一遍。',
  },
  'who-does': {
    ref: '4.032',
    en: () => 'Who does the last part? With a subject before it, the verb sounds like that one’s. If it is for you to do, make it a sentence of its own, or write “and you must …”.',
    zh: () => '最后这件事谁去做？前面有主语，这个动词听着像是那一位做的。要你来做的，就另起一句，或者写“且你必须……”。',
  },
  'who-half': {
    ref: '3.23',
    en: (a, s) => `The part after “and” has no subject of its own. Is it about the first one named, or about ${a.attr ? `the ${s.attr(a.attr)}` : `the ${s.noun(a.noun)}`} just mentioned? Write the subject.`,
    zh: (a, s) => `“且”后面省了主语：说的是前面那位，还是刚说到的${a.attr ? s.attr(a.attr) : s.noun(a.noun)}？把主语写出来。`,
  },
  'idle-number': {
    ref: '3.24',
    en: () => 'One of these numbers does nothing here: whatever passes the stricter one passes the other. Give the one limit that is meant; for “less than 3, or exactly 10”, say both in full: “… is less than 3 SGD or … is 10 SGD”.',
    zh: () => '这几个数里总有一个不起作用：过得了严的那个，就过得了另一个。只写要的那一个界限；说的是“低于 3，或者正好 10”，就把两样都写全：“……低于 3 新元，或……是 10 新元”。',
  },
  'bars-itself': {
    ref: '4.3',
    en: (a, s) => `As it stands, this forbids the very thing it starts from. Which others are meant? Leave the one out in words, for example “… ${s.noun(a.nouns[0])} who is not …”; to limit how many, write “at most …”.`.replace(/who is not/, s.lex.animate(a.nouns[0].kind) ? 'who is not' : 'that is not'),
    zh: (a, s) => `照这样说，连条件里说的那一件也不许了。不许的是别的哪些？把除外的写出来，例如“任何不是……的${s.noun(a.nouns[0])}”；要限的是个数，就写“至多……”。`,
  },
  'bars-some': {
    ref: '4.3',
    en: (a, s) => `Does this count whoever the condition is about? If they are ${s.a(a.noun)} too, they break it by doing the very thing that sets it off. To leave them out, write “no ${s.noun(a.noun)} who is not …”; if it is forbidden to every ${s.noun(a.noun)}, leave the condition out.`,
    zh: (a, s) => `条件里说的那一位要是${s.noun(a.noun)}，算不算？算的话，他一做就违规了。不算他，写“任何不是……的${s.noun(a.noun)}都不得……”；谁都不许，就不用写条件。`,
  },
  'one-fold': {
    ref: '3.323',
    en: () => '“……的一倍”: as much as it, or as much again on top of it? For as much, leave 一倍 out; for twice as much, write “2 倍”.',
    zh: () => '“……的一倍”：和它一样多，还是多出一倍来？一样多，就不用写“一倍”；多出一倍，写“2 倍”。',
  },
  'per-one': {
    ref: '3.24',
    en: (a, s) => `Is this reckoned for each ${s.noun(a.who)} on their own, or for all of them together? For each, write “对于每个${s.noun(a.who)}，……”; for all together, “${a.isa ? '是……的' : '被至少 1 个……的'}${s.noun(a.noun)}的数量”.`,
    zh: (a, s) => `是一位${s.noun(a.who)}一位${s.noun(a.who)}地各算各的，还是合在一起算？各算各的，写“对于每个${s.noun(a.who)}，……”；合在一起，写“${a.isa ? `是${s.noun(a.who)}的` : `被至少 1 个${s.noun(a.who)}……的`}${s.noun(a.noun)}”。`,
  },
  'or-total': {
    ref: '3.24',
    en: (a, s) => `All their ${s.nouns(a.noun)} together, or each on their own? For each, write one sentence apiece; for all together, write “the number of ${s.nouns(a.noun)} …”.`,
    zh: (a, s) => `是合在一起数，还是一人一份地数？各数各的，分成两句；合在一起，写“……的${s.noun(a.noun)}的数量”。`,
  },
  'all-whose': {
    ref: '3.24',
    en: (a, s) => `Every ${s.noun(a.noun)} there is, or only those just spoken of? Say which: “every ${s.noun(a.noun)} that the … …”. For every one there is, put that half first.`,
    zh: (a, s) => `是世上所有的${s.noun(a.noun)}，还是只有前面说到的那位的？说清是哪些：“该……的每个${s.noun(a.noun)}”；说的是所有的，就把这半句放到最前面。`,
  },
  'who-thing': {
    ref: '3.24',
    en: (a, s) => `“Who” is for people, and here it stands right after “${s.noun(a.noun)}”. If it is the ${s.noun(a.noun)}, write “that …”; if it is the person before it, say so in a clause of its own: “… and who …”.`,
    zh: (a, s) => `who 说的是人，这里却紧跟在“${s.noun(a.noun)}”后面。说的是${s.noun(a.noun)}，就写 that；说的是前面那个人，就另起一段：“… and who …”。`,
  },
  'there-own': {
    ref: '3.24',
    en: (a, s) => `Is it about one ${s.noun(a.who)} and all the ${s.nouns(a.noun)} that are theirs, or about every ${s.noun(a.noun)} that has some ${s.noun(a.who)}? Say “at least 1 ${s.noun(a.who)}”, or “every ${s.noun(a.noun)} that at least 1 ${s.noun(a.who)} …”.`,
    zh: (a, s) => `是说有这么一个${s.noun(a.who)}，他的那些${s.noun(a.noun)}都这样；还是说，凡是有${s.noun(a.who)}沾边的${s.noun(a.noun)}都这样？前一种写“有一个${s.noun(a.who)}甲使得甲……的${s.noun(a.noun)}都……”，后一种写“至少 1 个${s.noun(a.who)}……的每个${s.noun(a.noun)}都……”。`,
  },
  'bare-is': {
    ref: '3.323',
    en: (a, s) => `Is it the same thing as ${s.name(a.name)}, or is this said of ${s.name(a.name)} too? Write “${a.word} is ${s.name(a.name)}”, or give ${s.name(a.name)} a clause of its own: “${a.word} ${s.example1(a.prop, a.name)}”.`,
    zh: (a, s) => `是说它就是${s.name(a.name)}，还是说${s.name(a.name)}也这样？前一种写“${a.word}是${s.name(a.name)}”，后一种把${s.name(a.name)}的话说全：“${a.word}${s.example1(a.prop, a.name)}”。`,
  },
  'with-whom': {
    ref: '3.24',
    en: (a, s) => `Whose ${s.attr(a.attr)} is it, ${s.np(a.who)}'s or that of whoever was named before? Say so in a clause of its own: “… and ${s.np(a.who)}'s ${s.attr(a.attr)} is …”.`,
    zh: (a, s) => `with 后面说的是谁的${s.attr(a.attr)}：是${s.np(a.who)}的，还是前面那一位的？另起一段说清：“… and ${s.np(a.who)}'s … is …”。`,
  },
  'not-what': {
    ref: '3.24',
    en: (a, s) => `How far does 不是 reach: not the two at once, or not the first but yes the second? Write “不是……或不是……的${s.noun(a.noun)}”, or “是……且不是……的${s.noun(a.noun)}”.`,
    zh: (a, s) => `“不是”管到哪里：不是两样都占的，还是前一样不是、后一样却是？前一种写“不是……或不是……的${s.noun(a.noun)}”，后一种写“是……且不是……的${s.noun(a.noun)}”。`,
  },
  'idle-step': {
    ref: '4.461',
    en: (a, s) => `This already holds before you have done anything, so it is not a step to wait for. Say what must have been done: “at least 1 ${s.noun(a.noun)}”, “every ${s.noun(a.noun)} …”.`,
    zh: (a, s) => `什么也没做，这话就已经成立了，等不出先后来。说要先做成哪些：“至少 1 个${s.noun(a.noun)}”“每个……的${s.noun(a.noun)}”。`,
  },
  'span-word': {
    ref: '2.0141',
    en: (a) => (a.date ? 'An older date is an earlier one. For dates write “earlier than” or “later than”.' : '“Older” and “younger” are for lengths of time. For other numbers write “more than” or “less than”.'),
    zh: (a) => (a.date ? '日子 older，是更早，不是更晚。说日期，写 earlier than、later than。' : 'older、younger 说的是时间长短；别的数用 more than、less than。'),
  },
  'none-own': {
    ref: '3.24',
    en: (a, s) => `Is it about the ${s.nouns(a.noun)} that no ${s.noun(a.who)} has anything to do with, or does it say that there is no ${s.noun(a.who)} whose ${s.nouns(a.noun)} are all like that? Write “every ${s.noun(a.noun)} that no ${s.noun(a.who)} …”, or “there is no ${s.noun(a.who)} A such that every ${s.noun(a.noun)} that A …”.`,
    zh: (a, s) => `是说跟哪个${s.noun(a.who)}都不沾边的那些${s.noun(a.noun)}都这样；还是说，没有哪个${s.noun(a.who)}，他的${s.noun(a.noun)}全都这样？前一种写“每个没有${s.noun(a.who)}……的${s.noun(a.noun)}都……”，后一种写“没有任何${s.noun(a.who)}甲使得甲……的${s.noun(a.noun)}都……”。`,
  },
  'date-word': {
    ref: '2.0141',
    en: () => 'Before and after, earlier and later are for dates. For a number, write “more than” or “less than”.',
    zh: () => '早于、晚于说的是日子；说几天、多少，用“超过”“低于”。',
  },
  'or-noun': {
    ref: '3.25',
    en: (a, s) => `Is ${s.a(a.noun)} meant as well, or only what ${s.a(a.noun)} brings in? Say the two apart, each in full.`,
    zh: (a, s) => `${s.noun(a.noun)}本身也算，还是说的是由${s.noun(a.noun)}来做的？把两样分开，各说完整。`,
  },
  'one-of-both': {
    ref: '3.25',
    en: (a, s) => `One ${s.attr(a.attr)} they share, or each one’s own? For each one’s own, use the plural: “the ${s.attrs(a.attr)} of …”. If they share one, say so first: “… is …”.`,
    zh: (a, s) => `是他们共同的一位${s.attr(a.attr)}，还是各有各的？一个一个地说。`,
  },
  'one-thing': {
    ref: '6.3751',
    en: () => 'One thing is never two things at once, so this cannot come true. If either will do, write “or”: “draft or paid”.',
    zh: () => '一样东西不会同时是两样，这样写永远不成立。哪一样都行，就写“或”：“草稿或已付款”。',
  },
  'say-verb': {
    ref: '4.032',
    en: (a, s) => `This half counts ${s.nouns(a.noun)}, but does not say what is done with them. ${a.pred ? `Say the verb again: “… or ${s.head(a.pred)} more than …”.` : `A condition goes after the noun: “more than 5 ${s.nouns(a.noun)} that …”.`}`,
    zh: (a, s) => `这半句数的是${s.noun(a.noun)}，却没有写明做什么。${a.pred ? `把动词再说一遍：“……或${s.head(a.pred)}超过……”。` : `条件写在“个”后面：“超过 5 个……的${s.noun(a.noun)}”。`}`,
  },
  'who-must': {
    ref: '4.032',
    en: (a) => `Who must? ${a.you ? 'Write “You must …”, or give the order plainly: “Refund …”.' : 'Name it again right before “must”: “… and the customer must …”.'}`,
    zh: (a) => `谁${a.word}？${a.you ? `写“你${a.word}……”，或者直接吩咐。` : `前面要写明：“……${a.word}……”。`}`,
  },
  'every-letter': {
    ref: '4.0411',
    en: (a, s) => `“every” already speaks of each ${s.noun(a.noun)}, one by one. To call it by a letter, introduce it first: “For every ${s.noun(a.noun)} ${a.letter} …, …”; or leave the letter out.`,
    zh: (a, s) => `“每个”说的已经是每一个了。要用字母称呼它，就先引出来：“对于每个${s.noun(a.noun)}${a.letter}，……”；不然就去掉字母。`,
  },
  'two-counts': {
    ref: '4.002',
    en: (a) => `Two limits on one number: say it in two halves, each with its own verb: “… ${apart(a.first, a.noun)} and … ${apart(a.second, a.noun)}”.`,
    zh: (a) => `一个数有两头：分成两半说，动词各说一遍：“……${apart(a.first, a.noun)}，且……${apart(a.second, a.noun)}”。`,
  },
  'quantified-sum': {
    ref: '3.25',
    en: (a, s) => `A sum cannot hold “every”, “no” or “a …”: all of them, or one of them? Introduce the thing first: “For every ${a.noun ? s.noun(a.noun) : 'order'}, …”.`,
    zh: (a, s) => `算式里不能出现“每个”“任何”，也不能随手引一个：说的是每一个，还是其中一个？先把它引出来：“对于每个${a.noun ? s.noun(a.noun) : '订单'}，……”。`,
  },
  'not-comparable': {
    ref: '5.5303',
    en: (a, s) => `${cap(s.type(a.a))} is never ${s.type(a.b)}; comparing them says nothing.${s.numbers(a.a, a.b).length ? ` Do you mean its ${each(s.numbers(a.a, a.b), 'or')}?` : howMany(a) ? ` Do you mean how many there are? “the number of ${s.nouns({ kind: a.a.kind })} that … is more than 5”.` : ''}`,
    zh: (a, s) => `${s.type(a.a)}不会是${s.type(a.b)}，拿来比较什么也没说。${s.numbers(a.a, a.b).length ? `说的是它的${s.numbers(a.a, a.b).join('，还是')}吗？写出来：“${s.numbers(a.a, a.b)[0]}超过……的${s.type(a.a)}”。` : howMany(a) ? `说的是有几个吗？写“……的${s.noun({ kind: a.a.kind })}的数量超过 5”；要说其中的几个，个数写在最前面：“至少 2 个……的${s.noun({ kind: a.a.kind })}”。` : ''}`,
  },
  'say-attr': {
    ref: '2.0141',
    en: (a, s) => `That is a value of the ${s.attr(a.attr)}, not something ${s.a({ kind: a.of })} is. Write “the ${s.noun({ kind: a.of })}'s ${s.attr(a.attr)} is …” or “whose ${s.attr(a.attr)} is …”.`,
    zh: (a, s) => `这是${s.noun({ kind: a.of })}的${s.attr(a.attr)}的一种取值，不是${s.noun({ kind: a.of })}的一种样子。写“该${s.noun({ kind: a.of })}的${s.attr(a.attr)}是……”“${s.attr(a.attr)}是……的${s.noun({ kind: a.of })}”。`,
  },
  'no-order': {
    ref: '2.0141',
    en: (a, s) => `There is no more or less for ${s.type(a.type)}; it is or it is not.`,
    zh: (a, s) => `${s.type(a.type)}没有大小先后，只有“是”和“不是”。`,
  },
  'never-kind': {
    ref: '4.461',
    en: (a, s) => `${cap(s.type(a.type))} is never ${s.a({ kind: a.kind })}, so this ${a.no ? 'says nothing' : 'can never be true'}.${a.type.k === 'num' ? ' If it is a name, put it in quotes.' : ''}`,
    zh: (a, s) => `${s.type(a.type)}不会是${s.a({ kind: a.kind })}，这话${a.no ? '等于没说' : '不可能成立'}。${a.type.k === 'num' ? '要是个名字，就用「」括起来。' : ''}`,
  },
  'always-kind': {
    ref: '4.461',
    en: (a, s) => `${cap(s.type(a.type))} is always ${s.a({ kind: a.kind })}, so this ${a.no ? 'can never be true' : 'says nothing'}.`,
    zh: (a, s) => `${s.type(a.type)}本来就是${s.a({ kind: a.kind })}，这话${a.no ? '不可能成立' : '等于没说'}。`,
  },
  'always-has': {
    ref: '4.461',
    en: (a, s) => `By definition there is always ${/^[aeiou]/i.test(s.attr(a.attr)) ? 'an' : 'a'} ${s.attr(a.attr)}, so this says nothing. If it may be missing, define it with “can have”.`,
    zh: (a, s) => `按定义，${q(s.attr(a.attr))}总是有的，这话等于没说。如果可能没有，定义时写“可以有”。`,
  },
  'maybe-missing': {
    ref: '4.023',
    en: (a, s) => `There may be no ${s.attr(a.attr)} (“can have”). Say first that there is one (“… has ${article(s.attr(a.attr))} ${s.attr(a.attr)} and …”), so that the case without one is settled.`,
    zh: (a, s) => `${q(s.attr(a.attr))}可能没有（定义时写的是“可以有”）。先说“……有${s.attr(a.attr)}，且……”，没有的时候怎么办才有定论。`,
  },

  // 指代
  'no-referent': {
    ref: '3.3',
    en: (a, s) => (a.letter ? `Nothing in this sentence is called ${a.letter}. Introduce it first: “${s.some()} ${a.letter}”. If it is somebody's name, put it in quotes: “"${a.letter}" is a …”.` : `${q(`the ${s.noun(a.noun)}`)} points at nothing: this sentence has not introduced ${s.a(a.noun)}.${have(a, s)}`),
    zh: (a, s) => (a.letter ? `这句话里没有叫“${'甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter}”的东西，要先引出来：“${s.some()}${'甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? ` ${a.letter}`}”。要是个名字，先说它是谁：“「${'甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter}」是……”。` : `“该${s.noun(a.noun)}”没有着落：这句话里还没有引出“某${s.noun(a.noun)}”。${have(a, s)}`),
  },
  'count-per': {
    ref: '3.24',
    en: (a, s) => `Must every ${s.noun(a.noun)} have ${a.n} such ${a.n === '1' ? s.noun(a.of) : s.nouns(a.of)}, or only those who have any at all? For all of them, start with “For every ${s.noun(a.noun)}, …”; for the others, with “For every ${s.noun(a.noun)} who …, …”.`,
    zh: (a, s) => `是每个${s.noun(a.noun)}都得有 ${a.n} 个这样的${s.noun(a.of)}，还是只说本来就有的那些？说每一个，用“对于每个${s.noun(a.noun)}，……”开头；说那些，用“如果某${s.noun(a.noun)}……，则……”开头。`,
  },
  'count-whose': {
    ref: '3.24',
    en: (a, s) => `Which ${s.nouns(a.noun)} are counted here: those the first half was about, or all there are? Say it in full: “the number of ${s.nouns(a.noun)} that …”.`,
    zh: (a, s) => `“${s.noun(a.noun)}”数的是前半句说到的那些，还是所有的${s.noun(a.noun)}？说全：“……的${s.noun(a.noun)}不得超过 1 个”。`,
  },
  'letter-taken': {
    ref: '3.323',
    en: (a) => `${a.word} is already somebody's name, and here it is used as a letter for anyone at all. Which is it? Use another letter, or give the name without a noun in front of it.`,
    zh: (a) => `“${a.word}”已经是一个名字，这里又拿它当字母，指随便哪一个：说的是哪一种？换一个字母；说的就是那一个，前面不要带名词。`,
  },
  'two-referents': {
    ref: '3.3',
    en: (a, s) => `${a.letter ? q(a.letter) : q(`the ${s.noun(a.noun)}`)} could be either of two. Call them “${s.noun(a.noun)} A” and “${s.noun(a.noun)} B”.`,
    zh: (a, s) => `“${a.letter ? '甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter : `该${s.noun(a.noun)}`}”可以指两个里的任何一个。把它们叫作“${s.noun(a.noun)}甲”“${s.noun(a.noun)}乙”。`,
  },
  'count-total': {
    ref: '3.24',
    en: (a, s) => `“The ${s.attr(a.attr)} of ${a.n} ${s.nouns(a.noun)}”: is that what each of them has, or what they have together? For each, write “${a.n} ${s.nouns(a.noun)} whose ${s.attr(a.attr)} is …”; for all together, “the sum of the ${s.attrs(a.attr)} of the ${s.nouns(a.noun)} that …”.`,
    zh: (a, s) => `“${a.n} 个${s.noun(a.noun)}的${s.attr(a.attr)}”：是每个各自的，还是合起来的？说每个，写“${a.n} 个${s.attr(a.attr)}超过……的${s.noun(a.noun)}”；说合起来，写“……的${s.noun(a.noun)}的${s.attr(a.attr)}之和”。`,
  },
  'count-what': {
    ref: '3.24',
    en: (a, s) => `“The ${s.attr(a.attr)} of ${a.n} ${s.nouns(a.noun)}”: what is counted, the ${s.nouns(a.noun)} or whoever is their ${s.attr(a.attr)}? Two ${s.nouns(a.noun)} can share one. Give them a letter: “there are at least ${a.n} ${s.nouns(a.noun)} A such that A's ${s.attr(a.attr)} …”.`,
    zh: (a, s) => `“${a.n} 个${s.noun(a.noun)}的${s.attr(a.attr)}”数的是${s.noun(a.noun)}，还是${s.attr(a.attr)}？两个${s.noun(a.noun)}的${s.attr(a.attr)}可能是同一个。用字母说清：“有至少 ${a.n} 个${s.noun(a.noun)}甲使得甲的${s.attr(a.attr)}……”。`,
  },
  'same-again': {
    ref: '5.5303',
    en: () => 'Both sides are the very same thing, so this says nothing. If you mean another one, introduce it first: “For every …, …”, or with a letter: “every order A …, order B …”.',
    zh: () => '两边说的是同一个，这话等于没说。说的是另一个，就先把它引出来：“对于每个……，……”，或者起个字母：“订单甲……订单乙……”。',
  },
  'fixed-already': {
    ref: '4.461',
    en: () => 'Both sides are fixed values, so this is settled before anything happens and says nothing. Compare something that can differ: “the order\'s total is less than 10 SGD”.',
    zh: () => '两边都是写定的数，成不成立早就定了，这句话什么也没说。拿会变的东西来比：“该订单的总额低于 10 新元”。',
  },
  'not-itself': {
    ref: '5.53',
    en: (a, s) => `Within one relation, different words stand for different things, so “the ${s.noun(a.noun)}” cannot be the very one just mentioned beside it. If it means itself, use the same words twice: “For every ${s.noun(a.noun)}, the ${s.noun(a.noun)} … the ${s.noun(a.noun)}”; if it means another one, introduce that one first.`,
    zh: (a, s) => `同一个关系里，不同的记号指不同的东西，所以“该${s.noun(a.noun)}”不会就是旁边刚说的那一个。说的是自己，就两处写同一个记号：“对于每个${s.noun(a.noun)}，该${s.noun(a.noun)}……该${s.noun(a.noun)}”；说的是另一个，先把它引出来。`,
  },
  'out-of-reach': {
    ref: '3.3',
    en: (a, s) => `${a.noun ? q(`the ${s.noun(a.noun)}`) : a.letter} was introduced where it cannot be reached from here: inside one alternative of “or”, inside “unless”, inside an “every …”, or only counted (“at least 1 order”); out here there may be no such thing, or several. Introduce it before: “For every …, if …”.`,
    zh: (a, s) => `${a.noun ? `“该${s.noun(a.noun)}”` : a.letter}是在“或”的一支里、“除非”里、“每个……”里面引出来的，或者只说了有几个（“至少 1 个”），出了那里就不一定有，也不一定只有一个。先在前面引出来：“对于每个……，如果……”。`,
  },
  'cannot-introduce': {
    ref: '3.3',
    en: (a, s) => `${cap(s.a(a.noun))} cannot be introduced here. Say how many (“at least 1 ${s.noun(a.noun)}”), or introduce it at the front (“For every ${s.noun(a.noun)}, …”).`,
    zh: (a, s) => `这里不能引出“某${s.noun(a.noun)}”。写明几个（“至少 1 个${s.noun(a.noun)}”），或者放到句首引出（“对于每个${s.noun(a.noun)}，……”）。`,
  },
  'letter-again': {
    ref: '3.325',
    en: (a, s) => (a.old ? `${a.letter} already stands for ${s.a(a.old)}; it cannot stand for ${s.a(a.noun)} as well. Use another letter.` : `${a.letter} has already been introduced; it cannot be described a second time.`),
    zh: (a, s) => { const it = '甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter; return a.old ? `“${it}”已经叫了一个${s.noun(a.old)}，不能再叫一个${s.noun(a.noun)}。换一个字，例如“${s.noun(a.noun)}${'甲乙丙丁戊'[('甲乙丙丁戊'.indexOf(it) + 1) % 5]}”。` : `“${it}”前面已经引出来了，不能再加定语。`; },
  },
  'letter-once': {
    ref: '3.203',
    en: (a, s) => `“${s.noun(a.noun)} ${a.letter}” comes up only once. A letter stands for any ${s.noun(a.noun)} at all, so that the same sentence can point back to it. For one particular ${s.noun(a.noun)}, give it a name first (“"${cap(s.noun(a.noun))} ${a.letter}" is ${s.a(a.noun)}.”); for any of them, write “${s.a(a.noun)}” or “every ${s.noun(a.noun)}”.`,
    zh: (a, s) => `“${s.noun(a.noun)}${'甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter}”只说了一次。“甲”这样的字代表随便哪一个，是留着在同一句话里指回来用的。说的是某一个，先给它起名字（“「${s.noun(a.noun)}${'甲乙丙丁戊己庚辛壬癸'['ABCDEFGHIJ'.indexOf(a.letter)] ?? a.letter}」是${s.noun(a.noun)}。”）；说随便哪一个，写“某${s.noun(a.noun)}”或“每个${s.noun(a.noun)}”。`,
  },
  'both-or-each': {
    ref: '3.25',
    en: (a, s) => `Two words joined by “and” in front of “${s.nouns(a.noun)}”: ${s.nouns(a.noun)} that are both, or the one kind as well as the other? For both, write “${s.nouns(a.noun)} that are … and …”; for either, “… or … ${s.nouns(a.noun)}”.`,
    zh: (a, s) => `“${s.nouns(a.noun)}”前面两个词用 and 连着：是两样都是的，还是这种和那种都算？两样都是，写“${s.nouns(a.noun)} that are … and …”；哪种都算，写“… or … ${s.nouns(a.noun)}”。`,
  },
  'each-or-total': {
    ref: '3.25',
    en: (a, s) => `“${s.nouns(a.noun)} with a … of …”: does each of them have that much, or all of them together? For each, write “${s.nouns(a.noun)} whose … is …”; for all together, “the sum of the … of the ${s.nouns(a.noun)} that …”.`,
    zh: (a, s) => `“${s.nouns(a.noun)} with a … of …”：每一个都这么多，还是合起来这么多？说每一个，写“${s.nouns(a.noun)} whose … is …”；说合起来，写“the sum of the … of the ${s.nouns(a.noun)} that …”。`,
  },
  'which-outside': {
    ref: '6.5',
    en: () => 'One question asks about one thing. “which” and “how many” stand once, in a question.',
    zh: () => '一个问题只问一样东西。“哪些”“多少个”只能在问句里出现一次。',
  },

  // 断言不了
  'needs-name': {
    ref: '5.61',
    en: (a, s) => (a.which ? `“某…” sounds like one ${s.noun(a.noun)} you have in mind. Name it; or, if any will do, write “至少 1 个…”.` : `This says that there is some ${s.noun(a.noun)}, without saying which. Name it; or, if it is a requirement, write “must”.`),
    zh: (a, s) => (a.which ? `“某${s.noun(a.noun)}”听起来是心里有数的那一个。叫出名字；随便哪个都行，就写“至少 1 个${s.noun(a.noun)}”。` : `这话说有那么一个${s.noun(a.noun)}，却没说是哪一个。叫出名字；如果是要求，就写“必须”。`),
  },
  'names-settle': {
    ref: '5.61',
    en: (a, s) => `Which ${s.noun(a.noun)} there is, is settled by the names given, not by a sentence. For a requirement, write “There must be …”.`,
    zh: (a, s) => `有没有${s.noun(a.noun)}，看给哪些${s.noun(a.noun)}起了名字，不由一句话来定。如果是要求，就写“必须……”。`,
  },
  'or-claim': {
    ref: '4.023',
    en: () => 'This says that one of several things is so (or that one of them is not), without saying which. Say which, or, if it is a requirement, write “must”.',
    zh: () => '这话说几样里有一样成立（或者有一样不成立），却没说是哪一样。说清是哪一样；如果是要求，就写“必须”。',
  },
  'bound-claim': {
    ref: '4.023',
    en: () => 'This narrows a value without fixing it. Give the exact value, or, if it is a requirement, write “must”.',
    zh: () => '这话只圈定了范围，没有给出值。写出确切的值；如果是要求，就写“必须”。',
  },
  'kind-claim': {
    ref: '2.0141',
    en: () => 'What kind of thing something is, is said once, when it is named. A rule cannot conclude it.',
    zh: () => '一样东西是哪一种，在起名字时就说定了，不能由规则推出来。',
  },
  'which-one': {
    ref: '4.023',
    en: (a, s) => `Which ${s.noun(a.noun)}? Name one, or write “every ${s.noun(a.noun)} …”.`,
    zh: (a, s) => `是哪一个${s.noun(a.noun)}？叫出名字，或者写“每个${s.noun(a.noun)}”。`,
  },
  'bound-count': {
    ref: '5.61',
    en: (a, s) => `This says how many, without saying which. State each ${s.noun(a.noun)} as a fact and the number follows; if it is a limit to be kept, write “must” or “No … may …”.`,
    zh: (a, s) => `这话说了有几个${s.noun(a.noun)}，却没说是哪几个。把事实一个个写出来，数目自然就有了；如果是要守的规矩，就写“必须……”“任何……都不得……”。`,
  },
  'not-must': {
    ref: '3.25',
    en: (a, s) => a.none ? `“${a.noun ? `No ${s.noun(a.noun)}` : 'Neither … nor …'} must …” only says that nothing requires it, and what is not required needs no rule. To forbid it, write “${a.noun ? `No ${s.noun(a.noun)}` : 'Neither … nor …'} may …”.` : `“Not every ${s.noun(a.noun)} must …” may lift a requirement, or forbid something. What is not required needs no rule; if you mean the second, write “There must be at least 1 ${s.noun(a.noun)} that …”.`,
    zh: (a, s) => a.none ? `“没有${a.noun ? s.noun(a.noun) : '谁'}必须（不得）……”只是说没有这个要求，不要求的事不用写。要禁止，就写“${a.noun ? `任何${s.noun(a.noun)}都` : '……都'}不得……”。` : `“不是每个${s.noun(a.noun)}都必须……”可以是“不要求个个都……”，也可以是“要有一个不……”。不要求的事不用写；如果是后一种，就写“必须有至少 1 个不……的${s.noun(a.noun)}”。`,
  },
  'most-must': {
    ref: '3.25',
    en: (a, s) => `“At most ${a.n} … must”: is any more than that forbidden, or simply not required? If it is forbidden, write “There must be at most ${a.n} ${s.noun(a.noun)} who …” or “No … may …”.`,
    zh: (a, s) => `“至多 ${a.n} 个${s.noun(a.noun)}必须……”：是不许再多，还是只要求这么多？不许再多，就写“必须有至多 ${a.n} 个……的${s.noun(a.noun)}”。`,
  },
  'not-and': {
    ref: '3.25',
    en: () => '“Do not … and …”: is the second one forbidden too, or to be done? Say what to do first (“Thank Ann and do not refund O1”), or write two sentences.',
    zh: () => '“不要……，且……”：后一件也不要，还是要做？先说要做的（“感谢小安，且不要为 O1 退款”），或者分成两句。',
  },
  'unless-and': {
    ref: '4.2',
    en: (a) => `Does this “, and …” belong to the “${a.word}”, or is it a second conclusion? If it belongs to the “${a.word}”, leave out the comma; if not, write two sentences.`,
    zh: (a) => (a.word === 'if' ? '“, and …”是跟着“if”的条件，还是另一句话？跟着“if”的，去掉逗号：“… if … and …”；另一句话，另写一句。' : '“，且……”是跟着“除非”的条件，还是另一个结论？跟着“除非”的，去掉逗号：“除非……且……”；另一个结论，另写一句。'),
  },
  'if-two': {
    ref: '3.25',
    en: () => 'Two conclusions come before this “if”: does it cover both, or only the second? Put the “if” first (“If …, then … and …”), or write two sentences.',
    zh: () => '前面有两个结论，“if”是两个都管，还是只管后一个？把条件写在前面（“If …, then … and …”），或者分成两句。',
  },
  'again-a': {
    ref: '5.53',
    en: (a, s) => `“${s.a(a.noun)}” comes up a second time: another one, or possibly the same? For two different ones, write “${s.noun(a.noun)} A … ${s.noun(a.noun)} B”; for the same one, “the ${s.noun(a.noun)}”; if it does not matter, “at least 1 ${s.noun(a.noun)}”.`,
    zh: (a, s) => `又说到“某${s.noun(a.noun)}”：是另外一个，还是可能就是刚才那个？两个不同的，写“${s.noun(a.noun)}甲……${s.noun(a.noun)}乙”；同一个，写“该${s.noun(a.noun)}”；是不是同一个都行，写“至少 1 个${s.noun(a.noun)}”。`,
  },
  'not-every-do': {
    ref: '3.25',
    en: () => '“Do not” reaches over several things here: do none of them, or just not all? For none, write “do not … any …”, or one sentence for each. For not all, say which ones to leave out.',
    zh: () => '“不要”后面不止一样东西：是一个都不要，还是不必全部？一个都不要，就写“不要……任何……”，或者一样写一句；不必全部，就说清哪些不要。',
  },
  'list-mixed': {
    ref: '3.25',
    en: () => 'Several names, and an “a”, “every” or number beside them: this can be read in more than one way. Write one clause for each name.',
    zh: () => '并列着几个名字，旁边又有“某”“每个”或者个数，读法就不止一种了。请每个名字写一句。',
  },
  whose: {
    ref: '3.3',
    en: (a, s) => `Whose ${s.attr(a.attr)}? Write “the ${s.noun({ kind: a.of })}'s ${s.attr(a.attr)}”.`,
    zh: (a, s) => `“该${s.attr(a.attr)}”是谁的？写成“该${s.noun({ kind: a.of })}的${s.attr(a.attr)}”。`,
  },
  'for-every': {
    ref: '3.25',
    en: (a) => `“${a.word}”: whole ones only, or in proportion? In proportion is written as a rate, “5 SGD per week × …”; for a number of things, write “1 SGD × the number of …”.`,
    zh: (a) => `“${a.word}”：满一个才算，还是按比例算？按比例就写成“5 SGD per week × …”；按件数算，就写“1 SGD × the number of …”。`,
  },
  tense: {
    ref: '1.13',
    en: (a, s) => `“${a.word}” says when it happened. Sentences here only say what is the case: “${s.example(a.pred)}”. If the time matters, make it an attribute, such as a date or an age.`,
    zh: (a, s) => `“${a.word}”说的是什么时候的事。这里的句子只说事情是什么样，用现在时：“${s.example(a.pred)}”。时间要紧的话，写成属性，例如日期、天数。`,
  },
  'has-what': {
    ref: '3.24',
    en: (a, s) => { const mine = s.relate(a); return `“has” does not say how the two are related. ${mine ? `Write the verb: “${mine}”.` : 'Write the verb (“places at least 3 orders”), or say it in the clause: “has at most 2 patients who stay in the ward”.'}`; },
    zh: (a, s) => { const mine = s.relate(a); return `“有”没有说清两者是什么关系。${mine ? `写出动词：“${mine}”。` : '写出动词（“提交至少 3 个订单”），或者在定语里说清：“有至多 2 个住在该病房的病人”。'}`; },
  },
  'other-prep': {
    ref: '3.325',
    en: (a, s) => `The verb was defined as “${s.verb(a.pred)}”. Write “${a.said}” here as well, not “${a.word}”.`,
    zh: (a, s) => `定义的动词是“${s.whole(a.pred)}”，这里也写“${a.said}”，不写“${a.word}”。`,
  },
  'answer-lost': {
    ref: '4.4',
    en: (a) => `Sentence ${a.no}, the question this answers, could not be read. Mend that one first; then this can be checked against it.`,
    zh: (a) => `这是在回答第 ${a.no} 句，可那个问题还没读懂。先改好它，这个回答才对得上。`,
  },
  'has-whose': {
    ref: '3.323',
    en: (a, s) => { const x = s.whose(a.c, a.who, a.must); return `Is it ${x.who} that has ${x.no ? 'none' : 'them'}, or ${x.no ? 'are there none at all' : 'is it all there are'}? For the first, ${x.mine ? `write “${x.mine}”` : 'write a verb that says how the two are related'}; for the second, ${x.world ? `“${x.world}”` : `write “${x.no ? '不存在' : '存在'}” for “${x.no ? '没有' : '有'}”`}.`; },
    zh: (a, s) => { const x = s.whose(a.c, a.who, a.must); return `这里的“${x.no ? '没有' : '有'}”没写是谁：是${x.who}${x.no ? '没有，还是哪里都没有' : '有，还是一共有'}？前一种${x.mine ? `写“${x.mine}”` : '要写出动词，说清两者是什么关系'}；后一种${x.world ? `写“${x.world}”` : `把“${x.no ? '没有' : '有'}”换成“${x.no ? '不存在' : '存在'}”`}。`; },
  },
  'has-who': {
    ref: '3.24',
    en: (a, s) => `Say first that there is one, then what it is like: “… has ${/^[aeiou]/i.test(s.attr(a.attr)) ? 'an' : 'a'} ${s.attr(a.attr)}”, and “the ${s.noun({ kind: a.of })}'s ${s.attr(a.attr)} is …”.`,
    zh: (a, s) => `先说有，再说它怎么样：“……有${s.attr(a.attr)}”，“该${s.noun({ kind: a.of })}的${s.attr(a.attr)}……”。`,
  },
  'needs-more': {
    ref: '3.24',
    en: (a, s) => `“${s.verb(a.pred)}” needs all its places filled: “${s.example(a.pred)}”. Here “${a.word} …” is missing.`,
    zh: (a, s) => `“${s.verb(a.pred)}”的每个位置都要填上：“${s.example(a.pred)}”。这里少了“${a.word} ……”。`,
  },
  'of-what': {
    ref: '4.002',
    en: (a) => `Whose “${a.word}”, and in what way? Say how the two are related${a.example ? `, for example “${a.example}”` : ''}.`,
    zh: (a) => `谁的“${a.word}”，两者是什么关系？写明白${a.example ? `，例如“${a.example}”` : ''}。`,
  },
  'one-sentence': {
    ref: '4.002',
    en: (a) => `One sentence says one thing. End it with a full stop instead of “${a.word}” and start another.`,
    zh: (a) => `一句话说一件事。把“${a.word}”换成句号，另起一句。`,
  },
  'comma-and': {
    ref: '4.002',
    en: () => 'Another half follows this comma. If the two hold together, write “, and …”. If it stands on its own, start a new sentence.',
    zh: () => '逗号后面又是半句话。和前面的一起成立，就写“，且……”；不是一回事，就另起一句。',
  },
  'not-asked': {
    ref: '6.5',
    en: () => 'To a question with “not” in it, “yes” means opposite things to different readers. Leave the “not” out, or ask “Is it so that … not …?”.',
    zh: () => '问句里带着否定，答“是”是说确实不，还是说其实是？中文和英文的习惯正好相反。去掉“不”“没有”再问，或者写“是否满足：……？”。',
  },
  'each-asks': {
    ref: '6.5',
    en: (a, s) => `Each ${s.noun(a.who)} has an answer of its own. Ask about one of them by name; for what they all share, ask “Which ${s.nouns(a.asked)} A are such that every ${s.noun(a.who)} … A?”.`,
    zh: (a, s) => `每个${s.noun(a.who)}都有自己的答案。一次问一个，叫出名字；要问大家共有的，写成“哪些${s.noun(a.asked)}甲使得每个${s.noun(a.who)}都……甲？”。`,
  },
  'one-value': {
    ref: '6.5',
    en: () => 'That has more than one answer. Ask for one at a time; to add them up, ask for “the sum of the …”.',
    zh: () => '这样问，答案不止一个。一次问一个；要加在一起，就问“……之和”。',
  },
  'write-sum': {
    ref: '3.25',
    en: (a) => `For “……${a.word}……之和”, add the two with a sign: “该订单的总额 + 该订单的费用”.`,
    zh: (a) => `“……${a.word}……之和”用加号写：“该订单的总额 + 该订单的费用”。`,
  },
  'one-all': {
    ref: '4.002',
    en: () => '“都” needs more than one thing in front of it: “每个……都”, “任何……都”, “小安和小博都”. With only one, leave it out.',
    zh: () => '“都”前面要不止一样东西：“每个……都”“任何……都”“小安和小博都”。只说一样东西，就去掉“都”。',
  },
  'say-is': {
    ref: '4.002',
    en: (a) => `“${a.word}” cannot stand alone here. Write “${a.full}”, as it was defined.`,
    zh: (a) => `“${a.word}”在这里单独说不成话，要照定义写成“${a.full}”。`,
  },
  'the-one': {
    ref: '3.3',
    en: (a, s) => (a.pl
      ? `“${a.word}”: all of them? Then write “every ${s.noun(a.noun)}”. To point back to one already mentioned, write “the ${s.noun(a.noun)}”.`
      : `“${a.word} …”: is there only one? If you mean each of them, write “every ${s.noun(a.noun)} …”; if you mean one in particular, give it a name.`),
    zh: (a, s) => (a.pl
      ? `“${a.word}”说的是全部吗？是就写“every ${s.noun(a.noun)}”；要指回前面说过的那一个，就写“the ${s.noun(a.noun)}”。`
      : `“${a.word} …”：只有一个吗？说的是每一个，就写“every ${s.noun(a.noun)} …”；说的是特定的一个，就给它起个名字。`),
  },
  'the-which': {
    ref: '3.3',
    en: (a, s) => `“${a.word}” describes it a second time. Point back with the noun alone, “the ${s.noun(a.noun)}”, or say it as a condition of its own.`,
    zh: (a, s) => `“${a.word}”把它又描述了一遍。指回去只用名词：“该${s.noun(a.noun)}”；要加条件，就单说一句。`,
  },
  'bare-noun': {
    ref: '4.002',
    en: (a, s) => `“${a.word}” needs a word in front that says which: “${s.a(a.noun)}”, “the ${s.noun(a.noun)}”, “every ${s.noun(a.noun)}”, “no ${s.noun(a.noun)}”, “at least 1 ${s.noun(a.noun)}”.`,
    zh: (a, s) => a.own
      ? `“${a.word}”要写明是哪些：${a.own}每个${s.noun(a.noun)}、${a.own}某${s.noun(a.noun)}、${a.own}至少 1 个${s.noun(a.noun)}；说的是全部，也可以写“${a.word}都……”。`
      : `“${a.word}”前面要写明是哪些：某${a.word === s.noun(a.noun) ? '' : '个'}${a.word}、该${s.noun(a.noun)}、每个${a.word}、任何${a.word}、至少 1 个${a.word}。`,
  },
  'bare-attr': {
    ref: '4.002',
    en: (a, s) => `Say whose “${a.word}”: “${a.whose ?? `the ${s.noun({ kind: a.of })}`}'s ${s.attr(a.attr)}”.`,
    zh: (a, s) => `要写明是谁的“${a.word}”：“${a.whose ? `${a.whose} ` : `该${s.noun({ kind: a.of })}`}的${s.attr(a.attr)}”。`,
  },
  passive: {
    ref: '4.002',
    en: (a, s) => `“${a.word}” leaves out who does it. Say it the other way round, for example “${s.example(a.pred)}”; if nobody does, start with “no …”.`,
    zh: (a, s) => `“${a.word}”没说是谁做的。换个方向说，例如“${s.example(a.pred)}”；没有人做，就用“no …”开头。`,
  },
  'unless-two': {
    ref: '3.25',
    en: () => 'There are two conclusions, and “unless” could cover both or only the last. For both, put it first (“Unless …, … and …”); for the last, write one sentence for each.',
    zh: () => '前面有两个结论，“除非”是两个都管，还是只管后一个？两个都管，把它放在最前面（“除非……，否则……”）；只管后一个，各写一句。',
  },
  'two-in-one': {
    ref: '3.25',
    en: () => 'These are two rules in one sentence. Give each its own full stop.',
    zh: () => '这是两条规则写在了一句话里，请分成两句。',
  },
  'not-doable': {
    ref: '4.023',
    en: () => 'I can do a thing or leave it; this leaves open which. Say exactly what to do.',
    zh: () => '事情只能做或者不做，这句话没有说死。请说清楚到底做什么。',
  },

  // 整篇
  'needs-itself': {
    ref: '3.333',
    en: (a, s) => `This rule needs the ${s.attr(a.attr)} before it can say what the ${s.attr(a.attr)} is. Start from what the ${s.attr(a.attr)} is worked out from, one rule for each case: “If … is at most …, then …”, “If … is more than …, then …”.`,
    zh: (a, s) => `要先知道${s.attr(a.attr)}，这条规则才定得出${s.attr(a.attr)}。从算出${s.attr(a.attr)}的那些数说起，每种情形写一条：“如果……不超过……，则……”，“如果……超过……，则……”。`,
  },
  paradox: {
    ref: '3.332',
    en: (a) => `${q(a.word)} rests on its own denial (sentence${String(a.nos).includes(',') ? 's' : ''} ${a.nos}). A sentence cannot speak about itself.`,
    zh: (a) => `${q(a.word)}的成立要靠它自己不成立（第 ${a.nos} 句）。一句话不能谈论它自己。`,
  },
  'and-or-mix': {
    ref: '5.461',
    en: () => 'Which goes first, “and” or “or”? Put brackets around what belongs together, or list the conditions one by one.',
    zh: () => '“且”和“或”哪个先算？把先算的括起来，或者把条件逐条列出。',
  },
  'only-said': {
    ref: '3.251',
    en: (a) => (a.logic ? 'This reading has no wording here yet, so it is shown in signs. Say it in more than one sentence.' : 'This only explains the meaning and cannot be written as it stands: a command has to say which ones.'),
    zh: (a) => (a.logic ? '这种读法一句话还说不出来，先用记号写着。要说这个意思，分成几句。' : '这只是说明意思，不能照抄：吩咐里要说清是哪几个。'),
  },
  internal: {
    ref: '3.343',
    en: (a) => `I could not say this again in ${a.lang === 'zh' ? 'Chinese' : 'English'} without changing it. Please report it.`,
    zh: (a) => `这句话没法原样用${a.lang === 'zh' ? '中文' : '英文'}再说一遍。请把它报告给作者。`,
  },
};

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function have(a: Args, s: Show): string {
  const list = (a.have as { noun: Noun; letter?: string }[] | undefined) ?? [];
  if (!list.length) return '';
  const names = list.map((r) => (s.lang === 'en' ? (r.letter ? `${s.noun(r.noun)} ${r.letter}` : s.a(r.noun)) : r.letter ? `${s.noun(r.noun)} ${r.letter}` : `某${s.noun(r.noun)}`));
  return s.lang === 'en' ? ` So far there is ${names.join(', ')}.` : `目前引出的有：${names.join('、')}。`;
}

export function explain(f: Fault, lex: Lexicon, lang: Lang): { text: string; ref: string } {
  const t = TEXTS[f.code];
  if (!t) throw new Error(`no text for ${f.code}`);
  const text = t[lang](f.args, new Show(lex, lang));
  return { text: lang === 'zh' ? pangu(text) : text, ref: t.ref };
}

export { TRAPS };

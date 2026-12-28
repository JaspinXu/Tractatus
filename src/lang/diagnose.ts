/**
 * 读不懂的句子，毛病出在哪里。
 *
 * 文法只知道读到哪里接不下去；这里一条一条去找缘故：易歧义的词、没定义的词、名词前面少了“某”、
 * 说惯了却有两说的句式……每一条都说清该怎么写。都不是，才说“这里本来可以接什么”。
 */
import { inflections } from './en.ts';
import { Fault } from './fault.ts';
import { past, third } from './forms.ts';
import type { Ctx } from './grammar.ts';
import type { Lexicon, Pred } from './lexicon.ts';
import { Look } from './look.ts';
import { numberEn, numberZh } from './numerals.ts';
import { join, lex as lexWords, ODD, pieces, type Tok } from './text.ts';
import { IDIOMS, TRAPS, WHETHER, type Trap } from './traps.ts';
import type { Id, Lang, Noun, NP, Op } from './types.ts';
import { pangu } from './zh.ts';

type Check = (x: Look) => Fault | undefined;

// ── 两种语言都查的 ─────────────────────────────────────────────────────

/** 03/04/2026：哪个是月份？1,234、1.000：在有些国家是另一个数。 */
const oddNumber: Check = (x) => {
  const { toks } = x;
  for (let i = 0; i < toks.length - 2; i++) {
    const mark = toks[i + 1].raw;
    if (toks[i].k !== 'num' || (mark !== '/' && mark !== ',')) continue;
    let j = i;
    while (toks[j + 1]?.raw === mark && toks[j + 1].a === toks[j].b && toks[j + 2]?.k === 'num' && toks[j + 2].a === toks[j + 1].b) j += 2;
    if (j > i) return new Fault(mark === '/' ? 'odd-date' : 'odd-number', { word: x.text(i, j + 1) }, i);
  }
  // 10 000：有些国家用空格分千位
  const gap = toks.findIndex((t, i) => t.k === 'num' && /^\d{1,3}$/.test(t.raw) && toks[i + 1]?.k === 'num' && /^\d{3}$/.test(toks[i + 1].raw) && toks[i + 1].a === t.b + 1);
  if (gap >= 0) return new Fault('odd-number', { word: x.text(gap, gap + 2), space: true }, gap);
  const odd = toks.findIndex((t) => ODD.test(t.raw));
  return odd < 0 ? undefined : new Fault('odd-number', { word: toks[odd].raw, dot: true }, odd);
};

/** 必须……吗？ */
const askMust: Check = (x) => (x.end === '?' && x.find(...x.pick(['must'], ['必须', '不得'])) >= 0 ? new Fault('ask-must') : undefined);

/** 必须为 O1 退款：谁必须？ */
const whoMust: Check = (x) => {
  const at = x.find(...x.pick(['must'], ['必须', '不得']));
  if (at < 0 || x.c.far < at || (at && ![',', ':', 'then', 'and', '则', '且', '就', '么'].includes(x.toks[at - 1].s))) return undefined;
  const next = at + x.pick(1, 2);
  const you = x.reach(x.put(at, x.pick('you', '你'))) === Infinity;
  const verb = x.verbs().some((p) => { const w = x.head(p); return !!w && x.has(next, w); });
  return you || verb ? new Fault('who-must', { word: x.text(at, next), you }, at) : undefined;
};

/** every customer A who …：every 后面不带字母。 */
const everyLetter: Check = (x) => {
  const at = x.find(x.pick('every', '每个'));
  if (at < 0 || ['for', 'and', '于', '对', '和'].includes(x.toks[at - 1]?.s)) return undefined;
  const letter = (t?: Tok) => !!t && (x.en ? /^[A-Z]$/.test(t.raw) : /^[甲乙丙丁戊己庚辛]$/.test(t.s));
  const h = [0, 1, 2].flatMap((k) => x.nouns(at + x.pick(1, 2) + k)).find((y) => letter(x.toks[y.i]));
  return h && x.c.far >= h.i ? new Fault('every-letter', { noun: h.v, letter: x.toks[h.i].raw }, at) : undefined;
};

/** 超过 3 个订单是写明了的；超过 100 新元的订单还没有。 */
const COUNTS = ['至少', '至多', '恰好', '超过', '少于', '多于', '不超过', '不少于', '不到'];
/** 从 i 起是“至少 2 个”；返回它后面是第几个记号。 */
const limit = (x: Look, i: number): number => {
  const n = Math.max(...x.pick(['at least', 'at most', 'more than', 'fewer than', 'less than', 'no more than', 'no fewer than'], COUNTS).map((w) => x.starts(i, w)));
  return n && x.toks[i + n]?.k === 'num' ? i + n + (!x.en && x.toks[i + n + 1]?.s === '个' ? 2 : 1) : 0;
};
/** 至少 2 个且至多 5 个订单；提交超过 5 个订单或超过 2 个延误的订单：后一个数前面少了动词。 */
const counts: Check = (x) => {
  const { toks, c } = x;
  for (let i = 0; i < toks.length; i++) {
    const a = limit(x, i);
    if (!a) continue;
    const b = [',', 'and', 'but', '且', '但'].includes(toks[a]?.s) ? [a + 1, a + 2].find((j) => limit(x, j)) : undefined;
    const h = b && x.nouns(limit(x, b))[0];
    if (h && c.far >= a - 1 && c.far <= h.i + 3) return new Fault('two-counts', { first: x.text(i, a), second: x.text(b, limit(x, b)), noun: x.text(limit(x, b), h.i) }, i);
    const n = ['or', 'and', '或', '且', '和'].includes(toks[i - 1]?.s) ? x.nouns(a)[0] : undefined;
    if (!n || c.far < i - 1 || (c.far > a && !x.atEnd)) continue;
    const said = (p: Pred) => toks.findLastIndex((t, k) => k < i && (x.en ? inflections(x.L.verb(p, 'en')).includes(t.s) : !!x.head(p) && x.has(k, x.head(p)!)));
    const pred = x.verbs().filter((p) => p.places.length > 1 && said(p) >= 0).sort((p, q) => said(q) - said(p))[0];
    if (pred) return new Fault('say-verb', { pred: pred.id, noun: n.v }, i - 1);
  }
  return undefined;
};

/** 批准 O1、Do not approve O1：批准是员工做的事，不是你做的。 */
const notYours: Check = (x) => {
  const { toks, L } = x;
  // 吩咐从哪里开始：句首，或者“则”“且”后面
  const starts = [0, ...toks.flatMap((_, i) => x.pick(['then', 'and', ','], ['则', '且', ',']).filter((w) => x.has(i, w)).map(() => i + 1))];
  for (const from of starts) {
    // 不得提交 O1 或推荐小安且提交 O2：前面有“或”，毛病是先算哪个
    const open = toks.slice(0, from).findLastIndex((t) => [',', '则', 'then'].includes(t.s));
    if (from && toks[from - 1].s !== ',' && toks.slice(open + 1, from).some((t) => ['或', 'or'].includes(t.s))) return new Fault('and-or-mix', {}, from - 1);
    let at = from;
    for (const w of x.pick(['please', 'do not'], ['请', '不要', '不得', '不可', '禁止'])) at += x.starts(at, w);
    for (const p of x.verbs()) {
      const [who] = p.places;
      const word = x.head(p);
      if (p.action || p.places.length < 2 || who.k !== 'obj' || !word || !x.has(at, word)) continue;
      // 补上是谁就读得通，缺的就是“谁”
      const noun = L.noun(L.kinds.get(who.kind)!, x.lang).sg;
      if (x.reach(x.put(from, x.pick(`every ${noun} must`, `每个${noun}必须`), [...toks.slice(0, from), ...toks.slice(at)])) === Infinity) return new Fault('not-yours', { word: x.text(at, at + x.starts(at, word)), who: { kind: who.kind }, pred: p.id }, at);
    }
  }
  return undefined;
};

/** 任何订单的总额之和：一张订单只有一个总额，没有东西可加。 */
const sumEach: Check = (x) => {
  const sum = x.en ? -1 : x.find('之和');
  const at = x.toks.findLastIndex((_, i) => i < sum && x.has(i, '每个', '任何', '某'));
  if (at < 0) return undefined;
  const n = Math.max(...['每个', '任何', '某个', '某'].map((w) => x.starts(at, w)));
  // 去掉它就读得下去
  return x.reach([...x.toks.slice(0, at), ...x.toks.slice(at + n)]) > x.c.far ? new Fault('sum-each', { word: x.text(at, at + n), rest: x.text(at + n, sum + 2) }, at) : undefined;
};

/** 每个订单的总额与费用之和 */
const writeSum: Check = (x) => {
  const at = x.en ? -1 : x.toks.findIndex((t, i) => ['和', '与'].includes(t.s) && x.attrs(i + 1).some((h) => x.has(h.i, '之和')));
  return at >= 0 && x.far >= at - 1 ? new Fault('write-sum', { word: x.toks[at].raw }, at) : undefined;
};

/** O1 的总额或费用超过……：分开说。 */
const eachApart: Check = (x) => {
  const at = x.toks.findIndex((t, i) => i <= x.far + 1 && ['和', '与', '或', 'and', 'or'].includes(t.s) && !!x.attrBefore(i) && x.attrs(i + 1).length > 0);
  return at < 0 ? undefined : new Fault('each-apart', { a: x.attrBefore(at)!.v, b: x.attrs(at + 1)[0].v, or: ['或', 'or'].includes(x.toks[at].s) }, at);
};

/** if O1 is late or O2、不得是会员或小博：是说它就是 O2，还是说 O2 也延误？ */
const bareIs: Check = (x) => {
  const { toks, L } = x;
  for (const [i, t] of toks.entries()) {
    if (!['or', 'and', '或'].includes(t.s) || !i) continue;
    const name = L.nameWords(toks, i + 1).find((h) => [',', 'then', 'unless', '则', undefined].includes(toks[h.i]?.s));
    if (!name) continue;
    const said = [...L.preds.values()].find((p) => p.places.length === 1 && L.verb(p, x.lang).parts.some((y) => 'lit' in y && !!y.lit && pieces(y.lit.replace(/^(?:be|是)\s*/, '').replace(/的$/, '')).at(-1)?.toLowerCase() === toks[i - 1].s));
    if (said) return new Fault('bare-is', { name: name.v, word: t.raw, prop: said.id }, i);
  }
  return undefined;
};

/** 分条的一项末尾写了句号，后面的就接不上了。 */
const listStop: Check = (x) => {
  const { toks } = x;
  if (toks[0].k === 'bullet') return new Fault('list-stop', {}, 0);
  const cut = toks.some((t) => t.k === 'bullet') && ['if', '如'].includes(toks[0].s) && !toks.some((t) => ['then', '则', '那'].includes(t.s));
  return cut ? new Fault('list-stop', {}, toks.length - 1) : undefined;
};

/** Is O1 not late or damaged? 问哪些、问多少的，带“不”没关系。 */
const notAsked: Check = (x) => (x.en && x.end === '?' && !['which', 'how', 'what', 'who', 'why'].includes(x.toks[0].s) && x.find('not') >= 0 ? new Fault('not-asked', {}, x.find('not')) : undefined);

/** Refund O1 if O2 is late and thank Ann、则感谢小安或为 O1 退款：后面这半句吩咐归谁管？ */
const conduct: Check = (x) => {
  const does = (i: number) => x.verbs().some((p) => p.action && !!x.head(p) && x.has(i, x.head(p)!));
  const at = x.toks.findIndex((t, i) => i > 0 && (x.atEnd || x.near(i)) && ['and', 'or', '或', '者'].includes(t.s) && does(i + 1));
  if (at < 0) return undefined;
  if (x.toks[at].s !== 'and') return new Fault('or-do', {}, at);
  return x.toks.slice(0, at).some((t) => ['if', 'unless'].includes(t.s)) ? new Fault('and-do', { word: x.text(at + 1, at + 3) }, at) : undefined;
};

/** 小王有权限、小王在休假：定义的是“是有权限的”。 */
const sayHas: Check = (x) => {
  for (const p of x.en ? [] : x.verbs()) {
    const inner = /^是([有在].+)的$/.exec(x.head(p) ?? '')?.[1];
    const at = inner ? x.toks.findIndex((_, i) => x.near(i, 2) && x.has(i, inner) && x.toks[i - 1]?.s !== '是') : -1;
    if (at >= 0) return new Fault('say-is', { word: inner!, full: x.head(p)! }, at);
  }
  return undefined;
};

/** must have a sponsor who is active、必须有活跃的担保人：先说有，再说那一位怎么样。 */
const hasWho: Check = (x) => {
  const { toks } = x;
  for (let i = 0; i < toks.length; i++) {
    if (x.en) {
      const h = ['has', 'have'].includes(toks[i].s) && ['a', 'an'].includes(toks[i + 1]?.s) ? x.attrs(i + 2)[0] : undefined;
      if (h && ['who', 'that', 'whose', 'which', 'with'].includes(toks[h.i]?.s) && x.near(h.i, 1, 2)) return new Fault('has-who', { attr: h.v, of: x.L.attrs.get(h.v)!.of }, i);
      continue;
    }
    // 有活跃的担保人、有超过 0 元的押金：“有”和属性之间隔着“……的”
    if (toks[i].s !== '有' || !(x.atEnd || x.near(i, 8, 2))) continue;
    const of = toks.findIndex((t, j) => j > i + 1 && j < i + 14 && t.s === '的' && !toks.slice(i, j).some((y) => y.s === ','));
    const amount = of > 0 && toks.slice(i, of).some((t) => t.k === 'num');
    const attr = of > 0 ? x.attrs(of + 1).find((h) => amount || x.L.attrs.get(h.v)!.type.k === 'obj') : undefined;
    if (attr) return new Fault('has-who', { attr: attr.v, of: x.L.attrs.get(attr.v)!.of }, i);
    if (amount && x.isStrange(of + 1)) {
      let j = of + 1;
      while (x.isStrange(j)) j++;
      const at = toks.findIndex((t, k) => k > i && t.k === 'num');
      const owner = [0, 1, 2, 3].map((k) => x.kindBefore(i - k)).find(Boolean);
      return new Fault('undefined', { word: x.text(of + 1, j), ...(owner && { attr: { of: owner, unit: x.L.unitWords('zh', toks, at + 1)[0]?.v } }) }, of + 1);
    }
  }
  return undefined;
};

/** Ann must not work a shift：定义里说的是 work a shift on a date，还差一截。 */
const needsMore: Check = (x) => {
  // 半句话在哪里收尾
  const ends = !x.en ? [] : [...x.toks.keys(), x.toks.length].filter((i) => i > 1 && i <= (x.atEnd ? Infinity : x.far + 1) && (i === x.toks.length || [',', 'then', 'unless', 'and', 'or', 'may', 'must', 'is', 'are'].includes(x.toks[i].s)));
  for (const p of ends.length ? x.verbs() : []) {
    if (p.places.length < 3) continue;
    const [first, , ...rest] = x.L.verb(p, 'en').parts;
    const words = 'lit' in first ? inflections(x.L.verb(p, 'en')) : [];
    const verb = x.toks.findIndex((t) => words.includes(t.s));
    if (verb < 0) continue;
    const tail = rest.map((y) => ('lit' in y ? y.lit : { date: '2026-01-01', num: '1', text: '“x”', obj: '' }[p.places[y.slot].k] || `an ${x.L.noun(x.L.kinds.get((p.places[y.slot] as { kind: Id }).kind)!, 'en').sg}`));
    for (const at of ends.filter((i) => i > verb)) for (let k = rest.length - 1; k >= 0; k--) {
      const next = rest[k];
      if ('lit' in next && x.reach(x.put(at, tail.slice(k).join(' '))) === Infinity) return new Fault('needs-more', { word: next.lit, pred: p.id }, at - 1);
    }
  }
  return undefined;
};

/** 每个公司的负债 + 该公司的或有负债都必须……：算式里说不开“每个”。 */
const sumEvery: Check = (x) => {
  const at = x.toks.findIndex((_, i) => i <= x.far && x.has(i, ...x.pick(['every', 'any', 'no'], ['每个', '任何'])));
  if (at < 0 || !x.toks.slice(at, x.far).some((t, i) => t.k !== 'bullet' && x.has(at + i, ...SIGNS))) return undefined;
  const n = [1, 2, 3].flatMap((k) => x.nouns(at + k))[0];
  return n ? new Fault('quantified-sum', { noun: n.v }, at) : undefined;
};

/** 说惯了、这里却读不出唯一意思的说法。要就在读不下去的地方附近，才怪得到它。 */
const idiom: Check = (x) => {
  const { toks, c } = x;
  const from: number[] = [];
  let said = '';
  for (const t of toks) {
    from.push(said.length);
    said += (t.k === 'text' ? '“”' : t.raw === '、' ? '、' : t.s) + x.pick(' ', '');
  }
  if (x.end === '?') said += '?';
  const span = ([a, b]: [number, number]) => [from.findLastIndex((y) => y <= a), from.findLastIndex((y) => y < b) + 1] as const;
  // “和解协议”里的“和”是那个词的一部分
  const inWord = (a: number, b: number) => !x.en && toks.some((_, k) => k >= a - 8 && k <= a && k + x.known(k) >= b && x.known(k) > b - a);
  for (const trap of IDIOMS[x.lang]) for (const m of said.matchAll(new RegExp(trap.re, 'dg'))) {
    const [i, j] = span([m.index, m.index + m[0].trimEnd().length]);
    if (!x.atEnd && (c.far < i - 1 || c.far > j + 1)) continue;
    // 里面还有没定义的词，那才是头一个毛病
    if (toks.some((t, k) => k >= i && k < j && x.isStrange(k) && !trap.re.source.includes(t.s))) continue;
    const at = m.indices!.groups?.at;
    const [a, b] = at ? span(at) : [i, j];
    if (at && inWord(a, b)) continue;
    return new Fault('phrase', { word: x.text(a, b), trap }, a);
  }
  return undefined;
};

/** 以下至少 2 项成立、at least 2 of these hold：分条列出只有三种开头。 */
const listHead: Check = (x) => {
  const at = x.find(...x.pick(['of these'], ['以下']));
  if (at < 0 || !x.toks.some((t, i) => i > at && t.s === ':') || !x.toks.some((t) => t.k === 'bullet')) return undefined;
  const known = x.en ? ['any of these', 'all of these', 'none of these'].some((w) => x.has(at - 1, w)) : x.phrase(at) > 2;
  return known ? undefined : new Fault('list-head', {}, at);
};

/** 每个满足以下任一项的订单：分条的条件不能塞进定语里。 */
const listPlace: Check = (x) => {
  const at = x.find(...x.pick(['any of these', 'all of these', 'none of these'], ['以下任', '以下各', '以下条件', '以下几']));
  return at > 0 && x.c.far <= at + 3 && !['if', 'unless', 'that', '果', '非', ',', ':', '则'].includes(x.toks[at - 1].s) ? new Fault('list-place', {}, at) : undefined;
};

const SIGNS = ['+', '-', '*', '/', 'plus', 'minus', 'times', 'divided by', '加', '减', '乘以', '除以'];
/** - 小安提交 O1 或：一项末尾带着“或”。项与项怎么连，开头已经说了。 */
const strayJoin: Check = (x) => {
  const at = x.toks.findIndex((t, i) => ['且', '或', 'and', 'or'].includes(t.s) && x.toks[i + 1]?.k === 'bullet');
  return at < 0 ? undefined : new Fault('list-join', { word: x.toks[at].raw }, at);
};

/** 加 1 新元减 2 新元、加 10 新元的 3 倍：先算哪个？ */
const mixedSum: Check = (x) => {
  const { toks, far } = x;
  const sign = (i: number) => x.has(i, ...SIGNS);
  const before = toks.slice(0, far).some((_, i) => sign(i));
  if (sign(far) && (before || toks.slice(0, far).some((t) => ['%', ...x.pick(['half', 'twice'], ['倍'])].includes(t.s)))) return new Fault('mixed-sum', {}, far);
  // O3 的总额减 O1 的总额和 O2 的总额之和
  if (!x.en && before && ['和', '与'].includes(toks[far].s) && x.find('之和') > far) return new Fault('mixed-sum', {}, far);
  const share = (i: number) => (toks[i + 1]?.k === 'num' && ['倍', '%'].includes(toks[i + 2]?.s)) || x.has(i + 1, '一半');
  const more = !x.en && ((toks[far].s === '的' && share(far)) || share(far - 1) || toks[far].s === '倍' || toks[far - 1]?.s === '倍');
  return more && before ? new Fault('mixed-sum', {}, far) : undefined;
};

/** 一句话说一件事。 */
const oneSentence: Check = (x) => (x.toks[x.far].s === ';' ? new Fault('one-sentence', { word: x.toks[x.far].raw }, x.far) : undefined);

/** “则为该订单退款，感谢小安”：逗号后面是另一个结论，少了“且”。 */
const commaAnd: Check = (x) => {
  for (let i = x.far; i > 0; i--) if (x.toks[i].s === ',' && x.reach(x.put(i + 1, x.pick('and', '且'))) === Infinity) return new Fault('comma-and', {}, i);
  return undefined;
};

/** “高于 100 新元低于 200 新元”：两个条件之间少了“且”。 */
const sayAnd: Check = (x) => {
  const { toks, far } = x;
  const and = x.pick('and', '且');
  for (let i = Math.min(far + 1, toks.length - 1); i > 0 && i >= far - 1; i--) {
    if (toks[i - 1].s !== ',' && x.reach(x.put(i, and)) === Infinity) return new Fault('say-and', { word: x.text(i, i + x.pick(3, 6)) }, i);
  }
  return undefined;
};

/** 订单 O1、order O1：名字前面不用再说它是什么。 */
const nounName: Check = (x) => {
  for (let i = Math.max(1, x.far - 1); i <= x.far + 1 && i < x.toks.length; i++) {
    const name = x.L.nameWords(x.toks, i)[0];
    const noun = name && x.nounBefore(i);
    if (noun && x.toks[i - 1].s !== 'the' && x.L.isa(x.L.names.get(name.v)!.kind, noun.v.kind)) return new Fault('noun-name', { word: x.text(i, name.i) }, i);
  }
  return undefined;
};

/** every order that is late and O1：两样东西共用一个动词，O1 归谁就看不清了。 */
const alsoName: Check = (x) => {
  const at = x.en ? x.toks.findIndex((t, i) => ['and', 'or'].includes(t.s) && x.L.nameWords(x.toks, i + 1).some((h) => [undefined, ',', 'then'].includes(x.toks[h.i]?.s)) && (x.atEnd || x.near(i))) : -1;
  return at > 0 ? new Fault('phrase', { word: x.text(at, x.L.nameWords(x.toks, at + 1)[0].i), trap: ONE_EACH }, at) : undefined;
};

/** O1's buyer who is a member：已经是确定的一个，不用再说是哪一个。 */
const relOnOne: Check = (x) => {
  const { toks, L } = x;
  const at = x.en ? toks.findIndex((t, i) => i > 0 && x.near(i) && ['who', 'that', 'which', 'whose'].includes(t.s) && (toks.some((_, k) => k < i && L.nameWords(toks, k).some((h) => h.i === i)) || (!!x.attrBefore(i) && !['a', 'an', 'every', 'no', 'any'].includes(toks[i - 2]?.s)))) : -1;
  return at > 0 ? new Fault('rel-on-one', { word: x.text(at, at + 3) }, at) : undefined;
};

/** every buyer of …、每个是会员的买家：买家是订单的一个属性，不是一种事物。 */
const attrKind: Check = (x) => {
  const { toks, L } = x;
  const led = (i: number) => {
    const before = toks[i - 1].s;
    if (x.en) return ['a', 'an', 'every', 'no', 'any'].includes(before) && !['has', 'have'].includes(toks[i - 2]?.s);
    return ['个', '某', '何'].includes(before) || (before === '的' && !x.nounBefore(i - 1) && toks.slice(0, i).some((t) => t.s === '每' || t.s === '某'));
  };
  // 理赔有保单，保单自己也是一种事物：“每个保单”没有毛病
  const at = toks.findIndex((_, i) => i > 0 && x.near(i, 3) && x.attrs(i).some((h) => L.attrs.get(h.v)!.type.k === 'obj') && !x.nouns(i).length && led(i));
  if (at < 0) return undefined;
  const attr = L.attrs.get(x.attrs(at)[0].v)!;
  return new Fault('attr-kind', { attr: attr.id, of: attr.of, type: attr.type }, at);
};

/** 顾客的订单、a customer's order、an order of Ann：订单不是顾客的属性，得说明白两者是什么关系。 */
const ofWhat: Check = (x) => {
  const { toks, L, far } = x;
  const kinds = (k: number) => [...x.nouns(k).map((h) => ({ k, i: h.i, kind: h.v.kind })), ...L.nameWords(toks, k).map((h) => ({ k, i: h.i, kind: L.names.get(h.v)!.kind }))];
  // the order of Ann、every order from Ann、every order by Ann
  const of = x.en ? toks.findIndex((t, i) => ['of', 'from', 'by', 'for'].includes(t.s) && x.near(i) && !!x.nounBefore(i)) : -1;
  if (of > 0) {
    const { kind } = x.nounBefore(of)!.v;
    const owner = kinds(['a', 'an', 'the', 'every'].includes(toks[of + 1]?.s) ? of + 2 : of + 1)[0];
    if (owner) return new Fault('of-what', { word: L.noun(L.kinds.get(kind)!, 'en').sg, example: x.joins(owner.kind, kind) }, of);
  }
  // Whose order is late? 人和订单是什么关系？
  const whose = x.starts(0, x.pick('whose', '谁的'));
  const asked = whose ? x.nouns(whose)[0] : undefined;
  if (asked) return new Fault('of-what', { word: x.text(whose, asked.i), example: [...L.kinds.keys()].filter((k) => L.animate(k)).map((k) => x.joins(k, asked.v.kind)).find(Boolean) }, 0);
  const thing = toks[far - 1]?.s === x.pick("'s", '的') ? L.nouns(x.lang, 'sg', toks, far)[0] : undefined;
  const owner = thing && toks.slice(0, far - 1).flatMap((_, k) => kinds(k)).find((h) => h.i === far - 1);
  if (!owner) return undefined;
  // “提交订单的顾客”“提交损坏订单的顾客”：“订单”是“提交”的宾语，只是前面少了“某”
  if (!x.en && [0, 1, 2, 3, 4, 5, 6].some((k) => k <= owner.k && x.reach(x.put(owner.k - k, '某')) > x.c.far + 1)) return undefined;
  return new Fault('of-what', { word: join(toks.slice(far, thing.i)), example: x.joins(owner.kind, thing.v.kind) }, far);
};

/** every paid order、已付款的订单：已付款是状态的一种取值，不是订单的一种样子。 */
const valueWord: Check = (x) => {
  const { toks, L } = x;
  for (let i = 0; i < toks.length; i++) for (const h of x.near(i, 6, 3) ? L.nameWords(toks, i) : []) {
    const kind = L.names.get(h.v)!.kind;
    const noun = L.kinds.get(kind)!.values && (x.en ? toks[i - 1]?.s !== 'is' : toks[h.i]?.s === '的' && !x.has(i - 1, '是')) ? L.nouns(x.lang, 'sg', toks, h.i + x.pick(0, 1)).concat(x.en ? L.nouns('en', 'pl', toks, h.i) : [])[0] : undefined;
    const attr = noun && [...L.attrs.values()].find((a) => L.isa(noun.v.kind, a.of) && a.type.k === 'obj' && a.type.kind === kind);
    if (attr) return new Fault('say-attr', { attr: attr.id, of: attr.of }, i);
  }
  return undefined;
};

const DETERMINERS = ['某', '该', '每', '任何', '没有', '不是每个', '哪些', '哪个', '多少', '一个', '对于'];
/** “批准延误的订单的员工”里，紧跟着“批准”的是订单，不是员工：看动词的宾语要的是哪一种东西。 */
function object(x: Look, i: number, toks: Tok[]): number | undefined {
  const at = new Look({ ...x.c, toks } as Ctx, x.L, x.src, x.lang, x.end);
  for (const p of x.verbs()) {
    const [verb, slot] = x.L.verb(p, 'zh').parts;
    if (!('lit' in verb) || !slot || !('slot' in slot) || !at.has(i - pieces(verb.lit).length, verb.lit)) continue;
    const want = p.places[slot.slot];
    // 推荐不是会员的顾客：“会员”后面还有“的”，要的是顾客
    // 执飞航班的机长都必须签收该航班：要的是“执飞”后面那个，不是句子后半截的
    const stop = toks.findIndex((t, k) => k > i && (t.s === ',' || at.has(k, '必须', '不得', '都', '则')));
    const find = (last: boolean) => toks.findIndex((_, k) => k >= i && k < (stop < 0 ? i + 12 : Math.min(stop, i + 12)) && want.k === 'obj' && at.nouns(k).some((h) => x.L.isa(h.v.kind, want.kind) && (!last || toks[h.i]?.s !== '的')));
    const k = find(true) >= 0 ? find(true) : find(false);
    if (k >= 0) return k;
  }
  return undefined;
}
/**
 * 名词前面少了“某、该、每个”，属性前面少了“谁的”，是初学的人最常犯的错。
 * 补上试试：补了就能整句读通，毛病就出在这里。
 */
const missing: Check = (x) => {
  const { L, lang, src, c } = x;
  let toks = c.toks;
  let far = c.far;
  let first: Fault | undefined;
  for (let round = 0; round < 4; round++) {
    let best: { far: number; toks: Tok[]; fault: Fault; i: number; good: boolean } | undefined;
    const here = new Look({ ...c, toks } as Ctx, L, src, lang, x.end);
    for (let i = Math.max(0, far - 14); i <= Math.min(far, toks.length - 1); i++) {
      // 刚补上去的、前面已经写明的，不用再补
      if (toks[i].b === toks[i].a || (!x.en && (toks[i].s === '个' || here.has(i, ...DETERMINERS) || (limit(here, i) && toks[limit(here, i) - 1].s === '个')))) continue;
      const upTo = (j: number) => src.slice(toks[i].a, toks[j - 1].b);
      const tries: [string, () => Fault][] = [];
      const own = here.attrs(i)[0];
      const bare = (): void => {
        if (!own) return;
        const { id, of } = L.attrs.get(own.v)!;
        const whose = L.noun(L.kinds.get(of)!, lang).sg;
        // 前面说的是 O1，就补 O1 的
        const [name] = toks.slice(0, i).flatMap((_, k) => L.nameWords(toks, k).filter((h) => L.isa(L.names.get(h.v)!.kind, of)).map((h) => src.slice(toks[k].a, toks[h.i - 1].b))).reverse();
        tries.push([x.pick(`the ${whose}'s`, `该${whose}的`), () => new Fault('bare-attr', { word: upTo(own.i), attr: id, of, whose: name })]);
      };
      // 又是属性又是一种事物的（保单），先当作事物；状态是列举出来的，说的总是谁的状态
      const thing = here.nouns(i).some((h) => !L.kinds.get(h.v.kind)!.values);
      if (!thing) bare();
      // 名词可能带着定语：“批准损坏的订单”“refund late orders”，补在定语前面
      if (x.en) {
        const [h] = [0, 1, 2, 3].flatMap((k) => (['sg', 'pl'] as const).flatMap((n) => L.nouns('en', n, toks, i + k).map((h) => ({ ...h, n }))));
        if (h) for (const d of h.n === 'pl' ? ['no', 'any', 'at least 2'] : ['a', 'the']) tries.push([d, () => new Fault('bare-noun', { word: upTo(h.i), noun: h.v })]);
      } else {
        // 损坏的订单的买家是会员：要补的是“损坏的订单”，不是“是”后面的“会员”
        const stop = toks.findIndex((t, k) => k > i && t.k === 'han' && (x.has(k, '必须', '不得') || (['是', '都'].includes(t.s) && toks[k - 1].s !== '的' && toks[k - 1].s !== '不')));
        const near = (k: number) => k >= i && k < i + 12 && (stop < 0 || k < stop);
        const front = toks.findIndex((_, k) => near(k) && here.nouns(k).some((h) => toks[h.i]?.s !== '的' || k === i));
        const n = object(x, i, toks) ?? (front >= 0 ? front : toks.findLastIndex((_, k) => near(k) && here.nouns(k).length > 0));
        const h = n >= 0 ? here.nouns(n)[0] : undefined;
        // 小安提交的订单：定语里有自己的主语，“每个”说在后面才顺口
        const lead = n > i && toks[n - 1].s === '的' && (L.nameWords(toks, i).length || here.nouns(i).length) ? upTo(n) : undefined;
        // 每个推荐会员的顾客：没写明是哪些的是“会员”，不是“会员的顾客”
        const prop = i > 0 ? here.nouns(i).find((y) => y.v.prop && toks[y.i]?.s === '的') : undefined;
        if (h) for (const d of ['某', '任何', ...(toks[i - 1]?.s === '有' ? ['至少 1 个'] : [])]) tries.push([d, () => (prop ? new Fault('bare-noun', { word: upTo(prop.i), noun: prop.v }) : new Fault('bare-noun', { word: upTo(h.i), noun: h.v, own: lead }))]);
      }
      if (thing) bare();
      for (const [d, fault] of tries) {
        const next = x.put(i, d, toks);
        const got = x.reach(next) - (next.length - toks.length);
        // 两处都补得通时，挑补完之后意思也说得通的那一处
        const good = got === Infinity && x.sound(next);
        if (got > (best?.far ?? far) || (good && !best?.good)) best = { far: got, toks: next, fault: fault(), i, good };
      }
    }
    // 补上以后没有读通，可是往前读了一大截：这里确实少了，只是后面还有别的毛病
    if (!best) return first && far - c.far >= 4 ? first : undefined;
    if (!first) {
      const at = toks[best.i].a;
      first = new Fault(best.fault.code, best.fault.args, c.toks.findIndex((t) => t.a === at));
    }
    if (best.far === Infinity) return first;
    [toks, far] = [best.toks, best.far + (best.toks.length - toks.length)];
  }
  return undefined;
};

/** Marina must offer Ann O1：定义的是 offer an order to a customer。把给谁挪到后面，补上 to，就读得通。 */
const dative: Check = (x) => {
  const { toks, L } = x;
  for (const p of x.verbs()) {
    const { parts } = L.verb(p, 'en');
    const [verb, a, prep, b] = parts;
    if (parts.length !== 4 || !('lit' in verb) || !('slot' in a) || !('lit' in prep) || !('slot' in b)) continue;
    for (let i = 0; i < toks.length; i++) {
      const n = x.starts(i, verb.lit) || x.starts(i, third(verb.lit));
      if (!n) continue;
      const from = i + n;
      for (let cut = from + 1; cut < Math.min(toks.length, from + 8); cut++) for (let end = cut + 1; end <= toks.length; end++) {
        if (toks.slice(from, end).some((t) => t.s === prep.lit)) break;
        const next = [...toks.slice(0, from), ...toks.slice(cut, end), ...x.put(0, prep.lit, toks).slice(0, 1), ...toks.slice(from, cut), ...toks.slice(end)];
        if (x.reach(next) === Infinity && x.sound(next)) return new Fault('dative', { word: prep.lit, say: `${x.text(i, from)} ${x.text(cut, end)} ${prep.lit} ${x.text(from, cut)}` }, from);
      }
    }
  }
  return undefined;
};

// ── 英文 ───────────────────────────────────────────────────────────────

/** 5 SGD for every week：满一周才算，还是按比例？ */
const forEvery: Check = (x) => {
  const { toks, L } = x;
  const at = toks.findIndex((t, i) => t.k === 'num' && L.unitWords('en', toks, i + 1).some((h) => toks[h.i]?.s === 'for' && ['every', 'each'].includes(toks[h.i + 1]?.s)));
  if (at < 0) return undefined;
  const to = L.unitWords('en', toks, at + 1)[0].i + 2;
  return new Fault('for-every', { word: x.text(at, L.unitWords('en', toks, to)[0]?.i ?? to) }, at);
};

/** placed、sent、approved：是哪个动词的过去式或过去分词？ */
const verbOf = (word: string, x: Look): Id | undefined =>
  x.verbs().find((p) => {
    const [first] = x.L.verb(p, 'en').parts;
    return p.places.length > 1 && 'lit' in first && !/^be\b/.test(first.lit) && past(first.lit.split(' ')[0]).includes(word);
  })?.id;
/** Ann placed O1、has placed：说的是什么时候的事；is placed：没说是谁。 */
function tensed(i: number, { toks, L }: Look): boolean {
  const before = toks[i - 1]?.s === 'not' ? toks[i - 2]?.s : toks[i - 1]?.s;
  if (['has', 'have', 'had'].includes(before)) return true;
  if (['is', 'are', 'be', 'was', 'were', 'been', 'being'].includes(before)) return false;
  const next = toks[i + 1];
  return !!next && (next.k === 'num' || /^[A-Z]$/.test(next.raw) || ['a', 'an', 'the', 'every', 'no', 'any', 'at', 'exactly', 'more', 'fewer', 'all', 'some', 'one'].includes(next.s) || L.nameWords(toks, i + 1).length > 0);
}
const pluralBefore = (x: Look, i: number) => x.toks.slice(0, i).some((_, k) => x.L.nouns('en', 'pl', x.toks, k).some((h) => h.i === i));
/** 从头到尾，头一个易歧义的词，或者没定义的词。 */
/** 没定义的那个词，看它站的位置，猜得出它是什么：一种东西、一样性质、一个动词，还是一个属性。 */
interface Meant { kind?: true; name?: Id; prop?: Id; noun?: true; verb?: (Id | undefined)[]; attr?: { of: Id; unit?: Id; date?: boolean; kind?: Id } }
/**
 * 第 a 到第 b 个记号是个没定义的词。every old book、该书是旧的 → 书可以是旧的；某顾客审核该订单 → 顾客可以审核某订单；
 * O1 的重量是 5 公斤 → 订单有重量，以公斤计；每个零件 → 零件是一种事物。
 */
function meant(x: Look, a: number, b: number): Meant {
  const { toks, L, lang } = x;
  const from = toks.slice(0, a).findLastIndex((t) => t.s === ',') + 1;
  const before = () => { for (let i = a; i > from; i--) { const k = x.kindBefore(i); if (k) return k; } return undefined; };
  const skip = (i: number, ...ws: string[]): number => { const w = ws.find((y) => x.has(i, y)); return w ? skip(i + pieces(w).length, ...ws) : i; };
  // 小安或小博必须提交 O1：和小安并着的，多半也是一位顾客
  if (['或', '和', '与', '、', ',', 'or', 'and', 'nor'].includes(toks[a - 1]?.s)) {
    const beside = toks.flatMap((_, k) => (k < a - 1 ? L.nameWords(toks, k).filter((h) => h.i === a - 1) : []))[0];
    if (beside) return { name: L.names.get(beside.v)!.kind };
  }
  const attr = (of: Id | undefined): Meant => {
    const end = toks.findIndex((t, k) => k >= b && t.s === ',');
    const at = toks.findIndex((t, k) => k >= b && (end < 0 || k < end) && (t.k === 'num' || t.k === 'date'));
    const unit = at < 0 ? undefined : L.unitWords(lang, toks, at + 1)[0]?.v;
    // O1 的主人是小安
    const kind = at < 0 ? x.kindAt(skip(b, ...x.pick(['is', 'are', 'must', 'be', 'not', 'a', 'an', 'the'], ['必须', '不', '是', '某个', '某', '该']))) : undefined;
    return of && (at >= 0 || kind) ? { attr: { of, ...(unit && { unit }), ...(toks[at]?.k === 'date' && { date: true }), ...(kind && { kind }) } } : {};
  };
  if (x.en) {
    if (x.has(a - 1, "'s") || x.has(a - 1, 'whose')) return attr(x.kindBefore(a - 1));
    // an order with a weight of 5 kg、has a weight of 5 kg
    if (x.has(a - 1, 'a', 'an') && x.has(b, 'of') && x.has(a - 2, 'with', 'has', 'have')) return attr(before());
    if (x.has(a - 1, 'the') && x.has(b, 'of')) return attr(x.kindAt(skip(b + 1, 'a', 'an', 'the', 'every', 'any')));
    if (x.has(a - 1 - +x.has(a - 1, 'not'), 'is', 'are', 'be') && x.has(a - 1, 'is', 'are', 'be', 'not')) return { prop: before() };
    if (x.nouns(b)[0] && !x.has(a - 1, 'must', 'may', 'not', 'to') && !x.kindBefore(a)) return { prop: x.nouns(b)[0].v.kind };
    if (x.has(a - 1, 'every', 'a', 'an', 'any', 'no', 'each')) return { kind: true };
    const near = x.kindBefore(a) ?? (x.has(a - 1, 'must', 'may', 'not', 'who', 'that') ? before() : undefined);
    // every order that Ann audits
    const that = toks.slice(from, a).findLastIndex((t) => t.s === 'that') + from;
    return near ? { verb: [near, x.kindAt(skip(b, 'a', 'an', 'the', 'every', 'any', 'no', 'another')) ?? (that > from && that < a - 1 ? x.kindBefore(that) : undefined)] } : {};
  }
  const de = +(toks[b]?.s === '的');
  const then = toks.findIndex((t, i) => i >= b && t.s === '的');
  // 价值超过 100 元的订单 → 订单有价值，以元计
  const compares = ['不超过', '超过', '不低于', '低于', '不高于', '高于', '达到', '早于', '晚于', '不早于', '不晚于', '等于', '是'].map((w) => x.starts(b, w)).find(Boolean) ?? 0;
  if (compares && ['num', 'date'].includes(toks[b + compares]?.k) && !x.has(a - 1, '的')) { const of = then > 0 ? x.nouns(then + 1)[0]?.v.kind : before(); if (of) return attr(of); }
  // 来自小安的订单 → 订单可以来自某顾客
  const end = x.kindAt(b) && then > b ? then : -1;
  if (end > 0 && x.kindBefore(end) === x.kindAt(b) && x.nouns(end + 1).length && !x.kindBefore(a)) return { verb: [x.nouns(end + 1)[0].v.kind, x.kindAt(b)] };
  if (x.has(a - 1, '是')) { const of = before(); if (of) return { prop: of, ...(!de && { noun: true }) }; }
  if (x.has(a - 1, '的') && x.kindBefore(a - 1) && !de) return attr(x.kindBefore(a - 1));
  const next = x.nouns(b + de)[0]?.v.kind;
  if (next && !x.kindBefore(a) && !['必须', '不得', '没有', '可以'].some((w) => x.has(a - 2, w)) && !x.has(a - 1, '都')) return { prop: next };
  const object = de ? next : x.kindAt(skip(b, '某个', '某', '该', '每个', '任何', '一个'));
  // 有护照、没有护照；“没有审核 O1”里的是动词
  if (['某', '该', '每个', '任何', '某个', ...(object ? [] : ['有'])].some((w) => x.has(a - pieces(w).length, w))) return { kind: true };
  const near = before();
  return near ? { verb: [near, object] } : {};
}

const wordsEn: Check = (x) => {
  const { toks, L, far } = x;
  // Who can read F1? 读不下去的是 can，不是 who
  const can = x.end === '?' ? x.find('can') : -1;
  if (can > 0) return new Fault('trap', { word: 'can', trap: x.trap(can)!.trap }, can);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.k !== 'word' && t.k !== 'punct') continue;
    const known = x.isWord(t);
    // every order that Ann places 里的 that 连着前面的名词；refund that order 才是在指
    // placed by Ann 里的 by 说的是谁做的；by 2026-03-31 才说不清那天算不算
    // users who … 里的 who 也一样
    const plain = (t.s === 'most' && toks[i - 1]?.s === 'at') || (t.s === 'that' && (!L.nouns('en', 'sg', toks, i + 1).length || !!x.nounBefore(i))) || (['who', 'whom', 'which', 'whose'].includes(t.s) && (!!x.nounBefore(i) || !!pluralBefore(x, i))) || (t.s === 'by' && !['num', 'date'].includes(toks[i + 1]?.k) && !L.constWords('en', toks, i + 1).some((h) => L.consts.get(h.v)!.type.k === 'date'));
    // No nurse may …：may 在这里没有毛病，毛病在后面
    const trap = plain || (t.s === 'may' && ['no', 'neither'].includes(toks[0].s)) ? undefined : x.trap(i);
    if (trap && (!known || t.s === 'by' || (i >= far - 1 && i <= far + 1 && !x.known(i)))) return new Fault('trap', { word: x.text(i, i + trap.n), trap: trap.trap }, i);
    if (known) continue;
    const pred = verbOf(t.s, x);
    // placed by Ann：说了是谁，这个词没有毛病
    if (pred && toks.slice(i + 1, i + 9).some((y) => y.s === 'by')) continue;
    if (pred && tensed(i, x)) {
      const have = ['has', 'have', 'had'].includes(toks[i - 1]?.s) ? 1 : 0;
      return new Fault('tense', { word: x.text(i - have, i + 1), pred }, i - have);
    }
    return pred ? new Fault('passive', { word: t.raw, pred }, i) : new Fault('undefined', { word: t.raw, near: x.like(t.raw), ...meant(x, i, i + 1) }, i);
  }
  // What is the total of the late order? 毛病在 the late order
  const one = theOne(x);
  if (one) return one;
  // Who is late? 问的不是人
  return ['who', 'what', 'whom'].includes(toks[0].s) ? new Fault('trap', { word: toks[0].raw, trap: x.trap(0)!.trap }, 0) : undefined;
};

/** The order that Ann places、The members：是只有一个，还是全部？the damaged order：是哪一个？ */
const theOne: Check = (x) => {
  const { toks, L, c, far } = x;
  for (let i = 0; i <= far; i++) {
    if (toks[i].s !== 'the') continue;
    const [one, many] = (['sg', 'pl'] as const).map((n) => L.nouns('en', n, toks, i + 1).sort((a, b) => b.i - a.i)[0]);
    const h = one ?? many;
    if (!h || c.far > h.i + 1 || c.far < h.i) continue;
    const next = toks[h.i]?.s;
    if (!many || one ? next && (['that', 'who', 'which', 'whose', 'whom'].includes(next) || verbOf(next, x)) : true) return new Fault('the-one', { word: x.text(i, h.i), noun: h.v, pl: !one }, i);
  }
  const at = toks.findIndex((t, i) => t.s === 'the' && !L.nouns('en', 'sg', toks, i + 1).length && L.nouns('en', 'sg', toks, i + 2).length > 0 && i + 1 <= far && i + 3 > far);
  if (at < 0) return undefined;
  const h = L.nouns('en', 'sg', toks, at + 2)[0];
  return new Fault('the-which', { word: x.text(at, h.i), noun: h.v }, at);
};

// ── 中文 ───────────────────────────────────────────────────────────────

/** 老周是不是机长。老周是不是机长吗？请假的机长不可以执飞 F1。 */
const fixedWords: Check = (x) => {
  const at = x.toks.findIndex((_, i) => x.has(i, '是不是') && x.toks[i - 1]?.s !== '凡');
  if (at >= 0 && (x.end !== '?' || x.toks.at(-1)?.s === '吗')) return new Fault('phrase', { word: '是不是', trap: WHETHER[x.end === '?' ? 'twice' : 'said'] }, at);
  const no = x.find('不可以');
  return no >= 0 ? new Fault('trap', { word: '不可以', trap: TRAPS.zh.find((y) => y.words.includes('不可以'))! }, no) : undefined;
};
const FIGURES = /^[零〇一二三四五六七八九十百千万亿两]+$/;
/** 两万五：是 25000，还是 20005？念法不规矩的数，写成数字。 */
const oddFigure: Check = (x) => {
  for (let i = 0; i < x.toks.length; i++) {
    let j = i;
    while (j < x.toks.length && FIGURES.test(x.toks[j].s)) j++;
    if (j - i > 2 && !numberZh(x.c, i).some((h) => h.i === j) && !x.known(i)) return new Fault('odd-number', { word: x.text(i, j), said: true }, i);
    i = Math.max(i, j - 1);
  }
  return undefined;
};

/** 接不下去的地方附近，头一个易歧义的词。汉字之间没有空格，得一段一段地认。 */
const wordsZh: Check = (x) => {
  const { toks, far } = x;
  let lost = false;
  for (let i = 0; i < toks.length; ) {
    const n = Math.max(x.known(i), x.phrase(i));
    // 被小安提交：说了是谁，“被”没有毛病；既……又……里的“又”也没有
    const plain = toks[i].s === '被' || (['又', '也'].includes(toks[i].s) && toks.slice(0, i).some((t) => t.s === '既'))
      // 5 本旧书：“本”数的是书，不认得的是“旧”；定义过的“今天”“元”也没有毛病
      || (toks[i - 1]?.k === 'num' && x.phrase(i) >= (x.trap(i)?.n ?? 0)) || x.known(i) >= (x.trap(i)?.n ?? 0)
      // 5 万元、张三：数和名字的一部分
      || (/^[万亿]$/.test(toks[i].s) && toks[i - 1]?.k === 'num') || (FIGURES.test(toks[i].s) && toks[i - 1]?.k === 'han' && x.isStrange(i - 1))
      // 二手、零件、过期、过敏：那个字是词的一部分
      || (x.trap(i)?.n === 1 && !/^[和与及或而]$/.test(toks[i].s) && toks[i + 1]?.k === 'han' && x.isStrange(i + 1));
    const trap = i >= far - 2 && !plain ? x.trap(i) : undefined;
    // “经过审批”是个没定义的词，不能怪里面的“过”
    if (trap && trap.n >= n && (!n || i >= far - 1) && !(lost && trap.n < 2)) return new Fault('trap', { word: x.text(i, i + trap.n), trap: trap.trap }, i);
    lost = !n && !trap && toks[i].k === 'han';
    i += n || 1;
  }
  return undefined;
};

const PASSIVE = TRAPS.zh.find((x) => x.words.includes('被'))!;
const PREPS = [['为', '给', '对', '向', '把', '将'], ['跟', '和', '与', '同']];
/** 给每个延误的订单退款：定义的是“为某订单退款”。换成定义里的那个字就读得通，毛病就在这个字。 */
const otherPrep: Check = (x) => {
  for (const p of x.verbs()) {
    const said = x.head(p);
    const like = PREPS.find((xs) => xs.includes(said!));
    // 动词后面那几个字（退款）也得在，才是同一个动词
    const tail = x.L.verb(p, 'zh').parts.findLast((y) => 'lit' in y) as { lit: string } | undefined;
    if (!said || !like || !tail || tail.lit === said || x.find(tail.lit) < 0) continue;
    const at = x.toks.findIndex((t, i) => i <= x.far && t.s !== said && like.includes(t.s) && x.reach([...x.toks.slice(0, i), ...x.put(i + 1, said).slice(i + 1)]) === Infinity);
    if (at >= 0) return new Fault('other-prep', { word: x.toks[at].s, said, pred: p.id }, at);
  }
  return undefined;
};
/** 未批准的订单、被提交、延误的订单必须退款：没有说是谁。 */
/** 任何订单，小安都不得提交：东西说在了最前面。放回动词那里就读得懂。 */
const objectFirst: Check = (x) => {
  const { toks, L } = x;
  const det = ['任何', '每一个', '每个', '所有的', '所有'].find((w) => x.has(0, w));
  const from = det ? pieces(det).length : 0;
  const comma = toks.findIndex((t) => t.s === ',');
  for (const { i: at } of [...(det ? x.nouns(from) : L.nameWords(toks, 0)), ...(comma > 0 ? [{ i: comma }] : [])]) {
    const who = toks[at]?.s === ',' ? at + 1 : at;
    const must = toks.findIndex((_, i) => i > who && x.has(i, '必须', '不得'));
    if (must < 0) continue;
    const no = x.has(must, '不得');
    for (const p of x.verbs()) {
      const { parts } = L.verb(p, 'zh');
      const last = parts.findLast((y) => 'lit' in y && !!y.lit) as { lit: string } | undefined;
      const n = last ? x.starts(must + 2, last.lit) : 0;
      if (!n || toks[must + 2 + n] || parts.filter((y) => 'slot' in y).length !== 1) continue;
      const thing = det ? `${no ? '任何' : '每个'}${x.text(from, at)}` : x.text(0, at);
      const say = pangu(`${x.text(who, must).replace(/都$/, '')}${no ? '不得' : '必须'}${parts.map((y) => ('lit' in y ? y.lit : thing)).join('')}`);
      if (x.fine(lexWords(say))) return new Fault('object-first', { thing: x.text(0, at), say }, 0);
    }
  }
  return undefined;
};

const byWhom: Check = (x) => {
  const { toks, far } = x;
  const verb = (i: number) => Math.max(0, ...x.verbs().map((p) => (x.head(p) ? x.starts(i, x.head(p)!) : 0)));
  const un = toks.findIndex((t, i) => i <= far && ['未', '没', '已'].includes(t.s) && verb(i + 1) > 0 && toks[i + 1 + verb(i + 1)]?.s === '的');
  if (un >= 0) return new Fault('trap', { word: x.text(un, un + 1 + verb(un + 1)), trap: PASSIVE }, un);
  for (let i = 0; i <= far + 1 && i < toks.length; i++) for (const w of ['必须', '不得', '都', '可', '被']) for (const p of x.has(i, w) ? x.verbs() : []) {
    const last = x.L.verb(p, 'zh').parts.findLast((y) => 'lit' in y && !!y.lit) as { lit: string } | undefined;
    const from = i + pieces(w).length;
    const n = p.places.length > 1 && last ? x.starts(from, last.lit) : 0;
    const { parts } = x.L.verb(p, 'zh');
    // 被寄到家：最后那个字后面还跟着地方
    const more = w === '被' && 'slot' in parts.at(-1)! && n > 0;
    if (n && (more || [undefined, ','].includes(toks[from + n]?.s))) return new Fault('by-whom', { word: more ? x.text(i, Math.min(toks.length, from + n + Math.max(1, x.known(from + n)))) : x.text(i, from + n), pred: p.id }, i);
  }
  const bei = toks.findIndex((t, i) => t.s === '被' && verb(i + 1) > 0);
  return bei >= 0 && bei <= far ? new Fault('trap', { word: '被', trap: PASSIVE }, bei) : undefined;
};

const ONE_EACH: Omit<Trap, 'words'> = { why: { en: 'the two things cannot share one verb', zh: '两样东西不能共用一个动词' }, say: { en: 'two sentences, one for each', zh: '分成两句，各说各的' } };
const NOBODY: Omit<Trap, 'words'> = { why: { en: 'there is one word for this here', zh: '这个意思只留一种写法' }, say: { en: '“没有……”', zh: '“没有……”' } };
/** 无员工批准 O1；谁延误（问的不是人）；小安都是会员。 */
const oneWay: Check = (x) => {
  const { toks, far } = x;
  const no = toks.findIndex((t, i) => t.s === '无' && i <= far + 1 && x.nouns(i + 1).length > 0);
  if (no >= 0) return new Fault('trap', { word: '无', trap: NOBODY }, no);
  const ask = toks.findIndex((_, i) => x.has(i, '谁') || (x.has(i, '什么') && toks[i - 1]?.s !== '为'));
  // 谁提交订单？“谁”没有毛病，没写明的是哪些订单
  if (ask >= 0) return (x.has(ask, '谁') ? missing(x) : undefined) ?? new Fault('trap', { word: x.text(ask, ask + x.trap(ask)!.n), trap: x.trap(ask)!.trap }, ask);
  const many = toks.slice(0, far).some((t, i) => x.has(i, '每', '任何', '和', '与') || t.raw === '、');
  if (x.atEnd || toks[far].s !== '都' || many) return undefined;
  // 把小安提交的订单都寄到家：说的不止一样，只是没写明是哪些
  const [at, h] = toks.flatMap((_, i) => (i < far ? x.nouns(i).filter((y) => y.i === far).map((y) => [i, y] as const) : []))[0] ?? [];
  if (h && at && toks[at - 1].s === '的') {
    const from = toks.findIndex((_, i) => i < at && (x.L.nameWords(toks, i).length > 0 || x.nouns(i).length > 0) && !toks.slice(0, i).every((t) => t.k === 'han' && x.known(toks.indexOf(t)) > 0));
    const own = [...toks.keys()].filter((i) => i > 0 && i < at && ['把', '给', '为', '对', '向', '将'].includes(toks[i - 1].s)).at(-1) ?? from;
    if (own >= 0) return new Fault('bare-noun', { word: x.text(own, far), noun: h.v, own: x.text(own, at) }, own);
  }
  return new Fault('one-all', { word: '都' }, far);
};

/** “订单延误或者损坏”“不可退款的”：定义的是“是损坏的”。 */
const sayIs: Check = (x) => {
  const { toks, far } = x;
  for (const p of x.verbs()) {
    const full = x.head(p);
    const inner = /^是(.+)的$/.exec(full ?? '')?.[1];
    if (!inner) continue;
    const at = toks.findIndex((_, i) => i >= far - pieces(inner).length - 1 && i <= far && x.has(i, inner) && toks[i - 1]?.s !== '是' && (toks[i + x.starts(i, inner)]?.s !== '的' || toks[i - 1]?.s === '不'));
    const no = toks[at - 1]?.s === '不' ? '不' : '';
    if (at >= 0) return new Fault('say-is', { word: no + inner, full: no + full }, at);
  }
  return undefined;
};

/** 从接不下去的地方往后，直到下一个认识的词为止，就是那个没定义的词。读到句尾才接不下去的，最后一个字没有错。 */
const unknownZh: Check = (x) => {
  const { toks } = x;
  const from = x.atEnd ? toks.length : x.far;
  let j = from;
  while (j < toks.length && (toks[j].k === 'han' || toks[j].k === 'word') && !x.known(j) && (j === from || !x.phrase(j))) j++;
  // “都不得”里的“得”：前面那个词还没说完，不是一个新词
  const inside = [1, 2, 3].some((k) => x.phrase(from - k) > k || x.known(from - k) > k);
  // 每个零件都……：“件”也是量词，可这里是那个词的一部分
  if (j > from && ['某', '该', '每个', '任何', '某个'].some((w) => x.has(from - pieces(w).length, w))) while (j < toks.length && toks[j].k === 'han' && !x.has(j, '的', '都', '是', '且', '或', '则', '不') && x.phrase(j) < 2 && !x.known(j)) j++;
  return j > from && !x.phrase(from) && !inside ? new Fault('undefined', { word: x.text(from, j), near: x.like(x.text(from, j)), ...meant(x, from, j) }, from) : undefined;
};

const LIMITS: Record<string, Op> = { 'at least': '>=', 'at most': '<=', 'more than': '>', 'fewer than': '<', 'less than': '<', exactly: '=', 至少: '>=', 至多: '<=', 最多: '<=', 超过: '>', 不到: '<', 恰好: '=', 正好: '=' };
/** 某顾客没有任何订单、A customer has no orders：顾客和订单是什么关系？用作者自己定义的动词写给他看。 */
const hasOf: Check = (x) => {
  const { toks, L } = x;
  const stop = (i: number) => !toks[i] || toks[i].k === 'punct' || x.has(i, ...x.pick(['then', 'and', 'or', 'unless', 'is', 'are', 'must', 'may'], ['则', '且', '或', '除非', '吗', '都', '是', '必须', '不得']));
  const named = (id: Id) => ({ who: { t: 'name', id } as NP, kind: L.names.get(id)!.kind });
  const noun = (h?: { v: Noun }) => h && { who: { t: 'ref', noun: { kind: h.v.kind } } as NP, kind: h.v.kind };
  const has = x.pick(['has', 'have'], ['有']);
  // 有没有的那几个字和主语之间，还可以隔着这些
  const between = x.pick(['must', 'may', 'does', 'not', 'can', 'who', 'that'], ['都', '也', '必须', '不得', '可以']);
  for (let i = 0; i < toks.length; i++) {
    // 没有提交订单：否定的是动词，不是说没有什么
    // 小安有没有提交订单：“有没有”问的是提没提交，不是说谁有什么
    if (!x.has(i, ...has) || (!x.en && (x.has(i, '有没有') || x.has(i - 2, '有没有'))) || x.verbs().some((p) => p.places.length > 1 && x.starts(i + 1, x.head(p) ?? ''))) continue;
    const none = x.pick(x.has(i + 1, 'no', 'any'), toks[i - 1]?.s === '没');
    const start = i - (x.en ? 0 : +none);
    let b = start;
    for (let w = between.find((y) => x.has(b - pieces(y).length, y)); w; w = between.find((y) => x.has(b - pieces(y).length, y))) b -= pieces(w).length;
    const before = noun(x.nounBefore(b)) ?? toks.slice(0, b).flatMap((_, k) => L.nameWords(toks, k)).filter((h) => h.i === b).map((h) => named(h.v))[0];
    let end = i + 1;
    while (!stop(end) && (x.en || before || !x.has(end, '的'))) end++;
    // 没有任何订单的顾客：说的是后面那一个
    const owner = before ?? (x.en ? undefined : noun(x.nouns(end + 1)[0]));
    // How many orders does Ann have?
    const asked = x.en && end === i + 1 && x.end === '?' ? toks.flatMap((_, k) => (k < b ? x.nouns(k) : []))[0] : undefined;
    const thing = asked ?? x.nounBefore(end);
    if (!owner || !thing || thing.v.prop || x.far < i - 1 || x.far > end + (before ? 3 : 7)) continue;
    // 照抄作者写的那几个字：超过 3 个延误的订单
    // 小安有几个订单？问的是多少个
    const said = asked ? '' : x.text(i + 1, end).replace(x.pick(/^(?:any|no) /, /^(?:任何|一个|某个?)/), '').replace(/^几[个张笔位名条件份]?/, '多少个');
    const limit = Object.keys(LIMITS).find((w) => x.starts(i + 1, w)) ?? '';
    const n = x.pick(numberEn, numberZh)({ ...x.c, toks, lex: L, miss: () => [] } as unknown as Ctx, i + 1 + (limit ? x.starts(i + 1, limit) : 0)).at(-1)?.v;
    const np: NP = none ? { t: 'none', noun: thing.v } : { t: 'count', op: n ? LIMITS[limit] ?? '=' : '>=', n: n ?? '1', noun: thing.v };
    const some = !!n || /^(?:an? |多少)/.test(said);
    return new Fault('has-what', { who: owner.who, c: { t: 'there', np }, said: none ? said && x.pick('', `任何${said}`) : some ? said : x.en || !said ? '' : `至少 1 个${said}` }, start);
  }
  return undefined;
};

/** 按这个次序去找，头一个找到的就是要说的。 */
const BOTH: Check[] = [strayJoin, oddNumber, askMust, whoMust, notYours, everyLetter, counts, writeSum, sumEach, eachApart, bareIs, listStop, notAsked, conduct, mixedSum, sumEvery, sayHas, hasWho, hasOf, idiom, needsMore, commaAnd, listPlace, listHead, oneSentence, alsoName, relOnOne, sayAnd, nounName, attrKind, valueWord, ofWhat];
const CHECKS: Record<Lang, Check[]> = {
  en: [...BOTH, dative, forEvery, wordsEn, theOne, missing],
  zh: [fixedWords, oddFigure, ...BOTH, otherPrep, wordsZh, objectFirst, byWhom, oneWay, missing, sayIs, unknownZh],
};

export function diagnose(c: Ctx, L: Lexicon, src: string, lang: Lang, end: string): Fault {
  const x = new Look(c, L, src, lang, end);
  for (const check of CHECKS[lang]) {
    const fault = check(x);
    if (fault) return fault;
  }
  return new Fault('cannot-read', { rest: x.atEnd ? '' : x.text(x.far, x.far + x.pick(3, 6)), want: [...c.want].filter(Boolean).slice(0, 8) }, x.far);
}

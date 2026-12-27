/**
 * 读不懂的句子，毛病出在哪里。
 *
 * 文法只知道读到哪里接不下去；这里去找缘故：易歧义的词、没定义的词、名词前面少了“某”、
 * 几种运算没加括号……每一种都说清该怎么写。找不出来，才说“这里本来可以接什么”。
 */
import { elaborate } from './elaborate.ts';
import { inflections } from './en.ts';
import { Fault } from './fault.ts';
import { past } from './forms.ts';
import { Ctx, keywords, match } from './grammar.ts';
import type { Lexicon, Pred } from './lexicon.ts';
import { readings } from './readings.ts';
import { SURFACES } from './surfaces.ts';
import { join, lex as lexWords, ODD, pieces, type Tok } from './text.ts';
import { TRAPS } from './traps.ts';
import type { Id, Lang } from './types.ts';

/** 英文按词、中文按短语，记住文法自己用的词。 */
const EN_WORDS = new Set(keywords().filter((s) => !/\p{Script=Han}/u.test(s)).flatMap(pieces));
const ZH_WORDS = keywords().filter((s) => /\p{Script=Han}/u.test(s));
const SIGNS = ['+', '-', '*', '/', 'plus', 'minus', 'times', 'divided by', '加', '减', '乘以', '除以'];
const DETERMINERS = ['某', '该', '每', '任何', '没有', '不是每个', '哪些', '哪个', '多少', '一个', '对于'];
/** 超过 3 个订单是写明了的；超过 100 新元的订单还没有。 */
const COUNTS = ['至少', '至多', '恰好', '超过', '少于', '多于', '不超过', '不少于'];

const counts = (toks: Tok[], i: number) => COUNTS.some((w) => {
  const j = match(toks, i, pieces(w));
  return j >= 0 && toks[j]?.k === 'num' && toks[j + 1]?.s === '个';
});

/** 接不下去的时候，找出是哪个词的缘故：易歧义的词、没定义的词，或者就是句式不对。 */
export function diagnose(c: Ctx, L: Lexicon, src: string, lang: Lang, end: string): Fault {
  const { toks } = c;
  const text = (a: number, b: number) => src.slice(toks[a].a, toks[b - 1].b);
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
  const odd = toks.findIndex((t) => ODD.test(t.raw));
  if (odd >= 0) return new Fault('odd-number', { word: toks[odd].raw, dot: true }, odd);
  // 必须……吗？为什么不得……？
  if (end === '?' && toks.some((_, i) => (lang === 'en' ? starts(i, 'must') : starts(i, '必须') || starts(i, '不得')) > 0)) return new Fault('ask-must');
  // 每个满足以下任一项的订单：分条的条件不能塞进定语里
  const list = toks.findIndex((_, i) => (lang === 'en' ? ['any of these', 'all of these', 'none of these'] : ['以下任', '以下各', '以下条件', '以下几']).some((w) => starts(i, w) > 0));
  if (list > 0 && c.far <= list + 3 && !['if', 'unless', 'that', '如果', '果', '非', ',', ':', '则'].includes(toks[list - 1].s)) return new Fault('list-place', {}, list);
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
      ...L.nouns(lang, 'sg', toks, i), ...L.nouns(lang, 'pl', toks, i), ...L.attrNouns(lang, 'sg', toks, i), ...L.attrNouns(lang, 'pl', toks, i),
      ...L.nameWords(toks, i), ...L.constWords(lang, toks, i), ...L.unitWords(lang, toks, i),
    ].map((h) => h.i - i);
    for (const p of L.preds.values()) for (const x of L.verb(p, lang).parts) if ('lit' in x) hits.push(starts(i, x.lit), starts(i, x.lit.replace(/^是(.+)的$/, '$1')));
    return Math.max(0, ...hits);
  };
  const far = Math.max(0, Math.min(c.far, toks.length - 1));
  if (sign(far) && toks.slice(0, far).some((t, i) => sign(i) || t.s === '%' || (lang === 'zh' && t.s === '倍'))) return new Fault('mixed-sum', {}, far);
  // 加 10 新元的 3 倍
  const share = (i: number) => (toks[i + 1]?.k === 'num' && ['倍', '%'].includes(toks[i + 2]?.s)) || starts(i + 1, '一半') > 0;
  if (lang === 'zh' && ((toks[far].s === '的' && share(far)) || share(far - 1) || toks[far].s === '倍' || toks[far - 1]?.s === '倍') && toks.slice(0, far).some((_, i) => sign(i))) return new Fault('mixed-sum', {}, far);
  // 一句话说一件事
  if (toks[far].s === ';') return new Fault('one-sentence', { word: toks[far].raw }, far);
  // “则为该订单退款，感谢小安”：逗号后面是另一个结论，少了“且”
  const reach = reacher(c, L, src, lang);
  for (let i = far; i > 0; i--) if (toks[i].s === ',' && reach([...toks.slice(0, i + 1), ...spell(lang === 'en' ? 'and' : '且', toks[i]), ...toks.slice(i + 1)]) === Infinity) return new Fault('comma-and', {}, i);
  // 每个订单的总额与费用之和
  const add = lang === 'zh' ? toks.findIndex((t, i) => ['和', '与'].includes(t.s) && L.attrNouns('zh', 'sg', toks, i + 1).some((h) => starts(h.i, '之和') > 0)) : -1;
  if (add >= 0 && far >= add - 1) return new Fault('write-sum', { word: toks[add].raw }, add);
  const whose = ofWhat(c, L, lang, far, reach);
  if (whose) return whose;
  if (lang === 'en') {
    // 5 SGD for every week：满一周才算，还是按比例？
    const each = toks.findIndex((t, i) => t.k === 'num' && L.unitWords('en', toks, i + 1).some((h) => toks[h.i]?.s === 'for' && ['every', 'each'].includes(toks[h.i + 1]?.s)));
    if (each >= 0) {
      const to = L.unitWords('en', toks, each + 1)[0].i + 2;
      const unit = L.unitWords('en', toks, to)[0];
      return new Fault('for-every', { word: text(each, unit?.i ?? to) }, each);
    }
    const verbs = new Set([...L.preds.values()].flatMap((p) => inflections(L.verb(p, 'en'))));
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.k !== 'word' && t.k !== 'punct') continue;
      const isKnown = t.k === 'punct' || EN_WORDS.has(t.s) || (t.s.startsWith('non-') && L.knows('en', t.s.slice(4))) || verbs.has(t.s) || L.knows('en', t.s) || (/^[A-Z]$/.test(t.raw) && t.raw !== 'I');
      // every order that Ann places 里的 that 连着前面的名词；refund that order 才是在指
      // placed by Ann 里的 by 说的是谁做的；by 2026-03-31 才说不清那天算不算
      const plain = (t.s === 'that' && (!L.nouns('en', 'sg', toks, i + 1).length || ends(L, 'en', toks, i))) || (t.s === 'by' && !['num', 'date'].includes(toks[i + 1]?.k) && !L.constWords('en', toks, i + 1).some((h) => L.consts.get(h.v)!.type.k === 'date'));
      const trap = plain ? undefined : trapAt(i);
      if (trap && (!isKnown || t.s === 'by' || (i >= far - 1 && i <= far + 1 && !known(i)))) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
      if (!isKnown) {
        const pred = verbOf(t.s, L);
        // placed by Ann：说了是谁，这个词没有毛病
        if (pred && toks.slice(i + 1, i + 9).some((x) => x.s === 'by')) continue;
        if (pred && tensed(toks, i, L)) {
          const have = ['has', 'have', 'had'].includes(toks[i - 1]?.s) ? 1 : 0;
          return new Fault('tense', { word: text(i - have, i + 1), pred }, i - have);
        }
        return pred ? new Fault('passive', { word: t.raw, pred }, i) : new Fault('undefined', { word: t.raw, near: near(t.raw, L) }, i);
      }
    }
    // Who is late? 问的不是人
    if (['who', 'what', 'whom'].includes(toks[0].s)) return new Fault('trap', { word: toks[0].raw, trap: trapAt(0)!.trap }, 0);
    // The order that Ann places、The order placed by Ann、The members：是只有一个，还是全部？
    for (let i = 0; i <= far; i++) {
      if (toks[i].s !== 'the') continue;
      const [one, many] = (['sg', 'pl'] as const).map((n) => L.nouns('en', n, toks, i + 1).sort((x, y) => y.i - x.i)[0]);
      const h = one ?? many;
      if (!h || c.far > h.i + 1 || c.far < h.i) continue;
      const next = toks[h.i]?.s;
      if (!many || one ? next && (['that', 'who', 'which', 'whose', 'whom'].includes(next) || verbOf(next, L)) : true) return new Fault('the-one', { word: text(i, h.i), noun: h.v, pl: !one }, i);
    }
    const again = toks.findIndex((t, i) => t.s === 'the' && !L.nouns('en', 'sg', toks, i + 1).length && L.nouns('en', 'sg', toks, i + 2).length > 0 && i + 1 <= far && i + 3 > far);
    if (again >= 0) {
      const h = L.nouns('en', 'sg', toks, again + 2)[0];
      return new Fault('the-which', { word: text(again, h.i), noun: h.v }, again);
    }
    const bare = missing(c, L, src, 'en');
    if (bare) return bare;
  } else {
    // 汉字之间没有空格：从接不下去的地方往后，直到下一个认识的词为止，就是那个没定义的词
    const phrase = (i: number) => Math.max(0, ...ZH_WORDS.map((w) => starts(i, w)));
    for (let i = 0; i < toks.length; ) {
      const n = Math.max(known(i), phrase(i));
      // 被小安提交：说了是谁，“被”没有毛病；既……又……里的“又”也没有
      const plain = toks[i].s === '被' || (['又', '也'].includes(toks[i].s) && toks.slice(0, i).some((t) => t.s === '既'));
      const trap = i >= far - 2 && !plain ? trapAt(i) : undefined;
      if (trap && trap.n >= n && (!n || i >= far - 1)) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
      i += n || 1;
    }
    // 被提交：没有说是谁
    const verbs = [...L.preds.values()].flatMap((p) => { const x = L.verb(p, 'zh').parts[0]; return 'lit' in x ? [x.lit] : []; });
    const bei = toks.findIndex((t, i) => t.s === '被' && verbs.some((v) => starts(i + 1, v) > 0));
    if (bei >= 0 && bei <= far) return new Fault('trap', { word: '被', trap: trapAt(bei)!.trap }, bei);
    // 谁延误？问的不是人
    const ask = toks.findIndex((_, i) => starts(i, '谁') > 0 || starts(i, '什么') > 0);
    if (ask >= 0) return new Fault('trap', { word: text(ask, ask + trapAt(ask)!.n), trap: trapAt(ask)!.trap }, ask);
    if (c.far < toks.length && toks[far].s === '都' && !toks.slice(0, far).some((_, i) => ['每', '任何', '和', '与', '、'].some((w) => starts(i, w) > 0 || toks[i].raw === w))) return new Fault('one-all', { word: '都' }, far);
    const bare = missing(c, L, src, 'zh');
    if (bare) return bare;
    // “订单延误或者损坏”：定义的是“是损坏的”
    for (const p of L.preds.values()) {
      const first = L.verb(p, 'zh').parts[0];
      const inner = 'lit' in first ? /^是(.+)的$/.exec(first.lit)?.[1] : undefined;
      if (!inner) continue;
      const at = toks.findIndex((_, i) => i >= far - pieces(inner).length && i <= far && starts(i, inner) > 0 && toks[i - 1]?.s !== '是' && toks[i + starts(i, inner)]?.s !== '的');
      if (at >= 0) return new Fault('say-is', { word: inner, full: (first as { lit: string }).lit }, at);
    }
    // 读到句尾才接不下去的，最后一个字没有错
    let j = c.far >= toks.length ? toks.length : far;
    const from = j;
    while (j < toks.length && (toks[j].k === 'han' || toks[j].k === 'word') && !known(j) && (j === from || !phrase(j))) j++;
    if (j > from && !phrase(from)) return new Fault('undefined', { word: text(from, j), near: near(text(from, j), L) }, from);
  }

  const want = [...c.want].filter(Boolean).slice(0, 8);
  return new Fault('cannot-read', { rest: c.far >= toks.length ? '' : text(far, Math.min(toks.length, far + (lang === 'zh' ? 6 : 3))), want }, far);
}

/** 换几个词再读一遍，能读到哪里；整句读通就是无穷远。 */
function reacher(c: Ctx, L: Lexicon, src: string, lang: Lang): (ts: Tok[]) => number {
  const last = src[c.toks.at(-1)!.b];
  const end = last === '?' || last === '？' ? '?' : '.';
  return (ts) => {
    const x = new Ctx(ts, L);
    return SURFACES[lang].parse(x, end, false).length ? Infinity : x.far;
  };
}
/** “批准延误的订单的员工”里，紧跟着“批准”的是订单，不是员工：看动词的宾语要的是哪一种东西。 */
function object(L: Lexicon, toks: Tok[], i: number): number | undefined {
  for (const p of L.preds.values()) {
    const [verb, slot] = L.verb(p, 'zh').parts;
    if (!('lit' in verb) || !slot || !('slot' in slot)) continue;
    const word = pieces(verb.lit);
    if (match(toks, i - word.length, word) !== i) continue;
    const want = p.places[slot.slot];
    const k = want.k === 'obj' ? toks.findIndex((_, k) => k >= i && k < i + 12 && L.nouns('zh', 'sg', toks, k).some((h) => L.isa(h.v.kind, want.kind))) : -1;
    if (k >= 0) return k;
  }
  return undefined;
}
/** 不光读得下来，词和词也对得上。 */
function sound(ts: Tok[], L: Lexicon, lang: Lang): boolean {
  return SURFACES[lang].parse(new Ctx(ts, L), '.', false).some((tree) => {
    try {
      return readings(tree, (a, b) => L.overlap(a, b)).some((r) => {
        try {
          return !!elaborate(r.ast, L);
        } catch (e) {
          if (e instanceof Fault) return !['wrong-kind', 'no-attribute', 'not-comparable', 'never-kind'].includes(e.code);
          throw e;
        }
      });
    } catch (e) {
      if (e instanceof Fault) return true;
      throw e;
    }
  });
}
/** 补进去的词，在原文里不占位置。 */
const spell = (s: string, at: Tok): Tok[] => lexWords(s).map((t) => ({ ...t, a: at.a, b: at.a }));

/** 前面有没有一个名词正好在 i 之前结束。 */
const ends = (L: Lexicon, lang: Lang, toks: Tok[], i: number): boolean =>
  toks.slice(0, i).some((_, k) => [...L.nouns(lang, 'sg', toks, k), ...L.nouns(lang, 'pl', toks, k)].some((h) => h.i === i));

/** placed、sent、approved：是哪个动词的过去式或过去分词？ */
function verbOf(word: string, L: Lexicon): Id | undefined {
  return [...L.preds.values()].find((p) => {
    const first = L.verb(p, 'en').parts[0];
    return p.places.length > 1 && 'lit' in first && !/^be\b/.test(first.lit) && past(first.lit.split(' ')[0]).includes(word);
  })?.id;
}
/** Ann placed O1、has placed：说的是什么时候的事；is placed：没说是谁。 */
function tensed(toks: Tok[], i: number, L: Lexicon): boolean {
  const before = toks[i - 1]?.s === 'not' ? toks[i - 2]?.s : toks[i - 1]?.s;
  if (['has', 'have', 'had'].includes(before)) return true;
  if (['is', 'are', 'be', 'was', 'were', 'been', 'being'].includes(before)) return false;
  const next = toks[i + 1];
  return !!next && (next.k === 'num' || /^[A-Z]$/.test(next.raw) || ['a', 'an', 'the', 'every', 'no', 'any', 'at', 'exactly', 'more', 'fewer', 'all', 'some', 'one'].includes(next.s) || L.nameWords(toks, i + 1).length > 0);
}

/** 顾客的订单 / a customer's order：订单不是顾客的属性，得说明白两者是什么关系。 */
function ofWhat(c: Ctx, L: Lexicon, lang: Lang, far: number, reach: (ts: Tok[]) => number): Fault | undefined {
  const { toks } = c;
  const thing = toks[far - 1]?.s === (lang === 'en' ? "'s" : '的') ? L.nouns(lang, 'sg', toks, far)[0] : undefined;
  if (!thing) return undefined;
  const owners = toks.slice(0, far - 1)
    .flatMap((_, k) => [...L.nouns(lang, 'sg', toks, k).map((h) => ({ k, i: h.i, kind: h.v.kind })), ...L.nameWords(toks, k).map((h) => ({ k, i: h.i, kind: L.names.get(h.v)!.kind }))])
    .filter((h) => h.i === far - 1);
  if (!owners.length) return undefined;
  // “提交订单的顾客”：“订单”是“提交”的宾语，只是前面少了“某”
  const { k } = owners[0];
  if (lang === 'zh' && reach([...toks.slice(0, k), ...spell('某', toks[k]), ...toks.slice(k)]) > c.far + 1) return undefined;
  const seat = (p: Pred, kind: Id, from = 0) => p.places.findIndex((t, i) => i >= from && t.k === 'obj' && t.kind !== 'k:#you' && L.isa(kind, t.kind));
  // 有哪个动词把两者连在一起，就拿它举例：该顾客提交的订单
  const pred = [...L.preds.values()].find((p) => seat(p, owners[0].kind) === 0 && seat(p, thing.v.kind, 1) > 0);
  const example = pred && SURFACES[lang].phrase({
    t: 'there',
    np: {
      t: 'new', noun: { kind: thing.v.kind },
      rel: { t: 'pred', pred: pred.id, args: pred.places.map((t, i) => (i === 0 ? { t: 'ref', noun: { kind: owners[0].kind } } : i === seat(pred, thing.v.kind, 1) ? { t: 'gap' } : { t: 'new', noun: { kind: t.k === 'obj' ? t.kind : 'k:thing' } })) },
    },
  }, L).replace(/^there is an? |^有一个/, '');
  return new Fault('of-what', { word: join(toks.slice(far, thing.i)), example }, far);
}

/**
 * 名词前面少了“某、该、每个”，属性前面少了“谁的”，是初学的人最常犯的错。
 * 补上试试：补了就能整句读通，毛病就出在这里。
 */
function missing(c: Ctx, L: Lexicon, src: string, lang: Lang): Fault | undefined {
  const reach = reacher(c, L, src, lang);
  let toks = c.toks;
  let far = c.far;
  let first: Fault | undefined;
  for (let round = 0; round < 4; round++) {
    let best: { far: number; toks: Tok[]; fault: Fault; i: number; good: boolean } | undefined;
    for (let i = Math.max(0, far - 14); i <= Math.min(far, toks.length - 1); i++) {
      const at = toks[i].b === toks[i].a ? undefined : toks[i];
      if (!at) continue;
      // 前面已经写明的不用再补
      if (lang === 'zh' && (toks[i].s === '个' || DETERMINERS.some((w) => match(toks, i, pieces(w)) >= 0) || counts(toks, i))) continue;
      const own = L.attrNouns(lang, 'sg', toks, i)[0];
      const tries: [string, () => Fault][] = [];
      const upTo = (j: number) => src.slice(at.a, toks[j - 1].b);
      if (own) {
        const attr = own.v;
        const of = L.attrs.get(attr)!.of;
        tries.push([lang === 'en' ? `the ${L.noun(L.kinds.get(of)!, 'en').sg}'s` : `该${L.noun(L.kinds.get(of)!, 'zh').sg}的`, () => new Fault('bare-attr', { word: upTo(own.i), attr, of })]);
      }
      // 名词可能带着定语：“批准损坏的订单”“refund late orders”，补在定语前面
      const n = lang === 'en' ? [0, 1, 2, 3].flatMap((k) => [...L.nouns('en', 'sg', toks, i + k).map((h) => ({ ...h, pl: false })), ...L.nouns('en', 'pl', toks, i + k).map((h) => ({ ...h, pl: true }))])[0] : object(L, toks, i) ?? toks.findIndex((_, k) => k >= i && k < i + 12 && L.nouns('zh', 'sg', toks, k).some((h) => toks[h.i]?.s !== '的' || k === i));
      if (typeof n === 'number') {
        if (n >= 0) {
          const h = L.nouns('zh', 'sg', toks, n)[0];
          // 小安提交的订单：定语里有自己的主语，“每个”说在后面才顺口
          const own = n > i && toks[n - 1].s === '的' && (L.nameWords(toks, i).length || L.nouns('zh', 'sg', toks, i).length) ? upTo(n) : undefined;
          for (const d of ['某', '任何']) tries.push([d, () => new Fault('bare-noun', { word: upTo(h.i), noun: h.v, own })]);
        }
      } else if (n) for (const d of n.pl ? ['no', 'any', 'at least 2'] : ['a', 'the']) tries.push([d, () => new Fault('bare-noun', { word: upTo(n.i), noun: n.v })]);
      for (const [d, fault] of tries) {
        const add = spell(d, at);
        const next = [...toks.slice(0, i), ...add, ...toks.slice(i)];
        const got = reach(next) - add.length;
        // 两处都补得通时，挑补完之后意思也说得通的那一处
        const good = got === Infinity && sound(next, L, lang);
        if (got > (best?.far ?? far) || (good && !best?.good)) best = { far: got, toks: next, fault: fault(), i, good };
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

/** 拼写最接近的已知词。 */
function near(word: string, L: Lexicon): string | undefined {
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

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

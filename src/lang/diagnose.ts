/**
 * 读不懂的句子，毛病出在哪里。
 *
 * 文法只知道读到哪里接不下去；这里去找缘故：易歧义的词、没定义的词、名词前面少了“某”、
 * 几种运算没加括号……每一种都说清该怎么写。找不出来，才说“这里本来可以接什么”。
 */
import { inflections } from './en.ts';
import { Fault } from './fault.ts';
import { Ctx, keywords, match } from './grammar.ts';
import type { Lexicon } from './lexicon.ts';
import { SURFACES } from './surfaces.ts';
import { lex as lexWords, pieces, type Tok } from './text.ts';
import { TRAPS } from './traps.ts';
import type { Id, Lang } from './types.ts';

/** 英文按词、中文按短语，记住文法自己用的词。 */
const EN_WORDS = new Set(keywords().filter((s) => !/\p{Script=Han}/u.test(s)).flatMap(pieces));
const ZH_WORDS = keywords().filter((s) => /\p{Script=Han}/u.test(s));
const SIGNS = ['+', '-', '*', '/', 'plus', 'minus', 'times', 'divided by', '加', '减', '乘以', '除以'];
const DETERMINERS = ['某', '该', '每', '任何', '没有', '不是每个', '哪些', '哪个', '多少', '一个', '至少', '至多', '恰好', '超过', '少于', '对于'];

/** 接不下去的时候，找出是哪个词的缘故：易歧义的词、没定义的词，或者就是句式不对。 */
export function diagnose(c: Ctx, L: Lexicon, src: string, lang: Lang): Fault {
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
      const isKnown = t.k === 'punct' || EN_WORDS.has(t.s) || verbs.has(t.s) || L.knows('en', t.s) || (/^[A-Z]$/.test(t.raw) && t.raw !== 'I');
      const trap = trapAt(i);
      if (trap && (!isKnown || (i >= far - 1 && i <= far + 1 && !known(i)))) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
      if (!isKnown) {
        const pred = passive(t.s, L);
        return pred ? new Fault('passive', { word: t.raw, pred }, i) : new Fault('undefined', { word: t.raw, near: near(t.raw, L) }, i);
      }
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
      const trap = i >= far - 2 ? trapAt(i) : undefined;
      if (trap && trap.n >= n && (!n || i >= far - 1)) return new Fault('trap', { word: text(i, i + trap.n), trap: trap.trap }, i);
      i += n || 1;
    }
    if (c.far < toks.length && toks[far].s === '都') return new Fault('one-all', { word: '都' }, far);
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

/** placed、sent、approved：是哪个动词的被动说法？ */
function passive(word: string, L: Lexicon): Id | undefined {
  const odd: Record<string, string> = { sent: 'send', paid: 'pay', made: 'make', given: 'give', bought: 'buy', sold: 'sell', taken: 'take', written: 'write', shown: 'show', kept: 'keep', held: 'hold', lent: 'lend', built: 'build', brought: 'bring' };
  const is = (v: string) => word === `${v}ed` || word === `${v}d` || word === `${v}${v.at(-1)}ed` || word === v.replace(/y$/, 'ied') || odd[word] === v;
  return [...L.preds.values()].find((p) => {
    const first = L.verb(p, 'en').parts[0];
    return p.places.length > 1 && 'lit' in first && !/^be\b/.test(first.lit) && is(first.lit.split(' ')[0]);
  })?.id;
}

/**
 * 名词前面少了“某、该、每个”，属性前面少了“谁的”，是初学的人最常犯的错。
 * 补上试试：补了就能整句读通，毛病就出在这里。
 */
function missing(c: Ctx, L: Lexicon, src: string, lang: Lang): Fault | undefined {
  const end = src[c.toks.at(-1)!.b] === '?' || src[c.toks.at(-1)!.b] === '？' ? '?' : '.';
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
      const upTo = (j: number) => src.slice(at.a, toks[j - 1].b);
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

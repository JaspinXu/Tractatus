/** 写到这里，接下来能写什么：网页里那一排牌子。 */
import { inflections } from './en.ts';
import { Ctx, keywords } from './grammar.ts';
import type { Lexicon } from './lexicon.ts';
import { SURFACES } from './surfaces.ts';
import { lex as lexWords, pieces, type Tok } from './text.ts';
import type { Lang } from './types.ts';

const keywordSet = new Set(keywords());
const unique = (xs: string[], cap: boolean) => [...new Set(cap ? xs.map((x) => x[0].toUpperCase() + x.slice(1)) : xs)];

/**
 * 写到这里，接下来能写什么。文法走到句尾时本来想要的东西，就是答案；
 * 最后一个词没写完时，把它当作开头去找。返回的是整个词组（“is damaged”），由 complete 接上去。
 */
export function suggest(L: Lexicon, text: string, lang: Lang): string[] {
  const toks = lexWords(text);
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
        else if (w && !keywordSet.has(w) && !/[…“”]/.test(w) && apt(L, w, toks.slice(0, n), lang)) words.add(w);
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
function apt(L: Lexicon, word: string, before: Tok[], lang: Lang): boolean {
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

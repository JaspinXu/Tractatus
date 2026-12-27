/**
 * 用字写的数：twelve、3 million、三十、5 万。写法不同，数是同一个；说回来一律写成数字。
 * 只认规矩的写法。“一百五”是 150 还是 105，听的人不一样，不认。
 */
import type { P } from './grammar.ts';
import { Rat } from './rational.ts';

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, million: 1_000_000, billion: 1_000_000_000 };
/** twelve、thirty、thirty-five。 */
function small(w: string): number | undefined {
  const [ten, one, ...rest] = w.split('-');
  if (ONES.includes(w)) return ONES.indexOf(w);
  const [t, o] = [TENS.indexOf(ten), one === undefined ? 0 : ONES.indexOf(one)];
  return t >= 0 && o >= 0 && o < 10 && (one === undefined || o > 0) && !rest.length ? (t + 2) * 10 + o : undefined;
}

const times = (a: string, b: number) => Rat.of(a).mul(Rat.of(b)).toString();

/** 5、five、5 million。 */
export const numberEn: P<string> = (c, i) => {
  const t = c.toks[i];
  const n = t?.k === 'num' ? t.s : t?.k === 'word' ? small(t.s)?.toString() : undefined;
  if (n === undefined) return c.miss(i, '‹number›');
  const scale = c.toks[i + 1]?.k === 'word' ? SCALES[c.toks[i + 1].s] : undefined;
  return [{ v: n, i: i + 1 }, ...(scale ? [{ v: times(n, scale), i: i + 2 }] : [])];
};

const DIGITS = '零一二三四五六七八九';
const BIG: Record<string, number> = { 万: 10_000, 亿: 100_000_000 };
/** 一万以内的数，规矩的念法。 */
function read(n: number): string {
  let out = '';
  let gap = false;
  for (const [unit, size] of [['千', 1000], ['百', 100], ['十', 10], ['', 1]] as const) {
    const d = Math.floor(n / size) % 10;
    if (d) out += (gap && out ? '零' : '') + DIGITS[d] + unit;
    gap = !d;
  }
  return out;
}
/** 三十、一百零五、一万五千。念法不规矩的返回 undefined。 */
function han(s: string): number | undefined {
  const plain = s.replace(/两/g, '二').replace(/〇/g, '零').replace(/^十/, '一十');
  if (plain === '零') return 0;
  for (const [w, size] of [['亿', BIG.亿], ['万', BIG.万]] as const) {
    const at = plain.indexOf(w);
    if (at < 0) continue;
    const [high, rest] = [han(plain.slice(0, at)), plain.slice(at + 1)];
    const low = rest ? han(rest.replace(/^零/, '')) : 0;
    // 一万五：是一万五千，还是一万零五？后面不满一千的，前面要有“零”
    return high === undefined || low === undefined || low >= size || (rest && rest.startsWith('零') !== low < size / 10) ? undefined : high * size + low;
  }
  let n = 0;
  let d = 0;
  for (const ch of plain) {
    const k = DIGITS.indexOf(ch);
    if (k >= 0) d = k;
    else { n += d * ({ 千: 1000, 百: 100, 十: 10 }[ch] ?? NaN); d = 0; }
  }
  n += d;
  return plain && read(n) === plain ? n : undefined;
}

const NUMERAL = /^[零〇一二两三四五六七八九十百千万亿]$/;
/** 数后面接得上的字：量词、倍，和用来接着说下去的几个。不然那个字多半是词的一部分：二手、三好、零件。 */
const AFTER = /^[个位名张件份条本台只家笔次项倍的且或则和与并吗]$/;
/** 5、三十、5 万、9.5 亿。 */
export const numberZh: P<string> = (c, i) => {
  const { toks } = c;
  if (toks[i]?.k === 'num') {
    const size = BIG[toks[i + 1]?.s];
    return [{ v: toks[i].s, i: i + 1 }, ...(size ? [{ v: times(toks[i].s, size), i: i + 2 }] : [])];
  }
  let end = i;
  while (toks[end]?.k === 'han' && NUMERAL.test(toks[end].s)) end++;
  // “五万元”里，“万元”也可以是自己定义的单位；“三千克”里的“千”也一样
  const ends = [end, ...(end - i > 1 && /[千万亿]/.test(toks[end - 1].s) ? [end - 1] : [])];
  const counts = (j: number) => toks[j]?.k !== 'han' || c.lex.unitWords('zh', toks, j).length > 0 || (AFTER.test(toks[j].s) && !(toks[i].s === '零' && toks[j].s !== '个'));
  const out = ends.filter((j) => j > i && counts(j)).flatMap((j) => { const n = j > i ? han(toks.slice(i, j).map((t) => t.s).join('')) : undefined; return n === undefined ? [] : [{ v: String(n), i: j }]; });
  return out.length ? out : c.miss(i, '‹数字›');
};

/**
 * 用字写的数：twelve、3 million、三十、5 万。写法不同，数是同一个；说回来一律写成数字。
 * 只认规矩的写法。“一百五”是 150 还是 105，听的人不一样，不认。
 */
import type { P } from './grammar.ts';
import { Rat } from './rational.ts';

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const SCALES: [string, number][] = [['billion', 1_000_000_000], ['million', 1_000_000], ['thousand', 1000]];
/** twelve、thirty、thirty-five。 */
function small(w: string): number | undefined {
  const [ten, one, ...rest] = w.split('-');
  if (ONES.includes(w)) return ONES.indexOf(w);
  const [t, o] = [TENS.indexOf(ten), one === undefined ? 0 : ONES.indexOf(one)];
  return t >= 0 && o >= 0 && o < 10 && (one === undefined || o > 0) && !rest.length ? (t + 2) * 10 + o : undefined;
}

const times = (a: string, b: number) => Rat.of(a).mul(Rat.of(b)).toString();

/**
 * 5、five、a hundred、two hundred and fifty、five hundred thousand、1.5 million。
 * 每个说得完整的地方都算一个数，后面接不接得上由文法去看。
 */
export const numberEn: P<string> = (c, i) => {
  const { toks } = c;
  const word = (k: number) => (toks[k]?.k === 'word' ? toks[k].s : undefined);
  /** 从 k 起一个不到 top 的数，写到哪里、是多少。 */
  const upTo = (k: number, top: number): { v: Rat; i: number }[] => {
    const scales = SCALES.filter(([, size]) => size < top);
    const first = toks[k]?.k === 'num' ? Rat.of(toks[k].s) : word(k) === 'a' && ['hundred', ...SCALES.map(([w]) => w)].includes(word(k + 1) ?? '') ? Rat.of(1) : word(k) !== undefined ? small(word(k)!) : undefined;
    if (first === undefined) return [];
    const and = (at: number) => (word(at) === 'and' ? at + 1 : at);
    const base = { v: first instanceof Rat ? first : Rat.of(first), i: k + 1 };
    const out = word(k) === 'a' ? [] : [base];
    if (word(base.i) === 'hundred') {
      const hundreds = { v: base.v.mul(Rat.of(100)), i: base.i + 1 };
      const rest = word(and(hundreds.i)) !== undefined ? small(word(and(hundreds.i))!) : undefined;
      out.push(hundreds, ...(rest ? [{ v: hundreds.v.add(Rat.of(rest)), i: and(hundreds.i) + 1 }] : []));
    }
    for (const x of [...out, ...(word(k) === 'a' ? [base] : [])]) for (const [w, size] of scales) if (word(x.i) === w) {
      const big = { v: x.v.mul(Rat.of(size)), i: x.i + 1 };
      // three thousand five：是 3005 还是 3500？不满一百的，前面要有 and
      const rest = word(and(big.i)) === undefined ? [] : upTo(and(big.i), size).filter((y) => and(big.i) > big.i || y.v.cmp(Rat.of(100)) >= 0);
      out.push(big, ...rest.map((y) => ({ v: big.v.add(y.v), i: y.i })));
    }
    return out;
  };
  const got = upTo(i, Infinity);
  return got.length ? got.map(({ v, i }) => ({ v: v.toString(), i })) : c.miss(i, '‹number›');
};

const DIGITS = '零一二三四五六七八九';
/** 用 Map：后面跟着的可能是任何字，叫 constructor 的也有。 */
const BIG = new Map([['万', 10_000], ['亿', 100_000_000]]);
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
  for (const [w, size] of [...BIG].reverse()) {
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
    const size = BIG.get(toks[i + 1]?.s);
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

/** 用字写的数：写法不同，数是同一个；念法不规矩的不认。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';

const WORDS = 'A box is a kind of thing. = 箱子是一种事物。\nA box has a weight, which is a number. = 箱子有重量，是数字。\nB1 is a box.\n';
/** 这句话里的数是多少；读不懂就是 undefined。 */
const read = (text: string): string | undefined => {
  const p = compile(WORDS + text);
  const c = (p.items.at(-1)!.sense as { concls?: { f: { b: { v: { n: string } } } }[] } | undefined)?.concls?.[0].f;
  return c && c.b.v.n;
};

test('中文数字，规矩的念法都认得，一万以内一个不错', () => {
  const digits = '零一二三四五六七八九';
  const said = (n: number): string => {
    if (n < 10) return digits[n];
    if (n < 100) return `${n < 20 ? '' : digits[Math.floor(n / 10)]}十${n % 10 ? digits[n % 10] : ''}`;
    // 一百一十：中间的“一”要说出来
    const low = (m: number) => (m >= 10 && m < 20 ? `一${said(m)}` : said(m));
    const [unit, size] = n < 1000 ? ['百', 100] : ['千', 1000];
    const rest = n % (size as number);
    return `${digits[Math.floor(n / (size as number))]}${unit}${rest ? `${rest < (size as number) / 10 ? '零' : ''}${low(rest)}` : ''}`;
  };
  for (let n = 1; n < 10000; n += n < 120 ? 1 : 37) assert.equal(read(`B1 的重量是${said(n)}。`), String(n), said(n));
});

test('万、亿，和写在数字后面的“万”', () => {
  for (const [s, n] of [['零', 0], ['三百万', 3e6], ['一万零五', 10005], ['一万五千', 15000], ['五亿三千万', 5.3e8], ['两百', 200], [' 5 万', 5e4], [' 9.5 万', 95000], [' 3 亿', 3e8]] as const) assert.equal(read(`B1 的重量是${s}。`), String(n), s);
  // 一百五是 150 还是 105，一万五是 15000 还是 10005：听的人不一样
  for (const s of ['一百五', '一万五', '一千五', '二〇二六', '三五']) assert.equal(read(`B1 的重量是${s}。`), undefined, s);
});

test('英文的数', () => {
  for (const [s, n] of [['one', 1], ['twelve', 12], ['thirty-five', 35], ['five hundred', 500], ['5 million', 5e6], ['1.5 million', 1.5e6], ['a hundred', 100], ['five hundred thousand', 5e5], ['two hundred and fifty', 250], ['three thousand five hundred', 3500], ['one thousand two hundred and fifty', 1250], ['three thousand and five', 3005]] as const) assert.equal(read(`B1's weight is ${s}.`), String(n), s);
  // three thousand five：3005 还是 3500
  for (const s of ['twenty-ten', 'hundred', 'three thousand five']) assert.equal(read(`B1's weight is ${s}.`), undefined, s);
});

test('数后面跟着 constructor 这样的词，也只是一个没定义的词', () => {
  for (const w of ['constructor', 'toString', 'valueOf', '__proto__']) {
    for (const text of [`B1's weight is 5 ${w}.`, `B1 的重量是 5 ${w}。`]) assert.ok(compile(WORDS + text).problems.length > 0, text);
  }
});

/**
 * 一条禁止，不该被它自己的条件违反（4.3）。
 *
 * “如果小安提交 O1，则任何顾客都不得提交 O1”：连小安也算，条件一成立就违反了，所以说的是别的顾客；
 * “如果小安提交某订单，则任何顾客都不得提交任何订单”看不出除外的是谁，就得退回去问。
 * 条件可以说名字、说“该订单的买家”、说有几个、写在“或”里；这里把三十来种条件和二十种禁止配起来，
 * 每一句收下的，都配上刚好让条件成立的事实，放进引擎里看：什么也没多做，就不该有人违反。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, judge } from '../src/index.ts';
import type { Lang } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

/** 条件，和刚好让它成立的事实。说的是随便哪一位、哪一张的，事实里用没有点过名的 Cid、Dan、O9。 */
const IF: Record<Lang, [cond: string, facts: string][]> = {
  en: [['Ann places O1', 'Ann places O1.'], ['O1 is placed by Ann', 'Ann places O1.'], ["O1's buyer places O1", "O1's buyer is Cid. Cid places O1."], ["an order's buyer places the order", "O9's buyer is Cid. Cid places O9."], ["Ann's sponsor places O1", "Ann's sponsor is Cid. Cid places O1."], ['a customer places O1', 'Cid places O1.'], ['Ann places an order', 'Ann places O9.'], ['a customer places an order', 'Cid places O9.'], ['a member places O1', 'Cid is a member. Cid places O1.'], ['a member places an order', 'Cid is a member. Cid places O9.'], ['Ann places O1 or Bob places O2', 'Ann places O1.'], ['a customer places O1 or O2', 'Cid places O2.'], ['Ann places O1 and Ann refers Bob', 'Ann places O1. Ann refers Bob.'], ['Ann places at least 1 order', 'Ann places O9.'], ['Ann places exactly 1 order', 'Ann places O9.'], ['the number of orders that Ann places is 1', 'Ann places O9.'], ['the number of customers who place O1 is more than 0', 'Cid places O1.'], ['Ann places a late order', 'O9 is late. Ann places O9.'], ['at least 1 customer places O1', 'Cid places O1.'], ['there is a customer who places O1', 'Cid places O1.'], ['Ann refers Bob', 'Ann refers Bob.'], ['a customer refers Bob', 'Cid refers Bob.'], ['a customer refers a customer', 'Cid refers Dan.'], ["Ann refers O1's buyer", "O1's buyer is Cid. Ann refers Cid."], ["a customer refers the customer's sponsor", "Cid's sponsor is Dan. Cid refers Dan."], ["an order's buyer refers Bob", "O9's buyer is Cid. Cid refers Bob."], ['O1 is late', 'O1 is late.'], ['an order is late', 'O9 is late.'], ['Ann is a member', 'Ann is a member.'], ["O1's buyer is a member", "O1's buyer is Cid. Cid is a member."], ['a customer who is a member places O1', 'Cid is a member. Cid places O1.'], ['O1 is placed by a customer who refers Ann', 'Cid refers Ann. Cid places O1.']],
  zh: [['小安提交 O1', '小安提交 O1。'], ['O1 是小安提交的', '小安提交 O1。'], ['O1 的买家提交 O1', 'O1 的买家是 Cid。Cid 提交 O1。'], ['某订单的买家提交该订单', 'O9 的买家是 Cid。Cid 提交 O9。'], ['小安的担保人提交 O1', '小安的担保人是 Cid。Cid 提交 O1。'], ['某顾客提交 O1', 'Cid 提交 O1。'], ['小安提交某订单', '小安提交 O9。'], ['某顾客提交某订单', 'Cid 提交 O9。'], ['某会员提交 O1', 'Cid 是会员。Cid 提交 O1。'], ['小安提交 O1，或 Bob 提交 O2', '小安提交 O1。'], ['小安提交至少 1 个订单', '小安提交 O9。'], ['小安提交的订单的数量是 1', '小安提交 O9。'], ['提交 O1 的顾客的数量超过 0', 'Cid 提交 O1。'], ['有顾客提交 O1', 'Cid 提交 O1。'], ['小安推荐 Bob', '小安推荐 Bob。'], ['某顾客推荐 Bob', 'Cid 推荐 Bob。'], ['小安推荐 O1 的买家', 'O1 的买家是 Cid。小安推荐 Cid。'], ['某订单的买家推荐 Bob', 'O9 的买家是 Cid。Cid 推荐 Bob。'], ['O1 延误', 'O1 延误。'], ['某订单延误', 'O9 延误。'], ['小安是会员', '小安是会员。'], ['O1 的买家是会员', 'O1 的买家是 Cid。Cid 是会员。']],
};
const BAN: Record<Lang, string[]> = {
  en: ['no customer may place O1', 'no customer may place the order', 'no customer may place an order', 'no customer may place any order', 'Ann must not place an order', 'no member may place O1', 'O1 must not be placed by any customer', 'there must be no customer who places O1', 'no customer may place a late order', 'no order may be placed by Ann', 'no customer may refer Bob', 'no customer may refer a customer', 'Ann must not refer a customer', "no customer may refer O1's buyer", 'no order may be late', 'no customer may be a member', 'no customer may place O1 or refer Bob', 'Bob must be a member, and no customer may place O1'],
  zh: ['任何顾客都不得提交 O1', '任何顾客都不得提交该订单', '任何顾客都不得提交任何订单', '小安不得提交任何订单', '任何会员都不得提交 O1', 'O1 不得由任何顾客提交', '不得有任何提交 O1 的顾客', '任何顾客都不得提交任何延误的订单', '任何顾客都不得推荐 Bob', '任何顾客都不得推荐任何顾客', '小安不得推荐任何顾客', '任何顾客都不得推荐 O1 的买家', '任何订单都不得延误', '任何顾客都不得是会员', 'Bob 必须是会员，且任何顾客都不得提交 O1'],
};

for (const lang of ['en', 'zh'] as const) {
  test(`${lang}：${IF[lang].length} 种条件、${BAN[lang].length} 种禁止，条件一成立，不会单凭它自己就违反了`, () => {
    const odd: string[] = [];
    let taken = 0;
    for (const [cond, facts] of IF[lang]) for (const ban of BAN[lang]) {
      const text = lang === 'en' ? `If ${cond}, then ${ban}.` : `如果${cond}，则${ban}。`;
      const p = compile(`${WORDS}\nCid and Dan are customers. O9 is an order.\n${facts}\n${text}`);
      if (p.problems.length) continue;
      taken++;
      // “Bob 必须是会员”那半句不在话下
      const broken = judge(p).broken.filter((x) => !/^Bob (is not a member|不是会员)/.test(x.text));
      if (broken.length) odd.push(`${text} → ${broken.map((x) => x.text).join(' ')}`);
    }
    assert.deepEqual(odd, []);
    assert.ok(taken > IF[lang].length * BAN[lang].length * 0.6, `只收了 ${taken} 句`);
  });
}

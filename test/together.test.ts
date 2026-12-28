/**
 * 两件事并在一句里说，和分成两句说，是一回事。
 *
 * “如果小安推荐小博，则每个顾客都必须提交 O1 且不得推荐小博”：后一件说的是小安以外的人（连她也算就自己打自己），
 * 前一件小安照样得做。为一个结论添的条件、除外的人，漏到旁边那个结论上，就把它说松了；拆开来一比就知道。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Lang } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

const IF: Record<Lang, string[]> = {
  en: ['', 'Ann refers Bob', 'Ann places O1', 'Bob places O1 and Ann refers Bob', 'O1 is late', 'Ann is a member', 'Ann does not refer Bob', 'Ann refers every customer', 'Ann places at least 2 orders', 'no customer refers Bob', 'a member places O1', 'an order is late', 'Ann refers a customer', 'Ann refers a customer who is a member', "O1's total is more than 5 SGD", "Ann places an order whose total is more than O1's total", 'Bob is the sponsor of Ann', 'O1 is damaged or late'],
  zh: ['', '小安推荐 Bob', '小安提交 O1', 'Bob 提交 O1，且小安推荐 Bob', 'O1 延误', '小安是会员', '小安没有推荐 Bob', '小安推荐每个顾客', '小安提交至少 2 个订单', '没有顾客推荐 Bob', '某会员提交 O1', '某订单延误', '小安推荐某顾客', '小安推荐某是会员的顾客', 'O1 的总额超过 5 新元', '小安提交某总额超过 O1 的总额的订单', '小安的担保人是 Bob', 'O1 是损坏的或延误的'],
};
const WHO: Record<Lang, string[]> = { en: ['Ann ', 'every customer ', 'every member ', 'every customer who refers Ann ', 'Marina '], zh: ['小安', '每个顾客都', '每个会员都', '每个推荐小安的顾客都', 'Marina '] };
const DUTY: Record<Lang, string[]> = {
  en: ['must place O1', 'must not refer Bob', 'must not refer Ann', 'must not place an order', 'must refer at least 1 member', 'must be a member', 'must not refer a customer', 'must place every order', 'must not place O1', 'must refer Bob', 'must place at most 2 orders', 'must not refer a customer who places O1', 'must not offer O1 to Ann', 'must send O1 to Home'],
  zh: ['必须提交 O1', '不得推荐 Bob', '不得推荐小安', '不得提交任何订单', '必须推荐至少 1 个会员', '必须是会员', '不得推荐任何顾客', '必须提交每个订单', '不得提交 O1', '必须推荐 Bob', '必须提交至多 2 个订单', '不得推荐任何提交 O1 的顾客', '不得给小安提供 O1', '必须把 O1 寄到家'],
};
const say = (lang: Lang, c: string, then: string) => (lang === 'en' ? (c ? `If ${c}, then ${then}.` : `${then[0].toUpperCase()}${then.slice(1)}.`) : c ? `如果${c}，则${then}。` : `${then}。`);

const p = compile(WORDS);
const rules = (key: string) => [...new Set(key.split(' ; '))].sort();
for (const lang of ['en', 'zh'] as const) {
  test(`${lang}：一个主语要做的两件事，并着说和分开说一样`, () => {
    const odd: string[] = [];
    let taken = 0;
    for (const c of IF[lang]) for (const who of WHO[lang]) {
      const one = DUTY[lang].map((d) => p.means(say(lang, c, who + d)));
      DUTY[lang].forEach((d, i) => [1, 4].forEach((step) => {
        const k = (i + step) % DUTY[lang].length;
        if (one[i] === null || one[k] === null) return;
        const text = say(lang, c, `${who}${d}${lang === 'en' ? ' and ' : '且'}${DUTY[lang][k]}`);
        const both = p.means(text);
        if (both === null) return;
        taken++;
        if (rules(both).join('\n') !== rules(`${one[i]} ; ${one[k]}`).join('\n')) odd.push(text);
      }));
    }
    assert.deepEqual(odd, []);
    assert.ok(taken > 1000, `只收了 ${taken} 句`);
  });
}

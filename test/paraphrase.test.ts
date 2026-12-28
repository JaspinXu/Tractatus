/**
 * 换一种说法，意思不该变。
 *
 * “No order's total may be more than …”和“An order's total must not be more than …”说的是同一件事，
 * “任何订单的总额都不得超过……”也是。这里把同一句话的几种说法排在一起，再把二十几种宾语、二十几种数目换进去：
 * 每一种说法可以收，也可以退回去问，可是收下的几种必须是同一个意思。
 * 哪一种说法走了另一条路、少问了一句，当场就对不上。这张表不用裁判：各种说法互相作证。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import { WORDS } from './words.ts';

type Pair = [en: string | null, zh: string | null];
/** 每一行是同一句话的几种说法。X 是换进去的那一块。 */
type Ways = Record<string, string[]>;

const THINGS: Pair[] = [
  ['O1', ' O1'], ['O1 or O2', ' O1 或 O2'], ['O1 and O2', ' O1 和 O2'], ['both O1 and O2', null], ['neither O1 nor O2', null], ['an order or O1', '某订单或 O1'],
  ['an order', '某订单'], ['an order that is late', '某延误的订单'], ['an order that Ann does not place', '某小安没有提交的订单'], ['an order whose total is more than 5 SGD', '某总额超过 5 新元的订单'],
  ['any order', '任何订单'], ['any order that is late', '任何延误的订单'], ['any order whose buyer is a member', '任何买家是会员的订单'],
  ['every order', '每个订单'], ['every order that is late', '每个延误的订单'], ['the orders that are late', '延误的订单'], ['all the orders that are late', '所有延误的订单'],
  ['at least 1 order', '至少 1 个订单'], ['at least 2 orders', '至少 2 个订单'], ['more than 2 orders', '超过 2 个订单'], ['exactly 2 orders', '恰好 2 个订单'], ['at most 2 orders', '至多 2 个订单'], ['fewer than 2 orders', '少于 2 个订单'], ['2 orders', ' 2 个订单'], ['at least 2 orders that are late', '至少 2 个延误的订单'],
  ['no order', null], ['orders', '订单'], ['late orders', '延误的订单'],
];
const DOING: Ways = {
  不许: ['A customer must not place X.', 'No customer may place X.', 'There must be no customer who places X.', 'There must not be a customer who places X.', 'For every customer, the customer must not place X.', '任何顾客都不得提交X。', '每个顾客都不得提交X。', '不得有提交X的顾客。', '不得有任何提交X的顾客。', '对于每个顾客，该顾客不得提交X。', '顾客不得提交X。'],
  有条件地不许: ['If Bob is a member, then no customer may place X.', 'If Bob is a member, then a customer must not place X.', 'No customer may place X, unless Bob is not a member.', '如果 Bob 是会员，则任何顾客都不得提交X。', '任何顾客都不得提交X，除非 Bob 不是会员。'],
  必须: ['Every customer must place X.', 'For every customer, the customer must place X.', '每个顾客都必须提交X。', '对于每个顾客，该顾客必须提交X。'],
  一个也没有: ['No customer places X.', 'There is no customer who places X.', '没有顾客提交X。', '没有提交X的顾客。', '不存在提交X的顾客。'],
  要是一个也没有: ['If no customer places X, then Bob is a member.', 'If there is no customer who places X, then Bob is a member.', '如果没有顾客提交X，则 Bob 是会员。', '如果没有提交X的顾客，则 Bob 是会员。', '如果不存在提交X的顾客，则 Bob 是会员。'],
  要是小安没有: ['If Ann does not place X, then Bob is a member.', 'Bob is a member, unless Ann places X.', '如果小安没有提交X，则 Bob 是会员。', 'Bob 是会员，除非小安提交X。'],
  做了的: ['Every customer who places X must refer Bob.', 'If a customer places X, then the customer must refer Bob.', 'For every customer, if the customer places X, then the customer must refer Bob.', '每个提交X的顾客都必须推荐 Bob。', '如果某顾客提交X，则该顾客必须推荐 Bob。', '对于每个顾客，如果该顾客提交X，则该顾客必须推荐 Bob。'],
  没做的: ['Every customer who does not place X must refer Bob.', 'If a customer does not place X, then the customer must refer Bob.', 'Every customer must refer Bob, unless the customer places X.', '每个没有提交X的顾客都必须推荐 Bob。', '如果某顾客没有提交X，则该顾客必须推荐 Bob。', '每个顾客都必须推荐 Bob，除非该顾客提交X。'],
  做了的不许: ['No customer who places X may refer Bob.', 'If a customer places X, then the customer must not refer Bob.', '任何提交X的顾客都不得推荐 Bob。', '如果某顾客提交X，则该顾客不得推荐 Bob。'],
  没做的不许: ['No customer who does not place X may refer Bob.', 'No customer may refer Bob, unless the customer places X.', '任何没有提交X的顾客都不得推荐 Bob。', '任何顾客都不得推荐 Bob，除非该顾客提交X。'],
  不要: ['Do not refund X.', 'You must not refund X.', '不要为X退款。', '你不得为X退款。'],
  去做: ['Refund X.', 'You must refund X.', '为X退款。', '你必须为X退款。'],
  问有没有: ['Does Ann place X?', '小安提交X吗？', '小安是不是提交X？'],
  问哪些: ['Which customers place X?', '哪些顾客提交X？'],
  问哪些没有: ['Which customers do not place X?', '哪些顾客没有提交X？'],
};

/** 换一个动词，换一个位置：X 可以是推荐的人、提供的东西、给谁。 */
const PEOPLE: Pair[] = [
  ['Ann', '小安'], ['Ann or Bob', '小安或 Bob '], ['Ann and Bob', '小安和 Bob '], ['a customer', '某顾客'], ['a member', '某会员'], ['any member', '任何会员'], ['any customer', '任何顾客'], ['every member', '每个会员'], ['every customer', '每个顾客'], ['the members', '会员'], ['members', '会员'], ['no member', null],
  ["O1's buyer", ' O1 的买家'], ['the buyer of O1 or O2', ' O1 或 O2 的买家'], ['the buyer of O1 and O2', ' O1 和 O2 的买家'], ['the buyers of the late orders', '延误的订单的买家'], ["an order's buyer", '某订单的买家'], ['the buyer of a late order', '某延误的订单的买家'], ['the buyer of any late order', '任何延误的订单的买家'], ['the buyer of every late order', '每个延误的订单的买家'],
  ['at least 1 member', '至少 1 个会员'], ['at least 2 members', '至少 2 个会员'], ['more than 2 members', '超过 2 个会员'], ['a customer who places O1', '某提交 O1 的顾客'], ['a customer that Ann refers', '某小安推荐的顾客'], ['a customer who refers Ann', '某推荐小安的顾客'], ['a customer whose sponsor is a member', '某担保人是会员的顾客'], ["Ann's sponsor", '小安的担保人'], ['the sponsor of Ann or Bob', '小安或 Bob 的担保人'],
];
/** 一个主语（客人、店）做一件事，和它没有做这件事时另外要做的事。 */
function doing([noun, that, name, 名, 词]: string[], [do_, does, 做]: string[], [duty, 该做]: string[]): Ways {
  return {
    不许: [`A ${noun} must not ${do_}.`, `No ${noun} may ${do_}.`, `There must be no ${noun} ${that} ${does}.`, `There must not be a ${noun} ${that} ${does}.`, `For every ${noun}, the ${noun} must not ${do_}.`, `任何${词}都不得${做}。`, `每个${词}都不得${做}。`, `不得有任何${做}的${词}。`, `对于每个${词}，该${词}不得${做}。`],
    有条件地不许: [`If O2 is damaged, then no ${noun} may ${do_}.`, `If O2 is damaged, then a ${noun} must not ${do_}.`, `No ${noun} may ${do_}, unless O2 is not damaged.`, `如果 O2 是损坏的，则任何${词}都不得${做}。`, `任何${词}都不得${做}，除非 O2 不是损坏的。`],
    必须: [`Every ${noun} must ${do_}.`, `For every ${noun}, the ${noun} must ${do_}.`, `每个${词}都必须${做}。`, `对于每个${词}，该${词}必须${做}。`],
    一个也没有: [`No ${noun} ${does}.`, `There is no ${noun} ${that} ${does}.`, `没有${词}${做}。`, `没有${做}的${词}。`, `不存在${做}的${词}。`],
    要是一个也没有: [`If no ${noun} ${does}, then O2 is damaged.`, `If there is no ${noun} ${that} ${does}, then O2 is damaged.`, `如果没有${词}${做}，则 O2 是损坏的。`, `如果不存在${做}的${词}，则 O2 是损坏的。`],
    要是那位没有: [`If ${name} does not ${do_}, then O2 is damaged.`, `O2 is damaged, unless ${name} ${does}.`, `如果${名}没有${做}，则 O2 是损坏的。`, `O2 是损坏的，除非${名}${做}。`],
    做了的: [`Every ${noun} ${that} ${does} must ${duty}.`, `If a ${noun} ${does}, then the ${noun} must ${duty}.`, `For every ${noun}, if the ${noun} ${does}, then the ${noun} must ${duty}.`, `每个${做}的${词}都必须${该做}。`, `如果某${词}${做}，则该${词}必须${该做}。`, `对于每个${词}，如果该${词}${做}，则该${词}必须${该做}。`],
    没做的: [`Every ${noun} ${that} does not ${do_} must ${duty}.`, `If a ${noun} does not ${do_}, then the ${noun} must ${duty}.`, `每个没有${做}的${词}都必须${该做}。`, `如果某${词}没有${做}，则该${词}必须${该做}。`],
    做了的不许: [`No ${noun} ${that} ${does} may ${duty}.`, `If a ${noun} ${does}, then the ${noun} must not ${duty}.`, `任何${做}的${词}都不得${该做}。`, `如果某${词}${做}，则该${词}不得${该做}。`],
    问: [`Does ${name} ${do_}?`, `${名.trim()}${做}吗？`],
    问哪些: [`Which ${noun}s ${do_}?`, `哪些${词}${做}？`],
    问哪些没有: [`Which ${noun}s do not ${do_}?`, `哪些${词}没有${做}？`],
  };
}
const CUSTOMER = ['customer', 'who', 'Ann', '小安', '顾客'], SHOP = ['shop', 'that', 'Marina', ' Marina ', '商店'];
const VERBS: [name: string, ways: Ways, blocks: Pair[]][] = [
  ['推荐谁', doing(CUSTOMER, ['refer X', 'refers X', '推荐X'], ['place O2', '提交 O2']), PEOPLE],
  ['给小安提供什么', doing(SHOP, ['offer X to Ann', 'offers X to Ann', '给小安提供X'], ['send O2 to Home', '把 O2 寄到家']), THINGS],
  ['给谁提供 O1', doing(SHOP, ['offer O1 to X', 'offers O1 to X', '给X提供 O1'], ['send O2 to Home', '把 O2 寄到家']), PEOPLE],
  ['把什么寄到家', doing(SHOP, ['send X to Home', 'sends X to Home', '把X寄到家'], ['send O2 to Home', '把 O2 寄到家']), THINGS],
];
/** 说的是订单的什么（买家、状态）是谁、是哪一种。 */
const being = (what: string, 什么: string): Ways => ({
  不许: [`An order's ${what} must not be X.`, `Every order's ${what} must not be X.`, `No order's ${what} may be X.`, `There must be no order whose ${what} is X.`, `For every order, the order's ${what} must not be X.`, `任何订单的${什么}都不得是X。`, `每个订单的${什么}都不得是X。`, `不得有任何${什么}是X的订单。`, `对于每个订单，该订单的${什么}不得是X。`],
  必须: [`Every order's ${what} must be X.`, `For every order, the order's ${what} must be X.`, `每个订单的${什么}都必须是X。`, `对于每个订单，该订单的${什么}必须是X。`],
  一个也没有: [`No order's ${what} is X.`, `There is no order whose ${what} is X.`, `没有订单的${什么}是X。`, `没有${什么}是X的订单。`, `不存在${什么}是X的订单。`],
  要是一个也没有: [`If no order's ${what} is X, then O2 is damaged.`, `If there is no order whose ${what} is X, then O2 is damaged.`, `如果没有订单的${什么}是X，则 O2 是损坏的。`, `如果不存在${什么}是X的订单，则 O2 是损坏的。`],
  要是不: [`If O1's ${what} is not X, then O2 is damaged.`, `O2 is damaged, unless O1's ${what} is X.`, `如果 O1 的${什么}不是X，则 O2 是损坏的。`, `O2 是损坏的，除非 O1 的${什么}是X。`],
  那样的: [`Every order whose ${what} is X must have a coupon.`, `If an order's ${what} is X, then the order must have a coupon.`, `每个${什么}是X的订单都必须有优惠码。`, `如果某订单的${什么}是X，则该订单必须有优惠码。`],
  不是那样的: [`Every order whose ${what} is not X must have a coupon.`, `If an order's ${what} is not X, then the order must have a coupon.`, `Every order must have a coupon, unless the order's ${what} is X.`, `每个${什么}不是X的订单都必须有优惠码。`, `如果某订单的${什么}不是X，则该订单必须有优惠码。`, `每个订单都必须有优惠码，除非该订单的${什么}是X。`],
  问: [`Is O1's ${what} X?`, `O1 的${什么}是X吗？`],
});
const LOOKS: Ways = {
  不许: ['An order must not be X.', 'Every order must not be X.', 'No order may be X.', 'There must be no order that is X.', 'For every order, the order must not be X.', '任何订单都不得是X。', '每个订单都不得是X。', '不得有任何X订单。', '对于每个订单，该订单不得是X。'],
  必须: ['Every order must be X.', 'For every order, the order must be X.', '每个订单都必须是X。', '对于每个订单，该订单必须是X。'],
  一个也没有: ['There is no order that is X.', '没有X订单。', '不存在X订单。'],
  要是不: ['If O1 is not X, then Ann is a member.', 'Ann is a member, unless O1 is X.', '如果 O1 不是X，则小安是会员。', '小安是会员，除非 O1 是X。'],
  那样的: ['Every order that is X must have a coupon.', 'If an order is X, then the order must have a coupon.', '每个X订单都必须有优惠码。', '如果某订单是X，则该订单必须有优惠码。'],
  不是那样的: ['Every order that is not X must have a coupon.', 'If an order is not X, then the order must have a coupon.', 'Every order must have a coupon, unless the order is X.', '每个不是X订单都必须有优惠码。', '如果某订单不是X，则该订单必须有优惠码。', '每个订单都必须有优惠码，除非该订单是X。'],
  问哪些不是: ['Which orders are not X?', '哪些订单不是X？'],
};
VERBS.push(
  ['买家是谁', being('buyer', '买家'), PEOPLE],
  ['状态是哪个', being('status', '状态'), [['paid', '已付款'], ['draft or paid', '草稿或已付款']]],
  ['是什么样', LOOKS, [['damaged', '损坏的'], ['damaged or late', '损坏的或延误的'], ['damaged and late', '损坏的且延误的'], ['refundable, damaged or late', '可退款的、损坏的或延误的']]],
);

const AMOUNTS: Pair[] = [
  ['5 SGD', ' 5 新元'], ['5 SGD or 10 SGD', ' 5 新元或 10 新元'], ['5 SGD and 10 SGD', ' 5 新元和 10 新元'], ["O2's total", ' O2 的总额'], ["O1's total or O2's total", ' O1 的总额或 O2 的总额'], ['the total of O1 or O2', ' O1 或 O2 的总额'], ['the total of O1 and O2', ' O1 和 O2 的总额'],
  ["an order's total", '某订单的总额'], ['the total of an order that Ann places', '某小安提交的订单的总额'], ['the total of a late order', '某延误的订单的总额'], ["every order's total", '每个订单的总额'], ['the total of every order that Ann places', '每个小安提交的订单的总额'],
  ['the total of the orders that Ann places', '小安提交的订单的总额'], ['the total of at least 1 order', '至少 1 个订单的总额'], ['the total of at least 2 orders', '至少 2 个订单的总额'], ['the total of more than 2 orders', '超过 2 个订单的总额'], ["no order's total", null],
  ['the largest total of the late orders', '延误的订单的最大总额'], ['the sum of the totals of the late orders', '延误的订单的总额之和'], ['twice the total of O2', ' O2 的总额的 2 倍'], ['50% of the total of O2', ' O2 的总额的 50%'], ["O2's total + 5 SGD", ' O2 的总额 + 5 新元'],
];
const SIZES: [en: string, zh: string][] = [['more than', '超过'], ['at least', '不低于'], ['less than', '低于'], ['at most', '不超过'], ['', '是']];
const SIZING: Ways = {
  不许: ["An order's total must not be X.", "Every order's total must not be X.", "No order's total may be X.", 'No order may have a total of X.', 'There must be no order whose total is X.', "For every order, the order's total must not be X.", '任何订单的总额都不得X。', '每个订单的总额都不得X。', '不得有任何总额X的订单。', '对于每个订单，该订单的总额不得X。'],
  有条件地不许: ["If Ann is a member, then no order's total may be X.", "If Ann is a member, then an order's total must not be X.", "No order's total may be X, unless Ann is not a member.", '如果小安是会员，则任何订单的总额都不得X。', '任何订单的总额都不得X，除非小安不是会员。'],
  必须: ["Every order's total must be X.", 'Every order must have a total of X.', "For every order, the order's total must be X.", '每个订单的总额都必须X。', '对于每个订单，该订单的总额必须X。'],
  一个也没有: ["No order's total is X.", 'There is no order whose total is X.', '没有订单的总额X。', '没有总额X的订单。', '不存在总额X的订单。'],
  要是一个也没有: ["If no order's total is X, then Ann is a member.", 'If there is no order whose total is X, then Ann is a member.', '如果没有订单的总额X，则小安是会员。', '如果不存在总额X的订单，则小安是会员。'],
  要是: ["If O1's total is X, then Ann is a member.", 'If O1 has a total of X, then Ann is a member.', '如果 O1 的总额X，则小安是会员。'],
  要是不: ["If O1's total is not X, then Ann is a member.", "Ann is a member, unless O1's total is X.", '小安是会员，除非 O1 的总额X。'],
  那样的: ['Every order whose total is X must have a coupon.', "If an order's total is X, then the order must have a coupon.", 'Every order with a total of X must have a coupon.', '每个总额X的订单都必须有优惠码。', '如果某订单的总额X，则该订单必须有优惠码。', '对于每个订单，如果该订单的总额X，则该订单必须有优惠码。'],
  不是那样的: ['Every order whose total is not X must have a coupon.', "If an order's total is not X, then the order must have a coupon.", "Every order must have a coupon, unless the order's total is X.", '每个订单都必须有优惠码，除非该订单的总额X。'],
  问是不是: ["Is O1's total X?", 'Does O1 have a total of X?', 'O1 的总额X吗？'],
};

const p = compile(WORDS);
/** 收下的几种说法里，意思不止一个的。没有一种收下的，也记一笔：表要是读不懂，就什么也查不出来。 */
function compare(ways: Ways, blocks: Pair[]) {
  const split: string[] = [];
  let taken = 0;
  for (const [name, forms] of Object.entries(ways)) for (const [en, zh] of blocks) {
    const seen = new Map<string, string>();
    for (const form of forms) {
      const block = /[一-鿿]/.test(form) ? zh : en;
      if (block === null) continue;
      const text = form.replace('X', block);
      const key = p.means(text);
      if (key === null) continue;
      taken++;
      if (!seen.has(key)) seen.set(key, text);
    }
    if (seen.size > 1) split.push(`${name}：${[...seen.values()].join(' ≠ ')}`);
  }
  return { split, taken };
}

test(`做什么：${Object.keys(DOING).length} 句话的几种说法，${THINGS.length} 种宾语，收下的都是同一个意思`, () => {
  const { split, taken } = compare(DOING, THINGS);
  assert.deepEqual(split, []);
  assert.ok(taken > 900, `只收了 ${taken} 句`);
});
for (const [name, ways, blocks] of VERBS) {
  test(`${name}：${Object.keys(ways).length} 句话的几种说法，${blocks.length} 种填法，收下的都是同一个意思`, () => {
    const { split, taken } = compare(ways, blocks);
    assert.deepEqual(split, []);
    assert.ok(taken > Object.values(ways).flat().length * blocks.length * 0.3, `只收了 ${taken} 句`);
  });
}
for (const [en, zh] of SIZES) {
  test(`比大小（${en || 'is'} / ${zh}）：${Object.keys(SIZING).length} 句话的几种说法，${AMOUNTS.length} 种数目，收下的都是同一个意思`, () => {
    const { split, taken } = compare(SIZING, AMOUNTS.map(([a, b]) => [a && `${en} ${a}`.trim(), b && `${zh}${b}`]));
    assert.deepEqual(split, []);
    assert.ok(taken > 300, `只收了 ${taken} 句`);
  });
}

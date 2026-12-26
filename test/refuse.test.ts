/**
 * 7 不可说的，必须保持沉默。
 * 说不清的句子不许悄悄选一种读法：要么列出每一种，要么说清是哪个词的缘故。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import { WORDS } from './words.ts';

const one = (text: string, ui?: 'en' | 'zh') => {
  const p = compile(`${WORDS}\n${text}`, { ui });
  return { p, mine: p.items.at(-1)!, problem: p.problems[0] };
};

/** 有几种读法的句子，和每一种读法该怎么说。 */
const READINGS: [text: string, readings: string[]][] = [
  ['Every order is not refundable.', ['No order is refundable.', 'Not every order is refundable.']],
  ["Every order's status is not paid.", ["No order's status is paid.", "Not every order's status is paid."]],
  ['Every customer places an order.', ['Every customer places at least 1 order.', 'There is an order that every customer places.']],
  ['每个顾客都提交某订单。', ['每个顾客都提交至少 1 个订单。', '有一个每个顾客都提交的订单。']],
  ['Ann does not place an order.', ['Ann places no order.', 'There is an order that Ann does not place.']],
  ['An order is refundable.', ['Every order is refundable.', 'There is an order that is refundable.']],
  ['At least 2 customers place every order.', ['There are at least 2 customers who place every order.', 'There is no order that fewer than 2 customers place.']],
  [
    'If an order is damaged or is late and is refundable, then refund the order.',
    [
      'For every order, if any of these holds:\n- the order is damaged\n- the order is late and the order is refundable\nthen refund the order.',
      'For every order, if all of these hold:\n- the order is damaged or the order is late\n- the order is refundable\nthen refund the order.',
    ],
  ],
  [
    'If a customer refers customer B who places O1 and is a member, then B refers Ann.',
    ['If a customer refers customer B who places O1 and who is a member, then B refers Ann.', 'If customer B places O1 and customer A refers B and A is a member, then B refers Ann.'],
  ],
];

for (const [text, want] of READINGS) {
  test(`两种读法：${text}`, () => {
    const { problem, p, mine } = one(text);
    assert.equal(problem?.code, 'many-senses', problem?.text);
    assert.equal(mine.id, undefined, '没说清的句子不能有意思');
    assert.deepEqual(problem.readings!.map((r) => r.text), want);
    // 列出来的每一种说法，自己必须只有一个意思，而且正是那一种
    for (const r of problem.readings!) {
      const again = one(r.text);
      const said = again.p.items.at(-1)!;
      assert.ok(said.id || again.problem.code === 'needs-name', `${r.text} → ${again.problem?.text}`);
      if (said.id) assert.equal(said.id, r.id, r.text);
    }
    assert.equal(p.ok, false);
  });
}

/** 看着像歧义，其实只有一种读得通：照常收下。 */
const FINE: [text: string, same: string][] = [
  ['If the number of orders that a customer places is more than 3, then the customer is a member.', 'For every customer, if the number of orders that the customer places is more than 3, then the customer is a member.'],
  ['如果某顾客提交的订单的数量超过 3，则该顾客是会员。', 'For every customer, if the number of orders that the customer places is more than 3, then the customer is a member.'],
  ['每个订单都不是可退款的。', 'No order is refundable.'],
  ['不是每个订单都是可退款的吗？', 'Is not every order refundable?'],
  ['Ann places no order.', '小安没有提交任何订单。'],
  ['No order that is damaged is late.', '如果某订单是损坏的，则该订单没有延误。'],
  ['Do not refund an order that is late.', 'If an order is late, then do not refund the order.'],
  ['If a customer places an order whose total is more than 1 SGD, then the customer is a member.', "If a customer places an order and the order's total is more than 1 SGD, then the customer is a member."],
  ['If an order is damaged or the order is late, then the order is refundable.', 'For every order, if the order is damaged or the order is late, then the order is refundable.'],
];
test('只有一种读得通的句子照常收下', () => {
  for (const [a, b] of FINE) {
    const x = one(a);
    const y = one(b);
    assert.equal(x.problem, undefined, `${a} → ${x.problem?.text}`);
    assert.equal(y.problem, undefined, `${b} → ${y.problem?.text}`);
    assert.equal(x.mine.id, y.mine.id, `${a}\n${x.mine.key}\n${y.mine.key}`);
  }
});

/** 每个被拒绝的句子，和拒绝的理由。 */
const REFUSED: [text: string, code: string, word?: string][] = [
  // 易歧义的词
  ['All orders are refundable.', 'trap', 'All'],
  ['Only members are refundable.', 'trap', 'Only'],
  ['If an order is late, then refund it.', 'trap', 'it'],
  ['Any order is refundable.', 'trap', 'Any'],
  ['Every order should be refundable.', 'trap', 'should'],
  ["If an order's age is within 30 days, then the order is refundable.", 'trap', 'within'],
  ["If an order's age is at most 1 month, then the order is refundable.", 'trap', 'month'],
  ['If an order is large, then the order is refundable.', 'trap', 'large'],
  ['If a customer can place an order, then the customer is a member.', 'trap', 'can'],
  ["O1's total is $120.", 'trap', '$'],
  ['所有订单都是可退款的。', 'trap', '所有'],
  ['只有会员是可退款的。', 'trap', '只有'],
  ['如果某订单的账龄在 30 天以内，则该订单是可退款的。', 'trap', '以内'],
  ['如果某订单延误，则为它退款。', 'trap', '它'],
  ['每个订单都应当是可退款的。', 'trap', '应当'],
  ['如果某订单的账龄不超过 1 个月，则该订单是可退款的。', 'trap', '个月'],
  ['O1 的总额是 120 元。', 'trap', '元'],
  ['小安和小红是会员。', 'trap', '和'],
  ['The refund date is 03/04/2026.', 'odd-date', '03/04/2026'],
  ["O1's total is 1,000 SGD.", 'odd-number', '1,000'],
  // 没定义的词
  ['Carol places O1.', 'undefined', 'Carol'],
  ['小红提交 O1。', 'undefined', '小红'],
  ['Ann buys O1.', 'undefined', 'buys'],
  ['A customer can buy a product.', 'undefined', 'product'],
  ['订单可以是加急订单。', 'place-or-word', '订单'],
  ['If an oder is late, then refund the order.', 'undefined', 'oder'],
  // 一个记号只有一个意思
  ['An order is a kind of thing.', 'already-defined'],
  ['A customer can place an order.', 'already-defined'],
  ['An order can be late.', 'already-defined'],
  ['Ann is an order.', 'never-kind'],
  // 形式不对
  ['O1 places O2.', 'wrong-kind'],
  ["Ann's total is 5 SGD.", 'no-attribute'],
  ["If an order's age is at most 30, then the order is refundable.", 'unit-missing'],
  ["If an order's age is at most 30 SGD, then the order is refundable.", 'units-differ'],
  ["If an order's coupon is not \"X10\", then the order is refundable.", 'maybe-missing'],
  ['If an order has a total, then the order is refundable.', 'always-has'],
  ["If an order is late, then the order's total is 5% of O1's total + 2 SGD.", 'mixed-sum'],
  // 指代
  ['If an order is late, then the customer is a member.', 'no-referent'],
  ['If customer A refers customer B, then the customer is a member.', 'two-referents'],
  ['If a customer is a member, then the customer refers Ann, unless an order is late or the shop sends O1 to Home.', 'no-referent'],
  ['If customer A refers customer B, then C is a member.', 'no-referent'],
  // 没说死，不能断言
  ['There is an order that is late.', 'needs-name'],
  ['Ann places at least 1 order.', 'needs-name'],
  ['There is no shop.', 'names-settle'],
  ['O1 is late or O1 is damaged.', 'or-claim'],
  ["O1's total is at most 5 SGD.", 'bound-claim'],
  ['Refund an order that is late.', 'which-one'],
  ['Ann places O1', 'unfinished'],
];
for (const [text, code, word] of REFUSED) {
  test(`拒绝 ${code}：${text}`, () => {
    for (const ui of ['en', 'zh'] as const) {
      const { p, problem, mine } = one(text, ui);
      assert.ok(problem, '应当拒绝');
      assert.equal(problem.code, code, problem.text);
      assert.ok(problem.text.length > 10);
      if (word) assert.equal(p.src.slice(problem.a, problem.b).toLowerCase().startsWith(word.slice(0, 1).toLowerCase()) && problem.text.includes(word), true, `${problem.text} @${p.src.slice(problem.a, problem.b)}`);
      if (code !== 'needs-name' && code !== 'names-settle' && code !== 'or-claim' && code !== 'bound-claim' && code !== 'kind-claim') assert.equal(mine.id, undefined);
      assert.equal(mine.rules, undefined);
    }
  });
}

test('不光列出读法，还说清分歧在哪里', () => {
  const said = (text: string, ui: 'en' | 'zh') => one(text, ui).problem.text;
  assert.match(said('Every order is not refundable.', 'en'), /2 readings: none of them, or not all of them\?/);
  assert.match(said('Every order is not refundable.', 'zh'), /2 种读法：一个都不，还是不都？/);
  assert.match(said('每个顾客都提交某订单。', 'zh'), /同一个，还是各有各的？/);
  assert.match(said('Every customer places an order.', 'en'), /the same one for all, or one each\?/);
  assert.match(said('Ann does not place an order.', 'en'), /one particular thing, or any at all\?/);
  assert.match(said('If an order is damaged or is late and is refundable, then refund the order.', 'en'), /which goes first, “and” or “or”\?/);
  assert.match(said('An order is refundable.', 'en'), /every one, or one of them/);
  // 分歧不止一类，或者说不出是哪一类，就只报有几种
  assert.match(said('If a customer refers customer B who places O1 and is a member, then B refers Ann.', 'en'), /^This sentence has 2 readings\. Say/);
});

test('好几处都说不清：只列几种，请作者一处一处写清楚', () => {
  const { problem } = one('If customer A does not place an order and A does not refer a customer and Marina does not send an order to an address, then A is a member.');
  assert.equal(problem.code, 'many-senses');
  assert.equal(problem.readings!.length, 4);
  assert.match(problem.text, /12 readings or more/);
  assert.match(problem.text, /one part at a time/);
});

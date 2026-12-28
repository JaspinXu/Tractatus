/**
 * 会有两说的定语，放到哪里都还是有两说。
 *
 * “不是损坏的或延误的订单”当主语会问，当禁止的对象、放在“对于每个……”后面、放进合计里，也都得问：
 * 哪个位置忘了查，那里就成了偷偷选一种的口子。这里把这样的定语和名词能站的每个位置配成一张表，一格也不许收。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Lang } from '../src/lang/types.ts';
import { WORDS } from './words.ts';

/** 单数、复数。中文只有一种。 */
type Rel = [one: string, many?: string];
const VAGUE: Record<Lang, Rel[]> = {
  en: [
    ['that is not damaged or late', 'that are not damaged or late'],
    ['that is not damaged and late', 'that are not damaged and late'],
    ['that is not damaged, late or refundable', 'that are not damaged, late or refundable'],
    ['that is damaged or late and refundable', 'that are damaged or late and refundable'],
    ['whose total is not at least 2 SGD and at most 10 SGD'],
    ['that 2 customers place'],
    ['that every customer does not place'],
    ['whose buyer does not place every order'],
    ['whose buyer does not refer Ann and Bob'],
    ['that Ann places and Bob places'],
    ['that is not placed by Ann or Bob', 'that are not placed by Ann or Bob'],
    ["whose total is more than any order's total"],
  ],
  zh: [['不是损坏的或延误的'], ['不是损坏且延误的'], ['损坏或延误且是可退款的'], ['每个顾客没有提交的'], ['2 个顾客提交的'], ['买家没有提交每个订单的'], ['买家没有推荐小安和Bob的'], ['总额超过任何订单的总额的']],
};
/** X 是单数的名词短语，P 是复数的。 */
const PLACES: Record<Lang, string[]> = {
  en: [
    'Every X is refundable.', 'No X is refundable.', 'Any X is refundable.', 'All P are refundable.', 'Every X must have a coupon.', 'No X may have a coupon.',
    'For every X, the order is refundable.', 'For every X, if O1 is late, then the order is refundable.', 'For every X, the order\'s total must be at most 5 SGD.',
    'If an X has a coupon, then the order is refundable.', 'If Ann places an X, then Ann is a member.', 'If Ann does not place any X, then Ann is a member.', 'If Ann places every X, then Ann is a member.', 'If Ann places at least 2 P, then Ann is a member.',
    'If there is an X, then Ann is a member.', 'If there are at least 2 P, then Ann is a member.', 'If the number of P is more than 2, then Ann is a member.', 'If the sum of the totals of the P is more than 5 SGD, then Ann is a member.', "If O1's total is the largest total of the P, then O1 is late.",
    'Ann is a member, unless Ann places an X.', 'Every customer who places an X is a member.', 'No customer who places an X may refer Bob.', 'For every customer who places an X, the customer is a member.',
    'Ann must place at least 1 X.', 'Ann must place every X.', 'Ann must not place an X.', 'Ann must not place any X.', 'Every customer must not place an X.', 'A customer must not place an X.', 'No customer may place an X.', 'No customer may place any X.', 'No customer may place more than 2 P.', 'No customer may place P.',
    'If O1 is late, then no customer may place an X.', 'No customer may place an X, unless the customer is a member.', 'If Ann refers Bob, then Bob must not place an X.', 'The total of every X must be at most 5 SGD.',
    'There must be an X.', 'There must be at least 2 P.', 'There must not be any X.', 'It must hold that Ann places every X.',
    'Refund every X.', 'Do not refund any X.', 'Do not refund an X.', 'Refund all P.', 'After you refund an X, refund O1.', 'If O1 is late, then refund every X.',
    'Does Ann place an X?', 'Does Ann place every X?', 'Is there an X?', 'Which P does Ann place?', 'How many P does Ann place?', 'What is the number of P?', 'What is the sum of the totals of the P?', 'Is every X refundable?',
  ],
  zh: [
    '每个X都是可退款的。', '任何X都不是可退款的。', '没有X是可退款的。', '所有X都是可退款的。', '每个X都必须有优惠码。', '任何X都不得有优惠码。',
    '对于每个X，该订单是可退款的。', '对于每个X，如果 O1 延误，则该订单是可退款的。', '对于每个X，该订单的总额必须不超过 5 新元。',
    '如果某个X有优惠码，则小安是会员。', '如果小安提交某个X，则小安是会员。', '如果小安没有提交任何X，则小安是会员。', '如果小安提交每个X，则小安是会员。', '如果小安提交至少 2 个X，则小安是会员。',
    '如果有至少 2 个X，则小安是会员。', '如果X的数量超过 2，则小安是会员。', '如果X的总额之和超过 5 新元，则小安是会员。', '如果 O1 的总额是X的最大总额，则 O1 延误。',
    '小安是会员，除非小安提交某个X。', '每个提交至少 1 个X的顾客都是会员。', '任何提交至少 1 个X的顾客都不得推荐Bob。', '对于每个提交至少 1 个X的顾客，该顾客是会员。',
    '小安必须提交至少 1 个X。', '小安必须提交每个X。', '小安不得提交任何X。', '小安不得提交X。', '每个顾客都不得提交任何X。', '任何顾客都不得提交X。', '任何顾客都不得提交任何X。', '任何顾客都不得提交超过 2 个X。',
    '如果 O1 延误，则任何顾客都不得提交任何X。', '任何顾客都不得提交任何X，除非该顾客是会员。', '任何X的总额都不得超过 5 新元。',
    '必须有至少 2 个X。', '不得有任何X。', '为每个X退款。', '不要为任何X退款。', '在你为某个X退款之后，为 O1 退款。', '如果 O1 延误，则为每个X退款。',
    '小安提交任何X吗？', '有至少 1 个X吗？', '小安提交哪些X？', '有多少个X？', 'X的数量是多少？', 'X的总额之和是多少？', '每个X都是可退款的吗？',
  ],
};

for (const lang of ['en', 'zh'] as const) {
  test(`${lang}：${VAGUE[lang].length} 种有两说的定语，放在 ${PLACES[lang].length} 个位置上，一句也不收`, () => {
    const p = compile(WORDS);
    const taken = PLACES[lang].flatMap((place) => VAGUE[lang].map(([one, many = one]) => (lang === 'en'
      ? place.replace(/\bX\b/, `order ${one}`).replace(/\bP\b/, `orders ${many}`).replace(/\ba order\b/, 'an order')
      : place.replace('X', `${one}订单`)))).filter((s) => p.means(s) !== null);
    assert.deepEqual(taken, []);
  });
}

/** 同样的位置，定语说得清楚，就该收：不然上面那张表只是因为位置本身读不懂才过的。 */
test('说得清楚的定语，放在这些位置上都收', () => {
  const p = compile(WORDS);
  const lost = (['en', 'zh'] as const).flatMap((lang) => PLACES[lang].map((place) => (lang === 'en'
    ? place.replace(/\bX\b/, 'order that is damaged').replace(/\bP\b/, 'orders that are damaged')
    : place.replace('X', '损坏的订单'))).filter((s) => p.means(s) === null));
  assert.deepEqual(lost, []);
});

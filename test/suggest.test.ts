/** 好读难写是受控语言的老毛病；接下来能写什么，文法自己知道，就告诉作者。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, complete, conflicts, judge, suggest } from '../src/index.ts';
import { WORDS } from './words.ts';

const p = compile(WORDS);
const has = (text: string, lang: 'en' | 'zh', ...want: string[]) => {
  const got = suggest(p, text, lang);
  for (const w of want) assert.ok(got.includes(w), `“${text}”之后应当提示“${w}”，实际是 ${got.join(' | ')}`);
};

test('英文：下一个词', () => {
  has('', 'en', 'If', 'Every', 'A', 'Which', 'Ann');
  has('Every ', 'en', 'customer', 'order');
  has('Every order that is ', 'en', 'is damaged', 'is late');
  has('If an order is damaged', 'en');
  has('If an order is damaged ', 'en', ', then', 'and');
  has('If an order is damaged, then the ', 'en', 'order');
  has("O1's ", 'en', 'total', 'age', 'buyer');
  has("If an order's age is at ", 'en', 'at most');
  has('A customer ', 'en', 'can', 'has a');
});

test('写到一半的词，按开头来找', () => {
  has('Every cus', 'en', 'customer');
  has('Every order that is da', 'en', 'is damaged');
  assert.ok(!suggest(p, 'Every cus', 'en').includes('order'));
});

test('中文：下一个词', () => {
  has('', 'zh', '如果', '每', '小安');
  has('如果某', 'zh', '订单', '顾客');
  has('如果某订单', 'zh', '延误', '的');
  has('每个损坏的', 'zh', '订单');
  has('小安提', 'zh', '提交');
});

test('先提示说得通的：订单不会是会员', () => {
  const got = suggest(p, 'Every order that ', 'en');
  assert.ok(got.includes('is damaged') && !got.includes('is a member'), got.join(' | '));
  assert.ok(!got.includes('refunds'), '要由“你”来做的事，不能安在订单头上');
  assert.ok(suggest(p, 'If a customer ', 'en').includes('is a member'));
  assert.ok(suggest(p, 'If an order is refundable, then ', 'en').includes('refund'));
  assert.ok(!suggest(p, '每个订单都', 'zh').includes('是会员'));
});

test('接上去：重叠的部分不重复', () => {
  assert.equal(complete('Every order that is da', 'is damaged', 'en'), 'Every order that is damaged');
  assert.equal(complete('Every cus', 'customer', 'en'), 'Every customer');
  assert.equal(complete('If an order is late', ', then', 'en'), 'If an order is late, then');
  assert.equal(complete('O1', "'s", 'en'), "O1's");
  assert.equal(complete('Every ', 'order', 'en'), 'Every order');
  assert.equal(complete('小安提', '提交', 'zh'), '小安提交');
  assert.equal(complete('如果某', '订单', 'zh'), '如果某订单');
});

test('诊断和读法，两种语言都有', () => {
  const q = compile(`${WORDS}\nEvery order is not refundable.`);
  const [x] = q.problems;
  assert.match(q.tell(x, 'en'), /2 readings/);
  assert.match(q.tell(x, 'zh'), /2 种读法/);
  assert.deepEqual(x.readings!.map((r) => r.zh), ['任何订单都不是可退款的。', '不是每个订单都是可退款的。']);
});

test('核对和矛盾，也能指定用哪种语言说', () => {
  const q = compile(`${WORDS}\nEvery order that is damaged is refundable. No order that is late is refundable. Is O1 refundable?`);
  assert.equal(judge(q, { lang: 'zh' }).answers[0].text, '不是。');
  assert.match(conflicts(q, 'zh')[0].scene, /某订单/);
});

/**
 * 矛盾当场显现：还没有任何事实，就能指出哪两句话会在什么情形下撞上。
 * 找到的每个情形都要真的在引擎里撞一次才报，所以不会误报。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, conflicts } from '../src/index.ts';

const SHOP = `
A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
SGD is a unit. = 新元是一种单位。
A customer can be a member. = 顾客可以是会员。
A customer can place an order. = 顾客可以提交订单。
An order has a total in SGD. = 订单有总额，以新元计。
An order has an age in days. = 订单有账龄，以天计。
An order has a discount in percent. = 订单有折扣，以百分比计。
An order can be damaged. = 订单可以是损坏的。
An order can be a final sale. = 订单可以是清仓品。
An order can be refundable. = 订单可以是可退款的。
An order can be insured. = 订单可以是投保的。
You can refund an order. = 你可以为订单退款。
You can ship an order. = 你可以寄出订单。
`;
const find = (text: string) => {
  const p = compile(SHOP + text);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  return conflicts(p).map((c) => ({ ...c, said: c.items.map((i) => p.items[i].text) }));
};

test('一条说行，一条说不行：说出会撞上的情形', () => {
  const [c, ...more] = find(`
If an order's age is at most 30 days, then the order is refundable.
No order that is a final sale is refundable.`);
  assert.equal(more.length, 0);
  assert.deepEqual(c.said, ["If an order's age is at most 30 days, then the order is refundable.", 'No order that is a final sale is refundable.']);
  assert.match(c.scene, /order/);
  assert.match(c.scene, /final sale/);
  assert.equal(c.text, 'The order is refundable, and the order is not refundable.');
});

test('一条“不行”撞上几条“行”，每一处都报；条件里有“订单的顾客”也一样', () => {
  const p = compile(`${SHOP}
An order has a buyer, which is a customer.
If an order's age is at most 30 days, then the order is refundable.
If an order's buyer is a member and the order's age is at most 60 days, then the order is refundable.
Every order that is damaged is refundable.
No order that is a final sale is refundable.`);
  const r = conflicts(p);
  assert.deepEqual(r.map((c) => c.items.map((i) => p.items[i].no).join('×')), ['16×19', '17×19', '18×19']);
  assert.match(r[1].scene, /buyer is|is a member/);
  // 每处的情形都只由指出来的那条规则造成：第二处要避开第一条（30 天以内），否则说不清是谁和谁撞
  assert.deepEqual(r.map((c) => c.sides!.map((i) => p.items[i].no).join('×')), ['16×19', '17×19', '18×19']);
  const age = Number(/age is (\d+) days/.exec(r[1].scene)![1]);
  assert.ok(age > 30 && age <= 60, r[1].scene);
});

test('属性的属性：贷款的申请人的收入', () => {
  const p = compile(`
An applicant is a kind of thing. A loan is a kind of thing. SGD is a unit.
A loan has an applicant. A loan has an amount in SGD. An applicant has an income in SGD. A loan can be approved.
If a loan's amount is at most 6 × the loan's applicant's income, then the loan is approved.
No loan whose amount is more than 30000 SGD is approved.`);
  const [c] = conflicts(p);
  assert.match(c.scene, /applicant's income is \d+ SGD/);
});

test('加上 unless，就不再撞', () => {
  assert.deepEqual(find(`
If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale.
No order that is a final sale is refundable.`), []);
});

test('数的范围不相交，就撞不上', () => {
  assert.deepEqual(find(`
If an order's age is at most 30 days, then the order is refundable.
If an order's age is more than 30 days, then the order is not refundable.`), []);
  assert.equal(find(`
If an order's age is at most 30 days, then the order is refundable.
If an order's age is at least 30 days, then the order is not refundable.`).length, 1, '第 30 天两边都算');
});

test('隔着几条规则也找得到', () => {
  const r = find(`
If a customer places an order and the order's total is more than 100 SGD, then the customer is a member.
If a customer is a member and the customer places an order, then ship the order.
Do not ship an order that is damaged.`);
  assert.equal(r.length, 1);
  assert.equal(r[0].items.length, 3);
  assert.match(r[0].text, /^Ship the order, and do not ship the order\.$/);
});

test('同一个属性，两条规则给出不同的值', () => {
  const r = find(`
If a customer is a member and the customer places an order, then the order's discount is 10%.
If an order's total is more than 200 SGD, then the order's discount is 5%.`);
  assert.equal(r.length, 1);
  assert.equal(r[0].text, "The order's discount is 10%, and the order's discount is 5%.");
});

test('一条规则自己和自己撞', () => {
  const r = find(`
If a customer places an order, then the order's discount is 1% × the number of orders that the customer places.`);
  // 两个顾客提交同一个订单、各自的订单数不同时才会撞；找不到也不算错，但不许误报
  for (const c of r) assert.equal(new Set(c.items).size, 1);
});

test('要求被规则直接打破', () => {
  const r = find(`
If an order's total is more than 100 SGD, then ship the order.
No order that is a final sale may be refundable.
Every order whose total is more than 50 SGD is refundable.`);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].said.slice(-1), ['No order that is a final sale may be refundable.']);
});

test('计数的条件也能造出情形', () => {
  const r = find(`
If a customer places at least 3 orders, then the customer is a member.
No customer who places an order that is damaged is a member.`);
  assert.equal(r.length, 1);
  assert.match(r[0].scene, /3|A.*B.*C/s);
});

test('永远用不上的规则：条件自己打架', () => {
  const p = compile(`${SHOP}
If an order's age is less than 10 days and the order's age is more than 20 days, then the order is refundable.`);
  const r = conflicts(p);
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'never');
});

test('中文的文字，用中文说情形', () => {
  const p = compile(`${SHOP}
如果某订单的账龄不超过 30 天，则该订单是可退款的。
任何是清仓品的订单都不是可退款的。`);
  const [c] = conflicts(p);
  assert.match(c.scene, /订单.*清仓品/s);
  assert.equal(c.text, '该订单是可退款的，可是又说该订单不是可退款的。');
});

test('没有矛盾的文字，一条也不报', () => {
  assert.deepEqual(find(`
If a customer is a member and the customer places an order, then ship the order.
Every order that is damaged is refundable.
If an order is refundable, then refund the order.
Every order that is a final sale must be insured.`), []);
});

test('做过某事之后才会撞上的，把“之后”说出来', () => {
  const p = compile(`An order is a kind of thing. = 订单是一种事物。
An order can be late. = 订单可以延误。
You can refund an order. = 你可以为订单退款。
You can ship an order. = 你可以寄出订单。
If an order is late, then ship the order.
After you refund an order, do not ship the order.`);
  assert.equal(conflicts(p, 'en')[0].scene, 'An order is late, after you refund the order.');
  assert.equal(conflicts(p, 'zh')[0].scene, '某订单延误，在你为该订单退款之后。');
});

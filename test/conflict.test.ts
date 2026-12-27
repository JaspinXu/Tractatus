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

/** 自带词汇的一篇：没有读不懂的句子，报出来的矛盾各是哪几句、说了什么。 */
const clash = (text: string) => {
  const p = compile(text);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  return conflicts(p).map((c) => ({ kind: c.kind, nos: c.items.map((i) => p.items[i].no).join('×'), scene: c.scene, text: c.text, advice: c.advice }));
};

test('两个日期相比，也造得出情形', () => {
  const [c, ...more] = clash(`员工是一种事物。员工有入职日，是日期。员工有离职日，是日期。员工可以是异常的。员工可以是正式的。
如果某员工的离职日早于该员工的入职日，则该员工是异常的。
任何正式的员工都不是异常的。`);
  assert.deepEqual([c.kind, c.nos, more.length], ['clash', '6×7', 0]);
  assert.match(c.scene, /离职日是 2026-01-01，且该员工的入职日是 2026-01-02/);
});

test('一处矛盾不盖住另一处', () => {
  const words = `A bill is a kind of thing. A vendor is a kind of thing. SGD is a unit. A bill has a vendor. A vendor can be trusted. A bill has an amount in SGD. A bill can be due. You can pay a bill.`;
  assert.deepEqual(clash(`${words}
Do not pay any bill whose vendor is not trusted.
If a bill is due, then pay the bill.
Do not pay any bill whose amount is more than 200 SGD.`).map((c) => c.nos), ['10×9', '10×11']);
});

test('一条规则自己撞自己：另外的矛盾照报，也说得出怎么写才不会', () => {
  const r = clash(`理赔是一种事物。保单是一种事物。元是一种单位。理赔可以针对保单。理赔可以是欺诈的。理赔有损失额，以元计。保单有免赔额，以元计。理赔有赔付额，以元计。
如果某理赔针对某保单，则该理赔的赔付额是该理赔的损失额 - 该保单的免赔额。
如果某理赔是欺诈的，则该理赔的赔付额是 0 元。`);
  assert.deepEqual(r.map((c) => c.nos), ['9', '9×10']);
  assert.equal(r[0].advice, '一个理赔要是只会有一个保单，就写成属性：“理赔有保单。”');
});

test('情形里讲出“不……”的条件，不然看不出那条规则管得着', () => {
  const [c] = clash(`邮件是一种事物。邮件可以是紧急的。你可以归档邮件。你可以回复邮件。
在你归档某邮件之后，回复该邮件。
不要回复任何不是紧急的邮件。`);
  assert.equal(c.scene, '某邮件不是紧急的，在你归档该邮件之后。');
});

const STUDY = `学生是一种事物。课程是一种事物。元是一种单位。学生可以是在读的。学生可以是欠费的。学生可以选课程。课程可以是高级的。学生有学费，以元计。学生有助学金，以元计。
`;
test('两条要求没法同时做到：一条要，一条不许', () => {
  const [c, ...more] = clash(`${STUDY}每个在读的学生都必须至少选 1 个课程。
任何欠费的学生都不得选任何课程。`);
  assert.deepEqual([c.kind, c.nos, more.length], ['torn', '10×11', 0]);
  assert.match(c.scene, /在读/);
  assert.match(c.scene, /欠费/);
  assert.equal(c.text, '该学生必须选至少 1 个课程，可是又说该学生不得选任何课程。没法同时做到。');
  assert.deepEqual(clash(`A deploy is a kind of thing. A deploy can be reviewed. A deploy can be frozen.
Every deploy must be reviewed.
Every deploy that is frozen must not be reviewed.`).map((x) => [x.kind, x.scene]), [['torn', 'A deploy is frozen.']]);
});

test('两条要求没法同时做到：个数、数的范围接不上', () => {
  assert.deepEqual(clash(`${STUDY}每个在读的学生都必须至少选 3 个课程。
任何欠费的学生都不得选超过 2 个课程。`).map((c) => c.kind), ['torn']);
  const [c] = clash(`${STUDY}每个学生的助学金都必须不低于 2 × 该学生的学费。
每个学生的助学金都必须不超过 3000 元。`);
  assert.equal(c.kind, 'torn');
  assert.ok(Number(/学费是 (\d+) 元/.exec(c.scene)![1]) > 1500, c.scene);
  assert.deepEqual(clash(`${STUDY}每个在读的学生的助学金都必须是 0 元。
每个欠费的学生的助学金都必须不低于 100 元。`).map((x) => x.kind), ['torn']);
});

test('同时做得到的两条要求，不报', () => {
  for (const pair of [
    '每个在读的学生都必须至少选 1 个课程。任何欠费的学生都不得选任何高级的课程。',
    '每个学生都必须至少选 1 个课程。任何学生都不得选超过 5 个课程。',
    '每个学生都必须至少选 3 个高级的课程。任何学生都不得选超过 3 个课程。',
    '每个学生的助学金都必须不低于 100 元。每个学生的助学金都必须不超过 100 元。',
    '每个学生的助学金都必须不低于 100 元。每个学生的学费都必须不超过 10 元。',
    '每个学生都必须是在读的。任何学生都不得是欠费的。',
  ]) assert.deepEqual(clash(STUDY + pair), [], pair);
});

test('规则只推出了“这条要求管得着”，不算打破它', () => {
  assert.deepEqual(clash(`贷款是一种事物。元是一种单位。贷款有还款日，是日期。贷款有还款额，以元计。贷款可以逾期。
如果某贷款的还款日早于 2026-12-27，则该贷款逾期。
任何逾期的贷款的还款额都必须不低于 100 元。`), []);
});

test('没写过负数，就不拿负数来造情形', () => {
  const text = `保单是一种事物。元是一种单位。保单有保额，以元计。保单有赔付额，以元计。保单可以失效。
任何保单的赔付额都必须不超过该保单的保额。
如果某保单失效，则该保单的赔付额是 0 元。`;
  assert.deepEqual(clash(text), []);
  assert.equal(clash(`${text}\nP1 是保单。P1 的保额是 -5 元。`).length, 1, '真有负的，就得算上');
});

test('两条要求说的是同一个数：几个、合计多少、有没有', () => {
  const CLASS = 'A class is a kind of thing. A class can be open. A class has a size, which is a number.\n';
  for (const pair of [
    'There must be at least 3 classes. There must be at most 2 classes.',
    'There must be at least 1 class. There must not be any class.',
    'There must be at least 1 class that is open. No class may be open.',
    'The number of classes must be at least 3. The number of classes must be at most 2.',
    'There must be at least 3 classes. The number of classes must be at most 2.',
    'The sum of the sizes of the classes must be at least 10. The sum of the sizes of the classes must be at most 5.',
  ]) assert.deepEqual(clash(CLASS + pair).map((c) => [c.kind, c.scene]), [['torn', 'In any case.']], pair);
  assert.deepEqual(clash(`${CLASS}There must be at least 3 classes. There must be at most 2 classes that are open.`), []);

  const SHOW = 'A patron is a kind of thing. A show is a kind of thing. A patron can attend a show. A show has a capacity, which is a number.\n';
  const [c] = clash(`${SHOW}For every show, the number of patrons that attend the show must be at most 80.
For every show, the number of patrons that attend the show must be at least 10% of the show's capacity.`);
  assert.equal(c.kind, 'torn');
  assert.ok(Number(/capacity is (\d+)/.exec(c.scene)![1]) > 800, c.scene);
  // 来的人数是大家做出来的，不是给定的：人多就行，不能拿“一个人也没来”当做不到
  for (const pair of [
    "For every show, the number of patrons that attend the show must be at least the show's capacity. Every show's capacity must be at least 5.",
    "For every show, the number of patrons that attend the show must be more than the show's capacity. Every show's capacity must be at least 1.",
    "For every show, the number of patrons that attend the show must be at most the show's capacity. Every show's capacity must be at most 2.",
  ]) assert.deepEqual(clash(SHOW + pair), [], pair);
});

test('要的那几个，规则推出来个个都是不许的：靠了哪一句也列出来', () => {
  const p = compile(`A baker is a kind of thing. A shift is a kind of thing. A baker can work a shift. A shift can be night.
Every baker must work at least 1 shift.
No baker may work a shift that is night.
If a baker works a shift, then the shift is night.`);
  const [c, ...more] = conflicts(p);
  assert.equal(more.length, 0);
  assert.equal(c.kind, 'torn');
  assert.deepEqual(c.items.map((i) => p.items[i].no).sort(), ['5', '6', '7']);
  assert.equal(c.scene, 'There is a baker.');
});

test('人人都必须做，那边只许几个人做：多一位就做不到', () => {
  const DESK = 'An officer is a kind of thing. A loan is a kind of thing. An officer can approve a loan. A loan can be large. An officer can be senior. Lee is an officer.\n';
  const all = clash(`${DESK}Every officer must approve every loan. For every loan, at most 1 officer may approve the loan.`);
  assert.deepEqual(all.map((c) => [c.kind, c.scene, c.text]), [['torn', 'There is officer A, and there is a loan, and there is officer B.', 'It must hold that A approves the loan and B approves the loan, and there must be at most 1 officer who approves the loan. Both cannot be met.']]);
  // 两边都有条件：资深的才数，大额的才要
  const [c, ...more] = clash(`${DESK}Every senior officer must approve every large loan. For every loan, at most 2 senior officers may approve the loan.`);
  assert.equal(more.length, 0);
  assert.equal(c.scene, 'Officer A is senior, and a loan is large, and officer B is senior, and officer C is senior.');
  // 只有一位必须做，或者数的是另一种人，就不冲突
  assert.deepEqual(clash(`${DESK}Lee must approve every loan. For every loan, at most 1 officer may approve the loan.`), []);
  assert.deepEqual(clash(`${DESK}Every senior officer must approve every loan. For every loan, at most 1 officer who is not senior may approve the loan.`), []);
});

test('一条要求，一条明说了“不”，也做不到', () => {
  const TRIAL = '人是一种事物。人可以是入组的。人可以是退出的。人可以是服药的。药是一种事物。人可以服用某药。\n';
  assert.deepEqual(clash(`${TRIAL}如果某人是退出的，则该人不是服药的。
每个入组的人都必须是服药的。`).map((c) => [c.kind, c.scene, c.text]), [['torn', '某人是入组的，且该人是退出的。', '该人必须是服药的，可是又说该人不是服药的。没法同时做到。']]);
  assert.deepEqual(clash(`${TRIAL}如果某人是退出的，则该人没有服用任何药。
每个入组的人都必须服用至少 1 个药。`).map((c) => c.text), ['该人必须服用至少 1 个药，可是又说该人没有服用任何药。没法同时做到。']);
});

test('文字自己说了不会有的情形，不拿来报', () => {
  const PAY = '员工是一种事物。元是一种单位。员工可以是实习的。员工可以是正式的。员工有工资，以元计。\n';
  const rules = `如果某员工是实习的，则该员工的工资是 100 元。
如果某员工是正式的，则该员工的工资是 200 元。`;
  assert.equal(clash(PAY + rules).length, 1);
  assert.deepEqual(clash(`${PAY}任何实习的员工都不是正式的。\n${rules}`), []);
});

test('写了负数，情形里就可以有负数', () => {
  const p = compile(`账户是一种事物。元是一种单位。账户有余额，以元计。账户可以是透支的。
如果某账户的余额低于 0 元，则该账户是透支的。
如果某账户的余额低于 -100 元，则该账户不是透支的。`);
  assert.deepEqual(conflicts(p).map((c) => c.kind), ['clash']);
  assert.match(conflicts(p)[0].scene, /余额是 -\d+ 元/);
});

test('情形里，同一件“没有”只说一遍', () => {
  assert.equal(clash(`A tenant is a kind of thing. A badge is a kind of thing. A tenant can have a badge, which is a badge. A tenant can be blocked. A tenant can be active.
If a tenant does not have a badge, then the tenant is blocked.
If a tenant does not have a badge, then the tenant is active.
No tenant may be both active and blocked.`)[0].scene, 'A tenant has no badge.');
});

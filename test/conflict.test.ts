/**
 * 矛盾当场显现：还没有任何事实，就能指出哪两句话会在什么情形下撞上。
 * 找到的每个情形都要真的在引擎里撞一次才报，所以不会误报。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, conflicts, stops } from '../src/index.ts';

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

test('每样东西都有的那个数，情形里没提，也总得是个什么数', () => {
  const words = 'An order is a kind of thing. An order can be insured. An order can be damaged. An order can be a final sale. An order can be refundable. An order has an age in days.\n';
  const pair = 'If an order is insured and is a final sale, then the order is not refundable.\nIf an order is insured and is damaged, then the order is refundable.\n';
  assert.equal(clash(words + pair).length, 1);
  // 账龄不是至少 15 天，就是至多 20 天：哪个订单都不会投保
  assert.deepEqual(clash(`${words}${pair}If an order's age is at least 15 days, then the order is not insured.
If an order's age is at most 20 days, then the order is not insured.`), []);
  assert.equal(clash(`${words}${pair}If an order's age is at least 15 days, then the order is not insured.
If an order's age is at most 10 days, then the order is not insured.`).length, 1, '12 天的就行');
});

test('情形不拿自己给自己担保来凑', () => {
  const words = '顾客是一种事物。顾客有担保人，是顾客。顾客可以是会员。\n';
  const pair = '每个顾客的担保人都必须是会员。\n任何顾客的担保人都不得是会员。';
  for (const more of ['', '\n任何顾客的担保人都不得是该顾客。']) assert.deepEqual(clash(words + pair + more).map((c) => c.scene), ['有一个顾客。'], more);
});

test('最大的、最小的：一个也没有就谈不上，情形里得有', () => {
  const words = '顾客是一种事物。订单是一种事物。元是一种单位。顾客可以提交订单。订单有总额，以元计。\n';
  assert.deepEqual(clash(`${words}任何顾客提交的订单的最大总额都不得超过 50 元。
任何顾客提交的订单的最大总额都必须不低于 60 元。`).map((c) => [c.kind, c.scene]), [['torn', '某顾客提交某订单。']]);
});

// 两两看都做得到，几句凑在一起才做不到
const DESK = `审批员是一种事物。贷款是一种事物。元是一种单位。状态是以下之一：草稿、待审、已放款。贷款有状态。贷款有金额，以元计。贷款有手续费，以元计。贷款有利息，以元计。
审批员可以批准贷款。审批员可以是资深的。贷款可以是大额的。小叶和小丁是审批员。L1 是贷款。
`;
const BOARD = `A board is a kind of thing. A director is a kind of thing. A director can sit on a board. A director can be independent. A director can be executive.
`;
const FUND = `基金是一种事物。元是一种单位。基金有规模，以元计。基金有股票仓位，以元计。基金有债券仓位，以元计。基金有现金，以元计。基金可以是稳健的。
`;
const joint = (text: string) => clash(text).map((c) => [c.kind, c.nos.split('×').length, c.scene, c.text]);

test('三句凑在一起才做不到：点了名的几位都要做，那边许的人数不够', () => {
  assert.deepEqual(joint(`${DESK}小叶必须批准每个贷款。
小丁必须批准每个贷款。
每个贷款都必须由至多 1 个审批员批准。`), [['torn', 3, '有一个贷款。', '小叶必须批准该贷款，小丁必须批准该贷款，可是又说不得有超过 1 个批准该贷款的审批员。没法同时做到。']]);
  assert.equal(clash(`${DESK}小叶必须批准每个贷款。
小丁必须批准每个贷款。
每个贷款都必须由至多 1 个审批员批准。`)[0].advice, '总得放宽其中一句，放宽哪一句由你定。');
  // 数的是另一头：同一位要批准的贷款太多
  assert.deepEqual(joint(`${DESK}L2 是贷款。
小叶必须批准 L1。小叶必须批准 L2。
每个审批员都必须批准至多 1 个贷款。`).map((x) => x.slice(0, 3)), [['torn', 3, '不论什么情形。']]);
  // 只管大额的：情形里讲得出是大额
  assert.deepEqual(joint(`${DESK}小叶必须批准每个大额的贷款。
如果某贷款的金额超过 1000 元，则小丁必须批准该贷款。
每个贷款都必须由至多 1 个审批员批准。`).map((x) => x.slice(0, 3)), [['torn', 3, '某贷款是大额的，且该贷款的金额是 2000 元。']]);
  // 够了：许两位；或者说的不是同一个贷款；或者数的是另一种人
  for (const rest of [
    '每个贷款都必须由至多 2 个审批员批准。',
    '每个审批员都必须批准至多 1 个贷款。',
  ]) assert.deepEqual(joint(`${DESK}小叶必须批准 L1。小丁必须批准 L1。${rest}`), [], rest);
  assert.deepEqual(joint(`${DESK}小叶必须批准每个大额的贷款。
每个不是大额的贷款都必须被小丁批准。
每个贷款都必须由至多 1 个审批员批准。`), []);
  // 只许 1 位资深的：小叶、小丁要是都资深，就做不到
  assert.deepEqual(joint(`${DESK}小叶必须批准每个贷款。
小丁必须批准每个贷款。
每个贷款都必须由至多 1 个资深的审批员批准。`).map((x) => x.slice(0, 3)), [['torn', 3, '有一个贷款，且小叶是资深的，且小丁是资深的。']]);
});

test('几种人各要几个，加起来超过总数：互不相干才加得起来', () => {
  const rules = `For every board, at least 3 independent directors must sit on the board.
For every board, at least 2 executive directors must sit on the board.
For every board, at most 4 directors may sit on the board.`;
  // 独立董事也可以是执行董事：四个人就够
  assert.deepEqual(joint(BOARD + rules), []);
  const [c, ...more] = joint(`${BOARD}If a director is executive, then the director is not independent.
${rules}`);
  assert.equal(more.length, 0);
  assert.deepEqual(c.slice(0, 3), ['torn', 4, 'There is a board.']);
  // 一边要是，一边要不是，本来就不会是同一个人
  assert.deepEqual(joint(`${BOARD}For every board, at least 3 independent directors must sit on the board.
For every board, at least 2 directors who are not independent must sit on the board.
For every board, at most 4 directors may sit on the board.`).map((x) => x.slice(0, 3)), [['torn', 3, 'There is a board.']]);
  assert.deepEqual(joint(`${BOARD}For every board, at least 3 independent directors must sit on the board.
For every board, at least 2 directors who are not independent must sit on the board.
For every board, at most 5 directors may sit on the board.`), []);
});

test('“每个……都必须……”也管着别的句子数到的那些', () => {
  const SHOP3 = `A customer is a kind of thing. An order is a kind of thing. A customer can be a member. A customer can place an order. An order can be late. An order can be damaged. An order can be insured.
`;
  const nos = (rules: string) => clash(SHOP3 + rules).map((c) => [c.kind, c.nos.split('×').length, c.scene]);
  // 必须提交订单，不得提交延误的，可是订单个个都得延误
  assert.deepEqual(nos(`Every order must be late.
Every member must place at least 1 order.
No member may place a late order.`), [['torn', 3, 'A customer is a member.']]);
  assert.deepEqual(nos(`Every member must place at least 1 late order.
No member may place a damaged order.
Every late order must be damaged.`), [['torn', 3, 'A customer is a member.']]);
  // 又延误又损坏的不许有，两样各要 2 个，一共至多 3 个
  assert.deepEqual(nos(`Every member must place at least 2 late orders.
Every member must place at least 2 damaged orders.
No member may place more than 3 orders.
No order may be both late and damaged.`), [['torn', 4, 'A customer is a member.']]);
  // 差一点就做得到的，不报
  for (const rules of [
    'Every late order must be damaged.\nEvery member must place at least 1 order.\nNo member may place a damaged order.',
    'Every order must be late.\nEvery member must place at least 1 order.\nNo member may place a damaged order.',
    'Every member must place at least 2 late orders.\nEvery member must place at least 2 damaged orders.\nNo member may place more than 4 orders.\nNo order may be both late and damaged.',
  ]) assert.deepEqual(nos(rules), [], rules);
});

test('合计和每一笔对不上：每笔不少于多少、至少几笔、合计不超过多少', () => {
  const FIRM = `客户是一种事物。交易是一种事物。元是一种单位。客户可以发起交易。交易有金额，以元计。交易可以是大额的。客户可以是受限的。
`;
  const nos = (rules: string) => clash(FIRM + rules).map((c) => [c.kind, c.nos.split('×').length, c.scene]);
  assert.deepEqual(nos(`每个客户都必须发起至少 3 个交易。
每个交易的金额都必须不低于 100 元。
对于每个客户，该客户发起的交易的金额之和必须不超过 200 元。`), [['torn', 3, '有一个客户。']]);
  // 有一笔就超过了。金额要是可以是负的，还凑得回来；写明了不是负的，就凑不回来
  const once = `每个客户都必须发起至少 1 个金额不低于 600 元的交易。
对于每个受限的客户，该客户发起的交易的金额之和必须不超过 500 元。`;
  assert.deepEqual(nos(once), []);
  assert.deepEqual(nos(`${once}
每个交易的金额都必须不低于 0 元。`), [['torn', 3, '某客户是受限的。']]);
  // 一笔也不许有，合计却不能是 0
  assert.deepEqual(nos(`任何受限的客户都不得发起任何交易。
对于每个客户，该客户发起的交易的金额之和必须不低于 100 元。`), [['torn', 2, '某客户是受限的。']]);
  // 每笔至多多少、至多几笔，合计就到不了
  assert.deepEqual(nos(`每个交易的金额都必须不超过 100 元。
每个客户都必须发起至多 2 个交易。
对于每个客户，该客户发起的交易的金额之和必须不低于 300 元。`), [['torn', 3, '有一个客户。']]);
  for (const rules of [
    '每个客户都必须发起至少 2 个交易。\n每个交易的金额都必须不低于 100 元。\n对于每个客户，该客户发起的交易的金额之和必须不超过 200 元。',
    '每个交易的金额都必须不低于 100 元。\n对于每个客户，该客户发起的交易的金额之和必须不超过 50 元。',
    '每个客户都必须发起至少 3 个交易。\n每个大额的交易的金额都必须不低于 100 元。\n对于每个客户，该客户发起的交易的金额之和必须不超过 200 元。',
  ]) assert.deepEqual(nos(rules), [], rules);
});

test('几个数凑不拢：各要占几成，加起来超过了全部', () => {
  const all = '对于每个基金，该基金的股票仓位 + 该基金的债券仓位 + 该基金的现金必须等于该基金的规模。';
  const [c, ...more] = joint(`${FUND}每个基金的股票仓位都必须至少是该基金的规模的 60%。
每个基金的债券仓位都必须至少是该基金的规模的 30%。
每个稳健的基金的现金都必须至少是该基金的规模的 20%。
${all}`);
  assert.equal(more.length, 0);
  assert.deepEqual([c[0], c[1]], ['torn', 4]);
  assert.match(c[2] as string, /^某基金是稳健的，且该基金的规模是 \d+ 元。$/);
  // 刚好凑得满，就不报
  assert.deepEqual(joint(`${FUND}每个基金的股票仓位都必须至少是该基金的规模的 60%。
每个基金的债券仓位都必须至少是该基金的规模的 30%。
每个基金的现金都必须至少是该基金的规模的 10%。
${all}`), []);
  assert.deepEqual(joint(`${DESK}对于每个贷款，该贷款的手续费 + 该贷款的利息必须不超过 100 元。
每个贷款的利息都必须不低于 50 元。
每个贷款的手续费都必须不低于 60 元。`).map((x) => x.slice(0, 3)), [['torn', 3, '有一个贷款。']]);
});

test('“必须甲或乙”，甲也不许、乙也不许', () => {
  assert.deepEqual(joint(`${DESK}每个贷款的状态都必须是草稿或待审。
任何贷款的状态都不得是草稿。
任何大额的贷款的状态都不得是待审。`).map((x) => x.slice(0, 3)), [['torn', 3, '某贷款是大额的。']]);
  assert.deepEqual(joint(`${DESK}L1 必须由小叶或小丁批准。
小叶不得批准任何大额的贷款。
小丁不得批准 L1。`).map((x) => x.slice(0, 3)), [['torn', 3, 'L1 是大额的。']]);
  assert.deepEqual(joint(`${DESK}L1 必须由小叶或小丁批准。
小叶不得批准任何大额的贷款。`), []);
  // 两句也行：谁都不许
  assert.deepEqual(joint(`${DESK}L1 必须由小叶或小丁批准。
任何审批员都不得批准 L1。`).map((x) => x.slice(0, 2)), [['torn', 2]]);
});

test('点了名的东西，文字里说过它怎样，情形就不能和那句话相反', () => {
  const rules = `任何不是资深的审批员都不得批准任何大额的贷款。
小叶必须批准每个大额的贷款。`;
  assert.deepEqual(joint(`${DESK}${rules}`).map((x) => x.slice(0, 3)), [['torn', 2, '某贷款是大额的，且小叶不是资深的。']]);
  assert.deepEqual(joint(`${DESK}小叶是资深的。
${rules}`), []);
  // 数也一样：说了是多少，就是多少
  const sums = `如果某贷款的金额超过 100 元，则小叶必须批准该贷款。
如果 L1 的金额超过 200 元，则任何审批员都不得批准 L1。`;
  assert.deepEqual(joint(`${DESK}L1 的金额是 150 元。
${sums}`), []);
  assert.deepEqual(joint(`${DESK}L1 的金额是 250 元。
${sums}`).map((x) => x.slice(0, 3)), [['torn', 2, 'L1 的金额是 250 元。']]);
  // 规则撞上也一样
  const both = `如果某贷款的金额超过 100 元，则该贷款是大额的。
如果 L1 的金额超过 200 元，则 L1 不是大额的。`;
  assert.deepEqual(joint(`${DESK}L1 的金额是 150 元。
${both}`), []);
  assert.deepEqual(joint(`${DESK}L1 的金额是 250 元。
${both}`).map((x) => x.slice(0, 3)), [['clash', 2, 'L1 的金额是 250 元。']]);
});

test('规则和要求合起来不许有某种情形，多半正是作者的意思：只问一句，不算毛病，也不耽误动手', () => {
  const words = `顾客是一种事物。订单是一种事物。顾客可以提交订单。顾客可以是未成年人。订单可以延误。订单可以是可退款的。顾客有年龄，以天计。元是一种单位。订单有费用，以元计。
`;
  const p = compile(`${words}每个年龄低于 6000 天的顾客都是未成年人。
如果某顾客提交某订单，则该顾客不得是未成年人。`);
  const [c, ...more] = conflicts(p);
  assert.deepEqual([c.kind, stops(c), more.length], ['ruled', false, 0]);
  assert.match(c.scene, /年龄/);
  // 躲不开的（是延误的、是损坏的），还是规则打架
  const hard = conflicts(compile(`${words}每个延误的订单都是可退款的。任何延误的订单都不得是可退款的。`));
  assert.deepEqual(hard.map((x) => [x.kind, stops(x)]), [['broken', true]]);
  const fee = conflicts(compile(`${words}每个延误的订单的费用是 6 元。每个订单的费用都必须低于 5 元。`));
  assert.deepEqual(fee.map((x) => [x.kind, stops(x)]), [['broken', true]]);
});

test('两句说的可以是同一对东西：每位会员的会费都要高过每本书的价，每本书的价又都要高过每位会员的会费', () => {
  assert.deepEqual(clash(`A member is a kind of thing. A book is a kind of thing. SGD is a unit. A member has a fee in SGD. A book has a price in SGD.
Every member's fee must be more than every book's price.
Every book's price must be more than every member's fee.`).map((c) => [c.kind, c.scene]), [['torn', 'There is a member, and there is a book.']]);
});

test('条件里说的是某样东西的某个属性是哪一种，也找得到情形：司机是经理的车', () => {
  const words = 'A person is a kind of thing. A manager is a kind of person. A car is a kind of thing. A car has a driver, which is a person. A car can be insured.\n';
  assert.deepEqual(clash(`${words}Every car whose driver is a manager must be insured. No car whose driver is a manager may be insured.`).map((c) => [c.kind, c.scene]), [['torn', "A car's driver is a manager."]]);
  assert.deepEqual(clash(`${words}Every car whose driver is a manager must be insured.`), []);
});

test('情形里给的数自己就违反了一句，那是它的毛病，不是两句话打架', () => {
  const words = '项目是一种事物。元是一种单位。项目有预算，以元计。X1 是项目。\n每个项目的预算都必须超过 100000 元。\n';
  assert.deepEqual(clash(`${words}任何项目的预算都不得超过 X1 的预算。`), []);
  assert.deepEqual(clash(`${words}任何项目的预算都不得超过 90000 元。`).map((c) => c.kind), ['torn']);
});

test('每个订单要几位，和一共许有几位：要的人总归是全部里头的', () => {
  const said = (text: string) => find(text).map((c) => [c.kind, c.scene]);
  assert.deepEqual(said('Every order must be placed by at least 2 customers. There must be at most 1 customer.'), [['torn', 'There is an order.']]);
  assert.deepEqual(said('Every order must be placed by at least 2 members. There must be at most 1 customer.'), [['torn', 'There is an order.']]);
  assert.deepEqual(said('If a customer is a member, then the customer must place at least 3 orders. There must be at most 2 orders.'), [['torn', 'A customer is a member.']]);
  // 正好够，或者限的是另一种人，就做得到
  assert.deepEqual(said('Every order must be placed by at least 2 customers. There must be at most 2 customers.'), []);
  assert.deepEqual(said('Every order must be placed by at least 2 customers. There must be at most 1 member.'), []);
});

test('说的是自己的担保人、那个订单的买家：条件凑得齐，不能说成永远用不上', () => {
  const said = (rule: string) => {
    const p = compile(`A customer is a kind of thing. An order is a kind of thing. A customer can place an order. A customer can refer a customer. A customer can be a member.
A customer has a sponsor, which is a customer. An order has a buyer, which is a customer.
${rule}`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    return conflicts(p).map((c) => [c.kind, c.text]);
  };
  for (const rule of ["Every customer must refer the customer's sponsor.", "If a customer places an order, then the customer must refer the order's buyer.", "If a customer places an order, then the order's buyer must refer the customer.", "If a customer is a member, then the customer refers the customer's sponsor."]) assert.deepEqual(said(rule), [], rule);
  // 买家也是一位顾客：他必须做，又谁都不许做
  assert.deepEqual(said("If an order's buyer is a member, then the order's buyer must place the order.\nNo customer may place an order whose buyer is a member.").map(([kind]) => kind), ['torn']);
  // 这样的规矩之间真撞上了，照样找得到
  assert.deepEqual(said("If a customer places an order, then the customer must refer the order's buyer.\nNo member may refer a customer.").map(([kind]) => kind), ['torn']);
});

test('没有条件的“不要”，和有条件的吩咐也会撞；几个比几个，个数总不会是负的', () => {
  const said = (text: string) => {
    const p = compile(`An order is a kind of thing. A customer is a kind of thing. A customer can place an order. An order can be late. You can thank a customer. You can refund an order. Ann and Bob are customers. O1 is an order.
${text}`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    return conflicts(p).map((c) => [c.kind, c.scene]);
  };
  assert.deepEqual(said('If O1 is late, then thank Ann. Do not thank Ann.'), [['clash', 'O1 is late.']]);
  assert.deepEqual(said('After you refund O1, thank Ann. Do not thank Ann.'), [['clash', 'After you refund O1.']]);
  assert.deepEqual(said('If O1 is late, then thank Ann. Do not thank Bob.'), []);
  assert.deepEqual(said('The number of orders that Ann places must be more than the number of orders that Bob places. Ann must not place any order.'), [['torn', 'In any case.']]);
  assert.deepEqual(said('The number of orders that Ann places must be at least the number of orders that Bob places. Ann must not place any order.'), []);
});

test('有人就叫甲：情形里的几样东西用别的字，不撞名', () => {
  const p = compile('员工是一种事物。提案是一种事物。员工可以赞成提案。甲、乙是员工。甲必须赞成每个提案。甲不得赞成超过 1 个提案。');
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.match(conflicts(p)[0].scene, /有提案丙，且有提案丁/);
});

test('换成同一位就撞不上的，情形里说出“不是同一位”；说的都是会员的三条规则，合起来也看得出来', () => {
  const order = `A customer is a kind of thing. An order is a kind of thing. A customer can place an order. A customer can be a member. An order can be damaged. An order can be late.
An order has a buyer, which is a customer. An order has a seller, which is a customer. Ann is a customer.
`;
  const scenes = (text: string) => { const p = compile(order + text); assert.deepEqual(p.problems.map((x) => x.text), []); return conflicts(p).map((c) => `${c.kind} ${c.scene}`); };
  assert.deepEqual(scenes("If an order is damaged, then the order's buyer must be Ann. If an order is late, then the order's buyer must be the order's seller."), [
    "torn An order is damaged, and the order is late, and the order's seller is not Ann.",
  ]);
  assert.deepEqual(scenes('Every member must place at least 1 order. Every order that a member places must be late. No member may place a late order.'), ['torn A customer is a member.']);
  // 去掉哪一条都做得到
  assert.deepEqual(scenes('Every member must place at least 1 order. No member may place a late order.'), []);
  assert.deepEqual(scenes('Every order that a member places must be late. No member may place a late order.'), []);
});

test('别处点了名的那一样只是缺了数，不能拿它来解释这一处', () => {
  const p = compile(`订单是一种事物。元是一种单位。订单有费用，以元计。订单有件数，是数字。订单有总额，以元计。订单可以是加急的。O1 是订单。
如果某订单的件数超过 0，则该订单的费用是 10 元。每个订单的费用不得超过该订单的总额。如果 O1 的件数超过 3，则 O1 是加急的。`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.match(conflicts(p)[0].text, /^该订单的费用是 10 元/);
});

test('不管那个数是多少都不会有的情形，不拿来报', () => {
  const order = `A customer is a kind of thing. An order is a kind of thing. A customer can place an order. An order has an age in days. An order can be insured. An order can be refundable. An order can be a final sale.
If an order is a final sale, then the order is refundable. If an order is not insured, then the order is not refundable.
If an order's age is less than 20 days, then the order is insured.
`;
  const scenes = (text: string) => conflicts(compile(order + text)).map((c) => c.scene);
  // 15 天以上的也投保：没有哪张订单没投保
  assert.deepEqual(scenes("If an order's age is more than 15 days, then the order is insured."), []);
  // 25 天以上的才投保：20 到 25 天的没有
  assert.equal(scenes("If an order's age is more than 25 days, then the order is insured.").length, 1);
});

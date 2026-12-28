/** 1 世界就是所发生的一切：由文字里的事实和规则推出的一切，不多也不少。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ask, compile, judge } from '../src/index.ts';

const run = (text: string) => {
  const p = compile(text);
  assert.deepEqual(p.problems.map((x) => x.text), [], text);
  return judge(p);
};
const answers = (text: string) => run(text).answers.map((a) => a.text);

const FAMILY = `
A person is a kind of thing. = 人员是一种事物。
A person can be a parent of a person. = 人员可以是人员的家长。
A person can be an ancestor of a person. = 人员可以是人员的祖先。
If person A is a parent of person B, then A is an ancestor of B.
If person A is a parent of person B and B is an ancestor of person C, then A is an ancestor of C.
Ada, Ben, Cat, Dan and Eve are people.
Ada is a parent of Ben. Ben is a parent of Cat. Cat is a parent of Dan.
`;

test('递归：祖先的祖先还是祖先', () => {
  assert.deepEqual(answers(`${FAMILY} Is Ada an ancestor of Dan? Is Dan an ancestor of Ada? Which people is Ada an ancestor of? How many people are ancestors of Dan? 哪些人员是 Dan 的祖先？`), [
    'Yes.', 'No.', 'Ben, Cat and Dan.', '3.', 'Ada、Ben、Cat。',
  ]);
});

const SHOP = `
A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
SGD is a unit. = 新元是一种单位。
A customer can be a member. = 顾客可以是会员。
A customer can be trusted. = 顾客可以是可信的。
A customer can place an order. = 顾客可以提交订单。
An order has a total in SGD. = 订单有总额，以新元计。
An order has a fee in SGD. = 订单有费用，以新元计。
An order has an age in days. = 订单有账龄，以天计。
An order can have a coupon, which is a text. = 订单可以有优惠码，是文本。
An order can be damaged. = 订单可以是损坏的。
An order can be refundable. = 订单可以是可退款的。
You can refund an order. = 你可以为订单退款。
You can thank a customer. = 你可以感谢顾客。
Ann and Bob are customers.
O1, O2 and O3 are orders.
Ann places O1. Ann places O2. Bob places O3.
O1's total is 120 SGD. O2's total is 30 SGD. O3's total is 75.5 SGD.
O1's age is 12 days. O2's age is 45 days. O3's age is 1 week.
`;

test('没有说出、也推不出的，就不是事实', () => {
  assert.deepEqual(answers(`${SHOP} Ann is a member. Is Ann a member? Is Bob a member? Is it so that Bob is not a member? Does Bob place O1?`), ['Yes.', 'No.', 'Yes.', 'No.']);
});

test('规则、除非、单位换算、精确的小数', () => {
  assert.deepEqual(answers(`${SHOP}
If an order's age is at most 30 days, then the order is refundable, unless the order is damaged.
If an order is damaged, then the order's fee is 0 SGD.
If an order is not damaged, then the order's fee is (5% of the order's total) + (1 SGD × 2).
O3 is damaged.
Which orders are refundable? What is the fee of O1? What is the fee of O2? What is O3's age?`), ['O1.', '8 SGD.', '3.5 SGD.', '7 days.']);
});

test('计数、求和、最大最小', () => {
  assert.deepEqual(answers(`${SHOP}
If the number of orders that a customer places is at least 2, then the customer is trusted.
Which customers are trusted?
What is the sum of the totals of the orders that Ann places?
What is the largest total of the orders?
What is the smallest age of the orders that Ann places?
How many orders does Ann place?
What is the number of orders whose total is less than 100 SGD?`), ['Ann.', '150 SGD.', '120 SGD.', '12 days.', '2.', '2.']);
});

test('全称、没有、恰好', () => {
  assert.deepEqual(answers(`${SHOP}
O1 is damaged. O2 is damaged.
If a customer is a member and every order that the customer places is damaged, then the customer is trusted.
Ann is a member. Bob is a member.
Is Ann trusted? Is Bob trusted? Does Ann place exactly 2 orders? Is it so that Bob places no order? Is every order damaged?`), ['Yes.', 'No.', 'Yes.', 'No.', 'No.']);
});

test('5.53 不同的记号，不同的东西：不会自己和自己成一对', () => {
  const text = `
A customer is a kind of thing. A city is a kind of thing.
A customer has a home, which is a city.
A customer can be suspicious.
If customer A's home is customer B's home, then A is suspicious.
Ann, Bob and Cat are customers. Paris and Rome are cities.
Ann's home is Paris. Bob's home is Paris. Cat's home is Rome.
Which customers are suspicious?`;
  assert.deepEqual(answers(text), ['Ann and Bob.']);
});

test('5.53 几个结论各避开各的：小博也推荐小安', () => {
  const text = `A person is a kind of thing. = 人员是一种事物。
A person can refer a person. = 人员可以推荐人员。
Ann, Bob and Cat are people.`;
  for (const rule of ['Every person refers Ann and Bob.', 'Every person refers Ann and refers Bob.', 'For every person, the person refers Ann and the person refers Bob.']) {
    assert.deepEqual(answers(`${text}\n${rule}\nWhich people refer Ann? Which people refer Bob?`), ['Bob and Cat.', 'Ann and Cat.'], rule);
  }
  const no = run(`${text}\nNo person refers Ann or Bob.\nBob refers Ann.`);
  assert.equal(no.clashes.length, 1);
});

test('可能没有的属性', () => {
  assert.deepEqual(answers(`${SHOP} O1's coupon is "X10". Which orders have a coupon? Is O1's coupon "X10"? Is O2's coupon "X10"? What is O2's coupon?`), ['O1.', 'Yes.', 'No. O2 has no coupon.', 'O2 has no coupon.']);
});

test('要做的事：按句子的先后，不重复；做完一件才轮到下一件', () => {
  const r = run(`${SHOP}
If an order is damaged, then refund the order.
O1 is damaged. O3 is damaged.
After you refund an order, if a customer places the order, then thank the customer.
Do you refund O1? Which orders do you refund? Do you thank Ann?`);
  assert.deepEqual(r.todo.map((t) => t.text), ['Refund O1.', 'Refund O3.']);
  assert.deepEqual(r.answers.map((a) => a.text), ['Yes.', 'O1 and O3.', 'No.']);
});

test('4.46 又是又不是：指出相撞的两句话', () => {
  const r = run(`${SHOP}
Every order that is damaged is refundable.
No order whose age is more than 30 days is refundable.
O2 is damaged.`);
  assert.equal(r.clashes.length, 1);
  const c = r.clashes[0];
  assert.equal(c.text, 'O2 is refundable, and O2 is not refundable.');
  assert.deepEqual(c.items.map((i) => r.program.items[i].text), ['Every order that is damaged is refundable.', 'No order whose age is more than 30 days is refundable.']);
  assert.equal(r.ok, false);
});

test('一个属性只能有一个值', () => {
  const r = run(`${SHOP} O1's total is 99 SGD.`);
  assert.equal(r.clashes.length, 1);
  assert.equal(r.clashes[0].text, "O1's total is 120 SGD, and O1's total is 99 SGD.");
  assert.equal(run(`${SHOP} O3's age is 7 days.`).clashes.length, 0, '一周就是七天，不矛盾');
});

test('must 是要求，不是事实：没做到就指出来', () => {
  const r = run(`${SHOP}
Every order that is damaged must have a coupon.
No customer may place more than 1 order.
O3 is damaged.`);
  assert.deepEqual(r.broken.map((b) => b.text), ['O3 has no coupon.', 'Ann places 2 orders: O1 and O2.']);
});

test('按定义总该有的属性，没给就指出来', () => {
  const r = run(`${SHOP} O4 is an order. O4's total is 5 SGD. If an order's age is at most 3 days, then refund the order.`);
  assert.deepEqual(r.missing.map((m) => m.text), ["O4's age is not given."]);
});

test('每个顾客都是会员且推荐小安：小安推荐不了自己，可是她照样得是会员', () => {
  const words = `${SHOP} A customer can refer a customer. = 顾客可以推荐顾客。 Bob refers Ann. Bob is a member.`;
  const rule = 'If every customer is a member and refers Ann, then O1 is damaged.';
  assert.deepEqual(answers(`${words} Ann is a member. ${rule} Is O1 damaged?`), ['Yes.']);
  assert.deepEqual(answers(`${words} ${rule} Is O1 damaged?`), ['No.']);
  // 拆成两句说，意思一样
  const p = compile(`${words} ${rule} If every customer is a member and every customer refers Ann, then O1 is damaged.`);
  assert.equal(p.items.at(-1)!.id, p.items.at(-2)!.id);
});

test('3.332 靠自己不成立才成立的话，不是话', () => {
  const p = compile(`${SHOP} If an order is not refundable, then the order is refundable.`);
  const r = judge(p);
  assert.equal(r.problems[0].code, 'paradox');
  assert.match(r.problems[0].text, /\(sentence \d+\)/, '只有一句，就不说 sentences');
  assert.equal(r.ok, false);
  // 罗素的理发师：给每个不给自己理发的人理发
  const barber = judge(compile('A villager is a kind of thing. A villager can shave a villager. Bob is a villager. For every villager, if the villager does not shave the villager, then Bob shaves the villager.'));
  assert.equal(barber.problems[0].code, 'paradox');
});

test('没有做到的要求，里面还套着“有一个”，也说得出来', () => {
  const r = run(`A customer is a kind of thing. An order is a kind of thing. A customer can place an order.
Ann and Bob are customers. O1 is an order. Ann places O1. Bob places O1.
It must hold that there is an order A such that there is a customer B such that B does not place A.`);
  assert.equal(r.broken.length, 1);
  assert.match(r.broken[0].text, /order/);
});

test('答案写在问题后面，就是一条自动核对的例子', () => {
  const good = run(`${SHOP} Does Ann place O1? Yes. Which orders does Ann place? O2 and O1. How many orders does Bob place? 1. What is O1's total? 120 SGD. Which orders are damaged? None. Is O1 damaged? No.`);
  assert.deepEqual(good.failed, []);
  const bad = run(`${SHOP} Does Ann place O3? Yes.`);
  assert.equal(bad.failed.length, 1);
  assert.equal(bad.failed[0].text, 'The answer is “No.”, not “Yes.”.');
});

test('只有名字和数的回答，看不出是哪种语言，跟着问句走', () => {
  const HOMES = '家庭是一种事物。家庭可以是登记过的。家庭有人口，是数字。H1、H2 是家庭。H1 是登记过的。H2 的人口是 4。\n';
  assert.deepEqual(run(`${HOMES}哪些家庭是登记过的？H2。H2 的人口是多少？5。`).failed.map((x) => x.text), ['答案是“H1。”，不是“H2。”', '答案是“4。”，不是“5。”']);
  assert.match(compile(`${HOMES}哪些家庭是登记过的？B1。`).problems[0].text, /^还没有给“B1”定下意思/);
  // 问题没读懂，不再怪后面的回答
  assert.deepEqual(compile(`${HOMES}哪些家庭是漂亮的？H1。`).problems.map((x) => x.code), ['undefined', 'answer-lost']);
});

test('为什么：一层一层说到事实为止', () => {
  const r = run(`${SHOP}
If a customer is a member and the customer places an order, then the order is refundable.
If a customer places at least 2 orders, then the customer is a member.
Why is O1 refundable? 为什么 O1 是可退款的？`);
  assert.equal(r.answers[0].text, [
    'Because of sentence 26:',
    '· Ann is a member, because of sentence 27:',
    '  · Ann places 2 orders: O1 and O2.',
    '· Ann places O1. (17)',
  ].join('\n'));
  assert.equal(r.answers[1].text, [
    '依据第 26 句：',
    '· Ann 是会员，依据第 27 句：',
    '  · Ann 提交 2 个订单：O1、O2。',
    '· Ann 提交 O1。（17）',
  ].join('\n'));
});

test('为什么：是算出来的，就把用到的数列出来', () => {
  const why = (text: string) => run(text).answers.map((a) => a.text);
  assert.deepEqual(why(`场是一种事物。场有演出日，是日期。今天是 2026-12-27。夜场是场。夜场的演出日是 2026-12-29。
为什么夜场的演出日 - 今天低于 3 天？`), [[
    '因为：',
    '· 夜场的演出日 - 今天低于 3 天，是 2 天：',
    '  · 夜场的演出日是 2026-12-29。（5）',
    '  · 今天是 2026-12-27。（3）',
  ].join('\n')]);
  assert.deepEqual(why(`A household is a kind of thing. kg is a unit. A household has a size, which is a number. A household has a quota in kg. The ration is 3 kg. A household can be registered.
If a household is registered, then the household's quota is the household's size × the ration.
H1 is a household. H1 is registered. H1's size is 2.
Why is H1's quota 6 kg?`), [[
    'Because of sentence 7:',
    '· H1 is registered. (9)',
    "· H1's size × the ration is 6 kg:",
    "  · H1's size is 2. (10)",
    '  · The ration is 3 kg. (5)',
  ].join('\n')]);
  assert.deepEqual(why(`队是一种事物。比赛是一种事物。比赛有胜队，是队。比赛有得分，是数字。队有积分，是数字。
对于每个队，该队的积分是胜队是该队的比赛的得分之和。
甲队是队。M1、M2 是比赛。M1 的胜队是甲队。M2 的胜队是甲队。M1 的得分是 3。M2 的得分是 4。
为什么甲队的积分是 7？为什么胜队是甲队的比赛的数量超过 1？`), [[
    '依据第 6 句：',
    '· 胜队是甲队的比赛的得分之和是 7：',
    '  · M1 的得分是 3。（11）',
    '  · M2 的得分是 4。（12）',
  ].join('\n'), [
    '因为：',
    '· 胜队是甲队的比赛的数量超过 1，是 2：',
    '  · 数到的是 M1、M2。',
  ].join('\n')]);
});

test('为什么不：每条规则差在哪里', () => {
  const r = run(`${SHOP}
If an order's age is at most 30 days, then the order is refundable.
Every order that is damaged is refundable.
Why is O2 not refundable?`);
  assert.equal(r.answers[0].text, [
    'Nothing makes it so.',
    '· Sentence 26 would need: O2\'s age is at most 30 days. But O2\'s age is 45 days.',
    '· Sentence 27 would need: O2 is damaged.',
  ].join('\n'));
});

test('单独问一句，用哪种语言都行', () => {
  const p = compile(`${SHOP} O1 is damaged.`);
  assert.equal(ask(p, 'Which orders are damaged?').text, 'O1.');
  assert.equal(ask(p, 'Ann 提交多少个订单？').text, '2。');
  assert.match(ask(p, 'Which parcels are damaged?').text, /parcels/);
});

test('没做到的要求，说出来的话和缺的那件事是同一个意思', () => {
  const said = (rule: string, facts = '') => {
    const p = compile(`员工是一种事物。\n订单是一种事物。\n员工可以批准订单。\n订单可以是损坏的。\nEve 是员工。\nO1、O2 是订单。\n${facts}\n${rule}`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    return judge(p).broken.map((x) => x.text);
  };
  // 要有一个没人批准的订单；可是个个都有人批准
  assert.deepEqual(said('必须满足：有一个订单甲使得没有任何员工乙使得乙批准甲。', 'Eve 批准 O1。\nEve 批准 O2。'), ['对于每个订单甲，至少 1 个员工批准甲。']);
  assert.deepEqual(said('必须有至少 1 个任何员工都没有批准的订单。', 'Eve 批准 O1。\nEve 批准 O2。'), ['对于每个订单甲，至少 1 个员工批准甲。']);
  assert.deepEqual(said('每个员工都必须批准每个订单。', 'Eve 批准 O1。'), ['Eve 没有批准 O2。']);
});

test('不许再提交的是别的订单：并进长句里，也不把刚提交的那张算作违反', () => {
  const broken = (rule: string, facts: string) => judge(compile(`A customer is a kind of thing. An order is a kind of thing. A customer can place an order. An order can be late. Ann is a customer. O1 and O2 are orders. O2 is late.
${facts}
${rule}`)).broken.map((x) => x.text);
  for (const rule of [
    'If a customer places an order, then the customer must not place orders.',
    'If a customer places an order, then the customer must not place orders and O2 must be late.',
    'If a customer places an order, then the customer must place no order and O2 must be late.',
  ]) {
    assert.deepEqual(broken(rule, 'Ann places O1.'), [], rule);
    assert.ok(broken(rule, 'Ann places O1. Ann places O2.').length > 0, rule);
  }
});

test('不得提交损坏的订单：刚提交的那张要是损坏的，也算', () => {
  const broken = (rule: string, facts: string) => judge(compile(`A customer is a kind of thing. An order is a kind of thing. A customer can place an order. An order can be late. An order can be damaged. Ann is a customer. O1 and O2 are orders.
${facts}
${rule}`)).broken.map((x) => x.text);
  const rule = 'If a customer places a late order, then the customer must not place a damaged order.';
  assert.deepEqual(broken(rule, 'Ann places O1. O1 is late.'), []);
  assert.equal(broken(rule, 'Ann places O1. O1 is late. O1 is damaged.').length, 1);
  assert.equal(broken(rule, 'Ann places O1 and O2. O1 is late. O2 is damaged.').length, 1);
});

test('每个订单的买家都推荐小安，买家是小安自己的不算：两种问法答得一样', () => {
  const p = compile(`A customer is a kind of thing. An order is a kind of thing. An order has a buyer, which is a customer. A customer can refer a customer. A customer can be a member.
Ann and Bob are customers. O1 and O2 are orders. O1's buyer is Ann. O2's buyer is Bob.
The buyer of every order refers Ann.
Does Ann refer Ann? How many customers refer Ann? Which customers refer Ann?`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.deepEqual(judge(p).answers.map((x) => x.text), ['No.', '1.', 'Bob.']);
});

test('一个订单也没有，就没有“最大总额”，也谈不上违反', () => {
  const p = compile(`顾客是一种事物。订单是一种事物。元是一种单位。顾客可以提交订单。订单有总额，以元计。小安和小丽是顾客。O1 是订单。O1 的总额是 80 元。小安提交 O1。
任何顾客提交的订单的最大总额都不得超过 50 元。`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.deepEqual(judge(p).broken.map((x) => x.text), ['小安提交的订单的最大总额是 80 元。']);
});

test('推荐的人都是会员，自己就是会员：一层一层推得出来，不是靠自己不成立', () => {
  const p = compile(`A customer is a kind of thing. A customer can refer a customer. A customer can be a member. A customer can be banned. Ann, Bob, Cy, Dee and Eve are customers.
Ann refers Bob. Bob refers Cy. Dee refers Eve. Eve is banned.
For every customer A, if A is not banned and every customer that A refers is a member, then A is a member.
Which customers are members? Why is Ann a member?`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  const r = judge(p);
  assert.deepEqual(r.problems, []);
  assert.equal(r.answers[0].text, 'Ann, Bob and Cy.');
});

test('“每个都”对一个也没有的也成立：提醒一句，免得写的人没想到', () => {
  const W = `A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
A customer can place an order. = 顾客可以提交订单。
An order can be late. = 订单可以延误。
A customer can be a member. = 顾客可以是会员。
Ann is a customer. = 小安是顾客。
`;
  const notes = (rule: string) => { const p = compile(W + rule); assert.deepEqual(p.problems.map((x) => x.text), []); return judge(p).notes.map((x) => x.text); };
  assert.deepEqual(notes('如果某顾客提交的订单都延误，则该顾客是会员。'), ['某顾客没有提交任何订单时，“都”也算成立，这条规则照样生效。不想这样，就在条件里加一句：该顾客提交至少 1 个订单。']);
  assert.deepEqual(notes('If every order that a customer places is late, then the customer is a member.'), ['When a customer places no order, “every” holds as well, so the rule applies there too. To leave that out, add to the condition: the customer places at least 1 order.']);
  // 说了有，或者条件里已经有这么一个，就不用提醒；要求和“不是每个”也不用
  for (const rule of [
    'If a customer places at least 1 order and every order that the customer places is late, then the customer is a member.',
    '如果某顾客提交至少 2 个订单，且该顾客提交的订单都延误，则该顾客是会员。',
    'If a customer places an order and every order that the customer places is late, then the customer is a member.',
    'Every order that a member places must be late.',
    'If not every order that Ann places is late, then Ann is a member.',
    'If every order is late, then Ann is a member.',
  ]) assert.deepEqual(notes(rule), [], rule);
  // 问的时候，答案里说明白
  const p = compile(`${W}Is every order that Ann places late?\n小安提交的订单都延误吗？`);
  assert.deepEqual(judge(p).answers.map((x) => [x.yes, x.text]), [[true, 'Yes: Ann places no order.'], [true, '是：小安没有提交任何订单。']]);
});

test('起什么名字都行，叫 constructor、toString 也只是一个词', () => {
  for (const w of ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf']) {
    const p = compile(`A ${w} is a kind of thing. = 构造器是一种事物。\nX1 is a ${w}.\nA ${w} can be ready. = 构造器可以是就绪的。\nX1 is ready.\nIs X1 ready?`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    assert.equal(judge(p).answers[0].yes, true);
    for (const x of p.items) for (const l of ['en', 'zh'] as const) assert.ok(p.say(x, l));
  }
});

test('比每个订单都多：说的是别的订单，不和自己比', () => {
  const run1 = (rule: string) => answers(`An order is a kind of thing. = 订单是一种事物。
An order has a size, which is a number. = 订单有大小，是数字。
An order can be top. = 订单可以是最大的。
O1, O2 and O3 are orders. O1's size is 1. O2's size is 5. O3's size is 3.
${rule}
Which orders are top?`);
  assert.deepEqual(run1("If an order's size is more than every order's size, then the order is top."), ['O2.']);
  assert.deepEqual(run1('如果某订单的大小超过每个订单的大小，则该订单是最大的。'), ['O2.']);
  // 和自己比也说得通的，照字面
  assert.deepEqual(run1("If an order's size is at least every order's size, then the order is top."), ['O2.']);
});

test('连它也算就自己打自己的禁止，说的是别的：条件里说的是名字也一样', () => {
  const broken = (rule: string, facts: string) => judge(compile(`A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
A customer can refer a customer. = 顾客可以推荐顾客。
A customer can place an order. = 顾客可以提交订单。
An order has a total, which is a number. = 订单有总额，是数字。
An order has a buyer, which is a customer. = 订单有买家，是顾客。
Ann, Bob and Cat are customers. O1 and O2 are orders. O1's total is 5. O2's total is 9.
${facts}
${rule}`)).broken.length;
  for (const rule of ['If Ann refers Bob, then no customer may refer Bob.', '如果 Ann 推荐 Bob，则任何顾客都不得推荐 Bob。', 'No customer may refer a customer that Ann refers.']) {
    assert.equal(broken(rule, 'Ann refers Bob.'), 0, rule);
    assert.equal(broken(rule, 'Ann refers Bob. Cat refers Bob.'), 1, rule);
  }
  // 除外的只是那一件：小安照样得提交 O1
  for (const rule of ['If Ann refers Bob, then every customer must place O1 and must not refer Bob.', 'If a customer A refers a customer B, then every customer must place O1 and must not refer B.', '如果 Ann 推荐 Bob，则每个顾客都必须提交 O1 且不得推荐 Bob。']) {
    assert.equal(broken(rule, 'Ann refers Bob. Bob places O1. Cat places O1.'), 1, rule);
    assert.equal(broken(rule, 'Ann refers Bob. Ann, Bob and Cat place O1.'), 0, rule);
  }
  assert.equal(broken('If Ann places O1, then Ann must not place an order.', 'Ann places O1.'), 0);
  assert.equal(broken('If Ann places O1, then Ann must not place an order.', 'Ann places O1 and O2.'), 1);
  // 说的是“该订单的买家”也一样
  for (const rule of ["If an order's buyer places the order, then no customer may place the order.", '如果某订单的买家提交该订单，则任何顾客都不得提交该订单。']) {
    assert.equal(broken(rule, "O1's buyer is Ann. O2's buyer is Bob. Ann places O1."), 0, rule);
    assert.equal(broken(rule, "O1's buyer is Ann. O2's buyer is Bob. Ann places O1. Cat places O1."), 1, rule);
  }
  // O1 超过不了它自己，说的是别的订单
  for (const rule of ["For every order, the order's total must be more than O1's total.", "Every order's total must be more than O1's total.", '对于每个订单，该订单的总额必须超过 O1 的总额。']) assert.equal(broken(rule, 'Ann places O1.'), 0, rule);
  assert.equal(broken("For every order, the order's total must be more than O2's total.", 'Ann places O1.'), 1);
});

test('逻辑记号里，“且”“或”混着写时有括号', () => {
  const p = compile(`An order is a kind of thing.\nAn order can be late.\nAn order can be damaged.\nA customer is a kind of thing.\nA customer can place an order.\nA customer can be a member.\nAnn is a customer.\nYou can refund an order.\nYou can thank a customer.
If Ann places more than 2 orders that are late or damaged, then Ann is a member.
If every order is late, then Ann is a member.
After you refund every order, thank Ann.
If every order is late and O1 is damaged, then Ann is a member.`.replace('Ann is a customer.', 'Ann is a customer.\nO1 is an order.'));
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.deepEqual(p.items.slice(-4).map((x) => x.logic), [
    '∃≥3 o:order ((late(o) ∨ damaged(o)) ∧ place(Ann, o)) → member(Ann)',
    '(∀o:order late(o)) → member(Ann)',
    '(∀o:order ✓refund(o)) → !thank(Ann)',
    '(∀o:order late(o)) ∧ damaged(O1) → member(Ann)',
  ]);
});

test('合计里缺了一个数，就算不出来：不当它是 0，也不照着去做', () => {
  const r = run(`员工是一种事物。部门是一种事物。元是一种单位。员工有月薪，以元计。员工有部门。员工可以有奖金，以元计。部门有预算，以元计。你可以为部门拨款。
对于每个部门，如果部门是该部门的员工的月薪之和不超过该部门的预算，则为该部门拨款。
研发部是部门。研发部的预算是 25000 元。
张三、李四是员工。张三的部门是研发部。李四的部门是研发部。张三的月薪是 20000 元。张三的奖金是 100 元。
部门是研发部的员工的月薪之和是多少？
部门是研发部的员工的月薪之和超过 30000 元吗？
部门是研发部的员工的月薪之和不超过 30000 元吗？
部门是研发部的员工的奖金之和是多少？`);
  assert.deepEqual(r.answers.map((a) => a.text), ['看不出来：没有给出李四的月薪。', '看不出来：没有给出李四的月薪。', '看不出来：没有给出李四的月薪。', '100 元。']);
  assert.deepEqual(r.todo, []);
  assert.deepEqual(r.unsure.map((u) => u.text), ['要不要为研发部拨款，看不出来：没有给出李四的月薪。']);
});

test('负数，和百分比相加', () => {
  assert.deepEqual(answers(`A freezer is a kind of thing. degree is a unit. A freezer has a temperature in degrees. A freezer can be safe. The base rate is 4%.
B1 is a freezer. B1's temperature is -80 degrees.
If a freezer's temperature is at most -60 degrees, then the freezer is safe.
Is B1 safe? What is B1's temperature + 5 degrees? What is the base rate + 1%?`), ['Yes.', '-75 degrees.', '5%.']);
});

test('同一件事几句话都说不行，每一句都指出来', () => {
  const r = run(`A loan is a kind of thing. A loan can be flagged. A loan can be a mortgage. A loan can be old. You can freeze a loan.
If a loan is flagged, then freeze the loan.
Do not freeze any loan that is a mortgage. Do not freeze any loan that is old.
A1 and A2 are loans. A1 is flagged. A2 is flagged. A2 is a mortgage. A2 is old.`);
  assert.deepEqual(r.clashes.map((c) => c.items.map((i) => r.program.items[i].no).join('×')), ['6×7', '6×8']);
  assert.deepEqual([r.sound, r.todo.map((t) => t.text)], [false, ['Freeze A1.']], '又说做又说不做的，不列进要做的');
});

test('推荐不了自己：“没有推荐小安”在小安身上本来就成立，不能算她违反了要求', () => {
  const broken = (rule: string, facts = '') => judge(compile(`A customer is a kind of thing. A customer can be a member. A customer can refer a customer. Ann is a customer. Bob is a customer. Cat is a customer.
${facts}
${rule}`)).broken.map((x) => x.text);
  for (const rule of [
    'Every customer must be a member or refer neither Ann nor Bob.',
    'No customer may both refer Ann and be referred by Bob.',
    'It must hold that for every customer A, for every customer B, B does not refer A or A does not refer B.',
  ]) assert.deepEqual(broken(rule), [], rule);
  // 真违反了的，照样报出来
  assert.equal(broken('Every customer must be a member or refer neither Ann nor Bob.', 'Ann refers Bob.').length, 1);
  assert.equal(broken('No customer may both refer Ann and be referred by Bob.', 'Cat refers Ann. Bob refers Cat.').length, 1);
  assert.equal(broken('It must hold that for every customer A, for every customer B, B does not refer A or A does not refer B.', 'Ann refers Bob. Bob refers Ann.').length, 1);
});

test('两位可以对调的要求，同一处违反只报一遍', () => {
  const broken = (rule: string, facts: string) => judge(compile(`A person is a kind of thing. A person can trust a person. Ann, Bob and Cat are people.
${facts}
${rule}`)).broken.map((x) => x.text);
  const both = 'For every person A and every person B, it must hold that A does not trust B or B does not trust A.';
  assert.equal(broken(both, 'Ann trusts Bob. Bob trusts Ann.').length, 1);
  // 两处就是两处；只有一头的，也还是各报各的
  assert.equal(broken(both, 'Ann trusts Bob. Bob trusts Ann. Bob trusts Cat. Cat trusts Bob.').length, 2);
  assert.equal(broken('No person may trust a person.', 'Ann trusts Bob. Bob trusts Ann.').length, 2);
});

test('字里套着字，在这里却是两个词：提醒一句，连怎么连起来都写好；连起来了就不提', () => {
  const words = '顾客是一种事物。订单是一种事物。顾客可以是会员。顾客可以是黄金会员。顾客可以提交订单。顾客可以为顾客提交订单。小安、小博是顾客。O1 是订单。小安是黄金会员。小安为小博提交 O1。\n';
  const notes = (text: string) => judge(compile(words + text)).notes.map((x) => x.text);
  assert.deepEqual(notes('小安是会员吗？'), ['“黄金会员”里有“会员”，可是在这里是两个词，说了前一个，不等于说了后一个。要是算，就加一条规则：如果某顾客是黄金会员，则该顾客是会员。']);
  assert.deepEqual(notes('小安是会员吗？每个黄金会员都是会员。'), []);
  assert.deepEqual(notes('任何顾客都不得提交 O1。'), ['“为…提交”里有“提交”，可是在这里是两个词，说了前一个，不等于说了后一个。要是算，就加一条规则：如果顾客甲为顾客乙提交某订单，则甲提交该订单。']);
  assert.deepEqual(notes('小安是黄金会员吗？'), []);
  const kinds = judge(compile('A customer is a kind of thing. An old customer is a kind of thing. A customer can be a member. Ann is an old customer. Every customer is a member. Is Ann a member?')).notes;
  assert.equal(kinds.length, 1);
  assert.match(kinds[0].text, /An? old customer is not a kind of customer|old customer is not a kind of customer/);
});

test('一个订单也没有的人，说不上最大总额超过多少：“除非超过”没有成立', () => {
  const run = (rule: string) => {
    const p = compile(`A customer is a kind of thing. An order is a kind of thing. A customer can place an order. A customer can refer a customer. A customer can be a member. An order has a total, which is a number.
Ann and Bob are customers. O1 is an order. Ann places O1. O1's total is 60. Bob refers Ann. Ann refers Bob.
${rule}
Which customers are members?`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    const r = judge(p);
    return [r.broken.map((b) => b.text), r.answers[0].text];
  };
  // 小博一个订单也没有
  assert.deepEqual(run('No customer may refer Ann, unless the largest total of the orders that the customer places is more than 50.')[0], ['Bob refers Ann.']);
  assert.equal(run('Unless the smallest total of the orders that a customer places is less than 10, the customer is a member.')[1], 'Ann and Bob.');
  assert.equal(run('Every customer is a member, unless the largest total of the orders that the customer places is more than 50.')[1], 'Bob.');
  // 说的是“不超过”，就得真有一个数
  assert.equal(run('If the largest total of the orders that a customer places is at most 70, then the customer is a member.')[1], 'Ann.');
  assert.deepEqual(run('For every customer, the largest total of the orders that the customer places must be at most 50.')[0], ['The largest total of the orders that Ann places is 60.']);
});

test('为什么不是：好几个都合适的，说的是要有一个，不只说头一个；都、没有，说出真正的缘故', () => {
  const why = (text: string) => answers(`An order is a kind of thing. A customer is a kind of thing. A customer can place an order. A customer can be a member. An order can be late. An order can be damaged.
Ann and Dan are customers. O1, O2 and O3 are orders. Ann places O1. Ann places O2. O2 is late.
${text}`);
  assert.deepEqual(why('If a customer places an order and the order is damaged, then the customer is a member. Why is Ann not a member?'), ['Nothing makes it so.\n· Sentence 12 would need: At least 1 order that Ann places is damaged.']);
  assert.deepEqual(why('If a customer places an order and the order is late and the order is damaged, then the customer is a member. Why is Ann not a member?'), ['Nothing makes it so.\n· Sentence 12 would need: O2 is damaged.']);
  assert.deepEqual(why('Why is every order that Dan places late? Why is every order that Ann places late? Why is no order damaged?'), ['Because Dan places no order.', 'It is not so.\n· O1 is not late.', 'Nothing in the text makes any of them so.']);
});

test('名字里自己带着 and、“和”的，和别的排在一起时括起来', () => {
  const p = compile(`A shop is a kind of thing. A shop can be open. "Tom and Jerry" is a shop. Lee is a shop. "Tom and Jerry" is open. Lee is open.
Which shops are open? How many shops are open?`);
  assert.deepEqual(judge(p).answers.map((a) => a.text), ['“Tom and Jerry” and Lee.', '2.']);
});

test('approve 和 approved 是两个词：有人批准了，问批没批准，就提醒一句', () => {
  const base = `A manager is a kind of thing. A claim is a kind of thing. A manager can approve a claim. A claim can be approved. Mia is a manager. C1 is a claim. Mia approves C1.
Is C1 approved?`;
  const [note] = judge(compile(base)).notes;
  assert.match(note.text, /are two words here.*If a manager approves a claim, then the claim is approved\.$/);
  assert.deepEqual(judge(compile(`${base} If a manager approves a claim, then the claim is approved.`)).notes, []);
});

test('为什么不是：拦着的“除非”也说出来', () => {
  const p = compile(`A claim is a kind of thing. A claim can be held. A claim can be urgent. A claim can be old. C1 is a claim.
If a claim is old, then the claim is held, unless the claim is urgent. C1 is urgent. Why is C1 not held?`);
  assert.match(judge(p).answers[0].text, /C1 is old\.\n.*C1 is not urgent\. But C1 is urgent\./);
});

test('数的那些要用字母才说得清，也说得出实际有几个', () => {
  const p = compile(`An order is a kind of thing. SGD is a unit. An order has a total in SGD. O1 is an order. O1's total is 5 SGD.
For every order, it must hold that there are at least 2 orders A such that A is not the order or the order's total is less than A's total.`);
  assert.equal(judge(p).broken.length, 1);
});

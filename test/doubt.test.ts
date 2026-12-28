/**
 * 有的数没有给出时，说得准的真的说得准，说“看不出来”的真的看不出来。
 * 随机造文字，故意漏掉几个数，再把漏掉的那几个用一张小表里的每一种都补上，挨个算一遍，拿来对照。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, judge } from '../src/index.ts';
import { lawsOf, thingsOf } from '../src/logic/judge.ts';
import { World, type Told } from '../src/logic/world.ts';
import { pick as choose, random } from './random.ts';

const WORDS = `A customer is a kind of thing. An order is a kind of thing. SGD is a unit.
A customer can be a member. A customer can be trusted. A customer can place an order. A customer can refer a customer.
An order can be late. An order can be large. An order can be refundable.
An order has a total in SGD. An order has a buyer, which is a customer. An order has a fee in SGD.
You can refund an order. You can thank a customer.
Ann, Bob and Cat are customers. O1, O2 and O3 are orders.`;
const C = ['Ann', 'Bob', 'Cat'];
const O = ['O1', 'O2', 'O3'];
const FEES = ['-1000000000', '0', '1', '2', '3', '4', '1000000000'].map((n) => `#${n}`);
const TOTALS = ['-1000000000', '0', '5', '9', '10', '11', '29', '30', '31', '49', '50', '51', '80', '1000000000'].map((n) => `#${n}`);

function text(rnd: () => number): { facts: string[]; rules: string[]; asks: string[] } {
  const pick = <T>(xs: T[]) => choose(rnd, xs);
  const n = () => pick([10, 30, 50]);
  const cmp = () => pick(['more than', 'at most', 'less than', 'at least']);
  const facts = [
    ...C.filter(() => rnd() < 0.4).map((c) => `${c} is a member.`),
    ...O.flatMap((o) => (rnd() < 0.8 ? [`${pick(C)} places ${o}.`] : [])),
    ...(rnd() < 0.5 ? ['Ann refers Bob.'] : []),
    ...O.filter(() => rnd() < 0.4).map((o) => `${o} is late.`),
    ...O.filter(() => rnd() < 0.55).map((o) => `${o}'s total is ${pick([5, 10, 30, 80])} SGD.`),
    ...O.filter(() => rnd() < 0.8).map((o) => `${o}'s buyer is ${pick(C)}.`),
  ];
  const rules = [
    `Every order whose total is ${cmp()} ${n()} SGD is large.`,
    `Every order is large, unless the order's total is ${cmp()} ${n()} SGD.`,
    'If an order is late and the order is not large, then the order is refundable.',
    "If an order's buyer is a member, then the order is refundable.",
    'If a customer places an order that is large, then the customer is trusted.',
    `If the sum of the totals of the orders that a customer places is ${cmp()} ${n()} SGD, then the customer is trusted.`,
    "If an order's total is the largest total of the orders, then the order is late.",
    "If an order is large, then the order's fee is 1 SGD.",
    `If an order is not large, then the order's fee is 10% of the order's total.`,
    `No order's total may be ${pick(['more than', 'less than'])} ${n()} SGD.`,
    'No member may place an order that is large.',
    'Every trusted customer must be a member.',
    "Every order's buyer must be trusted.",
    'Refund every order that is refundable.',
    'Refund every order that is late, unless the order is large.',
    'Thank every customer who is not trusted.',
    `Refund every order whose fee is ${cmp()} 3 SGD.`,
  ].filter(() => rnd() < 0.35);
  const asks = [
    ...O.map((o) => `Is ${o} large?`), ...O.map((o) => `Is ${o} not refundable?`.replace('not ', '')), ...C.map((c) => `Is ${c} trusted?`),
    'Which orders are large?', 'Which customers are trusted?', 'How many orders are refundable?', "Is O1's total more than O2's total?",
    `Is the sum of the totals of the orders more than ${n()} SGD?`, "What is the largest total of the orders?", "Which orders' total is the largest total of the orders?",
  ].filter(() => rnd() < 0.5);
  return { facts, rules, asks };
}

const runs = Number(process.env.WORLDS ?? 60);
test(`${runs} 篇漏了数的文字：说得准的怎么补都一样，说看不出来的补法不同真的不同`, () => {
  let [dark, sure, tried] = [0, 0, 0];
  for (let seed = 1; tried < runs; seed++) {
    const { facts, rules, asks } = text(random(seed + 77 + Number(process.env.SEED ?? 0) * 100000));
    const src = `${WORDS}\n${[...new Set([...facts, ...rules, ...asks])].join('\n')}`;
    const p = compile(src);
    if (p.problems.length) assert.fail(`${p.problems[0].text}\n${p.items[p.problems[0].item].text}`);
    const r = judge(p);
    // 费用有规则可算，总额补上以后还算不出来的，才轮到补它
    const gaps = r.missing;
    const [first, fees] = [gaps.filter((m) => !m.f.endsWith('.fee')), src.includes('fee is')];
    if (!gaps.length || first.reduce((n, g) => n * (g.f.endsWith('.total') ? TOTALS.length : C.length), 1) > 200) continue;
    const spread = (all: Told[][], f: string, x: string, vals: string[]) => all.flatMap((w) => vals.map((val) => [...w, { f, x, val }]));
    let ways = first.reduce<Told[][]>((all, g) => spread(all, g.f, g.x, g.f.endsWith('.total') ? TOTALS : C.map((c) => `n:${c}`)), [[]]);
    if (fees) ways = ways.flatMap((told) => {
      const w = new World(p.lex, lawsOf(p), thingsOf(p), told);
      return O.map((o) => `n:${o}`).filter((o) => !w.slot('a:order.fee', o)).reduce<Told[][]>((all, o) => spread(all, 'a:order.fee', o, FEES), [told]);
    });
    if (ways.length > 400) continue;
    tried++;
    const all = ways.map((told) => judge(p, { told }));
    const say = (what: string) => `${what}\n${src.split('\n').slice(7).join('\n')}\n缺：${gaps.map((g) => g.text).join(' ')}`;

    r.answers.forEach((a, k) => {
      const q = p.items[a.item].text;
      const others = all.map((x) => x.answers[k]);
      const key = (x: typeof a) => (x.values ? [...x.values].sort().join() : String(x.yes));
      const differ = new Set(others.map(key)).size > 1;
      if (a.open) {
        dark++;
        assert.ok(differ, say(`${q} 说看不出来，其实怎么补都一样：${others[0].text}`));
        for (const v of a.values ?? []) assert.ok(others.every((x) => x.values!.includes(v)), say(`${q} 说 ${v} 一定算，有的补法却不算`));
        if (a.values) for (const v of new Set(others.flatMap((x) => x.values!))) assert.ok(a.values.includes(v) || a.open.includes(v), say(`${q} 有的补法里有 ${v}，答案里却没有提`));
      } else {
        sure++;
        assert.ok(!differ && (key(others[0]) === key(a)), say(`${q} 答得太准了：${a.text} 可是有的补法是 ${others.find((x) => key(x) !== key(a))?.text}`));
      }
    });
    const at = (x: typeof r) => new Set(x.broken.map((b) => b.items[0]));
    const rest = new Set(r.unsure.flatMap((u) => u.items));
    for (const i of at(r)) assert.ok(all.every((x) => at(x).has(i)), say(`说没做到，有的补法却做到了：${p.items[i].text}`));
    for (const i of new Set(all.flatMap((x) => [...at(x)]))) assert.ok(at(r).has(i) || rest.has(i), say(`有的补法会违反，却没有提：${p.items[i].text}`));
    const todo = (x: typeof r) => x.todo.map((t) => `${t.act} ${t.args}`);
    for (const t of r.todo) assert.ok(all.every((x) => todo(x).includes(`${t.act} ${t.args}`)), say(`${t.text} 说要做，有的补法却不用做`));
    for (const t of all.flatMap((x) => x.todo)) assert.ok(todo(r).includes(`${t.act} ${t.args}`) || r.unsure.some((u) => u.text.toLowerCase().includes(t.text.slice(0, -1).toLowerCase())), say(`${t.text} 有的补法要做，却没有提`));
  }
  assert.ok(dark > runs / 2 && sure > runs / 2, `看不出来的 ${dark} 个，说得准的 ${sure} 个`);
});

const DESK = `员工是一种事物。申请是一种事物。元是一种单位。你可以冻结员工。
员工可以批准申请。员工可以是实习生。申请有金额，以元计。员工有月薪，以元计。
张三、李四是员工。S1 是申请。张三的月薪是 5000 元。张三批准 S1。
`;
const said = (rules: string) => {
  const p = compile(DESK + rules);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  const r = judge(p);
  return { answers: r.answers.map((a) => a.text), unsure: r.unsure.map((u) => u.text), broken: r.broken.map((b) => b.text), todo: r.todo.map((t) => t.text), sound: r.sound };
};

test('缺了一个数：靠它推出来的事、要做的事、守没守住的规矩，都说看不出来，并说出缺的是哪一个', () => {
  const r = said(`任何员工都不得批准任何申请，除非该申请的金额不超过 1000 元。
除非某员工的月薪超过 4000 元，否则该员工是实习生。
冻结每个实习生。
李四是实习生吗？张三是实习生吗？有多少个员工是实习生？哪些员工的月薪超过 3000 元？`);
  assert.deepEqual(r.answers, ['看不出来：没有给出李四的月薪。', '不是。', '看不出来：没有给出李四的月薪。', '张三。李四看不出来：没有给出李四的月薪。']);
  assert.deepEqual(r.unsure, ['做没做到，看不出来：没有给出 S1 的金额。', '要不要冻结李四，看不出来：没有给出李四的月薪。']);
  assert.deepEqual([r.broken, r.todo, r.sound], [[], [], false]);
});

test('该不该做某一件看不出来，不耽误别的；给出来了，就都看得出来', () => {
  const rules = '冻结每个月薪低于 6000 元的员工。李四的月薪超过 4000 元吗？';
  const r = said(rules);
  assert.deepEqual([r.todo, r.unsure, r.sound], [['冻结张三。'], ['要不要冻结李四，看不出来：没有给出李四的月薪。'], true]);
  const full = said(`李四的月薪是 4000 元。${rules}`);
  assert.deepEqual([full.todo, full.unsure, full.answers], [['冻结张三。', '冻结李四。'], [], ['不是。']]);
});

test('怎么补都一样的，就照那个答；补出来和文字自己说的打架，不作数', () => {
  assert.deepEqual(said('李四的月薪超过 4000 元或不超过 4000 元吗？').answers, ['是。']);
  // 逾期几天写明了，规则又说逾期是两个日期相减：日期没给，不影响逾期 14 天
  const r = said(`申请有提交日，是日期。申请有截止日，是日期。申请有逾期，以天计。申请可以是迟到的。
如果某申请的提交日晚于该申请的截止日，则该申请的逾期是该申请的提交日 - 该申请的截止日。
S1 的逾期是 14 天。每个逾期超过 7 天的申请都是迟到的。S1 是迟到的吗？S1 的逾期超过 20 天吗？`);
  assert.deepEqual(r.answers, ['是。', '不是。']);
});

test('“为什么”照旧说清差在哪里', () => {
  assert.match(said('每个月薪超过 4000 元的员工都是实习生。为什么李四不是实习生？').answers[0], /没有给出李四的月薪/);
});

test('规则管不到、又没有给出的，也是缺；倒推才碰得上的数、负数，都试过', () => {
  const words = `项目是一种事物。元是一种单位。度是一种单位。项目有预算，以元计。项目有资助额，以元计。项目可以是超标的。项目有温度，以度计。
X1、X2 是项目。X1 的预算是 200000 元。X2 的预算是 80000 元。
如果某项目的预算不超过 100000 元，则该项目的资助额是该项目的预算。
`;
  const ask = (q: string) => { const p = compile(words + q); assert.deepEqual(p.problems.map((x) => x.text), []); const r = judge(p); return [r.answers.map((a) => a.text), r.unsure.length, r.broken.length]; };
  const dark = '看不出来：没有给出 X1 的资助额。';
  assert.deepEqual(ask('X1 的资助额超过 400000 元吗？X2 的资助额超过 400000 元吗？'), [[dark, '不是。'], 0, 0]);
  assert.deepEqual(ask('如果某项目的资助额超过 400000 元，则该项目是超标的。X1 是超标的吗？'), [[dark], 0, 0]);
  assert.deepEqual(ask('每个项目的资助额都必须不超过 400000 元。'), [[], 1, 0]);
  assert.deepEqual(ask('X1 的资助额 + 5 元是 37 元吗？2 × X1 的资助额是 100 元吗？'), [[dark, dark], 0, 0]);
  assert.deepEqual(ask('X2 的温度是 4 度。项目的温度之和超过 1 度吗？'), [['看不出来：没有给出 X1 的温度。'], 0, 0]);
});

test('只有总额恰好是 50 时才要退款：缺的不止一个，规则里的那几个数也都试到', () => {
  const p = compile(`${WORDS}
Bob is a member. Cat places O1. O1's buyer is Cat. O2's total is 10 SGD. O3's total is 30 SGD. O3's buyer is Cat.
Every order whose total is less than 50 SGD is large.
Every order is large, unless the order's total is at most 50 SGD.
If an order is large, then the order's fee is 1 SGD.
If an order is not large, then the order's fee is 10% of the order's total.
If an order's buyer is a member, then the order is refundable.
No order's total may be more than 40 SGD.
Refund every order that is refundable.
Refund every order whose fee is at least 3 SGD.`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  assert.deepEqual(judge(p).unsure.map((u) => u.text).sort(), ["Whether this is met cannot be told: O1's total is not given.", "Whether to refund O1 cannot be told: O1's total is not given.", "Whether to refund O2 cannot be told: O2's buyer is not given."]);
});

test('没给的是哪一位：只有一位可以是，就是他；一位也没有说到，就看不出来', () => {
  const said = (managers: string, facts = '') => {
    const p = compile(`A trader is a kind of thing. A manager is a kind of thing. A manager can approve a trader. A trader has a supervisor, which is a manager.
${managers} Tom is a trader. ${facts}
Every trader's supervisor must approve the trader.
Does Tom's supervisor approve Tom?`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    const r = judge(p);
    return [r.answers[0].text, r.broken.length, r.unsure.length];
  };
  const dark = "Cannot be told: Tom's supervisor is not given.";
  assert.deepEqual(said('Mia is a manager.', 'Mia approves Tom.'), ['Yes.', 0, 0]);
  assert.deepEqual(said('Mia is a manager.'), ['No.', 1, 0]);
  assert.deepEqual(said('Mia and Ned are managers.', 'Mia approves Tom.'), [dark, 0, 1]);
  assert.deepEqual(said('Mia and Ned are managers.', 'Mia approves Tom. Ned approves Tom.'), ['Yes.', 0, 0]);
  assert.deepEqual(said(''), [dark, 0, 1]);
  // 人很多时，要紧的那一位也试得到：说得一样的几百位里，只有一位是会员
  const p = compile(`A customer is a kind of thing. An order is a kind of thing. A customer can be a member. An order has a buyer, which is a customer.
${Array.from({ length: 300 }, (_, i) => `C${i + 1} is a customer.`).join('\n')}
O1 is an order. C299 is a member. Is O1's buyer a member?`);
  assert.deepEqual(judge(p).answers.map((a) => a.text), ["Cannot be told: O1's buyer is not given."]);
});

test('只因为“不然就打架了”才推得出的，不当成答案；写明的值不受影响', () => {
  const run = (text: string) => {
    const p = compile(`订单是一种事物。顾客是一种事物。新元是一种单位。顾客可以是会员。顾客有余额，以新元计。订单有总额，以新元计。订单有费用，以新元计。
小安是顾客。单一、单二是订单。
${text}`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    return judge(p).answers.map((a) => a.text);
  };
  assert.deepEqual(run('小安是会员。如果某顾客的余额超过 100 新元，则该顾客不是会员。小安的余额超过 100 新元吗？小安是会员吗？'), ['看不出来：没有给出小安的余额。', '是。']);
  const fees = '单一的总额是 120 新元。单一的费用是 12 新元。如果某订单的总额不低于每个订单的总额，则该订单的费用是 9 新元。';
  assert.deepEqual(run(`${fees}单二的总额超过 120 新元吗？哪些订单的总额超过 100 新元？单一的费用是多少？`), ['看不出来：没有给出单二的总额。', '单一。单二看不出来：没有给出单二的总额。', '12 新元。']);
});

test('可能不许做的事，不算要做；怎么补都撞上的，当场说；“为什么”也先看缺没缺', () => {
  const run = (text: string) => {
    const p = compile(`订单是一种事物。顾客是一种事物。新元是一种单位。订单有总额，以新元计。订单有买家，是顾客。订单可以是可退款的。订单可以延误。你可以为订单退款。你可以感谢顾客。
O1 是订单。小安、小博是顾客。
${text}`);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    const r = judge(p);
    return [r.clashes.map((c) => c.text), r.unsure.map((u) => u.text), r.todo.map((t) => t.text), r.answers.map((a) => a.text)];
  };
  assert.deepEqual(run('为 O1 退款。不要为 O1 退款，除非 O1 的总额超过 5 新元。'), [[], ['要不要为 O1 退款，看不出来：没有给出 O1 的总额。'], [], []]);
  assert.deepEqual(run('为 O1 退款。不要为任何买家是小安的订单退款。'), [[], ['要不要为 O1 退款，看不出来：没有给出 O1 的买家。'], [], []]);
  assert.deepEqual(run('O1 没有延误。如果 O1 的总额不超过 5 新元，则 O1 延误。如果 O1 的总额超过 5 新元，则 O1 延误。')[0], ['没有给出 O1 的总额，可是不管是多少，都会撞上：O1 延误，可是又说 O1 没有延误。']);
  assert.deepEqual(run('感谢 O1 的买家。不要感谢任何顾客。')[0], ['没有给出 O1 的买家，可是不管是谁，都会撞上：要感谢小安，可是又说不要感谢小安。']);
  assert.deepEqual(run('每个总额超过 100 新元的订单都是可退款的。为什么 O1 不是可退款的？为什么 O1 是可退款的？')[3], ['看不出来：没有给出 O1 的总额。', '看不出来：没有给出 O1 的总额。']);
  assert.deepEqual(run('为 O1 退款。不要为 O1 退款。')[0], ['要为 O1 退款，可是又说不要为 O1 退款。']);
});

test('没给的是谁，不能随便答一位；试一个数的时候，别的缺数撞上的不算在它头上', () => {
  const run = (text: string) => {
    const p = compile(text);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    const r = judge(p);
    return [r.answers.map((a) => a.text), r.clashes.map((c) => c.text)];
  };
  const dark = "annot be told: Kid's named nurse is not given.";
  assert.deepEqual(run(`A nurse is a kind of thing. A patient is a kind of thing. A patient has a named nurse, which is a nurse.
Amy, Ben and Cara are nurses. Kid and Lee are patients.
Who is Kid's named nurse? Is Amy Kid's named nurse?`)[0], [`C${dark}`, `C${dark}`]);
  // 人多得只能按种类挑时，也不能说“就是他”
  assert.deepEqual(run(`A nurse is a kind of thing. A patient is a kind of thing. A patient has a named nurse, which is a nurse.
${Array.from({ length: 60 }, (_, i) => `N${i + 1} is a nurse.`).join(' ')} Kid is a patient.
Who is Kid's named nurse?`)[0], [`C${dark}`]);
  assert.deepEqual(run(`顾客是一种事物。商店是一种事物。新元是一种单位。小安是顾客。北店和南店是商店。顾客可以是会员。顾客可以是老客。顾客有常去店，是商店。顾客有余额，以新元计。
小安是会员。余额超过 38 新元的顾客都是老客。小安不是老客。每个常去店是北店的顾客都不是会员。`)[1], []);
});

test('明说了不是的就不用再试；怎么补都要做的事，照样列出来', () => {
  const base = `A customer is a kind of thing. An order is a kind of thing. SGD is a unit. A status is one of: draft, paid, shipped. An order has a status. A customer can be a member. An order has a total in SGD. An order has a buyer, which is a customer. You can refund an order. Ann and Bob are customers. O1 is an order.
`;
  const run = (text: string) => {
    const p = compile(base + text);
    assert.deepEqual(p.problems.map((x) => x.text), []);
    const r = judge(p);
    return [r.answers.map((a) => a.text), r.todo.map((a) => a.text), r.unsure.map((a) => a.text)];
  };
  assert.deepEqual(run("O1's buyer is not Ann. The buyer of O1 is a member. Is Ann a member? Is Bob a member? Who is O1's buyer?")[0], ['No.', 'Yes.', 'Bob.']);
  assert.deepEqual(run("O1's status is not draft. O1's status is not paid. Is the status of O1 shipped?")[0], ['Yes.']);
  assert.match(run("O1's status is not draft. Is the status of O1 shipped?")[0][0], /^Cannot be told/);
  const refund = "Refund O1 if O1's total is more than 5 SGD. ";
  assert.deepEqual(run(`${refund}Refund O1 if O1's total is at most 5 SGD.`), [[], ['Refund O1.'], []]);
  // 正好是 5 的时候谁也没说
  assert.deepEqual(run(`${refund}Refund O1 if O1's total is less than 5 SGD.`)[1], []);
  // 超过 100 又不许退：不能说一定要退
  assert.deepEqual(run(`${refund}Refund O1 if O1's total is at most 5 SGD. Do not refund O1 if O1's total is more than 100 SGD.`)[1], []);
});

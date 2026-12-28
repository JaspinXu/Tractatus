/**
 * 7 不可说的，必须保持沉默。
 * 说不清的句子不许悄悄选一种读法：要么列出每一种，要么说清是哪个词的缘故。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, render, unsaid } from '../src/index.ts';
import { Fault } from '../src/lang/fault.ts';
import { IDIOMS } from '../src/lang/traps.ts';
import { FINE, READINGS, REFUSED, SAY } from './refused.ts';
import { WORDS } from './words.ts';

const one = (text: string, ui?: 'en' | 'zh') => {
  const p = compile(`${WORDS}\n${text}`, { ui });
  return { p, mine: p.items.at(-1)!, problem: p.problems[0] };
};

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

test('只有一种读得通的句子照常收下', () => {
  for (const [a, b] of FINE) {
    const x = one(a);
    const y = one(b);
    assert.equal(x.problem, undefined, `${a} → ${x.problem?.text}`);
    assert.equal(y.problem, undefined, `${b} → ${y.problem?.text}`);
    assert.equal(x.mine.id, y.mine.id, `${a}\n${x.mine.key}\n${y.mine.key}`);
  }
});

/** 意思是清楚的，只是不能这样断言。 */
const CLAIMS = new Set(['needs-name', 'names-settle', 'or-claim', 'bound-claim', 'bound-count', 'kind-claim']);
for (const [text, code, word] of REFUSED) {
  test(`拒绝 ${code}：${text}`, () => {
    for (const ui of ['en', 'zh'] as const) {
      const { p, problem, mine } = one(text, ui);
      assert.ok(problem, '应当拒绝');
      assert.equal(problem.code, code, problem.text);
      assert.ok(problem.text.length > 10);
      if (word) assert.equal(p.src.slice(problem.a, problem.b).toLowerCase().startsWith(word.slice(0, 1).toLowerCase()) && problem.text.includes(word), true, `${problem.text} @${p.src.slice(problem.a, problem.b)}`);
      if (!CLAIMS.has(code)) assert.equal(mine.id, undefined);
      assert.equal(mine.rules, undefined);
    }
  });
}

test('读法里有一种还不能当事实说：没说是哪一个', () => {
  const { problem } = one('Ann does not place an order.');
  assert.deepEqual(problem.readings!.map((r) => !!r.open), [false, true]);
  assert.deepEqual(one('If a customer does not place an order, then the customer is a member.').problem.readings!.map((r) => !!r.open), [false, false]);
});

test('只能看、不能照抄的读法，后面写明了是说明', () => {
  for (const text of ['Do not refund at least 2 orders.', '不要为至少 2 个订单退款。']) {
    const { problem, mine } = one(text);
    const zh = mine.lang === 'zh';
    assert.deepEqual(problem.readings!.map((r) => !!r.open), [true, true]);
    assert.match(problem.readings![1].open!, zh ? /只是说明意思，不能照抄/ : /only explains the meaning/);
  }
});

test('吩咐里没说是哪几个：照要求的样子说给人看，不露逻辑记号', () => {
  const said = (text: string, lang: 'en' | 'zh') => one(text).problem.readings!.map((r) => r[lang]);
  assert.deepEqual(said('Do not refund at least 2 orders.', 'en'), ['Refund at most 1 order.', 'There must be at least 2 orders that you do not refund.']);
  for (const lang of ['en', 'zh'] as const) for (const text of ['Do not refund at least 2 orders.', 'You must not refund exactly 1 order.']) for (const x of said(text, lang)) assert.doesNotMatch(x, /[∀∃¬□]/);
});

test('定义说的是哪种东西，不是哪一个', () => {
  // 以前会另立一个词叫 refer Ann，“Bob refers Ann” 就有了两种读法
  for (const text of ['A customer can refer Ann.', 'A customer can be a rush O1.', '顾客可以推荐小安。', '顾客可以是加急O1。']) assert.equal(one(text).problem.code, 'value-in-definition', text);
  // 家是一处地址的名字，搬家是一个词
  assert.equal(compile(`${WORDS}\n顾客可以搬家。`).problems.length, 0);
});

test('读法说得成话，不露记号', () => {
  for (const text of [
    'Every customer places an order, unless a customer is a member and no order is late.',
    'If a customer places every order, then every customer is a member or a gold customer.',
    'If the total of every order that a member or a gold customer places is more than 100 SGD, then Ann is Ann or Bob.',
    'Which orders A are such that a customer places A or Bob places A?',
    'No customer does not refer Ann or Bob.',
    'No customer refers Ann and does not refer Ann or Bob.',
    '每个顾客没有提交某订单，除非顾客提交的至少 2 个订单延误。',
    '如果某个是会员或黄金顾客的顾客的担保人提交 O1，则该顾客是小安或 Bob。',
  ]) for (const r of one(text).problem.readings!) for (const lang of ['en', 'zh'] as const) assert.doesNotMatch(r[lang], /[∀∃¬□⊥]/, text);
});

test('一个结论里的“是小安，或……”，不会漏进另一个结论', () => {
  // 以前 O2 延误平白多了个前提：该顾客不是小安
  const logic = one('If a customer places O1, then the customer must be Ann or be a member and O2 is late.').p.items.at(-1)!.logic!;
  assert.match(logic, /∀c:customer {2}place\(c, O1\) → late\(O2\)$/);
});

test('万一有哪句换不了语言：译文里留着原文，另说明一行，不抛错', () => {
  // 眼下没有已知的这种句子，造一个：让编译器假装说不出来
  const p = compile(`${WORDS}\nO1 is late.`);
  p.say = () => { throw new Fault('internal', { lang: 'zh', tried: [] }); };
  assert.match(render(p, 'zh'), /\nO1 is late\.\n$/);
  assert.match(unsaid(p, 'zh', 'en').join(), /^\d+\. I could not say this again in Chinese/);
});

test('动词里不能混进必须、不得', () => {
  for (const text of ['顾客可以必须推荐某顾客。', '顾客可以不得提交某订单。']) assert.equal(one(text).problem.code, 'bad-word', text);
  assert.equal(compile(`${WORDS}\n顾客可以「不得不」归还某订单。`).problems.length, 0);
});

test('不得、必须、都后面的“是”，不是给它起名字', () => {
  // 以前“小安不得是黄金顾客”会给“小安不得”起名字
  for (const text of ['小安不得是黄金顾客。', '小安必须是黄金顾客。']) assert.equal(one(text).p.items.at(-1)!.ast!.t, 'rule', text);
  assert.equal(one('小安都是黄金顾客。').problem.code, 'one-all');
  // 成都是一座城市的名字
  assert.equal(one('成都是地址。').p.items.at(-1)!.ast!.t, 'def');
});

test('不光列出读法，还说清分歧在哪里', () => {
  const said = (text: string, ui: 'en' | 'zh') => one(text, ui).problem.text;
  assert.match(said('Every order is not refundable.', 'en'), /2 readings: none of them, or not all of them\?/);
  assert.match(said('Every order is not refundable.', 'zh'), /2 种读法：一个都不，还是不都？/);
  assert.match(said('每个顾客都提交某订单。', 'zh'), /同一个，还是各有各的？/);
  assert.match(said('Every customer places an order.', 'en'), /the same one for all, or one each\?/);
  assert.match(said('Ann does not place an order.', 'en'), /one particular thing, or any at all\?/);
  assert.match(said('If an order is damaged or is late and is refundable, then refund the order.', 'en'), /which goes first, “and” or “or”\?/);
  assert.match(said('An order is refundable.', 'en'), /every one, or one of them/);
  assert.match(said('每个顾客都必须提交 1 个订单。', 'zh'), /正好这么多，还是至少这么多？/);
  // 分歧不止一类，或者说不出是哪一类，就只报有几种
  assert.match(said('If a customer refers customer B who places O1 and is a member, then B refers Ann.', 'en'), /^This sentence has 2 readings\. Say/);
});

test('拒绝时说得出该怎么写', () => {
  const said = (text: string) => ['en', 'zh'].map((ui) => one(text, ui as 'en').problem.text).join(' ');
  assert.match(said('每个超过 100 新元的订单都延误。'), /its total\?.*说的是它的总额吗？写出来：“总额超过……的订单”/);
  assert.match(said("If a customer's order is damaged, then the customer is a member."), /“order that the customer places”/);
  assert.match(said('如果某顾客的订单是损坏的，则该顾客是会员。'), /“该顾客提交的订单”/);
  assert.match(said('If a customer placed O1, then the customer is a member.'), /when it happened.*“a customer places an order”.*用现在时/);
  assert.match(said('小安提交了 O1。'), /不说是什么时候的事/);
});

for (const [text, code, hint] of SAY) {
  test(`说得出该怎么写：${text}`, () => {
    const { p, problem } = one(text);
    assert.ok(problem, '应当拒绝');
    assert.equal(problem.code, code, problem.text);
    assert.ok(problem.text.includes(hint), problem.text);
    // 两种语言都说得出
    for (const lang of ['en', 'zh'] as const) assert.ok(p.tell(problem, lang).length > 10);
  });
}
test('提示里举的例子，自己也读得懂', () => {
  for (const x of [...IDIOMS.en, ...IDIOMS.zh]) {
    assert.ok(x.re.flags.includes('d'), x.re.source);
    assert.doesNotMatch(x.say.en + x.say.zh, /undefined/);
  }
  for (const text of ['Do not refund an order unless a customer places the order.', '不要为某订单退款，除非某顾客提交该订单。', 'After you refund O1 and refund O2, O1 is late.', '在你为 O1 退款且为 O2 退款之后，O1 延误。', '为每个总额等于小安提交的订单的最大总额的订单退款。', 'Refund every order whose total is the largest total of the orders that Ann places.', '在你为某订单退款之后，如果该订单延误，则 O1 延误。', 'If the number of orders that are late is at least 50% of the number of orders that Ann places, then refund O1.', '如果 O2 延误，则为 O1 退款，除非 O1 是损坏的。', '如果某顾客提交某订单，则该订单延误。']) {
    const { problem } = one(text);
    assert.equal(problem, undefined, `${text} → ${problem?.text}`);
  }
});

test('提示接下来能写什么时，不拿自己拼不准的词去提示', () => {
  for (const s of ['Every order is late and', 'Every customer', 'O1 is', 'If an order is']) assert.doesNotMatch(one(`${s}.`).problem.text, /refered|offerred|placed|sent/);
});

test('好几处都说不清：只列几种，请作者一处一处写清楚', () => {
  const { problem } = one("If Ann does not place an order and Marina does not send O1 to an address and a shop does not offer O2 to a customer and O1 is not damaged or refundable, then O1 is late.");
  assert.equal(problem.code, 'many-senses');
  assert.equal(problem.readings!.length, 4);
  assert.match(problem.text, /\d\d readings or more/);
  assert.match(problem.text, /one part at a time/);
});

test('读到句尾才接不下去，不怪最后一个字', () => {
  for (const s of ['O1 是损坏的的订单。', '小安提交 O1 的订单。', '小安提交小安提交的订单。']) {
    const { problem } = one(s, 'zh');
    assert.notEqual(problem.code, 'undefined', problem.text);
  }
});

test('4.461 本来就是的：说它是，等于没说；说它不是，不可能成立', () => {
  for (const [text, zh, en] of [
    ['O1 是订单。', /等于没说/, /says nothing/],
    ['任何黄金顾客都不是顾客。', /不可能成立/, /can never be true/],
    ['小安是订单。', /不可能成立/, /can never be true/],
    ['小安不是订单。', /等于没说/, /says nothing/],
  ] as const) {
    assert.match(one(text, 'zh').problem.text, zh, text);
    assert.match(one(text, 'en').problem.text, en, text);
  }
});

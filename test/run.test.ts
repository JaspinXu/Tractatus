/** 说清楚一件事，就等于做成了一件事：查该查的，问该问的，做该做的，做到没有新的事为止。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, judge, render, run, type Tools } from '../src/index.ts';

const DESK = `
# Words = 词语
A customer is a kind of thing. = 顾客是一种事物。
A message is a kind of thing. = 消息是一种事物。
SGD is a unit. = 新元是一种单位。
A message has a sender, which is a customer. = 消息有发件人，是顾客。
A message has a body, which is a text. = 消息有正文，是文本。
A customer has a balance in SGD. = 顾客有余额，以新元计。
A message can be urgent. = 消息可以是紧急的。
> The sender cannot wait until tomorrow.
You can look up the balance of a customer. = 你可以查询顾客的余额。
You can judge whether a message is urgent. = 你可以判断消息是否紧急。
You can answer a message. = 你可以回复消息。
You can call a customer. = 你可以致电顾客。
You can log a message. = 你可以登记消息。

# Rules = 规则
If a message is urgent and the message's sender's balance is at least 100 SGD, then call the message's sender.
Answer every message.
After you answer a message, log the message.

# Cases = 情形
Ann and Bob are customers.
M1, M2 and M3 are messages.
M1's sender is Ann. M2's sender is Bob. M3's sender is Bob.
M1's body is "My card was stolen!". M2's body is "Nice app.". M3's body is "I am locked out.".
`;

test('没有接工具时，先说清楚还需要知道什么', () => {
  const r = judge(compile(DESK));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.needs.map((n) => n.text), ['Is M1 urgent?', 'Is M2 urgent?', 'Is M3 urgent?']);
  assert.deepEqual(r.missing, [], '要去查的不算缺');
});

test('只问用得着的：不紧急的消息，不去查余额', async () => {
  const log: string[] = [];
  const tools: Tools = {
    'judge whether a message is urgent': ({ message }, { read }) => {
      log.push(`judge ${message}`);
      return !/Nice/.test(String(read('body')));
    },
    'look up the balance of a customer': ({ customer }) => {
      log.push(`look ${customer}`);
      return customer === 'Ann' ? '250 SGD' : 20;
    },
    'answer a message': ({ message }) => void log.push(`answer ${message}`),
    'call a customer': ({ customer }) => void log.push(`call ${customer}`),
    'log a message': ({ message }) => void log.push(`log ${message}`),
  };
  const r = await run(compile(DESK), tools);
  assert.deepEqual(log, [
    'judge M1', 'judge M2', 'judge M3', 'look Ann', 'look Bob',
    'call Ann', 'answer M1', 'answer M2', 'answer M3', 'log M1', 'log M2', 'log M3',
  ]);
  assert.equal(r.done.length, 7);
  assert.deepEqual(r.report.todo, []);
  assert.equal(r.stopped, undefined);
});

test('中文写的工具名也认得', async () => {
  const log: string[] = [];
  const r = await run(compile(DESK), {
    '判断消息是否紧急': () => false,
    '查询顾客的余额': () => 0,
    '回复消息': (_, { list }) => void log.push(list[0]),
    '致电顾客': () => assert.fail('没有紧急的消息'),
    '登记消息': () => {},
  });
  assert.deepEqual(log, ['M1', 'M2', 'M3']);
  assert.equal(r.done.length, 6);
});

test('文字自相矛盾时，什么也不做', async () => {
  const r = await run(compile(`${DESK}\nDo not answer M2.`), { 'judge whether a message is urgent': () => false, 'answer a message': () => assert.fail('不该动手') });
  assert.equal(r.done.length, 0);
  assert.equal(r.stopped, 'unsound');
});

const SHIP = `An order is a kind of thing. An order can be late.
You can refund an order. You can ship an order.
If an order is late, then refund the order.
After you refund an order, do not ship the order.
O1 is an order. O1 is late.`;

test('规则之间还有没了结的矛盾，也不动手：哪怕眼下还没撞上', async () => {
  const p = compile(`${SHIP}\nIf an order is late, then ship the order.`);
  assert.deepEqual(judge(p).clashes, [], '还没退款，所以眼下没有矛盾');
  const r = await run(p, { 'refund an order': () => assert.fail('不该动手'), 'ship an order': () => assert.fail('不该动手') });
  assert.equal(r.stopped, 'unsound');
  assert.match(r.conflicts![0].text, /Ship the order, and do not ship the order\./);
});

test('做完一件事，世界就变了：后面的事重新看过再做', async () => {
  // 推理链太长，规则之间的矛盾事先查不出来；动手时也不能一口气做下去。退了就不许寄，寄了就不许退，先做哪件都不行
  const chain = (x: string) => `${Array.from({ length: 9 }, (_, i) => `An order can be ${x}${i}.`).join(' ')}\n${Array.from({ length: 8 }, (_, i) => `Every order that is ${x}${i} is ${x}${i + 1}.`).join('\n')}`;
  const p = compile(`An order is a kind of thing. You can refund an order. You can ship an order. O1 is an order.
${chain('p')}\n${chain('q')}
Refund O1. Ship O1.
After you refund an order, the order is p0. If an order is p8, then do not ship the order.
After you ship an order, the order is q0. If an order is q8, then do not refund the order.`);
  assert.deepEqual(p.problems.map((x) => x.text), []);
  const log: string[] = [];
  const r = await run(p, { 'refund an order': () => void log.push('refund'), 'ship an order': () => void log.push('ship') });
  assert.deepEqual(log, ['refund']);
  assert.equal(r.stopped, 'unsound');
  assert.match(r.report.clashes[0].text, /do not ship/);
});

test('先后有讲究时，先做不碍着别的那几件；做过了再说不要，不算撞上', async () => {
  const p = compile(`An order is a kind of thing. A customer is a kind of thing. You can refund an order. You can thank a customer.
O1 is an order. Ann is a customer.
Refund O1. Thank Ann. After you refund O1, do not thank Ann.`);
  assert.deepEqual(p.problems, []);
  assert.deepEqual(judge(p).todo.map((t) => t.text), ['Thank Ann.', 'Refund O1.']);
  const log: string[] = [];
  const r = await run(p, { 'refund an order': () => void log.push('refund'), 'thank a customer': () => void log.push('thank') });
  assert.deepEqual([log, r.stopped, r.report.sound], [['thank', 'refund'], undefined, true]);
});

test('缺一样工具，就停在那里，说清楚缺什么', async () => {
  const r = await run(compile(DESK), { 'judge whether a message is urgent': () => false });
  assert.equal(r.stopped, 'no-tool');
  assert.equal(r.wants, 'Answer M1.');
});

test('整篇译成另一种语言，再读回来，每一句的意思都不变', () => {
  const p = compile(DESK);
  const zh = render(p, 'zh');
  assert.match(zh, /# 词语 = Words/);
  assert.match(zh, /如果某消息是紧急的/);
  const q = compile(zh);
  assert.deepEqual(q.problems.map((x) => x.text), []);
  assert.deepEqual(q.items.map((x) => x.id), p.items.map((x) => x.id));
  assert.equal(render(q, 'en').trim(), render(p, 'en').trim(), '再译回来，一字不差');
});

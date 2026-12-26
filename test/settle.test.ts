/** 撞上了，谁让谁由作者定；定了之后，“除非……”由程序补，补完矛盾必须真的消失。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, conflicts } from '../src/index.ts';
import { settle } from '../src/logic/settle.ts';

const draft = readFileSync('examples/refund-draft.tract', 'utf8');

test('两种了结，各改一句', () => {
  const p = compile(draft);
  const [c] = conflicts(p);
  const ways = settle(p, c);
  assert.deepEqual(ways.map((w) => [p.items[w.wins].no, p.items[w.item].no, w.text.en]), [
    ['2.4', '2.1', "If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale."],
    ['2.1', '2.4', "No order that is a final sale is refundable, unless the order's age is at most 30 days."],
  ]);
  assert.equal(ways[0].text.zh, '如果某订单的账龄不超过 30 天，则该订单是可退款的，除非该订单是清仓品。');
});

test('每一处都有两种了结', () => {
  const p = compile(draft);
  assert.deepEqual(conflicts(p).map((c) => settle(p, c).map((w) => p.items[w.wins].no).join('|')), ['2.4|2.1', '2.4|2.2', '2.4|2.3']);
});

test('照着了结，一处一处改，直到没有矛盾', () => {
  for (const file of ['examples/refund-draft.tract', 'examples/loan-draft.tract']) {
    let text = readFileSync(file, 'utf8');
    for (let i = 0; i < 10; i++) {
      const p = compile(text);
      const cs = conflicts(p);
      if (!cs.length) break;
      const [way] = settle(p, cs[0]);
      assert.ok(way, `${cs[0].scene} 没有给出了结的办法`);
      const x = p.items[way.item];
      text = text.slice(0, x.a) + way.text[x.lang] + text.slice(x.link?.b ?? x.b);
      assert.ok(conflicts(compile(text)).length < cs.length);
    }
    assert.deepEqual(conflicts(compile(text)), [], file);
  }
});

test('已经有“除非”的，接着加', () => {
  const p = compile(`An order is a kind of thing. An order can be late. An order can be damaged. An order can be free. An order has a total, which is a number.
Every order that is late is free, unless the order is damaged.
No order whose total is less than 5 is free.`);
  const [way] = settle(p, conflicts(p)[0]);
  assert.equal(way.text.en, "Every order that is late is free, unless the order is damaged or the order's total is less than 5.");
});

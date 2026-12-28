/** 撞上了，谁让谁由作者定；定了之后，“除非……”由程序补，补完矛盾必须真的消失。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, conflicts, judge } from '../src/index.ts';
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

test('改完以后，赢的那条得真的说了算', () => {
  // 第二条要先有罚金才定得出罚金：根本不收，就不会有“改了反而算不出来”的办法
  const cap = compile(`A loan is a kind of thing. SGD is a unit. A loan has a value in SGD. A loan has a fine in SGD. A loan has an age in days.
For every loan, the loan's fine is 1 SGD per day × the loan's age.
If a loan's fine is more than the loan's value, then the loan's fine is the loan's value.`);
  assert.deepEqual(cap.problems.map((x) => x.code), ['needs-itself']);
});

test('让步的条件里引出了别的东西，用“某……该……”说', () => {
  const p = compile(`理赔是一种事物。保单是一种事物。元是一种单位。理赔可以针对保单。理赔可以是欺诈的。理赔有损失额，以元计。保单有免赔额，以元计。理赔有赔付额，以元计。
如果某理赔针对某保单，且该理赔的损失额超过该保单的免赔额，则该理赔的赔付额是 100 元。
如果某理赔是欺诈的，则该理赔的赔付额是 0 元。`);
  assert.deepEqual(conflicts(p).flatMap((c) => settle(p, c)).map((w) => w.text.zh), [
    '如果某理赔针对某保单，且该理赔的损失额超过该保单的免赔额，则该理赔的赔付额是 100 元，除非该理赔是欺诈的。',
    '如果某理赔是欺诈的，则该理赔的赔付额是 0 元，除非该理赔针对某保单且该理赔的损失额超过该保单的免赔额。',
  ]);
});

test('两条要求谁让谁', () => {
  const p = compile(`A deploy is a kind of thing. An engineer is a kind of thing. An engineer can approve a deploy. A deploy can be frozen. A deploy can be risky.
Every deploy that is risky must be approved by at least 1 engineer.
No engineer may approve a deploy that is frozen.`);
  assert.deepEqual(settle(p, conflicts(p)[0]).map((w) => w.text.en), [
    'If a deploy is risky and the deploy is not frozen, then at least 1 engineer must approve the deploy.',
    'For every deploy and every engineer, if the deploy is frozen and the deploy is not risky, then the engineer must not approve the deploy.',
  ]);
});

test('赢的那条只管会员，让步的也只让会员', () => {
  const p = compile(`A patron is a kind of thing. A member is a kind of patron. A show is a kind of thing. A patron can be a regular. A patron can attend a show. A patron has a discount in percent.
If a member attends a show, then the member's discount is 10%.
If a patron is a regular, then the patron's discount is 15%.`);
  assert.deepEqual(settle(p, conflicts(p)[0]).map((w) => w.text.en), [
    "If a member attends a show, then the member's discount is 10%, unless the member is a regular.",
    "If a patron is a regular, then the patron's discount is 15%, unless the patron is a member and the patron attends a show.",
  ]);
});

test('让了步就再也管不着什么的，不算一种了结', () => {
  // 住隔离房间的都是住了房间的：“住隔离房间的不得遛，除非住了房间”等于整条作废
  const p = compile(`宠物是一种事物。房间是一种事物。护理员是一种事物。宠物可以住某房间。护理员可以遛某宠物。房间可以是隔离的。
如果某宠物住某个隔离的房间，则任何护理员都不得遛该宠物。
如果某宠物住某房间，则至少 1 个护理员必须遛该宠物。`);
  assert.deepEqual(settle(p, conflicts(p)[0]).map((w) => w.text.zh), ['如果某宠物住某房间，则至少 1 个护理员必须遛该宠物，除非该宠物住至少 1 个隔离的房间。']);
});

test('文字里给了事实，两种了结照样都给', () => {
  const p = compile(`学生是一种事物。课程是一种事物。元是一种单位。学生可以是在读的。学生可以是欠费的。学生可以选某课程。学生有欠款，以元计。
小林是学生。小林是在读的。小林的欠款是 60000 元。
所有在读的学生都必须选至少 1 个课程。
如果某学生的欠款超过 5 万元，则该学生是欠费的。
任何欠费的学生都不得选任何课程。`);
  assert.deepEqual(settle(p, conflicts(p)[0]).map((w) => w.text.zh), [
    '每个在读的学生都必须选至少 1 个课程，除非该学生是欠费的。',
    '任何欠费的学生都不得选任何课程，除非该学生是在读的。',
  ]);
});

test('撞在“某人的某样东西”上，让步的只是那同一样，不是随便谁有了那种情形就都让', () => {
  const inn = `A guest is a kind of thing. A room is a kind of thing. A guest has a room, which is a room. A guest can be late. A guest can be blocked. A room can be closed.
If a guest is late, then the room of the guest must be closed.
`;
  const p = compile(`${inn}If a guest is blocked, then the room of the guest must not be closed.`);
  const [way] = settle(p, conflicts(p)[0]);
  assert.match(way.text.en, /A's room is the guest's room and A is blocked/);
  // 被拦下的是另一间房的客人：这一间照样得关
  const after = judge(compile(`${inn.split('\n')[0]}\n${way.text.en}
R1 and R2 are rooms. Ann and Bo are guests. Ann's room is R1. Bo's room is R2. Ann is late. Bo is blocked.`));
  assert.deepEqual(after.broken.length, 1);
});

/** 命令行：人看的输出、机器看的 JSON、退出码。 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const cli = (args: string[], input?: string) => {
  const r = spawnSync(process.execPath, ['src/cli/main.ts', ...args], { encoding: 'utf8', input, env: { ...process.env, NO_COLOR: '1' } });
  return { out: r.stdout, err: r.stderr, code: r.status };
};

test('check：有矛盾就列出情形，退出码 1', () => {
  const r = cli(['check', 'examples/refund-draft.tract']);
  assert.equal(r.code, 1, r.err);
  assert.match(r.out, /2\.1 and 2\.4 clash/);
  assert.match(r.out, /When +An order is a final sale/);
  // 谁让谁由作者定；定了之后怎么改，直接给出来
  assert.match(r.out, /2\.4 wins +2\.1 +If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale\./);
  assert.match(cli(['check', '--lang', 'zh', 'examples/refund-draft.tract']).out, /以 2\.4 为准 +2\.1 /);
});

test('check：作者写了两种语言的句子，按读者的语言显示', () => {
  const zh = cli(['check', '--lang', 'zh', 'examples/spear-draft.tract']).out;
  assert.match(zh, /2\.1 +每个本店的矛都刺穿每个盾。/);
  assert.match(zh, /以 2\.2 为准 +2\.1 +每个本店的矛都刺穿每个盾，除非该盾是本店的。/);
  const en = cli(['check', '--lang', 'en', 'examples/spear-draft.tract']).out;
  assert.match(en, /2\.1 +Every spear that is ours pierces every shield\./);
  assert.match(en, /2\.2 wins +2\.1 +Every spear that is ours pierces every shield, unless the shield is ours\./);
  // 只写了一种的，照原样；问句也一样
  const words = 'An order is a kind of thing. = 订单是一种事物。\nAn order can be late. = 订单可以延误。\nO1 is an order.\n';
  const r = cli(['check', '-', '--lang', 'zh'], `${words}Is O1 late? = O1 延误吗？\nDoes O1 exist?\nWhich orders are late?`).out;
  assert.match(r, /O1 延误吗？ {2}不是。/);
  assert.match(r, /Which orders are late\?/);
});

test('check：没有问题，退出码 0', () => {
  const r = cli(['check', 'examples/refund.tract']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /Is O1 refundable\?\s+Yes\./);
});

test('check --json：给程序看', () => {
  const r = cli(['check', '--json', 'examples/refund-draft.tract']);
  const j = JSON.parse(r.out);
  assert.equal(j.ok, false);
  assert.equal(j.conflicts.length, 3);
  assert.deepEqual(j.conflicts[0].sentences.map((s: { no: string }) => s.no), ['2.1', '2.4']);
  assert.deepEqual(j.conflicts[0].settle[0], { wins: '2.4', change: '2.1', to: "If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale." });
});

test('从标准输入读；几种读法都列出来', () => {
  const r = cli(['check', '-'], 'An order is a kind of thing. An order can be late.\nEvery order is not late.');
  assert.equal(r.code, 1);
  assert.match(r.out, /2 readings/);
  assert.match(r.out, /No order is late\./);
  assert.match(r.out, /-:2/);
});

test('空的文字、只有注的文字：没有问题，也不出错', () => {
  for (const text of ['', '\n\n', '> 只有一条注\n', '# 标题\n']) {
    const r = cli(['check', '-'], text);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /0 sentences/);
  }
});

test('ask、say、words', () => {
  assert.equal(cli(['ask', 'examples/refund.tract', 'Which orders are refundable?']).out.trim(), 'O1 and O3.');
  assert.equal(cli(['ask', 'examples/refund.tract', '小安是会员吗？']).out.trim(), '是。');
  assert.match(cli(['say', 'examples/refund.tract', '--in', 'zh']).out, /每个损坏的订单都是可退款的。/);
  assert.match(cli(['say', 'examples/refund.tract', '--in', 'logic']).out, /∀o:order {2}damaged\(o\) → refundable\(o\)/);
  const w = cli(['words', 'examples/refund.tract']).out;
  assert.match(w, /refundable +rules 2\.1, 2\.2, 2\.3/);
});

test('run：接上工具照着做', () => {
  const r = cli(['run', 'examples/refund.tract', '--tools', 'examples/refund-tools.mjs']);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /\[payments\] refund O1/);
  assert.match(r.out, /\[payments\] refund O3/);
  assert.doesNotMatch(r.out, /refund O2/);
});

test('run --dry：只说要做什么', () => {
  const r = cli(['run', 'examples/refund.tract', '--dry']);
  assert.match(r.out, /Refund O1\.\s+\(2\.5\)/);
});

test('run：矛盾没了结就不动手，试运行也一样', () => {
  const r = cli(['run', 'examples/refund-draft.tract', 'examples/refund.tract', '--tools', 'examples/refund-tools.mjs']);
  assert.equal(r.code, 1);
  assert.match(cli(['run', 'examples/refund-draft.tract', '--tools', 'examples/refund-tools.mjs']).out, /2\.1 and 2\.4 clash[\s\S]*Nothing was done/);
  const dry = cli(['run', 'examples/refund-draft.tract', '--dry']);
  assert.equal(dry.code, 1);
  assert.match(dry.out, /2\.1 and 2\.4 clash/);
  const json = JSON.parse(cli(['run', 'examples/refund-draft.tract', '--json']).out);
  assert.equal(json.stopped, 'unsound');
  assert.equal(json.report.conflicts.length, 3);
});

test('有矛盾时，不把明令禁止的事列成要做的', () => {
  const text = `A loan is a kind of thing. A loan can be flagged. A loan can be a mortgage. You can freeze a loan.
If a loan is flagged, then freeze the loan. Do not freeze any loan that is a mortgage.
A1 and A2 are loans. A1 is flagged. A2 is flagged. A2 is a mortgage.`;
  const said = cli(['run', '-', '--dry'], text).out;
  assert.match(said, /Nothing is done until this is settled\. After that:\n  → Freeze A1\./);
  assert.doesNotMatch(said, /→ Freeze A2/);
  const json = JSON.parse(cli(['check', '-', '--json'], text).out);
  assert.deepEqual([json.todo, json.held], [[], [{ do: 'Freeze A1.', because: '5' }]]);
});

test('几个文件连起来读，行号还是各自的', () => {
  const r = cli(['check', 'examples/refund.tract', '-'], '\nIs O9 late?');
  assert.equal(r.code, 1);
  assert.match(r.out, /-:2/);
});

test('用错了，说清楚怎么用', () => {
  assert.equal(cli(['nonsense']).code, 2);
  assert.match(cli(['--help']).out, /tractatus check/);
  assert.equal(cli(['check', 'nowhere.tract']).code, 2);
});

test('缺了数：没做的那一件也说一声；合起来不许有的情形只问一句，退出码还是 0', () => {
  const text = `An order is a kind of thing. SGD is a unit. An order has a total in SGD. You can refund an order.
O1 and O2 are orders. O1's total is 5 SGD.
Refund every order whose total is less than 10 SGD.`;
  const dry = cli(['run', '-', '--dry'], text);
  assert.deepEqual([dry.code, dry.out.trim().split('\n')], [0, ['→ Refund O1.  (7)', "? Whether to refund O2 cannot be told: O2's total is not given.  (7)"]]);
  const json = JSON.parse(cli(['check', '-', '--json'], text).out);
  assert.deepEqual(json.unsure.map((x: { message: string }) => x.message), ["Whether to refund O2 cannot be told: O2's total is not given."]);

  const asks = cli(['check', '-'], `顾客是一种事物。订单是一种事物。顾客可以提交订单。顾客可以是未成年人。顾客有年龄，以天计。
每个年龄低于 6000 天的顾客都是未成年人。
如果某顾客提交某订单，则该顾客不得是未成年人。`);
  assert.equal(asks.code, 0, asks.out);
  assert.match(asks.out, /合起来，就是不许有这种情形/);
});

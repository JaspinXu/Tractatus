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

test('say：换不了语言的那一句留着原文，说明一行，退出码 1，不抛调用栈', () => {
  // docs/design.md 第 7 节列着的一种
  const text = 'A customer is a kind of thing. = 顾客是一种事物。\nAn order is a kind of thing. = 订单是一种事物。\nA customer can place an order. = 顾客可以提交订单。\nYou can refund an order. = 你可以为订单退款。\n你为哪些顾客提交的订单甲退款？';
  const r = cli(['say', '-', '--in', 'en'], text);
  assert.equal(r.code, 1);
  assert.match(r.out, /你为哪些顾客提交的订单甲退款？/);
  assert.match(r.err, /^5\. I could not say this again in English/);
  assert.doesNotMatch(r.err, /at .*\.ts:/);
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

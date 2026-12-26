/**
 * 3.25 一句话有且只有一种分析；3.343 定义是把一种语言译成另一种语言的规则。
 * 每一对句子：各自只有一个意思；意思相同；换一种语言呈现之后仍然相同。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import { PAIRS } from './pairs.ts';
import { WORDS } from './words.ts';

const last = (text: string) => {
  const p = compile(WORDS + '\n' + text);
  const mine = p.items.at(-1)!;
  assert.deepEqual(p.problems.map((x) => `${x.code}: ${x.text}`), [], text);
  assert.ok(mine.id, `没有得到意思：${text}`);
  return { p, mine };
};

for (const [en, zh] of PAIRS) {
  test(`${en.split('\n')[0]} = ${zh.split('\n')[0]}`, () => {
    const a = last(en);
    const b = last(zh);
    assert.equal(a.mine.id, b.mine.id, `两种语言的意思不同\n${a.mine.logic}\n${b.mine.logic}`);
    const toZh = a.p.say(a.mine, 'zh');
    const toEn = b.p.say(b.mine, 'en');
    assert.equal(last(toZh).mine.id, a.mine.id, `译成中文后变了：${toZh}`);
    assert.equal(last(toEn).mine.id, a.mine.id, `译成英文后变了：${toEn}`);
  });
}

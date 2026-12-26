/**
 * “=”把两种语言的词连起来（3.343）。没有写对照的词也能换语言：照原样夹在里面，意思一样准确。
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import type { Lang } from '../src/lang/types.ts';

const clean = (text: string) => {
  const p = compile(text);
  assert.deepEqual(p.problems.map((x) => `${p.items[x.item]?.text} → ${x.text}`), [], text);
  return p;
};

test('名字在两种语言里写法相同，也能连上', () => {
  clean(`An order is a kind of thing. = 订单是一种事物。
A customer is a kind of thing. = 顾客是一种事物。
O3 is an order. = O3 是订单。
Bob is a customer. = Bob 是顾客。
O4 是订单。 = O4 is an order.
Ann is a customer. = 小安是顾客。
O5, O6 are orders. = O5、O6 是订单。`);
});

/** 只留一种语言：去掉“=”那一半，全部用一种语言说。 */
const alone = (text: string, lang: Lang): string => {
  const p = clean(text);
  return p.items.map((x) => p.say(x, lang)).join('\n');
};

for (const f of readdirSync('examples').filter((x) => x.endsWith('.tract') && !x.includes('draft'))) {
  for (const lang of ['en', 'zh'] as const) {
    test(`${f} 只用${lang === 'en' ? '英文' : '中文'}写，没有一个对照：换过去再换回来，意思不变`, () => {
      const other = lang === 'en' ? 'zh' : 'en';
      const first = compile(alone(readFileSync(`examples/${f}`, 'utf8'), lang));
      assert.deepEqual(first.problems.map((x) => x.text), []);
      const there = clean(first.items.map((x) => first.say(x, other)).join('\n'));
      const back = clean(there.items.map((x) => there.say(x, lang)).join('\n'));
      assert.deepEqual(there.items.map((x) => x.id), first.items.map((x) => x.id));
      assert.deepEqual(back.items.map((x) => x.id), first.items.map((x) => x.id));
    });
  }
}

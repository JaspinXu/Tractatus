/** 文档里的每个例子都要是真的：```tractatus 逐块连成一篇必须读得懂；标着 refused 的逐句必须被拒绝。 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, judge } from '../src/index.ts';

const DOCS = ['docs/language.md', 'README.md', 'README.en.md', 'skills/tractatus/SKILL.md', 'docs/guide.md'].filter((f) => existsSync(f));

for (const file of DOCS) {
  const blocks = [...readFileSync(file, 'utf8').matchAll(/^```tractatus([^\n]*)\n([\s\S]*?)^```$/gm)].map((m) => ({ tag: m[1].trim(), text: m[2] }));
  if (!blocks.length) continue;
  test(`${file}：${blocks.length} 段例子`, () => {
    let text = '';
    for (const { tag, text: body } of blocks) {
      // new：另起一篇，不接着前面的词典
      if (tag.split(' ').includes('new')) text = '';
      if (tag.split(' ').includes('refused')) {
        for (const line of body.split(/\n(?!\s|- |then|则)/).filter((x) => x.trim())) {
          const p = compile(`${text}\n${line}`);
          assert.ok(p.problems.length > 0, `应当被拒绝：${line}`);
        }
        continue;
      }
      text += `\n${body}`;
      const p = compile(text);
      assert.deepEqual(p.problems.map((x) => `${p.items[x.item]?.text}\n→ ${x.text}`), [], body);
      if (!tag.split(' ').includes('fails')) assert.deepEqual(judge(p).failed.map((x) => x.text), [], body);
    }
  });
}

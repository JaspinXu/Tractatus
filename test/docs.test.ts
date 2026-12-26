/** 文档里的每个例子都要是真的：```tractatus 逐块连成一篇必须读得懂；标着 refused 的逐句必须被拒绝；```console 里的命令和输出必须对得上。 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, judge } from '../src/index.ts';

const DOCS = ['docs/language.md', 'README.md', 'README.en.md', 'skills/tractatus/SKILL.md'].filter((f) => existsSync(f));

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

/** ```console 里的命令真的跑一遍，写出来的每一行都要对得上；单独一行 … 表示略去了几行。 */
for (const file of DOCS) {
  const blocks = [...readFileSync(file, 'utf8').matchAll(/^```console\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  if (!blocks.length) continue;
  test(`${file}：${blocks.length} 段命令`, () => {
    for (const block of blocks) for (const part of block.split(/^\$ /m).filter((x) => x.trim())) {
      const [command, ...want] = part.trimEnd().split('\n');
      const [name, ...args] = [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
      assert.equal(name, 'tractatus', command);
      const r = spawnSync(process.execPath, ['src/cli/main.ts', ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
      const got = `${r.stdout}${r.stderr}`.trimEnd().split('\n').map((x) => x.trimEnd());
      let i = 0;
      for (const [k, line] of want.map((x) => x.trimEnd()).entries()) {
        if (line === '…') {
          const next = want[k + 1]?.trimEnd();
          i = next === undefined ? got.length : got.indexOf(next, i);
          assert.ok(i >= 0, `${command}\n输出里没有：${next}`);
        } else assert.equal(got[i++], line, `${command}\n${got.join('\n')}`);
      }
      assert.equal(i, got.length, `${command}\n后面还有：\n${got.slice(i).join('\n')}`);
    }
  });
}

/** 文档里的实验数字是从结果文件算出来的：改了结果或算法，忘了重新生成，这里就会红。 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fill, PAGES } from '../bench/report.ts';

for (const page of PAGES.filter((p) => existsSync(p))) {
  test(`${page} 里的数字没有过期`, () => {
    const text = readFileSync(page, 'utf8');
    assert.equal(fill(text), text, '运行 npm run evidence');
    assert.doesNotMatch(text, /<!-- [\w-]+ -->\s*<!-- \/ -->/, '有一处还没有数字');
  });
}

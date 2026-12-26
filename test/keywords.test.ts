/**
 * 文法自己用的词（都、必须、per……），要在读第一句话之前就全部登记好：
 * 诊断靠这张表分清“文法里的词”和“没定义的词”。单独一个文件，因为别的测试一读句子就看不出来了。
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile } from '../src/index.ts';
import { keywords } from '../src/lang/grammar.ts';
import { PAIRS } from './pairs.ts';
import { WORDS } from './words.ts';

test('读过多少句话，文法自己的词都不会再变多', () => {
  const before = new Set(keywords());
  for (const f of readdirSync('examples')) if (f.endsWith('.tract')) compile(readFileSync(`examples/${f}`, 'utf8'));
  compile(readFileSync('docs/language.md', 'utf8').replace(/```\w*/g, ''));
  for (const [a, b] of PAIRS) compile(`${WORDS}\n${a}\n${b}`);
  assert.deepEqual(keywords().filter((k) => !before.has(k)), []);
});

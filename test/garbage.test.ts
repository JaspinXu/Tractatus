/**
 * 乱写的文字可以读不懂，但不能让程序崩掉：网页版每按一个键都会走一遍这里的每一步。
 * 把真实的句子随机截断、打乱、拼接、插进怪字符，从编译到提示都走一遍。
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, conflicts, judge, render, settle, suggest } from '../src/index.ts';
import { PAIRS } from './pairs.ts';
import { WORDS } from './words.ts';

const N = Number(process.env.GARBAGE ?? 400);
let seed = Number(process.env.SEED ?? 1);
const rnd = (n: number) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return (seed >>> 8) % n;
};
const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)];

const LINES = [
  ...PAIRS.flat(),
  ...WORDS.split('\n'),
  ...readdirSync('examples').filter((f) => f.endsWith('.tract')).flatMap((f) => readFileSync(`examples/${f}`, 'utf8').split('\n')),
].filter(Boolean);
const PIECES = LINES.flatMap((l) => l.split(/(?<=\p{Script=Han})|\s+/u)).filter(Boolean);
const ODD = ['', ' ', '=', '。', '.', '?', '？', '#', '> ', '- ', '\n', '\n\n', '“', '”', '"', "'", "'s", '(', ')', '（', '）', '%', '5%', '0', '-1', '1/0', '99999999999999999999999', '2026-02-30', '2026-13-01', '🙂', '\u200b', '\t', '\\', '`', '<b>', '__proto__', 'constructor', 'toString', '甲', 'A', 'the', 'any', '任何', '不', '没有', 'not', 'or', '或', '和', '、', '「', '」', '：'];

function mangle(s: string): string {
  const t = s.split(/(\s+|(?<=\p{Script=Han}))/u);
  for (let k = 1 + rnd(4); k > 0; k--) {
    const i = rnd(t.length || 1);
    const j = rnd(t.length || 1);
    switch (rnd(6)) {
      case 0: t.splice(i, 1); break;
      case 1: t.splice(i, 0, pick(PIECES), ' '); break;
      case 2: t.splice(i, 0, pick(ODD)); break;
      case 3: [t[i], t[j]] = [t[j], t[i]]; break;
      case 4: t.length = Math.max(1, i); break;
      default: t.splice(i, 0, ...pick(LINES).split(/(\s+)/).slice(0, 1 + rnd(8)));
    }
  }
  return t.join('');
}

test(`${N} 段乱写的文字，一步也不能崩`, () => {
  for (let n = 0; n < N; n++) {
    const body = Array.from({ length: 1 + rnd(4) }, () => mangle(pick(LINES))).join(pick(['\n', '\n', ' ', '']));
    const text = `${rnd(5) ? WORDS : ''}\n${body}`;
    let step = '';
    try {
      step = 'compile';
      const p = compile(text);
      step = 'judge';
      judge(p);
      judge(p, { lang: 'zh' });
      step = 'conflicts';
      for (const c of conflicts(p)) settle(p, c);
      step = 'tell';
      for (const x of p.problems) for (const lang of ['en', 'zh'] as const) assert.ok(p.tell(x, lang));
      step = 'render';
      if (!p.problems.length) for (const lang of ['en', 'zh'] as const) render(p, lang);
      step = 'suggest';
      for (const lang of ['en', 'zh'] as const) suggest(p, body.slice(0, rnd(body.length + 1)), lang);
    } catch (e) {
      throw new Error(`${step} 崩了：${JSON.stringify(body)}`, { cause: e });
    }
  }
});

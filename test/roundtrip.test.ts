/**
 * 3.343 每一种正确的记号系统，都必须能按这样的规则译成任何另一种。
 *
 * 随机造出类型正确的句子骨架，用两种语言各说一遍，再各读回来：意思必须一字不差。
 * 平时跑几千句；FUZZ=200000 可以跑到放心为止。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { compile, render } from '../src/index.ts';
import { elaborate } from '../src/lang/elaborate.ts';
import { Fault } from '../src/lang/fault.ts';
import { identify } from '../src/lang/identity.ts';
import { readings } from '../src/lang/readings.ts';
import type { Lexicon } from '../src/lang/lexicon.ts';
import type { Ast, Sense } from '../src/lang/types.ts';
import { Maker } from './generate.ts';
import { WORDS } from './words.ts';

const numRuns = Number(process.env.FUZZ ?? 4000);

/** 一副骨架的各种读法；一开头就该拒绝的，一种也没有。 */
const heard = (ast: Ast, lex: Lexicon) => {
  try {
    return readings(ast, (a, b) => lex.overlap(a, b));
  } catch (e) {
    if (e instanceof Fault) return [];
    throw e;
  }
};

test('词典也换一种语言写，意思仍然不变', async () => {
  // 定义先用中文写、英文放在“=”后面：动词里各个位置的编号会不同，指纹不能跟着变
  const here = compile(WORDS);
  const there = compile(render(here, 'zh'));
  assert.deepEqual(there.problems.map((x) => x.text), []);
  assert.deepEqual(there.items.map((x) => x.id), here.items.map((x) => x.id));
  let said = 0;
  await fc.assert(
    fc.property(fc.gen(), (g) => {
      const ast = new Maker(g).rule();
      for (const r of heard(ast, here.lex)) {
        let sense: Sense;
        try {
          sense = elaborate(r.ast, here.lex);
        } catch (e) {
          if (e instanceof Fault) return;
          throw e;
        }
        if (r.code) return;
        const { key } = identify(sense, here.lex);
        for (const lang of ['en', 'zh'] as const) assert.equal(there.means(here.say({ ast: r.ast, sense }, lang)), key);
        said++;
      }
    }),
    { numRuns: Math.ceil(numRuns / 4) },
  );
  assert.ok(said > 100);
});

test(`随机的 ${numRuns} 个句子，换一种语言说，意思不变`, async () => {
  const p = compile(WORDS);
  assert.deepEqual(p.problems, []);
  let said = 0;
  await fc.assert(
    fc.property(fc.gen(), fc.boolean(), (g, ask) => {
      const make = new Maker(g);
      const ast = ask && g(fc.nat, { max: 3 }) === 0 ? make.ask() : make.rule();
      // 骨架本身有几种读法、或者不成句的，不在讨论之列
      const good = new Map<string, { ast: Ast; sense: Sense }>();
      for (const r of heard(ast, p.lex)) {
        try {
          const sense = elaborate(r.ast, p.lex);
          good.set(identify(sense, p.lex).key, { ast: r.ast, sense });
        } catch (e) {
          if (!(e instanceof Fault)) throw e;
        }
      }
      if (good.size !== 1) return;
      const [[key, item]] = good;
      for (const lang of ['en', 'zh'] as const) assert.equal(p.means(p.say(item, lang)), key);
      said++;
    }),
    { numRuns },
  );
  assert.ok(said > numRuns / 2, `只有 ${said} 句可说`);
});

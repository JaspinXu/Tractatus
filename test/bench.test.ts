/** 实验材料要站得住：两种读法都读得懂，答案一是一否，译成中文也一样。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SENTENCES } from '../bench/sentences.ts';
import { TASKS } from '../bench/tasks.ts';
import { compile, conflicts, judge, render } from '../src/index.ts';

for (const s of SENTENCES) {
  test(`${s.id}：${s.plain.en}`, () => {
    for (const [rule, yes] of [[s.a, true], [s.b, false]] as const) {
      const p = compile(`${s.words}\n${rule}\n${s.case}\n${s.question}`);
      assert.deepEqual(p.problems.map((x) => `${p.items[x.item].text} → ${x.text}`), []);
      assert.equal(judge(p).answers[0].yes, yes, rule);
      const zh = compile(render(p, 'zh'));
      assert.deepEqual(zh.problems.map((x) => x.text), []);
      assert.equal(judge(zh).answers[0].yes, yes);
    }
  });
}

for (const t of TASKS) {
  test(`写作任务 ${t.id}：参考写法没有问题，考题有是有否`, () => {
    const rules = compile(`${t.words}\n${t.rules}`);
    assert.deepEqual(rules.problems.map((x) => `${rules.items[x.item].text} → ${x.text}`), []);
    assert.deepEqual(conflicts(rules).map((c) => c.scene), []);
    const p = compile(`${t.words}\n${t.rules}\n${t.cases}\n${t.questions.join(' ')}`);
    assert.deepEqual(p.problems.map((x) => `${p.items[x.item].text} → ${x.text}`), []);
    const r = judge(p);
    assert.deepEqual([...r.clashes, ...r.broken].map((x) => x.text), []);
    const yes = r.answers.filter((a) => a.yes).length;
    assert.ok(yes >= 3 && yes < r.answers.length, `${yes}/${r.answers.length}`);
  });
}

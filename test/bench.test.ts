/** 实验材料要站得住：两种读法都读得懂，答案一是一否，译成中文也一样。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

interface Row { way: string; model: string; task: string; draft: string; left: string[]; answers: (boolean | null)[] | null }
test('实验里模型写的每份草稿，现在的编译器还是一样的判断：收的照收，退的照退，案例的答案也不变', () => {
  const { rows } = JSON.parse(readFileSync(new URL('../bench/results/write.json', import.meta.url), 'utf8')) as { rows: Row[] };
  const drafts = rows.filter((x) => x.way === 'write');
  assert.ok(drafts.length > 100);
  for (const x of drafts) {
    const t = TASKS.find((y) => y.id === x.task)!;
    const p = compile(`${t.words}\n${x.draft}`);
    const said = [...p.problems.map((y) => `${p.items[y.item].text} → ${y.text}`), ...conflicts(p).map((c) => `${c.scene} ${c.text}`)];
    assert.equal(said.length > 0, x.left.length > 0, `${x.model} ${x.task}\n${said.join('\n')}`);
    // 草稿里没有给出、也推不出的数，做实验那时答的是“不是”，现在答“看不出来”
    if (x.answers) assert.deepEqual(judge(compile(`${t.words}\n${x.draft}\n${t.cases}\n${t.questions.join(' ')}`)).answers.map((a) => (a.open ? false : a.yes ?? null)), x.answers, `${x.model} ${x.task}`);
  }
});

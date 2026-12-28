/** examples/ 里的每一篇：草稿（-draft）里有说不清的话或者矛盾；对账的（-audit）规则没毛病，是有人没照着做；定稿一处也没有。译成另一种语言再译回来，一字不差。 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile, conflicts, judge, render } from '../src/index.ts';

for (const f of readdirSync('examples').filter((x) => x.endsWith('.tract'))) {
  test(f, () => {
    const p = compile(readFileSync(`examples/${f}`, 'utf8'));
    const cs = conflicts(p);
    if (f.includes('-draft')) assert.ok(p.problems.length + cs.length > 0, '草稿里应当有没理清的地方');
    if (f.includes('-draft') && p.problems.length) return;
    assert.deepEqual(p.problems.map((x) => x.text), []);
    if (f.includes('-draft')) assert.ok(cs.length > 0);
    else assert.deepEqual(cs.map((c) => `${c.scene} ${c.text}`), []);
    const r = judge(p);
    if (f.includes('-audit')) assert.ok(r.broken.length > 0 && r.unsure.length > 0, '该有人没照着做，也该有一笔看不出来');
    else assert.deepEqual([...r.clashes, ...r.broken, ...r.failed, ...r.missing].map((x) => x.text), []);
    for (const lang of ['en', 'zh'] as const) {
      const q = compile(render(p, lang));
      assert.deepEqual(q.problems.map((x) => x.text), [], `译成 ${lang} 之后读不懂`);
      assert.deepEqual(q.items.map((x) => x.id), p.items.map((x) => x.id));
      assert.equal(render(q, lang), render(p, lang));
    }
  });
}

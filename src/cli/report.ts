/** 给程序看的报告。 */
import { settle, type Conflict, type Program, type Report } from '../index.ts';

export function toJson(src: { at(pos: number): object }, p: Program, r: Report, cs: Conflict[]) {
  const line = (i: number) => ({ no: p.items[i].no, text: p.items[i].text, ...src.at(p.items[i].a) });
  const lines = (items: number[]) => [...items].sort((a, b) => a - b).map(line);
  const go = r.sound && !cs.some((c) => c.kind !== 'never');
  const todo = r.todo.map((t) => ({ do: t.text, because: p.items[t.item].no }));
  return {
    ok: r.ok && !cs.length,
    problems: r.problems.map((x) => ({ code: x.code, proposition: x.ref, message: x.text, sentence: p.items[x.item] && line(x.item), ...src.at(x.a), ...(x.readings && { readings: x.readings.map((y) => y.text) }) })),
    conflicts: cs.map((c) => ({
      kind: c.kind, sentences: lines(c.items), when: c.scene, then: c.text, ...(c.advice && { advice: c.advice }),
      settle: settle(p, c).map((w) => ({ wins: p.items[w.wins].no, change: p.items[w.item].no, to: w.text[p.items[w.item].lang] })),
    })),
    contradictions: r.clashes.map((c) => ({ message: c.text, sentences: lines(c.items) })),
    broken: r.broken.map((b) => ({ message: b.text, sentences: lines(b.items) })),
    missing: r.missing.map((m) => m.text),
    notes: r.notes.map((n) => ({ message: n.text, sentences: lines(n.items) })),
    failed: r.failed.map((f) => ({ message: f.text, sentences: lines(f.items) })),
    answers: r.answers.map((a) => ({ question: p.items[a.item].text, answer: a.text, ...(a.yes !== undefined && { yes: a.yes }) })),
    needs: r.needs.map((n) => n.text),
    // 还有没理清的，就一件也不做；held 是理清之后才要做的
    todo: go ? todo : [],
    ...(!go && todo.length && { held: todo }),
  };
}

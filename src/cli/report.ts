/** 给程序看的报告。 */
import type { Conflict, Program, Report } from '../index.ts';

export function toJson(src: { at(pos: number): object }, p: Program, r: Report, cs: Conflict[]) {
  const line = (i: number) => ({ no: p.items[i].no, text: p.items[i].text, ...src.at(p.items[i].a) });
  const lines = (items: number[]) => [...items].sort((a, b) => a - b).map(line);
  return {
    ok: r.ok && !cs.length,
    problems: r.problems.map((x) => ({ code: x.code, proposition: x.ref, message: x.text, sentence: p.items[x.item] && line(x.item), ...src.at(x.a), ...(x.readings && { readings: x.readings.map((y) => y.text) }) })),
    conflicts: cs.map((c) => ({ kind: c.kind, sentences: lines(c.items), when: c.scene, then: c.text })),
    contradictions: r.clashes.map((c) => ({ message: c.text, sentences: lines(c.items) })),
    broken: r.broken.map((b) => ({ message: b.text, sentences: lines(b.items) })),
    missing: r.missing.map((m) => m.text),
    failed: r.failed.map((f) => ({ message: f.text, sentences: lines(f.items) })),
    answers: r.answers.map((a) => ({ question: p.items[a.item].text, answer: a.text, ...(a.yes !== undefined && { yes: a.yes }) })),
    needs: r.needs.map((n) => n.text),
    todo: r.todo.map((t) => ({ do: t.text, because: p.items[t.item].no })),
  };
}

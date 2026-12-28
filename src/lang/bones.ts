/** 骨架：把意思写成逻辑记号，给想看“它到底说了什么”的人。 */
import { and } from './elaborate.ts';
import type { Lexicon } from './lexicon.ts';
import { Rat } from './rational.ts';
import type { Form, Id, Lit, Op, Sense, Term, Var } from './types.ts';

const OPS: Record<Op, string> = { '=': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥' };

export function bones(s: Sense, lex: Lexicon): string {
  const names = new Map<string, string>();
  const taken = new Set<string>();
  const word = (id: Id) => id.slice(id.indexOf(':') + 1).replace(/^.*\./, '').replace(/@.*/, '').replace(/\s+/g, '-');
  const bind = (v: string, kind: Id, letter?: string): string => {
    const first = letter ?? [...word(kind)][0].toLowerCase();
    let name = first;
    for (let i = 2; taken.has(name); i++) name = first + String(i).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]);
    taken.add(name);
    names.set(v, name);
    return `${name}:${word(kind)}`;
  };
  const lit = (v: Lit): string => {
    if (v.t === 'text') return `“${v.s}”`;
    if (v.t === 'date') return v.d;
    return v.pct ? `${Rat.of(v.n).mul(Rat.of(100)).show()}%` : `${Rat.of(v.n).show()}${v.unit ? ` ${word(v.unit)}${v.per ? `/${word(v.per)}` : ''}` : ''}`;
  };
  const term = (t: Term): string => {
    switch (t.t) {
      case 'var': return names.get(t.v) ?? t.v;
      case 'obj': return lex.key(t.id);
      case 'const': return lex.key(t.id);
      case 'you': return 'you';
      case 'raw': return t.v;
      case 'val': return lit(t.v);
      case 'attr': return `${word(t.f)}(${term(t.x)})`;
      case 'calc': return `(${term(t.a)} ${t.op === '*' ? '×' : t.op} ${term(t.b)})`;
      case 'agg': {
        const b = bind(t.v, t.kind);
        return `${{ number: '#', sum: 'Σ', max: 'max', min: 'min' }[t.op]}{${t.of ? `${term(t.of)} | ` : ''}${b}. ${form(t.f)}}`;
      }
    }
  };
  const group = (f: Form) => (f.t === 'and' || f.t === 'or' ? `(${form(f)})` : form(f));
  /** 并列里的“每个……”也要括起来。 */
  const part = (f: Form) => (f.t === 'all' ? `(${form(f)})` : group(f));
  const form = (f: Form): string => {
    switch (f.t) {
      case 'true': return '⊤';
      case 'pred': return `${f.done ? '✓' : ''}${word(f.p)}(${f.xs.filter((x) => x.t !== 'you').map(term).join(', ')})`;
      case 'isa': return `${word(f.kind)}(${term(f.x)})`;
      case 'has': return `∃${word(f.f)}(${term(f.x)})`;
      case 'cmp': return `${term(f.a)} ${OPS[f.op]} ${term(f.b)}`;
      case 'not': return f.f.t === 'cmp' ? `¬(${form(f.f)})` : `¬${group(f.f)}`;
      case 'and': return f.fs.map(part).join(' ∧ ') || '⊤';
      case 'or': return f.fs.map(part).join(' ∨ ') || '⊥';
      case 'all': {
        const b = bind(f.v, f.kind);
        return `∀${b}${f.when.t === 'true' ? '' : `[${form(f.when)}]`} ${group(f.f)}`;
      }
      case 'num': {
        const some = f.op === '>=' && f.n === '1' ? '∃' : f.op === '<=' && f.n === '0' ? '¬∃' : `∃${OPS[f.op]}${f.n} `;
        const b = bind(f.v, f.kind);
        const inner = [f.when, f.f].filter((x) => x.t !== 'true');
        return `${some}${b}${inner.length ? ` (${(inner.length > 1 ? inner.map(part) : inner.map(form)).join(' ∧ ')})` : ''}`;
      }
    }
  };
  const all = (vars: Var[]) => vars.map((x) => `∀${bind(x.v, x.kind, x.letter)}`).join(' ');
  if (s.t === 'def' || s.t === 'answer') return '';
  if (s.t === 'ask') {
    if (s.x) return `? ${term(s.x)}`;
    const ex = s.vars.map((x) => `∃${bind(x.v, x.kind, x.letter)}`).join(' ');
    const free = s.free ? `${s.form === 'howmany' ? '#' : ''}${bind(s.free.v, s.free.kind)}. ` : '';
    return `${s.form === 'why' ? '∵' : '?'} ${free}${ex ? `${ex} ` : ''}${form(s.f!)}`;
  }
  const head = all(s.vars);
  return s.concls.map((c) => {
    const all = and(s.body, ...(c.when ? [c.when] : []));
    // 条件是一个“每个……”：括起来，不然它看上去管到了句尾
    const body = all.t === 'true' ? '' : all.t === 'all' ? `(${form(all)})` : form(all);
    const f = c.mode === 'must' ? `□${group(c.f)}` : c.mode === 'do' ? `!${group(c.f)}` : form(c.f);
    return `${head}${head ? '  ' : ''}${body ? `${body} → ` : ''}${f}`;
  }).join(' ;  ');
}

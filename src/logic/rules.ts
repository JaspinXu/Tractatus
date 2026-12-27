/**
 * 一句话的意思 → 可以执行的规则。
 *
 * 能断言的只有三种：某关系成立、某关系不成立、某属性是某值。“有那么一个”“要么这样要么那样”没说死，不能断言。
 * 这条限制换来的是：每篇文字恰好描述一个世界（唯一的最小模型），每个问题都算得出答案。
 */
import { and } from '../lang/elaborate.ts';
import { Fault } from '../lang/fault.ts';
import type { Form, Head, Rule, Sense, Var } from '../lang/types.ts';

interface Part {
  vars: Var[];
  when: Form[];
  head: Head;
}

const bind = (v: Var, when: Form, parts: Part[]): Part[] => parts.map((p) => ({ vars: [v, ...p.vars], when: [when, ...p.when], head: p.head }));

function heads(f: Form, yes: boolean): Part[] {
  const one = (head: Head): Part[] => [{ vars: [], when: [], head }];
  switch (f.t) {
    case 'true': return [];
    case 'pred': return one({ t: 'pred', p: f.p, xs: f.xs, neg: !yes, ...(f.done && { done: true }) });
    case 'not': return heads(f.f, !yes);
    case 'and':
      if (yes) return f.fs.flatMap((x) => heads(x, true));
      throw new Fault('or-claim');
    case 'or':
      if (!yes) return f.fs.flatMap((x) => heads(x, false));
      throw new Fault('or-claim');
    case 'all':
      if (!yes) throw new Fault('needs-name', { noun: { kind: f.kind } });
      return bind({ v: f.v, kind: f.kind }, f.when, heads(f.f, true));
    case 'num': {
      const none = f.op === '<=' && f.n === '0';
      const some = f.op === '>=' && f.n === '1';
      // “没有商店”：有哪些东西，由起了哪些名字决定，不由一句话决定
      if (f.f.t === 'true' && f.when.t === 'true') throw new Fault('names-settle', { noun: { kind: f.kind } });
      if (yes ? !none : !some) throw new Fault(yes ? (some ? 'needs-name' : 'bound-count') : none ? 'needs-name' : 'bound-count', { noun: { kind: f.kind } });
      return bind({ v: f.v, kind: f.kind }, f.when, heads(f.f, false));
    }
    case 'cmp': {
      const [a, b] = f.a.t === 'attr' ? [f.a, f.b] : [f.b, f.a];
      const counted = [f.a, f.b].find((x) => x.t === 'agg' && x.op === 'number');
      if (a.t !== 'attr' && counted?.t === 'agg') throw new Fault('bound-count', { noun: { kind: counted.kind } });
      if (a.t !== 'attr' || (f.op !== '=' && f.op !== '!=')) throw new Fault('bound-claim');
      return one({ t: 'attr', f: a.f, x: a.x, val: b, neg: (f.op === '!=') === yes });
    }
    case 'has':
      if (yes) throw new Fault('bound-claim');
      return one({ t: 'attr', f: f.f, x: f.x, neg: true });
    case 'isa': throw new Fault('kind-claim');
  }
}

export function toRules(s: Extract<Sense, { t: 'rule' }>): Rule[] {
  const { vars } = s;
  return s.concls.flatMap(({ mode, f, when }): Rule[] => {
    const body = when ? and(s.body, when) : s.body;
    if (mode === 'must') return [{ vars, body, head: { t: 'need', f }, mode }];
    return heads(f, true).map((p) => {
      if (mode === 'do' && p.head.t !== 'pred') throw new Fault('not-doable');
      // 如果某贷款的罚金超过……，则该贷款的罚金是……：要先有罚金，才定得出罚金（3.333）
      if (p.head.t === 'attr' && !p.head.neg && JSON.stringify([body, p.when, p.head.val]).includes(JSON.stringify({ t: 'attr', f: p.head.f, x: p.head.x }))) throw new Fault('needs-itself', { attr: p.head.f });
      return { vars: [...vars, ...p.vars], body: and(body, ...p.when), head: p.head, mode };
    });
  });
}

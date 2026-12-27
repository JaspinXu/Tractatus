/** 随机造句：在测试词典上随机搭出类型正确的 AST。用 fast-check 的 gen()，失败时能自动缩小。 */
import * as fc from 'fast-check';
import type { AskAst, Cond, Id, Lit, Mode, NP, Op, RuleAst } from '../src/lang/types.ts';


const CUSTOMER = 'k:customer';
const GOLD = 'k:gold customer';
const ORDER = 'k:order';
interface PredInfo { id: Id; places: Id[] }
const PREDS: PredInfo[] = [
  { id: 'p:place', places: [CUSTOMER, ORDER] },
  { id: 'p:refer', places: [CUSTOMER, CUSTOMER] },
  { id: 'p:send _ to', places: ['k:shop', ORDER, 'k:address'] },
  { id: 'p:offer _ to', places: ['k:shop', ORDER, CUSTOMER] },
  { id: 'p:member', places: [CUSTOMER] },
  { id: 'p:damaged', places: [ORDER] },
  { id: 'p:late', places: [ORDER] },
  { id: 'p:refundable', places: [ORDER] },
];
const ACTS: PredInfo[] = [{ id: 'p:refund', places: ['you', ORDER] }, { id: 'p:send the receipt of _ to', places: ['you', ORDER, CUSTOMER] }];
const NAMES: Record<Id, Id[]> = { [CUSTOMER]: ['n:Ann', 'n:Bob'], [ORDER]: ['n:O1', 'n:O2'], 'k:shop': ['n:Marina'], 'k:address': ['n:Home'] };

interface Ref { kind: Id; letter?: string }

export class Maker {
  private g: any;
  private refs: Ref[] = [];
  private letters = [...'ABCDEFGH'];
  constructor(g: any) { this.g = g; }

  private int(max: number): number { return this.g(fc.nat, { max }); }
  private pick<T>(xs: T[]): T { return xs[this.int(xs.length - 1)]; }
  private maybe(n: number): boolean { return this.int(99) < n; }

  /** intro：这里可以引入新东西；quant：这里可以用量词。 */
  private np(kind: Id, o: { intro?: boolean; quant?: boolean; depth: number }): NP {
    const refs = this.refs.filter((r) => r.kind === kind);
    if (refs.length && this.maybe(55)) return this.refTo(this.pick(refs));
    if (o.quant && this.maybe(30)) return this.quantified(kind, o.depth);
    if (o.intro && this.maybe(75)) return this.introduce(kind, o.depth);
    if (kind === CUSTOMER && o.depth > 0 && this.maybe(25)) return { t: 'attr', attr: 'a:order.buyer', of: this.np(ORDER, { ...o, quant: false, depth: o.depth - 1 }) };
    // 顾客的担保人还是顾客：定语说的是谁，就看怎么说了
    if (kind === CUSTOMER && o.depth > 0 && this.maybe(20)) return { t: 'attr', attr: 'a:customer.sponsor', of: this.np(CUSTOMER, { ...o, quant: false }) };
    // 顾客的商店：属性和事物同名，“该商店”就可能指两样
    if (kind === 'k:shop' && o.depth > 0 && this.maybe(40)) return { t: 'attr', attr: 'a:customer.shop', of: this.np(CUSTOMER, { ...o, quant: false, depth: o.depth - 1 }) };
    return { t: 'name', id: this.pick(NAMES[kind]) };
  }
  private refTo(r: Ref): NP { return r.letter ? { t: 'ref', letter: r.letter } : { t: 'ref', noun: { kind: r.kind } }; }
  private introduce(kind: Id, depth: number): NP {
    const letter = kind === CUSTOMER || this.refs.some((r) => r.kind === kind) ? this.letters.shift() : undefined;
    const rel = depth > 0 && this.maybe(25) ? this.rel(kind, depth - 1) : undefined;
    this.refs.push({ kind, letter });
    return { t: 'new', noun: { kind }, ...(letter && { letter }), ...(rel && { rel }) };
  }
  private quantified(kind: Id, depth: number, types = ['each', 'none', 'count', 'count']): NP {
    const rel = depth > 0 && this.maybe(40) ? { rel: this.rel(kind, depth - 1) } : {};
    const t = this.pick(types);
    if (t === 'count') return { t: 'count', op: this.pick<Op>(['>=', '<=', '=', '>', '<']), n: String(1 + this.int(4)), noun: { kind }, ...rel };
    return { t: t as 'each', noun: { kind }, ...rel };
  }

  /** 定语：恰好有一个位置是空位。 */
  rel(kind: Id, depth: number): Cond {
    const one = (): Cond => {
      if (kind === ORDER && this.maybe(35)) return this.compare({ t: 'gap' }, depth);
      if (kind === CUSTOMER && this.maybe(8)) return this.kindOf({ t: 'gap' });
      const fits = PREDS.filter((p) => p.places.includes(kind));
      const p = this.pick(fits);
      const seats = p.places.flatMap((k, i) => (k === kind ? [i] : []));
      const seat = this.pick(seats);
      return { t: 'pred', pred: p.id, args: p.places.map((k, i): NP => (i === seat ? { t: 'gap' } : this.np(k, { quant: i > 0 && seat === 0, depth }))), ...(this.maybe(15) && { neg: true }) };
    };
    const n = this.maybe(30) ? 2 : 1;
    const xs = Array.from({ length: n }, one);
    return n === 1 ? xs[0] : { t: this.pick(['and', 'or'] as const), xs };
  }

  /** 是（不是）黄金顾客 */
  private kindOf(a: NP): Cond { return { t: 'isa', a, kind: GOLD, ...(this.maybe(35) && { neg: true }) }; }
  /** O1 和 O2、O1 或 O2；intro：还可以是“某订单或 O1”。 */
  private list(kind: Id, intro: boolean): NP {
    const [a, b] = NAMES[kind].map((id): NP => ({ t: 'name', id }));
    if (intro && this.maybe(50)) {
      const some = (): NP => ({ t: 'new', noun: { kind }, ...(this.maybe(60) && { rel: this.rel(kind, 0) }) });
      return { t: 'list', op: 'or', xs: this.maybe(50) ? [some(), a] : [some(), some()] };
    }
    return { t: 'list', op: this.pick(['and', 'or'] as const), xs: [a, b] };
  }

  private money(): Lit { return { t: 'num', n: String(5 * (1 + this.int(40))), unit: 'u:SGD' }; }
  private days(): Lit { return { t: 'num', n: String(1 + this.int(60)), unit: this.maybe(80) ? 'u:day' : 'u:week' }; }
  compare(of: NP, depth: number): Cond {
    const op = this.pick<Op>(['<', '<=', '>', '>=', '=', '!=']);
    switch (this.int(4)) {
      case 0: return { t: 'cmp', op, a: { t: 'attr', attr: 'a:order.age', of }, b: this.maybe(20) ? { t: 'const', id: 'c:the refund window' } : { t: 'lit', v: this.days() } };
      case 1: return { t: 'cmp', op: this.pick<Op>(['=', '!=']), a: { t: 'attr', attr: 'a:order.status', of }, b: { t: 'name', id: this.pick(['n:draft', 'n:paid', 'n:shipped']) } };
      case 2: return { t: 'has', attr: 'a:order.coupon', of, ...(this.maybe(40) && { neg: true }) };
      case 3: {
        const total = (x: NP): NP => ({ t: 'attr', attr: 'a:order.total', of: x });
        const other = this.refs.filter((r) => r.kind === ORDER);
        const b: NP = other.length && of.t !== 'gap' && this.maybe(50) ? { t: 'calc', op: this.pick(['+', '-'] as const), xs: [total(this.refTo(other[0])), { t: 'lit', v: this.money() }] } : { t: 'part', n: '1/10', of: total({ t: 'name', id: 'n:O1' }) };
        return { t: 'cmp', op, a: total(of), b };
      }
      default: {
        void depth;
        return { t: 'cmp', op, a: { t: 'attr', attr: 'a:order.total', of }, b: { t: 'lit', v: this.money() } };
      }
    }
  }

  clause(intro: boolean, depth = 1): Cond {
    if (this.maybe(25)) return this.compare(this.np(ORDER, { intro, depth: 0 }), depth);
    if (this.refs.length && this.maybe(12)) {
      const kind = this.pick([CUSTOMER, ORDER]);
      const op = this.pick(['number', 'number', 'sum', 'max'] as const);
      const rel = { rel: this.rel(op === 'number' ? kind : ORDER, 0) };
      return op === 'number'
        ? { t: 'cmp', op: this.pick<Op>(['>=', '>', '<', '=']), a: { t: 'agg', op, noun: { kind }, ...rel }, b: { t: 'lit', v: { t: 'num', n: String(this.int(5)) } } }
        : { t: 'cmp', op: this.pick<Op>(['>=', '>', '<']), a: { t: 'agg', op, attr: 'a:order.total', noun: { kind: ORDER }, ...rel }, b: { t: 'lit', v: this.money() } };
    }
    if (this.maybe(6)) return this.kindOf(this.np(CUSTOMER, { intro, depth: 0 }));
    const p = this.pick(PREDS);
    const neg = this.maybe(20);
    const listed = this.maybe(8);
    const args = p.places.map((k, i) => (listed && i === 1 && NAMES[k].length > 1 ? this.list(k, intro) : this.np(k, { intro: intro && (!neg || i === 0), quant: !neg && (i > 0 || !intro), depth })));
    return { t: 'pred', pred: p.id, args, ...(neg && { neg }) };
  }

  /** 条件：同一种连词连起来，或者嵌套成列表。 */
  condition(): Cond {
    const n = 1 + this.int(2);
    const xs = Array.from({ length: n }, () => this.clause(true));
    if (this.refs.length && this.maybe(20)) xs.push({ t: this.pick(['or', 'nor'] as const), xs: [this.clause(false, 0), this.clause(false, 0)] });
    if (this.refs.length && this.maybe(12)) {
      const r = this.pick(this.refs);
      const p = PREDS.filter((x) => x.places.length <= 2 && x.places[0] === r.kind);
      if (!p.length) return xs.length > 1 ? { t: 'and', xs } : xs[0];
      const vp = (): Cond => {
        const q = this.pick(p);
        return { t: 'pred', pred: q.id, args: [{ t: 'gap' }, ...q.places.slice(1).map((k) => this.np(k, { depth: 0 }))] };
      };
      xs.push({ t: 'apply', subj: this.refTo(r), body: { t: this.pick(['and', 'and', 'or'] as const), xs: [vp(), vp()] } });
    }
    return xs.length > 1 ? { t: 'and', xs } : xs[0];
  }

  conclusion(mode: Mode, quant: boolean): Cond {
    if (mode === 'do') {
      const p = this.pick(ACTS);
      return { t: 'pred', pred: p.id, args: [{ t: 'you' }, ...p.places.slice(1).map((k) => this.np(k, { depth: 1 }))], ...(this.maybe(25) && { neg: true }) };
    }
    // 以下各项都成立：……
    if (mode === 'is' && this.maybe(10)) return { t: 'and', xs: [this.clause(false), this.clause(false)] };
    // 必须……且不得……：一个主语，几条要求
    if (mode === 'must' && this.maybe(15)) {
      const kind = this.pick([CUSTOMER, ORDER]);
      const subj = quant ? this.quantified(kind, 1, ['each']) : this.np(kind, { depth: 0 });
      const one = (): Cond => {
        if (kind === CUSTOMER && this.maybe(25)) return this.kindOf({ t: 'gap' });
        const p = this.pick(PREDS.filter((x) => x.places[0] === kind));
        return { t: 'pred', pred: p.id, args: [{ t: 'gap' }, ...p.places.slice(1).map((k) => this.np(k, { depth: 0 }))], ...(this.maybe(50) && { neg: true }) };
      };
      return { t: 'apply', subj, body: { t: 'and', xs: [one(), one()] } };
    }
    if (mode === 'must' && this.maybe(8)) return this.kindOf(quant ? this.quantified(CUSTOMER, 1, ['each']) : this.np(CUSTOMER, { depth: 0 }));
    if (mode === 'must' && this.maybe(40)) {
      if (this.maybe(20)) return { t: 'there', np: this.quantified(this.pick(['k:shop', CUSTOMER]), 1, ['count']) };
      return this.compare(quant ? this.quantified(ORDER, 1, ['each']) : this.np(ORDER, { depth: 0 }), 0);
    }
    const p = this.pick(PREDS);
    const args = p.places.map((k, i): NP => (quant && i === 0 ? this.quantified(k, 1, ['each', 'none']) : this.np(k, { depth: 1 })));
    if (mode === 'must' && p.places.length === 2 && args[0].t !== 'none' && this.maybe(50)) args[1] = this.quantified(p.places[1], 1, ['count']);
    else if (mode === 'must' && p.places.length > 1 && this.maybe(12)) args[1] = this.list(p.places[1], false);
    return { t: 'pred', pred: p.id, args, ...(args[0].t !== 'each' && args[0].t !== 'none' && this.maybe(25) && { neg: true }) };
  }

  rule(): RuleAst {
    const out: RuleAst = { t: 'rule', then: [] };
    if (this.maybe(15)) {
      out.all = [this.introduce(ORDER, 0)].map((x) => (x.t === 'new' && !x.letter ? { t: 'each', noun: x.noun } : x));
    }
    if (this.maybe(10)) out.after = [{ t: 'pred', pred: 'p:refund', args: [{ t: 'you' }, this.np(ORDER, { intro: true, depth: 0 })], done: true }];
    if (this.maybe(70)) out.if = this.condition();
    const mode = this.pick<Mode>(['is', 'is', 'must', 'do']);
    // 不得推荐某会员、不得提交 O1 或某延误的订单：说的是随便哪一个
    if (mode === 'must' && this.maybe(15)) {
      const p = this.pick(PREDS.filter((x) => x.places.length === 2));
      const [who, what] = p.places;
      out.then.push({ mode, not: true, c: { t: 'pred', pred: p.id, neg: true, args: [this.np(who, { depth: 0 }), this.maybe(50) ? this.list(what, true) : { t: 'new', noun: { kind: what }, ...(this.maybe(50) && { rel: this.rel(what, 0) }) }] } });
    } else out.then.push({ mode, c: this.conclusion(mode, !out.if && this.maybe(70)) });
    if (this.maybe(15)) out.then.push({ mode: 'is', c: this.conclusion('is', false) });
    // 有两个结论时，“除非”管哪一个说不清
    if (out.then.length === 1 && this.maybe(15)) out.unless = this.clause(false, 0);
    return out;
  }

  ask(): AskAst {
    const form = this.pick(['whether', 'which', 'howmany', 'why', 'value'] as const);
    if (form === 'value') return { t: 'ask', form, np: this.pick<NP>([{ t: 'attr', attr: 'a:order.total', of: { t: 'name', id: 'n:O1' } }, { t: 'agg', op: 'number', noun: { kind: ORDER }, rel: this.rel(ORDER, 0) }, { t: 'const', id: 'c:the refund window' }]) };
    if (form === 'whether' || form === 'why') return { t: 'ask', form, c: this.clause(false, 1) };
    const p = this.pick(PREDS);
    const seat = this.int(p.places.length - 1);
    const rel = this.maybe(30) ? { rel: this.rel(p.places[seat], 0) } : {};
    return { t: 'ask', form, c: { t: 'pred', pred: p.id, args: p.places.map((k, i): NP => (i === seat ? { t: form, noun: { kind: k }, ...(k === CUSTOMER || k === ORDER ? rel : {}) } : this.np(k, { depth: 1 }))) } };
  }
}

/** 把世界里的事说成话：一个事实为什么成立，一句话为什么不成立，要做什么。 */
import { bones } from '../lang/bones.ts';
import { toCond, type Style } from '../lang/canon.ts';
import type { Program } from '../lang/compile.ts';
import { isAuto, not } from '../lang/elaborate.ts';
import { identify } from '../lang/identity.ts';
import { Unsayable } from '../lang/en.ts';
import { DAY } from '../lang/lexicon.ts';
import { Rat } from '../lang/rational.ts';
import { SURFACES } from '../lang/surfaces.ts';
import { pangu } from '../lang/zh.ts';
import type { Cond, Form, Head, Id, Lang, Lit, NP, Term, Var } from '../lang/types.ts';
import { isoOf, type Env, type Law, type Need, type Slot, type Tuple, type V, type Why, type World } from './world.ts';

/** 解释的一行。item：依据第几句；kids：这一步又靠什么。 */
export interface Line {
  text: string;
  item?: number;
  kids: Line[];
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const parts = (f: Form): Form[] => (f.t === 'and' ? f.fs : f.t === 'true' ? [] : [f]);

/** 甲、乙和丙。 */
export const listed = (xs: string[], lang: Lang): string => (lang === 'zh' ? xs.join('、') : xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

export class Teller {
  readonly p: Program;
  readonly w: World;
  readonly lang: Lang;
  /** 不在词典里的东西怎么称呼（反例场景里的“订单甲”）。 */
  private readonly alias?: (v: V) => NP | undefined;

  constructor(p: Program, w: World, lang: Lang, alias?: (v: V) => NP | undefined) {
    this.p = p;
    this.w = w;
    this.lang = lang;
    this.alias = alias;
  }

  t(en: string, zh: string) { return this.lang === 'en' ? en : pangu(zh); }
  get stop() { return this.t('.', '。'); }
  /** 用不着什么情形，怎么样都会撞上。 */
  get always() { return this.t('In any case', '不论什么情形'); }

  // ── 值 ──

  /** 值写成话要用什么单位：跟着它的来处。 */
  private measure(t: Term | undefined): { unit?: Id; per?: Id; pct?: true } {
    const of = (v: Lit) => (v.t === 'num' ? { ...(v.unit && { unit: v.unit }), ...(v.per && { per: v.per }), ...(v.pct && { pct: true as const }) } : {});
    switch (t?.t) {
      case 'attr': {
        const a = this.p.lex.attrs.get(t.f)!;
        return { ...(a.unit && { unit: a.unit }), ...(a.pct && { pct: true }) };
      }
      case 'const': return of(this.p.lex.consts.get(t.id)!.v);
      case 'val': return of(t.v);
      case 'agg': return this.measure(t.of);
      case 'calc': {
        if (t.op === '-' && this.dated(t.a) && this.dated(t.b)) return { unit: DAY };
        const [a, b] = [this.measure(t.a), this.measure(t.b)];
        const dim = (u: Id) => this.p.lex.units.get(u)!.dim;
        // 每天 2 新元 × 3 天是新元；新元 ÷ 天是每天多少新元；新元 ÷ 新元只是一个数
        if (t.op === '*' && ((a.per && b.unit) || (b.per && a.unit))) return { unit: a.per ? a.unit : b.unit };
        if (t.op === '/' && a.unit && b.unit) return dim(a.unit) === dim(b.unit) ? {} : { unit: a.unit, per: b.unit };
        // 4% + 1% 还是百分比
        return a.unit ? a : b.unit ? b : a.pct && b.pct && (t.op === '+' || t.op === '-') ? { pct: true } : {};
      }
      default: return {};
    }
  }
  private dated(t: Term): boolean {
    const { lex } = this.p;
    return t.t === 'attr' ? lex.attrs.get(t.f)!.type.k === 'date' : t.t === 'const' ? lex.consts.get(t.id)!.type.k === 'date' : t.t === 'val' ? t.v.t === 'date' : t.t === 'agg' ? !!t.of && this.dated(t.of) : t.t === 'calc' && t.op !== '-' && (this.dated(t.a) || this.dated(t.b));
  }
  np(v: V, from?: Term): NP {
    const other = this.alias?.(v);
    if (other) return other;
    if (v === 'you') return { t: 'you' };
    let lit: Lit;
    if (v[0] === '#') {
      const m = this.measure(from);
      const n = Rat.of(v.slice(1));
      lit = { t: 'num', n: n.div(this.p.lex.base({ t: 'num', n: '1', ...m })).toString(), ...m };
    } else if (v[0] === '=') lit = { t: 'text', s: v.slice(1) };
    else if (v[0] === '@') lit = { t: 'date', d: isoOf(Number(v.slice(1))) };
    else return { t: 'name', id: v };
    return { t: 'lit', v: lit };
  }
  value(v: V, from?: Term): string { return this.phraseNP(this.np(v, from)); }
  private phraseNP(np: NP): string {
    // 借一个句子把名词短语说出来
    const s = SURFACES[this.lang].say({ t: 'ask', form: 'value', np }, this.p.lex);
    return this.lang === 'en' ? s.replace(/^(?:What|Who) (?:is|are) /, '').slice(0, -1) : s.replace(/ ?是(多少|什么|谁|哪个|哪一[^？]*|哪[^？]*)？$/, '');
  }
  list(vs: V[], from?: Term): string {
    // 店名叫 Tom and Jerry：和别的排在一起，就看不出是两家还是三家
    const murky = this.lang === 'en' ? /,|\b(?:and|or)\b/ : /、|.[和与及或]./;
    const xs = vs.map((v) => this.value(v, from)).map((x, i) => (vs.length > 1 && this.p.lex.names.has(vs[i]) && murky.test(x) ? this.t(`“${x}”`, `「${x}」`) : x));
    if (this.lang === 'zh') return xs.join('、');
    return listed(xs, 'en');
  }

  // ── 式子 ──

  /** 把式子里的变量换成具体的东西，说成半句话。还没有着落的变量说成“某……”。 */
  phrase(f: Form, env: Env, vars: Var[] = []): string {
    const seen = new Set<string>();
    const name = (v: string): NP => {
      const x = env.get(v);
      if (x !== undefined) return this.np(x);
      const kind = vars.find((y) => y.v === v)?.kind;
      if (!kind) throw new Unsayable();
      const noun = { kind };
      if (seen.has(v)) return { t: 'ref', noun };
      seen.add(v);
      return { t: 'new', noun };
    };
    const none = (x: Form) => x.t === 'num' && x.op === '<=' && x.n === '0';
    const ways = (['in', 'there', 'mix', 'such'] as Style[]).map((style) => () => toCond(f, { of: name, style, letters: [...'ABCDEFGH'], raw: (v) => this.np(v) }));
    // 没有哪个订单是没有人批准的 → 对于每个订单甲，至少 1 个员工批准甲
    if (f.t === 'num' && none(f) && (none(f.f) || (f.f.t === 'all' && f.f.f.t === 'not'))) ways.unshift(() => {
      const of = (v: string): NP => (v === f.v ? { t: 'ref', letter: 'A' } : name(v));
      const say = (x: Form) => toCond(x, { of, style: 'in', letters: [...'BCDEFGH'], raw: (v) => this.np(v) });
      return { t: 'such', all: true, noun: { kind: f.kind }, letter: 'A', ...(f.when.t !== 'true' && { when: say(f.when) }), body: say(not(f.f)) };
    });
    for (const way of ways) {
      try {
        seen.clear();
        const c = way();
        // 还有没着落的“某顾客”，读不回去，没法核对
        if (vars.some((x) => !env.has(x.v)) || this.sure(c, f, env)) return this.clause(c);
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    return bones({ t: 'ask', form: 'whether', vars: [], f }, this.p.lex).slice(2);
  }
  /** 说出来的半句话，读回去还是这个意思吗？里面有量词的才查：别的句式说不歪。 */
  private sure(c: Cond, f: Form, env: Env): boolean {
    const text = JSON.stringify(f);
    if (this.alias || !/"t":"(all|num|agg)"/.test(text)) return true;
    const closed = JSON.parse(text, (_, x) => (x?.t === 'var' && env.has(x.v) ? { t: 'obj', id: env.get(x.v) } : x)) as Form;
    try {
      const { key } = identify({ t: 'ask', form: 'whether', vars: [], f: closed }, this.p.lex);
      return this.p.means(SURFACES[this.lang].say({ t: 'ask', form: 'whether', wide: true, c }, this.p.lex)) === key;
    } catch {
      // 还有没着落的变量，或者有算出来的值，读不回去，也就没法核对
      return true;
    }
  }
  /** 半句话，头一个字母大写。 */
  clause(c: Cond): string { return cap(this.said(c)); }
  /** 半句话，接在别的话后面。 */
  said(c: Cond): string {
    if (c.t === 'and' || c.t === 'or') return c.xs.map((x) => this.said(x)).join(c.t === 'and' ? this.t(' and ', '，且') : this.t(' or ', '，或'));
    return SURFACES[this.lang].phrase(c, this.p.lex);
  }
  /** 要求，说成半句话：该学生必须选至少 1 个课程。 */
  private must(f: Form, env: Env): string {
    for (const style of ['in', 'there', 'mix', 'such'] as Style[]) {
      try {
        const c = toCond(f, { of: (v) => this.known(v, env), style, letters: [...'ABCDEFGH'], raw: (v) => this.np(v) });
        // “至多 1 个员工必须批准”听着像只要求 1 个；说成“必须有至多 1 个员工批准”
        if (style === 'in' && c.t === 'pred' && c.args[0].t === 'count' && c.args[0].op === '<=') continue;
        const s = SURFACES[this.lang].say({ t: 'rule', then: [{ mode: 'must', c }] }, this.p.lex).replace(/[.。]$/, '');
        return cap(s);
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    return this.phrase(f, env);
  }
  /** 几条要求没法同时做到。要做的先说，不许的后说；said：不是要求，是明说的“不”。 */
  unmet(asks: { f: Form; said: boolean }[], env: Env): string {
    const rank = ({ f, said }: (typeof asks)[number]) => (said ? 2 : f.t === 'not' || (f.t === 'num' && f.op === '<=') || (f.t === 'all' && f.f.t === 'not') || (f.t === 'cmp' && f.a.t === 'agg' && f.op[0] === '<') ? 1 : 0);
    const all = [...asks].sort((a, b) => rank(a) - rank(b)).map(({ f, said }) => (said ? this.phrase(f, env) : this.must(f, env)));
    const last = all.pop()!;
    if (!all.length) return this.t(`${last}. This cannot be met.`, `${last}。这没法做到。`);
    return this.t(`${all.map((x, i) => (i ? this.mid(x) : x)).join(', ')}, and ${this.mid(last)}. ${all.length > 1 ? 'They cannot all' : 'Both cannot'} be met.`, `${all.join('，')}，可是又说${last}。没法同时做到。`);
  }
  /** 吩咐：Refund O1 / 为 O1 退款。 */
  order(p: Id, xs: V[]): string {
    return SURFACES[this.lang].say({ t: 'rule', then: [{ mode: 'do', c: { t: 'pred', pred: p, args: xs.map((x) => this.np(x)) } }] }, this.p.lex);
  }
  /** 还不知道的事，问成一句话。 */
  question(n: Need): string {
    const say = SURFACES[this.lang].say;
    if (n.t === 'look') return say({ t: 'ask', form: 'value', np: { t: 'attr', attr: n.f, of: this.np(n.x) } }, this.p.lex);
    return say({ t: 'ask', form: 'whether', c: { t: 'pred', pred: n.p, args: n.xs.map((x) => this.np(x)) } }, this.p.lex);
  }
  tupleText(t: Tuple): string {
    if (t.node.startsWith('✓')) {
      const did = this.order(t.node.slice(1), t.xs).slice(0, -1);
      return this.t(`After you ${did[0].toLowerCase()}${did.slice(1)}`, `在你${did}之后`);
    }
    return this.clause({ t: 'pred', pred: t.node, args: t.xs.map((x) => this.np(x)) });
  }
  slotCond(s: Slot): Cond { return { t: 'cmp', op: '=', a: { t: 'attr', attr: s.f, of: this.np(s.x) }, b: this.np(s.val, { t: 'attr', f: s.f, x: { t: 'you' } }) }; }
  slotText(s: Slot): string { return this.clause(this.slotCond(s)); }

  // ── 为什么 ──

  private told = new Set<string>();
  /** 一条事实，连同它的依据。同一件事只细说一次。 */
  fact(text: string, why: Why): Line {
    if (!why.law) return { text, kids: [] };
    const { item, rule } = why.law;
    const again = this.told.has(text);
    this.told.add(text);
    return { text, item, kids: again ? [] : [...this.because(rule.body, why.env), ...this.worked(rule.head, why.env)] };
  }
  /** 规则给出的值是怎么算出来的：张家的人口 × 人均配额是 6 公斤。 */
  private worked(head: Head, env: Env): Line[] {
    const val = head.t === 'attr' ? head.val : undefined;
    if (!val || (val.t !== 'calc' && val.t !== 'agg' && val.t !== 'attr' && val.t !== 'const')) return [];
    const v = this.w.term(val, env);
    const kids = this.leaves(val, env);
    return val.t === 'attr' || val.t === 'const' || v === undefined ? kids : [{ text: this.valued(val, v, env), kids }];
  }
  /** 一个量用到了哪些数。 */
  private leaves(t: Term, env: Env): Line[] {
    const { w, p } = this;
    const once = (xs: Line[]) => xs.filter((x, i) => xs.findIndex((y) => y.text === x.text) === i);
    switch (t.t) {
      case 'attr': return once(this.slotsIn(t, env).map((s) => this.fact(this.slotText(s), s.why)));
      case 'calc': return once([...this.leaves(t.a, env), ...this.leaves(t.b, env)]);
      case 'const': {
        const item = p.items.findIndex((x) => x.ast?.t === 'def' && x.ast.d === 'const' && x.ast.id === t.id);
        return [{ text: this.valued(t, w.term(t, env)!, env), kids: [], ...(item >= 0 && { item }) }];
      }
      case 'agg': {
        const xs = w.each(t.v, t.kind, [t.f], env);
        if (!xs.length || xs.length > 12) return [];
        if (t.op === 'number') return [{ text: this.t(`Counted: ${this.list(xs)}`, `数到的是 ${this.list(xs)}`), kids: [] }];
        return once(xs.flatMap((x) => this.leaves(t.of!, new Map([...env, [t.v, x]]))));
      }
      default: return [];
    }
  }

  /** 式子成立的依据。 */
  because(f: Form, env: Env): Line[] {
    const { w } = this;
    switch (f.t) {
      case 'true':
      case 'isa': return [];
      case 'and': return f.fs.flatMap((x) => this.because(x, env));
      case 'or': {
        const x = f.fs.find((y) => w.holds(y, env));
        return x ? this.because(x, env) : [];
      }
      case 'pred': {
        const t = w.tuple(f.p, w.values(f.xs, env)!, f.done)!;
        return [this.fact(this.tupleText(t), t.why)];
      }
      case 'has': {
        const s = w.slot(f.f, w.term(f.x, env)!)!;
        return [this.fact(this.slotText(s), s.why)];
      }
      case 'cmp': return f.auto ? [] : [this.compared(f, env)];
      case 'not': {
        const g = f.f;
        const text = this.phrase(f, env);
        const xs = g.t === 'pred' ? w.values(g.xs, env) : undefined;
        const no = g.t === 'pred' && xs ? w.denial(g.p, xs, g.done) : undefined;
        if (no) return [this.fact(text, no)];
        return [{ text: `${text}${this.t(': nothing says otherwise', '：没有哪句话说是')}`, kids: [] }];
      }
      case 'all':
      case 'num': return [this.counted(f, env)];
    }
  }

  private slotsIn(t: Term, env: Env): Slot[] {
    if (t.t === 'attr') {
      const x = this.w.term(t.x, env);
      const s = x === undefined ? undefined : this.w.slot(t.f, x);
      return [...this.slotsIn(t.x, env), ...(s ? [s] : [])];
    }
    return t.t === 'calc' ? [...this.slotsIn(t.a, env), ...this.slotsIn(t.b, env)] : [];
  }

  /** “O1 的账龄不超过 30 天：是 12 天”。 */
  private compared(f: Extract<Form, { t: 'cmp' }>, env: Env): Line {
    const slots = [...this.slotsIn(f.a, env), ...this.slotsIn(f.b, env)];
    // 只看了一个数，没有算过别的
    const plain = [f.a, f.b].every((t) => t.t !== 'calc' && t.t !== 'agg' && t.t !== 'const');
    const only = plain && slots.length === 1 ? slots[0] : undefined;
    // 属性是某值：这句话本身就是那条事实
    if (f.op === '=' && only && (f.a.t === 'attr' || f.b.t === 'attr')) return this.fact(this.slotText(only), only.why);
    const text = `${this.phrase(f, env)}${this.actual(f, env)}`;
    if (only) return this.fact(text, only.why);
    const kids = [...this.leaves(f.a, env), ...this.leaves(f.b, env)];
    // 后面还要列出用到的数，这里就不再用冒号
    const lead = kids.length ? `${this.phrase(f, env)}${this.actual(f, env).replace(/^: /, ', ').replace(/^：/, '，')}` : text;
    return { text: lead, kids: kids.filter((x, i) => kids.findIndex((y) => y.text === x.text) === i) };
  }
  /** 比较两边实际是多少。 */
  private actual(f: Extract<Form, { t: 'cmp' }>, env: Env): string {
    const show = (t: Term) => (t.t === 'attr' || t.t === 'agg' || t.t === 'calc' || t.t === 'const' ? this.w.term(t, env) : undefined);
    const a = show(f.a);
    const b = show(f.b);
    const vals = [a !== undefined ? this.value(a, f.a) : '', b !== undefined ? this.value(b, f.b.t === 'agg' || f.b.t === 'calc' ? f.b : f.b) : ''].filter(Boolean);
    if (!vals.length) return '';
    return vals.length === 1 ? this.t(`: it is ${vals[0]}`, `：是 ${vals[0]}`) : this.t(`: ${vals[0]} and ${vals[1]}`, `：分别是 ${vals[0]}和 ${vals[1]}`);
  }

  /** “Ann 提交 2 个订单：O1、O2”。 */
  private counted(f: Extract<Form, { t: 'num' | 'all' }>, env: Env): Line {
    const xs = this.w.each(f.v, f.kind, f.t === 'num' ? [f.when, f.f] : [f.when], env);
    const names = xs.length && xs.length <= 12 ? `${this.t(': ', '：')}${this.list(xs)}` : '';
    if (f.t === 'all') return { text: `${this.phrase(f, env)}${names}`, kids: [] };
    return { text: `${this.phraseCount(f, env, xs.length)}${names}`, kids: [] };
  }
  /** 里面还套着一层量词时，那一层的变量没有着落，这种说法就不行。 */
  private known(v: string, env: Env): NP {
    const x = env.get(v);
    if (x === undefined) throw new Unsayable();
    return this.np(x);
  }
  private phraseCount(f: Extract<Form, { t: 'num' }>, env: Env, n: number): string {
    const exact: Form = n === 0 ? { ...f, op: '<=', n: '0' } : { ...f, op: '=', n: String(n) };
    const c = n === 0 ? undefined : toCondSafe(exact, (v) => this.known(v, env), (v) => this.np(v));
    if (!c || !this.sure(c, exact, env)) return this.phrase(exact, env);
    try {
      return this.clause(JSON.parse(JSON.stringify(c), (_, x) => (x?.t === 'count' && x.op === '=' && x.n === String(n) ? { ...x, bare: true } : x)));
    } catch (e) {
      // 数的那些要用字母才说得清，换个说法
      if (!(e instanceof Unsayable)) throw e;
      return this.phrase(exact, env);
    }
  }

  /** 式子不成立时，实际是什么情形。 */
  state(f: Form, env: Env): string { return this.lang === 'zh' ? pangu(this.stated(f, env)) : this.stated(f, env); }
  private stated(f: Form, env: Env): string {
    const { w } = this;
    switch (f.t) {
      case 'and': return this.state(f.fs.find((x) => !w.holds(x, env)) ?? f.fs[0], env);
      case 'or': return f.fs.map((x) => this.state(x, env)).filter((x, i, all) => x && all.indexOf(x) === i).map((x, i) => (i ? this.mid(x) : x)).join(this.t(', and ', '，且'));
      case 'cmp': {
        const lost = this.lacks(f.a, env) ?? this.lacks(f.b, env);
        if (lost) return lost;
        const [a, b] = f.a.t === 'attr' || f.a.t === 'agg' || f.a.t === 'calc' ? [f.a, f.b] : [f.b, f.a];
        const v = w.term(a, env);
        if (v === undefined) return '';
        const one = this.valued(a, v, env);
        // 另一边也是算出来的，把它的值也说出来
        const u = b.t === 'attr' || b.t === 'calc' || b.t === 'agg' || b.t === 'const' ? w.term(b, env) : undefined;
        if (u === undefined || f.op === '=') return one;
        return `${one}${this.t(', and ', '，')}${this.mid(this.valued(b, u, env))}`;
      }
      case 'num': {
        const line = this.counted(f, env);
        return line.text;
      }
      case 'all': {
        const x = w.each(f.v, f.kind, [f.when], env).find((y) => !w.holds(f.f, new Map([...env, [f.v, y]])));
        return x === undefined ? '' : this.state(f.f, new Map([...env, [f.v, x]]));
      }
      // 最大总额不得超过 50，却是 80：说出是多少
      case 'not': return f.f.t === 'cmp' ? this.stated(f.f, env) : this.phrase(f.f, env);
      default: return this.phrase({ t: 'not', f }, env);
    }
  }
  /** 这个量实际是多少。里面套着量词说不进一句话的，换别的句式；都不行就写成式子。 */
  private valued(a: Term, v: V, env: Env): string {
    for (const style of ['in', 'there', 'mix', 'such'] as Style[]) {
      try {
        return this.clause(toCond({ t: 'cmp', op: '=', a, b: { t: 'raw', v } }, { of: (x) => this.known(x, env), raw: (x) => this.np(x, a), style, letters: [...'ABCDEFGH'] }));
      } catch (e) {
        if (!(e instanceof Unsayable)) throw e;
      }
    }
    return `${bones({ t: 'ask', form: 'value', vars: [], x: a }, this.p.lex).slice(2)} = ${this.value(v, a)}`;
  }
  /** 接在别的话后面：头一个字母小写，名字和字母不动。 */
  mid(s: string): string {
    if (this.lang === 'zh' || /^[A-Z]('s)?\b(?! \w+ (?:is|are)\b)/.test(s) && !/^A /.test(s)) return s;
    // A has no return date：这个 A 是叫它的字母，不是冠词
    if (/^A (?:is|has|does|must)\b/.test(s)) return s;
    return [...this.p.lex.names.values()].some((n) => Object.values(n.forms).some((f) => s.startsWith(f))) ? s : s[0].toLowerCase() + s.slice(1);
  }
  /** 算不出来，是因为缺了哪一样。 */
  lacks(t: Term, env: Env): string | undefined {
    const { w } = this;
    if (w.term(t, env) !== undefined) return undefined;
    switch (t.t) {
      case 'attr': {
        const x = w.term(t.x, env);
        // 本来就可能没有的，没说就是没有
        return this.lacks(t.x, env) ?? (x === undefined || this.p.lex.attrs.get(t.f)!.total ? this.absent(t.f, x) : this.clause({ t: 'has', attr: t.f, of: this.np(x), neg: true }));
      }
      case 'calc': return this.lacks(t.a, env) ?? this.lacks(t.b, env);
      case 'agg': {
        const x = w.each(t.v, t.kind, [t.f], env).find((y) => w.term(t.of!, new Map([...env, [t.v, y]])) === undefined);
        return x === undefined ? undefined : this.lacks(t.of!, new Map([...env, [t.v, x]]));
      }
      default: return undefined;
    }
  }
  absent(f: Id, x?: V): string {
    const what = this.phraseNP({ t: 'attr', attr: f, of: x === undefined ? { t: 'new', noun: { kind: this.p.lex.attrs.get(f)!.of } } : this.np(x) });
    return this.t(`${what} is not given`, `没有给出 ${what}`.replace(/ (?=\p{Script=Han})/u, ''));
  }

  /** 为什么不成立：谁明说了不，或者每条能推出它的规则各差在哪里。 */
  whyNot(f: Form, env: Env): Line[] {
    const MANY = 2000;
    const { w } = this;
    if (f.t !== 'pred') return [];
    const xs = w.values(f.xs, env);
    if (!xs) return [];
    const no = w.denial(f.p, xs, f.done);
    if (no) return [{ text: this.t('It is ruled out', '有话明说了不是'), item: no.law!.item, kids: this.because(no.law!.rule.body, no.env) }];
    const out: Line[] = [];
    for (const law of w.laws) {
      const { head, body, vars } = law.rule;
      if (head.t !== 'pred' || head.neg || head.p !== f.p || !!head.done !== !!f.done || body.t === 'true') continue;
      const start = this.unify(head.xs, xs);
      if (!start) continue;
      const need = [...start.later, ...parts(body).filter((x) => !isAuto(x))];
      let envs = [start.env];
      for (const c of need) {
        const next: Env[] = [];
        for (const e of envs) {
          const kinds = vars.filter((x) => !e.has(x.v));
          w.bindings({ vars: kinds.filter((x) => JSON.stringify(c).includes(`"v":"${x.v}"`)), body: c, head, mode: 'is' }, (g) => {
            next.push(new Map(g));
            return next.length >= MANY;
          }, new Map(e));
          if (next.length >= MANY) break;
        }
        if (next.length) {
          envs = next;
          continue;
        }
        // 小安提交的订单里有一张延误就行，O1、O2 都没有延误：说“小安提交的某个延误的订单”，不能只说 O1
        const mine = vars.filter((x) => !start.env.has(x.v) && envs[0].has(x.v) && JSON.stringify(c).includes(`"v":"${x.v}"`));
        const same = envs.every((e) => mine.every((x) => e.get(x.v) === envs[0].get(x.v)));
        out.push(same ? this.lacking(law, c, envs[0], vars) : this.wanting(law, [...need.slice(0, need.indexOf(c)), c], start.env, vars));
        // 旧的理赔才搁置，除非是加急的：C1 是加急的，光说“C1 得是旧的”，补上了也还是不成立
        if (same) for (const d of need.slice(need.indexOf(c) + 1)) if (vars.every((x) => envs[0].has(x.v) || !JSON.stringify(d).includes(`"v":"${x.v}"`)) && !w.holds(d, envs[0])) out.push(this.lacking(law, d, envs[0], vars));
        break;
      }
    }
    return out;
  }
  /** 差的那一样，好几个都合适：把连着它的几个条件一起说。 */
  private wanting(law: Law, cs: Form[], env: Env, vars: Var[]): Line {
    const open = vars.filter((x) => !env.has(x.v));
    const about = cs.filter((c) => open.some((x) => JSON.stringify(c).includes(`"v":"${x.v}"`)));
    const f = open.reduceRight<Form>((g, x) => (JSON.stringify(about).includes(`"v":"${x.v}"`) ? { t: 'num', v: x.v, kind: x.kind, when: { t: 'true' }, f: g, op: '>=', n: '1' } : g), { t: 'and', fs: about });
    const no = this.p.items[law.item].no;
    return { text: this.t(`Sentence ${no} would need: ${this.phrase(f, env, vars)}`, `第 ${no} 句还要求：${this.phrase(f, env, vars)}`), kids: [] };
  }
  private lacking(law: Law, c: Form, env: Env, vars: Var[]): Line {
    const open = vars.some((x) => !env.has(x.v) && JSON.stringify(c).includes(`"v":"${x.v}"`));
    const now = open || c.t === 'pred' || c.t === 'has' ? '' : this.state(c, env);
    const no = this.p.items[law.item].no;
    return {
      text: this.t(`Sentence ${no} would need: ${this.phrase(c, env, vars)}${now ? `. But ${now}` : ''}`, `第 ${no} 句还要求：${this.phrase(c, env, vars)}${now ? `。可是${now}` : ''}`),
      kids: [],
    };
  }
  private unify(ts: Term[], xs: V[]): { env: Env; later: Form[] } | null {
    const env: Env = new Map();
    const later: Form[] = [];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.t === 'var') {
        if (env.has(t.v) && env.get(t.v) !== xs[i]) return null;
        env.set(t.v, xs[i]);
      } else if (t.t === 'obj' || t.t === 'you') {
        if (this.w.term(t, env) !== xs[i]) return null;
      } else later.push({ t: 'cmp', op: '=', a: t, b: { t: 'raw', v: xs[i] } });
    }
    return { env, later };
  }

  /** 排成缩进的文字。 */
  write(lines: Line[], depth = 0): string {
    const no = (i: number) => this.p.items[i]?.no;
    return lines.map(({ text, item, kids }) => {
      const head = `${'  '.repeat(depth)}· ${text}`;
      if (!kids.length) return `${head}${this.stop}${item === undefined ? '' : this.t(` (${no(item)})`, `（${no(item)}）`)}`;
      return `${head}${item === undefined ? this.t(':', '：') : this.t(`, because of sentence ${no(item)}:`, `，依据第 ${no(item)} 句：`)}\n${this.write(kids, depth + 1)}`;
    }).join('\n');
  }

  /** “为什么”的完整回答。 */
  explain(f: Form, env: Env): string {
    return this.lang === 'zh' ? pangu(this.explained(f, env)) : this.explained(f, env);
  }
  private explained(f: Form, env: Env): string {
    this.told.clear();
    const { w } = this;
    const no = (i: number) => this.p.items[i].no;
    if (!w.holds(f, env)) {
      const g = f.t === 'not' ? f.f : f;
      const lines = f.t === 'not' ? this.because(g, env) : f.t === 'all' ? [{ text: this.state(f, env), kids: [] }].filter((x) => x.text) : this.whyNot(g, env);
      return [this.t('It is not so.', '并不是这样。'), ...(lines.length ? [this.write(lines)] : [])].join('\n');
    }
    if (f.t === 'not') {
      const lines = this.whyNot(f.f, env);
      if (lines.length === 1 && lines[0].item !== undefined) return `${this.t(`Sentence ${no(lines[0].item)} rules it out`, `第 ${no(lines[0].item)} 句明说了不是`)}${lines[0].kids.length ? `${this.t(':', '：')}\n${this.write(lines[0].kids)}` : this.stop}`;
      return [this.t('Nothing makes it so.', '没有哪句话能推出它。'), ...(lines.length ? [this.write(lines)] : [])].join('\n');
    }
    const lines = this.because(f, env);
    if (lines.length === 1 && lines[0].item !== undefined) {
      const { item, kids, text } = lines[0];
      // 问的就是那句话说的；问的是比大小，就把比的结果说出来
      if (!kids.length && f.t === 'cmp' && f.op !== '=') return `${this.t('Because:', '因为：')}\n${this.write([{ text, item, kids }])}`;
      return kids.length ? `${this.t(`Because of sentence ${no(item)}:`, `依据第 ${no(item)} 句：`)}\n${this.write(kids)}` : this.t(`Sentence ${no(item)} says so.`, `第 ${no(item)} 句就是这么说的。`);
    }
    return `${this.t('Because:', '因为：')}\n${this.write(lines)}`;
  }
}

function toCondSafe(f: Form, of: (v: string) => NP, raw: (v: string) => NP): Cond | undefined {
  try {
    return toCond(f, { of, raw });
  } catch (e) {
    if (e instanceof Unsayable) return undefined;
    throw e;
  }
}

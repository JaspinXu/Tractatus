/**
 * 照着文字去做。
 *
 * 文字里写明了三种要靠外面的事：查询（look up）、判断（judge whether）、动作（You can …）。
 * 每一轮先把用得着的都问清楚，再动手；做完的事又成了新的事实，直到没有要问的、也没有要做的。
 * 每一轮不是问到一件新的事，就是做成一件新的事，而能问能做的总共就那么多，所以一定停得下来。
 *
 * 规则之间还有没了结的矛盾，眼下又是又不是，或者要求没有做到，都不动手：从矛盾里可以推出任何事。
 */
import { Ctx } from '../lang/grammar.ts';
import { literal as enLiteral } from '../lang/en.ts';
import { literal as zhLiteral } from '../lang/zh.ts';
import type { Program } from '../lang/compile.ts';
import type { Attr, Pred } from '../lang/lexicon.ts';
import { Rat } from '../lang/rational.ts';
import { SURFACES } from '../lang/surfaces.ts';
import { lex as tokens } from '../lang/text.ts';
import type { Id, Lang, Type } from '../lang/types.ts';
import { conflicts, type Conflict } from './conflict.ts';
import { judge, type Report, type Todo } from './judge.ts';
import { dayOf, isoOf, needKey, type Need, type Told, type V } from './world.ts';

export interface ToolContext {
  /** 各个位置上的东西，按说出来的先后。 */
  list: string[];
  /** 读一样东西的属性；不写是谁，就是第一样。 */
  read(attr: string, of?: string): string | number | undefined;
}
/** 工具的名字就是文字里“You can”后面的那半句，中英文都行。 */
export type Tools = Record<string, (args: Record<string, string>, ctx: ToolContext) => unknown>;

export interface Done extends Todo {
  /** 工具返回了什么。 */
  result?: unknown;
}
export interface Run {
  report: Report;
  done: Done[];
  /** 问到的事。 */
  learned: { text: string; answer: string }[];
  /** 没做完的缘故：文字有问题；缺工具。 */
  stopped?: 'unsound' | 'no-tool';
  /** 开工之前就查出来的、规则之间的矛盾。 */
  conflicts?: Conflict[];
  /** 缺工具时，缺的是哪一件事。 */
  wants?: string;
}

const tidy = (s: string) => s.toLowerCase().replace(/^(you can|你可以)/, '').replace(/[\s.。]+/g, ' ').trim();

export class Toolbox {
  readonly p: Program;
  private readonly byId = new Map<Id, Tools[string]>();

  constructor(p: Program, tools: Tools) {
    this.p = p;
    const named = new Map(Object.entries(tools).map(([k, f]) => [tidy(k), f]));
    const add = (id: Id, d: 'pred' | 'look' | 'judge') => {
      for (const lang of ['en', 'zh'] as const) {
        const f = named.get(tidy(SURFACES[lang].say({ t: 'def', d, id }, p.lex)));
        if (f) this.byId.set(`${d} ${id}`, f);
      }
    };
    for (const x of p.lex.preds.values()) {
      if (x.action) add(x.id, 'pred');
      if (x.judged !== undefined) add(x.id, 'judge');
    }
    for (const a of p.lex.attrs.values()) if (a.looked !== undefined) add(a.id, 'look');
  }

  tool(kind: 'pred' | 'look' | 'judge', id: Id) { return this.byId.get(`${kind} ${id}`); }

  /** 给工具看的名字。 */
  word(v: V): string {
    const n = this.p.lex.names.get(v);
    if (n) return (n.forms.en ?? n.forms.zh)!;
    return v[0] === '@' ? isoOf(Number(v.slice(1))) : v[0] === '#' ? Rat.of(v.slice(1)).show() : v[0] === '=' ? v.slice(1) : v;
  }

  call(f: Tools[string], xs: V[], types: Type[], report: Report): unknown {
    const args: Record<string, string> = {};
    xs.forEach((x, i) => {
      const t = types[i];
      const e = t.k === 'obj' ? this.p.lex.kinds.get(t.kind) : undefined;
      const word = e ? (e.forms.en ?? e.forms.zh)!.sg.replace(/\s+/g, '_') : t.k === 'num' ? 'number' : t.k;
      let key = word;
      for (let n = 2; key in args; n++) key = `${word}${n}`;
      args[key] = this.word(x);
    });
    const list = xs.map((x) => this.word(x));
    return f(args, {
      list,
      read: (attr, of) => {
        const x = of === undefined ? xs[0] : [...this.p.lex.names.values()].find((n) => Object.values(n.forms).includes(of))?.id;
        const a = [...this.p.lex.attrs.values()].find((y) => Object.values(y.forms).some((z) => z.sg.toLowerCase() === attr.toLowerCase()) && x !== undefined && this.p.lex.isa(report.world.kind.get(x)!, y.of));
        const v = a && x !== undefined ? report.world.slot(a.id, x)?.val : undefined;
        if (v === undefined) return undefined;
        return v[0] === '#' ? Rat.of(v.slice(1)).div(this.factor(a!)).toNumber() : this.word(v);
      },
    });
  }

  private factor(a: Attr): Rat { return Rat.of(a.unit ? this.p.lex.units.get(a.unit)!.factor : 1); }

  /** 工具给的值 → 世界里的值。对不上类型就报错，不凑合。 */
  value(a: Attr, raw: unknown): V | null {
    if (raw === null || raw === undefined) return null;
    const { lex } = this.p;
    const bad = () => new TypeError(`${JSON.stringify(raw)} is not a value for “${(a.forms.en ?? a.forms.zh)!.sg}”`);
    if (a.type.k === 'text') return `=${String(raw)}`;
    if (raw instanceof Date) raw = raw.toISOString().slice(0, 10);
    if (a.type.k === 'date') {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw bad();
      return `@${dayOf(raw)}`;
    }
    if (a.type.k === 'obj') {
      const n = [...lex.names.values()].find((x) => Object.values(x.forms).includes(String(raw)) && lex.isa(x.kind, (a.type as { kind: Id }).kind));
      if (!n) throw bad();
      return n.id;
    }
    // 光秃秃的数，按这个属性自己的单位算
    if (typeof raw === 'number') return `#${Rat.of(String(raw)).mul(this.factor(a))}`;
    const toks = tokens(String(raw));
    for (const read of [enLiteral, zhLiteral]) {
      const v = read(new Ctx(toks, lex), 0).find((h) => h.i === toks.length)?.v;
      if (v?.t !== 'num') continue;
      const u = v.unit ? lex.units.get(v.unit)! : undefined;
      if (u && u.dim !== (a.type as { dim: Id | null }).dim) throw bad();
      return `#${Rat.of(v.n).mul(u ? Rat.of(u.factor) : this.factor(a))}`;
    }
    throw bad();
  }
}

export interface RunOptions {
  /** 外面先告诉的事实。 */
  told?: Told[];
  /** 没有接工具时，由谁来回答、谁来动手（命令行里就是坐在终端前的人）。 */
  ask?: (n: Need, text: string, lang: Lang) => Promise<unknown>;
  act?: (t: Todo) => Promise<unknown>;
  /** 每做一步就报一声。 */
  onStep?: (s: { did?: Done; learned?: { text: string; answer: string } }) => void;
}

export async function run(p: Program, tools: Tools, opts: RunOptions = {}): Promise<Run> {
  const box = new Toolbox(p, tools);
  const told: Told[] = [...(opts.told ?? [])];
  const no = new Set<string>();
  const done: Done[] = [];
  const learned: Run['learned'] = [];
  const clash = conflicts(p).filter((c) => c.kind !== 'never');
  if (clash.length) return { report: judge(p, { told, no }), done, learned, stopped: 'unsound', conflicts: clash };
  // 有“在你……之后”这样的话，做完一件，别的事该不该做就可能变了
  const staged = p.items.some((x) => x.rules?.some((r) => JSON.stringify(r.body).includes('"done":true')));
  for (;;) {
    const report = judge(p, { told, no });
    const end = (more: Partial<Run> = {}): Run => ({ report, done, learned, ...more });
    if (report.problems.length || report.clashes.length || report.broken.length) return end({ stopped: 'unsound' });

    if (report.needs.length) {
      for (const { need, text } of report.needs) {
        const f = box.tool(need.t, need.t === 'look' ? need.f : need.p);
        if (!f && !opts.ask) return end({ stopped: 'no-tool', wants: text });
        const lang: Lang = /\p{Script=Han}/u.test(text) ? 'zh' : 'en';
        let answer: string;
        if (need.t === 'look') {
          const a = p.lex.attrs.get(need.f)!;
          const raw = f ? await box.call(f, [need.x], [{ k: 'obj', kind: a.of }], report) : await opts.ask!(need, text, lang);
          const val = box.value(a, raw);
          if (val === null) no.add(needKey(need));
          else told.push({ f: need.f, x: need.x, val });
          answer = val === null ? '—' : String(raw);
        } else {
          const w = p.lex.preds.get(need.p) as Pred;
          const yes = f ? await box.call(f, need.xs, w.places, report) : await opts.ask!(need, text, lang);
          if (typeof yes !== 'boolean') throw new TypeError(`“${text}” needs true or false, not ${JSON.stringify(yes)}`);
          if (yes) told.push({ p: need.p, xs: need.xs });
          else no.add(needKey(need));
          answer = lang === 'zh' ? (yes ? '是' : '不是') : yes ? 'yes' : 'no';
        }
        learned.push({ text, answer });
        opts.onStep?.({ learned: learned.at(-1) });
      }
      continue;
    }

    if (!report.todo.length) return end();
    for (const t of report.todo) {
      const f = box.tool('pred', t.act);
      if (!f && !opts.act) return end({ stopped: 'no-tool', wants: t.text });
      const result = f ? await box.call(f, t.args.slice(1), p.lex.preds.get(t.act)!.places.slice(1), report) : await opts.act!(t);
      const did: Done = { ...t, ...(result !== undefined && { result }) };
      done.push(did);
      told.push({ p: t.act, xs: t.args, done: true });
      opts.onStep?.({ did });
      if (staged) break;
    }
  }
}

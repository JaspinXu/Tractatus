#!/usr/bin/env node
/** 命令行。给人看的输出跟着文字的语言走；--json 给程序和 agent 看。 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface, type Interface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ask, compile, conflicts, judge, render, run, settle, stops, type Conflict, type Program, type Report, type Tools } from '../index.ts';
import { sentence, unsaid } from '../lang/render.ts';
import { lineCol } from '../lang/text.ts';
import type { Id, Lang } from '../lang/types.ts';
import { lawsOf } from '../logic/judge.ts';
import { listed } from '../logic/why.ts';
import { asset } from './files.ts';
import { toJson } from './report.ts';

const HELP = `tractatus: every sentence has exactly one meaning

  tractatus check FILE...              read it, check it, answer its questions
  tractatus ask FILE... "QUESTION"     ask one more question, in English or Chinese
  tractatus say FILE... --in zh        say the whole text in another language (en, zh, logic)
  tractatus run FILE... --tools T.mjs  do what it says; --dry only lists what is to be done
  tractatus words FILE...              every word, and where its meaning comes from
  tractatus repl FILE...               add sentences and ask questions, line by line
  tractatus mcp                        serve these as MCP tools on stdin/stdout

  FILE can be "-" for standard input. Several files are read as one text.
  --json   machine-readable output        --lang en|zh   language of the messages
`;

class Usage extends Error {}

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = paint('1');
const dim = paint('2');
const red = paint('31');
const green = paint('32');
const yellow = paint('33');
const cyan = paint('36');

/** 几个文件连成一篇，同时记住每一行原来在哪。 */
class Source {
  readonly text: string;
  private readonly files: { name: string; from: number; text: string }[] = [];

  constructor(names: string[]) {
    if (!names.length) throw new Usage('which file?');
    let text = '';
    for (const name of names) {
      let body: string;
      try {
        body = readFileSync(name === '-' ? 0 : name, 'utf8').replace(/^\uFEFF/, '');
      } catch (e) {
        throw new Usage(`cannot read ${name}: ${(e as NodeJS.ErrnoException).code ?? (e as Error).message}`);
      }
      this.files.push({ name, from: text.length, text: body });
      text += `${body}\n\n`;
    }
    this.text = text;
  }
  at(pos: number): { file: string; line: number; col: number } {
    const f = this.files.findLast((x) => x.from <= pos) ?? this.files[0];
    return { file: f.name, ...lineCol(f.text, pos - f.from) };
  }
}

const major = (p: Program): Lang => (p.items.filter((x) => x.lang === 'zh').length * 2 > p.items.length ? 'zh' : 'en');
const say = (lang: Lang, en: string, zh: string) => (lang === 'en' ? en : zh);
const indent = (s: string, by: string) => s.replace(/\n/g, `\n${by}`);

function report(src: Source, p: Program, r: Report, cs: Conflict[], lang: Lang): string {
  const out: string[] = [];
  // 作者两种语言都写了的句子，按读者的语言显示；只写了一种的，照原样
  const shown = (i: number): Lang => (p.items[i].link?.lang === lang ? lang : p.items[i].lang);
  const own = (i: number) => (p.items[i].link?.lang === lang ? p.items[i].link!.text : p.items[i].text);
  const quote = (items: number[]) => [...items].sort((a, b) => a - b).map((i) => `     ${bold(p.items[i].no.padEnd(5))} ${indent(own(i), '           ')}`).join('\n');
  const nos = (items: number[]) => [...items].sort((a, b) => a - b).map((i) => p.items[i].no);
  const and = (xs: string[]) => listed(xs, lang);

  const heading = (c: Conflict) => {
    const who = and(nos(c.items));
    if (c.kind === 'ruled') return say(lang, `${who} together rule this out`, `第 ${who} 句合起来，就是不许有这种情形`);
    if (c.sides && c.sides[0] === c.sides[1]) return say(lang, `${nos([c.sides[0]])[0]} clashes with itself`, `第 ${nos([c.sides[0]])[0]} 句会和自己撞上`);
    return c.kind === 'torn' ? say(lang, `${who} cannot ${c.items.length > 2 ? 'all' : 'both'} be met`, `第 ${who} 句没法同时做到`) : say(lang, `${who} clash`, `第 ${who} 句会撞上`);
  };
  for (const x of r.problems) {
    const at = src.at(x.a);
    const it = p.items[x.item];
    const said = it?.link && x.a >= it.link.a ? it.link.text : it?.text ?? '';
    out.push(`${red('✗')} ${bold(it?.no ?? '')}  ${dim(`${at.file}:${at.line}:${at.col}`)}  ${dim(x.ref)}\n     ${indent(said, '     ')}\n     ${red(x.text)}${(x.readings ?? []).map((y, i) => `\n       ${bold(String(i + 1))}  ${indent(y.text, '          ')}`).join('')}${[...new Set((x.readings ?? []).flatMap((y) => (y.open ? [y.open] : [])))].map((s) => `\n       ${dim(s)}`).join('')}`);
  }
  for (const c of cs) {
    if (c.kind === 'never') {
      out.push(`${yellow('⚡')} ${say(lang, `${nos(c.items)[0]} never applies`, `第 ${nos(c.items)[0]} 句永远用不上`)}\n${quote(c.items)}\n     ${yellow(c.text)}`);
      continue;
    }
    const asks = c.kind === 'ruled';
    const ways = settle(p, c);
    const lead = asks ? say(lang, 'If that is what you mean, leave it. If not, say which one wins:', '本意如此，就不用改。不是的话，说清谁让谁：') : say(lang, 'To settle it, say which one wins:', '谁让谁，由你定：');
    out.push([
      `${asks ? yellow('?') : red('⚡')} ${heading(c)}`,
      quote(c.items),
      `     ${dim(say(lang, 'When ', '情形 '))} ${c.scene}`,
      `     ${dim(say(lang, 'Then ', '结果 '))} ${asks ? c.text : red(c.text)}`,
      ...(c.advice ? [`     ${c.advice}`] : []),
      ...(asks && !ways.length ? [`     ${dim(say(lang, 'If that is what you mean, leave it.', '本意如此，就不用改。'))}`] : []),
      ...ways.map((w, i) => `${i ? '' : `     ${dim(lead)}\n`}       ${bold(say(lang, `${p.items[w.wins].no} wins`, `以 ${p.items[w.wins].no} 为准`))}   ${p.items[w.item].no.padEnd(5)} ${indent(w.text[shown(w.item)], '             ')}`),
    ].join('\n'));
  }
  for (const c of r.clashes) out.push(`${red('⚡')} ${red(c.text)}\n${quote(c.items)}`);
  for (const b of r.broken) out.push(`${red('✗')} ${say(lang, 'Not as required: ', '要求没有做到：')}${red(b.text)}\n${quote(b.items)}`);
  for (const f of r.failed) out.push(`${red('✗')} ${red(f.text)}\n${quote(f.items)}`);
  for (const u of r.unsure) out.push(`${yellow('?')} ${yellow(u.text)}\n${quote(u.items)}`);
  // 上面说过缺的是它，就不再单说
  const told = [...r.unsure, ...r.answers].map((x) => x.text);
  for (const m of r.missing) if (!told.some((s) => s.includes(m.text.slice(0, -1)) || s.toLowerCase().includes(m.text.slice(0, -1).toLowerCase()))) out.push(`${yellow('?')} ${yellow(m.text)}`);
  for (const n of r.notes) out.push(`${dim('·')} ${bold(p.items[n.items[0]].no)}  ${dim(n.text)}`);

  if (r.answers.length) {
    const rows = r.answers.map((a) => {
      const q = own(a.item);
      const mark = r.failed.some((f) => f.items[0] === a.item) ? red('✗') : p.items[a.item + 1]?.ast?.t === 'answer' ? green('✓') : ' ';
      return `${mark} ${q}  ${a.text.includes('\n') ? `\n     ${indent(a.text, '     ')}` : cyan(a.text)}`;
    });
    out.push(rows.join('\n'));
  }
  if (r.needs.length) out.push(`${say(lang, 'To find out first', '要先弄清楚')}\n${r.needs.map((n) => `  · ${n.text}`).join('\n')}`);
  // 还有没理清的，就一件也不做；列出来只是告诉人理清之后会怎样
  const go = r.sound && !cs.some(stops);
  if (r.todo.length) out.push(`${go ? say(lang, 'To do', '要做的') : say(lang, 'Nothing is done until this is settled. After that:', '理清之前，一件也不做。理清之后要做的：')}\n${r.todo.map((t) => `  → ${t.text}  ${dim(`(${p.items[t.item].no})`)}`).join('\n')}`);

  const said = p.items.filter((x) => x.id).length;
  const rules = new Set(lawsOf(p).filter((l) => l.rule.vars.length).map((l) => l.item)).size;
  const bad = r.problems.length + cs.filter((c) => c.kind !== 'ruled').length + r.clashes.length + r.broken.length + r.unsure.length + r.failed.length;
  out.push(bad
    ? red(say(lang, `${bad} to settle`, `有 ${bad} 处要解决`))
    : green(say(lang, `${said} sentences, ${rules} rules: each has one meaning, and no two clash`, `${said} 句话，${rules} 条规则：每句只有一个意思，彼此没有矛盾`)));
  return out.join('\n\n');
}

/** 每个词的意思从哪里来。最后一栏空着的，就是要靠人（或 AI）去判断的地方。 */
export function words(p: Program): { word: string; from: 'rules' | 'facts' | 'look' | 'judge' | 'act' | 'nowhere'; at: string[]; note?: string }[] {
  const by = new Map<Id, { rules: Set<string>; facts: Set<string> }>();
  for (const { item, rule } of lawsOf(p)) {
    const { head } = rule;
    if (head.t === 'need' || head.neg) continue;
    const id = head.t === 'pred' ? head.p : head.f;
    const row = by.get(id) ?? { rules: new Set(), facts: new Set() };
    (rule.vars.length || rule.body.t !== 'true' ? row.rules : row.facts).add(p.items[item].no);
    by.set(id, row);
  }
  const note = (id: Id) => p.items.find((x) => x.ast?.t === 'def' && 'id' in x.ast && x.ast.id === id && x.note)?.note;
  const lang = major(p);
  const show = (id: Id, word: string, look?: number, judged?: number, action?: boolean) => {
    const row = by.get(id);
    const base = { word, ...(note(id) && { note: note(id) }) };
    const no = (i: number) => [p.items[i].no];
    if (action) return { ...base, from: 'act' as const, at: [...(row?.rules ?? []), ...(row?.facts ?? [])] };
    if (look !== undefined) return { ...base, from: 'look' as const, at: no(look) };
    if (judged !== undefined) return { ...base, from: 'judge' as const, at: no(judged) };
    if (row?.rules.size) return { ...base, from: 'rules' as const, at: [...row.rules] };
    if (row?.facts.size) return { ...base, from: 'facts' as const, at: [...row.facts] };
    return { ...base, from: 'nowhere' as const, at: [] };
  };
  const verb = (id: Id) => p.lex.verb(p.lex.preds.get(id)!, lang).parts.map((x) => ('lit' in x ? x.lit : '…')).join(lang === 'en' ? ' ' : '').replace(/^be (an? )?/, '').replace(/^是(.+?)的?$/, '$1');
  return [
    ...[...p.lex.attrs.values()].map((a) => show(a.id, `${p.lex.noun(p.lex.kinds.get(a.of)!, lang).sg}${lang === 'en' ? "'s " : '的'}${p.lex.noun(a, lang).sg}`, a.looked)),
    ...[...p.lex.preds.values()].map((x) => show(x.id, verb(x.id), undefined, x.judged, x.action)),
  ];
}

function wordTable(p: Program, lang: Lang): string {
  const rows = words(p);
  const width = Math.max(...rows.map((r) => [...r.word].reduce((n, c) => n + (/[\u2e80-\uffff]/.test(c) ? 2 : 1), 0)));
  const pad = (s: string) => s + ' '.repeat(width - [...s].reduce((n, c) => n + (/[\u2e80-\uffff]/.test(c) ? 2 : 1), 0) + 2);
  const at = (xs: string[]) => (xs.length > 6 ? `${xs.slice(0, 5).join(', ')} …` : xs.join(', '));
  const from = {
    rules: (r: { at: string[] }) => say(lang, `rules ${at(r.at)}`, `规则 ${at(r.at)}`),
    facts: (r: { at: string[] }) => say(lang, `stated in ${at(r.at)}`, `直接说明 ${at(r.at)}`),
    look: () => cyan(say(lang, 'looked up', '查询得来')),
    judge: () => yellow(say(lang, 'judged', '判断得来')),
    act: (r: { at: string[] }) => say(lang, `something you do${r.at.length ? `: ${at(r.at)}` : ''}`, `要做的事${r.at.length ? `：${at(r.at)}` : ''}`),
    nowhere: () => yellow(say(lang, 'not settled here: give facts, or say who judges it', '这里没有定论：给出事实，或者写明由谁判断')),
  };
  return rows.map((r) => `${pad(r.word)}${from[r.from](r)}${r.note ? `\n${' '.repeat(width + 2)}${dim(r.note)}` : ''}`).join('\n');
}

const parseYes = (s: string): boolean | undefined => (/^(y|yes|true|是|对)$/i.test(s.trim()) ? true : /^(n|no|false|不|否|不是)$/i.test(s.trim()) ? false : undefined);

async function doRun(src: Source, p: Program, lang: Lang, tools: Tools, interactive: boolean, json: boolean): Promise<number> {
  let rl: Interface | undefined;
  const steps: object[] = [];
  const line = (s: string) => void (json || console.log(s));
  const r = await run(p, tools, {
    ...(interactive && {
      ask: async (n, text) => {
        rl ??= createInterface({ input: process.stdin, output: process.stdout });
        for (;;) {
          const s = await rl.question(`${text} ${n.t === 'judge' ? say(lang, '(y/n) ', '（是/否）') : ''}`);
          if (n.t === 'look') return s.trim() || null;
          const yes = parseYes(s);
          if (yes !== undefined) return yes;
        }
      },
      act: async (t) => {
        rl ??= createInterface({ input: process.stdin, output: process.stdout });
        await rl.question(`→ ${t.text}  ${dim(say(lang, 'press Enter when done', '做完按回车'))} `);
      },
    }),
    onStep: ({ did, learned }) => {
      if (learned) line(`${dim('?')} ${learned.text} ${cyan(learned.answer)}`);
      if (did) line(`${green('✓')} ${did.text}  ${dim(`(${p.items[did.item].no})`)}`);
      steps.push(did ? { did: did.text, because: p.items[did.item].no, result: did.result } : { learned });
    },
  });
  rl?.close();
  if (json) console.log(JSON.stringify({ steps, stopped: r.stopped ?? null, ...(r.wants && { wants: r.wants }), ...(r.report.unsure.length && { unsure: r.report.unsure.map((u) => u.text) }), ...(r.stopped === 'unsound' && { report: toJson(src, p, r.report, r.conflicts ?? []) }) }, null, 2));
  else if (r.stopped === 'unsound') {
    const n = r.done.length;
    console.log(`${report(src, p, r.report, r.conflicts ?? [], lang)}\n\n${red(n ? say(lang, `Stopped after ${n} ${n > 1 ? 'things' : 'thing'}: settle the text first.`, `做了 ${n} 件事后停下：请先把文字理清楚。`) : say(lang, 'Nothing was done: settle the text first.', '什么也没做：请先把文字理清楚。'))}`);
  }
  else if (r.stopped) console.log(red(say(lang, `Stopped: no tool for “${r.wants}”`, `停在这里：没有工具来做“${r.wants}”`)));
  else {
    const some = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    line(green(say(lang, `Done: ${some(r.done.length, 'thing')}, ${some(r.learned.length, 'question')} asked`, `做完了：${r.done.length} 件事，问了 ${r.learned.length} 个问题`)));
    // 缺了数、该不该做看不出来的，没有做，也得说一声
    for (const u of r.report.unsure) line(`${yellow('?')} ${yellow(u.text)}  ${dim(`(${p.items[u.items[0]].no})`)}`);
  }
  return r.stopped ? 1 : 0;
}

async function repl(src: Source, opts: { ui?: Lang }): Promise<void> {
  let text = src.text;
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: '› ' });
  rl.prompt();
  for await (const line of rl) {
    const s = line.trim();
    if (s) {
      const before = compile(text, opts);
      const next = compile(`${text}\n${s}`, opts);
      const mine = next.problems.filter((x) => x.item >= before.items.length);
      if (mine.length) for (const x of mine) console.log(`${red(x.text)}${(x.readings ?? []).map((y, i) => `\n  ${i + 1}  ${y.text}`).join('')}`);
      else {
        const r = judge(next);
        const old = conflicts(before).length;
        for (const a of r.answers.filter((y) => y.item >= before.items.length)) console.log(cyan(a.text));
        if (next.items.slice(before.items.length).some((x) => x.ast?.t !== 'ask')) {
          text += `\n${s}`;
          for (const c of r.clashes) console.log(red(c.text));
          for (const c of conflicts(next).slice(old)) console.log(`${red(c.text)}\n  ${c.scene}`);
        }
      }
    }
    rl.prompt();
  }
}

async function main(argv: string[]): Promise<number> {
  const { values: v, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: { json: { type: 'boolean' }, lang: { type: 'string' }, in: { type: 'string' }, tools: { type: 'string' }, dry: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } },
  });
  const [cmd, ...rest] = positionals;
  if (v.version) {
    console.log(JSON.parse(asset('package.json')).version);
    return 0;
  }
  if (v.help || !cmd) {
    console.log(HELP);
    return cmd || v.help ? 0 : 2;
  }
  if (v.lang && v.lang !== 'en' && v.lang !== 'zh') throw new Usage('--lang is en or zh');
  const ui = v.lang as Lang | undefined;

  if (cmd === 'mcp') {
    const { serve } = await import('../mcp/server.ts');
    await serve();
    return 0;
  }
  if (cmd === 'ask') {
    const q = rest.pop();
    if (!q || !rest.length) throw new Usage('tractatus ask FILE... "QUESTION"');
    const p = compile(new Source(rest).text, { ui });
    const a = ask(p, q);
    console.log(v.json ? JSON.stringify({ question: q, answer: a.text, ...(a.yes !== undefined && { yes: a.yes }), ...(a.problem && { problem: a.problem.code, readings: a.problem.readings?.map((x) => x.text) }) }, null, 2) : a.text + (a.problem?.readings ?? []).map((x, i) => `\n  ${i + 1}  ${x.text}`).join(''));
    return a.problem ? 1 : 0;
  }
  if (!['check', 'say', 'run', 'words', 'repl'].includes(cmd)) throw new Usage(`no such command: ${cmd}`);

  const src = new Source(rest);
  const p = compile(src.text, { ui });
  const lang = ui ?? major(p);
  if (cmd === 'repl') {
    await repl(src, { ui });
    return 0;
  }
  if (cmd === 'say') {
    const to = v.in;
    if (to !== 'en' && to !== 'zh' && to !== 'logic') throw new Usage('--in is en, zh or logic');
    if (p.problems.length) {
      console.error(report(src, p, judge(p), [], lang));
      return 1;
    }
    if (to === 'logic') {
      const rows = p.items.filter((x) => x.logic).map((x) => `${x.no.padEnd(6)} ${x.id}  ${x.logic}`);
      console.log(v.json ? JSON.stringify(p.items.map((x) => ({ no: x.no, id: x.id, text: x.text, logic: x.logic || undefined })), null, 2) : rows.join('\n'));
    } else console.log(v.json ? JSON.stringify(p.items.map((x) => ({ no: x.no, id: x.id, from: x.text, to: sentence(p, x, to) })), null, 2) : render(p, to).trimEnd());
    const left = to === 'logic' ? [] : unsaid(p, to, lang);
    if (left.length) console.error(left.join('\n'));
    return left.length ? 1 : 0;
  }
  if (cmd === 'words') {
    console.log(v.json ? JSON.stringify(words(p), null, 2) : wordTable(p, lang));
    return 0;
  }
  if (cmd === 'run' && !v.dry) {
    const tools: Tools = v.tools ? (await import(pathToFileURL(resolve(v.tools)).href)).default : {};
    return doRun(src, p, lang, tools, !!process.stdin.isTTY && !v.json, !!v.json);
  }
  const r = judge(p);
  const cs = conflicts(p);
  if (cmd === 'run') {
    const clash = cs.filter(stops);
    const ok = r.ok && !clash.length;
    if (v.json) console.log(JSON.stringify(ok ? toJson(src, p, r, []).todo : toJson(src, p, r, clash), null, 2));
    else console.log(ok ? [...r.todo.map((t) => `→ ${t.text}  (${p.items[t.item].no})`), ...r.unsure.map((u) => `? ${u.text}  (${p.items[u.items[0]].no})`)].join('\n') : report(src, p, r, clash, lang));
    return ok ? 0 : 1;
  }
  console.log(v.json ? JSON.stringify(toJson(src, p, r, cs), null, 2) : report(src, p, r, cs, lang));
  // 合起来不许有的情形只是问一句，不算没过
  return r.ok && !cs.some((c) => c.kind !== 'ruled') ? 0 : 1;
}

main(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (e) => {
    if (!(e instanceof Usage) && (e as { code?: string }).code !== 'ERR_PARSE_ARGS_UNKNOWN_OPTION') throw e;
    console.error(`${(e as Error).message}\n\n${HELP}`);
    process.exitCode = 2;
  },
);

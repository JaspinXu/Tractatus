/**
 * 实验一：同一条规则，大家读出来的是不是一个意思。
 *
 *   node bench/read.ts [每种条件重复几次=3] [只跑名字里有这几个字的模型，别家的结果保留]
 *
 * 每条规则有普通写法一种、Tractatus 写法两种（两种读法各一）。模型只看到规则、情形和问题，回答是或不是。
 * 不告诉它有歧义，也不介绍 Tractatus：那只是一句普通的英文或中文。
 * 结果写进 bench/results/read.json；docs/evidence.md 里的数字由 bench/report.ts 从它算出来。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { compile, judge, render } from '../src/index.ts';
import { json, pool, present, yes } from './models.ts';
import { SENTENCES } from './sentences.ts';

type Lang = 'en' | 'zh';
type Kind = 'plain' | 'a' | 'b';
interface Case { id: string; kind: Kind; rule: string; facts: string; question: string }

const SAY = {
  en: { head: 'Each numbered case below has a rule, some facts and a question. The cases have nothing to do with each other. Apply each rule exactly as written. Whatever is not stated and does not follow from the rule is not so. Answer every question with "yes" or "no". Reply with one JSON object only, from case number to answer, like {"1": "yes", "2": "no"}.', rule: 'Rule', facts: 'Facts', question: 'Question' },
  zh: { head: '下面每个编号的案例有一条规则、一些事实和一个问题。各个案例互不相干。请严格按规则的字面来判断；没有说到、也推不出来的，就不成立。每个问题只回答 "yes" 或 "no"。只回复一个 JSON 对象，从编号到答案，例如 {"1": "yes", "2": "no"}。', rule: '规则', facts: '事实', question: '问题' },
};

/** 一条材料在一种语言里的说法。中文的 Tractatus 由程序译出，不是另写的。 */
function build(s: (typeof SENTENCES)[number], kind: Kind, lang: Lang): Case | null {
  const plain = s.plain[lang];
  if (!plain) return null;
  const rule = kind === 'b' ? s.b : s.a;
  const n = compile(s.words).items.length;
  const p = compile(`${s.words}\n${rule}\n${s.case}\n${s.question}`);
  const q = lang === 'en' ? p : compile(render(p, 'zh'));
  const said = q.items.slice(n).map((x) => x.text);
  const rules = compile(`${s.words}\n${rule}`).items.length - n;
  return { id: s.id, kind, rule: kind === 'plain' ? plain : said.slice(0, rules).join(' '), facts: said.slice(rules, -1).join(' '), question: said.at(-1)! };
}

function shuffle<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const times = Number(process.argv[2] ?? 3);
const only = process.argv[3];
const MODELS = await present(only);
interface Job { model: number; lang: Lang; round: number; set: 'plain' | 'first' | 'second'; cases: Case[] }
const jobs: Job[] = [];
MODELS.forEach((_, model) => {
  for (const lang of ['en', 'zh'] as const) for (let round = 0; round < times; round++) {
    const mix = (kinds: (i: number) => Kind, set: Job['set']) => {
      const cases = SENTENCES.map((s, i) => build(s, kinds(i), lang)).filter((c) => c !== null);
      jobs.push({ model, lang, round, set, cases: shuffle(cases, 7919 * (round + 1) + set.length) });
    };
    mix(() => 'plain', 'plain');
    // 一条规则的两种读法不放在同一批里，免得互相提醒
    mix((i) => ((i + round) % 2 ? 'a' : 'b'), 'first');
    mix((i) => ((i + round) % 2 ? 'b' : 'a'), 'second');
  }
});

const gold = new Map(SENTENCES.flatMap((s) => (['a', 'b'] as const).map((k) => [`${s.id} ${k}`, judge(compile(`${s.words}\n${s[k]}\n${s.case}\n${s.question}`)).answers[0].yes!])));
const byModel = MODELS.map((_, m) => jobs.filter((j) => j.model === m));
interface Results {
  date: string;
  times: number;
  models: { name: string; maker: string }[];
  /** 每条规则的两种读法，各该答什么。 */
  gold: Record<string, boolean>;
  rows: { model: string; lang: Lang; round: number; id: string; kind: Kind; yes: boolean | null }[];
  /** 一次提问写了多少 token（几条规则一起问）。 */
  tokens: { model: string; lang: Lang; set: Job['set']; cases: number; tokens: number }[];
  failed: string[];
}
const FILE = 'bench/results/read.json';
const old: Results | undefined = only && existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : undefined;
const others = <T extends { model: string }>(xs: T[] = []) => xs.filter((x) => !MODELS.some((m) => m.name === x.model));
const rows: Results['rows'] = others(old?.rows);
const tokens: Results['tokens'] = others(old?.tokens);
const failed: string[] = (old?.failed ?? []).filter((f) => !MODELS.some((m) => f.startsWith(m.name)));
await Promise.all(byModel.map(async (mine, m) => {
  const got = await pool(mine, 3, async (j) => {
    const t = SAY[j.lang];
    const prompt = `${t.head}\n\n${j.cases.map((c, i) => `${i + 1}.\n${t.rule}: ${c.rule}\n${t.facts}: ${c.facts}\n${t.question}: ${c.question}`).join('\n\n')}`;
    const r = await MODELS[m].ask(prompt);
    const said = json(r.text);
    if (j.cases.some((_, i) => yes(said[i + 1]) === null)) throw new Error(`unreadable reply: ${r.text.slice(0, 200)}`);
    if (r.tokens) tokens.push({ model: MODELS[m].name, lang: j.lang, set: j.set, cases: j.cases.length, tokens: r.tokens });
    process.stderr.write('.');
    return said;
  });
  got.forEach((r, k) => {
    const j = mine[k];
    if (r instanceof Error) return void failed.push(`${MODELS[m].name} ${j.lang} ${j.set} #${j.round}: ${r.message.slice(0, 200)}`);
    j.cases.forEach((c, i) => rows.push({ model: MODELS[m].name, lang: j.lang, round: j.round, id: c.id, kind: c.kind, yes: yes(r[i + 1]) }));
  });
}));

const out: Results = {
  date: new Date().toISOString().slice(0, 10), times,
  models: [...(old?.models ?? []).filter((x) => !MODELS.some((m) => m.name === x.name)), ...MODELS.map((m) => ({ name: m.name, maker: m.maker }))],
  gold: Object.fromEntries(gold), rows, tokens, failed,
};
mkdirSync('bench/results', { recursive: true });
writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
process.stderr.write(`\n${rows.length} answers, ${failed.length} calls failed\n${failed.join('\n')}\n`);

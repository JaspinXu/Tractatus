/**
 * 实验二：模型只看一页说明，能不能把一段普通的规定写成 Tractatus，并且写对。
 *
 *   node bench/write.ts [每个任务做几次=2] [只跑哪一组：dev 或 held]
 *
 * 两条路，用同一批没给它看过的案例来考：
 *   write   模型写规则 → 编译器报出的问题原样退给它改，最多改 4 次 → 引擎判案例
 *   decide  模型直接读那段规定，自己判案例（对照）
 * 结果写进 bench/results/write.json。
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { compile, conflicts, judge, settle } from '../src/index.ts';
import { json, pool, present, yes, type Model } from './models.ts';
import { TASKS, type Task } from './tasks.ts';

const FIXES = 4;
const SKILL = readFileSync(new URL('../skills/tractatus/SKILL.md', import.meta.url), 'utf8').replace(/^---[\s\S]*?---\s*/, '');

const gold = new Map(TASKS.map((t) => [t.id, judge(compile(`${t.words}\n${t.rules}\n${t.cases}\n${t.questions.join(' ')}`)).answers.map((a) => a.yes!)]));

/** 编译器和矛盾查找器对这份草稿说的话；没有话就是写成了。 */
function complaints(t: Task, draft: string): string[] {
  const own = compile(t.words).items.length;
  const p = compile(`${t.words}\n${draft}`);
  const said = p.problems.map((x) => {
    const readings = x.readings?.map((r) => `\n    - ${r.text}`).join('') ?? '';
    return `${p.items[x.item].text}\n  ${x.text}${readings}`;
  });
  if (said.length) return said;
  if (p.items.length === own) return ['There are no rules yet.'];
  return conflicts(p).map((c) => `${c.items.map((i) => p.items[i].text).join('\n')}\n  ${c.scene} ${c.text}${settle(p, c).map((w) => `\n  If “${p.items[w.wins].text}” wins, the other becomes: ${w.text[p.items[w.item].lang]}`).join('')}`);
}

const clean = (text: string) => text.replace(/^\s*```.*$/gm, '').trim();

async function write(m: Model, t: Task) {
  const zh = t.lang === 'zh';
  const task = `${SKILL}\n\n---\n\nThese words are already defined:\n\n${t.words}\n\nWrite the rules for the policy below in Tractatus${zh ? ', in Chinese' : ''}. Say everything the policy says and nothing it does not. Do not repeat the definitions above; you may define further words if you need them. Do not write any cases or questions. Reply with the sentences only, one to a line.\n\nPolicy: ${t.policy}`;
  let draft = clean((await m.ask(task)).text);
  const first = complaints(t, draft);
  let left = first;
  let fixes = 0;
  while (left.length && fixes < FIXES) {
    fixes++;
    draft = clean((await m.ask(`${task}\n\n---\n\nYour draft:\n\n${draft}\n\nThe checker says:\n\n${left.join('\n\n')}\n\nReply with the whole corrected text, sentences only.`)).text);
    left = complaints(t, draft);
  }
  const answers = left.length ? null : judge(compile(`${t.words}\n${draft}\n${t.cases}\n${t.questions.join(' ')}`)).answers.map((a) => a.yes ?? null);
  return { draft, first: first.length, fixes, left, answers };
}

async function decide(m: Model, t: Task) {
  const zh = t.lang === 'zh';
  const said = json((await m.ask(zh
    ? `下面是一段规定、一些事实和几个问题。请按规定来判断；没有说到、也推不出来的，就不成立。每个问题只回答 "yes" 或 "no"。只回复一个 JSON 对象，从编号到答案，例如 {"1": "yes", "2": "no"}。\n\n规定：${t.policy}\n\n事实：\n${t.cases}\n\n问题：\n${t.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
    : `Below are a policy, some facts and some questions. Apply the policy. Whatever is not stated and does not follow is not so. Answer every question with "yes" or "no". Reply with one JSON object only, from question number to answer, like {"1": "yes", "2": "no"}.\n\nPolicy: ${t.policy}\n\nFacts:\n${t.cases}\n\nQuestions:\n${t.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`)).text);
  const answers = t.questions.map((_, i) => yes(said[i + 1]));
  if (answers.includes(null)) throw new Error('unreadable reply');
  return { answers };
}

const times = Number(process.argv[2] ?? 2);
const tasks = TASKS.filter((t) => !process.argv[3] || t.set === process.argv[3]);
const models = await present();
const rows: object[] = [];
const failed: string[] = [];
await Promise.all(models.map(async (m) => {
  const jobs = Array.from({ length: times }, (_, round) => tasks.flatMap((t) => (['write', 'decide'] as const).map((way) => ({ round, t, way })))).flat();
  const got = await pool(jobs, 5, async (j) => {
    const r = j.way === 'write' ? await write(m, j.t) : await decide(m, j.t);
    process.stderr.write(j.way === 'write' ? 'w' : 'd');
    return r;
  });
  got.forEach((r, i) => {
    const { t, way, round } = jobs[i];
    if (r instanceof Error) return void failed.push(`${m.name} ${t.id} ${way} #${round}: ${r.message.slice(0, 200)}`);
    const right = r.answers?.filter((a, k) => a === gold.get(t.id)![k]).length ?? 0;
    rows.push({ model: m.name, task: t.id, set: t.set, round, way, right, of: t.questions.length, ...r });
  });
}));
mkdirSync('bench/results', { recursive: true });
writeFileSync('bench/results/write.json', `${JSON.stringify({ date: new Date().toLocaleDateString('sv'), times, fixes: FIXES, models: models.map((m) => ({ name: m.name, maker: m.maker })), gold: Object.fromEntries(gold), rows, failed }, null, 1)}\n`);
process.stderr.write(`\n${rows.length} results, ${failed.length} failed\n${failed.join('\n')}\n`);

/**
 * 把 bench/results/ 里的结果算成数字，写进 docs/evidence.md 和两份 README 里标着 <!-- 名字 --> 的地方：npm run evidence
 * 数字只从这里来，不手填；test/evidence.test.ts 核对文档没有过期。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compile } from '../src/index.ts';
import { SENTENCES } from './sentences.ts';

type Lang = 'en' | 'zh';
interface Read {
  date: string;
  times: number;
  models: { name: string; maker: string }[];
  gold: Record<string, boolean>;
  rows: { model: string; lang: Lang; round: number; id: string; kind: 'plain' | 'a' | 'b'; yes: boolean | null }[];
  tokens: { model: string; lang: Lang; set: string; cases: number; tokens: number }[];
}
interface Write {
  date: string;
  times: number;
  fixes: number;
  models: { name: string; maker: string }[];
  rows: { model: string; task: string; set: 'dev' | 'held'; round: number; way: 'write' | 'decide'; right: number; of: number; first?: number; fixes?: number; left?: string[] }[];
}
const load = <T>(f: string): T | undefined => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : undefined);
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
/** “四个模型一致”这种话里用的中文数字。 */
const han = (n: number) => '零一二三四五六七八九十'[n] ?? String(n);

function reading(r: Read) {
  const plain = r.rows.filter((x) => x.kind === 'plain');
  const said = r.rows.filter((x) => x.kind !== 'plain');
  const right = (x: Read['rows'][number]) => x.yes === r.gold[`${x.id} ${x.kind}`];
  const ids = (l: Lang) => SENTENCES.filter((s) => s.plain[l]).map((s) => s.id);
  const of = (id: string, lang: Lang, model?: string) => plain.filter((x) => x.id === id && x.lang === lang && (!model || x.model === model));
  const split = (l: Lang) => ids(l).filter((id) => new Set(of(id, l).map((x) => x.yes)).size > 1);
  const most = (id: string, l: Lang, m: string) => {
    const xs = of(id, l, m);
    return xs.filter((x) => x.yes).length * 2 > xs.length;
  };
  const both = ids('zh').flatMap((id) => r.models.map((m) => ({ id, m: m.name })));
  const flips = both.filter(({ id, m }) => most(id, 'en', m) !== most(id, 'zh', m));
  const cost = (model: string, kind: 'plain' | 'said') => {
    const xs = r.tokens.filter((t) => t.model === model && (t.set === 'plain') === (kind === 'plain'));
    return xs.length ? sum(xs, (x) => x.tokens) / sum(xs, (x) => x.cases) : undefined;
  };
  const costs = r.models.map((m) => ({ name: m.name, plain: cost(m.name, 'plain'), said: cost(m.name, 'said') })).filter((x) => x.plain && x.said) as { name: string; plain: number; said: number }[];
  return { plain, said, right, ids, of, split, flips, both, costs, good: said.filter(right).length };
}

function writing(w: Write) {
  const pick = (way: 'write' | 'decide', set?: 'dev' | 'held', model?: string) => w.rows.filter((x) => x.way === way && (!set || x.set === set) && (!model || x.model === model));
  const whole = (xs: Write['rows']) => xs.filter((x) => x.right === x.of).length;
  const done = (xs: Write['rows']) => xs.filter((x) => !x.left?.length).length;
  return { pick, whole, done };
}

/** README 里的小测验：人人都写的三句话，点开看各家模型读成了什么。a 在前，画成绿方块；b 在后，画成橙圆点，和配图一样。 */
const QUIZ: Record<Lang, { id: string; ask: string; yes: string; no: string; more?: string }[]> = {
  zh: [
    { id: 'between', ask: '你的订单正好 200 新元，打折吗？', yes: '打折', no: '不打折' },
    { id: 'voucher', ask: '小安推荐了小博，小博下了单。券是小安的吗？', yes: '是', no: '不是' },
    { id: 'deadline', ask: '你 3 月 31 日当天交的，有效吗？', yes: '有效', no: '无效', more: '同一条规则用英文写（{en}），{tally}。' },
  ],
  en: [
    { id: 'biweekly', ask: 'Your last report was 10 days ago. Is this one on time?', yes: 'on time', no: 'late' },
    { id: 'between', ask: 'Yours comes to exactly 200 SGD. Is it discounted?', yes: 'discounted', no: 'not discounted' },
    { id: 'deadline', ask: 'You file on 31 March itself. Is it valid?', yes: 'valid', no: 'not valid', more: 'Then the same rule was put to them in Chinese ({zh}): {tally}.' },
  ],
};
/** 两种意思各用 Tractatus 说一遍；中文版由编译器译过去。 */
const said = (s: (typeof SENTENCES)[number], text: string, lang: Lang): string => {
  const p = compile(`${s.words}\n${text}`);
  return p.say(p.items.at(-1)!, lang);
};
function quiz(lang: Lang, x: ReturnType<typeof reading>, models: number, times: number): string {
  return QUIZ[lang].map(({ id, ask, yes, no, more }, i) => {
    const s = SENTENCES.find((y) => y.id === id)!;
    const votes = (l: Lang) => [true, false].map((v) => x.of(id, l).filter((y) => y.yes === v).length);
    const [y, n] = votes(lang);
    const other = votes(lang === 'zh' ? 'en' : 'zh');
    // 18 次全说有效；5 次说有效，13 次说无效
    const tally = ([a, b]: number[]) => (lang === 'zh'
      ? !b ? `${a} 次全说${yes}` : `${a} 次说${yes}，${b} 次说${no}`
      : !b ? `all ${a} said ${yes}` : `${a} said ${yes}, ${b} said ${no}`);
    const count = lang === 'zh' ? `${han(models)}个模型各答${han(times)}遍：${tally([y, n])}。` : `${models} models, asked ${times} times each: ${tally([y, n])}.`;
    const plus = more ? ` ${more.replace('{en}', s.plain.en).replace('{zh}', s.plain.zh ?? '').replace('{tally}', tally(other))}` : '';
    const both = lang === 'zh' ? '用 Tractatus 写，就得说定是哪一种：' : 'In Tractatus you have to say which one you mean:';
    const line = lang === 'zh' ? `${'一二三'[i]}、${s.plain.zh}` : `${i + 1}. ${s.plain.en}`;
    return `<details>\n<summary><b>${line}</b> ${ask}</summary>\n<br>\n\n${'🟩'.repeat(y)}${'🟠'.repeat(n)}\n\n${count}${lang === 'zh' ? plus.trimStart() : plus}\n\n${both}\n\n- 🟩 ${said(s, s.a, lang)}\n- 🟠 ${said(s, s.b, lang)}\n\n</details>`;
  }).join('\n\n');
}

export function fragments(): Record<string, string> {
  const out: Record<string, string> = {};
  const r = load<Read>('bench/results/read.json');
  if (r) {
    const x = reading(r);
    const n = r.models.length;
    const [lo, hi] = [Math.min(...x.costs.map((c) => c.plain / c.said)), Math.max(...x.costs.map((c) => c.plain / c.said))].map((v) => Math.round(v));
    out['read-zh'] = `每条规则都有两种读法，${han(n)}个模型各读 ${r.times} 遍。左边是人们平时的写法：中文 ${x.ids('zh').length} 条里有 ${x.split('zh').length} 条、英文 ${x.ids('en').length} 条里有 ${x.split('en').length} 条，被读成了不止一种意思；同一个模型读同一条规则，换一种语言，${x.both.length} 次里有 ${x.flips.length} 次读法就变了。右边把两种意思分别用 Tractatus 说出来，没有向模型介绍过这门语言：${x.said.length} 次读对 ${x.good} 次（${pct(x.good, x.said.length)}）。`;
    out['read-en'] = `Each rule has two readings, and ${n} models read it ${r.times} times each. On the left is how people normally write it: ${x.split('en').length} of ${x.ids('en').length} rules in English and ${x.split('zh').length} of ${x.ids('zh').length} in Chinese were read in more than one way, and when the same model met the same rule in the other language, its reading changed ${x.flips.length} times out of ${x.both.length}. On the right the two meanings are said in Tractatus, with no introduction to the language: ${x.good} of ${x.said.length} readings were right (${pct(x.good, x.said.length)}).`;
    if (x.costs.length) {
      out['cost-zh'] = `含糊还费钱：在能报出用量的${han(x.costs.length)}个模型上，读平时的写法所写的 token 是读 Tractatus 的 ${lo}–${hi} 倍，多出来的都是没有露面的思考。`;
      out['cost-en'] = `Vagueness also costs money: the ${x.costs.length} models that report their usage wrote ${lo} to ${hi} times as many tokens per rule on the ordinary wording, all of the difference being hidden thinking.`;
      out['cost-table'] = table(['模型', '平时的写法', 'Tractatus', '倍数'], x.costs.map((c) => [c.name, Math.round(c.plain), Math.round(c.said), (c.plain / c.said).toFixed(1)]));
    }
    out['quiz-zh'] = quiz('zh', x, n, r.times);
    out['quiz-en'] = quiz('en', x, n, r.times);
    out['read-table'] = table(
      ['模型', '英文读对', '中文读对', '平时的写法：英文中途变过读法的', '中文中途变过读法的'],
      r.models.map((m) => {
        const cell = (l: Lang) => {
          const xs = x.said.filter((y) => y.model === m.name && y.lang === l);
          return `${xs.filter(x.right).length}/${xs.length}`;
        };
        const wavers = (l: Lang) => `${x.ids(l).filter((id) => new Set(x.of(id, l, m.name).map((y) => y.yes)).size > 1).length}/${x.ids(l).length} 条`;
        return [m.name, cell('en'), cell('zh'), wavers('en'), wavers('zh')];
      }),
    );
    out['read-rules'] = SENTENCES.map((s) => {
      const share = (l: Lang) => (s.plain[l] ? `${x.of(s.id, l).filter((y) => y.yes).length}:${x.of(s.id, l).filter((y) => !y.yes).length}` : '—');
      return `- **${s.plain.en}**${s.plain.zh ? ` ${s.plain.zh}` : ''}\n  - 第一种：${s.a.replace(/\n/g, ' ')}\n  - 第二种：${s.b.replace(/\n/g, ' ')}\n  - 读成第一种和第二种的次数：英文 ${share('en')}，中文 ${share('zh')}`;
    }).join('\n');
  }
  const w = load<Write>('bench/results/write.json');
  if (w) {
    const x = writing(w);
    const row = (name: string, set: 'dev' | 'held', model?: string) => {
      const [a, d] = [x.pick('write', set, model), x.pick('decide', set, model)];
      return [name, `${a.filter((y) => y.first === 0).length}/${a.length}`, `${x.done(a)}/${a.length}`, `${x.whole(a)}/${a.length}`, `${x.whole(d)}/${d.length}`];
    };
    const head = ['模型', '一次写成', `改过之后写成（至多改 ${w.fixes} 次）`, '写成且全部判对', '对照：直接判断，全部判对'];
    for (const set of ['held', 'dev'] as const) if (x.pick('write', set).length) out[`write-${set}`] = table(head, [...w.models.map((m) => row(m.name, set, m.name)), row('**合计**', set)]);
    const a = x.pick('write', 'held');
    const d = x.pick('decide', 'held');
    if (a.length) {
      const ok = a.filter((y) => !y.left?.length);
      out['write-zh'] = `模型大多写得来：只看一页说明，把六段没见过的规定写成 Tractatus，编译器报错就照着改，${a.length} 份里写成了 ${ok.length} 份，其中 ${x.whole(ok)} 份在所有案例上都判对。写下来并不会判得更准：同样的模型不写，直接照规定判，${d.length} 份里 ${x.whole(d)} 份全对。写下来，换来的是谁判都一样，打架的规则事先就知道，每个答案都说得出依据。`;
      out['write-en'] = `Most models can write it, too. Given one page of instructions and six policies they had not seen, and correcting themselves from the compiler's messages, they finished ${ok.length} of ${a.length} texts; ${x.whole(ok)} of those decided every test case correctly. Writing it down does not make them judge better: working straight from the policy, the same models got every case right ${x.whole(d)} times out of ${d.length}. What it buys is one answer whoever judges, clashes found before the rules are used, and a reason for every answer.`;
      const all = x.pick('write');
      const every = all.filter((y) => !y.left?.length);
      out['done-zh'] = `两组合起来，写成的 ${every.length} 份里 ${x.whole(every)} 份全部判对，没写成的 ${all.length - every.length} 份被挡在门外，没有变成悄悄出错的规则。`;
      out['decide-zh'] = `对照：让同样的模型不写 Tractatus，直接读规定判案例，${d.length} 份里有 ${x.whole(d)} 份全对。`;
    }
  }
  return out;
}

/** 把 <!-- 名字 --> 和 <!-- / --> 之间的文字换成算出来的。自成一段的，标记要单独占一行，不然 GitHub 把整行当成 HTML，几段会连成一段。 */
export function fill(text: string, f = fragments()): string {
  return text.replace(/<!-- ([\w-]+) -->[\s\S]*?<!-- \/ -->/g, (old, name: string) => {
    if (!(name in f)) return old;
    const block = f[name].includes('\n') || old.includes('-->\n');
    return block ? `<!-- ${name} -->\n${f[name]}\n<!-- / -->` : `<!-- ${name} -->${f[name]}<!-- / -->`;
  });
}
export const PAGES = ['docs/evidence.md', 'README.md', 'README.en.md'];

if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const p of PAGES) if (existsSync(p)) writeFileSync(p, fill(readFileSync(p, 'utf8')));

/**
 * 把 bench/results/ 里的结果算成数字，写进 docs/evidence.md 和两份 README 里标着 <!-- 名字 --> 的地方：npm run evidence
 * 数字只从这里来，不手填；README 里“编译器怎么说”的那几处，也由编译器当场说出来。test/evidence.test.ts 核对文档没有过期。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compile, conflicts, judge } from '../src/index.ts';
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
const en = (n: number) => ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] ?? String(n);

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

/** README 里的小测验：人人都写的三句话，点开看各家模型读成了什么，编译器又怎么说。a 在前，画成绿方块；b 在后，画成橙圆点，和配图一样。 */
const QUIZ: Record<Lang, { id: string; ask: string; yes: string; no: string; more?: string }[]> = {
  zh: [
    { id: 'between', ask: '你的订单正好 200 新元，打折吗？', yes: '打折', no: '不打折' },
    { id: 'voucher', ask: '小安推荐了小博，小博下了单。券是小安的吗？', yes: '是', no: '不是' },
    { id: 'deadline', ask: '你 3 月 31 日当天交的，有效吗？', yes: '有效', no: '无效', more: '同一条规则用英文写（{en}），{tally}。' },
  ],
  en: [
    { id: 'biweekly', ask: 'Your last report was 10 days ago. Is this one on time?', yes: 'on time', no: 'late' },
    { id: 'between', ask: 'Yours comes to exactly 200 SGD. Is it discounted?', yes: 'discounted', no: 'not discounted' },
    { id: 'deadline', ask: 'You file on 31 March itself. Is it valid?', yes: 'valid', no: 'not valid', more: 'Put to the same models in Chinese, the same rule came out valid {y} times and not valid {n} times.' },
  ],
};
/** 句子里用到、实验的词典里却没有的词：先补上，编译器才说得到要紧处。 */
const ALSO: Record<string, string> = { biweekly: 'A report can be due.', deadline: 'A person is a kind of thing. = 人员是一种事物。\nA person can file a claim. = 人员可以提交申请。' };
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
    const count = lang === 'zh' ? `${han(models)}个模型各答${han(times)}遍：${tally([y, n])}。` : `${en(models)} models, asked ${en(times).toLowerCase()} times each: ${tally([y, n])}.`;
    const plus = more ? ` ${more.replace('{en}', s.plain.en).replace('{zh}', s.plain.zh ?? '').replace('{tally}', tally(other)).replace('{y}', String(other[0])).replace('{n}', String(other[1]))}` : '';
    const p = compile(`${s.words}\n${ALSO[id] ?? ''}\n${s.plain[lang]}`, { ui: lang });
    const back = p.tell(p.problems.find((q) => q.item === p.items.length - 1)!, lang);
    const [asks, both] = lang === 'zh' ? ['Tractatus 不替你猜，它问回来：', '说定了，就是这两句里的一句：'] : ['Tractatus does not guess. It answers with a question:', 'Once that is settled, it is one of these two:'];
    const line = lang === 'zh' ? `${'一二三'[i]}、${s.plain.zh}` : `${i + 1}. ${s.plain.en}`;
    return `<details>\n<summary><b>${line}</b> ${ask}</summary>\n<br>\n\n${'🟩'.repeat(y)}${'🟠'.repeat(n)}\n\n${count}${lang === 'zh' ? plus.trimStart() : plus}\n\n${asks}\n\n> ${back}\n\n${both}\n\n- 🟩 ${said(s, s.a, lang)}\n- 🟠 ${said(s, s.b, lang)}\n\n</details>`;
  }).join('\n\n');
}

/** 头图里排队的六位，说了什么，编译器怎么答：examples/door-draft.tract 里挑出来的句子。 */
const DOOR: { face: string; who: Record<Lang, string>; does?: Record<Lang, string>; says: Record<Lang, string[]> }[] = [
  { face: 'singer', who: { zh: '唱情歌的', en: 'The crooner' }, does: { zh: '', en: ' of “Everybody Loves Somebody”' }, says: { zh: ['1.3'], en: ['1.4'] } },
  { face: 'spear', who: { zh: '卖矛又卖盾的', en: 'The man with spears and shields' }, says: { zh: ['2.6', '2.7'], en: ['2.6', '2.7'] } },
  { face: 'barber', who: { zh: '罗素的理发师费加罗', en: 'Figaro, Russell’s barber' }, does: { zh: '，谁不给自己刮胡子，他就给谁刮', en: ', who shaves everyone who does not shave himself' }, says: { zh: ['3.4'], en: ['3.4'] } },
  { face: 'horse', who: { zh: '公孙龙的白马', en: 'Gongsun Long’s white horse' }, says: { zh: ['4.3'], en: ['4.4'] } },
  { face: 'socrates', who: { zh: '苏格拉底', en: 'Socrates' }, says: { zh: ['5.2', '5.3', '5.4'], en: ['5.2', '5.3', '5.4'] } },
  { face: 'ladder', who: { zh: '扛梯子的', en: 'The man with the ladder' }, says: { zh: ['6.1'], en: ['6.2'] } },
];
function door(lang: Lang): string {
  const p = compile(readFileSync('examples/door-draft.tract', 'utf8'), { ui: lang });
  const r = judge(p, { lang });
  const clashes = conflicts(p, lang);
  const at = (no: string) => p.items.findIndex((x) => x.no === no);
  const own = (i: number) => (p.items[i].link?.lang === lang ? p.items[i].link!.text : p.items[i].text);
  // 长的有删节：后面怎么改、有哪几种读法，和句子的编号，这里都不抄
  const short = (s: string) => s.replace(/（第 [\d.、]+ 句）| \(sentences? [\d., ]+\)/g, '').replace(lang === 'zh' ? /(?:请写成你要说的|：“[^”]*……).*$/s : /(?: Say the one you mean|: “[^”]*…).*$/s, '').replace(/([^。？.?])$/, lang === 'zh' ? '$1。' : '$1.');
  const rows = DOOR.map(({ face, who, does, says }) => {
    const items = says[lang].map(at);
    const x = r.problems.find((q) => items.includes(q.item));
    const c = clashes.find((q) => items.every((i) => q.items.includes(i)));
    const a = r.answers.find((q) => items.includes(q.item));
    const reply = x ? `✗ <code>${x.ref}</code> ${short(x.text)}` : c ? `⚡ ${lang === 'zh' ? '会撞上：' : 'These clash: '}${lang === 'zh' ? c.text : c.text[0].toLowerCase() + c.text.slice(1)}` : `✓ ${a!.text}`;
    const quote = items.map(own).join(lang === 'zh' ? '' : ' ');
    return `<tr>\n<td width="104"><img src="docs/media/door-${face}.webp" width="84" alt=""></td>\n<td><b>${who[lang]}</b>${does?.[lang] ?? ''}${lang === 'zh' ? '：' : ': '}${quote}<br>${reply}</td>\n</tr>`;
  });
  return `<table>\n${rows.join('\n')}\n</table>`;
}

export function fragments(): Record<string, string> {
  const out: Record<string, string> = { 'door-zh': door('zh'), 'door-en': door('en') };
  const r = load<Read>('bench/results/read.json');
  if (r) {
    const x = reading(r);
    const n = r.models.length;
    const [lo, hi] = [Math.min(...x.costs.map((c) => c.plain / c.said)), Math.max(...x.costs.map((c) => c.plain / c.said))].map((v) => Math.round(v));
    out['read-zh'] = `每条规则都有两种读法，${han(n)}个模型各读 ${r.times} 遍。左边是人们平时的写法：中文 ${x.ids('zh').length} 条里有 ${x.split('zh').length} 条、英文 ${x.ids('en').length} 条里有 ${x.split('en').length} 条，被读成了不止一种意思；同一个模型读同一条规则，换一种语言，${x.both.length} 次里有 ${x.flips.length} 次读法就变了。右边把两种意思分别用 Tractatus 说出来，没有向模型介绍过这门语言：${x.said.length} 次读对 ${x.good} 次（${pct(x.good, x.said.length)}）。`;
    if (x.costs.length) {
      out['cost-zh'] = `含糊还费钱：在能报出用量的${han(x.costs.length)}个模型上，读平时的写法所写的 token 是读 Tractatus 的 ${lo}–${hi} 倍，多出来的都是没有露面的思考。`;
      out['cost-table'] = table(['模型', '平时的写法', 'Tractatus', '倍数'], x.costs.map((c) => [c.name, Math.round(c.plain), Math.round(c.said), (c.plain / c.said).toFixed(1)]));
    }
    out['sum-zh'] = [
      `- **平时的写法，读法不一。** ${han(n)}个模型各读${han(r.times)}遍：中文 ${x.ids('zh').length} 条规则里有 ${x.split('zh').length} 条、英文 ${x.ids('en').length} 条里有 ${x.split('en').length} 条，被读成了不止一种意思。同一个模型读同一条规则，换一种语言，${x.both.length} 次里有 ${x.flips.length} 次读法就变了。`,
      `- **用 Tractatus 写，读法一致。** 没有向模型介绍过这门语言，${x.said.length} 次读对 ${x.good} 次（${pct(x.good, x.said.length)}）。`,
      `- **含糊还费钱。** 读这些有两说的写法，模型写出的 token 是读 Tractatus 的 ${lo}–${hi} 倍，多出来的都是没有露面的思考（在能报出用量的${han(x.costs.length)}个模型上）。`,
    ].join('\n');
    out['sum-en'] = [
      `- **Ordinary wording is read in different ways.** ${en(n)} models read each rule ${en(r.times).toLowerCase()} times: ${x.split('en').length} of ${x.ids('en').length} rules in English and ${x.split('zh').length} of ${x.ids('zh').length} in Chinese were read in more than one way. When the same model met the same rule in the other language, its reading changed ${x.flips.length} times out of ${x.both.length}.`,
      `- **Said in Tractatus, it is read one way.** With no introduction to the language, ${x.good} of ${x.said.length} readings were right (${pct(x.good, x.said.length)}).`,
      `- **Vagueness costs money.** On these ambiguous wordings the models wrote ${lo} to ${hi} times as many tokens, all of the difference being hidden thinking (on the ${en(x.costs.length).toLowerCase()} models that report their usage).`,
    ].join('\n');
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
      out['sum-zh'] += `\n- **模型也写得来。** 只看一页说明，把六段没见过的规定写成 Tractatus，报错就照着改：${d.length > a.length ? `${d.length} 份里有 ${d.length - a.length} 份中途断了线，其余 ` : ''}${a.length} 份写成 ${ok.length} 份，其中 ${x.whole(ok)} 份在所有案例上判对。写下来并不会判得更准：同样的模型不写，直接照规定判，${d.length} 份里 ${x.whole(d)} 份全对。换来的是谁判都一样，打架的规则事先就知道，每个答案都说得出依据。`;
      out['sum-en'] += `\n- **Models can write it, too.** Given one page of instructions and six policies they had not seen, and correcting themselves from the compiler's messages, they finished ${ok.length} of ${a.length} texts${d.length > a.length ? ` (${en(d.length - a.length).toLowerCase()} more run broke off)` : ''}, and ${x.whole(ok)} of those decided every test case correctly. Writing it down does not make them judge better: working straight from the policy, they got every case right ${x.whole(d)} times out of ${d.length}. What it buys is one answer whoever judges, clashes found beforehand, and a reason for every answer.`;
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

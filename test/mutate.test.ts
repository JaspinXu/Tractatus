/**
 * 拿真话改词：随机造句（generate.ts）只造得出它会造的句式，从没造过的，跑多少万句都是绿的。
 * 这里反过来，从写好的句子出发，随机换掉限定词、连词、名字、比较，或者把两句的条件和结论拼在一起。
 * 收下的，两种语言都要说得出，说完读回来还是同一个意思；说不清的，列出来的每种读法自己都得站得住。
 *
 * 后两项不看译文，拿一句话和它自己的另一种摆法比：两个结论并在一句里，和分开说两句是一回事；两个条件调个先后，也是一回事。
 * “……，则小安不得推荐某会员，且 O2 延误”曾经让 O2 延误平白多出一个前提，译过去再读回来是看不出这种错的。
 *
 * 平时跑一小批；MUTATE=20000 SEED=7 跑久一点。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, conflicts, judge } from '../src/index.ts';
import { PAIRS } from './pairs.ts';
import { FINE, READINGS, REFUSED } from './refused.ts';
import { WORDS } from './words.ts';

const N = Number(process.env.MUTATE ?? 900);
type Lang = 'en' | 'zh';

const HAN = /\p{Script=Han}/u;
const ALL = [...PAIRS.flat(), ...READINGS.flatMap(([text, rs]) => [text, ...rs]), ...FINE.flat(), ...REFUSED.map(([text]) => text)].filter((x) => x.length < 170 && !x.includes('\n') && !x.includes(' = '));
const LINES: Record<Lang, string[]> = { en: ALL.filter((x) => !HAN.test(x)), zh: ALL.filter((x) => HAN.test(x)) };

/** 每一行里的词可以互相换。 */
const SWAPS: Record<Lang, string[][]> = {
  en: [
    ['a', 'an', 'the', 'every', 'any', 'no', 'at least 1', 'at least 2', 'at most 2', 'exactly 1', 'more than 2', 'fewer than 3', 'all', 'not every'],
    ['and', 'or', ', and', ', or', 'and not', 'nor'],
    ['is', 'is not', 'must be', 'must not be', 'may be', 'are', 'are not'],
    ['is at least', 'is at most', 'is more than', 'is less than', 'is', 'is not', 'must be at most', 'must not exceed', 'must be at least'],
    ['does not', 'must', 'must not', 'may', 'do not', 'must not both', ''],
    ['Ann', 'Bob', 'Ann and Bob', 'Ann or Bob', 'both Ann and Bob', 'neither Ann nor Bob', 'a customer', 'a member', 'a member or a gold customer', 'every customer', 'no customer', 'any customer', 'the customer', "O1's buyer", 'the buyer of an order', 'customer A', 'members', 'a gold customer'],
    ['O1', 'O2', 'O1 and O2', 'O1 or O2', 'an order', 'every order', 'no order', 'any order', 'the order', 'at least 2 orders', 'at most 1 order', 'exactly 1 order', 'late orders', 'a late order or a damaged order', 'all the orders', 'the orders that Ann places', 'order A'],
    ['late', 'damaged', 'refundable', 'late and damaged', 'late or damaged', 'both late and damaged', 'neither late nor damaged', 'not late'],
    ['that', 'who', 'which', 'whose total is at least 5 SGD and that', 'that is late and that'],
    ['places', 'refers', 'does not place', 'does not refer', 'place', 'refer'],
    ['5 SGD', '100 SGD', "O1's total", "the order's total", '10% of the total of O1', "O1's total + 5 SGD", 'the sum of the totals of O1 and O2'],
  ],
  zh: [
    ['某', '某个', '该', '每个', '任何', '所有', '全部', '至少 1 个', '至少 2 个', '至多 2 个', '恰好 1 个', '超过 2 个', '一个', ''],
    ['且', '或', '，且', '，或', '和', '或是', '且不', '或没有'],
    ['是', '不是', '必须是', '不得是', '都是', '都不是', '都必须是', '都不得是'],
    ['超过', '不超过', '低于', '不低于', '是', '不是', '必须超过', '不得超过', '都不得低于', '必须不低于'],
    ['没有', '不', '必须', '不得', '都', '都没有', '都必须', '都不得', ''],
    ['小安', 'Bob', '小安和 Bob', '小安或 Bob', '某顾客', '某会员', '某会员或某黄金顾客', '每个顾客', '任何顾客', '没有顾客', '没有任何顾客', '该顾客', 'O1 的买家', '某订单的买家', '顾客甲', '会员', '会员或黄金顾客', '小安和 Bob 都'],
    ['O1', 'O2', 'O1 和 O2', 'O1 或 O2', '某订单', '每个订单', '任何订单', '该订单', '至少 2 个订单', '至多 1 个订单', '恰好 1 个订单', '延误的订单', '某延误的订单或某损坏的订单', '所有订单', '小安提交的订单', '订单甲', '订单'],
    ['延误', '是损坏的', '是可退款的', '延误且是损坏的', '延误或是损坏的', '既延误又是损坏的', '没有延误', '不是损坏的'],
    ['延误的', '损坏的', '小安提交的', '延误的或损坏的', '损坏的且延误的', '总额超过 5 新元的', '不是损坏的', '没有延误的', '该顾客提交的', '每个顾客都提交的'],
    ['提交', '推荐', '没有提交', '没有推荐'],
    ['5 新元', '100 新元', 'O1 的总额', '该订单的总额', 'O1 的总额的 10%', 'O1 的总额 + 5 新元', 'O1 和 O2 的总额之和'],
  ],
};
/** 自己说不死、当不了事实，可作为一种读法列出来没有错。列的时候后面会写明缘故（open）。 */
const OPEN = new Set(['needs-name', 'names-settle', 'or-claim', 'bound-claim', 'bound-count', 'kind-claim', 'needs-itself']);

let seed = Number(process.env.SEED ?? 1) * 7919 + 13;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 8) % n; };
const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)];

function mutate(lang: Lang): string {
  const words = SWAPS[lang].flatMap((row, k) => row.filter(Boolean).map((w) => ({ w, k }))).sort((a, b) => b.w.length - a.w.length);
  const row = new Map(words.map(({ w, k }) => [w, k]));
  const found = new RegExp(words.map(({ w }) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).map((w) => (lang === 'en' ? `\\b${w}(?!\\w)` : w)).join('|'), 'g');
  const cut = (x: string) => (lang === 'en' ? /^(If .*?),? then (.*)$/ : /^(如果.*?)，则(.*)$/).exec(x);
  const join = (a: string, b: string) => (lang === 'en' ? `${a}, then ${b}` : `${a}，则${b}`);
  const bare = (x: string) => x.replace(/[.。?？]$/, '');
  const stop = lang === 'en' ? '.' : '。';
  let text = pick(LINES[lang]);
  for (let k = 1 + rnd(3); k > 0; k--) {
    if (rnd(100) < 22) {
      const other = pick(LINES[lang]);
      const [a, b] = [cut(text), cut(other)];
      switch (rnd(3)) {
        case 0: if (a && b) text = join(a[1], b[2]); break;
        case 1: if (b && !/[?？]$/.test(text)) text = `${join(b[1], bare(a ? a[2] : text))}${stop}`; break;
        default: if (b && !/unless|除非|[?？]$/.test(text)) text = lang === 'en' ? `${bare(text)}, unless ${b[1].slice(3)}.` : `${bare(text)}，除非${b[1].slice(2)}。`;
      }
      continue;
    }
    const hits = [...text.matchAll(found)];
    if (!hits.length) break;
    const h = pick(hits);
    text = text.slice(0, h.index) + pick(SWAPS[lang][row.get(h[0])!]) + text.slice(h.index + h[0].length);
  }
  text = text.replace(/ {2,}/g, ' ').replace(/ ,/g, ',').trim();
  return lang === 'zh' ? text : text[0].toUpperCase() + text.slice(1).replace(/\ba (?=[aeiou])/g, 'an ').replace(/\ban (?=[^aeiou])/g, 'a ');
}

const SIGNS = '有一种读法只写得成逻辑记号';
/** 崩了也是一种不对：说出是哪一句。 */
const crash = (e: unknown) => `崩了：${(e as Error).stack?.split('\n').slice(0, 3).join(' ')}`;
/** 一句话站不站得住；站不住就说出哪里不对。 */
function wrong(text: string): string | undefined {
  try {
    return faulty(text);
  } catch (e) {
    return crash(e);
  }
}
function faulty(text: string): string | undefined {
  const p = compile(`${WORDS}\n${text}`);
  const mine = p.items.at(-1)!;
  const q = p.problems[0];
  if (!q) {
    judge(p);
    conflicts(p);
    for (const lang of ['en', 'zh'] as const) {
      let said: string;
      try {
        said = p.say(mine, lang);
      } catch (e) {
        return `${lang} 说不出来：${(e as Error).message}`;
      }
      const back = compile(`${WORDS}\n${said}`);
      if (back.problems.length) return `${lang} 说出来的读不懂：${said} — ${back.problems[0].text}`;
      if (back.items.at(-1)!.id !== mine.id) return `${lang} 说出来就变了：${said}`;
    }
    return undefined;
  }
  for (const lang of ['en', 'zh'] as const) if (/undefined|\[object|NaN/.test(p.tell(q, lang))) return `诊断里漏了东西：${p.tell(q, lang)}`;
  const ids = new Set<string>();
  for (const r of q.readings ?? []) for (const lang of ['en', 'zh'] as const) {
    if (/[∀∃¬□]/.test(r[lang])) return `${lang} ${SIGNS}：${r[lang]}`;
    const back = compile(`${WORDS}\n${r[lang]}`);
    const bad = back.problems.find((x) => !OPEN.has(x.code));
    if (bad && !r.open) return `${lang} 列出的读法自己站不住：${r[lang]} — ${bad.text}`;
    if (!bad && !r.open) ids.add(back.items.at(-1)!.id!);
  }
  const closed = (q.readings ?? []).filter((r) => !r.open).length;
  return ids.size === closed ? undefined : `列出的读法有重的，或者两种语言对不上：${(q.readings ?? []).map((r) => r.en).join(' | ')}`;
}

for (const lang of ['en', 'zh'] as const) {
  test(`${lang}：${N} 句改过词的真话，收下的都译得出也译得回`, () => {
    const met = new Set<string>();
    const bad: string[] = [];
    // 退回的句子，有的读法一句话说不出来，先用记号写着（网页上也这样注明）。只许是极少数
    const signs: string[] = [];
    let taken = 0;
    while (met.size < N) {
      const text = mutate(lang);
      if (met.has(text)) continue;
      met.add(text);
      const why = wrong(text);
      if (why) (why.includes(SIGNS) ? signs : bad).push(`${text}\n    ${why}`);
      else taken++;
    }
    assert.ok(signs.length <= 1 + N / 1000, signs.join('\n'));
    assert.deepEqual(bad.slice(0, 40), [], `${bad.length} 句不对`);
    assert.ok(taken > N / 20);
  });
}

/** 从句子里拆出来的条件和结论。 */
const HALVES = Object.fromEntries((['en', 'zh'] as const).map((lang) => {
  const both = LINES[lang].map((x) => (lang === 'en' ? /^If ([^,]*), then ([^,]*)\.$/ : /^如果([^，]*)，则([^，]*)。$/).exec(x)).filter((x) => x !== null);
  // 不是条件句的，整句都能当结论
  const whole = LINES[lang].filter((x) => /[.。]$/.test(x) && !/^(?:If|For|After|Unless|Do|如果|对于|在|除非)|, |，/.test(x)).map((x) => (lang === 'en' && !/^(?:Ann|Bob|Marina|O[12])\b/.test(x) ? x[0].toLowerCase() + x.slice(1) : x).slice(0, -1));
  return [lang, { ifs: [...new Set(both.map((x) => x[1]))], thens: [...new Set([...both.map((x) => x[2]), ...whole])] }];
})) as Record<Lang, { ifs: string[]; thens: string[] }>;
const rule = (lang: Lang, ifs: string[], thens: string[]) => (lang === 'en' ? `If ${ifs.join(' and ')}, then ${thens.join(' and ')}.` : `如果${ifs.join('，且')}，则${thens.join('，且')}。`);
/** 一句话说了哪几条，各写成规范形；没收下就是退回的缘故。 */
const claims = (text: string): string[] | string => {
  let p: ReturnType<typeof compile>;
  try {
    p = compile(`${WORDS}\n${text}`);
  } catch (e) {
    throw new Error(`${text}\n${crash(e)}`);
  }
  return p.problems.length ? p.problems[0].code : p.items.at(-1)!.key!.split(' ; ').sort();
};

for (const lang of ['en', 'zh'] as const) {
  const { ifs, thens: all } = HALVES[lang];
  // “……，除非 Q，且 B”：B 也可能是除非的一部分，本来就是另一种意思
  const thens = all.filter((x) => !/unless|除非/.test(x));
  test(`${lang}：两个结论并在一句里，和分开说两句是一回事`, () => {
    const bad: string[] = [];
    let taken = 0;
    for (let n = 0; n < N; n++) {
      const [p, a, b] = [pick(ifs), pick(thens), pick(thens)];
      const joint = a === b ? '' : claims(rule(lang, [p], [a, b]));
      if (typeof joint === 'string') continue;
      taken++;
      const apart = [a, b].map((x) => claims(rule(lang, [p], [x])));
      // 结论自己就说不清的，并进来更说不清：收下了，就是悄悄丢掉了一种读法。
      // 条件说不清的另当别论：后一个结论里的“该订单”，说得出条件里的是哪一个
      const plain = lang === 'en' ? 'O1 is late' : 'O1 延误';
      // 后一个结论指回前一个里的那一位（则顾客提交的订单不得超过 5 个，且该顾客是会员），前一个说的也就只能是一位一位地数
      const back = /\bthe \w+|该/.test(b);
      if ((back ? [b] : [a, b]).some((x) => claims(rule(lang, [plain], [x])) === 'many-senses')) bad.push(`${rule(lang, [p], [a, b])}\n    有一个结论自己就有两种读法，并在一起却收下了`);
      if (apart.some((x) => typeof x === 'string')) continue;
      const want = [...new Set(apart.flat())].sort();
      if (JSON.stringify([...new Set(joint)]) !== JSON.stringify(want)) bad.push(`${rule(lang, [p], [a, b])}\n    并着说 ${joint.join(' ; ')}\n    分开说 ${want.join(' ; ')}`);
    }
    assert.deepEqual(bad.slice(0, 20), [], `${bad.length} 句不对`);
    assert.ok(taken > N / 100, `只收下 ${taken} 句`);
  });
  test(`${lang}：两个条件调个先后，还是一回事`, () => {
    const bad: string[] = [];
    let taken = 0;
    for (let n = 0; n < N / 2; n++) {
      const [p, q, a] = [pick(ifs), pick(ifs), pick(thens)];
      // 后一半指着前一半里的那一样，就调不得
      if (p === q || /\bthe \w+(?! that| who| of)|\b[A-H]\b|该|[甲乙丙]/.test(p + q)) continue;
      const [one, two] = [claims(rule(lang, [p, q], [a])), claims(rule(lang, [q, p], [a]))];
      if (typeof one === 'string' || typeof two === 'string') continue;
      taken++;
      if (JSON.stringify(one) !== JSON.stringify(two)) bad.push(`${rule(lang, [p, q], [a])}\n    ${one.join(' ; ')}\n    ${two.join(' ; ')}`);
    }
    assert.deepEqual(bad.slice(0, 20), [], `${bad.length} 句不对`);
    assert.ok(taken > N / 200, `只收下 ${taken} 句`);
  });
}

/**
 * 起名字、定义新词的句子什么字都装得下，是最容易把别的话悄悄吞掉的地方：“会员都是黄金顾客”曾经是给“会员都”起名字。
 * 随便哪句话，随便哪个地方，塞进一个副词或者限定词：要么退回，要么照旧读，绝不许变成一条定义，也不许让塞进来的字留在新词里。
 */
const EXTRA: Record<Lang, string[]> = {
  en: ['also', 'only', 'usually', 'always', 'currently', 'most', 'all', 'every', 'any', 'not', 'no', 'must', 'once', 'twice', 'at most 3', 'already', 'should', 'may', 'never', 'just', 'each', 'both', 'some', 'many', 'its'],
  // 不在里面的：other、still（still life）、一般（一般账户）、其他（其他收入），都可能是正经词里的字
  zh: ['也', '都', '只', '仅', '通常', '目前', '所有', '每个', '任何', '多数', '不', '没有', '必须', '两次', '随时', '至多 3 个', '已经', '应该', '可能', '均', '只有', '凡是', '或', '且', '一律', '仍然'],
};
const DEFINED = WORDS.split('\n').filter((x) => x.includes(' = ')).map((x) => x.split(' = '));
const GOOD: Record<Lang, string[]> = { en: [...PAIRS.map((x) => x[0]), ...DEFINED.map((x) => x[0])], zh: [...PAIRS.map((x) => x[1]), ...DEFINED.map((x) => x[1])] };
for (const lang of ['en', 'zh'] as const) {
  test(`${lang}：随便塞进一个字，也不会变成定义`, () => {
    const lines = GOOD[lang].filter((x) => !x.includes('\n'));
    const bad: string[] = [];
    for (let n = 0; n < N; n++) {
      const [line, word] = [pick(lines), pick(EXTRA[lang])];
      // 只在词和词之间塞；塞进一个词中间，本来就成了另一个词
      const cuts = [...line.matchAll(lang === 'en' ? / /g : /是一种|黄金顾客|是以下之一|可以|有|是(?!可退款|损坏)|，|给|为|把|向|提交|推荐|提供|寄到|(?<!可)退款|发给|订单|顾客|商店|地址|会员|事物|单位|总额|账龄|买家|状态|优惠码|担保人|小安/g)].map((m) => m.index);
      const i = pick([0, ...cuts]);
      const text = lang === 'en' ? (i ? `${line.slice(0, i)} ${word}${line.slice(i)}` : `${word[0].toUpperCase()}${word.slice(1)} ${line[0].toLowerCase()}${line.slice(1)}`) : line.slice(0, i) + word + line.slice(i);
      const p = compile(`${WORDS}\n${text}`);
      const x = p.items.at(-1)!;
      if (p.problems.length || x.ast?.t !== 'def') continue;
      bad.push(`${text}  →  ${p.say(x, lang)}`);
    }
    assert.deepEqual([...new Set(bad)].slice(0, 40), [], `${bad.length} 句成了定义`);
  });
}


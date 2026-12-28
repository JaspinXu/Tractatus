/**
 * README 和 docs/evidence.md 的配图：npm run figures
 *   cover     头图，两种语言共用：左边英文，右边中文，中间柱子上是两边共有的指纹（真的，由编译器算出来）。
 *   logo      标题旁边的标志。
 *   icon-*    五样本事，一样一个小图标。
 *   idea      听的一边各自去猜 / 说的一边说清楚一次。指纹是真的，由编译器算出来。
 *   readings  同一条规则，各家模型读成了哪一种。直接画实验结果 bench/results/read.json。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { SENTENCES } from '../bench/sentences.ts';
import { glyph } from '../site/glyph.ts';
import { compile } from '../src/index.ts';

type Lang = 'en' | 'zh';
const FONT = readFileSync(new URL('../site/jost.woff2', import.meta.url), 'base64');
const INK = '#111';
const SOFT = '#52605a';
const STEEL = '#54645e';
const LINE = '#d5dcd9';
const RUST = '#ab3218';
const PLASTER = '#eef2ef';
const BRASS = '#c89b3c';
/** 两种读法的颜色；形状也不同（方、圆），不靠颜色也分得开。 */
const FIRST = '#0b7f63';
const SECOND = '#c07c10';

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const text = (x: number, y: number, s: string, o: { size?: number; fill?: string; weight?: number; anchor?: string; more?: string } = {}) =>
  `<text x="${x}" y="${y}" font-size="${o.size ?? 15}" fill="${o.fill ?? INK}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.more ? ` ${o.more}` : ''}>${esc(s)}</text>`;
const svg = (w: number, h: number, title: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">
<style>@font-face{font-family:Jost;font-weight:100 900;src:url(data:font/woff2;base64,${FONT}) format("woff2")}text{font-family:Jost,"PingFang SC","Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC",sans-serif}</style>
<rect width="${w}" height="${h}" fill="#fff"/>
${body}
</svg>
`;
/** 指纹，底色说明是哪一种意思。 */
const mark = (id: string, x: number, y: number, size: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}"/><g transform="translate(${x + size * 0.12} ${y + size * 0.12}) scale(${(size * 0.76) / 28})" fill="#fff">${glyph(id).replace(/<\/?svg[^>]*>/g, '')}</g>`;

/** 放不下就折成两行，两行尽量一样长。字宽是估的：汉字算一个，别的算半个。 */
function wrap(s: string, max: number): string[] {
  const width = (t: string) => [...t.trim()].reduce((n, c) => n + (/[\u2e80-\uffff]/.test(c) ? 1 : 0.5), 0);
  if (width(s) <= max) return [s];
  const words = /[\u2e80-\uffff]/.test(s) ? s.split(/(?<=[，；])/) : s.split(/(?<= )/);
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join('').trim(), words.slice(i + 1).join('').trim()]);
  return cuts.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)))[0] ?? [s];
}

// ── 头图和图标 ─────────────────────────────────────────────────────────

/** 和网页一个样子：一扇对开的门，左右是同一句话，柱子上是它的指纹。 */
function cover(): string {
  const words = 'A customer is a kind of thing. = 顾客是一种事物。\nAn order is a kind of thing. = 订单是一种事物。\nA customer can be a member. = 顾客可以是会员。\nAn order can be damaged. = 订单可以是损坏的。\nAn order can be refundable. = 订单可以是可退款的。\nA customer can place an order. = 顾客可以提交订单。\n';
  const said: [string, string][] = [
    ['Every damaged order is refundable.', '每个损坏的订单都是可退款的。'],
    ['No member may place more than 5 orders.', '任何会员都不得提交超过 5 个订单。'],
    ['Which orders are refundable?', '哪些订单是可退款的？'],
  ];
  const [W, H, L, R, TOP, STEP] = [1200, 404, 550, 650, 178, 72];
  const id = (x: string) => {
    const p = compile(words + x);
    if (p.problems.length) throw new Error(p.problems[0].text);
    return p.items.at(-1)!.id!;
  };
  const rows = said.map(([en, zh], i) => {
    if (id(en) !== id(zh)) throw new Error(`两边不是一个意思：${en}`);
    const y = TOP + i * STEP;
    const card = (x: number, w: number) => `<rect x="${x}" y="${y}" width="${w}" height="52" fill="#fff"/><rect x="${x}" y="${y + 52}" width="${w}" height="4" fill="${STEEL}"/>`;
    return `${card(48, L - 48)}${card(R, W - 48 - R)}${text(72, y + 33, en, { size: 21 })}${text(R + 28, y + 33, zh, { size: 20 })}${mark(id(en), (L + R) / 2 - 27, y - 1, 54, 'none')}`;
  }).join('\n');
  const handle = `<circle cx="578" cy="66" r="13" fill="${BRASS}"/><path d="M578 66H616a7 7 0 0 1 7 7v13" fill="none" stroke="${BRASS}" stroke-width="9" stroke-linecap="round"/>`;
  return svg(W, H, 'Tractatus: every sentence has exactly one meaning, in English and in Chinese', `<rect width="${W}" height="${H}" fill="${PLASTER}"/><rect x="${L}" width="${R - L}" height="${H}" fill="${STEEL}"/>
${text(48, 78, 'Every sentence has', { size: 40, weight: 500 })}${text(48, 128, 'exactly one meaning', { size: 40, weight: 500 })}
${text(R + 28, 78, '每句话', { size: 40, weight: 500 })}${text(R + 28, 128, '只有一个意思', { size: 40, weight: 500 })}
${handle}${rows}`);
}

/** 标题旁边的标志，和网页上的一样。 */
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="64" height="64"><path fill="${STEEL}" d="M0 0h16v16H0z"/><path fill="#fff" d="M3 3h4.5v4.5H3zM3 8.5h4.5V13H3zM8.5 8.5H13V13H8.5z"/></svg>\n`;

const ICONS: Record<string, string> = {
  // 一句话，两种读法
  readings: `<path d="M20 32H30M30 32L44 20M30 32L44 44" stroke="${STEEL}"/><circle cx="16" cy="32" r="6" fill="${INK}"/><rect x="42" y="13" width="13" height="13" fill="${FIRST}"/><rect x="42" y="38" width="13" height="13" fill="${SECOND}"/>`,
  // 两条规则撞在一起
  clash: `<path d="M8 22H27M37 42H56" stroke="${STEEL}" stroke-width="10"/><path d="M38 8L26 33H38L26 56" stroke="${RUST}" stroke-width="4"/>`,
  // 一个答案，下面是它的依据
  why: `<path d="M32 18V30M32 30L15 45M32 30V45M32 30L49 45" stroke="${STEEL}"/><circle cx="32" cy="15" r="7" fill="${FIRST}"/>${[15, 32, 49].map((x) => `<rect x="${x - 6}" y="41" width="12" height="12" fill="${INK}"/>`).join('')}`,
  // 照着做，做完打勾
  run: `<rect x="13" y="13" width="38" height="38" stroke="${STEEL}" fill="#fff"/><path d="M21 33L29 41L44 23" stroke="${FIRST}" stroke-width="6"/>`,
  // 两种语言，一枚指纹
  say: `<rect x="8" y="16" width="20" height="32" fill="#fff"/><rect x="36" y="16" width="20" height="32" fill="#fff"/><rect x="24" y="8" width="16" height="48" fill="${STEEL}"/><g fill="#fff">${[[28, 20], [33, 25], [28, 30], [33, 35], [28, 40]].map(([x, y]) => `<rect x="${x - 1}" y="${y}" width="5" height="5"/>`).join('')}</g><path d="M11 25H21M11 32H18M43 25H53M43 32H50" stroke="${INK}" stroke-width="2.5"/>`,
};
const icon = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none" stroke-width="3"><rect width="64" height="64" fill="${PLASTER}"/>${body}</svg>\n`;

// ── 想法 ───────────────────────────────────────────────────────────────

function idea(lang: Lang): string {
  const say = (en: string, zh: string) => (lang === 'en' ? en : zh);
  const words = 'A customer is a kind of thing. = 顾客是一种事物。\nA product is a kind of thing. = 商品是一种事物。\nA customer can like a product. = 顾客可以喜欢商品。\n';
  const [a, b] = compile(`${words}Every customer likes a product.`).problems[0].readings!;
  const said = say('Every customer likes a product.', '每个顾客都喜欢某个商品。');
  const hears = [
    [say('an app', '应用'), say('intent recognition', '意图识别')],
    [say('another language', '另一种语言'), say('translation', '翻译')],
    [say('a model', '大模型'), say('prompt engineering', '提示词工程')],
    [say('a search', '检索'), say('query rewriting', '查询改写')],
    [say('an agent', 'agent'), say('clarify, check, retry', '澄清、校验、重试')],
  ];
  const guesses = [a, b, b, a, b];
  const W = 900;
  const X = 528;
  const STEP = 44;
  const tile = (id: string, x: number, y: number, size: number) => mark(id, x, y, size, id === a.id ? FIRST : SECOND);
  const band = (top: number, title: string, body: string) => `${text(0, top, title, { size: 21, weight: 500 })}${body}`;
  const box = (y: number, w = 268) => `<rect x="1" y="${y}" width="${w}" height="54" fill="#fff" stroke="${STEEL}" stroke-width="2"/>${text(w / 2 + 1, y + 33, said, { size: 17, anchor: 'middle' })}`;
  const rows = (top: number, id: (i: number) => string, from: [number, number], o: { stroke: string; dash?: boolean; patch: boolean }) =>
    hears.map(([who, patch], i) => {
      const y = top + i * STEP;
      return `<path d="M${from[0]} ${from[1]}C${from[0] + 90} ${from[1]} ${X - 110} ${y + 16} ${X - 12} ${y + 16}" fill="none" stroke="${o.stroke}" stroke-width="2"${o.dash ? ' stroke-dasharray="5 5"' : ''}/>${tile(id(i), X, y, 32)}${text(X + 46, y + 22, who, { size: 17 })}${o.patch ? text(X + 196, y + 22, patch, { size: 17, fill: RUST }) : ''}`;
    }).join('');
  const one = 52;
  const two = 370;
  const mid = (top: number) => top + 2 * STEP + 16;
  const body = [
    band(24, say('Today: every listener guesses, and every guess needs a patch', '现在：听的一边各自去猜，猜一处补一处'), box(mid(one) - 27) + rows(one, (i) => guesses[i].id, [270, mid(one)], { stroke: RUST, dash: true, patch: true })),
    `<path d="M0 ${two - 62}H${W}" stroke="${LINE}" stroke-width="1.5"/>`,
    band(two - 26, say('Tractatus: the speaker settles it once, and everyone gets the same meaning', 'Tractatus：说的一边说清楚一次，谁听到的都是同一个意思'),
      `${box(mid(two) - 27)}<path d="M270 ${mid(two)}H304" stroke="${STEEL}" stroke-width="2"/>
      ${tile(a.id, 314, mid(two) - 46, 36)}<g opacity=".3">${tile(b.id, 314, mid(two) + 10, 36)}</g>
      <rect x="307" y="${mid(two) - 53}" width="50" height="50" fill="none" stroke="${INK}" stroke-width="3"/>
      ${text(332, mid(two) - 66, say('which one?', '你要说哪一种？'), { size: 16, fill: SOFT, anchor: 'middle' })}
      ${rows(two, () => a.id, [359, mid(two) - 28], { stroke: STEEL, patch: false })}`),
  ].join('\n');
  return svg(W, two + 5 * STEP + 6, say('One sentence, heard five ways; the same sentence, settled once', '一句话被听成五种样子；同一句话，先说清楚一次'), body);
}

// ── 实验 ───────────────────────────────────────────────────────────────

interface Results {
  models: { name: string }[];
  gold: Record<string, boolean>;
  rows: { model: string; lang: Lang; round: number; id: string; kind: 'plain' | 'a' | 'b'; yes: boolean | null }[];
}

function readings(lang: Lang, r: Results): string {
  const say = (en: string, zh: string) => (lang === 'en' ? en : zh);
  const of = (id: string, kind: string, model: string) => r.rows.filter((x) => x.lang === lang && x.id === id && x.kind === kind && x.model === model).sort((x, y) => x.round - y.round);
  const list = SENTENCES.filter((s) => s.plain[lang]).map((s) => {
    const xs = r.rows.filter((x) => x.lang === lang && x.id === s.id && x.kind === 'plain');
    const first = xs.filter((x) => x.yes).length;
    return { s, split: Math.min(first, xs.length - first) / xs.length, first: first / xs.length };
  }).sort((x, y) => y.split - x.split || y.first - x.first);

  const LABEL = lang === 'en' ? 384 : 352;
  const TOP = 126;
  const ROW = lang === 'en' ? 42 : 38;
  const big = { d: 9.5, gap: 2, model: 8 };
  const small = { d: 5, gap: 1.4, model: 4.6 };
  const span = (m: typeof big) => r.models.length * (3 * m.d + 2 * m.gap + m.model) - m.model;
  const P1 = LABEL + 12;
  const P2 = P1 + span(big) + 44;
  const P3 = P2 + span(small) + 22;
  const W = Math.ceil(P3 + span(small) + 4);
  const H = TOP + list.length * ROW + 10;
  /** 答“是”就是读成第一种；没有答案就空着。 */
  const cell = (x: number, y: number, m: typeof big, yes: boolean | null) =>
    yes === null ? '' : yes ? `<rect x="${x}" y="${y - m.d / 2}" width="${m.d}" height="${m.d}" fill="${FIRST}"/>` : `<circle cx="${x + m.d / 2}" cy="${y}" r="${m.d / 2 + 0.4}" fill="${SECOND}"/>`;
  const strip = (left: number, y: number, m: typeof big, id: string, kind: string) =>
    r.models.map((x, k) => of(id, kind, x.name).map((c) => cell(left + k * (3 * m.d + 2 * m.gap + m.model) + c.round * (m.d + m.gap), y, m, c.yes)).join('')).join('');
  const names = r.models.map((m, k) => {
    const x = P1 + k * (3 * big.d + 2 * big.gap + big.model) + 14;
    return `<g transform="translate(${x} ${TOP - 12}) rotate(-40)">${text(0, 0, m.name.replace(/ \d+(\.\d+)?$/, ''), { size: 14, fill: SOFT })}</g>`;
  }).join('');
  const key = `<rect x="0" y="22" width="11" height="11" fill="${FIRST}"/>${text(18, 32, say('read the first way', '读成第一种意思'), { size: 14.5, fill: SOFT })}<circle cx="${say('170', '154')}" cy="27.5" r="6" fill="${SECOND}"/>${text(lang === 'en' ? 182 : 166, 32, say('read the second way', '读成第二种意思'), { size: 14.5, fill: SOFT })}`;
  const heads = [
    text(0, TOP - 14, say('The rule, as people write it', '人们平时的写法'), { size: 15.5, weight: 500 }),
    text(P2, TOP - 34, say('Said in Tractatus', '用 Tractatus 说'), { size: 15.5, weight: 500 }),
    text(P2, TOP - 14, say('the first meaning', '第一种意思'), { size: 13.5, fill: SOFT }),
    text(P3, TOP - 14, say('the second', '第二种意思'), { size: 13.5, fill: SOFT }),
  ].join('');
  const body = list.map(({ s }, i) => {
    const y = TOP + i * ROW + ROW / 2;
    const lines = wrap(s.plain[lang]!, lang === 'en' ? 24.5 : 22);
    const label = lines.map((l, k) => text(0, y + 5.5 + (k - (lines.length - 1) / 2) * 17.5, l, { size: 15.5 })).join('');
    return `<path d="M0 ${y - ROW / 2}H${W}" stroke="${LINE}"/>${label}${strip(P1, y, big, s.id, 'plain')}${strip(P2, y, small, s.id, 'a')}${strip(P3, y, small, s.id, 'b')}`;
  }).join('\n');
  return svg(W, H, say('How each model read each rule', '每条规则，各家模型读成了哪一种'), `${key}${heads}${names}\n${body}`);
}

mkdirSync('docs/media', { recursive: true });
writeFileSync('docs/media/logo.svg', LOGO);
writeFileSync('docs/media/cover.svg', cover());
for (const [name, body] of Object.entries(ICONS)) writeFileSync(`docs/media/icon-${name}.svg`, icon(body));
for (const lang of ['en', 'zh'] as const) {
  writeFileSync(`docs/media/idea.${lang}.svg`, idea(lang));
  if (existsSync('bench/results/read.json')) writeFileSync(`docs/media/readings.${lang}.svg`, readings(lang, JSON.parse(readFileSync('bench/results/read.json', 'utf8'))));
}

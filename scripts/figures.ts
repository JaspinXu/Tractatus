/**
 * 文档的配图：npm run figures。每张都从编译器或实验结果现算，不手填。
 * README 用的四张，两种语言各一套；.phone 是给手机的窄版，README 里按屏宽换。
 *   memo      一份平常的通知，每一句都退了回来，问题批在页边（examples/memo-draft.tract）。
 *   same      左边英文，右边中文，中间柱子上是两边共有的指纹，下面是共用的骨架。两种语言共用一张。
 *   split     实验一里，各家模型读法不一的那几条规则（bench/results/read.json）。
 *   flow      一句话走过的路：先数读法，只有一种才进门。
 * docs/ 用的两张：
 *   idea      听的一边各自去猜 / 说的一边说清楚一次。
 *   readings  实验一的每一条规则。
 *   logo      标题旁边的标志。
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
const LINE = '#cfd8d4';
const RUST = '#ab3218';
const PLASTER = '#eef2ef';
const BRASS = '#c89b3c';
/** 两种读法的颜色；形状也不同（方、圆），不靠颜色也分得开。 */
const FIRST = '#0b7f63';
const SECOND = '#c07c10';

// ── 排字 ───────────────────────────────────────────────────────────────

/** Jost 里从空格到 ~ 的字宽，千分之一个字高；汉字和全角标点一个字宽。圈和线要对得准，字宽就得是真的。 */
const WIDTHS = [300, 300, 465, 605, 580, 751, 675, 285, 310, 310, 592, 615, 308, 210, 300, 515, 600, 450, 569, 546, 583, 564, 576, 525, 546, 576, 300, 330, 640, 615, 640, 557, 770, 660, 558, 685, 680, 550, 500, 775, 715, 245, 240, 565, 450, 810, 775, 790, 548, 790, 560, 548, 465, 626, 660, 990, 555, 561, 545, 300, 515, 300, 510, 500, 375, 481, 570, 478, 570, 515, 286, 570, 525, 260, 250, 440, 230, 780, 525, 546, 570, 570, 343, 403, 240, 525, 440, 680, 420, 440, 460, 311, 274, 311, 575];
const MARKS: Record<string, number> = { '“': 475, '”': 475, '‘': 275, '’': 275, '…': 900, '–': 740, '—': 890, '·': 300, '×': 596 };
const wide = (s: string, size: number) => ([...s].reduce((n, c) => n + (WIDTHS[c.charCodeAt(0) - 32] ?? MARKS[c] ?? 1000), 0) * size) / 1000;
/** 折行：英文在空格处断；中文随处可断，标点不放在行首，书名不拆开。 */
function lines(s: string, size: number, width: number): string[] {
  const out: string[] = [];
  for (const w of s.match(/《[^》]*》[，。？！：；、]*|[\u2e80-\uffff][，。？！：；、》”]*|[^\u2e80-\uffff\s]+\s*|\s+/g) ?? []) {
    const last = out.at(-1);
    if (last !== undefined && wide((last + w).trimEnd(), size) <= width) out[out.length - 1] = last + w;
    else out.push(w);
  }
  return out.map((x) => x.trim());
}
/** 折行，几行尽量一样长，不把一两个字单独甩到末行；中文先找标点，再找“的”，都不合适才随处断。 */
function even(s: string, size: number, width: number): string[] {
  if (wide(s, size) <= width) return [s];
  for (const cut of [/(?<=[，；：。？！])(?=.)/, /(?<=的)(?=.)/]) {
    const xs = s.split(cut);
    const two = xs.slice(1).map((_, i) => [xs.slice(0, i + 1).join(''), xs.slice(i + 1).join('')]).filter((x) => x.every((l) => wide(l, size) <= width));
    const long = (x: string[]) => Math.max(...x.map((l) => wide(l, size)));
    if (two.length) return two.sort((x, y) => long(x) - long(y))[0];
  }
  const full = lines(s, size, width);
  // 问句单独占一行，要是不多费行数
  const parts = s.split(/(?<=[？。])(?=.)/);
  const apart = parts.flatMap((x) => lines(x, size, width));
  if (parts.length > 1 && apart.length === full.length) return apart;
  // 末行不太短，就照平常那样排满
  if (/[\u2e80-\uffff]/.test(s) && wide(full.at(-1)!, size) > width / 3) return full;
  let w = width;
  while (lines(s, size, w - 4).length === full.length) w -= 4;
  return lines(s, size, w);
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
interface Type { size?: number; fill?: string; weight?: number; anchor?: string; more?: string }
const text = (x: number, y: number, s: string, o: Type = {}) =>
  `<text x="${x}" y="${y}" font-size="${o.size ?? 15}" fill="${o.fill ?? INK}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.more ? ` ${o.more}` : ''}>${esc(s)}</text>`;
/** 几行字，y 是头一行的基线。 */
const block = (x: number, y: number, ls: string[], lead: number, o: Type = {}) => ls.map((l, i) => text(x, y + i * lead, l, o)).join('');
/** 一张卡片：浅底，四边留白，放在深色页面上也是完整的一张。 */
const svg = (w: number, h: number, title: string, body: string, pad = 28) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" role="img" aria-label="${esc(title)}">
<style>@font-face{font-family:Jost;font-weight:100 900;src:url(data:font/woff2;base64,${FONT}) format("woff2")}text{font-family:Jost,"PingFang SC","Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC",sans-serif}.pen{font-family:Jost,"Kaiti SC",STKaiti,KaiTi,"PingFang SC",serif}.bone{font-family:"Cambria Math","STIX Two Math","STIX Two Text",Cambria,Georgia,"Times New Roman",serif}</style>
<rect x="${-pad}" y="${-pad}" width="${w + 2 * pad}" height="${h + 2 * pad}" fill="${PLASTER}"/>
${body}
</svg>
`;
/** 白纸片，底边压一道粗线，和网页上的牌子一样。 */
const paper = (x: number, y: number, w: number, h: number, edge = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/><rect x="${x}" y="${y + h - edge}" width="${w}" height="${edge}" fill="${STEEL}"/>`;
/** 指纹，底色说明是哪一种意思。 */
const mark = (id: string, x: number, y: number, size: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}"/><g transform="translate(${x + size * 0.12} ${y + size * 0.12}) scale(${(size * 0.76) / 28})" fill="#fff">${glyph(id).replace(/<\/?svg[^>]*>/g, '')}</g>`;
const NEW = 'A customer is a kind of thing. = 顾客是一种事物。\nAn order is a kind of thing. = 订单是一种事物。\nA product is a kind of thing. = 商品是一种事物。\nA customer can be a member. = 顾客可以是会员。\nAn order can be damaged. = 订单可以是损坏的。\nAn order can be refundable. = 订单可以是可退款的。\nA customer can place an order. = 顾客可以提交订单。\nA customer can like a product. = 顾客可以喜欢商品。\n';

// ── 批注过的通知 ───────────────────────────────────────────────────────

/** 红笔圈一个词：绕一圈多一点，半径有些出入，像手画的。seed 不同，圈就不同，每次画出来却都一样。 */
function ring(x: number, y: number, w: number, h: number, seed: number): string {
  const [cx, cy, rx, ry] = [x + w / 2, y + h / 2, w / 2 + 5, h / 2 + 4];
  const pts = Array.from({ length: 27 }, (_, i) => {
    const a = -2.5 + (i / 26) * 7.0;
    const r = 1 + 0.05 * Math.sin(a * 1.7 + seed * 2.1) + (i - 13) * 0.0035;
    return [cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)];
  });
  const at = ([a, b]: number[]) => `${a.toFixed(1)} ${b.toFixed(1)}`;
  return `<path d="M${at(pts[0])}${pts.slice(1, -1).map((q, i) => `Q${at(q)} ${at([(q[0] + pts[i + 2][0]) / 2, (q[1] + pts[i + 2][1]) / 2])}`).join('')}"/>`;
}

function memo(lang: Lang, phone: boolean): string {
  const p = compile(readFileSync('examples/memo-draft.tract', 'utf8'), { ui: lang });
  const section = lang === 'zh' ? '2' : '3';
  const rows = p.items.flatMap((x, i) => {
    if (!x.no.startsWith(`${section}.`)) return [];
    // 批注是编译器的原话：先说哪个词，再问一句；后面还有怎么改，这里不抄
    const m = /“(.+?)”.*?[:：]\s*(.+?)\s*(?:可以这样写|Write )/.exec(p.tell(p.problems.find((q) => q.item === i)!, lang))!;
    return [{ line: x.text, word: m[1], note: m[2][0].toUpperCase() + m[2].slice(1) }];
  });
  const W = phone ? 364 : 844;
  const [size, nsize, lead] = phone ? [19, 17, 23] : [21, 19, 25];
  const [left, margin] = phone ? [20, 44] : [40, 458];
  let y = phone ? 100 : 124;
  const body = rows.map(({ line, word, note }, k) => {
    const x = left + wide(line.slice(0, line.indexOf(word)), size);
    const w = wide(word, size);
    const red = { size: nsize, fill: RUST, more: 'class="pen"' };
    const said = text(left, y, line, { size });
    const circle = ring(x, y - size * 0.86, w, size * 1.04, k + 1);
    if (phone) {
      // 圈的下面拐个弯，接到批注
      const foot = Math.max(left + 8, Math.min(x + w / 2, margin + 40));
      const ls = even(note, nsize, W - foot - 34);
      const out = `${said}<g class="ink">${circle}<path d="M${foot} ${y + 9}V${y + 25}H${foot + 9}"/></g>${block(foot + 15, y + 31, ls, lead, red)}`;
      y += 72 + (ls.length - 1) * lead;
      return out;
    }
    const ls = even(note, nsize, W - margin - 42);
    const end = x + w + 6;
    const out = `${said}<g class="ink">${circle}<path d="M${end} ${y + 5}C${end + 14} ${y + 15} ${end + 30} ${y + 14} ${end + 60} ${y + 14}H${margin - 4}C${margin + 8} ${y + 14} ${margin + 6} ${y - 5} ${margin + 16} ${y - 5}"/></g>${block(margin + 24, y - ((ls.length - 1) * lead) / 2, ls, lead, red)}`;
    y += 60;
    return out;
  }).join('\n');
  const H = y - (phone ? 24 : 8);
  const stamp = lang === 'zh' ? { s: '退回', size: phone ? 28 : 34, w: phone ? 86 : 104 } : { s: 'SENT BACK', size: phone ? 19 : 24, w: phone ? 126 : 160 };
  const h = phone ? 40 : 50;
  return svg(W, H, lang === 'zh' ? '一份通知，六句话里各圈出一个说不清的词，页边批着编译器的问题' : 'A notice with one unclear word circled in each of its six sentences, and the compiler’s question beside it', `<style>.ink{fill:none;stroke:${RUST};stroke-width:2.2;stroke-linecap:round}</style>
<filter id="worn" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 5.9" result="holes"/><feComposite in="SourceGraphic" in2="holes" operator="in"/></filter>
${paper(0, 0, W, H, 5)}${phone ? '' : `<path d="M${margin} 0V${H - 5}" stroke="${RUST}" stroke-opacity=".28" stroke-width="1.5"/>`}
${text(left, phone ? 50 : 68, p.heads.find((x) => x.no === section)!.text, { size: phone ? 26 : 32, weight: 500 })}
<g transform="translate(${W - stamp.w - (phone ? 16 : 44)} ${phone ? 14 : 24}) rotate(-7 ${stamp.w / 2} ${h / 2})" filter="url(#worn)"><rect x="2" y="2" width="${stamp.w}" height="${h}" rx="5" fill="none" stroke="${RUST}" stroke-width="4"/>${text(stamp.w / 2 + 3, h / 2 + 2 + stamp.size * 0.36, stamp.s, { size: stamp.size, weight: 700, fill: RUST, anchor: 'middle', more: `letter-spacing="${phone ? 1 : 2}"` })}</g>
${body}`, phone ? 16 : 28);
}

// ── 两层皮，一副骨 ─────────────────────────────────────────────────────

/** 和网页一个样子：一扇对开的门，左右是同一句话，柱子上是它的指纹；横梁上是两边共用的逻辑式。 */
function same(phone: boolean): string {
  const said: [string, string][] = [
    ['Every damaged order is refundable.', '每个损坏的订单都是可退款的。'],
    ['No member may place more than 5 orders.', '任何会员都不得提交超过 5 个订单。'],
    ['Which orders are refundable?', '哪些订单是可退款的？'],
  ];
  const read = (x: string) => {
    const p = compile(NEW + x);
    if (p.problems.length) throw new Error(p.problems[0].text);
    return p.items.at(-1)!;
  };
  const W = phone ? 388 : 844;
  const pad = phone ? 16 : 28;
  const [L, R] = phone ? [-pad, 52] : [380, 464];
  const [card, beam, gap] = phone ? [82, 36, 16] : [58, 38, 18];
  const STEP = card + beam + gap;
  const H = STEP * said.length - gap;
  const rows = said.map(([en, zh], i) => {
    const [a, b] = [read(en), read(zh)];
    if (a.id !== b.id) throw new Error(`两边不是一个意思：${en}`);
    const y = i * STEP;
    const paper = (x: number, w: number) => `<rect x="${x}" y="${y}" width="${w}" height="${card}" fill="#fff"/>`;
    const bones = `<rect x="${phone ? -pad : 0}" y="${y + card}" width="${phone ? W + 2 * pad : W}" height="${beam}" fill="${STEEL}"/>${text(W / 2, y + card + beam / 2 + 6, a.logic!.replace(/ {2}/g, '\u2002'), { size: phone ? 15 : 19, fill: '#fff', anchor: 'middle', more: 'class="bone"' })}`;
    return phone
      ? `${paper(R, W - R)}${text(R + 16, y + 34, en, { size: 16.5 })}${text(R + 16, y + 63, zh, { size: 17 })}${mark(a.id!, 1, y + 16, 48, 'none')}${bones}`
      : `${paper(0, L)}${paper(R, W - R)}${text(22, y + 36, en, { size: 19 })}${text(R + 24, y + 36, zh, { size: 19 })}${mark(a.id!, (L + R) / 2 - 27, y + 3, 54, 'none')}${bones}`;
  }).join('\n');
  return svg(W, H, 'Three sentences in English and in Chinese; each pair shares one fingerprint and one logical form', `<rect x="${L}" y="${-pad}" width="${R - L}" height="${H + 2 * pad}" fill="${STEEL}"/>${rows}`, pad);
}

// ── 一句话走过的路 ─────────────────────────────────────────────────────

function flow(lang: Lang, phone: boolean): string {
  const say = (en: string, zh: string) => (lang === 'en' ? en : zh);
  const [a] = compile(`${NEW}Every customer likes a product.`).problems[0].readings!;
  const back = [
    { n: say('None', '一种也没有'), s: say('It says which word is unclear, and what to write instead.', '说清是哪个词的缘故，该怎么写。'), fill: RUST },
    { n: say('Two or more', '两种以上'), s: say('It lists every one of them and asks you to pick.', '一种一种列出来，请你挑。'), fill: SECOND },
  ];
  const on = [
    [say('Say it in the other language', '换一种语言'), say('Then read it back: same fingerprint, or it is not given out.', '译完再读一遍，指纹相同才给出来。')],
    [say('Look for contradictions', '找矛盾'), say('Solve for a situation, then run it: only what really clashes is reported.', '解不等式找出情形，再真跑一遍，真撞上了才报。')],
    [say('Answer', '回答'), say('Stratified Datalog: always finishes, one answer, with its grounds.', '分层的 Datalog：一定算得完，答案唯一，附上依据。')],
    [say('Carry it out', '照着做'), say('Ask first where it must; while rules clash, do nothing.', '该问的先问；规则还有矛盾，就不动手。')],
  ];
  const q = say('How many ways can it be read?', '读得出几种意思？');
  const one = say('Exactly one', '正好一种');
  const arrow = (d: string, fill: string, dash = false) => `<path d="${d}" fill="none" stroke="${fill}" stroke-width="2.5"${dash ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#${fill === STEEL ? 'go' : fill === RUST ? 'no' : 'pick'})"/>`;
  const heads = [['go', STEEL], ['no', RUST], ['pick', SECOND]].map(([id, c]) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join('');
  const title = say('A sentence comes in; it is read in every way it can be; only one with a single reading goes through', '一句话进来，先数出它有几种读法；只有一种的才进得了门');
  if (phone) {
    const W = 388;
    let y = 0;
    const out: string[] = [paper(0, 0, W, 56), text(20, 35, say('A sentence, in English or Chinese', '一句话，中文或者英文'), { size: 19, weight: 500 }), arrow(`M${W / 2} 56V84`, STEEL)];
    y = 92;
    out.push(`<rect x="-16" y="${y}" width="${W + 32}" height="58" fill="${STEEL}"/>`, text(20, y + 36, q, { size: 20, weight: 500, fill: '#fff' }));
    y += 58;
    for (const x of back) {
      const ls = even(x.s, 17, W - 52);
      out.push(`<circle cx="10" cy="${y + 31}" r="6" fill="${x.fill}"/>`, text(28, y + 37, x.n, { size: 18, weight: 500, fill: x.fill }), block(28, y + 62, ls, 23, { size: 17 }));
      y += 62 + (ls.length - 1) * 23 + 16;
    }
    out.push(`<rect x="4" y="${y + 24}" width="12" height="12" fill="${FIRST}"/>`, text(28, y + 37, one, { size: 18, weight: 500, fill: FIRST }), mark(a.id, W - 52, y + 8, 44, FIRST));
    y += 64;
    for (const [h, s] of on) {
      const ls = even(s, 16.5, W - 40);
      const hh = 42 + ls.length * 22 + 10;
      out.push(paper(0, y, W, hh), text(20, y + 30, h, { size: 18.5, weight: 500 }), block(20, y + 55, ls, 22, { size: 16.5, fill: SOFT }));
      y += hh + 12;
    }
    return svg(W, y - 12, title, `<defs>${heads}</defs>${out.join('\n')}`, 16);
  }
  const W = 844;
  const [L, R, X] = [300, 396, 512];
  const STEP = 90;
  const H = STEP * on.length - 14;
  const mid = H / 2;
  const cards = on.map(([h, s], i) => {
    const y = i * STEP;
    const ls = even(s, 15, W - X - 30);
    return `${arrow(`M${R + 64} ${mid}C${R + 94} ${mid} ${R + 78} ${y + 38} ${X - 6} ${y + 38}`, STEEL)}${paper(X, y, W - X, 76)}${text(X + 16, y + (ls.length > 1 ? 24 : 30), h, { size: 18, weight: 500 })}${block(X + 16, y + (ls.length > 1 ? 44 : 53), ls, 18, { size: 15, fill: SOFT })}`;
  }).join('\n');
  const [cx, hy] = [(L + R) / 2, mid - 74];
  return svg(W, H, title, `<defs>${heads}</defs>
<rect x="${L}" y="-28" width="${R - L}" height="${H + 56}" fill="${STEEL}"/>
<circle cx="${cx - 17}" cy="${hy}" r="10" fill="${BRASS}"/><path d="M${cx - 17} ${hy}H${cx + 14}a6 6 0 0 1 6 6v10" fill="none" stroke="${BRASS}" stroke-width="7" stroke-linecap="round"/>
${text(0, 20, q, { size: 21, weight: 500 })}
${paper(0, mid - 30, 232, 60)}${block(20, mid + (lang === 'en' ? -4 : 5), say('A sentence,|in English or Chinese', '一句话，中文或者英文').split('|'), 21, { size: 18 })}
${arrow(`M232 ${mid}H${L - 6}`, STEEL)}<path d="M${L} ${mid}H${R + 14}" stroke="#fff" stroke-width="2.5" stroke-dasharray="6 5"/>
${back.map((x, i) => {
    const y = i ? mid + 68 : mid - 94;
    return `<circle cx="7" cy="${y - 6}" r="6" fill="${x.fill}"/>${text(22, y, x.n, { size: 18, weight: 500, fill: x.fill })}${block(22, y + 23, even(x.s, 15.5, 250), 19, { size: 15.5 })}`;
  }).join('\n')}
${text(cx, mid + 30, one, { size: 16, weight: 500, fill: '#fff', anchor: 'middle' })}${mark(a.id, R + 16, mid - 23, 46, FIRST)}
${cards}`);
}

// ── 想法 ───────────────────────────────────────────────────────────────

function idea(): string {
  const [a, b] = compile(`${NEW}Every customer likes a product.`).problems[0].readings!;
  const said = '每个顾客都喜欢某个商品。';
  const hears = [['应用', '意图识别'], ['另一种语言', '翻译'], ['大模型', '提示词工程'], ['检索', '查询改写'], ['agent', '澄清、校验、重试']];
  const guesses = [a, b, b, a, b];
  const W = 844;
  const X = 500;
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
  return svg(W, two + 5 * STEP - 12, '一句话被听成五种样子；同一句话，先说清楚一次', [
    band(20, '现在：听的一边各自去猜，猜一处补一处', box(mid(one) - 27) + rows(one, (i) => guesses[i].id, [270, mid(one)], { stroke: RUST, dash: true, patch: true })),
    `<path d="M0 ${two - 62}H${W}" stroke="${LINE}" stroke-width="1.5"/>`,
    band(two - 26, 'Tractatus：说的一边说清楚一次，谁听到的都是同一个意思',
      `${box(mid(two) - 27)}<path d="M270 ${mid(two)}H304" stroke="${STEEL}" stroke-width="2"/>
      ${tile(a.id, 314, mid(two) - 46, 36)}<g opacity=".3">${tile(b.id, 314, mid(two) + 10, 36)}</g>
      <rect x="307" y="${mid(two) - 53}" width="50" height="50" fill="none" stroke="${INK}" stroke-width="3"/>
      ${text(332, mid(two) - 66, '你要说哪一种？', { size: 16, fill: SOFT, anchor: 'middle' })}
      ${rows(two, () => a.id, [359, mid(two) - 28], { stroke: STEEL, patch: false })}`),
  ].join('\n'));
}

// ── 实验 ───────────────────────────────────────────────────────────────

interface Results {
  models: { name: string }[];
  gold: Record<string, boolean>;
  rows: { model: string; lang: Lang; round: number; id: string; kind: 'plain' | 'a' | 'b'; yes: boolean | null }[];
}
const of = (r: Results, lang: Lang, id: string, kind: string, model: string) => r.rows.filter((x) => x.lang === lang && x.id === id && x.kind === kind && x.model === model).sort((x, y) => x.round - y.round);
/** 按分歧大小排：分得最开的在最上面。 */
const ranked = (r: Results, lang: Lang) => SENTENCES.filter((s) => s.plain[lang]).map((s) => {
  const xs = r.rows.filter((x) => x.lang === lang && x.id === s.id && x.kind === 'plain');
  const first = xs.filter((x) => x.yes).length;
  return { s, split: Math.min(first, xs.length - first) / xs.length, first: first / xs.length };
}).sort((x, y) => y.split - x.split || y.first - x.first);
interface Dots { d: number; gap: number; model: number }
const span = (r: Results, m: Dots) => r.models.length * (3 * m.d + 2 * m.gap + m.model) - m.model;
/** 答“是”就是读成第一种，画成方；第二种画成圆；没有答案就空着。三个一组，是同一个模型读三遍。 */
const strip = (r: Results, lang: Lang, x: number, y: number, m: Dots, id: string, kind: string) =>
  r.models.map((mo, k) => of(r, lang, id, kind, mo.name).map((c) => {
    const at = x + k * (3 * m.d + 2 * m.gap + m.model) + c.round * (m.d + m.gap);
    return c.yes === null ? '' : c.yes ? `<rect x="${at.toFixed(1)}" y="${y - m.d / 2}" width="${m.d}" height="${m.d}" fill="${FIRST}"/>` : `<circle cx="${(at + m.d / 2).toFixed(1)}" cy="${y}" r="${m.d / 2 + 0.4}" fill="${SECOND}"/>`;
  }).join('')).join('');
const key = (x: number, y: number, size: number, a: string, b: string) => {
  const next = x + size * 1.2 + wide(a, size) + size * 1.6;
  return `<rect x="${x}" y="${y - size * 0.78}" width="${size * 0.8}" height="${size * 0.8}" fill="${FIRST}"/>${text(x + size * 1.2, y, a, { size, fill: SOFT })}<circle cx="${next + size * 0.42}" cy="${y - size * 0.38}" r="${size * 0.42}" fill="${SECOND}"/>${text(next + size * 1.2, y, b, { size, fill: SOFT })}`;
};

/** README 里的：只画读法不一的那几条，字大，手机上也看得清。 */
function split(lang: Lang, r: Results, phone: boolean): string {
  const say = (en: string, zh: string) => (lang === 'en' ? en : zh);
  const all = ranked(r, lang);
  const list = all.filter((x) => x.split > 0);
  const W = phone ? 388 : 844;
  const big: Dots = { d: 13, gap: 3, model: phone ? 10 : 11 };
  const small: Dots = phone ? { d: 6, gap: 1.6, model: 5 } : { d: 6.5, gap: 1.6, model: 5.5 };
  const title = say(`${list.length} of the ${all.length} rules were read in more than one way`, `${all.length} 条规则里，读法不一的有 ${list.length} 条`);
  const three = say('Three in a row are one model, asked three times.', '三个一组，是同一个模型读三遍。');
  const keys = (y: number, size: number) => key(0, y, size, say('read the first way', '读成第一种意思'), say('read the second way', '读成第二种意思'));
  const width = span(r, small);
  if (phone) {
    const tl = even(title, 21, W);
    let y = 22 + (tl.length - 1) * 27;
    const head = `${block(0, 22, tl, 27, { size: 21, weight: 500 })}${text(0, y + 28, three, { size: 15, fill: SOFT })}${keys(y + 56, 15)}`;
    y += 76;
    const body = list.map(({ s }) => {
      const ls = even(s.plain[lang]!, 18, W);
      const top = y;
      const dots = y + 33 + ls.length * 24;
      y = dots + 44;
      return `<path d="M0 ${top}H${W}" stroke="${LINE}" stroke-width="1.5"/>${block(0, top + 30, ls, 24, { size: 18 })}${strip(r, lang, 0, dots, big, s.id, 'plain')}${strip(r, lang, 0, dots + 23, small, s.id, 'a')}${strip(r, lang, W - width, dots + 23, small, s.id, 'b')}`;
    }).join('\n');
    return svg(W, y - 12, title, `${head}${body}`, 16);
  }
  const P1 = 318;
  const P2 = W - width;
  const TOP = 122;
  const ROW = 58;
  const head = `${text(0, 24, title, { size: 23, weight: 500 })}${keys(62, 15.5)}${text(lang === 'en' ? P1 + 28 : P1, 62, three, { size: 15.5, fill: SOFT })}${text(P1, TOP - 14, say('As people write it', '平时的写法'), { size: 16, weight: 500 })}${text(P2, TOP - 14, say('Said in Tractatus', '用 Tractatus 写'), { size: 16, weight: 500 })}`;
  const body = list.map(({ s }, i) => {
    const y = TOP + i * ROW + ROW / 2;
    const size = lang === 'en' ? 17 : 18;
    const ls = even(s.plain[lang]!, size, P1 - 22);
    return `<path d="M0 ${y - ROW / 2}H${W}" stroke="${LINE}" stroke-width="1.5"/>${block(0, y + 6 - ((ls.length - 1) * 22) / 2, ls, 22, { size })}${strip(r, lang, P1, y, big, s.id, 'plain')}${strip(r, lang, P2, y - 7, small, s.id, 'a')}${strip(r, lang, P2, y + 7, small, s.id, 'b')}`;
  }).join('\n');
  return svg(W, TOP + list.length * ROW, title, `${head}\n${body}`);
}

/** 证据那一页的：每一条都画。 */
function readings(r: Results): string {
  const list = ranked(r, 'zh');
  const [LABEL, TOP, ROW] = [330, 104, 38];
  const big: Dots = { d: 9.5, gap: 2, model: 8 };
  const small: Dots = { d: 5, gap: 1.4, model: 4.6 };
  const P1 = LABEL + 12;
  const P2 = P1 + span(r, big) + 40;
  const P3 = P2 + span(r, small) + 22;
  const names = r.models.map((m, k) => `<g transform="translate(${P1 + k * (3 * big.d + 2 * big.gap + big.model) + 14} ${TOP - 12}) rotate(-40)">${text(0, 0, m.name.replace(/ \d+(\.\d+)?$/, ''), { size: 14, fill: SOFT })}</g>`).join('');
  const heads = [
    text(0, TOP - 14, '人们平时的写法', { size: 15.5, weight: 500 }),
    text(P2, TOP - 34, '用 Tractatus 说', { size: 15.5, weight: 500 }),
    text(P2, TOP - 14, '第一种意思', { size: 13.5, fill: SOFT }),
    text(P3, TOP - 14, '第二种意思', { size: 13.5, fill: SOFT }),
  ].join('');
  const W = Math.ceil(P3 + span(r, small) + 2);
  const body = list.map(({ s }, i) => {
    const y = TOP + i * ROW + ROW / 2;
    const ls = even(s.plain.zh!, 15.5, LABEL);
    return `<path d="M0 ${y - ROW / 2}H${W}" stroke="${LINE}"/>${block(0, y + 5.5 - ((ls.length - 1) * 17.5) / 2, ls, 17.5, { size: 15.5 })}${strip(r, 'zh', P1, y, big, s.id, 'plain')}${strip(r, 'zh', P2, y, small, s.id, 'a')}${strip(r, 'zh', P3, y, small, s.id, 'b')}`;
  }).join('\n');
  return svg(W, TOP + list.length * ROW, '每条规则，各家模型读成了哪一种', `${key(0, 12, 14.5, '读成第一种意思', '读成第二种意思')}${heads}${names}\n${body}`);
}

/** 标题旁边的标志，和网页上的一样。 */
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="64" height="64"><path fill="${STEEL}" d="M0 0h16v16H0z"/><path fill="#fff" d="M3 3h4.5v4.5H3zM3 8.5h4.5V13H3zM8.5 8.5H13V13H8.5z"/></svg>\n`;

mkdirSync('docs/media', { recursive: true });
const put = (name: string, s: string) => writeFileSync(`docs/media/${name}.svg`, s);
put('logo', LOGO);
put('idea', idea());
const r: Results | undefined = existsSync('bench/results/read.json') ? JSON.parse(readFileSync('bench/results/read.json', 'utf8')) : undefined;
if (r) put('readings', readings(r));
for (const phone of [false, true]) {
  const size = phone ? '.phone' : '';
  put(`same${size}`, same(phone));
  for (const lang of ['en', 'zh'] as const) {
    put(`memo.${lang}${size}`, memo(lang, phone));
    put(`flow.${lang}${size}`, flow(lang, phone));
    if (r) put(`split.${lang}${size}`, split(lang, r, phone));
  }
}

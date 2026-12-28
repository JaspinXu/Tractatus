/** 网页版：左扇英文，右扇中文，改哪一边都行，另一边跟着变；中间是两边共同的意思。 */
import spear from '../examples/spear-draft.tract' with { type: 'text' };
import refund from '../examples/refund-draft.tract' with { type: 'text' };
import release from '../examples/release.tract' with { type: 'text' };
import loan from '../examples/loan-draft.tract' with { type: 'text' };
import family from '../examples/family.tract' with { type: 'text' };
import door from '../examples/door-draft.tract' with { type: 'text' };
import memo from '../examples/memo-draft.tract' with { type: 'text' };
import fund from '../examples/fund-draft.tract' with { type: 'text' };
import expense from '../examples/expense-audit.tract' with { type: 'text' };
import { compile, complete, conflicts, judge, suggest, type Conflict, type Program, type Report } from '../src/index.ts';
import { needKey, type Told } from '../src/logic/world.ts';
import { literal as enLiteral } from '../src/lang/en.ts';
import { literal as zhLiteral } from '../src/lang/zh.ts';
import { Ctx } from '../src/lang/grammar.ts';
import { Rat } from '../src/lang/rational.ts';
import { lex } from '../src/lang/text.ts';
import type { Lang } from '../src/lang/types.ts';
import { settle } from '../src/logic/settle.ts';
import { listed } from '../src/logic/why.ts';
import { glyph, picture } from './glyph.ts';

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LANGS: Lang[] = ['en', 'zh'];
const other = (l: Lang): Lang => (l === 'en' ? 'zh' : 'en');
const tag = { en: 'en', zh: 'zh-Hans' };
type Both = Record<Lang, string>;

/** 三格一行：左、门梃、右。 */
const pair = (cls: string, text: Both, mid = '', button?: string) =>
  `<${button === undefined ? 'div' : `button type="button" ${button}`} class="${cls}">${LANGS.map((l) => `<div class="cell ${l}" lang="${tag[l]}">${text[l]}</div>`).join(`<div class="mark">${mid}</div>`)}</${button === undefined ? 'div' : 'button'}>`;

// ── 开场 ───────────────────────────────────────────────────────────────

const HERO = `A customer is a kind of thing. = 顾客是一种事物。
A product is a kind of thing. = 商品是一种事物。
A customer can like a product. = 顾客可以喜欢商品。
`;
const ASKED: Both = { en: 'Every customer likes a product.', zh: '每个顾客都喜欢某个商品。' };

function hero(chosen?: number): void {
  const box = $('.hero');
  const p = compile(HERO + ASKED.en);
  const readings = p.problems[0].readings!;
  const pics = [picture([[0, 1], [1, 0], [2, 2]]), picture([[0, 1], [1, 1], [2, 1]])];
  if (chosen === undefined) {
    box.innerHTML = [
      pair('pair', { en: `<p class="big">${ASKED.en}</p><p class="why">The same product, or one each? The sentence does not say. Pick what you mean.</p>`, zh: `<p class="big" lang="zh-Hans">${ASKED.zh}</p><p class="why">是同一个商品，还是各有各的？这句话没有说。请选你要说的那一种。</p>` }, `<div class="unsettled">${readings.map((r) => glyph(r.id)).join('')}</div>`),
      ...readings.map((r, i) => pair('pair choice', { en: esc(r.en), zh: esc(r.zh) }, pics[i], `data-pick="${i}"`)),
    ].join('');
    return;
  }
  const r = readings[chosen];
  const same = chosen === 1;
  box.innerHTML = [
    pair('pair', {
      en: `<p class="big">${esc(r.en)}</p><p class="why">${same ? 'One product, liked by all of them.' : 'Each has one; it need not be the same.'} Two languages, one meaning: the mark in the middle belongs to both.</p>`,
      zh: `<p class="big" lang="zh-Hans">${esc(r.zh)}</p><p class="why">${same ? '同一个商品，人人都喜欢。' : '各有各喜欢的，不必是同一个。'}两种语言，一个意思：中间这枚记号是两边共有的。</p>`,
    }, glyph(r.id)),
    pair('pair again', { en: '<button type="button" class="key" data-again>Ask it again</button>', zh: '<button type="button" class="key" data-again>再问一次</button>' }, pics[chosen]),
  ].join('');
}

// ── 文字 ───────────────────────────────────────────────────────────────

interface Row {
  id: number;
  kind: 'text' | 'head' | 'note';
  text: Both;
  /** 哪一边是作者写的；另一边跟着它变。 */
  src: Lang;
  /** 两边都是写好的：定义的对照、双语的标题。 */
  both: boolean;
  el: HTMLElement;
  /** 展开了骨架。 */
  open?: boolean;
}

const SAMPLES: { key: string; name: Both; text: string }[] = [
  { key: 'spear', name: { en: 'Spear and shield', zh: '矛与盾' }, text: spear },
  { key: 'refund', name: { en: 'Refund desk', zh: '退款台' }, text: refund },
  { key: 'loan', name: { en: 'Loan desk', zh: '贷款预审' }, text: loan },
  { key: 'release', name: { en: 'Agent rules', zh: '给 agent 的规则' }, text: release },
  { key: 'family', name: { en: 'Family', zh: '家谱' }, text: family },
  { key: 'blank', name: { en: 'Blank', zh: '空白' }, text: '' },
];
/** 网址后面加 #名字，就直接打开那一篇；README 里的例子都这么链过来。这几篇不摆在外面。 */
const LINKED: Record<string, string> = { ...Object.fromEntries(SAMPLES.map((s) => [s.key, s.text])), door, memo, fund, expense };

let rows: Row[] = [];
let ids = 0;
let told: Told[] = [];
let no = new Set<string>();
let program: Program;
let active: { row: Row; lang: Lang } | undefined;
const doc = $('.doc');
const hasHan = (s: string) => /\p{Script=Han}/u.test(s);

function newRow(init: Partial<Row> = {}): Row {
  const row: Row = { id: ++ids, kind: 'text', text: { en: '', zh: '' }, src: 'en', both: false, el: document.createElement('section'), ...init };
  row.el.className = 'row pair';
  row.el.innerHTML = `<div class="cell en"><textarea rows="1" lang="en" spellcheck="false" autocapitalize="off"></textarea></div><div class="mark"><span class="no"></span><button type="button" class="glyph-button" aria-label="Meaning"></button></div><div class="cell zh"><textarea rows="1" lang="zh-Hans" spellcheck="false"></textarea></div><div class="under"></div>`;
  for (const l of LANGS) {
    const t = field(row, l);
    t.addEventListener('input', () => typed(row, l));
    t.addEventListener('keydown', (e) => keys(e, row, l));
    t.addEventListener('focus', () => ((active = { row, lang: l }), tiles()));
    t.addEventListener('blur', () => program?.problems.some((x) => x.code === 'unfinished') && setTimeout(paint));
    t.addEventListener('paste', (e) => pasted(e, row));
    t.closest('.cell')!.addEventListener('pointerdown', (e) => {
      if (e.target !== t) (e.preventDefault(), t.focus());
    });
  }
  $('.glyph-button', row.el).addEventListener('click', () => ((row.open = !row.open), paint()));
  return row;
}
const field = (row: Row, l: Lang) => $<HTMLTextAreaElement>(`.cell.${l} textarea`, row.el);

/** 一篇文字拆成一行一句。 */
function split(text: string): Row[] {
  const p = compile(text);
  const parts = [
    ...p.heads.map((h) => ({ a: h.a, row: twoSided('head', h.text) })),
    ...p.notes.map((n) => ({ a: n.a, row: twoSided('note', n.text) })),
    ...p.items.map((x) => {
      const src: Lang = x.lang;
      const row = newRow({ src, both: !!x.link && x.ast?.t === 'def' });
      row.text[src] = x.text;
      if (x.link) row.text[x.link.lang] = x.link.text;
      return { a: x.a, row };
    }),
  ].sort((x, y) => x.a - y.a);
  return parts.map((x) => x.row);
}
function twoSided(kind: 'head' | 'note', text: string): Row {
  const parts = text.split(/\s+=\s+/);
  const row = newRow({ kind, src: hasHan(parts[0]) ? 'zh' : 'en', both: parts.length === 2 });
  if (parts.length === 2) {
    const zh = parts.findIndex(hasHan);
    row.text = { zh: parts[zh < 0 ? 1 : zh], en: parts[zh === 0 ? 1 : 0] };
  } else row.text[row.src] = text;
  return row;
}

/** 行拼回一篇文字，并记住每一行从哪里开始。 */
function join(): { text: string; at: { row: Row; a: number }[] } {
  let text = '';
  const at: { row: Row; a: number }[] = [];
  for (const row of rows) {
    const mine = row.text[row.src].trim();
    const its = row.both ? row.text[other(row.src)].trim() : '';
    if (!mine && !its) continue;
    at.push({ row, a: text.length });
    const line = [mine, its].filter(Boolean).join(' = ');
    text += `${row.kind === 'head' ? '# ' : row.kind === 'note' ? '> ' : ''}${line}\n${row.kind === 'head' ? '\n' : ''}`;
  }
  return { text, at };
}

function typed(row: Row, l: Lang): void {
  own = true;
  const t = field(row, l);
  let v = t.value;
  const mark = /^(#+|>)\s/.exec(v);
  if (mark && row.kind === 'text') {
    row.kind = mark[1] === '>' ? 'note' : 'head';
    v = v.slice(mark[0].length);
    t.value = v;
  }
  row.text[l] = v;
  const def = row.kind !== 'text' || isDef(row);
  // 定义和标题两边各写各的；别的句子，动了哪边哪边就是原文
  if (def && l !== row.src && row.text[row.src].trim()) row.both = !!v.trim();
  else if (!(def && l === row.src)) (row.src = l), (row.both = false);
  // 文字长了，一次重算要久一点：等手停下来再算
  clearTimeout(later);
  if (cost < 45) update();
  else later = setTimeout(update, 110);
}
let later: ReturnType<typeof setTimeout> | undefined;
let cost = 0;
const itemOf = new Map<Row, number>();
const isDef = (row: Row) => program?.items[itemOf.get(row) ?? -1]?.ast?.t === 'def';

function keys(e: KeyboardEvent, row: Row, l: Lang): void {
  const t = field(row, l);
  if (e.isComposing || e.keyCode === 229) return;
  const i = rows.indexOf(row);
  const line = t.value.slice(0, t.selectionStart).split('\n').at(-1)!;
  if (e.key === 'Tab' && !e.shiftKey && active) {
    const first = $<HTMLButtonElement>('.tiles button', row.el);
    if (first) (e.preventDefault(), first.click());
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const bullet = /^(\s*)- /.exec(line);
    if (/[:：]\s*$/.test(line)) return insert(t, `\n${bullet ? `${bullet[1]}  ` : ''}- `);
    if (bullet) {
      if (line.trim() !== '-') return insert(t, `\n${bullet[1]}- `);
      t.setSelectionRange(t.selectionStart - line.length, t.selectionStart);
      return insert(t, bullet[1].length >= 2 ? `${bullet[1].slice(2)}- ` : '');
    }
    const rest = t.value.slice(t.selectionEnd).trim();
    if (rest) {
      row.text[l] = t.value = t.value.slice(0, t.selectionStart).trimEnd();
      row.src = l;
    }
    const next = newRow({ src: l });
    next.text[l] = rest;
    rows.splice(i + 1, 0, next);
    row.el.after(next.el);
    update();
    field(next, l).focus();
    field(next, l).setSelectionRange(0, 0);
  } else if (e.key === 'Backspace' && !t.value && rows.length > 1) {
    e.preventDefault();
    if (row.kind !== 'text') row.kind = 'text';
    else {
      rows.splice(i, 1);
      row.el.remove();
      const to = field(rows[Math.max(0, i - 1)], l);
      to.focus();
      to.setSelectionRange(to.value.length, to.value.length);
    }
    update();
  } else if ((e.key === 'ArrowUp' && !t.value.slice(0, t.selectionStart).includes('\n')) || (e.key === 'ArrowDown' && !t.value.slice(t.selectionEnd).includes('\n'))) {
    // 一行里折成几行时，先让光标在里面走
    const pos = t.selectionStart;
    requestAnimationFrame(() => {
      if (document.activeElement !== t || t.selectionStart !== pos) return;
      const to = rows[i + (e.key === 'ArrowUp' ? -1 : 1)];
      if (to) field(to, l).focus();
    });
  }
}
function insert(t: HTMLTextAreaElement, s: string): void {
  t.setRangeText(s, t.selectionStart, t.selectionEnd, 'end');
  t.dispatchEvent(new Event('input'));
}
function pasted(e: ClipboardEvent, row: Row): void {
  const text = e.clipboardData?.getData('text/plain') ?? '';
  const more = split(text);
  if (more.length < 2) return;
  e.preventDefault();
  own = true;
  const i = rows.indexOf(row);
  const empty = !row.text.en.trim() && !row.text.zh.trim();
  rows.splice(empty ? i : i + 1, empty ? 1 : 0, ...more);
  load(rows);
}

// ── 重算与呈现 ─────────────────────────────────────────────────────────

/** 写到一半关掉也不丢：文字存在这台机器的浏览器里，下次打开接着写。own：亲手写过，不只是点了点按钮。 */
const KEPT = 'tractatus';
/** 亲手写过的几篇。换到别的例子之前先收在这里，不会被盖掉。 */
const MINE = 'tractatus:mine';
interface Kept { sample?: string; text: string; own?: boolean }
const stored = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    // 存的东西读不出来，就当没有
    return null;
  }
};
const store = (key: string, x: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(x));
  } catch {
    // 隐私模式下可能不让存，那就不存
  }
};
const mine = () => {
  const all = stored<string[]>(MINE);
  return Array.isArray(all) ? all : [];
};
/** 换篇之前收好；原来就收着的那一篇，更新它，清空了就不留。 */
function stash({ sample: key = '', text, own: by }: Kept): void {
  if (!by) return;
  const all = mine();
  const at = key.startsWith('mine') ? +key.slice(4) : all.indexOf(text);
  all[at < 0 ? all.length : at] = text;
  store(MINE, all.filter((x) => x.trim()));
}
let sample: string | undefined;
let own = false;
let reports: Record<Lang, Report>;
let clashes: Record<Lang, Conflict[]>;
let last = { text: '', at: [] as { row: Row; a: number }[] };

function update(): void {
  const from = performance.now();
  if (rows.at(-1)?.text.en || rows.at(-1)?.text.zh || rows.at(-1)?.kind !== 'text') {
    const extra = newRow({ src: rows.at(-1)?.src ?? 'en' });
    rows.push(extra);
    doc.append(extra.el);
  }
  last = join();
  program = compile(last.text);
  itemOf.clear();
  program.items.forEach((x, i) => {
    const row = last.at.findLast((y) => y.a <= x.a)?.row;
    if (row && !itemOf.has(row)) itemOf.set(row, i);
  });
  reports = { en: judge(program, { lang: 'en', told, no }), zh: judge(program, { lang: 'zh', told, no }) };
  clashes = { en: conflicts(program, 'en'), zh: conflicts(program, 'zh') };
  paint();
  cost = performance.now() - from;
  store(KEPT, { sample, text: last.text, own });
}

function paint(): void {
  const rowOf = new Map([...itemOf].map(([r, i]) => [i, r]));
  const heads = program.heads;
  let section = 0;
  for (const row of rows) {
    const i = itemOf.get(row);
    const x = i === undefined ? undefined : program.items[i];
    const problem = i === undefined ? undefined : program.problems.find((p) => p.item === i);
    // 正在写的句子还没写完，不急着说它不对
    const writing = problem?.code === 'unfinished' && active?.row === row && !!row.el.contains(document.activeElement);
    // 说的是哪个动词，两种语言各说各的
    const knot = (l: Lang) => (i === undefined ? undefined : reports[l].problems.find((p) => p.item === i && p.code === 'paradox'));
    const paradox = knot('en');
    const blank = !row.text.en.trim() && !row.text.zh.trim();
    const mine = clashes.en.flatMap((c, k) => (i !== undefined && c.items.includes(i) ? [k] : []));

    // 另一边
    for (const l of LANGS) {
      const t = field(row, l);
      // 写完了却读不懂：另一边还留着上一句的译文就误导人了。没写完时先留着，免得闪
      if (row.kind === 'text' && l !== row.src && !row.both && problem && problem.code !== 'unfinished') row.text[l] = '';
      if (row.kind === 'text' && x?.id && l !== row.src && !row.both && x.ast) {
        let text = '';
        if (x.ast.t === 'def') t.placeholder = l === 'en' ? 'Say it in English' : '用中文怎么说';
        else {
          try {
            text = program.say(x, l);
          } catch {
            text = '';
          }
        }
        row.text[l] = text;
      } else if (blank) t.placeholder = rows.length === 1 || row === rows.at(-1) ? (l === 'en' ? 'Write a sentence, or ask a question' : '写一句话，或者问一个问题') : '';
      if (!blank && !(row.kind === 'text' && x?.ast?.t === 'def')) t.placeholder = '';
      if (t.value !== row.text[l]) t.value = row.text[l];
      t.closest('.cell')!.classList.toggle('src', l === row.src || row.both);
      if (!CSS.supports('field-sizing', 'content')) (t.style.height = 'auto'), (t.style.height = `${t.scrollHeight}px`);
      t.setAttribute('aria-label', `${x ? `${x.no} ` : ''}${l === 'en' ? 'English' : '中文'}`);
    }

    row.el.classList.toggle('head', row.kind === 'head');
    row.el.classList.toggle('note', row.kind === 'note');
    row.el.classList.toggle('broken', !!(problem || paradox) && !writing);
    row.el.classList.toggle('stale', !!problem);
    row.el.classList.toggle('clash', mine.some((k) => clashes.en[k].kind !== 'ruled') && !problem);
    if (row.kind === 'head' && !blank) section++;
    $('.no', row.el).textContent = row.kind === 'head' ? (blank ? '' : heads[section - 1]?.no ?? '') : x?.no ?? '';
    const g = $<HTMLButtonElement>('.glyph-button', row.el);
    g.hidden = row.kind !== 'text' || !x;
    const want = problem ? '' : x?.id ?? '';
    if (g.dataset.id !== want) (g.innerHTML = glyph(want || undefined)), (g.dataset.id = want);
    g.setAttribute('aria-label', `Meaning of ${x?.no ?? ''}`);
    g.setAttribute('aria-expanded', String(!!row.open));

    // 下面接着说的
    const lines: string[] = [];
    if (row.open && x?.id) {
      const f = x.logic || (x.key ?? '');
      lines.push(pair('line bones', { en: `${esc(f)}`, zh: `两种语言共用的指纹：${x.id}` }));
    }
    if ((problem || paradox) && !writing) {
      const p = (problem ?? paradox)!;
      lines.push(pair('line trouble', { en: esc(program.tell(p, 'en')), zh: esc(program.tell(problem ?? knot('zh')!, 'zh')) }));
      for (const [k, r] of (p.readings ?? []).entries()) lines.push(pair('reading', { en: esc(r.en), zh: esc(r.zh) }, glyph(r.id), `data-row="${row.id}" data-read="${k}"`));
    }
    const answer = i === undefined ? -1 : reports.en.answers.findIndex((a) => a.item === i);
    if (answer >= 0) lines.push(pair('line answer', { en: esc(reports.en.answers[answer].text), zh: esc(reports.zh.answers[answer].text) }));
    reports.en.failed.forEach((f, k) => f.items[1] === i && lines.push(pair('line trouble', { en: esc(f.text), zh: esc(reports.zh.failed[k].text) })));
    reports.en.clashes.forEach((c, k) => Math.max(...c.items) === i && lines.push(pair('line trouble', { en: esc(c.text), zh: esc(reports.zh.clashes[k].text) })));
    reports.en.broken.forEach((b, k) => b.items[0] === i && lines.push(pair('line trouble', { en: `Not as required: ${esc(b.text)}`, zh: `要求没有做到：${esc(reports.zh.broken[k].text)}` })));
    reports.en.unsure.forEach((u, k) => u.items[0] === i && lines.push(pair('line trouble', { en: esc(u.text), zh: esc(reports.zh.unsure[k].text) })));
    clashes.en.forEach((c, k) => Math.max(...c.items) === i && lines.push(scene(k)));
    reports.en.notes.forEach((n, k) => n.items[0] === i && lines.push(pair('line bones', { en: esc(n.text), zh: esc(reports.zh.notes[k].text) })));
    const under = $('.under', row.el);
    const html = lines.join('');
    if (under.dataset.html !== html) (under.innerHTML = html), (under.dataset.html = html);
  }
  tiles();
  status();
  after();
  wires(rowOf);
}

/** 接在 when 后面，头一个字母小写；名字和字母不动。 */
const lower = (s: string) => (/^[A-Z]'s\b/.test(s) || [...program.lex.names.values()].some((n) => Object.values(n.forms).some((f) => s.startsWith(f))) ? s : s[0].toLowerCase() + s.slice(1));

/** 会撞上的一处：和谁撞、什么情形、结果，以及怎么了结。 */
function scene(k: number): string {
  const c = { en: clashes.en[k], zh: clashes.zh[k] };
  const at = Math.max(...c.en.items);
  const nos = [...c.en.items].sort((a, b) => a - b).filter((i) => i !== at).map((i) => program.items[i].no);
  if (c.en.kind === 'never') return pair('line trouble', { en: esc(c.en.text), zh: esc(c.zh.text) });
  const ways = settle(program, c.en);
  const keysOf = (l: Lang) => (ways.length ? `<div class="keys">${ways.map((w, i) => `<button type="button" class="key" data-settle="${k}" data-way="${i}">${l === 'en' ? `Let ${program.items[w.wins].no} win` : `以 ${program.items[w.wins].no} 为准`}</button>`).join('')}</div>` : '');
  const self = !!c.en.sides && c.en.sides[0] === c.en.sides[1];
  const title: Both = self ? { en: 'Clashes with itself', zh: '会和自己撞上' }
    : c.en.kind === 'ruled' ? { en: `Together with ${listed(nos, 'en')}, this rules out:`, zh: `和 ${listed(nos, 'zh')} 合起来，就是不许有这种情形` }
    : c.en.kind === 'torn' ? { en: `Cannot be met together with ${listed(nos, 'en')}`, zh: `和 ${listed(nos, 'zh')} 没法同时做到` }
    : { en: `Clashes with ${listed(nos, 'en')}`, zh: `和 ${listed(nos, 'zh')} 会撞上` };
  const advice = (l: Lang) => (c[l].advice ? `<p>${esc(c[l].advice!)}</p>` : '');
  // 规则和要求合起来不许有的情形，多半正是作者的意思：只问一句
  if (c.en.kind === 'ruled') return pair('line bones', {
    en: `<p>${title.en} ${esc(lower(c.en.scene))} If that is what you mean, leave it.</p>${keysOf('en')}`,
    zh: `<p>${title.zh}：${esc(c.zh.scene)}本意如此，就不用改。</p>${keysOf('zh')}`,
  });
  return pair('line scene', {
    en: `<p><b>${title.en}</b> when ${esc(lower(c.en.scene))}</p><p class="out">${esc(c.en.text)}</p>${advice('en')}${keysOf('en')}`,
    zh: `<p><b>${title.zh}</b>，比如${esc(c.zh.scene)}</p><p class="out">${esc(c.zh.text)}</p>${advice('zh')}${keysOf('zh')}`,
  });
}

function status(): void {
  const r = reports.en;
  const said = program.items.filter((x) => x.id).length;
  const writing = active?.row.el.contains(document.activeElement) ? itemOf.get(active.row) : undefined;
  const bad = { read: program.problems.filter((x) => !(x.code === 'unfinished' && x.item === writing)).length + r.problems.filter((x) => x.code === 'paradox').length, clash: clashes.en.filter((c) => c.kind !== 'ruled').length + r.clashes.length, rest: r.broken.length + r.failed.length, dark: r.unsure.length };
  const en: string[] = [];
  const zh: string[] = [];
  if (bad.read) en.push(`${bad.read} not clear yet`), zh.push(`${bad.read} 句还没说清楚`);
  if (bad.clash) en.push(`${bad.clash} ${bad.clash > 1 ? 'clashes' : 'clash'} to settle`), zh.push(`${bad.clash} 处会撞上`);
  if (bad.rest) en.push(`${bad.rest} not as expected`), zh.push(`${bad.rest} 处不合要求`);
  if (bad.dark) en.push(`${bad.dark} cannot be told yet`), zh.push(`${bad.dark} 处还看不出来`);
  const text: Both = en.length ? { en: `${en.join(', ')}.`, zh: `${zh.join('，')}。` } : said ? { en: 'Every sentence has one meaning, and no two clash.', zh: '每句话只有一个意思，彼此没有矛盾。' } : { en: 'Start with a kind of thing: “A customer is a kind of thing.”', zh: '先说有什么事物：“顾客是一种事物。”' };
  const box = $('.status');
  box.classList.toggle('bad', en.length > 0);
  box.classList.toggle('good', !en.length);
  for (const l of LANGS) {
    const cell = $(`.cell.${l}`, box);
    if (cell.textContent !== text[l]) cell.textContent = text[l];
  }
}

/** 文字之后：要先弄清楚的事，和要做的事。 */
function after(): void {
  const { needs } = reports.en;
  const out: string[] = [];
  if (needs.length) {
    out.push(pair('pair title', { en: '<h2>To find out first</h2>', zh: '<h2 lang="zh-Hans">要先弄清楚</h2>' }));
    needs.forEach((n, i) => {
      const ctl = (l: Lang) => (n.need.t === 'judge'
        ? `<div class="keys"><button type="button" class="key" data-need="${i}" data-say="yes">${l === 'en' ? 'Yes' : '是'}</button> <button type="button" class="key" data-need="${i}" data-say="no">${l === 'en' ? 'No' : '不是'}</button></div>`
        : `<form class="keys" data-need="${i}"><input aria-label="${esc(reports[l].needs[i].text)}" placeholder="${l === 'en' ? 'e.g. 12' : '例如 12'}"> <button class="key">${l === 'en' ? 'Tell it' : '告诉它'}</button></form>`);
      out.push(pair('pair', { en: esc(needs[i].text) + ctl('en'), zh: esc(reports.zh.needs[i].text) + ctl('zh') }));
    });
  }
  const { todo } = reports.en;
  if (todo.length) {
    const sound = !clashes.en.length && reports.en.ok;
    out.push(pair('pair title', { en: `<h2>${sound ? 'What it tells you to do' : 'What it would do, once settled'}</h2>`, zh: `<h2 lang="zh-Hans">${sound ? '它要你做的事' : '理清之后要做的事'}</h2>` }));
    todo.forEach((t, i) => out.push(pair('pair', { en: `${esc(t.text)} <span class="because">(${program.items[t.item].no})</span>`, zh: `${esc(reports.zh.todo[i].text)} <span class="because">（${program.items[t.item].no}）</span>` })));
  }
  const box = $('.after');
  const html = out.join('');
  if (box.dataset.html !== html) (box.innerHTML = html), (box.dataset.html = html);
}

/** 从一句到另一句的红线：它们会撞上。 */
function wires(rowOf: Map<number, Row>): void {
  $('.wires')?.remove();
  // 只问一句的（合起来不许有的情形），不算打架，不连红线
  const drawn = clashes.en.filter((c) => c.kind !== 'ruled');
  if (!drawn.length) return;
  const base = doc.getBoundingClientRect();
  const y = (i: number) => {
    const r = $('.mark', rowOf.get(i)!.el).getBoundingClientRect();
    return r.top - base.top + 21;
  };
  const m = $('.mark', rows[0].el).getBoundingClientRect();
  const left = m.left - base.left;
  const right = m.right - base.left;
  const paths = drawn.map((c, k) => {
    const ys = c.items.filter((i) => rowOf.has(i)).map(y).sort((a, b) => a - b);
    if (ys.length < 2) return '';
    // 几处冲突分在门梃两侧，错开一点，线不叠在一起
    const side = k % 2 ? right : left;
    const out = side + (k % 2 ? 1 : -1) * (5 + 5 * Math.floor(k / 2));
    return `<path d="M${out} ${ys[0]}V${ys.at(-1)}${ys.map((v) => `M${side} ${v}H${out}`).join('')}"/>`;
  });
  doc.insertAdjacentHTML('beforeend', `<svg class="wires" aria-hidden="true">${paths.join('')}</svg>`);
}

/** 接下来能写的词，摆成一排牌子，点一下就接上。 */
function tiles(): void {
  for (const old of document.querySelectorAll('.tiles')) if (!active || !active.row.el.contains(old) || !old.closest(`.cell.${active.lang}`)) old.remove();
  if (!active || active.row.kind !== 'text' || document.activeElement !== field(active.row, active.lang)) return;
  const { row, lang } = active;
  const t = field(row, lang);
  const cell = t.closest('.cell')!;
  const before = t.value.slice(0, t.selectionStart);
  const ended = /[.。?？]\s*$/.test(before) || t.selectionStart < t.value.trimEnd().length;
  const next = ended ? [] : suggest(program, before.replace(/^[\s\S]*\n\s*- /, ''), lang).slice(0, lang === 'zh' ? 12 : 10);
  const html = next.map((w) => `<button type="button" tabindex="-1">${esc(w)}</button>`).join('');
  let box = $('.tiles', cell);
  if (!html) return box?.remove();
  if (!box) {
    box = document.createElement('div');
    box.className = 'tiles';
    box.addEventListener('pointerdown', (e) => e.preventDefault());
    box.addEventListener('click', (e) => {
      const b = (e.target as Element).closest('button');
      if (!b) return;
      const f = field(row, lang);
      const head = f.value.slice(0, f.selectionStart);
      const line = /[\s\S]*\n\s*- /.exec(head)?.[0] ?? '';
      const done = line + complete(head.slice(line.length), b.textContent!, lang) + (lang === 'en' ? ' ' : '');
      f.value = done + f.value.slice(f.selectionStart);
      f.setSelectionRange(done.length, done.length);
      typed(row, lang);
    });
    cell.append(box);
  }
  if (box.dataset.html !== html) (box.innerHTML = html), (box.dataset.html = html);
}

// ── 动作 ───────────────────────────────────────────────────────────────

function load(next: Row[]): void {
  rows = next.length ? next : [newRow()];
  doc.replaceChildren(...rows.map((r) => r.el));
  update();
}
function open(text: string, key?: string, by = false): void {
  told = [];
  no = new Set();
  active = undefined;
  sample = key;
  own = by;
  load(split(text));
  samples();
}
/** 例子的牌子；自己写过的，一篇多一块。 */
function samples(): void {
  const all = [...SAMPLES, ...mine().map((_, i) => ({ key: `mine${i}`, name: { en: `My text${i ? ` ${i + 1}` : ''}`, zh: `我写的${i ? ` ${i + 1}` : ''}` } }))];
  $('.samples').innerHTML = LANGS.map((l) => `<div class="cell ${l}" lang="${tag[l]}">${all.map((s) => `<button type="button" data-key="${s.key}" aria-pressed="${s.key === sample}">${s.name[l]}</button>`).join('')}</div>`).join('<div class="mark"></div>');
}
/** 网址跟着打开的那一篇走，复制下来就是它的链接。 */
function address(key?: string): void {
  try {
    history.replaceState(null, '', key ? `#${key}` : location.pathname + location.search);
  } catch {
    // 双击打开的本地文件，有的浏览器不让改网址
  }
}
/** 打开网址里写着的那一篇，把它摆到眼前。点链接进来的总是原样；刷新的，接着改。 */
function linked(e?: Event): boolean {
  const key = location.hash.slice(1);
  if (!Object.hasOwn(LINKED, key)) return false;
  const was = stored<Kept>(KEPT);
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (!e && visit?.type !== 'navigate' && was?.sample === key) open(was.text, key, was.own);
  else {
    if (was) stash(was);
    open(LINKED[key], key);
  }
  requestAnimationFrame(() => $('.samples').scrollIntoView());
  return true;
}
const smooth = (f: () => void) => ('startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches ? void document.startViewTransition(f) : f());

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('button');
  if (!b) return;
  const d = b.dataset;
  if (d.pick !== undefined) smooth(() => hero(+d.pick!));
  if (d.again !== undefined) smooth(() => hero());
  // 正写着自己那一篇，再点它不动
  if (d.key && !(d.key === sample && d.key.startsWith('mine'))) {
    const text = d.key.startsWith('mine') ? mine()[+d.key.slice(4)] : LINKED[d.key];
    stash({ sample, text: last.text, own });
    // 收的时候可能少了一篇（清空了的），序号跟着变
    const at = mine().indexOf(text);
    open(text, d.key.startsWith('mine') ? `mine${at}` : d.key, d.key.startsWith('mine'));
    address(d.key.startsWith('mine') ? undefined : d.key);
  }
  if (d.read !== undefined) {
    const row = rows.find((r) => r.id === +d.row!)!;
    const p = program.problems.find((x) => x.item === itemOf.get(row))!;
    row.text[row.src] = p.readings![+d.read][row.src];
    row.both = false;
    update();
    field(row, row.src).focus();
  }
  if (d.settle !== undefined) {
    const way = settle(program, clashes.en[+d.settle])[+d.way!];
    const row = [...itemOf].find(([, i]) => i === way.item)![0];
    row.text[row.src] = way.text[row.src];
    row.both = false;
    update();
    row.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  if (d.need !== undefined && d.say) {
    const n = reports.en.needs[+d.need].need;
    if (n.t !== 'judge') return;
    if (d.say === 'yes') told.push({ p: n.p, xs: n.xs });
    else no.add(needKey(n));
    update();
  }
  if (d.do === 'save') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([last.text], { type: 'text/plain' }));
    a.download = 'text.tract';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  if (d.do === 'open') $('input[type=file]').click();
  if (b.classList.contains('handle')) smooth(() => (document.body.classList.toggle('swap'), paint()));
});

document.addEventListener('submit', (e) => {
  const f = e.target as HTMLFormElement;
  e.preventDefault();
  const n = reports.en.needs[+f.dataset.need!].need;
  const box = $<HTMLInputElement>('input', f);
  const raw = box.value.trim();
  if (n.t !== 'look' || !raw) return;
  const a = program.lex.attrs.get(n.f)!;
  const toks = lex(raw);
  const v = [enLiteral, zhLiteral].flatMap((read) => read(new Ctx(toks, program.lex), 0).filter((h) => h.i === toks.length).map((h) => h.v))[0];
  let val: string | undefined;
  if (a.type.k === 'text') val = `=${raw}`;
  else if (a.type.k === 'num' && v?.t === 'num') {
    const u = v.unit ?? a.unit;
    val = `#${Rat.of(v.n).mul(Rat.of(u ? program.lex.units.get(u)!.factor : 1))}`;
  } else if (a.type.k === 'obj') val = [...program.lex.names.values()].find((x) => Object.values(x.forms).includes(raw))?.id;
  if (!val) return box.select();
  told.push({ f: n.f, x: n.x, val });
  update();
});

$<HTMLInputElement>('input[type=file]').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  if (input.files?.[0]) {
    const text = await input.files[0].text();
    stash({ sample, text: last.text, own });
    open(text);
    address();
  }
  input.value = '';
});
document.addEventListener('selectionchange', () => active && document.activeElement === field(active.row, active.lang) && tiles());
new ResizeObserver(() => program && wires(new Map([...itemOf].map(([r, i]) => [i, r])))).observe(doc);

addEventListener('hashchange', linked);
hero();
if (!linked()) {
  const was = stored<Kept>(KEPT);
  if (was?.text) open(was.text, was.sample, was.own ?? true);
  else open(refund, 'refund');
}

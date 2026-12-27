/**
 * 切词与断句。
 * 拉丁词按空格切；汉字一个字一个记号，怎么连成词由文法去试（所以“两种切法都通”会被发现，而不是被悄悄选掉）。
 */

export type TokKind = 'word' | 'han' | 'num' | 'date' | 'text' | 'punct' | 'bullet';

export interface Tok {
  k: TokKind;
  /** 用来比对的形式：拉丁词小写，标点归一成半角。 */
  s: string;
  raw: string;
  a: number;
  b: number;
  /** 列表符号的缩进。 */
  ind?: number;
  /** 一行的第一个记号。 */
  nl?: true;
}

export type Block =
  | { t: 'head'; level: number; text: string; a: number; b: number }
  | { t: 'note'; text: string; a: number; b: number }
  | { t: 'sentence'; toks: Tok[]; end: '.' | '?' | ''; link: boolean; a: number; b: number };

const PUNCT: Record<string, string> = {
  '，': ',', '、': ',', '；': ';', '：': ':', '（': '(', '）': ')', '％': '%', '！': '!',
  '×': '*', '÷': '/', '−': '-', '–': '-', '＋': '+', '＝': '=', '‘': "'", '’': "'",
};

const HAN = /\p{Script=Han}|[〇々]/u;
const NUM = /\d+(?:\.\d+)?/y;
/** 有的国家用点来分千位。1.125 当小数读，1.500 说不准。 */
export const ODD = /^[1-9]\d{0,2}\.\d\d0$/;
const DATE = /\d{4}-\d{2}-\d{2}(?![\d-])/y;
const WORD = /[\p{L}_](?:[\p{L}\p{M}\d_]|[-'’](?=[\p{L}\d]))*/uy;
const QUOTES: Record<string, string> = { '"': '"', '“': '”', '「': '」', '『': '』' };

/** isn't → is not。两个记号共用同一段原文。 */
const CONTRACTIONS = new Map<string, [string, string]>(Object.entries({
  "isn't": ['is', 'not'], "aren't": ['are', 'not'], "doesn't": ['does', 'not'], "don't": ['do', 'not'], "mustn't": ['must', 'not'], "can't": ['can', 'not'],
}));

function at(re: RegExp, s: string, i: number): string | null {
  re.lastIndex = i;
  const m = re.exec(s);
  return m ? m[0] : null;
}

/** 把一行切成记号，追加到 out。 */
function lexLine(src: string, from: number, to: number, out: Tok[]): void {
  let i = from;
  const push = (k: TokKind, s: string, a: number, b: number) => out.push({ k, s, raw: src.slice(a, b), a, b });
  while (i < to) {
    const ch = String.fromCodePoint(src.codePointAt(i)!);
    if (/\s/u.test(ch)) {
      i += ch.length;
      continue;
    }
    const close = QUOTES[ch];
    if (close) {
      const j = src.indexOf(close, i + 1);
      if (j >= 0 && j < to) {
        push('text', src.slice(i + 1, j), i, j + 1);
        i = j + 1;
        continue;
      }
    }
    if (HAN.test(ch)) {
      push('han', ch, i, i + ch.length);
      i += ch.length;
      continue;
    }
    const date = at(DATE, src, i);
    if (date) {
      push('date', date, i, i + date.length);
      i += date.length;
      continue;
    }
    const num = at(NUM, src, i);
    if (num) {
      // 1.000：是一，还是一千？末尾的零没有别的用处，不当小数读
      push(ODD.test(num) ? 'word' : 'num', num, i, i + num.length);
      i += num.length;
      continue;
    }
    let word = at(WORD, src, i);
    if (word) {
      // WORD 会把汉字也当字母，在第一个汉字处截断
      const han = [...word].findIndex((c) => HAN.test(c));
      if (han > 0) word = [...word].slice(0, han).join('');
      const low = word.toLowerCase().replace(/’/g, "'");
      const split = CONTRACTIONS.get(low);
      const end = i + word.length;
      if (split) {
        push('word', split[0], i, end);
        push('word', split[1], i, end);
      } else if (/'s$/.test(low)) {
        out.push({ k: 'word', s: low.slice(0, -2), raw: word.slice(0, -2), a: i, b: end - 2 });
        push('punct', "'s", end - 2, end);
      } else push('word', low, i, end);
      i = end;
      continue;
    }
    if (/^['’]s(?![\p{L}\d])/u.test(src.slice(i, i + 3))) {
      push('punct', "'s", i, i + 2);
      i += 2;
      continue;
    }
    push('punct', PUNCT[ch] ?? ch, i, i + ch.length);
    i += ch.length;
  }
}

/** 单独切一小段文字（词形、关键词）。 */
export function lex(s: string): Tok[] {
  const out: Tok[] = [];
  lexLine(s, 0, s.length, out);
  return out;
}

/** 几个记号拼回一个词：汉字之间不加空格，拉丁词之间加。 */
export function join(ts: Tok[]): string {
  return ts.reduce((s, t, i) => s + (i && !(t.k === 'han' && ts[i - 1].k === 'han') ? (t.k === 'han' || ts[i - 1].k === 'han' ? '' : ' ') : '') + (t.k === 'text' ? t.s : t.raw), '');
}

const cache = new Map<string, string[]>();
/** 一个词或短语由哪些记号组成。 */
export function pieces(s: string): string[] {
  let p = cache.get(s);
  if (!p) cache.set(s, (p = lex(s).map((t) => t.s)));
  return p;
}

const isEnd = (t: Tok, next: string) =>
  t.k === 'punct' && (t.s === '。' || t.s === '？' || t.s === '?' || (t.s === '.' && (next === '' || /[\s"”」』)）=]/.test(next))));

/**
 * 断句。`#` 开头是标题，`>` 开头是给人看的注，`- ` 是列表项，`=` 引出同一句话的另一种语言。
 * 空行一定结束一句话：没写句号就是没说完。
 */
export function blocks(src: string): Block[] {
  const out: Block[] = [];
  let cur: Tok[] = [];
  let link = false;
  const flush = (end: '.' | '?' | '') => {
    if (cur.length) out.push({ t: 'sentence', toks: cur, end, link, a: cur[0].a, b: cur.at(-1)!.b + (end ? 1 : 0) });
    cur = [];
    link = false;
  };
  let pos = 0;
  while (pos <= src.length) {
    let eol = src.indexOf('\n', pos);
    if (eol < 0) eol = src.length;
    const line = src.slice(pos, eol).replace(/\r$/, '');
    const body = line.trimStart();
    const start = pos + line.length - body.length;
    if (!body) flush('');
    else if (body[0] === '#') {
      flush('');
      const level = /^#+/.exec(body)![0].length;
      out.push({ t: 'head', level, text: body.slice(level).trim(), a: start, b: pos + line.length });
    } else if (body[0] === '>' || body[0] === '》') {
      flush('');
      out.push({ t: 'note', text: body.slice(1).trim(), a: start, b: pos + line.length });
    } else {
      let from = start;
      const bullet = /^[-*•]\s+/.exec(body);
      if (bullet) {
        cur.push({ k: 'bullet', s: '-', raw: '-', a: start, b: start + 1, ind: line.length - body.length });
        from += bullet[0].length;
      }
      const toks: Tok[] = [];
      lexLine(src, from, pos + line.length, toks);
      if (!bullet && toks[0]) toks[0].nl = true;
      for (const t of toks) {
        if (isEnd(t, src.slice(t.b, t.b + 1))) flush(t.s === '。' || t.s === '.' ? '.' : '?');
        else if (t.s === '=' && !cur.length) link = true;
        else cur.push(t);
      }
    }
    pos = eol + 1;
  }
  flush('');
  return out;
}

/** 偏移量 → 行、列（从 1 开始）。 */
export function lineCol(src: string, at: number): { line: number; col: number } {
  let line = 1;
  let last = -1;
  for (let i = src.indexOf('\n'); i >= 0 && i < at; i = src.indexOf('\n', i + 1)) {
    line++;
    last = i;
  }
  return { line, col: at - last };
}

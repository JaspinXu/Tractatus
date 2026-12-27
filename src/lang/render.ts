/**
 * 整篇换一种语言。
 *
 * 词由定义对照（“=”）来换，句子由文法来换，没有一处靠猜；每句换完都重新读过，意思不变才算数。
 * 定义句两种语言都写上，译文因此还能一字不差地译回来。
 */
import type { Item, Program } from './compile.ts';
import { Fault } from './fault.ts';
import { explain } from './messages.ts';
import { SURFACES } from './surfaces.ts';
import type { DefAst, Lang } from './types.ts';

const HAN = /\p{Script=Han}/u;

/** 标题可以写成“Words = 词语”，换语言时两边对调。 */
function heading(text: string, lang: Lang): string {
  const parts = text.split(/\s+=\s+/);
  if (parts.length !== 2) return text;
  const i = parts.findIndex((x) => HAN.test(x) === (lang === 'zh'));
  return i < 0 ? text : parts[i];
}

/** 这条定义在两种语言里都有词。 */
function both(p: Program, d: DefAst): boolean {
  const L = p.lex;
  const ok = (e: { forms: object } | undefined) => !!e && 'en' in e.forms && 'zh' in e.forms;
  if (d.d === 'name') return d.ids.every((id) => ok(L.names.get(id)));
  if (d.d === 'enum') return ok(L.kinds.get(d.id)) && L.kinds.get(d.id)!.values!.every((id) => ok(L.names.get(id)));
  return ok(L.kinds.get(d.id) ?? L.preds.get(d.id) ?? L.attrs.get(d.id) ?? L.units.get(d.id) ?? L.consts.get(d.id));
}

/** 说不出来就返回 undefined：收得下却换不了语言，是编译器的毛病（docs/design.md 第 7 节列了知道的几种）。 */
function said(p: Program, x: Item, lang: Lang): string | undefined {
  try {
    return p.say(x, lang);
  } catch (e) {
    if (e instanceof Fault && e.code === 'internal') return undefined;
    throw e;
  }
}
/** 换不了语言的那几句，各说明一行。译文里留着它们的原文。 */
export const unsaid = (p: Program, lang: Lang, ui = lang): string[] => p.items
  .filter((x) => x.sense && x.ast && x.ast.t !== 'def' && said(p, x, lang) === undefined)
  .map((x) => `${x.no}. ${explain(new Fault('internal', { lang }), p.lex, ui).text}`);

export function sentence(p: Program, x: Item, lang: Lang): string {
  if (!x.ast || !x.sense) return x.text;
  if (x.ast.t !== 'def') return said(p, x, lang) ?? x.text;
  const mine = SURFACES[lang].say(x.ast, p.lex);
  if (!both(p, x.ast)) return mine;
  return `${mine} = ${SURFACES[lang === 'en' ? 'zh' : 'en'].say(x.ast, p.lex)}`;
}

export function render(p: Program, lang: Lang): string {
  type Piece = { a: number; b: number; text: string };
  const pieces: Piece[] = [
    ...p.heads.map((h): Piece => {
      const parts = h.text.split(/\s+=\s+/);
      const mine = heading(h.text, lang);
      return { a: h.a, b: h.b, text: `${'#'.repeat(h.level)} ${parts.length === 2 ? `${mine} = ${parts.find((x) => x !== mine) ?? mine}` : h.text}` };
    }),
    ...p.notes.map((n): Piece => ({ a: n.a, b: n.b, text: `> ${n.text}` })),
    ...p.items.map((x): Piece => ({ a: x.a, b: Math.max(x.b, x.link?.b ?? 0), text: sentence(p, x, lang) })),
  ].sort((x, y) => x.a - y.a);
  let out = '';
  let at = 0;
  for (const x of pieces) {
    // 原文怎么分段，译文就怎么分段
    const gap = p.src.slice(at, x.a);
    const lines = (gap.match(/\n/g) ?? []).length;
    out += out ? (lines ? '\n'.repeat(Math.min(lines, 2)) : lang === 'zh' ? '' : ' ') : '';
    out += x.text;
    at = x.b;
  }
  return `${out}\n`;
}

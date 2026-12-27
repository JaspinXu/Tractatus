/**
 * 4.51 的最后几张表：一个数落在哪一段（不低于……且不超过……、是……或……、既不是……也不是……）。
 * 当主语说，当定语说，定语后面再接一个条件。裁判还是 judge.ts。
 */
import { allOf, cap, EN, every, heads, is, judge, many, MIXED, ORDERS, orders, said, ZH, type As, type Cell } from './judge.ts';

const spans: [en: string, zh: string, ok: (n: number) => boolean][] = [
  ['at least 1 SGD and at most 2 SGD', '不低于 1 新元且不超过 2 新元', (n) => n <= 2],
  ['more than 1 SGD and less than 3 SGD', '超过 1 新元且低于 3 新元', (n) => n === 2],
  ['less than 2 SGD or more than 2 SGD', '低于 2 新元或超过 2 新元', (n) => n !== 2],
  ['1 SGD or 3 SGD', '是 1 新元或 3 新元', (n) => n !== 2],
  ['not 1 SGD or 3 SGD', '不是 1 新元或 3 新元', (n) => n === 2],
  ['neither 1 SGD nor 3 SGD', '既不是 1 新元，也不是 3 新元', (n) => n === 2],
  ['at least 2 SGD and not 3 SGD', '不低于 2 新元且不是 3 新元', (n) => n === 2],
];

for (const lang of ['en', 'zh'] as const) {
  // the total of O1 and O2 / the totals of O1 and O2
  const whose = (s: string): [string, boolean][] => (lang === 'zh' ? [[`${s}的总额`, false], [`${s}的总额都`, false]] : many(s) || / or /.test(s) ? [[`the total of ${s}`, false], ...(/ and /.test(s) && !/both|neither/.test(s) ? [[`the totals of ${s}`, true] as [string, boolean]] : [])] : [[`${s}'s total`, false]]);
  const cells = orders[lang].filter(([, k]) => k !== 'both' && k !== 'neither').flatMap(([who, k, q]) => whose(who).flatMap(([s, more]) => spans.flatMap(([en, zh, ok]): Cell[] => {
    const all = s.endsWith('都');
    if (all && !['every', 'any', 'and'].includes(k)) return [];
    const cell = (as: As, text: string, not = false): Cell => ({ text, as, want: [(w) => ((k === 'any' && (said(as) || all)) || (k === 'a' && not) ? every : q)((o) => not !== ok(w.total(o)), ORDERS)] });
    const be = more ? 'are' : 'is';
    if (lang === 'en') return [cell('must', EN.must(`${s} must be ${en}`)), ...(/not|neither/.test(en) ? [] : [cell('must', EN.must(`${s} must not be ${en}`), true)]), cell('if', EN.if(`${s} ${be} ${en}`)), cell('unless', EN.unless(`${s} ${be} ${en}`)), cell('ask', `${cap(be)} ${s} ${en}?`)];
    return [cell('must', ZH.must(`${s}必须${zh}`)), cell('if', ZH.if(`${s}${zh}`)), cell('unless', ZH.unless(`${s}${zh}`)), cell('ask', ZH.ask(`${s}${zh}`))];
  })));
  judge(`${lang}：总额落在哪一段`, cells, MIXED, 0.25, 0.02);
}

for (const lang of ['en', 'zh'] as const) {
  const cells = heads.flatMap(([en, zh, kind, q]) => spans.flatMap(([sen, szh, ok]) => [false, true].flatMap((more): Cell[] => {
    if (lang === 'zh' && zh === null) return [];
    const whole = lang === 'zh' && ['every', 'any', 'the'].includes(kind);
    const cell = (as: As, text: string): Cell => ({ text, as, want: [(w) => (kind === 'any' && (said(as) || whole) ? allOf : q)((o) => ok(w.total(o)) && (!more || w.damaged(o)), w.late)] });
    if (lang === 'en') {
      const s = `${en} whose total is ${sen}${more ? ' and that is damaged' : ''}`;
      return [cell('must', EN.must(`${s} must be late`)), cell('if', EN.if(`${s} ${is(en)} late`)), cell('unless', EN.unless(`${s} ${is(en)} late`)), cell('ask', `${cap(is(en))} ${s} late?`)];
    }
    const s = `${zh}总额${szh}${more ? '且是损坏' : ''}的订单${whole ? '都' : ''}`;
    return [cell('must', ZH.must(`${s}必须延误`)), cell('if', ZH.if(`${s}延误`)), cell('unless', ZH.unless(`${s}延误`)), cell('ask', ZH.ask(`${s}延误`))];
  })));
  judge(`${lang}：总额落在哪一段的哪些订单`, cells, MIXED, 0.25, 0.02);
}

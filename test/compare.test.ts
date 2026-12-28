/**
 * 4.51 的后两张表：两个性质用且、或、不连起来，和拿数目作比较。裁判还是 judge.ts。
 */
import { cap, EN, every, is, judge, MIXED, ORDERS, orders, said, ZH, type As, type Cell, type Who, type World } from './judge.ts';

// ── 两个性质，且、或、不 ──

const both: [en: string, zh: string, is: (late: boolean, damaged: boolean) => boolean][] = [
  ['damaged and late', '是损坏的且延误', (l, d) => d && l], ['damaged or late', '是损坏的或延误', (l, d) => d || l],
  ['damaged and not late', '是损坏的且没有延误', (l, d) => d && !l], ['damaged or not late', '是损坏的或没有延误', (l, d) => d || !l],
  ['not damaged and late', '不是损坏的且延误', (l, d) => !d && l], ['not damaged or late', '不是损坏的或延误', (l, d) => !d || l],
  ['not damaged and not late', '不是损坏的且没有延误', (l, d) => !d && !l], ['not damaged or not late', '不是损坏的或没有延误', (l, d) => !d || !l],
  ['both damaged and late', '既是损坏的，又延误', (l, d) => d && l], ['neither damaged nor late', '既不是损坏的，也没有延误', (l, d) => !d && !l],
];
for (const lang of ['en', 'zh'] as const) {
  const cells = orders[lang].flatMap(([who, k, q]) => both.flatMap(([en, zh, ok]) => ['', '都'].flatMap((d): Cell[] => {
    if (d && (lang === 'en' || !['every', 'any', 'and', 'or'].includes(k))) return [];
    const cell = (as: As, text: string, not = false): Cell => ({ text, as, want: [(w) => ((k === 'any' && (said(as) || d)) || (k === 'a' && not) ? every : q)((o) => not !== ok(w.late(o), w.damaged(o)), ORDERS)] });
    const be = is(who);
    if (lang === 'en') return [cell('fact', EN.fact(`${who} ${be} ${en}`)), cell('must', EN.must(`${who} must be ${en}`)), ...(/not|neither/.test(en) ? [] : [cell('must', EN.must(`${who} must not be ${en}`), true)]), cell('if', EN.if(`${who} ${be} ${en}`)), cell('unless', EN.unless(`${who} ${be} ${en}`)), cell('ask', `${cap(be)} ${who} ${en}?`)];
    const s = `${who} ${d}`;
    return [cell('fact', ZH.fact(s + zh)), cell('must', ZH.must(`${s}必须${zh}`)), cell('if', ZH.if(` ${s}${zh}`).replace('如果 ', '如果 ')), cell('unless', ZH.unless(` ${s}${zh}`)), cell('ask', ZH.ask(s + zh))];
  })));
  judge(`${lang}：两个性质，且、或、不`, cells, MIXED);
}

// ── 比大小 ──

const ops: [en: string, zh: string | null, not: boolean, ok: (a: number, b: number) => boolean][] = [
  ['is more than', '超过', false, (a, b) => a > b], ['is at least', '不低于', false, (a, b) => a >= b], ['is less than', '低于', false, (a, b) => a < b], ['is at most', '不超过', false, (a, b) => a <= b],
  ['is not more than', null, true, (a, b) => a > b], ['is not at least', null, true, (a, b) => a >= b], ['does not exceed', null, true, (a, b) => a > b], ['is', '是', false, (a, b) => a === b], ['is not', '不是', true, (a, b) => a === b],
];
for (const lang of ['en', 'zh'] as const) {
  const who = orders[lang].filter(([, k]) => !['both', 'neither', 'not every'].includes(k));
  const total = (s: string) => (lang === 'zh' ? `${s}的总额` : / and | or |orders/.test(s) ? `the total of ${s}` : `${s}'s total`);
  const cells = who.flatMap(([a, ak, aq]) => [['2', 'name', (f) => f('2')] as Who, ...who].flatMap(([b, bk, bq]) => ops.flatMap(([en, zh, not, ok]): Cell[] => {
    // “is at most 1 order's total”里，at most 说的是订单还是总额，不在这张表里问
    if ((ak === 'name' && bk === 'name' && b !== '2') || /^at most|^至多/.test(b) || (lang === 'zh' && (!zh || bk === 'no'))) return [];
    const val = (w: World, x: string) => (x === '2' ? 2 : w.total(x));
    const whole = lang === 'zh' && ['every', 'any'].includes(ak);
    // “不低于任何订单”：否定里的“任何”，就是每一个
    const each = lang === 'zh' && bk === 'any' && /^不/.test(zh!);
    const cell = (as: As, text: string): Cell => {
      const [A, B] = [(ak === 'any' && (said(as) || whole)) || (ak === 'a' && not && as === 'must' && lang === 'en') ? every : aq, bk === 'any' && ((said(as) && !not) || each) ? every : bq];
      // self：和自己比没有意思时，说的是别的
      const mean = (self: boolean) => (w: World) => A((x) => not !== B((y) => ok(val(w, x), val(w, y)), self ? ORDERS.filter((o) => o !== x) : ORDERS), self && bk === 'name' && b !== '2' ? ORDERS.slice(1) : ORDERS);
      return { text, as, want: [mean(false), mean(true)] };
    };
    const right = b === '2' ? (lang === 'en' ? '2 SGD' : ' 2 新元') : lang === 'en' ? total(b) : ` ${total(b)}`;
    if (lang === 'en') return [cell('must', EN.must(`${total(a)} ${en.replace(/^is not/, 'must not be').replace(/^is/, 'must be').replace(/^does not/, 'must not')} ${right}`)), cell('if', EN.if(`${total(a)} ${en} ${right}`))];
    const left = `${total(a)}${whole ? '都' : ''}`;
    return [cell('must', ZH.must(`${left}必须${zh}${right}`)), cell('if', ZH.if(`${left}${zh}${right}`))];
  })));
  // “O1 或 O2 的总额不得超过……”“至少 2 个订单的总额超过……”都要问，收下的就少一些
  judge(`${lang}：比大小`, cells, MIXED, 0.16);
}

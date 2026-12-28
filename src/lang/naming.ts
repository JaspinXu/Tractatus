/**
 * 新词（3.202、3.203）。什么字都可以当新词，所以“会员都是黄金顾客”“小丽也是顾客”“Most customers are gold customers”
 * 也说得通：给“会员都”“小丽也”“Most customers”各起了一个名字。写的人要说的话就这样悄悄没了。
 * 看着不像名字的先问一句；真是名字，括起来就行。
 *
 * 定义别的词也一样。“顾客可以取消每个订单”“An order can be refunded only once”，限制全进了新词里，后面就再也找不到了。
 */
import { Fault } from './fault.ts';
import type { Draft, Lexicon, VerbForm } from './lexicon.ts';
import { join, lex as cut, type Tok } from './text.ts';
import type { Lang, Type } from './types.ts';

const any = (...words: string[]) => words.join('|');
/** 名字不会这样开头：泛指的、说数量的、代词、副词。 */
const ZH_FIRST = new RegExp(`^(?:${any(
  '是', '凡是', '凡(?=.{2})', '全体', '一切', '各[位个种类方](?=.)', '有些', '有的', '某些', '一些', '若干', '大?多数', '少数', '大?部分', '绝大多数', '绝大部分', '许多', '很多', '不少', '几[个位名]', '两[个位名]',
  '其[他它余中]', '另外', '另一', '别的', '这', '那[个些位种人类]', '此[人类外次]', '上述', '下述', '前述', '以上', '以下',
  '[我你他她它咱]们', '(?:大家|人人|自己|本人|谁|我|你|您|他|她|它|人|全部)(?=$|都|均|也|全)', '对方', '双方', '各方',
  '只有', '仅', '只', '通常', '一般', '往往', '目前', '现在', '如今', '今后', '以后', '首先', '其次', '再次', '最后', '此外', '因此', '所以', '因为', '但是', '不过', '而且', '并且', '然后', '同时',
  '也', '都(?![市城])', '均(?![价摊])', '且', '或(?![然有])', '当然', '其实', '原来', '可能', '也许', '大概', '应该', '应当', '除了', '对于', '关于', '根据', '按照', '包括', '不是', '没有', '无论', '不论', '不管',
)})`);
/** 新词不会这样结尾。成都、京都、老曾、船只是词，会员都、VIP 都不是；年平均也是个词。 */
const ZH_LAST = new RegExp(`(?:${any(
  '(?<=.{2})(?:[都皆就却没已曾]|(?<!平)均)', '(?<!船)只', '也', '仍', '仅', '不', '全都', '都会', '统统', '一般', '往往', '总是', '经常', '常常', '有时', '偶尔',
  '现在', '如今', '依然', '依旧', '仍旧', '一直', '始终', '其实', '当然', '应当', '可能', '也许', '大概', '似乎', '好像', '确实', '的确', '必然', '一定', '必定', '再次', '不再', '并非', '不一定', '同样', '同时',
  '曾经', '原来', '本来', '原本', '默认', '自动', '从来', '历来', '向来', '分别', '各自', '全部', '[或且]', '(?<=.{2})其他', '是?凡',
)})$`);
/** 放在新词里哪个地方都不对。所有权、所有人、二次抵押是词。 */
const ZH_IN = /每个|任何|所有(?![权人者制])|凡是|一律|通常|目前|已经|仍然|只有|没有|必须|应该|至多|最多|至少|最少|随时|多数|可能(?!性)|也许|大概|似乎|好像|[一两三四五六七八九十几多]次(?![性元方])/;
/** 几样并在一起的，不是一个词：快递员或代收人、全职和兼职快递员。公司或有负债是个词。 */
const EITHER = /(?<=.)(?:或(?![然许有])|以及)(?=.)/;
/** 在观众请假时签收、经观众同意签收：什么时候、要谁点头，是条件。按时、及时、临时、计时是词。 */
const when = (lit: string, first: boolean): string | undefined => (/(?<![及按临定同随实平准即当小计限超何有])时(?=.)|(?:之后|之前|以后|以前|期间|的情况下)(?=.)/.exec(lit)
  ?? (first ? /^在.+[前后](?=.)/ : /^(?:书面)?(?:同意|批准|许可|审批|允许)后?(?=.)/).exec(lit))?.[0];
/** 顾客可以被允许取消订单：把许可写进了动词里。文件可以是禁止提交的，是一种样子。 */
const ZH_MAY = /^被?(?:允许|要求|禁止)(?=.)|每[天日周月年次人]/;
/** 过期和损坏：是两个词。和解、饱和、参与、及时、涉及，都是一个。 */
const AND = /(?<=的)[和与及、]|(?<=.{2})(?:(?<![饱缓温平总共中柔祥谐调随附])和(?![解平谐约睦好气善蔼声议])|(?<![参给赐授赋])与(?!会|否)|(?<![以涉普顾危波触提企])及(?![时格早])|、)(?=.{2})/;
/** 动词、事物、属性不会这样开头。只读、均价、都市、或有负债是词。 */
const ZH_LEAD = /^(?:[也且]|或(?![然有])|都(?![市城])|只(?!读)|仅|均(?![价摊分线值])|现在|如今|可能(?!性)|仍|应当|有些|有的|某些|一些|不再|总是|经常|常常|有时|偶尔|始终|一直|任意)/;
/** 老顾客、普通会员：说的是一类。 */
const ZH_SORT = /^(?:老|新|大|小|普通|一般|高级|重要|优质|长期|短期|现有|已有|潜在|合格|活跃|所属|相关)/;

/** 员工、未成年人、赠品：说的是一类。买方、甲方在合同里就是指那一位，不问。 */
const ZH_ROLE = new RegExp(`(?:${any(
  '(?<=.)(?:人|者|员|户|品|件)', '职工', '员工', '学生', '老师', '教师', '医生', '护士', '司机', '经理', '主管', '领导', '老板', '店主', '店长', '股东', '顾问', '居民', '公民', '客人', '熟客', '散客', '游客', '乘客', '旅客',
  '孩子', '儿童', '青年', '老年', '家长', '亲属', '家属', '朋友', '同事', '邻居',
)})$`);

const words = (s: string) => new Set(s.trim().split(/\s+/));
/** 名字不会这样开头。 */
const EN_FIRST = words(`everyone everybody everything anyone anybody anything someone somebody something none nobody nothing he she it they we i you this that these those such both either neither
all each any most many some few several other others another only also even usually normally generally typically often sometimes always never now today currently previously formerly then here
finally still just maybe perhaps however moreover therefore thus so but if when while because our my your his her their its at`);
/** 放在新词里哪个地方都不对。 */
const EN_IN = words(`also only usually normally generally typically often sometimes always never currently previously formerly already now just once twice
most all every any each both either neither some many few several not no must should may might would could shall its their his her my our your`);
/** 放在动词里不对，放在名词里是词：monthly income、other income、one-time fee、required amount。 */
const EN_VERB = words(`still
one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty hundred thousand dozen per
daily weekly monthly yearly annually hourly nothing everything nobody everybody except without where when while until whenever other others`);
/** be allowed 是一种样子，be allowed to … 是把许可写进了动词里；be subject to a fee 是个动词，cancel an order subject to … 不是。 */
const EN_MAY = /\b(?:allowed|required|permitted|forbidden|obliged) to\b|^(?!be ).*\bsubject to\b|^subject to\b/;
/** 单独在名字开头时，May、Will 是人名。 */
const EN_NAME = words('may');
const EN_SMALL = words('a an the of and for to in on at by de la van von der di da du');

/** 一个词是不是定义过的：哪种东西；或者（other）什么样、什么属性。 */
function common(lex: Lexicon, lang: Lang, word: string, other = false): boolean {
  const of = (f: { sg: string; pl?: string } | undefined) => !!f && (f.sg === word || f.pl === word);
  // 顾客有商店：“商店”又是属性又是一种东西，“东方商店”照样是个名字
  if ([...lex.kinds.values()].some((k) => of(k.forms[lang]))) return !other;
  return [...lex.preds.values()].some((p) => of(lex.verb(p, lang).noun)) || [...lex.attrs.values()].some((a) => of(a.forms[lang]));
}

type Sort = 'kind' | 'attr' | 'be' | 'verb';
/** 定义过的词，掐掉“是……的”、be a：可退款、member、取消。 */
function* known(lex: Lexicon, lang: Lang, before = Infinity): Generator<{ word: string; sort: Sort; lone?: boolean }> {
  for (const [sort, m] of [['kind', lex.kinds], ['kind', lex.units], ['attr', lex.attrs]] as const) for (const x of m.values()) {
    const f = x.forms[lang];
    if (f && x.at < before) yield { word: f.sg, sort };
  }
  for (const p of lex.preds.values()) {
    if (p.at >= before) continue;
    const { parts } = lex.verb(p, lang);
    if ('lit' in parts[0]) yield { word: bare(parts[0].lit, lang), sort: isBe(parts, lang) ? 'be' : 'verb', lone: p.places.length === 1 };
  }
}
const bare = (lit: string, lang: Lang): string => (lang === 'zh' ? lit.replace(/^是(.+?)的?$/, '$1') : lit.replace(/^be (?:an? )?(?=.)/, ''));

/**
 * 可退款的、不可退款的；会员、非会员；paid、unpaid：后一个不过是前一个反过来说。
 * 当成两个词，就又是又不是也看不出来。不良贷款是个词，因为没有定义过“良贷款”。
 * 英文只看样子和种类：lock 和 unlock、prove 和 improve 是两件事。属性里，流动资产和非流动资产是两个数。
 */
const TURN: Record<Lang, Record<Sort, RegExp | undefined>> = {
  zh: { kind: /^(?:不|未|非)(?=.)/, attr: /^(?:不|未|没有?)(?=.)/, be: /^(?:不|未|非|没有?|免)(?=.)/, verb: /^(?:不|未|没有?|免)(?=.)/ },
  en: { kind: /^non-?(?=[a-z])/, attr: undefined, be: /^(?:non-?|un|in(?!stalled|side|ner|ward)|im|ir|il|not )(?=[a-z]{3})/, verb: undefined },
};
function turned(form: string, sort: Sort, lang: Lang, lex: Lexicon, before: number): { word: string; base: string } | undefined {
  const word = bare(form, lang);
  const flip = (w: string, s: Sort): string[] => {
    const strip = TURN[lang][s];
    return [...(strip ? [w.replace(strip, '')] : []), ...(lang === 'zh' && s === 'be' ? [w.replace(/^无(?=.)/, '有')] : [])].filter((x) => x !== w && x);
  };
  // 未提交的、提交：一个是样子，一个是动作，说的还是一件事；属性只和属性比
  const like = (s: Sort) => (sort === 'attr') === (s === 'attr') && (lang === 'zh' || (sort !== 'verb' && s !== 'verb'));
  for (const { word: w, sort: s } of known(lex, lang, before)) {
    if (!like(s)) continue;
    if (flip(word, sort).includes(w)) return { word, base: w };
    if (flip(w, s).includes(word)) return { word: w, base: word };
  }
}

/** 这几个名字里，头一个不像名字的。many：英文用的是 are。 */
export function oddName(names: string[], lang: Lang, lex: Lexicon, many = false): string | undefined {
  if (lang === 'zh') {
    return names.find((s) => ZH_FIRST.test(s) || ZH_LAST.test(s) || ZH_IN.test(s) || ZH_ROLE.test(s) || (s[0] === '不' && [...lex.names.values(), ...lex.consts.values()].some((n) => n.forms.zh === s.slice(1))) || (ZH_SORT.test(s) && common(lex, 'zh', s.replace(ZH_SORT, ''))) || Array.from({ length: Math.max(0, s.length - 2) }, (_, i) => s.slice(i + 1)).some((x) => common(lex, 'zh', x) || common(lex, 'zh', x, true)));
  }
  // Members are gold customers：一个名字，动词却是复数
  if (many && names.length === 1) return names[0];
  return names.find((s) => {
    const [first, ...rest] = s.split(' ');
    const small = rest.filter((w) => /^\p{Ll}/u.test(w) && !EN_SMALL.has(w));
    return EN_FIRST.has(first.toLowerCase()) || (EN_IN.has(first.toLowerCase()) && !EN_NAME.has(first.toLowerCase())) || small.some((w) => EN_IN.has(w) || EN_VERB.has(w) || common(lex, 'en', w) || (many && w.endsWith('s'))) || (many && !rest.length && common(lex, 'en', s.toLowerCase()));
  });
}

type Parts = VerbForm['parts'];
/**
 * small 说的是不是都在 big 里：取消〔订单〕在免费取消〔订单〕里，send〔a file〕在 send〔a file〕to〔a customer〕里。
 * 空位要接得上，字要多出来。返回 more：big 比它多几个空位；at：哪个空位对哪个空位。
 */
export function within(small: Parts, big: Parts, lang: Lang, meet: (a: number, b: number) => boolean): { more: number; at: Map<number, number> } | undefined {
  const text = (ps: Parts) => ps.map((x) => ('lit' in x ? x.lit : '')).join(' ').trim();
  const slots = (ps: Parts) => ps.filter((x) => 'slot' in x).length;
  if (text(small) === text(big) && slots(small) === slots(big)) return undefined;
  const holds = (a: string, b: string) => (lang === 'zh' ? b.includes(a) : ` ${b} `.includes(` ${a} `));
  for (let from = 0; from + small.length <= big.length; from++) {
    const at = new Map([[0, 0]]);
    if (small.every((x, i) => {
      const y = big[from + i];
      if ('lit' in x) return 'lit' in y && holds(i ? x.lit : bare(x.lit, lang), y.lit);
      return 'slot' in y && meet(x.slot, y.slot) && !!at.set(x.slot, y.slot);
    })) return { more: slots(big) - slots(small), at };
  }
}

/** 一个新词（事物、单位、属性、动词的一截）里混进来的、该写到规则里去的那个字。 */
export function oddWord(word: string, lang: Lang, as: 'kind' | 'attr' | 'verb'): string | undefined {
  if (lang === 'en') return word.split(' ').find((w) => EN_IN.has(w.toLowerCase()) || (as === 'verb' && EN_VERB.has(w.toLowerCase()))) ?? (as === 'verb' ? EN_MAY.exec(word)?.[0] : undefined);
  // 订单可以是损坏都的：掐掉“是……的”，里面也是一个词
  if (as === 'verb' && /^是./.test(word)) {
    const inner = word.slice(1).replace(/的$/, '');
    return (ZH_LEAD.exec(inner) ?? ZH_IN.exec(inner) ?? ZH_LAST.exec(inner) ?? AND.exec(inner))?.[0];
  }
  if (as !== 'verb') {
    const two = EITHER.exec(word) ?? AND.exec(word);
    if (two) return two[0];
  }
  return (ZH_LEAD.exec(word) ?? (as === 'verb' ? ZH_MAY.exec(word) ?? /^一般|其[他它余]|自己|本人|他们?|她们?|它们?/.exec(word) ?? /(?<=^的.{1,6})[都也均不只仅]/.exec(word) : null) ?? ZH_IN.exec(word) ?? (as === 'verb' ? null : ZH_LAST.exec(word)))?.[0];
}

/**
 * 动词的一截里混进来的：连词、位置前面的“每个、只、延误的”。
 * next：后面紧跟着一个位置；first：打头的一截；many：这个动词有别的位置。
 */
export function oddVerb(lit: string, lang: Lang, lex: Lexicon, at: { first: boolean; next: boolean; many: boolean }): string | undefined {
  const odd = oddWord(lit, lang, 'verb');
  if (odd || lang === 'en') return odd;
  const more = /或(?!许)|且|以及|(?<![合吞兼归一])并(?![购入列发行网轨存])/.exec(lit)
    ?? (at.next ? /(?:每个?|全部|其[他它]|部分|一般|可能|[只仅都均也不])$/.exec(lit) : null)
    ?? ((at.first && at.many) || !at.first ? /^(?:不|没|未)/.exec(lit) : null);
  const time = more?.[0] ?? when(lit, at.first);
  if (time) return time;
  // 取消延误的〔订单〕、飞国际〔航班〕、取消本店的〔订单〕、取消其〔订单〕：哪些订单，写到规则里去
  if (!at.next) return undefined;
  const words = [...known(lex, 'zh')].map((x) => x.word);
  const plain = [...known(lex, 'zh')].find((x) => x.lone && x.word.length > 1 && lit.endsWith(x.word) && x.word.length < lit.length);
  if (plain) return plain.word;
  if (!/.[的其]$/.test(lit)) return undefined;
  const verb = words.filter((w) => lit.startsWith(w) && w.length < lit.length).sort((a, b) => b.length - a.length)[0];
  const prop = words.map((w) => `${w}的`).find((x) => lit.endsWith(x) && x.length < lit.length);
  return prop ?? (verb ? lit.slice(verb.length) : lit);
}

export const sameKind = (lex: Lexicon, a: Type | undefined, b: Type | undefined): boolean => a?.k === 'obj' && b?.k === 'obj' ? lex.overlap(a.kind, b.kind) : a?.k === b?.k;

/** 是什么样的，还是做什么。 */
export const isBe = (ps: Parts, lang: Lang): boolean => 'lit' in ps[0] && (lang === 'zh' ? /^是/ : /^be\b/).test(ps[0].lit);
/** 一个动词怎么称呼：免费提交、place … for free、会员。 */
export const called = (ps: Parts, lang: Lang): string => bare(ps.map((x) => ('lit' in x ? x.lit : '…')).join(lang === 'zh' ? '' : ' ').replace(/…$/, '').trim(), lang);

const PARTICLES = words('off out up over in on down back away through around into onto upon at after by for with to from about against');
/** sign off 和 sign、出租和租：多出来的只是小词，或者原来只有一个字，就是另一个动词，不用问。 */
function asks(small: Parts, big: Parts, lang: Lang): boolean {
  const text = (ps: Parts) => ps.map((x) => ('lit' in x ? x.lit : '')).join(' ').trim();
  if (lang === 'zh') return text(small).length > 1;
  const rest = text(big).split(' ').filter((w) => !text(small).split(' ').includes(w));
  return rest.some((w) => !PARTICLES.has(w));
}

/** 一条定义要起的新词都站得住吗。括起来的（「」、引号）是作者说定了的，不问。 */
export function vet(d: Draft, lang: Lang, lex: Lexicon, t: Tok[], before = Infinity): void {
  if (t.some((x) => x.k === 'text')) return;
  const at = (word: string) => Math.max(0, t.findIndex((_, i) => join(t.slice(i)).startsWith(word)));
  const no = (word: string | undefined) => { if (word) throw new Fault('odd-word', { word }, at(word)); };
  const twin = (form: string, sort: Sort) => {
    const x = turned(form, sort, lang, lex, before);
    if (x) throw new Fault('turned-word', x, at(bare(form, lang)));
  };
  switch (d.d) {
    case 'name':
    case 'const': {
      const many = lang === 'en' && t.some((x) => x.s === 'are');
      const own = d.d === 'name' ? d.names : [d.form.replace(/^the /, '')];
      // Today is 2026-12-27 就是给“今天”定个日子
      const word = lang === 'en' && d.d === 'const' && !own[0].includes(' ') ? undefined : oddName(own, lang, lex, many);
      const is = t.findIndex((x) => x.s === '是' || x.s === 'is' || x.s === 'are');
      if (word) throw new Fault('not-a-name', { word, rest: join(t.slice(is + 1)), ...(d.d === 'name' && { kind: d.kind }) }, at(word));
      return;
    }
    case 'kind':
    case 'unit': twin(d.form.sg, 'kind'); return no(oddWord(d.form.sg, lang, 'kind'));
    case 'enum':
    case 'attr': twin(d.form.sg, 'attr'); return no(oddWord(d.form.sg, lang, 'attr'));
    case 'pred': {
      const { parts } = d.form;
      if ('lit' in parts[0]) twin(parts[0].lit, isBe(parts, lang) ? 'be' : 'verb');
      parts.forEach((x, i) => { if ('lit' in x) no(oddVerb(x.lit, lang, lex, { first: !i, next: i + 1 < parts.length, many: parts.length > 1 })); });
      // 快递员可以签收包裹和座位：说的是两样都能签收，不是一个要包裹、又要座位的动词。合并订单和订单，两边是一种东西，才是一个
      parts.forEach((x, i) => {
        const [a, b] = [parts[i - 1], parts[i + 1]];
        // 取消某订单的买家：说的是买家，位置上放的就该是买家那种东西
        const own = lang === 'zh' && 'lit' in x && a && 'slot' in a && x.lit[0] === '的' ? [...known(lex, 'zh', before)].find((w) => w.sort === 'attr' && x.lit.startsWith(`的${w.word}`)) : undefined;
        if (own) no(`的${own.word}`);
        if (lang === 'zh' && 'lit' in x && /^(?:[和与及]|以及)$/.test(x.lit) && a && 'slot' in a && b && 'slot' in b && !sameKind(lex, d.places[a.slot].type, d.places[b.slot].type)) no(x.lit);
      });
      // 顾客可以推荐会员：会员是顾客的一种样子，当不了一个位置，也不该悄悄进到动词里
      if (lang === 'zh') for (const x of parts) if ('lit' in x && !x.lit.startsWith('是')) {
        const prop = [...lex.preds.values()].map((p) => lex.verb(p, 'zh').noun?.sg).find((s) => s && s.length > 1 && x.lit.includes(s));
        if (prop) throw new Fault('prop-as-kind', { word: prop }, at(prop));
      }
      // 已经有了“破损的”，又来一个“严重破损的”：不许破损的，管不管得到严重破损的？
      if (isBe(parts, lang) && parts.length === 1 && !d.form.noun) for (const p of lex.preds.values()) {
        const other = p.forms[lang];
        if (p.at >= before || !other || other.noun || other.parts.length > 1 || !isBe(other.parts, lang) || !sameKind(lex, p.places[0], d.places[0].type)) continue;
        const [a, b] = [called(other.parts, lang), called(parts, lang)];
        const wraps = (small: string, big: string) => (lang === 'zh' ? small.length > 1 && big !== small && big.endsWith(small) : big !== small && ` ${big} `.includes(` ${small} `));
        if (wraps(a, b) || wraps(b, a)) throw new Fault('word-inside', { word: wraps(a, b) ? b : a, base: wraps(a, b) ? a : b }, at(b));
      }
      // 已经有了“取消”，又来一个“免费取消”“取消当天”：是另一回事，还是在说取消的一种？
      if (!isBe(parts, lang)) for (const p of lex.preds.values()) {
        if (p.at >= before) continue;
        const other = p.forms[lang]?.parts;
        const mine = d.places.map((x) => x.type);
        const meet = (a: Parts, b: Type[], x: Parts, y: Type[]) => within(a, x, lang, (i, j) => sameKind(lex, b[i], y[j]));
        if (!other || !sameKind(lex, p.places[0], mine[0]) || isBe(other, lang)) continue;
        const [a, b] = [meet(other, p.places, parts, mine), meet(parts, mine, other, p.places)];
        if (!asks(a ? other : parts, a ? parts : other, lang)) continue;
        if (a?.more === 0 || b?.more === 0) throw new Fault('word-inside', { word: called(a ? parts : other, lang), base: called(a ? other : parts, lang) }, at('lit' in parts[0] ? parts[0].lit : ''));
      }
      return;
    }
    default:
  }
}

/** 写回去的时候用不用括起来：不括就会被上面这些问住的，才括。 */
export function plain(d: Draft, lang: Lang, lex: Lexicon, before: number): boolean {
  try {
    vet(d, lang, lex, [], before);
    return true;
  } catch (e) {
    if (e instanceof Fault) return false;
    throw e;
  }
}
/** 括起来的写法：是「不可退款」的、be a "free member"、「免费取消」。 */
export const boxed = (lit: string, lang: Lang): string => (lang === 'zh' ? lit.replace(/^(是?)(.+?)(的?)$/, (_, a, b, c) => (a ? `${a}「${b}」${c}` : `「${b}${c}」`)) : lit.replace(/^((?:be (?:an? )?)?)(.+)$/, '$1"$2"'));

/** 甲、乙……和 A、B……是同一套字母。 */
const STEMS = '甲乙丙丁戊己庚辛壬癸';
/** 有位顾客就叫“甲”，写回去的话里字母就得换一个，不然读的人（和编译器）都分不清说的是谁。 */
export function reletter<T>(ast: T, lang: Lang, lex: Lexicon): T {
  const used = new Set([...JSON.stringify(ast).matchAll(/"letter":"([A-Z])"/g)].map((m) => m[1]));
  const form = (l: string) => (lang === 'zh' ? STEMS['ABCDEFGHIJ'.indexOf(l)] ?? l : l);
  const taken = (l: string) => lex.nameWords(cut(form(l)), 0).length > 0;
  const swap = new Map<string, string>();
  for (const l of used) if (taken(l)) swap.set(l, [...(lang === 'zh' ? 'JIHGFEDCBA' : 'ZYXWVUTSRQPONMLK')].find((x) => !used.has(x) && ![...swap.values()].includes(x) && !taken(x)) ?? l);
  return swap.size ? JSON.parse(JSON.stringify(ast), (k, x) => (k === 'letter' ? swap.get(x) ?? x : x)) as T : ast;
}

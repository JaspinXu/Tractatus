/**
 * 起名字（3.202、3.203）。什么字都可以当名字，所以“会员都是黄金顾客”“小丽也是顾客”“Most customers are gold customers”
 * 也说得通：给“会员都”“小丽也”“Most customers”各起了一个名字。写的人要说的话就这样悄悄没了。
 * 看着不像名字的先问一句；真是名字，括起来就行。
 *
 * 定义动词也一样。“顾客可以取消每个订单”“An order can be refunded only once”，限制全进了新词里，后面就再也找不到了。
 */
import type { Lexicon } from './lexicon.ts';
import type { Lang } from './types.ts';

/** 泛指的、说数量的、代词、副词：名字不会这样开头。 */
const ZH_FIRST = new RegExp(`^(?:${[
  '凡是', '凡(?=.{2})', '全体', '一切', '各[位个种类方](?=.)', '有些', '有的', '某些', '一些', '若干', '大?多数', '少数', '大?部分', '绝大多数', '绝大部分', '许多', '很多', '不少', '几[个位名]', '两[个位名]',
  '其[他它余中]', '另外', '另一', '别的', '这', '那[个些位种人类]', '此[人类外次]', '上述', '下述', '前述', '以上', '以下',
  '[我你他她它咱]们', '(?:大家|人人|自己|本人|谁|我|你|您|他|她|它|人|全部)(?=$|都|均|也|全)', '对方', '双方', '各方',
  '只有', '仅', '只', '通常', '一般', '往往', '目前', '现在', '如今', '今后', '以后', '首先', '其次', '再次', '最后', '此外', '因此', '所以', '因为', '但是', '不过', '而且', '并且', '然后', '同时',
  '当然', '其实', '原来', '可能', '也许', '大概', '应该', '应当', '除了', '对于', '关于', '根据', '按照', '包括', '不是', '没有', '无论', '不论', '不管',
].join('|')})`);
const ZH_LAST = new RegExp(`(?:${[
  // 成都、京都是名字；会员都、VIP 都不是
  '(?<=.{2})[都均皆就]', '也', '仍', '却', '只', '仅', '不', '没', '已', '曾', '全都', '都会', '一律', '统统', '通常', '一般', '往往', '总是', '经常', '常常', '有时', '偶尔',
  '目前', '现在', '如今', '仍然', '依然', '依旧', '仍旧', '一直', '始终', '其实', '当然', '应该', '应当', '可能', '也许', '大概', '似乎', '好像', '确实', '的确', '必然', '一定', '必定', '再次', '不再', '并非', '不一定', '同样', '同时',
  '已经', '曾经', '原来', '本来', '原本', '默认', '自动', '从来', '历来', '向来', '分别', '各自', '全部',
].join('|')})$`);
/** 老顾客、普通会员：说的是一类。 */
const ZH_SORT = /^(?:老|新|大|小|普通|一般|高级|重要|优质|长期|短期|现有|已有|潜在|合格|活跃|所属|相关)/;

const EN_FIRST = new Set(`everyone everybody everything anyone anybody anything someone somebody something none nobody nothing he she it they we i you this that these those such both either neither
all each any most many some few several other others another only also even usually normally generally typically often sometimes always never now today currently previously formerly then here
finally still just maybe perhaps however moreover therefore thus so but if when while because our my your his her their its`.split(/\s+/));
const EN_SMALL = new Set('a an the of and for to in on at by de la van von der di da du'.split(' '));

/** 一个词是不是定义过的：哪种东西、什么样、什么属性。 */
function common(lex: Lexicon, lang: Lang, word: string, what: 'any' | 'kind' | 'other' = 'any'): boolean {
  const of = (f: { sg: string; pl?: string } | undefined) => !!f && (f.sg === word || f.pl === word);
  // 顾客有商店：“商店”又是属性又是一种东西，“东方商店”照样是个名字
  if ([...lex.kinds.values()].some((k) => of(k.forms[lang]))) return what !== 'other';
  return what !== 'kind' && ([...lex.preds.values()].some((p) => of(lex.verb(p, lang).noun)) || [...lex.attrs.values()].some((a) => of(a.forms[lang])));
}

/** 一起起的这几个名字里，头一个不像名字的。many：英文用的是 are。 */
export function oddName(names: string[], lang: Lang, lex: Lexicon, many = false): string | undefined {
  if (lang === 'zh') {
    return names.find((s) => ZH_FIRST.test(s) || ZH_LAST.test(s) || (ZH_SORT.test(s) && common(lex, 'zh', s.replace(ZH_SORT, ''))) || Array.from({ length: Math.max(0, s.length - 2) }, (_, i) => s.slice(i + 1)).some((x) => common(lex, 'zh', x, 'other')));
  }
  // Members are gold customers：一个名字，动词却是复数
  if (many && names.length === 1) return names[0];
  return names.find((s) => {
    const words = s.split(' ');
    const small = words.filter((w, i) => i > 0 && /^\p{Ll}/u.test(w) && !EN_SMALL.has(w));
    return EN_FIRST.has(words[0].toLowerCase())
      || small.some((w) => common(lex, 'en', w) || (many && w.endsWith('s')))
      || (many && words.length === 1 && common(lex, 'en', s.toLowerCase()));
  });
}

const ZH_LIMIT = /^(?:只能?|仅能?|也|还|都|总是|经常|常常|有时|偶尔|随时|始终|一直|最多|至多|至少|最少|任意)|[一二两三四五六七八九十几多]次(?!性)|或(?!许)|且|以及|(?<![合吞兼归一])并(?![购入列发行网轨存])/;
const EN_LIMIT = /\b(?:only|always|never|once|twice|also|just|each|any|its|their)\b/i;

/**
 * 要定义的动词里，混进了哪个不该在这里说的词：数量、次数、“只”“都”、已经定义过的样子（取消延误的订单）。
 * lit：动词的一截；next、before：它后面、前面是不是紧跟着一个位置。many：这个动词还有别的位置。
 */
export function oddVerb(lit: string, lang: Lang, lex: Lexicon, at: { first: boolean; next: boolean; many: boolean }): string | undefined {
  if (lang === 'en') return EN_LIMIT.exec(lit)?.[0];
  const limit = ZH_LIMIT.exec(lit)?.[0] ?? (at.next ? /(?:每个?|任何|所有的?|全部)$/.exec(lit)?.[0] : undefined) ?? (at.first && at.many ? /^(?:不|没有?|未)/.exec(lit)?.[0] : undefined);
  if (limit) return limit;
  // 取消延误的〔订单〕：延误不延误，写到规则里去
  return at.next ? [...lex.preds.values()].filter((p) => p.places.length === 1).map((p) => `${lex.verb(p, 'zh').parts.map((x) => ('lit' in x ? x.lit : '')).join('').replace(/^是|的$/g, '')}的`).find((x) => x.length > 1 && lit.endsWith(x)) : undefined;
}

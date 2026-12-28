/**
 * 三层表示：
 *   文字 ——解析——▶ AST（与语言无关的句子骨架）——落实——▶ 逻辑式（意思）
 * 中文和英文各有自己的文法和呈现，但共用同一套 AST，也就共用同一套意思。
 */

export type Lang = 'en' | 'zh';
export const LANGS: Lang[] = ['en', 'zh'];

/** 词条编号，例如 `k:customer`、`p:place`、`a:order.total`。 */
export type Id = string;

export type Op = '=' | '!=' | '<' | '<=' | '>' | '>=';

/** 一个位置上能放什么：某种事物，或者数（可带单位）、文本、日期。 */
/** per：每天多少新元，乘上天数就是新元。 */
export type Type = { k: 'obj'; kind: Id } | { k: 'num'; dim: Id | null; per?: Id } | { k: 'text' } | { k: 'date' };

// ── AST ────────────────────────────────────────────────────────────────

/** 名词：一种事物；或者当名词用的性质（“会员”其实是“是会员的顾客”）。 */
export interface Noun {
  kind: Id;
  prop?: Id;
}

/** 字面值。数一律写成分数字符串（"30"、"1/3"），保证精确。 */
export type Lit =
  | { t: 'num'; n: string; unit?: Id; per?: Id; pct?: boolean }
  | { t: 'text'; s: string }
  | { t: 'date'; d: string };

/** 名词短语。 */
export type NP =
  | { t: 'name'; id: Id }
  | { t: 'you' }
  /** 关系从句里空出来的那个位置：“小安提交的 __ 订单”。 */
  | { t: 'gap' }
  /** 解析时临时用：从句里除主语以外的空位。 */
  | { t: 'gap2' }
  /**
   * 引入一样东西：a customer / 某顾客 / 顾客甲。
   * some：there 是“有顾客提交……”，说的只能是有这么一个；bare 是定语里不带“某”的“顾客提交的订单”，
   * 随便哪位都算，否定时就是一位都没有；certain 是“某”，不在条件里说时，说的是心里有数的那一个。
   */
  | { t: 'new'; noun: Noun; letter?: string; rel?: Cond; some?: 'there' | 'bare' | 'certain'; /** 从禁止的话里提出来的：说的是随便哪一个。 */ banned?: true }
  /** 指回已经引入的东西：the customer / 该顾客 / 甲。 */
  | { t: 'ref'; noun?: Noun; letter?: string }
  /** whole：“the orders that Ann places”，把那些当一批来说。说它们的总额，可能是各自的，也可能是加在一起的。all：后面有“都”。 */
  | { t: 'each'; noun: Noun; rel?: Cond; whole?: true | 'all'; /** all orders、所有订单：也是当一批来说，但一个不落。 */ all?: true }
  | { t: 'none'; noun: Noun; rel?: Cond }
  /** any / 任何：意思由它站的地方决定，读法展开（readings.ts）之后就没有它了。 */
  /**
   * unsaid：“没有员工批准的订单”，前面没有写明是哪些，只拿来和别的读法比；值是它在句子里的位置。
   * alone：“任何顾客没有……”，后面没有写“都”。
   */
  | { t: 'any'; noun: Noun; rel?: Cond; unsaid?: [number, number]; alone?: true; /** 不得批准该工程师提交的版本：禁止的话里没写明是哪些，说的就是随便哪一个。 */ banned?: true }
  | { t: 'notall'; noun: Noun; rel?: Cond }
  | { t: 'which'; noun: Noun; rel?: Cond }
  | { t: 'howmany'; noun: Noun; rel?: Cond }
  /** bare：只说了个数（“2 个订单”）。写在句子里有两说：正好，还是至少；解释里用它报实际的个数。 */
  | { t: 'count'; op: Op; n: string; noun: Noun; rel?: Cond; bare?: true }
  /** 前面说过某订单的买家，后面的“该买家”。 */
  | { t: 'role'; attr: Id }
  /** 几个名字并列：Ann and Bob / 草稿或已付款。读法展开之后就没有它了。 */
  | { t: 'list'; op: 'and' | 'or'; xs: NP[]; /** both Ann and Bob；或者后面写了“都”。 */ all?: 'both' | '都'; /** neither Ann nor Bob */ none?: true; /** 名单里隔着逗号：是草稿，或已付款。 */ wide?: true; /** “every order that is late and O1”：O1 是另外一样。这样断只用来说明说不清。 */ also?: true }
  /** split：“小叶和小丁的上级”也可以断成“小叶，和小丁的上级”。 */
  | { t: 'attr'; attr: Id; of: NP; split?: NP; /** 单数的 the boss of Eve and Dan。 */ one?: true }
  | { t: 'const'; id: Id }
  | { t: 'lit'; v: Lit }
  | { t: 'calc'; op: '+' | '-' | '*' | '/'; xs: NP[] }
  /** 10% of … / ……的 10%。by：“超过它 50%”没说清是它的 50%，还是比它多（+）、少（-）50%。 */
  | { t: 'part'; n: string; of: NP; by?: '+' | '-' }
  /** such 和 letter：定语放不下时，“使得（……）的订单甲的数量”。per：“每个顾客提交的订单的数量都……”，每位顾客各算各的。bare：“乘务员不得超过 1 个”，没说是哪些。 */
  | { t: 'agg'; op: 'number' | 'sum' | 'max' | 'min'; attr?: Id; noun: Noun; rel?: Cond; letter?: string; such?: Cond; per?: true; bare?: true; shared?: true };

/** 条件，或者一句话的主干。 */
export type Cond = (
  /** order：各位置说出来的先后，和编号一致时不写。量词谁管谁由它决定。 */
  | { t: 'pred'; pred: Id; args: NP[]; neg?: boolean; done?: boolean; order?: number[] }
  /**
   * flipped：由“不……”翻过来的比较。“不得超过至少 2 个订单的总额”，否定管不管得到后面的个数，有两说。
   * literal：“总额不低于 O1 的总额的订单”，已经说定了 O1 自己也算（读法展开时用）。
   */
  | { t: 'cmp'; op: Op; a: NP; b: NP; flipped?: true; literal?: true; /** 用什么词比的。早晚：两边得是日期；older：得是时间长短；longer：得是数。 */ when?: 'date' | 'age' | 'span'; /** 不超过、不低于：字面上带着“不”。 */ nay?: true; /** is late or O2 里的 O2：前面的 is 不是它自己的。 */ tacit?: true; /** is not more than、没有超过、不得超过：是说“不”说出来的，已经翻成了“至多”。一个也没有时（最大总额），两种说法不一样。 */ not?: true }
  /**
   * rel：“O1 是损坏的订单”“the buyer is a customer who refers Ann”。读法展开时拆成两句：是订单（soft），而且损坏。
   * soft：本来就是这一种，就等于没说；不当作废话来报。
   */
  | { t: 'isa'; a: NP; kind: Id; neg?: boolean; rel?: Cond; soft?: true }
  | { t: 'has'; attr: Id; of: NP; neg?: boolean }
  | { t: 'there'; np: NP; /** 病房有至多 2 个住在该病房的病人：“有”是主语有，定语里得指回主语。 */ own?: true }
  /** 对于每个商店甲，…… / 有至少 n 个商店甲使得……：别的句式放不下时，它总放得下。 */
  | { t: 'such'; all?: true; ask?: 'which' | 'howmany'; op?: Op; n?: string; noun: Noun; letter: string; when?: Cond; body: Cond }
  /** 一个主语，几个谓语：“某顾客是会员且提交某订单”。 */
  | { t: 'apply'; subj: NP; body: Cond }
  /** list：一定要逐条列出，写在一行会接错地方。 */
  | { t: 'and'; xs: Cond[]; list?: true }
  | { t: 'or'; xs: Cond[]; list?: true }
  | { t: 'nor'; xs: Cond[] }
  /** “和”与“或”混用、又没有说清怎么分组。 */
  | { t: 'mixed'; xs: Cond[]; ops: ('and' | 'or')[] }
) & {
  /** 否定管到哪里可能有两说（every … not），解析时留个记号；意思里没有它。 */
  loose?: true;
  /** 中文的几个谓语共用一个主语，后面几个省掉了它：说的也可能是前面某个谓语的宾语。 */
  shift?: true;
  /** 一个“不”后面并列着几项（没有提交 O1 或推荐小安），它管着哪几项可能有两说。值是带着“不”的是第几项。 */
  spread?: number;
  /** 并列的几项是“都”还是“有一个就算”，有两说；值是哪一类分歧。“不是损坏的或延误的”“损坏的、延误的订单”。 */
  either?: 'list-not' | 'list-both';
  /**
   * 名词带着的定语从句，写在名词前面还是后面。它说的也可能是外面那一个（the boss of an employee who is a manager），
   * 或者并列的几个（a member or a student who refers Ann）。
   */
  hangs?: 'before' | 'after';
  /** 跟着复数名词的：with a total of …（每个这么多，还是合起来？）、damaged and late orders（两样都是，还是各有各的？）。 */
  pile?: 'with' | 'and';
  /** “每个顾客提交的……”没有写“都”：可能是顾客各自提交的，也可能是每个顾客都提交过的。 */
  own?: true;
  /** 禁止的话：不得提交 O1 或 O2，说的一定是两样都不许。 */
  ban?: true;
  /** 中文用“有、没有”开头的半句话，没写是谁有：前面要是已经说到了谁，就有两说。 */
  led?: true;
  /** who 引出来的，前面又说到过人：说的只能是人。 */
  who?: true;
  /** 至少 1 个顾客提交的（订单的数量）、买家是某会员的（订单）：一位一位地算，还是合在一起？ */
  each1?: true;
  /** 不是怀孕的代表（的员工）：当定语用就有两说。 */
  murky?: true;
  /** … with a limit of …：说的是主语，还是紧挨着的那一位？ */
  with?: true;
  /** 有顾客提交的（订单）：有那么一位。后面再跟着“都”，就有两说。 */
  there?: true;
  /** 这一处分歧已经定下来，照字面读，不再展开。 */
  joint?: true;
  /** 分条列出来的：每一条自成一组，不和下一条混着算。 */
  boxed?: true;
  /** 损坏或延误的：两个词紧挨着自成一组。前面再用“且”接着别的，就不算自成一组了。 */
  near?: true;
  /** 展开读法时搭出来的句式，意思准确，但不是人会说的样子；呈现时先换别的说法。 */
  made?: true;
  /** 由并列的名字展开来的（小安和小博是会员）：放在结论里，就是各自一个结论。 */
  apart?: true;
};

export type Mode = 'is' | 'must' | 'do';

export interface RuleAst {
  t: 'rule';
  /** For every … / 对于每个…… */
  all?: NP[];
  after?: Cond[];
  if?: Cond;
  /** not：写的是“不得”“No … may”；may：写的是 may。idle：“没有员工必须……”，说的只是没有这个要求。 */
  /** bare：光是一个动词的吩咐（refund O1），写的是哪种语言。前面有别的主语时，听着像是那一位去做。 */
  then: { mode: Mode; c: Cond; not?: true; may?: true; idle?: true; bare?: Lang }[];
  unless?: Cond;
  /** if 写在最后：Refund O1 if … */
  tail?: true;
  /** unless 写在最后。 */
  last?: true;
  /** 除非……，且……；… if …, and …：后面这半句也可以当作另一个结论。 */
  split?: true;
}

export type AskForm = 'whether' | 'which' | 'howmany' | 'value' | 'why';

export interface AskAst {
  t: 'ask';
  form: AskForm;
  c?: Cond;
  np?: NP;
  /** 不倒装，整句放在“Is it so that …”后面。 */
  wide?: true;
  /** 问句里带着否定：“小安不是会员吗？”答“是”是说她是，还是说她不是？ */
  not?: true;
}

/** 问句后面紧跟的答案：写下来就是一条自动核对的例子。 */
export interface AnswerAst {
  t: 'answer';
  a: { t: 'yes' } | { t: 'no' } | { t: 'none' } | { t: 'names'; ids: Id[] } | { t: 'lit'; v: Lit };
}

export type DefAst =
  | { t: 'def'; d: 'kind' | 'enum' | 'pred' | 'attr' | 'unit' | 'const'; id: Id }
  | { t: 'def'; d: 'name'; ids: Id[] }
  | { t: 'def'; d: 'look' | 'judge'; id: Id };

export type Ast = RuleAst | AskAst | AnswerAst | DefAst;

// ── 逻辑式 ─────────────────────────────────────────────────────────────

export type Term =
  | { t: 'var'; v: string }
  | { t: 'obj'; id: Id }
  | { t: 'you' }
  | { t: 'val'; v: Lit }
  /** 只在求值时出现：已经算出来的值。 */
  | { t: 'raw'; v: string }
  | { t: 'const'; id: Id }
  | { t: 'attr'; f: Id; x: Term }
  | { t: 'calc'; op: '+' | '-' | '*' | '/'; a: Term; b: Term }
  | { t: 'agg'; op: 'number' | 'sum' | 'max' | 'min'; v: string; kind: Id; f: Form; of?: Term };

export type Form =
  | { t: 'true' }
  | { t: 'pred'; p: Id; xs: Term[]; done?: boolean }
  | { t: 'isa'; x: Term; kind: Id }
  | { t: 'has'; f: Id; x: Term }
  /** `auto`：不是作者写的，而是“不同的记号，不同的东西”（5.53）带来的。 */
  | { t: 'cmp'; op: Op; a: Term; b: Term; auto?: boolean }
  | { t: 'not'; f: Form }
  | { t: 'and' | 'or'; fs: Form[] }
  | { t: 'all'; v: string; kind: Id; when: Form; f: Form }
  /** 满足 when 且 f 的东西有几个。“存在”就是至少一个，“没有”就是至多零个。 */
  | { t: 'num'; v: string; kind: Id; when: Form; f: Form; op: Op; n: string };

export interface Var {
  v: string;
  kind: Id;
  /** 引入它时用的名词和字母，呈现时沿用。 */
  noun?: Noun;
  letter?: string;
  /** 来自结论里的“每个……”，不是在条件里引入的，所以不避开别的东西。 */
  lifted?: true;
}

export type Head =
  | { t: 'pred'; p: Id; xs: Term[]; neg: boolean; done?: boolean }
  /** 规定属性的值。neg：规定它不是 val；没有 val 就是规定没有这个属性。 */
  | { t: 'attr'; f: Id; x: Term; val?: Term; neg: boolean }
  /** must：要求 f 成立，但不推出 f。 */
  | { t: 'need'; f: Form };

export interface Rule {
  vars: Var[];
  body: Form;
  head: Head;
  mode: Mode;
}

/** 一个结论。when：它自己的前提，只来自“不同的记号，不同的东西”：小博也推荐小安，只是不推荐自己。 */
export interface Claim {
  mode: Mode;
  f: Form;
  when?: Form;
}

export type Sense =
  /** 对 vars 里的一切：body 成立，则每个结论成立。 */
  | { t: 'rule'; vars: Var[]; body: Form; concls: Claim[] }
  | { t: 'ask'; form: AskForm; free?: Var; vars: Var[]; f?: Form; x?: Term; type?: Type }
  | { t: 'answer'; a: AnswerAst['a'] }
  | { t: 'def'; ast: DefAst };

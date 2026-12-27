/**
 * 不可说词典：日常语言里人人都用、却各有各的理解的词。
 * 它们不在文法里。遇到时不说“语法错误”，而是说清它为什么有两说、该怎么写。
 */
import type { Lang } from './types.ts';

export interface Trap {
  words: string[];
  why: Record<Lang, string>;
  say: Record<Lang, string>;
}

const EN: Trap[] = [
  { words: ['anyone', 'anybody', 'anything', 'someone', 'somebody', 'something', 'everyone', 'everybody', 'everything', 'nobody', 'nothing'], why: { en: 'a customer, an employee, a file: which kind is meant?', zh: '指的是顾客、员工，还是文件？' }, say: { en: 'the kind by name: “every customer …”, “no order …”', zh: '写明是哪一种：“every customer …”“no order …”' } },
  { words: ['all', 'both'], why: { en: '“all” can mean each one by itself or all of them together', zh: 'all 可以是一个一个地说，也可以是合在一起说' }, say: { en: '“every order …”; for a total, “the sum of the …”', zh: '“every order …”；要说合计就写 “the sum of the …”' } },
  { words: ['each'], why: { en: 'there is one word for this here', zh: '这个意思只留一个词' }, say: { en: '“every”', zh: '“every”' } },
  { words: ['some', 'certain'], why: { en: '“some” does not say how many, or whether you know which', zh: 'some 没说几个，也没说是不是知道哪一个' }, say: { en: '“at least 1 …”, or name the one you mean', zh: '“at least 1 …”，或者直接叫出名字' } },
  { words: ['only', 'solely', 'just'], why: { en: '“only members ship free” rules out the others; it may or may not promise that every member does', zh: 'only members … 排除了别人，但没说清会员是不是人人都行' }, say: { en: '“No customer that is not a member …”, and if you also mean it, “Every customer that is a member …”', zh: '“No customer that is not a member …”；如果也是这个意思，再加一句 “Every customer that is a member …”' } },
  { words: ['it', 'its', 'they', 'them', 'their', 'he', 'she', 'him', 'her', 'his', 'hers', 'itself', 'themselves', 'himself', 'herself', 'one another', 'each other'], why: { en: 'a pronoun points at whatever the reader picks', zh: '代词指谁，由读的人去挑' }, say: { en: 'the noun again: “the order”, “the customer”', zh: '把名词再说一遍：“the order”“the customer”' } },
  { words: ['this', 'these', 'those', 'such', 'said', 'former', 'latter', 'above', 'below'], why: { en: 'what it points at depends on where the reader is looking', zh: '指的是什么，要看读的人正看着哪里' }, say: { en: '“the order”, after “an order” earlier in the same sentence', zh: '同一句里先说 “an order”，再说 “the order”' } },
  { words: ['that'], why: { en: 'what it points at depends on where the reader is looking', zh: '指的是什么，要看读的人正看着哪里' }, say: { en: '“the order”, after “an order” earlier in the same sentence', zh: '同一句里先说 “an order”，再说 “the order”' } },
  { words: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'fifty', 'hundred', 'thousand', 'million', 'dozen', 'couple'], why: { en: 'numbers are written in digits here', zh: '数字只用一种写法' }, say: { en: 'digits: “3 orders”', zh: '用阿拉伯数字：“3 orders”' } },
  { words: ['with', 'without'], why: { en: 'a customer “with” 3 orders: places them, receives them, owns them?', zh: '“with” 3 orders 的顾客，是下了单、收了货，还是拥有它们？' }, say: { en: 'the verb: “who places at least 3 orders”', zh: '写出动词：“who places at least 3 orders”' } },
  { words: ['who', 'what', 'whom'], why: { en: 'which kind of thing is meant?', zh: '问的是哪一种东西？' }, say: { en: 'the kind by name: “Which orders does Ann place?”', zh: '写明是哪一种：“Which orders does Ann place?”' } },
  { words: ['other', 'another', 'others', 'same', 'different'], why: { en: 'other than which?', zh: '除了哪一个之外？' }, say: { en: '“a customer who is not the buyer”, or letters: “customer A … customer B”, which are always two', zh: '“a customer who is not the buyer”，或者用字母：“customer A … customer B”，一定是两位' } },
  { words: ['may', 'might'], why: { en: '“may” is a permission to one reader and a possibility to the next', zh: 'may 是“允许”还是“可能”，各有各的理解' }, say: { en: '“No customer may …” to forbid, “must” to require; what is not forbidden is allowed', zh: '禁止写 “No customer may …”，要求写 “must”；没禁止的就是允许' } },
  { words: ['should', 'shall', 'ought', 'would', 'could'], why: { en: 'a wish, an expectation or a duty?', zh: '是希望、预期，还是义务？' }, say: { en: '“must” if it is a duty; otherwise leave it out', zh: '是义务就写 “must”，不是就别写' } },
  { words: ['need', 'needs', 'have to', 'has to'], why: { en: '“need not” only says that nothing requires it', zh: '“need not” 只是说没有这个要求' }, say: { en: '“must” for a requirement; what nothing requires need not be written', zh: '要求写 “must”；没有要求的，不用写' } },
  { words: ['will', 'going to'], why: { en: 'a promise, a prediction or a rule?', zh: '是承诺、预测，还是规则？' }, say: { en: 'the rule itself: “If …, then …”', zh: '直接写规则：“If …, then …”' } },
  { words: ['can', 'cannot', 'able'], why: { en: '“can” only introduces a new word here', zh: 'can 在这里只用来定义新词' }, say: { en: '“No … may …” to forbid; what is not forbidden is allowed', zh: '要禁止就写 “No … may …”；没禁止的就是允许' } },
  { words: ['and/or'], why: { en: '“or” already includes both', zh: 'or 本来就包括两样都有' }, say: { en: '“or”', zh: '“or”' } },
  { words: ['either'], why: { en: '“either … or” leaves out the case of both for some readers and keeps it for others', zh: 'either … or 算不算“两样都有”，各有各的理解' }, say: { en: '“or” (both is fine), or the list “none of these holds:”', zh: '“or”（两样都有也算），或者列表 “none of these holds:”' } },
  { words: ['except'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: '“every customer who is not Ann”; for an exception to the rule, “…, unless …” at the end', zh: '“every customer who is not Ann”；规则的例外，就在句尾写 “…, unless …”' } },
  { words: ['otherwise', 'else'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: 'the other case as a sentence of its own: “If … is not …, then …”', zh: '把另一种情形单写一句：“If … is not …, then …”' } },
  { words: ['but', 'however', 'although', 'though', 'instead'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: '“…, unless …” at the end', zh: '在句尾写 “…, unless …”' } },
  { words: ['within'], why: { en: 'does the last day count?', zh: '最后一天算不算？' }, say: { en: '“is at most 30 days” (the 30th day counts) or “is less than 30 days”', zh: '“is at most 30 days”（第 30 天也算），或 “is less than 30 days”' } },
  { words: ['between', 'from', 'to', 'through'], why: { en: 'are the two ends included?', zh: '两头算不算？' }, say: { en: '“is at least 5 and is at most 10”', zh: '“is at least 5 and is at most 10”' } },
  { words: ['by', 'until', 'till', 'since'], why: { en: 'does that day itself count?', zh: '那一天本身算不算？' }, say: { en: '“is before …” or “is on or before …”', zh: '“is before …” 或 “is on or before …”' } },
  { words: ['over', 'under', 'up to', 'exceeding', 'beyond'], why: { en: 'is the number itself included?', zh: '这个数本身算不算？' }, say: { en: '“more than”, “at least”, “less than”, “at most”', zh: '“more than”“at least”“less than”“at most”' } },
  { words: ['month', 'months', 'year', 'years', 'quarter', 'quarters', 'monthly', 'yearly', 'annual', 'annually'], why: { en: 'a month has 28 to 31 days, so “one month after 31 January” is any of several dates', zh: '一个月有 28 到 31 天，“1 月 31 日之后一个月”是哪天说不定' }, say: { en: 'a number of days: “30 days”', zh: '写成天数：“30 days”' } },
  { words: ['business day', 'business days', 'working day', 'working days'], why: { en: 'which days count depends on the place and its holidays', zh: '哪天算工作日，看在哪里、放哪些假' }, say: { en: 'a number of days, or define your own unit', zh: '写成天数，或者自己定义一种单位' } },
  { words: ['biweekly', 'bimonthly', 'biannual', 'fortnightly', 'semiannual'], why: { en: '“biweekly” is twice a week to some and every two weeks to others', zh: 'biweekly 有人当一周两次，有人当两周一次' }, say: { en: 'the number of days', zh: '写成天数' } },
  { words: ['today', 'tomorrow', 'yesterday', 'now', 'currently', 'recent', 'recently', 'soon', 'later', 'next', 'last', 'previous', 'upcoming'], why: { en: 'it changes with the day the sentence is read', zh: '哪天读，意思就跟着变' }, say: { en: 'a date; or name it once: “Today is 2026-12-27.”', zh: '写日期；或者先起个名字：“Today is 2026-12-27.”' } },
  { words: ['asap', 'immediately', 'promptly', 'timely', 'quickly', 'urgently'], why: { en: 'how fast is that?', zh: '到底要多快？' }, say: { en: 'a number: “is at most 2 hours”', zh: '写个数：“is at most 2 hours”' } },
  { words: ['i', 'we', 'my', 'our', 'me', 'us', 'your', 'yours', 'here', 'there'], why: { en: 'it depends on who is speaking, and where', zh: '谁在说、在哪里说，意思就不同' }, say: { en: 'a name', zh: '写名字' } },
  { words: ['several', 'few', 'many', 'most', 'mostly', 'much', 'lots', 'majority', 'usually', 'often', 'sometimes', 'normally', 'generally', 'typically', 'rarely', 'frequently', 'always', 'never'], why: { en: 'how many is that?', zh: '到底是多少？' }, say: { en: 'a number: “at least 3 orders”; for always and never, “every …” and “no …”', zh: '写个数：“at least 3 orders”；always、never 写成 “every …”“no …”' } },
  { words: ['about', 'around', 'approximately', 'roughly', 'nearly', 'almost', 'some'], why: { en: 'how far off is still fine?', zh: '差多少还算？' }, say: { en: 'both ends: “is at least 95 and is at most 105”', zh: '把两头写出来：“is at least 95 and is at most 105”' } },
  { words: ['large', 'small', 'big', 'high', 'low', 'long', 'short', 'old', 'new', 'expensive', 'cheap', 'heavy', 'significant', 'substantial', 'reasonable', 'appropriate', 'suitable', 'sufficient', 'adequate', 'proper', 'important', 'urgent', 'serious', 'major', 'minor', 'good', 'bad'], why: { en: 'where is the line?', zh: '界线在哪里？' }, say: { en: 'a number; or define the word (“An order can be large.”) and give it a rule', zh: '写个数；或者先定义这个词（“An order can be large.”），再给它一条规则' } },
  { words: ['when', 'whenever', 'while', 'once', 'where', 'provided', 'assuming', 'given'], why: { en: 'a condition, or a moment in time?', zh: '是条件，还是时间？' }, say: { en: '“If …, then …” for a condition, “After you …, …” for something you have done', zh: '条件写 “If …, then …”，做完一件事之后写 “After you …, …”' } },
  { words: ['was', 'were', 'had', 'did', 'been', 'being'], why: { en: 'sentences here say what is the case, not when it was', zh: '这里的句子只说事情是什么样，不说是什么时候的事' }, say: { en: 'the present tense, with a date or an age as an attribute', zh: '用现在时；时间写成属性，例如日期、天数' } },
  { words: ['etc', 'e.g', 'i.e', 'like', 'including', 'similar'], why: { en: 'what else is in the list?', zh: '还包括哪些？' }, say: { en: 'the whole list, or a rule that decides', zh: '把清单列全，或者写一条能判断的规则' } },
  { words: ['also', 'too', 'even', 'still', 'already', 'yet', 'again', 'respectively', 'please', 'very', 'really'], why: { en: 'it adds a tone, not a fact', zh: '它加的是语气，不是事实' }, say: { en: 'the sentence without it', zh: '去掉它' } },
  { words: ['$', '¥', '€', '£'], why: { en: '“$” is the sign of more than twenty currencies', zh: '“$”是二十多种货币共用的符号，“¥”也有日元和人民币两种' }, say: { en: 'the currency: “SGD is a unit.”, then “100 SGD”', zh: '写明货币：先 “SGD is a unit.”，再 “100 SGD”' } },
];

const ZH: Trap[] = [
  { words: ['被'], why: { en: 'a passive can leave out who does it', zh: '被动的说法可以不说是谁做的' }, say: { en: 'the one who does it first: “某顾客提交该订单”; for nobody, “任何顾客都没有提交该订单”', zh: '先说是谁：“某顾客提交该订单”；没有人，就写“任何顾客都没有提交该订单”' } },
  { words: ['所有', '全部', '一切', '凡是', '凡', '各个', '各'], why: { en: '“所有” can mean each one by itself or all of them together', zh: '“所有”可以是一个一个地说，也可以是合在一起说' }, say: { en: '“每个订单都……”; for a total, “……之和”', zh: '“每个订单都……”；要说合计就写“……之和”' } },
  { words: ['什么', '谁'], why: { en: 'which kind of thing is meant?', zh: '问的是哪一种东西？' }, say: { en: 'the kind by name: “小安提交哪些订单？”', zh: '写明是哪一种：“小安提交哪些订单？”' } },
  { words: ['一些', '有些', '某些', '有的', '若干', '几个', '多个', '许多', '很多', '不少', '大多数', '多数', '大部分', '部分', '少数', '少量', '大量'], why: { en: 'how many is that?', zh: '到底是多少？' }, say: { en: 'a number: “至少 3 个订单”', zh: '写个数：“至少 3 个订单”' } },
  { words: ['只有', '只能', '只', '仅限', '仅', '唯有'], why: { en: '“只有会员……” rules out the others; it does not say that every member does', zh: '“只有会员免运费”排除了别人，但没说清会员是不是人人都免' }, say: { en: '“任何不是会员的顾客都不……”, and if you also mean it, “每个是会员的顾客都……”', zh: '“任何不是会员的顾客都不……”；如果也是这个意思，再加一句“每个是会员的顾客都……”' } },
  { words: ['可以', '能够', '可能', '能', '准许', '允许'], why: { en: 'a permission, an ability or a possibility?', zh: '是允许、有能力，还是有可能？' }, say: { en: '“……不得……” to forbid; what is not forbidden is allowed (“可以” only introduces new words)', zh: '要禁止就写“……不得……”，没禁止的就是允许（“可以”只用来定义新词）' } },
  { words: ['应该', '应当', '应', '宜', '最好', '建议', '尽量', '原则上'], why: { en: 'a duty, an expectation or a wish?', zh: '是义务、预期，还是希望？' }, say: { en: '“必须” if it is a duty; otherwise leave it out', zh: '是义务就写“必须”，不是就别写' } },
  { words: ['不必', '不用', '无需', '无须', '不需要', '需要', '须', '应须'], why: { en: '“不必” only says that nothing requires it', zh: '“不必”只是说没有这个要求' }, say: { en: '“必须” for a requirement; what nothing requires need not be written', zh: '要求写“必须”；没有要求的，不用写' } },
  { words: ['不能', '不应', '不可以', '不许', '不准', '勿', '请勿', '切勿'], why: { en: 'forbidden, or impossible?', zh: '是不允许，还是做不到？' }, say: { en: '“不得” to forbid', zh: '禁止就写“不得”' } },
  { words: ['他们', '她们', '它们', '他', '她', '它', '其', '彼此', '互相', '自己', '本人'], why: { en: 'a pronoun points at whatever the reader picks', zh: '代词指谁，由读的人去挑' }, say: { en: 'the noun again: “该订单”“该顾客”', zh: '把名词再说一遍：“该订单”“该顾客”' } },
  { words: ['这个', '那个', '这些', '那些', '此', '这', '那', '上述', '前述', '下述', '后者', '前者', '本'], why: { en: 'what it points at depends on where the reader is looking', zh: '指的是什么，要看读的人正看着哪里' }, say: { en: '“该订单”, after “某订单” earlier in the same sentence', zh: '同一句里先说“某订单”，再说“该订单”' } },
  { words: ['其他', '其它', '其余', '另外', '另一个', '别的', '另'], why: { en: 'other than which?', zh: '除了哪一个之外？' }, say: { en: '“不是该买家的顾客”, or letters: “顾客甲……顾客乙……”, which are always two', zh: '“不是该买家的顾客”，或者用甲乙：“顾客甲……顾客乙……”，一定是两位' } },
  { words: ['以上', '以下', '以内', '之内', '以前', '以后', '之前', '之间', '起', '止'], why: { en: 'is the number itself included? The Chinese Civil Code needs its Article 1259 to settle this', zh: '这个数本身算不算？《民法典》要专门用第一千二百五十九条来规定' }, say: { en: '“不低于”“不超过” include it, “超过”“低于” do not', zh: '算在内写“不低于”“不超过”，不算写“超过”“低于”' } },
  { words: ['大约', '大概', '约', '左右', '上下', '前后', '将近', '接近', '差不多', '几乎', '近'], why: { en: 'how far off is still fine?', zh: '差多少还算？' }, say: { en: 'both ends: “不低于 95，且不超过 105”', zh: '把两头写出来：“不低于 95 且不超过 105”' } },
  { words: ['个月', '月', '季度', '年', '自然月'], why: { en: 'a month has 28 to 31 days', zh: '一个月有 28 到 31 天，“1 月 31 日之后一个月”是哪天说不定' }, say: { en: 'a number of days: “30 天”', zh: '写成天数：“30 天”' } },
  { words: ['工作日', '交易日', '营业日'], why: { en: 'which days count depends on the place and its holidays', zh: '哪天算，看在哪里、放哪些假' }, say: { en: 'a number of days, or define your own unit', zh: '写成天数，或者自己定义一种单位' } },
  { words: ['今天', '明天', '昨天', '现在', '目前', '当前', '近期', '最近', '不久', '将来', '届时', '下次', '上次'], why: { en: 'it changes with the day the sentence is read', zh: '哪天读，意思就跟着变' }, say: { en: 'a date; or name it once: “今天是 2026-12-27。”', zh: '写日期；或者先起个名字：“今天是 2026-12-27。”' } },
  { words: ['立即', '立刻', '马上', '尽快', '及时', '随时', '尽早', '按时'], why: { en: 'how fast is that?', zh: '到底要多快？' }, say: { en: 'a number: “不超过 2 小时”', zh: '写个数：“不超过 2 小时”' } },
  { words: ['适当', '合理', '必要', '重要', '重大', '严重', '较大', '较高', '较低', '较长', '较多', '较', '很', '非常', '特别', '足够', '充分', '相应', '有关', '相关', '明显', '显著', '大额', '小额', '高额'], why: { en: 'where is the line?', zh: '界线在哪里？' }, say: { en: 'a number; or define the word and give it a rule', zh: '写个数；或者先定义这个词（“订单可以是大额的。”），再给它一条规则' } },
  { words: ['除了', '除', '除外', '以外', '之外'], why: { en: 'does it take them out, or count them in as well?', zh: '是把它排除在外，还是连它也算上？' }, say: { en: '“每个不是小安的顾客”; for an exception to the rule, “……，除非……” at the end', zh: '“每个不是小安的顾客”；规则的例外，就在句尾写“……，除非……”' } },
  { words: ['否则', '反之', '不然'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: 'the other case as a sentence of its own: “如果 O1 没有延误，则……。” (“否则” goes with “除非” only)', zh: '把另一种情形单写一句：“如果 O1 没有延误，则……。”（“否则”只和“除非”一起用）' } },
  { words: ['但是', '但', '然而', '不过'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: '“……，除非……” at the end', zh: '在句尾写“……，除非……”' } },
  { words: ['的时候', '时', '一旦', '每当', '只要', '凡属'], why: { en: 'a condition, or a moment in time?', zh: '是条件，还是时间？' }, say: { en: '“如果……，则……” for a condition, “在你……之后，……” for something you have done', zh: '条件写“如果……，则……”，做完一件事之后写“在你……之后，……”' } },
  { words: ['等等', '等', '例如', '比如', '诸如', '包括'], why: { en: 'what else is in the list?', zh: '还包括哪些？' }, say: { en: 'the whole list, or a rule that decides', zh: '把清单列全，或者写一条能判断的规则' } },
  { words: ['和', '与', '及', '以及', '跟'], why: { en: '“会员和学生”: those who are either, or those who are both?', zh: '“会员和学生”：是会员或学生的都算，还是两样都是才算？' }, say: { en: 'two sentences, or a condition with “且” / “或”', zh: '分成两句；或者在条件里用“且”“或”写清' } },
  { words: ['我们', '我', '您', '咱们', '本公司', '贵方', '我方', '大家'], why: { en: 'it depends on who is speaking', zh: '谁在说，意思就不同' }, say: { en: 'a name (the one who carries out the text is “你”)', zh: '写名字（执行这篇文字的一方是“你”）' } },
  { words: ['比'], why: { en: '“多 10 新元”: exactly 10 more, or at least 10 more?', zh: '“比……多 10 新元”：正好多 10，还是至少多 10？' }, say: { en: '“等于……+ 10 新元” or “不低于……+ 10 新元”', zh: '“等于……+ 10 新元”，或者“不低于……+ 10 新元”' } },
  { words: ['了', '已经', '已', '曾经', '曾', '过', '将要', '将', '正在', '会'], why: { en: 'sentences here say what is the case, not when it was', zh: '这里的句子只说事情是什么样，不说是什么时候的事' }, say: { en: 'the plain verb, with a date or an age as an attribute', zh: '去掉它；要说时间，就写成属性，例如日期、天数' } },
  { words: ['也', '还', '再', '又', '甚至', '分别', '均', '皆', '就'], why: { en: 'it adds a tone, not a fact', zh: '它加的是语气，不是事实' }, say: { en: 'the sentence without it', zh: '去掉它' } },
  { words: ['一个', '一', '二', '两', '三', '四', '五', '六', '七', '八', '九', '十', '百', '千', '万'], why: { en: 'numbers are written in digits here', zh: '数字只用一种写法' }, say: { en: 'digits: “3 个”', zh: '用阿拉伯数字：“3 个”' } },
  { words: ['元', '块', '块钱', '¥', '$', '￥'], why: { en: 'which currency?', zh: '是哪一种货币？' }, say: { en: 'define it first: “人民币是一种单位。”, then “100 人民币”', zh: '先定义：“人民币是一种单位。”，再写“100 人民币”' } },
];

export const TRAPS: Record<Lang, Trap[]> = { en: EN, zh: ZH };

/** 不是哪个词的错，是整个说法：说惯了，可是在这里读不出唯一的意思。at 是要指给人看的那几个字，不写就是全部。 */
export interface Idiom extends Omit<Trap, 'words'> {
  /** 英文的词之间一个空格，中文连着写；标点各算一个词。问句最后有个“?”。 */
  re: RegExp;
}

const EN_IDIOMS: Idiom[] = [
  { re: /\b(?<at>if|unless)\b.*\?$/d, why: { en: 'a question asks how things are; what follows from a condition is for a rule to say', zh: '问句问的是事情怎么样；有条件的话要写成规则' }, say: { en: 'the question on its own', zh: '只留问的那一半' } },
  { re: /\b(?:has|have) (?:an?|no) [\w-]+ (?:of|over|under|above|below)\b/d, why: { en: 'the order has a total; what is large or small is the total', zh: '订单有总额；说大小，说的是总额' }, say: { en: '“the order\'s total is more than …”, “whose total is …”, “the order\'s total must be …”', zh: '“the order\'s total is more than …”“whose total is …”“the order\'s total must be …”' } },
  { re: /\b(?:has|have) (?:(?:at least|at most|more than|fewer than|less than|exactly) )?\d+\b/d, why: { en: 'does the customer place them, receive them, or own them?', zh: '是下的单、收的货，还是拥有它们？' }, say: { en: 'the verb: “places at least 3 orders”', zh: '写出动词：“places at least 3 orders”' } },
  { re: /\b(?:has|have) (?:an?|no) [\w-]+/d, why: { en: 'does the customer place it, receive it, or own it?', zh: '是下的单、收的货，还是拥有它？' }, say: { en: 'the verb: “places an order”', zh: '写出动词：“places an order”' } },
  { re: /\bif you(?: do not)?\b/d, why: { en: 'what you do is a step, not a state of things', zh: '你做的事是一步，不是一种状态' }, say: { en: '“After you refund an order, …”', zh: '“After you refund an order, …”' } },
  { re: /^after (?!you\b)[\w-]+/d, why: { en: '“after” follows your own steps; what others do is a condition', zh: 'after 只跟着你自己做的事；别人做的事是条件' }, say: { en: '“If an employee approves an order, then …”', zh: '“If an employee approves an order, then …”' } },
  { re: /\bbefore (?:you|an?|the|every|any)\b/d, why: { en: 'must the step wait for the other thing, or does it only come first?', zh: '是要等那件事成了才做，还是只说先后？' }, say: { en: '“Do not refund an order unless an employee approves the order.”', zh: '“Do not refund an order unless an employee approves the order.”' } },
  { re: /\bthen\b.*(?<at>\band if)\b/d, why: { en: 'one sentence has one condition', zh: '一句话一个条件' }, say: { en: 'a second sentence: “If …, then …”', zh: '另起一句：“If …, then …”' } },
  { re: /\b(?:and|or) (?<at>if|unless)\b/d, why: { en: 'the condition is opened once', zh: '条件只开一次头' }, say: { en: '“if … and …”, “unless … or …”', zh: '“if … and …”“unless … or …”' } },
  { re: /\bunless\b.*(?<at>, unless|\bunless)\b/d, why: { en: 'is one of the two enough, or does it take both?', zh: '有一样就算例外，还是两样都要？' }, say: { en: '“unless … or …”, or “unless … and …”', zh: '“unless … or …”，或者 “unless … and …”' } },
  { re: /\band then\b/d, why: { en: 'one step after another', zh: '一步接一步' }, say: { en: 'a second sentence: “After you refund O1, thank Ann.”', zh: '另起一句：“After you refund O1, thank Ann.”' } },
  { re: /\b(?:has|have) the [\w-]+/d, why: { en: 'there is one way to say this here', zh: '这个意思只留一种说法' }, say: { en: '“the order\'s status is paid”, “whose status is paid”', zh: '“the order\'s status is paid”“whose status is paid”' } },
  { re: /\b(?:more|fewer|less) (?!than\b)[\w-]+ than\b/d, why: { en: 'two numbers are compared here, not two things', zh: '比的是两个数，不是两样东西' }, say: { en: '“the number of orders that Ann places is more than the number of orders that Bob places”', zh: '“the number of orders that Ann places is more than the number of orders that Bob places”' } },
  { re: /\b(?:twice|\d+ times)\b/d, why: { en: 'the same one again, or another one each time?', zh: '是同一个再来一次，还是每次一个新的？' }, say: { en: '“at least 2 orders”', zh: '“at least 2 orders”' } },
  { re: /\b(?:an?|every|no|any) [\w-]+ of (?:more|less|at|over|under|\d+)\b/d, why: { en: 'of what is that the amount?', zh: '这个数说的是它的什么？' }, say: { en: '“an order whose total is more than 10 SGD”', zh: '“an order whose total is more than 10 SGD”' } },
  { re: /\bare (?:more than|at least|at most|fewer than|less than) \d+(?= (?:,|then\b)| $)/d, why: { en: 'it is their number that is large or small', zh: '多少说的是它们的数量' }, say: { en: '“the number of orders that Ann places is more than 2”', zh: '“the number of orders that Ann places is more than 2”' } },
  { re: /\bby [^,]*?\b(?<at>and|or) (?:every|the|an?|any|no|at least \d+|at most \d+) [^,]*/d, why: { en: 'the two things cannot share one verb', zh: '两样东西不能共用一个动词' }, say: { en: 'two sentences, one for each', zh: '分成两句，各说各的' } },
  { re: /(?<!\b(?:is|are|be|not)\b[^,]*)\b(?<at>and|or) (?:every|the|an?|any|no|at least \d+|at most \d+) [^,]*$/d, why: { en: 'the two things cannot share one verb', zh: '两样东西不能共用一个动词' }, say: { en: 'two sentences, one for each', zh: '分成两句，各说各的' } },
  { re: /^(?!(?:if|for|after|unless)\b).*(?<at>, then|\bthen)\b/d, why: { en: 'one step after another', zh: '一步接一步' }, say: { en: '“Refund O1.” and then “After you refund O1, thank Ann.”', zh: '先写 “Refund O1.”，再写 “After you refund O1, thank Ann.”' } },
  { re: /[\w-]+ (?<at>and|or) [\w-]+ 's\b/d, why: { en: 'does the “’s” go with both names, or only with the last?', zh: '后面的 ’s 跟着两个名字，还是只跟着后一个？' }, say: { en: 'each in full: “Eve\'s boss … and Dan\'s boss …”', zh: '各说一遍：“Eve\'s boss … and Dan\'s boss …”' } },
  { re: /\bthe [\w-]+ of [\w-]+ (?<at>and|or) the [\w-]+ of\b|'s [\w-]+ (?<and>and|or) [\w-]+ 's\b|\b([\w-]+) [a-z] (?:and|or) \3 [a-z]\b/d, why: { en: 'one by one, or added up?', zh: '一个一个说，还是加在一起？' }, say: { en: 'each in full: “O1\'s total is … and O1\'s fee is …”; added up, “O1\'s total + O1\'s fee”', zh: '各说一遍：“O1\'s total is … and O1\'s fee is …”；要加起来，就写 “O1\'s total + O1\'s fee”' } },
  { re: /\b(?:at least|at most|more than|fewer than|less than|exactly) \d+ of\b(?! these holds?\b)/d, why: { en: 'a number counts things of one kind', zh: '数个数，要写明数的是哪一种东西' }, say: { en: '“at least 2 orders that …”', zh: '“at least 2 orders that …”' } },
  { re: /(?:\d+ %|\bhalf) of (?:(?:the|all|every|these) )?(?!its\b|their\b|his\b|her\b|this\b|that\b|it\b)[\w-]+/d, why: { en: 'a share is a share of a number, not of things', zh: '几成说的是一个数的几成，不是一堆东西的几成' }, say: { en: '“the number of orders that … is at least 50% of the number of orders that …”', zh: '“the number of orders that … is at least 50% of the number of orders that …”' } },
  { re: /\b\d+ (?:[\w-]+ )?(?:more|less|fewer|higher|lower) than\b|\bexceeds?\b[^,]*(?<at>\bby) (?:at least )?\d+/d, why: { en: 'exactly that much more, or at least that much?', zh: '正好多这么多，还是至少多这么多？' }, say: { en: '“is O2\'s total + 10 SGD”, or “is at least O2\'s total + 10 SGD”', zh: '“is O2\'s total + 10 SGD”，或者 “is at least O2\'s total + 10 SGD”' } },
  { re: /\b\d+ (?:to|-) \d+\b/d, why: { en: 'are the two ends included?', zh: '两头算不算？' }, say: { en: '“at least 10 SGD and at most 20 SGD”', zh: '“at least 10 SGD and at most 20 SGD”' } },
  { re: /\b\d+ (?:[\w-]+ )?or (?:more|less|fewer|above|below|over|under|later|earlier)\b(?! than)/d, why: { en: 'the limit is said before the number here', zh: '界限写在数的前面' }, say: { en: '“at least 100 SGD”, “at most 100 SGD”', zh: '“at least 100 SGD”“at most 100 SGD”' } },
  { re: /\b(?:than|to|exceeds|equals|is) (?<at>that of)\b/d, why: { en: 'what “that” stands for is left to the reader', zh: 'that 代替的是什么，由读的人去猜' }, say: { en: 'the word again: “more than the total of O2”', zh: '把那个词再说一遍：“more than the total of O2”' } },
  { re: /\b(?:does|do|is|are) not(?= (?:,|then\b|and\b|or\b|unless\b)| $)/d, why: { en: 'not what?', zh: '不怎么样？' }, say: { en: 'it in full: “Bob does not place O1”', zh: '说完整：“Bob does not place O1”' } },
  { re: /\bthe (?:largest|smallest|highest|lowest|biggest|greatest|oldest|newest|latest|earliest)\b/d, why: { en: 'the largest of which, and what if two are equal?', zh: '在哪些里面比？有两个一样大，又算哪个？' }, say: { en: '“every order whose total is the largest total of the orders that …”', zh: '“every order whose total is the largest total of the orders that …”' } },
  { re: /: (?<at>\(? ?1|a)\b/d, why: { en: 'where each item starts must be plain to see', zh: '每一项从哪里开始，要一眼看得出' }, say: { en: 'each item on its own line, after “- ”', zh: '每项另起一行，前面写 “- ”' } },
];

const ZH_IDIOMS: Idiom[] = [
  { re: /(?<at>如果|除非).*\?$/d, why: { en: 'a question asks how things are; what follows from a condition is for a rule to say', zh: '问句问的是事情怎么样；有条件的话要写成规则' }, say: { en: 'the question on its own', zh: '只留问的那一半' } },
  { re: /[^,]*的话/d, why: { en: 'where the condition ends is not said', zh: '条件到哪里为止，没有说清' }, say: { en: '“如果……，则……”', zh: '“如果……，则……”' } },
  { re: /^每[^,]*(?<at>,(?:如果|若|除非))/d, why: { en: 'what comes before the comma is not a sentence yet', zh: '逗号前面还不是一句话' }, say: { en: '“对于每个订单，如果……，则……”', zh: '“对于每个订单，如果……，则……”' } },
  { re: /^(?!如果|若|假如|当|除非|对于|对|在).*(?<at>,?(?:如果|若))/d, why: { en: 'the condition comes first, so that one can see what it covers', zh: '条件写在前面，才看得出它管到哪里' }, say: { en: '“如果……，则……”', zh: '“如果……，则……”' } },
  { re: /^(?:(?!除非).)*(?<at>否则|不然|反之)/d, why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: 'the other case as a sentence of its own: “如果 O1 没有延误，则……。”', zh: '把另一种情形单写一句：“如果 O1 没有延误，则……。”' } },
  { re: /(?:如果|若|假如|当)你(?:没有|不)?/d, why: { en: 'what you do is a step, not a state of things', zh: '你做的事是一步，不是一种状态' }, say: { en: '“在你为某订单退款之后，……”', zh: '“在你为某订单退款之后，……”' } },
  { re: /^(?!如果|若|假如|当)在?(?!你|在)[^,]{2,40}?(?:之后|以后)(?=,)/d, why: { en: '“之后” follows your own steps; what others do is a condition', zh: '“之后”只跟着你自己做的事；别人做的事是条件' }, say: { en: '“如果某员工批准某订单，则……”', zh: '“如果某员工批准某订单，则……”' } },
  { re: /^(?!如果|若|假如|当)在?[^,]{2,40}?(?<!\d[^,]{0,3})(?:之前|以前|前)(?=,)/d, why: { en: 'must the step wait for the other thing, or does it only come first?', zh: '是要等那件事成了才做，还是只说先后？' }, say: { en: '“不要为某订单退款，除非某员工批准该订单。”', zh: '“不要为某订单退款，除非某员工批准该订单。”' } },
  { re: /(?<at>没有(?:至少|超过)\d+个)[^,]{0,12}/d, why: { en: 'two turns in one', zh: '绕了两层' }, say: { en: '“不到 2 个……”, “至多 2 个……”', zh: '“不到 2 个……”“至多 2 个……”' } },
  { re: /(?<!^(?:必须|不得)|[,则](?:必须|不得)|^|[,没则果若当非且或否所只具拥带含])(?<at>有)(?:(?:至少|至多|最多|超过|不到|恰好|正好)?\d+个|一个)?[^,的]{1,8}/d, why: { en: 'does the customer place them, receive them, or own them?', zh: '是下的单、收的货，还是拥有它们？' }, say: { en: 'the verb: “提交至少 3 个订单”', zh: '写出动词：“提交至少 3 个订单”' } },
  { re: /除非.*(?<at>,?除非)/d, why: { en: 'is one of the two enough, or does it take both?', zh: '有一样就算例外，还是两样都要？' }, say: { en: '“除非甲或乙”, “除非甲且乙”', zh: '“除非……或……”，或者“除非……且……”' } },
  { re: /否则(?<at>如果|若)/d, why: { en: 'the condition comes first', zh: '条件要写在前面' }, say: { en: '“如果 O2 延误，则为 O1 退款，除非 O1 是损坏的。”', zh: '“如果 O2 延误，则为 O1 退款，除非 O1 是损坏的。”' } },
  { re: /^(?:如果|若|假如|当).*(?<at>,(?:且|并且)?(?:如果|若))/d, why: { en: 'one sentence has one condition', zh: '一句话一个条件' }, say: { en: 'a second sentence', zh: '另起一句：“如果……，则……”' } },
  { re: /则(?<at>在?你[^,]*(?:之后|以后|后))/d, why: { en: 'the step comes first', zh: '做完哪一步，要先说' }, say: { en: '“在你为某订单退款之后，如果该订单延误，则……”', zh: '“在你为某订单退款之后，如果该订单延误，则……”' } },
  { re: /(?:^|如果|若|,|且|或|-)(?<at>不是|并非)(?!每个)/d, why: { en: 'how far does “不是” reach?', zh: '“不是”管到哪里？' }, say: { en: 'a list: “如果以下各项都不成立：……”', zh: '列出来：“如果以下各项都不成立：……”' } },
  { re: /(?<at>(?:不超过|超过|不低于|不少于|至少|至多|最多|不到|少于|多于)\d+个)(?=[,且或]|$)/d, why: { en: 'it is their number that is large or small', zh: '多少说的是它们的数量' }, say: { en: '“小安提交的订单的数量超过 2”', zh: '“小安提交的订单的数量超过 2”' } },
  { re: /的[^,的]{1,8}(?<at>或者|或)(?!是)[^,]{1,16}/d, why: { en: 'does what comes before “的” describe both, or only the first?', zh: '前面的“……的”只说头一样，还是两样都说？' }, say: { en: 'two sentences, one for each', zh: '分成两句，各说各的' } },
  { re: /(?:每个|任何)[^,]{1,16}?(?<at>(?<!之)和|与|以及|及|或者|或|、)[^,]{1,16}/d, why: { en: 'those who are either, or only those who are both?', zh: '有一样就算，还是两样都是才算？' }, say: { en: 'two sentences, or “每个是会员或学生的顾客”', zh: '分成两句；或者写成“每个是会员或学生的顾客”' } },
  { re: /的[^,的]{1,8}(?<at>(?<!之)和|与|以及|及|或者|或|、)[^,]{1,16}/d, why: { en: 'both of them, or either one?', zh: '两样都要，还是有一样就行？' }, say: { en: 'two sentences, one for each', zh: '分成两句，各说各的' } },
  { re: /最(?:大|小|高|低|多|少|早|晚|新|旧|长|短)/d, why: { en: 'the largest of which, and what if two are equal?', zh: '在哪些里面比？有两个一样大，又算哪个？' }, say: { en: '“总额等于小安提交的订单的最大总额的订单”', zh: '“总额等于小安提交的订单的最大总额的订单”' } },
  { re: /:(?<at>\(?(?:1|一|①))/d, why: { en: 'where each item starts must be plain to see', zh: '每一项从哪里开始，要一眼看得出' }, say: { en: 'each item on its own line, after “- ”', zh: '每项另起一行，前面写“- ”' } },
];

export const IDIOMS: Record<Lang, Idiom[]> = { en: EN_IDIOMS, zh: ZH_IDIOMS };

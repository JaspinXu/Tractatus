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
  { words: ['but', 'however', 'although', 'though', 'otherwise', 'instead'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: '“…, unless …” at the end', zh: '在句尾写 “…, unless …”' } },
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
  { words: ['但是', '但', '然而', '不过', '否则', '反之'], why: { en: 'which part of the sentence does it take back?', zh: '它收回的是句子的哪一部分？' }, say: { en: '“……，除非……” at the end', zh: '在句尾写“……，除非……”' } },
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

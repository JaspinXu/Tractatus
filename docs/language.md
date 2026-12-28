# 语言 · The language

编号对应《逻辑哲学论》的七个命题。每条先中文、后英文，说的是同一件事。
The numbers follow the seven propositions of the *Tractatus*. Chinese first, English second, one meaning.

本页的每个例子都由 `test/docs.test.ts` 逐句核对：平常的必须读得懂，标着 ✗ 的必须句句被拒绝。
Every example on this page is checked by `test/docs.test.ts`: the plain ones must be understood, and every sentence marked ✗ must be refused.

---

## 1 文字说出的，就是世界 · What the text says is the world

**1.1** 一篇文字由句子组成，每句以句号或问号结束。`#` 是标题，`>` 是给人看的注，空行不能出现在句子中间。
A text is made of sentences, each ending in a full stop or a question mark. `#` starts a heading and `>` a note for people; a sentence cannot run across an empty line.

**1.11** 句子按标题编号：第 2 节第 3 句是 2.3。证明和报错都用这个号码。
Sentences are numbered by heading: the third sentence of section 2 is 2.3. Proofs and messages cite these numbers.

**1.12** 说出的和推得出的，是事实；此外都不是。没有“不知道”，只有“没说过”。回答“不是”时，会说明是有话明说了不是，还是没有哪句话能推出它。只有一样例外：人人都有、却没有给出的数，靠它才定得下来的事，看不出来（5.21）。
What is said, and what follows from it, is the case; nothing else is. There is no “unknown”, only “not said”. A “no” tells you whether a sentence rules it out or nothing makes it so. The one exception is a number that everyone has and nobody gave: what turns on it cannot be told (5.21).

**1.2** 每句话只能用它前面定义过的词，所以后面再加定义，前面句子的意思也不会变。
A sentence uses only words defined before it, so a later definition never changes the meaning of an earlier sentence.

## 2 词先定义，再使用 · Words are defined before they are used

**2.01** 事物的种类。一样东西是哪一种，永远不变。
Kinds of thing. What kind a thing is never changes.

```tractatus
A customer is a kind of thing. = 顾客是一种事物。
A gold customer is a kind of customer. = 黄金顾客是一种顾客。
An order is a kind of thing. = 订单是一种事物。
A person (plural people) is a kind of thing. = 人员是一种事物。
```

**2.02** 名字。大小写要一致；不同的名字指不同的东西（5.53）。
Names. Case matters; different names name different things (5.53).

```tractatus
Ann and Bob are customers. = 小安、小博是顾客。
O1, O2 and O3 are orders.
```

什么字都可以当名字，所以看着不像名字的先问一句：“会员都是黄金顾客”“Most customers are gold customers”多半是在说一类人，不是给“会员都”起名字。真是名字，括起来就行。
Any words can be a name, so whatever does not look like one is asked about first: “Most customers are gold customers” is more likely about customers than about something called *Most customers*. If it is a name, put it in quotes.

后面带着种类的也问：“海外订单是订单”，多半是说海外订单是一种订单，那就写“是一种”；真有一张订单叫这个名字，就括起来。
So is a Chinese name that ends in the kind itself (海外订单是订单): a kind of order, or one order by that name?

```tractatus
「老顾客」是顾客。
"Bank of China" is a customer.
```

**2.03** 把可能的取值列全。
A kind can be given by listing all of it.

```tractatus
A status is one of: draft, paid, shipped. = 状态是以下之一：草稿、已付款、已发货。
```

一项自己带着“和”，就括起来：“研发和测试”。前后都有顿号的，不括也认得。
An item that has an *and* of its own goes in quotes: “research and development”. Between two commas it is understood without them.

**2.1** `can be` / `可以是`：可有可无的性质。写成名词的性质（会员）还能当名词用。
`can be`: something a thing may or may not be. One that is a noun (*member*) can also be used as one.

```tractatus
A customer can be a member. = 顾客可以是会员。
An order can be damaged. = 订单可以是损坏的。
An order can be refundable. = 订单可以是可退款的。
```

**2.2** `can` / `可以`：动词。带冠词的已知名词是它的空位，谁做、对谁做、怎么做，各有其位；其余的字是动词本身。
`can`: a verb. Known nouns with an article are its places, who, to whom, how; the remaining words are the verb itself.

```tractatus
A customer can place an order. = 顾客可以提交订单。
A customer can refer a customer. = 顾客可以推荐顾客。
A customer can send an order to a customer. = 顾客可以把订单寄给某顾客。
```

定义只说这个词连接哪些东西。限制、次数、哪一种，写到规则里去：“顾客可以取消每个订单”“An order can be refunded only once”不收，不然限制就进了新词里，再也找不到。
A definition only says which things the word connects. Limits, how often, and which ones belong in a rule: “An order can be refunded only once” is refused, or the limit would vanish into the new word.

定义过的词，不要换个样子再定义一遍。“订单可以是不可退款的”只是把“可退款”反过来说，“顾客可以免费提交订单”里面套着“提交”。当成两个词，它们就互不相干：又是又不是也看不出来，不许提交也管不到免费提交。所以先问一句；真要另立一个词，就括起来，再写一条规则说清两个词的关系。
A word that is already defined should not come back in disguise. *Non-refundable* is only *refundable* turned round, and “place an order for free” has “place” inside it. As two words they would have nothing to do with each other: a thing could be both, and a rule about placing would say nothing about placing for free. So these are asked about. If you do want a word of its own, put it in quotes, and say in a rule how the two are related.

```tractatus
A customer can "place by post" an order.
If a customer places by post an order, then the customer places the order.
```

“黄金会员”和“会员”、“把文件发给顾客”和“发文件”也一样，字里套着字，在这里却是两个词。这样的不拦，可是没有规则把它们连起来的时候，检查时会提醒，连规则怎么写都写好。
*Gold member* and *member* are two words as well. That is accepted, but as long as no rule links them the check points it out, and writes the rule for you.

中文里没有冠词：两个字以上的已知名词就是空位；一个字的名词，写成“某人”或者前面有“把”“给”这类字，才算空位；用「」括起来的一定是动词的一部分。
Chinese has no articles: a known noun of two or more characters is a place, a one-character noun needs 某 (or 把, 给 and the like) in front, and anything in 「」 belongs to the verb.

**2.3** `has` / `有`：属性。`has` 是人人都有，没给就会提醒；`can have` 是可能没有。属性至多一个值：“包裹有两个收件人”说的是关系，要定义成动词。
`has`: an attribute. `has` means everyone has one, and a missing value is reported; `can have` means there may be none. An attribute has at most one value: “a parcel has two receivers” is a relation, and takes a verb.

```tractatus
SGD is a unit. = 新元是一种单位。
An order has a total in SGD. = 订单有总额，以新元计。
An order has an age in days. = 订单有账龄，以天计。
An order has a fee in SGD. = 订单有费用，以新元计。
A customer has a discount in percent. = 顾客有折扣，以百分比计。
An order has a status. = 订单有状态。
An order has a buyer, which is a customer. = 订单有买家，是顾客。
An order has a due date, which is a date. = 订单有到期日，是日期。
An order can have a coupon, which is a text. = 订单可以有优惠码，是文本。
```

**2.31** 单位是意思的一部分：30 和 30 天不是一回事。秒、分钟、小时、天、周是内置的；月和年没有固定的长度，所以没有。
A unit is part of the meaning: 30 is not 30 days. Seconds, minutes, hours, days and weeks are built in; months and years have no fixed length, so they are not.

```tractatus
1 cent is 0.01 SGD. = 1 分是 0.01 新元。
```

`before`、`after`、`later than` / 早于、晚于，说的是日子。几天、多少钱，用“超过”“低于”。
`before`, `after` and `later than` are for dates. For days or money, write `more than` or `less than`. `Older` is for lengths of time only: an older date is an earlier one.

**2.4** 给一个值起名字。
A value can be given a name.

```tractatus
The refund window is 30 days. = 退款期是 30 天。
Today is 2026-12-27. = 今天是 2026-12-27。
```

**2.5** “你”是照着文字去做的一方。三种要靠外面的事，都要写明：动作、查询、判断。
“You” is whoever carries out the text. Three things come from outside, and each is declared: actions, look-ups, judgements.

```tractatus
You can refund an order. = 你可以为订单退款。
You can thank a customer. = 你可以感谢顾客。
You can look up the age of an order. = 你可以查询订单的账龄。
You can judge whether an order is damaged. = 你可以判断订单是否损坏。
```

**2.6** 一个记号只有一个意思（3.325）。同一个词不能定义两次；只有说的是互不相干的两种事物时（订单的总额、发票的总额）才可以同名，因为放在句子里不会弄混。
One sign, one meaning (3.325). A word cannot be defined twice; only when it is said of unrelated kinds (the total of an order, the total of an invoice) may it be shared, because no sentence can confuse the two.

**2.7** `=` 引出同一句话的另一种语言。对定义，它就是翻译的规则（3.343）；对其他句子，两边的意思必须相同，不同就报错。
`=` gives the same sentence in the other language. For a definition it is the rule of translation (3.343); for any other sentence the two sides must mean the same, or it is an error.

```tractatus
If an order's buyer is a member, then the order's fee is 0 SGD. = 如果某订单的买家是会员，则该订单的费用是 0 新元。
```

## 3 一句话有且只有一种分析 · A sentence has one and only one analysis

**3.1** 在条件里用 `a` / `某` 引出一样东西，之后用 `the` / `该` 指回它。同一种有两个，就用字母：`customer A` / `顾客甲`。说过“某订单的买家”，后面也可以说“该买家”。没有代词。
In a condition, `a` introduces a thing and `the` points back to it. Two of the same kind take letters: `customer A`. Once “an order's buyer” has been mentioned, `the buyer` will do. There are no pronouns.

“某”只在条件里引出东西。在条件外面说“某顾客”，听起来是心里有数的那一位，所以不收：说随便哪位，用“任何”；说要有这么一位，用“必须有至少 1 个”。
In Chinese, 某 introduces a thing only in a condition. Elsewhere it sounds like one the speaker has in mind, so it is not accepted there.

```tractatus
If a customer places an order and the order's status is paid, then the customer is a member.
如果顾客甲推荐顾客乙，且乙是会员，则甲是会员。
If an order's buyer is a member and the buyer refers Ann, then thank the buyer. = 如果某订单的买家是会员，且该买家推荐小安，则感谢该买家。
```

字母是留着指回来用的，代表随便哪一个。只说了一次的（“小安必须提交订单甲”），想说的多半是叫这个名字的那一个，不收：先给它起名字。反过来，“甲”已经是一位顾客的名字，就不能再当字母。
A letter stands for any one of them, so that the sentence can point back to it. One that comes up only once (“Ann must place order A”) was probably meant as a name, and is refused: give the thing its name first. A letter that is already somebody's name is refused as well.

**3.11** 同一句话里引出的几样东西是不同的东西；同一个关系里，不同的记号也指不同的东西（5.53）。所以“顾客甲推荐顾客乙”不会是自己推荐自己，“小安没有推荐的顾客”也不把小安算进去。
Things introduced in one sentence are different things, and within one relation different signs stand for different things (5.53). “Customer A refers customer B” is never someone referring themselves, and “a customer that Ann does not refer” is never Ann.

说的是自己，就两处写同一个记号；“每个顾客推荐该顾客”里，“该顾客”是前面说过的另一位。说一样东西就是它自己，等于没说（5.5303），所以也没有这种读法。
To say “themselves”, use the same words twice. In “every customer refers the customer”, *the customer* is somebody else, mentioned before. To say that a thing is itself is to say nothing (5.5303), so no sentence is read that way.

```tractatus
For every customer, the customer must not refer the customer. = 对于每个顾客，该顾客不得推荐该顾客。
Every customer that a customer refers refers the customer. = 每个顾客推荐的每个顾客都推荐该顾客。
```

隔了一句又说“某订单”，听不出是另外一张，还是可能就是刚才那张，所以不收。两张不同的写“订单甲……订单乙”，同一张写“该订单”，是不是同一张都行就写“至少 1 个订单”。
When “an order” comes up a second time further on, it could be another one or possibly the same, so it is not accepted. Write “order A … order B”, “the order”, or “at least 1 order”.

✗ 不收 · Refused

```tractatus refused
If an order is damaged and an order is refundable, then Ann is a member.
```

**3.2** 说多少：`every`、`no`、`at least 3`、`at most`、`exactly`、`more than`、`fewer than`。先说的管得宽。`all orders` / 所有订单和 `every order` / 每个订单是一回事；说到总额、一共几个，“所有”也可能是合在一起算，就会问。
How many: `every`, `no`, `at least 3`, `at most`, `exactly`, `more than`, `fewer than`. What is said first reaches further. `all orders` is the same as `every order`; where it could also mean all of them together (their total, how many between them), you are asked.

数的是有几样东西，不是做了几遍：“推荐超过 2 次”不收。要数次数，先把每一次当成一样东西（“付款是一种事物”）。
Only things are counted, not how often something was done. To count occasions, make each one a thing (“a payment is a kind of thing”).

```tractatus
Every order that is damaged is refundable. = 每个损坏的订单都是可退款的。
No customer who places at least 3 orders refers Bob. = 任何提交至少 3 个订单的顾客都没有推荐小博。
All orders that Ann places are refundable. = 小安提交的所有订单都是可退款的。
```

**3.201** “每个都”对一个也没有的也成立：某顾客一个订单也没提交，“该顾客提交的订单都是损坏的”就是对的。写在条件里容易漏掉这种情形，检查时会提醒一句；不想算上，就加上“提交至少 1 个订单”。
“Every” also holds when there is none: if a customer places no order, then every order that the customer places is damaged. In a condition this is easy to overlook, so the check points it out; to leave the case out, add “places at least 1 order”.

```tractatus
If a customer places at least 1 order and every order that the customer places is damaged, then the customer is a member.
```

**3.21** `any` / `任何`：在否定里是一个都没有，在条件和问题里是至少有一个，在一句话的开头（中文带“都”）是每一个。别处有两说，不收。
`any`: after a “not” or “no” it means none, in a condition or a question at least one, at the head of a statement every one. Elsewhere it has two readings and is not accepted.

```tractatus
If a customer does not place any order, then the customer refers Bob. = 如果某顾客没有提交任何订单，则该顾客推荐小博。
Any order that is damaged is refundable. = 任何损坏的订单都是可退款的。
Does Ann place any order that is damaged? = 小安提交任何损坏的订单吗？
```

**3.22** 中文的定语可以说在“每个”前面；有了“都”，“每个”可以不说。说数目的副词可以放在动词前面。
In Chinese a modifier may come before 每个, 都 alone is enough to mean every one, and words like 至少 may stand before the verb.

```tractatus
小安提交的每个订单都是可退款的。
小安提交的订单都是可退款的。 = Every order that Ann places is refundable.
每个会员都必须至少提交 1 个订单。 = Every member must place at least 1 order.
如果有至少 2 个订单是损坏的，则小博是会员。 = If at least 2 orders are damaged, then Bob is a member.
小安提交的订单不得超过 5 个。 = The number of orders that Ann places must be at most 5.
对于每个订单，如果是损坏的，则为该订单退款。 = For every order, if the order is damaged, then refund the order.
```

一句话里数了两样，后一样也要说全是哪些：“小安提交的订单不得超过 5 个且商店不得超过 2 个”，数的是和小安有关的商店，还是所有的？不收。
When one sentence counts two things, the second must say in full which ones it counts.

**3.23** “有”没说两者是什么关系，所以“每个顾客都有 3 个订单”不收：写出动词。世上有没有这样东西，英文写 `there is`；中文写“有、没有”，前面已经说到了谁，就写“存在、不存在”，因为中文的主语可以省，“且没有任何订单”听着也像是那一位没有。
“Has” does not say how the two are related, so “every customer has 3 orders” is not accepted: write the verb. For whether there are any at all, English writes `there is`. Chinese writes 有 or 没有, and once somebody has been mentioned 存在 or 不存在, because a Chinese clause can leave its subject out and 没有任何订单 would also sound like that person having none.

“有”说的是有那么一个，“都”说的是好几个全都。两个字碰在一句话里（“有顾客提交的订单都延误”），是有那么一位，他的那些都延误，还是凡是有人提交的都延误？不收。“没有顾客提交的订单都延误”也一样：是没人提交的那些，还是没有哪位顾客，他的都延误？
有 says there is one, 都 says all of several. Where both turn up (有顾客提交的订单都延误) it could be one customer whose orders are all late, or every order that anybody has placed, so it is refused; and so is 没有顾客提交的订单都延误.

```tractatus
If there are at least 2 orders that are damaged, then Ann is a member. = 如果有至少 2 个损坏的订单，则小安是会员。
If a customer is a member and there is no order that is damaged, then the customer refers Ann. = 如果某顾客是会员，且不存在任何损坏的订单，则该顾客推荐小安。
```

中文的几个谓语可以共用一个主语。“小安推荐某顾客且是会员”里，是会员的可能是小安，也可能是那位顾客：前面说到过另一位，后半句放在他身上也说得通，就得把主语写出来。对不上词的不算（“提交某订单且是损坏的”，损坏的只能是订单）；前面说到的就是个名字，后半句说的还是原来那位。
In Chinese several predicates may share one subject. In 小安推荐某顾客且是会员 the member could be Ann or the customer she refers: once somebody else has come up and the second half would fit them too, its subject must be written. What the words rule out does not count (in 提交某订单且是损坏的 only the order can be damaged), and after a plain name the second half is still about the first one.

```tractatus
如果小安推荐某顾客，且该顾客是会员，则 O1 是可退款的。 = If Ann refers a customer and the customer is a member, then O1 is refundable.
如果小安提交某订单且是损坏的，则为该订单退款。 = If Ann places an order and the order is damaged, then refund the order.
```

✗ 不收 · Refused

```tractatus refused
如果某顾客是会员，且没有任何损坏的订单，则该顾客推荐小安。
Every customer must have at least 3 orders.
```

**3.25** 有两种读法的句子不收，两种读法都列出来，由作者挑。下面这些都是人人都写、又人人各有理解的句子。
A sentence with two readings is not accepted; both are listed and the author picks. These are sentences everyone writes and everyone reads their own way.

✗ 不收 · Refused

```tractatus refused
Every order is not refundable.
Every customer places an order.
Ann does not place an order.
An order is refundable.
If a customer is a member or places at least 3 orders and refers Bob, then the customer refers Ann.
If an order is not damaged or refundable, then the order's fee is 0 SGD.
If an order's total is more than the total of any order that Ann places, then the order is refundable.
Not every order must have a coupon.
Every customer must place 1 order.
Ann and Bob must place at least 2 orders.
The number of orders that every customer places must be at most 5.
If the total of O1 and O2 is more than 100 SGD, then refund O1.
每个顾客都提交某订单。
如果某顾客没有推荐小安和小博，则该顾客是会员。
没有提交 O1 的顾客不得推荐小安。
每个顾客提交的订单都是可退款的。
如果某顾客提交的订单的总额超过 100 新元，则该顾客是会员。
如果某订单的总额超过 O1 的总额 50%，则该订单是可退款的。
If a customer places every order, then O1 is refundable.
At least 2 customers must place O1 and O2.
Every member must send at least 1 order to every customer.
No order may be damaged and refundable.
Every order that Ann places and Bob places is refundable.
每个总额不低于 O1 的总额的订单都是可退款的。
No customer may place orders with a total of more than 100 SGD.
No customer may place damaged and refundable orders.
每个总额超过 100 新元且损坏或可退款的订单都是可退款的。
```

依次是：正好 1 个还是至少 1 个；每人 2 个还是一共 2 个；每位顾客各数各的，还是只数人人都提交过的；两张订单各自的总额，还是加在一起；没提交的人不得推荐，还是“没有哪个提交了的人不得推荐”；一位顾客提交就算，还是要人人都提交过；每张订单的总额，还是这位顾客的合计；是它的 50%，还是比它多 50%；同一位顾客提交了全部，还是每张都有顾客提交；同样的两位，还是每张订单各有两位；寄给大家的是同一张，还是各有各的；两样都不许，还是不许两样都有；两人都有份的，还是有一人就算；O1 自己算不算在内；每张都超过 100，还是合起来超过 100；两样都是的，还是损坏的和可退款的都不许；“且”和“或”哪个先算。
In order: exactly 1 or at least 1; 2 orders each, or 2 between them; each customer's own count, or only the orders they all share; each order's total, or the two added up; whoever has not placed O1 must not refer Ann, or nobody who has placed it is barred from doing so; an order that one customer places, or one that every customer places; the total of each order, or of all of that customer's; 50% of it, or 50% above it; one customer who places them all, or someone or other for each order; the same two people for both, or two for each; one order that goes to everybody, or one for each of them; neither of the two, or not both at once; orders they share, or his and hers; whether O1 itself counts; each order over 100, or all of them together; orders that are both, or the one kind as well as the other; which goes first, “and” or “or”.

**3.3** 条件用 `and` / `且` 或 `or` / `或` 连接；`or` 包括两样都有。两种混用时，用括号或逐条列出。英文里每个 `that`、`who`、`whose` 自成一段，段里的 `or` 不会管到段外，可以直接写。
Conditions are joined by `and` or `or` (which includes both). To mix them, use brackets or a list. In a relative clause, each `that`, `who` or `whose` makes a group of its own, so an `or` inside it stays inside.

`or` 后面光跟着一个名字（“if O1 is late or O2”），是说 O1 就是 O2，还是说 O2 也延误？不收。前一种写 `or is O2`，后一种写 `or O2 is late`。
A bare name after `or` is refused: in “if O1 is late or O2”, is O1 the same as O2, or is O2 late too? Write `or is O2`, or `or O2 is late`.

```tractatus
If an order's status is paid and (the order is damaged or the order's total is less than 5 SGD), then the order is refundable.
If an order is damaged or the order's total is less than 5 SGD, then the order is refundable.
Every order whose age is at most 30 days and whose status is shipped or paid is refundable.

对于每个顾客，如果以下任一项成立：
- 该顾客是会员
- 以下各项都成立：
  - 该顾客提交至少 3 个订单
  - 该顾客推荐小博
则该顾客推荐小安。
```

两样都要、两样都不要，有不会弄混的说法。几个名字并列时，动词不用重复。
For both and for neither there are forms nobody misreads. Names can be listed without repeating the verb.

```tractatus
If an order is neither damaged nor refundable, then the order's fee is 0 SGD. = 如果某订单既不是损坏的，也不是可退款的，则该订单的费用是 0 新元。
No order may be both damaged and refundable. = 任何订单都不得（是损坏的且是可退款的）。
If an order's status is draft or paid, then the order's fee is 1 SGD. = 如果某订单的状态是草稿或已付款，则该订单的费用是 1 新元。
Every customer who refers Ann or Bob is a member. = 每个推荐小安或小博的顾客都是会员。
Both Ann and Bob must place O1 and O2. = 小安和小博都必须提交 O1 和 O2。
If a customer refers a member or places O1 or a damaged order, then thank the customer. = 如果某顾客推荐某会员，或提交 O1，或提交某损坏的订单，则感谢该顾客。
```

`or` 连着两样东西，就是把动词各说一遍：`places O1 or a damaged order` 是“提交 O1，或提交某损坏的订单”。`and` 不行：两样是不是同一样东西，听不出来，各写一个动词。
`or` between two things repeats the verb. `and` does not do that: whether the two could be one and the same is left unsaid, so give each its own verb.

两份名单对着一个动词，“Ann and Bob must place O1 and O2”听不出是每人两样都要，还是两人合起来做完这两样，所以要写 `both` / “都”，或者一个一个地说。
With two lists around one verb, “Ann and Bob must place O1 and O2” does not say whether each does both or the two share them out. Write `both`, or say it one by one.

**3.31** 列表的一项到行尾为止；列表后面接着说的话另起一行。
A list item ends with its line; what follows the list starts on a new line.

**3.4** 定语从句跟在名词后面（`that`、`who`、`whose`），中文放在名词前面。一个词的性质可以直接放在名词前面。它修饰谁若有两说，整句就不收。
Relative clauses follow the noun (`that`, `who`, `whose`); in Chinese they stand before it. A property of one word can stand right before the noun. If it is unclear what one belongs to, the sentence is not accepted.

```tractatus
Every order whose total is more than 100 SGD and that Ann places is refundable.
每个总额超过 100 新元的订单都是可退款的。
Every damaged order Ann places is refundable. = 每个小安提交的损坏订单都是可退款的。
Every order whose total is at least 5 SGD and at most 10 SGD is refundable. = 每个总额不低于 5 新元且不超过 10 新元的订单都是可退款的。
```

“the boss of an employee who is a manager”“是主管的员工的上级”：当主管的是这位员工，还是他的上级？词的种类定得下来（“延误的订单的买家”，延误的只能是订单），就照收；定不下来，就不收。`who` 说的是人：“every customer who places an order who is late”里，`who` 紧跟着的是订单，说的却只能是顾客，挂错了地方，也不收。`with …` 跟在一个名字后面（“Ann refers Bob with a limit of 5 SGD”），是谁的额度也说不清。
In “the boss of an employee who is a manager”, who is the manager? Where the kinds of things settle it (“the buyer of an order that is late”: only an order can be late) the sentence is accepted; where they do not, it is refused. `Who` is for people: in “every customer who places an order who is late” it stands right after the order and can only mean the customer, so it hangs in the wrong place and is refused too. So is `with …` after a name: in “if Ann refers Bob with a limit of 5 SGD”, whose limit is it?

**3.41** 被动的说法，只要说出了是谁做的，和主动的是一回事；没说是谁，就不收。
A passive that names the doer says the same as the active. One that leaves the doer out is not accepted.

```tractatus
Every order placed by Ann is refundable. = 小安提交的每个订单都是可退款的。
O2 是小安提交的。 = Ann places O2.
```

**3.5** 比较：`at most` / `不超过`，`at least` / `不低于`，`less than` / `低于`，`more than` / `超过`，相等就用 `is` / `是`；`exceeds`、`greater than`、`no more than` 和 `>`、`≥`、`<`、`≤` 也认。日期用 `before`、`after`、`on or before`、`on or after` / `早于`、`晚于`、`不晚于`、`不早于`。两边单位要相同。数可以用字写：`twelve`、三十、5 万；念法不规矩的（一百五）不认。说回来一律写成词和数字。
Comparisons: `at most`, `at least`, `less than`, `more than`, and `is` for equality; `exceeds`, `greater than`, `no more than` and `>`, `≥`, `<`, `≤` will also do; for dates `before`, `after`, `on or before`, `on or after`. Both sides need the same unit. Numbers may be spelled out (`twelve`, `5 million`); they are always said back in digits.

```tractatus
If an order's age is at most the refund window, then the order is refundable.
如果某订单的到期日早于今天，则该订单的费用是 5 新元。
If an order's age ≥ thirty days, then the order is refundable. = 如果某订单的账龄 ≥ 三十天，则该订单是可退款的。
```

一样东西不会同时是两样（6.3751）：“状态是草稿和已付款”永远不成立，不收，哪一样都行就写“或”。所以“状态不是草稿或已付款”也只有一种意思：两样都不是。
One thing is never two things at once (6.3751). “The status is draft and paid” can never come true and is refused; write `or`. And so “the status is not draft or paid” has only one meaning: neither.

```tractatus
If an order's status is not draft or paid, then the order's fee is 2 SGD. = 如果某订单的状态不是草稿或已付款，则该订单的费用是 2 新元。
```

“超过每个订单的总额”说的是别的订单：自己超过不了自己。
“More than every order's total” is about the other orders: nothing exceeds itself.

```tractatus
If an order's total is more than every order's total, then the order's fee is 0 SGD. = 如果某订单的总额超过每个订单的总额，则该订单的费用是 0 新元。
```

**3.51** 算式用 `+ - × /`，也可以写成字（`plus`、`minus`、`3 times …`、`half of …` / 加、减、……的 3 倍、……的一半），比例写 `5% of …` / `……的 5%`。数是精确的分数，没有误差。几种运算写在一起必须加括号；只有一种算法的可以不加：先加后减，或者英文把几成写在最后、中文把几成写在最前。日期相减得天数；每天多少钱，乘上天数就是钱。
Sums use `+ - × /`, in signs or in words (`plus`, `minus`, `3 times …`, `half of …`), and `5% of …`. Numbers are exact fractions. Different operations in one sum need brackets, unless there is only one way to work it out: plus first and then minus, or a percentage that comes last in English and first in Chinese. The difference of two dates is a number of days; so much a day, times a number of days, is an amount.

```tractatus
If an order's status is shipped, then the order's fee is (5% of the order's total) + 2 SGD.
If an order's status is paid, then the order's fee is 2 SGD plus 1% of the order's total. = 如果某订单的状态是已付款，则该订单的费用是该订单的总额的 1% 加 2 新元。
如果某订单的状态是草稿，且该订单的到期日 - 今天低于 7 天，则该订单的费用是 1 新元。
If an order is damaged, then the order's fee is 0.5 SGD per day × the order's age. = 如果某订单是损坏的，则该订单的费用是每天 0.5 新元 × 该订单的账龄。
If an order's total is more than 3 times O1's total, then the order is refundable. = 如果某订单的总额超过 O1 的总额的 3 倍，则该订单是可退款的。
```

算式里不能随手引出一样东西，也不能放“每个”。先在前面说好是哪些。
A sum cannot hold “a …” or “every …”. Say first which ones are meant.

```tractatus
For every order that is damaged, the order's total + 5 SGD must be at most 100 SGD. = 对于每个损坏的订单，该订单的总额 + 5 新元必须不超过 100 新元。
```

**3.52** 合计：`the number of`、`the sum of the … of the`、`the largest`、`the smallest`。
Totals.

```tractatus
If a customer is a member and the sum of the totals of the orders that the customer places is more than 500 SGD, then the customer's discount is 10%.
如果某顾客提交的订单的数量超过 5，则该顾客的折扣是 3%。
```

一个也没有，合计是 0，最大和最小却没有。没有的数，“超过 50”“不超过 50”都不成立，“没有超过 50”成立；所以“除非该顾客提交的订单的最大总额超过 50 新元”，一个订单也没有的人用不上这个例外。拿它提的要求，对他谈不上，不算没做到。
With none at all the sum is 0, but there is no largest and no smallest. Of a number that is not there, neither “more than 50” nor “at most 50” holds, while “not more than 50” does; so someone without orders is not let off by “unless the largest total of the orders that the customer places is more than 50 SGD”. A requirement about it does not concern them and is not broken.

**3.6** 句子里放不下时，用数学里的通用说法。任何意思用它都说得出，所以两种语言能说的一样多。
When a sentence cannot hold what you mean, there is the general form used in mathematics. It can say anything, so whatever one language can say, the other can too.

```tractatus
If a customer is a member and there is an order A such that (the customer places A and A is damaged), then the customer refers Bob.
如果某顾客是会员，且对于每个订单甲，该顾客没有提交甲，则该顾客推荐小博。
If for every order A such that (Ann places A), A is refundable, then Ann refers Bob. = 如果对于每个使得（小安提交甲）的订单甲，甲是可退款的，则小安推荐小博。
```

## 4 句子说的是：它若为真，事情会是什么样 · A sentence says how things stand if it is true

**4.1** 事实。
Facts.

```tractatus
Ann places O1.
小博没有提交 O2。
O1's total is 120 SGD. O1's status is paid. O1's due date is 2027-01-15.
O2 没有优惠码。
```

**4.2** 规则：`If …, then …` / `如果……，则……`，或者 `every`、`no` 开头的一句话。可以加 `unless` / `除非`，放在末尾或者结论前面都行；有两个结论时不行，因为看不出它管几个。
Rules: `If …, then …`, or a sentence with `every` or `no`. `unless` may stand at the end or before the conclusion, but not with two conclusions: it would be unclear whether it covers both.

```tractatus
If an order's age is at most 30 days, then the order is refundable, unless the order's status is draft.
任何状态是草稿的订单都不是可退款的。
除非 O1 是损坏的，否则小博是会员。 = Unless O1 is damaged, Bob is a member.
```

“除非甲，且乙”里的乙，听着也可以是另一个结论，不收。跟着“除非”的，去掉逗号；另一个结论，另写一句。
In “unless A, and B” the B could also be a second conclusion, so it is not accepted. Leave out the comma, or write two sentences.

```tractatus
Bob is a member, unless O1 is damaged and O1's status is draft. = 小博是会员，除非 O1 是损坏的且 O1 的状态是草稿。
```

英文的 `if` 也可以放在句尾。同样，前面有两件事时不行（一个主语做两件事也是两件），后面也不能跟着“, and …”。前面的 `an order` 只有被它指回来时，才是说每一个。
`if` may also come last. Again, not after two things (two verbs with one subject count as two), and not followed by “, and …”. An `an order` in front of it means every order only if the condition points back to it.

```tractatus
Refund O1 if Ann is a member.
Refund an order if the order is damaged. = 如果某订单是损坏的，则为该订单退款。
Every member must place an order if the member refers Bob. = 每个推荐小博的会员都必须提交至少 1 个订单。
```

**4.3** 要求：`must` / `必须`，禁止：`must not`、`no … may` / `不得`。要求不会推出事实，只检查有没有做到。
Requirements: `must`; prohibitions: `must not`, `no … may`. A requirement never makes something so; it is checked.

```tractatus
Every order must have a coupon.
任何顾客都不得提交超过 5 个订单。
There must be at least 1 customer.
There must not be any order that is damaged. = 不得有任何损坏的订单。
Every member must place at least 1 order and must not refer Bob. = 每个会员都必须提交至少 1 个订单且不得推荐小博。
A customer must not refer Ann, unless the customer is a member. = 对于每个顾客，如果该顾客不是会员，则该顾客不得推荐小安。
If a customer refers Bob, then Ann must not refer a customer. = 如果某顾客推荐小博，则小安不得推荐任何顾客。
No customer may place damaged orders. = 任何顾客都不得提交损坏的订单。
Ann must not place O1 or O2, unless Ann is a member. = 小安不得提交 O1 或 O2，除非小安是会员。
```

禁止的事，说的是随便哪一个，前面提到过的那个也算：`must not refer a member` 就是一个会员都不得推荐。所以这里的名词前面不写“任何”也行，“或”连着的是样样都不许；“和”还可能是“不许两样都有”，不收。只有一种例外：连它也算，这句话就自己打自己（提交了一个订单的，不得提交订单；如果小安提交 O1，则任何顾客都不得提交 O1），这时说的是别的。看不出是别的哪些的不收：“如果小安提交某订单，则任何顾客都不得提交任何订单”，不许的是别的顾客，还是别的订单？“如果某顾客提交 O1，则任何会员都不得提交 O1”，提交的那位要是会员，算不算他？不要求的事不用写：`No customer must …`“没有顾客必须……”只是说没有这个要求，不收。
A prohibition is about any of them, the one mentioned before included: `must not refer a member` means no member at all. So the noun may stand bare here, and `or` rules out each of them; `and` could also mean “not both” and is not accepted. There is one exception: if counting it in would make the sentence defeat itself (whoever places an order must not place an order; if Ann places O1, then no customer may place O1), it is about the others. Where it is not clear which others, it is not accepted: “if Ann places an order, then no customer may place an order” could leave out the other customers or the other orders; and in “if a customer places O1, then no member may place O1”, does it count the one who did, if they are a member? What is not required needs no sentence: `No customer must …` only says that nothing requires it, and is not accepted.

**4.4** 吩咐：直接用动词开头。`After you …` / `在你……之后` 规定先后。
Commands start with the verb. `After you …` puts them in order.

```tractatus
If an order is refundable, then refund the order.
在你为某订单退款之后，感谢该订单的买家。
Do not refund any order that has a coupon.
Thank Ann and do not refund O1. = 感谢小安，且不要为 O1 退款。
```

`Do not A and B`“不要甲且乙”听不出“不要”管到哪里，不收；要做的先说，不要做的后说。
In `do not A and B` it is unclear how far the “not” reaches; say first what to do, then what not to do.

“之后”等的是做成了什么。“在你为至多 1 个订单退款之后”，什么也没做就已经成立了，等不出先后来，不收。
`After you …` waits for something to have been done. “After you refund at most 1 order” holds before you have done anything, so it is refused.

**4.5** 没说死的话不能断言：有那么一个、两样里有一样、不超过某数。作为条件和要求都可以。
What leaves something open cannot be asserted: that there is some order, that one of two things is so, that a value is below a bound. As a condition or a requirement it is fine.

✗ 不收 · Refused

```tractatus refused
There is an order that is damaged.
O1 is damaged or O1 is refundable.
O1's total is at most 5 SGD.
Refund an order that is damaged.
```

## 5 句子彼此对照 · Sentences are checked against each other

**5.1** 还没有任何事实，就检查每两条规则会不会撞上。报出来的每一处都给出一个情形，并且真的在引擎里撞过一次：不会误报。没报出来不等于证明了没有。
Before there are any facts, every pair of rules is checked for a clash. Each clash comes with a situation that was really run and really clashed, so there are no false alarms. Silence is not a proof that there is none.

**5.11** 要求也会打架：一条要，一条不许；一条至少 3 个，一条至多 2 个；一条不低于租金的两倍，一条不超过 3000。一条要，一条规则明说了不是，也一样（只是眼下的事实对不上，那叫没做到，不叫打架）。人人都必须批准，却只许 2 个人批准，也做不到。只要有一种情形，怎么做都不能把它们都做到，就报出来。
Requirements can also be at odds: one demands what the other forbids, one wants at least 3 and the other at most 2, one at least twice the rent and the other at most 3000; or one demands what another rule says is not so (where only the facts of the moment fall short, the demand is unmet, not at odds); or everyone must approve while at most 2 may. If there is a situation in which nothing would satisfy them all, they are reported.

**5.111** 有时几句凑在一起才看得出来：Ann 必须批准，Bob 必须批准，却至多 1 个人批准；股票至少六成，债券至少三成，现金至少两成，加起来又得正好是全部。最多看到五句。
Sometimes it takes several sentences to see it: Ann must approve, Bob must approve, and at most 1 person may; at least 60% in equities, 30% in bonds and 20% in cash, and the three must add up to the whole. Up to five sentences are looked at together.

**5.112** 情形照着文字说过的来。文字写明 O1 的总额是 50 新元，就不会拿“O1 的总额是 200 新元”来报。
A situation keeps to what the text has said. If the text says that O1's total is 50 SGD, nothing is reported for the case in which it is 200.

**5.113** 规则和要求合起来，不许有某种情形，不一定是矛盾。“年龄不到 6000 天的是未成年人”“提交订单的顾客不得是未成年人”，合起来就是不许未成年人下单，多半正是作者的意思。这样的只问一句，不拦。情形里要是没有别的可改，只有“延误的”“损坏的”这样躲不开的，才当矛盾报。
A rule and a requirement that together rule something out need not be at odds. “Whoever is under 6000 days old is a minor” and “whoever places an order must not be a minor” simply keep minors from ordering, which is probably the point. That is put as a question and stops nothing. It is reported as a clash only when the situation leaves nothing to change.

**5.12** 属性的值不能由它自己来定（3.333）：“如果某订单的费用超过 10 新元，则该订单的费用是 10 新元”不收。从算出费用的那些数说起，每种情形写一条。
An attribute cannot settle itself (3.333): “If an order's fee is more than 10 SGD, then the order's fee is 10 SGD” is refused. Start from what the fee is worked out from, and write one rule for each case.

**5.2** 事实里又是又不是，一个属性有两个值，要求没有做到，都会指出是哪几句话。文字有矛盾时，什么动作也不做：从矛盾里可以推出任何事。
A thing that is and is not so, an attribute with two values, a requirement not met: each is reported with the sentences behind it. While the text contradicts itself nothing is carried out, because anything follows from a contradiction.

**5.21** 缺了数，靠它才定得下来的事就说看不出来，并说出缺的是哪一个：员工的月薪少给一个，“月薪之和超过 30000 元吗”就答“看不出来”。“除非申请的金额不超过 1000 元，不得批准”，金额没给，批准的人违没违反，也看不出来，不会就当他没违反，也不会冤枉他。要求做没做到看不出来，就先不动手；只是某一件该不该做看不出来，别的照做。
When a number is missing, whatever turns on it cannot be told, and the missing one is named. With one salary not given, “is the sum more than 30000?” is answered “Cannot be told”. If nobody may approve a request unless its amount is at most 1000 and the amount is not given, then whether the approval broke the rule cannot be told: nobody is cleared, and nobody is accused. While a requirement cannot be told, nothing is carried out; if only one action cannot be told, the others go ahead.

**5.211** 说看不出来是有凭据的：把缺的数补上不同的，真的算过，结果真的不同。怎么补都一样，就照那个答。没给的是哪一位（主管是谁），补的就是说到过的那几位：只有一位可以是，或者别的都明说了不是，就是他。
“Cannot be told” is not a shrug: the missing number was filled in both ways and the outcome really differed. If it comes out the same however it is filled in, that is the answer. When what is missing is a who, everyone mentioned is tried: if only one of them could be it, or the text rules out all the others, it is that one.

**5.3** 靠自己不成立才成立的规则不是话（3.332）。条件互相打架、永远用不上的规则，会被指出来（4.461）。
A rule that rests on its own denial says nothing (3.332). A rule whose conditions can never all hold is pointed out (4.461).

## 6 能问的，都能答 · Whatever can be asked can be answered

**6.1** 是不是、哪些、谁、多少个、是多少、为什么。
Whether, which, who, how many, what, why.

```tractatus
Is O1 refundable? Which orders does Ann place? How many customers are members?
O1 的总额是多少？哪些订单是损坏的？为什么 O1 是可退款的？
Why is O2 not refundable?
Who refers Ann? = 谁推荐小安？
小安是不是会员？有没有损坏的订单？
```

**6.11** 是非问句里不带否定。“小安不是会员吗？”答“是”，中文和英文的意思正好相反。“是不是”只用来问，后面要有问号，也不再加“吗”。
A yes-or-no question carries no “not”: to “Is Ann not a member?” a “yes” means opposite things in Chinese and in English.

✗ 不收 · Refused

```tractatus refused
Is Ann not a member?
小安没有提交 O1 吗？
```

**6.2** 问题后面写上答案，就是一条例子，每次都会核对。
An answer written after a question is an example, checked every time.

```tractatus
Does Ann place O1? Yes.
小博提交多少个订单？0。
```

**6.3** 东西的个数有限，每个属性至多一个值，规则分层计算，所以每个问题都在有限步内得到唯一的答案。缺了数的，答的就是缺了哪一个（5.21）。
There are finitely many things, each attribute has at most one value, and rules are evaluated in layers; so every question gets one answer in finitely many steps. Where a number is missing, the answer says which one (5.21).

## 7 说不清的，保持沉默 · Whereof one cannot speak

**7.1** 没定义的词不猜；易歧义的词不收，并说明为什么、该怎么写。
An undefined word is not guessed at; an ambiguous word is refused, with the reason and what to write instead.

✗ 不收 · Refused

```tractatus refused
Carol places O1.
Some orders are refundable.
If an order is damaged, then refund it.
Customers are members.
Only members are refundable.
If an order's age is within 30 days, then the order is refundable.
如果某订单的账龄在 30 天以内，则该订单是可退款的。
每个订单都应当是可退款的。
```

**7.2** 这门语言说不了的：时态和过程（“提交了”“has placed”不收，只说 `places` / “提交”）、可能性大小、信念和意图、比喻和语气。需要时，把它们变成有名字的属性（天数、比例、谁说的），或者声明为“你可以判断……”。
What this language does not say: tense and process (write `places`, not `has placed`), likelihood, belief and intention, metaphor and tone. Where they matter, turn them into named attributes (an age, a rate, who said so), or declare them as something you judge.

**7.3** 最基本的词（什么算“损坏”）不能靠别的词说清，只能指着例子、交给事实或判断。`tractatus words` 把这些词列出来：剩下的含糊全在这张表上，不在句子里。
The most basic words (what counts as *damaged*) cannot be settled by other words, only by facts, by examples, or by someone's judgement. `tractatus words` lists them: whatever vagueness is left is on that list, and not in the sentences.

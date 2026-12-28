# Tractatus

> Cuius rei ideam mirabilem sane detexi. Hanc marginis amplitudo facile capit.
>
> "I have discovered a truly marvelous idea for this, which this margin is just wide enough to contain."
>
> “对此我确信已发现了一个绝妙的想法，幸好这里的空白够大，正好写得下。”

1921 年，维特根斯坦在《逻辑哲学论》中写道：凡是可说的，都能说清楚；对于不可说的，必须保持沉默。他设想语言与世界共享同一种逻辑结构，一句话说出来，就对应一种确定的情形。可日常语言做不到这一点，同一句话，常有几种意思。

一百年来，我们一直在为此修补：机器听不懂人的意思，于是有了意图识别；人听不懂彼此的语言，于是有了翻译；人与机器说不到一起，于是有了人机交互；人只好去学机器的语言，于是有了编程。大模型来了，裂缝没有合上，补丁反而更多：怕它听偏，于是有了提示词工程，反复斟酌同一句话的措辞；怕一句话问不准，于是有了 multi-query 改写，把一个问题换成几种说法去碰运气；怕它猜错了还一路做下去，于是有了 agent harness 里层层的澄清、校验与重试。 它们看似是不同的领域，其实源于同一道裂缝：我们说出的话，和我们想说的意思，从来不是一回事。

也有人试过合上这道裂缝。在现有的语言中，最适合承担这件事的是逻辑语 Lojban：它以谓词逻辑为骨架，每句话只有一种语法解析，一个动词就像一个函数，谁做、对谁做、怎么做，各有其位。它证明了一门人能说的语言，也可以像程序一样被机器准确解析。但它止步于语法，词义仍可能含糊；它的词汇又要从头学起，至今少有人能流利使用。

我们想从它停下的地方继续：以 Lojban 式的逻辑为骨，以人们熟悉的语言为表，创造一门写起来像说话、但每句话只有一个意思的新语言。词语先定义，再使用；规则彼此自洽，矛盾当场显现。人写下它，AI 无需猜测便可执行；换一种语言呈现，意思也分毫不变。到那时，不必再雕琢提示词，因为话本身就是准确的；不必再把一个问题改写成许多个，因为它只有一种问法；agent 也不必再层层揣测与补救，因为它从一开始就知道要做什么。 说清楚一件事，就等于做成了一件事，意图识别、翻译、人机交流、编程，连同提示词工程、查询改写与 agent harness 中为歧义而生的一切，都将一并消弭于同一门语言之中。所以我们提出了 Tractatus 项目。

In 1921, Wittgenstein wrote in the Tractatus Logico-Philosophicus: "What can be said at all can be said clearly; and whereof one cannot speak thereof one must be silent." He imagined that language and the world share a single logical structure, so that every sentence pictures one definite state of affairs. Everyday language falls short of this. The same sentence can often mean several things.

For a hundred years, we have been patching the gap. Machines could not grasp what people meant, so we built intent recognition. People could not understand one another's languages, so we built translation. People and machines could not find common ground, so we built human–computer interaction. And people had to learn the machine's language, so we built programming. Large language models did not close the gap; they multiplied the patches. We feared they would misread us, so we invented prompt engineering. We feared they would search for the wrong thing, so we invented query rewriting. We feared they would carry a mistake all the way through, so we built agent harnesses with layer upon layer of clarification, validation and retries. These fields look unrelated, yet they all spring from the same fracture: what we say has never been quite the same as what we mean.

We want to close that fracture at its source, with a new language that has logic for its bones and familiar words for its skin. It reads like speech, but every sentence has exactly one meaning. Words are defined before they are used. Rules stay consistent with one another, and contradictions surface at once. A person writes it, and a machine can execute it without guessing. Render it in another language, and the meaning does not shift.

When that day comes, prompts will no longer need polishing, queries will no longer need rewriting, and agents will no longer need to second-guess and repair. To say a thing clearly will be to get it done. Intent recognition, translation, human–computer interaction and programming, along with every patch the age of large models has made for ambiguity, will dissolve into a single language. That is why we propose Tractatus.

---

![网页版的一段真实操作：选定一句话的意思，了结三处矛盾，再用中文添一条规则](docs/media/demo.webp)

上面是网页版的真实操作：先选定一句话的意思；规则里有三处矛盾，点一下了结一处；再用中文添一条规则，英文同时写好，它和第 2.4 句的矛盾当场连上红线。

## 现在做到了什么

这是第一版。语言本身、读懂它的编译器、照着它做事的执行器都能用了。中文和英文是同一套意思的两件外衣，写哪一种都行，混着写也行。

它是一种**受控自然语言**：词和句式都借自中文和英文，只收其中意思唯一的那一部分，没有另造一套语法和词汇。所以不用学就读得懂，写的时候要守规矩。它管的是说出来要让人或机器照着做的话，不是日常聊天。

![现在，听的一边各自去猜，猜一处补一处；Tractatus 让说的一边说清楚一次，谁听到的都是同一个意思](docs/media/idea.zh.svg)

**说不清的话，当场退回。** 编译器会数出一句话有几种读法。不止一种就不收，把每种读法该怎么写列出来，由你挑。

```console
$ tractatus check examples/likes-draft.tract
…
✗ 2.2  examples/likes-draft.tract:12:1  3.25
     每个顾客都喜欢某个商品。
     这句话有 2 种读法：同一个，还是各有各的？请写成你要说的那一种：
       1  每个顾客都喜欢至少 1 个商品。
       2  有一个每个顾客都喜欢的商品。
       这话说有那么一个商品，却没说是哪一个。叫出名字；如果是要求，就写“必须”。

2 to settle
```

**规则打架，不用等出了事才知道。** 一笔贷款都还没有，就指出哪几条规则会撞上、在什么情形下撞上、谁让谁该怎么改。两条要求没法同时做到，也一样指出来。

```console
$ tractatus check examples/loan-draft.tract
⚡ 第 2.1、2.2、2.4 句会撞上
…
     2.2   如果某贷款是稳妥的，且该贷款的申请人是本地居民，则该贷款是获批的。
     2.4   任何金额超过 30000 新元的贷款都不是获批的。
     情形  某贷款的申请人是本地居民，且该贷款的申请人的月还款是 1000 新元，且该贷款的申请人的月收入是 7000 新元，且该贷款的金额是 40000 新元。
     结果  该贷款是获批的，可是又说该贷款不是获批的。
     谁让谁，由你定：
       以 2.4 为准   2.2   如果某贷款是稳妥的，且该贷款的申请人是本地居民，则该贷款是获批的，除非该贷款的金额超过 30000 新元。
       以 2.2 为准   2.4   任何金额超过 30000 新元的贷款都不是获批的，除非该贷款是稳妥的且该贷款的申请人是本地居民。
…
```

有时要几句凑在一起才看得出来。下面四句单看都对，两两看也做得到，稳健的基金却怎么配都配不出来：

```console
$ tractatus check examples/fund-draft.tract
⚡ 第 2.1、2.2、2.3、2.4 句没法同时做到
     2.1   每个基金的股票仓位都必须至少是该基金的规模的 60%。
     2.2   每个基金的债券仓位都必须至少是该基金的规模的 30%。
     2.3   每个稳健的基金的现金都必须至少是该基金的规模的 20%。
     2.4   对于每个基金，该基金的股票仓位 + 该基金的债券仓位 + 该基金的现金必须等于该基金的规模。
     情形  某基金是稳健的，且该基金的规模是 1 新元。
…
```

**说清楚，就做成了。** 文字里写明了能查什么、判断什么、做什么，接上工具就照着做。每个答案都说得出是哪几句话推出来的。

```console
$ tractatus ask examples/refund.tract "为什么 O2 不是可退款的？"
没有哪句话能推出它。
· 第 2.1 句还要求：O2 的账龄不超过 30 天。可是 O2 的账龄是 45 天。
· 第 2.2 句还要求：O2 的顾客是会员。
· 第 2.3 句还要求：O2 是损坏的。
$ tractatus run examples/refund.tract --tools examples/refund-tools.mjs
  [payments] refund O1
✓ Refund O1.  (2.5)
  [payments] refund O3
✓ Refund O3.  (2.5)
Done: 2 things, 0 questions asked
```

**缺了什么，就说缺什么。** 规章说“除非金额不超过 1000 元，不得批准”，有一笔却没写金额。它不会说批的人违反了，也不会说没违反，而是答“看不出来”，并指出缺的是哪一个数。

**换一种语言，意思分毫不变。** 每句话有一枚由意思算出来的指纹，网页中间那些小方格就是。译完会重新读一遍，指纹相同才给出来。

```tractatus new
A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
A customer can be a member. = 顾客可以是会员。
A customer can place an order. = 顾客可以提交订单。

Every customer who places at least 3 orders is a member. = 每个提交至少 3 个订单的顾客都是会员。
```

## 拿真实模型试过

![每条规则，各家模型读成了哪一种：左边平时的写法花花绿绿，右边的 Tractatus 整整齐齐](docs/media/readings.zh.svg)

<!-- read-zh -->
每条规则都有两种读法，六个模型各读 3 遍。左边是人们平时的写法：中文 16 条里有 7 条、英文 19 条里有 10 条，被读成了不止一种意思；同一个模型读同一条规则，换一种语言，96 次里有 27 次读法就变了。右边把两种意思分别用 Tractatus 说出来，没有向模型介绍过这门语言：1260 次读对 1254 次（99.5%）。
<!-- / -->

<!-- cost-zh -->
含糊还费钱：在能报出用量的三个模型上，读平时的写法所写的 token 是读 Tractatus 的 7–11 倍，多出来的都是没有露面的思考。
<!-- / -->

<!-- write-zh -->
模型大多写得来：只看一页说明，把六段没见过的规定写成 Tractatus，编译器报错就照着改，71 份里写成了 65 份，其中 61 份在所有案例上都判对。写下来并不会判得更准：同样的模型不写，直接照规定判，72 份里 71 份全对。写下来，换来的是谁判都一样，打架的规则事先就知道，每个答案都说得出依据。
<!-- / -->

做法、全部句子和逐条结果见 [docs/evidence.md](docs/evidence.md)，随时可以重跑。

## 用在哪里

- **规章和风控规则。** 贷款预审、投资限额、退款、报销、权限。规则上线之前就知道哪几条会打架；每个决定都说得出依据的是第几句，方便复核和审计。
- **给 agent 的指令。** 什么能做、什么要先问、什么绝不能做，写成 agent 不用猜的话；没说清楚，它就不开工。
- **必须一致的中英文两份。** 制度、条款、产品规则。改了哪一份，另一份跟着变，不会各说各话。
- **需求和验收。** 写在后面的例子（“O1 是可退款的吗？是。”）每次都会重新核对。

## 怎么用

需要 Node 22.18 以上。

```bash
git clone https://github.com/JaspinXu/Tractatus.git
cd Tractatus
npm install      # 顺带构建
npm link         # 之后可以直接用 tractatus 命令
```

**网页版**：双击 `dist/tractatus.html`。只有一个文件，不联网，写的东西只存在你自己的浏览器里。

| 命令 | 做什么 |
|---|---|
| `tractatus check 文件` | 读一遍：说不清的话、规则之间的矛盾、问题的答案、要做的事 |
| `tractatus ask 文件 "问题？"` | 再问一个问题，中英文都行；用“为什么”开头就给出证明 |
| `tractatus say 文件 --in zh` | 整篇换一种语言；`--in logic` 看逻辑骨架 |
| `tractatus run 文件 --tools 工具.mjs` | 照着做；加 `--dry` 只列出要做什么 |
| `tractatus words 文件` | 每个词的意思从哪里来，哪些要靠人判断 |

**给 agent 用**：`claude mcp add tractatus -- tractatus mcp` 接上 MCP 服务；或者把 [`skills/tractatus`](skills/tractatus/SKILL.md) 放进技能目录，它就会写 Tractatus，写错了会照着报错自己改。

**怎么写**：[docs/language.md](docs/language.md)，七节，中英对照，每个例子都经过测试。

## 怎么做到的

- **数读法。** 自己写的解析器返回所有读得通的分析，不按优先级挑一个，所以歧义藏不住。
- **一套意思，两件外衣。** 中文和英文各有一份文法，都落到同一种逻辑式上；翻译是从意思到文字。
- **只有一个世界。** 规则是分层的 Datalog：一定算得完，答案唯一，与规则的先后无关。
- **撞过才算矛盾。** 倒着推出会冲突的条件，解不等式得到具体的数，再放进引擎真跑一遍，所以报出来的都是真的。几条要求凑在一起做不做得到，也写成不等式来解，和穷举逐组对照过。
- **一万多种说法逐格核对过。** 把“谁、做什么、哪些、怎么说”排成表，每一格都由另写的一套小语义独立算出意思，和编译器的结果比。同一句话换十来种说法（一万四千句），收下的必须是同一个意思。九十三万句话、八万个算式的每一种断法也都查过：断得出两种意思的，一句也不收。
- **大模型不在“意思”里面。** 一篇文字说了什么，全由编译器算出来；模型只帮人写，或者在文字写明“你可以判断”的地方做判断。

选了什么、为什么不选别的、代价是什么、和 ACE、Logical English、GF 这些前人工作的关系，见 [docs/design.md](docs/design.md)。

## 还做不到什么

- 读起来容易，写起来要学。目前的试验都是拿模型做的，还没有请真人试写过。
- “每句话只有一个意思”是逐格核对、反复找茬之后的结果，不是证明。二十六轮找下来，每换一种找法，一千多句里还会冒出一两处读错；找到的都连同它那一类做进了测试，但剩下的不会是零。发现哪句话能读出两种意思却被收下了，就是一个错，请提出来。
- 说不了时态和过程、可能性大小、信念和语气；也不能断言“有那么一个”“二者必居其一”。
- 最基本的词（什么算“损坏”）逻辑管不了，要靠事实和判断。`tractatus words` 把它们列成一张表：剩下的含糊都在表上，不在句子里。
- 报出来的矛盾都是真的；没报出来，不等于证明了没有。
- 只有中文和英文。每加一种语言，要写一份文法。

English: [README.en.md](README.en.md)

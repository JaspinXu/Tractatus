<h1 align="center"><img src="docs/media/logo.svg" width="28" alt=""> Tractatus</h1>

<p align="center"><b>一门写起来像说话、但每句话只有一个意思的语言</b></p>

<p align="center"><b>中文</b> | <a href="README.en.md">English</a></p>

<p align="center"><a href="#1-门口排队的是谁" title="门口排队的是谁？"><img src="docs/media/door.webp" alt="门前站着戴红帽子的小机器人，一手举方牌，一手举圆牌。门口排着六位：唱情歌的歌手、拿矛又拿盾的小贩、胡子只刮了一半的理发师、一匹白马、端着杯子的苏格拉底，最后是个扛梯子的人" width="100%"></a></p>

<p align="center">
<a href="https://jaspinxu.github.io/Tractatus/"><img src="https://img.shields.io/badge/%E7%BD%91%E9%A1%B5%E7%89%88-%E7%82%B9%E5%BC%80%E5%B0%B1%E8%83%BD%E7%8E%A9-ab3218?style=flat-square" alt="网页版：点开就能玩"></a>
<a href="https://github.com/JaspinXu/Tractatus/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/JaspinXu/Tractatus/ci.yml?branch=main&amp;label=%E6%B5%8B%E8%AF%95&amp;style=flat-square" alt="测试"></a>
<a href="package.json"><img src="https://img.shields.io/badge/%E8%BF%90%E8%A1%8C%E6%97%B6%E4%BE%9D%E8%B5%96-0-0b7f63?style=flat-square" alt="运行时依赖：0"></a>
<a href="#53-给-agent-用"><img src="https://img.shields.io/badge/MCP-%E5%8F%AF%E6%8E%A5-c89b3c?logo=modelcontextprotocol&amp;logoColor=white&amp;style=flat-square" alt="可接 MCP"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-54645e?style=flat-square" alt="MIT 许可证"></a>
</p>

> Cuius rei ideam mirabilem sane detexi. Hanc marginis amplitudo facile capit.
>
> “对此我确信已发现了一个绝妙的想法，幸好这里的空白够大，正好写得下。”

1921 年，维特根斯坦在《逻辑哲学论》中写道：凡是可说的，都能说清楚；对于不可说的，必须保持沉默。他设想语言与世界共享同一种逻辑结构，一句话说出来，就对应一种确定的情形。可日常语言做不到这一点，同一句话，常有几种意思。

一百年来，我们一直在为此修补：机器听不懂人的意思，于是有了意图识别；人听不懂彼此的语言，于是有了翻译；人与机器说不到一起，于是有了人机交互；人只好去学机器的语言，于是有了编程。大模型来了，裂缝没有合上，补丁反而更多：怕它听偏，于是有了提示词工程，反复斟酌同一句话的措辞；怕一句话问不准，于是有了 multi-query 改写，把一个问题换成几种说法去碰运气；怕它猜错了还一路做下去，于是有了 agent harness 里层层的澄清、校验与重试。 它们看似是不同的领域，其实源于同一道裂缝：我们说出的话，和我们想说的意思，从来不是一回事。

<p align="center"><img src="docs/media/crack.webp" alt="墙上一道长长的裂缝，六个人各补各的：贴创可贴，钉木板，拿针线缝，缠胶带，挂一幅画挡住，抹灰。只有一个人放下工具，蹲在裂缝起头的地方，拿放大镜看" width="100%"></p>

也有人试过合上这道裂缝。在现有的语言中，最适合承担这件事的是逻辑语 Lojban：它以谓词逻辑为骨架，每句话只有一种语法解析，一个动词就像一个函数，谁做、对谁做、怎么做，各有其位。它证明了一门人能说的语言，也可以像程序一样被机器准确解析。但它止步于语法，词义仍可能含糊；它的词汇又要从头学起，至今少有人能流利使用。

我们想从它停下的地方继续：以 Lojban 式的逻辑为骨，以人们熟悉的语言为表，创造一门写起来像说话、但每句话只有一个意思的新语言。词语先定义，再使用；规则彼此自洽，矛盾当场显现。人写下它，AI 无需猜测便可执行；换一种语言呈现，意思也分毫不变。到那时，不必再雕琢提示词，因为话本身就是准确的；不必再把一个问题改写成许多个，因为它只有一种问法；agent 也不必再层层揣测与补救，因为它从一开始就知道要做什么。 说清楚一件事，就等于做成了一件事，意图识别、翻译、人机交流、编程，连同提示词工程、查询改写与 agent harness 中为歧义而生的一切，都将一并消弭于同一门语言之中。所以我们提出了 Tractatus 项目。

---

## 1 门口排队的是谁

守门的是 Tractatus 的编译器：一句话恰好只有一个意思，才放它进去。头图里排着的六位老客人，得到的答复是这样的：

<!-- door-zh -->
<table>
<tr>
<td width="104"><img src="docs/media/door-singer.webp" width="84" alt=""></td>
<td><b>唱情歌的</b>：每个人都爱某个人。<br>✗ <code>3.25</code> 这句话有 2 种读法：同一个，还是各有各的？</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-spear.webp" width="84" alt=""></td>
<td><b>卖矛又卖盾的</b>：每个本店的矛都刺穿每个盾。任何矛都不刺穿任何本店的盾。<br>⚡ 会撞上：该矛刺穿该盾，可是又说该矛没有刺穿该盾。</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-barber.webp" width="84" alt=""></td>
<td><b>罗素的理发师费加罗</b>，谁不给自己刮胡子，他就给谁刮：对于每个村民，如果该村民不给该村民刮胡子，则费加罗给该村民刮胡子。<br>✗ <code>3.332</code> “给…刮胡子”的成立要靠它自己不成立。一句话不能谈论它自己。</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-horse.webp" width="84" alt=""></td>
<td><b>公孙龙的白马</b>：任何白马都不是马。<br>✗ <code>4.461</code> 白马本来就是马，这话不可能成立。</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-socrates.webp" width="84" alt=""></td>
<td><b>苏格拉底</b>：每个人都是会死的。苏格拉底是人。苏格拉底是会死的吗？<br>✓ 是。</td>
</tr>
<tr>
<td width="104"><img src="docs/media/door-ladder.webp" width="84" alt=""></td>
<td><b>扛梯子的</b>：凡是可说的，都能说清楚。<br>✗ <code>5.4733</code> 还没有给“可说”定下意思。词要先定义再用。</td>
</tr>
</table>
<!-- / -->

进得了门的只有苏格拉底。✗ 后面是《逻辑哲学论》的命题号，它每退回一句话，总要引上一条；扛梯子的那位，是被自己写过的话拦下的。

答复都是编译器的原话，长的有删节。这几句[在网页里打开](https://jaspinxu.github.io/Tractatus/#door)就能改，看你能让几位进门。

## 2 猜三题

<p align="center"><img src="docs/media/quiz.webp" alt="六个机器人读同一张告示，三个举方牌，三个举圆牌，互相瞪着" width="100%"></p>

下面三条规则都很平常。你先答，再点开看六个大模型怎么答，Tractatus 又怎么说。

<!-- quiz-zh -->
<details>
<summary><b>一、金额在 100 到 200 新元之间的订单打折。</b> 你的订单正好 200 新元，打折吗？</summary>
<br>

🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟠🟠🟠🟠🟠🟠

六个模型各答三遍：12 次说打折，6 次说不打折。

Tractatus 不替你猜，它问回来：

> 这门语言里没有“之间”：这个数本身算不算？《民法典》要专门用第一千二百五十九条来规定。可以这样写：算在内写“不低于”“不超过”，不算写“超过”“低于”。

说定了，就是这两句里的一句：

- 🟩 如果某订单的总额不低于 100 新元，且该订单的总额不超过 200 新元，则该订单是打折的。
- 🟠 如果某订单的总额超过 100 新元，且该订单的总额低于 200 新元，则该订单是打折的。

</details>

<details>
<summary><b>二、顾客推荐了朋友，他下了单，他就得到优惠券。</b> 小安推荐了小博，小博下了单。券是小安的吗？</summary>
<br>

🟩🟩🟩🟩🟩🟩🟩🟩🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠

六个模型各答三遍：8 次说是，10 次说不是。

Tractatus 不替你猜，它问回来：

> 这门语言里没有“他”：代词指谁，由读的人去挑。可以这样写：把名词再说一遍：“该订单”“该顾客”。

说定了，就是这两句里的一句：

- 🟩 如果顾客甲推荐顾客乙，且乙提交某订单，则甲得到优惠券。
- 🟠 如果顾客甲推荐顾客乙，且乙提交某订单，则乙得到优惠券。

</details>

<details>
<summary><b>三、2026 年 3 月 31 日前提交的申请有效。</b> 你 3 月 31 日当天交的，有效吗？</summary>
<br>

🟩🟩🟩🟩🟩🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠🟠

六个模型各答三遍：5 次说有效，13 次说无效。同一条规则用英文写（Claims filed by 31 March 2026 are valid.），18 次全说有效。

Tractatus 不替你猜，它问回来：

> 读到“前”停住了：那一天本身算不算？可以这样写：“早于 2026-12-01”“不晚于 2026-12-01”。

说定了，就是这两句里的一句：

- 🟩 如果某申请的提交日期不晚于 2026-03-31，则该申请是有效的。
- 🟠 如果某申请的提交日期早于 2026-03-31，则该申请是有效的。

</details>
<!-- / -->

同一句话，读的人分成两派，连同一个模型多问几遍也会改口。

## 3 它是什么

Tractatus 是一种**受控自然语言**，加上读懂它的编译器和照着它做事的执行器。词和句式都借自中文和英文，只收其中意思唯一的那一部分：不用学就读得懂，写的时候要守规矩。它管的是说出来要让人或机器照着做的话，比如规章、限额、给 agent 的指令，不管日常聊天。

一份平常的报销通知交给它，每一句都退了回来，问题批在页边（[在网页里打开](https://jaspinxu.github.io/Tractatus/#memo)）：

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/memo.zh.phone.svg">
  <img src="docs/media/memo.zh.svg" alt="一份报销通知盖着“退回”的红章。尽快：到底要多快？原则上：是义务、预期，还是希望？较大：界线在哪里？近期：哪天读，意思就跟着变。以内：这个数本身算不算？《民法典》要专门用第一千二百五十九条来规定。其他：除了哪一个之外？" width="100%">
</picture></p>

把第二、三句的意思说定，就是下面这篇。先定义词，再写规则，然后是具体情形（[在网页里打开](https://jaspinxu.github.io/Tractatus/#expense)）：

```tractatus new
员工是一种事物。报销单是一种事物。新元是一种单位。
报销单有金额，以新元计。报销单可以是特批的。员工可以批准报销单。

任何员工都不得批准任何报销单，除非该报销单的金额不超过 1000 新元，或该报销单是特批的。

小安、小博是员工。C1、C2、C3 是报销单。
C1 的金额是 1200 新元。小安批准 C1。
小安批准 C2。
C3 的金额是 3000 新元。C3 是特批的。小博批准 C3。
```

说定了，机器就能照着查。C2 没写金额，它不冤枉人，也不替人瞒着，只说缺的是哪个数：

```console
$ tractatus check examples/expense-audit.tract --lang zh
✗ 要求没有做到：小安批准 C1。
     2.1   任何员工都不得批准任何报销单，除非该报销单的金额不超过 1000 新元，或该报销单是特批的。

? 做没做到，看不出来：没有给出 C2 的金额。
     2.1   任何员工都不得批准任何报销单，除非该报销单的金额不超过 1000 新元，或该报销单是特批的。

有 2 处要解决
```

## 4 它会做什么

### 4.1 规则打架，写完就知道

<p align="center"><img src="docs/media/market.webp" alt="集市上，小贩站在木箱上，一手高举长矛，一手举着圆盾。一个小女孩指指矛，又指指盾，围观的人都看着他" width="100%"></p>

《韩非子》里有个楚国人，卖矛又卖盾：我的矛，什么盾都刺得穿；我的盾，什么矛都刺不穿。有人问，拿你的矛刺你的盾，会怎样？他答不上来，“矛盾”这个词就是这么来的。

把两句叫卖写进网页版，第二句刚写完就撞上了，怎么改也替他想好了。[点开自己试试](https://jaspinxu.github.io/Tractatus/#spear)：

<p align="center"><a href="https://jaspinxu.github.io/Tractatus/#spear"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/demo.phone.webp">
  <img src="docs/media/demo.webp" alt="网页版的真实操作：右边用中文写下两句叫卖，左边的英文跟着出来；两句话被红线连上，标明在什么情形下会撞上；点一下“以 2.2 为准”，第一句自动添上“除非该盾是本店的”，矛盾就没有了" width="100%">
</picture></a></p>

规章也一样。一笔贷款都还没有，就说得出哪几条会撞上、什么情形下撞上，定了谁让谁之后该怎么改：

<details>
<summary><b>贷款预审：三条规则，会对同一笔贷款说出相反的话</b></summary>
<br>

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
…
```

[在网页里打开](https://jaspinxu.github.io/Tractatus/#loan)

</details>

<details>
<summary><b>投资限额：四句单看都对，两两看也做得到，凑在一起就做不到</b></summary>
<br>

股票至少六成，债券至少三成，稳健的基金现金至少两成，加起来又得正好是全部。稳健的基金怎么配都配不出来：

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

[在网页里打开](https://jaspinxu.github.io/Tractatus/#fund)

</details>

### 4.2 有两种读法，列出来由你挑

<p align="center"><img src="docs/media/teapot.webp" alt="左边三位顾客各抱着自己喜欢的东西：茶壶、仙人掌、吉他。右边三位顾客争着要同一把茶壶" width="100%"></p>

“每个顾客都喜欢某个商品”，是左边这样，还是右边这样？编译器数得出一句话有几种读法，不止一种就不收：

```console
$ tractatus check examples/likes-draft.tract --lang zh
…
✗ 2.2  examples/likes-draft.tract:12:1  3.25
     每个顾客都喜欢某个商品。
     这句话有 2 种读法：同一个，还是各有各的？请写成你要说的那一种：
       1  每个顾客都喜欢至少 1 个商品。
       2  有一个每个顾客都喜欢的商品。
…
```

### 4.3 每个答案都说得出依据

是哪几句话推出来的，或者还差哪一条：

```console
$ tractatus ask examples/refund.tract "为什么 O2 不是可退款的？"
没有哪句话能推出它。
· 第 2.1 句还要求：O2 的账龄不超过 30 天。可是 O2 的账龄是 45 天。
· 第 2.2 句还要求：O2 的顾客是会员。
· 第 2.3 句还要求：O2 是损坏的。
```

### 4.4 接上工具，照着做

<p align="center"><img src="docs/media/run.webp" alt="一个小机器人照着纸卷一条条做，做完打勾，拿不准的举手问人" width="100%"></p>

文字里写明能查什么、判断什么、做什么。下面这篇管的是代码改动能不能合并：该问的先问，该查的去查，合并一个，另一个去问作者。规则里还有没了结的矛盾，它就不动手。

```console
$ tractatus run examples/release.tract --tools examples/release-tools.mjs --lang zh
? Keys 是机密吗？ 是
? C1 的规模是多少？ 6
? C2 的规模是多少？ 180
? Readme 是机密吗？ 不是
? Parser 是机密吗？ 不是
  [git] merge C1
✓ 合并 C1。  (2.4)
  [chat] @Omar: is C2 meant to go out?
✓ 就 C2 询问小欧。  (2.5)
做完了：2 件事，问了 5 个问题
```

### 4.5 换一种语言，意思不变

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/same.phone.svg">
  <img src="docs/media/same.svg" alt="三句话，左边英文，右边中文；中间柱子上的小方格是两边共有的指纹，横梁上是两边共用的逻辑式" width="100%">
</picture></p>

左右是同一句话的两层皮，横梁上是它们共用的一副骨架，中间的小方格是由意思算出来的指纹。哪个词对哪个词，由作者写在定义里（`订单是一种事物。 = An order is a kind of thing.`），句子由文法来换；译完会重新读一遍，指纹相同才给出来。中英文也可以混着写在一篇里。

## 5 用起来

### 5.1 用在哪里

- **规章和风控规则**：贷款预审、投资限额、退款、报销、权限。上线之前就知道哪几条互相矛盾；每个决定都说得出依据的是第几句，方便复核和审计。
- **给 agent 的指令**：什么能做、什么要先问、什么绝不能做，写成 agent 不用猜的话。没说清楚，它就不开工。
- **必须一致的中英文两份**：制度、条款、产品规则。只写一份，另一份由它译出来，译完核对过，不会各说各话。
- **需求和验收**：写在后面的例子（“O1 是可退款的吗？是。”）每次都会重新核对。

### 5.2 装上

只想试试，打开[网页版](https://jaspinxu.github.io/Tractatus/)就行，不用装。写的东西只存在你自己的浏览器里，不会传出去。

要用命令行，或者给 agent 用，需要 Node 22.18 以上：

```bash
git clone https://github.com/JaspinXu/Tractatus.git
cd Tractatus
npm install      # 顺带构建；dist/tractatus.html 就是网页版，双击就能开，断网也能用
npm link         # 之后可以直接用 tractatus 命令
```

<details>
<summary><b>五个命令</b></summary>
<br>

| 命令 | 做什么 |
|---|---|
| `tractatus check 文件` | 读一遍，指出说不清的话、互相矛盾的规则、没做到的要求，并回答文字里的问题 |
| `tractatus ask 文件 "问题？"` | 再问一个问题，中英文都行；用“为什么”开头就给出证明 |
| `tractatus say 文件 --in en` | 整篇换一种语言；`--in logic` 看逻辑骨架 |
| `tractatus run 文件 --tools 工具.mjs` | 照着做；加 `--dry` 只列出要做什么 |
| `tractatus words 文件` | 每个词的意思从哪里来，哪些要靠人判断 |

</details>

### 5.3 给 agent 用

`claude mcp add tractatus -- tractatus mcp` 接上 MCP 服务。或者把 [`skills/tractatus`](skills/tractatus/SKILL.md) 放进技能目录，它就会写 Tractatus，写错了照着报错自己改。

## 6 凭什么信它

### 6.1 拿真实模型试过

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/split.zh.phone.svg">
  <img src="docs/media/split.zh.svg" alt="每条规则，各家模型读成了哪一种：平时的写法花花绿绿，用 Tractatus 写的整整齐齐" width="100%">
</picture></p>

<!-- sum-zh -->
- **平时的写法，读法不一。** 六个模型各读三遍：中文 16 条规则里有 7 条、英文 19 条里有 10 条，被读成了不止一种意思。同一个模型读同一条规则，换一种语言，96 次里有 27 次读法就变了。
- **用 Tractatus 写，读法一致。** 没有向模型介绍过这门语言，1260 次读对 1254 次（99.5%）。
- **含糊还费钱。** 读这些有两说的写法，模型写出的 token 是读 Tractatus 的 7–11 倍，多出来的都是没有露面的思考（在能报出用量的三个模型上）。
- **模型也写得来。** 只看一页说明，把六段没见过的规定写成 Tractatus，报错就照着改：72 份里有 1 份中途断了线，其余 71 份写成 65 份，其中 61 份在所有案例上判对。写下来并不会判得更准：同样的模型不写，直接照规定判，72 份里 71 份全对。换来的是谁判都一样，打架的规则事先就知道，每个答案都说得出依据。
<!-- / -->

其余的规则各家读法一致。做法、全部句子和逐条结果见 [docs/evidence.md](docs/evidence.md)，随时可以重跑。

### 6.2 怎么做到的

<p align="center"><picture>
  <source media="(max-width: 600px)" srcset="docs/media/flow.zh.phone.svg">
  <img src="docs/media/flow.zh.svg" alt="一句话进来，先数读得出几种意思。一种也没有，说清是哪个词的缘故；两种以上，列出来请你挑；正好一种才进门，然后换语言、找矛盾、回答、照着做" width="100%">
</picture></p>

- **歧义藏不住。** 解析器是自己写的，返回所有读得通的分析，不按优先级挑一个。茶壶那句话的两种读法，差别只在两个记号的先后：`∀c ∃p like(c, p)` 是各有各的，`∃p ∀c like(c, p)` 是同一个。
- **意思不由模型决定。** 一篇文字说了什么，全由编译器算出来。模型只帮人写，或者在文字写明“你可以判断”的地方做判断。
- **编译器对不对，靠互相对照来查。** 另写了一套小的参考语义，和它逐条比对一万多种说法；同一句话换十来种说法（一万四千句），收下的必须是同一个意思；九十三万句话、八万个算式的每一种断法都查过，断得出两种意思的一句也不收；找矛盾的结果，和把小世界穷举一遍的结果对照。

## 7 对于不可说的，必须保持沉默

<p align="center"><img src="docs/media/silence.webp" alt="空旷的地上，梯子扔在一边。扛梯子的人和戴红帽子的小机器人并排坐在墙头，都把一根手指放在嘴边；远处一匹白马站着睡着了" width="100%"></p>

- **“每句话只有一个意思”是反复核对和找茬的结果，不是证明。** 已经找了二十六轮，每换一种找法，一千多句里还会冒出一两处读错。找到的都连同它那一类做进了测试，但剩下的不会是零。
- **没报出矛盾，不等于没有。** 报出来的，都在引擎里真的撞过。
- **写起来要学。** 目前的试验都是拿模型做的，还没有请真人试写过。
- 说不了时态和过程、可能性大小、信念和语气；也不能断言“有那么一个”“二者必居其一”。
- 什么算“损坏”，逻辑管不了，要靠事实和判断。`tractatus words` 把这样的词列成一张表。
- 只有中文和英文。每加一种语言，要写一份文法。

要是有哪句话读得出两种意思却被收下了，那就是一个错，请[提一个 issue](https://github.com/JaspinXu/Tractatus/issues)。

---

| 文档 | |
|---|---|
| [docs/language.md](docs/language.md) | 怎么写：七节，中英对照，每个例子都经过测试 |
| [docs/design.md](docs/design.md) | 为什么这样设计，没选什么，代价是什么；引了《逻辑哲学论》的哪几句；和前人工作的关系 |
| [docs/evidence.md](docs/evidence.md) | 用真实模型做的实验：做法、句子和逐条结果 |
| [docs/history.md](docs/history.md) | 每一轮做了什么，找出过哪些错 |

代码按 [MIT](LICENSE) 许可证开放，网页用的字体 Jost 按 [SIL OFL 1.1](site/jost-OFL.txt) 授权。

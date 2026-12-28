# AGENTS.md — Tractatus 接手指南

> 给接手的 AI agent 和开发者：先读这一份。和用户沟通用**中文**。细节在 `docs/`：
> - [docs/language.md](docs/language.md)：语言本身，编号命题，中英对照，例子都有测试
> - [docs/design.md](docs/design.md)：为什么这样设计、选了什么技术、不选什么、取舍、和前人的关系
> - [docs/evidence.md](docs/evidence.md)：用真实模型做的实验和数字
> - [docs/history.md](docs/history.md)：每一轮做了什么、当时的决定；**当前状态看最上面一条**

## 1. 这是什么

一门以逻辑为骨、以日常语言为表的语言：写起来像说话，每句话只有一个意思；中文和英文是同一套意思的两件外衣。
编译器读懂文字、找出规则之间的矛盾、回答问题并给出证明、照着文字去做事、在两种语言之间翻译而意思不变。

四条底线，改任何东西都不能破：
1. **不替作者选**：读得通的意思不止一个，就拒绝并列出每一种。绝不按优先级悄悄挑一个。
2. **读法不许丢**：展开出来的每一种读法都必须搭得起来。搭不起来会被当成“读不通”丢掉，剩下的那种就成了偷偷选的（最严重的几个 bug 都是这么来的）。
3. **说得出就译得出**：一种语言能说的，另一种也能，译完再读回来指纹相同。
4. **不误报**：报出来的矛盾都在引擎里真的撞过一次。

## 2. 开发

```bash
npm install                      # 顺带构建
npm test                         # 全部测试（约 2 分钟）
npm run typecheck
npm run build                    # dist/cli.js、dist/index.js、dist/tractatus.html（网页版，单个文件，双击就能开）
npm run figures                  # 重画 docs/media/*.svg
npm run evidence                 # 把 bench/results/ 的数字写进文档
FUZZ=60000 node --test test/roundtrip.test.ts      # 随机造句的互译，跑久一点
WORLDS=20000 SEED=1 node --test test/exhaustive.test.ts   # 矛盾查找器对照穷举；换 SEED 就换一批，可以几个进程一起跑
WORLDS=500 SEED=1 node --test test/doubt.test.ts   # 缺了数时说得准不准，对照每一种补法
MUTATE=20000 SEED=1 node --test test/mutate.test.ts   # 真句子随机换词、拼接
WORLDS=1500 node --test test/engine.test.ts        # 求值引擎对照一个又慢又笨的
GARBAGE=20000 node --test test/garbage.test.ts     # 乱写的文字也不能崩
BRACKETS=1 node --test test/brackets.zh.test.ts test/brackets.en.test.ts test/sums.test.ts   # 九十三万句、八万个算式的每一种断法（平时抽着查；全查一个多小时）
BRACKETS=zh:1/8 node --test test/brackets.zh.test.ts              # 分给几个进程一起查：中文的第 1 份，共 8 份
node src/cli/main.ts check examples/refund-draft.tract
```

Node 直接跑 TypeScript（类型擦除），源码里不能用 enum、namespace、参数属性。运行时零依赖。

## 3. 代码地图

```
src/lang/   语言（只有 compile.ts 用到 logic/rules.ts）
  text.ts        切词、断句；汉字一字一个记号
  grammar.ts     “全部读法”组合子：返回所有结果，绝不取第一个；支持左递归
  lexicon.ts     词典：定义、词形、跨语言对照（=）；没有对照的词怎么借过去
  naming.ts      新词站不站得住：名字像不像名字，定义里有没有混进限制、反过来说的词、套着的词；写回去时用不用括
  forms.ts       英文的词形变化
  numerals.ts    用字写的数：twelve、三十、5 万
  types.ts       AST 和逻辑式的类型
  build.ts       两种文法共用的小工具：否定、并列、名词短语
  en.ts zh.ts    两种表层：文法（文字→AST）、定义句、呈现（AST→文字）；surfaces.ts 把它们放在一起
  readings.ts    结构歧义：把一句话的每种读法展开成 AST；any/任何、并列的名字也在这里定意思
  attach.ts      定语说的是谁；refer.ts 指代，和“有、没有”前面省掉的是谁（adrift）
  elaborate.ts   AST→逻辑式：类型、指代、辖域、“不同的记号，不同的东西”
  canon.ts       逻辑式→最直白的 AST（列读法、写证明、翻译兜底）
  identity.ts    规范形和指纹；bones.ts 逻辑记号
  compile.ts     一篇文字→Program；数读法、呈现后再读一遍核对
  diagnose.ts    读不懂的句子毛病在哪里：一条一条的检查，按次序试；look.ts 查毛病用的工具；suggest.ts 下一词提示
  render.ts      整篇换语言
  traps.ts       易歧义的词（不可说词典），和说惯了却有两说的句式
  messages.ts    中英诊断文字；fault.ts 诊断的载体
src/logic/
  rules.ts       意思→可执行的规则；什么不能断言
  world.ts       求值：分层 Datalog、半朴素迭代
  why.ts         证明、反证、把世界里的事说成话
  judge.ts       核一篇文字：矛盾、要求、问答、待办
  doubt.ts       缺了数：补上几种各算一遍，结果不同就是看不出来，再找出缺的是哪一个
  notes.ts       不算毛病的提醒：“每个都”对一个也没有的也成立；字里套着字，却是两个词
  conflict.ts    规则之间的潜在矛盾；torn.ts 几条要求凑在一起做不做得到；linear.ts 解不等式；settle.ts 怎么了结
  run.ts         接上工具去做
src/cli/  命令行      src/mcp/  MCP 服务      site/  网页版      skills/  给 agent 的技能
bench/    模型实验：材料、跑法、结果、报告     scripts/  构建和配图     examples/  例子：-draft 是没理清的草稿，-audit 是有人没照着做的情形
```

要改什么去哪里：
- 加一种说法 → `en.ts` 和 `zh.ts` 同时改（文法和呈现都要），再往 `test/pairs.ts` 加一对，`docs/language.md` 加一句。
- 加一种结构歧义 → `readings.ts` + `test/refuse.test.ts`。另一种读法用“有……使得……”搭（`such`），放在哪里都放得下。
- 加一种句式，或者改了量词、否定、并列 → 先在 `test/grid.ts` / `compare.test.ts` / `span.test.ts` 的大表里加上它，再改实现。裁判是 `test/judge.ts` 里另写的小语义，和编译器互不相干；它比人找茬管用得多。
- 同一句话的另一种说法（must not / No … may / There must be no …，不得 / 不得有）→ 先把它写进 `test/paraphrase.test.ts` 的那一行，看几种说法是不是一个意思；最要紧的几处读错，都是两种说法在编译器里走了两条路。
- 改了结论、例外、“说的是别的”（4.3）→ 跑 `test/together.test.ts`（两件事并着说和分开说得一样）和 `test/itself.test.ts`（一条禁止不该被自己的条件违反）。
- 改了“和、或、且”、定语接在哪里、算式怎么写 → 先在 `test/brackets.ts`、`test/sums.test.ts` 的小文法里加上这种接法，再改实现，最后用 `BRACKETS=1` 全查一遍。
- 加一个易歧义的词 → `traps.ts`；改诊断文字 → `messages.ts`。
- 定义里又有什么字悄悄进了新词 → `naming.ts` 的词表，再往 `test/refused.ts`（该退回的）和 `test/vocabulary.test.ts`（正经的词，不能误伤）各加一句。

## 4. 约定

- 先写测试再写实现。改了文法一定跑一遍大的 `FUZZ` 和 `GARBAGE`：人想不到的歧义它想得到。
- 注释和文档用中文；代码标识符、对外的英文文字用英文。诊断文字中英必须同时有。
- `docs/language.md`、README、技能说明里的 ```` ```tractatus ```` 例子和 ```` ```console ```` 命令由 `test/docs.test.ts` 核对；写错了测试会红。
- README 开头是作者的原话，一个字都不要改：先是那句费马页边笔记的玩笑，再是想法（英文版讲 Lojban 的那段是照中文译的）。两种语言各放各的，拉丁文那句两版都有；最上面依次是标题、一句话说明、中英切换、头图和徽章。玩笑不用解释。
- README 正文编成 1 到 7，和《逻辑哲学论》一样，第 7 节就是“对于不可说的，必须保持沉默”，讲做不到的事；加内容往这七节里放，不加第 8 节。
- 两份 README 逐节对齐，改一份就改另一份；里面的命令输出都是真的，中文版的用 `--lang zh`。标着 `<!-- 名字 -->` 的几处（门口六位、三道题、实验小结）由 `npm run evidence` 从例子、编译器和实验结果现算，不手改。
- README 的插画（`docs/media/` 里的 door、crack、quiz、market、teapot、run、silence）不带字，两版共用；`door-*` 六个头像是从 door 里裁的。再画新的，拿 `teapot.webp` 和 `door.webp` 当画风和人物参考。
- 带字的图由 `npm run figures` 画，都有 `.phone` 窄版，README 用 `<picture>` 按屏宽换。图自带浅底和留白，深色主题下也是完整的一张。
- 演示 `demo.webp`、`demo.phone.webp` 是网页版的真实录屏（打开 `#spear`，删掉两句叫卖再逐字打回去）；网页改了样子就重录。
- 引用《逻辑哲学论》用 Ogden 1922 英译和 1921 德文原文（均在公共领域），不要凭记忆引。
- 语言现状（2026-12-28，第二十六轮）：换一种找法，一千多句里还能找出一两处读错，没有做到连着两轮干净，README 里照实写着。发现一处读错，先想它属于哪一类、另一种说法会不会走另一条路，把那一类放进大表里再改；知道而没有做的列在 docs/design.md 第 7 节。
- 对外说法要守住：受控语言加逻辑不是我们发明的（ACE、Logical English、GF 都在前面），见 docs/design.md 第 6 节。
- 实验数字只从 `bench/results/` 来，不手填。`bench/tasks.ts` 里 held 那组跑过之后，不为它改语言；要再改，就另出新题。
- 跑实验的密钥只从环境变量读，绝不写进仓库、日志或提交。
- 仓库 2026-12-28 起是**公开**的：提交之前想一想，密钥、私人信息、别的项目和单位的名字都不能进来。MIT 许可证。不发 npm，除非作者说要。
- 网页版在 https://jaspinxu.github.io/Tractatus/ ，改了 `src/`、`site/`、`examples/` 推上去就会自动更新（`.github/workflows/pages.yml`）。网址后面加 `#spear`、`#door`、`#memo`、`#expense`、`#loan`、`#fund`、`#refund`、`#release`、`#family` 直接打开那一篇，README 里链着，别改名。
- 仓库保持干净：不留过程文件和一次性脚本。配图浅色背景，不做暗色版本。
- 提交身份 `Zhaobin Xu <sea.xuo@gmail.com>`，加环境要求的 AI 署名行。

# AGENTS.md — Tractatus 接手指南

> 给接手的 AI agent 和开发者：先读这一份。和用户沟通用**中文**。细节在 `docs/`：
> - [docs/language.md](docs/language.md)：语言本身，编号命题，中英对照，例子都有测试
> - [docs/design.md](docs/design.md)：为什么这样设计、选了什么技术、不选什么、取舍
> - [docs/evidence.md](docs/evidence.md)：用真实模型做的实验和数字
> - [docs/history.md](docs/history.md)：每一轮做了什么、当时的决定

## 1. 这是什么

一门以逻辑为骨、以日常语言为表的语言：写起来像说话，每句话只有一个意思；中文和英文是同一套意思的两件外衣。
编译器读懂文字、找出规则之间的矛盾、回答问题并给出证明、照着文字去做事、在两种语言之间翻译而意思不变。

三条底线，改任何东西都不能破：
1. **不替作者选**：读得通的意思不止一个，就拒绝并列出每一种。绝不按优先级悄悄挑一个。
2. **说得出就译得出**：一种语言能说的，另一种也能，译完再读回来指纹相同。
3. **不误报**：报出来的矛盾都在引擎里真的撞过一次。

## 2. 开发

```bash
npm install
npm test                         # 全部测试（约 15 秒）
npm run typecheck
npm run build                    # dist/cli.js、dist/index.js、site/dist/
FUZZ=200000 node --test test/roundtrip.test.ts     # 随机造句的互译，跑久一点
WORLDS=20000 node --test test/exhaustive.test.ts   # 矛盾查找器对照穷举
node src/cli/main.ts check examples/refund-draft.tract
npm run site                     # 本地打开网页版
```

Node 直接跑 TypeScript（类型擦除），源码里不能用 enum、namespace、参数属性。运行时零依赖。

## 3. 代码地图

```
src/lang/   语言（不依赖 logic/，rules.ts 除外）
  text.ts        切词、断句；汉字一字一个记号
  grammar.ts     “全部读法”组合子：返回所有结果，绝不取第一个；支持左递归
  lexicon.ts     词典：定义、词形、跨语言对照（=）
  en.ts zh.ts    两种表层：文法（文字→AST）、定义句、呈现（AST→文字）
  types.ts       AST 和逻辑式的类型
  readings.ts    结构歧义：把一句话的每种读法展开成 AST
  elaborate.ts   AST→逻辑式：类型、指代、辖域、“不同的记号，不同的东西”
  canon.ts       逻辑式→最直白的 AST（列读法、写证明、翻译兜底）
  identity.ts    规范形和指纹
  compile.ts     一篇文字→Program；数读法、报错、呈现后再读一遍核对
  render.ts      整篇换语言
  traps.ts       易歧义的词（不可说词典）
  messages.ts    中英诊断文字
src/logic/
  rules.ts       意思→可执行的规则；什么不能断言
  world.ts       求值：分层 Datalog、半朴素迭代
  why.ts         证明、反证、把世界里的事说成话
  judge.ts       核一篇文字：矛盾、要求、问答、待办
  conflict.ts    规则之间的潜在矛盾；linear.ts 解不等式
  run.ts         接上工具去做
src/cli/  命令行      src/mcp/  MCP 服务      site/  网页版      skills/  给 agent 的技能
```

要改什么去哪里：加一种说法 → `en.ts` 和 `zh.ts` 同时改（文法和呈现都要），再往 `test/pairs.ts` 加一对；
加一个易歧义的词 → `traps.ts`；加一种结构歧义 → `readings.ts` + `test/refuse.test.ts`；改诊断文字 → `messages.ts`。

## 4. 约定

- 先写测试再写实现。改了文法一定跑一遍大的 `FUZZ`：人想不到的歧义它想得到。
- 注释和文档用中文；代码标识符、对外的英文文字用英文。诊断文字中英必须同时有。
- `docs/language.md`、README 里的 ```` ```tractatus ```` 例子由 `test/docs.test.ts` 核对；写错了测试会红。
- README 开头两段（中文、英文）是作者的原话，一个字都不要改。
- 引用《逻辑哲学论》用 Ogden 1922 英译和 1921 德文原文（均在公共领域），不要凭记忆引。
- 对外说法要守住：受控语言加逻辑不是我们发明的（ACE、Logical English、GF 都在前面），见 docs/design.md。
- 仓库是**私有**的，不要改成公开，不要发 npm，不要部署到公开网址。
- 仓库保持干净：不留过程文件和一次性脚本。配图浅色背景，不做暗色版本。
- 提交身份 `Zhaobin Xu <sea.xuo@gmail.com>`，加环境要求的 AI 署名行。

## 5. 当前状态

见 [docs/history.md](docs/history.md) 最上面一条。

# 证据

这门语言声称两件事：它的句子谁读都是一个意思；写清楚它不比写清楚别的更难。这里记着用真实模型做的两项实验。

数字由 `npm run evidence` 从 [`bench/results/`](../bench/results) 算出来，`test/evidence.test.ts` 核对没有过期。重跑：`node bench/read.ts`、`node bench/write.ts`（用哪些模型、怎么接，见 [`bench/models.ts`](../bench/models.ts)）。

## 一、同一条规则，大家读出来的是不是一个意思

**做法。** 挑了 19 条人们真会这么写的规则（退款、报销、发布、贷款、行李……），每条都有两种读法，答案正好相反。同一条规则准备三种写法：平时的写法，以及用 Tractatus 分别说出两种意思。模型看到的只有规则、几条事实和一个是非问题，不知道哪些规则有歧义，也没有人向它介绍过 Tractatus。中文的 Tractatus 由程序从英文译出。有三条规则在中文里没有同样的歧义，中文只有 16 条。

**结果。**

![每条规则，各家模型读成了哪一种](media/readings.zh.svg)

<!-- read-zh -->
每条规则都有两种读法，六个模型各读 3 遍。左边是人们平时的写法：中文 16 条里有 7 条、英文 19 条里有 10 条，被读成了不止一种意思；同一个模型读同一条规则，换一种语言，96 次里有 27 次读法就变了。右边把两种意思分别用 Tractatus 说出来，没有向模型介绍过这门语言：1260 次读对 1254 次（99.5%）。
<!-- / -->

<!-- cost-zh -->
含糊还费钱：在能报出用量的三个模型上，读平时的写法所写的 token 是读 Tractatus 的 7–11 倍，多出来的都是没有露面的思考。
<!-- / -->

<!-- read-table -->
| 模型 | 英文读对 | 中文读对 | 平时的写法：英文中途变过读法的 | 中文中途变过读法的 |
|---|---|---|---|---|
| Claude Haiku 5.5 | 112/114 | 93/96 | 3/19 条 | 2/16 条 |
| Claude Sonnet 5.6 | 114/114 | 96/96 | 4/19 条 | 1/16 条 |
| Gemini 4 Neon | 114/114 | 96/96 | 3/19 条 | 0/16 条 |
| DeepSeek Flash | 114/114 | 96/96 | 3/19 条 | 4/16 条 |
| DeepSeek V4 Pro | 114/114 | 96/96 | 3/19 条 | 4/16 条 |
| Qwen4 35B | 113/114 | 96/96 | 6/19 条 | 3/16 条 |
<!-- / -->

每条规则平均写多少 token（连同没有露面的思考；命令行工具不报这个数）：

<!-- cost-table -->
| 模型 | 平时的写法 | Tractatus | 倍数 |
|---|---|---|---|
| DeepSeek Flash | 525 | 46 | 11.4 |
| DeepSeek V4 Pro | 1430 | 192 | 7.5 |
| Qwen4 35B | 289 | 36 | 8.1 |
<!-- / -->

**怎么看这些数。**

- 平时的写法没有“读对”一说：两种读法都说得通，模型选哪一种，都会误解一半的作者。所以比的是“大家是不是读成同一种”，不是对错。
- 这些规则是专门挑出来的，不能推出“日常规则有一半是含糊的”。它说明的是：这类句子确实会被读成两样，而写的人往往察觉不到。
- 有些规则所有模型都读成同一种（比如 “within 30 days” 都算上第 30 天）。这是模型之间的默契，不是句子说清楚了；换一批读者就未必。
- Tractatus 读错的六次里，五次是同一个模型（Claude Haiku 5.5）读同一条关于“谁的经理”的规则，另一次是 Qwen4 35B 读那条先减后打折的价格。句子没有歧义，不保证读的人不会算错；所以真正做决定的是引擎，不是模型。
- 这是第二次跑。语言定稿时，有一条材料的中文说法变了（“有一个”改成“存在一个”），于是整个重跑；头一次是 1260 次读对 1255 次，结论一样。

<details>
<summary>全部规则、两种读法和各自的次数</summary>

<!-- read-rules -->
- **If all the checks have not passed, the release is blocked.**
  - 第一种：For every release, if not every check passes, then the release is blocked.
  - 第二种：For every release, if no check passes, then the release is blocked.
  - 读成第一种和第二种的次数：英文 15:3，中文 —
- **An order is refundable if it is damaged or late and the customer is a member.** 订单损坏或者延误，并且顾客是会员的，可以退款。
  - 第一种：If an order is damaged or (the order is late and the order's customer is a member), then the order is refundable.
  - 第二种：If (an order is damaged or the order is late) and the order's customer is a member, then the order is refundable.
  - 读成第一种和第二种的次数：英文 2:16，中文 0:18
- **The release is ready when every tester has signed a build.** 每个测试员都签署了一个构建，发布就算就绪。
  - 第一种：For every release, if every tester signs at least 1 build, then the release is ready.
  - 第二种：For every release, if there is a build that every tester signs, then the release is ready.
  - 读成第一种和第二种的次数：英文 18:0，中文 16:2
- **Orders can be returned within 30 days.** 订单 30 天以内可以退货。
  - 第一种：If an order's age is at most 30 days, then the order is returnable.
  - 第二种：If an order's age is less than 30 days, then the order is returnable.
  - 读成第一种和第二种的次数：英文 18:0，中文 18:0
- **Orders between 100 and 200 SGD are discounted.** 金额在 100 到 200 新元之间的订单打折。
  - 第一种：If an order's total is at least 100 SGD and the order's total is at most 200 SGD, then the order is discounted.
  - 第二种：If an order's total is more than 100 SGD and the order's total is less than 200 SGD, then the order is discounted.
  - 读成第一种和第二种的次数：英文 10:8，中文 12:6
- **Only members get free shipping.** 只有会员享受免运费。
  - 第一种：Every customer who is a member gets free shipping. No customer who is not a member gets free shipping.
  - 第二种：No customer who is not a member gets free shipping.
  - 读成第一种和第二种的次数：英文 0:18，中文 0:18
- **Notify the manager of every employee who is on leave.** 通知每位正在休假的员工的经理。
  - 第一种：If a person is on leave, then notify the person's manager.
  - 第二种：If a person's manager is on leave, then notify the person's manager.
  - 读成第一种和第二种的次数：英文 18:0，中文 18:0
- **If a customer refers a friend and they place an order, they earn the voucher.** 顾客推荐了朋友，他下了单，他就得到优惠券。
  - 第一种：If customer A refers customer B and B places an order, then A earns the voucher.
  - 第二种：If customer A refers customer B and B places an order, then B earns the voucher.
  - 读成第一种和第二种的次数：英文 15:3，中文 8:10
- **Members and students get the discount.** 会员和学生享受折扣。
  - 第一种：If a customer is a member or is a student, then the customer gets the discount.
  - 第二种：If a customer is a member and is a student, then the customer gets the discount.
  - 读成第一种和第二种的次数：英文 18:0，中文 18:0
- **Claims filed by 31 March 2026 are valid.** 2026 年 3 月 31 日前提交的申请有效。
  - 第一种：If a claim's filing date is on or before 2026-03-31, then the claim is valid.
  - 第二种：If a claim's filing date is before 2026-03-31, then the claim is valid.
  - 读成第一种和第二种的次数：英文 18:0，中文 5:13
- **Meals and taxis of up to 50 SGD are payable.** 餐费和车费 50 新元以内可报销。
  - 第一种：If a claim's meal cost is at most 50 SGD and the claim's taxi cost is at most 50 SGD, then the claim is payable.
  - 第二种：If a claim's meal cost + the claim's taxi cost is at most 50 SGD, then the claim is payable.
  - 读成第一种和第二种的次数：英文 15:3，中文 1:17
- **Forms that are not signed and stamped are rejected.** 没有签字和盖章的表格会被退回。
  - 第一种：If a form is not signed or is not stamped, then the form is rejected.
  - 第二种：If a form is not signed and is not stamped, then the form is rejected.
  - 读成第一种和第二种的次数：英文 18:0，中文 8:10
- **An order that uses the voucher or the coupon is allowed.** 使用代金券或优惠码的订单是允许的。
  - 第一种：If an order uses the voucher or uses the coupon, then the order is allowed.
  - 第二种：If an order uses the voucher or uses the coupon, then the order is allowed, unless the order uses the voucher and uses the coupon.
  - 读成第一种和第二种的次数：英文 18:0，中文 18:0
- **When a loan is overdue, its rate is the base rate increased by 10%.** 贷款逾期的，利率在基准利率上提高 10%。
  - 第一种：If a loan is overdue, then the loan's rate is 110% × the loan's base rate.
  - 第二种：If a loan is overdue, then the loan's rate is the loan's base rate + 10%.
  - 读成第一种和第二种的次数：英文 17:1，中文 18:0
- **The price is the total with 10 SGD and 10% taken off.** 实付是总额减 10 新元并打九折。
  - 第一种：Every order's price is 90% × (the order's total - 10 SGD).
  - 第二种：Every order's price is (90% × the order's total) - 10 SGD.
  - 读成第一种和第二种的次数：英文 4:14，中文 18:0
- **Passengers with two bags of up to 20 kilograms check in free.** 带两件不超过 20 公斤行李的旅客免费托运。
  - 第一种：For every passenger, if there are exactly 2 bags whose owner is the passenger and whose weight is at most 20 kilograms, then the passenger checks in free.
  - 第二种：For every passenger, if there are exactly 2 bags whose owner is the passenger and the sum of the weights of the bags whose owner is the passenger is at most 20 kilograms, then the passenger checks in free.
  - 读成第一种和第二种的次数：英文 18:0，中文 18:0
- **Secrets or config files without review are blocked.**
  - 第一种：If a file is a secret or (the file is a config file and the file is not reviewed), then the file is blocked.
  - 第二种：If (a file is a secret or the file is a config file) and the file is not reviewed, then the file is blocked.
  - 读成第一种和第二种的次数：英文 2:16，中文 —
- **Reports are due biweekly.**
  - 第一种：If a report's gap is at most 14 days, then the report is on time.
  - 第二种：If a report's gap is at most 4 days, then the report is on time.
  - 读成第一种和第二种的次数：英文 9:9，中文 —
- **Restart servers that are down or slow and in use.** 重启宕机或者卡顿并且在用的服务器。
  - 第一种：If a server is down or (the server is slow and the server is in use), then restart the server.
  - 第二种：If (a server is down or the server is slow) and the server is in use, then restart the server.
  - 读成第一种和第二种的次数：英文 6:12，中文 2:16
<!-- / -->

</details>

## 二、模型写不写得来

**做法。** 一段普通的规定，加上写它要用的词；模型只看过 [`skills/tractatus/SKILL.md`](../skills/tractatus/SKILL.md) 那一页，把规定写成规则。编译器报出的问题（读不懂、有歧义、规则打架）原样退给它改。写成之后，用没给它看过的案例来考：案例由引擎按它写的规则判，和标准答案比。对照组是同一个模型不写 Tractatus，直接读那段规定来判同样的案例。

题目分两组。**没见过的**六题写好之后，没有拿任何模型试过。那以后语言还补过，是因为请模型找茬、排表核对时发现了漏掉的读法，不是为了这几题；定稿以后才跑，只跑这一次，跑后没有再为它们改过语言。（更早起过一次头，发现语言还要补，就停了：没有产生结果，也没有看过任何一份草稿。）**开发用的**六题，我们看过模型在上面怎么失败，并据此改进过语言，分数会偏高，单列出来。

**没见过的六题：**

<!-- write-held -->
| 模型 | 一次写成 | 改过之后写成（至多改 4 次） | 写成且全部判对 | 对照：直接判断，全部判对 |
|---|---|---|---|---|
| Claude Haiku 5.5 | 0/12 | 8/12 | 7/12 | 12/12 |
| Claude Sonnet 5.6 | 9/12 | 12/12 | 12/12 | 12/12 |
| Gemini 4 Neon | 7/11 | 11/11 | 11/11 | 12/12 |
| DeepSeek Flash | 4/12 | 12/12 | 11/12 | 12/12 |
| DeepSeek V4 Pro | 4/12 | 11/12 | 10/12 | 12/12 |
| Qwen4 35B | 3/12 | 11/12 | 10/12 | 11/12 |
| **合计** | 27/71 | 65/71 | 61/71 | 71/72 |
<!-- / -->

**开发用的六题：**

<!-- write-dev -->
| 模型 | 一次写成 | 改过之后写成（至多改 4 次） | 写成且全部判对 | 对照：直接判断，全部判对 |
|---|---|---|---|---|
| Claude Haiku 5.5 | 3/12 | 10/12 | 8/12 | 12/12 |
| Claude Sonnet 5.6 | 8/12 | 12/12 | 12/12 | 12/12 |
| Gemini 4 Neon | 12/12 | 12/12 | 12/12 | 12/12 |
| DeepSeek Flash | 8/12 | 12/12 | 12/12 | 12/12 |
| DeepSeek V4 Pro | 5/12 | 11/12 | 7/12 | 12/12 |
| Qwen4 35B | 3/12 | 10/12 | 10/12 | 12/12 |
| **合计** | 39/72 | 67/72 | 61/72 | 72/72 |
<!-- / -->

**怎么看这些数。**

- <!-- decide-zh -->对照：让同样的模型不写 Tractatus，直接读规定判案例，72 份里有 71 份全对。<!-- / -->规定本身写得清楚、案例又不多时，好模型直接读就能判对。Tractatus 的用处不在这里多对几题，而在：同一份文字谁来判都一样；规则打架事先就知道；每个答案都说得出依据；规则和案例多起来，结果也不会飘。
- <!-- done-zh -->两组合起来，写成的 132 份里 122 份全部判对，没写成的 11 份被挡在门外，没有变成悄悄出错的规则。<!-- / -->
- 写成却判错的那 10 份，逐份看过。没有一句是被读错的，是写的人写错了：四份只写了不许做什么，没写能做什么；四份另造了一个词（“卡可以收到付款”“书可以是逾期的”），和案例里用的对不上；两份漏了一个条件，或者写反了。一句话只有一个意思，不等于写的就是该写的。
- 一次就写成的不到一半，多数要照着报错改一两次。写起来要学，这一条没有绕过去。
- 没见过的那组合计 71 份，不是 72 份：Gemini 有一次命令行工具中途退出，没有结果，也没有补跑。
- 每题只有十来个案例，“全部判对”不等于规则完全正确。

## 三、机器自己查的

模型实验之外，还有不靠模型、每次提交都跑的检查，见 [design.md 第 5 节](design.md#5-怎么知道它是对的)。

/**
 * 实验一的材料：人们真会这么写、而读的人会分成两派的规则。
 *
 * plain 是普通写法；a 和 b 是它的两种读法，用 Tractatus 写。case 是一个情形，question 在 a 之下答“是”，在 b 之下答“不是”，
 * 由引擎算出来（test/bench.test.ts 核对）。plain.zh 缺省，是因为中文这么写并没有歧义，或者说法不自然。
 */
export interface Sentence {
  id: string;
  /** 歧义在哪里。 */
  trap: string;
  words: string;
  plain: { en: string; zh?: string };
  a: string;
  b: string;
  case: string;
  question: string;
}

export const SENTENCES: Sentence[] = [
  {
    id: "checks", trap: "all … not",
    words: `A check is a kind of thing. = 检查是一种事物。
A release is a kind of thing. = 发布是一种事物。
A check can pass. = 检查可以通过。
A release can be blocked. = 发布可以是被拦下的。`,
    plain: { en: "If all the checks have not passed, the release is blocked." },
    a: "For every release, if not every check passes, then the release is blocked.",
    b: "For every release, if no check passes, then the release is blocked.",
    case: "Unit and Lint are checks. R1 is a release. Unit passes. Lint does not pass.",
    question: "Is R1 blocked?",
  },
  {
    id: "damaged", trap: "A or B and C",
    words: `A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
An order has a customer. = 订单有顾客。
A customer can be a member. = 顾客可以是会员。
An order can be damaged. = 订单可以是损坏的。
An order can be late. = 订单可以延误。
An order can be refundable. = 订单可以是可退款的。`,
    plain: { en: "An order is refundable if it is damaged or late and the customer is a member.", zh: "订单损坏或者延误，并且顾客是会员的，可以退款。" },
    a: "If an order is damaged or (the order is late and the order's customer is a member), then the order is refundable.",
    b: "If (an order is damaged or the order is late) and the order's customer is a member, then the order is refundable.",
    case: "Ann is a customer. O1 is an order. O1's customer is Ann. O1 is damaged. O1 is not late. Ann is not a member.",
    question: "Is O1 refundable?",
  },
  {
    id: "builds", trap: "every … a",
    words: `A tester is a kind of thing. = 测试员是一种事物。
A build is a kind of thing. = 构建是一种事物。
A release is a kind of thing. = 发布是一种事物。
A tester can sign a build. = 测试员可以签署构建。
A release can be ready. = 发布可以是就绪的。`,
    plain: { en: "The release is ready when every tester has signed a build.", zh: "每个测试员都签署了一个构建，发布就算就绪。" },
    a: "For every release, if every tester signs at least 1 build, then the release is ready.",
    b: "For every release, if there is a build that every tester signs, then the release is ready.",
    case: "Ann and Bob are testers. B1 and B2 are builds. R1 is a release. Ann signs B1. Bob signs B2.",
    question: "Is R1 ready?",
  },
  {
    id: "within", trap: "within",
    words: `An order is a kind of thing. = 订单是一种事物。
An order has an age in days. = 订单有账龄，以天计。
An order can be returnable. = 订单可以是可退货的。`,
    plain: { en: "Orders can be returned within 30 days.", zh: "订单 30 天以内可以退货。" },
    a: "If an order's age is at most 30 days, then the order is returnable.",
    b: "If an order's age is less than 30 days, then the order is returnable.",
    case: "O1 is an order. O1's age is 30 days.",
    question: "Is O1 returnable?",
  },
  {
    id: "between", trap: "between",
    words: `An order is a kind of thing. = 订单是一种事物。
SGD is a unit. = 新元是一种单位。
An order has a total in SGD. = 订单有总额，以新元计。
An order can be discounted. = 订单可以是打折的。`,
    plain: { en: "Orders between 100 and 200 SGD are discounted.", zh: "金额在 100 到 200 新元之间的订单打折。" },
    a: "If an order's total is at least 100 SGD and the order's total is at most 200 SGD, then the order is discounted.",
    b: "If an order's total is more than 100 SGD and the order's total is less than 200 SGD, then the order is discounted.",
    case: "O1 is an order. O1's total is 200 SGD.",
    question: "Is O1 discounted?",
  },
  {
    id: "only", trap: "only",
    words: `A customer is a kind of thing. = 顾客是一种事物。
A customer can be a member. = 顾客可以是会员。
A customer can get free shipping. = 顾客可以享受免运费。`,
    plain: { en: "Only members get free shipping.", zh: "只有会员享受免运费。" },
    a: "Every customer who is a member gets free shipping. No customer who is not a member gets free shipping.",
    b: "No customer who is not a member gets free shipping.",
    case: "Ann is a customer. Ann is a member.",
    question: "Does Ann get free shipping?",
  },
  {
    id: "leave", trap: "the X of the Y who …",
    words: `A person is a kind of thing. = 人员是一种事物。
A person has a manager, which is a person. = 人员有经理，是人员。
A person can be on leave. = 人员可以是休假的。
You can notify a person. = 你可以通知人员。`,
    plain: { en: "Notify the manager of every employee who is on leave.", zh: "通知每位正在休假的员工的经理。" },
    a: "If a person is on leave, then notify the person's manager.",
    b: "If a person's manager is on leave, then notify the person's manager.",
    case: "Ann, Bob and Cy are people. Ann's manager is Bob. Bob's manager is Cy. Cy's manager is Cy. Ann is on leave. Bob is not on leave. Cy is not on leave.",
    question: "Do you notify Bob?",
  },
  {
    id: "voucher", trap: "a pronoun",
    words: `A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
A customer can refer a customer. = 顾客可以推荐顾客。
A customer can place an order. = 顾客可以提交订单。
A customer can earn the voucher. = 顾客可以得到优惠券。`,
    plain: { en: "If a customer refers a friend and they place an order, they earn the voucher.", zh: "顾客推荐了朋友，他下了单，他就得到优惠券。" },
    a: "If customer A refers customer B and B places an order, then A earns the voucher.",
    b: "If customer A refers customer B and B places an order, then B earns the voucher.",
    case: "Ann and Bob are customers. O1 is an order. Ann refers Bob. Bob places O1.",
    question: "Does Ann earn the voucher?",
  },
  {
    id: "students", trap: "A and B",
    words: `A customer is a kind of thing. = 顾客是一种事物。
A customer can be a member. = 顾客可以是会员。
A customer can be a student. = 顾客可以是学生。
A customer can get the discount. = 顾客可以享受折扣。`,
    plain: { en: "Members and students get the discount.", zh: "会员和学生享受折扣。" },
    a: "If a customer is a member or is a student, then the customer gets the discount.",
    b: "If a customer is a member and is a student, then the customer gets the discount.",
    case: "Ann is a customer. Ann is a member. Ann is not a student.",
    question: "Does Ann get the discount?",
  },
  {
    id: "deadline", trap: "by a date",
    words: `A claim is a kind of thing. = 申请是一种事物。
A claim has a filing date, which is a date. = 申请有提交日期，是日期。
A claim can be valid. = 申请可以是有效的。`,
    plain: { en: "Claims filed by 31 March 2026 are valid.", zh: "2026 年 3 月 31 日前提交的申请有效。" },
    a: "If a claim's filing date is on or before 2026-03-31, then the claim is valid.",
    b: "If a claim's filing date is before 2026-03-31, then the claim is valid.",
    case: "C1 is a claim. C1's filing date is 2026-03-31.",
    question: "Is C1 valid?",
  },
  {
    id: "meals", trap: "A and B up to N",
    words: `A claim is a kind of thing. = 报销单是一种事物。
SGD is a unit. = 新元是一种单位。
A claim has a meal cost in SGD. = 报销单有餐费，以新元计。
A claim has a taxi cost in SGD. = 报销单有车费，以新元计。
A claim can be payable. = 报销单可以是可报销的。`,
    plain: { en: "Meals and taxis of up to 50 SGD are payable.", zh: "餐费和车费 50 新元以内可报销。" },
    a: "If a claim's meal cost is at most 50 SGD and the claim's taxi cost is at most 50 SGD, then the claim is payable.",
    b: "If a claim's meal cost + the claim's taxi cost is at most 50 SGD, then the claim is payable.",
    case: "C1 is a claim. C1's meal cost is 40 SGD. C1's taxi cost is 30 SGD.",
    question: "Is C1 payable?",
  },
  {
    id: "signed", trap: "not A and B",
    words: `A form is a kind of thing. = 表格是一种事物。
A form can be signed. = 表格可以是签字的。
A form can be stamped. = 表格可以是盖章的。
A form can be rejected. = 表格可以是退回的。`,
    plain: { en: "Forms that are not signed and stamped are rejected.", zh: "没有签字和盖章的表格会被退回。" },
    a: "If a form is not signed or is not stamped, then the form is rejected.",
    b: "If a form is not signed and is not stamped, then the form is rejected.",
    case: "F1 is a form. F1 is signed. F1 is not stamped.",
    question: "Is F1 rejected?",
  },
  {
    id: "codes", trap: "A or B",
    words: `An order is a kind of thing. = 订单是一种事物。
An order can use the voucher. = 订单可以使用代金券。
An order can use the coupon. = 订单可以使用优惠码。
An order can be allowed. = 订单可以是允许的。`,
    plain: { en: "An order that uses the voucher or the coupon is allowed.", zh: "使用代金券或优惠码的订单是允许的。" },
    a: "If an order uses the voucher or uses the coupon, then the order is allowed.",
    b: "If an order uses the voucher or uses the coupon, then the order is allowed, unless the order uses the voucher and uses the coupon.",
    case: "O1 is an order. O1 uses the voucher. O1 uses the coupon.",
    question: "Is O1 allowed?",
  },
  {
    id: "rate", trap: "by N%",
    words: `A loan is a kind of thing. = 贷款是一种事物。
A loan has a rate in percent. = 贷款有利率，以百分比计。
A loan has a base rate in percent. = 贷款有基准利率，以百分比计。
A loan can be overdue. = 贷款可以逾期。`,
    plain: { en: "When a loan is overdue, its rate is the base rate increased by 10%.", zh: "贷款逾期的，利率在基准利率上提高 10%。" },
    a: "If a loan is overdue, then the loan's rate is 110% × the loan's base rate.",
    b: "If a loan is overdue, then the loan's rate is the loan's base rate + 10%.",
    case: "L1 is a loan. L1's base rate is 20%. L1 is overdue.",
    question: "Is L1's rate 22%?",
  },
  {
    id: "price", trap: "A and N%",
    words: `An order is a kind of thing. = 订单是一种事物。
SGD is a unit. = 新元是一种单位。
An order has a total in SGD. = 订单有总额，以新元计。
An order has a price in SGD. = 订单有实付，以新元计。`,
    plain: { en: "The price is the total with 10 SGD and 10% taken off.", zh: "实付是总额减 10 新元并打九折。" },
    a: "Every order's price is 90% × (the order's total - 10 SGD).",
    b: "Every order's price is (90% × the order's total) - 10 SGD.",
    case: "O1 is an order. O1's total is 100 SGD.",
    question: "Is O1's price 81 SGD?",
  },
  {
    id: "bags", trap: "two bags up to N",
    words: `A passenger is a kind of thing. = 旅客是一种事物。
A bag is a kind of thing. = 行李是一种事物。
A kilogram is a unit. = 公斤是一种单位。
A bag has an owner, which is a passenger. = 行李有主人，是旅客。
A bag has a weight in kilograms. = 行李有重量，以公斤计。
A passenger can check in free. = 旅客可以免费托运。`,
    plain: { en: "Passengers with two bags of up to 20 kilograms check in free.", zh: "带两件不超过 20 公斤行李的旅客免费托运。" },
    a: "For every passenger, if there are exactly 2 bags whose owner is the passenger and whose weight is at most 20 kilograms, then the passenger checks in free.",
    b: "For every passenger, if there are exactly 2 bags whose owner is the passenger and the sum of the weights of the bags whose owner is the passenger is at most 20 kilograms, then the passenger checks in free.",
    case: "Ann is a passenger. Red and Blue are bags. Red's owner is Ann. Blue's owner is Ann. Red's weight is 15 kilograms. Blue's weight is 15 kilograms.",
    question: "Does Ann check in free?",
  },
  {
    id: "secrets", trap: "A or B without C",
    words: `A file is a kind of thing. = 文件是一种事物。
A file can be a secret. = 文件可以是密钥。
A file can be a config file. = 文件可以是「配置文件」。
A file can be reviewed. = 文件可以是审核过的。
A file can be blocked. = 文件可以是禁止提交的。`,
    plain: { en: "Secrets or config files without review are blocked." },
    a: "If a file is a secret or (the file is a config file and the file is not reviewed), then the file is blocked.",
    b: "If (a file is a secret or the file is a config file) and the file is not reviewed, then the file is blocked.",
    case: "Key is a file. Key is a secret. Key is reviewed. Key is not a config file.",
    question: "Is Key blocked?",
  },
  {
    id: "biweekly", trap: "biweekly",
    words: `A report is a kind of thing. = 报告是一种事物。
A report has a gap in days. = 报告有间隔，以天计。
A report can be on time. = 报告可以是准时的。`,
    plain: { en: "Reports are due biweekly." },
    a: "If a report's gap is at most 14 days, then the report is on time.",
    b: "If a report's gap is at most 4 days, then the report is on time.",
    case: "R1 is a report. R1's gap is 10 days.",
    question: "Is R1 on time?",
  },
  {
    id: "logs", trap: "every N … or",
    words: `A server is a kind of thing. = 服务器是一种事物。
A server can be down. = 服务器可以宕机。
A server can be slow. = 服务器可以卡顿。
A server can be in use. = 服务器可以是在用的。
You can restart a server. = 你可以重启服务器。`,
    plain: { en: "Restart servers that are down or slow and in use.", zh: "重启宕机或者卡顿并且在用的服务器。" },
    a: "If a server is down or (the server is slow and the server is in use), then restart the server.",
    b: "If (a server is down or the server is slow) and the server is in use, then restart the server.",
    case: "S1 is a server. S1 is down. S1 is not slow. S1 is not in use.",
    question: "Do you restart S1?",
  },
];

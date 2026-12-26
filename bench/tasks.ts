/**
 * 实验二的材料：一段普通的规定，和写它要用的词。模型只负责写规则。
 * rules 是参考写法，只用来算标准答案；cases 和 questions 不给模型看。
 *
 * 分两组。dev：看过模型在上面怎么失败，并据此改进过语言和说明，所以分数会偏高。
 * held：语言定下来之后才写的，在它上面跑出来的数才算数；跑过之后不再为它改语言。
 */
export interface Task {
  id: string;
  set: 'dev' | 'held';
  lang: 'en' | 'zh';
  words: string;
  policy: string;
  rules: string;
  cases: string;
  questions: string[];
}

export const TASKS: Task[] = [
  {
    id: 'refunds', set: 'dev', lang: 'en',
    words: `A customer is a kind of thing.
An order is a kind of thing.
SGD is a unit.
A customer can be a member.
An order has a customer.
An order has a total in SGD.
An order has an age in days.
An order can be damaged.
An order can be a final sale.
An order can be refundable.
You can refund an order.`,
    policy: 'Customers can get their money back in the first 30 days, counting the 30th. Members have 60 days instead. A damaged order can always be refunded, however old it is. Final sales are never refundable, except when they are damaged. Pay out every refund that is due.',
    rules: `If an order's age is at most 30 days, then the order is refundable, unless the order is a final sale.
If an order's customer is a member and the order's age is at most 60 days, then the order is refundable, unless the order is a final sale.
Every order that is damaged is refundable.
If an order is refundable, then refund the order.`,
    cases: `Ann and Bob are customers. Ann is a member.
O1, O2, O3, O4, O5, O6 and O7 are orders.
O1's customer is Bob. O1's age is 30 days. O1's total is 10 SGD.
O2's customer is Bob. O2's age is 31 days. O2's total is 10 SGD.
O3's customer is Ann. O3's age is 60 days. O3's total is 10 SGD.
O4's customer is Ann. O4's age is 61 days. O4's total is 10 SGD.
O5's customer is Bob. O5's age is 400 days. O5's total is 10 SGD. O5 is damaged.
O6's customer is Ann. O6's age is 2 days. O6's total is 10 SGD. O6 is a final sale.
O7's customer is Bob. O7's age is 2 days. O7's total is 10 SGD. O7 is a final sale. O7 is damaged.`,
    questions: ['Is O1 refundable?', 'Is O2 refundable?', 'Is O3 refundable?', 'Is O4 refundable?', 'Is O5 refundable?', 'Is O6 refundable?', 'Is O7 refundable?', 'Do you refund O5?', 'Do you refund O6?'],
  },
  {
    id: 'loans', set: 'dev', lang: 'zh',
    words: `申请人是一种事物。
贷款是一种事物。
新元是一种单位。
贷款有申请人。
贷款有金额，以新元计。
申请人有月收入，以新元计。
申请人有月还款，以新元计。
申请人可以是本地居民。
贷款可以有担保人，是申请人。
贷款可以是获批的。
贷款可以是要复核的。
你可以发放贷款。
你可以把贷款转交人工。`,
    policy: '每笔贷款先看负担：申请人的月还款不能超过月收入的 55%，贷款金额不能超过月收入的 6 倍，正好等于也可以。负担没问题的，申请人是本地居民就获批；申请人不是本地居民，但有担保人而且担保人是本地居民，也获批。超过 30000 新元的一律不自动获批，负担没问题的话要复核。获批的就发放，要复核的转交人工。',
    rules: `如果某贷款的申请人的月还款不超过该贷款的申请人的月收入的 55%，且该贷款的金额不超过 6 × 该贷款的申请人的月收入，且该贷款的金额不超过 30000 新元，且该贷款的申请人是本地居民，则该贷款是获批的。
如果某贷款的申请人的月还款不超过该贷款的申请人的月收入的 55%，且该贷款的金额不超过 6 × 该贷款的申请人的月收入，且该贷款的金额不超过 30000 新元，且该贷款有担保人，且该贷款的担保人是本地居民，则该贷款是获批的。
如果某贷款的申请人的月还款不超过该贷款的申请人的月收入的 55%，且该贷款的金额不超过 6 × 该贷款的申请人的月收入，且该贷款的金额超过 30000 新元，则该贷款是要复核的。
如果某贷款是获批的，则发放该贷款。
如果某贷款是要复核的，则把该贷款转交人工。`,
    cases: `陈晨、林岚、小雷是申请人。
陈晨是本地居民。陈晨的月收入是 6000 新元。陈晨的月还款是 3300 新元。
林岚的月收入是 5000 新元。林岚的月还款是 3000 新元。林岚是本地居民。
小雷的月收入是 4000 新元。小雷的月还款是 500 新元。
L1、L2、L3、L4、L5、L6 是贷款。
L1 的申请人是陈晨。L1 的金额是 30000 新元。
L2 的申请人是陈晨。L2 的金额是 36000 新元。
L3 的申请人是林岚。L3 的金额是 1000 新元。
L4 的申请人是小雷。L4 的金额是 20000 新元。
L5 的申请人是小雷。L5 的金额是 20000 新元。L5 的担保人是陈晨。
L6 的申请人是陈晨。L6 的金额是 36001 新元。`,
    questions: ['L1 是获批的吗？', 'L2 是获批的吗？', 'L2 是要复核的吗？', 'L3 是获批的吗？', 'L4 是获批的吗？', 'L5 是获批的吗？', 'L6 是要复核的吗？', '你发放 L1 吗？', '你把 L2 转交人工吗？'],
  },
  {
    id: 'merge', set: 'dev', lang: 'en',
    words: `A change is a kind of thing.
A file is a kind of thing.
A person is a kind of thing.
A line is a unit.
A change has an author, which is a person.
A change has a size in lines.
A change can touch a file.
A change can pass the tests.
A change can be ready.
A person can approve a change.
A person can be a maintainer.
A file can be a secret.
You can merge a change.
You can ask a person about a change.`,
    policy: 'A change is ready once it passes the tests and somebody other than its author has approved it. Changes of more than 400 lines need two approvals from people other than the author. Nothing that touches a secret file is ever ready, whoever approved it. Merge what is ready. When a change passes the tests but is not ready, ask its author about it.',
    rules: `If a change passes the tests and the change's size is at most 400 lines and at least 1 person who is not the change's author approves the change, then the change is ready, unless the change touches at least 1 file that is a secret.
If a change passes the tests and the change's size is more than 400 lines and at least 2 people who are not the change's author approve the change, then the change is ready, unless the change touches at least 1 file that is a secret.
If a change is ready, then merge the change.
If a change passes the tests and the change is not ready, then ask the change's author about the change.`,
    cases: `Mei, Omar and Lin are people.
Keys and Readme are files. Keys is a secret.
C1, C2, C3, C4, C5, C6 and C7 are changes.
C1's author is Mei. C1's size is 10 lines. C1 passes the tests. Omar approves C1. C1 touches Readme.
C2's author is Mei. C2's size is 10 lines. C2 passes the tests. Mei approves C2.
C3's author is Mei. C3's size is 401 lines. C3 passes the tests. Omar approves C3. Mei approves C3.
C4's author is Mei. C4's size is 900 lines. C4 passes the tests. Omar approves C4. Lin approves C4.
C5's author is Omar. C5's size is 10 lines. C5 passes the tests. Lin approves C5. C5 touches Keys.
C6's author is Lin. C6's size is 10 lines. Mei approves C6.
C7's author is Lin. C7's size is 400 lines. C7 passes the tests. Mei approves C7.`,
    questions: ['Is C1 ready?', 'Is C2 ready?', 'Is C3 ready?', 'Is C4 ready?', 'Is C5 ready?', 'Is C6 ready?', 'Is C7 ready?', 'Do you merge C4?', 'Do you ask Mei about C2?', 'Do you ask Lin about C6?', 'Do you ask Omar about C5?'],
  },
  {
    id: 'library', set: 'dev', lang: 'en',
    words: `A reader is a kind of thing.
A book is a kind of thing.
SGD is a unit.
A reader can borrow a book.
A reader can be a student.
A reader can be over the limit.
A reader can be blocked.
A book has a delay in days.
A book has a fine in SGD.
A book can be rare.
You can remind a reader.`,
    policy: 'The delay of a book is the number of days it is overdue. The fine is 0.20 SGD for each day of delay, but never more than 10 SGD. Students may have at most 8 books at once and everyone else at most 5; a reader with more than that is over the limit. A reader who is over the limit, or whose fines add up to more than 15 SGD, is blocked. Remind every reader who has a book that is overdue.',
    rules: `If a book's delay is at most 50 days, then the book's fine is 0.2 SGD × (the book's delay / 1 day).
If a book's delay is more than 50 days, then the book's fine is 10 SGD.
If a reader is a student and the reader borrows more than 8 books, then the reader is over the limit.
If a reader is not a student and the reader borrows more than 5 books, then the reader is over the limit.
Every reader who is over the limit is blocked.
If the sum of the fines of the books that a reader borrows is more than 15 SGD, then the reader is blocked.
If a reader borrows a book and the book's delay is more than 0 days, then remind the reader.`,
    cases: `Ann, Bob, Cy and Dee are readers. Ann is a student.
A1, A2, A3, A4, A5, A6, B1, B2, B3, B4, B5, B6, C1, C2 and D1 are books.
Ann borrows A1. Ann borrows A2. Ann borrows A3. Ann borrows A4. Ann borrows A5. Ann borrows A6.
Bob borrows B1. Bob borrows B2. Bob borrows B3. Bob borrows B4. Bob borrows B5. Bob borrows B6.
Cy borrows C1. Cy borrows C2. Dee borrows D1.
A1's delay is 0 days. A2's delay is 0 days. A3's delay is 0 days. A4's delay is 0 days. A5's delay is 0 days. A6's delay is 0 days.
B1's delay is 0 days. B2's delay is 0 days. B3's delay is 0 days. B4's delay is 0 days. B5's delay is 0 days. B6's delay is 0 days.
C1's delay is 60 days. C2's delay is 30 days. D1's delay is 75 days.`,
    questions: ['Is Ann over the limit?', 'Is Bob over the limit?', 'Is Bob blocked?', 'Is Cy blocked?', 'Is Dee blocked?', "Is C1's fine 10 SGD?", "Is C2's fine 6 SGD?", "Is A1's fine 0 SGD?", 'Do you remind Dee?', 'Do you remind Bob?'],
  },
  {
    id: 'claims', set: 'dev', lang: 'en',
    words: `A claim is a kind of thing.
SGD is a unit.
A claim has a loss in SGD.
A claim has a deductible in SGD.
A claim has a cover in SGD.
A claim has a payout in SGD.
A claim has a delay in days.
A claim can be late.
A claim can be excused.
You can pay a claim.
You can close a claim.`,
    policy: 'The delay is the number of days between the loss and the report. A claim reported after more than 14 days is late, unless it is excused. A late claim pays nothing. Otherwise the payout is the loss minus the deductible; it is never negative and never more than the cover. Pay every claim with a payout, and close the ones that pay nothing.',
    rules: `If a claim's delay is more than 14 days, then the claim is late, unless the claim is excused.
If a claim is late, then the claim's payout is 0 SGD.
If a claim is not late and the claim's loss is at most the claim's deductible, then the claim's payout is 0 SGD.
If a claim is not late and the claim's loss is more than the claim's deductible and the claim's loss - the claim's deductible is at most the claim's cover, then the claim's payout is the claim's loss - the claim's deductible.
If a claim is not late and the claim's loss is more than the claim's deductible and the claim's loss - the claim's deductible is more than the claim's cover, then the claim's payout is the claim's cover.
If a claim's payout is more than 0 SGD, then pay the claim.
If a claim's payout is 0 SGD, then close the claim.`,
    cases: `K1, K2, K3, K4 and K5 are claims.
K1's loss is 1000 SGD. K1's deductible is 200 SGD. K1's cover is 5000 SGD. K1's delay is 14 days.
K2's loss is 9000 SGD. K2's deductible is 200 SGD. K2's cover is 5000 SGD. K2's delay is 2 days.
K3's loss is 150 SGD. K3's deductible is 200 SGD. K3's cover is 5000 SGD. K3's delay is 2 days.
K4's loss is 1000 SGD. K4's deductible is 200 SGD. K4's cover is 5000 SGD. K4's delay is 15 days.
K5's loss is 1000 SGD. K5's deductible is 200 SGD. K5's cover is 5000 SGD. K5's delay is 15 days. K5 is excused.`,
    questions: ["Is K1's payout 800 SGD?", "Is K2's payout 5000 SGD?", "Is K3's payout 0 SGD?", "Is K4's payout 0 SGD?", "Is K5's payout 800 SGD?", 'Is K1 late?', 'Is K5 late?', 'Do you pay K2?', 'Do you close K3?', 'Do you pay K4?'],
  },
  {
    id: 'access', set: 'dev', lang: 'zh',
    words: `人员是一种事物。
部门是一种事物。
文档是一种事物。
人员有部门。
文档有部门。
人员可以是主管。
人员可以是外包。
文档可以是机密的。
人员可以查看文档。
人员可以编辑文档。
你可以通知人员。`,
    policy: '每个人都能查看和编辑本部门的文档。主管还能查看别的部门的文档，但不能编辑。外包人员只能查看，任何文档都不能编辑，机密文档连看也不行。',
    rules: `如果某人员的部门是某文档的部门，则该人员查看该文档，除非该人员是外包，且该文档是机密的。
如果某人员是主管，则该人员查看每个文档，除非该人员是外包。
如果某人员的部门是某文档的部门，则该人员编辑该文档，除非该人员是外包。`,
    cases: `小梅、小欧、小林是人员。财务、研发是部门。
账本、代码、密钥是文档。
小梅的部门是财务。小梅是主管。
小欧的部门是研发。
小林的部门是研发。小林是外包。
账本的部门是财务。代码的部门是研发。密钥的部门是研发。密钥是机密的。`,
    questions: ['小梅查看代码吗？', '小梅编辑代码吗？', '小梅编辑账本吗？', '小欧查看代码吗？', '小欧编辑密钥吗？', '小欧查看账本吗？', '小林查看代码吗？', '小林编辑代码吗？', '小林查看密钥吗？'],
  },
  {
    id: 'parking', set: 'held', lang: 'en',
    words: `A car is a kind of thing.
SGD is a unit.
A car can be a resident car.
A car can be electric.
A car can be reported.
A car has a stay in hours.
A car has a fee in SGD.
You can charge a car.
You can tow a car.`,
    policy: 'The first hour is free for everybody. After that the fee is 2 SGD for each hour of the whole stay, first hour included, and it never exceeds 20 SGD. Electric cars pay half of that. Resident cars pay nothing, however long they stay. Charge every car that has something to pay. A car that stays longer than 72 hours is reported, unless it is a resident car, and reported cars are towed.',
    rules: `If a car is a resident car, then the car's fee is 0 SGD.
If a car is not a resident car and the car's stay is at most 1 hour, then the car's fee is 0 SGD.
If a car is not a resident car and the car is not electric and the car's stay is more than 1 hour and the car's stay is at most 10 hours, then the car's fee is 2 SGD per hour × the car's stay.
If a car is not a resident car and the car is not electric and the car's stay is more than 10 hours, then the car's fee is 20 SGD.
If a car is not a resident car and the car is electric and the car's stay is more than 1 hour and the car's stay is at most 10 hours, then the car's fee is 1 SGD per hour × the car's stay.
If a car is not a resident car and the car is electric and the car's stay is more than 10 hours, then the car's fee is 10 SGD.
If a car's fee is more than 0 SGD, then charge the car.
If a car's stay is more than 72 hours, then the car is reported, unless the car is a resident car.
If a car is reported, then tow the car.`,
    cases: `P1, P2, P3, P4, P5, P6 and P7 are cars.
P1's stay is 1 hour. P2's stay is 3 hours. P3's stay is 30 hours. P4's stay is 3 hours. P4 is electric.
P5's stay is 100 hours. P5 is a resident car. P6's stay is 73 hours. P6 is electric. P7's stay is 72 hours.`,
    questions: ["Is P1's fee 0 SGD?", "Is P2's fee 6 SGD?", "Is P3's fee 20 SGD?", "Is P4's fee 3 SGD?", "Is P5's fee 0 SGD?", "Is P6's fee 10 SGD?", 'Do you charge P1?', 'Do you charge P7?', 'Is P5 reported?', 'Do you tow P6?', 'Do you tow P7?'],
  },
  {
    id: 'exams', set: 'held', lang: 'zh',
    words: `学生是一种事物。
学生有平时成绩，是数字。
学生有考试成绩，是数字。
学生有总评，是数字。
学生有缺课，以天计。
学生可以是缺考的。
学生可以是及格的。
学生可以是优秀的。
你可以安排学生补考。
你可以约谈学生。`,
    policy: '总评由平时成绩的 40% 加考试成绩的 60% 得出；缺考的学生总评记 0 分。总评不低于 60 分就算及格，不低于 90 分并且缺课不超过 2 天的算优秀。不及格的学生都要安排补考，但缺课超过 10 天的不安排补考，改为约谈。',
    rules: `如果某学生不是缺考的，则该学生的总评是（该学生的平时成绩的 40%）+（该学生的考试成绩的 60%）。
如果某学生是缺考的，则该学生的总评是 0。
如果某学生的总评不低于 60，则该学生是及格的。
如果某学生的总评不低于 90，且该学生的缺课不超过 2 天，则该学生是优秀的。
如果某学生不是及格的，且该学生的缺课不超过 10 天，则安排该学生补考。
如果某学生不是及格的，且该学生的缺课超过 10 天，则约谈该学生。`,
    cases: `小赵、小钱、小孙、小李、小周、小吴是学生。
小赵的平时成绩是 60。小赵的考试成绩是 60。小赵的缺课是 0 天。
小钱的平时成绩是 100。小钱的考试成绩是 90。小钱的缺课是 2 天。
小孙的平时成绩是 100。小孙的考试成绩是 90。小孙的缺课是 3 天。
小李的平时成绩是 100。小李的考试成绩是 30。小李的缺课是 1 天。
小周的平时成绩是 90。小周的考试成绩是 95。小周的缺课是 11 天。小周是缺考的。
小吴的平时成绩是 50。小吴的考试成绩是 60。小吴的缺课是 10 天。`,
    questions: ['小赵是及格的吗？', '小钱是优秀的吗？', '小孙是优秀的吗？', '小孙是及格的吗？', '小李是及格的吗？', '小周的总评是 0 吗？', '你安排小李补考吗？', '你安排小周补考吗？', '你约谈小周吗？', '你安排小吴补考吗？', '你约谈小吴吗？'],
  },
  {
    id: 'expenses', set: 'held', lang: 'zh',
    words: `员工是一种事物。
报销单是一种事物。
新元是一种单位。
报销单有申请人，是员工。
报销单有金额，以新元计。
报销单有天数，以天计。
报销单可以有发票号，是文本。
报销单可以是合规的。
报销单可以是超标的。
员工可以是经理。
员工可以批准报销单。
你可以支付报销单。
你可以退回报销单。`,
    policy: '没有发票号的报销单一律不合规。出差每天的标准是 80 新元，经理是每天 120 新元；金额超过标准乘以天数的算超标，正好等于不算。不超标的，有发票就合规；超标的，除了有发票，还要有申请人以外的至少一位经理批准才合规。合规的支付，不合规的退回。',
    rules: `如果某报销单的申请人不是经理，且该报销单的金额超过每天 80 新元 × 该报销单的天数，则该报销单是超标的。
如果某报销单的申请人是经理，且该报销单的金额超过每天 120 新元 × 该报销单的天数，则该报销单是超标的。
如果某报销单有发票号，且该报销单不是超标的，则该报销单是合规的。
如果某报销单有发票号，且该报销单是超标的，且至少 1 个是经理且不是该报销单的申请人的员工批准该报销单，则该报销单是合规的。
如果某报销单是合规的，则支付该报销单。
如果某报销单不是合规的，则退回该报销单。`,
    cases: `老王、老张、小何、小郑是员工。老王是经理。老张是经理。
B1、B2、B3、B4、B5、B6、B7 是报销单。
B1 的申请人是小何。B1 的金额是 240 新元。B1 的天数是 3 天。B1 的发票号是“F1”。
B2 的申请人是小何。B2 的金额是 241 新元。B2 的天数是 3 天。B2 的发票号是“F2”。
B3 的申请人是小何。B3 的金额是 300 新元。B3 的天数是 3 天。B3 的发票号是“F3”。老王批准 B3。
B4 的申请人是老王。B4 的金额是 300 新元。B4 的天数是 3 天。B4 的发票号是“F4”。
B5 的申请人是老王。B5 的金额是 500 新元。B5 的天数是 3 天。B5 的发票号是“F5”。老王批准 B5。
B6 的申请人是小郑。B6 的金额是 10 新元。B6 的天数是 1 天。
B7 的申请人是小郑。B7 的金额是 900 新元。B7 的天数是 2 天。B7 的发票号是“F7”。小何批准 B7。`,
    questions: ['B1 是超标的吗？', 'B2 是超标的吗？', 'B2 是合规的吗？', 'B3 是合规的吗？', 'B4 是超标的吗？', 'B4 是合规的吗？', 'B5 是合规的吗？', 'B6 是合规的吗？', 'B7 是合规的吗？', '你支付 B3 吗？', '你退回 B6 吗？'],
  },
  {
    id: 'shipping', set: 'held', lang: 'en',
    words: `A customer is a kind of thing.
A parcel is a kind of thing.
A region is one of: local, overseas.
SGD is a unit.
A kilogram is a unit.
A parcel has a sender, which is a customer.
A parcel has a region.
A parcel has a weight in kilograms.
A parcel has a value in SGD.
A parcel has a price in SGD.
A parcel can be fragile.
A parcel can be refused.
A customer can be a partner.
You can insure a parcel.
You can ship a parcel.`,
    policy: 'Local parcels cost 5 SGD. Overseas parcels cost 8 SGD for each kilogram. Partners send local parcels for free, but pay the normal price overseas. We refuse overseas parcels heavier than 30 kilograms, and fragile parcels heavier than 20 kilograms wherever they go; exactly 30 or 20 is still fine. Insure a parcel that is worth more than 500 SGD, or that is fragile, as long as we do not refuse it. Ship everything we do not refuse.',
    rules: `If a parcel's region is local and the parcel's sender is not a partner, then the parcel's price is 5 SGD.
If a parcel's region is local and the parcel's sender is a partner, then the parcel's price is 0 SGD.
If a parcel's region is overseas, then the parcel's price is 8 SGD per kilogram × the parcel's weight.
If a parcel's region is overseas and the parcel's weight is more than 30 kilograms, then the parcel is refused.
If a parcel is fragile and the parcel's weight is more than 20 kilograms, then the parcel is refused.
If a parcel's value is more than 500 SGD or the parcel is fragile, then insure the parcel, unless the parcel is refused.
If a parcel is not refused, then ship the parcel.`,
    cases: `Ann and Bob are customers. Bob is a partner.
S1, S2, S3, S4, S5 and S6 are parcels.
S1's sender is Ann. S1's region is local. S1's weight is 40 kilograms. S1's value is 100 SGD.
S2's sender is Bob. S2's region is local. S2's weight is 2 kilograms. S2's value is 501 SGD.
S3's sender is Bob. S3's region is overseas. S3's weight is 30 kilograms. S3's value is 500 SGD.
S4's sender is Ann. S4's region is overseas. S4's weight is 31 kilograms. S4's value is 900 SGD.
S5's sender is Ann. S5's region is local. S5's weight is 20 kilograms. S5's value is 10 SGD. S5 is fragile.
S6's sender is Ann. S6's region is local. S6's weight is 21 kilograms. S6's value is 800 SGD. S6 is fragile.`,
    questions: ["Is S1's price 5 SGD?", "Is S2's price 0 SGD?", "Is S3's price 240 SGD?", 'Is S1 refused?', 'Is S3 refused?', 'Is S4 refused?', 'Is S6 refused?', 'Do you insure S2?', 'Do you insure S3?', 'Do you insure S5?', 'Do you insure S6?', 'Do you ship S5?'],
  },
  {
    id: 'alerts', set: 'held', lang: 'en',
    words: `A card is a kind of thing.
A payment is a kind of thing.
A country is a kind of thing.
SGD is a unit.
A card has a home, which is a country.
A card has a usual amount in SGD.
A card can be a business card.
A card can be frozen.
A payment has a card.
A payment has a place, which is a country.
A payment has an amount in SGD.
A payment can be suspicious.
A payment can be blocked.
You can call the owner of a card.`,
    policy: 'A payment is suspicious if it is more than 5 times the usual amount of its card, or if it is made outside the home country of the card and is over 1000 SGD. For business cards, being abroad does not matter. A payment with a frozen card is always blocked. A suspicious payment is blocked too when it is over 5000 SGD. A card with at least 3 suspicious payments is frozen. Call the owner of every card that has a blocked payment.',
    rules: `If a payment's amount is more than 5 times the payment's card's usual amount, then the payment is suspicious.
If a payment's place is not the payment's card's home and the payment's amount is more than 1000 SGD and the payment's card is not a business card, then the payment is suspicious.
If a payment's card is frozen, then the payment is blocked.
If a payment is suspicious and the payment's amount is more than 5000 SGD, then the payment is blocked.
If the number of suspicious payments whose card is a card A is at least 3, then A is frozen.
If a payment is blocked, then call the owner of the payment's card.`,
    cases: `Singapore and France are countries.
K1, K2, K3 and K4 are cards.
K1's home is Singapore. K1's usual amount is 100 SGD.
K2's home is Singapore. K2's usual amount is 2000 SGD.
K3's home is Singapore. K3's usual amount is 2000 SGD. K3 is a business card.
K4's home is France. K4's usual amount is 10 SGD.
T1, T2, T3, T4, T5, T6, T7, T8 and T9 are payments.
T1's card is K1. T1's place is Singapore. T1's amount is 500 SGD.
T2's card is K1. T2's place is Singapore. T2's amount is 501 SGD.
T3's card is K2. T3's place is France. T3's amount is 1001 SGD.
T4's card is K3. T4's place is France. T4's amount is 9000 SGD.
T5's card is K2. T5's place is France. T5's amount is 6000 SGD.
T6's card is K4. T6's place is France. T6's amount is 60 SGD.
T7's card is K4. T7's place is France. T7's amount is 70 SGD.
T8's card is K4. T8's place is France. T8's amount is 80 SGD.
T9's card is K4. T9's place is France. T9's amount is 5 SGD.`,
    questions: ['Is T1 suspicious?', 'Is T2 suspicious?', 'Is T3 suspicious?', 'Is T4 suspicious?', 'Is T3 blocked?', 'Is T5 blocked?', 'Is K1 frozen?', 'Is K4 frozen?', 'Is T9 suspicious?', 'Is T9 blocked?', 'Do you call the owner of K2?', 'Do you call the owner of K3?'],
  },
  {
    id: 'rooms', set: 'held', lang: 'zh',
    words: `人员是一种事物。
会议室是一种事物。
预订是一种事物。
预订有会议室。
预订有申请人，是人员。
预订有人数，是数字。
预订有时长，以小时计。
会议室有座位数，是数字。
会议室可以是大型的。
会议室可以是停用的。
人员可以是访客。
人员可以负责会议室。
预订可以是有效的。
预订可以是待审的。
你可以确认预订。
你可以取消预订。
你可以就预订询问人员。`,
    policy: '停用的会议室一概不能订。人数超过座位数的预订无效。访客不能自己订大型会议室，别的会议室可以订。符合上面这些要求的预订，时长不超过 2 小时的直接有效；超过 2 小时的先待审，并就这个预订询问负责这个会议室的每个人。有效的确认；既不有效也不待审的取消。',
    rules: `如果某预订的会议室不是停用的，且该预订的人数不超过该预订的会议室的座位数，且（该预订的申请人不是访客，或该预订的会议室不是大型的），且该预订的时长不超过 2 小时，则该预订是有效的。
如果某预订的会议室不是停用的，且该预订的人数不超过该预订的会议室的座位数，且（该预订的申请人不是访客，或该预订的会议室不是大型的），且该预订的时长超过 2 小时，则该预订是待审的。
如果某预订是待审的，且某人员负责该预订的会议室，则就该预订询问该人员。
如果某预订是有效的，则确认该预订。
如果某预订不是有效的，且该预订不是待审的，则取消该预订。`,
    cases: `小冯、小陈、小褚、小卫是人员。小卫是访客。
东厅、西厅、旧厅是会议室。东厅是大型的。旧厅是停用的。
东厅的座位数是 30。西厅的座位数是 6。旧厅的座位数是 10。
小冯负责东厅。小陈负责东厅。小褚负责西厅。
R1、R2、R3、R4、R5、R6 是预订。
R1 的会议室是西厅。R1 的申请人是小冯。R1 的人数是 6。R1 的时长是 2 小时。
R2 的会议室是西厅。R2 的申请人是小冯。R2 的人数是 7。R2 的时长是 1 小时。
R3 的会议室是东厅。R3 的申请人是小褚。R3 的人数是 20。R3 的时长是 3 小时。
R4 的会议室是东厅。R4 的申请人是小卫。R4 的人数是 3。R4 的时长是 1 小时。
R5 的会议室是西厅。R5 的申请人是小卫。R5 的人数是 3。R5 的时长是 1 小时。
R6 的会议室是旧厅。R6 的申请人是小冯。R6 的人数是 2。R6 的时长是 5 小时。`,
    questions: ['R1 是有效的吗？', 'R2 是有效的吗？', 'R3 是有效的吗？', 'R3 是待审的吗？', 'R4 是有效的吗？', 'R5 是有效的吗？', 'R6 是待审的吗？', '你就 R3 询问小陈吗？', '你就 R3 询问小褚吗？', '你取消 R2 吗？', '你取消 R3 吗？', '你取消 R6 吗？'],
  },
];

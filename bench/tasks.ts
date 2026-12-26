/**
 * 实验二的材料：一段普通的规定，和写它要用的词。模型只负责写规则。
 * rules 是参考写法，只用来算标准答案；cases 和 questions 不给模型看。
 */
export interface Task {
  id: string;
  lang: 'en' | 'zh';
  words: string;
  policy: string;
  rules: string;
  cases: string;
  questions: string[];
}

export const TASKS: Task[] = [
  {
    id: 'refunds', lang: 'en',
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
    id: 'loans', lang: 'zh',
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
    id: 'merge', lang: 'en',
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
    id: 'library', lang: 'en',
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
    id: 'claims', lang: 'en',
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
    id: 'access', lang: 'zh',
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
];

---
name: tractatus
description: Write, check and carry out instructions in Tractatus, a controlled language in English or Chinese where every sentence has exactly one meaning. Use it to turn a policy, spec, prompt or set of agent rules into text that a program can check for ambiguity and contradictions and then execute, or whenever a .tract file is involved.
---

# Tractatus

Text that reads like English (or Chinese) and means exactly one thing. The compiler refuses a sentence with two readings, finds rules that contradict each other before there are any facts, answers questions with proofs, and lists what is to be done.

## Work in this loop

1. Write the text to a file, for example `policy.tract`.
2. Run `tractatus check policy.tract` (add `--json` if you will read it yourself).
3. Fix what it reports and run it again until it says there is nothing to settle.
   - **Two readings:** never pick one yourself if the person's words do not settle it. Show them the listed readings and ask which they mean.
   - **A clash:** show the person the situation (`When …`) and ask which rule should win. The report gives the changed sentence for either answer.
   - **An undefined word:** define it, or ask what it means.
   - **Cannot be told:** a number everyone has was not given, and the outcome turns on it. Ask for it; never fill one in.
   - **“Together rule this out”** (`ruledOut` in the JSON) is a question, not a fault. Leave it if that is what the person means.
4. Ask questions with `tractatus ask policy.tract "Which orders are refundable?"`, or carry it out with `tractatus run policy.tract --tools tools.mjs`.

If `tractatus` is not on the PATH, use `node <repo>/dist/cli.js` or `node <repo>/src/cli/main.ts`.

## The language in one page

Every sentence ends in a full stop or a question mark. `#` starts a heading, `>` a note. Words are defined before they are used.

```tractatus
# Words

A customer is a kind of thing.
An order is a kind of thing.
A status is one of: draft, paid, shipped.
SGD is a unit.

A customer can be a member.
An order can be damaged.
> The parcel arrived broken or wet.
An order can be refundable.
A customer can place an order.
A customer can refer a customer.
An order has a total in SGD.
An order has an age in days.
An order has a status.
An order has a buyer, which is a customer.
An order can have a coupon, which is a text.
You can refund an order.
You can send the receipt of an order to a customer.
You can judge whether an order is damaged.
You can look up the age of an order.
The refund window is 30 days.
```

- `is a kind of`: kinds. `can be`: a property. `can`: a verb; nouns with `a` are its places. `has`: an attribute everyone has; `can have`: one that may be missing. `You can …`: an action, a look-up or a judgement that you, the agent, carry out.

```tractatus
# Rules

If an order's age is at most the refund window, then the order is refundable, unless the order's status is draft.
Every damaged order is refundable.
If customer A refers customer B and B is a member, then A is a member.
If a customer places at least 3 orders, then the customer is a member.
If an order has a coupon and the order's coupon is "X10", then the order is refundable.
No customer may place more than 5 orders.
Every order's total must be at least 1 SGD.
If an order is refundable, then refund the order.
Do not refund any order whose status is draft.
After you refund an order, send the receipt of the order to the order's buyer.
For every order, if any of these holds:
- the order's status is shipped
- all of these hold:
  - the order's status is paid
  - the order's total is more than 100 SGD
then the order is refundable.

# Cases

Ann and Bob are customers.
O1 and O2 are orders.
Ann places O1. Bob places O2.
O1's status is paid. O1's total is 120 SGD. O1's buyer is Ann.
O2's status is draft. O2's total is 8 SGD. O2's buyer is Bob.
Which orders does Ann place? O1.
Is Bob a member? No.
Why is O1 refundable?
```

- **`is` makes it so, `must` only checks.** `If a parcel is lost, then the parcel's fee is 0 SGD.` settles the fee. With `must be` nothing is settled; it is reported when it does not hold.
- A rule settles one thing. For “X, but never more than Y” write two rules: one for when X is at most Y, one for when it is more.
- Say who may do something by a rule that makes it so (`If …, then the guest enters the lounge.`), and forbid with `No … may …`.

## What to write instead

| Do not write | Write |
|---|---|
| each | `every order …` or `all orders …`; `any` is fine after a “not” or “no”, and in a condition |
| All customers must place 2 orders | `Every customer must place at least 2 orders`: with a number or a total, `all` could mean all of them together |
| it, they, this | the noun again: `the order` |
| two of the same kind | `customer A … customer B`; a second `a customer` in one sentence is not accepted |
| may, can, should (in a rule) | `must`, `must not`, `No customer may …`; what is not forbidden is allowed |
| only members get X | `No customer who is not a member …`, plus `Every customer who is a member …` if meant |
| within, between, up to, over | `is at most`, `is at least`, `is less than`, `is more than` |
| month, year, business day | a number of days |
| today, soon, recently | a date, or `Today is 2026-12-27.` |
| large, urgent, reasonable | a number, or a defined word with a rule or `You can judge whether …` |
| Every X is not Y | `No X is Y` or `Not every X is Y` |
| Every customer places an order | `Every customer places at least 1 order` |
| Do X and do Y if Z | `If Z, then do X and do Y.` |
| Do not X and Y | `Do Y and do not X.` |
| A and B or C on one line | brackets, or the lists `all of these hold:` / `any of these holds:` |
| is not A or B | `is neither A nor B`, or `is not A or is not B` |
| two of them, somebody else | `at least 2 teachers who are not the exam's author check the exam` |
| 3 orders, three orders | `at least 3 orders` or `exactly 3 orders` |
| 30 SGD a week | `30 SGD per week × the lease's length` |
| a customer's orders | the relation in words: `the orders that the customer places` |
| a ward has at most 2 patients | the relation again: `Every ward must have at most 2 patients who stay in the ward.` |
| the fee is 5% of the total, at least 10 SGD | two rules: `If 5% of an order's total is less than 10 SGD, then the order's fee is 10 SGD.` and one for the other case |
| orders with a total of more than 100 SGD | each one: `an order whose total is more than 100 SGD`; all together: `the sum of the totals of the orders that …` |
| An order can be non-refundable | nothing: define `refundable` once and write `is not refundable` |
| A customer can place an order for free | the plain verb, and `free` as a property; for a word of its own, quotes: `can "place for free" an order` |
| the total weight of a courier's parcels | `the sum of the weights of the parcels that the courier carries` |
| Every nurse gives a dose to every patient | one for each: `For every patient, there must be at least 1 dose that …`; one for all: `There must be a dose that … to every patient` |
| the number of orders every customer places | `For every customer, the number of orders that the customer places must be …` |
| has placed, placed, was late | the present tense: `places`, `is late` |
| when | `If …, then …` for a condition, `After you …, …` for something you have done |

`placed by Ann`, `exceeds`, `greater than`, `≥`, `at least one`, `5 million`, `both … and …`, `Which order's total is more than 5 SGD?`, `whose total is at least 5 SGD and at most 10 SGD`, `is at least 10 SGD more than …`, `5 SGD plus 1% of the total`, `-5 degrees` and `the orders that Ann places are …` all work. Each `that`, `who` or `whose` makes a group of its own, so `whose status is draft or paid and whose total is …` is fine on one line. `unless` goes at the end or right before the conclusion; inside it write `unless A and B`, with no comma before the `and`.

A statement cannot say that *some* order exists, that *one of* two things is so, or that a value is *at most* something: name it, or make it a requirement with `must`.

One sentence, one rule. Comparisons need units (`30 days`, not `30`). An attribute that may be missing must be checked first (`has a coupon and …`).

## Chinese

The same language in Chinese clothes; both may be mixed in one file. A definition may give both with `=`:

```tractatus new
A customer is a kind of thing. = 顾客是一种事物。
An order is a kind of thing. = 订单是一种事物。
新元是一种单位。 = SGD is a unit.
顾客可以是会员。 = A customer can be a member.
订单可以是可退款的。 = An order can be refundable.
顾客可以提交订单。 = A customer can place an order.
订单有总额，以新元计。 = An order has a total in SGD.
你可以为订单退款。 = You can refund an order.

如果某顾客是会员，且该顾客提交某订单，则该订单是可退款的，除非该订单的总额低于 5 新元。
如果某顾客提交的订单的总额之和超过 3 × 100 新元，则该顾客是会员。
如果顾客甲提交某订单，且该订单的总额超过 100 新元，则甲是会员。
每个总额不低于 50 新元的订单都是可退款的。
任何顾客都不得提交超过 5 个订单。
如果某订单是可退款的，则为该订单退款。
```

A noun needs a word that says which: 某订单 (introduces one, inside a condition only), 该订单 (points back), 每个订单, 任何订单, 至少 2 个订单, or 都 after it (小安提交的订单都……). An attribute needs its owner: 该订单的总额. A range is 总额不低于 5 新元且不超过 10 新元的订单; mixing 且 and 或 on one line is not accepted, so list them. Use 且、或、则、除非; forbid with 任何……都不得……. 所有……都…… is the same as 每个……都……. Leave out 了、已、被 without a doer, 只有, 以内.

A Chinese clause can drop its subject, so once somebody has been mentioned 且没有任何订单 is not accepted: write the verb (且该顾客没有提交任何订单), or 且不存在任何订单 if there are none at all. The same goes for 有.

`tractatus say FILE --in zh` (or `en`) turns a whole text into the other language without changing its meaning.

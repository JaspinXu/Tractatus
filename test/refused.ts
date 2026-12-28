/** 有几种读法的、听着有两说其实只有一种的、该拒绝的句子。refuse.test.ts 逐句核对，mutate.test.ts 拿它们去改词。 */

/** 有几种读法的句子，和每一种读法该怎么说。 */
export const READINGS: [text: string, readings: string[]][] = [
  // 三个都有话说：一家店有一个，给了每个顾客，也是一种
  ['每个商店都必须给每个顾客提供某订单。', ['对于每个商店和每个顾客，必须有至少 1 个该商店给该顾客提供的订单。', '对于每个商店，必须有至少 1 个该商店给每个顾客提供的订单。', '必须有至少 1 个每个商店都给每个顾客提供的订单。']],
  // 条件写在句尾，它没有指回来的“an order”还是有一个就行，不是每一个
  ['Every member must place an order if O1 is late.', ['If O1 is late, then every member must place at least 1 order.', 'If O1 is late, then there must be an order that every customer who is a member places.']],
  // 禁止的对象、“对于每个……”，自己的定语也要查
  ['No customer may place an order that is not damaged or late.', ['For every order and every customer, if the order is not damaged or the order is late, then the customer must not place the order.', 'For every order and every customer, if the order is not damaged and the order is not late, then the customer must not place the order.']],
  ["For every order that is not damaged or late, the order's total must be at most 5 SGD.", ["For every order that is not damaged or that is late, the order's total must be at most 5 SGD.", "For every order that is not damaged and that is not late, the order's total must be at most 5 SGD."]],
  // 定语里“且”“或”混着用：先算哪个？
  ['每个总额超过 100 新元且损坏或延误的订单都是可退款的。', ['对于每个订单，如果以下任一项成立：\n- 该订单的总额超过 100 新元，且该订单是损坏的\n- 该订单延误\n则该订单是可退款的。', '对于每个订单，如果以下各项都成立：\n- 该订单的总额超过 100 新元\n- 该订单是损坏的，或该订单延误\n则该订单是可退款的。']],
  ['如果某订单是损坏且延误或可退款的，则小安是会员。', ['对于每个订单，如果以下任一项成立：\n- 该订单是损坏的，且该订单延误\n- 该订单是可退款的\n则小安是会员。', '对于每个订单，如果以下各项都成立：\n- 该订单是损坏的\n- 该订单延误，或该订单是可退款的\n则小安是会员。']],
  // 几成、算式里的“所有订单的总额”，一样有两说
  ['O1 的总额必须不超过所有订单的总额的 20%。', ['O1 的总额必须不超过每个订单的总额的 20%。', 'O1 的总额必须不超过订单的总额之和的 20%。']],
  ["O1's total must be at most 20% of the total of all orders.", ["O1's total must be at most 20% of every order's total.", "O1's total must be at most 20% of the sum of the totals of the orders."]],
  ["O1's total must be at most the total of all orders minus 5 SGD.", ["For every order, O1's total must be at most the order's total - 5 SGD.", "O1's total must be at most the sum of the totals of the orders - 5 SGD."]],
  ['If 10% of the total of O1 and O2 is more than 5 SGD, then O1 is late.', ["If 10% of O1's total is more than 5 SGD and 10% of O2's total is more than 5 SGD, then O1 is late.", "If (O1's total + O2's total) × 10% is more than 5 SGD, then O1 is late."]],
  ['Every order is not refundable.', ['No order is refundable.', 'Not every order is refundable.']],
  ["Every order's status is not paid.", ["No order's status is paid.", "Not every order's status is paid."]],
  ['Every customer places an order.', ['Every customer places at least 1 order.', 'There is an order that every customer places.']],
  ['每个顾客都提交某订单。', ['每个顾客都提交至少 1 个订单。', '有一个每个顾客都提交的订单。']],
  ['Ann does not place an order.', ['Ann places no order.', 'There is an order that Ann does not place.']],
  ['An order is refundable.', ['Every order is refundable.', 'There is an order that is refundable.']],
  ['At least 2 customers place every order.', ['There are at least 2 customers who place every order.', 'For every order, at least 2 customers place the order.']],
  // 一种读法里“每个”在否定之下：漏了几个，还是一个都没有
  ['If a customer who does not place every order is a member, then the customer refers Ann.', ['For every customer, if there is at least 1 order that the customer does not place and the customer is a member, then the customer refers Ann.', 'If a customer who places no order is a member, then the customer refers Ann.']],
  ['每个顾客都不得提交每个订单。', ['对于每个顾客，必须有至少 1 个该顾客没有提交的订单。', '任何顾客都不得提交任何订单。']],
  // 引出来的东西，定语里又指回别的东西
  ['If a customer does not refer a customer who places O1, then the customer is a member.', ['If a customer refers no customer who places O1, then the customer is a member.', 'For every customer A and every customer B, if A places O1 and B does not refer A, then B is a member.']],
  ['If a customer is a member and does not place an order that Ann places, then the customer refers Ann.', ['If a customer is a member and places no order that Ann places, then the customer refers Ann.', 'If a customer is a member and Ann places an order and the customer does not place the order, then the customer refers Ann.']],
  // 定语里的“某”：没有顾客提交的，还是有哪位顾客没提交的
  ['If a customer does not place an order whose buyer is the customer, then the customer is a member.', ['If a customer places no order whose buyer is the customer, then the customer is a member.', "For every order and every customer, if the customer does not place the order and the order's buyer is the customer, then the customer is a member."]],
  ['Every order that a customer does not place is late.', ['Every order that no customer places is late.', 'For every customer and every order, if the customer does not place the order, then the order is late.']],
  // 数目里的“any”：合在一起数，还是一位一位地数
  ['If the number of orders that any customer places is more than 3, then Ann is a member.', ['If the number of orders that at least 1 customer places is more than 3, then Ann is a member.', 'For every customer, if the number of orders that the customer places is more than 3, then Ann is a member.']],
  // 说了个数，没说是正好还是至少
  ['Every customer must place 1 order.', ['Every customer must place exactly 1 order.', 'Every customer must place at least 1 order.']],
  ['If a customer places 3 orders, then the customer is a member.', ['If a customer places exactly 3 orders, then the customer is a member.', 'If a customer places at least 3 orders, then the customer is a member.']],
  ['每个顾客都必须提交 1 个订单。', ['每个顾客都必须提交恰好 1 个订单。', '每个顾客都必须提交至少 1 个订单。']],
  ['如果有 2 个订单延误，则为 O1 退款。', ['如果恰好 2 个订单延误，则为 O1 退款。', '如果至少 2 个订单延误，则为 O1 退款。']],
  ['If there are 2 shops, then O1 is late.', ['If there are exactly 2 shops, then O1 is late.', 'If there are at least 2 shops, then O1 is late.']],
  ['Every order is not a damaged order.', ['No order is damaged.', 'There is an order that is not damaged.']],
  // “没有”管的是顾客，还是订单
  ['没有顾客提交的订单延误。', ['顾客提交的任何订单都没有延误。', '任何顾客都没有提交的每个订单都延误。']],
  ['如果没有顾客提交的订单延误，则为 O1 退款。', ['如果顾客提交的任何订单都没有延误，则为 O1 退款。', '如果任何顾客都没有提交的某订单延误，则为 O1 退款。']],
  ['如果至少 2 个顾客提交的订单延误，则为 O1 退款。', ['如果顾客提交的至少 2 个订单延误，则为 O1 退款。', '如果至少 2 个顾客提交的某订单延误，则为 O1 退款。']],
  ['每个顾客提交的订单必须延误。', ['顾客提交的每个订单都必须延误。', '每个顾客都提交的每个订单都必须延误。']],
  ['哪些顾客提交的订单延误？', ['顾客提交的哪些订单延误？', '哪些顾客提交的至少 1 个订单延误？']],
  // 两个人、几样东西：同一个还是各自的，一共还是每人
  ['Ann and Bob must place at least 2 orders.', ['Ann must place at least 2 orders and Bob must place at least 2 orders.', 'There must be at least 2 orders that Ann or Bob places.']],
  ['小安和 Bob 必须提交至少 2 个订单。', ['小安必须提交至少 2 个订单，且 Bob 必须提交至少 2 个订单。', '必须有至少 2 个小安或 Bob 提交的订单。']],
  ['If Ann and Bob place an order, then refund O1.', ['If Ann places an order and Bob places the order, then refund O1.', 'If Ann places at least 1 order and Bob places at least 1 order, then refund O1.']],
  ['If Ann or Bob places every order, then refund O1.', ['If Ann places every order or Bob places every order, then refund O1.', 'If there is no order that Ann does not place and that Bob does not place, then refund O1.']],
  ['哪些订单是小安和 Bob 提交的？', ['哪些订单甲使得小安提交甲，且 Bob 提交甲？', '哪些订单甲使得小安提交甲，或 Bob 提交甲？']],
  ['每个订单都是小安和 Bob 提交的。', ['对于每个订单，小安提交该订单，且 Bob 提交该订单。', '对于每个订单，小安提交该订单，或 Bob 提交该订单。']],
  // 会员提交的订单的总额：每个订单的，还是这位会员合计的
  ['会员提交的订单的总额必须低于该会员提交的订单的数量 × 5 新元。', ['某会员提交的每个订单的总额都必须低于该会员提交的订单的数量 × 5 新元。', '如果某顾客是会员，则该顾客提交的订单的总额之和必须低于该顾客提交的订单的数量 × 5 新元。']],
  ['顾客提交的订单的数量不得超过 5。', ['被至少 1 个顾客提交的订单的数量必须不超过 5。', '对于每个顾客，该顾客提交的订单的数量必须不超过 5。']],
  ['Which orders do Ann and Bob place?', ['Which orders A are such that Ann places A and Bob places A?', 'Which orders A are such that Ann places A or Bob places A?']],
  ['Every order that Marina offers to Ann and Bob is late.', ['If Marina offers an order to Ann and Marina offers the order to Bob, then the order is late.', 'Every order that Marina offers to Ann or that Marina offers to Bob is late.']],
  ['Both Ann and Bob are not members.', ['Ann is not a member and Bob is not a member.', 'Ann is not a member or Bob is not a member.']],
  // 除非后面指回“每个订单”，也不能丢掉“同一位顾客”那种读法
  [
    "Every order must be placed by a customer, unless the order's total is less than 5 SGD.",
    ["If an order's total is at least 5 SGD, then at least 1 customer must place the order.", 'There must be a customer who places every order whose total is at least 5 SGD.'],
  ],
  // the late orders：全部，还是随便哪个
  ['The customers who place the late orders are members.', ['Every customer who places every order that is late is a member.', 'Every customer who places at least 1 order that is late is a member.']],
  ['Every order that is not placed by every customer is late.', ['For every order, if there is at least 1 customer who does not place the order, then the order is late.', 'Every order that no customer places is late.']],
  ['The total of the late orders does not exceed 5 SGD.', ['The total of no order that is late is more than 5 SGD.', 'At least 1 order whose total is at most 5 SGD is late.', 'The sum of the totals of the orders that are late is at most 5 SGD.']],
  ['The late orders must not be damaged and refundable.', ['Every order that is late must not be damaged and must not be refundable.', 'If an order is late, then it must hold that the order is not damaged or the order is not refundable.']],
  ['小安是会员，或者小安提交 O1，并且小安提交 O2。', ['以下任一项成立：\n- 小安是会员\n- 小安提交 O1，且小安提交 O2。', '以下各项都成立：\n- 小安是会员，或小安提交 O1\n- 小安提交 O2。']],
  [
    "Every order's total must not exceed the total of at least 2 orders.",
    // 不低于、不超过，和自己比也成立：自己算不算一个，又是两说
    [
      "For every order, it must hold that there are at least 2 orders A such that A is not the order and the order's total is at most A's total.",
      "For every order, it must hold that there are at least 2 orders A such that the order's total is at most A's total.",
      "For every order, it must hold that there is at most 1 order A such that the order's total is more than A's total.",
    ],
  ],
  ['Ann must not place at least 2 orders.', ['Ann must place at most 1 order.', 'There must be at least 2 orders that Ann does not place.']],
  ['如果小安没有提交恰好 2 个订单，则 O1 延误。', ['如果小安提交至多 1 个订单，或小安提交至少 3 个订单，则 O1 延误。', '如果有恰好 2 个小安没有提交的订单，则 O1 延误。']],
  // who 说的是哪一位
  ['Every customer referred by a member who places O1 is a member.', ['Every customer that a member who places O1 refers is a member.', 'Every customer that a member refers and who places O1 is a member.']],
  ['每个顾客都没有提交某订单。', ['对于每个顾客，有一个该顾客没有提交的订单。', '任何顾客都没有提交任何订单。', '有一个任何顾客都没有提交的订单。']],
  ['No order may be damaged and late.', ['No order may be both damaged and late.', 'No order may be damaged or be late.']],
  // “不”管到哪里
  ['O1 must be not damaged and late.', ['O1 must not be damaged and must be late.', 'It must hold that O1 is not damaged or O1 is not late.']],
  ["If O1's total does not exceed the total of O1 or O2, then O2 is late.", ["If O1's total is at most O1's total and O1's total is at most O2's total, then O2 is late.", "If O1's total is at most O1's total or O1's total is at most O2's total, then O2 is late."]],
  ["If O1's status is not an order's status, then O2 is late.", ["For every order, if O1's status is not the order's status, then O2 is late.", "If there is no order A such that A is not O1 and O1's status is A's status, then O2 is late.", "If there is no order A such that O1's status is A's status, then O2 is late."]],
  ['如果任何顾客没有提交 O1，则 O2 延误。', ['如果任何顾客都没有提交 O1，则 O2 延误。', '如果某顾客没有提交 O1，则 O2 延误。']],
  ['任何顾客没有提交的每个订单都延误。', ['任何顾客都没有提交的每个订单都延误。', '对于每个顾客和每个订单，如果该顾客没有提交该订单，则该订单延误。']],
  // 自己算不算在内
  ["Every order whose total is at least O1's total is late.", ["Every order that is not O1 and whose total is at least O1's total is late.", "For every order, if the order's total is at least O1's total, then the order is late."]],
  ["If no order's total is at least O1's total, then O1 is late.", ["If there is no order that is not O1 and whose total is at least O1's total, then O1 is late.", "If there is no order A such that A's total is at least O1's total, then O1 is late."]],
  ['O1 的总额不低于至少 2 个订单的总额。', ['有至少 2 个订单甲使得甲不是 O1，且 O1 的总额不低于甲的总额。', '有至少 2 个订单甲使得 O1 的总额不低于甲的总额。']],
  [
    "If an order's total is at least the total of exactly 2 orders, then the order is late.",
    [
      "For every order, if there are exactly 2 orders A such that A is not the order and the order's total is at least A's total, then the order is late.",
      "For every order, if there are exactly 2 orders A such that the order's total is at least A's total, then the order is late.",
    ],
  ],
  ['No customer may refer Ann and place O1.', ['No customer may both refer Ann and place O1.', 'No customer may refer Ann or place O1.']],
  ['任何订单都不得是损坏的且延误。', ['任何订单都不得是损坏的且不得延误。', '每个订单都必须不是损坏的或没有延误。']],
  ['Every order must not be placed by every customer.', ['For every order, there must be a customer who does not place the order.', 'For every order and every customer, the customer must not place the order.']],
  ['O1 和 O2 不是损坏的或可退款的。', ['O1 不是损坏的且不是可退款的，且 O2 不是损坏的且不是可退款的。', 'O1 不是损坏的或不是可退款的，且 O2 不是损坏的或不是可退款的。']],
  // 不得超过至少 2 个……：两说
  [
    "O1's total must not exceed the total of at least 2 orders.",
    [
      "It must hold that there are at least 2 orders A such that A is not O1 and O1's total is at most A's total.",
      "It must hold that there are at least 2 orders A such that O1's total is at most A's total.",
      "It must hold that there is at most 1 order A such that O1's total is more than A's total.",
    ],
  ],
  // 对一个人说不清的话，对每个人、对几个人说也说不清
  ['Any customer must not place every order.', ['For every customer, there must be an order that the customer does not place.', 'No customer may place any order.']],
  ['Any customer must not place at least 2 orders.', ['For every customer, the customer must place at most 1 order.', 'For every customer, there must be at least 2 orders that the customer does not place.']],
  ['每个顾客都不得提交至少 2 个订单。', ['对于每个顾客，该顾客不得提交超过 1 个订单。', '对于每个顾客，必须有至少 2 个该顾客没有提交的订单。']],
  ['每个顾客都没有提交 O1 或 O2。', ['每个顾客都没有提交 O1 且没有提交 O2。', '每个顾客都没有提交 O1 或没有提交 O2。']],
  ['任何顾客都不得提交 O1 和 O2。', ['任何顾客都不得提交 O1 且不得提交 O2。', '每个顾客都必须没有提交 O1 或没有提交 O2。']],
  ['Ann and Bob must not place every order.', ['There must be an order that Ann does not place and there must be an order that Bob does not place.', 'For every order, Ann must not place the order and Bob must not place the order.']],
  // “或”跟着的“的担保人”：两位的，还是只有后一位的？禁止的话里也不能少了这一问
  ['O1 不得由小安或 Bob 的担保人提交。', ['小安的担保人不得提交 O1，且 Bob 的担保人不得提交 O1。', '小安不得提交 O1，且 Bob 的担保人不得提交 O1。']],
  ['小安和 Bob 都不得提交每个订单。', ['必须有至少 1 个小安没有提交的订单，且必须有至少 1 个 Bob 没有提交的订单。', '对于每个订单，小安不得提交该订单，且 Bob 不得提交该订单。']],
  ['Neither Ann nor Bob places an order.', ['For every order, Ann does not place the order and Bob does not place the order.', 'There is an order that Ann does not place and that Bob does not place.']],
  ['Neither Ann nor Bob places no order.', ['Ann places at least 1 order and Bob places at least 1 order.', 'For every order, Ann does not place the order and Bob does not place the order.']],
  ['Ann and Bob do not place no order.', ['Ann places at least 1 order and Bob places at least 1 order.', 'For every order, Ann does not place the order and Bob does not place the order.']],
  ['If Ann or Bob places no order, then O1 is late.', ['If there is no order that Ann or Bob places, then O1 is late.', 'If Ann places no order or Bob places no order, then O1 is late.']],
  ['Ann or Bob must not place any order.', ['For every order, Ann must not place the order and Bob must not place the order.', 'It must hold that Ann places no order or Bob places no order.']],
  ['小安或 Bob 不得提交任何订单。', ['对于每个订单，小安不得提交该订单，且 Bob 不得提交该订单。', '必须满足：小安没有提交任何订单，或 Bob 没有提交任何订单。']],
  ['Ann or Bob must place any order.', ['It must hold that Ann places every order or Bob places every order.', 'For every order, it must hold that Ann places the order or Bob places the order.', 'There must be an order that Ann or Bob places.']],
  // 是会员的，是这位顾客，还是他的担保人？
  ['If the sponsor of a customer who is a member places O1, then refund O1.', ["If a customer is a member and the customer's sponsor places O1, then refund O1.", "If a customer's sponsor is a member and the customer's sponsor places O1, then refund O1."]],
  ['如果某个是会员的顾客的担保人提交 O1，则为 O1 退款。', ['如果某顾客是会员，且该顾客的担保人提交 O1，则为 O1 退款。', '如果某顾客的担保人是会员，且该顾客的担保人提交 O1，则为 O1 退款。']],
  ['The sponsor of every customer who is a member must place O1.', ["If a customer is a member, then the customer's sponsor must place O1.", "If a customer's sponsor is a member, then the customer's sponsor must place O1."]],
  ['The sponsor of a customer who is a member must not place O1.', ["If a customer is a member, then the customer's sponsor must not place O1.", "If a customer's sponsor is a member, then the customer's sponsor must not place O1."]],
  // 比较和动词后面的“……的一个订单”：每一个，还是有一个？
  ["O1's total must be more than the total of an order.", ["O1's total must be more than every order's total.", "O1's total must be more than the total of at least 1 order."]],
  ['Ann must refer the buyer of an order that is late.', ['Ann must refer the buyer of every order that is late.', 'Ann must refer the buyer of at least 1 order that is late.']],
  // “且”和“或”混着列数
  // “都不成立”管着的“小安和 Bob”：两个都不，还是不全？
  ['如果以下各项都不成立：\n- 小安和 Bob 是会员\n则为 O1 退款。', ['如果以下各项都不成立：\n- 小安是会员，且 Bob 是会员\n则为 O1 退款。', '如果以下各项都不成立：\n- 小安是会员，或 Bob 是会员\n则为 O1 退款。']],
  ['If none of these holds:\n- Ann places O1 and O2\nthen refund O1.', ['If none of these holds:\n- Ann places O1 and Ann places O2\nthen refund O1.', 'If none of these holds:\n- Ann places O1 or Ann places O2\nthen refund O1.']],
  // 每人都做全，还是合起来做全
  ['Ann and Bob place every order.', ['For every order, Ann places the order and Bob places the order.', 'For every order, Ann places the order or Bob places the order.']],
  ['小安和 Bob 必须提交每个延误的订单。', ['如果某订单延误，则小安必须提交该订单，且 Bob 必须提交该订单。', '如果某订单延误，则必须满足：小安提交该订单，或 Bob 提交该订单。']],
  // 每张都提交了的有几位，还是一共几位
  ['How many customers place all orders?', ['How many customers place every order?', 'How many customers place at least 1 order?']],
  // 上限配上“每个”：始终是那几个，还是各有各的
  ['No more than 2 customers may place every order.', ['There must be at most 2 customers who place every order.', 'For every order, there must be at most 2 customers who place the order.']],
  ['不得有超过 2 个顾客提交所有订单。', ['不得有超过 2 个提交每个订单的顾客。', '对于每个订单，不得有超过 2 个提交该订单的顾客。']],
  // 两个、一个：正好这么多，还是至少这么多
  ['If a customer places one order, then refund O1.', ['If a customer places exactly 1 order, then refund O1.', 'If a customer places at least 1 order, then refund O1.']],
  ['如果某顾客提交两个订单，则为 O1 退款。', ['如果某顾客提交恰好 2 个订单，则为 O1 退款。', '如果某顾客提交至少 2 个订单，则为 O1 退款。']],
  ['小安必须提交一个订单。', ['小安必须提交恰好 1 个订单。', '小安必须提交至少 1 个订单。']],
  // 复数当主语，后面说几个：每人这么多，还是一共这么多
  ['The customers who refer Ann must place at least 2 orders.', ['Every customer who refers Ann must place at least 2 orders.', 'There must be at least 2 orders that at least 1 customer who refers Ann places.']],
  ['All customers must place at least 2 orders.', ['Every customer must place at least 2 orders.', 'There must be at least 2 orders that at least 1 customer places.']],
  ['所有顾客必须提交至少 2 个订单。', ['每个顾客都必须提交至少 2 个订单。', '必须有至少 2 个顾客提交的订单。']],
  ['所有订单的总额必须不超过 5 新元。', ['每个订单的总额都必须不超过 5 新元。', '订单的总额之和必须不超过 5 新元。']],
  // 后半句省掉了主语：是前面那位，还是刚引出来的这一位
  ['如果某顾客推荐某顾客，且是会员，则为 O1 退款。', ['如果顾客甲推荐顾客乙，且甲是会员，则为 O1 退款。', '如果顾客甲推荐顾客乙，且乙是会员，则为 O1 退款。']],
  ['如果顾客甲推荐顾客乙，且是会员，则为 O1 退款。', ['如果顾客甲推荐顾客乙，且甲是会员，则为 O1 退款。', '如果顾客甲推荐顾客乙，且乙是会员，则为 O1 退款。']],
  ['小安、Bob 提交的订单的数量是多少？', ['小安提交的且 Bob 提交的订单的数量是多少？', '小安提交的或 Bob 提交的订单的数量是多少？']],
  // 后半句说的是担保人，还是这位顾客
  ['Every customer whose sponsor refers Ann and is a member must place O1.', ['Every customer whose sponsor refers Ann and whose sponsor is a member must place O1.', 'Every customer whose sponsor refers Ann and who is a member must place O1.']],
  ['每个担保人推荐小安且是会员的顾客都必须提交 O1。', ['每个担保人推荐小安且担保人是会员的顾客都必须提交 O1。', '如果某顾客的担保人推荐小安，且该顾客是会员，则该顾客必须提交 O1。']],
  ['如果 O1 是损坏的、延误的，则为 O1 退款。', ['如果 O1 是损坏的且延误，则为 O1 退款。', '如果 O1 是损坏的或延误，则为 O1 退款。']],
  ['If the totals of O1 and O2 are more than 5 SGD, then refund O1.', ["If O1's total is more than 5 SGD and O2's total is more than 5 SGD, then refund O1.", "If O1's total + O2's total is more than 5 SGD, then refund O1."]],
  // 两样东西的总额：后面跟着几个数，照样有“各自”和“加起来”两说
  ['The totals of O1 and O2 are not 5 SGD or 10 SGD.', ["O1's total is not 5 SGD and is not 10 SGD and O2's total is not 5 SGD and is not 10 SGD.", "O1's total + O2's total is not 5 SGD and is not 10 SGD."]],
  ['The totals of the orders that Ann places must be at least 5 SGD and at most 10 SGD.', ['The total of every order that Ann places must be at least 5 SGD and be at most 10 SGD.', 'The sum of the totals of the orders that Ann places must be at least 5 SGD and be at most 10 SGD.']],
  // 推荐小安的，是黄金顾客，还是两种人都要？
  ['Refund every order whose buyer is a member or a gold customer who refers Ann.', ["For every order, if any of these holds:\n- the order's buyer is a member\n- the order's buyer is a gold customer and the order's buyer refers Ann\nthen refund the order.", "For every order, if all of these hold:\n- the order's buyer is a member or the order's buyer is a gold customer\n- the order's buyer refers Ann\nthen refund the order."]],
  ['Every order placed by a member or a gold customer who refers Ann is late.', ['Every order that a member places or that a gold customer who refers Ann places is late.', 'Every order that a member who refers Ann places or that a gold customer who refers Ann places is late.']],
  ['推荐小安的会员或黄金顾客提交的每个订单都延误。', ['推荐小安的会员提交的或黄金顾客提交的每个订单都延误。', '推荐小安的会员提交的或推荐小安的黄金顾客提交的每个订单都延误。']],
  // “延误的”一直说的是这个订单，不会只管一半
  ['An order that is late must be placed by Ann or by Bob.', ['If an order is late, then it must hold that Ann places the order or Bob places the order.', 'There must be an order that is late and that Ann or Bob places.']],
  // 必须有一个：正好一个，还是至少一个？
  ['必须有一个订单延误。', ['恰好 1 个订单必须延误。', '至少 1 个订单必须延误。']],
  ['必须有一个延误的订单。', ['必须有恰好 1 个延误的订单。', '必须有至少 1 个延误的订单。']],
  // 两人各提交一张就行，还是得是同一张？
  ['If Ann and Bob place O1 or O2, then O1 is late.', ['If all of these hold:\n- Ann places O1 or Ann places O2\n- Bob places O1 or Bob places O2\nthen O1 is late.', 'If any of these holds:\n- Ann places O1 and Bob places O1\n- Ann places O2 and Bob places O2\nthen O1 is late.']],
  // 名单后面的“的担保人”，跟着每一个，还是只跟着最后一个？
  ['小安和 Bob 的担保人必须提交 O1。', ['小安的担保人必须提交 O1，且 Bob 的担保人必须提交 O1。', '小安必须提交 O1，且 Bob 的担保人必须提交 O1。']],
  // “或”接着的两个定语，后面又叠一个
  ['每个损坏的或延误的总额超过 100 新元的订单都是可退款的。', ['对于每个订单，如果以下任一项成立：\n- 该订单是损坏的\n- 该订单延误，且该订单的总额超过 100 新元\n则该订单是可退款的。', '对于每个订单，如果以下各项都成立：\n- 该订单是损坏的，或该订单延误\n- 该订单的总额超过 100 新元\n则该订单是可退款的。']],
  ['为每个总额超过 100 新元的损坏的或延误的订单退款。', ['对于每个订单，如果以下任一项成立：\n- 该订单的总额超过 100 新元，且该订单是损坏的\n- 该订单延误\n则为该订单退款。', '对于每个订单，如果以下各项都成立：\n- 该订单的总额超过 100 新元\n- 该订单是损坏的，或该订单延误\n则为该订单退款。']],
  // 每人批一张就行，还是得是同一张？
  ['Both Ann and Bob must place O1 or O2.', ['It must hold that Ann places O1 or Ann places O2 and it must hold that Bob places O1 or Bob places O2.', 'It must hold that any of these holds:\n- Ann places O1 and Bob places O1\n- Ann places O2 and Bob places O2.']],
  // 后半句说的是推荐人，还是被推荐的那位？
  ['Every customer who refers a customer that Ann refers and is a member must place O1.', ['If Ann refers a customer and the customer is a member, then every customer who refers the customer must place O1.', 'If Ann refers a customer, then every customer who refers the customer and who is a member must place O1.']],
  ['Every customer who refers a customer who places O1 who is a member must place O2.', ['If a customer places O1 and the customer is a member, then every customer who refers the customer must place O2.', 'If a customer places O1, then every customer who refers the customer and who is a member must place O2.']],
  ['如果 O1 的买家是推荐小安的会员或是黄金顾客，则 O1 延误。', ['如果以下任一项成立：\n- O1 的买家是会员，且 O1 的买家推荐小安\n- O1 的买家是黄金顾客\n则 O1 延误。', '如果以下各项都成立：\n- O1 的买家是会员，或 O1 的买家是黄金顾客\n- O1 的买家推荐小安\n则 O1 延误。']],
  // 逗号隔在名单里
  ['如果 O1 的状态是草稿，或已付款且 O1 延误，则为 O1 退款。', ['如果以下任一项成立：\n- O1 的状态是草稿\n- O1 的状态是已付款，且 O1 延误\n则为 O1 退款。', '如果以下各项都成立：\n- O1 的状态是草稿，或 O1 的状态是已付款\n- O1 延误\n则为 O1 退款。']],
  ['每个总额超过 100 新元且不超过 200 新元或延误的订单都是可退款的。', ['对于每个订单，如果以下任一项成立：\n- 该订单的总额超过 100 新元，且该订单的总额不超过 200 新元\n- 该订单延误\n则该订单是可退款的。', '对于每个订单，如果以下各项都成立：\n- 该订单的总额超过 100 新元\n- 该订单的总额不超过 200 新元，或该订单延误\n则该订单是可退款的。']],
  // 定语里“且”和“或”混着用，先算哪个？
  ['Refund every order that Ann places or Bob places and that is late.', ['For every order, if any of these holds:\n- Ann places the order\n- Bob places the order and the order is late\nthen refund the order.', 'For every order, if all of these hold:\n- Ann places the order or Bob places the order\n- the order is late\nthen refund the order.']],
  ['Every customer who is a member or refers Ann and places O1 is a gold customer.', ['For every customer, if any of these holds:\n- the customer is a member\n- the customer refers Ann and the customer places O1\nthen the customer is a gold customer.', 'For every customer, if all of these hold:\n- the customer is a member or the customer refers Ann\n- the customer places O1\nthen the customer is a gold customer.']],
  ['为每个状态是草稿或已付款且延误的订单退款。', ['对于每个订单，如果以下任一项成立：\n- 该订单的状态是草稿\n- 该订单的状态是已付款，且该订单延误\n则为该订单退款。', '对于每个订单，如果以下各项都成立：\n- 该订单的状态是草稿，或该订单的状态是已付款\n- 该订单延误\n则为该订单退款。']],
  ['如果某顾客推荐小安且是会员或推荐 Bob，则 O1 延误。', ['对于每个顾客，如果以下任一项成立：\n- 该顾客推荐小安，且该顾客是会员\n- 该顾客推荐 Bob\n则 O1 延误。', '对于每个顾客，如果以下各项都成立：\n- 该顾客推荐小安\n- 该顾客是会员，或该顾客推荐 Bob\n则 O1 延误。']],
  // 中文的后半句省掉了主语
  ['如果小安推荐某顾客且是会员，则 O1 延误。', ['如果小安推荐某顾客，且小安是会员，则 O1 延误。', '如果小安推荐某顾客，且该顾客是会员，则 O1 延误。']],
  // 各人各的，还是只说人人都有份的
  ['For every order that every customer places, refund the order.', ['For every order, if every customer places the order, then refund the order.', 'If a customer places an order, then refund the order.']],
  ['Every order that Ann places and Bob places is late.', ['If Ann places an order and Bob places the order, then the order is late.', 'Every order that Ann places or that Bob places is late.']],
  ["If O1's total is more than 5 SGD and 10 SGD, then O2 is late.", ["If O1's total is more than 5 SGD and O1's total is more than 10 SGD, then O2 is late.", "If O1's total is more than 5 SGD + 10 SGD, then O2 is late."]],
  ['No customer may place an order and be a member.', ['No customer may both place any order and be a member.', 'No customer may place any order or be a member.']],
  // 同一批人，还是每次可以不同
  ['At least 2 customers must place O1 and O2.', ['At least 2 customers must place O1 and place O2.', 'At least 2 customers must place O1 and at least 2 customers must place O2.']],
  ['如果至少 2 个顾客提交 O1 和 O2，则 O1 延误。', ['如果至少 2 个顾客提交 O1 且提交 O2，则 O1 延误。', '如果至少 2 个顾客提交 O1，且至少 2 个顾客提交 O2，则 O1 延误。']],
  // 一位顾客提交了每一个，还是每一个都有顾客提交
  ['If a customer places every order, then O1 is late.', ['For every customer, if the customer places every order, then O1 is late.', 'If for every order A, at least 1 customer places A, then O1 is late.']],
  ['Does a customer place every order?', ['Is it so that there is at least 1 customer who places every order?', 'Is it so that for every order A, at least 1 customer places A?']],
  // 不许有这么多，还是要有这么多个不……
  ['At least 2 customers must not place O1.', ['There must be at least 2 customers who do not place O1.', 'There must be at most 1 customer who places O1.']],
  ['至少 2 个顾客不得提交任何订单。', ['必须有至少 2 个没有提交任何订单的顾客。', '不得有超过 1 个提交至少 1 个订单的顾客。']],
  ['An order is placed by neither Ann nor Bob.', ['For every order, Ann does not place the order and Bob does not place the order.', 'There is an order that Ann does not place and that Bob does not place.']],
  // 一个主语几个谓语，也一样
  ['An order is damaged and late.', ['Every order is damaged and is late.', 'There is an order that is damaged and that is late.']],
  ['Every customer is a member and places an order.', ['Every customer is a member and places at least 1 order.', 'There is an order A such that for every customer B, B is a member and B places A.']],
  ['If every customer is a member and places an order, then O1 is late.', ['If every customer is a member and places at least 1 order, then O1 is late.', 'For every order, if there is no customer who is not a member or who does not place the order, then O1 is late.']],
  // 问句也一样
  ['Is it so that every order is not damaged?', ['Is it so that no order is damaged?', 'Is it so that there is at least 1 order that is not damaged?']],
  ['Which customers do not place an order?', ['Which customers place no order?', 'Which customers A are such that there is at least 1 order that A does not place?']],
  // “任何”在比较里
  ['如果某订单的总额超过任何损坏的订单的总额，则该订单延误。', ['如果某订单的总额超过每个损坏的订单的总额，则该订单延误。', '如果某订单的总额超过至少 1 个损坏的订单的总额，则该订单延误。']],
  ['Refund any order that is late.', ['Refund every order that is late.', 'Refund at least 1 order that is late.']],
  // 否定后面并列着几个名字：两个都不，还是不全是
  ['If a customer does not refer Ann or Bob, then the customer is a member.', ['If a customer does not refer Ann and does not refer Bob, then the customer is a member.', 'If a customer does not refer Ann or does not refer Bob, then the customer is a member.']],
  ['No customer refers Ann and Bob.', ['No customer refers Ann or refers Bob.', 'No customer refers Ann and refers Bob.']],
  // 小安和 Bob 提交的订单：两人都提交的，还是有一人提交就算
  ['Every order that Ann and Bob place is late.', ['If Ann places an order and Bob places the order, then the order is late.', 'Every order that Ann places or that Bob places is late.']],
  ['每个小安和 Bob 提交的订单都延误。', ['小安提交的且 Bob 提交的每个订单都延误。', '小安提交的或 Bob 提交的每个订单都延误。']],
  // “每个”管的是顾客还是订单
  ['每个顾客提交的订单都是可退款的。', ['顾客提交的每个订单都是可退款的。', '每个顾客都提交的每个订单都是可退款的。']],
  ['每个顾客提交的每个订单都是可退款的。', ['每个顾客都提交的每个订单都是可退款的。', '顾客提交的每个订单都是可退款的。']],
  ['Every order that every customer places is late.', ['For every order, if every customer places the order, then the order is late.', 'Every order that a customer places is late.']],
  ['每个订单的买家提交的订单都延误。', ['订单的买家提交的每个订单都延误。', '每个订单的买家都提交的每个订单都延误。']],
  // 个数、合计：每位顾客各算各的，还是只算人人都提交过的
  ['每个顾客提交的订单的数量不得超过 5。', ['每个顾客都提交的订单的数量必须不超过 5。', '对于每个顾客，该顾客提交的订单的数量必须不超过 5。']],
  ['The number of orders that every customer places must be at most 5.', ['The number of orders A such that (for every customer B, B places A) must be at most 5.', 'For every customer, the number of orders that the customer places must be at most 5.']],
  ['The number of orders placed by every customer must be at most 5.', ['The number of orders A such that (for every customer B, B places A) must be at most 5.', 'For every customer, the number of orders that the customer places must be at most 5.']],
  ['The number of customers who place every order must be at least 2.', ['The number of customers A such that (for every order B, A places B) must be at least 2.', 'For every order, the number of customers who place the order must be at least 2.']],
  ['提交每个订单的顾客的数量必须至少为 2。', ['使得（对于每个订单乙，甲提交乙）的顾客甲的数量必须不低于 2。', '对于每个订单，提交该订单的顾客的数量必须不低于 2。']],
  ['每个顾客提交的订单的总额之和必须超过 100 新元。', ['每个顾客都提交的订单的总额之和必须超过 100 新元。', '对于每个顾客，该顾客提交的订单的总额之和必须超过 100 新元。']],
  ['每个顾客提交的订单的总额都必须超过 100 新元。', ['顾客提交的每个订单的总额都必须超过 100 新元。', '每个顾客都提交的每个订单的总额都必须超过 100 新元。', '对于每个顾客，该顾客提交的订单的总额之和必须超过 100 新元。']],
  ['任何顾客提交的订单的总额都不得低于 5 新元。', ['顾客提交的每个订单的总额都必须不低于 5 新元。', '对于每个顾客，该顾客提交的订单的总额之和必须不低于 5 新元。']],
  ['如果每个顾客提交的至少 2 个订单延误，则为 O1 退款。', ['如果每个顾客都提交的至少 2 个订单延误，则为 O1 退款。', '如果对于每个顾客甲，甲提交的至少 2 个订单延误，则为 O1 退款。']],
  ['Every order placed by Ann and Bob is late.', ['If Ann places an order and Bob places the order, then the order is late.', 'Every order that Ann places or that Bob places is late.']],
  ['如果每个顾客提交的订单都延误，则 O1 是可退款的。', ['如果顾客提交的每个订单都延误，则 O1 是可退款的。', '如果每个顾客都提交的每个订单都延误，则 O1 是可退款的。']],
  ['如果至少 2 个顾客提交的订单都延误，则 O1 是可退款的。', ['如果顾客提交的至少 2 个订单延误，则 O1 是可退款的。', '如果至少 2 个顾客提交的每个订单都延误，则 O1 是可退款的。']],
  ['The orders that Ann places are not refundable.', ['No order that Ann places is refundable.', 'Not every order that Ann places is refundable.']],
  // 两样东西的总额：各自的，还是加在一起的
  ['If the total of O1 and O2 is more than 100 SGD, then refund O1.', ["If O1's total is more than 100 SGD and O2's total is more than 100 SGD, then refund O1.", "If O1's total + O2's total is more than 100 SGD, then refund O1."]],
  ['如果 O1 和 O2 的总额超过 100 新元，则为 O1 退款。', ['如果 O1 的总额超过 100 新元，且 O2 的总额超过 100 新元，则为 O1 退款。', '如果 O1 的总额 + O2 的总额超过 100 新元，则为 O1 退款。']],
  ['如果小安提交的订单的总额超过 100 新元，则 O1 延误。', ['如果小安提交的每个订单的总额都超过 100 新元，则 O1 延误。', '如果小安提交的订单的总额之和超过 100 新元，则 O1 延误。']],
  [
    '如果某顾客提交的订单的总额超过 100 新元，则该顾客是会员。',
    ['如果某顾客提交的某订单的总额超过 100 新元，则该顾客是会员。', '对于每个顾客，如果该顾客提交的每个订单的总额都超过 100 新元，则该顾客是会员。', '对于每个顾客，如果该顾客提交的订单的总额之和超过 100 新元，则该顾客是会员。'],
  ],
  [
    'If the total of the orders that a customer places is more than 100 SGD, then the customer is a member.',
    ['For every customer, if the total of every order that the customer places is more than 100 SGD, then the customer is a member.', 'For every customer, if the sum of the totals of the orders that the customer places is more than 100 SGD, then the customer is a member.'],
  ],
  // 超过它 50%：是它的一半，还是它的一倍半
  ['如果某订单的总额超过 O1 的总额 50%，则该订单延误。', ['如果某订单的总额超过 O1 的总额的 50%，则该订单延误。', '如果某订单的总额超过 O1 的总额的 150%，则该订单延误。']],
  ['任何订单的总额都不得低于 O1 的总额 20%。', ['每个订单的总额都必须不低于 O1 的总额的 20%。', '每个订单的总额都必须不低于 O1 的总额的 80%。']],
  ['如果某订单的总额超过 O1 的总额 3 倍，则该订单延误。', ['如果某订单的总额超过 O1 的总额的 300%，则该订单延误。', '如果某订单的总额超过 O1 的总额的 400%，则该订单延误。']],
  // 顿号：两样都有的，还是两种都算
  ['每个损坏、延误的订单都是可退款的。', ['每个损坏的且延误的订单都是可退款的。', '每个损坏的或延误的订单都是可退款的。']],
  ['每个损坏的、延误的订单都是可退款的。', ['每个损坏的且延误的订单都是可退款的。', '每个损坏的或延误的订单都是可退款的。']],
  // 中文的“不是 A 或 B”
  ['如果某订单不是损坏的或可退款的，则为该订单退款。', ['如果某订单不是损坏的且不是可退款的，则为该订单退款。', '如果某订单是可退款的或不是损坏的，则为该订单退款。']],
  ['如果某订单不是损坏的且可退款的，则为该订单退款。', ['如果某订单不是损坏的且不是可退款的，则为该订单退款。', '如果某订单不是损坏的或不是可退款的，则为该订单退款。']],
  // 一个“不”管着几项
  ['If an order is not damaged or late, then the order is refundable.', ['If an order is not damaged or is late, then the order is refundable.', 'If an order is not damaged and is not late, then the order is refundable.']],
  ['If a customer does not place O1 or refer Ann, then the customer is a member.', ['If a customer does not place O1 or refers Ann, then the customer is a member.', 'If a customer does not place O1 and does not refer Ann, then the customer is a member.']],
  ['If a customer does not place O1 and refer Ann, then the customer is a member.', ['If a customer does not place O1 and refers Ann, then the customer is a member.', 'If a customer does not place O1 or does not refer Ann, then the customer is a member.']],
  ['如果某顾客没有提交 O1 或推荐小安，则该顾客是会员。', ['如果某顾客推荐小安或没有提交 O1，则该顾客是会员。', '如果某顾客没有提交 O1 且没有推荐小安，则该顾客是会员。']],
  ['每个不是损坏的或延误的订单都是可退款的。', ['每个不是损坏的且没有延误的订单都是可退款的。', '每个延误的或不是损坏的订单都是可退款的。']],
  [
    'If an order is damaged or is late and is refundable, then refund the order.',
    [
      'For every order, if any of these holds:\n- the order is damaged\n- the order is late and the order is refundable\nthen refund the order.',
      'For every order, if all of these hold:\n- the order is damaged or the order is late\n- the order is refundable\nthen refund the order.',
    ],
  ],
  [
    'If a customer refers customer B who places O1 and is a member, then B refers Ann.',
    ['If a customer refers customer B who places O1 and who is a member, then B refers Ann.', 'If customer B places O1 and customer A refers B and A is a member, then B refers Ann.'],
  ],
];

/** 看着像歧义，其实只有一种读得通：照常收下。 */
export const FINE: [text: string, same: string][] = [
  // 分了条，每一条自成一组：条里的“或”不和下一条混着算
  ["If all of these hold:\n- customer A's sponsor places O1 or places O2\n- A places O1\nthen A is a member.", "If (customer A's sponsor places O1 or A's sponsor places O2) and A places O1, then A is a member."],
  ['如果以下各项都成立：\n- 小安提交 O1 或推荐 Bob\n- O1 延误\n则 Bob 是会员。', 'If (Ann places O1 or Ann refers Bob) and O1 is late, then Bob is a member.'],
  ['如果被至少 1 个顾客提交的订单的数量超过 2，则小安是会员。', 'If the number of orders that at least 1 customer places is more than 2, then Ann is a member.'],
  ['买家是会员的订单不得超过 5 个。', 'The number of orders whose buyer is a member must be at most 5.'],
  ['每个买家是某会员的订单都延误。', 'Every order whose buyer is a member is late.'],
  // 把除外的、说的是哪些都写出来，就只有一个意思
  ['If customer A places O1, then no member who is not A may place O1.', '如果顾客甲提交 O1，则任何不是甲的会员都不得提交 O1。'],
  ['如果每个订单都是损坏的，且某顾客提交某订单，则为 O1 退款。', 'If every order is damaged and a customer places an order, then refund O1.'],
  ['小安或 Bob 提交的订单的数量不得超过 5。', 'The number of orders that Ann or Bob places must be at most 5.'],
  ['如果某顾客的担保人是会员且推荐小安，则为 O1 退款。', "If a customer's sponsor is a member and the sponsor refers Ann, then refund O1."],
  // 有自己的 is，就看得清说的是谁
  ['If O1 is late or is O2, then Bob is a member.', 'If any of these holds:\n- O1 is late\n- O1 is O2\nthen Bob is a member.'],
  ["If Ann is O1's buyer or Bob, then Ann is a member.", "If Ann is O1's buyer or Ann is Bob, then Ann is a member."],
  // Marina 是商店，没有总额：说的只能是订单
  ['Every order placed by Ann with a total of more than 5 SGD is late.', 'Every order that Ann places and whose total is more than 5 SGD is late.'],
  ['有哪些小安推荐的顾客？', 'Which customers does Ann refer?'],
  ['有哪些订单延误？', 'Which orders are late?'],
  ['凡是不是会员的顾客，都不得提交 O1。', 'No customer who is not a member may place O1.'],
  // 有顾客没有提交的：有那么一位没有提交，不是谁也没有提交
  ['每个有顾客没有提交的订单都延误。', 'Every order that at least 1 customer does not place is late.'],
  ['每个有顾客提交的订单都延误。', 'Every order that at least 1 customer places is late.'],
  ['Every customer who places an order that is late is a member.', 'If a customer places an order and the order is late, then the customer is a member.'],
  ['Refund every order whose buyer is a member who refers Ann.', "If an order's buyer is a member and the buyer refers Ann, then refund the order."],
  // “除非”说在两个结论前面，两个都管
  ['如果某订单延误，除非该订单是损坏的，则该订单是可退款的，且为该订单退款。', '如果某订单延误，且该订单不是损坏的，则该订单是可退款的，且为该订单退款。'],
  ['Unless Ann is a member, Ann must not place O1 and Bob must not refer Ann.', 'If Ann is not a member, then Ann must not place O1 and Bob must not refer Ann.'],
  ['除非小安是会员，否则小安不得提交 O1，且 Bob 不得推荐小安。', '如果小安不是会员，则小安不得提交 O1，且 Bob 不得推荐小安。'],
  ['如果小安提交某订单，则任何不是小安的顾客都不得提交任何订单。', 'If Ann places an order, then no customer who is not Ann may place an order.'],
  // 只有一样东西当得了省掉的主语，就是它；名字当宾语，后半句说的还是原来那位
  ['如果某顾客提交某订单且延误且是会员，则为该订单退款。', 'If a customer places an order and the order is late and the customer is a member, then refund the order.'],
  ['如果小安推荐 Bob 且是会员，则为 O1 退款。', 'If Ann refers Bob and Ann is a member, then refund O1.'],
  ['每个会员都必须推荐至少 1 个顾客且提交 O1。', 'Every member must refer at least 1 customer and must place O1.'],
  ['如果某顾客提交至少 2 个订单且是会员，则为 O1 退款。', 'If a customer places at least 2 orders and the customer is a member, then refund O1.'],
  // 括起来的名字，用的时候也可以括着
  ['「小安」提交「O1」。', '小安提交 O1。'],
  ['如果“O1”延误，则「小安」是会员。', '如果 O1 延误，则小安是会员。'],
  // 句尾的 if 指回来
  ['No order may have a coupon if the order is late.', 'If an order is late, then the order must not have a coupon.'],
  ['No order may be both refundable and damaged if the order is late.', 'For every order, if the order is late, then the order must not be both refundable and damaged.'],
  ['Do not send the receipt of O1 to the buyer of O1 or O2.', "Do not send the receipt of O1 to O1's buyer and do not send the receipt of O1 to O2's buyer."],
  // 旁边那个“或”不受牵连：买家就是 Bob 时，O1 还是得延误
  ["If an order is damaged, then it must hold that all of these hold:\n- any of these holds:\n  - O1 is late\n  - the order's buyer refers Bob\n- the order's buyer refers Bob.", "If an order is damaged, then the order's buyer must refer Bob and it must hold that O1 is late or the order's buyer refers Bob."],
  // “neither … nor”夹在 of 后面，说的还是“都不”
  ['The status of neither O1 nor O2 is paid.', "O1's status is not paid and O2's status is not paid."],
  ['The status of neither O1 nor O2 may be paid.', "O1's status must not be paid and O2's status must not be paid."],
  ['Ann is the buyer of neither O1 nor O2.', "Ann is not O1's buyer and Ann is not O2's buyer."],
  ['The total of neither O1 nor O2 may exceed 5 SGD.', "O1's total must be at most 5 SGD and O2's total must be at most 5 SGD."],
  ['If the status of neither O1 nor O2 is paid, then Ann is a member.', "If O1's status is not paid and O2's status is not paid, then Ann is a member."],
  ['Which customers place both O1 and O2?', 'Which customers place O1 and place O2?'],
  ['任何顾客都不得（提交 O1 且提交 O2），除非该顾客是会员。', 'No customer may both place O1 and place O2, unless the customer is a member.'],
  ['有没有订单的总额超过 100 新元？', '有订单的总额超过 100 新元吗？'],
  ['如果有订单甲使得（小安提交甲且甲是损坏的），则小安是会员。', '如果有一个订单甲使得（小安提交甲且甲是损坏的），则小安是会员。'],
  ['O1 的账龄超过（O2 的账龄 + 3 天）的 2 倍吗？', 'Is O1\'s age more than 2 × (O2\'s age + 3 days)?'],
  // 单数就没有“每个，还是合起来”“两样都是，还是各有各的”这回事
  ['No customer may place an order with a total of more than 100 SGD.', 'No customer may place an order whose total is more than 100 SGD.'],
  ['All orders with a total of more than 100 SGD are late.', 'Every order whose total is more than 100 SGD is late.'],
  ['Every late and damaged order is refundable.', 'If an order is late and the order is damaged, then the order is refundable.'],
  ['如果某订单是损坏且延误的，则小安是会员。', '如果某订单是损坏的且延误，则小安是会员。'],
  ['O1 是损坏或延误的吗？', 'O1 是损坏的或延误吗？'],
  ['每个损坏或延误的小安提交的订单都是可退款的。', '对于每个订单，如果以下各项都成立：\n- 小安提交该订单\n- 该订单是损坏的，或该订单延误\n则该订单是可退款的。'],
  ['小安提交的订单不得超过 2 个订单。', '小安提交的订单不得超过 2 个。'],
  ['任何顾客提交的订单都不得超过 2 个订单。', '每个顾客提交的订单都不得超过 2 个。'],
  // 条件写在句尾：指回来的才是每一个，没指回来的有一个就行
  ['Refund an order if the order is late.', 'For every order, if the order is late, then refund the order.'],
  ['Every customer must place an order if the customer is a member.', 'Every member must place at least 1 order.'],
  ['Every member must place O1, if O2 is late.', 'If O2 is late, then every member must place O1.'],
  ['There must be an order if O1 is late.', 'If O1 is late, then there must be at least 1 order.'],
  ['A gold customer must refer Ann if the customer is a member.', 'For every gold customer, if the customer is a member, then the customer must refer Ann.'],
  ['Unless O1 is late, Ann must place O1 and refer Bob.', 'If O1 is not late, then Ann must place O1 and Ann must refer Bob.'],
  // 说了两遍的字母是同一样
  ['If order A is damaged, then refund order A.', 'For every order, if the order is damaged, then refund the order.'],
  // 禁止的话里，“或”连着的光名词也是样样都不许
  ['任何顾客都不得提交订单或推荐会员。', '任何顾客都不得提交任何订单或推荐任何会员。'],
  ['小安不得提交 O1 或推荐顾客。', '小安不得提交 O1 或推荐任何顾客。'],
  ['Ann must not place orders or refer a member.', 'Ann must not place any order or refer any member.'],
  ['If the number of orders that a customer places is more than 3, then the customer is a member.', 'For every customer, if the number of orders that the customer places is more than 3, then the customer is a member.'],
  ['如果某顾客提交的订单的数量超过 3，则该顾客是会员。', 'For every customer, if the number of orders that the customer places is more than 3, then the customer is a member.'],
  ['每个订单都不是可退款的。', 'No order is refundable.'],
  ['是否满足：不是每个订单都是可退款的？', 'Is it so that not every order is refundable?'],
  // 随便哪位提交都算，说的是同一个订单
  ['如果小安或 Bob 提交某订单，则为该订单退款。', 'For every order, if Ann places the order or Bob places the order, then refund the order.'],
  ['If Ann or Bob places an order, then refund the order.', 'For every order, if Ann places the order or Bob places the order, then refund the order.'],
  ['小安和 Bob 没有提交任何订单。', 'For every order, Ann does not place the order and Bob does not place the order.'],
  ['小安和 Bob 都必须提交至少 2 个订单。', 'Ann must place at least 2 orders and Bob must place at least 2 orders.'],
  // 两样都有才不许
  ['No order may be both damaged and late.', '任何订单都不得（是损坏的且延误）。'],
  ['No customer may both refer Ann and place O1.', '任何顾客都不得（推荐小安且提交 O1）。'],
  // 除非有这么一个：不是“除非每一个”
  ['除非某会员提交 O1，否则 O1 延误。', 'If no member places O1, then O1 is late.'],
  ['Unless a member places O1, O1 is late.', 'If no member places O1, then O1 is late.'],
  ['O1 延误，除非某会员提交 O1。', 'If no member places O1, then O1 is late.'],
  // 和自己比不成立的，说的就是别的
  ["Every order's total must be less than O1's total.", '每个订单的总额都必须低于 O1 的总额。'],
  ["If an order's total is more than every order's total, then the order is late.", '如果某订单的总额超过每个订单的总额，则该订单延误。'],
  // 一人说一遍展开来的，每一项自成一组
  ['If O1 or O2 is damaged and late, then refund O1.', '如果 O1 或 O2 是损坏的且延误，则为 O1 退款。'],
  ['O1 must not be both damaged and late.', 'O1 必须不是损坏的或没有延误。'],
  ['Is O1 both damaged and late?', 'O1 是损坏的且延误吗？'],
  ['If any customer does not place O1, then O2 is late.', '如果有顾客没有提交 O1，则 O2 延误。'],
  // 后面指回了“该顾客”，就只能是同一位提交了每一个
  ['If a customer places every order, then the customer is a member.', '如果某顾客提交每个订单，则该顾客是会员。'],
  ['Both Ann and Bob place every order.', '小安和 Bob 都提交每个订单。'],
  ['Every customer must place O1 and must not refer Ann.', '每个顾客都必须提交 O1 且不得推荐小安。'],
  ['Ann must not place O1 and must not refer a member.', '小安不得提交 O1 且不得推荐任何会员。'],
  ['Neither Ann nor Bob may place O1.', '小安和 Bob 都不得提交 O1。'],
  ['Neither Ann nor Bob does not place O1.', '小安和 Bob 都提交 O1。'],
  ['No customer places O1 or O2.', '没有顾客提交 O1 或 O2。'],
  ['No customer may place at least 2 orders.', '每个顾客都必须提交至多 1 个订单。'],
  // 有这么一位、有这么一个：先说哪个都一样
  ['If at least 1 customer places an order, then O1 is late.', '如果有顾客提交某订单，则 O1 延误。'],
  ['Does any customer place an order?', '有顾客提交任何订单吗？'],
  // 旁边那一位不会是“该顾客”，说的就是前面那一位
  ['If a customer places O1 and a customer refers the customer, then O2 is late.', '如果顾客甲提交 O1，且顾客乙推荐甲，则 O2 延误。'],
  ['No customer may refer a customer who refers the customer.', '对于每个顾客甲和每个顾客乙，如果乙推荐甲，则甲不得推荐乙。'],
  ['Ann is a member, unless O1 is late and Bob is a member.', '小安是会员，除非 O1 延误且 Bob 是会员。'],
  ['Refund every order that both Ann and Bob place.', '为小安和 Bob 都提交的每个订单退款。'],
  ['每个顾客推荐的每个顾客都推荐该顾客。', '如果顾客甲推荐顾客乙，则乙推荐甲。'],
  ['对于每个顾客提交的每个订单，该顾客是会员。', 'If a customer places an order, then the customer is a member.'],
  ["O1's total is 1.125 SGD.", 'O1 的总额是 1.125 新元。'],
  // “或是”就是“或”
  ['每个推荐小安或是 Bob 的顾客都是会员。', '每个推荐小安或 Bob 的顾客都是会员。'],
  ['每个是小安或是 Bob 的顾客都是会员。', 'Every customer who is Ann or who is Bob is a member.'],
  // 一个状态不会同时是两样，所以“不是甲或乙”只有“两样都不是”这一种意思
  ["O1's status must not be draft or paid.", "O1's status must not be draft and O1's status must not be paid."],
  ['O1 的状态不得是草稿、已付款。', "O1's status must not be draft and O1's status must not be paid."],
  ["If O1's status is not draft or paid, then refund O1.", "If O1's status is not draft and O1's status is not paid, then refund O1."],
  ["If an order's status is not draft or paid, then the order is late.", "If an order's status is not draft and is not paid, then the order is late."],
  ['What is the number of orders that Ann or Bob places?', '小安提交的或 Bob 提交的订单的数量是多少？'],
  ['如果 O1 的买家不是小安或 Bob，则为 O1 退款。', '如果 O1 的买家不是小安，且 O1 的买家不是 Bob，则为 O1 退款。'],
  ["Is O1's status neither draft nor paid?", "Is it so that O1's status is not draft and O1's status is not paid?"],
  // 定语说的只能是买家：订单不会被推荐
  ['The buyer of every order that Ann refers is a member.', "If Ann refers an order's buyer, then the order's buyer is a member."],
  ['小安推荐的每个订单的买家都是会员。', "If Ann refers an order's buyer, then the order's buyer is a member."],
  ['如果 O1 的总额不足 5 新元，则 O1 延误。', "If O1's total is less than 5 SGD, then O1 is late."],
  ['状态是草稿或已付款的订单的数量是多少？', 'What is the number of orders whose status is draft or whose status is paid?'],
  // is 只说一次，后面几项说的都是总额
  ['Refund every order whose total is at least 5 SGD and at most 10 SGD.', 'Refund every order whose total is at least 5 SGD and whose total is at most 10 SGD.'],
  ['为每个总额不低于 5 新元且不超过 10 新元的订单退款。', '为每个总额不低于 5 新元且总额不超过 10 新元的订单退款。'],
  // 会延误的是订单，不是买家
  ['Refund every order whose buyer refers Ann and is late.', 'Refund every order that is late and whose buyer refers Ann.'],
  ['O1 是延误的。', 'O1 is late.'],
  ['如果 O1 的状态是草稿，或已付款，则为 O1 退款。', "If O1's status is draft or O1's status is paid, then refund O1."],
  ['如果有一个订单延误，则为 O1 退款。', 'If an order is late, then refund O1.'],
  ['Every order that a member or Ann places is late.', '会员提交的或小安提交的每个订单都延误。'],
  ["If O1's total is more than SGD 100, then refund O1.", '如果 O1 的总额超过 100 新元，则为 O1 退款。'],
  ['The buyers of O1 and O2 are members.', "O1's buyer is a member and O2's buyer is a member."],
  ['The buyers of O1 and O2 are not Ann or Bob.', "O1's buyer is not Ann and O1's buyer is not Bob and O2's buyer is not Ann and O2's buyer is not Bob."],
  ['Every order whose buyer is neither a member nor a gold customer is late.', "If an order's buyer is not a member and is not a gold customer, then the order is late."],
  ['为每个买家既不是会员也没有推荐小安的订单退款。', 'Refund every order whose buyer is not a member and whose buyer does not refer Ann.'],
  ['The sponsors of the buyers of O1 and O2 are members.', "O1's buyer's sponsor is a member and O2's buyer's sponsor is a member."],
  ['O1 是延误的且是损坏的。', 'O1 is late and O1 is damaged.'],
  ['任何订单都不得是延误的。', 'No order may be late.'],
  ['必须有顾客提交 O1。', 'At least 1 customer must place O1.'],
  ['不得有顾客提交 O1。', 'No customer may place O1.'],
  ['如果没有一个订单的状态不是草稿或已付款，则 O1 延误。', "If there is no order whose status is not draft and whose status is not paid, then O1 is late."],
  // 都是同一位，就没有“共同的还是各有各的”
  ['If the buyer of O1 and O2 is Ann, then O1 is late.', "If O1's buyer is Ann and O2's buyer is Ann, then O1 is late."],
  // 三样里有一样就行
  ['如果 O1 延误、O1 是损坏的或 O1 是可退款的，则 O2 延误。', 'If O1 is late or O1 is damaged or O1 is refundable, then O2 is late.'],
  ['如果 O1 延误，O1 是损坏的，或 O1 是可退款的，则 O2 延误。', 'If O1 is late or O1 is damaged or O1 is refundable, then O2 is late.'],
  // 先加后减，怎么算都一样
  ["O1's total is O2's total plus 5 SGD minus 2 SGD.", "O1's total is (O2's total + 5 SGD) - 2 SGD."],
  ['O1 的总额是 O2 的总额 + 5 新元 - 2 新元。', "O1's total is (O2's total + 5 SGD) - 2 SGD."],
  // 说了“至少”“正好”，多多少就清楚了
  ["If O1's total is at least 10 SGD more than O2's total, then O1 is late.", "If O1's total is at least O2's total + 10 SGD, then O1 is late."],
  ['如果 O1 的总额至少比 O2 的总额少 10%，则 O1 延误。', "If O1's total is at most 90% of O2's total, then O1 is late."],
  // 几成写在英文的最后、中文的最前，只有一种算法
  ["O1's total is 5 SGD plus 1% of O2's total.", "O1's total is 5 SGD + (1% of O2's total)."],
  ["If O1's total minus half of O2's total is more than 5 SGD, then O1 is late.", "If O1's total - (50% of O2's total) is more than 5 SGD, then O1 is late."],
  ['O1 的总额是 O2 的总额的 1% 加 5 新元。', "O1's total is (1% of O2's total) + 5 SGD."],
  ['如果 O1 的总额的一半减 5 新元超过 10 新元，则 O1 延误。', "If (50% of O1's total) - 5 SGD is more than 10 SGD, then O1 is late."],
  ['如果 O1 和 O2 的总额之和的 10% 超过 5 新元，则 O1 延误。', "If (O1's total + O2's total) × 10% is more than 5 SGD, then O1 is late."],
  ['如果 100 新元减 O1 和 O2 的总额之和超过 5 新元，则 O1 延误。', "If 100 SGD - (O1's total + O2's total) is more than 5 SGD, then O1 is late."],
  ['如果 O1 的总额达到 100 新元，且 O1 的账龄未满 30 天，则 O1 延误。', "If O1's total reaches 100 SGD and O1's age is less than 30 days, then O1 is late."],
  // 还是同一个词：病房是该病房的病人。“该病房”不会是病人自己的病房，那样就等于没说
  ['对于每个顾客，担保人是该顾客的顾客的数量必须不超过 3。', "For every customer A, the number of customers whose sponsor is A must be at most 3."],
  // 's 只跟着紧挨着的名字
  ["Every customer who refers Ann's sponsor must place O1.", "If a customer refers Ann's sponsor, then the customer must place O1."],
  // 两个结论都提到同一对人：“不是同一个人”两边都管
  ['All of these hold:\n- Ann refers every customer\n- Ann refers no customer.', '以下各项都成立：\n- 小安推荐每个顾客\n- 小安没有推荐任何顾客。'],
  // 会延误的只有订单
  ['Every order that Ann places and is late is refundable.', 'If Ann places an order and the order is late, then the order is refundable.'],
  ['Every order that Ann places that is late is refundable.', 'If Ann places an order and the order is late, then the order is refundable.'],
  ['如果 O1 是延误的或由小安提交的，则 O2 延误。', 'If O1 is late or Ann places O1, then O2 is late.'],
  // 每一段都有自己的 whose、that，段里的 or 管不到段外
  ['Refund every order whose status is draft or paid and that is late.', "For every order, if all of these hold:\n- the order's status is draft or the order's status is paid\n- the order is late\nthen refund the order."],
  ['Refund every order whose age is at most 30 days and whose status is shipped or paid.', "For every order, if all of these hold:\n- the order's age is at most 30 days\n- the order's status is shipped or the order's status is paid\nthen refund the order."],
  // 动词是单数，就只能是“推荐了两人的每一位”；Bob 不是订单，也不会是外加的
  ['Every customer who refers Ann and Bob is a member.', '每个推荐小安和 Bob 的顾客都是会员。'],
  ['Refund every order whose buyer refers Ann and Bob.', '为每个买家推荐小安和 Bob 的订单退款。'],
  ['Every customer who refers both Ann and Bob must place O1.', '每个推荐小安和 Bob 的顾客都必须提交 O1。'],
  // 损坏或延误的：两个词紧挨着，自成一组
  ['每个小安提交的损坏或延误的订单都是可退款的。', 'Every damaged or late order that Ann places is refundable.'],
  // 小安没有“买家”：只能是小安，和 O1 的买家
  ['O1 必须由小安和 O2 的买家提交。', "Ann must place O1 and O2's buyer must place O1."],
  ['The buyer of O1 and Ann are members.', "O1's buyer is a member and Ann is a member."],
  ['如果 O1 和 O2 的总额不都超过 10 新元，则 O1 延误。', "If O1's total is at most 10 SGD or O2's total is at most 10 SGD, then O1 is late."],
  ['除非以下任一项成立：\n- O1 延误\n- O2 延误\n否则 O1 是损坏的。', 'O1 is damaged, unless O1 is late or O2 is late.'],
  ['如果 O1 的总额没有超过 100 新元，则 O1 延误。', "If O1's total is at most 100 SGD, then O1 is late."],
  ['如果 O1 的总额和 O2 的总额之和超过 100 新元，则 O1 延误。', "If O1's total + O2's total is more than 100 SGD, then O1 is late."],
  // No … if the order …：说的是每一个那样的订单
  ['No order may be refundable if the order is late.', 'If an order is late, then the order must not be refundable.'],
  ['No order is refundable if the order is late.', 'If an order is late, then the order is not refundable.'],
  ["If the sponsor of O1's buyer is a member, then O1 is late.", "If O1's buyer's sponsor is a member, then O1 is late."],
  ["If O1's total is more than 10% of (O2's total + 5 SGD), then O1 is late.", '如果 O1 的总额超过 (O2 的总额 + 5 新元) 的 10%，则 O1 延误。'],
  // 说了“都”、both，就是每人两样都做
  ['小安和 Bob 都必须提交 O1 和 O2。', 'Both Ann and Bob must place O1 and O2.'],
  // 说了“都”，就是各自的
  ['如果 O1 和 O2 的总额都超过 5 新元，则为 O1 退款。', "If O1's total is more than 5 SGD and O2's total is more than 5 SGD, then refund O1."],
  ['如果某订单的状态是草稿或已付款，且该订单延误，则为该订单退款。', "For every order, if all of these hold:\n- the order's status is draft or the order's status is paid\n- the order is late\nthen refund the order."],
  // 省掉的主语只有一种可能
  ['如果小安提交某订单且延误，则为该订单退款。', '如果小安提交某订单，且该订单延误，则为该订单退款。'],
  ['如果有订单的总额超过 5 新元，则 O1 延误。', "If an order's total is more than 5 SGD, then O1 is late."],
  // 定语深处指回正在说的这一位；大类的名字指得到小类的那一位
  ['If a gold customer places an order, then the customer is a member.', '如果某黄金顾客提交某订单，则该黄金顾客是会员。'],
  ['If a member places an order, then the customer refers Ann.', '如果某会员提交某订单，则该会员推荐小安。'],
  ['Refund every order if the order is late.', '如果某订单延误，则为该订单退款。'],
  ['Which customers who place an order are members?', '哪些提交任何订单的顾客是会员？'],
  ['为 O1 退款，除非以下全部成立：\n- O1 延误\n- O1 是损坏的。', 'Refund O1, unless O1 is late and O1 is damaged.'],
  // 起了字母的，字母不同就是不同的人
  ['If customer A places O1 and customer B places O2, then O2 is late.', '如果顾客甲提交 O1，且顾客乙提交 O2，则 O2 延误。'],
  // 禁止做的事，说的是随便哪一个
  ['A customer must not refer Ann.', 'No customer may refer Ann.'],
  ['Every customer must not place an order that is late.', 'No customer may place any order that is late.'],
  // 说不上有两种读法的，就只留说得通的那种
  ['If no order is a late order placed by a member, then O1 is damaged.', 'If there is no order that is late and that at least 1 member places, then O1 is damaged.'],
  ['Neither Ann nor Bob places any order.', 'For every order, Ann does not place the order and Bob does not place the order.'],
  ['Every order must not be placed by Ann.', 'Ann must place no order.'],
  ['O1 是损坏的、延误的订单。', 'O1 is damaged and late.'],
  ['Ann places no order.', '小安没有提交任何订单。'],
  ['No order that is damaged is late.', '如果某订单是损坏的，则该订单没有延误。'],
  // 有了“都”，说的就是每位顾客各自的
  ['每个顾客提交的订单的数量都不得超过 5。', 'For every customer, the number of orders that the customer places must be at most 5.'],
  ['任何顾客提交的订单的数量都不得超过 5。', 'For every customer, the number of orders that the customer places must be at most 5.'],
  ['每个顾客都提交的订单的数量必须不超过 5。', 'The number of orders A such that (every customer places A) must be at most 5.'],
  ['顾客提交的订单的数量都不得超过 5。', 'For every customer, the number of orders that the customer places must be at most 5.'],
  ['每个推荐小安的顾客提交的订单的数量都不得超过 5。', 'For every customer, if the customer refers Ann, then the number of orders that the customer places must be at most 5.'],
  // “该顾客”只能是各自的那一位
  ['每个顾客提交的订单的数量不得超过该顾客推荐的顾客的数量。', 'For every customer, the number of orders that the customer places must be at most the number of customers that the customer refers.'],
  // “没有……都……”不成话，所以只剩一种
  ['每个没有顾客提交的订单都是可退款的。', 'Every order that no customer places is refundable.'],
  ['顾客没有提交的订单都是可退款的。', 'Every order that no customer places is refundable.'],
  ['Do not refund an order that is late.', 'If an order is late, then do not refund the order.'],
  ['If a customer places an order whose total is more than 1 SGD, then the customer is a member.', "If a customer places an order and the order's total is more than 1 SGD, then the customer is a member."],
  ['If an order is damaged or the order is late, then the order is refundable.', 'For every order, if the order is damaged or the order is late, then the order is refundable.'],
];

/** 每个被拒绝的句子，和拒绝的理由。 */
export const REFUSED: [text: string, code: string, word?: string][] = [
  // 定义只说一个词连接哪些东西；限制、次数、哪一种，不能悄悄进到新词里
  ...['An order can be refunded only once.', 'A customer can always cancel an order.', 'A customer can cancel an order twice.', 'An order can be cancelled by its buyer.', 'A customer can also cancel an order.',
    '顾客可以取消每个订单。', '顾客可以取消延误的订单。', '顾客可以取消订单两次。', '顾客可以随时取消订单。', '顾客可以取消或退回订单。', '顾客可以取消订单并退回订单。', '你可以只为延误的订单退款。', 'VIP 也是一种顾客。', '订单有总额通常，以新元计。', '快递通常是一种订单。', 'An order can usually be insured.', 'An order has an always fee in SGD.', 'A parcel most is a kind of order.',
    'A customer can cancel one order per day.', 'A customer can borrow one order.', 'A customer can rent an order for three weeks.', 'A customer can cancel an order subject to approval.', 'A customer can cancel an order without paying.', 'A customer can cancel nothing.', 'A customer can be allowed to cancel an order.', 'A customer can have one order.',
    '快递员可以签收包裹和座位。'.replace('快递员', '顾客').replace('包裹', '订单').replace('座位', '商店'), '顾客可以在商店延误时取消订单。', '顾客可以经商店同意取消订单。', '你可以飞延误订单。', '顾客或商店是一种商店。', '老客和新客是一种顾客。', '损坏或丢失的件是一种订单。',
    '顾客可以取消自己的订单。', '顾客可以取消他的订单。', '顾客可以取消其订单。', '顾客可以取消本店的订单。', '顾客可以取消当天的订单。', '顾客可以取消其他订单。', '顾客可以推荐自己。', '顾客可以每天取消订单。', '顾客可以被允许取消订单。', '订单可以是过期的和损坏的。', '订单可以是过期和损坏的。'].map((x): [string, string] => [x, 'odd-word']),
  // 把定义过的词反过来，当成另一个词：又是又不是，也看不出来
  ...['订单可以是不可退款的。', '订单可以是未延误的。', '非黄金顾客是一种顾客。', '顾客可以不提交订单。', '顾客可以是非会员。', 'An order can be non-refundable.', 'An order can be undamaged.'].map((x): [string, string] => [x, 'turned-word']),
  // 里面套着定义过的词：不许提交，管不管得到免费提交？
  ...['顾客可以免费提交订单。', '顾客可以提交当天订单。', '顾客可以付款后提交订单。', '顾客可以重新提交订单。', 'A customer can place an order for free.', 'A customer can quickly place an order.'].map((x): [string, string] => [x, 'word-inside']),
  ['订单可以是严重损坏的。', 'word-inside'],
  ['An order can be badly damaged.', 'word-inside'],
  // 属性至多一个值
  ['订单有两个收件人，是顾客。', 'many-values'],
  ['订单可以有多个收件人，是顾客。', 'many-values'],
  // 是在问，还是在说
  ['小安是不是会员。', 'phrase', '是不是'],
  ['小安是不是会员吗？', 'phrase', '是不是'],
  ['如果 O1 是不是损坏的订单，则小安是会员。', 'phrase', '是不是'],
  // 两条规则，后面跟不跟“除非”都是两条
  ['Do not refund a late order or a damaged order.', 'two-in-one'],
  ['Do not refund a late order or a damaged order, unless O1 is damaged.', 'two-in-one'],
  // “该顾客”只能往前指：后面才说到的顾客，不算
  ['如果某订单的总额超过 O1 的总额，则该顾客是会员，且顾客提交的订单的数量不得超过 5。', 'no-referent'],
  // 说“不”又带着“或”：两样都不，还是有一样不就行？
  ['The total of O1 or O2 must not exceed 5 SGD.', 'many-senses'],
  ['O1 or O2 must not have a total of more than 5 SGD.', 'many-senses'],
  ['If the total of O1 or O2 is not more than 5 SGD, then Ann is a member.', 'many-senses'],
  ['O1 或 O2 的总额不得超过 5 新元。', 'many-senses'],
  ['After you refund 2 orders, refund O1.', 'many-senses'],
  ['在你为 2 个订单退款之后，为 O1 退款。', 'many-senses'],
  // “No … may”里的宾语和“must not”里的一样，该问的都得问
  ['No customer may refer the customers who refer Bob.', 'many-senses'],
  ['No customer may refer the buyers of the late orders.', 'many-senses'],
  ["No order's total may be more than O1's total or O2's total.", 'many-senses'],
  ["No order's total may be more than the total of an order that Ann places.", 'many-senses'],
  ["No order's total may be more than O1's total or O2's total if the order is late.", 'many-senses'],
  // 过得了严的那个，就过得了另一个
  ["No order's total may be more than 5 SGD or 10 SGD.", 'idle-number'],
  ["O1's total must be at least 5 SGD and at most 10 SGD or 20 SGD.", 'many-senses'],
  ['The number of orders that Ann places must be at least 2 and at most 5 or 10.', 'many-senses'],
  ['如果 O1 的总额超过 5 新元或 10 新元，则 O1 是损坏的。', 'idle-number'],
  // 连条件里的那一件也不许了：说的是别的顾客，还是别的订单？
  ['If Ann places an order, then no customer may place an order.', 'bars-itself'],
  ['If a customer refers a customer, then no customer may refer a customer.', 'bars-itself'],
  ['If a shop sends O1 to Home, then no shop may send an order to Home.', 'bars-itself'],
  ['If a customer places more than 5 orders, then the customer must not place an order.', 'bars-itself'],
  ['No customer may place an order if Ann places an order.', 'bars-itself'],
  // 条件说在“或”里、说的是个数、说的是每一个，也一样
  ['If Ann places O1 or Bob places O2, then no customer may place O1.', 'bars-itself'],
  ['If Ann places exactly 1 order, then no customer may place any order.', 'bars-itself'],
  ['If the number of orders that Ann places is 1, then no customer may place any order.', 'bars-itself'],
  ['If Ann places every order, then no customer may place an order.', 'bars-itself'],
  ['如果小安提交某订单，则任何顾客都不得提交任何订单。', 'bars-itself'],
  // 指代不能指到后面才说的
  ["If a customer places at least 2 orders, then the order's buyer must refer at least 1 member who places an order that is not damaged.", 'out-of-reach'],
  ['Do not send the receipt of O1 to the sponsor of Ann or Bob.', 'many-senses'],
  ['No order may be refundable and damaged if the order is late.', 'if-two'],
  // 省了主语的后半句，前面不管怎么说到的另一位，都可能是它的主语
  ['哪些顾客甲使得小安推荐甲且是会员？', 'many-senses'],
  ['如果某顾客甲提交 O1 且小安推荐甲且是会员，则 Bob 是会员。', 'many-senses'],
  ['如果小安既推荐某顾客又是会员，则 Bob 是会员。', 'many-senses'],
  ['如果小安推荐某订单的买家且是会员，则 Bob 是会员。', 'many-senses'],
  ['如果小安推荐某订单的买家且提交该订单，则 Bob 是会员。', 'many-senses'],
  ['如果小安推荐 O1 的买家且是会员，则 Bob 是会员。', 'many-senses'],
  ['如果小安提交某订单且推荐某顾客且是会员，则 Bob 是会员。', 'many-senses'],
  ['如果小安推荐某顾客且提交某订单且是损坏的，则 Bob 是会员。', 'many-senses'],
  ['如果小安推荐至少 1 个顾客且是会员，则 Bob 是会员。', 'who-half'],
  ['如果小安推荐任何顾客且是会员，则 Bob 是会员。', 'who-half'],
  ['如果某顾客提交至少 2 个订单且延误，则为 O1 退款。', 'who-half'],
  // 没有提交过订单的顾客，也得有一个吗？
  ['At least 1 order that a customer places must be offered to the customer by Marina.', 'count-per'],
  ['Marina must offer at least 2 orders that a customer places to the customer.', 'count-per'],
  // 后一条里的“损坏的订单”，前面的“该订单”指不着它
  ['If an order is damaged or the order is late, then the order is refundable and no customer may place a damaged order.', 'two-in-one'],
  ['如果某订单是损坏的，或该订单延误，则该订单是可退款的，且任何顾客都不得提交总额超过 100 新元的订单。', 'two-in-one'],
  // 随便谁提交过的都算，还是一位一位地看？
  ['No customer may place every order that any customer places.', 'many-senses'],
  ['No shop may offer every order that any customer places to Ann.', 'many-senses'],
  // 连提交了它的那位也算，就自己打自己
  ['No customer may place any order that any customer places.', 'bars-itself'],
  // 定义里混进了“可能”
  ['你可以把订单的收据可能发给顾客。', 'odd-word'],
  // 各算各的，还是合在一起算？
  ['如果至少 1 个顾客提交的订单的数量超过 2，则小安是会员。', 'per-one'],
  ['至少 1 个顾客提交的订单的总额之和必须不超过 100 新元。', 'per-one'],
  ['买家是某会员的订单不得超过 5 个。', 'per-one'],
  ['买家是某黄金顾客的订单的总额之和不得超过 100 新元。', 'per-one'],
  // “必须有该订单”等于没说
  ['There must be an order if the order is not late.', 'no-referent'],
  ['If an order is older than 30 days, then the order is late.', 'phrase'],
  // 是一条规则，不是在给前面那一串起名字
  ['如果某顾客推荐小安，则该顾客是黄金顾客。', 'kind-claim'],
  // 两个名字的动词后面又说 both；whose 问的是人
  ['If O1 and O2 are both late, then refund O1.', 'phrase'],
  ['Whose buyer is Ann?', 'cannot-read'],
  ['Refund O1 as long as Ann is a member.', 'phrase'],
  // must not be a member or Bob and Ann：连着两个名字也一样
  ['Ann must not be a member or Bob and Ann and Bob must place at least 2 orders.', 'and-or-mix'],
  // 提交了 O1 的那位要是会员，算不算他？
  ['如果某顾客提交 O1，则任何会员都不得提交 O1。', 'bars-some'],
  ['If Ann places O1, then no gold customer may place O1.', 'bars-some'],
  // 一倍：一样多，还是多出一倍来？
  ['任何订单的总额都不得超过 O1 的总额的一倍。', 'one-fold'],
  // 他提交的每个，还是世上的每个？
  ['如果某顾客提交某订单且每个订单都是损坏的，则为 O1 退款。', 'all-whose'],
  ['If a customer places at least 1 order and every order is damaged, then refund O1.', 'all-whose'],
  // 是会员的是小安，还是这位顾客？
  ['如果某顾客的担保人是小安且是会员，则为 O1 退款。', 'who-half'],
  // 合在一起数，还是一人一份？
  ['小安或 Bob 提交的订单不得超过 5 个。', 'or-total'],
  // 两个都没超过，还是有一个没超过？
  ['如果 O1 或 O2 的总额不超过 100 新元，则为 O1 退款。', 'many-senses'],
  ['If the total of O1 or O2 is not more than 100 SGD, then refund O1.', 'many-senses'],
  // 前面的 is 管到 O2 吗：是说 O1 就是 O2，还是说 O2 也延误？
  ['O1 must not be late or O2.', 'bare-is'],
  ['Is O1 late or O2?', 'bare-is'],
  ['Ann must not be a member or Bob.', 'bare-is'],
  ['If O1 is late or O2, then Ann is a member.', 'bare-is'],
  ['小安不得是会员或 Bob。', 'bare-is'],
  ["If Ann is O1's buyer and Bob, then Ann is a member.", 'one-thing'],
  // 两个名字对两样东西：谁对谁
  ['Ann and Bob are the buyers of O1 and O2.', 'respectively'],
  ["If Ann and Bob are O1's buyer and O2's buyer, then O1 is late.", 'respectively'],
  // with 跟在名字后面：谁的商店
  ['If Ann refers Bob with a shop of Marina, then Ann is a member.', 'with-whom'],
  ['Every customer who refers Bob with a sponsor of Ann is a member.', 'with-whom'],
  // 什么也没做就已经成立的，等不出先后
  ['After you refund at most 1 order, refund O1.', 'idle-step'],
  ['After you refund not every order, refund O1.', 'idle-step'],
  ['在你为不到 1 个订单退款之后，为 O1 退款。', 'idle-step'],
  // older 说的是时间长短；日子 older 是更早
  ["If O1's total is at least 1 SGD older than O2's total, then Ann is a member.", 'span-word'],
  ["If O1's total is at least 1 SGD later than O2's total, then Ann is a member.", 'date-word'],
  // 数的是推荐的人，还是被推荐的人；次数不是个数
  ['有几个黄金顾客推荐的会员？', 'cannot-introduce'],
  ['有哪些会员推荐的顾客？', 'each-asks'],
  ['小安推荐超过 2 次顾客吗？', 'phrase'],
  // 谁都没有提交的，还是有哪位没有提交的
  ['有没有顾客没有提交的订单？', 'many-senses'],
  ['如果有顾客没有提交的订单，则小安是会员。', 'many-senses'],
  // “不是”管到哪里
  ['每个不是推荐小安的会员的顾客都推荐 Bob。', 'not-what'],
  // who 说的是人，紧挨着的却是订单
  ['Every customer who places an order who is late is a member.', 'who-thing'],
  ['Every order placed by a member who is late is refundable.', 'who-thing'],
  ['Every order that Ann places who is late is refundable.', 'who-thing'],
  // 有那么一位，他的都这样；还是有人沾边的都这样
  ['如果有顾客提交的订单都延误，则小安是会员。', 'there-own'],
  ['有顾客没有提交的订单都延误。', 'there-own'],
  // 没人提交的那些都这样，还是没有哪位顾客，他的都这样
  ['没有顾客提交的订单都是可退款的。', 'none-own'],
  ['如果没有顾客提交的订单都延误，则小安是会员。', 'none-own'],
  // 同一个关系里不同的记号指不同的东西：往后指也不行
  ['No customer may refer the customer.', 'not-itself'],
  // “有订单”说的是一个，“都”说的不止一个
  ['有订单的总额都超过 100 新元吗？', 'phrase'],
  ['如果有订单的买家都是会员，则小安是会员。', 'phrase'],
  ['谁都提交 O1？', 'phrase'],
  // 早晚说的是日子
  ['如果某订单的总额早于 O1 的总额，则小安是会员。', 'date-word'],
  ['如果某订单的账龄比 O1 的账龄至少早 10 天，则小安是会员。', 'date-word'],
  ["If O1's age is before 5 days, then Ann is a member.", 'date-word'],
  ["If O1's status is not draft and paid, then Ann is a member.", 'one-thing'],
  ["How many orders' buyers does Ann refer?", 'count-what'],
  // 几个订单的总额：各自的，还是合起来的？
  ['至少 2 个订单的总额超过 100 新元吗？', 'count-total'],
  ['小安提交的恰好 2 个订单的总额超过 100 新元吗？', 'count-total'],
  ['必须有至少 2 个订单的总额超过 100 新元。', 'count-total'],
  ['If the total of at least 2 orders is more than 100 SGD, then Ann is a member.', 'count-total'],
  ['If at least 2 orders have a total of more than 100 SGD, then Ann is a member.', 'count-total'],
  // 问到的那张，可能就是损坏的那张
  ['哪些订单是损坏的订单的买家提交的？', 'again-a'],
  ['Which orders does the buyer of a damaged order place?', 'again-a'],
  ['顾客可以取消某订单的买家。', 'odd-word'],
  // 后一个数的是哪些？
  ['小安提交的订单不得超过 2 个且顾客不得超过 3 个。', 'count-whose'],
  ['如果小安提交的订单超过 2 个且商店超过 3 个，则小安是会员。', 'count-whose'],
  // 没有这一天
  ['The refund date is 2026-02-30.', 'no-such-day', '2026-02-30'],
  ['退款日是 2026-13-01。', 'no-such-day', '2026-13-01'],
  ['A material is one of: paper and cardboard, lost or stolen.', 'odd-word'],
  ['A customer can cancel the order.', 'slot-article'],
  ['A customer can cancel orders.', 'slot-article'],
  ['顾客可以取消会员。', 'prop-as-kind'],
  ['A late order is a kind of order.', 'sayable'],
  ['延误的订单是一种订单。', 'sayable'],
  // 条件写在句尾
  ['Refund an order if Ann is a member.', 'which-one'],
  ['Ann places an order if Bob is a member.', 'needs-name'],
  ['Ann places O1 if Ann is a member, and Ann places O2.', 'unless-and'],
  ['Refund O1 if Ann is a member, and O1 is damaged.', 'unless-and'],
  ['Ann must place O1, and refer Bob if Ann is a member.', 'if-two'],
  ['Every customer must refer Ann and must refer Bob if the customer is a member.', 'if-two'],
  ['Ann refers Bob and places O1 if Ann is a member.', 'if-two'],
  ['O1 is late and damaged if Ann is a member.', 'if-two'],
  ['每个订单都是可退款的且延误的，除非小安是会员。', 'unless-two'],
  ['Ann must refer Bob and must place O1 unless Ann is a member.', 'unless-two'],
  ['每个会员都必须推荐 Bob 且提交 O1，除非 O1 延误。', 'unless-two'],
  // 不像名字的，先问一句：不然一句规则就成了起名字
  ...['会员均是黄金顾客。', '凡会员都是顾客。', 'VIP 都是黄金顾客。', '老顾客是黄金顾客。', '小丽也是顾客。', '小丽、小强都是顾客。', '大家是顾客。', '他们是顾客。', '多数会员是黄金顾客。', '只有会员是黄金顾客。', '其他人是顾客。', '小丽目前是顾客。', '小丽不再是顾客。', '有效期一般是 30 天。',
    '员工是顾客。', '未成年人是顾客。', '赠品是订单。', '海外订单是订单。', 'VIP 客户是顾客。', '东方商店是商店。',
    'Members are gold customers.', 'Most customers are gold customers.', 'Old customers are gold customers.', 'Only members are gold customers.', 'Everyone is a customer.', 'They are customers.', 'Usually Cy is a customer.', 'Bank of China is a shop.'].map((x): [string, string] => [x, 'not-a-name']),
  // 复数名词前后：每个，还是合起来？两样都是，还是各有各的？
  ['No customer may place orders with a total of more than 100 SGD.', 'each-or-total'],
  ['If a customer places at least 2 orders with a total of more than 100 SGD, then the customer is a member.', 'each-or-total'],
  ['No customer may place damaged and late orders.', 'both-or-each'],
  ['All late and damaged orders are refundable.', 'both-or-each'],
  // 状态的取值，不是订单的一种样子
  ...['O1 is paid.', 'Which orders are paid?', 'Every paid order is late.', 'O1 是已付款。', '哪些订单是已付款？', '每个已付款的订单都延误。'].map((x): [string, string] => [x, 'say-attr']),
  // 只说了一次的字母，想说的多半是叫这个名字的那一个
  ...['小安必须提交订单甲。', '任何顾客都不得推荐顾客甲。', '任何订单的总额都不得超过订单甲的总额。', '如果小安提交订单甲，则 O1 延误。', '小安提交订单甲吗？', '为订单甲退款。', 'Ann must place order A.', 'If Ann places order A, then O1 is late.', 'Which customers place order A?'].map((x): [string, string] => [x, 'letter-once']),
  // 易歧义的词
  ['The orders are all late.', 'trap', 'all'],
  ['Only members are refundable.', 'trap', 'Only'],
  ['If an order is late, then refund it.', 'trap', 'it'],
  ['Anyone who places O1 is a member.', 'trap', 'Anyone'],
  ['Every order should be refundable.', 'trap', 'should'],
  ["If an order's age is within 30 days, then the order is refundable.", 'trap', 'within'],
  ["If an order's age is at most 1 month, then the order is refundable.", 'trap', 'month'],
  ['If an order is large, then the order is refundable.', 'trap', 'large'],
  ['If a customer can place an order, then the customer is a member.', 'trap', 'can'],
  ["O1's total is $120.", 'trap', '$'],
  ['各订单都是可退款的。', 'trap', '各'],
  ['只有会员是可退款的。', 'trap', '只有'],
  ['如果某订单的账龄在 30 天以内，则该订单是可退款的。', 'trap', '以内'],
  ['如果某订单延误，则为它退款。', 'trap', '它'],
  ['每个订单都应当是可退款的。', 'trap', '应当'],
  ['如果某订单的账龄不超过 1 个月，则该订单是可退款的。', 'trap', '个月'],
  ['O1 的总额是 120 元。', 'trap', '元'],
  ['小安和小红是会员。', 'trap', '和'],
  ['The refund date is 03/04/2026.', 'odd-date', '03/04/2026'],
  ["O1's total is 1,000 SGD.", 'odd-number', '1,000'],
  // 没定义的词
  ['Carol places O1.', 'undefined', 'Carol'],
  ['小红提交 O1。', 'undefined', '小红'],
  ['Ann buys O1.', 'undefined', 'buys'],
  ['A customer can buy a product.', 'undefined', 'product'],
  ['顾客可以是加急订单。', 'place-or-word', '订单'],
  ['If an oder is late, then refund the order.', 'undefined', 'oder'],
  // 一个记号只有一个意思
  ['An order is a kind of thing.', 'already-defined'],
  ['A customer can place an order.', 'already-defined'],
  ['An order can be late.', 'already-defined'],
  ['Ann is an order.', 'never-kind'],
  ['Ann is a damaged order.', 'never-kind'],
  ['O1 is an order.', 'always-kind'],
  // 较大的订单：毛病是没说界线；两个数里取较大的，才是保底、封顶
  ['每个总额较大的订单都是可退款的。', 'trap', '较大'],
  ['每个较大的订单都是可退款的。', 'trap', '较大'],
  ['O1 的总额是 5 新元和 10 新元中较大的。', 'phrase', '和'],
  // 到某一天为止：那一天算不算
  ['2026 年 12 月 31 日前提交的订单都是可退款的。', 'phrase', '前'],
  ['2026-12-31 前提交的订单都是可退款的。', 'phrase', '前'],
  ['Orders placed by 31 December 2026 are refundable.', 'trap', 'by'],
  // 白马非马：“不是”前面说的是哪些，不是在起名字
  ['No gold customer is a customer.', 'always-kind'],
  ['任何黄金顾客都不是顾客。', 'always-kind'],
  ['每个黄金顾客都不是顾客。', 'always-kind'],
  ['小安不是顾客。', 'always-kind'],
  ['小安不是订单。', 'never-kind'],
  ['黄金顾客不是顾客。', 'bare-noun', '黄金顾客'],
  // 形式不对
  ['O1 places O2.', 'wrong-kind'],
  ["Ann's total is 5 SGD.", 'no-attribute'],
  ["If an order's age is at most 30, then the order is refundable.", 'unit-missing'],
  ["If an order's age is at most 30 SGD, then the order is refundable.", 'units-differ'],
  ["If an order's coupon is not \"X10\", then the order is refundable.", 'maybe-missing'],
  ['If an order has a total, then the order is refundable.', 'always-has'],
  ["If an order is late, then the order's total is 5% of O1's total + 2 SGD.", 'mixed-sum'],
  // 指代
  ['If an order is late, then the customer is a member.', 'no-referent'],
  ['If customer A refers customer B, then the customer is a member.', 'two-referents'],
  ['If a customer is a member, then the customer refers Ann, unless an order is late or the shop sends O1 to Home.', 'no-referent'],
  ['If customer A refers customer B, then C is a member.', 'no-referent'],
  // 每满一周，还是按比例？
  ["If an order is late, then the order's total is 5 SGD for every week of the order's age.", 'for-every', '5 SGD for every week'],
  ["If an order is late, then the order's total is 1 SGD for each day of the order's age.", 'for-every', '1 SGD for each day'],
  ["If an order is late, then the order's total is 1 SGD for every late order.", 'for-every', '1 SGD for every'],
  ["If an order is late, then the order's total is O1's total minus 1 SGD plus 2 SGD.", 'mixed-sum'],
  ["If an order is late, then the order's total is 10% of O1's total plus 2 SGD.", 'mixed-sum'],
  ['如果某订单延误，则该订单的总额是 O1 的总额减 1 新元加 2 新元。', 'mixed-sum'],
  ['Not every customer must place an order.', 'not-must'],
  ['If an order is late and the damaged order is refundable, then refund the order.', 'the-which', 'the damaged order'],
  // the order that …：只有一个吗
  ['The order that Ann places is late.', 'the-one', 'The order'],
  ['The order placed by Ann is late.', 'the-one', 'The order'],
  ['The members refer Ann.', 'the-one', 'The members'],
  ['O1 is placed by either Ann or Bob.', 'trap', 'either'],
  ['Every order that is placed by 2026-03-31 is late.', 'trap', 'by'],
  ['The number of orders that Ann places is 2.', 'bound-count'],
  ['不是会员的顾客推荐小安。', 'bare-noun', '不是会员的顾客'],
  ['没有顾客提交的订单是否延误？', 'bare-noun', '没有顾客提交的订单'],
  ['O1 is placed by the members.', 'the-one', 'the members'],
  // 又来一个 an order：是另外一个，还是可能就是刚才那个
  ['If an order is late and an order is damaged, then O2 is late.', 'again-a'],
  ['If a customer is a member and a customer refers Ann, then O1 is late.', 'again-a'],
  ['If there is an order that is late and there is an order that is damaged, then O2 is late.', 'again-a'],
  ['如果某订单延误，且某订单是损坏的，则 O2 延误。', 'again-a'],
  ['If customer A refers customer B and a customer is a member, then O1 is late.', 'again-a'],
  ['O2 is late, unless an order is damaged and an order is late.', 'again-a'],
  ['Is it so that an order is late and an order is damaged?', 'again-a'],
  ['如果有顾客提交 O1，且有顾客推荐小安，则 O2 延误。', 'again-a'],
  ['If a customer places an order that Marina offers to a customer, then O2 is late.', 'again-a'],
  // 说得通、但里面指代还没说清的那种读法，不能当它读不通丢掉
  ['每个顾客推荐的每个顾客都提交 O1，除非该顾客是会员。', 'two-referents'],
  // 某订单的买家提交某订单：可能就是那一张
  ["If an order's buyer places an order, then O1 is late.", 'again-a'],
  ['如果某订单的买家提交某订单，则 O1 延误。', 'again-a'],
  // 名字用不着定语来说清是哪一个
  ["If O1's buyer who is a member places O1, then O1 is late.", 'rel-on-one'],
  ['What is the total of the orders that are late?', 'one-value'],
  // 算式里也不能随手引一个
  ['The total of an order that is late plus 5 SGD must be at most 10 SGD.', 'quantified-sum'],
  ["O1's total must be at most the total of an order plus 5 SGD.", 'quantified-sum'],
  ['If O1 is late, then the total of an order that is damaged times 2 must be at most 10 SGD.', 'quantified-sum'],
  // 一样东西不会同时是两样
  ["O1's status must be draft and paid.", 'one-thing'],
  ['O1 的状态必须是草稿、已付款。', 'one-thing'],
  ['每个订单的买家都必须是小安和 Bob。', 'one-thing'],
  ['Refund every order whose status is draft and paid.', 'one-thing'],
  ['为 O1 退款，除非 O1 的状态是草稿、已付款。', 'one-thing'],
  ["Ann and Bob are O1's buyer.", 'one-thing'],
  // 谁去退款？
  ['No customer may place O1 and refund O1.', 'who-does'],
  ['Ann must place O1 and refund O1.', 'who-does'],
  ['小安必须提交 O1，且为 O1 退款。', 'who-does'],
  // 一位共同的担保人，还是各有各的？
  ['The sponsor of Ann and Bob is a member.', 'one-of-both'],
  ['The sponsor of Ann and Bob must place O1.', 'one-of-both'],
  // 会员本人也算吗？
  ['每个会员或小安推荐的顾客都必须提交 O1。', 'or-noun'],
  ['如果 Bob 是会员或小安推荐的黄金顾客，则 O1 延误。', 'or-noun'],
  ['Bob 必须推荐每个会员或不是会员的顾客。', 'and-also'],
  ['如果小安推荐某会员或是黄金顾客，则 O1 延误。', 'and-also'],
  // 逗号后面跟着“或”：头一项是另外一个条件，还是三样里有一样就行？
  ['如果 O1 延误，O1 是损坏的或 O1 是可退款的，则 O2 延误。', 'comma-and'],
  // Bob 是外加的一位，还是定语里的？
  ['Every customer who refers Ann and Bob must place O1.', 'and-also'],
  ['If at least 2 customers who refer Ann and Bob place O1, then O1 is late.', 'and-also'],
  ['Refund every order that is late and O1.', 'and-also'],
  ['为每个延误的订单和 O1 退款。', 'and-also'],
  ['每个会员和小安都必须提交 O1。', 'and-also'],
  // 谁对谁
  ['Ann and Bob must place O1 and O2.', 'respectively'],
  ['小安和 Bob 提交 O1 和 O2。', 'respectively'],
  ['If O1 and O2 are placed by Ann and Bob, then O1 is late.', 'respectively'],
  ['Ann and Bob are members and place O1 and O2.', 'respectively'],
  ['The buyers of O1 and O2 are Ann and Bob.', 'respectively'],
  ['O1 和 O2 的买家不是小安和 Bob。', 'respectively'],
  // 谁必须
  ['必须为 O1 退款。', 'who-must'],
  ['Must refund O1.', 'who-must'],
  // every 后面不带字母
  ['Every customer A who refers Ann must place O1.', 'every-letter'],
  ['Refund every order A that is late.', 'every-letter'],
  // 两头都有的数目
  ['如果小安提交至少 2 个且至多 5 个订单，则 O1 延误。', 'two-counts', '至'],
  ['If Ann places at least 2 and at most 5 orders, then O1 is late.', 'two-counts', 'at'],
  // 后半句少了动词
  ['任何顾客都不得提交超过 5 个订单或超过 2 个延误的订单。', 'say-verb'],
  ['任何顾客都不得提交超过 5 个订单且总额超过 100 新元的订单。', 'say-verb'],
  ['No customer may place more than 5 orders or more than 2 orders that are late.', 'say-verb'],
  // 问一个数，里面不能再引出一样来
  ['What is the number of orders that a customer places?', 'cannot-introduce'],
  // 是哪一个：藏在“……的买家”里也一样
  ['Refund an order that is late.', 'which-one'],
  ['Send the receipt of an order to Ann.', 'which-one'],
  // 数的是订单，还是买家
  ['至少 2 个订单的买家必须提交 O1。', 'count-what'],
  ['If the buyer of at least 2 orders is a member, then O1 is late.', 'count-what'],
  ['如果 O1 的买家是某顾客，则 O1 延误。', 'always-kind'],
  ['如果某会员推荐某黄金顾客，则该顾客提交 O1。', 'two-referents'],
  ['每个提交损坏的订单的顾客都是会员。', 'bare-noun', '损坏的订单”'],
  // 只在“或”的一支里引出来，另一支没说到它
  ['If Ann places an order or O1 is late, then refund the order.', 'out-of-reach'],
  ['If Ann places order A or Bob places order B, then refund A.', 'out-of-reach'],
  // 订单的买家也是一位顾客
  ["If a member places an order and the order's buyer refers Ann, then the customer places O1.", 'two-referents'],
  // 同一个关系里，不同的记号指不同的东西
  ['没有顾客推荐该顾客。', 'not-itself'],
  ['Every customer refers the customer.', 'not-itself'],
  // “除非……，且……”里的“且”归谁；“不要……且……”管到哪里
  ['小安是会员，除非 O1 延误，且 Bob 是会员。', 'unless-and'],
  ['Ann is a member, unless O1 is late, and Bob is a member.', 'unless-and'],
  ['Do not refund O1 and refund O2.', 'not-and'],
  ['不要为 O1 退款，且为 O2 退款。', 'not-and'],
  ['How many orders do at least 2 customers place?', 'each-asks'],
  ['Must Ann place O1?', 'ask-must'],
  ['为什么小安必须提交 O1？', 'ask-must'],
  ['为每个满足以下任一项的订单退款：\n- 该订单延误。', 'list-place'],
  ["O1's total is 1.500 SGD.", 'odd-number', '1.500'],
  // 句尾的 if 管几个结论
  ['O1 is late, and O2 is damaged if Ann is a member.', 'if-two'],
  ['Refund O1 and refund O2 if Ann is a member.', 'if-two'],
  ['How many orders does a customer place?', 'each-asks'],
  ['Which orders does a member place?', 'each-asks'],
  ['Is no order late?', 'not-asked'],
  ['Is O1 damaged and not late?', 'not-asked'],
  ['Does Ann place no order?', 'not-asked'],
  // “没有哪个必须……”只是说没有这个要求
  ['Neither Ann nor Bob must place O1.', 'not-must'],
  ['If neither Ann nor Bob does not place every order, then O1 is late.', 'list-mixed'],
  // 条件之外的“某”：心里有数的那一个
  ['小安必须提交某订单。', 'needs-name'],
  ['某顾客必须提交 O1。', 'needs-name', '某'],
  ['小安提交某订单吗？', 'needs-name'],
  ['没有顾客必须提交 O1。', 'not-must'],
  ['没有顾客不得提交 O1。', 'not-must'],
  ['No customer must place O1.', 'not-must'],
  ['没有顾客提交的订单不得延误。', 'bare-noun', '没有顾客提交的订单'],
  ['没有提交 O1 的顾客不得推荐小安。', 'bare-noun', '没有提交 O1 的顾客'],
  ['如果小安推荐没有提交 O1 的顾客，则 O1 延误。', 'bare-noun', '没有提交 O1 的顾客'],
  ['至多 1 个顾客必须提交 O1。', 'most-must'],
  ['At most 1 customer must place O1.', 'most-must'],
  // “the customer”是哪一位
  ['A customer must not refer a customer, unless the customer is a member.', 'two-referents'],
  ['A customer must not refer a gold customer, unless the customer is a member.', 'two-referents'],
  // 否定的问句：答“是”是什么意思，中英文正好相反
  ['Is Ann not a member?', 'not-asked'],
  ['Is not every order damaged?', 'not-asked'],
  ["Isn't Ann a member?", 'not-asked'],
  ['提交订单的顾客都是会员。', 'bare-noun', '订单'],
  ['小安没有提交的订单不得被 Marina 寄到家。', 'bare-noun', '小安没有提交的订单'],
  ['任何顾客都不必提交 O1。', 'trap', '不必'],
  ['Ann need not place O1.', 'trap', 'need'],
  ['每个订单的总额与账龄之和不得超过 5。', 'write-sum', '与'],
  ['小安不是会员吗？', 'not-asked'],
  ['小安没有提交任何订单吗？', 'not-asked'],
  ['Who is late?', 'trap', 'Who'],
  ['谁延误？', 'trap', '谁'],
  ['某顾客提交的订单都延误。', 'needs-name'],
  ['某顾客提交至少 2 个订单。', 'needs-name'],
  // 名词前面要写明是哪些，属性前面要写明是谁的
  // 前面说到过一个订单，后面的“订单”说的也可能是它
  ['如果某订单延误，则小安不得提交订单。', 'bare-noun', '订单'],
  ['每个顾客都没有提交订单。', 'bare-noun', '订单'],
  ['哪些顾客提交订单？', 'bare-noun', '订单'],
  ['顾客必须提交至少 1 个订单。', 'bare-noun', '顾客'],
  ['每个顾客都必须提交损坏的订单。', 'bare-noun', '损坏的订单'],
  ['如果某订单是损坏的且账龄超过 7 天，则该订单是可退款的。', 'bare-attr', '账龄'],
  ['Customers must place at least 1 order.', 'bare-noun', 'Customers'],
  ['Customers must be members.', 'bare-noun', 'Customers'],
  ['If a customer places orders, then the customer is a member.', 'bare-noun', 'orders'],
  ['If order is late, then refund the order.', 'bare-noun', 'order'],
  ['If an order is damaged and age is more than 7 days, then the order is refundable.', 'bare-attr', 'age'],
  // “损坏”要说成“是损坏的”
  ['如果某订单延误或者损坏，则为该订单退款。', 'say-is', '损坏'],
  ['O1 损坏。', 'say-is', '损坏'],
  // 被动句藏起了是谁
  ['If an order is not placed, then refund the order.', 'passive', 'placed'],
  // 时态：这里的句子不说是什么时候的事
  ['If a customer placed O1, then the customer is a member.', 'tense', 'placed'],
  ['If a customer has placed O1, then the customer is a member.', 'tense', 'has placed'],
  ['小安提交了 O1。', 'trap', '了'],
  ['小安已提交 O1。', 'trap', '已'],
  ['You cannot refund O1.', 'trap', 'cannot'],
  ['Every one of the orders is late.', 'trap', 'one'],
  ['If an order is late, then refund that order.', 'trap', 'that'],
  // 顾客的订单：两者是什么关系
  ["If a customer's order is damaged, then the customer is a member.", 'of-what', 'order'],
  ['如果某顾客的订单是损坏的，则该顾客是会员。', 'of-what', '订单'],
  // 一句话说一件事
  ['如果某订单延误，则为该订单退款；该订单是损坏的。', 'one-sentence', '；'],
  ['如果某订单延误，则为该订单退款，把该订单的收据发给小安。', 'comma-and'],
  ['If an order is late, then refund the order, send the receipt of the order to Ann.', 'comma-and'],
  // 订单不是数
  ['每个超过 100 新元的订单都延误。', 'not-comparable'],
  ['任何顾客都不得提交超过 100 新元的订单。', 'not-comparable'],
  // 禁止的那一样提到了句首，后一个结论就平白多了个“如果有会员”：是两条规则
  ['If O1 is late, then Ann must not refer a member and O2 is late.', 'two-in-one'],
  ['如果 O1 延误，则小安不得推荐会员，且 O2 延误。', 'two-in-one'],
  ['A customer must not place O1 and O2 is late.', 'two-in-one'],
  ['If O1 is late, then Ann must not refer a member or a gold customer and O2 is late.', 'two-in-one'],
  // 东西说在了最前面
  ['任何订单，小安都不得提交。', 'object-first', '任何订单'],
  ['每个延误的订单，小安都必须提交。', 'object-first', '每个延误的订单'],
  ['O1，小安不得提交。', 'object-first', 'O1'],
  // 没做的事不算一步；两层“不”；两种问法；写定的数
  ['After you refund no order, refund O1.', 'phrase'],
  ['在你没有为 O1 退款之后，为 O2 退款。', 'phrase'],
  ['No customer may refer neither Ann nor Bob.', 'list-mixed'],
  // 且、或混用：换一种先后就指不到“该订单”，也还是一种读法
  ['If Ann places an order or O1 is late and an order\'s total is at least 5 SGD, then the order is refundable.', 'and-or-mix'],
  ['如果小安提交某订单，或 O1 延误，且某订单的总额不低于 5 新元，则该订单是可退款的。', 'and-or-mix'],
  // 有一种读法是两条规则、一句话装不下：不能丢掉它，拿剩下的那种交差
  ['If O2 is late, then no more than 2 customers may place every order and it must hold that Ann places O1 or Ann places O2 and every order that is damaged is late.', 'two-in-one'],
  ['如果有延误的订单，则 O1 是损坏的，且提交每个订单的顾客的数量必须至少为 2。', 'two-in-one'],
  ['No customer may both refer neither Ann nor Bob and place O1.', 'list-mixed'],
  ['No customer refers neither Ann nor Bob or refers a gold customer.', 'list-mixed'],
  ['哪些订单是不是损坏的？', 'cannot-read'],
  ['It must hold that 5 SGD is not 10 SGD.', 'fixed-already'],
  ['5 新元必须低于 10 新元。', 'fixed-already'],
  ['如果某订单的总额比 O1 的总额多 10 新元，则该订单延误。', 'phrase', '比'],
  ['如果某订单的总额低于 O1 的总额 3 倍，则该订单延误。', 'cannot-read'],
  ['Orders placed by Ann are refundable.', 'bare-noun', 'Orders'],
  ['Non-member customers must place O1.', 'bare-noun', 'Non-member customers'],
  ['Every customer with at least 3 orders is a member.', 'trap', 'with'],
  ['What does Ann place?', 'trap', 'What'],
  ['小安提交什么？', 'trap', '什么'],
  ['Refund late orders.', 'bare-noun', 'late orders'],
  ['What is the total of O1 and O2?', 'one-value'],
  ['What is the number of orders that every customer places?', 'one-value'],
  ['How many orders does every customer place?', 'each-asks'],
  ['Which orders does every customer place?', 'each-asks'],
  ['每个顾客提交多少个订单？', 'each-asks'],
  ['每个顾客提交的哪些订单延误？', 'each-asks'],
  ['O1 和 O2 的总额是多少？', 'one-value'],
  ['如果某订单延误，则该订单的总额是 O1 的总额加 10 新元的 3 倍。', 'mixed-sum'],
  ['如果某订单被提交，则为该订单退款。', 'by-whom', '被'],
  // 没说死，不能断言
  ['There is an order that is late.', 'needs-name'],
  ['Ann places at least 1 order.', 'needs-name'],
  ['There is no shop.', 'names-settle'],
  ['O1 is late or O1 is damaged.', 'or-claim'],
  ['Ann or Bob is a member.', 'or-claim'],
  ['小安或 Bob 是会员。', 'or-claim'],
  ['O1 是损坏的或可退款的。', 'or-claim'],
  ["O1's total is at most 5 SGD.", 'bound-claim'],
  ['Refund an order that is late.', 'which-one'],
  // 有两说，而另一种说法这里用不着
  ['Do not refund every order that is late.', 'not-every-do'],
  ['不要为每个延误的订单退款。', 'not-every-do'],
  ['Not every order must be damaged.', 'not-must'],
  ['不是每个订单都必须是损坏的。', 'not-must'],
  ['If an order is damaged, then the order is refundable and refund the order, unless Ann is a member.', 'unless-two'],
  ['如果某订单是损坏的，则该订单是可退款的，且该订单延误，除非小安是会员。', 'unless-two'],
  ['有顾客提交 O1。', 'needs-name'],
  // “都”前面要不止一样东西
  ['小安都是会员。', 'one-all', '都'],
  ['如果某订单都延误，则为 O1 退款。', 'one-all', '都'],
  ['为小安提交的订单退款。', 'bare-noun', '小安提交的订单'],
  // 说了多少，没说哪几个
  ['No customer places more than 2 orders.', 'bound-count'],
  ['没有顾客提交超过 2 个订单。', 'bound-count'],
  ['At least 1 customer who places the order refers at most 1 customer.', 'no-referent'],
  ['At least 2 customers who place the order place at most 1 order.', 'no-referent'],
  // “该顾客”也可能是那位黄金顾客、那位会员
  ['If a gold customer refers a customer, then the customer is a member.', 'two-referents'],
  ['If a member refers a customer, then the customer places O1.', 'two-referents'],
  ['If customer A refers Ann and order A is late, then refund O1.', 'letter-again'],
  ['Ann places O1', 'unfinished'],
];

/** 人们说惯了、这里不收的说法：不光说不行，还要说得出该怎么写。最后一栏是提示里一定要有的字。 */
export const SAY: [text: string, code: string, hint: string][] = [
  ['损坏的订单的买家是会员。', 'bare-noun', '每个损坏的订单'],
  ['提交 O1 的顾客的担保人是会员。', 'bare-noun', '每个提交 O1 的顾客'],
  ['小安有几个订单？', 'has-what', '小安提交多少个订单'],
  ['如果 O1 的账龄早于 2026年12月1日，则 O1 延误。', 'phrase', '2026-12-01'],
  ["If O1's age is before December 1, 2026, then O1 is late.", 'phrase', '2026-12-01'],
  ['会员均是黄金顾客。', 'not-a-name', '「会员均」'],
  ['A customer who places O1 can refer Ann.', 'trap', '“No … may …”'],
  ['延误的订单可以退款。', 'trap', '不得'],
  ['Who can place O1?', 'trap', '“No … may …”'],
  ['Which order has the largest total?', 'phrase', 'the largest total of the orders'],
  ['如果某订单的总额超过 100 新元且延误，则该订单是可退款的。', 'wrong-kind', '且该订单'],
  ['每个提交损坏订单的顾客都是会员。', 'bare-noun', '某个损坏订单'],
  ['甲是订单。', 'no-referent', '“「甲」是……”'],
  ['B is a customer.', 'no-referent', 'put it in quotes'],
  ['Which orders are paid?', 'say-attr', 'whose status is'],
  ['会员不可以推荐小安。', 'trap', '不得'],
  ['谁提交订单？', 'bare-noun', '每个订单'],
  ['谁是小安的担保人？', 'phrase', '小安的担保人是谁'],
  ['Marina 把小安提交的订单都寄到家。', 'bare-noun', '小安提交的每个订单'],
  ['O1 的买家和 O2 的买家都是会员。', 'phrase', 'O1 和 O2 的买家都'],
  ["O1's buyer and O2's buyer must be members.", 'phrase', 'two sentences'],
  ['哪些订单没有被寄到家？', 'by-whom', '某商店把某订单寄到某地址'],
  ['如果某订单的买家是任何会员，则该订单是可退款的。', 'phrase', '“是会员”'],
  ["If an order's buyer is any member, then the order is refundable.", 'phrase', 'is a member'],
  ['如果小安推荐至少 1 个顾客且是会员，则 Bob 是会员。', 'who-half', '说到的顾客'],
  ['O1 的总额超过 O2 的总额加 10% 吗？', 'plus-percent', '110%'],
  ['如果顾客甲提交订单甲，则顾客甲是会员。', 'letter-again', '不能再叫一个订单'],
  ['如果某订单的总额超过 100 新元且没有优惠码，则该订单延误。', 'no-attribute', '且该订单没有优惠码'],
  ["If an order's total is more than 100 SGD and has no coupon, then the order is late.", 'no-attribute', 'the order has no coupon'],
  ['每个会员都不得提交 O1 或推荐小安且提交 O2。', 'and-or-mix', '哪个先算'],
  ['If a customer refers Ann, then the customer is a member and must refer Bob.', 'who-must', 'and the customer must'],
  ['任何订单的总额都不得低于 O1 的总额减 40%。', 'plus-percent', '少这么多，写“……的 60%”'],
  ['Marina must offer Ann O1.', 'dative', 'offer O1 to Ann'],
  ['If Marina offers Ann an order that is late, then Ann is a member.', 'dative', 'offers an order that is late to Ann'],
  ["Is O1's total more than O2's total + 10%?", 'plus-percent', '110% of'],
  ['O1 的总额超过 O2 的总额 10 新元吗？', 'phrase', '10 新元'],
  ['如果以下各项都成立：\n- 小安提交 O1 或\n- O1 延误\n则小安是会员。', 'list-join', '末尾不写“或”'],
  ['If all of these hold:\n- Ann places O1 or\n- O1 is late\nthen Ann is a member.', 'list-join', 'without “or”'],
  ['What is the total of the late order?', 'the-which', 'late order'],
  ['Why is O1 not late and damaged?', 'phrase', 'neither late nor damaged'],
  ['Ann, who is a member, places O1.', 'phrase', 'two sentences'],
  ['小安或小博必须提交 O1。', 'undefined', '小博是顾客'],
  ['小丽是关员。', 'undefined', '关员是一种事物'],
  ['张三、李四是关员。', 'undefined', '关员是一种事物'],
  ['任何订单的总额都不得超过两万五新元。', 'odd-number', '写成数字'],
  ['任何订单的总额都必须在 5 万新元以内。', 'trap', '不超过'],
  ["O1's total is 10 000 SGD.", 'odd-number', '10000'],
  ["If O1's total is more than O2's total by 10%, then O1 is late.", 'phrase', 'at least 5 SGD more than'],
  ['If a customer places at least 1 order, then refund the order.', 'out-of-reach', 'only counted'],
  ['No customer may place orders with a total of more than 100 SGD.', 'each-or-total', 'the sum of the'],
  ['Every order must have a weight of at most 100 SGD.', 'undefined', '“An order has a weight in SGD”'],
  ['If O1 is late then refund O1 and if O2 is late then refund O2.', 'phrase', 'a second sentence'],
  ['Refund O1 if O1 is late, and refund O2.', 'and-do', 'put the condition first'],
  ['Refund O1 if O2 is late and refund O2.', 'and-do', 'put the condition first'],
  ['If O1 is late, then refund O1 or refund O2.', 'or-do', 'Who decides'],
  ['如果 O1 延误，则为 O1 退款或为 O2 退款。', 'or-do', '由谁来定'],
  ['Is O1 late if O1 is damaged?', 'phrase', 'the question on its own'],
  ['If you refund an order, then the order is late.', 'phrase', 'After you refund'],
  ['如果你为某订单退款，则该订单延误。', 'phrase', '在你为某订单退款之后'],
  ['After a customer places an order, refund the order.', 'phrase', 'If an employee'],
  ['在某顾客提交某订单之后，为该订单退款。', 'phrase', '如果'],
  ['Before you refund an order, a customer must place the order.', 'phrase', 'unless'],
  ['If the buyer of O1 and the buyer of O2 are members, then refund O1.', 'phrase', 'one by one, or added up'],
  ['如果 O1 的总额或账龄超过 5，则为 O1 退款。', 'each-apart', '各说一遍'],
  ['If at least 2 of O1 and O2 are late, then refund O1.', 'phrase', 'at least 2 orders that'],
  ['If at least 50% of the orders are late, then refund O1.', 'phrase', 'the number of orders that'],
  ['If the total of O1 is 10 to 20 SGD, then refund O1.', 'phrase', 'at least 10 SGD and at most 20 SGD'],
  ['If the total of O1 is 100 SGD or more, then refund O1.', 'phrase', 'at least 100 SGD'],
  ['If an order of Ann is late, then refund O1.', 'of-what', 'order that the customer places'],
  ['Refund O1, then refund O2.', 'phrase', 'After you refund O1'],
  ['If O1 is late, then refund O1, otherwise refund O2.', 'trap', 'a sentence of its own'],
  ['如果 O1 延误，则为 O1 退款，否则为 O2 退款。', 'phrase', '单写一句'],
  ['If Ann places O1 and Bob does not, then refund O1.', 'phrase', 'in full'],
  ['为每个总额超过 100 新元低于 200 新元的订单退款。', 'say-and', '且'],
  ['O1 延误的话，为 O1 退款。', 'phrase', '如果……，则……'],
  ['为 O1 退款，如果 O1 延误。', 'phrase', '条件写在前面'],
  ['每个订单，如果该订单延误，则为该订单退款。', 'phrase', '对于每个订单'],
  ['如果以下任一项成立：\n1. O1 延误\n2. O1 是损坏的\n则为 O1 退款。', 'phrase', '- '],
  ['如果以下任一项成立：\n- O1 延误\n- O1 是损坏的。\n则为 O1 退款。', 'list-stop', '不加句号'],
  ['每个会员和黄金顾客都提交 O1。', 'and-also', '各说一遍'],
  ['每个会员和学生都提交 O1。', 'trap', '分成两句'],
  ['订单 O1 延误。', 'noun-name', 'O1'],
  ['如果没有至少 2 个顾客提交 O1，则 O1 延误。', 'phrase', '不到 2 个'],
  ['为每个总额最大的订单退款。', 'phrase', '最大总额'],
  ['为每个不可退款的订单退款。', 'say-is', '不是可退款的'],
  ['为每个未提交的订单退款。', 'trap', '先说是谁'],
  ['无顾客提交 O1。', 'trap', '没有'],
  ['O1 必须经过审批。', 'undefined', '经过审批'],
  ['延误的订单必须退款。', 'by-whom', '你为某订单退款'],
  ['任何订单都必须被退款。', 'by-whom', '你为某订单退款'],
  ['Every customer has an order.', 'has-what', '“the customer places an order”'],
  ['每个顾客都必须有至少 2 个订单。', 'has-what', '“该顾客提交至少 2 个订单”'],
  ['如果某顾客没有任何延误的订单，则该顾客是会员。', 'has-what', '“该顾客没有提交任何延误的订单”'],
  ['没有订单的顾客都是会员。', 'has-what', '“该顾客没有提交任何订单”'],
  ['How many orders does Ann have?', 'has-what', '“Ann places'],
  ['Every buyer of O1 is a member.', 'attr-kind', 'the buyer of every order'],
  ['After you refund O1 and O2, O1 is late.', 'list-apart', 'refund O1 and refund O2'],
  ['Do not place O1.', 'not-yours', 'You can place'],
  ['任何会员和任何黄金顾客都不得提交 O1。', 'and-also', '各说一遍'],
  ['如果 O1 延误且总额超过 100 新元，则 O2 延误。', 'bare-attr', 'O1 的总额'],
  ['如果以下至少 2 项成立：\n- O1 延误\n- O2 延误\n则 O1 是损坏的。', 'list-head', '以下任一项成立'],
  ['If at least 2 of these hold:\n- O1 is late\n- O2 is late\nthen O1 is damaged.', 'list-head', 'any of these holds'],
  ['小安提交 O1 以后，Bob 必须提交 O2。', 'phrase', '如果'],
  ["Ann and Bob's sponsor must place O1.", 'phrase', 'each in full'],
  ["If O1's total is 10 SGD more than O2's total, then O1 is late.", 'phrase', 'at least'],
  ["If O1's total exceeds O2's total by 10 SGD, then O1 is late.", 'phrase', 'at least'],
  ["If O1's total is more than 10% of its age, then O1 is late.", 'trap', 'the noun again'],
  ['提交 O1。', 'not-yours', '你可以'],
  // 没定义的词：看它站的位置，就说得出该怎么定义
  ['Every shiny order is late.', 'undefined', '“An order can be shiny”'],
  ['O1 is shiny.', 'undefined', '“An order can be shiny”'],
  ['If a customer frobs O1, then O1 is late.', 'undefined', '“A customer can frob an order”'],
  ['Every order that Ann glorps is late.', 'undefined', '“A customer can glorp an order”'],
  ['Every widget is late.', 'undefined', '“A widget is a kind of thing”'],
  ["O1's weight is 5 SGD.", 'undefined', '“An order has a weight in SGD”'],
  ["O1's birthday is 2026-01-01.", 'undefined', '“An order has a birthday, which is a date”'],
  ["O1's owner is Ann.", 'undefined', '“An order has an owner, which is a customer”'],
  ['每个崭新的订单都延误。', 'undefined', '“订单可以是崭新的。”'],
  ['该订单是崭新的。', 'undefined', '“订单可以是崭新的。”'],
  ['如果某顾客没有审核 O1，则 O1 延误。', 'undefined', '“顾客可以审核某订单。”'],
  ['小安审核的订单都延误。', 'undefined', '“顾客可以审核某订单。”'],
  ['每个零件都延误。', 'undefined', '“零件是一种事物。”'],
  ['O1 的重量是 5 新元。', 'undefined', '“订单有重量，以新元计。”'],
  ['O1 的主人是小安。', 'undefined', '“订单有主人，是顾客。”'],
  ['来自小安的订单都延误。', 'undefined', '“订单可以来自某顾客。”'],
  ['价值超过 100 新元的订单都延误。', 'undefined', '“订单有价值，以新元计。”'],
  ['Every order whose weight is more than 5 SGD is late.', 'undefined', '“An order has a weight in SGD”'],
  ['给每个延误的订单退款。', 'other-prep', '也写“为”'],
  ['小安是会员，Bob 不是。', 'phrase', '小博不是会员'],
  ['Every order from Ann is late.', 'of-what', 'order that the customer places'],
  ['Every order worth more than 100 SGD is late.', 'phrase', 'whose total'],
  // 二手、零售：那个数字是词的一部分
  ['每个二手订单都延误。', 'undefined', '“订单可以是二手的。”'],
  ['每个零售订单都延误。', 'undefined', '“订单可以是零售的。”'],
  // 真正不认得的是“旧”，不怪“本”
  ['任何顾客都不得提交超过 5 本旧订单。', 'undefined', '“订单可以是旧的。”'],
  ['O1 的总额与 O2 的总额的差是多少？', 'phrase', '减法'],
  ['所有 3 个订单都延误。', 'phrase', '所有订单'],
  ['All 3 orders are late.', 'phrase', 'all orders'],
  ['小安提交的订单的总额的最大值是多少？', 'phrase', '的最大总额'],
  ['小安提交的订单的总额的平均值是多少？', 'phrase', '之和 /'],
  ['每个订单都必须有超过 5 新元的总额。', 'has-who', '该订单的总额'],
  ['Whose order is late?', 'of-what', 'order that the customer places'],
  ['谁的订单延误？', 'of-what', '该顾客提交的订单'],
  ['If a customer refers Ann, then place O1.', 'not-yours', 'something a customer does'],
  // 定语里头又说一个：他就提交了这一张，算不算？
  ['Every order that a customer who places an order places is late.', 'again-a', 'at least 1 order'],
  ['任何提交某订单的顾客提交的订单都延误。', 'again-a', '至少 1 个订单'],
  ['Every customer must refer every customer who refers a customer.', 'again-a', 'at least 1 customer'],
  // 中文的主语可以省：是前面那一位没有，还是哪里都没有？
  ['如果某顾客是会员，且没有任何订单，则该顾客推荐小安。', 'has-whose', '不存在任何订单'],
  ['如果某顾客是会员，且没有任何订单延误，则该顾客推荐小安。', 'has-whose', '任何订单都没有延误'],
  ['如果某顾客是会员，且有至少 3 个订单，则该顾客推荐小安。', 'has-whose', '存在至少 3 个订单'],
  ['对于每个顾客，如果有至少 3 个订单延误，则该顾客推荐小安。', 'has-whose', '该顾客提交的至少 3 个订单延误'],
  ['如果某顾客是会员，则必须有至少 3 个延误的订单。', 'has-whose', '“该顾客必须提交至少 3 个延误的订单”'],
  ['如果某顾客是会员，则不得有超过 5 个订单延误。', 'has-whose', '“不得存在超过 5 个延误的订单”'],
  ['小安是会员，除非有订单延误。', 'has-whose', '小安提交的'],
  ['如果以下各项都成立：\n- 某顾客是会员\n- 没有任何订单\n则该顾客推荐小安。', 'has-whose', '该顾客没有提交任何订单'],
  ['哪些顾客是会员，且没有任何订单延误？', 'has-whose', '该顾客提交的任何订单都没有延误'],
  ['如果某顾客是会员，且有一个订单甲使得（甲延误，且甲是损坏的），则该顾客推荐小安。', 'has-whose', '存在一个订单甲'],
  ['任何订单的总额之和不得超过 50 新元。', 'sum-each', '订单的总额之和'],
];

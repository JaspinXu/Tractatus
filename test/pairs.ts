/** 同一个意思的两种写法。左边英文，右边中文；编译器必须给出同一个指纹。 */
export const PAIRS: [en: string, zh: string][] = [
  ['Ann must place an order if O1 is late.', '如果 O1 延误，则小安必须提交至少 1 个订单。'],
  ['Refund an order if the order is late.', '如果某订单延误，则为该订单退款。'],
  ['No customer may place orders or refer members.', '任何顾客都不得提交订单或推荐会员。'],
  ['The buyer of every order must refer Ann.', '每个订单的买家都必须推荐小安。'],
  ['If a customer places a late order, then the customer must not place a damaged order.', '如果某顾客提交某延误的订单，则该顾客不得提交任何损坏的订单。'],
  ['Unless O1 is late, Ann must place O1 and refer Bob.', '除非 O1 延误，否则小安必须提交 O1 且推荐 Bob。'],
  // 事实
  ['Ann places O1.', '小安提交 O1。'],
  ['Ann does not place O2.', '小安没有提交 O2。'],
  ['O1 is damaged.', 'O1 是损坏的。'],
  ['O1 is not damaged.', 'O1 不是损坏的。'],
  ['O2 is late.', 'O2 延误。'],
  ['Ann is a member.', '小安是会员。'],
  ['Marina sends O1 to Home.', 'Marina 把 O1 寄到家。'],
  ['The total of O1 is 120 SGD.', 'O1 的总额是 120 新元。'],
  ["O1's buyer is Ann.", 'O1 的买家是小安。'],
  ["O1's status is paid.", 'O1 的状态是已付款。'],
  ['O1\'s coupon is "X10".', 'O1 的优惠码是“X10”。'],

  // 规则
  ["If an order's age is at most 30 days, then the order is refundable.", '如果某订单的账龄不超过 30 天，则该订单是可退款的。'],
  ["If an order's age is at most the refund window, then the order is refundable.", '如果某订单的账龄不超过退款期，则该订单是可退款的。'],
  ['Every order that is damaged is refundable.', '每个损坏的订单都是可退款的。'],
  ['No order that is late is refundable.', '任何延误的订单都不是可退款的。'],
  ['If a customer places an order and the order is late, then the order is refundable.', '如果某顾客提交某订单，且该订单延误，则该订单是可退款的。'],
  ['If customer A refers customer B and B is a member, then A is a member.', '如果顾客甲推荐顾客乙，且乙是会员，则甲是会员。'],
  ['If a customer places at least 3 orders, then the customer is a member.', '如果某顾客提交至少 3 个订单，则该顾客是会员。'],
  ['Every order whose total is more than 100 SGD is refundable.', '每个总额超过 100 新元的订单都是可退款的。'],
  [
    "If an order is damaged, then the order is refundable, unless the order's total is less than 5 SGD.",
    '如果某订单是损坏的，则该订单是可退款的，除非该订单的总额低于 5 新元。',
  ],
  ['Every order that Ann places is refundable.', '每个小安提交的订单都是可退款的。'],
  ['Every customer who is a member and who places at least 2 orders refers Ann.', '每个是会员且提交至少 2 个订单的顾客都推荐小安。'],
  ["If an order's buyer is a member, then the order is refundable.", '如果某订单的买家是会员，则该订单是可退款的。'],
  ['If an order has a coupon, then the order is refundable.', '如果某订单有优惠码，则该订单是可退款的。'],
  ['If an order has no coupon, then the order is not refundable.', '如果某订单没有优惠码，则该订单不是可退款的。'],
  ['If an order is late and no customer places the order, then the order is not refundable.', '如果某订单延误，且任何顾客都没有提交该订单，则该订单不是可退款的。'],
  [
    'If a customer is a member and every order that the customer places is late, then the customer refers Ann.',
    '如果某顾客是会员，且每个该顾客提交的订单都延误，则该顾客推荐小安。',
  ],
  [
    'If a customer is a member and the number of orders that the customer places is more than 3, then the customer refers Ann.',
    '如果某顾客是会员，且该顾客提交的订单的数量超过 3，则该顾客推荐小安。',
  ],
  [
    'If a customer is a member and the sum of the totals of the orders that the customer places is at least 1000 SGD, then the customer refers Ann.',
    '如果某顾客是会员，且该顾客提交的订单的总额之和不低于 1000 新元，则该顾客推荐小安。',
  ],
  ["If an order is late, then the order's total is 0 SGD.", '如果某订单延误，则该订单的总额是 0 新元。'],
  [
    'If a customer is a member or places at least 3 orders, then the customer refers Ann.',
    '如果某顾客是会员或提交至少 3 个订单，则该顾客推荐小安。',
  ],
  ['An order is refundable if the order is damaged.', '对于每个订单，如果该订单是损坏的，则该订单是可退款的。'],
  [
    `For every order, if any of these holds:
- the order is damaged
- all of these hold:
  - the order is late
  - the order's total is more than 5 SGD
then the order is refundable.`,
    `对于每个订单，如果以下任一项成立：
- 该订单是损坏的
- 以下各项都成立：
  - 该订单延误
  - 该订单的总额超过 5 新元
则该订单是可退款的。`,
  ],

  // “每个……”后面可以指回它
  ["Every order's total is 5 SGD.", '每个订单的总额都是 5 新元。'],
  ["If an order is late and every customer who places the order places at least 2 orders, then the order is refundable.", '如果某订单延误，且每个提交该订单的顾客都提交至少 2 个订单，则该订单是可退款的。'],
  ["No order's total may be more than 10% of the order's total.", '任何订单的总额都不得超过该订单的总额的 10%。'],
  // 在“或”的一支里引出来、别处又指回它：只有一种读得通的理解
  ['If an order is damaged or the order is late, then the order is refundable.', '如果某订单是损坏的，或该订单延误，则该订单是可退款的。'],
  [
    "If an order is damaged or (the order is late and the order's total is more than 5 SGD), then the order is refundable.",
    '如果某订单是损坏的，或（该订单延误，且该订单的总额超过 5 新元），则该订单是可退款的。',
  ],

  // any / 任何：在否定里是“一个都没有”
  ['Ann does not place any order.', '小安没有提交任何订单。'],
  ['No customer places any order that is damaged.', '任何顾客都没有提交任何损坏的订单。'],
  ['No customer places any order that is late.', '没有顾客提交任何延误的订单。'],
  ['No customer may place any order.', '任何顾客都不得提交任何订单。'],
  ['Do not refund any order that is late.', '不要为任何延误的订单退款。'],
  ['Do not refund an order that is late.', '不要为任何延误的订单退款。'],
  ['If a customer is a member, then do not refund any order that the customer places.', '如果某顾客是会员，则不要为任何该顾客提交的订单退款。'],
  ['If a customer does not refer any member, then the customer refers Ann.', '如果某顾客没有推荐任何会员，则该顾客推荐小安。'],
  ["No order's total may be more than the total of any order that is damaged.", '任何订单的总额都不得超过任何损坏的订单的总额。'],
  ["If an order's total is not more than the total of any order that is damaged, then the order is late.", '如果某订单的总额不超过任何损坏的订单的总额，则该订单延误。'],
  // 在条件和问题里是“至少有一个”
  ['If any order is late, then refund the order.', '如果任何订单延误，则为该订单退款。'],
  ['If a customer places any order that is late, then the customer is a member.', '如果某顾客提交任何延误的订单，则该顾客是会员。'],
  ['Does Ann place any order?', '小安提交任何订单吗？'],
  ['If a customer places O1, then refund O1.', '如果有顾客提交 O1，则为 O1 退款。'],
  ['If an order is late, then refund the order.', '如果有订单延误，则为该订单退款。'],
  // 在一句话的开头是“每一个”
  ['Any order that is late is refundable.', '任何延误的订单都是可退款的。'],
  ['Any order that is late is not refundable.', '任何延误的订单都不是可退款的。'],
  ['Any customer must place at least 1 order.', '任何顾客都必须提交至少 1 个订单。'],
  ['If a customer is a member and every order is late, then the customer refers Ann.', '如果某顾客是会员，且任何订单都延误，则该顾客推荐小安。'],
  // 起了字母的，再说一遍还是它
  [
    'If a customer is a member and there is an order A such that (the customer places order A and order A is late), then the customer refers Ann.',
    '如果某顾客是会员，且有一个订单甲使得（该顾客提交订单甲，且订单甲延误），则该顾客推荐小安。',
  ],
  ['If customer A refers customer B and customer B is a member, then customer A is a member.', '如果顾客甲推荐顾客乙，且顾客乙是会员，则顾客甲是会员。'],

  // 性质直接放在名词前面
  ['Every damaged order is refundable.', '每个损坏的订单都是可退款的。'],
  ['No late order is refundable.', '任何延误的订单都不是可退款的。'],
  ['If a customer places a damaged order, then refund the order.', '如果某顾客提交某个损坏订单，则为该订单退款。'],
  ['Every damaged or late order that Ann places is refundable.', '每个小安提交的损坏或延误的订单都是可退款的。'],
  ['Every customer who is a member refers Ann.', '每个会员顾客都推荐小安。'],
  ['Which damaged orders are refundable?', '哪些损坏订单是可退款的？'],
  // 几个性质并列，系词不用重复
  ['If an order is damaged, then the order is late and refundable.', '如果某订单是损坏的，则该订单延误，且该订单是可退款的。'],
  ['Every order that is damaged or late is refundable.', '每个损坏的或延误的订单都是可退款的。'],
  ['No order may be both damaged and late.', '任何订单都不得（是损坏的且延误）。'],
  ['Ann and Bob are not members.', '小安和 Bob 不是会员。'],
  ['Ann and Bob must be members.', '小安和 Bob 必须是会员。'],
  ['Are Ann and Bob members?', '小安和 Bob 是会员吗？'],
  ['At least 2 customers who are not members must place O1.', '至少 2 个不是会员的顾客必须提交 O1。'],
  ['If an order is damaged or refundable, then refund the order.', '如果某订单是损坏的或可退款的，则为该订单退款。'],
  ['Every order that is damaged or refundable is late.', '每个是损坏的或可退款的订单都延误。'],
  ['Is O1 damaged and refundable?', 'O1 是损坏的且可退款的吗？'],
  ['If an order is not both damaged and refundable, then refund the order.', '如果某订单不是损坏的，或该订单不是可退款的，则为该订单退款。'],
  ['Unless an order is damaged, the order is late.', '除非某订单是损坏的，否则该订单延误。'],
  ['Refund every order that is not damaged.', '除非某订单是损坏的，否则为该订单退款。'],
  ["If an order's total is 100 SGD or 200 SGD, then refund the order.", '如果某订单的总额是 100 新元或 200 新元，则为该订单退款。'],
  // 几个名字里的随便哪一个
  ['If Ann or Bob is a member, then refund O1.', '如果小安或 Bob 是会员，则为 O1 退款。'],
  ['Is Ann or Bob a member?', '小安或 Bob 是会员吗？'],
  ['Ann or Bob must place O1.', '小安或 Bob 必须提交 O1。'],
  ['Every order that Ann or Bob places is refundable.', '每个小安或 Bob 提交的订单都是可退款的。'],
  // that 可以不说
  ['If the number of orders a customer places is more than 3, then the customer is a member.', '如果某顾客提交的订单的数量超过 3，则该顾客是会员。'],
  ['Every order Ann places is refundable.', '每个小安提交的订单都是可退款的。'],
  // 算式里的字和符号是一回事；倍
  ["If an order is late, then the order's total is O1's total minus 5 SGD.", '如果某订单延误，则该订单的总额是 O1 的总额减 5 新元。'],
  ["If an order is late, then the order's total is O1's total minus 1 SGD minus 2 SGD.", '如果某订单延误，则该订单的总额是 O1 的总额减 1 新元减 2 新元。'],
  ["If an order's total is more than 3 times O1's total, then the order is late.", '如果某订单的总额超过 O1 的总额的 3 倍，则该订单延误。'],
  ["If an order's total is more than O1's total plus O2's total, then the order is late.", '如果某订单的总额超过 O1 的总额加 O2 的总额，则该订单延误。'],
  // 每天多少钱
  ["Every order's total is 2 SGD per day × the order's age.", '每个订单的总额都是每天 2 新元 × 该订单的账龄。'],
  // 前面说过某订单的买家，后面就可以说“该买家”
  ["If an order's buyer is a member and the buyer refers Ann, then the order is refundable.", '如果某订单的买家是会员，且该买家推荐小安，则该订单是可退款的。'],
  ["If an order's buyer is a member, then send the receipt of the order to the buyer.", '如果某订单的买家是会员，则把该订单的收据发给该买家。'],

  // 几个名字并列，动词不用重复
  ['Ann and Bob are members.', '小安和 Bob 是会员。'],
  ['Refund O1 and O2.', '为 O1 和 O2 退款。'],
  ["If an order's status is draft or paid, then the order is refundable.", '如果某订单的状态是草稿或已付款，则该订单是可退款的。'],
  ['If a customer places O1 or O2 and refers Ann, then the customer is a member.', '如果某顾客提交 O1 或 O2，且该顾客推荐小安，则该顾客是会员。'],
  ['Every customer who refers Ann or Bob is a member.', '每个推荐小安或 Bob 的顾客都是会员。'],
  ['No customer who is a member refers Ann or Bob.', '没有是会员的顾客推荐小安或 Bob。'],
  ['Does Ann place O1 or O2?', '小安提交 O1 或 O2 吗？'],
  ['Every order whose status is draft or paid is late.', '每个状态是草稿或已付款的订单都延误。'],

  // 中文的定语可以说在“每个”前面；有了“都”，“每个”可以不说
  ['Every order that Ann places is refundable.', '小安提交的每个订单都是可退款的。'],
  ['Every order that Ann places is refundable.', '小安提交的任何订单都是可退款的。'],
  ['Every order that Ann places is refundable.', '小安提交的订单都是可退款的。'],
  ['Every order is refundable.', '订单都是可退款的。'],
  ['Every member refers Ann.', '会员都推荐小安。'],
  ['No order that Ann places is refundable.', '小安提交的订单都不是可退款的。'],
  ['Every order that is late and that Ann places must have a coupon.', '小安提交的延误的订单都必须有优惠码。'],
  ['No order that Ann places may be late.', '小安提交的订单都不得延误。'],
  ['The total of every order that Ann places must be more than 5 SGD.', '小安提交的订单的总额都必须超过 5 新元。'],
  ['Refund every order that Ann places.', '为小安提交的每个订单退款。'],
  ['Do not refund any order that Ann places.', '不要为小安提交的任何订单退款。'],
  ['If a customer places an order and the order is late, then the customer is a member.', '如果某顾客提交的某订单延误，则该顾客是会员。'],
  ['If at least 2 orders that Ann places are late, then O1 is refundable.', '如果小安提交的至少 2 个订单延误，则 O1 是可退款的。'],
  ['If every order that Ann places is late, then O1 is refundable.', '如果小安提交的订单都延误，则 O1 是可退款的。'],
  ['Which orders that Ann places are refundable?', '小安提交的哪些订单是可退款的？'],
  // 定语里的“顾客”不写“某”，说的就是随便哪位顾客
  ['If a customer places an order, then the order is refundable.', '任何顾客提交的订单都是可退款的。'],
  ['If a customer places an order, then the order is refundable.', '顾客提交的订单都是可退款的。'],
  ['If a member places an order, then the order is refundable.', '会员提交的每个订单都是可退款的。'],
  ['If a member places an order, then the order is refundable.', '任何会员提交的任何订单都是可退款的。'],
  ['If a customer places an order and the order is late, then refund the order.', '如果某顾客提交的订单延误，则为该订单退款。'],
  ['Which orders that a member places are late?', '会员提交的哪些订单延误？'],

  // O1 是小安提交的：“是……的”说的就是小安提交 O1
  ['Ann places O1.', 'O1 是小安提交的。'],
  ['Ann does not place O2.', 'O2 不是小安提交的。'],
  ['If Ann places an order, then refund the order.', '如果某订单是小安提交的，则为该订单退款。'],
  ['If a member places an order, then refund the order.', '如果某订单是会员提交的，则为该订单退款。'],
  ['Does Ann place O1?', 'O1 是小安提交的吗？'],
  ['If an order is late, then Ann does not place the order.', '任何延误的订单都不是小安提交的。'],
  ['No order is damaged.', '没有哪个订单是损坏的。'],
  // 定语里不说“把”
  ['Every order that Marina sends to Home is late.', 'Marina 寄到家的每个订单都延误。'],
  // 是损坏的订单 / is a damaged order：说的就是它损坏
  ['O1 is a damaged order.', 'O1 是损坏的订单。'],
  ['O1 is damaged.', 'O1 是损坏订单。'],
  ['O1 is not a damaged order.', 'O1 不是损坏的订单。'],
  ['If an order is a late order that Ann places, then refund the order.', '如果某订单是小安提交的延误的订单，则为该订单退款。'],
  ["If an order's buyer is a customer who refers Ann, then refund the order.", '如果某订单的买家是推荐小安的顾客，则为该订单退款。'],
  ["If an order's buyer refers Ann, then refund the order.", '如果某订单的买家是推荐小安的顾客，则为该订单退款。'],
  ["If an order's buyer is not a customer who refers Ann, then refund the order.", '如果某订单的买家不是推荐小安的顾客，则为该订单退款。'],
  ['If a customer is a gold customer who refers Ann, then the customer is a member.', '如果某顾客是推荐小安的黄金顾客，则该顾客是会员。'],
  ['Every order is a damaged order.', '每个订单都是损坏的订单。'],
  ['Is O1 a damaged order?', 'O1 是损坏的订单吗？'],
  ["If an order's buyer is a member, then refund the order.", '如果某订单的买家是某会员，则为该订单退款。'],
  ["If an order's buyer is not a member, then refund the order.", '如果某订单的买家不是某个会员，则为该订单退款。'],

  // 名词和数之间不说“的”：订单数量、订单总额
  ['If the number of orders that Ann places is more than 3, then Ann is a member.', '如果小安提交的订单数量超过 3，则小安是会员。'],
  ["If an order's total is more than 5 SGD, then refund the order.", '如果某订单总额超过 5 新元，则为该订单退款。'],
  ['If the sum of the totals of the orders that Ann places is more than 5 SGD, then O1 is late.', '如果小安提交的订单总额之和超过 5 新元，则 O1 延误。'],
  ["If the largest total of the orders that Ann places is more than 5 SGD, then O1 is late.", '如果小安提交的订单最大总额超过 5 新元，则 O1 延误。'],
  // 有至少 2 个顾客提交 / 由……提交 / 没有顾客提交
  ['Every order must be placed by at least 2 customers.', '每个订单都必须有至少 2 个顾客提交。'],
  ['Every order must be placed by at least 2 customers.', '每个订单都必须由至少 2 个顾客提交。'],
  ['Every order must be placed by at least 2 customers.', '每个订单都必须有至少 2 个顾客提交该订单。'],
  ['If O1 is placed by Ann, then O1 is late.', '如果 O1 是由小安提交的，则 O1 延误。'],
  ['Every order is refundable.', '任意订单都是可退款的。'],
  ['If no customer places an order, then refund the order.', '如果某订单没有顾客提交，则为该订单退款。'],
  ['If a member places an order, then refund the order.', '如果某订单有会员提交，则为该订单退款。'],
  // 被动句，只要说了是谁做的
  ['Every order placed by Ann is refundable.', '小安提交的每个订单都是可退款的。'],
  ['Every order that is placed by Ann is refundable.', '每个被小安提交的订单都是可退款的。'],
  ['If an order is placed by a member, then refund the order.', '如果某订单被会员提交，则为该订单退款。'],
  ['If an order is not placed by any member, then refund the order.', '如果某订单没有被任何会员提交，则为该订单退款。'],
  ['O1 is placed by Ann.', 'O1 被小安提交。'],
  ['Every order sent to Home by Marina is late.', 'Marina 寄到家的每个订单都延误。'],
  ['Is O1 placed by Ann?', 'O1 是小安提交的吗？'],
  ['Every order placed by a member that is late is refundable.', '会员提交的每个延误的订单都是可退款的。'],
  ['Ann must not place more than 2 orders.', '小安不得提交超过 2 个订单。'],
  ['Every order placed by Ann or by a member is late.', '每个被小安或会员提交的订单都延误。'],
  ['Every order placed by a member or a gold customer is late.', '会员或黄金顾客提交的每个订单都延误。'],
  ['Every order offered by Marina to Ann is late.', 'Marina 给小安提供的每个订单都延误。'],
  ['Every order not placed by Ann is late.', '每个没有被小安提交的订单都延误。'],
  ['Every order that neither Ann nor Bob places is late.', '小安和 Bob 都没有提交的每个订单都延误。'],
  ['Every order that Ann places or Bob places is late.', '每个小安或 Bob 提交的订单都延误。'],
  // 比较的几种说法
  ["If an order's total exceeds 100 SGD, then refund the order.", '如果某订单的总额超过 100 新元，则为该订单退款。'],
  ["If an order's total does not exceed 100 SGD, then refund the order.", '如果某订单的总额不超过 100 新元，则为该订单退款。'],
  ["No order's total may exceed 100 SGD.", '任何订单的总额都不得超过 100 新元。'],
  ["If an order's total is greater than 100 SGD, then refund the order.", '如果某订单的总额大于 100 新元，则为该订单退款。'],
  ["If an order's total is lower than 100 SGD, then refund the order.", '如果某订单的总额低于 100 新元，则为该订单退款。'],
  ["If an order's total is no more than 100 SGD, then refund the order.", '如果某订单的总额至多为 100 新元，则为该订单退款。'],
  ["If an order's total equals 100 SGD, then refund the order.", '如果某订单的总额等于 100 新元，则为该订单退款。'],
  ["If an order's total is equal to 100 SGD, then refund the order.", '如果某订单的总额是 100 新元，则为该订单退款。'],
  ['No customer may place more than 5 orders.', '任何顾客都不得提交超过 5 个订单。'],
  ['There must be at most 1 customer who places O1.', '必须有至多 1 个提交 O1 的顾客。'],
  ['Every customer must place no more than 5 orders.', '每个顾客都必须提交不超过 5 个订单。'],
  // 两样都、两样都不
  ['If an order is both damaged and late, then refund the order.', '如果某订单既是损坏的，又延误，则为该订单退款。'],
  ['If an order is neither damaged nor late, then refund the order.', '如果某订单既不是损坏的，也没有延误，则为该订单退款。'],
  ['If neither Ann nor Bob is a member, then refund O1.', '如果小安和 Bob 都不是会员，则为 O1 退款。'],
  ['If O1 is placed by neither Ann nor Bob, then O1 is late.', '如果 O1 没有被小安提交，且 O1 没有被 Bob 提交，则 O1 延误。'],
  ['If Marina offers neither O1 nor O2 to Ann, then O1 is late.', '如果 Marina 没有给小安提供 O1，且 Marina 没有给小安提供 O2，则 O1 延误。'],
  ['If every order is placed by a member or a gold customer, then O1 is late.', '如果每个订单都被会员或黄金顾客提交，则 O1 延误。'],
  ['If O1 is placed by both Ann and Bob, then O1 is late.', '如果 O1 是小安和 Bob 都提交的，则 O1 延误。'],
  ['Every order that is not damaged and not refundable is late.', '每个既不是损坏的，也不是可退款的订单都延误。'],
  ['If an order is placed by Ann or placed by Bob, then refund the order.', '如果某订单是小安提交的或 Bob 提交的，则为该订单退款。'],
  // 谁
  ['Which customers place O1?', 'O1 是谁提交的？'],
  ['Who places O1?', '谁提交 O1？'],
  ['Which orders A are such that every customer places A?', '哪些订单是每个顾客都提交的？'],
  ['Which customers are members?', '谁是会员？'],
  // 说了 the … that …，就是那些的全部
  ['The orders that Ann places are refundable.', '小安提交的订单都是可退款的。'],
  ['Refund the orders that Ann places.', '为小安提交的每个订单退款。'],
  ['Every non-member refers Ann.', '每个非会员都推荐小安。'],
  ['Every non-member customer refers Ann.', '每个非会员顾客都推荐小安。'],
  ['If an order is late: refund the order.', '如果某订单延误：为该订单退款。'],
  // 常见的几种写法
  ['If order A is damaged, then refund order A.', '如果某订单甲是损坏的，则为订单甲退款。'],
  ["If an order's total is more than O1's total plus 10 SGD, then the order is late.", '如果某订单的总额超过 O1 的总额加上 10 新元，则该订单延误。'],
  ["If an order's total is more than O1's total minus 10 SGD, then the order is late.", '如果某订单的总额超过 O1 的总额减去 10 新元，则该订单延误。'],
  ["Every order's total is 2 SGD per day × the order's age.", '每个订单的总额都是 2 新元每天 × 该订单的账龄。'],
  ['Every customer who is not a member refers Ann.', '每个非会员顾客都推荐小安。'],
  ['Every customer who is not a member refers Ann.', '每个非会员都推荐小安。'],
  ['If a customer who is not a member places an order, then refund the order.', '为非会员提交的每个订单退款。'],
  ['If an order is late, then refund the order.', '如果某订单延误，就为该订单退款。'],
  // “除非”放在前面
  ['If an order is late, unless the order is damaged, then refund the order.', '如果某订单延误，除非该订单是损坏的，则为该订单退款。'],
  ['If an order is late, then refund the order, unless the order is damaged.', '如果某订单延误，则除非该订单是损坏的，为该订单退款。'],
  ['Unless O1 is damaged, refund O1.', '除非 O1 是损坏的，否则为 O1 退款。'],
  ['Refund O1, unless O1 is damaged.', '除非 O1 是损坏的，为 O1 退款。'],
  // 几种问法
  ['Is there an order A such that A is damaged?', '有一个订单甲使得甲是损坏的吗？'],
  ['Is there an order that is late?', '有没有延误的订单？'],
  ['If there is an order that is late, then refund O1.', '如果有延误的订单，则为 O1 退款。'],
  ['Is there an order that is late?', '有没有订单延误？'],
  ['Does Ann place O1?', '小安是否提交 O1？'],
  ['Does Ann place O1?', '小安有没有提交 O1？'],
  ['Is Ann a member?', '小安是不是会员？'],
  ['Is O1 damaged?', 'O1 是否是损坏的？'],
  ["Is O1's buyer Ann?", 'O1 的买家是不是小安？'],
  ['Is every order that Ann places late?', '小安提交的订单是否都延误？'],
  ['Is every order late?', '是否每个订单都延误？'],
  ['Does Ann place O1?', 'O1 是不是小安提交的？'],
  ['If not every customer is a member, then O1 is late.', '如果每个顾客不都是会员，则 O1 延误。'],
  ['If Ann is not a member or Bob is not a member, then O1 is late.', '如果小安和 Bob 不都是会员，则 O1 延误。'],

  // 数目的副词放在动词前面
  ['Every customer must place at least 1 order.', '每个顾客都必须至少提交 1 个订单。'],
  ['Every customer must place exactly 1 order.', '每个顾客都必须恰好提交 1 个订单。'],
  ['If a customer places at most 2 orders, then the customer is a member.', '如果某顾客最多提交 2 个订单，则该顾客是会员。'],
  ['If at least 2 orders are late, then refund O1.', '如果有至少 2 个订单延误，则为 O1 退款。'],
  ['If at least 2 orders are late, then refund O1.', '如果至少有 2 个订单延误，则为 O1 退款。'],
  ['If an order is late, then at least 1 shop must send the order to Home.', '如果某订单延误，则必须有至少 1 个商店把该订单寄到家。'],
  ['If an order is late, then at least 1 shop must send the order to Home.', '如果某订单延误，则必须至少有 1 个商店把该订单寄到家。'],
  ['There must be at least 1 shop.', '必须至少有 1 个商店。'],
  ['If there are at least 2 shops, then O1 is late.', '如果至少有 2 个商店，则 O1 延误。'],
  // 定语里的“某”，后面用“该”指回来：说的是随便哪一个
  ["Every customer who places an order must refer the order's buyer.", '每个提交某订单的顾客都必须推荐该订单的买家。'],
  ["No customer who places an order may refer the order's buyer.", '任何提交某订单的顾客都不得推荐该订单的买家。'],
  // 省掉的主语只有一样东西当得了
  ['If a shop offers an order to a customer and the customer is a member, then refund O1.', '如果某商店给某顾客提供某订单，且是会员，则为 O1 退款。'],
  ['If a shop offers an order to a customer and the order is late, then refund O1.', '如果某商店给某顾客提供某订单，且延误，则为 O1 退款。'],
  // a total of …：说的就是总额
  ['If an order has a total of more than 100 SGD, then the order is late.', '如果某订单的总额超过 100 新元，则该订单延误。'],
  ['Every order with a total of more than 100 SGD is late.', '每个总额超过 100 新元的订单都延误。'],
  ['No order may have a total of more than 100 SGD.', '任何订单的总额都不得超过 100 新元。'],
  ['Every order that Ann places with a total of at least 5 SGD is late.', '小安提交的每个总额不低于 5 新元的订单都延误。'],
  // 禁止的话：后面的名词没写明是哪些，说的就是随便哪一个；“或”说的是两样都不许
  ['Ann must place no order.', '小安不得提交订单。'],
  ['Ann must not place late orders.', '小安不得提交延误的订单。'],
  ['No customer may refer members.', '任何顾客都不得推荐会员。'],
  ['Do not refund late orders.', '不要为延误的订单退款。'],
  ['Marina must not offer late orders to Ann.', 'Marina 不得给小安提供延误的订单。'],
  ['Ann must not place O1 or O2.', '小安不得提交 O1 或 O2。'],
  ['Ann must not place O1 or O2.', '小安不得提交 O1，且不得提交 O2。'],
  ['Every customer must not be a member or a gold customer.', '每个顾客都不得是会员或黄金顾客。'],
  ['An order must not be damaged or late.', '任何订单都不得是损坏的或延误。'],
  ['Do not refund O1 or O2.', '不要为 O1 或 O2 退款。'],
  ['Ann must not refer a member or a gold customer.', '小安不得推荐任何会员，且不得推荐任何黄金顾客。'],
  ['No customer may refer a member or a gold customer.', '任何顾客都不得推荐一个会员或一个黄金顾客。'],
  // 一个结论里的几样，“除非”都管
  ['Ann must not place O1 or O2 unless Ann is a member.', '小安不得提交 O1 或 O2，除非小安是会员。'],
  ['Ann must place O1 and O2, unless Ann is a member.', '小安必须提交 O1 和 O2，除非小安是会员。'],
  ['Refund O1 and O2 unless Ann is a member.', '如果小安不是会员，则为 O1 退款，且为 O2 退款。'],
  // 推荐某会员或某学生：动词各说一遍
  ['If a customer refers a member or a gold customer, then refund O1.', '如果某顾客推荐某会员或某黄金顾客，则为 O1 退款。'],
  ['If a customer refers a member or a gold customer, then refund O1.', '如果某顾客推荐某会员或推荐某黄金顾客，则为 O1 退款。'],
  ['Every customer who places O1 or a late order is a member.', '每个提交 O1 或某延误的订单的顾客都是会员。'],
  ['Every customer must place a late order or a damaged order.', '每个顾客都必须提交至少 1 个延误的订单，或提交至少 1 个损坏的订单。'],
  // 只说了一样东西，省掉的主语就是它
  ['For every order, if the order is late, then refund the order.', '对于每个订单，如果延误，则为该订单退款。'],
  ['For every customer, if the customer places no order, then refund O1.', '对于每个顾客，如果没有提交任何订单，则为 O1 退款。'],
  // 英文光秃秃的复数从来不指前面说过的那一个
  ['If an order is late, then Ann must place no order.', '如果某订单延误，则小安不得提交任何订单。'],
  ['If an order is late, then Ann must not place orders.', '如果某订单延误，则小安不得提交任何订单。'],
  // 是哪一种：不得、或
  ['Ann must not be a gold customer.', '小安不得是黄金顾客。'],
  ['Ann must place O1 and must not be a gold customer.', '小安必须提交 O1，且不得是黄金顾客。'],
  ['If Ann is a member or a gold customer, then O1 is late.', '如果小安是会员或黄金顾客，则 O1 延误。'],
  ['Every order that is late or whose status is draft is damaged.', '每个延误的或状态是草稿的订单都是损坏的。'],
  // 小安推荐不了自己，“没有推荐小安”在她身上本来就成立
  ['No customer may both refer Ann and be referred by Bob.', '对于每个顾客，必须满足：该顾客没有推荐小安，或 Bob 没有推荐该顾客。'],
  ['No customer may both refer a customer and be referred by the customer.', '对于每个顾客甲和每个顾客乙，必须满足：乙没有推荐甲，或甲没有推荐乙。'],
  ['Every customer must be a member or refer neither Ann nor Bob.', '对于每个顾客，必须满足：以下各项都成立：\n- 该顾客是会员，或该顾客没有推荐小安\n- 该顾客是会员，或该顾客没有推荐 Bob。'],
  // 表里的一项说了两样，就是两条
  ['All of these hold:\n- every customer refers Ann and refers Bob\n- O1 is late.', '以下各项都成立：\n- 每个顾客都推荐小安\n- 每个顾客都推荐 Bob\n- O1 延误。'],
  ['For every order, Ann must refer no customer that Marina does not offer the order to and must not refer Bob.', '对于每个订单，必须满足：以下各项都成立：\n- 对于每个使得（Marina 没有给甲提供该订单）的顾客甲，小安没有推荐甲\n- 小安没有推荐 Bob。'],
  // 做完的那一步说的是每一个，后面有两件事或者“除非”
  ['After you refund every order that is late, do not refund O1 or O2, unless O1 is damaged.', '在你为每个延误的订单退款之后，不要为 O1 或 O2 退款，除非 O1 是损坏的。'],
  ['After you refund at least 2 orders, do not refund O1 or O2, unless O1 is damaged.', '在你为至少 2 个订单退款之后，不要为 O1 或 O2 退款，除非 O1 是损坏的。'],
  // 问句里，你要做的事也可以当成一种情形来说
  ['Which customers place an order that you refund?', '哪些顾客甲使得有一个订单乙使得你为乙退款，且甲提交乙？'],
  ['How many customers place an order that you do not refund?', '多少个顾客甲使得有一个订单乙使得甲提交乙，且你没有为乙退款？'],
  ['Is there an order that Ann places and that you refund?', '你为小安提交的任何订单退款吗？'],
  // 双重否定：小安推荐不了自己，所以说的是小安以外的人；听不出来的地方就写明
  ['For every customer, if the customer is not Ann, then it must hold that the customer refers Ann or the customer does not place O1.', '任何顾客都不得（没有推荐小安且提交 O1）。'],
  // 算式里几成写在中间，要括起来
  ["O1's total must be at least (O2's total + 10% of the total of O1) - 2 SGD.", 'O1 的总额必须不低于 O2 的总额 + (O1 的总额的 10%) - 2 新元。'],
  ['For every customer, if all of these hold:\n- the customer is Ann or the customer is Bob\n- there is no order\nthen the customer refers Ann.', '如果某顾客是小安或 Bob，且不存在任何订单，则该顾客推荐小安。'],
  // “必须是小安，或是会员”只说这一个结论，不会漏进另一个
  ['If a customer places O1, then the customer must be Ann or be a member and O2 is late.', '如果某顾客提交 O1，则该顾客必须是小安或是会员，且 O2 延误。'],
  // 说的是它们的数量
  ['The number of orders that Ann places must be at most 5.', '小安提交的订单不得超过 5 个。'],
  ['The number of orders that Ann places must be at most 5.', '小安提交的订单的数量不得超过五个。'],
  ['For every customer, the number of orders that the customer places must be at most 5.', '每个顾客提交的订单都不得超过 5 个。'],
  ['Is the number of orders that are late at least 5?', '延误的订单至少有 5 个吗？'],
  ['Every customer must place at least one order.', '每个顾客都必须至少提交一个订单。'],
  // 零不分单位
  ["If O1's total is 0 SGD, then refund O1.", '如果 O1 的总额是 0，则为 O1 退款。'],
  ['Every order must have a total of zero.', '每个订单的总额都必须是零。'],
  // 数可以用字写，比较可以用记号写
  ['If a customer places at least one order, then the customer is a member.', '如果某顾客提交至少一个订单，则该顾客是会员。'],
  ['If a customer places more than twelve orders, then the customer is a member.', '如果某顾客提交超过十二个订单，则该顾客是会员。'],
  ["Every order's age must be at most thirty days.", '每个订单的账龄都必须不超过三十天。'],
  ["Every order's total must be at most 50 thousand SGD.", '每个订单的总额都必须不超过 5 万新元。'],
  ["Every order's total must be at most 50000 SGD.", '每个订单的总额都必须不超过五万新元。'],
  ["If O1's total > 100 SGD, then refund O1.", '如果 O1 的总额 > 100 新元，则为 O1 退款。'],
  ["If O1's total is greater than or equal to 100 SGD, then refund O1.", '如果 O1 的总额大于或等于 100 新元，则为 O1 退款。'],
  ["If O1's total ≤ 100 SGD, then refund O1.", '如果 O1 的总额 ≤ 100 新元，则为 O1 退款。'],
  ["If O1's total is more than 10% of O2's total, then refund O1.", '如果 O1 的总额超过 O2 的总额的百分之十，则为 O1 退款。'],
  ['No more than 5 orders may be late.', '不得有超过 5 个订单延误。'],
  // 所有的，就是每一个
  ['All orders are late.', '所有订单都延误。'],
  ['Every order is late.', '全部订单都延误。'],
  ['All of the orders that Ann places are late.', '小安提交的所有订单都延误。'],
  ['All customers must not place O1.', '所有顾客都不得提交 O1。'],
  ['Every member must place O1.', '凡是会员都必须提交 O1。'],
  ['Every order that Ann places must be damaged.', '凡是小安提交的订单，都必须是损坏的。'],
  ['If not all orders are late, then refund O1.', '如果不是所有订单都延误，则为 O1 退款。'],
  ['Refund all orders that are late.', '为所有延误的订单退款。'],
  ['The sum of the totals of all orders must be at most 5 SGD.', '所有订单的总额之和必须不超过 5 新元。'],
  // 问谁的多少
  ["Which orders' totals are more than 5 SGD?", '哪些订单的总额超过 5 新元？'],
  ["Which order's total is more than 5 SGD?", '哪些订单的总额超过 5 新元？'],
  ["Which orders' buyers are members?", '哪些订单的买家是会员？'],
  ["Which orders' buyers does Ann refer?", '小安推荐哪些订单的买家？'],
  ["How many orders' totals are more than 5 SGD?", '多少个订单的总额超过 5 新元？'],
  ['What orders does Ann place?', '小安提交的订单有哪些？'],
  ['Which orders are late?', '延误的订单是哪些？'],
  ['Which customers are members?', '会员有哪些？'],
  ['Which customers are members?', '会员是谁？'],
  ['Which customers refer Ann?', '推荐小安的顾客是谁？'],
  ['What is the number of members?', '一共有几个会员？'],
  ['What is the number of orders that Ann places?', '小安提交的订单一共有多少个？'],
  ['Why is O1 late?', 'O1 为什么延误？'],
  ["What is O1's total?", 'O1 总额是多少？'],
  ['How many orders does Ann place?', '小安提交几个订单？'],
  ['After you refund an order, if the order is damaged, then the order is late.', '在你为某订单退款之后，如果该订单是损坏的，则该订单延误。'],
  ['After you refund an order, the order is late if the order is damaged.', '在你为某订单退款之后，如果该订单是损坏的，则该订单延误。'],
  // 前面已经说到了谁，世上有没有就说“存在、不存在”
  ['If a customer is a member and there is no order, then the customer refers Ann.', '如果某顾客是会员，且不存在任何订单，则该顾客推荐小安。'],
  ['If a customer is a member and there are at least 2 orders that are late, then the customer refers Ann.', '如果某顾客是会员，且存在至少 2 个延误的订单，则该顾客推荐小安。'],
  ['If a customer is a member and no order is late, then the customer refers Ann.', '如果某顾客是会员，且不存在任何订单延误，则该顾客推荐小安。'],
  ['Ann is a member, unless there is an order that is late.', '小安是会员，除非存在一个延误的订单。'],
  ['If O1 is late, then there must be at least 2 shops.', '如果 O1 延误，则必须存在至少 2 个商店。'],
  ['If O1 is late, then there must not be any shop.', '如果 O1 延误，则不得存在任何商店。'],
  // “没有顾客”没有引出谁来
  ['If no customer refers Ann and no customer refers Bob, then refund O1.', '如果没有顾客推荐小安，且没有顾客推荐 Bob，则为 O1 退款。'],
  // 吩咐的是你，没有别的主语
  ['Refund O1, unless there is an order that is late.', '为 O1 退款，除非有一个延误的订单。'],
  // 指回去了，说的就是那一位
  ['If a customer is a member and there is no order that the customer places, then the customer refers Ann.', '如果某顾客是会员，且没有任何该顾客提交的订单，则该顾客推荐小安。'],
  ['If an order is late and no customer places the order, then the order is damaged.', '如果某订单延误，且没有任何顾客提交该订单，则该订单是损坏的。'],

  // 要求
  ['Every order must have a coupon.', '每个订单都必须有优惠码。'],
  ['Every customer must place at most 5 orders.', '每个顾客都必须提交至多 5 个订单。'],
  ['No customer may place more than 5 orders.', '任何顾客都不得提交超过 5 个订单。'],
  ["Every order's total must be at least 5 SGD.", '每个订单的总额都必须不低于 5 新元。'],
  ['There must be at least 1 shop.', '必须有至少 1 个商店。'],

  // 做事
  ['Refund O1.', '为 O1 退款。'],
  ['Refund every order that is damaged.', '为每个损坏的订单退款。'],
  ['If an order is refundable, then refund the order.', '如果某订单是可退款的，则为该订单退款。'],

  // 几件事列在一起，其中有“每个……”“没有……”
  ['All of these hold:\n- Ann refers every customer who places O1\n- Ann is a member.', '以下各项都成立：\n- 小安推荐每个提交 O1 的顾客\n- 小安是会员。'],
  ['All of these hold:\n- no order that is late is damaged\n- Ann is a member.', '以下各项都成立：\n- 任何延误的订单都不是损坏的\n- 小安是会员。'],
  ['All of these hold:\n- for every order A such that (A is late), A is damaged\n- Ann is a member.', '以下各项都成立：\n- 对于每个使得（甲延误）的订单甲，甲是损坏的\n- 小安是会员。'],
  ['If for every order A such that (A is late), A is damaged, then refund O1.', '如果对于每个使得（甲延误）的订单甲，甲是损坏的，则为 O1 退款。'],
  ['If an order is late, then do not refund the order.', '如果某订单延误，则不要为该订单退款。'],
  [
    "After you refund an order, send the receipt of the order to the order's buyer.",
    '在你为某订单退款之后，把该订单的收据发给该订单的买家。',
  ],

  // 问题
  ['Is O1 refundable?', 'O1 是可退款的吗？'],
  ['Does Ann place O1?', '小安提交 O1 吗？'],
  ['Which orders are refundable?', '哪些订单是可退款的？'],
  ['Which orders does Ann place?', '小安提交哪些订单？'],
  ['Which customers place O1?', '哪些顾客提交 O1？'],
  ['How many orders does Ann place?', '小安提交多少个订单？'],
  ['How many orders does Ann place?', '小安提交多少订单？'],
  ['What is the number of orders that Ann places?', '小安提交的订单有多少个？'],
  ['Is there an order that is not late?', '有没有订单没有延误？'],
  ['What is the total of O1?', 'O1 的总额是多少？'],
  ['Why is O1 refundable?', '为什么 O1 是可退款的？'],
  ['Why is O2 not refundable?', '为什么 O2 不是可退款的？'],
  ['Do you refund O1?', '你为 O1 退款吗？'],
  ['Which orders do you refund?', '你为哪些订单退款？'],
];

/** 测试共用的词典：每个词先定义，再用。等号后面是同一条定义的另一种语言。 */
export const WORDS = `
A customer is a kind of thing. = 顾客是一种事物。
A gold customer is a kind of customer. = 黄金顾客是一种顾客。
An order is a kind of thing. = 订单是一种事物。
A shop is a kind of thing. = 商店是一种事物。
An address is a kind of thing. = 地址是一种事物。
A status is one of: draft, paid, shipped. = 状态是以下之一：草稿、已付款、已发货。
SGD is a unit. = 新元是一种单位。

A customer can place an order. = 顾客可以提交订单。
A customer can refer a customer. = 顾客可以推荐顾客。
A shop can send an order to an address. = 商店可以把订单寄到地址。
A shop can offer an order to a customer. = 商店可以给顾客提供订单。
A customer can be a member. = 顾客可以是会员。
An order can be damaged. = 订单可以是损坏的。
An order can be late. = 订单可以延误。
An order can be refundable. = 订单可以是可退款的。

An order has a total in SGD. = 订单有总额，以新元计。
An order has an age in days. = 订单有账龄，以天计。
An order has a buyer, which is a customer. = 订单有买家，是顾客。
An order has a status. = 订单有状态。
An order can have a coupon, which is a text. = 订单可以有优惠码，是文本。
A customer has a sponsor, which is a customer. = 顾客有担保人，是顾客。
A customer has a shop. = 顾客有商店。

You can refund an order. = 你可以为订单退款。
You can send the receipt of an order to a customer. = 你可以把订单的收据发给顾客。

The refund window is 30 days. = 退款期是 30 天。

Ann is a customer. = 小安是顾客。
Bob is a customer.
O1 is an order.
O2 is an order.
Marina is a shop.
Home is an address. = 家是地址。
`;

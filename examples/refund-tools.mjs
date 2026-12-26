/** 文字里“You can …”的每一件事，在这里接上真正的动作。名字就是那半句话。 */
export default {
  'refund an order': ({ order }) => console.log(`  [payments] refund ${order}`),
  'thank a customer': ({ customer }) => console.log(`  [mail] thank you, ${customer}`),
};

/**
 * Shopverse knowledge catalogue.
 *
 * A deterministic, dependency-free answer engine for the guest chatbot and for
 * ResolveAI's general-question fallback. Each topic carries several phrasings so
 * one entry covers many ways a customer might ask the same thing.
 *
 * Nothing here performs an action or claims one happened. Topics point at the
 * real authenticated flows, and the fallback explicitly offers a complaint or a
 * human agent instead of guessing.
 *
 * Answers are deliberately honest about the demo: payments are mock, tracking
 * is simulated and no email provider is connected.
 */

export type KnowledgeCategory =
  | 'orders'
  | 'refunds'
  | 'returns'
  | 'shipping'
  | 'payments'
  | 'products'
  | 'account'
  | 'support'
  | 'policies'
  | 'store'
  | 'assistant';

export interface KnowledgeEntry {
  /** Stable kebab-case id; also stored as the chatbot interaction intent. */
  id: string;
  /** Backwards-compatible intent name used by the original chatbot tests/API. */
  name: string;
  category: KnowledgeCategory;
  title: string;
  keywords: string[];
  answer: string;
  quickReplies?: string[];
  link?: { label: string; href: string };
}

interface CategoryDefaults {
  quickReplies: string[];
  link?: { label: string; href: string };
}

const CATEGORY_DEFAULTS: Record<KnowledgeCategory, CategoryDefaults> = {
  orders: {
    quickReplies: ['Track my latest order', 'Cancel an order', 'Talk to a human'],
    link: { label: 'My orders', href: '/account/orders' },
  },
  refunds: {
    quickReplies: ['Refund policy', 'Request a refund', 'Talk to a human'],
    link: { label: 'My refunds', href: '/account/refunds' },
  },
  returns: {
    quickReplies: ['Return policy', 'File a complaint', 'Talk to a human'],
    link: { label: 'Customer support', href: '/account/support' },
  },
  shipping: {
    quickReplies: ['Track my latest order', 'Delivery charges', 'Talk to a human'],
    link: { label: 'My orders', href: '/account/orders' },
  },
  payments: {
    quickReplies: ['Payment methods', 'Checkout help', 'Talk to a human'],
    link: { label: 'My orders', href: '/account/orders' },
  },
  products: {
    quickReplies: ['Browse products', 'Compare products', 'Talk to a human'],
    link: { label: 'Shop all products', href: '/products' },
  },
  account: {
    quickReplies: ['My account', 'Reset password', 'Talk to a human'],
    link: { label: 'My account', href: '/account' },
  },
  support: {
    quickReplies: ['Create a support ticket', 'File a complaint', 'Talk to a human'],
    link: { label: 'Customer support', href: '/account/support' },
  },
  policies: {
    quickReplies: ['Refund policy', 'Return policy', 'Talk to a human'],
  },
  store: {
    quickReplies: ['Browse products', 'What can you do?', 'Talk to a human'],
    link: { label: 'Home', href: '/' },
  },
  assistant: {
    quickReplies: ['What can you do?', 'Track my order', 'Talk to a human'],
    link: { label: 'Open ResolveAI', href: '/assistant' },
  },
};

function topic(
  id: string,
  name: string,
  category: KnowledgeCategory,
  title: string,
  keywords: string[],
  answer: string,
  overrides: Partial<Pick<KnowledgeEntry, 'quickReplies' | 'link'>> = {},
): KnowledgeEntry {
  return {
    id,
    name,
    category,
    title,
    keywords,
    answer,
    quickReplies: overrides.quickReplies ?? CATEGORY_DEFAULTS[category].quickReplies,
    link: overrides.link ?? CATEGORY_DEFAULTS[category].link,
  };
}

export const KNOWLEDGE: KnowledgeEntry[] = [
  // ---------------------------------------------------------------- orders
  topic(
    'order-tracking',
    'ORDER_TRACKING',
    'orders',
    'Track an order',
    [
      'track my order', 'where is my order', 'order tracking', 'track order',
      'order status', 'tracking number', 'tracking status', 'where is my package',
      'where is my parcel', 'where is my shipment', 'track my latest order',
      'where is my latest order', 'latest order status',
    ],
    'Open My Orders and pick the order you want to follow. You will see its current status, the payment state and the shipment history. Tracking is simulated in this demo, so there is no live courier GPS feed.',
  ),
  topic(
    'order-status-meanings',
    'ORDER_STATUS',
    'orders',
    'What each order status means',
    [
      'what does pending mean', 'order confirmed meaning', 'processing status meaning',
      'packed status meaning', 'shipped status meaning', 'out for delivery meaning',
      'delivered status meaning', 'status meaning', 'what does cancelled mean',
    ],
    'Pending means the order was placed but not confirmed yet. Confirmed and Processing mean it is being prepared. Packed and Shipped mean it has left the fulfilment step. Out for delivery means it is on the final leg, and Delivered means it reached you. Cancelled, Returned and Refunded are terminal states.',
  ),
  topic(
    'order-confirmation',
    'ORDER_CONFIRMATION',
    'orders',
    'Did my order go through',
    [
      'did my order go through', 'order confirmation', 'confirm my order',
      'order placed successfully', 'is my order confirmed', 'order not showing',
    ],
    'If checkout returned an order number in the SV-ORD format, the order was stored. Open My Orders to see it. If no order appears, the cart may still be unpaid or the checkout did not complete, so nothing was charged.',
  ),
  topic(
    'order-not-received',
    'ORDER_NOT_RECEIVED',
    'orders',
    'Order marked delivered but not received',
    [
      'order not received', 'never received my order', 'not delivered', 'did not arrive',
      'marked delivered but not received', 'missing order', 'lost order',
    ],
    'If the order shows Delivered but you do not have it, raise a complaint under Customer Support with the order number. Staff can check the simulated shipment record and open an investigation. I can draft that complaint for you after you sign in.',
  ),
  topic(
    'order-history',
    'ORDER_HISTORY',
    'orders',
    'Order history',
    [
      'order history', 'past orders', 'previous orders', 'my purchases',
      'all my orders', 'see my old orders',
    ],
    'Open My Orders to see every order on your account, newest first. You can filter by status and open any order for its items, totals, payment state and status timeline.',
  ),
  topic(
    'order-invoice',
    'ORDER_INVOICE',
    'orders',
    'Invoice or receipt',
    [
      'invoice', 'order invoice', 'download invoice', 'receipt', 'bill for my order',
      'proof of purchase',
    ],
    'This demo does not generate PDF invoices. Your order page shows the itemised subtotal, discount, delivery fee and total, which serves as the receipt. For a formal invoice, open a support ticket and staff will help.',
  ),
  topic(
    'modify-order',
    'MODIFY_ORDER',
    'orders',
    'Change an order',
    [
      'change my order', 'modify order', 'edit order', 'add item to my order',
      'change quantity', 'update my order',
    ],
    'Orders cannot be edited after checkout. If the order has not shipped, cancel it and place a new one with the correct items. The cancellation restores stock automatically. Once an order is Packed or Shipped, it cannot be cancelled, so contact support instead.',
  ),
  topic(
    'change-address',
    'CHANGE_ADDRESS',
    'orders',
    'Change the delivery address',
    [
      'change delivery address', 'wrong address', 'update shipping address',
      'change my address on an order', 'address mistake', 'sent to wrong address',
    ],
    'Saved addresses can be edited from My Account, but an order keeps the address captured at checkout. If the order has not shipped, cancel and re-order with the right address. If it has shipped, create a support ticket so staff can try to intercept it.',
  ),
  topic(
    'change-payment-method',
    'CHANGE_PAYMENT_METHOD',
    'orders',
    'Change the payment method',
    [
      'change payment method', 'switch to cod', 'pay on delivery instead',
      'change payment after ordering', 'use another payment method',
    ],
    'The payment method is fixed at checkout. To change it, cancel the unshipped order and place it again with the method you want. Cancelling also reverses the simulated online payment.',
  ),
  topic(
    'order-number',
    'ORDER_NUMBER',
    'orders',
    'Find my order number',
    [
      'order number', 'what is my order id', 'find order number', 'sv-ord',
      'order reference', 'where do i find my order number',
    ],
    'Order numbers look like SV-ORD-XXXXXXXXXX. You will see yours on the checkout confirmation and at the top of any order in My Orders. Support can also find it from your account email.',
  ),
  topic(
    'order-cancelled-by-store',
    'STORE_CANCELLED_ORDER',
    'orders',
    'Order cancelled by the store',
    [
      'why was my order cancelled', 'store cancelled my order', 'you cancelled my order',
      'order cancelled automatically', 'cancelled without asking',
    ],
    'An order can be cancelled automatically if stock ran out or the payment could not be completed. Open the order timeline to see the recorded reason. If the reason is unclear, create a support ticket and staff will review it.',
  ),
  topic(
    'partial-delivery',
    'PARTIAL_DELIVERY',
    'orders',
    'Only part of the order arrived',
    [
      'partial delivery', 'only some items arrived', 'one item missing from order',
      'incomplete order', 'items missing from package',
    ],
    'If part of the order is missing, raise a complaint with the Missing Item category and list the items that did not arrive. Keep the packaging until staff respond. I can draft that complaint after you sign in.',
  ),
  topic(
    'delivery-instructions',
    'DELIVERY_INSTRUCTIONS',
    'orders',
    'Delivery instructions',
    [
      'delivery instructions', 'leave at door', 'call before delivery', 'gate code',
      'deliver to reception', 'special instructions for delivery',
    ],
    'The demo checkout does not have a delivery-instructions field. Add any instructions to your saved address or open a support ticket immediately after ordering so staff can note them against the order.',
  ),
  topic(
    'schedule-delivery',
    'SCHEDULE_DELIVERY',
    'orders',
    'Schedule a delivery date',
    [
      'schedule delivery', 'choose delivery date', 'deliver on a specific day',
      'change delivery date', 'delivery appointment',
    ],
    'Delivery dates are estimated, not chosen. The order page shows the simulated estimate of 3 to 6 days. For a specific date, create a support ticket and staff will confirm whether it can be arranged.',
  ),
  topic(
    'combine-orders',
    'COMBINE_ORDERS',
    'orders',
    'Combine two orders',
    [
      'combine orders', 'merge orders', 'ship together', 'two orders one delivery',
      'club my orders',
    ],
    'Separate orders are fulfilled separately and cannot be merged automatically. If both are unshipped, you can cancel and re-order everything in one cart so it ships together.',
  ),
  topic(
    'bulk-order',
    'BULK_ORDER',
    'orders',
    'Bulk or wholesale order',
    [
      'bulk order', 'wholesale', 'large quantity', 'corporate order',
      'buy in bulk', 'reseller pricing',
    ],
    'Bulk ordering is not a separate flow in this demo. Add larger quantities in the cart while stock allows, or open a support ticket describing the quantity and staff will respond. Stock is validated at checkout.',
  ),
  topic(
    'order-delay',
    'ORDER_DELAY',
    'orders',
    'Delayed order',
    [
      'order delayed', 'late order', 'why is my order late', 'delay in delivery',
      'still not shipped', 'taking too long', 'my order is late', 'order is late',
    ],
    'Open the order to check its latest status and the simulated delivery estimate. If it has passed the estimate, raise a complaint with the Late Delivery category so staff can review the shipment record.',
  ),
  topic(
    'tracking-simulated',
    'TRACKING_SIMULATED',
    'orders',
    'Is tracking real',
    [
      'is tracking real', 'real time tracking', 'live tracking', 'gps tracking',
      'is the tracking simulated', 'does the courier update this',
    ],
    'Tracking is simulated for this demo. No courier API is connected, so status and location entries are illustrative. Order and payment records themselves are real database rows.',
  ),
  topic(
    'delivery-attempts',
    'DELIVERY_ATTEMPTS',
    'orders',
    'Missed delivery attempt',
    [
      'delivery attempt', 'missed delivery', 'nobody home', 'reattempt delivery',
      'delivery failed attempt', 'courier came when i was out',
    ],
    'This demo does not run real courier attempts. If the order shows a failed delivery, open a support ticket and staff will re-queue it or help you cancel and re-order.',
  ),
  topic(
    'contact-courier',
    'CONTACT_COURIER',
    'orders',
    'Contact the courier',
    [
      'contact courier', 'courier number', 'delivery partner contact',
      'shipment company', 'talk to the delivery person', 'courier phone number',
    ],
    'No external courier is integrated, so there is no courier phone number to share. The shipment record is simulated. For delivery problems, create a support ticket and staff will handle it inside Shopverse.',
  ),

  // ------------------------------------------------------------ cancellation
  topic(
    'cancel-order',
    'CANCELLATION',
    'orders',
    'Cancel an order',
    [
      'cancel my order', 'cancel order', 'how do i cancel', 'stop my order',
      'cancellation', 'cancel a purchase', 'cancel my purchase', 'i want to cancel',
    ],
    'Open My Orders and choose Cancel Order while the order is Pending, Confirmed or Processing. Cancelling restores stock immediately and reverses a simulated online payment. Once an order is Packed or Shipped it can no longer be cancelled. Signed-in customers can also ask ResolveAI to draft the cancellation.',
  ),
  topic(
    'cancellation-window',
    'CANCELLATION_WINDOW',
    'orders',
    'When cancellation is allowed',
    [
      'cancel before shipping', 'can i cancel after shipping', 'cancellation window',
      'cancel packed order', 'cancel shipped order', 'when can i cancel',
    ],
    'Cancellation is allowed before the order ships: Pending, Confirmed or Processing. Packed, Shipped, Out for delivery and Delivered orders cannot be cancelled. A delivered order can only go through the refund or return process instead.',
  ),
  topic(
    'cancellation-refund',
    'CANCELLATION_REFUND',
    'refunds',
    'Money back after cancelling',
    [
      'refund after cancellation', 'money back after cancel', 'cancelled order refund',
      'do i get refund if i cancel', 'cancellation payment reversal',
    ],
    'Cancelling restores stock and marks a simulated online payment as refunded in the same transaction. Cash on Delivery orders were never charged, so there is nothing to reverse. If a payment state looks wrong, raise a Payment Issue complaint.',
  ),
  topic(
    'cancellation-fee',
    'CANCELLATION_FEE',
    'orders',
    'Cancellation charges',
    [
      'cancellation fee', 'cancel charges', 'penalty for cancelling',
      'do you charge to cancel', 'cancellation cost',
    ],
    'There is no cancellation fee in this demo. Cancelling an eligible order is free and restores stock automatically.',
  ),
  topic(
    'cancel-partial',
    'PARTIAL_CANCELLATION',
    'orders',
    'Cancel one item',
    [
      'cancel one item', 'remove item from order', 'partial cancellation',
      'cancel a single product', 'remove one product from my order',
    ],
    'Partial cancellation is not supported. To drop one item, cancel the whole unshipped order and place a new one with the items you want. Stock is restored when the cancellation succeeds.',
  ),

  // ---------------------------------------------------------------- refunds
  topic(
    'refund-policy',
    'REFUND',
    'refunds',
    'Refund policy',
    [
      'refund policy', 'refund rules', 'can i get a refund', 'how do refunds work',
      'refund eligibility', 'what is your refund policy', 'refund terms',
      'am i eligible for a refund', 'how do i get a refund', 'i want a refund',
      'refund please', 'need a refund',
    ],
    'A refund can be requested for a delivered order within 7 days of delivery, provided no refund request already exists for that order. Staff review and approve every request. Refunds are simulated in this demo, so no real money moves.',
  ),
  topic(
    'request-refund',
    'REQUEST_REFUND',
    'refunds',
    'Request a refund',
    [
      'request a refund', 'apply for refund', 'get my money back', 'raise refund',
      'file a refund', 'start a refund', 'refund request',
    ],
    'Open My Orders, select the delivered order and choose Request Refund if you are inside the 7-day window. Signed-in customers can also ask ResolveAI to draft the request, confirm it, and ResolveAI will read the record back. Staff approval is still required.',
  ),
  topic(
    'refund-timeline',
    'REFUND_TIMELINE',
    'refunds',
    'How long a refund takes',
    [
      'how long refund', 'refund time', 'when will i get refund',
      'refund processing time', 'refund kitna time', 'refund duration',
    ],
    'Once staff approve a refund request it moves through Processing to Completed. Because payments are simulated, no bank or card timeline applies. The status on the refund page is the source of truth.',
  ),
  topic(
    'refund-status',
    'REFUND_STATUS',
    'refunds',
    'Check refund status',
    [
      'refund status', 'check refund', 'where is my refund', 'my refund update',
      'refund approved or not', 'refund progress',
    ],
    'Open My Refunds to see each request and its status: Requested, Under Review, Approved, Processing, Completed or Rejected. Signed-in customers can also ask ResolveAI to look up their latest refund.',
  ),
  topic(
    'refund-method',
    'REFUND_METHOD',
    'refunds',
    'Where the refund goes',
    [
      'refund method', 'refund to card', 'refund to bank', 'refund via upi',
      'how will i receive refund', 'refund destination',
    ],
    'Refunds are recorded against the order in this demo. Since the online payment is simulated and Cash on Delivery never charges, no real card, bank or UPI transfer happens. The refund record is what staff and you see.',
  ),
  topic(
    'refund-rejected',
    'REFUND_REJECTED',
    'refunds',
    'Refund rejected',
    [
      'refund rejected', 'refund denied', 'why was my refund rejected',
      'refund not approved', 'refund refused',
    ],
    'A refund is usually rejected when the order is outside the 7-day window, was already refunded, is not Delivered, or the reason does not match the policy. Open the refund record for the note, or create a support ticket to ask staff to review it again.',
  ),
  topic(
    'partial-refund',
    'PARTIAL_REFUND',
    'refunds',
    'Refund one item',
    [
      'partial refund', 'refund one item', 'refund only part', 'refund single product',
      'refund some items',
    ],
    'Refund requests are created for the whole order in this demo. If only one item is faulty, file a complaint with that item and staff will decide the right resolution, which may be a partial refund handled manually.',
  ),
  topic(
    'refund-shipping-fee',
    'REFUND_SHIPPING',
    'refunds',
    'Is the delivery fee refunded',
    [
      'refund delivery fee', 'shipping refund', 'refund shipping charges',
      'is delivery charge refunded', 'refund includes shipping',
    ],
    'The refund record covers the order total, including any delivery fee that was charged. Whether the fee is returned in a specific case is part of staff review, not something the assistant decides.',
  ),
  topic(
    'refund-cod',
    'REFUND_COD',
    'refunds',
    'Refund for Cash on Delivery',
    [
      'cod refund', 'cash on delivery refund', 'refund cash', 'refund for cod order',
      'paid cash refund',
    ],
    'Cash on Delivery orders can still have a refund request recorded. Because no real money moves in this demo, the refund is simulated like every other payment. The record and status are visible under My Refunds.',
  ),
  topic(
    'refund-not-received',
    'REFUND_NOT_RECEIVED',
    'refunds',
    'Refund approved but not received',
    [
      'refund not received', 'refund pending', 'money not credited', 'refund stuck',
      'refund completed but no money',
    ],
    'In this demo nothing is transferred to a bank or card, so a Completed refund is the final state rather than a pending transfer. If the status has not moved after staff approval, open a support ticket with the refund reference.',
  ),
  topic(
    'refund-window',
    'REFUND_WINDOW',
    'policies',
    'The 7-day refund window',
    [
      'refund window', '7 day refund', 'refund after 7 days', 'refund time limit',
      'how many days for refund', 'refund deadline',
    ],
    'The window is 7 days from the delivery date recorded on the shipment. After that, a refund request is outside policy. You can still file a complaint and staff will review exceptional cases manually.',
  ),
  topic(
    'refund-vs-return',
    'REFUND_VS_RETURN',
    'refunds',
    'Refund vs return',
    [
      'refund vs return', 'difference between refund and return',
      'return or refund', 'which one should i use',
    ],
    'A refund returns money for a delivered order. A return sends the product back, often as part of a replacement or exchange. In this demo both start from a complaint or support ticket, and staff confirm the next step.',
  ),
  topic(
    'duplicate-refund',
    'DUPLICATE_REFUND',
    'refunds',
    'Already requested a refund',
    [
      'already requested refund', 'duplicate refund', 'two refund requests',
      'refund already exists', 'second refund',
    ],
    'Only one refund request can exist per order. If a request is already open, follow it under My Refunds instead of creating another. If it was rejected and you disagree, create a support ticket for a manual review.',
  ),

  // ---------------------------------------------------------------- returns
  topic(
    'return-policy',
    'RETURN_POLICY',
    'returns',
    'Return policy',
    [
      'return policy', 'can i return', 'return rules', 'return eligibility',
      'how do returns work', 'product return',
    ],
    'Return and exchange eligibility depends on the item and the order status. Raise a complaint with the reason, such as damaged, wrong item or quality issue, and staff will guide the return. The 7-day window is measured from delivery.',
  ),
  topic(
    'exchange',
    'EXCHANGE',
    'returns',
    'Exchange a product',
    [
      'exchange product', 'replace item', 'swap size', 'exchange request',
      'want a different size', 'exchange for another colour',
    ],
    'Exchanges are handled by staff because they depend on stock and the item condition. File a complaint or support ticket with the order number, the item and the size or colour you want, and staff will confirm availability.',
  ),
  topic(
    'return-window',
    'RETURN_WINDOW',
    'returns',
    'Return window',
    [
      'return window', 'return within how many days', 'return time limit',
      'how many days to return', 'return deadline',
    ],
    'Returns follow the same 7-day window from delivery. Start the request as soon as possible so staff have time to respond before the window closes.',
  ),
  topic(
    'return-shipping',
    'RETURN_SHIPPING',
    'returns',
    'Who pays return shipping',
    [
      'who pays return shipping', 'return charges', 'return pickup fee',
      'return shipping cost', 'do i pay for return',
    ],
    'Return shipping is not automated in this demo. Staff decide whether a pickup is arranged or the cost is waived, based on the reason. A damaged or wrong item is normally treated as the store responsibility.',
  ),
  topic(
    'return-pickup',
    'RETURN_PICKUP',
    'returns',
    'Schedule a return pickup',
    [
      'return pickup', 'schedule pickup', 'pickup my return', 'collect my return',
      'return pickup date',
    ],
    'Pickup is coordinated by staff after they approve the return. Open a support ticket with your address and preferred time window, and keep the item packed and ready.',
  ),
  topic(
    'return-label',
    'RETURN_LABEL',
    'returns',
    'Return label',
    [
      'return label', 'shipping label for return', 'print return label',
      'return slip', 'return paperwork',
    ],
    'This demo does not generate printable return labels. Staff will send instructions through the support ticket once the return is approved.',
  ),
  topic(
    'wrong-size',
    'WRONG_SIZE',
    'returns',
    'Wrong size',
    [
      'wrong size', 'size does not fit', 'exchange for size', 'too small',
      'too big', 'order the wrong size',
    ],
    'If the size does not fit, file a complaint or ticket with the order number and the size you need. Exchange depends on stock, and the item should be unused with its tags where possible.',
  ),
  topic(
    'non-returnable',
    'NON_RETURNABLE',
    'returns',
    'Non-returnable items',
    [
      'non returnable', 'which items cannot be returned', 'final sale',
      'cannot return', 'return exceptions',
    ],
    'Some categories, such as opened personal-care items or grocery goods, may not be returnable for hygiene reasons. Staff confirm eligibility case by case. If an item arrived damaged, that is handled as a complaint instead.',
  ),
  topic(
    'replacement',
    'REPLACEMENT',
    'returns',
    'Replacement for a defective item',
    [
      'replacement', 'send a replacement', 'defective replacement',
      'replace my product', 'item arrived faulty',
    ],
    'For a defective item, file a complaint with the Damaged Product category and include the order number. Staff will offer a replacement, refund or return depending on stock and the policy window.',
  ),
  topic(
    'complaint-damaged',
    'COMPLAINT',
    'returns',
    'Damaged or defective product',
    [
      'damaged product', 'received damaged', 'broken item', 'damaged on arrival',
      'defective item', 'product not working', 'arrived broken', 'damaged package',
      'faulty product', 'item is broken',
    ],
    'File a complaint under Customer Support and choose Damaged Product. Include the order number and a short description. Signed-in customers can ask ResolveAI to draft it, confirm it, and the complaint number is read back from the database after it is created.',
  ),
  topic(
    'return-status',
    'RETURN_STATUS',
    'returns',
    'Track a return',
    [
      'return status', 'track my return', 'return picked up', 'return progress',
      'where is my return',
    ],
    'Return progress is tracked in the support ticket or complaint thread, because courier returns are not automated in this demo. Open your ticket for the latest staff note.',
  ),

  // --------------------------------------------------------------- shipping
  topic(
    'delivery-time',
    'DELIVERY_TIME',
    'shipping',
    'Delivery time',
    [
      'delivery time', 'how long delivery', 'when will it arrive', 'shipping time',
      'how many days delivery', 'delivery estimate', 'how fast is delivery',
      'when will my order arrive', 'how long does delivery take',
      'how long does shipping take',
    ],
    'Estimated delivery is normally 3 to 6 days. The exact estimate for your order is shown on the order page. Tracking updates are simulated, so treat the estimate as indicative rather than a live courier promise.',
  ),
  topic(
    'shipping-charge',
    'SHIPPING_CHARGE',
    'shipping',
    'Delivery charges',
    [
      'delivery charge', 'shipping fee', 'delivery fee', 'shipping cost',
      'how much is delivery', 'delivery charges',
    ],
    'Delivery is free on orders over Rs 999. Below that, a Rs 49 delivery fee applies. The fee is shown in the cart and again at checkout before you place the order.',
  ),
  topic(
    'free-delivery',
    'FREE_DELIVERY',
    'shipping',
    'Free delivery',
    [
      'free delivery', 'free shipping', 'minimum for free delivery',
      'when is delivery free', 'avoid delivery fee',
    ],
    'Delivery is free when the order subtotal is over Rs 999. Adding one more eligible item to reach the threshold often costs less than the Rs 49 fee.',
  ),
  topic(
    'delivery-areas',
    'DELIVERY_AREAS',
    'shipping',
    'Delivery areas and pincodes',
    [
      'do you deliver to my area', 'delivery locations', 'serviceable pincode',
      'deliver to my city', 'delivery availability', 'pincode check',
    ],
    'This demo does not run a real pincode serviceability check. Any address saved in My Account can be used at checkout, and delivery is simulated. Treat availability as illustrative, not a real logistics promise.',
  ),
  topic(
    'shipping-partners',
    'SHIPPING_PARTNERS',
    'shipping',
    'Courier partners',
    [
      'which courier', 'shipping partner', 'delivery company', 'courier partner',
      'who delivers my order', 'logistics partner',
    ],
    'No external courier is integrated. Shipment records use a simulated carrier and a generated tracking number so the order timeline is complete without implying a real delivery contract.',
  ),
  topic(
    'same-day-delivery',
    'EXPRESS_DELIVERY',
    'shipping',
    'Same-day or express delivery',
    [
      'same day delivery', 'next day delivery', 'express shipping',
      'fast delivery', 'overnight delivery', 'urgent delivery',
    ],
    'Same-day and express options are not available in this demo. Every order uses the same simulated 3 to 6 day estimate.',
  ),
  topic(
    'international-shipping',
    'INTERNATIONAL_SHIPPING',
    'shipping',
    'International shipping',
    [
      'international shipping', 'deliver outside india', 'ship abroad',
      'overseas delivery', 'foreign address', 'ship to another country',
      'ship internationally', 'do you ship internationally',
    ],
    'The demo is set up for Indian addresses and rupees. International shipping is not supported, and no real cross-border logistics are connected.',
  ),
  topic(
    'delivery-slots',
    'DELIVERY_SLOTS',
    'shipping',
    'Delivery time slots',
    [
      'delivery slot', 'time slot', 'choose delivery time', 'morning delivery',
      'evening delivery', 'delivery window',
    ],
    'Delivery slots cannot be selected. The order page shows the simulated estimate, and staff can note a preference through a support ticket but cannot guarantee a window.',
  ),
  topic(
    'delivery-failed',
    'DELIVERY_FAILED',
    'shipping',
    'Delivery failed',
    [
      'delivery failed', 'could not deliver', 'returned to sender',
      'delivery unsuccessful', 'package came back',
    ],
    'If the shipment record says delivery failed, open a support ticket. Staff can re-queue the order, update the address, or cancel it if it has not been delivered.',
  ),

  // --------------------------------------------------------------- payments
  topic(
    'payment-methods',
    'PAYMENT_METHODS',
    'payments',
    'Payment methods',
    [
      'payment methods', 'how can i pay', 'accepted payments', 'pay online',
      'what payments do you accept', 'payment options',
    ],
    'Checkout supports Cash on Delivery and a clearly labelled mock online payment. No card data is collected and no real payment is processed. Payment status is recorded against your order.',
  ),
  topic(
    'cod',
    'COD',
    'payments',
    'Cash on Delivery',
    [
      'cash on delivery', 'cod available', 'pay on delivery', 'cod order',
      'can i pay cash', 'pay when it arrives',
    ],
    'Cash on Delivery is available at checkout. The order is created as Pending and the payment is recorded as pending until delivery in a real deployment. In this demo no cash is actually collected.',
  ),
  topic(
    'mock-online',
    'MOCK_PAYMENT',
    'payments',
    'Mock online payment',
    [
      'online payment', 'card payment', 'is payment real', 'mock payment',
      'upi payment', 'net banking', 'is this a real payment', 'pay with upi',
      'do you accept upi',
    ],
    'The online payment option is explicitly a simulation. No card, UPI or net-banking details are collected, and no money moves. The order and payment rows are real database records, but the payment itself is mock.',
  ),
  topic(
    'payment-failed',
    'PAYMENT_FAILED',
    'payments',
    'Payment failed',
    [
      'payment failed', 'transaction failed', 'payment error', 'payment did not go through',
      'checkout payment failed', 'unable to pay',
    ],
    'If the mock payment fails, no order is created and no charge exists. Try checkout again, or choose Cash on Delivery. If an order appears with a failed payment state, open a support ticket with the order number.',
  ),
  topic(
    'double-charge',
    'DOUBLE_CHARGE',
    'payments',
    'Charged twice',
    [
      'double charged', 'charged twice', 'duplicate payment', 'two payments',
      'paid two times', 'extra charge',
    ],
    'No real charge can occur in this demo. If you see two payment rows, open a support ticket with both order numbers so staff can check the simulated records and cancel a duplicate order if one exists.',
  ),
  topic(
    'payment-pending',
    'PAYMENT_PENDING',
    'payments',
    'Amount deducted but no order',
    [
      'payment pending', 'amount deducted order not placed',
      'payment processing', 'money deducted but no order', 'paid but order failed',
    ],
    'Payments are simulated, so nothing is actually deducted. If checkout did not return an order number, no order was created. Check My Orders; if nothing appears, place the order again.',
  ),
  topic(
    'gst-invoice',
    'GST_INVOICE',
    'payments',
    'GST invoice',
    [
      'gst invoice', 'gst bill', 'tax invoice', 'gst number on invoice',
      'business invoice', 'input tax credit',
    ],
    'GST invoicing is not implemented. The order page shows the amount breakdown, which you can use as a receipt. For a formal tax invoice, create a support ticket and staff will assist.',
  ),
  topic(
    'card-security',
    'CARD_SECURITY',
    'payments',
    'Card safety',
    [
      'is my card safe', 'store my card', 'card details saved', 'save card',
      'card information', 'is payment secure',
    ],
    'No card details are collected or stored at all, because the online payment is a mock. The checkout never asks for a card number, CVV or UPI PIN.',
  ),
  topic(
    'emi',
    'EMI',
    'payments',
    'EMI or instalments',
    [
      'emi', 'installments', 'pay in parts', 'monthly payment',
      'buy now pay later', 'bnpl',
    ],
    'EMI and buy-now-pay-later are not available. The demo supports Cash on Delivery and the mock online option only.',
  ),
  topic(
    'wallet',
    'WALLET',
    'payments',
    'Wallet or store credit',
    [
      'wallet', 'shopverse wallet', 'store credit', 'gift card',
      'redeem credit', 'wallet balance',
    ],
    'There is no wallet, gift card or store-credit balance in this demo. Any refund is recorded against the order rather than credited to a wallet.',
  ),

  // --------------------------------------------------------------- products
  topic(
    'product-search',
    'PRODUCT_SEARCH',
    'products',
    'Find a product',
    [
      'search products', 'find a product', 'looking for something', 'do you sell',
      'where can i find', 'search the catalogue', 'product search',
    ],
    'Use the search bar on the Shop page for live suggestions, or browse by category. Signed-in customers can also ask ResolveAI for a shortlist with a budget and get live product cards.',
  ),
  topic(
    'categories',
    'CATEGORIES',
    'products',
    'Product categories',
    [
      'categories', 'what do you sell', 'product range', 'catalogue',
      'product categories', 'what products do you have',
    ],
    'Shopverse has eight categories: Electronics, Home and Kitchen, Clothing, Grocery and Daily Essentials, Personal Care, Stationery, Sports and Fitness, and Accessories. The Shop page lists them with filters for brand, price and rating.',
  ),
  topic(
    'stock',
    'STOCK',
    'products',
    'Stock availability',
    [
      'in stock', 'out of stock', 'availability', 'restock', 'when will it be back',
      'stock status', 'available quantity',
    ],
    'Each product page shows live stock from the database. Checkout validates stock again inside a transaction, so two customers cannot buy the last unit. If an item is out of stock, there is no automatic restock alert in this demo.',
  ),
  topic(
    'price-match',
    'PRICE_MATCH',
    'products',
    'Price match',
    [
      'price match', 'cheaper elsewhere', 'lower price', 'match a price',
      'found it cheaper', 'price difference',
    ],
    'Price matching is not offered. Prices come from the catalogue and are recalculated on the server at checkout, so the amount shown in the cart is the amount used.',
  ),
  topic(
    'offers',
    'OFFERS',
    'products',
    'Offers and discounts',
    [
      'offers', 'discounts', 'sale', 'deals', 'any discount',
      'current offers', 'promo',
    ],
    'Product-level discounts appear as a struck-through original price on the card and product page. There is no separate coupon engine in this demo, so the listed price is the final price.',
  ),
  topic(
    'coupon',
    'COUPON',
    'products',
    'Coupon code',
    [
      'coupon code', 'promo code', 'discount code', 'apply coupon',
      'voucher', 'redeem code', 'coupon', 'coupons',
    ],
    'Coupon codes are not supported yet. Checkout uses the catalogue price and applies no code field. Any advertised code would have no effect, so ignore third-party code sites.',
  ),
  topic(
    'product-specs',
    'PRODUCT_SPECS',
    'products',
    'Product specifications',
    [
      'product details', 'specifications', 'features', 'product information',
      'more details about a product', 'tech specs',
    ],
    'Each product page lists a description, brand, category and specification table where available. Signed-in customers can also ask ResolveAI to compare two products side by side.',
  ),
  topic(
    'reviews',
    'REVIEWS',
    'products',
    'Reviews and ratings',
    [
      'reviews', 'ratings', 'customer feedback', 'product reviews',
      'star rating', 'write a review',
    ],
    'Product pages show moderated reviews and an average rating. Signed-in customers can submit a review from the product page. Reviews are checked by staff before they appear.',
  ),
  topic(
    'compare-products',
    'COMPARE_PRODUCTS',
    'products',
    'Compare products',
    [
      'compare products', 'which is better', 'difference between',
      'compare two products', 'side by side', 'comparison',
    ],
    'Signed-in customers can ask ResolveAI to compare products, for example "compare the Aurora laptop and the Nova laptop". It answers from live price, rating, stock and category data. The Shop page also supports filters for a manual comparison.',
  ),
  topic(
    'recommendations',
    'RECOMMENDATIONS',
    'products',
    'Product recommendations',
    [
      'recommend', 'suggest a product', 'best product', 'what should i buy',
      'help me choose', 'good laptop for coding',
    ],
    'Tell ResolveAI your budget, category or use case, for example "find a laptop for coding under 50000". It searches the live catalogue and returns product cards. Guests can browse the Shop page filters instead.',
  ),
  topic(
    'new-arrivals',
    'NEW_ARRIVALS',
    'products',
    'New arrivals',
    [
      'new arrivals', 'latest products', 'new stock', 'recently added',
      'new products', 'what is new',
    ],
    'The Shop page can be sorted by newest. The catalogue is seeded for the demo, so "new" means most recently created product records rather than a seasonal drop.',
  ),
  topic(
    'warranty',
    'WARRANTY',
    'policies',
    'Warranty',
    [
      'warranty', 'guarantee', 'manufacturer warranty', 'warranty period',
      'is there a warranty', 'warranty claim',
    ],
    'Warranty terms depend on the manufacturer and are not modelled separately in this demo. If an item is faulty, file a complaint with the Damaged Product category and staff will review it against the product details.',
  ),
  topic(
    'product-images',
    'PRODUCT_IMAGES',
    'products',
    'Product photos',
    [
      'more photos', 'product image', 'see the product', 'more pictures',
      'product gallery', 'zoom image',
    ],
    'Product pages show the catalogue image and gallery where available. This demo does not support customer photo uploads on reviews.',
  ),

  // ---------------------------------------------------------------- account
  topic(
    'create-account',
    'CREATE_ACCOUNT',
    'account',
    'Create an account',
    [
      'create account', 'sign up', 'register', 'new account',
      'how do i register', 'make an account',
    ],
    'Use the Register link in the header. You need a name, email and password. After registering you can save addresses, keep a persistent cart and use ResolveAI for order-aware help.',
  ),
  topic(
    'login-issue',
    'LOGIN_ISSUE',
    'account',
    'Cannot log in',
    [
      'cannot login', 'login failed', 'can not sign in', 'unable to login',
      'login not working', 'wrong password',
    ],
    'Check the email spelling and caps lock first. If the password is still rejected, use Forgot Password. A deactivated account is refused by design, so contact support if you believe yours was deactivated by mistake.',
  ),
  topic(
    'forgot-password',
    'FORGOT_PASSWORD',
    'account',
    'Reset my password',
    [
      'forgot password', 'reset password', 'password reset', 'recover password',
      'change my password link', 'cannot remember password',
    ],
    'Use the Forgot Password link on the login page. In this demo no email provider is connected, so a production deployment cannot deliver the reset link automatically. If you are locked out, create a support ticket or contact the site owner.',
  ),
  topic(
    'change-password',
    'CHANGE_PASSWORD',
    'account',
    'Change my password',
    [
      'change password', 'update password', 'new password', 'set a new password',
      'password change',
    ],
    'Signed-in customers can change their password from My Account. You will need the current password. Passwords are hashed with bcrypt and never stored in plain text.',
  ),
  topic(
    'update-profile',
    'UPDATE_PROFILE',
    'account',
    'Update my profile',
    [
      'update profile', 'change name', 'edit account', 'change my email',
      'profile settings', 'update my details',
    ],
    'Open My Account to update your name and contact details. Changing the login email is not exposed in this demo; create a support ticket if you need it changed.',
  ),
  topic(
    'manage-addresses',
    'MANAGE_ADDRESSES',
    'account',
    'Saved addresses',
    [
      'saved addresses', 'add address', 'delete address', 'manage addresses',
      'default address', 'change my saved address',
    ],
    'My Account has an address book. You can add, edit, delete and mark a default address. Checkout uses the address selected there and stores a snapshot on the order.',
  ),
  topic(
    'delete-account',
    'DELETE_ACCOUNT',
    'account',
    'Delete my account',
    [
      'delete my account', 'close account', 'remove account', 'deactivate account',
      'erase my account', 'account deletion',
    ],
    'Account deletion is not self-service in this demo. Create a support ticket from the account you want removed. Staff will confirm ownership before deleting anything, because orders and audit records reference the account.',
  ),
  topic(
    'session',
    'SESSION',
    'account',
    'Staying signed in',
    [
      'stay logged in', 'session expired', 'logged out automatically',
      'session timeout', 'why am i logged out', 'remember me',
    ],
    'Sessions use a signed JWT in an httpOnly cookie and last 7 days by default. Clearing cookies, using a private window, or a server-side secret change ends the session. Sign in again to continue.',
  ),
  topic(
    'roles',
    'ROLES',
    'account',
    'Customer and staff roles',
    [
      'admin', 'support agent', 'staff account', 'roles', 'staff login',
      'how do i become an admin', 'employee access',
    ],
    'There are three roles: Customer, Support Agent and Admin. Customers use the storefront and ResolveAI. Staff use the separate portal at /admin/login, and customer credentials are rejected there. Roles are assigned by an admin and every change is audit logged.',
  ),
  topic(
    'privacy-data',
    'PRIVACY_DATA',
    'policies',
    'Privacy and my data',
    [
      'my data', 'privacy', 'data protection', 'delete my data',
      'who can see my data', 'personal information',
    ],
    'ResolveAI can only read the signed-in customer own orders, refunds, complaints and tickets. It never reads password hashes or another customer data. Staff see support records they need, and admin actions are audit logged.',
  ),
  topic(
    'notifications',
    'NOTIFICATIONS',
    'account',
    'Notifications',
    [
      'notifications', 'email alerts', 'turn off notifications', 'order updates',
      'notification settings', 'sms updates',
    ],
    'In-app notifications appear in the header and are created for order, refund, complaint and support events. Email and SMS delivery are not connected in this demo, so nothing is sent outside the app.',
  ),

  // ---------------------------------------------------------------- support
  topic(
    'file-complaint',
    'COMPLAINT',
    'support',
    'File a complaint',
    [
      'file a complaint', 'raise a complaint', 'complaint', 'complain',
      'report an issue', 'lodge a complaint', 'create complaint',
    ],
    'Open Customer Support and choose New Complaint, then pick a category such as Damaged Product, Wrong Product, Missing Item, Late Delivery, Payment Issue or Quality Issue. Signed-in customers can ask ResolveAI to draft it first, and nothing is filed until you confirm.',
  ),
  topic(
    'complaint-status',
    'COMPLAINT_STATUS',
    'support',
    'Complaint status',
    [
      'complaint status', 'track complaint', 'my complaint', 'complaint update',
      'check my complaint', 'complaint number',
    ],
    'Open Customer Support to see your complaints and their status: Open, Assigned, In Progress, Resolved or Closed. Each complaint keeps a history of staff notes and status changes.',
  ),
  topic(
    'human',
    'HUMAN',
    'support',
    'Talk to a human',
    [
      'talk to a human', 'human agent', 'customer service', 'speak to someone',
      'real person', 'support agent', 'call support', 'chat with a person',
      'connect me to a human', 'human help',
    ],
    'You can reach real staff through a support ticket under Customer Support. Tickets support two-way messages and staff replies appear in the same thread. If you are signed in, ResolveAI can create that ticket with your conversation context after you confirm.',
  ),
  topic(
    'support-ticket',
    'SUPPORT_TICKET',
    'support',
    'Create a support ticket',
    [
      'create a ticket', 'support ticket', 'open ticket', 'ticket status',
      'new ticket', 'help desk', 'contact support',
    ],
    'Open Customer Support and choose New Ticket. Give it a clear subject and describe the issue with any order number. Staff can assign it, reply and resolve it, and you can reply back in the same thread.',
  ),
  topic(
    'response-time',
    'RESPONSE_TIME',
    'support',
    'Support response time',
    [
      'how long support takes', 'response time', 'when will support reply',
      'support reply time', 'ticket response', 'how soon will i hear back',
    ],
    'This demo does not promise a service-level agreement. Staff replies appear in the ticket thread, and the page refreshes every few seconds to show new messages. Urgent payment or delivery issues should include the order number.',
  ),
  topic(
    'support-hours',
    'SUPPORT_HOURS',
    'support',
    'Support hours',
    [
      'support hours', 'when are you open', 'customer care timings',
      'support availability', 'are you open now', 'working hours',
    ],
    'The site and ResolveAI are available at any time. Human staff availability depends on the deployment, and tickets submitted outside working hours are queued for the next shift.',
  ),
  topic(
    'escalate',
    'ESCALATE',
    'support',
    'Escalate an issue',
    [
      'escalate', 'supervisor', 'manager', 'complaint about support',
      'escalate my ticket', 'senior agent', 'not satisfied with support',
    ],
    'Ask for escalation inside your support ticket and staff will route it to a supervisor. Include the ticket number and what outcome you expect so the escalation has context.',
  ),
  topic(
    'feedback',
    'FEEDBACK',
    'support',
    'Give feedback',
    [
      'give feedback', 'suggest improvement', 'compliment', 'feedback about the site',
      'product feedback', 'feature request',
    ],
    'Create a support ticket with the Feedback subject and describe your suggestion. Product feedback is read by staff, and the assistant does not silently change anything based on a chat message.',
  ),
  topic(
    'report-bug',
    'REPORT_BUG',
    'support',
    'Report a bug',
    [
      'report a bug', 'website error', 'something is broken', 'page not loading',
      'site bug', 'error on the website', 'app crashed', 'app not working',
      'site not working', 'website not working',
    ],
    'Create a support ticket describing what you did, what you expected and what happened. Include the page URL and any order number. Do not paste passwords or secrets into a ticket.',
  ),
  topic(
    'report-product',
    'REPORT_PRODUCT',
    'support',
    'Report a product or review',
    [
      'report a product', 'inappropriate review', 'fake product',
      'report a seller', 'bad review', 'counterfeit',
    ],
    'Open a support ticket with the product link and the reason. Staff moderate reviews and can remove a listing or review that breaks the rules.',
  ),
  topic(
    'contact-info',
    'CONTACT_INFO',
    'support',
    'Contact details',
    [
      'contact you', 'email address', 'phone number', 'customer care number',
      'how do i contact shopverse', 'support email',
    ],
    'This demo does not publish a real phone line or inbox. The supported contact channel is a support ticket under Customer Support, which keeps the conversation attached to your account and visible to staff.',
  ),

  // --------------------------------------------------------- policies/store
  topic(
    'terms',
    'TERMS',
    'policies',
    'Terms and conditions',
    [
      'terms and conditions', 'terms of service', 'terms of use', 'legal terms',
      'user agreement', 'tos', 'terms',
    ],
    'The project is an open-source demo. Use it for evaluation, not as a real storefront. Payments are mock, tracking is simulated and no real order fulfilment contract exists.',
  ),
  topic(
    'privacy-policy',
    'PRIVACY_POLICY',
    'policies',
    'Privacy policy',
    [
      'privacy policy', 'how do you use my data', 'data policy', 'gdpr',
      'cookie policy', 'what data do you store',
    ],
    'The app stores the account details you submit, addresses, carts, orders, support records and audit logs needed to run the demo. Passwords are bcrypt hashes. Data is never sold or shared with advertisers, and there is no third-party analytics script.',
  ),
  topic(
    'security',
    'SECURITY',
    'policies',
    'Security',
    [
      'is this site secure', 'security', 'https', 'jwt', 'how are passwords stored',
      'is my data safe', 'encryption',
    ],
    'Passwords are hashed with bcrypt, sessions use a signed JWT in an httpOnly cookie, every API validates input with Zod, and role checks plus ownership filters protect records. Assistant actions are confirmation-gated and audit logged.',
  ),
  topic(
    'about',
    'ABOUT',
    'store',
    'About Shopverse',
    [
      'what is shopverse', 'about shopverse', 'who owns this', 'about this store',
      'what is this website',
    ],
    'Shopverse is an open-source e-commerce demo built with Next.js, Prisma and PostgreSQL. It has a real database and real authentication, but payments are mock and delivery tracking is simulated. ResolveAI is its agentic support layer.',
  ),
  topic(
    'store-hours',
    'STORE_HOURS',
    'store',
    'Store hours',
    [
      'store hours', 'open hours', 'website timing', 'when can i shop',
      'are you open', 'shop timings',
    ],
    'The online store is always open. This is a web demo, so there are no physical opening hours. Human support replies depend on staff availability.',
  ),
  topic(
    'company-address',
    'COMPANY_ADDRESS',
    'store',
    'Company address',
    [
      'company address', 'where are you located', 'office address',
      'headquarters', 'physical store', 'visit your store',
    ],
    'There is no physical storefront for this demo. It is a software project, and the supported contact channel is a support ticket inside the app.',
  ),
  topic(
    'careers',
    'CAREERS',
    'store',
    'Careers',
    [
      'careers', 'jobs', 'hiring', 'work with you', 'vacancies',
      'job openings', 'internship',
    ],
    'There are no job openings listed in this demo. The project is open source, so the best route is to contribute through the repository rather than apply for a role.',
  ),
  topic(
    'accessibility',
    'ACCESSIBILITY',
    'store',
    'Accessibility',
    [
      'accessibility', 'screen reader', 'keyboard navigation', 'a11y',
      'accessible website', 'high contrast',
    ],
    'Pages use semantic headings, labelled form controls and visible focus styles, and the layout is responsive. If you hit a barrier, open a support ticket describing the page and assistive technology so it can be fixed.',
  ),
  topic(
    'currency',
    'CURRENCY',
    'store',
    'Currency',
    [
      'currency', 'usd', 'inr', 'prices in', 'dollars', 'rupees',
      'change currency',
    ],
    'All prices are in Indian rupees (INR). Currency switching is not supported, and no live exchange rate is applied.',
  ),
  topic(
    'language',
    'LANGUAGE',
    'store',
    'Language support',
    [
      'hindi', 'language support', 'translate', 'do you speak english',
      'regional language', 'change language',
    ],
    'The interface and assistant replies are in English. The assistant understands some common Hindi and Hinglish support phrases, but the product and admin screens are English only.',
  ),

  // -------------------------------------------------------------- assistant
  topic(
    'what-is-resolveai',
    'WHAT_IS_RESOLVEAI',
    'assistant',
    'What ResolveAI can do',
    [
      'what is resolveai', 'who are you', 'what can you do', 'what can you help with',
      'help', 'options', 'how does this work', 'what can i ask',
    ],
    'I am ResolveAI, Shopverse support assistant. I can shortlist and compare products, check your order, cancel before shipping, request refunds, file complaints and create support tickets. Sensitive actions are drafted first and only run after you confirm. I can also answer general questions about delivery, returns, payments and your account.',
  ),
  topic(
    'resolveai-actions',
    'RESOLVEAI_ACTIONS',
    'assistant',
    'Actions ResolveAI can take',
    [
      'can you place an order', 'do it for me', 'what actions can you take',
      'can you act on my behalf', 'list of actions',
    ],
    'I can draft a cancellation, refund request, complaint or support ticket, then execute it after you confirm. I cannot place new orders, change prices, approve refunds or edit staff records. Refund approval always stays with staff.',
  ),
  topic(
    'resolveai-verification',
    'RESOLVEAI_VERIFICATION',
    'assistant',
    'How outcomes are verified',
    [
      'how do i know it worked', 'verification', 'did you really do it',
      'is it confirmed', 'action status', 'was my complaint filed',
    ],
    'After you confirm, I call the same backend service the website uses, then read the record back from PostgreSQL. Only when the database confirms it do I mark the action verified and give you the reference, such as a complaint number.',
  ),
  topic(
    'resolveai-simulation',
    'RESOLVEAI_SIMULATION',
    'assistant',
    'What is simulated',
    [
      'are payments real', 'is this a real store', 'what is simulated', 'mock data',
      'demo data',
    ],
    'Payments are mock, courier tracking is simulated and no external AI model is called. Orders, refunds, complaints, tickets and audit logs are real PostgreSQL records, and every claimed action is checked against them.',
  ),
  topic(
    'resolveai-handoff',
    'RESOLVEAI_HANDOFF',
    'assistant',
    'Hand off to a human',
    [
      'connect me to a human', 'handoff', 'transfer to agent', 'human handoff',
      'i need a real person', 'agent please',
    ],
    'I can create a support ticket for you with the conversation context, or you can open Customer Support directly. A human then picks it up in the staff portal. Say "create a support ticket" and I will draft it for confirmation.',
  ),
  topic(
    'resolveai-data',
    'RESOLVEAI_DATA',
    'assistant',
    'What data ResolveAI can see',
    [
      'can you see my orders', 'do you see other customers', 'data access',
      'what can you access', 'my account data', 'privacy of assistant',
    ],
    'I can only read the signed-in customer own orders, refunds, complaints, tickets and cart. Every tool filters by your user id, and I never read password hashes or another customer records. Without sign-in, I answer general questions only.',
  ),

  // ------------------------------------------------------------ small talk
  topic(
    'greeting',
    'GREETING',
    'store',
    'Greeting',
    [
      'hi', 'hello', 'hey', 'good morning', 'good evening', 'namaste',
      'hi there', 'hello there', 'hey there',
    ],
    'Hi! I am the Shopverse support assistant. Ask me about an order, a refund, delivery, payments or your account, or say "what can you do" for the full list.',
  ),
  topic(
    'thanks',
    'THANKS',
    'support',
    'Thanks',
    [
      'thanks', 'thank you', 'great help', 'appreciate it', 'that helped',
      'perfect thanks', 'awesome',
    ],
    'Happy to help. If anything else comes up, ask about an order, a refund or a complaint and I will pick it up from there.',
  ),
];

/** Shown when no topic clears the confidence threshold. */
export const KNOWLEDGE_FALLBACK = {
  name: 'FALLBACK',
  response:
    'I could not confidently answer that one. I can raise a complaint for you, or connect you with a human support agent. Which would you prefer?',
  quickReplies: ['File a complaint', 'Talk to a human', 'What can you do?'],
};

export const KNOWLEDGE_STATS = {
  topics: KNOWLEDGE.length,
  phrasings: KNOWLEDGE.reduce((total, entry) => total + entry.keywords.length, 0),
};

// --------------------------------------------------------------------------
// Matching
// --------------------------------------------------------------------------

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does',
  'did', 'have', 'has', 'had', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'it',
  'this', 'that', 'these', 'those', 'to', 'of', 'in', 'on', 'at', 'for', 'with',
  'and', 'or', 'but', 'can', 'could', 'would', 'should', 'will', 'shall', 'please',
  'how', 'what', 'when', 'where', 'why', 'who', 'which', 'there', 'here', 'about',
  'get', 'got', 'need', 'want', 'help', 'know', 'tell', 'give', 'any', 'some',
]);

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(text: string): Set<string> {
  return new Set(
    normalise(text)
      .split(' ')
      .filter((token) => token.length >= 2 && !STOPWORDS.has(token)),
  );
}

/** Bounded Levenshtein distance (returns limit + 1 once exceeded). */
function distance(a: string, b: string, limit = 1): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = current[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

function hasFuzzy(tokens: Set<string>, word: string): boolean {
  if (tokens.has(word)) return true;
  if (word.length < 5) return false;
  for (const token of tokens) {
    if (Math.abs(token.length - word.length) > 1) continue;
    if (token[0] !== word[0]) continue;
    if (distance(token, word) <= 1) return true;
  }
  return false;
}

function scoreKeyword(normalText: string, tokens: Set<string>, keyword: string): number {
  const phrase = normalise(keyword);
  if (!phrase) return 0;

  // Whole-phrase containment is the strongest signal. Padding keeps short
  // aliases like "hi" from matching inside unrelated words such as "this".
  if (` ${normalText} `.includes(` ${phrase} `)) {
    const words = phrase.split(' ').length;
    return 22 + words * 6 + Math.min(phrase.length, 40) * 0.3;
  }

  const parts = phrase.split(' ').filter((word) => word.length >= 3 && !STOPWORDS.has(word));
  if (!parts.length) return 0;

  let hits = 0;
  for (const part of parts) {
    if (tokens.has(part)) hits += 1;
    else if (hasFuzzy(tokens, part)) hits += 0.8;
  }
  const ratio = hits / parts.length;
  if (ratio >= 0.7) return 8 + parts.length * 3 + ratio * 6;
  if (ratio >= 0.5) return 4 * ratio;
  return 0;
}

export interface KnowledgeMatch {
  entry: KnowledgeEntry;
  score: number;
  confidence: number;
}

const MIN_SCORE = 15;

export function matchKnowledge(raw: string): KnowledgeMatch | null {
  const text = normalise(raw);
  if (!text || text.length < 2) return null;
  const tokens = tokenSet(raw);

  let best: KnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of KNOWLEDGE) {
    let entryScore = 0;
    let matched = 0;
    for (const keyword of entry.keywords) {
      const score = scoreKeyword(text, tokens, keyword);
      if (score > 0) {
        matched += 1;
        if (score > entryScore) entryScore = score;
      }
    }
    // Reward topics that are supported by more than one phrasing.
    entryScore += Math.min(matched - 1, 3) * 1.5;
    if (entryScore > bestScore) {
      bestScore = entryScore;
      best = entry;
    }
  }

  if (!best || bestScore < MIN_SCORE) return null;

  const confidence = Math.min(0.99, Number((bestScore / 55).toFixed(2)));
  return { entry: best, score: Number(bestScore.toFixed(1)), confidence };
}

/**
 * Store policies used by the resolution agent. These are written down once,
 * answered consistently, and re-checked at action-execution time. No agent
 * invents a policy or claims an outcome that the database does not confirm.
 */

export const POLICIES = {
  cancellation:
    'Orders can be cancelled before they ship — statuses Pending, Confirmed or Processing. Cancelling restores stock immediately. If the order was paid with the mock online method, the simulated payment is marked refunded. Once an order is Packed or Shipped it can no longer be cancelled.',
  refund:
    'A refund can be requested for a delivered order within 7 days of delivery, provided no refund request already exists for that order. Refund requests are reviewed and approved by staff. Refunds are simulated in this demo; no real money moves.',
  returns:
    'Return/exchange eligibility depends on the item and order status. Raise a complaint with the reason (damaged, wrong item, missing item or quality issue) and staff will guide the return. The 7-day window is measured from delivery.',
  delivery:
    'Delivery is free on orders over ₹999; otherwise a ₹49 delivery fee applies. Tracking updates are simulated for this demo — no courier API is connected. Estimated delivery is normally 3–6 days.',
  payments:
    'Checkout supports Cash on Delivery and a clearly labelled mock online payment. No card data is collected and no real payment is processed. Payment status is recorded in your account.',
  privacy:
    'ResolveAI can only read the signed-in customer’s own orders, refunds, complaints and tickets. It never sees password hashes or another customer’s data. Sensitive actions require your explicit confirmation; refunds additionally require staff approval.',
  assistant:
    'ResolveAI is a deterministic support orchestrator: agents act only through the platform’s existing backend services, every action is validated, confirmation-gated and read back for verification, and complex cases escalate to human staff.',
} as const;

export type PolicyTopic = keyof typeof POLICIES;

export function policyForText(text: string): PolicyTopic {
  const lower = text.toLowerCase();
  if (/(refund|money back)/.test(lower)) return 'refund';
  if (/(cancel|cancellation)/.test(lower)) return 'cancellation';
  if (/(return|exchange)/.test(lower)) return 'returns';
  if (/(delivery|shipping|ship|arrive|eta)/.test(lower)) return 'delivery';
  if (/(payment|pay|cod|online|card)/.test(lower)) return 'payments';
  if (/(privacy|data|secure|permission)/.test(lower)) return 'privacy';
  return 'assistant';
}

export interface RefundableOrder {
  status: string;
  updatedAt: Date;
  shipments?: { deliveredAt: Date | null }[];
  refunds?: { id: string; status: string }[];
}

export interface PolicyVerdict {
  allowed: boolean;
  reason?: string;
}

const REFUND_WINDOW_DAYS = 7;

export function checkRefundPolicy(order: RefundableOrder, now = new Date()): PolicyVerdict {
  if (order.refunds && order.refunds.length > 0) {
    return { allowed: false, reason: 'A refund request already exists for this order.' };
  }
  if (order.status === 'REFUNDED' || order.status === 'REFUND_INITIATED') {
    return { allowed: false, reason: 'This order already has a refund in progress or completed.' };
  }
  if (order.status === 'CANCELLED') {
    return { allowed: false, reason: 'Cancelled orders are settled automatically; no further refund request is needed.' };
  }
  if (order.status !== 'DELIVERED' && order.status !== 'RETURNED') {
    return {
      allowed: false,
      reason: `Refunds are reviewed after delivery. This order is currently ${order.status.replaceAll('_', ' ').toLowerCase()}${
        ['PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED'].includes(order.status)
          ? ' — it can still be cancelled instead.'
          : ' — I can raise a complaint or support ticket for you.'
      }`,
    };
  }
  const deliveredAt = order.shipments?.find((s) => s.deliveredAt)?.deliveredAt ?? order.updatedAt;
  const days = (now.getTime() - deliveredAt.getTime()) / 86_400_000;
  if (days > REFUND_WINDOW_DAYS) {
    return {
      allowed: false,
      reason: `The 7-day refund window ended on ${deliveredAt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}. I can still file a complaint or connect you to staff.`,
    };
  }
  return { allowed: true };
}

export const REFUND_WINDOW = REFUND_WINDOW_DAYS;

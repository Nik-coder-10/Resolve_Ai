import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { AppError, Errors } from '@/lib/api/errors';
import type { AuthUser } from '@/lib/auth/session';
import { CANCELLABLE_STATUSES } from '@/lib/constants';
import { logAudit } from '@/services/audit.service';
import { inspectMessage, GUARD_REFUSAL } from './guard';
import { matchKnowledge, KNOWLEDGE_FALLBACK } from '@/lib/chatbot/knowledge';
import { isConfirmation, isDenial, titleFromMessage, understand } from './understanding';
import { checkRefundPolicy, POLICIES, policyForText } from './policy';
import { runActionTool, runReadTool } from './tools';
import {
  getThreadForUser,
  parseContext,
  toMessageView,
  toPendingActionView,
  toThreadView,
} from './service';
import type {
  AgentKey,
  AssistantActionType,
  AssistantActionResult,
  AssistantLink,
  AssistantMetadata,
  AssistantThreadView,
  AssistantTurnResult,
  ProductCard,
  ThreadContext,
  TraceStep,
} from './types';
import { ACTION_LABELS } from './types';

// --- Local shapes returned by read tools ------------------------------------

interface OrderResult {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  paymentMethod: string;
  paymentStatus: string | null;
  createdAt: string;
  updatedAt: string;
  items: { name: string; quantity: number; unitPrice: number }[];
  shipment: {
    status: string;
    carrier: string;
    trackingNumber: string | null;
    estimatedDelivery: string | null;
    simulated: boolean;
  } | null;
  latestEvent: { toStatus: string; note: string | null; at: string } | null;
  refunds: { id: string; refundNumber: string; status: string; amount: number }[];
  complaints: { id: string; complaintNumber: string; status: string; category: string }[];
  canCancel: boolean;
  canRefund: boolean;
  refundBlockedReason: string | null;
}

interface RecentOrder {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  itemSummary: string;
}

interface ProductResult {
  id: string;
  name: string;
  slug: string;
  brand: string;
  price: number;
  originalPrice: number | null;
  rating: number;
  reviewCount: number;
  stock: number;
  imageUrl: string;
  category: string;
}

interface Draft {
  content: string;
  agent: AgentKey;
  trace: TraceStep[];
  quickReplies?: string[];
  cards?: ProductCard[];
  links?: AssistantLink[];
  policy?: string[];
  verified?: boolean;
  reference?: string;
  context?: Partial<ThreadContext>;
  action?: {
    type: AssistantActionType;
    payload: Record<string, unknown>;
    summary: string;
    id?: string;
    status?: string;
    expiresAt?: Date;
  };
}

const ACTION_TOOL: Record<AssistantActionType, string> = {
  CANCEL_ORDER: 'cancel_order',
  REQUEST_REFUND: 'request_refund',
  CREATE_COMPLAINT: 'create_complaint',
  CREATE_TICKET: 'create_support_ticket',
};

const COMPLAINT_CATEGORY_LABELS: Record<string, string> = {
  DAMAGED_PRODUCT: 'Damaged product',
  WRONG_PRODUCT_DELIVERED: 'Wrong product delivered',
  MISSING_ITEM: 'Missing item',
  LATE_DELIVERY: 'Late delivery',
  QUALITY_ISSUE: 'Quality issue',
  PAYMENT_ISSUE: 'Payment issue',
  OTHER: 'Other',
};

const ACTION_TTL_MS = 15 * 60 * 1000;

function money(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

function shortDate(iso: string | null | undefined): string {
  if (!iso) return 'not available';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function truncate(text: string, max: number): string {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function isGenericRefundReason(message: string): boolean {
  const clean = message.trim();
  return (
    clean.length < 10 ||
    /^(i\s+)?(want|need|would\s+like)\s+(a\s+)?refund[.! ]*$/i.test(clean) ||
    /^(please\s+)?(give|process|issue)\s+(me\s+)?(a\s+)?refund[.! ]*$/i.test(clean) ||
    /^refund(\s+my\s+order)?[.! ]*$/i.test(clean)
  );
}

function isGenericComplaint(message: string): boolean {
  const clean = message.trim();
  return (
    clean.length < 20 ||
    /^(i\s+)?(want|need|would\s+like)\s+to\s+(file|raise|make)\s+(a\s+)?complaint[.! ]*$/i.test(clean)
  );
}

function isGenericSupport(message: string): boolean {
  const clean = message.trim();
  return (
    clean.length < 20 ||
    /^(talk|speak)\s+to\s+(a\s+)?human[.! ]*$/i.test(clean) ||
    /^(i\s+)?(need|want)\s+help[.! ]*$/i.test(clean) ||
    /^(create|raise|open)\s+(a\s+)?(support\s+)?ticket[.! ]*$/i.test(clean)
  );
}

function extractReason(message: string, fallback: string): string {
  const match = message.match(/\b(?:because|since|due\s+to|as)\b\s+(.{5,500})/i);
  const reason = (match?.[1] ?? fallback).replace(/\s+/g, ' ').trim();
  return reason.length >= 5 ? reason : fallback;
}

function orderLink(order: OrderResult): AssistantLink {
  return { label: 'View order', href: `/account/orders/${order.id}` };
}

function productCard(product: ProductResult): ProductCard {
  return {
    type: 'product',
    id: product.id,
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    price: product.price,
    originalPrice: product.originalPrice,
    rating: product.rating,
    reviewCount: product.reviewCount,
    stock: product.stock,
    imageUrl: product.imageUrl,
    category: product.category,
  };
}

function productLines(products: ProductResult[]): string {
  return products
    .map((product, index) => {
      const discount = product.originalPrice
        ? ` (was ${money(product.originalPrice)})`
        : '';
      return `${index + 1}. ${product.name}\n   ${money(product.price)}${discount} · ${product.rating.toFixed(
        1,
      )}★ · ${product.stock} in stock · ${product.brand}`;
    })
    .join('\n');
}

// --- Persistence helpers ----------------------------------------------------

async function writeAudit(
  user: AuthUser,
  action: string,
  entity: string,
  entityId: string | undefined,
  details: Record<string, unknown>,
  req?: NextRequest,
) {
  await logAudit({ actor: user, action, entity, entityId, details, req });
}

async function addEvent(
  threadId: string | null,
  userId: string | null,
  type: string,
  agent: string | null,
  detail: Record<string, unknown>,
) {
  try {
    await prisma.assistantEvent.create({
      data: { threadId, userId, type, agent, detail: detail as object },
    });
  } catch (error) {
    console.error('[assistant] failed to write event', error);
  }
}

function mergeContext(context: ThreadContext, patch: Partial<ThreadContext> | undefined, intent: string) {
  const next: ThreadContext = { ...context, ...(patch ?? {}), lastIntent: intent as ThreadContext['lastIntent'] };
  for (const key of Object.keys(next) as (keyof ThreadContext)[]) {
    if (next[key] === undefined || next[key] === null || next[key] === '') delete next[key];
  }
  return JSON.parse(JSON.stringify(next)) as object;
}

async function persistReply(opts: {
  user: AuthUser;
  threadId: string;
  threadTitle: string;
  message: string;
  intent: string;
  context: ThreadContext;
  draft: Draft;
  req?: NextRequest;
}): Promise<AssistantTurnResult> {
  const { user, threadId, threadTitle, message, intent, context, draft } = opts;

  const metadata: AssistantMetadata = {
    quickReplies: draft.quickReplies,
    cards: draft.cards,
    links: draft.links,
    trace: draft.trace,
    policy: draft.policy,
    verified: draft.verified,
    reference: draft.reference,
    actionId: draft.action?.id,
    actionType: draft.action?.type,
    actionStatus: draft.action?.status,
    requiresConfirmation: Boolean(draft.action),
    simulated: true,
  };
  for (const key of Object.keys(metadata) as (keyof AssistantMetadata)[]) {
    if (metadata[key] === undefined || metadata[key] === null) delete metadata[key];
  }

  const nextContext = mergeContext(
    context,
    { ...draft.context, ...(draft.action ? { pendingActionId: draft.action.id } : {}) },
    intent,
  );

  const [assistantRow, thread] = await prisma.$transaction([
    prisma.assistantMessage.create({
      data: {
        threadId,
        role: 'ASSISTANT',
        content: draft.content,
        agent: draft.agent,
        intent,
        verified: draft.verified ?? false,
        metadata: metadata as object,
      },
    }),
    prisma.assistantThread.update({
      where: { id: threadId },
      data: {
        ...(threadTitle === 'New conversation' ? { title: titleFromMessage(message) } : {}),
        lastIntent: intent,
        context: nextContext,
      },
    }),
  ]);

  await addEvent(threadId, user.id, 'AGENT_TURN', draft.agent, {
    intent,
    trace: draft.trace,
    actionId: draft.action?.id ?? null,
  });

  const pending = await prisma.assistantAction.findFirst({
    where: { threadId, userId: user.id, status: 'PENDING_CONFIRMATION', expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  return {
    thread: toThreadView(thread),
    userMessage: {
      id: '',
      role: 'USER',
      content: message,
      agent: null,
      intent,
      verified: false,
      metadata: null,
      createdAt: new Date().toISOString(),
    },
    assistantMessage: toMessageView(assistantRow),
    pendingAction: pending ? toPendingActionView(pending) : null,
  };
}

async function prepareAction(opts: {
  user: AuthUser;
  threadId: string;
  type: AssistantActionType;
  payload: Record<string, unknown>;
  summary: string;
  req?: NextRequest;
}) {
  const { user, threadId, type, payload, summary, req } = opts;

  // A newer draft supersedes any older unconfirmed draft in this thread.
  await prisma.assistantAction.updateMany({
    where: { threadId, userId: user.id, status: 'PENDING_CONFIRMATION' },
    data: { status: 'REJECTED', error: 'Superseded by a newer request' },
  });

  const action = await prisma.assistantAction.create({
    data: {
      threadId,
      userId: user.id,
      type,
      payload: { ...payload, summary } as object,
      expiresAt: new Date(Date.now() + ACTION_TTL_MS),
    },
  });

  await addEvent(threadId, user.id, 'ACTION_PREPARED', 'resolution', { type, actionId: action.id, summary });
  await writeAudit(
    user,
    'ASSISTANT_ACTION_PREPARED',
    'AssistantAction',
    action.id,
    { type, summary },
    req,
  );
  return action;
}

// --- Read helpers -----------------------------------------------------------

async function fetchOrder(
  user: AuthUser,
  understanding: { orderNumber?: string; latestOrder?: boolean },
  context: ThreadContext,
): Promise<{ order: OrderResult | null; recent: RecentOrder[] }> {
  const input =
    understanding.orderNumber
      ? { orderNumber: understanding.orderNumber, latest: false }
      : understanding.latestOrder || !context.lastOrderId
        ? { latest: true }
        : { orderId: context.lastOrderId, latest: false };

  let order = await runReadTool<OrderResult | null>('get_my_order', input, {
    userId: user.id,
    role: user.role,
  });
  if (!order && understanding.orderNumber) {
    // Explicit reference not found — return recent orders to help them pick.
    const recent = await runReadTool<{ orders: RecentOrder[] }>('list_my_orders', { limit: 3 }, {
      userId: user.id,
      role: user.role,
    });
    return { order: null, recent: recent.orders };
  }
  if (!order && context.lastOrderId) {
    order = await runReadTool<OrderResult | null>('get_my_order', { latest: true }, {
      userId: user.id,
      role: user.role,
    });
  }
  return { order, recent: [] };
}

function orderDetails(order: OrderResult): string {
  const items = order.items.map((item) => `• ${item.name} × ${item.quantity}`).join('\n');
  const payment = `${order.paymentMethod.replaceAll('_', ' ')}${order.paymentStatus ? ` · ${order.paymentStatus}` : ''}`;
  const latest = order.latestEvent
    ? `${order.latestEvent.toStatus.replaceAll('_', ' ')} on ${shortDate(order.latestEvent.at)}${
        order.latestEvent.note ? ` — ${order.latestEvent.note}` : ''
      }`
    : 'no status history yet';
  const eta = order.shipment?.estimatedDelivery
    ? `Estimated delivery: ${shortDate(order.shipment.estimatedDelivery)} (simulated tracking)`
    : 'Tracking is simulated for this demo.';
  const refunds = order.refunds.length
    ? order.refunds.map((refund) => `${refund.refundNumber} (${refund.status})`).join(', ')
    : 'none';
  const complaints = order.complaints.length
    ? order.complaints.map((complaint) => `${complaint.complaintNumber} (${complaint.status})`).join(', ')
    : 'none';
  return [
    `Order ${order.orderNumber} is ${order.status.replaceAll('_', ' ')}.`,
    '',
    items,
    '',
    `Total: ${money(order.total)} · Payment: ${payment}`,
    `Latest update: ${latest}`,
    eta,
    `Refunds: ${refunds} · Complaints: ${complaints}`,
  ].join('\n');
}

function trackingQuickReplies(order: OrderResult): string[] {
  const replies: string[] = [];
  if (order.canCancel) replies.push('Cancel this order');
  if (order.canRefund) replies.push('Request a refund');
  replies.push('Raise a complaint');
  if (replies.length < 3) replies.push('Talk to a human');
  return replies;
}

function notFoundOrderReply(message: string, recent: RecentOrder[]): Draft {
  const list = recent.length
    ? `Your recent orders:\n${recent
        .map((order) => `• ${order.orderNumber} — ${order.status.replaceAll('_', ' ').toLowerCase()} — ${money(order.total)}`)
        .join('\n')}`
    : 'I could not find any orders on this account yet.';
  return {
    agent: 'orders',
    trace: [
      {
        agent: 'orders',
        action: 'lookup_order',
        summary: `Reference ${message} not found on this account`,
        ok: false,
      },
    ],
    content: `I couldn’t find order ${message} on your account — I can only see your own orders.\n\n${list}\n\nShare the full order number (SV-ORD-…) or say “my latest order”.`,
    quickReplies: recent.slice(0, 3).map((order) => `Track ${order.orderNumber}`),
    links: [{ label: 'Open My Orders', href: '/account/orders' }],
  };
}

// --- Draft builders ---------------------------------------------------------

async function productDiscoveryDraft(
  user: AuthUser,
  understanding: ReturnType<typeof understand>,
): Promise<Draft> {
  const result = await runReadTool<{
    matched: boolean;
    overBudget: boolean;
    query: string;
    budget: number | null;
    products: ProductResult[];
  }>(
    'search_products',
    {
      tokens: understanding.tokens,
      categorySlug: understanding.categorySlug,
      budget: understanding.budget,
      limit: 4,
    },
    { userId: user.id, role: user.role },
  );

  if (!result.products.length) {
    return {
      agent: 'products',
      trace: [
        {
          agent: 'products',
          action: 'search_catalogue',
          summary: `No active products matched “${understanding.searchText || 'your request'}”`,
          ok: false,
        },
      ],
      content:
        'I couldn’t find active products matching that request in the catalogue. Try a broader category or a higher budget — or tell me what you need it for and I’ll look again.',
      quickReplies: ['Show more options', 'Talk to a human'],
      links: [{ label: 'Browse all products', href: '/products' }],
    };
  }

  const budgetLine = understanding.budget ? ` under ${money(understanding.budget)}` : '';
  const categoryLine = understanding.categoryName ? ` in ${understanding.categoryName}` : '';
  let intro: string;
  if (result.overBudget) {
    intro = `Nothing matched within ${money(understanding.budget ?? 0)}. These are the closest options, but they are over budget:`;
  } else if (!result.matched) {
    intro = `I couldn’t find an exact match for “${understanding.searchText}”, but these top-rated options${categoryLine}${budgetLine} are available:`;
  } else {
    intro = `Here ${result.products.length === 1 ? 'is' : 'are'} ${result.products.length} option${
      result.products.length === 1 ? '' : 's'
    }${categoryLine}${budgetLine}:`;
  }

  const notes: string[] = [];
  if (result.products.some((product) => product.stock < 5)) {
    notes.push('Stock is limited on at least one option.');
  }
  notes.push('Prices shown are the current discounted prices; payments remain simulated.');

  return {
    agent: 'products',
    trace: [
      {
        agent: 'products',
        action: 'search_catalogue',
        summary: `Found ${result.products.length} product(s)${budgetLine}${categoryLine}`,
        ok: true,
      },
    ],
    content: `${intro}\n\n${productLines(result.products)}\n\n${notes.join(' ')}`,
    quickReplies:
      result.products.length >= 2
        ? ['Compare the top 2', 'Show more options', 'Talk to a human']
        : ['Show more options', 'Talk to a human'],
    cards: result.products.map(productCard),
    context: {
      lastProductIds: result.products.map((product) => product.id),
      ...(understanding.budget ? { budget: understanding.budget } : {}),
      ...(understanding.categorySlug
        ? { categorySlug: understanding.categorySlug, categoryName: understanding.categoryName }
        : {}),
    },
  };
}

async function compareDraft(
  user: AuthUser,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  let ids = context.lastProductIds ?? [];
  if (ids.length < 2 && understanding.tokens.length) {
    const found = await runReadTool<{ products: ProductResult[] }>(
      'search_products',
      { tokens: understanding.tokens, categorySlug: understanding.categorySlug, budget: context.budget, limit: 4 },
      { userId: user.id, role: user.role },
    );
    ids = found.products.map((product) => product.id);
  }
  if (ids.length < 2) {
    return {
      agent: 'products',
      trace: [
        {
          agent: 'products',
          action: 'compare_products',
          summary: 'No shortlist in context to compare',
          ok: false,
        },
      ],
      content:
        'I need at least two products to compare. Tell me what you’re shopping for and your budget (for example, “laptops for coding under ₹50,000”), then ask me to compare the top options.',
      quickReplies: ['Find a laptop under ₹50,000', 'Talk to a human'],
    };
  }

  const found = await runReadTool<{ products: ProductResult[] }>(
    'get_products_by_ids',
    { ids: ids.slice(0, 4) },
    { userId: user.id, role: user.role },
  );
  const products = found.products;
  if (products.length < 2) {
    return {
      agent: 'products',
      trace: [
        { agent: 'products', action: 'compare_products', summary: 'Product data unavailable', ok: false },
      ],
      content: 'I couldn’t load those products for comparison. Please search again.',
      quickReplies: ['Show more options', 'Talk to a human'],
    };
  }

  const cheapest = [...products].sort((a, b) => a.price - b.price)[0];
  const rated = [...products].sort((a, b) => b.rating - a.rating)[0];
  const inStock = products.every((product) => product.stock > 0);

  return {
    agent: 'products',
    trace: [
      {
        agent: 'products',
        action: 'compare_products',
        summary: `Compared ${products.length} shortlisted products on price, rating and stock`,
        ok: true,
      },
    ],
    content: `Side-by-side comparison:\n\n${productLines(products)}\n\nLowest price: ${cheapest.name} at ${money(
      cheapest.price,
    )}. Highest rated: ${rated.name} at ${rated.rating.toFixed(1)}★. ${
      inStock ? 'All compared options are in stock.' : 'At least one option is out of stock.'
    }`,
    quickReplies: [
      `Is ${truncate(cheapest.name, 20)} in stock?`,
      'Show more options',
      'Talk to a human',
    ],
    cards: products.map(productCard),
    context: { lastProductIds: products.map((product) => product.id) },
  };
}

async function purchaseDraft(
  user: AuthUser,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  if (context.lastProductIds?.length && /(stock|available|price|cost|cheaper|first|second|that|this)/i.test(understanding.searchText ?? '')) {
    const found = await runReadTool<{ products: ProductResult[] }>(
      'get_products_by_ids',
      { ids: context.lastProductIds.slice(0, 4) },
      { userId: user.id, role: user.role },
    );
    if (found.products.length) {
      const lines = found.products
        .map(
          (product) =>
            `• ${product.name} — ${money(product.price)} · ${
              product.stock > 0 ? `${product.stock} in stock` : 'out of stock'
            }`,
        )
        .join('\n');
      return {
        agent: 'purchase',
        trace: [
          {
            agent: 'purchase',
            action: 'check_stock_and_price',
            summary: `Checked live stock and price for ${found.products.length} shortlisted product(s)`,
            ok: true,
          },
        ],
        content: `Live catalogue check:\n\n${lines}\n\nCheckout is recalculated on the server; the mock online payment is clearly labelled and no real money moves.`,
        quickReplies: ['Compare the top 2', 'Talk to a human'],
        cards: found.products.map(productCard),
      };
    }
  }

  const cart = await runReadTool<{
    itemCount: number;
    totals: { subtotal: number; discount: number; deliveryFee: number; total: number };
    items: { name: string; quantity: number; stock: number; unitPrice: number; slug: string }[];
  }>('get_cart_summary', {}, { userId: user.id, role: user.role });

  if (!cart.items.length) {
    return {
      agent: 'purchase',
      trace: [
        {
          agent: 'purchase',
          action: 'read_cart',
          summary: 'Cart is empty',
          ok: true,
        },
      ],
      content:
        'Your cart is empty right now. Tell me what you need and your budget, and I’ll shortlist products; then you can add them from the product page and check out.',
      quickReplies: ['Find a laptop under ₹50,000', 'What is your delivery policy?', 'Talk to a human'],
      links: [{ label: 'Browse products', href: '/products' }],
    };
  }

  const lines = cart.items
    .map((item) => `• ${item.name} × ${item.quantity} — ${money(item.unitPrice * item.quantity)}`)
    .join('\n');
  const outOfStock = cart.items.filter((item) => item.quantity > item.stock);
  return {
    agent: 'purchase',
    trace: [
      {
        agent: 'purchase',
        action: 'read_cart',
        summary: `Cart has ${cart.itemCount} item(s); totals recalculated server-side`,
        ok: true,
      },
    ],
    content: `Your cart has ${cart.itemCount} item(s):\n\n${lines}\n\nSubtotal ${money(
      cart.totals.subtotal,
    )}, discount ${money(cart.totals.discount)}, delivery ${money(cart.totals.deliveryFee)} — total ${money(
      cart.totals.total,
    )}.${
      outOfStock.length
        ? `\n\nSome quantities exceed current stock (${outOfStock.map((item) => item.name).join(', ')}); checkout will reject them.`
        : ''
    }\n\nCheckout supports Cash on Delivery and a labelled mock online payment.`,
    quickReplies: ['What is your delivery policy?', 'Talk to a human'],
    links: [
      { label: 'Open cart', href: '/cart' },
      { label: 'Checkout', href: '/checkout' },
    ],
  };
}

async function orderTrackingDraft(
  user: AuthUser,
  message: string,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  if (/\b(all|list|show)\b[\s\S]{0,20}\borders\b/i.test(message)) {
    const recent = await runReadTool<{ orders: RecentOrder[] }>('list_my_orders', { limit: 5 }, {
      userId: user.id,
      role: user.role,
    });
    if (!recent.orders.length) {
      return {
        agent: 'orders',
        trace: [{ agent: 'orders', action: 'list_orders', summary: 'No orders on this account', ok: true }],
        content: 'You don’t have any orders on this account yet. Once you place one, I can track it and help with changes.',
        quickReplies: ['Find a laptop under ₹50,000', 'Talk to a human'],
        links: [{ label: 'Browse products', href: '/products' }],
      };
    }
    return {
      agent: 'orders',
      trace: [
        {
          agent: 'orders',
          action: 'list_orders',
          summary: `Listed ${recent.orders.length} most recent order(s)`,
          ok: true,
        },
      ],
      content: `Your recent orders:\n\n${recent.orders
        .map(
          (order) =>
            `• ${order.orderNumber} — ${order.status.replaceAll('_', ' ').toLowerCase()} — ${money(order.total)} — ${order.itemSummary}`,
        )
        .join('\n')}\n\nTell me which one to track, or say “my latest order”.`,
      quickReplies: recent.orders.slice(0, 3).map((order) => `Track ${order.orderNumber}`),
      links: [{ label: 'Open My Orders', href: '/account/orders' }],
    };
  }

  const { order, recent } = await fetchOrder(user, understanding, context);
  if (!order) {
    if (understanding.orderNumber) return notFoundOrderReply(understanding.orderNumber, recent);
    return {
      agent: 'orders',
      trace: [{ agent: 'orders', action: 'lookup_order', summary: 'No orders on this account', ok: false }],
      content:
        'I couldn’t find any orders on your account. Once you place an order, I can report its status, payment state and tracking in one place.',
      quickReplies: ['Find a laptop under ₹50,000', 'Talk to a human'],
      links: [{ label: 'Browse products', href: '/products' }],
    };
  }

  const extras: string[] = [];
  if (order.canCancel) extras.push('It can still be cancelled before it ships.');
  if (order.canRefund) extras.push('It is eligible for a refund request under the 7-day policy.');
  if (order.refundBlockedReason) extras.push(order.refundBlockedReason);

  return {
    agent: 'orders',
    trace: [
      {
        agent: 'orders',
        action: 'retrieve_order',
        summary: `Loaded ${order.orderNumber} with payment, shipment and history`,
        ok: true,
      },
    ],
    content: `${orderDetails(order)}\n\n${extras.join(' ')}`.trim(),
    quickReplies: trackingQuickReplies(order),
    links: [orderLink(order)],
    context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
  };
}

async function cancelDraft(
  user: AuthUser,
  message: string,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  const { order, recent } = await fetchOrder(user, understanding, context);
  if (!order) {
    if (understanding.orderNumber) return notFoundOrderReply(understanding.orderNumber, recent);
    const recentList = await runReadTool<{ orders: RecentOrder[] }>('list_my_orders', { limit: 3 }, {
      userId: user.id,
      role: user.role,
    });
    if (recentList.orders.length) {
      return {
        agent: 'resolution',
        trace: [
          { agent: 'resolution', action: 'select_order', summary: 'No order context yet', ok: false },
        ],
        content: `Which order should I cancel? Your recent orders:\n\n${recentList.orders
          .map((item) => `• ${item.orderNumber} — ${item.status.replaceAll('_', ' ').toLowerCase()} — ${money(item.total)}`)
          .join('\n')}`,
        quickReplies: recentList.orders.slice(0, 3).map((item) => `Cancel ${item.orderNumber}`),
        links: [{ label: 'Open My Orders', href: '/account/orders' }],
      };
    }
    return {
      agent: 'resolution',
      trace: [{ agent: 'resolution', action: 'select_order', summary: 'No orders on this account', ok: false }],
      content: 'I couldn’t find an order to cancel on your account. If you just placed one, say “my latest order” and try again.',
      quickReplies: ['Talk to a human'],
    };
  }

  if (!order.canCancel) {
    const alternatives: string[] = [];
    if (order.canRefund) alternatives.push('request a refund');
    alternatives.push('raise a complaint', 'connect you to staff');
    return {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'check_cancellation_policy',
          summary: `${order.orderNumber} is ${order.status}; cancellation is no longer allowed`,
          ok: false,
        },
      ],
      content: `Order ${order.orderNumber} is ${order.status.replaceAll('_', ' ')} and can no longer be cancelled — cancellation is only possible before shipping (Pending, Confirmed or Processing).\n\nI can still help you ${alternatives.join(', ')}.`,
      quickReplies: [
        ...(order.canRefund ? ['Request a refund'] : []),
        'Raise a complaint',
        'Talk to a human',
      ],
      links: [orderLink(order)],
      context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    };
  }

  const reason = extractReason(message, 'Cancelled by the customer through ResolveAI');
  const summary = `Cancel order ${order.orderNumber} (${money(order.total)}) — reason: ${truncate(reason, 90)}`;

  return {
    agent: 'resolution',
    trace: [
      {
        agent: 'resolution',
        action: 'check_cancellation_policy',
        summary: `${order.orderNumber} is ${order.status}; eligible for cancellation`,
        ok: true,
      },
      {
        agent: 'resolution',
        action: 'draft_cancellation',
        summary: 'Drafted cancellation for confirmation — no changes made yet',
        ok: true,
      },
    ],
    content: `Order ${order.orderNumber} is ${order.status.replaceAll('_', ' ').toLowerCase()} and can still be cancelled. Cancelling restores stock immediately and closes the order.\n\nDraft: cancel order ${order.orderNumber} (${money(
      order.total,
    )}).\nReason: ${reason}\n\nNothing has changed yet. Confirm below or reply “yes” to cancel it, or “no” to keep the order.`,
    quickReplies: ['Yes, confirm', 'No, not now'],
    links: [orderLink(order)],
    context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    action: {
      type: 'CANCEL_ORDER',
      payload: { orderId: order.id, reason },
      summary,
    },
  };
}

async function refundDraft(
  user: AuthUser,
  message: string,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  const { order, recent } = await fetchOrder(user, understanding, context);
  if (!order) {
    if (understanding.orderNumber) return notFoundOrderReply(understanding.orderNumber, recent);
    return {
      agent: 'resolution',
      trace: [{ agent: 'resolution', action: 'select_order', summary: 'No order found for refund', ok: false }],
      content:
        'I need the order you want refunded. Share its order number (SV-ORD-…), say “my latest order”, or open My Orders. I can only see your own orders.',
      quickReplies: ['My latest order', 'Talk to a human'],
      links: [{ label: 'Open My Orders', href: '/account/orders' }],
    };
  }

  if (order.refunds.length) {
    const refund = order.refunds[0];
    return {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'check_refund_policy',
          summary: `${order.orderNumber} already has refund ${refund.refundNumber} (${refund.status})`,
          ok: false,
        },
      ],
      content: `Order ${order.orderNumber} already has refund request ${refund.refundNumber} with status ${refund.status.replaceAll(
        '_',
        ' ',
      )}. Staff review it in the Refunds page; I can’t create a duplicate.`,
      quickReplies: ['Talk to a human', 'Track my order'],
      links: [{ label: 'View refunds', href: '/account/refunds' }, orderLink(order)],
      context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    };
  }

  // The order tool already ran the authoritative policy check.
  if (!order.canRefund) {
    const reason = order.refundBlockedReason ?? 'This order is not eligible for a refund.';
    return {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'check_refund_policy',
          summary: `${order.orderNumber}: refund not available — ${reason}`,
          ok: false,
        },
      ],
      content: `I checked the refund policy for order ${order.orderNumber}.\n\n${reason}\n\n${
        order.canCancel ? 'Cancelling before shipment is still possible.' : 'I can raise a complaint or connect you to staff instead.'
      }`,
      quickReplies: [
        ...(order.canCancel ? ['Cancel this order'] : []),
        'Raise a complaint',
        'Talk to a human',
      ],
      links: [orderLink(order)],
      context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    };
  }

  if (isGenericRefundReason(message)) {
    return {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'check_refund_policy',
          summary: `${order.orderNumber} is inside the 7-day refund window`,
          ok: true,
        },
        {
          agent: 'resolution',
          action: 'request_reason',
          summary: 'Waiting for a refund reason before drafting the request',
          ok: true,
        },
      ],
      content: `Order ${order.orderNumber} is delivered and inside the 7-day refund window, so it is eligible for a request.\n\nWhat is the reason? For example: “one earbud stopped working” or “the item arrived damaged”. I need a short reason before drafting the request.`,
      quickReplies: ['The item arrived damaged', 'The product is defective', 'Talk to a human'],
      links: [orderLink(order)],
      context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    };
  }

  const reason = truncate(message, 500);
  const summary = `Refund ${money(order.total)} for order ${order.orderNumber} — reason: ${truncate(reason, 90)}`;

  return {
    agent: 'resolution',
    trace: [
      {
        agent: 'resolution',
        action: 'check_refund_policy',
        summary: `${order.orderNumber} is delivered and inside the 7-day window`,
        ok: true,
      },
      {
        agent: 'resolution',
        action: 'draft_refund',
        summary: `Drafted ${money(order.total)} refund request for confirmation`,
        ok: true,
      },
    ],
    content: `Order ${order.orderNumber} is delivered and inside the 7-day refund window, so it is eligible. Refund requests also require staff approval.\n\nDraft: refund ${money(
      order.total,
    )} for order ${order.orderNumber}.\nReason: ${reason}\n\nI have not submitted anything yet. Confirm below or reply “yes” to submit the request, or “no” to cancel.`,
    quickReplies: ['Yes, confirm', 'No, not now'],
    links: [orderLink(order)],
    context: { lastOrderId: order.id, lastOrderNumber: order.orderNumber },
    action: {
      type: 'REQUEST_REFUND',
      payload: { orderId: order.id, reason },
      summary,
    },
  };
}

async function complaintDraft(
  user: AuthUser,
  message: string,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  const { order, recent } = await fetchOrder(user, understanding, context);
  if (understanding.orderNumber && !order) {
    return notFoundOrderReply(understanding.orderNumber, recent);
  }

  if (isGenericComplaint(message)) {
    return {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'draft_complaint',
          summary: 'Waiting for complaint details',
          ok: true,
        },
      ],
      content: `I can file that for you. Please tell me what went wrong and, if it is about an order, which order${
        order ? ` (${order.orderNumber})` : ' (for example SV-ORD-…)'
      }. For example: “The left earbud is not charging” or “I received a different colour”.`,
      quickReplies: ['The item arrived damaged', 'I received the wrong item', 'An item is missing'],
      links: [{ label: 'Open My Orders', href: '/account/orders' }],
      context: order ? { lastOrderId: order.id, lastOrderNumber: order.orderNumber } : {},
    };
  }

  const category = understanding.complaintCategory ?? 'OTHER';
  const description = truncate(message, 2000);
  const summary = `${COMPLAINT_CATEGORY_LABELS[category] ?? 'Complaint'}${
    order ? ` for order ${order.orderNumber}` : ''
  } — ${truncate(description, 100)}`;

  const orderLine = order
    ? `Order ${order.orderNumber} (${order.status.replaceAll('_', ' ').toLowerCase()}) — ${order.items
        .map((item) => item.name)
        .join(', ')}.`
    : 'No order is attached; you can still file a general service complaint.';

  return {
    agent: 'resolution',
    trace: [
      {
        agent: 'orders',
        action: 'retrieve_order',
        summary: order ? `Loaded ${order.orderNumber}` : 'No order attached',
        ok: Boolean(order),
      },
      {
        agent: 'resolution',
        action: 'check_complaint_policy',
        summary: 'Complaints are reviewed by staff; refunds/returns follow the 7-day policy',
        ok: true,
      },
      {
        agent: 'resolution',
        action: 'draft_complaint',
        summary: `Drafted ${COMPLAINT_CATEGORY_LABELS[category]} complaint for confirmation`,
        ok: true,
      },
    ],
    content: `${orderLine}\n\nI’ve drafted a ${COMPLAINT_CATEGORY_LABELS[category]?.toLowerCase() ?? 'support'} complaint:\nCategory: ${
      COMPLAINT_CATEGORY_LABELS[category] ?? category
    }\nDescription: ${description}\n\nPolicy check: complaints are reviewed by staff; any refund or return is assessed under the 7-day delivery policy. I have not filed anything yet — confirm below or reply “yes” to file it.`,
    quickReplies: ['Yes, confirm', 'No, not now'],
    links: [order ? orderLink(order) : { label: 'Open complaints', href: '/account/complaints' }],
    context: {
      ...(order ? { lastOrderId: order.id, lastOrderNumber: order.orderNumber } : {}),
      lastComplaintCategory: category,
    },
    action: {
      type: 'CREATE_COMPLAINT',
      payload: {
        ...(order ? { orderId: order.id } : {}),
        category,
        description,
      },
      summary,
    },
  };
}

async function supportDraft(
  user: AuthUser,
  message: string,
  understanding: ReturnType<typeof understand>,
  context: ThreadContext,
): Promise<Draft> {
  if (isGenericSupport(message)) {
    return {
      agent: 'communication',
      trace: [
        {
          agent: 'communication',
          action: 'prepare_escalation',
          summary: 'Waiting for issue details',
          ok: true,
        },
      ],
      content:
        'I can hand this to a human with your context. Tell me what the issue is (and the order number if relevant), and I’ll draft a support ticket for you to confirm. You can also open a ticket directly in Customer Support.',
      quickReplies: ['My order arrived damaged', 'I have a payment issue', 'Talk to a human'],
      links: [{ label: 'Open Customer Support', href: '/account/support' }],
    };
  }

  const { order } = await fetchOrder(user, understanding, context);
  const subject = `${order ? `Order ${order.orderNumber}: ` : ''}${truncate(message, 90)}`;
  const description = truncate(message, 3000);
  const summary = `Support ticket — ${truncate(subject, 110)}`;

  return {
    agent: 'communication',
    trace: [
      {
        agent: 'orders',
        action: 'attach_order_context',
        summary: order ? `Attached ${order.orderNumber}` : 'No order attached',
        ok: Boolean(order),
      },
      {
        agent: 'communication',
        action: 'draft_ticket',
        summary: 'Drafted support ticket for confirmation',
        ok: true,
      },
    ],
    content: `I’ve drafted a support ticket so a human can pick this up${
      order ? ` with order ${order.orderNumber}` : ''
    }:\n\nSubject: ${subject}\nMessage: ${description}\n\nNothing has been submitted yet. Confirm below or reply “yes” to create the ticket, or “no” to cancel.`,
    quickReplies: ['Yes, confirm', 'No, not now'],
    links: [{ label: 'Open Customer Support', href: '/account/support' }],
    context: order ? { lastOrderId: order.id, lastOrderNumber: order.orderNumber } : {},
    action: {
      type: 'CREATE_TICKET',
      payload: { subject, description },
      summary,
    },
  };
}

function policyDraft(message: string): Draft {
  const topic = policyForText(message);
  return {
    agent: 'resolution',
    trace: [
      {
        agent: 'resolution',
        action: 'check_policy',
        summary: `Read the ${topic} policy from the store rules`,
        ok: true,
      },
    ],
    content: POLICIES[topic],
    quickReplies:
      topic === 'refund'
        ? ['Request a refund', 'Track my order', 'Talk to a human']
        : ['Track my order', 'Find a laptop under ₹50,000', 'Talk to a human'],
    policy: [topic],
    links: [{ label: 'Open Customer Support', href: '/account/support' }],
  };
}

function generalDraft(message = ''): Draft {
  const match = matchKnowledge(message);
  if (match) {
    const { entry } = match;
    return {
      agent: 'communication',
      trace: [
        {
          agent: 'communication',
          action: 'answer_general_question',
          summary: `Answered from the knowledge base: ${entry.title} (${Math.round(
            match.confidence * 100,
          )}% match)`,
          ok: true,
        },
      ],
      content: entry.answer,
      quickReplies: entry.quickReplies ?? [
        'Where is my latest order?',
        'What is your refund policy?',
        'Talk to a human',
      ],
      links: entry.link ? [entry.link] : [{ label: 'Open full ResolveAI workspace', href: '/assistant' }],
    };
  }

  return {
    agent: 'communication',
    trace: [
      {
        agent: 'communication',
        action: 'offer_next_steps',
        summary: 'No confident knowledge-base match; offering a complaint or a human agent',
        ok: true,
      },
    ],
    content: KNOWLEDGE_FALLBACK.response,
    quickReplies: KNOWLEDGE_FALLBACK.quickReplies,
    links: [
      { label: 'Open Customer Support', href: '/account/support' },
      { label: 'Open full ResolveAI workspace', href: '/assistant' },
    ],
  };
}

// --- Public entry points ----------------------------------------------------

/**
 * Runs one orchestrated turn: guard → understanding → agent/tool plan →
 * confirmation gate → reply. No sensitive action executes here.
 */
export async function runAssistantTurn(opts: {
  user: AuthUser;
  threadId: string;
  message: string;
  req?: NextRequest;
}): Promise<AssistantTurnResult> {
  const { user, threadId, req } = opts;
  const message = opts.message.trim();
  const thread = await getThreadForUser(user.id, threadId);
  const initialContext = parseContext(thread.context);

  const userMessage = await prisma.assistantMessage.create({
    data: { threadId, role: 'USER', content: message },
  });

  const pending = await prisma.assistantAction.findFirst({
    where: { threadId, userId: user.id, status: 'PENDING_CONFIRMATION', expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  const guard = inspectMessage(message);
  if (!guard.allowed) {
    const draft: Draft = {
      agent: 'understanding',
      trace: [
        {
          agent: 'understanding',
          action: 'security_guard',
          summary: `Blocked by guard rule ${guard.ruleId}`,
          ok: false,
        },
      ],
      content: GUARD_REFUSAL,
      quickReplies: ['Track my order', 'What is your refund policy?', 'Talk to a human'],
    };
    const result = await persistReply({
      user,
      threadId,
      threadTitle: thread.title,
      message,
      intent: 'PROMPT_INJECTION',
      context: initialContext,
      draft,
      req,
    });
    await addEvent(threadId, user.id, 'GUARD_BLOCKED', 'understanding', {
      ruleId: guard.ruleId,
      label: guard.label,
    });
    await writeAudit(
      user,
      'ASSISTANT_GUARD_BLOCKED',
      'AssistantThread',
      threadId,
      { ruleId: guard.ruleId, label: guard.label },
      req,
    );
    return { ...result, userMessage: toMessageView(userMessage) };
  }

  if (pending && (isConfirmation(message) || isDenial(message))) {
    const confirmed = await confirmAssistantAction({
      user,
      actionId: pending.id,
      confirm: isConfirmation(message),
      req,
    });
    return {
      thread: confirmed.thread,
      userMessage: toMessageView(userMessage),
      assistantMessage: confirmed.assistantMessage,
      pendingAction: confirmed.pendingAction,
    };
  }

  // A draft is only valid for the immediate reply. If the customer moves on to
  // another question, retire the old draft instead of letting a later "yes"
  // accidentally execute it.
  let context = initialContext;
  if (pending) {
    await prisma.assistantAction.updateMany({
      where: { id: pending.id, userId: user.id, status: 'PENDING_CONFIRMATION' },
      data: { status: 'REJECTED', error: 'Superseded by a newer message' },
    });
    await addEvent(threadId, user.id, 'ACTION_SUPERSEDED', 'resolution', {
      actionId: pending.id,
      type: pending.type,
    });
    context = { ...context, pendingActionId: undefined };
  }

  const understanding = understand(message, context);
  const trace: TraceStep[] = [
    {
      agent: 'understanding',
      action: 'parse_request',
      summary: `Intent ${understanding.intent}${understanding.budget ? ` · budget ${money(understanding.budget)}` : ''}${
        understanding.orderNumber ? ` · order ${understanding.orderNumber}` : ''
      }`,
      ok: true,
    },
  ];

  let draft: Draft;
  switch (understanding.intent) {
    case 'PRODUCT_DISCOVERY':
      draft = await productDiscoveryDraft(user, understanding);
      break;
    case 'PRODUCT_COMPARE':
      draft = await compareDraft(user, understanding, context);
      break;
    case 'PURCHASE_HELP':
      draft = await purchaseDraft(user, understanding, context);
      break;
    case 'ORDER_TRACKING':
      draft = await orderTrackingDraft(user, message, understanding, context);
      break;
    case 'CANCEL_ORDER':
      draft = await cancelDraft(user, message, understanding, context);
      break;
    case 'REFUND':
      draft = await refundDraft(user, message, understanding, context);
      break;
    case 'COMPLAINT':
      draft = await complaintDraft(user, message, understanding, context);
      break;
    case 'SUPPORT':
      draft = await supportDraft(user, message, understanding, context);
      break;
    case 'POLICY':
      draft = policyDraft(message);
      break;
    case 'THANKS':
      draft = {
        agent: 'communication',
        trace: [
          { agent: 'communication', action: 'close_loop', summary: 'Acknowledged customer', ok: true },
        ],
        content: 'Happy to help. If anything else comes up — an order, a refund or a product question — I’m here.',
        quickReplies: ['Track my order', 'Show more options', 'Talk to a human'],
      };
      break;
    case 'GREETING':
      draft = generalDraft(message);
      break;
    default:
      draft = generalDraft(message);
      break;
  }

  // Persist pending actions only after a draft is built; this keeps the
  // thread id available and ensures nothing executes without confirmation.
  if (draft.action) {
    const actionDraft = draft.action;
    const action = await prepareAction({
      user,
      threadId,
      type: actionDraft.type,
      payload: actionDraft.payload,
      summary: actionDraft.summary,
      req,
    });
    draft = {
      ...draft,
      action: {
        ...actionDraft,
        id: action.id,
        status: action.status,
        expiresAt: action.expiresAt,
      },
    };
  }

  draft.trace = [...trace, ...draft.trace];

  const result = await persistReply({
    user,
    threadId,
    threadTitle: thread.title,
    message,
    intent: understanding.intent,
    context,
    draft,
    req,
  });
  return { ...result, userMessage: toMessageView(userMessage) };
}

/** Confirms or rejects a pending action, re-checks policy, then verifies. */
export async function confirmAssistantAction(opts: {
  user: AuthUser;
  actionId: string;
  confirm: boolean;
  req?: NextRequest;
}): Promise<AssistantActionResult> {
  const { user, actionId, confirm, req } = opts;
  const action = await prisma.assistantAction.findFirst({
    where: { id: actionId, userId: user.id },
    include: { thread: true },
  });
  if (!action) throw Errors.notFound('This action was not found');
  const threadId = action.threadId;
  const type = action.type as AssistantActionType;

  if (!confirm) {
    await prisma.assistantAction.updateMany({
      where: { id: actionId, userId: user.id, status: 'PENDING_CONFIRMATION' },
      data: { status: 'REJECTED' },
    });
    const draft: Draft = {
      agent: 'resolution',
      trace: [
        {
          agent: 'resolution',
          action: 'confirmation_declined',
          summary: `${ACTION_LABELS[type] ?? type} cancelled by the customer — no changes made`,
          ok: true,
        },
      ],
      content: 'No problem — I haven’t changed anything. Your order, account and support records are untouched.',
      quickReplies: ['Track my order', 'What is your refund policy?', 'Talk to a human'],
    };
    const result = await persistReply({
      user,
      threadId,
      threadTitle: action.thread.title,
      message: 'No, not now',
      intent: 'DENY',
      context: { ...parseContext(action.thread.context), pendingActionId: undefined },
      draft,
      req,
    });
    await addEvent(threadId, user.id, 'ACTION_REJECTED', 'resolution', { actionId, type });
    await writeAudit(user, 'ASSISTANT_ACTION_REJECTED', 'AssistantAction', actionId, { type }, req);
    return {
      thread: result.thread,
      assistantMessage: result.assistantMessage,
      pendingAction: result.pendingAction,
    };
  }

  const claimed = await prisma.assistantAction.updateMany({
    where: {
      id: actionId,
      userId: user.id,
      status: 'PENDING_CONFIRMATION',
      expiresAt: { gt: new Date() },
    },
    data: { status: 'EXECUTING', confirmedAt: new Date() },
  });
  if (claimed.count === 0) {
    const current = await prisma.assistantAction.findUnique({ where: { id: actionId } });
    if (current?.status === 'PENDING_CONFIRMATION' && current.expiresAt <= new Date()) {
      await prisma.assistantAction.update({ where: { id: actionId }, data: { status: 'EXPIRED' } });
      throw Errors.conflict('This confirmation expired. Ask me again and I’ll draft a fresh one.');
    }
    throw Errors.conflict('This action has already been handled. Check the latest message in the conversation.');
  }

  const payload = (action.payload ?? {}) as Record<string, unknown>;
  const failure = await recheckPolicy(user, type, payload);
  if (failure) {
    return failAction({ user, action, type, threadId, reason: failure, req });
  }

  try {
    const result = await runActionTool<Record<string, unknown>>(ACTION_TOOL[type], payload, {
      userId: user.id,
      role: user.role,
    });
    const reference = extractReference(type, result);
    const verification = await verifyOutcome(type, user.id, result);

    const status = verification.ok ? 'VERIFIED' : 'EXECUTED';
    await prisma.assistantAction.update({
      where: { id: actionId },
      data: {
        status,
        result: result as object,
        reference: reference ?? null,
        executedAt: new Date(),
        ...(verification.ok ? { verifiedAt: new Date() } : {}),
      },
    });

    const draft = confirmationDraft(type, result, verification);
    const resultTurn = await persistReply({
      user,
      threadId,
      threadTitle: action.thread.title,
      message: 'Yes, confirm',
      intent: 'CONFIRM',
      context: { ...parseContext(action.thread.context), pendingActionId: undefined },
      draft,
      req,
    });
    await addEvent(
      threadId,
      user.id,
      verification.ok ? 'ACTION_VERIFIED' : 'ACTION_EXECUTED',
      'communication',
      { actionId, type, reference, verified: verification.ok, detail: verification.detail },
    );
    await writeAudit(
      user,
      verification.ok ? 'ASSISTANT_ACTION_VERIFIED' : 'ASSISTANT_ACTION_EXECUTED',
      'AssistantAction',
      actionId,
      { type, reference, verified: verification.ok },
      req,
    );
    return {
      thread: resultTurn.thread,
      assistantMessage: resultTurn.assistantMessage,
      pendingAction: resultTurn.pendingAction,
    };
  } catch (error) {
    const reason =
      error instanceof AppError ? error.message : 'The request could not be completed. Nothing was changed.';
    return failAction({ user, action, type, threadId, reason, req });
  }
}

async function recheckPolicy(
  user: AuthUser,
  type: AssistantActionType,
  payload: Record<string, unknown>,
): Promise<string | null> {
  if (type === 'CANCEL_ORDER') {
    const order = await prisma.order.findFirst({
      where: { id: String(payload.orderId ?? ''), userId: user.id },
    });
    if (!order) return 'That order was not found on your account.';
    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      return `Order ${order.orderNumber} is now ${order.status.replaceAll('_', ' ').toLowerCase()} and can no longer be cancelled.`;
    }
  }
  if (type === 'REQUEST_REFUND') {
    const order = await prisma.order.findFirst({
      where: { id: String(payload.orderId ?? ''), userId: user.id },
      include: { shipments: true, refunds: true },
    });
    if (!order) return 'That order was not found on your account.';
    const verdict = checkRefundPolicy(order);
    if (!verdict.allowed) return verdict.reason ?? 'This order is no longer eligible for a refund.';
  }
  if (type === 'CREATE_COMPLAINT' && payload.orderId) {
    const order = await prisma.order.findFirst({
      where: { id: String(payload.orderId), userId: user.id },
    });
    if (!order) return 'That order was not found on your account.';
  }
  return null;
}

function extractReference(type: AssistantActionType, result: Record<string, unknown>): string | undefined {
  if (type === 'CREATE_COMPLAINT') return result.complaintNumber as string | undefined;
  if (type === 'REQUEST_REFUND') return result.refundNumber as string | undefined;
  if (type === 'CREATE_TICKET') return result.ticketNumber as string | undefined;
  if (type === 'CANCEL_ORDER') return result.orderNumber as string | undefined;
  return undefined;
}

async function verifyOutcome(
  type: AssistantActionType,
  userId: string,
  result: Record<string, unknown>,
): Promise<{ ok: boolean; detail: string }> {
  const id = String(result.id ?? '');
  if (!id) return { ok: false, detail: 'The service did not return a record id.' };

  if (type === 'CREATE_COMPLAINT') {
    const complaint = await prisma.complaint.findFirst({ where: { id, userId } });
    if (!complaint) return { ok: false, detail: 'Complaint could not be read back.' };
    return {
      ok: complaint.status !== 'CLOSED',
      detail: `Complaint ${complaint.complaintNumber} is ${complaint.status}`,
    };
  }
  if (type === 'REQUEST_REFUND') {
    const refund = await prisma.refundRequest.findFirst({ where: { id, userId } });
    if (!refund) return { ok: false, detail: 'Refund could not be read back.' };
    return {
      ok: ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'COMPLETED'].includes(refund.status),
      detail: `Refund ${refund.refundNumber} is ${refund.status}`,
    };
  }
  if (type === 'CREATE_TICKET') {
    const ticket = await prisma.supportTicket.findFirst({ where: { id, userId } });
    if (!ticket) return { ok: false, detail: 'Ticket could not be read back.' };
    return { ok: true, detail: `Ticket ${ticket.ticketNumber} is ${ticket.status}` };
  }
  if (type === 'CANCEL_ORDER') {
    const order = await prisma.order.findFirst({
      where: { id, userId },
      include: { statusHistory: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) return { ok: false, detail: 'Order could not be read back.' };
    const historyOk = order.statusHistory[0]?.toStatus === 'CANCELLED';
    return {
      ok: order.status === 'CANCELLED' && historyOk,
      detail: `Order ${order.orderNumber} is ${order.status}${historyOk ? ' with a cancellation history entry' : ''}`,
    };
  }
  return { ok: false, detail: 'Unknown action type.' };
}

function confirmationDraft(
  type: AssistantActionType,
  result: Record<string, unknown>,
  verification: { ok: boolean; detail: string },
): Draft {
  const reference = extractReference(type, result);
  const verified = verification.ok;
  const prefix = verified
    ? 'Verified —'
    : 'Recorded, but I could not fully verify the outcome —';
  let content: string;
  let links: AssistantLink[];
  let quickReplies: string[];

  if (type === 'CREATE_COMPLAINT') {
    const category = COMPLAINT_CATEGORY_LABELS[String(result.category ?? 'OTHER')] ?? 'Complaint';
    content = `${prefix} complaint ${reference ?? ''} is registered with status ${String(
      result.status ?? 'OPEN',
    ).replaceAll('_', ' ')}.\n\nCategory: ${category}\nNext step: customer support reviews it and replies through your complaints page. A notification has been added to your account.`;
    links = [{ label: 'View complaints', href: '/account/complaints' }];
    quickReplies = ['Track my order', 'Talk to a human'];
  } else if (type === 'REQUEST_REFUND') {
    content = `${prefix} refund request ${reference ?? ''} is recorded with status ${String(
      result.status ?? 'REQUESTED',
    ).replaceAll('_', ' ')} for ${money(Number(result.amount ?? 0))}.\n\nThis is now waiting for staff approval. Refunds are simulated in this demo — no real money moves. You can follow progress in Refunds.`;
    links = [{ label: 'View refunds', href: '/account/refunds' }];
    quickReplies = ['Track my order', 'Talk to a human'];
  } else if (type === 'CREATE_TICKET') {
    content = `${prefix} support ticket ${reference ?? ''} is open. Staff will reply in the ticket thread; your order details are attached where available.`;
    links = [{ label: 'View tickets', href: '/account/support' }];
    quickReplies = ['Track my order', 'What is your refund policy?'];
  } else {
    const payment =
      result.paymentMethod === 'MOCK_ONLINE'
        ? 'The simulated online payment was marked refunded by the cancellation flow.'
        : result.paymentMethod
          ? 'No online charge applies to this payment method.'
          : '';
    content = `${prefix} order ${reference ?? ''} is now ${String(result.status ?? 'CANCELLED').replaceAll(
      '_',
      ' ',
    )}. Stock from the order was restored by the cancellation service. ${payment}\n\nYou can find it under My Orders.`;
    links = [{ label: 'View order', href: `/account/orders/${String(result.id ?? '')}` }];
    quickReplies = ['Find a replacement', 'Talk to a human'];
  }

  return {
    agent: 'communication',
    trace: [
      {
        agent: 'resolution',
        action: `execute_${type.toLowerCase()}`,
        summary: `${ACTION_LABELS[type] ?? type} executed through the existing platform service`,
        ok: true,
      },
      {
        agent: 'communication',
        action: 'verify_outcome',
        summary: verification.detail,
        ok: verified,
      },
    ],
    content,
    quickReplies,
    links,
    verified,
    reference,
  };
}

async function failAction(opts: {
  user: AuthUser;
  action: { id: string; threadId: string; thread: { title: string; context: unknown } };
  type: AssistantActionType;
  threadId: string;
  reason: string;
  req?: NextRequest;
}): Promise<AssistantActionResult> {
  const { user, action, type, threadId, reason, req } = opts;
  await prisma.assistantAction.update({
    where: { id: action.id },
    data: { status: 'FAILED', error: reason, executedAt: new Date() },
  });
  const draft: Draft = {
    agent: 'communication',
    trace: [
      {
        agent: 'resolution',
        action: `execute_${type.toLowerCase()}`,
        summary: `${ACTION_LABELS[type] ?? type} could not be completed`,
        ok: false,
      },
      {
        agent: 'communication',
        action: 'verify_outcome',
        summary: 'No change was confirmed; action marked failed',
        ok: false,
      },
    ],
    content: `I couldn’t complete that: ${reason}\n\nNothing was changed. I can raise a complaint or create a support ticket so staff can review it.`,
    quickReplies: ['Raise a complaint', 'Talk to a human', 'Track my order'],
    links: [{ label: 'Open Customer Support', href: '/account/support' }],
  };
  const result = await persistReply({
    user,
    threadId,
    threadTitle: action.thread.title,
    message: 'Yes, confirm',
    intent: 'CONFIRM',
    context: { ...parseContext(action.thread.context), pendingActionId: undefined },
    draft,
    req,
  });
  await addEvent(threadId, user.id, 'ACTION_FAILED', 'resolution', {
    actionId: action.id,
    type,
    reason,
  });
  await writeAudit(user, 'ASSISTANT_ACTION_FAILED', 'AssistantAction', action.id, { type, reason }, req);
  return {
    thread: result.thread,
    assistantMessage: result.assistantMessage,
    pendingAction: result.pendingAction,
  };
}

/** Helper used by tests/UI: latest thread for a user, creating one if needed. */
export async function ensureAssistantThread(userId: string): Promise<AssistantThreadView> {
  const existing = await prisma.assistantThread.findFirst({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
  });
  if (existing) return toThreadView(existing);
  const created = await prisma.assistantThread.create({ data: { userId } });
  return toThreadView(created);
}

/**
 * Records the customer's own resolution rating. This is the quality signal the
 * staff overview uses; it never changes an order, refund or complaint.
 */
export async function recordAssistantFeedback(opts: {
  user: AuthUser;
  threadId: string;
  score: number;
  comment?: string;
  req?: NextRequest;
}): Promise<AssistantThreadView> {
  const thread = await getThreadForUser(opts.user.id, opts.threadId);
  const resolved = opts.score >= 4;
  const updated = await prisma.assistantThread.update({
    where: { id: thread.id },
    data: {
      csatScore: opts.score,
      csatComment: opts.comment ?? null,
      resolved,
      resolvedAt: resolved ? new Date() : null,
      status: resolved ? 'RESOLVED' : thread.status,
    },
  });
  await addEvent(thread.id, opts.user.id, 'CSAT_RECORDED', 'communication', {
    score: opts.score,
    resolved,
  });
  await writeAudit(
    opts.user,
    'ASSISTANT_CSAT_RECORDED',
    'AssistantThread',
    thread.id,
    { score: opts.score, resolved },
    opts.req,
  );
  return toThreadView(updated);
}

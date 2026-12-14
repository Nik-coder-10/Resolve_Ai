import { z } from 'zod';
import { prisma } from '@/lib/db';
import { CANCELLABLE_STATUSES } from '@/lib/constants';
import { getCart } from '@/services/cart.service';
import { cancelOrder } from '@/services/order.service';
import { createRefund } from '@/services/refund.service';
import { createComplaint } from '@/services/complaint.service';
import { createTicket } from '@/services/support.service';
import { checkRefundPolicy } from './policy';

/**
 * Tool sandbox. Agents can only call the named, schema-validated tools in this
 * registry; every tool is scoped to the authenticated user. Mutating tools are
 * excluded from the read path and can only run through the confirmation-gated
 * action executor.
 */

export interface ToolContext {
  userId: string;
  role: string;
}

const productSelect = {
  id: true,
  name: true,
  slug: true,
  brand: true,
  price: true,
  discountedPrice: true,
  stockQuantity: true,
  rating: true,
  reviewCount: true,
  imageUrl: true,
  category: { select: { name: true } },
} as const;

const searchProductsSchema = z.object({
  tokens: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  categorySlug: z.string().trim().max(80).optional(),
  budget: z.number().positive().max(10_000_000).optional(),
  limit: z.number().int().min(1).max(6).default(4),
});

const orderLookupSchema = z.object({
  orderId: z.string().uuid().optional(),
  orderNumber: z.string().trim().max(40).optional(),
  latest: z.boolean().default(false),
});

const cancelSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(5).max(500),
});

const refundSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(10).max(1000),
});

const complaintSchema = z.object({
  orderId: z.string().uuid().optional(),
  category: z.enum([
    'DAMAGED_PRODUCT',
    'WRONG_PRODUCT_DELIVERED',
    'MISSING_ITEM',
    'LATE_DELIVERY',
    'QUALITY_ISSUE',
    'PAYMENT_ISSUE',
    'OTHER',
  ]),
  description: z.string().trim().min(10).max(2000),
});

const ticketSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(3000),
});

type ToolDef<T> = {
  name: string;
  mutating: boolean;
  schema: z.ZodType<T>;
  run: (ctx: ToolContext, input: T) => Promise<unknown>;
};

const TOOLS: Record<string, ToolDef<unknown>> = {
  search_products: {
    name: 'search_products',
    mutating: false,
    schema: searchProductsSchema,
    run: async (_ctx, raw) => {
      const input = raw as z.infer<typeof searchProductsSchema>;
      const baseWhere = {
        isActive: true,
        stockQuantity: { gt: 0 },
        ...(input.categorySlug ? { category: { slug: input.categorySlug } } : {}),
      };
      const budgetWhere = input.budget
        ? {
            OR: [
              { discountedPrice: { not: null, lte: input.budget } },
              { discountedPrice: null, price: { lte: input.budget } },
            ],
          }
        : {};

      const queryWhere = input.tokens.length
        ? {
            OR: input.tokens.flatMap((token) => [
              { name: { contains: token, mode: 'insensitive' as const } },
              { description: { contains: token, mode: 'insensitive' as const } },
              { brand: { contains: token, mode: 'insensitive' as const } },
            ]),
          }
        : {};

      const select = productSelect;
      const orderBy = [{ rating: 'desc' as const }, { reviewCount: 'desc' as const }];

      let products = await prisma.product.findMany({
        where: { AND: [baseWhere, budgetWhere, queryWhere] },
        select,
        orderBy,
        take: input.limit,
      });
      let matched = products.length > 0;
      let overBudget = false;

      if (!matched && input.tokens.length) {
        // No exact query match; retry with category/budget only.
        products = await prisma.product.findMany({
          where: { AND: [baseWhere, budgetWhere] },
          select,
          orderBy,
          take: input.limit,
        });
      }
      if (!products.length && input.budget) {
        // Nothing in budget; show the cheapest close options and label them.
        overBudget = true;
        products = await prisma.product.findMany({
          where: { AND: [baseWhere, queryWhere] },
          select,
          orderBy: [{ price: 'asc' }],
          take: 3,
        });
      }
      matched = matched || products.length > 0;

      return {
        matched,
        overBudget,
        query: input.tokens.join(' '),
        category: input.categorySlug ?? null,
        budget: input.budget ?? null,
        products: products.map((product) => ({
          id: product.id,
          name: product.name,
          slug: product.slug,
          brand: product.brand,
          price: Number(product.discountedPrice ?? product.price),
          originalPrice: product.discountedPrice == null ? null : Number(product.price),
          rating: Number(product.rating),
          reviewCount: product.reviewCount,
          stock: product.stockQuantity,
          imageUrl: product.imageUrl,
          category: product.category.name,
        })),
      };
    },
  },

  get_products_by_ids: {
    name: 'get_products_by_ids',
    mutating: false,
    schema: z.object({ ids: z.array(z.string().uuid()).min(1).max(6) }),
    run: async (_ctx, raw) => {
      const input = raw as { ids: string[] };
      const products = await prisma.product.findMany({
        where: { id: { in: input.ids }, isActive: true },
        select: productSelect,
      });
      const byId = new Map(products.map((product) => [product.id, product]));
      return {
        products: input.ids
          .map((id) => byId.get(id))
          .filter((product): product is NonNullable<typeof product> => Boolean(product))
          .map((product) => ({
            id: product.id,
            name: product.name,
            slug: product.slug,
            brand: product.brand,
            price: Number(product.discountedPrice ?? product.price),
            originalPrice: product.discountedPrice == null ? null : Number(product.price),
            rating: Number(product.rating),
            reviewCount: product.reviewCount,
            stock: product.stockQuantity,
            imageUrl: product.imageUrl,
            category: product.category.name,
          })),
      };
    },
  },

  get_my_order: {
    name: 'get_my_order',
    mutating: false,
    schema: orderLookupSchema,
    run: async (ctx, raw) => {
      const input = raw as z.infer<typeof orderLookupSchema>;
      const where = input.orderId
        ? { id: input.orderId, userId: ctx.userId }
        : input.orderNumber
          ? { orderNumber: input.orderNumber.toUpperCase(), userId: ctx.userId }
          : { userId: ctx.userId };
      const order = await prisma.order.findFirst({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          payment: true,
          shipments: { orderBy: { createdAt: 'desc' } },
          statusHistory: { orderBy: { createdAt: 'desc' }, take: 4 },
          refunds: true,
          complaints: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!order) return null;
      const refundPolicy = checkRefundPolicy(order);
      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        total: Number(order.total),
        subtotal: Number(order.subtotal),
        deliveryFee: Number(order.deliveryFee),
        paymentMethod: order.paymentMethod,
        paymentStatus: order.payment?.status ?? null,
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        items: order.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        })),
        shipment: order.shipments[0]
          ? {
              status: order.shipments[0].status,
              carrier: order.shipments[0].carrier,
              trackingNumber: order.shipments[0].trackingNumber,
              estimatedDelivery: order.shipments[0].estimatedDelivery?.toISOString() ?? null,
              simulated: true,
            }
          : null,
        latestEvent: order.statusHistory[0]
          ? {
              toStatus: order.statusHistory[0].toStatus,
              note: order.statusHistory[0].note,
              at: order.statusHistory[0].createdAt.toISOString(),
            }
          : null,
        refunds: order.refunds.map((refund) => ({
          id: refund.id,
          refundNumber: refund.refundNumber,
          status: refund.status,
          amount: Number(refund.amount),
        })),
        complaints: order.complaints.map((complaint) => ({
          id: complaint.id,
          complaintNumber: complaint.complaintNumber,
          status: complaint.status,
          category: complaint.category,
        })),
        canCancel: CANCELLABLE_STATUSES.includes(order.status),
        canRefund: refundPolicy.allowed,
        refundBlockedReason: refundPolicy.reason ?? null,
      };
    },
  },

  list_my_orders: {
    name: 'list_my_orders',
    mutating: false,
    schema: z.object({ limit: z.number().int().min(1).max(10).default(5) }),
    run: async (ctx, raw) => {
      const input = raw as { limit: number };
      const orders = await prisma.order.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        take: input.limit,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          createdAt: true,
          items: { select: { name: true, quantity: true } },
        },
      });
      return {
        orders: orders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          total: Number(order.total),
          createdAt: order.createdAt.toISOString(),
          itemSummary: order.items.map((item) => `${item.name} × ${item.quantity}`).join(', '),
        })),
      };
    },
  },

  get_cart_summary: {
    name: 'get_cart_summary',
    mutating: false,
    schema: z.object({}),
    run: async (ctx) => {
      const { items, totals, itemCount } = await getCart(ctx.userId);
      return {
        itemCount,
        totals,
        items: items.map((item) => ({
          productId: item.productId,
          name: item.product.name,
          slug: item.product.slug,
          quantity: item.quantity,
          stock: item.product.stockQuantity,
          unitPrice: Number(item.product.discountedPrice ?? item.product.price),
        })),
      };
    },
  },

  list_my_refunds: {
    name: 'list_my_refunds',
    mutating: false,
    schema: z.object({ limit: z.number().int().min(1).max(10).default(5) }),
    run: async (ctx, raw) => {
      const input = raw as { limit: number };
      const refunds = await prisma.refundRequest.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        take: input.limit,
        include: { order: { select: { orderNumber: true } } },
      });
      return {
        refunds: refunds.map((refund) => ({
          id: refund.id,
          refundNumber: refund.refundNumber,
          orderNumber: refund.order.orderNumber,
          status: refund.status,
          amount: Number(refund.amount),
          createdAt: refund.createdAt.toISOString(),
        })),
      };
    },
  },

  list_my_complaints: {
    name: 'list_my_complaints',
    mutating: false,
    schema: z.object({ limit: z.number().int().min(1).max(10).default(5) }),
    run: async (ctx, raw) => {
      const input = raw as { limit: number };
      const complaints = await prisma.complaint.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        take: input.limit,
      });
      return {
        complaints: complaints.map((complaint) => ({
          id: complaint.id,
          complaintNumber: complaint.complaintNumber,
          category: complaint.category,
          status: complaint.status,
          createdAt: complaint.createdAt.toISOString(),
        })),
      };
    },
  },

  list_my_tickets: {
    name: 'list_my_tickets',
    mutating: false,
    schema: z.object({ limit: z.number().int().min(1).max(10).default(5) }),
    run: async (ctx, raw) => {
      const input = raw as { limit: number };
      const tickets = await prisma.supportTicket.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        take: input.limit,
      });
      return {
        tickets: tickets.map((ticket) => ({
          id: ticket.id,
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          status: ticket.status,
          createdAt: ticket.createdAt.toISOString(),
        })),
      };
    },
  },

  // --- Mutating tools (confirmation-only path) -----------------------------
  cancel_order: {
    name: 'cancel_order',
    mutating: true,
    schema: cancelSchema,
    run: async (ctx, raw) => {
      const input = raw as z.infer<typeof cancelSchema>;
      return cancelOrder(input.orderId, input.reason, { id: ctx.userId, role: ctx.role });
    },
  },

  request_refund: {
    name: 'request_refund',
    mutating: true,
    schema: refundSchema,
    run: async (ctx, raw) => {
      const input = raw as z.infer<typeof refundSchema>;
      return createRefund(ctx.userId, input.orderId, input.reason);
    },
  },

  create_complaint: {
    name: 'create_complaint',
    mutating: true,
    schema: complaintSchema,
    run: async (ctx, raw) => {
      const input = raw as z.infer<typeof complaintSchema>;
      return createComplaint(ctx.userId, input.orderId, input.category, input.description);
    },
  },

  create_support_ticket: {
    name: 'create_support_ticket',
    mutating: true,
    schema: ticketSchema,
    run: async (ctx, raw) => {
      const input = raw as z.infer<typeof ticketSchema>;
      return createTicket(ctx.userId, input.subject, input.description);
    },
  },
};

export const READ_TOOL_NAMES = Object.values(TOOLS)
  .filter((tool) => !tool.mutating)
  .map((tool) => tool.name);

export const MUTATING_TOOL_NAMES = Object.values(TOOLS)
  .filter((tool) => tool.mutating)
  .map((tool) => tool.name);

function getTool(name: string, mutating: boolean): ToolDef<unknown> {
  if (!/^[a-z_]{3,40}$/.test(name)) throw new Error('Tool not permitted');
  const tool = TOOLS[name];
  if (!tool) throw new Error('Tool not permitted');
  if (tool.mutating !== mutating) throw new Error('Tool not permitted in this path');
  return tool;
}

export async function runReadTool<T = unknown>(
  name: string,
  rawInput: unknown,
  ctx: ToolContext,
): Promise<T> {
  const tool = getTool(name, false);
  const parsed = tool.schema.safeParse(rawInput);
  if (!parsed.success) throw new Error(`Invalid input for tool ${name}`);
  const result = await tool.run(ctx, parsed.data);
  return JSON.parse(JSON.stringify(result)) as T;
}

export async function runActionTool<T = unknown>(
  name: string,
  rawInput: unknown,
  ctx: ToolContext,
): Promise<T> {
  const tool = getTool(name, true);
  const parsed = tool.schema.safeParse(rawInput);
  if (!parsed.success) throw new Error(`Invalid input for tool ${name}`);
  const result = await tool.run(ctx, parsed.data);
  return JSON.parse(JSON.stringify(result)) as T;
}

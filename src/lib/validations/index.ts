import { z } from 'zod';
import {
  ComplaintCategory,
  ComplaintStatus,
  OrderStatus,
  PaymentMethod,
  RefundStatus,
  TicketStatus,
} from '@prisma/client';

const email = z.string().trim().toLowerCase().email('Enter a valid email address');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');
const phone = z.string().trim().regex(/^[0-9+\-\s]{7,15}$/, 'Enter a valid phone number');
const decimal = z.number().nonnegative().finite();

// --- Auth ------------------------------------------------------------------
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password,
  phone: phone.optional(),
});
export const loginSchema = z.object({ email, password: z.string().min(1) });
export const passwordResetRequestSchema = z.object({ email });
export const passwordResetSchema = z.object({
  token: z.string().min(10),
  password,
});
export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: phone.optional(),
});

// --- Addresses -------------------------------------------------------------
export const addressSchema = z.object({
  label: z.string().trim().max(30).optional(),
  fullName: z.string().trim().min(2).max(80),
  phone,
  line1: z.string().trim().min(3).max(160),
  line2: z.string().trim().max(160).optional(),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().regex(/^[0-9]{4,10}$/, 'Enter a valid PIN code'),
  country: z.string().trim().max(60).default('India'),
  isDefault: z.boolean().default(false),
});

// --- Catalogue -------------------------------------------------------------
export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().min(3).max(40),
  description: z.string().trim().min(10).max(4000),
  categoryId: z.string().uuid(),
  brand: z.string().trim().min(1).max(80),
  price: decimal,
  discountedPrice: decimal.optional().nullable(),
  stockQuantity: z.number().int().nonnegative(),
  imageUrl: z.string().url(),
  isActive: z.boolean().default(true),
  images: z.array(z.string().url()).max(8).optional(),
});
export const productUpdateSchema = productCreateSchema.partial().omit({ images: true });
export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().url().optional(),
  isActive: z.boolean().default(true),
});

// --- Cart & checkout -------------------------------------------------------
export const cartAddSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20).default(1),
});
export const cartUpdateSchema = z.object({ quantity: z.number().int().min(1).max(20) });
export const checkoutSchema = z.object({
  addressId: z.string().uuid(),
  paymentMethod: z.nativeEnum(PaymentMethod),
});

// --- Orders ----------------------------------------------------------------
export const orderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  note: z.string().trim().max(500).optional(),
});
export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});
export const noteSchema = z.object({ body: z.string().trim().min(1).max(2000) });

// --- Refunds ---------------------------------------------------------------
export const refundCreateSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(10).max(1000),
  evidenceUrl: z.string().url().optional(),
});
export const refundStatusSchema = z.object({
  status: z.nativeEnum(RefundStatus),
  note: z.string().trim().max(500).optional(),
  paymentReference: z.string().trim().max(120).optional(),
});

// --- Complaints ------------------------------------------------------------
export const complaintCreateSchema = z.object({
  orderId: z.string().uuid().optional(),
  category: z.nativeEnum(ComplaintCategory),
  description: z.string().trim().min(10).max(2000),
});
export const complaintStatusSchema = z.object({
  status: z.nativeEnum(ComplaintStatus),
  note: z.string().trim().max(500).optional(),
});
export const complaintAssignSchema = z.object({ assignedToId: z.string().uuid().nullable() });

// --- Support tickets -------------------------------------------------------
export const ticketCreateSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(3000),
});
export const ticketMessageSchema = z.object({ body: z.string().trim().min(1).max(3000) });
export const ticketUpdateSchema = z.object({
  status: z.nativeEnum(TicketStatus).optional(),
  assignedToId: z.string().uuid().nullable().optional(),
});

// --- Team communication ----------------------------------------------------
export const teamMessageSchema = z.object({
  body: z.string().trim().min(1).max(3000),
  title: z.string().trim().max(160).optional(),
});
export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(5000),
});

// --- Reviews, chatbot, queries ---------------------------------------------
export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(5).max(2000),
});
export const chatbotMessageSchema = z.object({
  message: z.string().trim().min(1).max(500),
  sessionId: z.string().max(80).optional(),
});

// --- ResolveAI assistant ---------------------------------------------------
export const assistantMessageSchema = z.object({
  message: z.string().trim().min(1, 'Type a message').max(1000),
});
export const assistantThreadCreateSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
});
export const assistantConfirmSchema = z.object({
  confirm: z.boolean(),
});
export const assistantFeedbackSchema = z.object({
  score: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sort: z.string().max(40).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export const productQuerySchema = listQuerySchema.extend({
  category: z.string().max(80).optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  brand: z.string().max(80).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
});
export const orderQuerySchema = listQuerySchema.extend({
  status: z.nativeEnum(OrderStatus).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;

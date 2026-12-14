/**
 * Client-safe ResolveAI contracts. Nothing here imports Prisma or Node APIs,
 * so the same shapes can be rendered in the browser and produced by the
 * server-side orchestrator.
 */

export type AgentKey =
  | 'understanding'
  | 'products'
  | 'purchase'
  | 'orders'
  | 'resolution'
  | 'communication';

export const AGENT_LABELS: Record<AgentKey, string> = {
  understanding: 'Customer Understanding',
  products: 'Product Intelligence',
  purchase: 'Purchase Assistance',
  orders: 'Order Intelligence',
  resolution: 'Post-Purchase & Resolution',
  communication: 'Communication',
};

export interface TraceStep {
  agent: AgentKey;
  action: string;
  summary: string;
  ok: boolean;
}

export type AssistantIntent =
  | 'GREETING'
  | 'PRODUCT_DISCOVERY'
  | 'PRODUCT_COMPARE'
  | 'PURCHASE_HELP'
  | 'ORDER_TRACKING'
  | 'CANCEL_ORDER'
  | 'REFUND'
  | 'COMPLAINT'
  | 'SUPPORT'
  | 'POLICY'
  | 'CONFIRM'
  | 'DENY'
  | 'THANKS'
  | 'GENERAL'
  | 'PROMPT_INJECTION';

export interface ThreadContext {
  lastOrderId?: string;
  lastOrderNumber?: string;
  lastProductIds?: string[];
  budget?: number;
  categorySlug?: string;
  categoryName?: string;
  lastIntent?: AssistantIntent;
  lastComplaintCategory?: string;
  pendingActionId?: string;
}

export interface ProductCard {
  type: 'product';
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
  category: string | null;
}

export type AssistantActionType =
  | 'CREATE_COMPLAINT'
  | 'REQUEST_REFUND'
  | 'CANCEL_ORDER'
  | 'CREATE_TICKET';

export const ACTION_LABELS: Record<AssistantActionType, string> = {
  CREATE_COMPLAINT: 'File complaint',
  REQUEST_REFUND: 'Request refund',
  CANCEL_ORDER: 'Cancel order',
  CREATE_TICKET: 'Create support ticket',
};

export interface PendingActionView {
  id: string;
  type: AssistantActionType;
  summary: string;
  expiresAt: string;
  status: string;
}

export interface AssistantLink {
  label: string;
  href: string;
}

export interface AssistantMetadata {
  quickReplies?: string[];
  cards?: ProductCard[];
  links?: AssistantLink[];
  trace?: TraceStep[];
  actionId?: string;
  actionType?: AssistantActionType;
  actionStatus?: string;
  requiresConfirmation?: boolean;
  policy?: string[];
  verified?: boolean;
  reference?: string;
  simulated?: boolean;
}

export interface AssistantThreadView {
  id: string;
  title: string;
  lastIntent: string | null;
  status: string;
  resolved: boolean;
  csatScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantMessageView {
  id: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  content: string;
  agent: AgentKey | null;
  intent: string | null;
  verified: boolean;
  metadata: AssistantMetadata | null;
  createdAt: string;
}

export interface AssistantThreadDetail {
  thread: AssistantThreadView;
  messages: AssistantMessageView[];
  pendingAction: PendingActionView | null;
}

export interface AssistantTurnResult {
  thread: AssistantThreadView;
  userMessage: AssistantMessageView;
  assistantMessage: AssistantMessageView;
  pendingAction: PendingActionView | null;
}

export interface AssistantActionResult {
  thread: AssistantThreadView;
  assistantMessage: AssistantMessageView;
  pendingAction: PendingActionView | null;
}

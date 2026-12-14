import { prisma } from '@/lib/db';
import { Errors } from '@/lib/api/errors';
import type {
  AssistantActionType,
  AssistantMessageView,
  AssistantMetadata,
  AssistantThreadDetail,
  AssistantThreadView,
  PendingActionView,
  ThreadContext,
} from './types';

export function parseContext(value: unknown): ThreadContext {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as ThreadContext;
}

export function toThreadView(thread: {
  id: string;
  title: string;
  lastIntent: string | null;
  status: string;
  resolved: boolean;
  csatScore: number | null;
  createdAt: Date;
  updatedAt: Date;
}): AssistantThreadView {
  return {
    id: thread.id,
    title: thread.title,
    lastIntent: thread.lastIntent,
    status: thread.status,
    resolved: thread.resolved,
    csatScore: thread.csatScore,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
  };
}

export function toMessageView(message: {
  id: string;
  role: string;
  content: string;
  agent: string | null;
  intent: string | null;
  verified: boolean;
  metadata: unknown;
  createdAt: Date;
}): AssistantMessageView {
  return {
    id: message.id,
    role: message.role === 'USER' ? 'USER' : message.role === 'SYSTEM' ? 'SYSTEM' : 'ASSISTANT',
    content: message.content,
    agent: (message.agent as AssistantMessageView['agent']) ?? null,
    intent: message.intent,
    verified: message.verified,
    metadata: (message.metadata as AssistantMetadata | null) ?? null,
    createdAt: message.createdAt.toISOString(),
  };
}

export function toPendingActionView(action: {
  id: string;
  type: string;
  status: string;
  payload: unknown;
  expiresAt: Date;
}): PendingActionView {
  const payload = (action.payload ?? {}) as { summary?: string };
  return {
    id: action.id,
    type: action.type as AssistantActionType,
    summary: payload.summary ?? action.type.replaceAll('_', ' ').toLowerCase(),
    expiresAt: action.expiresAt.toISOString(),
    status: action.status,
  };
}

export async function createAssistantThread(userId: string, title?: string) {
  const thread = await prisma.assistantThread.create({
    data: { userId, title: title?.trim() || 'New conversation' },
  });
  return toThreadView(thread);
}

export async function listAssistantThreads(userId: string) {
  const threads = await prisma.assistantThread.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  return threads.map(toThreadView);
}

/** Loads a thread with ownership enforcement and lazily expires stale actions. */
export async function getThreadForUser(userId: string, threadId: string) {
  const thread = await prisma.assistantThread.findFirst({ where: { id: threadId, userId } });
  if (!thread) throw Errors.notFound('Conversation not found');
  return thread;
}

export async function getAssistantThreadDetail(
  userId: string,
  threadId: string,
): Promise<AssistantThreadDetail> {
  const thread = await getThreadForUser(userId, threadId);

  await prisma.assistantAction.updateMany({
    where: {
      threadId,
      userId,
      status: 'PENDING_CONFIRMATION',
      expiresAt: { lte: new Date() },
    },
    data: { status: 'EXPIRED' },
  });

  const [recentMessages, pending] = await Promise.all([
    prisma.assistantMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    prisma.assistantAction.findFirst({
      where: { threadId, userId, status: 'PENDING_CONFIRMATION', expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    thread: toThreadView(thread),
    messages: recentMessages.reverse().map(toMessageView),
    pendingAction: pending ? toPendingActionView(pending) : null,
  };
}

export async function deleteAssistantThread(userId: string, threadId: string) {
  const thread = await prisma.assistantThread.findFirst({ where: { id: threadId, userId } });
  if (!thread) throw Errors.notFound('Conversation not found');
  await prisma.assistantThread.delete({ where: { id: threadId } });
  return { deleted: true };
}

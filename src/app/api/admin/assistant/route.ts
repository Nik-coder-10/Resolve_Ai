import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { apiHandler } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireStaff } from '@/lib/auth/session';

/** Staff observability for ResolveAI: counts, recent actions, guard blocks. */
export const GET = apiHandler(async (req: NextRequest) => {
  await requireStaff(req);

  const [
    threads,
    messages,
    actionsCreated,
    verifiedActions,
    pendingActions,
    failedActions,
    guardBlocks,
    recentActions,
    guardEvents,
  ] = await Promise.all([
    prisma.assistantThread.count(),
    prisma.assistantMessage.count(),
    prisma.assistantAction.count(),
    prisma.assistantAction.count({ where: { status: 'VERIFIED' } }),
    prisma.assistantAction.count({ where: { status: 'PENDING_CONFIRMATION' } }),
    prisma.assistantAction.count({ where: { status: 'FAILED' } }),
    prisma.assistantEvent.count({ where: { type: 'GUARD_BLOCKED' } }),
    prisma.assistantAction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.assistantEvent.findMany({
      where: { type: 'GUARD_BLOCKED' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);

  return success({
    stats: {
      threads,
      messages,
      actionsCreated,
      verifiedActions,
      pendingActions,
      failedActions,
      guardBlocks,
    },
    recentActions: recentActions.map((action) => {
      const payload = (action.payload ?? {}) as { summary?: string };
      return {
        id: action.id,
        type: action.type,
        status: action.status,
        reference: action.reference,
        summary: payload.summary ?? null,
        user: action.user,
        verifiedAt: action.verifiedAt?.toISOString() ?? null,
        createdAt: action.createdAt.toISOString(),
      };
    }),
    guardEvents: guardEvents.map((event) => {
      const detail = (event.detail ?? {}) as { ruleId?: string; label?: string };
      return {
        id: event.id,
        ruleId: detail.ruleId ?? null,
        label: detail.label ?? null,
        user: event.user,
        createdAt: event.createdAt.toISOString(),
      };
    }),
  });
});

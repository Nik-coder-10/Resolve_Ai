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
    actionGroups,
    guardBlocks,
    recentActions,
    guardEvents,
    ratings,
    resolvedThreads,
  ] = await Promise.all([
    prisma.assistantThread.count(),
    prisma.assistantMessage.count(),
    // One grouped aggregate instead of five separate COUNT queries.
    prisma.assistantAction.groupBy({ by: ['status'], _count: { _all: true } }),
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
    prisma.assistantThread.aggregate({
      where: { csatScore: { not: null } },
      _avg: { csatScore: true },
      _count: { _all: true },
    }),
    prisma.assistantThread.count({ where: { resolved: true } }),
  ]);

  const statusCounts = new Map(actionGroups.map((group) => [group.status, group._count._all]));
  const actionsCreated = actionGroups.reduce((total, group) => total + group._count._all, 0);
  const verifiedActions = statusCounts.get('VERIFIED') ?? 0;
  const pendingActions = statusCounts.get('PENDING_CONFIRMATION') ?? 0;
  const failedActions = statusCounts.get('FAILED') ?? 0;

  return success({
    stats: {
      threads,
      messages,
      actionsCreated,
      verifiedActions,
      pendingActions,
      failedActions,
      guardBlocks,
      resolvedThreads,
      ratedThreads: ratings._count._all,
      averageCsat: ratings._avg.csatScore === null ? null : Number(ratings._avg.csatScore.toFixed(2)),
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

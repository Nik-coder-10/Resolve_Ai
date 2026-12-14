import { NextRequest } from 'next/server';
import { apiHandler, getParams } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { deleteAssistantThread, getAssistantThreadDetail } from '@/lib/assistant/service';

/** Load one thread with its messages and any confirmation awaiting the user. */
export const GET = apiHandler(async (req: NextRequest, ctx) => {
  const user = await requireAuth(req);
  const { id } = await getParams(ctx);
  const detail = await getAssistantThreadDetail(user.id, id);
  return success(detail, 'Conversation retrieved');
});

/** Delete a thread (cascades messages, actions and telemetry for that thread). */
export const DELETE = apiHandler(async (req: NextRequest, ctx) => {
  const user = await requireAuth(req);
  const { id } = await getParams(ctx);
  const result = await deleteAssistantThread(user.id, id);
  return success(result, 'Conversation deleted');
});

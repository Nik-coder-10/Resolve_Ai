import { NextRequest } from 'next/server';
import { apiHandler, getParams, parseBody } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { rateLimit } from '@/lib/api/rate-limit';
import { assistantMessageSchema } from '@/lib/validations';
import { runAssistantTurn } from '@/lib/assistant/orchestrator';

/**
 * Send a message through the orchestrator. Read tools may run immediately;
 * mutating actions are only drafted and returned as a pending confirmation.
 */
export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const user = await requireAuth(req);
  rateLimit({ key: 'assistant', limit: 20, windowMs: 60_000, req, identifier: user.id });
  const { id } = await getParams(ctx);
  const { message } = await parseBody(req, assistantMessageSchema);
  const result = await runAssistantTurn({ user, threadId: id, message, req });
  return success(result, 'Assistant reply');
});

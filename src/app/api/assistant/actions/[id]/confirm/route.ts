import { NextRequest } from 'next/server';
import { apiHandler, getParams, parseBody } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { rateLimit } from '@/lib/api/rate-limit';
import { assistantConfirmSchema } from '@/lib/validations';
import { confirmAssistantAction } from '@/lib/assistant/orchestrator';

/**
 * Confirm or reject a drafted action. Confirmation re-checks policy and
 * executes through the existing service; the outcome is read back before the
 * assistant reports it.
 */
export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const user = await requireAuth(req);
  rateLimit({ key: 'assistant-confirm', limit: 20, windowMs: 60_000, req, identifier: user.id });
  const { id } = await getParams(ctx);
  const { confirm } = await parseBody(req, assistantConfirmSchema);
  const result = await confirmAssistantAction({ user, actionId: id, confirm, req });
  return success(result, confirm ? 'Confirmation processed' : 'Action cancelled');
});

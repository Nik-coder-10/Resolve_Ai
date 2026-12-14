import { NextRequest } from 'next/server';
import { apiHandler, getParams, parseBody } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { rateLimit } from '@/lib/api/rate-limit';
import { assistantFeedbackSchema } from '@/lib/validations';
import { recordAssistantFeedback } from '@/lib/assistant/orchestrator';

/** Customer resolution rating for one of their own conversations. */
export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const user = await requireAuth(req);
  rateLimit({ key: 'assistant-feedback', limit: 10, windowMs: 60_000, req, identifier: user.id });
  const { id } = await getParams(ctx);
  const { score, comment } = await parseBody(req, assistantFeedbackSchema);
  const thread = await recordAssistantFeedback({ user, threadId: id, score, comment, req });
  return success(thread, 'Thanks for the feedback');
});

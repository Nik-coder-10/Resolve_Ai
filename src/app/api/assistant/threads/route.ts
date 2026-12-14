import { NextRequest } from 'next/server';
import { apiHandler, parseBody } from '@/lib/api/handler';
import { success } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { assistantThreadCreateSchema } from '@/lib/validations';
import { createAssistantThread, listAssistantThreads } from '@/lib/assistant/service';

/** List the signed-in customer's ResolveAI conversation threads. */
export const GET = apiHandler(async (req: NextRequest) => {
  const user = await requireAuth(req);
  const threads = await listAssistantThreads(user.id);
  return success(threads, 'Conversations retrieved');
});

/** Start a new conversation thread. */
export const POST = apiHandler(async (req: NextRequest) => {
  const user = await requireAuth(req);
  const { title } = await parseBody(req, assistantThreadCreateSchema);
  const thread = await createAssistantThread(user.id, title);
  return success(thread, 'Conversation created', 201);
});

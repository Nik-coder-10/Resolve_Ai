-- Additive performance indexes for ResolveAI and support hot paths.
-- No tables, columns or rows are changed; this migration only adds indexes.

CREATE INDEX IF NOT EXISTS "assistant_messages_threadId_createdAt_idx"
  ON "assistant_messages"("threadId", "createdAt");

CREATE INDEX IF NOT EXISTS "assistant_actions_userId_status_expiresAt_idx"
  ON "assistant_actions"("userId", "status", "expiresAt");

CREATE INDEX IF NOT EXISTS "assistant_events_threadId_createdAt_idx"
  ON "assistant_events"("threadId", "createdAt");

CREATE INDEX IF NOT EXISTS "notifications_userId_isRead_createdAt_idx"
  ON "notifications"("userId", "isRead", "createdAt");

CREATE INDEX IF NOT EXISTS "orders_userId_createdAt_idx"
  ON "orders"("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "orders_status_createdAt_idx"
  ON "orders"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "audit_logs_entity_entityId_idx"
  ON "audit_logs"("entity", "entityId");

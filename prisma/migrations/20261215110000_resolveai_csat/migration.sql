-- Additive feedback columns for ResolveAI threads. Nothing is dropped or reset.

ALTER TABLE "assistant_threads" ADD COLUMN IF NOT EXISTS "resolved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "assistant_threads" ADD COLUMN IF NOT EXISTS "resolvedAt" TIMESTAMP(3);
ALTER TABLE "assistant_threads" ADD COLUMN IF NOT EXISTS "csatScore" INTEGER;
ALTER TABLE "assistant_threads" ADD COLUMN IF NOT EXISTS "csatComment" TEXT;

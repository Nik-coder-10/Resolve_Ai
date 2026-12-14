-- ResolveAI: multi-session assistant threads, messages, confirmation-gated
-- actions and agent telemetry. Additive only; no existing tables are touched.

-- CreateEnum
CREATE TYPE "AssistantActionStatus" AS ENUM ('PENDING_CONFIRMATION', 'EXECUTING', 'EXECUTED', 'VERIFIED', 'REJECTED', 'FAILED', 'EXPIRED');

-- CreateTable
CREATE TABLE "assistant_threads" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New conversation',
    "lastIntent" TEXT,
    "context" JSONB,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistant_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistant_messages" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "agent" TEXT,
    "intent" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistant_actions" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" "AssistantActionStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "payload" JSONB NOT NULL,
    "result" JSONB,
    "reference" TEXT,
    "error" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "executedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistant_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assistant_events" (
    "id" TEXT NOT NULL,
    "threadId" TEXT,
    "userId" TEXT,
    "type" TEXT NOT NULL,
    "agent" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assistant_threads_userId_idx" ON "assistant_threads"("userId");

-- CreateIndex
CREATE INDEX "assistant_threads_updatedAt_idx" ON "assistant_threads"("updatedAt");

-- CreateIndex
CREATE INDEX "assistant_messages_threadId_idx" ON "assistant_messages"("threadId");

-- CreateIndex
CREATE INDEX "assistant_actions_userId_idx" ON "assistant_actions"("userId");

-- CreateIndex
CREATE INDEX "assistant_actions_threadId_idx" ON "assistant_actions"("threadId");

-- CreateIndex
CREATE INDEX "assistant_actions_status_idx" ON "assistant_actions"("status");

-- CreateIndex
CREATE INDEX "assistant_events_threadId_idx" ON "assistant_events"("threadId");

-- CreateIndex
CREATE INDEX "assistant_events_type_idx" ON "assistant_events"("type");

-- CreateIndex
CREATE INDEX "assistant_events_createdAt_idx" ON "assistant_events"("createdAt");

-- AddForeignKey
ALTER TABLE "assistant_threads" ADD CONSTRAINT "assistant_threads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "assistant_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "assistant_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_actions" ADD CONSTRAINT "assistant_actions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_events" ADD CONSTRAINT "assistant_events_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "assistant_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assistant_events" ADD CONSTRAINT "assistant_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

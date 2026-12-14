'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BadgeCheck, Bot, Lock, Plus, ShieldCheck, Sparkles, ThumbsDown, ThumbsUp, Trash2, Workflow } from 'lucide-react';
import { PageShell } from '@/components/layout';
import { useAuth } from '@/components/providers';
import { Badge, Button, ErrorBanner, PageHeader, Select, Spinner } from '@/components/ui';
import { useAssistant } from '@/components/assistant/use-assistant';
import { AssistantMessage } from '@/components/assistant/message';
import { AssistantComposer } from '@/components/assistant/composer';
import { ActionBanner } from '@/components/assistant/action-banner';
import { formatDate, titleCaseStatus } from '@/lib/format';

const STARTERS = [
  'Find a laptop for coding under ₹50,000',
  'Where is my latest order?',
  'My earbuds arrived damaged',
  'What is your refund policy?',
];

export default function AssistantPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const assistant = useAssistant({ enabled: !authLoading && Boolean(user), autoCreate: true });
  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    threads,
    activeId,
    detail,
    messages,
    pendingAction,
    loading,
    sending,
    busyAction,
    error,
    setError,
    openThread,
    newThread,
    deleteThread,
    sendMessage,
    confirmAction,
    submitFeedback,
  } = assistant;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, pendingAction, sending]);

  if (authLoading || (loading && !detail)) {
    return (
      <PageShell>
        <Spinner label="Opening ResolveAI…" />
      </PageShell>
    );
  }

  if (!user) {
    return (
      <PageShell>
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-brand-600" />
          <h1 className="mt-4 text-2xl font-bold text-ink">ResolveAI needs a verified account</h1>
          <p className="mt-2 text-sm text-gray-500">
            Agents can only see and act on the signed-in customer’s own orders, refunds and tickets.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button onClick={() => router.push('/login?next=/assistant')}>Sign in</Button>
            <Button variant="outline" onClick={() => router.push('/register')}>Create account</Button>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-7xl px-4 py-8">
        <PageHeader
          title="ResolveAI workspace"
          subtitle="One orchestrator coordinates six specialist agents across discovery, purchase, tracking and resolution. Agents act only through Shopverse’s existing services."
        />

        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="blue"><Workflow className="mr-1 h-3 w-3" /> Orchestrator + 6 agents</Badge>
          <Badge tone="amber"><Lock className="mr-1 h-3 w-3" /> Confirmation-gated actions</Badge>
          <Badge tone="green"><BadgeCheck className="mr-1 h-3 w-3" /> Verified outcomes</Badge>
          <Badge tone="gray"><ShieldCheck className="mr-1 h-3 w-3" /> Injection-guarded · tool sandboxed</Badge>
        </div>

        <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
          <aside className="h-fit rounded-lg border border-gray-200 bg-white p-3 shadow-card lg:sticky lg:top-36">
            <Button variant="dark" className="w-full" onClick={() => void newThread()} disabled={sending}>
              <Plus className="h-4 w-4" /> New conversation
            </Button>

            <div className="mt-3 lg:hidden">
              <Select
                aria-label="Select conversation"
                value={activeId ?? ''}
                onChange={(event) => {
                  if (event.target.value) void openThread(event.target.value);
                }}
              >
                {threads.map((thread) => (
                  <option key={thread.id} value={thread.id}>{thread.title}</option>
                ))}
              </Select>
            </div>

            <div className="mt-3 hidden max-h-[52vh] space-y-1 overflow-y-auto lg:block">
              {threads.map((thread) => (
                <div
                  key={thread.id}
                  className={`group flex items-start gap-2 rounded-md px-2 py-2 ${
                    thread.id === activeId ? 'bg-brand-50' : 'hover:bg-gray-50'
                  }`}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => void openThread(thread.id)}
                    disabled={sending}
                  >
                    <span className="line-clamp-2 block text-sm font-medium text-ink">{thread.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
                      {thread.lastIntent ? <span>{titleCaseStatus(thread.lastIntent)}</span> : <span>New</span>}
                      <span>·</span>
                      <span>{formatDate(thread.updatedAt)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${thread.title}`}
                    className="mt-0.5 rounded p-1 text-gray-300 opacity-0 transition hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                    onClick={() => {
                      if (window.confirm('Delete this conversation and its messages?')) void deleteThread(thread.id);
                    }}
                    disabled={sending}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {!threads.length ? <p className="px-2 py-4 text-xs text-gray-400">No conversations yet.</p> : null}
            </div>

            <p className="mt-4 border-t border-gray-100 pt-3 text-[11px] leading-relaxed text-gray-400">
              Conversations are private to your account. The assistant never sees password hashes or another
              customer’s data.
            </p>
          </aside>

          <section className="flex min-h-[640px] flex-col overflow-hidden rounded-lg border border-gray-200 bg-gray-50 shadow-card">
            <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-900 text-amber-400">
                  <Bot className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">ResolveAI</p>
                  <p className="text-[11px] text-gray-400">
                    {detail?.thread.title ?? 'New conversation'} · deterministic orchestration, no external LLM
                  </p>
                </div>
              </div>
              <Link href="/account/orders" className="hidden text-xs font-medium text-brand-700 hover:underline sm:block">
                My orders →
              </Link>
            </header>

            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4">
              {!messages.length ? (
                <div className="mx-auto max-w-xl py-8 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-card">
                    <Sparkles className="h-7 w-7" />
                  </span>
                  <h2 className="mt-4 text-lg font-bold text-ink">How can I help today?</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Ask in plain language. I’ll show which agents ran and only execute sensitive actions after you
                    confirm.
                  </p>
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        disabled={sending}
                        onClick={() => void sendMessage(starter)}
                        className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left text-sm text-gray-700 shadow-card transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <AssistantMessage
                    key={message.id}
                    message={message}
                    isLast={index === messages.length - 1}
                    disabled={sending}
                    hasPendingAction={Boolean(pendingAction)}
                    onQuickReply={(text) => void sendMessage(text)}
                  />
                ))
              )}

              {sending ? (
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />
                  Orchestrator is routing your request…
                </div>
              ) : null}

              {!sending && messages.length > 0 && !pendingAction ? (
                detail?.thread.csatScore ? (
                  <p className="text-center text-xs text-gray-400">
                    Thanks for the feedback · rated {detail.thread.csatScore}/5
                  </p>
                ) : (
                  <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-500 shadow-card">
                    <span>Did this resolve your issue?</span>
                    <button
                      type="button"
                      onClick={() => void submitFeedback(5)}
                      className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 font-medium text-green-700 hover:bg-green-100"
                    >
                      <ThumbsUp className="h-3 w-3" /> Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitFeedback(1)}
                      className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50"
                    >
                      <ThumbsDown className="h-3 w-3" /> Not yet
                    </button>
                  </div>
                )
              ) : null}
            </div>

            <div className="space-y-3 border-t border-gray-200 bg-white px-3 py-3 sm:px-4">
              {error ? (
                <div className="flex items-start gap-2">
                  <div className="flex-1"><ErrorBanner message={error} /></div>
                  <button type="button" className="text-xs text-gray-400 hover:text-gray-600" onClick={() => setError('')}>
                    Dismiss
                  </button>
                </div>
              ) : null}

              {pendingAction ? (
                <ActionBanner action={pendingAction} busy={busyAction} onConfirm={(confirm) => void confirmAction(confirm)} />
              ) : null}

              <AssistantComposer
                onSend={(text) => void sendMessage(text)}
                disabled={sending || loading || busyAction}
              />

              <p className="text-center text-[11px] text-gray-400">
                Actions require your confirmation · Refunds also require staff approval · Payments and tracking are
                simulated
              </p>
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  );
}

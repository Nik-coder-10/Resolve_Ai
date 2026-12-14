'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Expand, MessageCircle, Plus, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAuth } from './providers';
import { useAssistant } from './assistant/use-assistant';
import { AssistantMessage } from './assistant/message';
import { ActionBanner } from './assistant/action-banner';
import { AssistantComposer } from './assistant/composer';
import { ErrorBanner, Spinner } from './ui';

interface ChatMsg {
  role: 'user' | 'bot';
  text: string;
  quickReplies?: string[];
  link?: { label: string; href: string };
}

const LEGACY_WELCOME: ChatMsg = {
  role: 'bot',
  text: 'Hi! Ask me anything about orders, tracking, cancellations, refunds, returns, delivery, payments, products or your account. I answer from Shopverse support topics, and I will offer a complaint or a human agent if I am not sure.',
  quickReplies: ['Track my order', 'Refund policy', 'Talk to a human'],
};

const STARTERS = [
  'Find a laptop under ₹50,000',
  'Where is my latest order?',
  'My item arrived damaged',
  'What is your refund policy?',
];

export function ChatbotWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([LEGACY_WELCOME]);
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const resolve = useAssistant({ enabled: open && Boolean(user), autoCreate: false });

  useEffect(() => {
    let sid = window.sessionStorage.getItem('shopverse_chat_session');
    if (!sid) {
      sid = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      window.sessionStorage.setItem('shopverse_chat_session', sid);
    }
    setSessionId(sid);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, resolve.messages, resolve.pendingAction, open, resolve.sending]);

  async function sendLegacy(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((current) => [...current, { role: 'user', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const data = await api<{
        response: string;
        quickReplies: string[];
        link?: { label: string; href: string } | null;
      }>('/api/chatbot/message', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, sessionId }),
      });
      setMessages((current) => [
        ...current,
        { role: 'bot', text: data.response, quickReplies: data.quickReplies, link: data.link ?? undefined },
      ]);
    } catch {
      setMessages((current) => [
        ...current,
        {
          role: 'bot',
          text: 'Sorry, I could not reach the support service right now. Please try again, or create a support ticket from Customer Support.',
          quickReplies: ['Talk to a human'],
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function onLegacySubmit(event: FormEvent) {
    event.preventDefault();
    void sendLegacy(input);
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open ? (
        <section
          className="flex h-[540px] max-h-[80vh] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl"
          aria-label="ResolveAI support chat"
        >
          <header className="flex items-center justify-between bg-gray-900 px-3.5 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/15 text-amber-400">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold">{user ? 'ResolveAI' : 'Shopverse Assistant'}</p>
                <p className="text-[11px] text-gray-400">
                  {user ? 'Orchestrator + 6 agents · actions need confirmation' : 'Sign in for order-aware actions'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {user ? (
                <button
                  type="button"
                  onClick={() => void resolve.newThread()}
                  className="rounded p-1.5 text-gray-300 hover:bg-gray-800 hover:text-white"
                  aria-label="New conversation"
                  title="New conversation"
                >
                  <Plus className="h-4 w-4" />
                </button>
              ) : null}
              <Link
                href={user ? '/assistant' : '/login?next=/assistant'}
                onClick={() => setOpen(false)}
                className="rounded p-1.5 text-gray-300 hover:bg-gray-800 hover:text-white"
                aria-label="Open full ResolveAI workspace"
                title="Open full workspace"
              >
                <Expand className="h-4 w-4" />
              </Link>
              <button onClick={() => setOpen(false)} className="rounded p-1.5 hover:bg-gray-800" aria-label="Close chat">
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {user ? (
            <>
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-gray-50 px-3 py-3">
                {resolve.loading && !resolve.detail ? (
                  <Spinner label="Opening ResolveAI…" />
                ) : resolve.messages.length ? (
                  resolve.messages.map((message, index) => (
                    <AssistantMessage
                      key={message.id}
                      message={message}
                      isLast={index === resolve.messages.length - 1}
                      disabled={resolve.sending}
                      hasPendingAction={Boolean(resolve.pendingAction)}
                      onQuickReply={(text) => void resolve.sendMessage(text)}
                      compact
                    />
                  ))
                ) : (
                  <div className="py-2">
                    <p className="text-center text-sm font-semibold text-ink">How can I help?</p>
                    <p className="mt-1 text-center text-xs text-gray-500">
                      I can shortlist products, track orders and draft complaints, refunds or tickets. You confirm
                      before anything changes.
                    </p>
                    <div className="mt-3 grid gap-1.5">
                      {STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          disabled={resolve.sending}
                          onClick={() => void resolve.sendMessage(starter)}
                          className="rounded-md border border-gray-200 bg-white px-2.5 py-2 text-left text-xs text-gray-700 hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {resolve.sending ? (
                  <p className="flex items-center gap-1.5 text-xs text-gray-400">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" /> Orchestrating…
                  </p>
                ) : null}
              </div>

              <div className="space-y-2 border-t border-gray-200 bg-white px-3 py-2.5">
                {resolve.error ? (
                  <ErrorBanner message={resolve.error} />
                ) : null}
                {resolve.pendingAction ? (
                  <ActionBanner
                    action={resolve.pendingAction}
                    busy={resolve.busyAction}
                    onConfirm={(confirm) => void resolve.confirmAction(confirm)}
                  />
                ) : null}
                <AssistantComposer
                  onSend={(text) => void resolve.sendMessage(text)}
                  disabled={resolve.sending || resolve.loading || resolve.busyAction}
                  placeholder="Ask ResolveAI…"
                />
                <p className="text-center text-[10px] text-gray-400">
                  <ShieldCheck className="mr-1 inline h-3 w-3" />
                  Confirmation-gated · verified outcomes · simulated payments
                </p>
              </div>
            </>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-gray-50 px-3 py-3">
                <div className="rounded-md border border-brand-100 bg-brand-50 px-2.5 py-2 text-xs text-brand-800">
                  Sign in to let ResolveAI read your own orders and draft actions. The quick answers below stay
                  available without an account.
                </div>
                {messages.map((message, index) => (
                  <div key={index}>
                    <div
                      className={
                        message.role === 'user'
                          ? 'ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-brand-600 px-3 py-2 text-sm text-white'
                          : 'mr-auto w-fit max-w-[85%] rounded-2xl rounded-bl-sm bg-white px-3 py-2 text-sm text-ink shadow-card'
                      }
                    >
                      {message.text}
                    </div>
                    {message.role === 'bot' && message.quickReplies?.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {message.quickReplies.map((reply) => (
                          <button
                            key={reply}
                            onClick={() => void sendLegacy(reply)}
                            className="rounded-full border border-brand-600 bg-white px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                          >
                            {reply}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {message.role === 'bot' && message.link ? (
                      <Link
                        href={message.link.href}
                        onClick={() => setOpen(false)}
                        className="mt-1.5 inline-block text-xs font-medium text-brand-700 hover:underline"
                      >
                        {message.link.label} →
                      </Link>
                    ) : null}
                  </div>
                ))}
                {sending ? <p className="text-xs text-gray-400">Assistant is typing…</p> : null}
              </div>

              <div className="border-t border-gray-200 px-3 py-2">
                <Link
                  href="/login?next=/assistant"
                  className="block text-center text-xs font-medium text-brand-700 hover:underline"
                  onClick={() => setOpen(false)}
                >
                  Sign in to unlock ResolveAI actions →
                </Link>
              </div>

              <form onSubmit={onLegacySubmit} className="flex gap-2 border-t border-gray-200 p-3">
                <label htmlFor="chat-input" className="sr-only">Ask a question</label>
                <input
                  id="chat-input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Ask about orders, refunds…"
                  className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
                  maxLength={500}
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="rounded-md bg-brand-600 px-3 py-2 text-white hover:bg-brand-700 disabled:opacity-50"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </section>
      ) : null}

      <button
        onClick={() => setOpen((value) => !value)}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg hover:bg-brand-700"
        aria-label={open ? 'Close assistant chat' : 'Open assistant chat'}
        aria-expanded={open}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}

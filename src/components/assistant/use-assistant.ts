'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import type {
  AssistantActionResult,
  AssistantMessageView,
  AssistantThreadDetail,
  AssistantThreadView,
  AssistantTurnResult,
} from '@/lib/assistant/types';

interface Options {
  enabled?: boolean;
  autoCreate?: boolean;
}

function sortThreads(threads: AssistantThreadView[]): AssistantThreadView[] {
  return [...threads].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

/**
 * Client state for ResolveAI. Threads and messages live on the server; this
 * hook keeps the active conversation in sync and sends optimistic user turns.
 */
export function useAssistant({ enabled = true, autoCreate = false }: Options = {}) {
  const [threads, setThreads] = useState<AssistantThreadView[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AssistantThreadDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState('');
  const initializedRef = useRef(false);
  const sendingRef = useRef(false);

  const openThread = useCallback(async (id: string) => {
    setActiveId(id);
    setLoading(true);
    setError('');
    try {
      const data = await api<AssistantThreadDetail>(`/api/assistant/threads/${id}`);
      setDetail(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this conversation');
    } finally {
      setLoading(false);
    }
  }, []);

  const createThread = useCallback(async () => {
    const thread = await api<AssistantThreadView>('/api/assistant/threads', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setThreads((prev) => [thread, ...prev.filter((item) => item.id !== thread.id)]);
    setActiveId(thread.id);
    setDetail({ thread, messages: [], pendingAction: null });
    return thread;
  }, []);

  const refreshThreads = useCallback(async () => {
    const list = sortThreads(await api<AssistantThreadView[]>('/api/assistant/threads'));
    setThreads(list);
    return list;
  }, []);

  useEffect(() => {
    if (!enabled) {
      // Never keep another session's conversation in memory after sign-out,
      // and reload fresh state when the workspace is opened again.
      setThreads([]);
      setActiveId(null);
      setDetail(null);
      setError('');
      initializedRef.current = false;
      return;
    }
    if (initializedRef.current) return;
    initializedRef.current = true;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        let list = await api<AssistantThreadView[]>('/api/assistant/threads');
        if (cancelled) return;
        let target = list[0];
        if (!target && autoCreate) {
          target = await api<AssistantThreadView>('/api/assistant/threads', {
            method: 'POST',
            body: JSON.stringify({}),
          });
          list = [target];
        }
        setThreads(sortThreads(list));
        if (target) {
          setActiveId(target.id);
          const data = await api<AssistantThreadDetail>(`/api/assistant/threads/${target.id}`);
          if (!cancelled) setDetail(data);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load ResolveAI');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, autoCreate]);

  const newThread = useCallback(async () => {
    setError('');
    try {
      await createThread();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a conversation');
    }
  }, [createThread]);

  const deleteThread = useCallback(
    async (id: string) => {
      setError('');
      try {
        await api(`/api/assistant/threads/${id}`, { method: 'DELETE' });
        const remaining = threads.filter((thread) => thread.id !== id);
        setThreads(remaining);
        if (activeId === id) {
          setDetail(null);
          setActiveId(null);
          if (remaining[0]) await openThread(remaining[0].id);
          else if (autoCreate) await createThread();
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not delete this conversation');
      }
    },
    [activeId, autoCreate, createThread, openThread, threads],
  );

  const sendMessage = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || sendingRef.current) return;
      sendingRef.current = true;
      setSending(true);
      setError('');
      let threadId = activeId;
      const optimistic: AssistantMessageView = {
        id: `temp-${Date.now()}`,
        role: 'USER',
        content: text,
        agent: null,
        intent: null,
        verified: false,
        metadata: null,
        createdAt: new Date().toISOString(),
      };
      try {
        if (!threadId) {
          const thread = await createThread();
          threadId = thread.id;
        }
        setDetail((current) =>
          current && current.thread.id === threadId
            ? { ...current, messages: [...current.messages, optimistic] }
            : current,
        );
        const result = await api<AssistantTurnResult>(`/api/assistant/threads/${threadId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ message: text }),
        });
        setThreads((prev) => sortThreads([result.thread, ...prev.filter((thread) => thread.id !== result.thread.id)]));
        setActiveId(result.thread.id);
        setDetail((current) => {
          if (!current || current.thread.id !== result.thread.id) return current;
          return {
            thread: result.thread,
            messages: [
              ...current.messages.filter((message) => message.id !== optimistic.id),
              result.userMessage,
              result.assistantMessage,
            ],
            pendingAction: result.pendingAction,
          };
        });
      } catch (e) {
        setError(
          e instanceof ApiError && e.status === 409
            ? e.message
            : e instanceof Error
              ? e.message
              : 'The assistant could not reply. Please try again.',
        );
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
    },
    [activeId, createThread],
  );

  const confirmAction = useCallback(
    async (confirm: boolean) => {
      const pending = detail?.pendingAction;
      if (!pending || busyAction) return;
      setBusyAction(true);
      setError('');
      try {
        const result = await api<AssistantActionResult>(`/api/assistant/actions/${pending.id}/confirm`, {
          method: 'POST',
          body: JSON.stringify({ confirm }),
        });
        setThreads((prev) => sortThreads([result.thread, ...prev.filter((thread) => thread.id !== result.thread.id)]));
        setDetail((current) =>
          current
            ? {
                thread: result.thread,
                messages: [...current.messages, result.assistantMessage],
                pendingAction: result.pendingAction,
              }
            : current,
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          setError(e.message);
          if (detail?.thread.id) await openThread(detail.thread.id);
        } else {
          setError(e instanceof Error ? e.message : 'Could not process that confirmation');
        }
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, detail, openThread],
  );

  const submitFeedback = useCallback(
    async (score: number) => {
      const threadId = detail?.thread.id;
      if (!threadId) return;
      setError('');
      try {
        const thread = await api<AssistantThreadView>(`/api/assistant/threads/${threadId}/feedback`, {
          method: 'POST',
          body: JSON.stringify({ score }),
        });
        setThreads((prev) => sortThreads([thread, ...prev.filter((item) => item.id !== thread.id)]));
        setDetail((current) => (current && current.thread.id === thread.id ? { ...current, thread } : current));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save your feedback');
      }
    },
    [detail?.thread.id],
  );

  return {
    threads,
    activeId,
    detail,
    messages: detail?.messages ?? [],
    pendingAction: detail?.pendingAction ?? null,
    loading,
    sending,
    busyAction,
    error,
    setError,
    openThread,
    newThread,
    deleteThread,
    refreshThreads,
    sendMessage,
    confirmAction,
    submitFeedback,
  };
}

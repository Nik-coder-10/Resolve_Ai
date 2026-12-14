'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Bot, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '@/lib/api-client';
import { formatDate, titleCaseStatus } from '@/lib/format';
import { Badge, Card, ErrorBanner, PageHeader, Spinner, statusTone } from '@/components/ui';

interface ActionRow {
  id: string;
  type: string;
  status: string;
  reference: string | null;
  summary: string | null;
  user: { name: string; email: string } | null;
  verifiedAt: string | null;
  createdAt: string;
}

interface GuardRow {
  id: string;
  ruleId: string | null;
  label: string | null;
  user: { name: string; email: string } | null;
  createdAt: string;
}

interface Overview {
  stats: {
    threads: number;
    messages: number;
    actionsCreated: number;
    verifiedActions: number;
    pendingActions: number;
    failedActions: number;
    guardBlocks: number;
    resolvedThreads: number;
    ratedThreads: number;
    averageCsat: number | null;
  };
  recentActions: ActionRow[];
  guardEvents: GuardRow[];
}

export default function AdminAssistantPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Overview>('/api/admin/assistant')
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load ResolveAI logs'));
  }, []);

  const stats = [
    { label: 'Conversations', value: data?.stats.threads ?? 0 },
    { label: 'Messages', value: data?.stats.messages ?? 0 },
    { label: 'Actions drafted', value: data?.stats.actionsCreated ?? 0 },
    { label: 'Verified actions', value: data?.stats.verifiedActions ?? 0 },
    { label: 'Awaiting confirmation', value: data?.stats.pendingActions ?? 0 },
    { label: 'Failed actions', value: data?.stats.failedActions ?? 0 },
    { label: 'Guard blocks', value: data?.stats.guardBlocks ?? 0 },
    { label: 'Resolved conversations', value: data?.stats.resolvedThreads ?? 0 },
    {
      label: 'Average rating',
      value:
        data?.stats.averageCsat == null
          ? '—'
          : `${data.stats.averageCsat}/5 (${data.stats.ratedThreads})`,
    },
  ];

  return (
    <div>
      <PageHeader
        title="ResolveAI logs"
        subtitle="Staff observability for the agentic support layer: drafted vs verified actions, confirmation state and prompt-injection attempts. Conversation contents are not shown here."
      />

      <div className="mb-5 flex flex-wrap gap-2 text-xs">
        <Badge tone="blue"><Bot className="mr-1 h-3 w-3" /> Orchestrator + 6 agents</Badge>
        <Badge tone="amber"><ShieldAlert className="mr-1 h-3 w-3" /> Confirmation checkpoints</Badge>
        <Badge tone="green"><BadgeCheck className="mr-1 h-3 w-3" /> Read-back verification</Badge>
        <Badge tone="gray"><ShieldCheck className="mr-1 h-3 w-3" /> Prompt-injection guard</Badge>
      </div>

      {error ? <div className="mb-4"><ErrorBanner message={error} /></div> : null}
      {!data && !error ? <Spinner label="Loading ResolveAI activity…" /> : null}

      {data ? (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat) => (
              <Card key={stat.label} className="p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-ink">{stat.value}</p>
              </Card>
            ))}
          </div>

          <section className="mb-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Recent assistant actions</h2>
              <Link href="/admin/refunds" className="text-xs font-medium text-brand-700 hover:underline">
                Refund approvals →
              </Link>
            </div>
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-card">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-2.5">When</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Draft</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentActions.map((action) => (
                    <tr key={action.id} className="border-b border-gray-50 last:border-0">
                      <td className="px-4 py-2.5 text-xs text-gray-500">{formatDate(action.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <span className="block text-xs font-medium text-ink">{action.user?.name ?? '—'}</span>
                        <span className="block text-[11px] text-gray-400">{action.user?.email ?? '—'}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{titleCaseStatus(action.type)}</td>
                      <td className="max-w-[280px] px-4 py-2.5 text-xs text-gray-600">
                        <span className="line-clamp-2">{action.summary ?? '—'}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={statusTone(action.status)}>{titleCaseStatus(action.status)}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-gray-700">{action.reference ?? '—'}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">
                        {action.verifiedAt ? formatDate(action.verifiedAt) : '—'}
                      </td>
                    </tr>
                  ))}
                  {!data.recentActions.length ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                        No assistant actions yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldAlert className="h-4 w-4 text-amber-600" /> Prompt-injection attempts
            </h2>
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-card">
              {data.guardEvents.length ? (
                <ul className="space-y-2">
                  {data.guardEvents.map((event) => (
                    <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-50 pb-2 text-sm last:border-0 last:pb-0">
                      <span>
                        <span className="font-medium text-ink">{event.label ?? event.ruleId ?? 'Blocked request'}</span>
                        <span className="ml-2 text-xs text-gray-400">{event.user?.email ?? 'unknown user'}</span>
                      </span>
                      <span className="text-xs text-gray-400">{formatDate(event.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500">No blocked prompts recorded.</p>
              )}
              <p className="mt-3 border-t border-gray-100 pt-2 text-[11px] text-gray-400">
                <Sparkles className="mr-1 inline h-3 w-3" />
                Blocked prompts never reach a tool. Raw message text is not displayed here.
              </p>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

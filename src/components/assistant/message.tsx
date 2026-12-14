'use client';

import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, ChevronRight, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import type { AssistantMessageView } from '@/lib/assistant/types';
import { AGENT_LABELS } from '@/lib/assistant/types';
import { cn, formatCurrency } from '@/lib/format';
import { ProductImg, RatingStars } from '@/components/product-card';
import { Badge } from '@/components/ui';

interface Props {
  message: AssistantMessageView;
  isLast: boolean;
  disabled?: boolean;
  hasPendingAction?: boolean;
  onQuickReply?: (text: string) => void;
  compact?: boolean;
}

export function AssistantMessage({
  message,
  isLast,
  disabled,
  hasPendingAction,
  onQuickReply,
  compact,
}: Props) {
  if (message.role === 'USER') {
    return (
      <div className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-brand-600 px-3.5 py-2.5 text-sm text-white shadow-sm">
        {message.content}
      </div>
    );
  }

  const metadata = message.metadata;
  const quickReplies = (metadata?.quickReplies ?? []).filter(
    (reply) => !(hasPendingAction && /^(yes, confirm|no, not now)$/i.test(reply)),
  );

  return (
    <div className="mr-auto w-full max-w-[95%]">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-900 text-amber-400">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
            <span className="font-semibold uppercase tracking-wide text-gray-500">ResolveAI</span>
            {message.agent ? <span>{AGENT_LABELS[message.agent] ?? message.agent}</span> : null}
            {message.verified ? (
              <Badge tone="green">
                <ShieldCheck className="mr-1 h-3 w-3" /> Verified outcome
              </Badge>
            ) : null}
          </div>
          <div className="rounded-2xl rounded-tl-sm border border-gray-200 bg-white px-3.5 py-3 text-sm text-ink shadow-card">
            <p className="whitespace-pre-line leading-relaxed">{message.content}</p>

            {metadata?.cards?.length ? (
              <div className={cn('mt-3 grid gap-2', compact ? 'grid-cols-1' : 'sm:grid-cols-2')}>
                {metadata.cards.map((product) => {
                  const discount =
                    product.originalPrice && product.originalPrice > product.price
                      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
                      : null;
                  return (
                    <Link
                      key={product.id}
                      href={`/products/${product.slug}`}
                      className="group flex gap-2.5 rounded-lg border border-gray-200 bg-white p-2 transition hover:border-brand-300 hover:shadow-card"
                    >
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-gray-50">
                        <ProductImg
                          src={product.imageUrl}
                          alt={product.name}
                          seedKey={product.slug}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-semibold text-ink group-hover:text-brand-700">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500">{product.brand} · {product.category}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-ink">{formatCurrency(product.price)}</span>
                          {product.originalPrice ? (
                            <span className="text-[11px] text-gray-400 line-through">
                              {formatCurrency(product.originalPrice)}
                            </span>
                          ) : null}
                          {discount ? <Badge tone="red">{discount}% off</Badge> : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <RatingStars rating={product.rating} reviewCount={product.reviewCount} />
                          <span className={cn('text-[11px]', product.stock > 0 ? 'text-green-700' : 'text-red-600')}>
                            {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                          </span>
                        </div>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-gray-300 group-hover:text-brand-600" />
                    </Link>
                  );
                })}
              </div>
            ) : null}

            {metadata?.links?.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {metadata.links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:border-brand-400 hover:text-brand-700"
                  >
                    {link.label} <ChevronRight className="h-3 w-3" />
                  </Link>
                ))}
              </div>
            ) : null}

            {metadata?.trace?.length ? (
              <details className="mt-3 rounded-md border border-gray-100 bg-gray-50 px-2.5 py-2 text-xs">
                <summary className="cursor-pointer select-none font-medium text-gray-600">
                  Agent trace · {metadata.trace.length} step{metadata.trace.length === 1 ? '' : 's'}
                </summary>
                <ol className="mt-2 space-y-1.5">
                  {metadata.trace.map((step, index) => (
                    <li key={`${step.action}-${index}`} className="flex items-start gap-1.5 text-gray-600">
                      {step.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
                      ) : (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                      )}
                      <span>
                        <span className="font-medium text-gray-700">{AGENT_LABELS[step.agent] ?? step.agent}</span>
                        {' — '}
                        {step.summary}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 border-t border-gray-200 pt-1.5 text-[11px] text-gray-400">
                  Every step is recorded for staff review. Read tools only access your own account.
                </p>
              </details>
            ) : null}
          </div>

          {isLast && quickReplies.length && onQuickReply ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  disabled={disabled}
                  onClick={() => onQuickReply(reply)}
                  className="rounded-full border border-brand-600 bg-white px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-50"
                >
                  {reply}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

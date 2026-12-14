'use client';

import { ShieldAlert } from 'lucide-react';
import type { PendingActionView } from '@/lib/assistant/types';
import { ACTION_LABELS } from '@/lib/assistant/types';
import { Button } from '@/components/ui';

interface Props {
  action: PendingActionView;
  busy?: boolean;
  onConfirm: (confirm: boolean) => void;
}

/** Explicit confirmation checkpoint — nothing has executed while this shows. */
export function ActionBanner({ action, busy, onConfirm }: Props) {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
            Approval checkpoint · {ACTION_LABELS[action.type] ?? action.type}
          </p>
          <p className="mt-1 text-sm text-amber-900">{action.summary}</p>
          <p className="mt-1 text-[11px] text-amber-700">
            Nothing has been changed yet. This draft expires shortly; confirming re-checks store policy first.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="dark"
              className="px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => onConfirm(true)}
            >
              {busy ? 'Processing…' : 'Confirm and continue'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => onConfirm(false)}
            >
              Not now
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

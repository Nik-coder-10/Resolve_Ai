'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BarChart3, Flag, LifeBuoy, MessageSquare, Package, RotateCcw, ShoppingBag, Sparkles, Star, Users } from 'lucide-react';
import { PageShell } from '@/components/layout';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/components/providers';
import { cn } from '@/lib/format';

const LINKS = [
  { href: '/admin', label: 'Overview', icon: BarChart3 },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/refunds', label: 'Refunds', icon: RotateCcw },
  { href: '/admin/complaints', label: 'Complaints', icon: Flag },
  { href: '/admin/users', label: 'User Management', icon: Users },
  { href: '/admin/support', label: 'Support Tickets', icon: LifeBuoy },
  { href: '/admin/team', label: 'Team Communication', icon: MessageSquare },
  { href: '/admin/reviews', label: 'Review Moderation', icon: Star },
  { href: '/admin/assistant', label: 'ResolveAI Logs', icon: Sparkles },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'SUPPORT_AGENT';

  const isAdminLogin = pathname === '/admin/login';

  useEffect(() => {
    if (!isAdminLogin && !loading && !isStaff) router.replace('/admin/login?next=/admin');
  }, [loading, isStaff, router, isAdminLogin]);

  // The staff portal sign-in renders bare (no admin shell, no guard).
  if (isAdminLogin) {
    return <>{children}</>;
  }

  if (loading || !isStaff) {
    return (
      <PageShell>
        <Spinner label="Checking staff access…" />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside className="h-fit rounded-lg border border-gray-200 bg-white p-2 shadow-card lg:sticky lg:top-32">
          <p className="px-3 pb-2 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
            {user.role === 'ADMIN' ? 'Administration' : 'Support workspace'} · {user.name.split(' ')[0]}
          </p>
          <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Admin sections">
            {LINKS.map(({ href, label, icon: Icon }) => {
              const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'flex whitespace-nowrap items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
                    active ? 'bg-gray-900 text-white' : 'text-ink hover:bg-gray-50',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" /> {label}
                </Link>
              );
            })}
          </nav>
          <p className="hidden px-3 pb-2 pt-3 text-xs text-gray-400 lg:block">
            Internal tools only. Team messages and order notes are never visible to customers.
          </p>
        </aside>
        <section className="min-w-0">{children}</section>
      </div>
    </PageShell>
  );
}

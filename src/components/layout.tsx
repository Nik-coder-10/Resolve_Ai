'use client';

import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, LifeBuoy, MapPin, Menu, Search, ShoppingBag, ShoppingCart, Sparkles, User, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { formatCurrency } from '@/lib/format';
import { useAuth, useCart } from './providers';
import { ProductImg } from './product-card';
import { cn } from '@/lib/format';

interface Category { id: string; name: string; slug: string; _count?: { products: number } }
interface Suggestion { id: string; name: string; slug: string; imageUrl: string; price: string | number; discountedPrice: string | number | null }

function SearchBar({ mobile = false }: { mobile?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  function onChange(value: string) {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const data = await api<Suggestion[]>(`/api/products/suggestions?q=${encodeURIComponent(value.trim())}`);
        setSuggestions(data);
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 250);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setOpen(false);
    router.push(q.trim() ? `/products?search=${encodeURIComponent(q.trim())}` : '/products');
  }

  return (
    <div ref={boxRef} className={cn('relative', mobile ? 'w-full' : 'w-full max-w-xl flex-1')}>
      <form onSubmit={submit} role="search" className="flex overflow-hidden rounded-md bg-white focus-within:ring-2 focus-within:ring-brand-400">
        <label htmlFor={mobile ? 'search-mobile' : 'search-desktop'} className="sr-only">Search products</label>
        <input
          id={mobile ? 'search-mobile' : 'search-desktop'}
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => suggestions.length && setOpen(true)}
          placeholder="Search for products, brands and more…"
          className="w-full px-3 py-2 text-sm text-ink outline-none"
          autoComplete="off"
        />
        <button type="submit" className="bg-brand-600 px-4 text-white hover:bg-brand-700" aria-label="Search">
          <Search className="h-4 w-4" />
        </button>
      </form>
      {open && suggestions.length > 0 ? (
        <ul className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg">
          {suggestions.map((s) => (
            <li key={s.id}>
              <Link
                href={`/products/${s.slug}`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50"
              >
                <ProductImg src={s.imageUrl} alt="" seedKey={s.slug} className="h-10 w-10 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{s.name}</span>
                <span className="text-sm font-semibold text-ink">{formatCurrency(s.discountedPrice ?? s.price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function Header() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const router = useRouter();
  const pathname = usePathname();
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const isStaff = user?.role === 'ADMIN' || user?.role === 'SUPPORT_AGENT';

  useEffect(() => {
    api<Category[]>('/api/categories').then(setCategories).catch(() => setCategories([]));
  }, []);
  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 shadow-md">
      <div className="bg-gray-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
          <button className="rounded p-1 hover:bg-gray-800 lg:hidden" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle menu">
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Shopverse home">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-brand-600">
              <ShoppingBag className="h-5 w-5 text-white" />
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight">shop<span className="text-brand-400">verse</span></span>
              <span className="hidden text-[10px] uppercase tracking-wider text-gray-400 sm:block">Everyday store</span>
            </span>
          </Link>

          <span className="ml-2 hidden items-center gap-1 text-xs text-gray-300 xl:flex">
            <MapPin className="h-4 w-4 text-brand-400" /> Deliver to India
          </span>

          <div className="hidden flex-1 px-2 md:block">
            <SearchBar />
          </div>

          <nav className="ml-auto flex items-center gap-1 sm:gap-2" aria-label="Account">
            <div className="relative">
              <button
                className="flex items-center gap-1.5 rounded px-2 py-1.5 text-sm hover:bg-gray-800"
                onClick={() => setAccountOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
              >
                <User className="h-5 w-5" />
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block text-[11px] text-gray-400">{user ? `Hello, ${user.name.split(' ')[0]}` : 'Hello, sign in'}</span>
                  <span className="flex items-center gap-0.5 text-sm font-medium">
                    Account <ChevronDown className="h-3 w-3" />
                  </span>
                </span>
              </button>
              {accountOpen ? (
                <div className="absolute right-0 top-full z-50 mt-1 w-52 rounded-md border border-gray-200 bg-white py-1 text-ink shadow-lg" role="menu">
                  {user ? (
                    <>
                      <Link href="/account" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>My Account</Link>
                      <Link href="/account/orders" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>My Orders</Link>
                      <Link href="/account/support" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>Customer Support</Link>
                      <Link href="/assistant" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>ResolveAI Assistant</Link>
                      {isStaff ? <Link href="/admin" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>Admin Dashboard</Link> : null}
                      <button className="block w-full px-4 py-2 text-left text-sm hover:bg-gray-50" onClick={() => { setAccountOpen(false); void logout(); }}>
                        Sign out
                      </button>
                    </>
                  ) : (
                    <>
                      <Link href="/login" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>Sign in</Link>
                      <Link href="/register" className="block px-4 py-2 text-sm hover:bg-gray-50" onClick={() => setAccountOpen(false)}>Create account</Link>
                    </>
                  )}
                </div>
              ) : null}
            </div>

            <Link href="/assistant" className="hidden items-center gap-1.5 rounded px-2 py-1.5 text-sm hover:bg-gray-800 lg:flex" title="ResolveAI assistant">
              <Sparkles className="h-5 w-5 text-amber-400" />
              <span className="hidden xl:block">ResolveAI<br /><span className="-mt-1 block text-[11px] font-medium text-gray-300">Assistant</span></span>
            </Link>

            <Link href="/account/support" className="hidden items-center gap-1.5 rounded px-2 py-1.5 text-sm hover:bg-gray-800 lg:flex" title="Customer support">
              <LifeBuoy className="h-5 w-5" />
              <span className="hidden xl:block">Returns<br /><span className="-mt-1 block text-[11px] font-medium">&amp; Support</span></span>
            </Link>

            <Link href="/cart" className="relative flex items-center gap-1.5 rounded px-2 py-1.5 text-sm hover:bg-gray-800" aria-label={`Cart, ${count} items`}>
              <span className="relative">
                <ShoppingCart className="h-6 w-6" />
                {count > 0 ? (
                  <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white">{count}</span>
                ) : null}
              </span>
              <span className="hidden font-medium sm:block">Cart</span>
            </Link>
          </nav>
        </div>
        <div className="px-4 pb-2.5 md:hidden">
          <SearchBar mobile />
        </div>
      </div>

      <nav className="bg-gray-800 text-gray-100" aria-label="Categories">
        <div className="mx-auto hidden max-w-7xl items-center gap-1 overflow-x-auto px-4 lg:flex">
          <Link href="/products" className="whitespace-nowrap px-3 py-2 text-sm font-medium hover:bg-gray-700">All Products</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/products?category=${c.slug}`} className="whitespace-nowrap px-3 py-2 text-sm hover:bg-gray-700">
              {c.name}
            </Link>
          ))}
          <span className="ml-auto hidden whitespace-nowrap px-3 py-2 text-xs text-brand-300 xl:block">Free delivery on orders over ₹999</span>
        </div>
        {menuOpen ? (
          <div className="px-4 py-2 lg:hidden">
            <Link href="/products" className="block py-2 text-sm font-medium">All Products</Link>
            {categories.map((c) => (
              <Link key={c.id} href={`/products?category=${c.slug}`} className="block py-2 text-sm">{c.name}</Link>
            ))}
            <Link href="/account/orders" className="block py-2 text-sm">My Orders</Link>
            <Link href="/assistant" className="block py-2 text-sm">ResolveAI Assistant</Link>
            <Link href="/account/support" className="block py-2 text-sm">Customer Support</Link>
            {isStaff ? <Link href="/admin" className="block py-2 text-sm">Admin Dashboard</Link> : null}
            {!user ? <button className="block py-2 text-sm" onClick={() => router.push('/login')}>Sign in</button> : null}
          </div>
        ) : null}
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 bg-gray-900 text-gray-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-lg font-bold text-white">shop<span className="text-brand-400">verse</span></p>
          <p className="mt-2 text-sm text-gray-400">An open-source everyday store. Browse 60+ products, track orders, manage refunds and reach real support — all in one place.</p>
        </div>
        <nav aria-label="Shop">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Shop</p>
          <ul className="space-y-2 text-sm">
            <li><Link href="/products" className="hover:text-white">All products</Link></li>
            <li><Link href="/products?category=electronics" className="hover:text-white">Electronics</Link></li>
            <li><Link href="/products?category=home-and-kitchen" className="hover:text-white">Home and Kitchen</Link></li>
            <li><Link href="/cart" className="hover:text-white">Your cart</Link></li>
          </ul>
        </nav>
        <nav aria-label="Customer service">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Customer Service</p>
          <ul className="space-y-2 text-sm">
            <li><Link href="/account/orders" className="hover:text-white">Track your order</Link></li>
            <li><Link href="/account/refunds" className="hover:text-white">Refunds</Link></li>
            <li><Link href="/account/complaints" className="hover:text-white">Register a complaint</Link></li>
            <li><Link href="/account/support" className="hover:text-white">Support tickets</Link></li>
            <li><Link href="/assistant" className="hover:text-white">ResolveAI assistant</Link></li>
          </ul>
        </nav>
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-white">Contact</p>
          <ul className="space-y-2 text-sm">
            <li>support@shopverse.local</li>
            <li>Mon–Sat, 9 AM – 9 PM IST</li>
            <li>Jaipur, Rajasthan, India</li>
          </ul>
          <p className="mt-4 text-xs text-gray-500">Mock payments &amp; simulated tracking are used in this demo. No real payment is processed.</p>
        </div>
      </div>
      <div className="border-t border-gray-800 py-4 text-center text-xs text-gray-500">
        © {new Date().getFullYear()} Shopverse · Open-source e-commerce platform (MIT)
      </div>
    </footer>
  );
}

export function AccountNav() {
  const pathname = usePathname();
  const links = [
    { href: '/account', label: 'Profile & Addresses' },
    { href: '/account/orders', label: 'My Orders' },
    { href: '/account/refunds', label: 'Refunds' },
    { href: '/account/complaints', label: 'Complaints' },
    { href: '/account/support', label: 'Support Tickets' },
    { href: '/assistant', label: 'ResolveAI' },
  ];
  return (
    <nav className="flex gap-1 overflow-x-auto rounded-lg border border-gray-200 bg-white p-1.5 shadow-card" aria-label="Account sections">
      {links.map((l) => {
        const active = l.href === '/account' ? pathname === '/account' : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn('whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium', active ? 'bg-brand-600 text-white' : 'text-ink hover:bg-gray-50')}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-7xl px-4 py-8">{children}</main>;
}

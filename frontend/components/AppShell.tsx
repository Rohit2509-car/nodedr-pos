'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingCart,
  ClipboardList,
  Package,
  Truck,
  Users,
  Receipt,
  ShieldCheck,
  BarChart3,
  UserCog,
  GitBranch,
  Settings,
  Search,
  Bell,
  Cloud,
  CloudOff,
  LogOut,
  Menu,
  X,
  MoreHorizontal,
  Calendar,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLowStock } from '@/hooks/useProducts';
import { useHealthCheck } from '@/hooks/useSyncStatus';
import { useI18n, LanguageToggle } from './I18nProvider';
import { ThemeToggle } from './ThemeProvider';
import { BrandFooter } from './BrandFooter';
import { Modal } from './ui/Modal';
import { canSeeBranches, hasPerm, isAdmin, isStaff } from '@/lib/perm';
import { api } from '@/lib/api';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  primary?: boolean;
  visible: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/dashboard';
  const router = useRouter();
  const { user, shop, logout } = useAuth();
  const { t } = useI18n();
  const lowStock = useLowStock();
  const health = useHealthCheck();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    products: Array<{ id: string; name: string; barcode: string; stock: number }>;
    customers: Array<{ id: string; name: string; phone: string }>;
  }>({ products: [], customers: [] });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const tId = setTimeout(async () => {
      const q = searchQuery.trim();
      if (!q) {
        setSearchResults({ products: [], customers: [] });
        return;
      }
      const [pRes, cRes] = await Promise.all([
        api<{ products: Array<{ id: string; name: string; barcode: string; stock: number }> }>(
          `/products?q=${encodeURIComponent(q)}`
        ).catch(() => ({ products: [] })),
        api<{ customers: Array<{ id: string; name: string; phone: string }> }>(
          `/customers?q=${encodeURIComponent(q)}`
        ).catch(() => ({ customers: [] })),
      ]);
      setSearchResults({
        products: pRes.products.slice(0, 5),
        customers: cRes.customers.slice(0, 5),
      });
    }, 200);
    return () => clearTimeout(tId);
  }, [searchQuery, searchOpen]);

  const navItems: NavItem[] = [
    { href: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard, primary: true, visible: isStaff(user) },
    { href: '/pos', label: t.nav.pos, icon: ShoppingCart, primary: true, visible: isStaff(user) },
    { href: '/orders', label: t.nav.orders, icon: ClipboardList, primary: true, visible: hasPerm(user, 'orders') },
    { href: '/inventory', label: t.nav.inventory, icon: Package, primary: true, visible: isStaff(user) },
    { href: '/purchasing', label: t.nav.purchasing, icon: Truck, visible: hasPerm(user, 'purchasing') },
    { href: '/customers', label: t.nav.customers, icon: Users, visible: isStaff(user) },
    { href: '/sales', label: t.nav.sales, icon: Receipt, visible: isStaff(user) },
    {
      href: '/warranty',
      label: t.nav.warranty,
      icon: ShieldCheck,
      visible: isStaff(user) && Boolean(shop?.serialTracking),
    },
    { href: '/reports', label: t.nav.reports, icon: BarChart3, visible: hasPerm(user, 'reports') },
    { href: '/team', label: t.nav.team, icon: UserCog, visible: isAdmin(user) },
    { href: '/branches', label: t.nav.branches, icon: GitBranch, visible: canSeeBranches(user, shop) },
    { href: '/settings', label: t.nav.settings, icon: Settings, visible: isAdmin(user) },
  ].filter((item) => item.visible);

  const primaryItems = navItems.filter((n) => n.primary);
  const lowStockCount = lowStock.data?.count ?? 0;
  const isHealthy = health.data?.ok === true && !health.isError;
  const shopName = shop?.shopName || 'NodeDR POS';
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const renderSidebarBody = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-surface border-r border-border-subtle">
      {/* Top brand tile */}
      <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft overflow-hidden">
          <img src="/logo.png" alt={shopName} className="h-7 w-7 object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{shopName}</p>
          <p className="truncate text-[11px] text-foreground-muted">
            {shop?.syncRole && shop.syncRole !== 'standalone' ? `${shop.syncRole.toUpperCase()} • ${shop.currency || 'INR'}` : shop?.currency || 'INR'}
          </p>
        </div>
      </div>

      {/* Vertical nav list */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand text-brand-foreground shadow-sm'
                  : 'text-foreground-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-border-subtle p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{user?.name || 'Staff'}</p>
            <p className="truncate text-[11px] capitalize text-foreground-muted">{user?.role || 'cashier'}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg p-1.5 text-foreground-muted hover:bg-surface hover:text-danger"
            title={t.common.logout}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 px-1 text-xs">
          {isHealthy ? (
            <>
              <Cloud className="h-4 w-4 text-success shrink-0" />
              <span className="text-foreground-muted">{t.common.online}</span>
            </>
          ) : (
            <>
              <CloudOff className="h-4 w-4 text-warning shrink-0" />
              <span className="text-warning">{t.common.offline}</span>
            </>
          )}
        </div>

        <BrandFooter />
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[232px] shrink-0 h-full">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="backdrop-in fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="drawer-in relative z-10 w-[232px] h-full">
            {renderSidebarBody(() => setDrawerOpen(false))}
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-foreground-muted hover:bg-surface-muted"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Right Column */}
      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
        {/* Desktop Utility Top Bar */}
        <header className="hidden lg:flex items-center justify-between gap-4 bg-surface/80 backdrop-blur-md border-b border-border-subtle px-6 py-3 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            {isAdmin(user) ? (
              <Link
                href="/settings"
                className="text-sm font-semibold text-foreground hover:text-brand truncate"
              >
                {shopName}
              </Link>
            ) : (
              <span className="text-sm font-semibold text-foreground truncate">{shopName}</span>
            )}

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-1.5 text-xs text-foreground-muted hover:text-foreground w-64 justify-between"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>{t.common.searchShortcut}</span>
              </span>
              <kbd className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-mono border border-border-subtle">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden xl:flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-xs font-medium text-foreground-muted">
              <Calendar className="h-3.5 w-3.5" />
              <span>{todayLabel}</span>
            </div>

            <Link
              href="/inventory"
              className="relative rounded-lg border border-border-subtle bg-surface-muted p-2 text-foreground-muted hover:text-foreground"
              title={lowStockCount > 0 ? `${lowStockCount} low-stock items` : 'Inventory alerts'}
            >
              <Bell className="h-4 w-4" />
              {lowStockCount > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand"
                  style={{ boxShadow: '0 0 8px var(--brand-glow)' }}
                />
              )}
            </Link>

            <LanguageToggle />
            <ThemeToggle />

            <div className="relative">
              <button
                type="button"
                onClick={() => setAvatarOpen((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand hover:ring-2 hover:ring-brand/30"
                title={user?.name}
              >
                {initials}
              </button>
              {avatarOpen && (
                <div className="dialog-in absolute right-0 mt-2 w-52 rounded-xl border border-border bg-surface-elevated p-2 shadow-[var(--shadow-float)] z-40">
                  <div className="px-3 py-2 border-b border-border-subtle">
                    <p className="text-xs font-semibold text-foreground truncate">{user?.name}</p>
                    <p className="text-[11px] text-foreground-muted truncate">{user?.email}</p>
                  </div>
                  {isAdmin(user) && (
                    <Link
                      href="/settings"
                      onClick={() => setAvatarOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      {t.nav.settings}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-danger hover:bg-danger-soft"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t.common.logout}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Top Header */}
        <header className="flex lg:hidden items-center justify-between gap-2 bg-surface/85 backdrop-blur-md border-b border-border-subtle px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-1.5 text-foreground hover:bg-surface-muted"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft overflow-hidden shrink-0">
              <img src="/logo.png" alt={shopName} className="h-6 w-6 object-contain" />
            </div>
            <span className="truncate text-sm font-semibold">{shopName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-lg bg-surface-muted p-2 text-foreground-muted"
            >
              <Search className="h-4 w-4" />
            </button>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto bg-background pb-20 lg:pb-0">
          <div className="page-enter max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
        </main>

        {/* Mobile Fixed Bottom Nav */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 flex lg:hidden items-center justify-around border-t border-border-subtle bg-surface/95 backdrop-blur-md px-1">
          {primaryItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? 'text-brand' : 'text-foreground-muted'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">{item.label.split(' ')[0]}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-foreground-muted"
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>{t.nav.more}</span>
          </button>
        </nav>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick Search (Products & Customers)"
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name, barcode, SKU, customer name or phone..."
            className="w-full rounded-xl border border-border bg-surface-muted px-4 py-2.5 text-sm focus:border-brand focus:outline-none"
          />
          {searchResults.products.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                Products
              </p>
              <div className="space-y-1">
                {searchResults.products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push('/inventory');
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-muted"
                  >
                    <span>
                      {p.name} <span className="font-mono text-xs text-foreground-muted">({p.barcode})</span>
                    </span>
                    <span className="tabular text-xs font-semibold">Stock: {p.stock}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {searchResults.customers.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                Customers
              </p>
              <div className="space-y-1">
                {searchResults.customers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push('/customers');
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-muted"
                  >
                    <span>{c.name}</span>
                    <span className="font-mono text-xs text-foreground-muted">{c.phone}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

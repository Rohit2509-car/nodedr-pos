'use client';
import React from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  ArrowRight,
  ShoppingCart,
  Package,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useInvoiceAnalytics, useInvoiceSummary } from '@/hooks/useInvoices';
import { useDueSummary } from '@/hooks/useCustomers';
import { formatMoney } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SalesCharts } from '@/components/SalesCharts';

export default function DashboardPage() {
  const { shop } = useAuth();
  const summary = useInvoiceSummary();
  const analytics = useInvoiceAnalytics(14);
  const dueSummary = useDueSummary();
  const sym = shop?.currencySymbol || '₹';

  const kpis = [
    {
      label: "Today's Revenue",
      value: formatMoney(summary.data?.todayRevenue ?? 0, sym),
      sub: `${summary.data?.todayOrders ?? 0} invoices today`,
      icon: IndianRupee,
    },
    {
      label: "Today's Gross Profit",
      value: formatMoney(summary.data?.todayProfit ?? 0, sym),
      sub: `Month: ${formatMoney(summary.data?.monthRevenue ?? 0, sym)}`,
      icon: TrendingUp,
    },
    {
      label: 'Outstanding Udhaar',
      value: formatMoney(dueSummary.data?.totalDue ?? 0, sym),
      sub: `${dueSummary.data?.dueCustomerCount ?? 0} customers with dues`,
      icon: ShoppingBag,
    },
    {
      label: 'Low-Stock Alerts',
      value: String(summary.data?.lowStockCount ?? 0),
      sub: 'Items at or below reorder point',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-foreground-muted">
            Live counter summary and 14-day sales performance
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/inventory">
            <Button variant="secondary">
              <Package className="h-4 w-4" />
              Inventory
            </Button>
          </Link>
          <Link href="/pos">
            <Button>
              <ShoppingCart className="h-4 w-4" />
              Open POS
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="rise space-y-2" style={{ '--i': i } as React.CSSProperties}>
              <div className="flex items-center justify-between text-xs text-foreground-muted">
                <span>{kpi.label}</span>
                <div className="rounded-lg bg-brand-soft p-2 text-brand">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="num-xl">{kpi.value}</p>
              <p className="text-xs text-foreground-muted">{kpi.sub}</p>
            </Card>
          );
        })}
      </div>

      <SalesCharts
        daily={analytics.data?.daily || []}
        paymentMix={analytics.data?.paymentMix || []}
        topProducts={analytics.data?.topProducts || []}
        symbol={sym}
      />
    </div>
  );
}

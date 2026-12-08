'use client';
import React from 'react';
import { Card } from './ui/Card';
import { formatMoney } from '@/lib/format';

export function SalesCharts({
  daily,
  paymentMix,
  topProducts,
  symbol = '₹',
}: {
  daily: Array<{ date: string; revenue: number; tax: number; count: number }>;
  paymentMix: Array<{ method: string; total: number }>;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  symbol?: string;
}) {
  const maxRev = Math.max(1, ...daily.map((d) => d.revenue));
  const totalPay = Math.max(1, paymentMix.reduce((s, p) => s + p.total, 0));

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <Card className="lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">14-Day Revenue Trend</h3>
          <span className="text-xs text-foreground-muted">Daily gross sales</span>
        </div>
        <div className="h-48 flex items-end gap-1.5 pt-4">
          {daily.map((d) => {
            const pct = Math.max(4, Math.round((d.revenue / maxRev) * 100));
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                <div className="relative w-full flex items-end justify-center h-36">
                  <div
                    className="w-full max-w-[28px] rounded-t-md bg-brand/85 group-hover:bg-brand transition-all"
                    style={{ height: `${pct}%` }}
                    title={`${d.date}: ${formatMoney(d.revenue, symbol)} (${d.count} bills)`}
                  />
                </div>
                <span className="text-[10px] text-foreground-muted tabular">
                  {d.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold">Payment Mix & Top Items</h3>
        <div className="space-y-2.5">
          {paymentMix.length === 0 ? (
            <p className="text-xs text-foreground-muted">No sales recorded yet.</p>
          ) : (
            paymentMix.map((p) => {
              const pct = Math.round((p.total / totalPay) * 100);
              return (
                <div key={p.method} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{p.method}</span>
                    <span className="tabular text-foreground-muted">
                      {formatMoney(p.total, symbol)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-border-subtle pt-3 space-y-2">
          <p className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">
            Top Products
          </p>
          {topProducts.slice(0, 4).map((tp) => (
            <div key={tp.name} className="flex justify-between text-xs">
              <span className="truncate pr-2">{tp.name}</span>
              <span className="tabular font-semibold shrink-0">{formatMoney(tp.revenue, symbol)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

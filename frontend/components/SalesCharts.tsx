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
  const total14d = daily.reduce((s, d) => s + d.revenue, 0);
  const totalPay = Math.max(1, paymentMix.reduce((s, p) => s + p.total, 0));

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <Card className="lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">14-Day Revenue Trend</h3>
            <p className="text-xs text-foreground-muted">
              14-day total: <strong className="text-foreground tabular">{formatMoney(total14d, symbol)}</strong>
            </p>
          </div>
          <span className="text-xs text-foreground-muted">
            Peak: <span className="tabular font-semibold">{formatMoney(daily.some((d) => d.revenue > 0) ? maxRev : 0, symbol)}</span>
          </span>
        </div>
        <div className="h-48 flex items-end gap-1.5 pt-4">
          {daily.map((d) => {
            const hasSales = d.revenue > 0;
            const pct = hasSales ? Math.max(10, Math.round((d.revenue / maxRev) * 100)) : 4;
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                <div className="relative w-full flex flex-col items-center justify-end h-36">
                  {hasSales && (
                    <span className="mb-1 text-[10px] font-semibold tabular text-brand">
                      {formatMoney(d.revenue, symbol).replace(/\.00$/, '')}
                    </span>
                  )}
                  <div
                    className={`w-full max-w-[28px] rounded-t-md transition-all ${
                      hasSales ? 'bg-brand opacity-90 group-hover:opacity-100' : 'bg-border'
                    }`}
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
          {topProducts.length === 0 ? (
            <p className="text-xs text-foreground-muted">No items sold yet.</p>
          ) : (
            topProducts.slice(0, 4).map((tp) => (
              <div key={tp.name} className="flex justify-between text-xs">
                <span className="truncate pr-2">{tp.name}</span>
                <span className="tabular font-semibold shrink-0">{formatMoney(tp.revenue, symbol)}</span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

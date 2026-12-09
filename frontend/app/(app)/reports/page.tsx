'use client';
import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Mail, Send } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';
import { useReportsCompare, useReportsOverview } from '@/hooks/useReports';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ToastProvider';

export default function ReportsPage() {
  const { shop } = useAuth();
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);

  const overview = useReportsOverview(from, to);
  const compare = useReportsCompare(from, to);
  const gstr1Query = useQuery({
    queryKey: queryKeys.gstr1(from, to),
    queryFn: () =>
      api<{
        rows: Array<{
          invoiceNumber: string;
          date: string;
          gstType: string;
          hsnCode: string;
          itemName: string;
          taxRate: number;
          taxableValue: number;
          totalTax: number;
          invoiceValue: number;
        }>;
      }>(`/reports/gstr1?from=${from}&to=${to}`),
  });

  const emailQuery = useQuery({
    queryKey: queryKeys.emailReports,
    queryFn: () =>
      api<{
        smtpHost: string;
        smtpPort: number;
        smtpUser: string;
        reportEmailTo: string;
        reportSchedule: string;
      }>('/email-reports'),
  });

  const [emailTo, setEmailTo] = useState('');
  const [schedule, setSchedule] = useState('off');

  useEffect(() => {
    if (emailQuery.data) {
      setEmailTo(emailQuery.data.reportEmailTo || '');
      setSchedule(emailQuery.data.reportSchedule || 'off');
    }
  }, [emailQuery.data]);

  const s = overview.data?.summary;
  const daily = overview.data?.daily || [];
  const maxRev = Math.max(1, ...daily.map((d) => d.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports & Tax Compliance</h1>
          <p className="text-sm text-foreground-muted">
            Period comparisons, GSTR-1 exports, tax summaries, and scheduled email digests
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/reports/gstr1.csv?from=${from}&to=${to}`}>
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              GSTR-1 CSV
            </Button>
          </a>
          <a href={`/api/reports/tax-summary.csv?from=${from}&to=${to}`}>
            <Button variant="secondary" size="sm">
              <Download className="h-3.5 w-3.5" />
              Tax Summary CSV
            </Button>
          </a>
        </div>
      </div>

      <Card className="flex flex-wrap items-end gap-4">
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        {compare.data && (
          <div className="flex flex-wrap gap-2 pb-1">
            <Badge tone={compare.data.deltas.revenuePct >= 0 ? 'success' : 'danger'}>
              Revenue: {compare.data.deltas.revenuePct >= 0 ? '+' : ''}
              {compare.data.deltas.revenuePct}% vs prev
            </Badge>
            <Badge tone={compare.data.deltas.profitPct >= 0 ? 'success' : 'danger'}>
              Profit: {compare.data.deltas.profitPct >= 0 ? '+' : ''}
              {compare.data.deltas.profitPct}% vs prev
            </Badge>
          </div>
        )}
      </Card>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs text-foreground-muted">Revenue</p>
          <p className="num-xl mt-1">{formatMoney(s?.revenue ?? 0, sym)}</p>
          <p className="text-xs text-foreground-muted mt-1">{s?.invoiceCount ?? 0} invoices</p>
        </Card>
        <Card>
          <p className="text-xs text-foreground-muted">Gross Profit</p>
          <p className="num-xl mt-1 text-brand">{formatMoney(s?.grossProfit ?? 0, sym)}</p>
          <p className="text-xs text-foreground-muted mt-1">COGS: {formatMoney(s?.cogs ?? 0, sym)}</p>
        </Card>
        <Card>
          <p className="text-xs text-foreground-muted">Tax Collected</p>
          <p className="num-xl mt-1">{formatMoney(s?.tax ?? 0, sym)}</p>
          <p className="text-xs text-foreground-muted mt-1">Discounts: {formatMoney(s?.discounts ?? 0, sym)}</p>
        </Card>
        <Card>
          <p className="text-xs text-foreground-muted">Avg Order Value</p>
          <p className="num-xl mt-1">{formatMoney(s?.avgOrderValue ?? 0, sym)}</p>
          <p className="text-xs text-foreground-muted mt-1">Refunds: {formatMoney(s?.refunds ?? 0, sym)}</p>
        </Card>
      </div>

      {/* ReportsCharts */}
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">Daily Revenue Breakdown</h2>
        <div className="h-44 flex items-end gap-1.5 pt-4 overflow-x-auto">
          {daily.map((d) => (
            <div key={d.date} className="flex-1 min-w-[16px] flex flex-col items-center gap-1">
              <div className="w-full h-32 flex items-end justify-center">
                <div
                  className={`w-full max-w-[24px] rounded-t ${
                    d.revenue > 0 ? 'bg-brand opacity-90 hover:opacity-100' : 'bg-border'
                  }`}
                  style={{ height: `${Math.max(4, (d.revenue / maxRev) * 100)}%` }}
                  title={`${d.date}: ${formatMoney(d.revenue, sym)}`}
                />
              </div>
              <span className="text-[10px] text-foreground-muted tabular">{d.date.slice(5)}</span>
            </div>
          ))}
          {daily.length === 0 && (
            <p className="text-sm text-foreground-muted m-auto">No sales in selected date range.</p>
          )}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">GSTR-1 Line Preview ({gstr1Query.data?.rows.length ?? 0})</h2>
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-foreground-muted">
                <th className="py-2 pr-3">Invoice</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">HSN</th>
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3 text-right">Taxable</th>
                <th className="py-2 pr-3 text-right">Tax</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {(gstr1Query.data?.rows || []).slice(0, 25).map((r, idx) => (
                <tr key={`${r.invoiceNumber}-${idx}`}>
                  <td className="py-2 pr-3 font-mono">{r.invoiceNumber}</td>
                  <td className="py-2 pr-3">{r.gstType}</td>
                  <td className="py-2 pr-3 font-mono">{r.hsnCode || '-'}</td>
                  <td className="py-2 pr-3">{r.itemName}</td>
                  <td className="py-2 pr-3 text-right tabular">{formatMoney(r.taxableValue, sym)}</td>
                  <td className="py-2 pr-3 text-right tabular">{formatMoney(r.totalTax, sym)}</td>
                  <td className="py-2 text-right tabular font-semibold">{formatMoney(r.invoiceValue, sym)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Mail className="h-4 w-4 text-brand" />
          Scheduled Email Reports
        </div>
        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <Input
            label="Recipient Email"
            placeholder={emailQuery.data?.reportEmailTo || 'owner@store.com'}
            value={emailTo}
            onChange={(e) => setEmailTo(e.target.value)}
          />
          <div className="space-y-1">
            <label className="block text-xs font-medium text-foreground-muted">Schedule</label>
            <select
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="off">Off</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await api('/email-reports', {
                    method: 'PUT',
                    body: { reportEmailTo: emailTo || emailQuery.data?.reportEmailTo, reportSchedule: schedule },
                  });
                  toast('Email report schedule saved', 'success');
                } catch (err) {
                  toast(describeApiError(err), 'error');
                }
              }}
            >
              Save
            </Button>
            <Button
              onClick={async () => {
                try {
                  const res = await api<{ sent: boolean; reason?: string }>('/email-reports/send-now', {
                    method: 'POST',
                  });
                  toast(res.sent ? 'Report email sent' : res.reason || 'Not sent', res.sent ? 'success' : 'info');
                } catch (err) {
                  toast(describeApiError(err), 'error');
                }
              }}
            >
              <Send className="h-3.5 w-3.5" />
              Send Now
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

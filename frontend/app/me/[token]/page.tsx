'use client';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Award, Megaphone, Receipt, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

interface PortalData {
  customer: {
    name: string;
    phone: string;
    loyaltyPoints: number;
    totalSpent: number;
    totalDue: number;
    creditBalance: number;
  };
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    total: number;
    status: string;
    createdAt: string;
    items: Array<{ id: string; name: string; quantity: number; lineTotal: number }>;
  }>;
  announcements: Array<{ id: string; title: string; body: string; createdAt: string }>;
  shop: { shopName: string; tagline: string; phone: string; currencySymbol: string } | null;
}

export default function CustomerPortalPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<PortalData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params?.token) return;
    api<PortalData>(`/public/customer/${params.token}`)
      .then(setData)
      .catch((err) => setError(err.message || 'Portal link unavailable'));
  }, [params?.token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full text-center space-y-2">
          <h1 className="text-lg font-bold text-danger">Link Unavailable</h1>
          <p className="text-sm text-foreground-muted">{error}</p>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-foreground-muted">
        Loading your portal...
      </div>
    );
  }

  const sym = data.shop?.currencySymbol || '₹';

  return (
    <div className="min-h-screen bg-background text-foreground p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">{data.shop?.shopName || 'NodeDR POS'}</h1>
            <p className="text-sm text-foreground-muted">
              Member Portal • {data.customer.name} ({data.customer.phone})
            </p>
          </div>
          <Badge tone="brand">Verified Member</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-foreground-muted">
              <Award className="h-4 w-4 text-brand" />
              Loyalty Points
            </div>
            <p className="num-xl">{data.customer.loyaltyPoints}</p>
          </Card>
          <Card className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-foreground-muted">
              <Wallet className="h-4 w-4 text-success" />
              Store Credit
            </div>
            <p className="num-xl">{formatMoney(data.customer.creditBalance, sym)}</p>
          </Card>
          <Card className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-foreground-muted">
              <Receipt className="h-4 w-4 text-warning" />
              Outstanding Due
            </div>
            <p className="num-xl">{formatMoney(data.customer.totalDue, sym)}</p>
          </Card>
        </div>

        {data.announcements.length > 0 && (
          <Card className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Megaphone className="h-4 w-4 text-brand" />
              Store Announcements
            </div>
            <div className="space-y-2">
              {data.announcements.map((a) => (
                <div key={a.id} className="rounded-xl bg-surface-muted p-3">
                  <p className="text-sm font-semibold">{a.title}</p>
                  <p className="text-xs text-foreground-muted mt-0.5">{a.body}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Recent Receipts</h2>
          {data.invoices.length === 0 ? (
            <p className="text-sm text-foreground-muted">No invoices yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {data.invoices.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold font-mono">{inv.invoiceNumber}</p>
                    <p className="text-xs text-foreground-muted">{formatDateTime(inv.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold tabular">{formatMoney(inv.total, sym)}</p>
                    <Badge tone={inv.status === 'PAID' ? 'success' : 'warning'}>{inv.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

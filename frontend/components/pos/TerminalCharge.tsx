'use client';
import React, { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, Loader2 } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';

export function TerminalCharge({
  amount,
  onPaid,
}: {
  amount: number;
  onPaid: (terminalPaymentId: string) => void;
}) {
  const { toast } = useToast();
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('IDLE');

  useEffect(() => {
    setChargeId(null);
    setStatus('IDLE');
  }, [amount]);

  useEffect(() => {
    if (!chargeId || status !== 'PENDING') return;
    const t = setInterval(async () => {
      try {
        const res = await api<{ charge: { id: string; status: string } }>(
          `/payments/terminal/status/${chargeId}`
        );
        setStatus(res.charge.status);
        if (res.charge.status === 'PAID') {
          onPaid(res.charge.id);
        }
      } catch {
        // ignore poll error
      }
    }, 1000);
    return () => clearInterval(t);
  }, [chargeId, status, onPaid]);

  const startCharge = async () => {
    try {
      const res = await api<{ charge: { id: string; status: string } }>('/payments/terminal/charge', {
        method: 'POST',
        body: { amount },
      });
      setChargeId(res.charge.id);
      setStatus(res.charge.status);
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const cancel = async () => {
    if (!chargeId) return;
    await api(`/payments/terminal/cancel/${chargeId}`, { method: 'POST' }).catch(() => {});
    setStatus('CANCELLED');
    setChargeId(null);
  };

  return (
    <div className="rounded-xl border border-border bg-surface-muted p-3 space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <CreditCard className="h-4 w-4 text-brand" />
          Card Terminal
        </span>
        {status === 'PAID' && (
          <span className="flex items-center gap-1 text-success">
            <CheckCircle2 className="h-3.5 w-3.5" /> Approved
          </span>
        )}
      </div>

      {amount <= 0 ? (
        <p className="text-xs text-foreground-muted">Add items to cart to charge card terminal.</p>
      ) : status === 'IDLE' || status === 'CANCELLED' ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" className="flex-1" onClick={startCharge}>
            Send {amount.toFixed(2)} to Terminal
          </Button>
        </div>
      ) : status === 'PENDING' ? (
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs text-foreground-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
            Waiting for tap/swipe...
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : null}
    </div>
  );
}

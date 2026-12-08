'use client';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Lock, Unlock } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ToastProvider';

interface ShiftData {
  id: string;
  openingFloat: number;
  status: string;
  openedAt: string;
  movements: Array<{ id: string; type: string; amount: number; reason: string; createdAt: string }>;
  invoices: Array<{ id: string; total: number; paymentMethod: string; paidAmount: number; changeAmount: number }>;
}

export function ShiftModal({
  open,
  onClose,
  symbol = '₹',
}: {
  open: boolean;
  onClose: () => void;
  symbol?: string;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [openingFloat, setOpeningFloat] = useState(0);
  const [closingFloat, setClosingFloat] = useState('');
  const [moveType, setMoveType] = useState<'IN' | 'OUT'>('IN');
  const [moveAmt, setMoveAmt] = useState(0);
  const [moveReason, setMoveReason] = useState('');

  const shiftQuery = useQuery({
    queryKey: queryKeys.shiftCurrent,
    queryFn: () => api<{ shift: ShiftData | null }>('/shifts/current'),
    enabled: open,
  });

  const shift = shiftQuery.data?.shift;

  const openShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/shifts/open', { method: 'POST', body: { openingFloat } });
      qc.invalidateQueries({ queryKey: queryKeys.shiftCurrent });
      toast('Shift opened', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const addMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/shifts/movement', {
        method: 'POST',
        body: { type: moveType, amount: moveAmt, reason: moveReason },
      });
      setMoveAmt(0);
      setMoveReason('');
      qc.invalidateQueries({ queryKey: queryKeys.shiftCurrent });
      toast('Cash movement recorded', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  const closeShift = async () => {
    try {
      const res = await api<{ shift: { expectedCash: number; variance: number } }>('/shifts/close', {
        method: 'POST',
        body: { closingFloat: closingFloat === '' ? undefined : Number(closingFloat) },
      });
      qc.invalidateQueries({ queryKey: queryKeys.shiftCurrent });
      toast(
        `Shift closed. Expected: ${formatMoney(res.shift.expectedCash, symbol)}, Variance: ${formatMoney(
          res.shift.variance,
          symbol
        )}`,
        'info'
      );
      onClose();
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Register Shift & Cash Drawer">
      {!shift ? (
        <form onSubmit={openShift} className="space-y-4">
          <p className="text-sm text-foreground-muted">
            No active register shift. Enter opening cash float to start tracking drawer movements.
          </p>
          <Input
            label={`Opening Cash Float (${symbol})`}
            type="number"
            min={0}
            step="0.01"
            value={openingFloat}
            onChange={(e) => setOpeningFloat(Number(e.target.value) || 0)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">
              <Unlock className="h-4 w-4" />
              Open Shift
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface-muted p-3 flex items-center justify-between text-xs">
            <div>
              <Badge tone="success">Shift Open</Badge>
              <p className="text-foreground-muted mt-1">Opened: {formatDateTime(shift.openedAt)}</p>
            </div>
            <div className="text-right">
              <p className="text-foreground-muted">Opening Float</p>
              <p className="text-sm font-bold tabular">{formatMoney(shift.openingFloat, symbol)}</p>
            </div>
          </div>

          <form onSubmit={addMovement} className="space-y-2 border-t border-border-subtle pt-3">
            <p className="text-xs font-semibold">Cash Drawer Movement</p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={moveType}
                onChange={(e) => setMoveType(e.target.value as 'IN' | 'OUT')}
                className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs"
              >
                <option value="IN">Cash In (+)</option>
                <option value="OUT">Cash Out (-)</option>
              </select>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                placeholder="Amount"
                value={moveAmt || ''}
                onChange={(e) => setMoveAmt(Number(e.target.value) || 0)}
              />
              <Input
                placeholder="Reason"
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
              />
            </div>
            <div className="flex justify-between items-center">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await api('/print/drawer', { method: 'POST' });
                  toast('Cash drawer kick pulse generated', 'info');
                }}
              >
                <Banknote className="h-3.5 w-3.5" />
                Kick Drawer
              </Button>
              <Button type="submit" size="sm" variant="secondary">
                Record Movement
              </Button>
            </div>
          </form>

          {shift.movements.length > 0 && (
            <div className="max-h-32 overflow-y-auto space-y-1 text-xs">
              {shift.movements.map((m) => (
                <div key={m.id} className="flex justify-between rounded bg-surface-muted/70 px-2.5 py-1.5">
                  <span>
                    <strong>{m.type}</strong> {m.reason ? `• ${m.reason}` : ''}
                  </span>
                  <span className="tabular font-semibold">{formatMoney(m.amount, symbol)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border-subtle pt-3 space-y-3">
            <Input
              label={`Counted Closing Cash (${symbol})`}
              type="number"
              step="0.01"
              placeholder="Leave blank to match expected cash"
              value={closingFloat}
              onChange={(e) => setClosingFloat(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Keep Open
              </Button>
              <Button type="button" variant="danger" onClick={closeShift}>
                <Lock className="h-4 w-4" />
                Close Shift
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

'use client';
import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function UpiQr({
  amount,
  note = 'POS Payment',
  onQrReady,
}: {
  amount: number;
  note?: string;
  onQrReady?: (dataUrl: string) => void;
}) {
  const [qr, setQr] = useState<string>('');
  const [upiId, setUpiId] = useState<string>('');

  useEffect(() => {
    if (amount <= 0) {
      setQr('');
      return;
    }
    api<{ qrDataUrl: string; upiId: string }>(
      `/payments/upi?amount=${encodeURIComponent(amount)}&note=${encodeURIComponent(note)}`
    )
      .then((res) => {
        setQr(res.qrDataUrl);
        setUpiId(res.upiId);
        onQrReady?.(res.qrDataUrl);
      })
      .catch(() => {});
  }, [amount, note, onQrReady]);

  if (!qr) return null;

  return (
    <div className="rounded-xl border border-border bg-white p-3 text-center space-y-1.5">
      <img src={qr} alt="UPI QR" className="h-36 w-36 mx-auto" />
      <p className="text-xs font-semibold text-[#17251d]">UPI: {upiId}</p>
    </div>
  );
}

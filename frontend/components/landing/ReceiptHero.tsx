'use client';
import React from 'react';

const SAMPLE_LINES = [
  { name: 'Organic Assam Tea 250g', qty: '2 × ₹199.00', total: '₹398.00' },
  { name: 'Cold-Pressed Groundnut Oil 1L', qty: '1 × ₹340.00', total: '₹340.00' },
  { name: 'Himalayan Rock Salt 500g', qty: '1 × ₹65.00', total: '₹65.00' },
];

export function ReceiptHero() {
  return (
    <div className="tile-dark rounded-3xl p-6 sm:p-8 shadow-[var(--shadow-float)] relative overflow-hidden">
      <div className="absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#3d9a69]/20 blur-2xl" />
      <div
        className="mx-auto max-w-sm rounded-2xl p-6 shadow-xl font-mono text-xs"
        style={{
          backgroundColor: 'var(--receipt-paper)',
          color: 'var(--receipt-ink)',
        }}
      >
        <div className="text-center border-b border-dashed pb-3" style={{ borderColor: 'var(--receipt-ink-muted)' }}>
          <p className="text-sm font-bold tracking-tight">NODEDR RETAIL MART</p>
          <p className="text-[11px]" style={{ color: 'var(--receipt-ink-muted)' }}>
            GSTIN: 29AAACN1234F1Z5 • Counter #01
          </p>
          <p className="text-[11px]" style={{ color: 'var(--receipt-ink-muted)' }}>
            INV-20261207-A9F2 • UPI PAID
          </p>
        </div>

        <div className="py-3 space-y-2 border-b border-dashed" style={{ borderColor: 'var(--receipt-ink-muted)' }}>
          {SAMPLE_LINES.map((line, i) => (
            <div key={line.name} className="rise" style={{ '--i': i } as React.CSSProperties}>
              <div className="flex justify-between font-semibold">
                <span className="truncate pr-2">{line.name}</span>
                <span className="tabular shrink-0">{line.total}</span>
              </div>
              <div className="text-[11px]" style={{ color: 'var(--receipt-ink-muted)' }}>
                {line.qty}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 space-y-1">
          <div className="flex justify-between text-[11px]" style={{ color: 'var(--receipt-ink-muted)' }}>
            <span>CGST + SGST (incl.)</span>
            <span className="tabular">₹38.24</span>
          </div>
          <div className="flex justify-between text-base font-bold pt-1">
            <span>TOTAL</span>
            <span className="tabular">₹803.00</span>
          </div>
          <p className="pt-3 text-center text-[10px]" style={{ color: 'var(--receipt-ink-muted)' }}>
            +8 Loyalty Points Earned • Thank you!
          </p>
        </div>
      </div>
    </div>
  );
}

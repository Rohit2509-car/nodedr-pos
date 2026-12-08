'use client';
import React from 'react';
import { Download, Printer, Usb } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { printHtmlInHiddenIframe } from '@/lib/print';
import { formatDateTime, formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import type { Invoice, ShopSettings } from '@/lib/types';

export function ReceiptActions({
  invoice,
  shop,
}: {
  invoice: Invoice;
  shop?: Partial<ShopSettings> | null;
}) {
  const { toast } = useToast();
  const sym = shop?.currencySymbol || '₹';

  const handleBrowserPrint = () => {
    const rows = invoice.items
      .map(
        (it) =>
          `<tr><td>${it.name}<br/><small>${it.quantity} × ${it.unitPrice.toFixed(2)}</small></td><td style="text-align:right">${formatMoney(
            it.lineTotal,
            sym
          )}</td></tr>`
      )
      .join('');

    const html = `<!doctype html><html><body style="font-family:monospace;width:${
      shop?.receiptWidthMm || 80
    }mm;margin:0 auto;padding:8px;font-size:12px;">
      <div style="text-align:center;border-bottom:1px dashed #333;padding-bottom:6px;">
        <strong>${shop?.shopName || 'NodeDR POS'}</strong><br/>
        <small>${invoice.invoiceNumber} • ${formatDateTime(invoice.createdAt)}</small>
      </div>
      <table style="width:100%;margin:8px 0;">${rows}</table>
      <div style="border-top:1px dashed #333;padding-top:6px;">
        <div style="display:flex;justify-content:space-between;"><strong>TOTAL</strong><strong>${formatMoney(
          invoice.total,
          sym
        )}</strong></div>
        <div style="display:flex;justify-content:space-between;"><small>Paid (${invoice.paymentMethod})</small><small>${formatMoney(
          invoice.paidAmount,
          sym
        )}</small></div>
      </div>
      <p style="text-align:center;margin-top:10px;font-size:11px;">${shop?.receiptFooter || 'Thank you!'}</p>
    </body></html>`;
    printHtmlInHiddenIframe(html);
  };

  const handleUsbPrint = async () => {
    try {
      const res = await api<{ ok: boolean }>(`/print/${invoice.id}/usb`, { method: 'POST' });
      if (res.ok) toast('ESC/POS receipt payload prepared for USB printer', 'success');
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="secondary" onClick={handleBrowserPrint}>
        <Printer className="h-3.5 w-3.5" />
        Print Receipt
      </Button>
      <a href={`/api/print/${invoice.id}/pdf`} target="_blank" rel="noreferrer">
        <Button type="button" size="sm" variant="secondary">
          <Download className="h-3.5 w-3.5" />
          PDF
        </Button>
      </a>
      <Button type="button" size="sm" variant="secondary" onClick={handleUsbPrint}>
        <Usb className="h-3.5 w-3.5" />
        ESC/POS
      </Button>
    </div>
  );
}

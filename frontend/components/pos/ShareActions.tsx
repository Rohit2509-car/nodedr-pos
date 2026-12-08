'use client';
import React from 'react';
import { Copy, Share2 } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';

export function ShareActions({ invoiceId }: { invoiceId: string }) {
  const { toast } = useToast();

  const share = async (viaWhatsApp: boolean) => {
    try {
      const res = await api<{ whatsappText: string; receiptPath: string; phone: string }>(
        `/payments/share/${invoiceId}`
      );
      const url = `${window.location.origin}${res.receiptPath}`;
      if (viaWhatsApp) {
        const msg = encodeURIComponent(`${res.whatsappText} ${url}`);
        const phone = res.phone.replace(/\D/g, '');
        window.open(`https://wa.me/${phone}?text=${msg}`, '_blank', 'noopener');
      } else {
        await navigator.clipboard?.writeText(url);
        toast('Receipt link copied to clipboard', 'success');
      }
    } catch (err) {
      toast(describeApiError(err), 'error');
    }
  };

  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" variant="secondary" onClick={() => share(false)}>
        <Copy className="h-3.5 w-3.5" />
        Copy Link
      </Button>
      <Button type="button" size="sm" variant="secondary" onClick={() => share(true)}>
        <Share2 className="h-3.5 w-3.5" />
        WhatsApp
      </Button>
    </div>
  );
}

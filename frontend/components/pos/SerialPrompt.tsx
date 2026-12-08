'use client';
import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function SerialPrompt({
  open,
  productName,
  quantity,
  initialSerials,
  onClose,
  onSave,
}: {
  open: boolean;
  productName: string;
  quantity: number;
  initialSerials: string[];
  onClose: () => void;
  onSave: (serials: string[]) => void;
}) {
  const count = Math.max(1, Math.round(quantity));
  const [values, setValues] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setValues(Array.from({ length: count }, (_, i) => initialSerials[i] || ''));
  }, [open, count, initialSerials]);

  return (
    <Modal open={open} onClose={onClose} title={`Serial / IMEI Numbers — ${productName}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned = values.map((v) => v.trim()).filter(Boolean);
          if (cleaned.length !== count) return;
          onSave(cleaned);
          onClose();
        }}
        className="space-y-3"
      >
        <p className="text-xs text-foreground-muted">
          Enter {count} unique serial or IMEI number(s) for warranty tracking.
        </p>
        {values.map((val, idx) => (
          <Input
            key={idx}
            label={`Unit #${idx + 1}`}
            required
            value={val}
            onChange={(e) => {
              const next = [...values];
              next[idx] = e.target.value;
              setValues(next);
            }}
          />
        ))}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save Serials</Button>
        </div>
      </form>
    </Modal>
  );
}

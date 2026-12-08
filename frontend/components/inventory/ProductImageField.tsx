'use client';
import React from 'react';
import { ImagePlus, X } from 'lucide-react';
import { getProductImageSrc } from '@/lib/productImage';

export function ProductImageField({
  existingPath,
  dataUrl,
  onChange,
}: {
  existingPath?: string;
  dataUrl: string;
  onChange: (nextDataUrl: string) => void;
}) {
  const preview = dataUrl || getProductImageSrc(existingPath);

  return (
    <div className="flex items-center gap-3">
      {preview ? (
        <div className="relative h-12 w-12 rounded-lg overflow-hidden border border-border">
          <img src={preview} alt="Product" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white"
            title="Clear image"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-border text-foreground-muted">
          <ImagePlus className="h-4 w-4" />
        </div>
      )}

      <label className="cursor-pointer rounded-lg border border-border-subtle bg-surface-muted px-3 py-1.5 text-xs font-medium hover:bg-brand-soft">
        Upload Image
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => onChange(String(reader.result || ''));
            reader.readAsDataURL(f);
          }}
        />
      </label>
    </div>
  );
}

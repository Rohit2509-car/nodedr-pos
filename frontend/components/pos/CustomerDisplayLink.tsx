'use client';
import React from 'react';
import { Monitor } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function CustomerDisplayLink() {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => window.open('/display', '_blank', 'noopener')}
    >
      <Monitor className="h-3.5 w-3.5" />
      Customer Display
    </Button>
  );
}

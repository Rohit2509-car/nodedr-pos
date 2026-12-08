'use client';
import React from 'react';
import { CheckCircle2, ArrowUpCircle } from 'lucide-react';
import { useUpdate } from '@/hooks/useUpdate';
import { Badge } from '@/components/ui/Badge';

export function UpdateBanner() {
  const { data } = useUpdate();
  if (!data) return null;

  return (
    <Badge tone={data.updateAvailable ? 'warning' : 'success'}>
      {data.updateAvailable ? (
        <>
          <ArrowUpCircle className="h-3.5 w-3.5" />
          v{data.latestVersion} available (current v{data.currentVersion})
        </>
      ) : (
        <>
          <CheckCircle2 className="h-3.5 w-3.5" />
          v{data.currentVersion} Up to date
        </>
      )}
    </Badge>
  );
}

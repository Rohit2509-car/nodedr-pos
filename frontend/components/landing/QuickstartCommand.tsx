'use client';
import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

export function QuickstartCommand() {
  const cmd = 'npx create-nodedr-pos@latest';
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard?.writeText(cmd).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-sm">
      <Terminal className="h-4 w-4 text-brand shrink-0" />
      <code className="font-mono text-xs sm:text-sm text-foreground">{cmd}</code>
      <button
        type="button"
        onClick={copy}
        className="rounded-md p-1 text-foreground-muted hover:bg-surface-muted hover:text-foreground"
        title="Copy command"
      >
        {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

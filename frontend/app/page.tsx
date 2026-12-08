'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, ShieldCheck, Zap, Layers, Printer } from 'lucide-react';
import { useAuthStatus } from '@/hooks/useAuth';
import { HomeAuthRedirect } from '@/components/landing/HomeAuthRedirect';
import { ReceiptHero } from '@/components/landing/ReceiptHero';
import { QuickstartCommand } from '@/components/landing/QuickstartCommand';
import { ThemeToggle } from '@/components/ThemeProvider';
import { LanguageToggle } from '@/components/I18nProvider';
import { Button } from '@/components/ui/Button';

const FAQS = [
  {
    q: 'Does NodeDR POS work offline on a local counter PC?',
    a: 'Yes. It runs directly on SQLite with WAL mode and zero external cloud dependencies during checkout.',
  },
  {
    q: 'Does it support GST, HSN/SAC codes, and Spain VERI*FACTU?',
    a: 'Yes. Built-in tax-inclusive/exclusive pricing, GSTR-1 CSV exports, HSN/SAC master search, and hash-chained VERI*FACTU AEAT records.',
  },
  {
    q: 'Can AI agents or WooCommerce/Shopify connect to my store?',
    a: 'Yes. Scoped API keys unlock both the /api/external REST API and the built-in MCP HTTP endpoint at /mcp.',
  },
];

export default function LandingPage() {
  const status = useAuthStatus();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const onboarded = status.data?.onboarded === true;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <HomeAuthRedirect />
      <header className="border-b border-border-subtle bg-surface/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft">
              <img src="/logo.png" alt="NodeDR POS" className="h-7 w-7 object-contain" />
            </div>
            <span className="font-semibold text-base tracking-tight">NodeDR POS</span>
            <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand">
              v1.7.0
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <LanguageToggle />
            <ThemeToggle />
            <Link href={onboarded ? '/login' : '/onboarding'}>
              <Button size="sm">
                {onboarded ? 'Staff Sign In' : 'Launch Setup'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-20">
        <section className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
              Offline-first SQLite POS • Multi-Branch • MCP Ready
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Calm, instant retail billing built for real counters.
            </h1>
            <p className="text-base text-foreground-muted max-w-xl">
              Barcode & camera scanning, weighed scales, UPI QR, card terminals, customer udhaar & loyalty, serial warranties, and multi-branch sync in one crisp workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={onboarded ? '/login' : '/onboarding'}>
                <Button size="lg">
                  {onboarded ? 'Open Counter Sign In' : 'Start 3-Step Store Setup'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/display">
                <Button variant="secondary" size="lg">
                  Customer Display
                </Button>
              </Link>
            </div>
            <div>
              <QuickstartCommand />
            </div>
          </div>

          <ReceiptHero />
        </section>

        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Zap, title: 'Sub-second Checkout', desc: 'USB barcode bursts, Web Serial scales, and server-verified totals.' },
            { icon: Printer, title: 'Receipts & Labels', desc: 'PDFKit A4 invoices, 80mm thermal ESC/POS, and Code-128 shelf labels.' },
            { icon: Layers, title: 'Full Backoffice', desc: 'Purchase orders, supplier reorders, shifts, GSTR-1, and branch hub.' },
            { icon: ShieldCheck, title: 'Compliance Ready', desc: 'Role permissions, password-confirmed returns, and VERI*FACTU chain.' },
          ].map((f, i) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="card-surface p-5 space-y-2 rise"
                style={{ '--i': i } as React.CSSProperties}
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-sm">{f.title}</h3>
                <p className="text-xs text-foreground-muted">{f.desc}</p>
              </div>
            );
          })}
        </section>

        <section className="max-w-2xl mx-auto space-y-3">
          <h2 className="text-xl font-semibold text-center mb-4">Frequently Asked Questions</h2>
          {FAQS.map((item, idx) => (
            <div key={item.q} className="card-surface overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 text-foreground-muted transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-sm text-foreground-muted border-t border-border-subtle pt-3">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}

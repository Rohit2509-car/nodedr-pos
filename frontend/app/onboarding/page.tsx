'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Store, UserPlus, ArrowRight } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { useAuthStatus } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/queryKeys';
import { REGIONS } from '@/lib/region';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';

type Step = 'account' | 'company' | 'done';

export default function OnboardingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const statusQuery = useAuthStatus();
  const [step, setStep] = useState<Step>('account');
  const [loading, setLoading] = useState(false);

  // Step 1: Account
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Step 2: Company
  const [shopName, setShopName] = useState('NodeDR Retail Store');
  const [phone, setPhone] = useState('');
  const [regionCode, setRegionCode] = useState('IN');
  const [gstin, setGstin] = useState('');
  const [upiId, setUpiId] = useState('');

  const handleAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/auth/register', {
        method: 'POST',
        body: { name, email, password },
      });
      setStep('company');
    } catch (err) {
      toast(describeApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const region = REGIONS.find((r) => r.code === regionCode) || REGIONS[0];
      await api('/settings', {
        method: 'POST',
        body: {
          shopName,
          phone,
          country: region.code,
          currency: region.currency,
          taxMode: region.taxMode,
          gstin,
          upiId,
          onboarded: true,
        },
      });
      await qc.invalidateQueries({ queryKey: queryKeys.authStatus });
      await qc.invalidateQueries({ queryKey: queryKeys.authMe });
      setStep('done');
    } catch (err) {
      toast(describeApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
            <img src="/logo.png" alt="NodeDR POS" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Welcome to NodeDR POS</h1>
            <p className="text-xs text-foreground-muted">First-run store setup wizard</p>
          </div>
        </div>

        {statusQuery.isError && (
          <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs text-danger">
            {describeApiError(statusQuery.error)}
          </div>
        )}

        {/* Step Pills */}
        <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
          {(['account', 'company', 'done'] as Step[]).map((s, idx) => (
            <div
              key={s}
              className={`rounded-lg px-3 py-2 text-center border ${
                step === s
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-border-subtle bg-surface-muted text-foreground-muted'
              }`}
            >
              {idx + 1}. {s === 'account' ? 'Admin' : s === 'company' ? 'Store' : 'Ready'}
            </div>
          ))}
        </div>

        {step === 'account' && (
          <form onSubmit={handleAccount} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserPlus className="h-4 w-4 text-brand" />
              <span>Create Store Owner Account</span>
            </div>
            <Input label="Full Name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Sharma" />
            <Input label="Email Address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@store.com" />
            <Input label="Password (min 6 chars)" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Creating account...' : 'Continue to Store Details'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        )}

        {step === 'company' && (
          <form onSubmit={handleCompany} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Store className="h-4 w-4 text-brand" />
              <span>Configure Your Shop Profile</span>
            </div>
            <Input label="Shop Name" required value={shopName} onChange={(e) => setShopName(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 9876543210" />
              <div className="space-y-1">
                <label className="block text-xs font-medium text-foreground-muted">Region / Currency</label>
                <select
                  value={regionCode}
                  onChange={(e) => setRegionCode(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  {REGIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="GSTIN / Tax ID (Optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
              <Input label="UPI ID (Optional)" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="shop@upi" />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Saving store...' : 'Finish Setup'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-5 text-center py-4">
            <CheckCircle2 className="h-12 w-12 text-success mx-auto" />
            <div>
              <h2 className="text-lg font-bold">Store Ready!</h2>
              <p className="text-sm text-foreground-muted mt-1">
                Your POS database, tax engine, and counter terminal are configured.
              </p>
            </div>
            <Button className="w-full" onClick={() => router.replace('/dashboard')}>
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

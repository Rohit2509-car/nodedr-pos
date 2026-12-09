'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { api, describeApiError } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { ShopSettings, User } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import { useI18n } from '@/components/I18nProvider';

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api<{ user: User; shop: Partial<ShopSettings> | null }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      qc.setQueryData(queryKeys.authMe, { user: res.user, shop: res.shop });
      await qc.refetchQueries({ queryKey: queryKeys.authMe });
      router.replace(res.user.role === 'franchisor' ? '/branches' : '/dashboard');
    } catch (err) {
      toast(describeApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
            <img src="/logo.png" alt="NodeDR POS" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <h1 className="text-lg font-bold">{t.auth.loginTitle}</h1>
            <p className="text-xs text-foreground-muted">Enter your staff credentials to start billing</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={t.auth.email}
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="cashier@store.com"
          />
          <Input
            label={t.auth.password}
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" className="w-full" disabled={loading}>
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : t.auth.signIn}
          </Button>
        </form>

        <div className="text-center text-xs text-foreground-muted">
          <Link href="/" className="hover:text-brand underline">
            Back to Home
          </Link>
        </div>
      </Card>
    </div>
  );
}

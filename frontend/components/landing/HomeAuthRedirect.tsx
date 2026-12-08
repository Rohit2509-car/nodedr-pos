'use client';
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useAuthStatus } from '@/hooks/useAuth';

export function HomeAuthRedirect() {
  const router = useRouter();
  const status = useAuthStatus();
  const me = useAuth(status.data?.onboarded === true);

  useEffect(() => {
    if (status.data?.onboarded && me.user) {
      router.replace(me.user.role === 'franchisor' ? '/branches' : '/dashboard');
    }
  }, [status.data, me.user, router]);

  return null;
}

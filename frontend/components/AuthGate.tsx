'use client';
import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, useAuthStatus } from '@/hooks/useAuth';
import { describeApiError } from '@/lib/api';

const PUBLIC_PATHS = ['/', '/login', '/onboarding', '/display'];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith('/me/')) return true;
  return false;
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const skipAll = pathname.startsWith('/me/') || pathname === '/display';
  const publicRoute = isPublicPath(pathname);

  const statusQuery = useAuthStatus();
  const meQuery = useAuth(!skipAll && statusQuery.data?.onboarded === true);

  useEffect(() => {
    if (skipAll) return;
    if (statusQuery.isLoading || statusQuery.isFetching) return;
    if (statusQuery.isError || !statusQuery.data) return;

    const onboarded = statusQuery.data.onboarded === true;

    if (!onboarded) {
      if (pathname !== '/onboarding' && pathname !== '/') {
        router.replace('/onboarding');
      }
      return;
    }

    if (pathname === '/onboarding') {
      router.replace('/login');
      return;
    }

    if (pathname === '/login' && meQuery.user) {
      router.replace(meQuery.user.role === 'franchisor' ? '/branches' : '/dashboard');
      return;
    }

    if (!publicRoute && meQuery.isError && !meQuery.isFetching) {
      router.replace('/login');
    }
  }, [
    skipAll,
    statusQuery.isLoading,
    statusQuery.isFetching,
    statusQuery.isError,
    statusQuery.data,
    meQuery.user,
    meQuery.isError,
    meQuery.isFetching,
    pathname,
    publicRoute,
    router,
  ]);

  if (!skipAll && !publicRoute && (statusQuery.isLoading || meQuery.isLoading || !meQuery.user)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <p className="text-sm text-foreground-muted">Loading workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {statusQuery.isError && !skipAll && (
        <div className="bg-danger text-white px-4 py-2 text-center text-xs font-medium">
          {describeApiError(statusQuery.error)}
        </div>
      )}
      {children}
    </>
  );
}

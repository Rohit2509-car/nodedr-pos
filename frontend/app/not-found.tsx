import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
      <div className="card-surface max-w-md w-full p-8 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">404</p>
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="text-sm text-foreground-muted">
          The page you requested does not exist or has moved.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground"
        >
          Back to NodeDR POS
        </Link>
      </div>
    </div>
  );
}


import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full text-center space-y-4 p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand">404</p>
        <h1 className="text-xl font-bold text-foreground">Page not found</h1>
        <p className="text-sm text-foreground-muted">
          The page you requested does not exist or has moved.
        </p>
        <div className="flex justify-center gap-2 pt-2">
          <Link href="/dashboard">
            <Button>Go to Dashboard</Button>
          </Link>
          <Link href="/">
            <Button variant="secondary">Home</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

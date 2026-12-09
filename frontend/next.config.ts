import path from 'path';
import type { NextConfig } from 'next';

function normalizeBackendUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const isVercel = Boolean(process.env.VERCEL);
const configuredBackend = normalizeBackendUrl(process.env.BACKEND_URL);
const rewriteTarget = configuredBackend || (isVercel ? '' : 'http://localhost:4000');

const nextConfig: NextConfig = {
  output: isVercel ? undefined : 'standalone',
  outputFileTracingRoot: path.resolve(__dirname),
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (!rewriteTarget) {
      return [];
    }
    return [
      {
        source: '/api/:path*',
        destination: `${rewriteTarget}/api/:path*`,
      },
      {
        source: '/mcp',
        destination: `${rewriteTarget}/mcp`,
      },
    ];
  },
};

export default nextConfig;

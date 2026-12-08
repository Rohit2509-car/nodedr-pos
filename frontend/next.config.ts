import type { NextConfig } from 'next';

const explicitBackend = (process.env.BACKEND_URL || '').trim();
const isVercel = Boolean(process.env.VERCEL);
const rewriteTarget = explicitBackend || (isVercel ? '' : 'http://localhost:4000');

const nextConfig: NextConfig = {
  output: isVercel ? undefined : 'standalone',
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (!rewriteTarget) {
      return [];
    }
    return [
      {
        source: '/mcp',
        destination: `${rewriteTarget.replace(/\/$/, '')}/mcp`,
      },
    ];
  },
};

export default nextConfig;

import { NextRequest, NextResponse } from 'next/server';

function getBackendUrl(): string {
  const raw = (process.env.BACKEND_URL || (process.env.VERCEL ? '' : 'http://localhost:4000'))
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return '';
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

async function handleApiFallback(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const backendUrl = getBackendUrl();
  const { path } = await context.params;
  const subPath = path.join('/');

  if (!backendUrl) {
    const message =
      'Backend server URL is not configured on Vercel. Deploy backend/ (Render or Railway), set BACKEND_URL in Vercel Project Settings -> Environment Variables, and redeploy.';
    if (subPath === 'health') {
      return NextResponse.json(
        { ok: false, status: 'backend_not_configured', error: message },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: message }, { status: 503 });
  }

  const targetUrl = new URL(`${backendUrl}/api/${subPath}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  const headers = new Headers();
  for (const key of ['content-type', 'cookie', 'authorization', 'x-api-key']) {
    const val = req.headers.get(key);
    if (val) headers.set(key, val);
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: 'manual',
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await req.arrayBuffer();
  }

  const upstream = await fetch(targetUrl.toString(), init);
  const resHeaders = new Headers();
  for (const key of ['content-type', 'content-disposition', 'set-cookie']) {
    const val = upstream.headers.get(key);
    if (val) resHeaders.set(key, val);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export const GET = handleApiFallback;
export const POST = handleApiFallback;
export const PUT = handleApiFallback;
export const PATCH = handleApiFallback;
export const DELETE = handleApiFallback;

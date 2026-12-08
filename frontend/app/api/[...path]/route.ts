import { NextRequest, NextResponse } from 'next/server';

async function handleProxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const isVercel = Boolean(process.env.VERCEL);
  const backendUrl = (process.env.BACKEND_URL || (isVercel ? '' : 'http://localhost:4000'))
    .trim()
    .replace(/\/$/, '');
  const { path } = await context.params;

  if (!backendUrl) {
    // Provide clean status/diagnostic responses instead of Vercel's 404 DNS_HOSTNAME_RESOLVED_PRIVATE
    if (path.join('/') === 'health') {
      return NextResponse.json(
        {
          ok: false,
          status: 'backend_not_configured',
          error: 'BACKEND_URL is not configured in Vercel Environment Variables.',
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error:
          'Backend server URL is not configured on Vercel. Set BACKEND_URL in Vercel Project Settings → Environment Variables to your hosted NodeDR POS backend URL and redeploy.',
      },
      { status: 503 }
    );
  }

  const targetUrl = new URL(`${backendUrl}/api/${path.join('/')}`);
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
  const contentType = upstream.headers.get('content-type');
  if (contentType) resHeaders.set('content-type', contentType);
  const disp = upstream.headers.get('content-disposition');
  if (disp) resHeaders.set('content-disposition', disp);
  const setCookie = upstream.headers.get('set-cookie');
  if (setCookie) resHeaders.set('set-cookie', setCookie);

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;

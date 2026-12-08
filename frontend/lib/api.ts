export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function describeApiError(err: unknown): string {
  if (err instanceof ApiError) {
    const data = err.data as {
      error?: string;
      details?: { formErrors?: string[]; fieldErrors?: Record<string, string[]> };
    } | null;
    if (data?.details) {
      const msgs: string[] = [];
      if (Array.isArray(data.details.formErrors)) {
        msgs.push(...data.details.formErrors);
      }
      if (data.details.fieldErrors) {
        for (const [field, errs] of Object.entries(data.details.fieldErrors)) {
          if (Array.isArray(errs) && errs.length > 0) {
            msgs.push(`${field}: ${errs.join(', ')}`);
          }
        }
      }
      if (msgs.length > 0) return msgs.join(' • ');
    }
    if (data?.error) return data.error;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Unexpected error occurred';
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  rawBody?: BodyInit;
  timeoutMs?: number;
}

export async function api<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, rawBody, timeoutMs, headers, ...rest } = options;
  const isRaw = rawBody !== undefined;
  const timeout = timeoutMs ?? (isRaw ? 120_000 : 20_000);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const finalHeaders: Record<string, string> = {
      ...(headers as Record<string, string> | undefined),
    };
    let finalBody: BodyInit | undefined = rawBody;
    if (!isRaw && body !== undefined) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json';
      finalBody = JSON.stringify(body);
    }

    const res = await fetch(`/api${path}`, {
      ...rest,
      credentials: 'include',
      headers: finalHeaders,
      body: finalBody,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => null) : await res.text();

    if (!res.ok) {
      const msg =
        (data && typeof data === 'object' && 'error' in data && String((data as { error: string }).error)) ||
        `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data);
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

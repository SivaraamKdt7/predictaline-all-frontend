const baseUrl = (import.meta.env.VITE_APPLICATION_API_BASE_URL || 'http://localhost:18081').replace(/\/$/, '');

export type FieldErrors = Record<string, string>;

export class ApplicationApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApplicationApiError';
  }
}

export function apiFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApplicationApiError)) return {};
  const entries = error.details?.errors;
  if (!Array.isArray(entries)) return {};
  return Object.fromEntries(entries.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const item = entry as { loc?: unknown; field?: unknown; measurementName?: unknown; message?: unknown; msg?: unknown };
    const path = Array.isArray(item.loc) ? item.loc.filter(part => part !== 'body').join('.') : typeof item.field === 'string' && typeof item.measurementName === 'string' ? `${item.field}.${item.measurementName}` : item.field;
    const message = item.message ?? item.msg;
    return typeof path === 'string' && typeof message === 'string' ? [[path, message]] : [];
  }));
}

export function apiErrorText(error: unknown): string {
  if (!(error instanceof ApplicationApiError)) return error instanceof Error ? error.message : 'Request failed.';
  const fields = Object.entries(apiFieldErrors(error)).slice(0, 3).map(([field, message]) => `${field}: ${message}`);
  return `${error.code}: ${error.message}${fields.length ? ` ${fields.join('; ')}` : ''}`;
}

export async function applicationRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(baseUrl + path, { ...init, headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } });
  } catch {
    throw new ApplicationApiError('NETWORK_ERROR', 'Application API is unavailable. Check its URL and connection.', 0);
  }
  if (!response.ok) {
    let body: { code?: string; message?: string; details?: Record<string, unknown> } | undefined;
    try {
      const payload = await response.json();
      body = (payload?.detail && !Array.isArray(payload.detail) && typeof payload.detail === 'object' ? payload.detail : payload);
      if (Array.isArray(payload?.detail)) body = { code: 'VALIDATION_ERROR', message: 'Request validation failed.', details: { errors: payload.detail } };
    } catch { /* Fall back to the HTTP status. */ }
    throw new ApplicationApiError(body?.code || 'HTTP_ERROR', body?.message || `Request failed (${response.status}).`, response.status, body?.details);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

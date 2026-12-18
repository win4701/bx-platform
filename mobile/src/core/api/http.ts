import { secureStore } from '@/core/security/secureStore';
import { ApiError, type RequestOptions } from './http.types';

const API_URL =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) ||
  'https://bloxio.online/api';

function makeKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if (options.authenticated !== false) {
    const token = await secureStore.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  if (options.idempotency) {
    headers['x-idempotency-key'] = makeKey();
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
  };

  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }

  if (options.signal !== undefined) {
    init.signal = options.signal;
  }

  let response: Response;
  try {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    response = await fetch(`${API_URL}${normalizedPath}`, init);
  } catch {
    throw new ApiError('network_unavailable', 0, 'network_unavailable');
  }

  const payload: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const record =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : {};
    const errorCode = typeof record.error === 'string' ? record.error : `http_${response.status}`;
    throw new ApiError(
      errorCode,
      response.status,
      typeof record.error === 'string' ? record.error : undefined,
    );
  }

  return payload as T;
}

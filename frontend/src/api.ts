export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001';

export class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export type ApiCaller = <T = unknown>(
  path: string,
  method?: string,
  body?: unknown
) => Promise<T>;

export async function apiFetch<T = unknown>(
  path: string,
  token: string,
  onUnauthorized: (message: string) => void,
  method = 'GET',
  body?: unknown
): Promise<T> {
  const response = await fetch(API_URL + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const payload = await response.json().catch(() => ({ detail: 'Resposta inválida do servidor' }));

  if (response.status === 401 && token && path !== '/api/v1/auth/login') {
    const message =
      typeof payload.detail === 'string'
        ? payload.detail
        : 'Sessão expirada. Faça login novamente.';
    onUnauthorized(message);
    throw new UnauthorizedError(message);
  }

  if (!response.ok) {
    const message =
      typeof payload.detail === 'string'
        ? payload.detail
        : JSON.stringify(payload.detail || payload);
    throw new Error(message);
  }

  return payload as T;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(ts));
}

export function toLocalDateTimeInput(date = new Date()): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 19);
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

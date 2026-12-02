export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function getStaffToken(): string | null {
  return localStorage.getItem('gcs_staff_token');
}

export function setStaffToken(token: string | null): void {
  if (token) localStorage.setItem('gcs_staff_token', token);
  else localStorage.removeItem('gcs_staff_token');
}

export function getCustomerTrackToken(): string | null {
  return sessionStorage.getItem('gcs_customer_track_token');
}

export function setCustomerTrackToken(token: string | null): void {
  if (token) sessionStorage.setItem('gcs_customer_track_token', token);
  else sessionStorage.removeItem('gcs_customer_track_token');
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = typeof data?.code === 'string' ? data.code : undefined;
    this.data = data;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { authMode?: 'staff' | 'customer' | 'none' } = {}
): Promise<T> {
  const { authMode = 'none', headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (authMode === 'staff') {
    const token = getStaffToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  } else if (authMode === 'customer') {
    const token = getCustomerTrackToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  if (rest.body && !(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, { ...rest, headers });
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let errData: Record<string, unknown> = {};
    if (contentType.includes('application/json')) {
      errData = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    }
    throw new ApiError(
      typeof errData.error === 'string' ? errData.error : `Request failed (${res.status})`,
      res.status,
      errData
    );
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export function formatIST(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

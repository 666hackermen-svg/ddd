import type { AuditEntry, Command, CommandType, Device, DeviceDetail, Summary } from './types';

const KEY = 'tether_admin_key';

export const session = {
  key: (): string | null => sessionStorage.getItem(KEY),
  set: (key: string) => sessionStorage.setItem(KEY, key),
  clear: () => sessionStorage.removeItem(KEY),
};

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = session.key();
  const res = await fetch(`/api/v1/admin${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
  });

  if (res.status === 401) window.dispatchEvent(new Event('tether:unauthorized'));
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, body.error ?? 'request_failed');
  }
  return (await res.json()) as T;
}

export const api = {
  devices: (filters: { q: string; online: string; state: string }) =>
    request<{ summary: Summary; devices: Device[] }>(`/devices?${new URLSearchParams(filters).toString()}`),

  device: (id: string) => request<DeviceDetail>(`/devices/${encodeURIComponent(id)}`),

  command: (id: string, type: CommandType) =>
    request<Command>(`/devices/${encodeURIComponent(id)}/commands`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),

  audit: (limit = 200) => request<{ entries: AuditEntry[] }>(`/audit?limit=${limit}`),

  enrollmentToken: (label: string) =>
    request<{ token: string; expiresAt: string }>('/enrollment-tokens', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
};

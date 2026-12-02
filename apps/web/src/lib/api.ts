function resolveApiUrl() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const protocol = window.location.protocol || 'http:';
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `${protocol}//${host}:4000`;
    }
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
}

const API_URL = resolveApiUrl();

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = body.message || body.error || message;
      if (Array.isArray(message)) message = message.join(', ');
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, String(message));
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  async upload<T>(path: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    if (!res.ok) {
      let message = res.statusText;
      try {
        const body = await res.json();
        message = body.message || body.error || message;
        if (Array.isArray(message)) message = message.join(', ');
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status, String(message));
    }
    return res.json() as Promise<T>;
  },
  async download(path: string, filename?: string) {
    const res = await fetch(`${API_URL}${path}`, { credentials: 'include' });
    if (!res.ok) {
      let message = res.statusText;
      try {
        const body = await res.json();
        message = body.message || body.error || message;
        if (Array.isArray(message)) message = message.join(', ');
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status, String(message));
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"/i);
    const suggested =
      filename ||
      (match ? decodeURIComponent(match[1] || match[2]) : 'download');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = suggested;
    link.click();
    URL.revokeObjectURL(url);
  },
};

export { API_URL };

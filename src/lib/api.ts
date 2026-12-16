let memoryToken: string | null = null;
let onUnauthorizedCallback: ((message: string) => void) | null = null;

const REMEMBER_ID_KEY = 'rtis_remembered_identifier';
const THEME_STORAGE_KEY = 'rtis_theme_mode';

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setUnauthorizedHandler(cb: ((message: string) => void) | null): void {
  onUnauthorizedCallback = cb;
}

export function getRememberedIdentifier(): string {
  try {
    return window.localStorage.getItem(REMEMBER_ID_KEY) || '';
  } catch {
    return '';
  }
}

export function setRememberedIdentifier(identifier: string | null): void {
  try {
    if (identifier && identifier.trim()) {
      window.localStorage.setItem(REMEMBER_ID_KEY, identifier.trim());
    } else {
      window.localStorage.removeItem(REMEMBER_ID_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function getStoredTheme(): 'light' | 'dark' {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeMode(mode: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
  if (mode === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error || `Request failed (${res.status})`;
    if (
      res.status === 401 &&
      memoryToken &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/me') &&
      onUnauthorizedCallback
    ) {
      memoryToken = null;
      onUnauthorizedCallback(msg);
    }
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export async function uploadImageFile(file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPEG, PNG, and WEBP image files are permitted.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Image must be 2 MB or smaller.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
  const res = await apiRequest<{ url: string }>('/api/uploads', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
  return res.url;
}

export function formatCurrency(amount: number, symbol = '$'): string {
  return `${symbol}${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const escape = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

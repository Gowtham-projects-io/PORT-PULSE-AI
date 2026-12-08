import { buildStaticCsvBlob, staticDemoRequest } from './staticDemoFallback';

const TOKEN_KEY = 'port_pulse_token';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function isStaticDemoMode(): boolean {
  if (import.meta.env.VITE_STATIC_DEMO === 'true') return true;
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('github.io') || window.location.hostname.endsWith('netlify.app')) &&
    !API_BASE
  ) {
    return true;
  }
  return false;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isStaticDemoMode()) {
    return staticDemoRequest<T>(path, options);
  }
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      message = body.detail || body.message || message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  login: (username_or_email: string, password: string) =>
    request<{ access_token: string; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username_or_email, password }),
    }),
  register: (payload: {
    email: string;
    username: string;
    full_name: string;
    organization: string;
    password: string;
    role: string;
  }) =>
    request<{ access_token: string; user: any }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  demoLogin: (role: string) =>
    request<{ access_token: string; user: any }>(`/api/auth/demo-login/${role}`, {
      method: 'POST',
    }),
  forgotPassword: (email: string) =>
    request<{ status: string; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (reset_token: string, new_password: string) =>
    request<{ status: string; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ reset_token, new_password }),
    }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ status: string; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),
  getMe: () => request<any>('/api/auth/me'),
  updateMe: (payload: { full_name?: string; organization?: string }) =>
    request<any>('/api/auth/me', { method: 'PUT', body: JSON.stringify(payload) }),
  listUsers: () => request<any[]>('/api/auth/users'),
  adminUpdateUser: (userId: number, payload: any) =>
    request<any>(`/api/auth/users/${userId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Health
  health: () => request<any>('/api/health'),

  // Vessels
  listVessels: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<{ feed_status: any; count: number; items: any[] }>(
      `/api/vessels${qs ? `?${qs}` : ''}`
    );
  },
  stepAIS: () => request<any>('/api/vessels/simulate-ais-step', { method: 'POST' }),
  createVessel: (payload: any) =>
    request<any>('/api/vessels', { method: 'POST', body: JSON.stringify(payload) }),
  updateVessel: (id: number, payload: any) =>
    request<any>(`/api/vessels/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  getConflicts: () => request<any>('/api/vessels/conflicts/awareness'),

  // Berths
  listBerths: () => request<{ prototype_notice: string; summary: any; items: any[] }>('/api/berths'),
  createBerth: (payload: any) =>
    request<any>('/api/berths', { method: 'POST', body: JSON.stringify(payload) }),
  updateBerth: (id: number, payload: any) =>
    request<any>(`/api/berths/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  assignBerth: (id: number, payload: any) =>
    request<any>(`/api/berths/${id}/assign`, { method: 'POST', body: JSON.stringify(payload) }),
  logBerthDelay: (id: number, payload: any) =>
    request<any>(`/api/berths/${id}/delay`, { method: 'POST', body: JSON.stringify(payload) }),

  // Predictions
  getPredictions: () => request<any>('/api/predictions'),
  runPredictions: (payload: any = {}) =>
    request<any>('/api/predictions/run', { method: 'POST', body: JSON.stringify(payload) }),

  // Optimizer
  runJIT: (payload: any) =>
    request<any>('/api/optimizer/jit', { method: 'POST', body: JSON.stringify(payload) }),
  getJITHistory: () => request<{ items: any[] }>('/api/optimizer/history'),

  // Weather
  getWeather: (forceRefresh = false) =>
    request<any>(`/api/weather?force_refresh=${forceRefresh}`),

  // Alerts
  listAlerts: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/api/alerts${qs ? `?${qs}` : ''}`);
  },
  ackAlert: (id: number) => request<any>(`/api/alerts/${id}/acknowledge`, { method: 'PUT' }),

  // Restrictions
  listRestrictions: () => request<{ notice: string; items: any[] }>('/api/restrictions'),
  createRestriction: (payload: any) =>
    request<any>('/api/restrictions', { method: 'POST', body: JSON.stringify(payload) }),
  toggleRestriction: (id: number) =>
    request<any>(`/api/restrictions/${id}/toggle`, { method: 'PUT' }),

  // Simulation
  listScenarios: () => request<{ items: any[] }>('/api/simulation/scenarios'),
  runScenario: (payload: { scenario_key: string; overrides?: any; apply_to_shared_state?: boolean }) =>
    request<any>('/api/simulation/run', { method: 'POST', body: JSON.stringify(payload) }),

  // Analytics
  getOverview: () => request<any>('/api/analytics/overview'),
  getHistorical: (days = 14, portCode = 'ALL') =>
    request<any>(`/api/analytics/historical?days=${days}&port_code=${portCode}`),
  downloadCsvReport: async (portCode = 'ALL') => {
    if (isStaticDemoMode()) {
      return buildStaticCsvBlob();
    }
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/api/analytics/export/csv?port_code=${encodeURIComponent(portCode)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`CSV export failed (${res.status})`);
    return res.blob();
  },
};

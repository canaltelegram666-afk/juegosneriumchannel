import type { LeaderboardEntry, PlayerProfile } from '../types/game';

type AuthResult = { profile: PlayerProfile; username: string; token?: string };
type LeaderboardResult = { global: LeaderboardEntry[]; weekly: LeaderboardEntry[] };

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://cookie-defense-api.canaltelegram666.workers.dev').replace(/\\/+$/, '');
const SESSION_KEY = 'guardianes_cookie_defense_session_v1';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

let memoryBearerToken: string | null = readStoredToken();

function setSessionToken(token: string): void {
  memoryBearerToken = token;
  try {
    sessionStorage.setItem(SESSION_KEY, token);
  } catch {
    // The current tab can still use the in-memory session if storage is unavailable.
  }
}

function clearSessionToken(): void {
  memoryBearerToken = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}

async function request<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown } = {},
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (memoryBearerToken) headers.set('Authorization', `Bearer ${memoryBearerToken}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    credentials: 'omit',
    cache: 'no-store',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const raw = await response.text();
  let payload: any = null;
  if (raw) {
    try { payload = JSON.parse(raw); }
    catch { payload = { error: raw }; }
  }

  if (!response.ok) {
    if (response.status === 401) clearSessionToken();
    throw new ApiError(
      typeof payload?.error === 'string'
        ? payload.error
        : 'Error del servicio (' + response.status + ').',
      response.status,
    );
  }
  return payload as T;
}

export function getAuthToken(): boolean {
  return Boolean(memoryBearerToken);
}

export function clearMemorySession(): void {
  clearSessionToken();
  void request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => {});
}

export async function restoreUserSession(): Promise<AuthResult | null> {
  if (!memoryBearerToken) return null;
  try {
    const result = await request<AuthResult>('/api/profile');
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function registerWithPasswordApi(username: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>('/api/auth/register', {
    method: 'POST',
    body: { username: username.trim(), password },
  });
  if (!result.token) throw new Error('El servicio no devolvió una sesión válida.');
  setSessionToken(result.token);
  return result;
}

export async function loginWithPasswordApi(username: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>('/api/auth/login', {
    method: 'POST',
    body: { username: username.trim(), password },
  });
  if (!result.token) throw new Error('El servicio no devolvió una sesión válida.');
  setSessionToken(result.token);
  return result;
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  if (!memoryBearerToken) return null;
  try {
    const result = await request<{ profile: PlayerProfile }>('/api/profile', {
      method: 'PUT',
      body: { profile },
    });
    return result.profile;
  } catch {
    return null;
  }
}

export async function submitScoreToDb(
  modeLabel: string,
  score: number,
  wave: number,
): Promise<LeaderboardResult | null> {
  if (!memoryBearerToken) return null;
  try {
    return await request<LeaderboardResult>('/api/leaderboard', {
      method: 'POST',
      body: { modeLabel, score, wave },
    });
  } catch {
    return null;
  }
}

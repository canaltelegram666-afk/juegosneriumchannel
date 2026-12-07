import type { LeaderboardEntry, PlayerProfile } from '../types/game';

type AuthResult = { profile: PlayerProfile; username: string };
type LeaderboardResult = { global: LeaderboardEntry[]; weekly: LeaderboardEntry[] };

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let sessionActive = false;

async function request<T>(url: string, options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown } = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    credentials: 'same-origin',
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
    if (response.status === 401) sessionActive = false;
    throw new ApiError(
      typeof payload?.error === 'string' ? payload.error : 'Error del servicio (' + response.status + ').',
      response.status,
    );
  }
  return payload as T;
}

export function getAuthToken(): boolean {
  return sessionActive;
}

export function clearMemorySession(): void {
  sessionActive = false;
  void request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => {});
}

export async function restoreUserSession(): Promise<AuthResult | null> {
  try {
    const result = await request<AuthResult>('/api/profile');
    sessionActive = true;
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
  sessionActive = true;
  return result;
}

export async function loginWithPasswordApi(username: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>('/api/auth/login', {
    method: 'POST',
    body: { username: username.trim(), password },
  });
  sessionActive = true;
  return result;
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  if (!sessionActive) return null;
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
  if (!sessionActive) return null;
  try {
    return await request<LeaderboardResult>('/api/leaderboard', {
      method: 'POST',
      body: { modeLabel, score, wave },
    });
  } catch {
    return null;
  }
}

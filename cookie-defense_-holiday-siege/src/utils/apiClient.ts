import type { LeaderboardEntry, PlayerProfile } from '../types/game';

type AuthResult = { profile: PlayerProfile; username: string; token: string; recoveryCode?: string };
type LeaderboardResult = { global: LeaderboardEntry[]; weekly: LeaderboardEntry[] };
export type MatchHistoryEntry = { id: string; modeLabel: string; score: number; wave: number; playedAt: string };

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://cookie-defense-api.canaltelegram666.workers.dev').replace(/\\/+$/, '');
const SESSION_KEY = 'nerium_cookie_defense_session';
let sessionToken: string | null = null;
let sessionActive = false;

function readStoredToken(): string | null {
  if (sessionToken) return sessionToken;
  try {
    sessionToken = localStorage.getItem(SESSION_KEY);
  } catch {
    sessionToken = null;
  }
  return sessionToken;
}

function storeToken(token: string | null): void {
  sessionToken = token;
  sessionActive = !!token;
  try {
    if (token) localStorage.setItem(SESSION_KEY, token);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // The in-memory session remains usable when browser storage is unavailable.
  }
}

async function request<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; authenticated?: boolean } = {},
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const token = options.authenticated === false ? null : readStoredToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    // Authentication is bearer-token based; never rely on cross-origin cookies.
    credentials: 'omit',
    cache: 'no-store',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const raw = await response.text();
  let payload: any = null;
  if (raw) {
    try { payload = JSON.parse(raw); }
    catch { payload = { error: raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() }; }
  }

  if (!response.ok) {
    if (response.status === 401) storeToken(null);
    const message = typeof payload?.error === 'string'
      ? payload.error
      : `El servicio de juego respondió con el error ${response.status}.`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export function getAuthToken(): boolean {
  return sessionActive || !!readStoredToken();
}

export function clearMemorySession(): void {
  storeToken(null);
}

export async function restoreUserSession(): Promise<AuthResult | null> {
  const token = readStoredToken();
  if (!token) return null;
  try {
    const result = await request<{ profile: PlayerProfile; username?: string }>('/api/profile');
    sessionActive = true;
    return { ...result, username: result.username || result.profile.playerName, token };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function registerWithPasswordApi(username: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>('/api/auth/register', {
    method: 'POST',
    body: { username: username.trim(), password },
    authenticated: false,
  });
  if (!result.token) throw new ApiError('El servicio no devolvió una sesión válida.', 502);
  storeToken(result.token);
  return result;
}

export async function loginWithPasswordApi(username: string, password: string): Promise<AuthResult> {
  const result = await request<AuthResult>('/api/auth/login', {
    method: 'POST',
    body: { username: username.trim(), password },
    authenticated: false,
  });
  if (!result.token) throw new ApiError('El servicio no devolvió una sesión válida.', 502);
  storeToken(result.token);
  return result;
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  if (!getAuthToken()) return null;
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

export async function loadMatchHistoryFromDb(): Promise<MatchHistoryEntry[]> {
  if (!getAuthToken()) return [];
  try {
    const result = await request<{ matches: MatchHistoryEntry[] }>('/api/matches');
    return Array.isArray(result.matches) ? result.matches : [];
  } catch {
    return [];
  }
}

export async function submitScoreToDb(
  modeLabel: string,
  score: number,
  wave: number,
): Promise<LeaderboardResult | null> {
  if (!getAuthToken()) return null;
  try {
    return await request<LeaderboardResult>('/api/leaderboard', {
      method: 'POST',
      body: { modeLabel, score, wave },
    });
  } catch {
    return null;
  }
}

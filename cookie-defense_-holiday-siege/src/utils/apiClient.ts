import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { LeaderboardEntry, PlayerProfile } from '../types/game';

const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || 'https://cookie-defense-api.canaltelegram666.workers.dev').replace(/\/+$/, '');
const apiUrl = (path: string) => API_BASE_URL + path;

// Token kept strictly in JS memory (never localStorage or sessionStorage)
let memoryBearerToken: string | null = null;
let memoryAuthMode: 'local' | 'firebase' | null = null;


export function getAuthToken(): string | null {
  return memoryBearerToken;
}

export function clearMemorySession(): void {
  memoryBearerToken = null;
  if (memoryAuthMode === 'firebase') {
    signOut(auth).catch(() => {});
  }
  memoryAuthMode = null;
}

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (memoryAuthMode === 'firebase' && auth.currentUser) {
    memoryBearerToken = await auth.currentUser.getIdToken();
  }
  if (memoryBearerToken) headers['Authorization'] = 'Bearer ' + memoryBearerToken;
  return headers;
}

export async function registerWithPasswordApi(username: string, email: string, password: string): Promise<{ profile: PlayerProfile; username: string }> {
  const res = await fetch(apiUrl('/api/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error === 'email_service_not_configured' ? 'El registro estará disponible cuando se configure el envío de correos.' : (data.error || 'No se pudo crear la cuenta.'));
  memoryBearerToken = data.token;
  memoryAuthMode = 'local';
  return { profile: data.profile, username: data.username };
}

export async function loginWithPasswordApi(identifier: string, password: string): Promise<{ profile: PlayerProfile; username: string }> {
  const res = await fetch(apiUrl('/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Usuario o contraseña incorrectos.');
  memoryBearerToken = data.token;
  memoryAuthMode = 'local';
  return { profile: data.profile, username: data.username };
}

export async function loginWithGoogleApi(): Promise<{ profile: PlayerProfile; username: string }> {
  const cred = await signInWithPopup(auth, googleAuthProvider);
  const idToken = await cred.user.getIdToken();
  memoryBearerToken = idToken;
  memoryAuthMode = 'firebase';
  const res = await fetch(apiUrl('/api/auth/firebase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idToken },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error al iniciar sesión con Google.');
  return { profile: data.profile, username: data.username };
}

export async function syncFirebaseUserSession(idToken: string): Promise<{ profile: PlayerProfile; username: string }> {
  memoryBearerToken = idToken;
  memoryAuthMode = 'firebase';
  const res = await fetch(apiUrl('/api/auth/firebase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idToken },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'No se pudo sincronizar la sesión.');
  return { profile: data.profile, username: data.username };
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  if (!memoryBearerToken) return null;
  const res = await fetch(apiUrl('/api/profile'), {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ profile }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.profile as PlayerProfile;
}

export async function submitScoreToDb(modeLabel: string, score: number, wave: number): Promise<{ global: LeaderboardEntry[]; weekly: LeaderboardEntry[] } | null> {
  if (!memoryBearerToken) return null;
  const res = await fetch(apiUrl('/api/leaderboard'), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ modeLabel, score, wave }),
  });
  if (!res.ok) return null;
  return await res.json();
}


export async function changePasswordApi(currentPassword: string, newPassword: string): Promise<void> {
  if (!memoryBearerToken) throw new Error('Debes iniciar sesión para cambiar la contraseña.');
  const res = await fetch(apiUrl('/api/auth/password'), {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo cambiar la contraseña.');
}


export async function updateAccountSettingsApi(displayName: string, avatarId: string, avatarDataUrl: string): Promise<void> {
  if (!memoryBearerToken) throw new Error('Debes iniciar sesión para guardar tu perfil.');
  const res = await fetch(apiUrl('/api/account/settings'), {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ displayName, avatarId, avatarDataUrl }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo guardar el perfil.');
}


export async function forgotPasswordApi(email: string): Promise<void> {
  const res = await fetch(apiUrl('/api/auth/forgot-password'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.error === 'email_service_not_configured') throw new Error('La recuperación por correo aún no está configurada.');
    throw new Error(data.error || 'No se pudo enviar el enlace de recuperación.');
  }
}

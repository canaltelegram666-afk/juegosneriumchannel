import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { LeaderboardEntry, PlayerProfile } from '../types/game';

// Token kept strictly in JS memory (never localStorage or sessionStorage)
let memoryBearerToken: string | null = null;
let memoryAuthMode: 'firebase' | null = null;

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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (memoryAuthMode === 'firebase' && auth.currentUser) {
    memoryBearerToken = await auth.currentUser.getIdToken();
  }
  if (memoryBearerToken) {
    headers['Authorization'] = `Bearer ${memoryBearerToken}`;
  }
  return headers;
}

function usernameAsFirebaseEmail(username: string): string {
  return `${username.trim().toLowerCase()}@accounts.cookie-defense.invalid`;
}

async function syncFirebaseCredential(
  idToken: string,
  username?: string,
): Promise<{ profile: PlayerProfile; username: string }> {
  memoryBearerToken = idToken;
  memoryAuthMode = 'firebase';
  const res = await fetch('/api/auth/firebase', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(username ? { username } : {}),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo sincronizar la sesión.');
  }
  return { profile: data.profile, username: data.username };
}

export async function registerWithPasswordApi(
  username: string,
  password: string
): Promise<{ profile: PlayerProfile; username: string }> {
  const cleanUsername = username.trim();
  const availability = await fetch(`/api/auth/username-available?username=${encodeURIComponent(cleanUsername)}`);
  const availabilityData = await availability.json();
  if (!availability.ok || !availabilityData.available) {
    throw new Error(availabilityData.error || 'Ese nombre de usuario ya está registrado.');
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, usernameAsFirebaseEmail(cleanUsername), password);
    await updateProfile(credential.user, { displayName: cleanUsername });
    const idToken = await credential.user.getIdToken(true);
    return await syncFirebaseCredential(idToken, cleanUsername);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/email-already-in-use') throw new Error('Ese nombre de usuario ya está registrado.');
    if (code === 'auth/weak-password') throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (code === 'auth/operation-not-allowed') throw new Error('Activa Correo electrónico/contraseña en Firebase → Authentication → Sign-in method.');
    if (code === 'auth/invalid-email') throw new Error('No se pudo crear el usuario. Comprueba el nombre e inténtalo de nuevo.');
    throw error;
  }
}

export async function loginWithPasswordApi(
  username: string,
  password: string
): Promise<{ profile: PlayerProfile; username: string }> {
  try {
    const credential = await signInWithEmailAndPassword(auth, usernameAsFirebaseEmail(username), password);
    const idToken = await credential.user.getIdToken(true);
    return await syncFirebaseCredential(idToken, username.trim());
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
      throw new Error('Usuario o contraseña incorrectos.');
    }
    if (code === 'auth/too-many-requests') throw new Error('Demasiados intentos. Espera un momento e inténtalo de nuevo.');
    throw error;
  }
}

export async function loginWithGoogleApi(): Promise<{ profile: PlayerProfile; username: string }> {
  const cred = await signInWithPopup(auth, googleAuthProvider);
  const idToken = await cred.user.getIdToken(true);
  return await syncFirebaseCredential(idToken);
}

export async function syncFirebaseUserSession(idToken: string): Promise<{
  profile: PlayerProfile;
  username: string;
}> {
  return await syncFirebaseCredential(idToken);
}

export async function saveProfileToDb(profile: PlayerProfile): Promise<PlayerProfile | null> {
  if (!memoryBearerToken) return null;
  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ profile }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.profile as PlayerProfile;
}

export async function submitScoreToDb(
  modeLabel: string,
  score: number,
  wave: number
): Promise<{ global: LeaderboardEntry[]; weekly: LeaderboardEntry[] } | null> {
  if (!memoryBearerToken) return null;
  const res = await fetch('/api/leaderboard', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ modeLabel, score, wave }),
  });
  if (!res.ok) return null;
  return await res.json();
}

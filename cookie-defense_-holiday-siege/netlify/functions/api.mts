import {
  authenticateWithPassword,
  getFullPlayerProfile,
  getLeaderboards,
  recordLeaderboardEntry,
  registerUserWithPassword,
  saveFullPlayerProfile,
} from '../../src/db/repository.ts';
import {
  clearSessionCookie,
  createSessionCookie,
  createSessionToken,
  getSessionToken,
  verifySessionToken,
} from '../../src/middleware/auth.ts';
import type { PlayerProfile } from '../../src/types/game.ts';

export const config = { path: '/api/*' };

const VALID_AVATARS = ['elf', 'santa', 'reindeer', 'snowman', 'gingerbread', 'penguin', 'tree', 'grinch'];

class RequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status, headers });
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (raw.length > 1_100_000) throw new RequestError('La solicitud es demasiado grande.', 413);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid JSON object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new RequestError('Solicitud JSON inválida.', 400);
  }
}

function validProfile(value: unknown): value is PlayerProfile {
  if (!value || typeof value !== 'object') return false;
  const profile = value as PlayerProfile;
  return typeof profile.playerName === 'string' &&
    profile.playerName.trim().length >= 2 &&
    profile.playerName.trim().length <= 24 &&
    VALID_AVATARS.includes(profile.avatarId) &&
    Number.isFinite(profile.chocolateCoins) && profile.chocolateCoins >= 0 &&
    Number.isFinite(profile.xp) && profile.xp >= 0 &&
    Number.isFinite(profile.totalPoints) && profile.totalPoints >= 0 &&
    Number.isFinite(profile.highestCampaignLevel) &&
    profile.highestCampaignLevel >= 1 && profile.highestCampaignLevel <= 50 &&
    Array.isArray(profile.unlockedCookies) &&
    Array.isArray(profile.unlockedElfSkins) &&
    Array.isArray(profile.adventClaimedDays) &&
    Array.isArray(profile.dailyChallenges) &&
    typeof profile.skillRanks === 'object' && profile.skillRanks !== null &&
    (profile.levelStars === undefined || typeof profile.levelStars === 'object') &&
    (profile.claimedWorldChests === undefined || Array.isArray(profile.claimedWorldChests)) &&
    (profile.unlockedBadges === undefined || Array.isArray(profile.unlockedBadges)) &&
    (profile.dailyStreak === undefined ||
      (Number.isFinite(profile.dailyStreak) && profile.dailyStreak >= 1));
}

function authenticatedSession(request: Request) {
  const token = getSessionToken(request);
  return token ? verifySessionToken(token) : null;
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const secure = url.protocol === 'https:';

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) {
      return json({ error: 'Origen de solicitud no permitido.' }, 403);
    }
  }

  try {
    if (path === '/api/health' && request.method === 'GET') {
      return json({ ok: true, service: 'NERIUM Cookie Defense API' });
    }

    if (path === '/api/auth/register' && request.method === 'POST') {
      const body = await readBody(request);
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
        return json({ error: 'El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).' }, 400);
      }
      if (password.length < 6 || password.length > 128) {
        return json({ error: 'La contraseña debe tener entre 6 y 128 caracteres.' }, 400);
      }

      const result = await registerUserWithPassword(username, password);
      if (result.conflict) return json({ error: 'Ese nombre de usuario ya está registrado.' }, 409);

      const token = createSessionToken({
        userId: result.user.id,
        uid: result.user.uid,
        displayName: result.user.displayName,
      });
      const profile = await getFullPlayerProfile(result.user.id);
      return json(
        { profile, username: result.user.displayName },
        201,
        { 'Set-Cookie': createSessionCookie(token, secure) },
      );
    }

    if (path === '/api/auth/login' && request.method === 'POST') {
      const body = await readBody(request);
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!username || !password) return json({ error: 'Completa usuario y contraseña.' }, 400);

      const user = await authenticateWithPassword(username, password);
      if (!user) return json({ error: 'Usuario o contraseña incorrectos.' }, 401);

      const token = createSessionToken({
        userId: user.id,
        uid: user.uid,
        displayName: user.displayName,
      });
      const profile = await getFullPlayerProfile(user.id);
      return json(
        { profile, username: user.displayName },
        200,
        { 'Set-Cookie': createSessionCookie(token, secure) },
      );
    }

    if (path === '/api/auth/logout' && request.method === 'POST') {
      return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(secure) });
    }

    if (path === '/api/profile' && request.method === 'GET') {
      const session = authenticatedSession(request);
      if (!session) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const profile = await getFullPlayerProfile(session.userId);
      return json({ profile, username: profile.playerName });
    }

    if (path === '/api/profile' && request.method === 'PUT') {
      const session = authenticatedSession(request);
      if (!session) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const body = await readBody(request);
      if (!validProfile(body.profile)) return json({ error: 'Datos de perfil inválidos.' }, 400);
      await saveFullPlayerProfile(session.userId, body.profile);
      const profile = await getFullPlayerProfile(session.userId);
      return json({ profile, username: profile.playerName });
    }

    if (path === '/api/leaderboard' && request.method === 'GET') {
      return json(await getLeaderboards());
    }

    if (path === '/api/leaderboard' && request.method === 'POST') {
      const session = authenticatedSession(request);
      if (!session) return json({ error: 'Debes iniciar sesión para continuar.' }, 401);
      const body = await readBody(request);
      const modeLabel = typeof body.modeLabel === 'string' ? body.modeLabel : '';
      const score = body.score;
      const wave = body.wave;
      if (!modeLabel || typeof score !== 'number' || !Number.isFinite(score) ||
          typeof wave !== 'number' || !Number.isFinite(wave) || score < 0 || wave < 1) {
        return json({ error: 'Datos de puntuación inválidos.' }, 400);
      }
      return json(await recordLeaderboardEntry(
        session.userId,
        modeLabel.slice(0, 60),
        Math.floor(score),
        Math.floor(wave),
      ));
    }

    return json({ error: 'Ruta no encontrada.' }, 404);
  } catch (error) {
    if (error instanceof RequestError) return json({ error: error.message }, error.status);
    console.error('Cookie Defense API error:', {
      path,
      message: error instanceof Error ? error.message : 'unknown error',
    });
    return json({ error: 'Error interno del servicio. Inténtalo de nuevo.' }, 500);
  }
}

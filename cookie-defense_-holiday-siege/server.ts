import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authenticateWithPassword,
  getFullPlayerProfile,
  getLeaderboards,
  getOrCreateFirebaseUser,
  recordLeaderboardEntry,
  registerUserWithPassword,
  saveFullPlayerProfile,
} from './src/db/repository.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { AuthRequest, createSessionToken, requireAuth } from './src/middleware/auth.ts';
import type { PlayerProfile } from './src/types/game.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

// Username & Password Registration
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Usuario y contraseña requeridos.' });
    }
    const cleanUser = username.trim();
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(cleanUser)) {
      return res.status(400).json({
        error: 'El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).',
      });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({
        error: 'La contraseña debe tener al menos 6 caracteres.',
      });
    }

    const result = await registerUserWithPassword(cleanUser, password);
    if (result.conflict) {
      return res.status(409).json({ error: 'Ese nombre de usuario ya está registrado.' });
    }

    const token = createSessionToken({
      userId: result.user.id,
      uid: result.user.uid,
      displayName: result.user.displayName,
    });
    const profile = await getFullPlayerProfile(result.user.id);
    return res.status(201).json({ token, profile, username: result.user.displayName });
  } catch (error) {
    console.error('Register route error:', error);
    return res.status(500).json({ error: 'Error interno al crear la cuenta.' });
  }
});

// Username & Password Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Usuario y contraseña requeridos.' });
    }
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return res.status(400).json({ error: 'Completa usuario y contraseña.' });
    }

    const user = await authenticateWithPassword(cleanUser, password);
    if (!user) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }

    const token = createSessionToken({
      userId: user.id,
      uid: user.uid,
      displayName: user.displayName,
    });
    const profile = await getFullPlayerProfile(user.id);
    return res.json({ token, profile, username: user.displayName });
  } catch (error) {
    console.error('Login route error:', error);
    return res.status(500).json({ error: 'Error interno al iniciar sesión.' });
  }
});

// Google Sign-In (Firebase Auth) Sync
app.post('/api/auth/firebase', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Falta el token de autenticación.' });
    }
    const token = authHeader.slice(7).trim();
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateFirebaseUser(
      decoded.uid,
      decoded.email || '',
      decoded.name || decoded.email?.split('@')[0] || 'Guardián'
    );
    const profile = await getFullPlayerProfile(dbUser.id);
    return res.json({ profile, username: dbUser.displayName });
  } catch (error) {
    console.error('Firebase auth route error:', error);
    return res.status(401).json({ error: 'No se pudo validar la sesión.' });
  }
});

// Fetch Authenticated Profile
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const profile = await getFullPlayerProfile(req.authUser!.userId);
    return res.json({ profile });
  } catch (error) {
    console.error('GET /api/profile error:', error);
    return res.status(500).json({ error: 'No se pudo cargar el perfil.' });
  }
});

// Save Authenticated Profile
app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const incoming = req.body?.profile as PlayerProfile | undefined;
    const validAvatars = ['elf', 'santa', 'reindeer', 'snowman', 'gingerbread', 'penguin', 'tree', 'grinch'];
    if (
      !incoming ||
      typeof incoming.playerName !== 'string' ||
      incoming.playerName.trim().length < 2 ||
      incoming.playerName.trim().length > 24 ||
      !validAvatars.includes(incoming.avatarId) ||
      !Number.isFinite(incoming.chocolateCoins) ||
      incoming.chocolateCoins < 0 ||
      !Number.isFinite(incoming.xp) ||
      incoming.xp < 0 ||
      !Number.isFinite(incoming.totalPoints) ||
      incoming.totalPoints < 0 ||
      !Number.isFinite(incoming.highestCampaignLevel) ||
      incoming.highestCampaignLevel < 1 ||
      incoming.highestCampaignLevel > 50 ||
      !Array.isArray(incoming.unlockedCookies) ||
      !Array.isArray(incoming.unlockedElfSkins) ||
      !Array.isArray(incoming.adventClaimedDays) ||
      !Array.isArray(incoming.dailyChallenges) ||
      typeof incoming.skillRanks !== 'object' ||
      (incoming.levelStars !== undefined && typeof incoming.levelStars !== 'object') ||
      (incoming.claimedWorldChests !== undefined && !Array.isArray(incoming.claimedWorldChests)) ||
      (incoming.unlockedBadges !== undefined && !Array.isArray(incoming.unlockedBadges)) ||
      (incoming.dailyStreak !== undefined && (!Number.isFinite(incoming.dailyStreak) || incoming.dailyStreak < 1))
    ) {
      return res.status(400).json({ error: 'Datos de perfil inválidos.' });
    }
    await saveFullPlayerProfile(req.authUser!.userId, incoming);
    const updated = await getFullPlayerProfile(req.authUser!.userId);
    return res.json({ profile: updated });
  } catch (error) {
    console.error('PUT /api/profile error:', error);
    return res.status(500).json({ error: 'No se pudo guardar el progreso.' });
  }
});

// Public / Auth Leaderboards
app.get('/api/leaderboard', async (_req, res) => {
  try {
    const boards = await getLeaderboards();
    return res.json(boards);
  } catch (error) {
    console.error('GET /api/leaderboard error:', error);
    return res.status(500).json({ error: 'Error al consultar la clasificación.' });
  }
});

// Submit Match Score
app.post('/api/leaderboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { modeLabel, score, wave } = req.body ?? {};
    if (
      typeof modeLabel !== 'string' ||
      typeof score !== 'number' ||
      typeof wave !== 'number' ||
      score < 0 ||
      wave < 1
    ) {
      return res.status(400).json({ error: 'Datos de puntuación inválidos.' });
    }
    const boards = await recordLeaderboardEntry(
      req.authUser!.userId,
      modeLabel.slice(0, 60),
      Math.floor(score),
      Math.floor(wave)
    );
    return res.json(boards);
  } catch (error) {
    console.error('POST /api/leaderboard error:', error);
    return res.status(500).json({ error: 'No se pudo registrar la puntuación.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Guardianes del Polo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import { getOrCreateFirebaseUser } from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getSigningKey(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK_KEY;
}

export interface SessionPayload {
  userId: number;
  uid: string;
  displayName: string;
  exp: number;
}

export interface AuthRequest extends Request {
  authUser?: {
    userId: number;
    uid: string;
    displayName: string;
  };
}

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return `local.${encoded}.${sig}`;
}

function verifyLocalSessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'local') return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.uid || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
  }

  const token = authHeader.slice(7).trim();

  // 1. Check local username/password signed session token
  if (token.startsWith('local.')) {
    const session = verifyLocalSessionToken(token);
    if (!session) {
      return res.status(401).json({ error: 'Sesión inválida o expirada.' });
    }
    req.authUser = {
      userId: session.userId,
      uid: session.uid,
      displayName: session.displayName,
    };
    return next();
  }

  // 2. Otherwise verify Firebase ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateFirebaseUser(
      decoded.uid,
      decoded.email || '',
      decoded.name || decoded.email?.split('@')[0] || 'Guardián'
    );
    req.authUser = {
      userId: dbUser.id,
      uid: dbUser.uid,
      displayName: dbUser.displayName,
    };
    return next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(401).json({ error: 'Token de autenticación inválido.' });
  }
};

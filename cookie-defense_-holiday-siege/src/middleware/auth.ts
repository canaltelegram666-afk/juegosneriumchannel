import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'nerium_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

export interface SessionPayload {
  userId: number;
  uid: string;
  displayName: string;
  exp: number;
}

function getSigningKey(): string {
  const key = process.env.SESSION_SECRET;
  if (!key && (process.env.NETLIFY === 'true' || process.env.NODE_ENV === 'production')) {
    throw new Error('SESSION_SECRET is required in production.');
  }
  if (key && key.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters.');
  }
  return key || EPHEMERAL_FALLBACK_KEY;
}

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_DURATION_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signature = crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url');
  return 'local.' + encoded + '.' + signature;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'local') return null;

  try {
    const encoded = parts[1];
    const suppliedSignature = Buffer.from(parts[2]);
    const expectedSignature = Buffer.from(
      crypto.createHmac('sha256', getSigningKey()).update(encoded).digest('base64url'),
    );
    if (suppliedSignature.length !== expectedSignature.length ||
        !crypto.timingSafeEqual(suppliedSignature, expectedSignature)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!Number.isInteger(payload.userId) || payload.userId <= 0 ||
        typeof payload.uid !== 'string' || !payload.uid ||
        typeof payload.displayName !== 'string' || !payload.displayName ||
        !Number.isFinite(payload.exp) || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getSessionToken(request: Request): string | null {
  const authorization = request.headers.get('authorization') || '';
  if (authorization.startsWith('Bearer ')) return authorization.slice(7).trim() || null;

  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
  return null;
}

export function createSessionCookie(token: string, secure: boolean): string {
  return SESSION_COOKIE_NAME + '=' + encodeURIComponent(token) +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + Math.floor(SESSION_DURATION_MS / 1000) +
    (secure ? '; Secure' : '');
}

export function clearSessionCookie(secure: boolean): string {
  return SESSION_COOKIE_NAME +
    '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT' +
    (secure ? '; Secure' : '');
}

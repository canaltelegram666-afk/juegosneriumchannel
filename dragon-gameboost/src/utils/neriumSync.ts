import { RivalPlayer, GameState, AvatarIconId, AvatarFrameId, DuelHistoryEntry, DuelSettlement } from '../types/game';

const DRAGON_URL = import.meta.env.VITE_API_BASE_URL || 'https://nerium-dragon.canaltelegram666.workers.dev';
const SESSION_KEY = 'nerium.dragon.webSession.v1';

export interface DragonAccountUser {
  id?: number;
  username: string;
  displayName: string;
  avatarId: AvatarIconId;
  avatarDataUrl: string | null;
  unlockedRankFrames: Array<'gold' | 'silver' | 'bronze'>;
  equippedRankFrame: '' | 'gold' | 'silver' | 'bronze';
}

export interface DragonAuthResult {
  ok: boolean;
  session?: string;
  user?: DragonAccountUser;
  recoveryCode?: string;
  error?: string;
}

export interface NeriumProfileResult {
  ok: boolean;
  account?: DragonAccountUser;
  state?: Partial<GameState> | null;
  points?: number;
  streak?: number;
  feeds?: number;
  username?: string;
  firstName?: string;
  error?: string;
}

async function post(path: string, body: Record<string, unknown>) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${DRAGON_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({ ok: false, error: 'invalid_server_response' }));
    if(data?.error==='update_required')throw new Error('Han comenzado los nuevos duelos. Actualiza la página.')
    if (data?.error === 'rival_paused') throw new Error('Este jugador ha pausado los retos. No se han modificado los puntos ni se ha consumido el intento.');
    if (!response.ok && !data.error) data.error = `http_${response.status}`;
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export function getDragonSession(): string {
  try {
    return localStorage.getItem(SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function clearDragonSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}

function accountUser(raw: any): DragonAccountUser | undefined {
  if (!raw || typeof raw.username !== 'string') return undefined;
  return {
    id: Number(raw.id) || undefined,
    username: raw.username,
    displayName: String(raw.displayName || raw.first_name || raw.username),
    avatarId: (raw.avatarId || raw.avatar_id || 'dragon') as AvatarIconId,
    avatarDataUrl: raw.avatarDataUrl || raw.avatar_data_url || raw.photo_url || null,
    unlockedRankFrames: Array.isArray(raw.unlockedRankFrames)
      ? raw.unlockedRankFrames.filter((x: string) => ['gold', 'silver', 'bronze'].includes(x))
      : [],
    equippedRankFrame: (raw.equippedRankFrame || raw.equipped_rank_frame || '') as DragonAccountUser['equippedRankFrame'],
  };
}

export async function registerDragonAccount(payload: {
  username: string;
  password: string;
  displayName: string;
  avatarId: AvatarIconId;
  avatarDataUrl: string | null;
}): Promise<DragonAuthResult> {
  try {
    const data = await post('/api/account', { game: 'dragon', action: 'register', ...payload });
    if (data?.ok && data.session) localStorage.setItem(SESSION_KEY, data.session);
    return {
      ok: !!data?.ok,
      session: data?.session,
      user: accountUser(data?.user),
      recoveryCode: data?.recoveryCode,
      error: data?.error,
    };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function loginDragonAccount(username: string, password: string): Promise<DragonAuthResult> {
  try {
    const data = await post('/api/account', { game: 'dragon', action: 'login', identifier: username, password });
    if (data?.ok && data.session) localStorage.setItem(SESSION_KEY, data.session);
    return {
      ok: !!data?.ok,
      session: data?.session,
      user: accountUser(data?.user),
      error: data?.error,
    };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function recoverDragonPassword(
  username: string,
  recoveryCode: string,
  newPassword: string,
): Promise<{ ok: boolean; recoveryCode?: string; error?: string }> {
  try {
    const data = await post('/api/account', {
      game: 'dragon',
      action: 'recoverPassword',
      username,
      recoveryCode,
      newPassword,
    });
    return { ok: !!data?.ok, recoveryCode: data?.recoveryCode, error: data?.error };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function updateDragonAccountProfile(payload: {
  displayName: string;
  avatarId: AvatarIconId;
  avatarDataUrl: string | null;
  equippedRankFrame: '' | 'gold' | 'silver' | 'bronze';
}): Promise<{ ok: boolean; user?: DragonAccountUser; error?: string }> {
  const webSession = getDragonSession();
  if (!webSession) return { ok: false, error: 'account_session_required' };
  try {
    const data = await post('/api/account', { game: 'dragon', action: 'update', webSession, ...payload });
    return { ok: !!data?.ok, user: accountUser(data?.user), error: data?.error };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function changeDragonPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  const webSession = getDragonSession();
  if (!webSession) return { ok: false, error: 'account_session_required' };
  try {
    const data = await post('/api/account', {
      game: 'dragon',
      action: 'password',
      webSession,
      currentPassword,
      newPassword,
    });
    return { ok: !!data?.ok, error: data?.error };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function syncNeriumProfile(): Promise<NeriumProfileResult> {
  const webSession = getDragonSession();
  if (!webSession) return { ok: false, error: 'sin_sesion' };
  try {
    const data = await post('/api/game', { game: 'dragon', action: 'profile', webSession });
    if (!data?.ok) {
      if (data?.error === 'account_session_required' || data?.error === 'account_not_found') clearDragonSession();
      return { ok: false, error: data?.error || 'profile_unavailable' };
    }
    const account = accountUser(data.account || data.user);
    const state = data.state && typeof data.state === 'object' ? data.state as Partial<GameState> : null;
    return {
      ok: true,
      account,
      state,
      username: account?.username || data.user?.username,
      firstName: account?.displayName || data.user?.first_name,
      points: Number(state?.points ?? data.user?.points ?? 0),
      streak: Number(state?.streak ?? data.user?.streak ?? 1),
      feeds: Number(state?.feeds ?? data.user?.feeds ?? 0),
    };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function saveNeriumGameState(state: GameState): Promise<boolean> {
  const webSession = getDragonSession();
  if (!webSession) return false;
  const safeState: Record<string, unknown> = { ...state };
  delete safeState.passwordHash;
  delete safeState.rivals;
  delete safeState.avatarPhotoDataUrl;
  delete safeState.avatarPhotoSizeKb;
  delete safeState.neriumUsername;
  delete safeState.neriumConnected;
  try {
    const data = await post('/api/game', {
      game: 'dragon',
      action: 'save_state',
      webSession,
      state: safeState,
    });
    return !!data?.ok;
  } catch {
    return false;
  }
}

export async function fetchNeriumGroupTotal(): Promise<number | null> {
  try {
    const data = await post('/api/game', { game: 'dragon', action: 'leaderboard', offset: 0 });
    if (!data?.ok) return null;
    const total = Number(data.total_points);
    return Number.isFinite(total) && total >= 0 ? total : null;
  } catch {
    return null;
  }
}
export async function fetchNeriumLeaderboard(): Promise<RivalPlayer[] | null> {
  try {
    const data = await post('/api/game', { game: 'dragon', action: 'leaderboard', offset: 0 });
    if (!data?.ok || !Array.isArray(data.leaderboard)) return null;
    return data.leaderboard.map((row: any, idx: number) => {
      const points = Number(row.points || 0);
      const equipped = String(row.rank_frame || '');
      const rankFrame = ['gold', 'silver', 'bronze'].includes(equipped)
        ? (`rank_${equipped}` as AvatarFrameId)
        : (row.avatar_frame || 'iron') as AvatarFrameId;
      return {
        id: `remote-${row.username || idx}`,
        username: String(row.username || `jugador_${idx + 1}`).replace(/^@/, ''),
        displayName: row.display_name || row.first_name || row.username || `Jugador #${idx + 1}`,
        points,
        weeklyPoints: Number(row.weekly_points || 0),
        streak: Number(row.streak || 0),
        duelsPaused: String(row.duels_paused) === 'true',
        duelsWon: Number(row.duels_won || 0),
        bestCombo: Number(row.best_combo || 0),
        aura: (row.aura || 'crimson') as RivalPlayer['aura'],
        avatarIcon: (row.avatar_id || row.avatar_icon || 'dragon') as AvatarIconId,
        avatarFrame: rankFrame,
        avatarPhotoDataUrl: typeof row.avatar_data_url === 'string' ? row.avatar_data_url : null,
        isRemote: true,
      };
    });
  } catch {
    return null;
  }
}

export async function playSlots(version: number, day: string) {
  const data = await post('/api/game', {game:'dragon', action:'spin_slots', webSession:getDragonSession(), version, day});
  if (!data.ok) throw new Error(data.error === 'no_spins' ? 'No quedan tiradas.' : 'Vuelve a abrir el juego para sincronizar las tiradas.');
  return data as {index:number; chest:number; patch:Partial<GameState>};
}

export async function setDuelsPaused(paused:boolean){
  const webSession=getDragonSession()
  if(!webSession) throw new Error('Sesión caducada')
  const result=await post('/api/game',{game:'dragon',action:'set_duels_paused',webSession,paused})
  if(!result?.ok || result.paused!==paused) throw new Error('No se pudo confirmar la disponibilidad')
}

export async function shareNeriumAchievements(): Promise<{ ok: boolean; error?: string }> {
  const webSession = getDragonSession();
  if (!webSession) return { ok: false, error: 'account_session_required' };
  try {
    const data = await post('/api/game', { game: 'dragon', action: 'shareAchievements', webSession });
    return { ok: !!data?.ok, error: data?.error };
  } catch {
    return { ok: false, error: 'connection_failed' };
  }
}

export async function recordNeriumDuel(rivalUsername: string, playerWon: boolean, duelId: string): Promise<DuelSettlement> {
  const webSession = getDragonSession();
  if (!webSession) throw new Error('Tu sesión ha caducado. Vuelve a entrar en el juego.');
  const data = await post('/api/game', { game: 'dragon', action: 'record_duel', webSession, rivalUsername, playerWon, duelId });
  if (!data?.ok) {
    const messages: Record<string, string> = {
      daily_duel_limit_reached: 'Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.',
      rival_not_found: 'No se ha podido localizar la cuenta del rival. Actualiza la clasificación e inténtalo de nuevo.',
      self_duel_not_allowed: 'No puedes desafiarte a ti mismo.',
      duel_id_conflict: 'Este duelo ya fue registrado con otro resultado.',
    };
    throw new Error(messages[String(data?.error)] || 'No se pudo registrar el resultado del duelo. Inténtalo de nuevo.');
  }
  return {
    playerWon: !!data.playerWon,
    playerDelta: Number(data.playerDelta) || 0,
    rivalDelta: Number(data.rivalDelta) || 0,
    winnerXpAwarded: Number(data.winnerXpAwarded) || 0,
    loserXpLost: Number(data.loserXpLost) || 0,
    playerPoints: Number(data.playerPoints) || 0,
    playerWeeklyPoints: Number(data.playerWeeklyPoints) || 0,
    rivalPoints: Number(data.rivalPoints) || 0,
    rivalWeeklyPoints: Number(data.rivalWeeklyPoints) || 0,
    playerDuelsPlayed: Number(data.playerDuelsPlayed) || 0,
    playerDuelsWon: Number(data.playerDuelsWon) || 0,
    playerDuelsPlayedToday: Number(data.playerDuelsPlayedToday) || 0,
    playerDuelsWonToday: Number(data.playerDuelsWonToday) || 0,
    weekStartUtc: String(data.weekStartUtc || ''),
  };
}

export async function fetchNeriumDuelHistory(): Promise<DuelHistoryEntry[] | null> {
  const webSession = getDragonSession();
  if (!webSession) return null;
  try {
    const data = await post('/api/game', { game: 'dragon', action: 'duel_history', webSession });
    if (!data?.ok || !Array.isArray(data.duels)) return null;
    return data.duels.map((row: any) => ({
      id: Number(row.id) || 0,
      challengerUsername: String(row.challenger_username || ''),
      challengerDisplayName: String(row.challenger_display_name || row.challenger_username || 'Jugador'),
      opponentUsername: String(row.opponent_username || ''),
      opponentDisplayName: String(row.opponent_display_name || row.opponent_username || 'Jugador'),
      winnerUsername: String(row.winner_username || ''),
      winnerDisplayName: String(row.winner_display_name || row.winner_username || 'Jugador'),
      loserUsername: String(row.loser_username || ''),
      loserDisplayName: String(row.loser_display_name || row.loser_username || 'Jugador'),
      winnerXpAwarded: Number(row.winner_xp_awarded) || 0,
      loserXpLost: Number(row.loser_xp_lost) || 0,
      createdAt: String(row.created_at || ''),
    }));
  } catch {
    return null;
  }
}

export async function playRequest(action:string,params:Record<string,unknown>={}){
 const data=await post('/api/game',{game:'dragon',webSession:getDragonSession(),action,...params})
 const errors:Record<string,string>={limit:'Has agotado tus desafíos de hoy.',paused:'Este jugador ha pausado los retos.',inactive:'Disponible a partir del reinicio del 24 de diciembre.',rival:'El rival no está disponible.',missing:'Este duelo ya no está disponible.',device:'Este navegador no admite los avisos en este dispositivo.'}
 if(!data.ok)throw Error(errors[data.error]||'No se pudo conectar. Inténtalo de nuevo.')
 return data
}

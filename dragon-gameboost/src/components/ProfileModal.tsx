import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Camera,
  Check,
  HelpCircle,
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AVATAR_FRAMES,
  AVATAR_ICONS,
  getLeagueForXp,
  PLAYER_TITLES,
} from '../data/gameData';
import { AvatarFrameId, AvatarIconId, GameState } from '../types/game';
import { compressProfileImage } from '../utils/imageCompression';
import { setDuelsPaused, changeDragonPassword, syncNeriumProfile, updateDragonAccountProfile } from '../utils/neriumSync';
import { AvatarBadge, AvatarIconGraphic } from './AvatarBadge';

interface ProfileModalProps {
  open: boolean;
  gameState: GameState;
  onClose: () => void;
  onUpdateProfile: (patch: Partial<GameState>) => void;
  onNeriumSynced: (points: number, streak: number, feeds: number, name: string, user: string) => void;
  onStartTutorial: () => void;
  onResetGame: () => void;
}

export function ProfileModal({
  open,
  gameState,
  onClose,
  onUpdateProfile,
  onNeriumSynced,
  onStartTutorial,
  onResetGame,
}: ProfileModalProps) {
  const [savingPause,setSavingPause]=useState(false)
  const [pauseError,setPauseError]=useState(false)
  async function toggleDuels(){
    if(savingPause)return
    const duelsPaused=!gameState.duelsPaused
    setSavingPause(true)
    setPauseError(false)
    try{
      await setDuelsPaused(duelsPaused)
      onUpdateProfile({duelsPaused})
    }catch{ setPauseError(true) }
    finally{setSavingPause(false)}
  }
  const [tab, setTab] = useState<'identity' | 'avatar' | 'account'>('identity');
  const [displayName, setDisplayName] = useState(gameState.playerName);
  const [selectedTitle, setSelectedTitle] = useState(gameState.selectedTitle);
  const [selectedIcon, setSelectedIcon] = useState<AvatarIconId>(gameState.avatarIcon);
  const [selectedFrame, setSelectedFrame] = useState<AvatarFrameId>(gameState.selectedFrame);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(gameState.avatarPhotoDataUrl);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(gameState.avatarPhotoSizeKb);
  const [compressionNote, setCompressionNote] = useState('');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // NERIUM sync & reset confirmation
  const [syncBusy, setSyncBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(gameState.playerName);
    setSelectedTitle(gameState.selectedTitle);
    setSelectedIcon(gameState.avatarIcon);
    setSelectedFrame(gameState.selectedFrame);
    setPhotoDataUrl(gameState.avatarPhotoDataUrl);
    setPhotoSizeKb(gameState.avatarPhotoSizeKb);
    setCompressionNote('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setStatusMsg(null);
    setConfirmReset(false);
  }, [open, gameState.playerName, gameState.selectedTitle, gameState.avatarIcon, gameState.selectedFrame, gameState.avatarPhotoDataUrl, gameState.avatarPhotoSizeKb]);

  if (!open) return null;

  const league = getLeagueForXp(gameState.points);

  const rankFrameValue = (frameId: AvatarFrameId): '' | 'gold' | 'silver' | 'bronze' => {
    if (frameId === 'rank_gold') return 'gold';
    if (frameId === 'rank_silver') return 'silver';
    if (frameId === 'rank_bronze') return 'bronze';
    return '';
  };

  const saveAccountProfile = async (name = displayName.trim()) => {
    const result = await updateDragonAccountProfile({
      displayName: name,
      avatarId: selectedIcon,
      avatarDataUrl: photoDataUrl,
      equippedRankFrame: rankFrameValue(selectedFrame),
    });
    if (!result.ok) {
      const message = result.error === 'rank_frame_locked'
        ? 'Ese marco de podio todavía no está desbloqueado.'
        : result.error === 'account_session_required'
          ? 'Tu sesión ha caducado. Vuelve a iniciar sesión.'
          : 'No se pudo guardar el perfil en NERIUM.';
      setStatusMsg({ type: 'err', text: message });
      return false;
    }
    onUpdateProfile({
      playerName: name,
      avatarIcon: selectedIcon,
      avatarPhotoDataUrl: photoDataUrl,
      avatarPhotoSizeKb: photoSizeKb,
      selectedFrame,
      unlockedRankFrames: result.user?.unlockedRankFrames || gameState.unlockedRankFrames,
    });
    return true;
  };

  const handleSaveIdentity = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 24) {
      setStatusMsg({ type: 'err', text: 'El nombre visible debe tener entre 2 y 24 caracteres.' });
      return;
    }

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword) {
        setStatusMsg({ type: 'err', text: 'Introduce tu contraseña actual para cambiarla.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        setStatusMsg({ type: 'err', text: 'La nueva contraseña debe tener entre 8 y 128 caracteres.' });
        return;
      }
      if (newPassword !== confirmPassword) {
        setStatusMsg({ type: 'err', text: 'Las nuevas contraseñas no coinciden.' });
        return;
      }
      const passwordResult = await changeDragonPassword(currentPassword, newPassword);
      if (!passwordResult.ok) {
        setStatusMsg({
          type: 'err',
          text: passwordResult.error === 'current_password_incorrect'
            ? 'La contraseña actual no es correcta.'
            : 'No se pudo cambiar la contraseña. Comprueba tu sesión.',
        });
        return;
      }
    }

    const saved = await saveAccountProfile(cleanName);
    if (!saved) return;
    onUpdateProfile({ selectedTitle, passwordHash: null });
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setStatusMsg({
      type: 'ok',
      text: newPassword ? 'Perfil y contraseña actualizados en NERIUM.' : 'Nombre visible y título guardados en NERIUM.',
    });
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    try {
      const result = await compressProfileImage(file);
      setPhotoDataUrl(result.dataUrl);
      setPhotoSizeKb(result.sizeKb);
      setCompressionNote(
        `Comprimida automáticamente: ${result.originalKb} KB → ${result.sizeKb} KB (${result.width}×${result.height})`
      );
      setStatusMsg({ type: 'ok', text: 'Fotografía preparada. Pulsa «Guardar avatar y marco» para sincronizarla.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo procesar la fotografía.',
      });
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl(null);
    setPhotoSizeKb(null);
    setCompressionNote('');
    setStatusMsg({ type: 'ok', text: 'Fotografía eliminada. Guarda los cambios para sincronizar el icono.' });
  };

  const handleSelectIcon = (iconId: AvatarIconId) => {
    setSelectedIcon(iconId);
    if (photoDataUrl) {
      setStatusMsg({
        type: 'ok',
        text: 'Icono actualizado. Pulsa "Eliminar foto" si quieres mostrar el icono.',
      });
    }
  };

  const handleSelectFrame = (frameId: AvatarFrameId) => {
    setSelectedFrame(frameId);
    setStatusMsg({ type: 'ok', text: 'Marco seleccionado. Pulsa «Guardar avatar y marco» para sincronizarlo.' });
  };

  const handleSaveAvatar = async () => {
    const cleanName = displayName.trim() || gameState.playerName;
    const saved = await saveAccountProfile(cleanName);
    if (saved) setStatusMsg({ type: 'ok', text: 'Avatar y marco sincronizados con tu cuenta NERIUM.' });
  };

  const handleSync = async () => {
    setSyncBusy(true);
    setStatusMsg(null);
    const result = await syncNeriumProfile();
    if (result.ok) {
      onNeriumSynced(
        result.points || 0,
        result.streak || 1,
        result.feeds || 0,
        result.firstName || displayName,
        result.username || gameState.username
      );
      if (result.account) {
        const nextFrame = result.account.equippedRankFrame
          ? (`rank_${result.account.equippedRankFrame}` as AvatarFrameId)
          : gameState.selectedFrame;
        setDisplayName(result.account.displayName);
        setSelectedIcon(result.account.avatarId);
        setPhotoDataUrl(result.account.avatarDataUrl);
        setSelectedFrame(nextFrame);
        onUpdateProfile({
          playerName: result.account.displayName,
          avatarIcon: result.account.avatarId,
          avatarPhotoDataUrl: result.account.avatarDataUrl,
          selectedFrame: nextFrame,
          unlockedRankFrames: result.account.unlockedRankFrames,
        });
      }
      setStatusMsg({ type: 'ok', text: 'Perfil y progreso sincronizados con NERIUM.' });
    } else {
      setStatusMsg({
        type: 'err',
        text: result.error === 'sin_sesion'
          ? 'Inicia sesión con tu cuenta NERIUM para sincronizar.'
          : 'No se pudo sincronizar. Comprueba tu conexión e inténtalo de nuevo.',
      });
    }
    setSyncBusy(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#5B212C] bg-[#130B0E] p-5 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#2C171B] pb-4">
          <div className="flex items-center gap-4">
            <AvatarBadge
              iconId={selectedIcon}
              frameId={selectedFrame}
              photoDataUrl={photoDataUrl}
              alt={displayName}
              size="lg"
            />
            <div>
              <h2 id="profile-title" className="font-display text-xl font-bold text-white">
                {displayName || gameState.playerName}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#C8B7BA]">
                <span className="font-mono-num text-[#FF7A86]">@{gameState.username}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedTitle}</span>
                <span aria-hidden="true">·</span>
                <span>Liga {league.name}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes de perfil"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1E1115] text-[#D9C4C8] hover:border-[#E62E3D] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[#583036] bg-[#211216] p-3">
          <button type="button" role="switch" aria-checked={!!gameState.duelsPaused}
            aria-label="No recibir retos" disabled={savingPause} onClick={toggleDuels}
            className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-bold text-white">
            No recibir retos
            <span className={'flex h-6 w-11 shrink-0 items-center rounded-full p-1 '+(gameState.duelsPaused?'justify-end bg-[#d12639]':'bg-[#6d5359]')}>
              <span className="h-4 w-4 rounded-full bg-white"/>
            </span>
          </button>
          <p role="status" className="text-xs text-[#e2c6bd]">{savingPause?'Guardando…':gameState.duelsPaused?'No recibirás desafíos de otros jugadores.':'Puedes recibir desafíos de otros jugadores.'}</p>
          {pauseError&&<p role="alert" className="mt-2 text-sm text-amber-300">No se pudo confirmar el cambio. Vuelve a intentarlo.</p>}
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#0A0708] p-1">
          {(
            [
              ['identity', 'Identidad y clave'],
              ['avatar', 'Iconos, foto y marcos'],
              ['account', 'Tutorial y cuenta'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setStatusMsg(null);
              }}
              className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#2C1318] text-white'
                  : 'text-[#A89297] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Status Alert */}
        {statusMsg && (
          <div
            role="status"
            className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              statusMsg.type === 'ok'
                ? 'border-[#2D5B45] bg-[#102119] text-[#6EE7B7]'
                : 'border-[#7F1D1D] bg-[#240D10] text-[#FCA5A5]'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* TAB 1: IDENTITY & PASSWORD */}
        {tab === 'identity' && (
          <form onSubmit={handleSaveIdentity} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profileDisplayName" className="block text-xs font-semibold text-[#DFCED1]">
                  Nombre visible (editable)
                </label>
                <input
                  id="profileDisplayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  minLength={2}
                  maxLength={24}
                  required
                  className="mt-1.5 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]"
                />
              </div>

              <div>
                <label htmlFor="profileUsernameFixed" className="flex items-center gap-1.5 text-xs font-semibold text-[#DFCED1]">
                  <Lock className="h-3 w-3 text-[#B89FA4]" aria-hidden="true" />
                  Nombre de usuario (fijo)
                </label>
                <input
                  id="profileUsernameFixed"
                  value={`@${gameState.username}`}
                  readOnly
                  disabled
                  className="font-mono-num mt-1.5 w-full cursor-not-allowed rounded-xl border border-[#2C171B] bg-[#0E090B] px-3.5 py-2.5 text-sm text-[#8F7B80]"
                />
              </div>
            </div>

            {/* Competitive Title */}
            <div>
              <label htmlFor="profileTitleSelect" className="block text-xs font-semibold text-[#DFCED1]">
                Título competitivo desbloqueado
              </label>
              <select
                id="profileTitleSelect"
                value={selectedTitle}
                onChange={(e) => setSelectedTitle(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]"
              >
                {PLAYER_TITLES.map((t) => {
                  const unlocked = gameState.points >= t.minXp && gameState.duelsWon >= t.minDuels;
                  return (
                    <option key={t.id} value={t.id} disabled={!unlocked}>
                      {t.id}
                      {!unlocked ? ` (Requiere ${t.minXp} XP / ${t.minDuels} duelos)` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Password Change */}
            <div className="rounded-xl border border-[#321A20] bg-[#160D10] p-4">
              <h3 className="text-sm font-bold text-white">Cambiar contraseña</h3>
              <p className="mt-0.5 text-xs text-[#B89FA4]">
                Deja estos campos vacíos si solo quieres actualizar tu nombre visible o título.
              </p>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="curPass" className="block text-[11px] font-semibold text-[#C8B7BA]">
                    Contraseña actual
                  </label>
                  <input
                    id="curPass"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••"
                    className="mt-1 w-full rounded-lg border border-[#3C1D24] bg-[#0B0708] px-3 py-2 text-xs text-white outline-none focus:border-[#E62E3D]"
                  />
                </div>
                <div>
                  <label htmlFor="newPass" className="block text-[11px] font-semibold text-[#C8B7BA]">
                    Nueva contraseña
                  </label>
                  <input
                    id="newPass"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mín. 6 caracteres"
                    className="mt-1 w-full rounded-lg border border-[#3C1D24] bg-[#0B0708] px-3 py-2 text-xs text-white outline-none focus:border-[#E62E3D]"
                  />
                </div>
                <div>
                  <label htmlFor="confPass" className="block text-[11px] font-semibold text-[#C8B7BA]">
                    Confirmar nueva
                  </label>
                  <input
                    id="confPass"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite la clave"
                    className="mt-1 w-full rounded-lg border border-[#3C1D24] bg-[#0B0708] px-3 py-2 text-xs text-white outline-none focus:border-[#E62E3D]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#E62E3D] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"
            >
              Guardar cambios de perfil
            </button>
          </form>
        )}

        {/* TAB 2: 8 ICONS, PHOTO UPLOAD WITH COMPRESSION, REMOVE PHOTO, UNLOCKABLE FRAMES */}
        {tab === 'avatar' && (
          <div className="mt-4 space-y-5">
            {/* Photo Upload + Compression + Remove */}
            <div className="rounded-xl border border-[#341A20] bg-[#160E11] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Fotografía personalizada</h3>
                  <p className="text-xs text-[#B89FA4]">
                    Se recorta y comprime automáticamente a 256×256 WebP/JPG.
                    {photoSizeKb ? ` Actual: ${photoSizeKb} KB.` : ''}
                  </p>
                  {compressionNote && (
                    <p className="font-mono-num mt-1 text-[11px] text-[#34D399]">{compressionNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#E62E3D] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{photoDataUrl ? 'Cambiar foto' : 'Subir fotografía'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>

                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="flex items-center gap-1.5 rounded-lg border border-[#5B212C] bg-[#221015] px-3 py-2 text-xs font-semibold text-[#FCA5A5] hover:border-[#E62E3D] hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Eliminar foto (usar icono)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 8 Preset Icons */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">8 iconos predeterminados</h3>
                <span className="text-xs text-[#B89FA4]">
                  {photoDataUrl ? 'Elimina tu foto para mostrar el icono' : 'Icono activo'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {AVATAR_ICONS.map((icon) => {
                  const active = selectedIcon === icon.id;
                  return (
                    <button
                      key={icon.id}
                      type="button"
                      onClick={() => handleSelectIcon(icon.id)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 transition-colors ${
                        active
                          ? 'border-[#E62E3D] bg-[#291118]'
                          : 'border-[#321A20] bg-[#160E11] hover:border-[#6A2B37]'
                      }`}
                    >
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full"
                        style={{ backgroundColor: icon.bgHex }}
                      >
                        <AvatarIconGraphic
                          iconId={icon.id}
                          className="h-5 w-5"
                          color={icon.accentHex}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-[#EFE3E5]">{icon.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unlockable Frames */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Marcos desbloqueables</h3>
                <span className="text-xs text-[#B89FA4]">Compite para desbloquear todos</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {AVATAR_FRAMES.map((frame) => {
                  const unlocked = frame.checkUnlocked(gameState);
                  const active = selectedFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleSelectFrame(frame.id)}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#E62E3D] bg-[#291118]'
                          : unlocked
                            ? 'border-[#341A20] bg-[#160E11] hover:border-[#6A2B37]'
                            : 'cursor-not-allowed border-[#241317] bg-[#10090B] opacity-55'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <AvatarBadge
                          iconId={selectedIcon}
                          frameId={frame.id}
                          photoDataUrl={photoDataUrl}
                          size="sm"
                        />
                        <div>
                          <div className="text-xs font-bold text-white">{frame.name}</div>
                          <div className="text-[11px] text-[#B89FA4]">{frame.requirementText}</div>
                        </div>
                      </div>
                      {active ? (
                        <Check className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
                      ) : !unlocked ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#8F7B80]" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveAvatar}
              className="w-full rounded-xl bg-[#E62E3D] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"
            >
              Guardar avatar y marco en NERIUM
            </button>
          </div>
        )}

        {/* TAB 3: TUTORIAL, SYNC & ACCOUNT RESET */}
        {tab === 'account' && (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTutorial();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#6E491B] bg-[#21160C] px-4 py-3 text-sm font-bold text-[#FDE68A] transition-colors hover:border-[#F59E0B]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              Iniciar tutorial interactivo del juego
            </button>

            <button
              type="button"
              disabled={syncBusy}
              onClick={handleSync}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#472028] bg-[#1C1013] px-4 py-3 text-xs font-semibold text-[#F4D9DC] hover:border-[#E62E3D] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
              {gameState.neriumConnected ? 'Resincronizar con NERIUM' : 'Sincronizar con NERIUM'}
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#341A20] bg-[#120B0D] px-4 py-2.5 text-xs font-medium text-[#A89297] hover:text-[#FB7185]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Cerrar sesión y crear cuenta nueva
              </button>
            ) : (
              <div className="rounded-xl border border-[#7F1D1D] bg-[#240D10] p-3.5 text-center">
                <p className="text-xs font-semibold text-[#FCA5A5]">
                  ¿Seguro? Esto reiniciará tu progreso local y abrirá la creación de cuenta nueva.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-[#3C1D24] bg-[#170E11] px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetGame();
                      onClose();
                    }}
                    className="rounded-lg bg-[#E62E3D] px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Confirmar reinicio
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

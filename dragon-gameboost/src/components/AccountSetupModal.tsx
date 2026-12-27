import { ChangeEvent, FormEvent, useState } from 'react';
import { Camera, Check, Copy, Flame, KeyRound, Lock, UserPlus } from 'lucide-react';
import { AVATAR_ICONS } from '../data/gameData';
import type { AvatarIconId } from '../types/game';
import { compressProfileImage } from '../utils/imageCompression';
import type { DragonAccountUser } from '../utils/neriumSync';
import {
  loginDragonAccount,
  recoverDragonPassword,
  registerDragonAccount,
} from '../utils/neriumSync';
import { AvatarBadge, AvatarIconGraphic } from './AvatarBadge';

interface AccountSetupModalProps {
  open: boolean;
  onAuthenticated: (user: DragonAccountUser, isNewAccount: boolean) => Promise<void> | void;
}

type AuthMode = 'login' | 'register' | 'recover';

export function AccountSetupModal({ open, onAuthenticated }: AccountSetupModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [playerName, setPlayerName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [avatarIcon, setAvatarIcon] = useState<AvatarIconId>('dragon');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingAccount, setPendingAccount] = useState<DragonAccountUser | null>(null);
  const [newRecoveryCode, setNewRecoveryCode] = useState('');
  const [codeSaved, setCodeSaved] = useState(false);

  if (!open) return null;

  const cleanUsername = () => username.trim().toLowerCase().replace(/^@/, '');
  const formatCode = (code: string) => code.match(/.{1,4}/g)?.join('-') || code;

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const result = await compressProfileImage(file);
      setPhotoDataUrl(result.dataUrl);
      setPhotoSizeKb(result.sizeKb);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'No se pudo procesar la foto.');
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    const user = cleanUsername();
    if (!user || !password) {
      setErrorMsg('Introduce tu usuario y contraseña.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    const result = await loginDragonAccount(user, password);
    setSubmitting(false);
    if (!result.ok || !result.user) {
      setErrorMsg(result.error === 'connection_failed'
        ? 'No se pudo conectar con NERIUM. Inténtalo de nuevo.'
        : 'Usuario o contraseña incorrectos.');
      return;
    }
    setPassword('');
    await onAuthenticated(result.user, false);
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    const name = playerName.trim();
    const user = cleanUsername();
    if (name.length < 2 || name.length > 24) {
      setErrorMsg('El nombre visible debe tener entre 2 y 24 caracteres.');
      return;
    }
    if (!/^[a-z0-9_-]{3,24}$/.test(user)) {
      setErrorMsg('El usuario fijo debe tener 3–24 caracteres: letras, números, _ o -.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    const result = await registerDragonAccount({
      username: user,
      password,
      displayName: name,
      avatarId: avatarIcon,
      avatarDataUrl: photoDataUrl,
    });
    setSubmitting(false);

    if (!result.ok || !result.user || !result.recoveryCode) {
      const messages: Record<string, string> = {
        username_taken: 'Ese nombre de usuario ya está registrado.',
        invalid_username: 'El nombre de usuario no es válido.',
        invalid_password: 'La contraseña debe tener entre 8 y 128 caracteres.',
        connection_failed: 'No se pudo conectar con NERIUM. Inténtalo de nuevo.',
      };
      setErrorMsg(messages[result.error || ''] || 'No se pudo crear la cuenta.');
      return;
    }

    setPendingAccount(result.user);
    setNewRecoveryCode(result.recoveryCode);
    setCodeSaved(false);
  };

  const handleRecover = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8 || newPassword.length > 128) {
      setErrorMsg('La nueva contraseña debe tener entre 8 y 128 caracteres.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    const result = await recoverDragonPassword(cleanUsername(), recoveryCode, newPassword);
    setSubmitting(false);
    if (!result.ok || !result.recoveryCode) {
      setErrorMsg(result.error === 'connection_failed'
        ? 'No se pudo conectar con NERIUM. Inténtalo de nuevo.'
        : 'Usuario o código incorrectos, o recuperación temporalmente bloqueada.');
      return;
    }
    setNewRecoveryCode(result.recoveryCode);
    setCodeSaved(false);
    setMode('recover');
    setRecoveryCode('');
    setNewPassword('');
    setErrorMsg('Contraseña restablecida. Guarda el nuevo código antes de volver al acceso.');
  };

  const continueAfterRegistration = async () => {
    if (!pendingAccount || !codeSaved) return;
    const account = pendingAccount;
    setPendingAccount(null);
    setNewRecoveryCode('');
    setPassword('');
    setCodeSaved(false);
    setMode('login');
    await onAuthenticated(account, true);
  };

  const returnToLogin = () => {
    setNewRecoveryCode('');
    setCodeSaved(false);
    setMode('login');
    setPassword('');
    setErrorMsg('Contraseña restablecida. Ya puedes iniciar sesión.');
  };

  const copyRecoveryCode = async () => {
    try {
      await navigator.clipboard.writeText(newRecoveryCode);
      setCodeSaved(true);
      setErrorMsg('Código copiado. Guárdalo fuera del juego.');
    } catch {
      setErrorMsg('No se pudo copiar. Selecciona el código y cópialo manualmente.');
    }
  };

  const isRecoveryResult = mode === 'recover' && !!newRecoveryCode;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/90 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-title"
    >
      <div className="my-auto max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#6E2634] bg-[#120A0D] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2A1016]">
            <Flame className="h-5 w-5 text-[#E62E3D]" aria-hidden="true" />
          </div>
          <div>
            <h2 id="setup-title" className="font-display text-xl font-bold text-white">
              {pendingAccount ? 'Cuenta creada' : mode === 'register' ? 'Crea tu cuenta de Entrenador' : mode === 'recover' ? 'Recuperar contraseña' : 'Bienvenido a NERIUM'}
            </h2>
            <p className="text-xs text-[#C8B7BA]">
              {pendingAccount ? 'Un último paso: guarda tu código personal de recuperación.' : 'Tu cuenta funciona en PC, móvil y tablet. No necesitas correo ni Telegram.'}
            </p>
          </div>
        </div>

        {pendingAccount ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#8A6427] bg-[#241A0D] p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#FDE68A]">
                <KeyRound className="h-4 w-4" /> Código personal de recuperación
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#E8D8B5]">
                Este código solo se muestra ahora. Si olvidas tu contraseña, lo necesitarás junto a tu nombre de usuario. NERIUM no utiliza correo electrónico para recuperar cuentas.
              </p>
              <code className="mt-3 block select-all break-all rounded-lg bg-[#0A0807] p-3 text-center font-mono-num text-sm tracking-wider text-white">
                {formatCode(newRecoveryCode)}
              </code>
              <button
                type="button"
                onClick={copyRecoveryCode}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#8A6427] bg-[#3A2910] px-3 py-2 text-xs font-bold text-[#FDE68A]"
              >
                {codeSaved ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {codeSaved ? 'Código copiado' : 'Copiar código'}
              </button>
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-[#E6D8DA]">
              <input type="checkbox" checked={codeSaved} onChange={(e) => setCodeSaved(e.target.checked)} className="mt-0.5 accent-[#E62E3D]" />
              He guardado mi código en un lugar seguro.
            </label>
            <button
              type="button"
              onClick={continueAfterRegistration}
              disabled={!codeSaved}
              className="w-full rounded-xl bg-[#E62E3D] px-4 py-3 text-sm font-bold text-white hover:bg-[#F43F5E] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Entrar al Dragón y comenzar el tutorial
            </button>
          </div>
        ) : isRecoveryResult ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#8A6427] bg-[#241A0D] p-4">
              <div className="text-sm font-bold text-[#FDE68A]"><img className="inline h-5 w-5" alt="" src={import.meta.env.BASE_URL+"iconos/1f510.svg"}/> Tu nuevo código de recuperación</div>
              <p className="mt-2 text-xs text-[#E8D8B5]">El código anterior ya no sirve. Guarda este nuevo código antes de volver al inicio de sesión.</p>
              <code className="mt-3 block select-all break-all rounded-lg bg-[#0A0807] p-3 text-center font-mono-num text-sm tracking-wider text-white">{formatCode(newRecoveryCode)}</code>
              <button type="button" onClick={copyRecoveryCode} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#8A6427] bg-[#3A2910] px-3 py-2 text-xs font-bold text-[#FDE68A]">
                {codeSaved ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {codeSaved ? 'Código copiado' : 'Copiar código'}
              </button>
            </div>
            <button type="button" onClick={returnToLogin} disabled={!codeSaved} className="w-full rounded-xl bg-[#E62E3D] px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Volver al inicio de sesión</button>
          </div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#090708] p-1">
              <button type="button" onClick={() => { setMode('login'); setErrorMsg(''); }} className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === 'login' ? 'bg-[#32131A] text-white' : 'text-[#A89297]'}`}>Iniciar sesión</button>
              <button type="button" onClick={() => { setMode('register'); setErrorMsg(''); }} className={`rounded-lg px-3 py-2 text-xs font-bold ${mode === 'register' ? 'bg-[#32131A] text-white' : 'text-[#A89297]'}`}>Crear cuenta</button>
            </div>

            {mode === 'register' && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#341A20] bg-[#170E11] p-3.5">
                  <AvatarBadge iconId={avatarIcon} frameId="iron" photoDataUrl={photoDataUrl} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">Tu imagen de perfil</div>
                    <p className="text-[11px] text-[#B89FA4]">{photoSizeKb ? `Foto comprimida (${photoSizeKb} KB)` : 'Elige uno de los 8 iconos o sube una foto.'}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#4D222B] bg-[#241217] px-3 py-1.5 text-xs font-semibold text-white">
                        <Camera className="h-3.5 w-3.5 text-[#F59E0B]" />
                        {photoDataUrl ? 'Cambiar foto' : 'Subir foto'}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUpload} className="sr-only" />
                      </label>
                      {photoDataUrl && <button type="button" onClick={() => { setPhotoDataUrl(null); setPhotoSizeKb(null); }} className="rounded-lg border border-[#4D222B] px-2.5 py-1.5 text-xs text-[#FCA5A5]">Quitar foto</button>}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {AVATAR_ICONS.map((icon) => (
                    <button key={icon.id} type="button" onClick={() => { setAvatarIcon(icon.id); setPhotoDataUrl(null); setPhotoSizeKb(null); }} className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${!photoDataUrl && avatarIcon === icon.id ? 'border-[#E62E3D] bg-[#291118]' : 'border-[#2E181D] bg-[#150D10]'}`}>
                      <div className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: icon.bgHex }}><AvatarIconGraphic iconId={icon.id} className="h-4 w-4" color={icon.accentHex} /></div>
                      <span className="text-[10px] font-semibold text-[#DFCED1]">{icon.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={mode === 'login' ? handleLogin : mode === 'register' ? handleRegister : handleRecover} className="mt-4 space-y-3">
              {mode === 'register' && (
                <div>
                  <label htmlFor="setupDisplay" className="block text-xs font-semibold text-[#DFCED1]">Nombre visible</label>
                  <input id="setupDisplay" value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Ej. Nerea Fuego" maxLength={24} required className="mt-1 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]" />
                </div>
              )}
              <div>
                <label htmlFor="setupUser" className="block text-xs font-semibold text-[#DFCED1]">Nombre de usuario {mode === 'register' ? '(fijo)' : ''}</label>
                <input id="setupUser" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ej. nerea_99" maxLength={24} autoComplete="username" required className="mt-1 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]" />
              </div>
              {mode !== 'recover' ? (
                <div>
                  <label htmlFor="setupPass" className="block text-xs font-semibold text-[#DFCED1]">Contraseña {mode === 'register' ? '(mínimo 8 caracteres)' : ''}</label>
                  <input id="setupPass" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" minLength={mode === 'register' ? 8 : undefined} required className="mt-1 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]" />
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="setupRecovery" className="block text-xs font-semibold text-[#DFCED1]">Código personal de recuperación</label>
                    <input id="setupRecovery" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="Código guardado al crear la cuenta" autoComplete="off" required className="mt-1 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]" />
                  </div>
                  <div>
                    <label htmlFor="setupNewPass" className="block text-xs font-semibold text-[#DFCED1]">Nueva contraseña</label>
                    <input id="setupNewPass" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required className="mt-1 w-full rounded-xl border border-[#3C1D24] bg-[#0B0708] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#E62E3D]" />
                  </div>
                </>
              )}

              {errorMsg && <p role="alert" className="text-xs font-semibold text-[#FCA5A5]">{errorMsg}</p>}

              <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E62E3D] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E] disabled:opacity-50">
                {mode === 'register' ? <UserPlus className="h-4 w-4" /> : mode === 'recover' ? <KeyRound className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {submitting ? 'Conectando…' : mode === 'register' ? 'Crear cuenta' : mode === 'recover' ? 'Restablecer contraseña' : 'Entrar al juego'}
              </button>
            </form>

            {mode === 'login' && <button type="button" onClick={() => { setMode('recover'); setErrorMsg(''); }} className="mt-3 w-full text-center text-xs font-semibold text-[#FF9BAD] hover:text-white">¿Has olvidado tu contraseña?</button>}
            {mode === 'recover' && <button type="button" onClick={() => { setMode('login'); setErrorMsg(''); }} className="mt-3 w-full text-center text-xs font-semibold text-[#C8B7BA]">Volver al inicio de sesión</button>}
          </>
        )}
      </div>
    </div>
  );
}

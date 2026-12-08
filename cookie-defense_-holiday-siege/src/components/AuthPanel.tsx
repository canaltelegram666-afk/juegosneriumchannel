import React, { useState } from 'react';
import { LogIn, LogOut, UserPlus } from 'lucide-react';
import { PlayerProfile } from '../types/game';
import {
  loginWithPasswordApi,
  registerWithPasswordApi,
  recoverPasswordApi,
} from '../utils/apiClient';

interface AuthPanelProps {
  signedInUser: string | null;
  syncError: string | null;
  onAuthenticated: (profile: PlayerProfile, username: string) => void;
  onSignOut: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({
  signedInUser,
  syncError,
  onAuthenticated,
  onSignOut,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (authMode === 'login') {
        const res = await loginWithPasswordApi(username, password);
        setPassword('');
        onAuthenticated(res.profile, res.username);
      } else {
        const res = await registerWithPasswordApi(username, password);
        setIssuedRecoveryCode(res.recoveryCode);
        setPassword('');
        onAuthenticated(res.profile, res.username);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverPassword = async () => {
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(cleanUsername)) {
      setRecoveryMessage('Introduce el nombre de usuario de la cuenta.');
      return;
    }
    if (recoveryPassword.length < 8 || recoveryPassword.length > 128) {
      setRecoveryMessage('La nueva contraseña debe tener entre 8 y 128 caracteres.');
      return;
    }
    setRecoveryLoading(true);
    setRecoveryMessage('Comprobando el código…');
    try {
      const result = await recoverPasswordApi(cleanUsername, recoveryCode, recoveryPassword);
      setIssuedRecoveryCode(result.recoveryCode);
      setRecoveryCode('');
      setRecoveryPassword('');
      setRecoveryMessage('Contraseña cambiada. Guarda el nuevo código de recuperación.');
    } catch (err) {
      setRecoveryMessage(err instanceof Error ? err.message : 'No se pudo recuperar la cuenta.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleCopyRecoveryCode = async () => {
    if (!issuedRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(issuedRecoveryCode);
      setRecoveryMessage('Código copiado. Guárdalo en un lugar seguro.');
    } catch {
      setRecoveryMessage('No se pudo copiar. Selecciona el código y cópialo manualmente.');
    }
  };

  const recoveryCodeCard = issuedRecoveryCode && (
    <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-950/30 p-4 text-amber-100" role="status">
      <strong className="text-sm">🔐 Guarda tu código personal de recuperación</strong>
      <p className="mt-1 text-xs text-amber-100/80">
        Es la única forma automática de recuperar la cuenta si olvidas la contraseña. Guárdalo fuera del juego y no lo compartas.
      </p>
      <code className="mt-3 block break-all rounded-lg bg-slate-950 p-3 text-center text-sm tracking-wider text-white">
        {issuedRecoveryCode.match(/.{1,4}/g)?.join('-') || issuedRecoveryCode}
      </code>
      <button
        type="button"
        onClick={handleCopyRecoveryCode}
        className="mt-3 rounded-lg border border-amber-300/40 px-4 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/10"
      >
        Copiar código
      </button>
    </div>
  );

  if (signedInUser) {
    return (
      <>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/25 bg-[#10202d] px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-white">Cuenta: {signedInUser}</span>
            <span className="text-slate-600">·</span>
            <span className="text-emerald-300">Progreso guardado en la nube</span>
            {syncError && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-rose-300">{syncError}</span>
              </>
            )}
          </div>
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar Sesión
          </button>
        </div>
        {recoveryCodeCard}
      </>
    );
  }

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#10202d] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-white">
            Accede para Guardar tu Progreso
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Inicia sesión o crea tu usuario y contraseña para guardar monedas, niveles, galletas y puntuaciones.
          </p>
        </div>

        <div className="flex gap-1 rounded-lg border border-white/10 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError(null);
              setRecoveryOpen(false);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              authMode === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setError(null);
              setRecoveryOpen(false);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              authMode === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Crear Cuenta
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2 items-end">
        <div>
          <label htmlFor="auth-username" className="block text-[11px] font-medium text-slate-300 mb-1">
            Nombre de usuario
          </label>
          <input
            id="auth-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Tu usuario"
            required
            minLength={3}
            maxLength={24}
            autoComplete="username"
            className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-[11px] font-medium text-slate-300 mb-1">
            Contraseña
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 8 caracteres"
            required
            minLength={8}
            maxLength={128}
            autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
            className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          {authMode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {loading ? 'Procesando...' : authMode === 'login' ? 'Entrar' : 'Registrarme'}
        </button>
      </form>

      {authMode === 'login' && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => {
              setRecoveryOpen(!recoveryOpen);
              setRecoveryMessage(null);
              setError(null);
            }}
            className="text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            ¿Has olvidado tu contraseña?
          </button>
          {recoveryOpen && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="Código personal de recuperación"
                maxLength={64}
                autoComplete="off"
                className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <input
                type="password"
                value={recoveryPassword}
                onChange={(e) => setRecoveryPassword(e.target.value)}
                placeholder="Nueva contraseña (mín. 8)"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRecoverPassword}
                disabled={recoveryLoading}
                className="rounded-lg border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 disabled:opacity-50 sm:col-span-2"
              >
                {recoveryLoading ? 'Comprobando…' : 'Restablecer contraseña'}
              </button>
              {recoveryMessage && <p className="sm:col-span-2 text-xs text-amber-200" role="status">{recoveryMessage}</p>}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="mt-3 text-xs font-medium text-rose-400" role="alert">
          {error}
        </p>
      )}
      {recoveryCodeCard}
    </section>
  );
};

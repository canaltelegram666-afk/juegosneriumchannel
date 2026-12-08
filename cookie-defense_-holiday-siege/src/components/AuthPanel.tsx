import React, { useState } from 'react';
import { LogIn, LogOut, UserPlus } from 'lucide-react';
import { PlayerProfile } from '../types/game';
import {
  loginWithGoogleApi,
  loginWithPasswordApi,
  registerWithPasswordApi,
  forgotPasswordApi,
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
  const [email, setEmail] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        authMode === 'login'
          ? await loginWithPasswordApi(username, password)
          : await registerWithPasswordApi(username, email, password);
      setPassword('');
      onAuthenticated(res.profile, res.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setForgotMessage('Introduce un correo electrónico válido.');
      return;
    }
    setForgotLoading(true);
    setForgotMessage('Enviando enlace…');
    try {
      await forgotPasswordApi(cleanEmail);
      setForgotMessage('Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.');
    } catch (err) {
      setForgotMessage(err instanceof Error ? err.message : 'No se pudo enviar el enlace.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithGoogleApi();
      onAuthenticated(res.profile, res.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar con Google.');
    } finally {
      setLoading(false);
    }
  };

  if (signedInUser) {
    return (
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
            Usuario o correo electrónico
          </label>
          <input
            id="auth-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="usuario o correo@ejemplo.com"
            required
            minLength={3}
            maxLength={254}
            autoComplete="username"
            className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        {authMode === 'register' && (
          <div>
            <label htmlFor="auth-email" className="block text-[11px] font-medium text-slate-300 mb-1">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              required
              maxLength={254}
              autoComplete="email"
              className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        )}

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

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          Google
        </button>
      </form>

            {authMode === 'login' && (
        <div className="mt-3">
          <button type="button" onClick={() => { setForgotOpen(!forgotOpen); setForgotMessage(null); }} className="text-xs font-semibold text-amber-300 hover:text-amber-200">
            ¿Has olvidado tu contraseña?
          </button>
          {forgotOpen && (
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <input
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="Correo de tu cuenta"
                maxLength={254}
                autoComplete="email"
                className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button type="button" onClick={handleForgotPassword} disabled={forgotLoading} className="rounded-lg border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200 disabled:opacity-50">
                {forgotLoading ? 'Enviando…' : 'Enviar enlace'}
              </button>
              {forgotMessage && <p className="sm:col-span-2 text-xs text-amber-200" role="status">{forgotMessage}</p>}
            </div>
          )}
        </div>
      )}

{error && (
        <p className="mt-3 text-xs font-medium text-rose-400" role="alert">
          {error}
        </p>
      )}
    </section>
  );
};

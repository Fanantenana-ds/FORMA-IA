import React, { useEffect, useState } from 'react';
import {
  Mail, Lock, ArrowRight, ArrowLeft, Loader2, BrainCircuit,
  Eye, EyeOff, Sparkles, Shield, Zap
} from 'lucide-react';
import { AuthUser } from '../types';
import { apiService, ApiError } from '../services/api';
import { LANDING_IMAGES } from './landing/landingImages';

interface AuthPageProps {
  onLoginSuccess: (user: AuthUser) => void;
  initialMode?: 'login' | 'register';
  onBackToHome?: () => void;
}

const describeAuthError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 0) return err.message;
    if (err.status === 401) return 'Email ou mot de passe incorrect.';
    if (err.status === 403) return 'Ce compte est désactivé. Contactez la direction.';
    if (err.status >= 500) return 'Erreur du serveur. Veuillez réessayer dans un instant.';
    return err.message;
  }
  return 'Une erreur inattendue est survenue. Veuillez réessayer.';
};

export const AuthPage: React.FC<AuthPageProps> = ({ onLoginSuccess, initialMode = 'login', onBackToHome }) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerPasswordConfirm, setRegisterPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => { setMode(initialMode); setErrorMsg(null); }, [initialMode]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const email = loginEmail.trim();
    if (!email || !loginPassword) {
      setErrorMsg('Veuillez remplir votre adresse email et votre mot de passe.');
      return;
    }
    setIsSubmitting(true);
    try {
      const user = await apiService.login(email, loginPassword);
      onLoginSuccess(user);
    } catch (err) {
      setErrorMsg(describeAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (registerPassword.length < 8) {
      setErrorMsg('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (registerPassword !== registerPasswordConfirm) {
      setErrorMsg('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setIsSubmitting(true);
    try {
      await apiService.register({ nom: registerName.trim(), email: registerEmail.trim(), password: registerPassword, role: 'Dir.' });
      const user = await apiService.login(registerEmail.trim(), registerPassword);
      onLoginSuccess(user);
    } catch (err) {
      setErrorMsg(describeAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex font-sans antialiased overflow-x-hidden">

      <section className="relative isolate hidden w-[52%] flex-col overflow-hidden bg-brand-darkNavy px-8 py-6 text-white lg:flex xl:px-12">
        <img src={LANDING_IMAGES.module5.src} alt="" decoding="async"
          className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-brand-accent/65 via-brand-navy/85 to-brand-darkNavy/98" />

        <div className="flex shrink-0 items-center gap-4">
          <div className="grid size-14 place-items-center rounded-2xl border border-brand-gold/35 bg-white p-1.5">
            <img src="/logo_altiora_prest.png" alt="" className="size-full object-contain" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold leading-none tracking-tight">FORMA<span className="text-brand-gold">-IA</span></h1>
            <p className="mt-1 text-[11px] font-bold tracking-[0.18em] text-brand-goldLight">ALTIORA PREST</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
          <span className="rounded-full border border-brand-gold/45 bg-brand-darkNavy/45 px-4 py-2 text-xs font-bold uppercase tracking-wider text-brand-goldLight">
            Gestion intelligente des formations
          </span>
          <h2 className="mt-4 text-[clamp(2rem,3vw,2.75rem)] font-extrabold leading-tight tracking-tight">
            Pilotez le cycle<br /><span className="text-brand-goldLight">de vos formations</span>
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85">
            De la détection du marché à la facturation, chaque étape est assistée par l’IA avec validation humaine.
          </p>
        </div>

        <div className="grid w-full shrink-0 grid-cols-3 gap-3">
          {[
            { icon: Sparkles, title: 'Détection IA', desc: 'Veille et opportunités' },
            { icon: Zap, title: 'Automatisation', desc: 'TDR, offres et devis' },
            { icon: Shield, title: 'Accès sécurisé', desc: 'Rôles et permissions' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-white/20 bg-brand-darkNavy/50 p-3">
              <Icon size={18} className="mb-1 text-brand-gold" aria-hidden="true" />
              <p className="text-sm font-bold">{title}</p>
              <p className="text-xs text-white/80">{desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 grid w-full shrink-0 grid-cols-4 rounded-xl border border-white/20 bg-brand-darkNavy/50 py-2.5">
          {[
            { value: 'IA', label: 'Assistance' },
            { value: '4', label: 'Rôles' },
            { value: 'Ar', label: 'Facturation' },
            { value: 'MG', label: 'Madagascar' },
          ].map(({ value, label }) => (
            <div key={label} className="border-r border-white/15 px-3 last:border-r-0">
              <p className="text-sm font-extrabold text-brand-goldLight">{value}</p>
              <p className="text-[11px] text-white/80">{label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-white/70">FORMA-IA © 2026</p>
      </section>

      {/* ══════════════ RIGHT PANEL ══════════════ */}
      <div className="w-full min-w-0 lg:w-[48%] flex items-center justify-center bg-brand-canvas px-4 py-5 sm:px-8">
        <div className="w-full max-w-xl">

        {onBackToHome && (
          <button
            type="button"
            onClick={onBackToHome}
            className="mb-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <ArrowLeft size={13} />
            Retour à l'accueil
          </button>
        )}

          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-4">
            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-0.5">
              <img src="/logo_altiora_prest.png" alt="Logo" className="h-full w-full object-contain" />
            </div>
            <div>
              <p className="font-extrabold text-lg text-brand-navy">FORMA-IA</p>
              <p className="text-[10px] text-slate-400">ALTIORA PREST</p>
            </div>
          </div>

          {/* Login card */}
          <div className="rounded-3xl border border-slate-200 bg-brand-surface p-6 sm:p-8">

            {/* Card header */}
            <div className="mb-5 flex items-start gap-3">
              <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-brand-gold  "
                style={{ background: 'linear-gradient(135deg, #0B1F4D 0%, #06132F 100%)' }}>
                <BrainCircuit size={23} />
              </div>
              <div className="min-w-0">
              <h2 className="text-xl font-extrabold text-brand-heading tracking-tight leading-tight sm:text-2xl">
                {mode === 'login' ? 'Connexion à FORMA-IA' : 'Créer un compte Direction'}
              </h2>
              <p className="text-sm text-brand-neutralGray mt-1.5">
                {mode === 'login' ? 'Accédez à votre espace de gestion des formations.' : 'Créez le compte principal de votre organisation.'}
              </p>
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-700">
                {errorMsg}
              </div>
            )}

            {mode === 'login' ? <form onSubmit={handleLoginSubmit} className="space-y-4">
              {/* Email */}
              <div>
                <label htmlFor="login-email" className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-500">
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    autoComplete="email"
                    onChange={(e) => { setLoginEmail(e.target.value); setErrorMsg(null); }}
                    placeholder="nom@organisation.mg"
                    className="w-full rounded-xl border border-slate-200 bg-brand-canvas py-3 pl-11 pr-4 text-sm text-slate-800 transition-all focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label htmlFor="login-password" className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-500">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    autoComplete="current-password"
                    onChange={(e) => { setLoginPassword(e.target.value); setErrorMsg(null); }}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-brand-canvas py-3 pl-11 pr-12 text-sm text-slate-800 transition-all focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-1 flex w-full items-center justify-center gap-2.5 rounded-xl bg-brand-navy py-3 text-sm font-bold text-white transition-colors focus:outline-none focus:ring-2 focus:ring-brand-navy focus:ring-offset-2 disabled:cursor-not-allowed"
              >
                {isSubmitting
                  ? <Loader2 size={17} className="animate-spin" />
                  : <ArrowRight size={17} />}
                <span className="text-base">{isSubmitting ? 'Connexion en cours…' : 'Se connecter'}</span>
              </button>
            </form> : <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="register-name" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-slate-500">Nom complet</label>
                <input id="register-name" required maxLength={120} autoComplete="name" value={registerName} onChange={e => setRegisterName(e.target.value)} placeholder="Votre nom et prénom" className="w-full rounded-xl border border-slate-200 bg-brand-canvas px-4 py-3 text-sm text-slate-800 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12" />
              </div>
              <div>
                <label htmlFor="register-email" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-slate-500">Adresse e-mail</label>
                <input id="register-email" type="email" required autoComplete="email" value={registerEmail} onChange={e => setRegisterEmail(e.target.value)} placeholder="nom@organisation.mg" className="w-full rounded-xl border border-slate-200 bg-brand-canvas px-4 py-3 text-sm text-slate-800 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12" />
              </div>
              <div>
                <label htmlFor="register-password" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-slate-500">Mot de passe (8 caractères minimum)</label>
                <input id="register-password" type="password" required minLength={8} autoComplete="new-password" value={registerPassword} onChange={e => setRegisterPassword(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-brand-canvas px-4 py-3 text-sm text-slate-800 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12" />
              </div>
              <div>
                <label htmlFor="register-password-confirm" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-slate-500">Confirmer le mot de passe</label>
                <input id="register-password-confirm" type="password" required minLength={8} autoComplete="new-password" value={registerPasswordConfirm} onChange={e => setRegisterPasswordConfirm(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-brand-canvas px-4 py-3 text-sm text-slate-800 focus:border-brand-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-navy/12" />
              </div>
              <button type="submit" disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-3 text-sm font-bold text-white transition-colors disabled:cursor-not-allowed">
                {isSubmitting ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
                {isSubmitting ? 'Création du compte…' : 'Créer mon compte Direction'}
              </button>
            </form>}

            {/* Divider doré */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-3">
              <div className="h-px flex-1" style={{ background: 'linear-gradient(to right, transparent, rgba(212,175,55,0.5), transparent)' }} />
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Accès sécurisé</span>
              <div className="h-px flex-1" style={{ background: 'linear-gradient(to right, transparent, rgba(212,175,55,0.5), transparent)' }} />
            </div>

            {/* Role badges */}
            {mode === 'login' && <div className="mt-3 flex flex-wrap justify-center gap-2">
              {['Direction', 'Formateur', 'Assistant', 'Comptable'].map(role => (
                <span key={role} className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                  {role}
                </span>
              ))}
            </div>}
            <p className="mt-4 text-center text-sm text-slate-600">
              {mode === 'login' ? 'Pas encore de compte Direction ?' : 'Vous avez déjà un compte ?'}{' '}
              <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErrorMsg(null); }} className="font-bold text-brand-link underline-offset-2 hover:text-brand-link-hover hover:underline">
                {mode === 'login' ? 'Créer un compte' : 'Se connecter'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

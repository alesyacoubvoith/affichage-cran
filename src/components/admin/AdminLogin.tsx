import React, { useState } from 'react';
import { Monitor, Lock, ExternalLink, ShieldCheck } from 'lucide-react';
import { signInAdminWithGoogle } from '../../lib/firebase';

export function AdminLogin({ errorMessage }: { errorMessage?: string | null }) {
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setLocalError(null);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Échec de la connexion.';
      setLocalError(msg);
    } finally {
      setLoading(false);
    }
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6 md:p-10">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
        <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Lumisign
        </span>
        <a
          href="/?mode=display&screen=accueil-principal"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Monitor className="w-4 h-4" />
          <span>Ouvrir l’écran d’affichage</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-6">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Console d’Administration
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Connectez-vous avec votre compte administrateur autorisé pour piloter vos écrans d’accueil à distance en temps réel.
          </p>

          {displayError && (
            <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {displayError}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="mt-6 w-full inline-flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{loading ? 'Connexion en cours…' : 'Se connecter avec Google'}</span>
          </button>

          <p className="text-xs text-slate-500 mt-5 leading-relaxed">
            Accès restreint aux administrateurs vérifiés. Les écrans publics situés à l’entrée reçoivent les mises à jour automatiquement sans nécessiter de session administrateur.
          </p>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-xs text-slate-500 flex items-center justify-between">
        <span>Lumisign · Plateforme d’affichage dynamique</span>
        <span>Synchronisation chiffrée en temps réel</span>
      </footer>
    </div>
  );
}

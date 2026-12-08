import React, { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signOutAdmin } from './lib/firebase';
import { DisplayTerminal } from './components/display/DisplayTerminal';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminConsole } from './components/admin/AdminConsole';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Erreur inattendue.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-lg font-bold text-slate-900">Une erreur est survenue</h1>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Recharger l’interface
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getRouteMode(): { mode: 'display' | 'admin'; screenId: string } {
  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode');
  const screenId = (params.get('screen') || 'accueil-principal').replace(/[^a-zA-Z0-9_-]/g, '');
  const isDisplayPath = window.location.pathname.startsWith('/display');
  if (modeParam === 'display' || isDisplayPath) {
    return { mode: 'display', screenId: screenId || 'accueil-principal' };
  }
  return { mode: 'admin', screenId: screenId || 'accueil-principal' };
}

export default function App() {
  const [{ mode, screenId }] = useState(getRouteMode);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'display') {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser && nextUser.email?.toLowerCase() !== 'yacoubales2@outlook.fr') {
        setAuthError(
          `Le compte ${nextUser.email} n’est pas autorisé à administrer cet écran. Veuillez vous connecter avec le compte administrateur désigné.`
        );
        await signOutAdmin();
        setUser(null);
      } else {
        setAuthError(null);
        setUser(nextUser);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [mode]);

  if (mode === 'display') {
    return <DisplayTerminal screenId={screenId} />;
  }

  return (
    <AppErrorBoundary>
      {!authReady ? (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : user ? (
        <AdminConsole user={user} />
      ) : (
        <AdminLogin errorMessage={authError} />
      )}
    </AppErrorBoundary>
  );
}

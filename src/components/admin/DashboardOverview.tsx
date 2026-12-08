import React, { useState } from 'react';
import {
  AlertOctagon,
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AuditLog,
  ConnectedDisplayTelemetry,
  PublishedDisplaySnapshot,
  ScreenConfig,
} from '../../types/signage';
import { SignageStage } from '../display/SignageStage';

interface DashboardOverviewProps {
  screen: ScreenConfig;
  previewSnapshot: PublishedDisplaySnapshot;
  connectedDisplays: ConnectedDisplayTelemetry[];
  auditLogs: AuditLog[];
  publishing: boolean;
  onPublish: () => void;
  onTogglePause: () => void;
  onTriggerUrgent: (title: string, message: string, mode: 'fullscreen' | 'banner') => void;
  onClearUrgent: () => void;
  onRefreshTelemetry: () => void;
}

export function DashboardOverview({
  screen,
  previewSnapshot,
  connectedDisplays,
  auditLogs,
  publishing,
  onPublish,
  onTogglePause,
  onTriggerUrgent,
  onClearUrgent,
  onRefreshTelemetry,
}: DashboardOverviewProps) {
  const [copied, setCopied] = useState(false);
  const [urgentTitle, setUrgentTitle] = useState(screen.urgentTitle || '');
  const [urgentMsg, setUrgentMsg] = useState(screen.urgentMessage || '');
  const [urgentMode, setUrgentMode] = useState<'fullscreen' | 'banner'>(screen.urgentMode || 'fullscreen');

  const displayUrl = `${window.location.origin}/?mode=display&screen=${encodeURIComponent(screen.id)}`;
  const activeScreenClients = connectedDisplays.filter((d) => d.screenId === screen.id && d.online);
  const isOnline = activeScreenClients.length > 0;

  const handleCopyUrl = () => {
    navigator.clipboard?.writeText(displayUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="space-y-8">
      {/* Top Status & Action Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">État de l’écran d’entrée</p>
          <div className="mt-2 flex items-center gap-2">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-base font-semibold text-slate-900">
                  Connecté ({activeScreenClients.length})
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-base font-semibold text-slate-900">En attente d’écran</span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {isOnline
              ? `Dernier signal : ${formatDate(activeScreenClients[0].lastHeartbeat)}`
              : 'Ouvrez l’URL kiosque sur l’ordinateur d’accueil'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Statut de diffusion</p>
          <p className="mt-2 text-base font-semibold text-slate-900">
            {screen.urgentActive
              ? 'Alerte urgente active'
              : screen.isPaused
                ? 'Diffusion en pause'
                : 'Diffusion en cours'}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 truncate">
            {previewSnapshot.activeLayout?.name || 'Mise en page active'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Dernière synchronisation</p>
          <p className="mt-2 text-base font-semibold text-slate-900 tabular-nums">
            {formatDate(screen.lastPublishedAt)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {screen.weatherCity} · {previewSnapshot.mediaItems.filter((m) => m.enabled).length} médias actifs
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">Contrôle instantané</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPublish}
              disabled={publishing}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? 'Envoi…' : 'Publier'}</span>
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {screen.isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Reprendre</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-600" />
                  <span>Pause</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Live 16:9 Screen Preview + Urgent Alert & Kiosk Connection */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Aperçu en direct de l’écran</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {screen.name} · {screen.location}
              </p>
            </div>
            <a
              href={displayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Plein écran</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
            <SignageStage snapshot={previewSnapshot} isPreview={true} />
          </div>
        </div>

        <div className="xl:col-span-4 space-y-6">
          {/* Urgent Alert Quick Dispatch */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-red-600" />
                <span>Message urgent immédiat</span>
              </h2>
              {screen.urgentActive && (
                <span className="text-xs font-semibold text-red-700">Actif à l’écran</span>
              )}
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Interrompt instantanément la programmation en cours sur l’écran d’entrée.
            </p>

            <div className="space-y-3">
              <input
                type="text"
                value={urgentTitle}
                onChange={(e) => setUrgentTitle(e.target.value)}
                placeholder="Titre de l’alerte (ex: Exercice évacuation)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <textarea
                rows={3}
                value={urgentMsg}
                onChange={(e) => setUrgentMsg(e.target.value)}
                placeholder="Consigne détaillée à afficher immédiatement…"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUrgentMode('fullscreen')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    urgentMode === 'fullscreen'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Plein écran
                </button>
                <button
                  type="button"
                  onClick={() => setUrgentMode('banner')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    urgentMode === 'banner'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Bandeau supérieur
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (urgentTitle.trim() || urgentMsg.trim()) {
                      onTriggerUrgent(urgentTitle.trim() || 'Alerte Urgente', urgentMsg.trim(), urgentMode);
                    }
                  }}
                  className="flex-1 py-2 px-4 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Diffuser l’urgence
                </button>
                {screen.urgentActive && (
                  <button
                    type="button"
                    onClick={onClearUrgent}
                    className="py-2 px-3 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Arrêter
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Kiosk Connection & Auto-Boot Scripts */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900">Connexion de l’ordinateur écran</h2>
              <button
                type="button"
                onClick={onRefreshTelemetry}
                title="Actualiser l’état des écrans"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Ouvrez ce lien sur le PC relié au grand écran. Double-cliquez pour passer en plein écran, ou utilisez nos scripts de démarrage automatique.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={displayUrl}
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <a
                href={`/api/kiosk-script/windows?screen=${encodeURIComponent(screen.id)}`}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Script Windows</span>
              </a>
              <a
                href={`/api/kiosk-script/linux?screen=${encodeURIComponent(screen.id)}`}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Script Linux</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Terminals & Recent Audit History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Terminaux connectés en temps réel</h2>
          {connectedDisplays.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Aucun terminal d’affichage connecté actuellement. Ouvrez le lien kiosque pour établir la liaison WebSocket.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2.5 font-medium">Écran</th>
                    <th className="pb-2.5 font-medium">Résolution</th>
                    <th className="pb-2.5 font-medium">Contenu actif</th>
                    <th className="pb-2.5 font-medium text-right">Dernier ping</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {connectedDisplays.map((d) => (
                    <tr key={d.connectionId} className="h-10">
                      <td className="py-2 font-medium text-slate-900">{d.screenId}</td>
                      <td className="py-2 font-mono tabular-nums text-slate-600">{d.resolution}</td>
                      <td className="py-2 text-slate-600 truncate max-w-[160px]">
                        {d.activeMediaTitle}
                        {d.offlineCached ? ' · Cache prêt' : ''}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-500">
                        {formatDate(d.lastHeartbeat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Historique récent des modifications</h2>
          {auditLogs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Aucune action enregistrée pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{log.action}</p>
                    <p className="text-xs text-slate-500 truncate">{log.details}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {formatDate(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

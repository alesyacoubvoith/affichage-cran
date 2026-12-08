import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarClock,
  CloudSun,
  Film,
  History,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Pause,
  Play,
  Send,
  X,
} from 'lucide-react';
import { auth, signOutAdmin } from '../../lib/firebase';
import {
  ensureAdminProfile,
  loadAdminWorkspace,
  logAdminAction,
  publishSnapshotToScreen,
  removeAnnouncement,
  removeLayout,
  removeMediaItem,
  removePlaylist,
  removeSafetyNotice,
  removeSchedule,
  saveAnnouncement,
  saveLayout,
  saveMediaItem,
  savePlaylist,
  saveSafetyNotice,
  saveSchedule,
  saveScreenConfig,
  seedInitialWorkspaceIfEmpty,
} from '../../lib/firestoreService';
import {
  Announcement,
  AuditLog,
  BroadcastSchedule,
  ConnectedDisplayTelemetry,
  LayoutDesign,
  MediaItem,
  Playlist,
  PublishedDisplaySnapshot,
  SafetyNotice,
  ScreenConfig,
} from '../../types/signage';
import { DashboardOverview } from './DashboardOverview';
import { VisualLayoutEditor } from './VisualLayoutEditor';
import { MediaManager } from './MediaManager';
import { PlaylistsAndSchedules } from './PlaylistsAndSchedules';
import { WidgetsAndSafetyManager } from './WidgetsAndSafetyManager';
import { AuditAndBackupView } from './AuditAndBackupView';

type AdminTab =
  | 'overview'
  | 'editor'
  | 'media'
  | 'playlists'
  | 'widgets'
  | 'audit';

const NAV_ITEMS: Array<{ id: AdminTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Tableau de bord', Icon: LayoutDashboard },
  { id: 'editor', label: 'Éditeur visuel', Icon: LayoutGrid },
  { id: 'media', label: 'Photos & Vidéos', Icon: Film },
  { id: 'playlists', label: 'Playlists & Horaires', Icon: CalendarClock },
  { id: 'widgets', label: 'Météo, RSS & Sécurité', Icon: CloudSun },
  { id: 'audit', label: 'Historique & Sauvegarde', Icon: History },
];

export function AdminConsole({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [layouts, setLayouts] = useState<LayoutDesign[]>([]);
  const [schedules, setSchedules] = useState<BroadcastSchedule[]>([]);
  const [safetyNotices, setSafetyNotices] = useState<SafetyNotice[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [screen, setScreen] = useState<ScreenConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [connectedDisplays, setConnectedDisplays] = useState<ConnectedDisplayTelemetry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const refreshWorkspace = useCallback(async () => {
    const data = await loadAdminWorkspace(user.uid);
    setMediaItems(data.mediaItems);
    setPlaylists(data.playlists);
    setLayouts(data.layouts);
    setSchedules(data.schedules);
    setSafetyNotices(data.safetyNotices);
    setAnnouncements(data.announcements);
    setScreen(data.screens[0] || null);
    setAuditLogs(data.auditLogs);
  }, [user.uid]);

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      try {
        await ensureAdminProfile(user.uid, user.email || '', user.displayName || '');
        await seedInitialWorkspaceIfEmpty(user.uid, user.email || '');
        if (active) await refreshWorkspace();
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [user.uid, user.email, user.displayName, refreshWorkspace]);

  // Real-time Admin WebSocket for live display telemetry
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    async function connectAdminWs() {
      if (closed) return;
      const token = await user.getIdToken();
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws?role=admin&token=${encodeURIComponent(token)}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.event === 'displays:status' && Array.isArray(msg.payload)) {
            setConnectedDisplays(msg.payload);
          }
        } catch {
          // Ignore
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = window.setTimeout(connectAdminWs, 4000);
        }
      };
    }

    connectAdminWs();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [user]);

  const buildSnapshot = useCallback(
    (overrides?: {
      screen?: ScreenConfig;
      mediaItems?: MediaItem[];
      playlists?: Playlist[];
      layouts?: LayoutDesign[];
      schedules?: BroadcastSchedule[];
      safetyNotices?: SafetyNotice[];
      announcements?: Announcement[];
    }): PublishedDisplaySnapshot | null => {
      const s = overrides?.screen ?? screen;
      if (!s) return null;
      const allLayouts = overrides?.layouts ?? layouts;
      const activeLayout = allLayouts.find((l) => l.id === s.activeLayoutId) || allLayouts[0];
      if (!activeLayout) return null;

      return {
        screenId: s.id,
        screenName: s.name,
        isPaused: s.isPaused,
        urgentActive: s.urgentActive,
        urgentTitle: s.urgentTitle,
        urgentMessage: s.urgentMessage,
        urgentMode: s.urgentMode,
        weatherCity: s.weatherCity,
        weatherUnit: s.weatherUnit,
        rssFeeds: s.rssFeeds,
        accidentFreeStartDate: s.accidentFreeStartDate,
        activeLayout,
        layouts: allLayouts,
        playlists: overrides?.playlists ?? playlists,
        schedules: overrides?.schedules ?? schedules,
        mediaItems: overrides?.mediaItems ?? mediaItems,
        safetyNotices: overrides?.safetyNotices ?? safetyNotices,
        announcements: overrides?.announcements ?? announcements,
        version: Date.now(),
      };
    },
    [screen, layouts, playlists, schedules, mediaItems, safetyNotices, announcements]
  );

  const previewSnapshot = useMemo(() => buildSnapshot(), [buildSnapshot]);

  const syncLive = useCallback(
    async (
      actionLabel: string,
      details: string,
      overrides?: Parameters<typeof buildSnapshot>[0],
      forcePublish = false
    ) => {
      if (!autoSync && !forcePublish) {
        await logAdminAction(user.uid, user.email || '', actionLabel, details);
        await refreshWorkspace();
        notify(`${actionLabel} enregistré (en attente de publication)`);
        return;
      }

      const snap = buildSnapshot(overrides);
      if (!snap) return;

      setPublishing(true);
      try {
        const currentScreen = overrides?.screen ?? screen;
        if (currentScreen) {
          const updatedScreen: ScreenConfig = {
            ...currentScreen,
            lastPublishedAt: new Date().toISOString(),
          };
          await saveScreenConfig(updatedScreen, false);
          setScreen(updatedScreen);
        }
        await publishSnapshotToScreen(snap);
        await logAdminAction(user.uid, user.email || '', actionLabel, details);
        await refreshWorkspace();
        notify(`${actionLabel} synchronisé en direct sur l’écran`);
      } finally {
        setPublishing(false);
      }
    },
    [autoSync, buildSnapshot, screen, user.uid, user.email, refreshWorkspace]
  );

  const handleManualPublish = async () => {
    await syncLive('Publication manuelle', 'Diffusion mise à jour vers l’écran d’entrée', undefined, true);
  };

  const handleTogglePause = async () => {
    if (!screen) return;
    const nextScreen: ScreenConfig = { ...screen, isPaused: !screen.isPaused };
    setScreen(nextScreen);
    await saveScreenConfig(nextScreen, false);
    await syncLive(
      nextScreen.isPaused ? 'Mise en pause' : 'Reprise de diffusion',
      nextScreen.isPaused ? 'Écran placé en veille corporative' : 'Reprise immédiate du contenu',
      { screen: nextScreen },
      true
    );
  };

  const handleTriggerUrgent = async (title: string, message: string, mode: 'fullscreen' | 'banner') => {
    if (!screen) return;
    const nextScreen: ScreenConfig = {
      ...screen,
      urgentActive: true,
      urgentTitle: title,
      urgentMessage: message,
      urgentMode: mode,
    };
    setScreen(nextScreen);
    await saveScreenConfig(nextScreen, false);
    await syncLive('Message urgent', `${title} (${mode})`, { screen: nextScreen }, true);
  };

  const handleClearUrgent = async () => {
    if (!screen) return;
    const nextScreen: ScreenConfig = { ...screen, urgentActive: false };
    setScreen(nextScreen);
    await saveScreenConfig(nextScreen, false);
    await syncLive('Fin alerte urgente', 'Retour à la programmation normale', { screen: nextScreen }, true);
  };

  const handleSaveMedia = async (item: MediaItem, isNew: boolean) => {
    await saveMediaItem(item, isNew);
    const nextList = isNew ? [item, ...mediaItems] : mediaItems.map((m) => (m.id === item.id ? item : m));
    setMediaItems(nextList);
    await syncLive(isNew ? 'Ajout média' : 'Modification média', item.title, { mediaItems: nextList });
  };

  const handleDeleteMedia = async (item: MediaItem) => {
    await removeMediaItem(item.id);
    if (item.url.startsWith('/uploads/')) {
      const filename = item.url.replace('/uploads/', '');
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        await fetch(`/api/media/file/${encodeURIComponent(filename)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
    }
    const nextList = mediaItems.filter((m) => m.id !== item.id);
    setMediaItems(nextList);
    await syncLive('Suppression média', item.title, { mediaItems: nextList });
  };

  const handleSavePlaylist = async (pl: Playlist, isNew: boolean) => {
    await savePlaylist(pl, isNew);
    const nextList = isNew ? [...playlists, pl] : playlists.map((p) => (p.id === pl.id ? pl : p));
    setPlaylists(nextList);
    await syncLive(isNew ? 'Nouvelle playlist' : 'Mise à jour playlist', pl.name, { playlists: nextList });
  };

  const handleDeletePlaylist = async (id: string) => {
    await removePlaylist(id);
    const nextList = playlists.filter((p) => p.id !== id);
    setPlaylists(nextList);
    await syncLive('Suppression playlist', id, { playlists: nextList });
  };

  const handleSaveLayout = async (layout: LayoutDesign, isNew: boolean) => {
    await saveLayout(layout, isNew);
    const nextList = isNew ? [...layouts, layout] : layouts.map((l) => (l.id === layout.id ? layout : l));
    setLayouts(nextList);
    await syncLive(isNew ? 'Création modèle' : 'Édition présentation', layout.name, { layouts: nextList });
  };

  const handleDeleteLayout = async (id: string) => {
    await removeLayout(id);
    const nextList = layouts.filter((l) => l.id !== id);
    setLayouts(nextList);
    if (screen && screen.activeLayoutId === id && nextList[0]) {
      const nextScreen = { ...screen, activeLayoutId: nextList[0].id };
      setScreen(nextScreen);
      await saveScreenConfig(nextScreen, false);
      await syncLive('Suppression présentation', id, { layouts: nextList, screen: nextScreen });
      return;
    }
    await syncLive('Suppression présentation', id, { layouts: nextList });
  };

  const handlePublishLayout = async (layout: LayoutDesign) => {
    await saveLayout(layout, false);
    const nextLayouts = layouts.map((l) => (l.id === layout.id ? layout : l));
    setLayouts(nextLayouts);
    if (screen) {
      const nextScreen = { ...screen, activeLayoutId: layout.id };
      setScreen(nextScreen);
      await saveScreenConfig(nextScreen, false);
      await syncLive('Activation présentation', layout.name, { layouts: nextLayouts, screen: nextScreen }, true);
    }
  };

  const handleSaveSchedule = async (sch: BroadcastSchedule, isNew: boolean) => {
    await saveSchedule(sch, isNew);
    const nextList = isNew ? [...schedules, sch] : schedules.map((s) => (s.id === sch.id ? sch : s));
    setSchedules(nextList);
    await syncLive(isNew ? 'Nouvelle programmation' : 'Modification horaire', sch.name, { schedules: nextList });
  };

  const handleDeleteSchedule = async (id: string) => {
    await removeSchedule(id);
    const nextList = schedules.filter((s) => s.id !== id);
    setSchedules(nextList);
    await syncLive('Suppression programmation', id, { schedules: nextList });
  };

  const handleSaveSafety = async (notice: SafetyNotice, isNew: boolean) => {
    await saveSafetyNotice(notice, isNew);
    const nextList = isNew ? [notice, ...safetyNotices] : safetyNotices.map((n) => (n.id === notice.id ? notice : n));
    setSafetyNotices(nextList);
    await syncLive('Mise à jour sécurité', notice.title, { safetyNotices: nextList });
  };

  const handleDeleteSafety = async (id: string) => {
    await removeSafetyNotice(id);
    const nextList = safetyNotices.filter((n) => n.id !== id);
    setSafetyNotices(nextList);
    await syncLive('Suppression consigne sécurité', id, { safetyNotices: nextList });
  };

  const handleSaveAnnouncement = async (ann: Announcement, isNew: boolean) => {
    await saveAnnouncement(ann, isNew);
    const nextList = isNew ? [ann, ...announcements] : announcements.map((a) => (a.id === ann.id ? ann : a));
    setAnnouncements(nextList);
    await syncLive('Mise à jour annonce', ann.title, { announcements: nextList });
  };

  const handleDeleteAnnouncement = async (id: string) => {
    await removeAnnouncement(id);
    const nextList = announcements.filter((a) => a.id !== id);
    setAnnouncements(nextList);
    await syncLive('Suppression annonce', id, { announcements: nextList });
  };

  const handleSaveScreen = async (cfg: ScreenConfig) => {
    await saveScreenConfig(cfg, false);
    setScreen(cfg);
    await syncLive('Configuration écran', `${cfg.weatherCity} · ${cfg.rssFeeds.length} flux RSS`, { screen: cfg });
  };

  const handleRefreshTelemetry = async () => {
    const token = await user.getIdToken();
    const resp = await fetch('/api/displays/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const json = await resp.json();
      setConnectedDisplays(json.displays || []);
    }
  };

  if (loading || !screen || !previewSnapshot) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Chargement de la console Lumisign…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Lumisign
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
            <span className="font-medium">Synchro instantanée</span>
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => setAutoSync(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
          </label>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Administrateur'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => signOutAdmin()}
              title="Déconnexion"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col z-10 border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-lg font-bold text-slate-900">Lumisign</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                    activeTab === id ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Administration</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleTogglePause}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {screen.isPaused ? <Play className="w-3.5 h-3.5 text-emerald-600" /> : <Pause className="w-3.5 h-3.5 text-amber-600" />}
              <span>{screen.isPaused ? 'Reprendre' : 'Mettre en pause'}</span>
            </button>

            <a
              href={`/?mode=display&screen=${encodeURIComponent(screen.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Écran public</span>
            </a>

            <button
              type="button"
              onClick={handleManualPublish}
              disabled={publishing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? 'Synchronisation…' : 'Publier'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <DashboardOverview
              screen={screen}
              previewSnapshot={previewSnapshot}
              connectedDisplays={connectedDisplays}
              auditLogs={auditLogs}
              publishing={publishing}
              onPublish={handleManualPublish}
              onTogglePause={handleTogglePause}
              onTriggerUrgent={handleTriggerUrgent}
              onClearUrgent={handleClearUrgent}
              onRefreshTelemetry={handleRefreshTelemetry}
            />
          )}

          {activeTab === 'editor' && (
            <VisualLayoutEditor
              layouts={layouts}
              activeLayoutId={screen.activeLayoutId}
              mediaItems={mediaItems}
              onSelectActiveLayout={(layoutId) => {
                const nextScreen = { ...screen, activeLayoutId: layoutId };
                setScreen(nextScreen);
                saveScreenConfig(nextScreen, false);
              }}
              onSaveLayout={handleSaveLayout}
              onDeleteLayout={handleDeleteLayout}
              onPublishLayout={handlePublishLayout}
            />
          )}

          {activeTab === 'media' && (
            <MediaManager
              ownerId={user.uid}
              mediaItems={mediaItems}
              onSaveMedia={handleSaveMedia}
              onDeleteMedia={handleDeleteMedia}
            />
          )}

          {activeTab === 'playlists' && (
            <PlaylistsAndSchedules
              ownerId={user.uid}
              playlists={playlists}
              schedules={schedules}
              layouts={layouts}
              mediaItems={mediaItems}
              onSavePlaylist={handleSavePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onSaveSchedule={handleSaveSchedule}
              onDeleteSchedule={handleDeleteSchedule}
            />
          )}

          {activeTab === 'widgets' && (
            <WidgetsAndSafetyManager
              ownerId={user.uid}
              screen={screen}
              safetyNotices={safetyNotices}
              announcements={announcements}
              onSaveScreen={handleSaveScreen}
              onSaveSafety={handleSaveSafety}
              onDeleteSafety={handleDeleteSafety}
              onSaveAnnouncement={handleSaveAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
            />
          )}

          {activeTab === 'audit' && (
            <AuditAndBackupView auditLogs={auditLogs} snapshot={previewSnapshot} />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

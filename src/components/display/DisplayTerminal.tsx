import React, { useCallback, useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  loadSnapshotFromLocalCache,
  precacheMediaUrls,
  saveSnapshotToLocalCache,
} from '../../lib/offlineCache';
import { PublishedDisplaySnapshot } from '../../types/signage';
import { SignageStage } from './SignageStage';
import { DEFAULT_ANNOUNCEMENTS, DEFAULT_LAYOUTS, DEFAULT_MEDIA_ITEMS, DEFAULT_PLAYLISTS, DEFAULT_SAFETY_NOTICES, DEFAULT_SCREEN_CONFIG } from '../../lib/defaults';

function buildFallbackSnapshot(screenId: string): PublishedDisplaySnapshot {
  const owner = 'system';
  const cfg = DEFAULT_SCREEN_CONFIG(owner);
  const layouts = DEFAULT_LAYOUTS(owner);
  return {
    screenId,
    screenName: cfg.name,
    isPaused: false,
    urgentActive: false,
    urgentTitle: '',
    urgentMessage: '',
    urgentMode: 'fullscreen',
    weatherCity: cfg.weatherCity,
    weatherUnit: cfg.weatherUnit,
    rssFeeds: cfg.rssFeeds,
    accidentFreeStartDate: cfg.accidentFreeStartDate,
    activeLayout: layouts[0],
    layouts,
    playlists: DEFAULT_PLAYLISTS(owner),
    schedules: [],
    mediaItems: DEFAULT_MEDIA_ITEMS(owner),
    safetyNotices: DEFAULT_SAFETY_NOTICES(owner),
    announcements: DEFAULT_ANNOUNCEMENTS(owner),
    version: 1,
  };
}

export function DisplayTerminal({ screenId }: { screenId: string }) {
  const [snapshot, setSnapshot] = useState<PublishedDisplaySnapshot>(() => {
    return loadSnapshotFromLocalCache(screenId) || buildFallbackSnapshot(screenId);
  });
  const wsRef = useRef<WebSocket | null>(null);
  const activeTitleRef = useRef<string>('Accueil');
  const cachedOfflineRef = useRef<boolean>(false);

  const applySnapshot = useCallback(
    async (next: PublishedDisplaySnapshot) => {
      setSnapshot(next);
      saveSnapshotToLocalCache(screenId, next);
      const urls = (next.mediaItems || []).filter((m) => m.enabled).map((m) => m.url);
      if (next.activeLayout?.backgroundImage) urls.push(next.activeLayout.backgroundImage);
      const ok = await precacheMediaUrls(urls);
      cachedOfflineRef.current = ok;
    },
    [screenId]
  );

  // 1. Initial HTTP snapshot recovery (works even before Firestore or if server restarted)
  useEffect(() => {
    let active = true;
    fetch(`/api/displays/${encodeURIComponent(screenId)}/snapshot`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.snapshot) {
          applySnapshot(data.snapshot);
        }
      })
      .catch(() => {
        // Offline tolerance: keep localStorage cached snapshot
      });
    return () => {
      active = false;
    };
  }, [screenId, applySnapshot]);

  // 2. Real-time Firestore listener (works across different networks even if WebSocket restarts)
  useEffect(() => {
    const ref = doc(db, 'published_displays', screenId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PublishedDisplaySnapshot;
          applySnapshot(data);
        }
      },
      () => {
        // Never display technical error screens on the public kiosk display
      }
    );
    return () => unsub();
  }, [screenId, applySnapshot]);

  // 3. Real-time WebSocket connection with automatic exponential-backoff reconnect & heartbeats
  useEffect(() => {
    let closedByEffect = false;
    let reconnectDelay = 1000;
    let reconnectTimer: number | undefined;
    let heartbeatTimer: number | undefined;

    function connect() {
      if (closedByEffect) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const resolution = `${window.innerWidth}x${window.innerHeight}`;
      const wsUrl = `${protocol}//${window.location.host}/ws?role=display&screenId=${encodeURIComponent(screenId)}&resolution=${encodeURIComponent(resolution)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectDelay = 1000;
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                event: 'display:heartbeat',
                resolution: `${window.innerWidth}x${window.innerHeight}`,
                activeMediaTitle: activeTitleRef.current,
                offlineCached: cachedOfflineRef.current,
              })
            );
          }
        }, 12000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.event === 'display:sync' && msg.payload) {
            applySnapshot(msg.payload as PublishedDisplaySnapshot);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        if (heartbeatTimer) window.clearInterval(heartbeatTimer);
        if (!closedByEffect) {
          reconnectTimer = window.setTimeout(() => {
            reconnectDelay = Math.min(15000, reconnectDelay * 1.5);
            connect();
          }, reconnectDelay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      wsRef.current?.close();
    };
  }, [screenId, applySnapshot]);

  // Double-click anywhere to enter fullscreen kiosk mode manually if not launched with --kiosk
  const handleDoubleClick = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <main
      onDoubleClick={handleDoubleClick}
      className="fixed inset-0 w-screen h-screen overflow-hidden bg-slate-950"
    >
      <SignageStage
        snapshot={snapshot}
        isPreview={false}
        onActiveSlideChange={(title) => {
          activeTitleRef.current = title;
        }}
      />
    </main>
  );
}

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_LAYOUTS,
  DEFAULT_MEDIA_ITEMS,
  DEFAULT_PLAYLISTS,
  DEFAULT_SAFETY_NOTICES,
  DEFAULT_SCREEN_CONFIG,
} from './defaults';
import {
  Announcement,
  AuditLog,
  BroadcastSchedule,
  LayoutDesign,
  MediaItem,
  Playlist,
  PublishedDisplaySnapshot,
  SafetyNotice,
  ScreenConfig,
} from '../types/signage';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function stripUndefined<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (val && typeof val === 'object' && !(val instanceof Date) && !(val instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return val;
}

function serializeTimestamp(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function ensureAdminProfile(uid: string, email: string, displayName: string) {
  const path = `admins/${uid}`;
  try {
    const ref = doc(db, 'admins', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email,
        displayName: (displayName || email.split('@')[0] || 'Administrateur').slice(0, 120),
        role: 'owner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function seedInitialWorkspaceIfEmpty(uid: string, email: string): Promise<boolean> {
  try {
    const screensSnap = await getDocs(
      query(collection(db, 'screen_configs'), where('ownerId', '==', uid), limit(1))
    );
    if (!screensSnap.empty) {
      return false;
    }

    const mediaList = DEFAULT_MEDIA_ITEMS(uid);
    for (const item of mediaList) {
      const { id, ...rest } = item;
      await setDoc(doc(db, 'media_items', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const playlists = DEFAULT_PLAYLISTS(uid);
    for (const pl of playlists) {
      const { id, ...rest } = pl;
      await setDoc(doc(db, 'playlists', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const layouts = DEFAULT_LAYOUTS(uid);
    for (const layout of layouts) {
      const { id, ...rest } = layout;
      await setDoc(doc(db, 'layouts', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const notices = DEFAULT_SAFETY_NOTICES(uid);
    for (const notice of notices) {
      const { id, ...rest } = notice;
      await setDoc(doc(db, 'safety_notices', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const anns = DEFAULT_ANNOUNCEMENTS(uid);
    for (const ann of anns) {
      const { id, ...rest } = ann;
      await setDoc(doc(db, 'announcements', id), {
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const screenCfg = DEFAULT_SCREEN_CONFIG(uid);
    const { id: screenId, ...screenRest } = screenCfg;
    await setDoc(doc(db, 'screen_configs', screenId), {
      ...screenRest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logAdminAction(uid, email, 'Initialisation espace', 'Création des modèles et contenus d’accueil par défaut');

    // Publish initial snapshot immediately so the display screen works right away
    const snapshot: PublishedDisplaySnapshot = {
      screenId,
      screenName: screenCfg.name,
      isPaused: false,
      urgentActive: false,
      urgentTitle: '',
      urgentMessage: '',
      urgentMode: 'fullscreen',
      weatherCity: screenCfg.weatherCity,
      weatherUnit: screenCfg.weatherUnit,
      rssFeeds: screenCfg.rssFeeds,
      accidentFreeStartDate: screenCfg.accidentFreeStartDate,
      activeLayout: layouts[0],
      layouts,
      playlists,
      schedules: [],
      mediaItems: mediaList,
      safetyNotices: notices,
      announcements: anns,
      version: 1,
    };
    await publishSnapshotToScreen(snapshot);

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'workspace_seed');
  }
}

export async function loadAdminWorkspace(uid: string) {
  try {
    const [mediaSnap, playlistsSnap, layoutsSnap, schedulesSnap, safetySnap, annSnap, screensSnap, logsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'media_items'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'playlists'), where('ownerId', '==', uid), limit(30))),
        getDocs(query(collection(db, 'layouts'), where('ownerId', '==', uid), limit(30))),
        getDocs(query(collection(db, 'schedules'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'safety_notices'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'announcements'), where('ownerId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'screen_configs'), where('ownerId', '==', uid), limit(20))),
        getDocs(query(collection(db, 'audit_logs'), where('ownerId', '==', uid), orderBy('createdAt', 'desc'), limit(40))),
      ]);

    const mapDoc = <T extends { id: string }>(d: { id: string; data: () => Record<string, unknown> }): T => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: serializeTimestamp(data.createdAt),
        updatedAt: serializeTimestamp(data.updatedAt),
      } as unknown as T;
    };

    return {
      mediaItems: mediaSnap.docs.map((d) => mapDoc<MediaItem>(d)),
      playlists: playlistsSnap.docs.map((d) => mapDoc<Playlist>(d)),
      layouts: layoutsSnap.docs.map((d) => mapDoc<LayoutDesign>(d)),
      schedules: schedulesSnap.docs.map((d) => mapDoc<BroadcastSchedule>(d)),
      safetyNotices: safetySnap.docs.map((d) => mapDoc<SafetyNotice>(d)),
      announcements: annSnap.docs.map((d) => mapDoc<Announcement>(d)),
      screens: screensSnap.docs.map((d) => mapDoc<ScreenConfig>(d)),
      auditLogs: logsSnap.docs.map((d) => mapDoc<AuditLog>(d)),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workspace');
  }
}

export async function logAdminAction(uid: string, actorEmail: string, action: string, details: string) {
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      ownerId: uid,
      actorEmail: actorEmail.slice(0, 200),
      action: action.slice(0, 120),
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/${id}`);
  }
}

// CRUD Media Items
export async function saveMediaItem(item: MediaItem, isNew: boolean) {
  const path = `media_items/${item.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'media_items', item.id), {
        ownerId: item.ownerId,
        title: item.title.slice(0, 160),
        type: item.type,
        url: item.url.slice(0, 1000),
        durationSec: Math.max(1, Math.min(3600, Math.round(item.durationSec))),
        transition: item.transition,
        loop: Boolean(item.loop),
        volume: Math.max(0, Math.min(100, Math.round(item.volume))),
        enabled: Boolean(item.enabled),
        category: (item.category || 'Général').slice(0, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'media_items', item.id), {
        title: item.title.slice(0, 160),
        type: item.type,
        url: item.url.slice(0, 1000),
        durationSec: Math.max(1, Math.min(3600, Math.round(item.durationSec))),
        transition: item.transition,
        loop: Boolean(item.loop),
        volume: Math.max(0, Math.min(100, Math.round(item.volume))),
        enabled: Boolean(item.enabled),
        category: (item.category || 'Général').slice(0, 60),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeMediaItem(id: string) {
  const path = `media_items/${id}`;
  try {
    await deleteDoc(doc(db, 'media_items', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// CRUD Playlists
export async function savePlaylist(pl: Playlist, isNew: boolean) {
  const path = `playlists/${pl.id}`;
  const cleanItems = stripUndefined(pl.items.slice(0, 50));
  try {
    if (isNew) {
      await setDoc(doc(db, 'playlists', pl.id), {
        ownerId: pl.ownerId,
        name: pl.name.slice(0, 120),
        description: (pl.description || '').slice(0, 300),
        items: cleanItems,
        isActive: Boolean(pl.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'playlists', pl.id), {
        name: pl.name.slice(0, 120),
        description: (pl.description || '').slice(0, 300),
        items: cleanItems,
        isActive: Boolean(pl.isActive),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removePlaylist(id: string) {
  try {
    await deleteDoc(doc(db, 'playlists', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `playlists/${id}`);
  }
}

// CRUD Layouts
export async function saveLayout(layout: LayoutDesign, isNew: boolean) {
  const path = `layouts/${layout.id}`;
  const cleanBlocks = stripUndefined(layout.blocks.slice(0, 30));
  try {
    if (isNew) {
      await setDoc(doc(db, 'layouts', layout.id), {
        ownerId: layout.ownerId,
        name: layout.name.slice(0, 120),
        isTemplate: Boolean(layout.isTemplate),
        backgroundColor: (layout.backgroundColor || '#0f172a').slice(0, 40),
        backgroundImage: (layout.backgroundImage || '').slice(0, 1000),
        fontFamily: (layout.fontFamily || 'Plus Jakarta Sans').slice(0, 80),
        blocks: cleanBlocks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'layouts', layout.id), {
        name: layout.name.slice(0, 120),
        isTemplate: Boolean(layout.isTemplate),
        backgroundColor: (layout.backgroundColor || '#0f172a').slice(0, 40),
        backgroundImage: (layout.backgroundImage || '').slice(0, 1000),
        fontFamily: (layout.fontFamily || 'Plus Jakarta Sans').slice(0, 80),
        blocks: cleanBlocks,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeLayout(id: string) {
  try {
    await deleteDoc(doc(db, 'layouts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `layouts/${id}`);
  }
}

// CRUD Schedules
export async function saveSchedule(sch: BroadcastSchedule, isNew: boolean) {
  const path = `schedules/${sch.id}`;
  const cleanDays = sch.daysOfWeek.map((d) => Math.round(d)).slice(0, 7);
  try {
    if (isNew) {
      await setDoc(doc(db, 'schedules', sch.id), {
        ownerId: sch.ownerId,
        name: sch.name.slice(0, 120),
        layoutId: sch.layoutId,
        playlistId: sch.playlistId,
        startDate: (sch.startDate || '').slice(0, 20),
        endDate: (sch.endDate || '').slice(0, 20),
        startTime: (sch.startTime || '08:00').slice(0, 10),
        endTime: (sch.endTime || '19:00').slice(0, 10),
        daysOfWeek: cleanDays,
        priority: Math.max(0, Math.min(100, Math.round(sch.priority))),
        enabled: Boolean(sch.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'schedules', sch.id), {
        name: sch.name.slice(0, 120),
        layoutId: sch.layoutId,
        playlistId: sch.playlistId,
        startDate: (sch.startDate || '').slice(0, 20),
        endDate: (sch.endDate || '').slice(0, 20),
        startTime: (sch.startTime || '08:00').slice(0, 10),
        endTime: (sch.endTime || '19:00').slice(0, 10),
        daysOfWeek: cleanDays,
        priority: Math.max(0, Math.min(100, Math.round(sch.priority))),
        enabled: Boolean(sch.enabled),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeSchedule(id: string) {
  try {
    await deleteDoc(doc(db, 'schedules', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schedules/${id}`);
  }
}

// CRUD Safety Notices
export async function saveSafetyNotice(notice: SafetyNotice, isNew: boolean) {
  const path = `safety_notices/${notice.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'safety_notices', notice.id), {
        ownerId: notice.ownerId,
        title: notice.title.slice(0, 160),
        message: notice.message.slice(0, 600),
        category: notice.category,
        severity: notice.severity,
        enabled: Boolean(notice.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'safety_notices', notice.id), {
        title: notice.title.slice(0, 160),
        message: notice.message.slice(0, 600),
        category: notice.category,
        severity: notice.severity,
        enabled: Boolean(notice.enabled),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeSafetyNotice(id: string) {
  try {
    await deleteDoc(doc(db, 'safety_notices', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `safety_notices/${id}`);
  }
}

// CRUD Announcements
export async function saveAnnouncement(ann: Announcement, isNew: boolean) {
  const path = `announcements/${ann.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'announcements', ann.id), {
        ownerId: ann.ownerId,
        title: ann.title.slice(0, 160),
        body: ann.body.slice(0, 800),
        type: ann.type,
        eventDate: (ann.eventDate || '').slice(0, 40),
        enabled: Boolean(ann.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'announcements', ann.id), {
        title: ann.title.slice(0, 160),
        body: ann.body.slice(0, 800),
        type: ann.type,
        eventDate: (ann.eventDate || '').slice(0, 40),
        enabled: Boolean(ann.enabled),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeAnnouncement(id: string) {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

// CRUD Screen Config
export async function saveScreenConfig(cfg: ScreenConfig, isNew: boolean) {
  const path = `screen_configs/${cfg.id}`;
  const cleanFeeds = cfg.rssFeeds.map((f) => f.trim()).filter(Boolean).slice(0, 10);
  try {
    if (isNew) {
      await setDoc(doc(db, 'screen_configs', cfg.id), {
        ownerId: cfg.ownerId,
        name: cfg.name.slice(0, 120),
        location: cfg.location.slice(0, 160),
        activeLayoutId: cfg.activeLayoutId,
        activePlaylistId: cfg.activePlaylistId,
        weatherCity: (cfg.weatherCity || 'Paris').slice(0, 100),
        weatherUnit: cfg.weatherUnit === 'F' ? 'F' : 'C',
        rssFeeds: cleanFeeds,
        accidentFreeStartDate: (cfg.accidentFreeStartDate || '2026-06-15').slice(0, 30),
        isPaused: Boolean(cfg.isPaused),
        urgentActive: Boolean(cfg.urgentActive),
        urgentTitle: (cfg.urgentTitle || '').slice(0, 160),
        urgentMessage: (cfg.urgentMessage || '').slice(0, 600),
        urgentMode: cfg.urgentMode === 'banner' ? 'banner' : 'fullscreen',
        lastPublishedAt: (cfg.lastPublishedAt || new Date().toISOString()).slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'screen_configs', cfg.id), {
        name: cfg.name.slice(0, 120),
        location: cfg.location.slice(0, 160),
        activeLayoutId: cfg.activeLayoutId,
        activePlaylistId: cfg.activePlaylistId,
        weatherCity: (cfg.weatherCity || 'Paris').slice(0, 100),
        weatherUnit: cfg.weatherUnit === 'F' ? 'F' : 'C',
        rssFeeds: cleanFeeds,
        accidentFreeStartDate: (cfg.accidentFreeStartDate || '2026-06-15').slice(0, 30),
        isPaused: Boolean(cfg.isPaused),
        urgentActive: Boolean(cfg.urgentActive),
        urgentTitle: (cfg.urgentTitle || '').slice(0, 160),
        urgentMessage: (cfg.urgentMessage || '').slice(0, 600),
        urgentMode: cfg.urgentMode === 'banner' ? 'banner' : 'fullscreen',
        lastPublishedAt: (cfg.lastPublishedAt || new Date().toISOString()).slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// Publish live snapshot both to Firestore (for offline/remote Firestore sync) and Express WebSocket (instant push)
export async function publishSnapshotToScreen(snapshot: PublishedDisplaySnapshot) {
  const path = `published_displays/${snapshot.screenId}`;
  const cleanSnapshot = stripUndefined({
    screenId: snapshot.screenId,
    screenName: snapshot.screenName.slice(0, 120),
    isPaused: Boolean(snapshot.isPaused),
    urgentActive: Boolean(snapshot.urgentActive),
    urgentTitle: (snapshot.urgentTitle || '').slice(0, 160),
    urgentMessage: (snapshot.urgentMessage || '').slice(0, 600),
    urgentMode: snapshot.urgentMode === 'banner' ? 'banner' : 'fullscreen',
    weatherCity: (snapshot.weatherCity || 'Paris').slice(0, 100),
    weatherUnit: snapshot.weatherUnit === 'F' ? 'F' : 'C',
    rssFeeds: (snapshot.rssFeeds || []).slice(0, 10),
    accidentFreeStartDate: (snapshot.accidentFreeStartDate || '2026-06-15').slice(0, 30),
    activeLayout: snapshot.activeLayout,
    layouts: (snapshot.layouts || []).slice(0, 30),
    playlists: (snapshot.playlists || []).slice(0, 30),
    schedules: (snapshot.schedules || []).slice(0, 50),
    mediaItems: (snapshot.mediaItems || []).slice(0, 100),
    safetyNotices: (snapshot.safetyNotices || []).slice(0, 50),
    announcements: (snapshot.announcements || []).slice(0, 50),
    version: Math.max(1, Math.round(snapshot.version || 1)),
  });

  try {
    const ref = doc(db, 'published_displays', snapshot.screenId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const { screenId: _omit, ...updatable } = cleanSnapshot;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...cleanSnapshot,
        updatedAt: serverTimestamp(),
      });
    }

    // Push immediately to Express WebSocket server for instant delivery to connected displays
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      await fetch(`/api/displays/${encodeURIComponent(snapshot.screenId)}/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          snapshot: {
            ...cleanSnapshot,
            updatedAt: new Date().toISOString(),
          },
        }),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

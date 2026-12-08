import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ListVideo,
  Plus,
  Trash2,
} from 'lucide-react';
import { makeSafeId } from '../../lib/firestoreService';
import {
  BroadcastSchedule,
  LayoutDesign,
  MediaItem,
  Playlist,
} from '../../types/signage';

interface PlaylistsAndSchedulesProps {
  ownerId: string;
  playlists: Playlist[];
  schedules: BroadcastSchedule[];
  layouts: LayoutDesign[];
  mediaItems: MediaItem[];
  onSavePlaylist: (pl: Playlist, isNew: boolean) => Promise<void>;
  onDeletePlaylist: (id: string) => Promise<void>;
  onSaveSchedule: (sch: BroadcastSchedule, isNew: boolean) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const WEEKDAYS = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mer' },
  { id: 4, label: 'Jeu' },
  { id: 5, label: 'Ven' },
  { id: 6, label: 'Sam' },
  { id: 0, label: 'Dim' },
];

export function PlaylistsAndSchedules({
  ownerId,
  playlists,
  schedules,
  layouts,
  mediaItems,
  onSavePlaylist,
  onDeletePlaylist,
  onSaveSchedule,
  onDeleteSchedule,
}: PlaylistsAndSchedulesProps) {
  const [tab, setTab] = useState<'playlists' | 'schedules'>('playlists');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(playlists[0]?.id || '');

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [schName, setSchName] = useState('');
  const [schLayoutId, setSchLayoutId] = useState(layouts[0]?.id || '');
  const [schPlaylistId, setSchPlaylistId] = useState(playlists[0]?.id || '');
  const [schStartTime, setSchStartTime] = useState('08:00');
  const [schEndTime, setSchEndTime] = useState('18:30');
  const [schStartDate, setSchStartDate] = useState('');
  const [schEndDate, setSchEndDate] = useState('');
  const [schDays, setSchDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schPriority, setSchPriority] = useState(10);

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0];

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl: Playlist = {
      id: makeSafeId('playlist'),
      ownerId,
      name: newPlaylistName.trim(),
      description: 'Playlist personnalisée',
      isActive: false,
      items: mediaItems.slice(0, 3).map((m, idx) => ({
        mediaId: m.id,
        durationSec: m.durationSec,
        enabled: true,
        order: idx,
      })),
    };
    await onSavePlaylist(pl, true);
    setSelectedPlaylistId(pl.id);
    setNewPlaylistName('');
  };

  const movePlaylistItem = async (idx: number, dir: -1 | 1) => {
    if (!selectedPlaylist) return;
    const target = idx + dir;
    if (target < 0 || target >= selectedPlaylist.items.length) return;
    const next = [...selectedPlaylist.items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    const reordered = next.map((item, i) => ({ ...item, order: i }));
    await onSavePlaylist({ ...selectedPlaylist, items: reordered }, false);
  };

  const addMediaToPlaylist = async (mediaId: string) => {
    if (!selectedPlaylist) return;
    const media = mediaItems.find((m) => m.id === mediaId);
    if (!media) return;
    const next = [
      ...selectedPlaylist.items,
      {
        mediaId,
        durationSec: media.durationSec,
        enabled: true,
        order: selectedPlaylist.items.length,
      },
    ];
    await onSavePlaylist({ ...selectedPlaylist, items: next }, false);
  };

  const removePlaylistItem = async (idx: number) => {
    if (!selectedPlaylist) return;
    const next = selectedPlaylist.items
      .filter((_, i) => i !== idx)
      .map((item, i) => ({ ...item, order: i }));
    await onSavePlaylist({ ...selectedPlaylist, items: next }, false);
  };

  const handleSetActivePlaylist = async (pl: Playlist) => {
    for (const p of playlists) {
      if (p.id === pl.id && !p.isActive) {
        await onSavePlaylist({ ...p, isActive: true }, false);
      } else if (p.id !== pl.id && p.isActive) {
        await onSavePlaylist({ ...p, isActive: false }, false);
      }
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schName.trim()) return;
    const sch: BroadcastSchedule = {
      id: makeSafeId('schedule'),
      ownerId,
      name: schName.trim(),
      layoutId: schLayoutId || layouts[0]?.id || '',
      playlistId: schPlaylistId || playlists[0]?.id || '',
      startDate: schStartDate,
      endDate: schEndDate,
      startTime: schStartTime,
      endTime: schEndTime,
      daysOfWeek: schDays,
      priority: schPriority,
      enabled: true,
    };
    await onSaveSchedule(sch, true);
    setSchName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('playlists')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'playlists' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ListVideo className="w-4 h-4" />
          <span>Playlists ({playlists.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('schedules')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'schedules' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarClock className="w-4 h-4" />
          <span>Programmations horaires ({schedules.length})</span>
        </button>
      </div>

      {tab === 'playlists' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Playlist List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Vos playlists</h2>
            <form onSubmit={handleCreatePlaylist} className="flex items-center gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Nom de la nouvelle playlist"
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => setSelectedPlaylistId(pl.id)}
                  className={`py-3 px-2.5 rounded-lg cursor-pointer transition-colors ${
                    selectedPlaylist?.id === pl.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{pl.name}</span>
                    {pl.isActive && (
                      <span className="text-xs font-semibold text-blue-600 shrink-0">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {pl.items.length} média(s)
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Selected Playlist Editor */}
          {selectedPlaylist && (
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{selectedPlaylist.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Définissez l’ordre et la durée de diffusion de chaque contenu.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!selectedPlaylist.isActive && (
                    <button
                      type="button"
                      onClick={() => handleSetActivePlaylist(selectedPlaylist)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                    >
                      Définir comme active
                    </button>
                  )}
                  {playlists.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeletePlaylist(selectedPlaylist.id)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      Supprimer
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addMediaToPlaylist(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="" disabled>
                    + Ajouter un média de la médiathèque à cette playlist…
                  </option>
                  {mediaItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.type === 'video' ? 'Vidéo' : 'Photo'} · {m.durationSec}s)
                    </option>
                  ))}
                </select>
              </div>

              {selectedPlaylist.items.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Cette playlist est vide. Ajoutez des médias via la liste déroulante ci-dessus.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {selectedPlaylist.items.map((item, idx) => {
                    const media = mediaItems.find((m) => m.id === item.mediaId);
                    return (
                      <div key={`${item.mediaId}-${idx}`} className="py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono tabular-nums text-slate-400 w-5">
                            {idx + 1}.
                          </span>
                          {media && (
                            <img
                              src={media.url}
                              alt={media.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-8 object-cover rounded bg-slate-200 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {media?.title || 'Média supprimé'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {media?.type === 'video' ? 'Vidéo' : 'Photo'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={3}
                            max={600}
                            value={item.durationSec}
                            onChange={(e) => {
                              const next = selectedPlaylist.items.map((it, i) =>
                                i === idx ? { ...it, durationSec: Math.max(3, Number(e.target.value)) } : it
                              );
                              onSavePlaylist({ ...selectedPlaylist, items: next }, false);
                            }}
                            className="w-16 px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded"
                          />
                          <span className="text-xs text-slate-500">s</span>

                          <button
                            type="button"
                            onClick={() => movePlaylistItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePlaylistItem(idx, 1)}
                            disabled={idx === selectedPlaylist.items.length - 1}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePlaylistItem(idx)}
                            className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleCreateSchedule} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Nouvelle programmation</h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nom de la plage horaire</label>
              <input
                type="text"
                required
                value={schName}
                onChange={(e) => setSchName(e.target.value)}
                placeholder="Ex: Accueil Matinal Semaine"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Présentation</label>
                <select
                  value={schLayoutId}
                  onChange={(e) => setSchLayoutId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {layouts.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Playlist</label>
                <select
                  value={schPlaylistId}
                  onChange={(e) => setSchPlaylistId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {playlists.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Heure début</label>
                <input
                  type="time"
                  value={schStartTime}
                  onChange={(e) => setSchStartTime(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Heure fin</label>
                <input
                  type="time"
                  value={schEndTime}
                  onChange={(e) => setSchEndTime(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date début (optionnel)</label>
                <input
                  type="date"
                  value={schStartDate}
                  onChange={(e) => setSchStartDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date fin (optionnel)</label>
                <input
                  type="date"
                  value={schEndDate}
                  onChange={(e) => setSchEndDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Jours de diffusion</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d) => {
                  const active = schDays.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setSchDays((prev) =>
                          prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                        )
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md border cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Priorité (0 à 100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={schPriority}
                onChange={(e) => setSchPriority(Number(e.target.value))}
                className="w-28 px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Ajouter la programmation
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Programmations enregistrées</h2>
            {schedules.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Aucune programmation horaire définie. L’écran diffuse la mise en page et la playlist par défaut en continu.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {schedules.map((sch) => {
                  const layoutName = layouts.find((l) => l.id === sch.layoutId)?.name || sch.layoutId;
                  const playlistName = playlists.find((p) => p.id === sch.playlistId)?.name || sch.playlistId;
                  return (
                    <div key={sch.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{sch.name}</span>
                          <span className="text-xs text-slate-500">· Priorité {sch.priority}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">
                          {layoutName} · {playlistName}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                          {sch.startTime} – {sch.endTime}
                          {sch.startDate || sch.endDate ? ` · ${sch.startDate || '…'} → ${sch.endDate || '…'}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sch.enabled}
                            onChange={(e) => onSaveSchedule({ ...sch, enabled: e.target.checked }, false)}
                          />
                          <span>{sch.enabled ? 'Actif' : 'Inactif'}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => onDeleteSchedule(sch.id)}
                          className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

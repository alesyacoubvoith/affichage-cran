import React, { useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  Link as LinkIcon,
  Plus,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { makeSafeId } from '../../lib/firestoreService';
import { MediaItem, TransitionType } from '../../types/signage';

interface MediaManagerProps {
  ownerId: string;
  mediaItems: MediaItem[];
  onSaveMedia: (item: MediaItem, isNew: boolean) => Promise<void>;
  onDeleteMedia: (item: MediaItem) => Promise<void>;
}

export function MediaManager({
  ownerId,
  mediaItems,
  onSaveMedia,
  onDeleteMedia,
}: MediaManagerProps) {
  const [filter, setFilter] = useState<'all' | 'image' | 'video'>('all');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [urlTitle, setUrlTitle] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [urlType, setUrlType] = useState<'image' | 'video'>('image');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = mediaItems.filter((m) => (filter === 'all' ? true : m.type === filter));

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setUploadError(null);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Session expirée.');

      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append('file', file);

        const resp = await fetch('/api/media/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Échec du téléversement.');
        }

        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 140) || 'Nouveau média';
        const newItem: MediaItem = {
          id: makeSafeId('media'),
          ownerId,
          title: cleanTitle,
          type: data.type,
          url: data.url,
          durationSec: data.type === 'video' ? 30 : 10,
          transition: 'fade',
          loop: data.type === 'video',
          volume: data.type === 'video' ? 40 : 0,
          enabled: true,
          category: data.type === 'video' ? 'Vidéo' : 'Galerie',
        };
        await onSaveMedia(newItem, true);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur lors de l’import.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = urlValue.trim();
    if (!cleanUrl || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('/'))) {
      setUploadError('Veuillez saisir une URL HTTP ou HTTPS valide.');
      return;
    }
    setUploadError(null);
    const newItem: MediaItem = {
      id: makeSafeId('media'),
      ownerId,
      title: urlTitle.trim() || 'Média externe',
      type: urlType,
      url: cleanUrl,
      durationSec: urlType === 'video' ? 30 : 10,
      transition: 'fade',
      loop: urlType === 'video',
      volume: urlType === 'video' ? 40 : 0,
      enabled: true,
      category: urlType === 'video' ? 'Vidéo' : 'Externe',
    };
    await onSaveMedia(newItem, true);
    setUrlTitle('');
    setUrlValue('');
  };

  return (
    <div className="space-y-6">
      {/* Upload & URL Import Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Importer depuis votre ordinateur</h2>
            <p className="text-xs text-slate-500 mt-1">
              Sélectionnez une ou plusieurs photos (JPG, PNG, WebP, GIF) ou vidéos (MP4, WebM jusqu’à 100 Mo).
            </p>
          </div>

          <div className="mt-4">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-800 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-blue-600" />
              <span>{uploading ? 'Importation en cours…' : 'Choisir des photos ou vidéos MP4'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAddByUrl} className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
              <LinkIcon className="w-4 h-4 text-slate-500" />
              <span>Ajouter via un lien web</span>
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setUrlType('image')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  urlType === 'image' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => setUrlType('video')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  urlType === 'video' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Vidéo MP4
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={urlTitle}
              onChange={(e) => setUrlTitle(e.target.value)}
              placeholder="Titre (ex: Film institutionnel)"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="url"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              placeholder="https://…"
              required
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter à la médiathèque</span>
          </button>
        </form>
      </div>

      {uploadError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {uploadError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tous ({mediaItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('image')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              filter === 'image' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Photos ({mediaItems.filter((m) => m.type === 'image').length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('video')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              filter === 'video' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Vidéos ({mediaItems.filter((m) => m.type === 'video').length})
          </button>
        </div>
      </div>

      {/* Media Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Aucun média dans cette catégorie. Importez une photo ou une vidéo MP4 ci-dessus.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="relative aspect-video bg-slate-900">
                {item.type === 'video' ? (
                  <video src={item.url} muted loop playsInline className="w-full h-full object-cover" />
                ) : (
                  <img
                    src={item.url}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      {item.type === 'video' ? <Film className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
                      {item.type === 'video' ? 'Vidéo MP4' : 'Photo'}
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => onSaveMedia({ ...item, enabled: e.target.checked }, false)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="text-xs font-medium text-slate-700">
                        {item.enabled ? 'Diffusé' : 'Masqué'}
                      </span>
                    </label>
                  </div>

                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => onSaveMedia({ ...item, title: e.target.value }, false)}
                    className="w-full px-2.5 py-1.5 text-sm font-semibold text-slate-900 border border-slate-200 rounded-lg"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Durée (sec)</label>
                      <input
                        type="number"
                        min={3}
                        max={600}
                        value={item.durationSec}
                        onChange={(e) =>
                          onSaveMedia({ ...item, durationSec: Math.max(3, Number(e.target.value)) }, false)
                        }
                        className="w-full px-2.5 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Transition</label>
                      <select
                        value={item.transition}
                        onChange={(e) =>
                          onSaveMedia({ ...item, transition: e.target.value as TransitionType }, false)
                        }
                        className="w-full px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="fade">Fondu fluide</option>
                        <option value="slide">Glissement</option>
                        <option value="zoom">Zoom doux</option>
                      </select>
                    </div>
                  </div>

                  {item.type === 'video' && (
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.loop}
                          onChange={(e) => onSaveMedia({ ...item, loop: e.target.checked }, false)}
                          className="rounded border-slate-300"
                        />
                        <span>Lecture en boucle</span>
                      </label>

                      <div className="flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={item.volume}
                          onChange={(e) =>
                            onSaveMedia({ ...item, volume: Number(e.target.value) }, false)
                          }
                          className="w-20"
                        />
                        <span className="text-[11px] font-mono tabular-nums text-slate-600 w-7 text-right">
                          {item.volume}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{item.category}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteMedia(item)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

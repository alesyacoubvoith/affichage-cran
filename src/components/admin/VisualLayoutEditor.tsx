import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Grid,
  LayoutTemplate,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { BlockType, LayoutBlock, LayoutDesign, MediaItem } from '../../types/signage';

interface VisualLayoutEditorProps {
  layouts: LayoutDesign[];
  activeLayoutId: string;
  mediaItems: MediaItem[];
  onSelectActiveLayout: (layoutId: string) => void;
  onSaveLayout: (layout: LayoutDesign, isNew: boolean) => Promise<void>;
  onDeleteLayout: (layoutId: string) => Promise<void>;
  onPublishLayout: (layout: LayoutDesign) => Promise<void>;
}

const BLOCK_CATALOG: Array<{ type: BlockType; label: string; defaultW: number; defaultH: number }> = [
  { type: 'slideshow', label: 'Diaporama Photo', defaultW: 60, defaultH: 70 },
  { type: 'mosaic', label: 'Mosaïque / Collage', defaultW: 50, defaultH: 60 },
  { type: 'video', label: 'Zone Vidéo MP4', defaultW: 50, defaultH: 55 },
  { type: 'weather', label: 'Météo Locale', defaultW: 28, defaultH: 26 },
  { type: 'rss', label: 'Actualités RSS', defaultW: 96, defaultH: 10 },
  { type: 'safety', label: 'Prévention & Sécurité', defaultW: 30, defaultH: 24 },
  { type: 'announcement', label: 'Annonces Internes', defaultW: 30, defaultH: 24 },
  { type: 'events', label: 'Événements à venir', defaultW: 30, defaultH: 26 },
  { type: 'clock', label: 'Horloge & Date', defaultW: 28, defaultH: 18 },
  { type: 'accident_counter', label: 'Jours sans Accident', defaultW: 30, defaultH: 24 },
  { type: 'text', label: 'Bloc Texte Libre', defaultW: 45, defaultH: 14 },
];

const FONTS = [
  'Plus Jakarta Sans',
  'Outfit',
  'DM Sans',
  'Playfair Display',
  'JetBrains Mono',
];

export function VisualLayoutEditor({
  layouts,
  activeLayoutId,
  mediaItems,
  onSelectActiveLayout,
  onSaveLayout,
  onDeleteLayout,
  onPublishLayout,
}: VisualLayoutEditorProps) {
  const current = layouts.find((l) => l.id === activeLayoutId) || layouts[0];
  const [draft, setDraft] = useState<LayoutDesign>(current);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    current?.blocks[0]?.id || null
  );
  const [snapGrid, setSnapGrid] = useState(true);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Sync draft when user switches active layout
  const switchLayout = (layout: LayoutDesign) => {
    setDraft(JSON.parse(JSON.stringify(layout)));
    setSelectedBlockId(layout.blocks[0]?.id || null);
    onSelectActiveLayout(layout.id);
  };

  if (!draft) return null;

  const selectedBlock = draft.blocks.find((b) => b.id === selectedBlockId) || null;

  const updateBlock = (blockId: string, patch: Partial<LayoutBlock>) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    }));
  };

  const addBlock = (type: BlockType) => {
    const meta = BLOCK_CATALOG.find((c) => c.type === type)!;
    const newBlock: LayoutBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      title: meta.label,
      x: 5,
      y: 5,
      w: meta.defaultW,
      h: meta.defaultH,
      zIndex: draft.blocks.length + 1,
      backgroundColor: '#1e293b',
      textColor: '#f8fafc',
      accentColor: '#38bdf8',
      fontFamily: draft.fontFamily || 'Plus Jakarta Sans',
      fontSize: type === 'clock' ? 40 : 20,
      borderRadius: 14,
      opacity: 100,
      padding: type === 'slideshow' || type === 'video' ? 0 : 18,
      mosaicCount: 4,
      customText: type === 'text' ? 'Message personnalisé de bienvenue' : undefined,
    };
    setDraft((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
    setSelectedBlockId(newBlock.id);
  };

  const removeBlock = (blockId: string) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== blockId),
    }));
    if (selectedBlockId === blockId) {
      setSelectedBlockId(null);
    }
  };

  const startDragBlock = (
    e: React.PointerEvent,
    block: LayoutBlock,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    setSelectedBlockId(block.id);
    const canvasEl = canvasRef.current;
    if (!canvasEl) return;

    const rect = canvasEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = block.x;
    const origY = block.y;
    const origW = block.w;
    const origH = block.h;

    const snap = (val: number) => (snapGrid ? Math.round(val) : Math.round(val * 10) / 10);

    const onMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startY) / rect.height) * 100;

      if (mode === 'move') {
        const nextX = Math.max(0, Math.min(100 - origW, snap(origX + dxPct)));
        const nextY = Math.max(0, Math.min(100 - origH, snap(origY + dyPct)));
        updateBlock(block.id, { x: nextX, y: nextY });
      } else {
        const nextW = Math.max(10, Math.min(100 - origX, snap(origW + dxPct)));
        const nextH = Math.max(6, Math.min(100 - origY, snap(origH + dyPct)));
        updateBlock(block.id, { w: nextW, h: nextH });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveLayout(draft, false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsTemplate = async () => {
    setSaving(true);
    try {
      const clone: LayoutDesign = {
        ...JSON.parse(JSON.stringify(draft)),
        id: `layout-${Date.now()}`,
        name: `${draft.name} (Modèle)`,
        isTemplate: true,
      };
      await onSaveLayout(clone, true);
      switchLayout(clone);
    } finally {
      setSaving(false);
    }
  };

  const videos = mediaItems.filter((m) => m.type === 'video');
  const images = mediaItems.filter((m) => m.type === 'image');

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-slate-500" />
            <select
              value={draft.id}
              onChange={(e) => {
                const found = layouts.find((l) => l.id === e.target.value);
                if (found) switchLayout(found);
              }}
              className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.isTemplate ? ' · Modèle' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setSnapGrid((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              snapGrid
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Magnétisme 1%</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveAsTemplate}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Dupliquer en modèle</span>
          </button>

          {layouts.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteLayout(draft.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Supprimer</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-900 bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Enregistrement…' : 'Enregistrer'}</span>
          </button>

          <button
            type="button"
            onClick={() => onPublishLayout(draft)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <span>Publier sur l’écran</span>
          </button>
        </div>
      </div>

      {/* Editor Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Block Palette & Canvas */}
        <div className="xl:col-span-8 space-y-4">
          {/* Add Block Palette */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Ajouter un bloc de contenu sur l’écran :
            </p>
            <div className="flex flex-wrap gap-2">
              {BLOCK_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => addBlock(item.type)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-blue-600" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 16:9 Interactive Drag & Resize Canvas */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div
              ref={canvasRef}
              onClick={() => setSelectedBlockId(null)}
              className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-300 select-none"
              style={{
                backgroundColor: draft.backgroundColor || '#0f172a',
                backgroundImage: draft.backgroundImage ? `url(${draft.backgroundImage})` : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                fontFamily: draft.fontFamily,
              }}
            >
              {draft.blocks.map((block) => {
                const isSelected = block.id === selectedBlockId;
                return (
                  <div
                    key={block.id}
                    onPointerDown={(e) => startDragBlock(e, block, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBlockId(block.id);
                    }}
                    className={`absolute cursor-move flex flex-col justify-between overflow-hidden transition-shadow ${
                      isSelected ? 'ring-2 ring-blue-500 shadow-lg' : 'ring-1 ring-white/25 hover:ring-white/60'
                    }`}
                    style={{
                      left: `${block.x}%`,
                      top: `${block.y}%`,
                      width: `${block.w}%`,
                      height: `${block.h}%`,
                      zIndex: block.zIndex,
                      backgroundColor: block.backgroundColor,
                      color: block.textColor,
                      fontFamily: block.fontFamily,
                      borderRadius: `${block.borderRadius}px`,
                      opacity: (block.opacity ?? 100) / 100,
                      padding: '10px',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 pointer-events-none">
                      <span className="text-xs font-semibold truncate">{block.title}</span>
                      <span className="text-[10px] font-mono tabular-nums opacity-70">
                        {Math.round(block.w)}%×{Math.round(block.h)}%
                      </span>
                    </div>
                    <div className="text-[11px] opacity-75 pointer-events-none truncate">
                      Zone : {BLOCK_CATALOG.find((c) => c.type === block.type)?.label || block.type}
                    </div>

                    {/* Bottom-right resize handle */}
                    <div
                      onPointerDown={(e) => startDragBlock(e, block, 'resize')}
                      title="Redimensionner le bloc"
                      className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize bg-blue-600/90 rounded-tl-md"
                    />
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 mt-2.5">
              Faites glisser les blocs pour les repositionner, ou tirez le coin bleu en bas à droite de chaque zone pour la redimensionner.
            </p>
          </div>
        </div>

        {/* Right: Inspector Panel */}
        <div className="xl:col-span-4 space-y-4">
          {/* Global Layout Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Paramètres de la présentation</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nom de la mise en page</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Couleur de fond</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.backgroundColor}
                    onChange={(e) => setDraft({ ...draft, backgroundColor: e.target.value })}
                    className="w-9 h-9 rounded border border-slate-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draft.backgroundColor}
                    onChange={(e) => setDraft({ ...draft, backgroundColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Police globale</label>
                <select
                  value={draft.fontFamily}
                  onChange={(e) => setDraft({ ...draft, fontFamily: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {FONTS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Image d’arrière-plan (optionnel)</label>
              <select
                value={draft.backgroundImage}
                onChange={(e) => setDraft({ ...draft, backgroundImage: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Aucune image de fond</option>
                {images.map((img) => (
                  <option key={img.id} value={img.url}>{img.title}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Selected Block Inspector */}
          {selectedBlock ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Propriétés du bloc</h3>
                <button
                  type="button"
                  onClick={() => removeBlock(selectedBlock.id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Retirer</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Titre du bloc</label>
                <input
                  type="text"
                  value={selectedBlock.title}
                  onChange={(e) => updateBlock(selectedBlock.id, { title: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {selectedBlock.type === 'text' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Texte affiché</label>
                  <textarea
                    rows={3}
                    value={selectedBlock.customText || ''}
                    onChange={(e) => updateBlock(selectedBlock.id, { customText: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {selectedBlock.type === 'mosaic' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nombre d’images simultanées</label>
                  <select
                    value={selectedBlock.mosaicCount || 4}
                    onChange={(e) => updateBlock(selectedBlock.id, { mosaicCount: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value={2}>2 images côte à côte</option>
                    <option value={3}>Collage asymétrique (3 images)</option>
                    <option value={4}>Grille 2×2 (4 images)</option>
                  </select>
                </div>
              )}

              {selectedBlock.type === 'video' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Vidéo MP4 dédiée</label>
                  <select
                    value={selectedBlock.mediaId || ''}
                    onChange={(e) => updateBlock(selectedBlock.id, { mediaId: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Première vidéo active</option>
                    {videos.map((v) => (
                      <option key={v.id} value={v.id}>{v.title}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500">X (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(selectedBlock.x)}
                    onChange={(e) => updateBlock(selectedBlock.id, { x: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Y (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={Math.round(selectedBlock.y)}
                    onChange={(e) => updateBlock(selectedBlock.id, { y: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Larg (%)</label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={Math.round(selectedBlock.w)}
                    onChange={(e) => updateBlock(selectedBlock.id, { w: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Haut (%)</label>
                  <input
                    type="number"
                    min={6}
                    max={100}
                    value={Math.round(selectedBlock.h)}
                    onChange={(e) => updateBlock(selectedBlock.id, { h: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Fond bloc</label>
                  <input
                    type="color"
                    value={selectedBlock.backgroundColor}
                    onChange={(e) => updateBlock(selectedBlock.id, { backgroundColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Texte</label>
                  <input
                    type="color"
                    value={selectedBlock.textColor}
                    onChange={(e) => updateBlock(selectedBlock.id, { textColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Accent</label>
                  <input
                    type="color"
                    value={selectedBlock.accentColor}
                    onChange={(e) => updateBlock(selectedBlock.id, { accentColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Police</label>
                  <select
                    value={selectedBlock.fontFamily}
                    onChange={(e) => updateBlock(selectedBlock.id, { fontFamily: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {FONTS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Taille texte (px)</label>
                  <input
                    type="number"
                    min={12}
                    max={96}
                    value={selectedBlock.fontSize}
                    onChange={(e) => updateBlock(selectedBlock.id, { fontSize: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500">Arrondi</label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={selectedBlock.borderRadius}
                    onChange={(e) => updateBlock(selectedBlock.id, { borderRadius: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Opacité %</label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={selectedBlock.opacity}
                    onChange={(e) => updateBlock(selectedBlock.id, { opacity: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Plan (Z)</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={selectedBlock.zIndex}
                    onChange={(e) => updateBlock(selectedBlock.id, { zIndex: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-500">
              <Copy className="w-5 h-5 mb-2 text-slate-400" />
              Cliquez sur un bloc du canevas pour modifier sa position, sa taille, ses couleurs ou sa typographie.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

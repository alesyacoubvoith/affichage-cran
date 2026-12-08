import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Image as ImageIcon,
  Info,
  Newspaper,
  PauseCircle,
  ShieldCheck,
  Snowflake,
  Sun,
  Wind,
} from 'lucide-react';
import {
  Announcement,
  LayoutBlock,
  MediaItem,
  PublishedDisplaySnapshot,
  RssArticle,
  SafetyNotice,
  WeatherData,
} from '../../types/signage';
import { resolveScheduledBroadcast } from '../../lib/scheduleEngine';

interface SignageStageProps {
  snapshot: PublishedDisplaySnapshot;
  isPreview?: boolean;
  onActiveSlideChange?: (title: string) => void;
}

function WeatherIcon({ icon, className }: { icon: string; className?: string }) {
  switch (icon) {
    case 'sun':
      return <Sun className={className} />;
    case 'cloud-sun':
      return <CloudSun className={className} />;
    case 'cloud':
      return <Cloud className={className} />;
    case 'cloud-fog':
      return <CloudFog className={className} />;
    case 'cloud-drizzle':
      return <CloudDrizzle className={className} />;
    case 'cloud-rain':
      return <CloudRain className={className} />;
    case 'snowflake':
      return <Snowflake className={className} />;
    case 'cloud-lightning':
      return <CloudLightning className={className} />;
    default:
      return <CloudSun className={className} />;
  }
}

function ResilientImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-800 text-slate-300 p-4 ${className || ''}`}>
        <ImageIcon className="w-10 h-10 mb-2 opacity-60" />
        <span className="text-sm font-medium text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function SlideshowBlock({
  items,
  isPreview,
  accentColor,
  onSlideChange,
}: {
  items: MediaItem[];
  isPreview?: boolean;
  accentColor: string;
  onSlideChange?: (title: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const safeIndex = items.length > 0 ? index % items.length : 0;
  const current = items[safeIndex];

  useEffect(() => {
    if (current && onSlideChange) {
      onSlideChange(current.title);
    }
  }, [current, onSlideChange]);

  useEffect(() => {
    if (items.length <= 1 || !current) return;
    const ms = Math.max(3, current.durationSec || 10) * 1000;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [safeIndex, items.length, current]);

  useEffect(() => {
    if (videoRef.current && current?.type === 'video') {
      videoRef.current.volume = isPreview ? 0 : Math.max(0, Math.min(1, (current.volume ?? 0) / 100));
    }
  }, [current, isPreview]);

  if (!current) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900/90 text-slate-400 p-6">
        <ImageIcon className="w-12 h-12 mb-3 opacity-50" />
        <p className="text-base font-medium">Aucun média actif dans la playlist</p>
      </div>
    );
  }

  const transitionType = current.transition || 'fade';
  const variants = {
    fade: {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    },
    slide: {
      initial: { opacity: 0, x: 48 },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: -48 },
    },
    zoom: {
      initial: { opacity: 0, scale: 1.06 },
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 0.97 },
    },
  }[transitionType];

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      <AnimatePresence mode="wait">
        <motion.div
          key={`${current.id}-${safeIndex}`}
          initial={variants.initial}
          animate={variants.animate}
          exit={variants.exit}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 w-full h-full"
        >
          {current.type === 'video' ? (
            <video
              ref={videoRef}
              src={current.url}
              autoPlay
              muted={isPreview || current.volume === 0}
              loop={current.loop && items.length === 1}
              playsInline
              onEnded={() => {
                if (items.length > 1) setIndex((prev) => (prev + 1) % items.length);
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <ResilientImage src={current.url} alt={current.title} className="w-full h-full object-cover" />
          )}

          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
          <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-white/75 tracking-wide">
                {current.category}
              </p>
              <h3 className="text-xl font-semibold text-white truncate">{current.title}</h3>
            </div>
            {items.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0 pb-1">
                {items.map((item, idx) => (
                  <span
                    key={item.id}
                    className="h-1.5 rounded-full transition-all duration-300"
                    style={{
                      width: idx === safeIndex ? '24px' : '6px',
                      backgroundColor: idx === safeIndex ? accentColor : 'rgba(255,255,255,0.35)',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function MosaicBlock({ items, count = 4 }: { items: MediaItem[]; count?: number }) {
  const images = items.filter((m) => m.type === 'image').slice(0, count);
  if (images.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-slate-400">
        <p className="text-sm">Ajoutez des photos pour afficher la mosaïque</p>
      </div>
    );
  }

  const gridClass =
    images.length === 1
      ? 'grid-cols-1 grid-rows-1'
      : images.length === 2
        ? 'grid-cols-2 grid-rows-1'
        : images.length === 3
          ? 'grid-cols-2 grid-rows-2'
          : 'grid-cols-2 grid-rows-2';

  return (
    <div className={`w-full h-full grid ${gridClass} gap-2`}>
      {images.map((img, idx) => (
        <div
          key={img.id}
          className={`relative overflow-hidden rounded-xl bg-slate-900 ${
            images.length === 3 && idx === 0 ? 'row-span-2' : ''
          }`}
        >
          <ResilientImage src={img.url} alt={img.title} className="w-full h-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-3">
            <p className="text-xs font-medium text-white truncate">{img.title}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function DedicatedVideoBlock({
  items,
  mediaId,
  isPreview,
}: {
  items: MediaItem[];
  mediaId?: string;
  isPreview?: boolean;
}) {
  const videos = items.filter((m) => m.type === 'video');
  const selected = (mediaId && videos.find((v) => v.id === mediaId)) || videos[0];
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (ref.current && selected) {
      ref.current.volume = isPreview ? 0 : Math.max(0, Math.min(1, (selected.volume ?? 0) / 100));
    }
  }, [selected, isPreview]);

  if (!selected) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-300 p-4 text-center">
        <p className="text-sm font-medium">Aucune vidéo MP4 configurée</p>
        <p className="text-xs text-slate-400 mt-1">Importez une vidéo depuis la médiathèque</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <video
        ref={ref}
        src={selected.url}
        autoPlay
        muted={isPreview || selected.volume === 0}
        loop={selected.loop}
        playsInline
        className="w-full h-full object-cover"
      />
      <div className="absolute bottom-3 left-4 right-4 pointer-events-none">
        <p className="text-xs font-medium text-white/85 drop-shadow">{selected.title}</p>
      </div>
    </div>
  );
}

function WeatherWidget({
  weather,
  block,
}: {
  weather: WeatherData | null;
  block: LayoutBlock;
}) {
  if (!weather) {
    return (
      <div className="w-full h-full flex items-center justify-center opacity-75">
        <span className="text-sm">Chargement météo…</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium opacity-75">{weather.city}{weather.country ? `, ${weather.country}` : ''}</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-4xl font-bold tabular-nums tracking-tight">
              {weather.current.temperature}°{weather.unit}
            </span>
          </div>
          <p className="text-sm font-medium mt-0.5" style={{ color: block.accentColor }}>
            {weather.current.description}
          </p>
        </div>
        <WeatherIcon icon={weather.current.icon} className="w-11 h-11 shrink-0" />
      </div>

      <div className="flex items-center gap-4 text-xs opacity-80 tabular-nums">
        <span className="inline-flex items-center gap-1">
          <Droplets className="w-3.5 h-3.5" />
          {weather.current.humidity}%
        </span>
        <span className="inline-flex items-center gap-1">
          <Wind className="w-3.5 h-3.5" />
          {weather.current.windSpeed} km/h
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-current/15">
        {weather.forecast.slice(1, 4).map((day) => {
          const d = new Date(`${day.date}T12:00:00`);
          const label = d.toLocaleDateString('fr-FR', { weekday: 'short' });
          return (
            <div key={day.date} className="flex flex-col items-center text-center">
              <span className="text-[11px] uppercase opacity-70">{label}</span>
              <WeatherIcon icon={day.icon} className="w-4 h-4 my-1" />
              <span className="text-xs font-semibold tabular-nums">
                {day.max}° / {day.min}°
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SafetyWidget({
  notices,
  block,
}: {
  notices: SafetyNotice[];
  block: LayoutBlock;
}) {
  const [idx, setIdx] = useState(0);
  const enabled = notices.filter((n) => n.enabled);

  useEffect(() => {
    if (enabled.length <= 1) return;
    const t = window.setInterval(() => setIdx((p) => (p + 1) % enabled.length), 11000);
    return () => window.clearInterval(t);
  }, [enabled.length]);

  const current = enabled[idx % Math.max(1, enabled.length)];
  if (!current) {
    return (
      <div className="w-full h-full flex items-center justify-center opacity-70 text-sm">
        Aucune consigne active
      </div>
    );
  }

  const severityMeta = {
    info: { label: 'Prévention', Icon: ShieldCheck, color: '#38bdf8' },
    attention: { label: 'Vigilance', Icon: AlertTriangle, color: '#f59e0b' },
    critique: { label: 'Sécurité Critique', Icon: AlertOctagon, color: '#ef4444' },
  }[current.severity];

  const IconComp = severityMeta.Icon;

  return (
    <div className="w-full h-full flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: severityMeta.color }}>
          <IconComp className="w-4 h-4 shrink-0" />
          <span>{severityMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span className="opacity-80 capitalize">{current.category}</span>
        </div>
        {enabled.length > 1 && (
          <span className="text-xs opacity-60 tabular-nums">
            {(idx % enabled.length) + 1}/{enabled.length}
          </span>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="my-auto py-1"
        >
          <h4 className="font-semibold leading-snug" style={{ fontSize: `${Math.max(14, block.fontSize * 0.95)}px` }}>
            {current.title}
          </h4>
          <p className="text-xs sm:text-sm opacity-85 mt-1.5 leading-relaxed line-clamp-4">
            {current.message}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function AnnouncementWidget({
  announcements,
  filterType,
  block,
}: {
  announcements: Announcement[];
  filterType?: 'events';
  block: LayoutBlock;
}) {
  const [idx, setIdx] = useState(0);
  const filtered = announcements.filter((a) => {
    if (!a.enabled) return false;
    if (filterType === 'events') return a.type === 'evenement' || a.type === 'date';
    return true;
  });

  useEffect(() => {
    if (filtered.length <= 1) return;
    const t = window.setInterval(() => setIdx((p) => (p + 1) % filtered.length), 10000);
    return () => window.clearInterval(t);
  }, [filtered.length]);

  const current = filtered[idx % Math.max(1, filtered.length)];
  if (!current) {
    return (
      <div className="w-full h-full flex items-center justify-center opacity-70 text-sm">
        Aucune information active
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: block.accentColor }}>
        <span className="inline-flex items-center gap-1.5">
          {filterType === 'events' ? <Calendar className="w-4 h-4" /> : <Info className="w-4 h-4" />}
          <span className="capitalize">{current.type}</span>
        </span>
        {current.eventDate && <span className="opacity-85 tabular-nums">{current.eventDate}</span>}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="my-auto py-1"
        >
          <h4 className="font-semibold leading-snug" style={{ fontSize: `${Math.max(14, block.fontSize * 0.95)}px` }}>
            {current.title}
          </h4>
          <p className="text-xs sm:text-sm opacity-85 mt-1.5 leading-relaxed line-clamp-4">
            {current.body}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function RssWidget({ articles, block }: { articles: RssArticle[]; block: LayoutBlock }) {
  const [cardIdx, setCardIdx] = useState(0);
  const isTickerMode = block.h <= 18;

  useEffect(() => {
    if (isTickerMode || articles.length <= 1) return;
    const t = window.setInterval(() => setCardIdx((p) => (p + 1) % articles.length), 18000);
    return () => window.clearInterval(t);
  }, [isTickerMode, articles.length]);

  if (articles.length === 0) {
    return (
      <div className="w-full h-full flex items-center gap-3 px-2 opacity-75">
        <Newspaper className="w-4 h-4 shrink-0" style={{ color: block.accentColor }} />
        <span className="text-sm">Synchronisation des actualités RSS en cours…</span>
      </div>
    );
  }

  if (isTickerMode) {
    const repeated = [...articles, ...articles];
    const tickerDurationSec = Math.max(120, articles.length * 14);
    return (
      <div className="w-full h-full flex items-center gap-4 overflow-hidden">
        <div
          className="shrink-0 px-3 py-1 rounded-md text-xs font-semibold text-white inline-flex items-center gap-1.5"
          style={{ backgroundColor: block.accentColor }}
        >
          <Newspaper className="w-3.5 h-3.5" />
          <span>Actualités</span>
        </div>
        <div className="flex-1 overflow-hidden">
          <div
            className="animate-ticker items-center gap-12"
            style={{ animationDuration: `${tickerDurationSec}s` }}
          >
            {repeated.map((art, i) => (
              <div key={`${art.title}-${i}`} className="inline-flex items-center gap-3 whitespace-nowrap">
                <span className="text-xs font-semibold opacity-75">{art.source}</span>
                <span className="text-sm font-medium">{art.title}</span>
                <span aria-hidden="true" className="opacity-40">·</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const art = articles[cardIdx % articles.length];
  return (
    <div className="w-full h-full flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between text-xs font-semibold" style={{ color: block.accentColor }}>
        <span className="inline-flex items-center gap-1.5">
          <Newspaper className="w-4 h-4" />
          <span>{art.source}</span>
        </span>
        <span className="opacity-65 tabular-nums">
          {(cardIdx % articles.length) + 1}/{articles.length}
        </span>
      </div>
      <div className="my-auto py-1">
        <h4 className="font-semibold leading-snug text-base">{art.title}</h4>
        {art.summary && <p className="text-xs opacity-80 mt-1.5 line-clamp-3">{art.summary}</p>}
      </div>
    </div>
  );
}

export function SignageStage({ snapshot, isPreview = false, onActiveSlideChange }: SignageStageProps) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [rssArticles, setRssArticles] = useState<RssArticle[]>([]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Fetch Weather every 15 minutes
  useEffect(() => {
    let active = true;
    async function loadWeather() {
      try {
        const resp = await fetch(
          `/api/weather?city=${encodeURIComponent(snapshot.weatherCity || 'Paris')}&unit=${snapshot.weatherUnit || 'C'}`
        );
        if (resp.ok && active) {
          const data = (await resp.json()) as WeatherData;
          setWeather(data);
        }
      } catch {
        // Keep last cached weather on transient failure
      }
    }
    loadWeather();
    const t = window.setInterval(loadWeather, 15 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(t);
    };
  }, [snapshot.weatherCity, snapshot.weatherUnit]);

  // Fetch RSS feeds every 5 minutes
  const rssKey = useMemo(() => (snapshot.rssFeeds || []).join('|'), [snapshot.rssFeeds]);
  useEffect(() => {
    let active = true;
    async function loadRss() {
      const feeds = snapshot.rssFeeds || [];
      if (feeds.length === 0) {
        if (active) setRssArticles([]);
        return;
      }
      const all: RssArticle[] = [];
      await Promise.all(
        feeds.slice(0, 5).map(async (url) => {
          try {
            const resp = await fetch(`/api/rss?url=${encodeURIComponent(url)}`);
            if (resp.ok) {
              const json = (await resp.json()) as { items?: RssArticle[] };
              if (Array.isArray(json.items)) all.push(...json.items);
            }
          } catch {
            // Skip unreachable feed
          }
        })
      );
      if (active && all.length > 0) {
        setRssArticles(all);
      }
    }
    loadRss();
    const t = window.setInterval(loadRss, 5 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(t);
    };
  }, [rssKey, snapshot.rssFeeds]);

  const { layout, playlist } = useMemo(
    () => resolveScheduledBroadcast(snapshot, now),
    [snapshot, now]
  );

  const orderedMedia = useMemo(() => {
    const enabledMap = new Map<string, MediaItem>();
    for (const item of snapshot.mediaItems || []) {
      if (item.enabled) enabledMap.set(item.id, item);
    }
    if (playlist && playlist.items.length > 0) {
      const list = [...playlist.items]
        .filter((pi) => pi.enabled)
        .sort((a, b) => a.order - b.order)
        .map((pi) => {
          const media = enabledMap.get(pi.mediaId);
          if (!media) return null;
          return { ...media, durationSec: pi.durationSec || media.durationSec };
        })
        .filter((m): m is MediaItem => Boolean(m));
      if (list.length > 0) return list;
    }
    return Array.from(enabledMap.values());
  }, [snapshot.mediaItems, playlist]);

  const accidentFreeDays = useMemo(() => {
    const start = new Date(`${snapshot.accidentFreeStartDate || '2026-06-15'}T00:00:00`);
    const diff = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, [snapshot.accidentFreeStartDate, now]);

  // Standby screen when Paused
  if (snapshot.isPaused && !snapshot.urgentActive) {
    return (
      <div className="relative w-full h-full bg-slate-950 text-white flex flex-col items-center justify-center p-10 select-none">
        <PauseCircle className="w-16 h-16 text-slate-400 mb-6" />
        <h2 className="text-3xl font-semibold tracking-tight">{snapshot.screenName}</h2>
        <p className="text-slate-400 mt-2 text-lg">Diffusion momentanément suspendue par l’administrateur</p>
        <p className="mt-8 text-5xl font-mono tabular-nums text-slate-200">
          {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </p>
      </div>
    );
  }

  // Urgent Fullscreen Override
  if (snapshot.urgentActive && snapshot.urgentMode === 'fullscreen') {
    return (
      <div className="relative w-full h-full bg-red-950 text-white flex flex-col items-center justify-center p-12 text-center select-none overflow-hidden">
        <div className="max-w-4xl w-full rounded-3xl border border-red-400/30 bg-red-900/50 p-12 shadow-2xl">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-red-600 text-white mb-6">
            <AlertOctagon className="w-11 h-11" />
          </div>
          <p className="text-sm font-semibold uppercase tracking-widest text-red-200 mb-3">
            Message Prioritaire · Diffusion Urgente
          </p>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-tight text-balance">
            {snapshot.urgentTitle || 'Information Urgente'}
          </h1>
          <p className="text-xl md:text-3xl text-red-50 mt-6 leading-relaxed">
            {snapshot.urgentMessage}
          </p>
          <p className="mt-10 text-base font-mono tabular-nums text-red-200">
            {now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
            {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>
      </div>
    );
  }

  const bgStyle: React.CSSProperties = {
    backgroundColor: layout?.backgroundColor || '#0f172a',
    backgroundImage: layout?.backgroundImage ? `url(${layout.backgroundImage})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    fontFamily: layout?.fontFamily || 'Plus Jakarta Sans',
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none" style={bgStyle}>
      {(layout?.blocks || []).map((block) => {
        const blockStyle: React.CSSProperties = {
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
          padding: `${block.padding}px`,
        };

        return (
          <div
            key={block.id}
            className="absolute overflow-hidden shadow-sm border border-white/10"
            style={blockStyle}
          >
            {block.type === 'slideshow' && (
              <SlideshowBlock
                items={orderedMedia}
                isPreview={isPreview}
                accentColor={block.accentColor}
                onSlideChange={onActiveSlideChange}
              />
            )}
            {block.type === 'mosaic' && (
              <MosaicBlock items={orderedMedia} count={block.mosaicCount || 4} />
            )}
            {block.type === 'video' && (
              <DedicatedVideoBlock items={orderedMedia} mediaId={block.mediaId} isPreview={isPreview} />
            )}
            {block.type === 'weather' && <WeatherWidget weather={weather} block={block} />}
            {block.type === 'rss' && <RssWidget articles={rssArticles} block={block} />}
            {block.type === 'safety' && (
              <SafetyWidget notices={snapshot.safetyNotices || []} block={block} />
            )}
            {block.type === 'announcement' && (
              <AnnouncementWidget announcements={snapshot.announcements || []} block={block} />
            )}
            {block.type === 'events' && (
              <AnnouncementWidget
                announcements={snapshot.announcements || []}
                filterType="events"
                block={block}
              />
            )}
            {block.type === 'clock' && (
              <div className="w-full h-full flex flex-col justify-center">
                <div
                  className="font-mono font-bold tabular-nums leading-none tracking-tight"
                  style={{ fontSize: `${Math.max(22, block.fontSize)}px` }}
                >
                  {now.toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
                <p className="text-xs sm:text-sm opacity-75 mt-1.5 capitalize">
                  {now.toLocaleDateString('fr-FR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
            )}
            {block.type === 'accident_counter' && (
              <div className="w-full h-full flex flex-col justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: block.accentColor }}>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Objectif Zéro Accident</span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span
                    className="font-bold tabular-nums leading-none"
                    style={{ fontSize: `${Math.max(30, block.fontSize)}px` }}
                  >
                    {accidentFreeDays}
                  </span>
                  <span className="text-sm font-medium opacity-90">jours sans accident</span>
                </div>
                <p className="text-xs opacity-70">La sécurité est l’affaire de chacun</p>
              </div>
            )}
            {block.type === 'text' && (
              <div className="w-full h-full flex items-center">
                <p
                  className="font-semibold leading-snug text-balance"
                  style={{ fontSize: `${Math.max(16, block.fontSize)}px` }}
                >
                  {block.customText || block.title}
                </p>
              </div>
            )}
          </div>
        );
      })}

      {/* Urgent Banner Mode Overlay */}
      {snapshot.urgentActive && snapshot.urgentMode === 'banner' && (
        <div className="absolute inset-x-4 top-4 z-50 rounded-xl bg-red-600 text-white px-6 py-4 shadow-xl border border-red-400/50 flex items-center gap-4">
          <AlertOctagon className="w-7 h-7 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold uppercase tracking-wide">{snapshot.urgentTitle || 'Alerte Urgente'}</p>
            <p className="text-base font-medium truncate">{snapshot.urgentMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
}

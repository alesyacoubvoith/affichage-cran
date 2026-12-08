import React, { useEffect, useState } from 'react';
import {
  CloudSun,
  Megaphone,
  Newspaper,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { makeSafeId } from '../../lib/firestoreService';
import {
  Announcement,
  AnnouncementType,
  RssArticle,
  SafetyCategory,
  SafetyNotice,
  SafetySeverity,
  ScreenConfig,
  WeatherData,
} from '../../types/signage';

interface WidgetsAndSafetyManagerProps {
  ownerId: string;
  screen: ScreenConfig;
  safetyNotices: SafetyNotice[];
  announcements: Announcement[];
  onSaveScreen: (cfg: ScreenConfig) => Promise<void>;
  onSaveSafety: (notice: SafetyNotice, isNew: boolean) => Promise<void>;
  onDeleteSafety: (id: string) => Promise<void>;
  onSaveAnnouncement: (ann: Announcement, isNew: boolean) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
}

export function WidgetsAndSafetyManager({
  ownerId,
  screen,
  safetyNotices,
  announcements,
  onSaveScreen,
  onSaveSafety,
  onDeleteSafety,
  onSaveAnnouncement,
  onDeleteAnnouncement,
}: WidgetsAndSafetyManagerProps) {
  const [city, setCity] = useState(screen.weatherCity);
  const [unit, setUnit] = useState<'C' | 'F'>(screen.weatherUnit);
  const [accidentDate, setAccidentDate] = useState(screen.accidentFreeStartDate);
  const [weatherPreview, setWeatherPreview] = useState<WeatherData | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [rssPreview, setRssPreview] = useState<RssArticle[]>([]);
  const [rssError, setRssError] = useState<string | null>(null);

  const [safetyTitle, setSafetyTitle] = useState('');
  const [safetyMessage, setSafetyMessage] = useState('');
  const [safetyCategory, setSafetyCategory] = useState<SafetyCategory>('securite');
  const [safetySeverity, setSafetySeverity] = useState<SafetySeverity>('attention');

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annType, setAnnType] = useState<AnnouncementType>('annonce');
  const [annDate, setAnnDate] = useState('');

  const testWeather = async (targetCity: string, targetUnit: 'C' | 'F') => {
    setWeatherError(null);
    try {
      const resp = await fetch(`/api/weather?city=${encodeURIComponent(targetCity)}&unit=${targetUnit}`);
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Ville introuvable');
      setWeatherPreview(json);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Erreur météo');
    }
  };

  useEffect(() => {
    testWeather(screen.weatherCity, screen.weatherUnit);
  }, [screen.weatherCity, screen.weatherUnit]);

  const handleSaveWeatherAndCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveScreen({
      ...screen,
      weatherCity: city.trim() || 'Paris',
      weatherUnit: unit,
      accidentFreeStartDate: accidentDate,
    });
    await testWeather(city.trim() || 'Paris', unit);
  };

  const handleAddRssFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = newFeedUrl.trim();
    if (!url) return;
    setRssError(null);
    try {
      const resp = await fetch(`/api/rss?url=${encodeURIComponent(url)}`);
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Flux RSS invalide');
      setRssPreview(json.items || []);
      if (!screen.rssFeeds.includes(url)) {
        await onSaveScreen({
          ...screen,
          rssFeeds: [...screen.rssFeeds, url],
        });
      }
      setNewFeedUrl('');
    } catch (err) {
      setRssError(err instanceof Error ? err.message : 'Impossible de charger ce flux RSS');
    }
  };

  const handleRemoveRss = async (url: string) => {
    await onSaveScreen({
      ...screen,
      rssFeeds: screen.rssFeeds.filter((f) => f !== url),
    });
  };

  const handleCreateSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyTitle.trim() || !safetyMessage.trim()) return;
    await onSaveSafety(
      {
        id: makeSafeId('safety'),
        ownerId,
        title: safetyTitle.trim(),
        message: safetyMessage.trim(),
        category: safetyCategory,
        severity: safetySeverity,
        enabled: true,
      },
      true
    );
    setSafetyTitle('');
    setSafetyMessage('');
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await onSaveAnnouncement(
      {
        id: makeSafeId('ann'),
        ownerId,
        title: annTitle.trim(),
        body: annBody.trim(),
        type: annType,
        eventDate: annDate.trim(),
        enabled: true,
      },
      true
    );
    setAnnTitle('');
    setAnnBody('');
    setAnnDate('');
  };

  return (
    <div className="space-y-8">
      {/* Row 1: Weather & RSS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weather & Safety Counter Config */}
        <form onSubmit={handleSaveWeatherAndCounter} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
              <CloudSun className="w-4 h-4 text-blue-600" />
              <span>Météo en direct & Compteur Sécurité</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Ville de référence</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex: Paris, Lyon, Bruxelles"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Unité</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'C' | 'F')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Date de départ du compteur « Jours sans accident »
            </label>
            <input
              type="date"
              value={accidentDate}
              onChange={(e) => setAccidentDate(e.target.value)}
              className="w-full sm:w-56 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          {weatherError && <p className="text-xs text-red-600">{weatherError}</p>}

          {weatherPreview && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Aperçu Open-Meteo · {weatherPreview.city}, {weatherPreview.country}
                </p>
                <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                  {weatherPreview.current.temperature}°{weatherPreview.unit} — {weatherPreview.current.description}
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                Humidité {weatherPreview.current.humidity}% · Vent {weatherPreview.current.windSpeed} km/h
              </span>
            </div>
          )}

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Enregistrer ces paramètres
          </button>
        </form>

        {/* RSS News Feeds */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-blue-600" />
            <span>Flux d’actualités RSS</span>
          </h2>
          <p className="text-xs text-slate-500">
            Ajoutez des URL de flux RSS ou Atom. Le bandeau d’actualités sur l’écran extrait automatiquement les titres et résumés.
          </p>

          <form onSubmit={handleAddRssFeed} className="flex items-center gap-2">
            <input
              type="url"
              value={newFeedUrl}
              onChange={(e) => setNewFeedUrl(e.target.value)}
              placeholder="https://www.france24.com/fr/rss"
              className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </form>

          {rssError && <p className="text-xs text-red-600">{rssError}</p>}

          <div className="divide-y divide-slate-100">
            {screen.rssFeeds.map((feed) => (
              <div key={feed} className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-700 truncate">{feed}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveRss(feed)}
                  className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {rssPreview.length > 0 && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Derniers titres extraits :</p>
              {rssPreview.slice(0, 3).map((art, i) => (
                <p key={i} className="text-xs text-slate-600 truncate">
                  {art.source} · {art.title}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Safety/Prevention & Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Safety & Prevention */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>Prévention, Sécurité & Risques professionnels</span>
          </h2>

          <form onSubmit={handleCreateSafety} className="space-y-3 pb-4 border-b border-slate-100">
            <input
              type="text"
              required
              value={safetyTitle}
              onChange={(e) => setSafetyTitle(e.target.value)}
              placeholder="Titre de la consigne (ex: Port du casque obligatoire)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              required
              value={safetyMessage}
              onChange={(e) => setSafetyMessage(e.target.value)}
              placeholder="Message de prévention ou procédure de sécurité…"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={safetyCategory}
                onChange={(e) => setSafetyCategory(e.target.value as SafetyCategory)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="securite">Consigne de sécurité</option>
                <option value="prevention">Prévention</option>
                <option value="risque">Risques professionnels</option>
                <option value="sensibilisation">Sensibilisation</option>
                <option value="interne">Information interne</option>
              </select>
              <select
                value={safetySeverity}
                onChange={(e) => setSafetySeverity(e.target.value as SafetySeverity)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="info">Niveau : Information</option>
                <option value="attention">Niveau : Vigilance</option>
                <option value="critique">Niveau : Critique</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Ajouter le message sécurité
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {safetyNotices.map((n) => (
              <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="capitalize font-medium text-slate-700">{n.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{n.severity}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={n.enabled}
                    onChange={(e) => onSaveSafety({ ...n, enabled: e.target.checked }, false)}
                    title="Activer / Désactiver"
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteSafety(n.id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Custom Announcements & Events */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-blue-600" />
            <span>Informations personnalisées & Événements</span>
          </h2>

          <form onSubmit={handleCreateAnnouncement} className="space-y-3 pb-4 border-b border-slate-100">
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Titre (ex: Bienvenue à nos clients, Assemblée générale…)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <textarea
              rows={2}
              required
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Détails du message ou de l’événement…"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg resize-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={annType}
                onChange={(e) => setAnnType(e.target.value as AnnouncementType)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="bienvenue">Message de bienvenue</option>
                <option value="annonce">Annonce interne</option>
                <option value="evenement">Événement à venir</option>
                <option value="pratique">Information pratique</option>
                <option value="date">Date importante</option>
              </select>
              <input
                type="text"
                value={annDate}
                onChange={(e) => setAnnDate(e.target.value)}
                placeholder="Date/heure (ex: Vendredi 10h)"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Ajouter l’information
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {announcements.map((a) => (
              <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="capitalize font-medium text-slate-700">{a.type}</span>
                    {a.eventDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{a.eventDate}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{a.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={a.enabled}
                    onChange={(e) => onSaveAnnouncement({ ...a, enabled: e.target.checked }, false)}
                    title="Activer / Désactiver"
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteAnnouncement(a.id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

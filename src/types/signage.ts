export type MediaType = 'image' | 'video';
export type TransitionType = 'fade' | 'slide' | 'zoom';

export interface MediaItem {
  id: string;
  ownerId: string;
  title: string;
  type: MediaType;
  url: string;
  durationSec: number;
  transition: TransitionType;
  loop: boolean;
  volume: number;
  enabled: boolean;
  category: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlaylistItem {
  mediaId: string;
  durationSec: number;
  enabled: boolean;
  order: number;
}

export interface Playlist {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  items: PlaylistItem[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type BlockType =
  | 'slideshow'
  | 'mosaic'
  | 'video'
  | 'weather'
  | 'rss'
  | 'safety'
  | 'announcement'
  | 'clock'
  | 'events'
  | 'accident_counter'
  | 'text';

export interface LayoutBlock {
  id: string;
  type: BlockType;
  title: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  w: number; // percentage 5-100
  h: number; // percentage 5-100
  zIndex: number;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: string;
  fontSize: number; // px relative to 1080p canvas
  borderRadius: number;
  opacity: number; // 0-100
  padding: number;
  customText?: string;
  mediaId?: string; // optional fixed video/image
  mosaicCount?: number; // 2, 3, or 4
  playlistId?: string; // optional override playlist for this zone
}

export interface LayoutDesign {
  id: string;
  ownerId: string;
  name: string;
  isTemplate: boolean;
  backgroundColor: string;
  backgroundImage: string;
  fontFamily: string;
  blocks: LayoutBlock[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BroadcastSchedule {
  id: string;
  ownerId: string;
  name: string;
  layoutId: string;
  playlistId: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[]; // 0=Dimanche .. 6=Samedi
  priority: number;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type SafetyCategory = 'prevention' | 'securite' | 'risque' | 'sensibilisation' | 'interne';
export type SafetySeverity = 'info' | 'attention' | 'critique';

export interface SafetyNotice {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  category: SafetyCategory;
  severity: SafetySeverity;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type AnnouncementType = 'bienvenue' | 'annonce' | 'evenement' | 'pratique' | 'date';

export interface Announcement {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  type: AnnouncementType;
  eventDate: string;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScreenConfig {
  id: string;
  ownerId: string;
  name: string;
  location: string;
  activeLayoutId: string;
  activePlaylistId: string;
  weatherCity: string;
  weatherUnit: 'C' | 'F';
  rssFeeds: string[];
  accidentFreeStartDate: string;
  isPaused: boolean;
  urgentActive: boolean;
  urgentTitle: string;
  urgentMessage: string;
  urgentMode: 'fullscreen' | 'banner';
  lastPublishedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  actorEmail: string;
  action: string;
  details: string;
  createdAt?: string;
}

export interface PublishedDisplaySnapshot {
  screenId: string;
  screenName: string;
  isPaused: boolean;
  urgentActive: boolean;
  urgentTitle: string;
  urgentMessage: string;
  urgentMode: 'fullscreen' | 'banner';
  weatherCity: string;
  weatherUnit: 'C' | 'F';
  rssFeeds: string[];
  accidentFreeStartDate: string;
  activeLayout: LayoutDesign;
  layouts: LayoutDesign[];
  playlists: Playlist[];
  schedules: BroadcastSchedule[];
  mediaItems: MediaItem[];
  safetyNotices: SafetyNotice[];
  announcements: Announcement[];
  version: number;
  updatedAt?: string;
}

export interface WeatherData {
  city: string;
  country: string;
  unit: 'C' | 'F';
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    windSpeed: number;
    description: string;
    icon: string;
  };
  forecast: Array<{
    date: string;
    max: number;
    min: number;
    description: string;
    icon: string;
  }>;
  fetchedAt: string;
}

export interface RssArticle {
  title: string;
  summary: string;
  source: string;
  pubDate: string;
  link: string;
}

export interface ConnectedDisplayTelemetry {
  connectionId: string;
  screenId: string;
  connectedAt: string;
  lastHeartbeat: string;
  resolution: string;
  activeMediaTitle: string;
  offlineCached: boolean;
  online: boolean;
}

import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import net from 'net';
import dns from 'dns/promises';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { XMLParser } from 'fast-xml-parser';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const SNAPSHOT_FILE = path.resolve(DATA_DIR, 'published-displays.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

// Initialize Firebase Admin strictly for verifying client Firebase ID tokens (requires no IAM)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const BOOTSTRAPPED_ADMIN_EMAIL = 'yacoubales2@outlook.fr';
const authorizedEmails = new Set<string>([BOOTSTRAPPED_ADMIN_EMAIL]);

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

async function verifyAdminToken(token: string): Promise<DecodedIdToken | null> {
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || !decoded.email_verified) return null;
    if (!authorizedEmails.has(decoded.email.toLowerCase())) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = await verifyAdminToken(token);
  if (!decoded) {
    res.status(403).json({ error: 'Accès administrateur refusé.' });
    return;
  }
  req.user = decoded;
  next();
}

// Persistent disk-backed broadcast snapshots for instant Kiosk recovery after server restart
type PublishedSnapshots = Record<string, Record<string, unknown>>;

function loadSnapshots(): PublishedSnapshots {
  try {
    if (fs.existsSync(SNAPSHOT_FILE)) {
      const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (err) {
    console.error('Failed to read display snapshots:', err);
  }
  return {};
}

function saveSnapshots(snapshots: PublishedSnapshots) {
  try {
    fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshots, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist display snapshots:', err);
  }
}

const publishedSnapshots: PublishedSnapshots = loadSnapshots();

// Real-time WebSocket presence & broadcast registry
interface DisplaySession {
  connectionId: string;
  screenId: string;
  ws: WebSocket;
  connectedAt: string;
  lastHeartbeat: string;
  resolution: string;
  activeMediaTitle: string;
  offlineCached: boolean;
  userAgent: string;
}

interface AdminSession {
  connectionId: string;
  email: string;
  ws: WebSocket;
}

const displaySessions = new Map<string, DisplaySession>();
const adminSessions = new Map<string, AdminSession>();

function getPublicDisplayStatusList() {
  return Array.from(displaySessions.values()).map((s) => ({
    connectionId: s.connectionId,
    screenId: s.screenId,
    connectedAt: s.connectedAt,
    lastHeartbeat: s.lastHeartbeat,
    resolution: s.resolution,
    activeMediaTitle: s.activeMediaTitle,
    offlineCached: s.offlineCached,
    online: s.ws.readyState === WebSocket.OPEN,
  }));
}

function broadcastToAdmins(event: string, payload: unknown) {
  const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const admin of adminSessions.values()) {
    if (admin.ws.readyState === WebSocket.OPEN) {
      admin.ws.send(message);
    }
  }
}

function broadcastToDisplays(screenId: string, event: string, payload: unknown) {
  const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const display of displaySessions.values()) {
    if (display.screenId === screenId && display.ws.readyState === WebSocket.OPEN) {
      display.ws.send(message);
    }
  }
}

// Safe file upload configuration (images & MP4/WebM videos)
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXT[file.mimetype] || '';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `media-${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Format non supporté. Formats acceptés : JPG, PNG, WebP, GIF, MP4, WebM.'));
    }
  },
});

// SSRF Protection for RSS feeds
function isPrivateOrLoopbackIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:192.168.') ||
      normalized.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Hôte interne non autorisé.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrLoopbackIp(hostname)) {
      throw new Error('Adresse IP privée non autorisée.');
    }
    return parsed;
  }
  const addresses = await dns.lookup(hostname, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateOrLoopbackIp(a.address))) {
    throw new Error('Résolution DNS vers un réseau privé refusée.');
  }
  return parsed;
}

function stripHtml(text: unknown): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Weather & RSS in-memory caches
const weatherCache = new Map<string, { expiresAt: number; data: unknown }>();
const rssCache = new Map<string, { expiresAt: number; data: unknown }>();

function getWmoDescription(code: number): { label: string; icon: string } {
  if (code === 0) return { label: 'Ciel dégagé', icon: 'sun' };
  if (code === 1 || code === 2) return { label: 'Partiellement nuageux', icon: 'cloud-sun' };
  if (code === 3) return { label: 'Couvert', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Brouillard', icon: 'cloud-fog' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Bruine', icon: 'cloud-drizzle' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Pluie', icon: 'cloud-rain' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Neige', icon: 'snowflake' };
  if ([95, 96, 99].includes(code)) return { label: 'Orage', icon: 'cloud-lightning' };
  return { label: 'Variable', icon: 'cloud-sun' };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Serve uploaded media files safely
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      next();
    },
    express.static(UPLOADS_DIR)
  );

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, displaysConnected: displaySessions.size });
  });

  // Upload media (image or MP4/WebM video)
  app.post('/api/media/upload', requireAdmin, (req: AuthRequest, res: Response) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Échec de l’importation du fichier.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Aucun fichier fourni.' });
        return;
      }
      const isVideo = req.file.mimetype.startsWith('video/');
      res.json({
        url: `/uploads/${req.file.filename}`,
        filename: req.file.filename,
        originalName: req.file.originalname,
        type: isVideo ? 'video' : 'image',
        size: req.file.size,
      });
    });
  });

  // Delete uploaded media file safely
  app.delete('/api/media/file/:filename', requireAdmin, (req: AuthRequest, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_.\-]+$/.test(filename)) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Chemin interdit.' });
      return;
    }
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    res.json({ deleted: true });
  });

  // Get live connected display telemetry
  app.get('/api/displays/status', requireAdmin, (_req: AuthRequest, res: Response) => {
    res.json({ displays: getPublicDisplayStatusList() });
  });

  // Get last published snapshot for an entrance display (public non-PII by exact screenId)
  app.get('/api/displays/:screenId/snapshot', (req: Request, res: Response) => {
    const screenId = String(req.params.screenId || '');
    if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(screenId)) {
      res.status(400).json({ error: 'Identifiant écran invalide.' });
      return;
    }
    const snapshot = publishedSnapshots[screenId];
    if (!snapshot) {
      res.status(404).json({ error: 'Aucune diffusion publiée pour cet écran.' });
      return;
    }
    res.json({ snapshot });
  });

  // Publish live state from Admin to Display Screens over WebSocket + disk snapshot
  app.post('/api/displays/:screenId/publish', requireAdmin, (req: AuthRequest, res: Response) => {
    const screenId = String(req.params.screenId || '');
    if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(screenId)) {
      res.status(400).json({ error: 'Identifiant écran invalide.' });
      return;
    }
    const snapshot = req.body?.snapshot;
    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ error: 'Données de diffusion manquantes.' });
      return;
    }
    publishedSnapshots[screenId] = snapshot;
    saveSnapshots(publishedSnapshots);
    broadcastToDisplays(screenId, 'display:sync', snapshot);
    res.json({ ok: true, deliveredTo: getPublicDisplayStatusList().filter((d) => d.screenId === screenId).length });
  });

  // Real Weather API Proxy (Open-Meteo, no API key required)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const city = String(req.query.city || 'Paris').trim().slice(0, 100);
    const unit = req.query.unit === 'F' ? 'F' : 'C';
    const cacheKey = `${city.toLowerCase()}:${unit}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`;
      const geoResp = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
      if (!geoResp.ok) throw new Error('Geocoding unavailable');
      const geoJson = (await geoResp.json()) as {
        results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
      };
      const place = geoJson.results?.[0];
      if (!place) {
        res.status(404).json({ error: `Ville introuvable : ${city}` });
        return;
      }

      const tempUnitParam = unit === 'F' ? 'fahrenheit' : 'celsius';
      const forecastUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
        `&temperature_unit=${tempUnitParam}&wind_speed_unit=kmh&timezone=auto&forecast_days=4`;

      const weatherResp = await fetch(forecastUrl, { signal: AbortSignal.timeout(6000) });
      if (!weatherResp.ok) throw new Error('Weather API unavailable');
      const weatherJson = (await weatherResp.json()) as {
        current: {
          temperature_2m: number;
          relative_humidity_2m: number;
          apparent_temperature: number;
          weather_code: number;
          wind_speed_10m: number;
        };
        daily: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
        };
      };

      const currentMeta = getWmoDescription(weatherJson.current.weather_code);
      const data = {
        city: place.name,
        country: place.country || '',
        unit,
        current: {
          temperature: Math.round(weatherJson.current.temperature_2m),
          apparentTemperature: Math.round(weatherJson.current.apparent_temperature),
          humidity: Math.round(weatherJson.current.relative_humidity_2m),
          windSpeed: Math.round(weatherJson.current.wind_speed_10m),
          description: currentMeta.label,
          icon: currentMeta.icon,
        },
        forecast: weatherJson.daily.time.slice(0, 4).map((dateStr, idx) => {
          const meta = getWmoDescription(weatherJson.daily.weather_code[idx] ?? 0);
          return {
            date: dateStr,
            max: Math.round(weatherJson.daily.temperature_2m_max[idx] ?? 0),
            min: Math.round(weatherJson.daily.temperature_2m_min[idx] ?? 0),
            description: meta.label,
            icon: meta.icon,
          };
        }),
        fetchedAt: new Date().toISOString(),
      };

      weatherCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, data });
      res.json(data);
    } catch (err) {
      console.error('Weather proxy error:', err);
      res.status(502).json({ error: 'Impossible de récupérer la météo en direct.' });
    }
  });

  // Real RSS / Atom XML Proxy with SSRF protection
  const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  app.get('/api/rss', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'URL de flux RSS requise.' });
      return;
    }

    const cached = rssCache.get(rawUrl);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const safeUrl = await validateExternalUrl(rawUrl);
      const feedResp = await fetch(safeUrl.toString(), {
        headers: { 'User-Agent': 'Lumisign-DigitalSignage/1.0 (+https://lumisign.app)' },
        signal: AbortSignal.timeout(7000),
      });
      if (!feedResp.ok) {
        res.status(502).json({ error: `Erreur flux RSS (${feedResp.status}).` });
        return;
      }

      const xmlText = await feedResp.text();
      const parsed = xmlParser.parse(xmlText);

      let sourceTitle = safeUrl.hostname.replace(/^www\./, '');
      const items: Array<{
        title: string;
        summary: string;
        source: string;
        pubDate: string;
        link: string;
      }> = [];

      if (parsed?.rss?.channel) {
        const ch = parsed.rss.channel;
        if (ch.title) sourceTitle = stripHtml(ch.title) || sourceTitle;
        const rawItems = Array.isArray(ch.item) ? ch.item : ch.item ? [ch.item] : [];
        for (const item of rawItems.slice(0, 12)) {
          const title = stripHtml(item.title);
          if (!title) continue;
          items.push({
            title,
            summary: stripHtml(item.description || item['content:encoded'] || '').slice(0, 220),
            source: sourceTitle,
            pubDate: String(item.pubDate || item['dc:date'] || ''),
            link: typeof item.link === 'string' ? item.link : '',
          });
        }
      } else if (parsed?.feed) {
        const feed = parsed.feed;
        if (feed.title) sourceTitle = stripHtml(typeof feed.title === 'object' ? feed.title['#text'] : feed.title) || sourceTitle;
        const rawEntries = Array.isArray(feed.entry) ? feed.entry : feed.entry ? [feed.entry] : [];
        for (const entry of rawEntries.slice(0, 12)) {
          const rawTitle = typeof entry.title === 'object' ? entry.title['#text'] : entry.title;
          const title = stripHtml(rawTitle);
          if (!title) continue;
          const rawSummary = typeof entry.summary === 'object' ? entry.summary['#text'] : entry.summary || entry.content;
          const summaryText = stripHtml(typeof rawSummary === 'object' ? rawSummary['#text'] : rawSummary).slice(0, 220);
          items.push({
            title,
            summary: summaryText,
            source: sourceTitle,
            pubDate: String(entry.updated || entry.published || ''),
            link: typeof entry.link?.['@_href'] === 'string' ? entry.link['@_href'] : '',
          });
        }
      }

      const data = { source: sourceTitle, items, fetchedAt: new Date().toISOString() };
      rssCache.set(rawUrl, { expiresAt: Date.now() + 5 * 60 * 1000, data });
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flux RSS inaccessible.';
      res.status(400).json({ error: msg });
    }
  });

  // Downloadable Kiosk auto-launch scripts for Windows / Linux
  app.get('/api/kiosk-script/:os', (req: Request, res: Response) => {
    const osType = req.params.os;
    const screenId = String(req.query.screen || 'accueil-principal').replace(/[^a-zA-Z0-9_\-]/g, '');
    const origin = `${req.protocol}://${req.get('host')}`;
    const targetUrl = `${origin}/?mode=display&screen=${encodeURIComponent(screenId)}`;

    if (osType === 'windows') {
      const bat = `@echo off\r\nREM Lancement automatique de Lumisign en mode Kiosque plein ecran\r\ntimeout /t 5 /nobreak > nul\r\nstart "" "chrome.exe" --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required "${targetUrl}"\r\n`;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="lumisign-kiosque-${screenId}.bat"`);
      res.send(bat);
      return;
    }

    if (osType === 'linux') {
      const sh = `#!/bin/bash\n# Lancement automatique de Lumisign en mode Kiosque plein écran\nsleep 5\ngoogle-chrome --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required "${targetUrl}" &\n`;
      res.setHeader('Content-Type', 'application/x-sh');
      res.setHeader('Content-Disposition', `attachment; filename="lumisign-kiosque-${screenId}.sh"`);
      res.send(sh);
      return;
    }

    res.status(400).json({ error: 'Système non reconnu (windows ou linux).' });
  });

  // Mount Vite middleware in dev or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const role = url.searchParams.get('role') || 'display';
    const screenId = (url.searchParams.get('screenId') || 'accueil-principal').replace(/[^a-zA-Z0-9_\-]/g, '');
    const connectionId = crypto.randomUUID();

    if (role === 'admin') {
      const token = url.searchParams.get('token') || '';
      const decoded = await verifyAdminToken(token);
      if (!decoded || !decoded.email) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      adminSessions.set(connectionId, { connectionId, email: decoded.email, ws });
      ws.send(
        JSON.stringify({
          event: 'displays:status',
          payload: getPublicDisplayStatusList(),
          timestamp: new Date().toISOString(),
        })
      );

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.event === 'admin:publish' && msg.screenId && msg.payload) {
            const targetScreen = String(msg.screenId).replace(/[^a-zA-Z0-9_\-]/g, '');
            publishedSnapshots[targetScreen] = msg.payload;
            saveSnapshots(publishedSnapshots);
            broadcastToDisplays(targetScreen, 'display:sync', msg.payload);
          } else if (msg.event === 'admin:ping-displays') {
            ws.send(
              JSON.stringify({
                event: 'displays:status',
                payload: getPublicDisplayStatusList(),
                timestamp: new Date().toISOString(),
              })
            );
          }
        } catch {
          // Ignore malformed message
        }
      });

      ws.on('close', () => {
        adminSessions.delete(connectionId);
      });
      return;
    }

    // Remote Entrance Display connection
    const nowIso = new Date().toISOString();
    const session: DisplaySession = {
      connectionId,
      screenId,
      ws,
      connectedAt: nowIso,
      lastHeartbeat: nowIso,
      resolution: url.searchParams.get('resolution') || '1920x1080',
      activeMediaTitle: 'Initialisation',
      offlineCached: false,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 120),
    };
    displaySessions.set(connectionId, session);
    broadcastToAdmins('displays:status', getPublicDisplayStatusList());

    // Push latest persisted snapshot immediately on connect
    if (publishedSnapshots[screenId]) {
      ws.send(
        JSON.stringify({
          event: 'display:sync',
          payload: publishedSnapshots[screenId],
          timestamp: nowIso,
        })
      );
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.event === 'display:heartbeat') {
          const current = displaySessions.get(connectionId);
          if (current) {
            current.lastHeartbeat = new Date().toISOString();
            if (typeof msg.resolution === 'string') current.resolution = msg.resolution.slice(0, 32);
            if (typeof msg.activeMediaTitle === 'string') current.activeMediaTitle = msg.activeMediaTitle.slice(0, 120);
            if (typeof msg.offlineCached === 'boolean') current.offlineCached = msg.offlineCached;
            broadcastToAdmins('displays:status', getPublicDisplayStatusList());
          }
        }
      } catch {
        // Ignore malformed message
      }
    });

    ws.on('close', () => {
      displaySessions.delete(connectionId);
      broadcastToAdmins('displays:status', getPublicDisplayStatusList());
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumisign server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});

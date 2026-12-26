import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CHRONUS_DENIED_MESSAGE = "Dont' play fool Chronus. Denied acess.";
const TOR_EXIT_LIST_URL = 'https://check.torproject.org/torbulkexitlist';
const TOR_EXIT_REFRESH_INTERVAL_MS = 30 * 60 * 1000;
const MAX_TOR_EXIT_IPS = 50_000;

let torExitIpSet: Set<string> = new Set();
let torExitLastSyncAt = 0;

function normalizeClientIp(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed) return '';
  const withoutBrackets = trimmed.replace(/^\[|\]$/g, '');
  const withoutMappedPrefix = withoutBrackets.startsWith('::ffff:')
    ? withoutBrackets.slice(7)
    : withoutBrackets;
  // Strip optional port on IPv4:port
  const ipv4PortMatch = withoutMappedPrefix.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  return ipv4PortMatch ? ipv4PortMatch[1] : withoutMappedPrefix;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip) return true;
  if (ip === '::1' || ip === '127.0.0.1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return true;
  }
  const match172 = ip.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function extractCandidateClientIps(req: Request): string[] {
  const candidates: string[] = [];
  const headerKeys = ['cf-connecting-ip', 'true-client-ip', 'x-real-ip', 'x-forwarded-for'] as const;
  for (const key of headerKeys) {
    const val = req.headers[key];
    if (typeof val === 'string' && val.trim()) {
      for (const part of val.split(',')) {
        const ip = normalizeClientIp(part);
        if (ip && net.isIP(ip) !== 0 && !isPrivateOrLoopbackIp(ip)) {
          candidates.push(ip);
        }
      }
    }
  }
  if (req.ip) {
    const normalized = normalizeClientIp(req.ip);
    if (normalized && net.isIP(normalized) !== 0 && !isPrivateOrLoopbackIp(normalized)) {
      candidates.push(normalized);
    }
  }
  if (req.socket?.remoteAddress) {
    const normalized = normalizeClientIp(req.socket.remoteAddress);
    if (normalized && net.isIP(normalized) !== 0 && !isPrivateOrLoopbackIp(normalized)) {
      candidates.push(normalized);
    }
  }
  return Array.from(new Set(candidates));
}

async function refreshTorExitIpList(): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(TOR_EXIT_LIST_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'text/plain' },
    });
    if (!res.ok) return;
    const text = await res.text();
    const nextSet = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const ip = normalizeClientIp(trimmed);
      if (ip && net.isIP(ip) !== 0) {
        nextSet.add(ip);
        if (nextSet.size >= MAX_TOR_EXIT_IPS) break;
      }
    }
    if (nextSet.size > 0) {
      torExitIpSet = nextSet;
      torExitLastSyncAt = Date.now();
    }
  } catch {
    // Non-blocking fallback when offline or restricted egress
  } finally {
    clearTimeout(timeout);
  }
}

const BLOCKED_SEARCH_ENGINE_UA =
  /\b(googlebot|googlebot-image|googlebot-news|googlebot-video|google-inspectiontool|storebot-google|googleother|google-cloudvertexbot|google-extended|adsbot-google|mediapartners-google|feedfetcher-google|apis-google|google-safety|googleproducer|duplexweb-google|googleweblight|bingbot|msnbot|bingpreview|adidxbot|duckduckbot|duckduckgo-favicons-bot|duckassistbot|slurp|yahoo!\s*slurp|yandexbot|yandeximages|yandexmobilebot|yandexaccessibilitybot|yandex\w*bot|baiduspider|sogou|exabot|petalbot|qwantify|qwantbot|seznambot|mojeekbot|applebot|applebot-extended|kagibot|naverbot|yeti|daumoa|zumbot|coccocbot|360spider|sosospider|youdaobot|sputnikbot|mail\.ru_bot|gigabot|blekkoscout|ecosia|startpage|bravesearch|marginalia|stractbot|youbot|teoma|meta-externalfetcher)\b/i;

const BLOCKED_ARCHIVE_AND_TRACKER_UA =
  /ia_archiver|archive\.org_bot|archive-org|internetarchive|wayback|heritrix|archive-it|savepagenow|spn2|pywb|browsertrix|brozzler|webrecorder|conifer|replayweb|warcprox|memento|archiveteam|archivebot|archive_bot|archivebox|arquivo\.pt|perma\.cc|ghostarchive|webcitation|megalodon|commoncrawl|ccbot|singlefile|monolith|httrack|webcopier|teleport|offline explorer|sitegrabber|gptbot|chatgpt-user|oai-searchbot|claudebot|anthropic-ai|google-extended|perplexitybot|bytespider|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|duckduckbot|yandexbot|baiduspider|sogou|bingbot|msnbot|applebot|facebookexternalhit|facebot|meta-externalagent|twitterbot|linkedinbot|pinterestbot|discordbot|slackbot|telegrambot|whatsapp|wikimedia|wikipedia|mediawiki|fandom|wikia|wikidot|zgrab|masscan|nuclei|nikto|sqlmap|scrapy/i;

const BLOCKED_TOR_AND_ANONYMIZER_UA =
  /\b(torbrowser|tor-browser|tor\s+browser|onionbrowser|onion-browser|orbot|orfox|torsocks|torify|tor-client|arti|txsocksx|i2p|i2pd|kovri|freenet|hyphanet|zeronet|lokinet|tails|whonix|qubes|mullvad\s*browser|mullvadbrowser|ceno-browser|snowflake-proxy|obfs4|obfsproxy|meek-client|shadowsocks|v2ray|xray-core|psiphon|ultrasurf|lantern|freegate|anonbrowser|proxychains)\b|\btor\/\d/i;

const BLOCKED_TOR_PROXY_HEADER =
  /\b(tor|privoxy|polipo|i2p|i2pd|onion|tails|whonix|torsocks|obfs4)\b/i;

const BLOCKED_ARCHIVE_REFERER_OR_ORIGIN =
  /(^|\.|\/\/)(web\.archive\.org|web-static\.archive\.org|wayback\.archive\.org|save\.archive\.org|liveweb\.archive\.org|spn\.archive\.org|cdx\.archive\.org|archive\.org|archive-it\.org|waybackmachine\.org|archive\.today|archive\.is|archive\.ph|archive\.vn|archive\.md|archive\.li|archive\.fo|perma\.cc|ghostarchive\.org|replayweb\.page|mementoweb\.org|arquivo\.pt|commoncrawl\.org|megalodon\.jp|webcitation\.org|webrecorder\.io|conifer\.rhizome\.org|browsertrix\.cloud|12ft\.io|removepaywall\.com|webcache\.googleusercontent\.com|cc\.bingj\.com|googleweblight\.com|cachedview\.com|cachedpages\.com)/i;

const BLOCKED_SEARCH_DISCOVERY_PATH =
  /^\/(?:sitemap(?:[-_a-z0-9]*)?\.xml(?:\.gz)?|sitemaps\/|opensearch\.xml|rss(?:\.xml)?|feed(?:\.xml)?|atom\.xml|humans\.txt|ads\.txt|app-ads\.txt|llms?(?:-full)?\.txt|browserconfig\.xml|\.well-known\/(?:opensearch\.xml|ai-plugin\.json|gpc\.json))$/i;

const BLOCKED_TOR_OR_DARKWEB_ORIGIN =
  /(^|\.|\/\/)(torproject\.org|check\.torproject\.org|tails\.net|tails\.boum\.org|whonix\.org|geti2p\.net|i2pd\.website|lokinet\.org|freenetproject\.org|hyphanet\.org|zeronet\.io|ahmia\.fi|torchsearch\.org|dark\.fail|tor\.taxi|tor2web\.(?:org|fi|xyz|io|su|sh|cc)|onion\.(?:ws|ly|pet|cab|direct|link|to|city|top|sh|nu|live)|mullvad\.net)$|\.(onion|i2p|b32\.i2p|loki|lokinet|bit|freenet|gnunet|ygg|zite|zeronet|anon|exit|relay|darknet|darkweb)(?:$|[/:?#])/i;

const BLOCKED_ARCHIVE_OR_PROBE_PATH =
  /^\/(?:web\/(?:\d{4,14}|\*)|save\/|spn2?\/|__wb\/|_static\/(?:js\/wombat|css\/banner-styles|css\/iconochive)|cdx\/(?:search|api)|timemap\/|timegate\/|memento\/|\.well-known\/memento|wayback\/|replay\/|w\/(?:api|index|load)\.php|wikia\.php|__wikia\/|__wikidot\/)/i;

const BLOCKED_TOR_OR_DARKWEB_PATH =
  /^\/(?:tor\/(?:status-vote|server|micro|keys|bytes)|onion-location|\.well-known\/(?:tor|onion|i2p|lokinet|darkweb)|hidden-service|hs_ed25519|i2p\/|zeronet\/|freenet\/|lokinet\/)/i;

const BLOCKED_ARCHIVE_QUERY =
  /(?:^|[?&])(?:__wb_method|wb_replay|wb_playback|timemap|timegate)=|(?:^|[?&](?:url|uri|target|src|archive|wb|wb_url)=)[^&]*(?:web\.archive\.org|archive\.org\/web|archive-it\.org|archive\.today|archive\.is|archive\.ph|perma\.cc|ghostarchive\.org|mementoweb\.org)/i;

const AI_STUDIO_FRAME_ANCESTORS_CSP =
  "frame-ancestors https://aistudio.google.com https://*.aistudio.google.com https://makersuite.google.com https://*.scf.usercontent.goog https://*.aistudio.usercontent.goog; base-uri 'self'; object-src 'none';";

const STRICT_X_ROBOTS_TAG_DIRECTIVES = [
  'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai, max-snippet:0, max-image-preview:none, max-video-preview:0',
  'Googlebot: noindex, nofollow, noarchive, nosnippet, noimageindex, max-snippet:0, max-image-preview:none, max-video-preview:0',
  'GoogleOther: noindex, nofollow, noarchive, nosnippet, noimageindex',
  'Google-Extended: noindex, nofollow, noarchive, nosnippet, noimageai, noai',
  'Bingbot: noindex, nofollow, noarchive, nosnippet, noimageindex',
  'DuckDuckBot: noindex, nofollow, noarchive, nosnippet, noimageindex',
  'Applebot: noindex, nofollow, noarchive, nosnippet, noimageindex',
];

function applyAntiArchiveHeaders(res: Response): void {
  res.removeHeader('Onion-Location');
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy', AI_STUDIO_FRAME_ANCESTORS_CSP);
  res.setHeader('X-Robots-Tag', STRICT_X_ROBOTS_TAG_DIRECTIVES);
  res.setHeader('X-Search-Visibility', 'hidden-private-portal');
  res.setHeader('X-Archive-Control', 'no-archive, no-store, no-wayback, no-savepagenow');
  res.setHeader('X-No-Archive', '1');
  res.setHeader('X-Wayback-Exclude', 'true');
  res.setHeader('X-Tor-Barrier', 'block-exit-nodes, block-onion, block-anonymizers');
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, private, max-age=0, s-maxage=0'
  );
  res.setHeader('Surrogate-Control', 'no-store');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'interest-cohort=(), browsing-topics=(), run-ad-auction=(), join-ad-interest-group=(), attribution-reporting=(), private-aggregation=(), shared-storage=(), camera=(), microphone=(), geolocation=(), usb=(), bluetooth=(), payment=(), hid=(), serial=(), screen-wake-lock=(), idle-detection=(), display-capture=()'
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
  res.setHeader('Vary', 'User-Agent, Sec-CH-UA, Referer, Origin, Accept-Datetime');
  res.setHeader('X-Privacy-Compliance', 'LGPD-13709-2018; MarcoCivil-12965-2014');
}

function hasArchiveOrMementoHeaders(req: Request): boolean {
  if (req.headers['accept-datetime'] || req.headers['memento-datetime']) {
    return true;
  }
  const prefer = String(req.headers['prefer'] || '');
  if (/memento/i.test(prefer)) {
    return true;
  }
  for (const key of Object.keys(req.headers)) {
    const lower = key.toLowerCase();
    if (
      lower.startsWith('x-archive-') ||
      lower.startsWith('x-wayback-') ||
      lower.startsWith('x-warc-') ||
      lower.startsWith('x-spn-')
    ) {
      return true;
    }
  }
  return false;
}

function hasTorOrDarkwebHeaders(req: Request): boolean {
  for (const key of Object.keys(req.headers)) {
    const lower = key.toLowerCase();
    if (
      lower === 'onion-location' ||
      lower.startsWith('x-tor-') ||
      lower.startsWith('x-onion-') ||
      lower.startsWith('x-i2p-') ||
      lower === 'x-anonymizer'
    ) {
      return true;
    }
  }
  const via = String(req.headers['via'] || '');
  const forwarded = String(req.headers['forwarded'] || '');
  return BLOCKED_TOR_PROXY_HEADER.test(via) || BLOCKED_TOR_PROXY_HEADER.test(forwarded);
}

function evaluateTorRequestBlock(req: Request): { blocked: boolean; reason: string | null } {
  const rawUrl = req.originalUrl || req.url || '/';
  const ua = String(req.headers['user-agent'] || '');
  const secChUa = String(req.headers['sec-ch-ua'] || '');
  const referer = String(req.headers['referer'] || '');
  const origin = String(req.headers['origin'] || '');
  const host = String(req.headers['host'] || '');
  const forwardedHost = String(req.headers['x-forwarded-host'] || '');

  if (BLOCKED_TOR_AND_ANONYMIZER_UA.test(ua) || BLOCKED_TOR_AND_ANONYMIZER_UA.test(secChUa)) {
    return {
      blocked: true,
      reason: 'Navegador Tor, Mullvad, Tails, I2P ou proxy anônimo bloqueado pelo servidor.',
    };
  }
  if (hasTorOrDarkwebHeaders(req)) {
    return {
      blocked: true,
      reason: 'Cabeçalhos de proxy Tor, .onion ou rede I2P detectados.',
    };
  }
  if (
    BLOCKED_TOR_OR_DARKWEB_ORIGIN.test(referer) ||
    BLOCKED_TOR_OR_DARKWEB_ORIGIN.test(origin) ||
    BLOCKED_TOR_OR_DARKWEB_ORIGIN.test(host) ||
    BLOCKED_TOR_OR_DARKWEB_ORIGIN.test(forwardedHost)
  ) {
    return {
      blocked: true,
      reason: 'Origem ou domínio .onion / darkweb bloqueado.',
    };
  }
  if (BLOCKED_TOR_OR_DARKWEB_PATH.test(rawUrl)) {
    return {
      blocked: true,
      reason: 'Rota ou sonda de rede Tor / darkweb bloqueada.',
    };
  }
  if (torExitIpSet.size > 0) {
    const clientIps = extractCandidateClientIps(req);
    for (const ip of clientIps) {
      if (torExitIpSet.has(ip)) {
        return {
          blocked: true,
          reason: 'Endereço IP identificado como nó de saída oficial da rede Tor.',
        };
      }
    }
  }
  return { blocked: false, reason: null };
}

function isBlockedArchiveRequest(req: Request): boolean {
  const rawUrl = req.originalUrl || req.url || '/';
  let decodedUrl = rawUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    // Ignore malformed URI components
  }

  const ua = String(req.headers['user-agent'] || '');
  const secChUa = String(req.headers['sec-ch-ua'] || '');
  const referer = String(req.headers['referer'] || '');
  const origin = String(req.headers['origin'] || '');
  const via = String(req.headers['via'] || '');
  const forwarded = String(req.headers['forwarded'] || '');
  const forwardedHost = String(req.headers['x-forwarded-host'] || '');
  const xOriginalUrl = String(req.headers['x-original-url'] || '');

  return (
    hasArchiveOrMementoHeaders(req) ||
    BLOCKED_SEARCH_ENGINE_UA.test(ua) ||
    BLOCKED_SEARCH_ENGINE_UA.test(secChUa) ||
    BLOCKED_ARCHIVE_AND_TRACKER_UA.test(ua) ||
    BLOCKED_ARCHIVE_AND_TRACKER_UA.test(secChUa) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(referer) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(origin) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(via) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(forwarded) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(forwardedHost) ||
    BLOCKED_ARCHIVE_OR_PROBE_PATH.test(rawUrl) ||
    BLOCKED_ARCHIVE_OR_PROBE_PATH.test(decodedUrl) ||
    BLOCKED_ARCHIVE_OR_PROBE_PATH.test(xOriginalUrl) ||
    BLOCKED_ARCHIVE_QUERY.test(rawUrl) ||
    BLOCKED_ARCHIVE_QUERY.test(decodedUrl)
  );
}

function antiWaybackMiddleware(req: Request, res: Response, next: NextFunction): void {
  applyAntiArchiveHeaders(res);

  const originalWriteHead = res.writeHead.bind(res);
  res.writeHead = ((...args: unknown[]) => {
    if (!res.headersSent) {
      applyAntiArchiveHeaders(res);
    }
    return (originalWriteHead as (...a: unknown[]) => Response)(...args);
  }) as typeof res.writeHead;

  const reqPath = req.path || '/';

  // Always allow bots/crawlers to read /robots.txt so Disallow: / is strictly respected,
  // unless Memento/replay probe headers are attached.
  if (reqPath === '/robots.txt' && !hasArchiveOrMementoHeaders(req)) {
    const robotsCandidates = [
      path.resolve(__dirname, 'public', 'robots.txt'),
      path.resolve(__dirname, 'dist', 'robots.txt'),
    ];
    for (const candidate of robotsCandidates) {
      if (fs.existsSync(candidate)) {
        res.status(200).type('text/plain; charset=utf-8').send(fs.readFileSync(candidate, 'utf8'));
        return;
      }
    }
    res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send('User-agent: ia_archiver\nDisallow: /\n\nUser-agent: *\nDisallow: /\n');
    return;
  }

  // Explicitly reject sitemaps, feeds, and search/AI discovery manifests with 410 Gone
  if (BLOCKED_SEARCH_DISCOVERY_PATH.test(reqPath)) {
    res.status(410).type('text/plain; charset=utf-8').send('Gone');
    return;
  }

  const torCheck = evaluateTorRequestBlock(req);
  if (torCheck.blocked) {
    if (reqPath === '/api/security/tor-check') {
      res.status(403).json({
        allowed: false,
        torBlocked: true,
        layer: 'tor-exit-node-ip-shield',
        reason: `${CHRONUS_DENIED_MESSAGE} (${torCheck.reason})`,
      });
      return;
    }
    res.status(403).type('text/plain; charset=utf-8').send(CHRONUS_DENIED_MESSAGE);
    return;
  }

  if (isBlockedArchiveRequest(req)) {
    res.status(403).type('text/plain; charset=utf-8').send(CHRONUS_DENIED_MESSAGE);
    return;
  }

  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('trust proxy', true);

  void refreshTorExitIpList();
  setInterval(() => {
    void refreshTorExitIpList();
  }, TOR_EXIT_REFRESH_INTERVAL_MS).unref();

  app.use(antiWaybackMiddleware);

  app.get('/api/security/tor-check', (req: Request, res: Response) => {
    const torCheck = evaluateTorRequestBlock(req);
    if (torCheck.blocked) {
      res.status(403).json({
        allowed: false,
        torBlocked: true,
        layer: 'tor-exit-node-ip-shield',
        reason: `${CHRONUS_DENIED_MESSAGE} (${torCheck.reason})`,
      });
      return;
    }
    res.json({
      allowed: true,
      torBlocked: false,
      exitNodesCached: torExitIpSet.size,
      lastExitSyncAt: torExitLastSyncAt || null,
    });
  });

  app.get('/api/security/archive-policy', (_req: Request, res: Response) => {
    res.json({
      protected: true,
      searchEnginesHidden: true,
      sitemapBlocked: true,
      waybackBlocked: true,
      torBlocked: true,
      torExitNodesCached: torExitIpSet.size,
      loginRequiredForData: true,
      robotsDisallowAll: true,
      headers: [
        'X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai, max-snippet:0, max-image-preview:none, max-video-preview:0',
        'X-Search-Visibility: hidden-private-portal',
        'X-Archive-Control: no-archive, no-store, no-wayback, no-savepagenow',
        'X-Tor-Barrier: block-exit-nodes, block-onion, block-anonymizers',
        'Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0',
      ],
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        etag: false,
        lastModified: false,
        maxAge: 0,
        setHeaders: (res) => {
          applyAntiArchiveHeaders(res);
        },
      })
    );

    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

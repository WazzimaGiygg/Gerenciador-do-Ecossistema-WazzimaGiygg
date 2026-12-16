import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CHRONUS_DENIED_MESSAGE = "Dont' play fool Chronus. Denied acess.";

const BLOCKED_ARCHIVE_AND_TRACKER_UA =
  /ia_archiver|archive\.org_bot|archive-org|internetarchive|wayback|heritrix|archive-it|savepagenow|spn2|pywb|browsertrix|brozzler|webrecorder|conifer|replayweb|warcprox|memento|archiveteam|archivebot|archive_bot|archivebox|arquivo\.pt|perma\.cc|ghostarchive|webcitation|megalodon|commoncrawl|ccbot|singlefile|monolith|httrack|webcopier|teleport|offline explorer|sitegrabber|gptbot|chatgpt-user|oai-searchbot|claudebot|anthropic-ai|google-extended|perplexitybot|bytespider|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|duckduckbot|yandexbot|baiduspider|sogou|bingbot|msnbot|applebot|facebookexternalhit|facebot|meta-externalagent|twitterbot|linkedinbot|pinterestbot|discordbot|slackbot|telegrambot|whatsapp|wikimedia|wikipedia|mediawiki|fandom|wikia|wikidot|zgrab|masscan|nuclei|nikto|sqlmap|scrapy/i;

const BLOCKED_ARCHIVE_REFERER_OR_ORIGIN =
  /(^|\.|\/\/)(web\.archive\.org|web-static\.archive\.org|wayback\.archive\.org|save\.archive\.org|liveweb\.archive\.org|spn\.archive\.org|cdx\.archive\.org|archive\.org|archive-it\.org|waybackmachine\.org|archive\.today|archive\.is|archive\.ph|archive\.vn|archive\.md|archive\.li|archive\.fo|perma\.cc|ghostarchive\.org|replayweb\.page|mementoweb\.org|arquivo\.pt|commoncrawl\.org|megalodon\.jp|webcitation\.org|webrecorder\.io|conifer\.rhizome\.org|browsertrix\.cloud|12ft\.io|removepaywall\.com)/i;

const BLOCKED_ARCHIVE_OR_PROBE_PATH =
  /^\/(?:web\/(?:\d{4,14}|\*)|save\/|spn2?\/|__wb\/|_static\/(?:js\/wombat|css\/banner-styles|css\/iconochive)|cdx\/(?:search|api)|timemap\/|timegate\/|memento\/|\.well-known\/memento|wayback\/|replay\/|w\/(?:api|index|load)\.php|wikia\.php|__wikia\/|__wikidot\/)/i;

const BLOCKED_ARCHIVE_QUERY =
  /(?:^|[?&])(?:__wb_method|wb_replay|wb_playback|timemap|timegate)=|(?:^|[?&](?:url|uri|target|src|archive|wb|wb_url)=)[^&]*(?:web\.archive\.org|archive\.org\/web|archive-it\.org|archive\.today|archive\.is|archive\.ph|perma\.cc|ghostarchive\.org|mementoweb\.org)/i;

const AI_STUDIO_FRAME_ANCESTORS_CSP =
  "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://makersuite.google.com https://*.usercontent.goog https://*.googleusercontent.com;";

function applyAntiArchiveHeaders(res: Response): void {
  res.setHeader('Content-Security-Policy', AI_STUDIO_FRAME_ANCESTORS_CSP);
  res.setHeader(
    'X-Robots-Tag',
    'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai'
  );
  res.setHeader('X-Archive-Control', 'no-archive, no-store, no-wayback, no-savepagenow');
  res.setHeader('X-No-Archive', '1');
  res.setHeader('X-Wayback-Exclude', 'true');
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
  res.setHeader('Vary', 'User-Agent, Referer, Origin, Accept-Datetime');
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

function isBlockedArchiveRequest(req: Request): boolean {
  const rawUrl = req.originalUrl || req.url || '/';
  let decodedUrl = rawUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    // Ignore malformed URI components
  }

  const ua = String(req.headers['user-agent'] || '');
  const referer = String(req.headers['referer'] || '');
  const origin = String(req.headers['origin'] || '');
  const via = String(req.headers['via'] || '');
  const forwarded = String(req.headers['forwarded'] || '');
  const forwardedHost = String(req.headers['x-forwarded-host'] || '');
  const xOriginalUrl = String(req.headers['x-original-url'] || '');

  return (
    hasArchiveOrMementoHeaders(req) ||
    BLOCKED_ARCHIVE_AND_TRACKER_UA.test(ua) ||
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

  app.use(antiWaybackMiddleware);

  app.get('/api/security/archive-policy', (_req: Request, res: Response) => {
    res.json({
      protected: true,
      waybackBlocked: true,
      loginRequiredForData: true,
      robotsDisallowAll: true,
      headers: [
        'X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, nocache, noimageai, noai',
        'X-Archive-Control: no-archive, no-store, no-wayback, no-savepagenow',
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
          res.setHeader(
            'Cache-Control',
            'no-store, no-cache, must-revalidate, private, max-age=0'
          );
          res.setHeader('X-Archive-Control', 'no-archive, no-store, no-wayback, no-savepagenow');
          res.setHeader(
            'X-Robots-Tag',
            'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai'
          );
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

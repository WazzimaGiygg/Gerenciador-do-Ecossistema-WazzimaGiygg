import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { defineConfig } from 'vite';

const BLOCKED_ARCHIVE_AND_TRACKER_UA =
  /ia_archiver|archive\.org_bot|archive-org|internetarchive|wayback|heritrix|archive-it|savepagenow|spn2|pywb|browsertrix|brozzler|webrecorder|conifer|replayweb|warcprox|memento|archiveteam|archivebot|arquivo\.pt|perma\.cc|ghostarchive|webcitation|megalodon|commoncrawl|ccbot|httrack|webcopier|teleport|offline explorer|sitegrabber|gptbot|chatgpt-user|oai-searchbot|claudebot|anthropic-ai|perplexitybot|bytespider|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|duckduckbot|yandexbot|baiduspider|sogou|bingbot|msnbot|applebot|facebookexternalhit|facebot|meta-externalagent|twitterbot|linkedinbot|pinterestbot|discordbot|slackbot|telegrambot|whatsapp|wikimedia|wikipedia|mediawiki|fandom|wikia|wikidot|zgrab|masscan|nuclei|nikto|sqlmap|scrapy/i;

const BLOCKED_TOR_AND_ANONYMIZER_UA =
  /\b(torbrowser|tor-browser|tor\s+browser|onionbrowser|onion-browser|orbot|orfox|torsocks|torify|tor-client|arti|txsocksx|i2p|i2pd|kovri|freenet|hyphanet|zeronet|lokinet|tails|whonix|qubes|mullvad\s*browser|mullvadbrowser|ceno-browser|snowflake-proxy|obfs4|obfsproxy|meek-client|shadowsocks|v2ray|xray-core|psiphon|ultrasurf|lantern|freegate|anonbrowser|proxychains)\b|\btor\/\d/i;

const BLOCKED_ARCHIVE_REFERER_OR_ORIGIN =
  /(^|\.|\/\/)(web\.archive\.org|archive\.org|archive-it\.org|waybackmachine\.org|archive\.today|archive\.is|archive\.ph|archive\.vn|archive\.md|archive\.li|archive\.fo|perma\.cc|ghostarchive\.org|replayweb\.page|mementoweb\.org|arquivo\.pt|commoncrawl\.org|megalodon\.jp|12ft\.io|removepaywall\.com|torproject\.org|tails\.net|whonix\.org|geti2p\.net|mullvad\.net|tor2web\.|onion\.)|\.(onion|i2p|loki|lokinet|darknet|darkweb)(?:$|[/:?#])/i;

const BLOCKED_ARCHIVE_OR_PROBE_PATH =
  /^\/(?:web\/(?:\d{4,14}|\*)|save\/|spn2?\/|__wb\/|_static\/js\/wombat|cdx\/(?:search|api)|timemap\/|timegate\/|memento\/|\.well-known\/(?:memento|tor|onion|i2p|lokinet|darkweb)|wayback\/|replay\/|w\/(?:api|index|load)\.php|wikia\.php|__wikia\/|__wikidot\/|tor\/|onion-location|hidden-service|hs_ed25519|i2p\/|zeronet\/|freenet\/|lokinet\/)/i;

const AI_STUDIO_FRAME_ANCESTORS_CSP =
  "frame-ancestors https://aistudio.google.com https://*.aistudio.google.com https://makersuite.google.com https://*.scf.usercontent.goog https://*.aistudio.usercontent.goog; base-uri 'self'; object-src 'none';";

function applyAntiTrackingAndNoArchiveHeaders(res: ServerResponse): void {
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy', AI_STUDIO_FRAME_ANCESTORS_CSP);
  res.setHeader(
    'X-Robots-Tag',
    'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai'
  );
  res.setHeader('X-Archive-Control', 'no-archive, no-store, no-wayback');
  res.setHeader('X-No-Archive', '1');
  res.setHeader('X-Wayback-Exclude', 'true');
  res.setHeader('X-Tor-Barrier', 'block-exit-nodes, block-onion, block-anonymizers');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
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
  res.setHeader('Vary', 'User-Agent, Sec-CH-UA, Referer, Origin');
  res.setHeader('X-Privacy-Compliance', 'LGPD-13709-2018; MarcoCivil-12965-2014');
}

function antiTrackingMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void
): void {
  applyAntiTrackingAndNoArchiveHeaders(res);

  const rawUrl = req.url || '/';
  const ua = String(req.headers['user-agent'] || '');
  const secChUa = String(req.headers['sec-ch-ua'] || '');
  const referer = String(req.headers['referer'] || '');
  const origin = String(req.headers['origin'] || '');
  const hasMementoOrTorHeader =
    Boolean(req.headers['accept-datetime']) ||
    Boolean(req.headers['memento-datetime']) ||
    Boolean(req.headers['onion-location']) ||
    Object.keys(req.headers).some((k) => {
      const lower = k.toLowerCase();
      return (
        lower.startsWith('x-archive-orig-') ||
        lower.startsWith('x-tor-') ||
        lower.startsWith('x-onion-') ||
        lower.startsWith('x-i2p-')
      );
    });

  if (
    hasMementoOrTorHeader ||
    BLOCKED_ARCHIVE_AND_TRACKER_UA.test(ua) ||
    BLOCKED_TOR_AND_ANONYMIZER_UA.test(ua) ||
    BLOCKED_TOR_AND_ANONYMIZER_UA.test(secChUa) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(referer) ||
    BLOCKED_ARCHIVE_REFERER_OR_ORIGIN.test(origin) ||
    BLOCKED_ARCHIVE_OR_PROBE_PATH.test(rawUrl)
  ) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end("Dont' play fool Chronus. Denied acess.");
    return;
  }

  next();
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'anti-tracking-headers',
        configurePreviewServer(server) {
          server.middlewares.use(antiTrackingMiddleware);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true,
      cors: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true,
      cors: true,
    },
  };
});

import {
  AD_AND_ANALYTICS_TRACKER_DOMAIN_REGEX,
  ARCHIVE_PROBE_PATH_REGEX,
  ARCHIVE_RESTRICTED_DOMAIN_REGEX,
  ARCHIVE_UA_REGEX,
  checkRestrictedUrl,
  CHRONUS_DENIED_MESSAGE,
  DANGEROUS_SCHEME_REGEX,
  DANGEROUS_URL_PAYLOAD_REGEX,
  DARKWEB_AND_TOR_DOMAIN_REGEX,
  DARKWEB_PROBE_PATH_REGEX,
  DARKWEB_SCHEME_REGEX,
  FANDOM_DOMAIN_REGEX,
  FANDOM_UA_REGEX,
  isArchiveQueryOrPath,
  isGoogleServiceHostname,
  isGoogleServiceUserAgent,
  MALICIOUS_OR_DANGEROUS_DOMAIN_REGEX,
  MALICIOUS_PROBE_PATH_REGEX,
  MALICIOUS_SCANNER_UA_REGEX,
  MEDIAWIKI_PROBE_PATH_REGEX,
  NON_GOOGLE_TRACKER_UA_REGEX,
  PERSONAL_COMM_DOMAIN_REGEX,
  PERSONAL_COMM_SCHEME_REGEX,
  PERSONAL_COMM_UA_REGEX,
  SEARCH_ENGINE_UA_REGEX,
  SOCIAL_BOT_UA_REGEX,
  SOCIAL_RESTRICTED_DOMAIN_REGEX,
  THIRD_PARTY_WIKI_PROBE_PATH_REGEX,
  TOR_AND_ANONYMIZER_UA_REGEX,
  TRACKER_PROBE_PATH_REGEX,
  WIKIDOT_DOMAIN_REGEX,
  WIKIDOT_UA_REGEX,
  WIKIMEDIA_DOMAIN_REGEX,
  WIKIMEDIA_UA_REGEX,
} from '../lib/trackingNetworkRules';
import { isSameOriginBlobDownloadAnchor } from './fileDownload';

// Full ~70 tracking query parameters adapted from WikiMinimo + standard ad-tech params
export const TRACKING_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'utm_cid',
  'utm_reader',
  'utm_viz_id',
  'utm_pubreferrer',
  'utm_swu',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic',
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'yclid',
  'ttclid',
  'twclid',
  'li_fat_id',
  'scid',
  'epik',
  'pin_unauth',
  'mc_cid',
  'mc_eid',
  'igshid',
  'igsh',
  '_hsenc',
  '_hsmi',
  'hsCtaTracking',
  'mkt_tok',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
  'rb_clickid',
  's_kwcid',
  's_cid',
  'icid',
  'wickedid',
  'rdt_cid',
  'share_id',
  'ref_src',
  'ref_source',
  'ref_campaign',
  'wa_campaign',
  'si',
  'spm',
  'scm',
  'wmf_campaign',
  'wmf_source',
  'wmf_medium',
  'wmf_key',
  'wmf_token',
  'centralauthtoken',
  'centralauthlogin',
  'fandom_id',
  'fandom_ref',
  'wikia_beacon',
  'wikia_source',
  'wikidot_token7',
  'wikidot_ref',
  'wd_token',
  'klaviyo',
  '_kx',
  'hsa_acc',
  'hsa_cam',
  'hsa_grp',
  'hsa_ad',
  'hsa_src',
  'hsa_net',
  'hsa_ver',
  'pk_campaign',
  'pk_kwd',
  'mtm_campaign',
  'mtm_source',
  'mtm_medium',
  'mtm_kwd',
  'piwik_campaign',
  'piwik_kwd',
  'irclickid',
  'cjevent',
  'awc',
  'fb_action_ids',
  'fb_action_types',
  'fb_source',
  'dm_i',
  'ml_subscriber',
  'ml_subscriber_hash',
  'ysclid',
  '_branch_match_id',
  '_openstat',
  '_gl',
  '_ga',
  '_gid',
  '_gcl_au',
  '_gcl_aw',
  '_gcl_dc',
  '_fbp',
  '_fbc',
  'gad_source',
  'amp',
] as const;

const TRACKING_PARAM_SET = new Set<string>(
  TRACKING_QUERY_PARAMS.map((p) => p.toLowerCase())
);

const ALLOWED_AI_STUDIO_FRAME_HOST_REGEX =
  /^(?:aistudio\.google\.com|makersuite\.google\.com|(?:[a-z0-9-]+\.)+aistudio\.google\.com|(?:[a-z0-9-]+\.)+usercontent\.goog|(?:[a-z0-9-]+\.)+googleusercontent\.com)$/i;

export function isAllowedAiStudioFrameOrigin(
  originOrUrl: string,
  currentOrigin?: string
): boolean {
  if (!originOrUrl || originOrUrl === 'null') return false;
  if (currentOrigin && currentOrigin !== 'null' && originOrUrl === currentOrigin) {
    return true;
  }
  try {
    const parsed = new URL(originOrUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (currentOrigin && currentOrigin !== 'null' && parsed.origin === currentOrigin) {
      return true;
    }
    return ALLOWED_AI_STUDIO_FRAME_HOST_REGEX.test(parsed.hostname);
  } catch {
    return false;
  }
}

export interface TrackingProtectionResult {
  allowed: boolean;
  reason: string | null;
  layer: string | null;
  checkedAt: number;
}

export interface AntiTrackingBlockedEvent {
  id: string;
  layer: string;
  target: string;
  timestamp: string;
}

export interface AntiTrackingSnapshot {
  initialized: boolean;
  referrerPolicy: string;
  gpcEnabled: boolean;
  dntEnabled: boolean;
  urlParamsStripped: number;
  trackersBlocked: number;
  linksHardened: number;
  nodesScrubbed: number;
  sandboxApisDisabled: number;
  windowNameCleared: boolean;
  protectionStatus: TrackingProtectionResult;
  recentEvents: AntiTrackingBlockedEvent[];
}

export interface AntiTrackingLayerSpec {
  id: string;
  title: string;
  mechanism: string;
  scope: string;
}

export const ANTI_TRACKING_LAYERS: AntiTrackingLayerSpec[] = [
  {
    id: 'http-robots-headers',
    title: 'Camada 1 · Ocultação Total em Motores de Busca & Anti-Arquivo',
    mechanism: 'X-Robots-Tag noindex/nofollow/nosnippet/max-snippet:0, meta robots, data-nosnippet e no-referrer',
    scope: 'Oculta o site de buscadores (Google, Bing, DuckDuckGo, Yahoo, Yandex), caches e mineração de IA.',
  },
  {
    id: 'permissions-privacy-sandbox',
    title: 'Camada 2 · Neutralização do Privacy Sandbox, Topics e Sensores',
    mechanism: 'Permissions-Policy + override de browsingTopics, interestCohort, runAdAuction e joinAdInterestGroup',
    scope: 'Desativa APIs de perfilamento publicitário do navegador e leitura não solicitada de sensores.',
  },
  {
    id: 'url-stripper-70',
    title: 'Camada 3 · Sanitização de ~70 Parâmetros Rastreadores na URL',
    mechanism: 'history.replaceState automático + limpeza em links de saída',
    scope: 'Remove utm_*, fbclid, gclid, wmf_*, fandom_*, wikidot_*, pk_*, mtm_*, hsa_*, mc_eid e afins.',
  },
  {
    id: 'firewall-5-channels',
    title: 'Camada 4 · Firewall de Rede em 5 Canais (Fetch, Beacon, XHR, SSE, WS)',
    mechanism: 'Interceptação segura de sendBeacon, fetch, XMLHttpRequest, EventSource e WebSocket',
    scope: 'Bloqueia domínios de analytics, ad-tech, session replay, EventStreams e pixels de terceiros.',
  },
  {
    id: 'archive-wayback-wombat',
    title: 'Camada 5 · Bloqueio de Arquivadores & Wayback Machine (Wombat JS)',
    mechanism: 'Detecção de globais __wm / _wb_wombat, rotas /web/, DOM #wm-ipp e User-Agents ia_archiver',
    scope: 'Impede captura, replay ou espelhamento via Wayback Machine, Archive.today, CommonCrawl e similares.',
  },
  {
    id: 'tor-darkweb-scanners',
    title: 'Camada 6 · Bloqueio de Navegador Tor, Exit Nodes, Mullvad, Darkweb & Bots',
    mechanism: 'Lista oficial de Tor Exit Nodes (servidor), assinatura RFP/Canvas/WebGL/WebRTC do Tor & Mullvad, esquemas .onion/.i2p e bots',
    scope: 'Bloqueia Tor Browser (todos os níveis), Mullvad Browser, Tails/Whonix, I2P, IPs de saída Tor e scrapers.',
  },
  {
    id: 'dom-ping-scrubber',
    title: 'Camada 7 · Varredura DOM contra <a ping>, onion-location e Scripts Injetados',
    mechanism: 'MutationObserver removendo ping, meta refresh/onion-location e scripts/iframes rastreadores',
    scope: 'Saneia nós injetados e impõe rel="noopener noreferrer nofollow" + no-referrer em links externos.',
  },
  {
    id: 'windowname-isolation',
    title: 'Camada 8 · Isolamento de window.name e Higienização Local',
    mechanism: 'Descarte de payloads cross-site em window.name + limpeza de cookies/chaves não essenciais',
    scope: 'Bloqueia rastreamento entre abas e preserva apenas autenticação essencial do Firebase.',
  },
  {
    id: 'http-server-403-nostore',
    title: 'Camada 9 · Rejeição HTTP 403/410, robots.txt & Cache-Control no-store',
    mechanism: 'Servidor Express + robots.txt Disallow: / + HTTP 410 em /sitemap.xml e HTTP 403 para crawlers',
    scope: 'Impede que buscadores, bots do Wayback Machine e rastreadores recebam, indexem ou descubram rotas.',
  },
  {
    id: 'webrtc-windowopen-guard',
    title: 'Camada 10 · Bloqueio de Vazamento WebRTC & Popups Rastreadores',
    mechanism: 'Filtragem de servidores STUN/TURN externos em RTCPeerConnection + guardião em window.open',
    scope: 'Previne descoberta silenciosa de IP via ICE/WebRTC e abertura de janelas para rastreadores.',
  },
  {
    id: 'iframe-ancestors-shield',
    title: 'Camada 11 · Bloqueio de Incorporação em Iframe (Exceto Google AI Studio)',
    mechanism: 'CSP frame-ancestors + validação estrita de window.top, ancestorOrigins e referrer para aistudio.google.com',
    scope: 'Impede exibição do site dentro de iframes de terceiros, liberando apenas acesso direto e Google AI Studio.',
  },
  {
    id: 'login-only-data-isolation',
    title: 'Camada 12 · Isolamento Total de Dados Pós-Login (Google + TOTP)',
    mechanism: 'Regras Firestore isPortalAuthenticated() + bloqueio pré-login de listeners, caches e DOM',
    scope: 'Garante que nenhum dado de projetos, updates, arquivos ou configurações apareça sem login autenticado.',
  },
];

const listeners = new Set<(snap: AntiTrackingSnapshot) => void>();

const state: AntiTrackingSnapshot = {
  initialized: false,
  referrerPolicy: 'no-referrer',
  gpcEnabled: false,
  dntEnabled: false,
  urlParamsStripped: 0,
  trackersBlocked: 0,
  linksHardened: 0,
  nodesScrubbed: 0,
  sandboxApisDisabled: 0,
  windowNameCleared: false,
  protectionStatus: {
    allowed: true,
    reason: null,
    layer: null,
    checkedAt: Date.now(),
  },
  recentEvents: [],
};

function notifyListeners(): void {
  const clone: AntiTrackingSnapshot = {
    ...state,
    protectionStatus: { ...state.protectionStatus },
    recentEvents: [...state.recentEvents],
  };
  listeners.forEach((fn) => {
    try {
      fn(clone);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function recordBlockedEvent(layer: string, target: string): void {
  state.recentEvents = [
    {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      layer,
      target: target.slice(0, 140),
      timestamp: new Date().toISOString(),
    },
    ...state.recentEvents,
  ].slice(0, 25);
}

export function getAntiTrackingSnapshot(): AntiTrackingSnapshot {
  return {
    ...state,
    protectionStatus: { ...state.protectionStatus },
    recentEvents: [...state.recentEvents],
  };
}

export function subscribeAntiTracking(
  listener: (snap: AntiTrackingSnapshot) => void
): () => void {
  listeners.add(listener);
  listener(getAntiTrackingSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function isKnownTrackerUrl(rawUrl: string): boolean {
  return checkRestrictedUrl(rawUrl).restricted;
}

export function sanitizeUrlString(rawUrl: string): {
  cleanedUrl: string;
  removedCount: number;
  removedParams: string[];
} {
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    const removedParams: string[] = [];
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAM_SET.has(lower) || lower.startsWith('utm_')) {
        removedParams.push(key);
      }
    }
    if (removedParams.length === 0) {
      return { cleanedUrl: rawUrl, removedCount: 0, removedParams: [] };
    }
    for (const key of removedParams) {
      parsed.searchParams.delete(key);
    }
    const isRelative = !/^https?:\/\//i.test(rawUrl);
    const cleanedUrl = isRelative
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : parsed.toString();
    return {
      cleanedUrl,
      removedCount: removedParams.length,
      removedParams,
    };
  } catch {
    return { cleanedUrl: rawUrl, removedCount: 0, removedParams: [] };
  }
}

export function sanitizeOutboundUrl(rawUrl: string): string {
  return sanitizeUrlString(rawUrl).cleanedUrl;
}

export function stripTrackingParamsFromCurrentUrl(): number {
  if (typeof window === 'undefined' || !window.location) return 0;
  const currentHref = window.location.href;
  const { cleanedUrl, removedCount, removedParams } = sanitizeUrlString(currentHref);
  if (removedCount > 0) {
    try {
      const nextUrl = new URL(cleanedUrl);
      const nextPath = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
      window.history.replaceState(window.history.state, '', nextPath);
      state.urlParamsStripped += removedCount;
      recordBlockedEvent('Sanitização de URL', `Removidos: ${removedParams.join(', ')}`);
      notifyListeners();
    } catch {
      // Ignore history errors
    }
  }
  return removedCount;
}

function isTorCanvasExtractionBlocked(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    canvas.height = 12;
    const ctx = canvas.getContext('2d');
    if (!ctx) return true;
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 12, 12);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(2, 2, 8, 8);
    const pixel = ctx.getImageData(4, 4, 1, 1).data;
    const isAllWhite = pixel[0] === 255 && pixel[1] === 255 && pixel[2] === 255;
    const isBlankTransparent = pixel[0] === 0 && pixel[1] === 0 && pixel[2] === 0 && pixel[3] === 0;
    return isAllWhite || isBlankTransparent;
  } catch {
    return true;
  }
}

function isTorBrowserFingerprint(
  win: Record<string, unknown>,
  userAgent: string
): boolean {
  if (
    win.__tor !== undefined ||
    win.TorBrowser !== undefined ||
    win.__onion !== undefined ||
    win.tor !== undefined
  ) {
    return true;
  }
  try {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') {
      return false;
    }
    const isGeckoFirefox =
      /\bGecko\/\d+/i.test(userAgent) &&
      /\bFirefox\/\d+/i.test(userAgent) &&
      Boolean(
        'MozAppearance' in document.documentElement.style ||
          (typeof CSS !== 'undefined' &&
            typeof CSS.supports === 'function' &&
            CSS.supports('-moz-appearance', 'none'))
      );
    if (!isGeckoFirefox) return false;

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const tzOffset = new Date().getTimezoneOffset();
    if (tz !== 'UTC' || tzOffset !== 0) return false;

    const nav = navigator as unknown as {
      hardwareConcurrency?: number;
      plugins?: { length: number };
      language?: string;
      languages?: readonly string[];
      connection?: unknown;
    };
    const zeroPlugins = (nav.plugins?.length ?? 0) === 0;
    const noNetInfo = !('connection' in navigator);
    if (!zeroPlugins || !noNetInfo) {
      return false;
    }

    let rfpSignalCount = 0;

    if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) {
      rfpSignalCount += 1;
    }
    if (
      (nav.language === 'en-US' || nav.language === 'en') &&
      (!Array.isArray(nav.languages) || nav.languages.length <= 2)
    ) {
      rfpSignalCount += 1;
    }
    if (typeof WebAssembly === 'undefined') {
      rfpSignalCount += 1;
    }
    if (typeof window.RTCPeerConnection === 'undefined') {
      rfpSignalCount += 1;
    }

    let webglBlockedOrSpoofed = false;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) {
        webglBlockedOrSpoofed = true;
      } else {
        const glCtx = gl as WebGLRenderingContext;
        const renderer = String(glCtx.getParameter(glCtx.RENDERER) || '');
        if (
          renderer === '' ||
          renderer === 'Mozilla' ||
          /\b(llvmpipe|softpipe|swiftshader|mesa\s+offscreen|brian\s+paul)\b/i.test(renderer)
        ) {
          webglBlockedOrSpoofed = true;
        }
      }
    } catch {
      webglBlockedOrSpoofed = true;
    }
    if (webglBlockedOrSpoofed) {
      rfpSignalCount += 1;
    }

    if (isTorCanvasExtractionBlocked()) {
      rfpSignalCount += 1;
    }

    const scr = window.screen as (Screen & { availLeft?: number; availTop?: number }) | undefined;
    if (
      scr &&
      (scr.availLeft ?? 0) === 0 &&
      (scr.availTop ?? 0) === 0 &&
      scr.width === window.innerWidth &&
      scr.height === window.innerHeight
    ) {
      rfpSignalCount += 1;
    }

    return rfpSignalCount >= 3;
  } catch {
    // Ignore restricted inspection
  }
  return false;
}

function hasMessagingWebviewRuntime(
  win: Record<string, unknown>,
  loc: Location
): boolean {
  if (
    win.TelegramWebviewProxy !== undefined ||
    win.DiscordNative !== undefined ||
    (typeof win.Telegram === 'object' &&
      win.Telegram !== null &&
      (win.Telegram as Record<string, unknown>).WebView !== undefined)
  ) {
    return true;
  }
  const webkitHandlers = (
    win.webkit as { messageHandlers?: Record<string, unknown> } | undefined
  )?.messageHandlers;
  if (
    webkitHandlers &&
    (webkitHandlers.whatsapp !== undefined ||
      webkitHandlers.telegram !== undefined ||
      webkitHandlers.discord !== undefined)
  ) {
    return true;
  }
  const searchAndHash = `${loc.search}${loc.hash}`;
  return /(?:tgWebAppData|tgWebAppPlatform|tgWebAppStartParam)=/i.test(searchAndHash);
}

function hasWaybackGlobalInjection(win: Record<string, unknown>): boolean {
  if (
    win.__wm !== undefined ||
    win._wb_wombat !== undefined ||
    win._WBWombat !== undefined ||
    win.__WB_pmw !== undefined ||
    win.WB_wombat_Init !== undefined ||
    win.WB_wombat_location !== undefined ||
    win.WB_wombat_top !== undefined ||
    win.__wb_top_frame !== undefined ||
    win.WM_ARCHIVE_URL !== undefined ||
    win.__wb_replay_prefix !== undefined ||
    win.wbinfo !== undefined ||
    win.Wombat !== undefined ||
    win.__pw_init !== undefined ||
    win.___wb !== undefined ||
    win.__wb_location !== undefined ||
    win.__wb_hack_send !== undefined ||
    win.__wb_orig_fetch !== undefined ||
    win.__wb_orig_open !== undefined ||
    win.__ait !== undefined ||
    win.__archive_it !== undefined ||
    win.__wb_window !== undefined ||
    win.wb_playback !== undefined ||
    win.$WB !== undefined ||
    win.WB_wombat_self !== undefined ||
    win.WB_wombat_document !== undefined ||
    win.WB_wombat_frames !== undefined ||
    win.__wb_module_loaded !== undefined ||
    win.____wb_pmw !== undefined ||
    win.__wb_rewrite !== undefined ||
    win.__archive_live_web !== undefined ||
    win.archive_analytics !== undefined ||
    win._wm_state !== undefined
  ) {
    return true;
  }
  try {
    if (typeof document !== 'undefined') {
      const indicators = [
        document.baseURI || '',
        document.URL || '',
        document.documentURI || '',
      ];
      for (const ind of indicators) {
        if (
          /(web\.archive\.org|web-static\.archive\.org|archive\.org\/web\/|archive-it\.org\/web\/|\/_static\/js\/wombat|replayweb\.page|perma\.cc|ghostarchive\.org|archive\.today|archive\.is|archive\.ph)/i.test(
            ind
          ) ||
          isArchiveQueryOrPath(ind)
        ) {
          return true;
        }
      }
      if (document.location && window.location && document.location !== window.location) {
        return true;
      }
    }
  } catch {
    // Ignore restricted inspection
  }
  try {
    const fnFetch = typeof window.fetch === 'function' ? window.fetch.toString() : '';
    const fnPushState =
      typeof window.history?.pushState === 'function'
        ? window.history.pushState.toString()
        : '';
    const wombatSig = /wombat|wb_wombat|__wb_|pywb|web\.archive\.org|web-static\.archive\.org|ait-client-rewrite|wb_rewrite/i;
    if (wombatSig.test(fnFetch) || wombatSig.test(fnPushState)) {
      return true;
    }
  } catch {
    // Ignore cross-origin checks
  }
  return false;
}

function hasWaybackHtmlCommentMarker(): boolean {
  if (typeof document === 'undefined' || !document.documentElement) return false;
  try {
    const walker = document.createTreeWalker(
      document.documentElement,
      NodeFilter.SHOW_COMMENT
    );
    let current = walker.nextNode();
    let inspected = 0;
    while (current && inspected < 40) {
      inspected += 1;
      const txt = current.nodeValue || '';
      if (
        /FILE ARCHIVED ON|BY THE INTERNET ARCHIVE|End Wayback Rewrite JS Include|playback timings|Wayback Machine/i.test(
          txt
        )
      ) {
        return true;
      }
      current = walker.nextNode();
    }
  } catch {
    // Ignore restricted DOM traversal
  }
  return false;
}

function matchUrlAgainstHostRegex(rawUrl: string, rx: RegExp): boolean {
  if (!rawUrl) return false;
  try {
    return rx.test(new URL(rawUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function evaluateTrackingProtection(): TrackingProtectionResult {
  const checkedAt = Date.now();
  if (typeof window === 'undefined') {
    return { allowed: true, reason: null, layer: null, checkedAt };
  }

  const win = window as unknown as Record<string, unknown>;
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const uaBrandsText = (() => {
    try {
      const uaData = (
        navigator as unknown as { userAgentData?: { brands?: Array<{ brand?: string }> } }
      )?.userAgentData;
      return Array.isArray(uaData?.brands)
        ? uaData.brands.map((b) => b.brand ?? '').join(' ')
        : '';
    } catch {
      return '';
    }
  })();

  if (PERSONAL_COMM_UA_REGEX.test(userAgent) || PERSONAL_COMM_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Navegador ou WebView de comunicação pessoal bloqueado)`,
      layer: 'personal-comm-ua-shield',
      checkedAt,
    };
  }
  if (
    SEARCH_ENGINE_UA_REGEX.test(userAgent) ||
    SEARCH_ENGINE_UA_REGEX.test(uaBrandsText) ||
    isGoogleServiceUserAgent(userAgent) ||
    isGoogleServiceUserAgent(uaBrandsText)
  ) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Motor de busca / rastreador de indexação bloqueado)`,
      layer: 'search-engine-ua-shield',
      checkedAt,
    };
  }
  if (ARCHIVE_UA_REGEX.test(userAgent) || ARCHIVE_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rastreador de arquivo, scraper ou minerador de IA bloqueado)`,
      layer: 'archive-scraper-ua-shield',
      checkedAt,
    };
  }
  if (NON_GOOGLE_TRACKER_UA_REGEX.test(userAgent)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rastreador de terceiros não autorizado bloqueado)`,
      layer: 'non-google-tracker-ua-shield',
      checkedAt,
    };
  }
  if (WIKIMEDIA_UA_REGEX.test(userAgent)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rastreador ou ferramenta Wikimedia / MediaWiki bloqueado)`,
      layer: 'wikimedia-ua-shield',
      checkedAt,
    };
  }
  if (FANDOM_UA_REGEX.test(userAgent) || FANDOM_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rastreador ou telemetria Fandom / Wikia bloqueado)`,
      layer: 'fandom-ua-shield',
      checkedAt,
    };
  }
  if (WIKIDOT_UA_REGEX.test(userAgent) || WIKIDOT_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rastreador ou telemetria Wikidot bloqueado)`,
      layer: 'wikidot-ua-shield',
      checkedAt,
    };
  }
  if (TOR_AND_ANONYMIZER_UA_REGEX.test(userAgent) || TOR_AND_ANONYMIZER_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Navegador Tor, I2P ou rede anônima bloqueada)`,
      layer: 'tor-anonymizer-ua-shield',
      checkedAt,
    };
  }
  if (isTorBrowserFingerprint(win, userAgent)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Assinatura de navegador anônimo tipo Tor Browser detectada)`,
      layer: 'tor-browser-fingerprint-shield',
      checkedAt,
    };
  }
  if (MALICIOUS_SCANNER_UA_REGEX.test(userAgent) || MALICIOUS_SCANNER_UA_REGEX.test(uaBrandsText)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Scanner ofensivo ou ferramenta automatizada bloqueada)`,
      layer: 'malicious-scanner-ua-shield',
      checkedAt,
    };
  }
  if (SOCIAL_BOT_UA_REGEX.test(userAgent)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Bot de rede social rastreadora bloqueado)`,
      layer: 'social-ua-shield',
      checkedAt,
    };
  }

  const loc = window.location;
  if (hasMessagingWebviewRuntime(win, loc)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (WebView embutido de mensageiro pessoal bloqueado)`,
      layer: 'personal-comm-webview-shield',
      checkedAt,
    };
  }
  if (
    ARCHIVE_RESTRICTED_DOMAIN_REGEX.test(loc.hostname.toLowerCase()) ||
    isArchiveQueryOrPath(`${loc.pathname}${loc.search}`)
  ) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Domínio ou rota de arquivamento detectada)`,
      layer: 'origin-archive-shield',
      checkedAt,
    };
  }
  if (TRACKER_PROBE_PATH_REGEX.test(loc.pathname)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rota de rastreador bloqueada: ${loc.pathname})`,
      layer: 'tracker-probe-shield',
      checkedAt,
    };
  }
  if (MEDIAWIKI_PROBE_PATH_REGEX.test(loc.pathname)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Sonda MediaWiki / Wikimedia bloqueada: ${loc.pathname})`,
      layer: 'mediawiki-probe-shield',
      checkedAt,
    };
  }
  if (THIRD_PARTY_WIKI_PROBE_PATH_REGEX.test(loc.pathname)) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Rota de rastreador Fandom / Wikidot bloqueada)`,
      layer: 'wiki-tracker-probe-shield',
      checkedAt,
    };
  }
  if (
    DARKWEB_AND_TOR_DOMAIN_REGEX.test(loc.hostname.toLowerCase()) ||
    DARKWEB_PROBE_PATH_REGEX.test(loc.pathname)
  ) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Domínio ou rota da darkweb / Tor bloqueado)`,
      layer: 'darkweb-origin-shield',
      checkedAt,
    };
  }
  if (
    MALICIOUS_PROBE_PATH_REGEX.test(loc.pathname) ||
    DANGEROUS_URL_PAYLOAD_REGEX.test(`${loc.pathname}${loc.search}`)
  ) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Sonda ou payload malicioso bloqueado)`,
      layer: 'malicious-probe-shield',
      checkedAt,
    };
  }

  if (typeof document !== 'undefined' && document.referrer) {
    const ref = document.referrer;
    if (
      PERSONAL_COMM_SCHEME_REGEX.test(ref) ||
      matchUrlAgainstHostRegex(ref, PERSONAL_COMM_DOMAIN_REGEX)
    ) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem de mensageiro pessoal bloqueada)`,
        layer: 'personal-comm-referrer-shield',
        checkedAt,
      };
    }
    if (
      DARKWEB_SCHEME_REGEX.test(ref) ||
      matchUrlAgainstHostRegex(ref, DARKWEB_AND_TOR_DOMAIN_REGEX)
    ) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem de rede Tor / darkweb bloqueada)`,
        layer: 'darkweb-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, MALICIOUS_OR_DANGEROUS_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem de domínio malicioso / IP logger bloqueado)`,
        layer: 'malicious-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, ARCHIVE_RESTRICTED_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem vinda de serviço de arquivamento / Wayback Machine)`,
        layer: 'archive-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, WIKIMEDIA_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem vinculada à Wikipedia / Wikimedia Foundation)`,
        layer: 'wikimedia-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, FANDOM_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem vinculada ao Fandom / Wikia)`,
        layer: 'fandom-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, WIKIDOT_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem vinculada ao Wikidot)`,
        layer: 'wikidot-referrer-shield',
        checkedAt,
      };
    }
    if (matchUrlAgainstHostRegex(ref, SOCIAL_RESTRICTED_DOMAIN_REGEX)) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Origem vinculada a rede social rastreadora)`,
        layer: 'social-referrer-shield',
        checkedAt,
      };
    }
  }

  if (loc.ancestorOrigins && loc.ancestorOrigins.length > 0) {
    for (let i = 0; i < loc.ancestorOrigins.length; i += 1) {
      const origin = loc.ancestorOrigins[i];
      if (matchUrlAgainstHostRegex(origin, ARCHIVE_RESTRICTED_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada em serviço de arquivamento)`,
          layer: 'ancestor-archive-shield',
          checkedAt,
        };
      }
      if (matchUrlAgainstHostRegex(origin, WIKIMEDIA_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada na Wikimedia / Wikipedia)`,
          layer: 'ancestor-wikimedia-shield',
          checkedAt,
        };
      }
      if (matchUrlAgainstHostRegex(origin, FANDOM_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada no Fandom / Wikia)`,
          layer: 'ancestor-fandom-shield',
          checkedAt,
        };
      }
      if (matchUrlAgainstHostRegex(origin, WIKIDOT_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada no Wikidot)`,
          layer: 'ancestor-wikidot-shield',
          checkedAt,
        };
      }
      if (matchUrlAgainstHostRegex(origin, DARKWEB_AND_TOR_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada na darkweb / Tor)`,
          layer: 'ancestor-darkweb-shield',
          checkedAt,
        };
      }
      if (matchUrlAgainstHostRegex(origin, SOCIAL_RESTRICTED_DOMAIN_REGEX)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação bloqueada em rede social)`,
          layer: 'ancestor-social-shield',
          checkedAt,
        };
      }
    }
  }

  let isEmbeddedFrame = false;
  try {
    isEmbeddedFrame = window.self !== window.top;
  } catch {
    isEmbeddedFrame = true;
  }

  if (isEmbeddedFrame) {
    let isSameOriginTop = false;
    try {
      isSameOriginTop = Boolean(
        window.top && loc.origin !== 'null' && window.top.location.origin === loc.origin
      );
    } catch {
      isSameOriginTop = false;
    }

    if (loc.ancestorOrigins && loc.ancestorOrigins.length > 0) {
      for (let i = 0; i < loc.ancestorOrigins.length; i += 1) {
        const ancestorOrigin = loc.ancestorOrigins[i];
        if (!isAllowedAiStudioFrameOrigin(ancestorOrigin, loc.origin)) {
          return {
            allowed: false,
            reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação em iframe bloqueada: este site só pode ser exibido diretamente ou no Google AI Studio)`,
            layer: 'iframe-ancestors-shield',
            checkedAt,
          };
        }
      }
    } else if (!isSameOriginTop) {
      const parentReferrer = typeof document !== 'undefined' ? document.referrer || '' : '';
      if (!isAllowedAiStudioFrameOrigin(parentReferrer, loc.origin)) {
        return {
          allowed: false,
          reason: `${CHRONUS_DENIED_MESSAGE} (Incorporação em iframe bloqueada: origem pai não autorizada fora do Google AI Studio)`,
          layer: 'iframe-ancestors-shield',
          checkedAt,
        };
      }
    }
  }

  if (hasWaybackGlobalInjection(win) || hasWaybackHtmlCommentMarker()) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Camada de reescrita Wombat JS / Wayback Machine detectada)`,
      layer: 'wombat-runtime-shield',
      checkedAt,
    };
  }

  if (
    win.Wikia !== undefined ||
    win.wgWikia !== undefined ||
    win.Fandom !== undefined ||
    win.WIKIDOT !== undefined
  ) {
    return {
      allowed: false,
      reason: `${CHRONUS_DENIED_MESSAGE} (Objeto global de rastreamento Fandom / Wikidot detectado)`,
      layer: 'wiki-tracker-runtime-shield',
      checkedAt,
    };
  }

  if (typeof document !== 'undefined') {
    if (
      document.getElementById('wm-ipp-base') ||
      document.getElementById('wm-ipp-inside') ||
      document.getElementById('wm-toolbar') ||
      document.getElementById('wm-graph-anchor') ||
      document.getElementById('donato') ||
      document.getElementById('__wb_spinning_logo__') ||
      document.getElementById('wm-ipp-style') ||
      document.querySelector(
        '[id^="wm-ipp"], [data-wb-orig-src], [data-wb-orig-href], link[href*="web.archive.org"], link[href*="web-static.archive.org"], link[href*="/_static/css/"], link[href*="banner-styles.css"], link[href*="iconochive.css"], script[src*="archive.org"], script[src*="web-static.archive.org"], script[src*="archive-it.org"], script[src*="web.archive.org"], script[src*="ait-client-rewrite"], script[src*="bundle-playback"], script[src*="/_static/js/wombat"], script[src*="pywb"], script[src*="replayweb"], iframe[src*="web.archive.org"], iframe[src*="archive.today"], iframe[src*="archive.is"], iframe[src*="archive.ph"], iframe[src*="perma.cc"], script[src*="fandom.com"], script[src*="nocookie.net"], script[src*="wikidot.com"], script[src*="wdfiles.com"], script[src*="wikimedia.org"], script[src*=".onion"], iframe[src*=".onion"], link[rel~="onion-location" i], meta[http-equiv="onion-location" i], meta[name="onion-location" i]'
      )
    ) {
      return {
        allowed: false,
        reason: `${CHRONUS_DENIED_MESSAGE} (Scripts ou nós de arquivamento / darkweb / rastreamento detectados)`,
        layer: 'dom-injection-shield',
        checkedAt,
      };
    }
  }

  return { allowed: true, reason: null, layer: null, checkedAt };
}

function hardenAnchorElement(anchor: HTMLAnchorElement): void {
  if (isSameOriginBlobDownloadAnchor(anchor)) {
    return;
  }
  if (anchor.hasAttribute('ping')) {
    anchor.removeAttribute('ping');
    state.nodesScrubbed += 1;
  }

  const href = anchor.getAttribute('href');
  if (!href || href.startsWith('#')) return;

  const trimmed = href.trim();
  const check = checkRestrictedUrl(trimmed);
  if (check.restricted) {
    anchor.removeAttribute('href');
    anchor.setAttribute('rel', 'noopener noreferrer nofollow');
    anchor.setAttribute('referrerpolicy', 'no-referrer');
    anchor.textContent = CHRONUS_DENIED_MESSAGE;
    state.trackersBlocked += 1;
    state.nodesScrubbed += 1;
    recordBlockedEvent(`Link Bloqueado (${check.category})`, trimmed);
    return;
  }

  let isExternal = false;
  try {
    const targetUrl = new URL(trimmed, window.location.origin);
    isExternal = targetUrl.origin !== window.location.origin;
  } catch {
    return;
  }

  if (!isExternal && anchor.getAttribute('target') !== '_blank') return;

  let changed = false;
  const existingRel = (anchor.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
  const relSet = new Set(existingRel.map((r) => r.toLowerCase()));
  for (const requiredRel of ['noopener', 'noreferrer', 'nofollow']) {
    if (!relSet.has(requiredRel)) {
      relSet.add(requiredRel);
      changed = true;
    }
  }
  if (changed) {
    anchor.setAttribute('rel', Array.from(relSet).join(' '));
  }

  if (anchor.getAttribute('referrerpolicy') !== 'no-referrer') {
    anchor.setAttribute('referrerpolicy', 'no-referrer');
    changed = true;
  }

  const sanitized = sanitizeOutboundUrl(href);
  if (sanitized !== href) {
    anchor.setAttribute('href', sanitized);
    changed = true;
  }

  if (changed) {
    state.linksHardened += 1;
  }
}

function hardenImageElement(img: HTMLImageElement): void {
  const src = img.getAttribute('src');
  if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;
  if (isKnownTrackerUrl(src)) {
    img.remove();
    state.trackersBlocked += 1;
    state.nodesScrubbed += 1;
    recordBlockedEvent('Imagem Rastreadora Removida', src);
    return;
  }
  try {
    const targetUrl = new URL(src, window.location.origin);
    if (targetUrl.origin === window.location.origin) return;
  } catch {
    return;
  }
  if (img.getAttribute('referrerpolicy') !== 'no-referrer') {
    img.setAttribute('referrerpolicy', 'no-referrer');
    state.linksHardened += 1;
  }
}

function scrubTrackingDomNodes(root: ParentNode): void {
  if (!('querySelectorAll' in root)) return;

  // Remove injected tracking scripts, iframes, objects, embeds, sources
  root
    .querySelectorAll(
      'script[src], iframe[src], source[src], object[data], embed[src], link[href]'
    )
    .forEach((node) => {
      const attr = node.hasAttribute('src')
        ? 'src'
        : node.hasAttribute('data')
        ? 'data'
        : 'href';
      const targetUrl = node.getAttribute(attr);
      if (!targetUrl) return;
      if (isKnownTrackerUrl(targetUrl)) {
        node.remove();
        state.trackersBlocked += 1;
        state.nodesScrubbed += 1;
        recordBlockedEvent('Nó Rastreador Removido', targetUrl);
      }
    });

  // Remove <a ping> / <area ping> and darkweb/refresh meta directives
  root.querySelectorAll('area[ping]').forEach((node) => {
    node.removeAttribute('ping');
    state.nodesScrubbed += 1;
  });

  root
    .querySelectorAll(
      'meta[http-equiv="refresh" i], meta[http-equiv="onion-location" i], meta[name="onion-location" i], link[rel~="onion-location" i]'
    )
    .forEach((node) => {
      node.remove();
      state.nodesScrubbed += 1;
    });

  root.querySelectorAll('form[action]').forEach((form) => {
    const actionUrl = form.getAttribute('action');
    if (actionUrl && isKnownTrackerUrl(actionUrl)) {
      form.removeAttribute('action');
      state.nodesScrubbed += 1;
    }
  });

  // Remove any injected Wayback Machine toolbar or rewrite attributes
  root
    .querySelectorAll('[id^="wm-ipp"], #wm-toolbar, #wm-graph-anchor, #donato, #__wb_spinning_logo__, style#wm-ipp-style')
    .forEach((node) => {
      node.remove();
      state.trackersBlocked += 1;
      state.nodesScrubbed += 1;
    });
  root.querySelectorAll('[data-wb-orig-src], [data-wb-orig-href]').forEach((node) => {
    node.removeAttribute('data-wb-orig-src');
    node.removeAttribute('data-wb-orig-href');
    state.nodesScrubbed += 1;
  });

  if (root instanceof HTMLAnchorElement) {
    hardenAnchorElement(root);
  } else if (root instanceof HTMLImageElement) {
    hardenImageElement(root);
  }

  root.querySelectorAll('a[href], a[ping]').forEach((el) => {
    if (el instanceof HTMLAnchorElement) hardenAnchorElement(el);
  });
  root.querySelectorAll('img[src]').forEach((el) => {
    if (el instanceof HTMLImageElement) hardenImageElement(el);
  });
}

export function clearNonEssentialBrowserData(): number {
  let removed = 0;
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k.startsWith('firebase:') || k === 'central_updates_daily_telemetry') continue;
      localStorage.removeItem(k);
      removed += 1;
    }
  } catch {
    // Ignore storage access errors
  }
  try {
    if (document.cookie) {
      const cookies = document.cookie.split(';');
      for (const cookie of cookies) {
        const eqIdx = cookie.indexOf('=');
        const name = (eqIdx > -1 ? cookie.slice(0, eqIdx) : cookie).trim();
        if (!name) continue;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Strict`;
        removed += 1;
      }
    }
  } catch {
    // Ignore cookie errors
  }
  recordBlockedEvent('Higienização Local', `${removed} item(ns) não essencial(is) limpo(s)`);
  notifyListeners();
  return removed;
}

export function clearSensitivePortalSessionData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem('totp_verified_uid');
  } catch {
    // Ignore sessionStorage restrictions
  }
  try {
    const keys = Object.keys(window.localStorage);
    for (const k of keys) {
      if (
        k === 'wzm_desktop_workspace_v1' ||
        k === 'wzzm_gh_repos_cache_v1' ||
        k === 'wzzm_gh_commits_cache_v1' ||
        k.startsWith('central_updates_telemetry_')
      ) {
        window.localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore localStorage restrictions
  }
}

function safeOverrideProperty(
  target: object,
  prop: string,
  value: unknown
): boolean {
  try {
    const ownDesc = Object.getOwnPropertyDescriptor(target, prop);
    if (ownDesc && ownDesc.configurable === false && !ownDesc.writable && !ownDesc.set) {
      return false;
    }
    Object.defineProperty(target, prop, {
      value,
      configurable: true,
      writable: true,
      enumerable: ownDesc?.enumerable ?? true,
    });
    return true;
  } catch {
    return false;
  }
}

export function installAntiTrackingShield(): AntiTrackingSnapshot {
  if (typeof window === 'undefined' || state.initialized) {
    return getAntiTrackingSnapshot();
  }

  state.initialized = true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  state.gpcEnabled = Boolean(nav.globalPrivacyControl);
  state.dntEnabled = navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes';

  // 1. Neutralize common third-party tracker globals
  try {
    const winRecord = window as unknown as Record<string, unknown>;
    winRecord['ga-disable-all'] = true;
  } catch {
    // Ignore read-only window environment
  }

  // 2. Disable Privacy Sandbox / Topics / FLoC / Ad-Auction APIs (WikiMinimo parity)
  try {
    const docRecord = document as unknown as Record<string, unknown>;
    if (typeof docRecord.browsingTopics === 'function') {
      if (safeOverrideProperty(document, 'browsingTopics', async () => [])) {
        state.sandboxApisDisabled += 1;
      }
    }
    if (typeof docRecord.interestCohort === 'function') {
      if (
        safeOverrideProperty(document, 'interestCohort', async () => ({
          id: '',
          version: '',
        }))
      ) {
        state.sandboxApisDisabled += 1;
      }
    }
    const navRecord = navigator as unknown as Record<string, unknown>;
    for (const apiName of [
      'runAdAuction',
      'joinAdInterestGroup',
      'leaveAdInterestGroup',
      'clearOriginJoinedAdInterestGroups',
    ] as const) {
      if (typeof navRecord[apiName] === 'function') {
        if (safeOverrideProperty(navigator, apiName, async () => null)) {
          state.sandboxApisDisabled += 1;
        }
      }
    }
  } catch {
    // Ignore non-configurable browser properties
  }

  // 3. Clear leaked cross-site window.name payload (preserve AI Studio iframe host frame name if embedded)
  const OWN_WINDOW_MARKER = 'wazzima_clean_session';
  try {
    const ancestors = window.location?.ancestorOrigins;
    const isAiStudioFrame =
      window.self !== window.top &&
      ((ancestors &&
        ancestors.length > 0 &&
        Array.from(ancestors).every((origin) =>
          isAllowedAiStudioFrameOrigin(origin, window.location.origin)
        )) ||
        isAllowedAiStudioFrameOrigin(document.referrer || '', window.location.origin));

    if (!isAiStudioFrame) {
      if (window.name && window.name !== OWN_WINDOW_MARKER) {
        window.name = OWN_WINDOW_MARKER;
        state.windowNameCleared = true;
        recordBlockedEvent('Isolamento window.name', 'Payload anterior de window.name descartado');
      } else if (!window.name) {
        window.name = OWN_WINDOW_MARKER;
      }
    }
  } catch {
    // Ignore sandboxed window.name restrictions
  }

  // 4. Strip ~70 tracking params from initial URL and listen to navigation changes
  stripTrackingParamsFromCurrentUrl();
  window.addEventListener('popstate', () => {
    stripTrackingParamsFromCurrentUrl();
  });
  window.addEventListener('hashchange', () => {
    stripTrackingParamsFromCurrentUrl();
  });

  // 5. Channel 1: navigator.sendBeacon firewall
  if (typeof navigator.sendBeacon === 'function') {
    const originalBeacon = navigator.sendBeacon.bind(navigator);
    const wrappedBeacon = (url: string | URL, data?: BodyInit | null): boolean => {
      const targetStr = typeof url === 'string' ? url : url.toString();
      if (isKnownTrackerUrl(targetStr)) {
        state.trackersBlocked += 1;
        recordBlockedEvent('Beacon Bloqueado', targetStr);
        notifyListeners();
        return false;
      }
      return originalBeacon(url, data);
    };
    safeOverrideProperty(navigator, 'sendBeacon', wrappedBeacon);
  }

  // 6. Channel 2: window.fetch firewall (getter-safe)
  if (typeof window.fetch === 'function') {
    const originalFetch = window.fetch.bind(window);
    const wrappedFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const targetUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;

      if (isKnownTrackerUrl(targetUrl)) {
        state.trackersBlocked += 1;
        recordBlockedEvent('Fetch Rastreador Bloqueado', targetUrl);
        notifyListeners();
        return new Response(null, {
          status: 403,
          statusText: CHRONUS_DENIED_MESSAGE,
        });
      }

      return originalFetch(input, init);
    };
    safeOverrideProperty(window, 'fetch', wrappedFetch);
  }

  // 7. Channel 3: XMLHttpRequest.prototype.open firewall
  if (typeof window.XMLHttpRequest === 'function') {
    try {
      const originalXhrOpen = window.XMLHttpRequest.prototype.open;
      window.XMLHttpRequest.prototype.open = function (
        method: string,
        url: string | URL,
        asyncFlag?: boolean,
        username?: string | null,
        password?: string | null
      ) {
        const urlStr = typeof url === 'string' ? url : url.toString();
        if (isKnownTrackerUrl(urlStr)) {
          state.trackersBlocked += 1;
          recordBlockedEvent('XHR Rastreador Bloqueado', urlStr);
          notifyListeners();
          throw new Error(CHRONUS_DENIED_MESSAGE);
        }
        return originalXhrOpen.call(
          this,
          method,
          url,
          asyncFlag ?? true,
          username ?? null,
          password ?? null
        );
      };
    } catch {
      // Ignore locked XMLHttpRequest prototype
    }
  }

  // 8. Channel 4: EventSource (SSE) firewall
  if (typeof window.EventSource === 'function') {
    const OriginalEventSource = window.EventSource;
    try {
      const GuardedEventSource = function (
        this: EventSource,
        url: string | URL,
        eventSourceInitDict?: EventSourceInit
      ) {
        const urlStr = typeof url === 'string' ? url : url.toString();
        if (isKnownTrackerUrl(urlStr)) {
          state.trackersBlocked += 1;
          recordBlockedEvent('EventSource Bloqueado', urlStr);
          notifyListeners();
          throw new Error(CHRONUS_DENIED_MESSAGE);
        }
        return new OriginalEventSource(url, eventSourceInitDict);
      } as unknown as typeof EventSource;
      GuardedEventSource.prototype = OriginalEventSource.prototype;
      Object.defineProperty(GuardedEventSource, 'CONNECTING', { value: 0 });
      Object.defineProperty(GuardedEventSource, 'OPEN', { value: 1 });
      Object.defineProperty(GuardedEventSource, 'CLOSED', { value: 2 });
      safeOverrideProperty(window, 'EventSource', GuardedEventSource);
    } catch {
      // Ignore non-configurable EventSource
    }
  }

  // 9. Channel 5: WebSocket firewall
  if (typeof window.WebSocket === 'function') {
    const OriginalWebSocket = window.WebSocket;
    try {
      const GuardedWebSocket = function (
        this: WebSocket,
        url: string | URL,
        protocols?: string | string[]
      ) {
        const urlStr = typeof url === 'string' ? url : url.toString();
        const normalizedHttpUrl = urlStr.replace(/^ws/i, 'http');
        if (isKnownTrackerUrl(normalizedHttpUrl)) {
          state.trackersBlocked += 1;
          recordBlockedEvent('WebSocket Bloqueado', urlStr);
          notifyListeners();
          throw new Error(CHRONUS_DENIED_MESSAGE);
        }
        return protocols !== undefined
          ? new OriginalWebSocket(url, protocols)
          : new OriginalWebSocket(url);
      } as unknown as typeof WebSocket;
      GuardedWebSocket.prototype = OriginalWebSocket.prototype;
      Object.defineProperty(GuardedWebSocket, 'CONNECTING', { value: 0 });
      Object.defineProperty(GuardedWebSocket, 'OPEN', { value: 1 });
      Object.defineProperty(GuardedWebSocket, 'CLOSING', { value: 2 });
      Object.defineProperty(GuardedWebSocket, 'CLOSED', { value: 3 });
      safeOverrideProperty(window, 'WebSocket', GuardedWebSocket);
    } catch {
      // Ignore non-configurable WebSocket
    }
  }

  // 9b. Channel 6: window.open popup tracker/archive firewall (never touches Google/Firebase Auth or blank opener popups)
  if (typeof window.open === 'function') {
    const originalWindowOpen = window.open.bind(window);
    const isAuthOrSameOriginPopup = (rawTargetUrl: string): boolean => {
      const trimmed = rawTargetUrl.trim();
      if (!trimmed || trimmed.toLowerCase() === 'about:blank') {
        return true;
      }
      try {
        const parsed = new URL(trimmed, window.location.origin);
        if (parsed.origin === window.location.origin) {
          return true;
        }
        const host = parsed.hostname.toLowerCase();
        return (
          isGoogleServiceHostname(host) &&
          !AD_AND_ANALYTICS_TRACKER_DOMAIN_REGEX.test(host)
        );
      } catch {
        return false;
      }
    };

    const guardedWindowOpen = (
      url?: string | URL,
      target?: string,
      features?: string
    ): Window | null => {
      const urlStr = url ? (typeof url === 'string' ? url : url.toString()) : '';
      if (isAuthOrSameOriginPopup(urlStr)) {
        if (features !== undefined) {
          return originalWindowOpen(url, target, features);
        }
        if (target !== undefined) {
          return originalWindowOpen(url, target);
        }
        return originalWindowOpen(url);
      }
      if (isKnownTrackerUrl(urlStr)) {
        state.trackersBlocked += 1;
        recordBlockedEvent('Popup Rastreador/Arquivo Bloqueado', urlStr);
        notifyListeners();
        return null;
      }
      const cleaned = sanitizeOutboundUrl(urlStr);
      const relFeatures = features ? `${features},noopener,noreferrer` : 'noopener,noreferrer';
      return originalWindowOpen(cleaned || undefined, target, relFeatures);
    };
    safeOverrideProperty(window, 'open', guardedWindowOpen);
  }

  // 9c. Channel 7: WebRTC ICE/STUN/TURN IP-leak barrier
  const winRtc = window as unknown as {
    RTCPeerConnection?: typeof RTCPeerConnection;
  };
  if (typeof winRtc.RTCPeerConnection === 'function') {
    const OriginalRtc = winRtc.RTCPeerConnection;
    try {
      const GuardedRtc = function (
        this: RTCPeerConnection,
        config?: RTCConfiguration
      ) {
        const sanitizedConfig: RTCConfiguration = {
          ...(config || {}),
          iceServers: [],
        };
        if (config?.iceServers && config.iceServers.length > 0) {
          state.trackersBlocked += 1;
          recordBlockedEvent('WebRTC STUN/TURN Neutralizado', 'iceServers removidos');
          notifyListeners();
        }
        return new OriginalRtc(sanitizedConfig);
      } as unknown as typeof RTCPeerConnection;
      GuardedRtc.prototype = OriginalRtc.prototype;
      safeOverrideProperty(window, 'RTCPeerConnection', GuardedRtc);
    } catch {
      // Ignore non-configurable RTCPeerConnection
    }
  }

  // 10. Install runtime setter traps for Wayback / Wombat globals
  const archiveTrapSubscribers = new Set<(result: TrackingProtectionResult) => void>();
  const wombatTrapKeys = [
    '__wm',
    '_wb_wombat',
    '_WBWombat',
    'WB_wombat_Init',
    'Wombat',
    'wbinfo',
    '__WB_pmw',
    'archive_analytics',
  ] as const;

  for (const trapKey of wombatTrapKeys) {
    try {
      const own = Object.getOwnPropertyDescriptor(window, trapKey);
      if (own && own.configurable === false) continue;
      if ((window as unknown as Record<string, unknown>)[trapKey] !== undefined) continue;
      Object.defineProperty(window, trapKey, {
        configurable: true,
        enumerable: false,
        get() {
          return undefined;
        },
        set() {
          const blocked: TrackingProtectionResult = {
            allowed: false,
            reason: `${CHRONUS_DENIED_MESSAGE} (Tentativa de inicialização do Wayback Machine / Wombat JS bloqueada)`,
            layer: 'wombat-runtime-trap',
            checkedAt: Date.now(),
          };
          state.protectionStatus = blocked;
          state.trackersBlocked += 1;
          recordBlockedEvent('wombat-runtime-trap', trapKey);
          clearSensitivePortalSessionData();
          try {
            window.stop();
          } catch {
            // Ignore window.stop restrictions
          }
          notifyListeners();
          archiveTrapSubscribers.forEach((cb) => cb(blocked));
        },
      });
    } catch {
      // Ignore restricted window globals
    }
  }

  (window as unknown as Record<string, unknown>).__wzmArchiveTrapSubscribers = archiveTrapSubscribers;

  // 11. Evaluate environment protection immediately
  state.protectionStatus = evaluateTrackingProtection();
  if (!state.protectionStatus.allowed && state.protectionStatus.layer) {
    state.trackersBlocked += 1;
    recordBlockedEvent(
      state.protectionStatus.layer,
      state.protectionStatus.reason || CHRONUS_DENIED_MESSAGE
    );
    clearSensitivePortalSessionData();
    try {
      window.stop();
    } catch {
      // Ignore window.stop restrictions
    }
  }

  notifyListeners();
  return getAntiTrackingSnapshot();
}

export function reportServerTorBlock(
  reason?: string | null,
  layer = 'tor-exit-node-ip-shield'
): TrackingProtectionResult {
  const blocked: TrackingProtectionResult = {
    allowed: false,
    reason:
      reason ||
      `${CHRONUS_DENIED_MESSAGE} (Conexão via nó de saída Tor ou navegador anônimo bloqueada pelo servidor)`,
    layer,
    checkedAt: Date.now(),
  };
  state.protectionStatus = blocked;
  state.trackersBlocked += 1;
  recordBlockedEvent(layer, blocked.reason || CHRONUS_DENIED_MESSAGE);
  clearSensitivePortalSessionData();
  if (typeof window !== 'undefined') {
    try {
      window.stop();
    } catch {
      // Ignore window.stop restrictions
    }
  }
  notifyListeners();
  return blocked;
}

export function installAntiTrackingWatchers(
  onBlocked: (result: TrackingProtectionResult) => void
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const trapSet = (
    window as unknown as {
      __wzmArchiveTrapSubscribers?: Set<(result: TrackingProtectionResult) => void>;
    }
  ).__wzmArchiveTrapSubscribers;
  if (trapSet) {
    trapSet.add(onBlocked);
  }

  const triggerBlocked = (check: TrackingProtectionResult) => {
    clearSensitivePortalSessionData();
    try {
      window.stop();
    } catch {
      // Ignore window.stop restrictions
    }
    onBlocked(check);
  };

  const enforceNoIndexMeta = () => {
    if (document.body && !document.body.hasAttribute('data-nosnippet')) {
      document.body.setAttribute('data-nosnippet', '');
    }
    const head = document.head;
    if (!head) return;
    const ensureMeta = (name: string, content: string) => {
      let tag = head.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute('name', name);
        head.appendChild(tag);
      }
      if (tag.getAttribute('content') !== content) {
        tag.setAttribute('content', content);
      }
    };
    const strictRobots =
      'noindex, nofollow, noarchive, nosnippet, nocache, noimageindex, noimageai, noai, max-snippet:0, max-image-preview:none, max-video-preview:0';
    ensureMeta('robots', strictRobots);
    ensureMeta('googlebot', strictRobots);
    ensureMeta('google', 'notranslate, nopagereadaloud, nositelinkssearchbox');
  };

  const runPass = () => {
    enforceNoIndexMeta();
    if (document.body) {
      scrubTrackingDomNodes(document.body);
    }
    const check = evaluateTrackingProtection();
    state.protectionStatus = check;
    if (!check.allowed) {
      triggerBlocked(check);
    }
    notifyListeners();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runPass, { once: true });
  } else {
    runPass();
  }

  if (typeof MutationObserver === 'undefined') {
    return () => {
      trapSet?.delete(onBlocked);
    };
  }

  const observer = new MutationObserver((mutations) => {
    const prevHardened = state.linksHardened;
    const prevScrubbed = state.nodesScrubbed;

    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) {
            scrubTrackingDomNodes(node);
          }
        });
      } else if (m.type === 'attributes' && m.target instanceof HTMLAnchorElement) {
        hardenAnchorElement(m.target);
      }
    }

    const check = evaluateTrackingProtection();
    state.protectionStatus = check;
    if (!check.allowed) {
      triggerBlocked(check);
    }

    if (
      state.linksHardened !== prevHardened ||
      state.nodesScrubbed !== prevScrubbed ||
      !check.allowed
    ) {
      notifyListeners();
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'href', 'data', 'ping'],
  });

  return () => {
    trapSet?.delete(onBlocked);
    observer.disconnect();
  };
}

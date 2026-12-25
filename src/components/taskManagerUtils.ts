export type TaskManagerTab =
  | 'processes'
  | 'performance'
  | 'history'
  | 'startup'
  | 'users'
  | 'details'
  | 'services';

export type UpdateSpeedMs = 0 | 500 | 1500 | 4000;

export interface TaskManagerWindowEntry {
  id: string;
  title: string;
  iconKey: string;
  mode: string;
  url?: string;
  reloadNonce?: number;
  openedAt?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
}

export interface TaskManagerShortcutItem {
  id: string;
  title: string;
  url: string;
  iconKey: string;
  source?: string;
}

export interface TaskManagerAppOption {
  id: string;
  title: string;
  iconKey: string;
}

export interface WindowDomStats {
  found: boolean;
  domNodes: number;
  domSharePercent: number;
  iframeCount: number;
  interactiveCount: number;
  mediaCount: number;
  renderedWidth: number;
  renderedHeight: number;
}

export interface ProcessHistoryRecord {
  key: string;
  title: string;
  iconKey: string;
  mode: string;
  url?: string;
  openCount: number;
  activeSeconds: number;
  maxDomNodes: number;
  reloadCount: number;
  lastSeenAt: number;
  lastState: 'Ativo' | 'Minimizado' | 'Encerrado';
}

export interface StorageKeySummary {
  name: string;
  approxBytes: number;
}

export interface StorageAreaSummary {
  supported: boolean;
  count: number;
  approxBytes: number;
  keys: StorageKeySummary[];
}

export interface StorageInspection {
  local: StorageAreaSummary;
  session: StorageAreaSummary;
}

export interface NetworkInfoSnapshot {
  online: boolean;
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean | null;
}

export interface ResourceCategorySummary {
  initiatorType: string;
  count: number;
  transferBytes: number;
  decodedBytes: number;
  avgDurationMs: number;
}

export interface HardwareSnapshot {
  cores: number | null;
  deviceMemoryGb: number | null;
  screenRes: string;
  viewportRes: string;
  pixelRatio: number;
  language: string;
  timezone: string;
  platform: string;
}

const HISTORY_STORAGE_KEY = 'desktop_tm_session_history_v1';
const MAX_HISTORY_ENTRIES = 60;

export function getWindowModeLabel(mode: string): string {
  if (mode === 'task-manager') return 'Gerenciador';
  if (mode === 'live-updates') return 'Monitor Ao Vivo';
  if (mode.startsWith('app-')) return 'App Interno';
  return 'Iframe Web';
}

export function getWindowModeCategory(mode: string): 'internal' | 'iframe' | 'system' {
  if (mode === 'task-manager' || mode === 'live-updates') return 'system';
  if (mode.startsWith('app-')) return 'internal';
  return 'iframe';
}

export function getWindowProtocolLabel(url?: string): string {
  if (!url) return 'N/D';
  if (url.startsWith('internal://')) return 'Interno (OS)';
  if (url.startsWith('https://')) return 'HTTPS';
  if (url.startsWith('http://')) return 'HTTP';
  return 'Personalizado';
}

export function isExternalHttpUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

export function normalizeSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatUptime(openedAt?: number, nowMs = Date.now()): string {
  if (!openedAt || !Number.isFinite(openedAt)) return 'Sessão atual';
  const elapsedSec = Math.max(0, Math.floor((nowMs - openedAt) / 1000));
  return formatDurationSeconds(elapsedSec);
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSec / 3600);
  const minutes = Math.floor((safeSec % 3600) / 60);
  const seconds = safeSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

export function findWindowElement(windowId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(windowId)
      : windowId.replace(/["\\]/g, '\\$&');
  return document.querySelector<HTMLElement>(`[data-window-id="${escaped}"]`);
}

export function measureWindowDomStats(windowId: string, totalDomNodes: number): WindowDomStats {
  const el = findWindowElement(windowId);
  if (!el) {
    return {
      found: false,
      domNodes: 0,
      domSharePercent: 0,
      iframeCount: 0,
      interactiveCount: 0,
      mediaCount: 0,
      renderedWidth: 0,
      renderedHeight: 0,
    };
  }
  const domNodes = el.querySelectorAll('*').length + 1;
  const iframeCount = el.querySelectorAll('iframe').length;
  const interactiveCount = el.querySelectorAll('button, a, input, select, textarea').length;
  const mediaCount = el.querySelectorAll('img, svg, canvas, video').length;
  const rect = el.getBoundingClientRect();
  const domSharePercent =
    totalDomNodes > 0 ? Math.min(100, Math.round((domNodes / totalDomNodes) * 1000) / 10) : 0;
  return {
    found: true,
    domNodes,
    domSharePercent,
    iframeCount,
    interactiveCount,
    mediaCount,
    renderedWidth: Math.round(rect.width),
    renderedHeight: Math.round(rect.height),
  };
}

function inspectStorageArea(storage: Storage | null): StorageAreaSummary {
  if (!storage) {
    return { supported: false, count: 0, approxBytes: 0, keys: [] };
  }
  try {
    const keys: StorageKeySummary[] = [];
    let totalBytes = 0;
    for (let i = 0; i < storage.length; i += 1) {
      const name = storage.key(i);
      if (!name) continue;
      const value = storage.getItem(name) ?? '';
      const approxBytes = (name.length + value.length) * 2;
      totalBytes += approxBytes;
      keys.push({ name, approxBytes });
    }
    keys.sort((a, b) => b.approxBytes - a.approxBytes);
    return {
      supported: true,
      count: keys.length,
      approxBytes: totalBytes,
      keys: keys.slice(0, 25),
    };
  } catch {
    return { supported: false, count: 0, approxBytes: 0, keys: [] };
  }
}

export function measureStorageUsage(): StorageInspection {
  if (typeof window === 'undefined') {
    const empty: StorageAreaSummary = { supported: false, count: 0, approxBytes: 0, keys: [] };
    return { local: empty, session: empty };
  }
  let local: Storage | null = null;
  let session: Storage | null = null;
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  return {
    local: inspectStorageArea(local),
    session: inspectStorageArea(session),
  };
}

export function readNetworkSnapshot(): NetworkInfoSnapshot {
  if (typeof navigator === 'undefined') {
    return {
      online: true,
      effectiveType: null,
      downlinkMbps: null,
      rttMs: null,
      saveData: null,
    };
  }
  const nav = navigator as Navigator & {
    connection?: {
      effectiveType?: string;
      downlink?: number;
      rtt?: number;
      saveData?: boolean;
    };
  };
  const conn = nav.connection;
  return {
    online: navigator.onLine,
    effectiveType: typeof conn?.effectiveType === 'string' ? conn.effectiveType : null,
    downlinkMbps: typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : null,
    rttMs: typeof conn?.rtt === 'number' && Number.isFinite(conn.rtt) ? conn.rtt : null,
    saveData: typeof conn?.saveData === 'boolean' ? conn.saveData : null,
  };
}

export function summarizePerformanceResources(): {
  totalCount: number;
  totalTransferBytes: number;
  totalDecodedBytes: number;
  categories: ResourceCategorySummary[];
} {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return { totalCount: 0, totalTransferBytes: 0, totalDecodedBytes: 0, categories: [] };
  }
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  const map = new Map<
    string,
    { count: number; transferBytes: number; decodedBytes: number; totalDuration: number }
  >();
  let totalTransferBytes = 0;
  let totalDecodedBytes = 0;

  for (const entry of entries) {
    const type = entry.initiatorType || 'other';
    const transfer = typeof entry.transferSize === 'number' && entry.transferSize > 0 ? entry.transferSize : 0;
    const decoded =
      typeof entry.decodedBodySize === 'number' && entry.decodedBodySize > 0 ? entry.decodedBodySize : 0;
    const duration = typeof entry.duration === 'number' && entry.duration > 0 ? entry.duration : 0;

    totalTransferBytes += transfer;
    totalDecodedBytes += decoded;

    const existing = map.get(type) ?? {
      count: 0,
      transferBytes: 0,
      decodedBytes: 0,
      totalDuration: 0,
    };
    existing.count += 1;
    existing.transferBytes += transfer;
    existing.decodedBytes += decoded;
    existing.totalDuration += duration;
    map.set(type, existing);
  }

  const categories: ResourceCategorySummary[] = Array.from(map.entries())
    .map(([initiatorType, agg]) => ({
      initiatorType,
      count: agg.count,
      transferBytes: agg.transferBytes,
      decodedBytes: agg.decodedBytes,
      avgDurationMs: agg.count > 0 ? Math.round(agg.totalDuration / agg.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCount: entries.length,
    totalTransferBytes,
    totalDecodedBytes,
    categories,
  };
}

export function readHardwareSnapshot(): HardwareSnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      cores: null,
      deviceMemoryGb: null,
      screenRes: 'N/D',
      viewportRes: 'N/D',
      pixelRatio: 1,
      language: 'pt-BR',
      timezone: 'UTC',
      platform: 'Navegador',
    };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { platform?: string };
  };
  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }
  return {
    cores:
      typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0
        ? navigator.hardwareConcurrency
        : null,
    deviceMemoryGb:
      typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
        ? nav.deviceMemory
        : null,
    screenRes: `${window.screen.width}×${window.screen.height}`,
    viewportRes: `${window.innerWidth}×${window.innerHeight}`,
    pixelRatio: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    language: navigator.language || 'pt-BR',
    timezone,
    platform: nav.userAgentData?.platform || navigator.platform || 'Navegador',
  };
}

export function loadSessionHistory(): Record<string, ProcessHistoryRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, ProcessHistoryRecord>;
  } catch {
    return {};
  }
}

export function saveSessionHistory(history: Record<string, ProcessHistoryRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(history)
      .sort((a, b) => b[1].lastSeenAt - a[1].lastSeenAt)
      .slice(0, MAX_HISTORY_ENTRIES);
    const trimmed = Object.fromEntries(entries);
    window.sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota or privacy restrictions
  }
}

export function clearSessionHistoryStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function buildSparklinePaths(
  samples: number[],
  width: number,
  height: number,
  maxValue?: number
): { linePath: string; areaPath: string; maxUsed: number } {
  const safeMax = Math.max(
    1,
    typeof maxValue === 'number' && maxValue > 0 ? maxValue : Math.max(...samples, 1) * 1.15
  );
  if (samples.length === 0) {
    return { linePath: '', areaPath: '', maxUsed: safeMax };
  }
  const padded = samples.length === 1 ? [samples[0], samples[0]] : samples;
  const stepX = width / Math.max(1, padded.length - 1);
  const points = padded.map((val, idx) => {
    const x = Math.round(idx * stepX * 10) / 10;
    const clamped = Math.max(0, Math.min(safeMax, val));
    const y = Math.round((height - (clamped / safeMax) * (height - 4) - 2) * 10) / 10;
    return { x, y };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const last = points[points.length - 1];
  const areaPath = `${linePath} L ${last.x} ${height} L 0 ${height} Z`;
  return { linePath, areaPath, maxUsed: safeMax };
}

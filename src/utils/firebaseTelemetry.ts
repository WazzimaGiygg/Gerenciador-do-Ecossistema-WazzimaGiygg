const encoder = new TextEncoder();

export interface SessionTelemetry {
  dateKey: string;
  reads: number;
  writes: number;
  deletes: number;
  realtimePushes: number;
  bytesRead: number;
  bytesWritten: number;
}

export interface BrowserMemoryInfo {
  supported: boolean;
  usedJSHeapBytes: number | null;
  totalJSHeapBytes: number | null;
  heapLimitBytes: number | null;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeJsonBytes(value: unknown): number {
  try {
    const serialized = JSON.stringify(value, (_key, val) => {
      if (val && typeof val === 'object' && typeof val.toDate === 'function') {
        return val.toDate().toISOString();
      }
      return val;
    });
    return encoder.encode(serialized || '').length;
  } catch {
    return 0;
  }
}

/**
 * Estimates Firestore stored document size in bytes:
 * 32-byte record header + UTF-8 document path overhead + serialized field payload.
 */
export function computeFirestoreDocBytes(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>
): number {
  const pathBytes = encoder.encode(`${collectionName}/${docId}`).length + 16;
  const payloadBytes = computeJsonBytes(data);
  return 32 + pathBytes + payloadBytes;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(3)} GB`;
}

export function readBrowserMemory(): BrowserMemoryInfo {
  const perf = performance as Performance & {
    memory?: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
      jsHeapSizeLimit: number;
    };
  };
  if (perf && perf.memory) {
    return {
      supported: true,
      usedJSHeapBytes: perf.memory.usedJSHeapSize,
      totalJSHeapBytes: perf.memory.totalJSHeapSize,
      heapLimitBytes: perf.memory.jsHeapSizeLimit,
    };
  }
  return {
    supported: false,
    usedJSHeapBytes: null,
    totalJSHeapBytes: null,
    heapLimitBytes: null,
  };
}

const STORAGE_KEY_PREFIX = 'central_updates_telemetry_';

export function loadDailySessionTelemetry(): SessionTelemetry {
  const dateKey = getTodayDateKey();
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${dateKey}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SessionTelemetry>;
      return {
        dateKey,
        reads: Number(parsed.reads) || 0,
        writes: Number(parsed.writes) || 0,
        deletes: Number(parsed.deletes) || 0,
        realtimePushes: Number(parsed.realtimePushes) || 0,
        bytesRead: Number(parsed.bytesRead) || 0,
        bytesWritten: Number(parsed.bytesWritten) || 0,
      };
    }
  } catch {
    // Ignore localStorage parse errors
  }
  return {
    dateKey,
    reads: 0,
    writes: 0,
    deletes: 0,
    realtimePushes: 0,
    bytesRead: 0,
    bytesWritten: 0,
  };
}

export function saveDailySessionTelemetry(telemetry: SessionTelemetry): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${telemetry.dateKey}`, JSON.stringify(telemetry));
  } catch {
    // Ignore storage quota errors
  }
}

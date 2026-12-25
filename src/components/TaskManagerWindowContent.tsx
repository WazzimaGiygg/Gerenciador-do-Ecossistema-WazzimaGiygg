import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Gauge,
  HardDrive,
  History,
  Info,
  Layers,
  List,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Square,
  Trash2,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { BrowserMemoryInfo, formatBytes, readBrowserMemory } from '../utils/firebaseTelemetry';
import {
  buildSparklinePaths,
  clearSessionHistoryStorage,
  formatDurationSeconds,
  formatUptime,
  getWindowModeCategory,
  getWindowModeLabel,
  getWindowProtocolLabel,
  HardwareSnapshot,
  isExternalHttpUrl,
  loadSessionHistory,
  measureStorageUsage,
  measureWindowDomStats,
  NetworkInfoSnapshot,
  normalizeSafeHttpUrl,
  ProcessHistoryRecord,
  readHardwareSnapshot,
  readNetworkSnapshot,
  saveSessionHistory,
  StorageInspection,
  summarizePerformanceResources,
  TaskManagerAppOption,
  TaskManagerShortcutItem,
  TaskManagerTab,
  TaskManagerWindowEntry,
  UpdateSpeedMs,
  WindowDomStats,
} from './taskManagerUtils';

export const MEMORY_WARNING_THRESHOLD_MB = 200;
export const MEMORY_WARNING_THRESHOLD_BYTES = MEMORY_WARNING_THRESHOLD_MB * 1024 * 1024;
export const WINDOW_STACK_WARN_LIMIT = 6;
export const WINDOW_STACK_OVERFLOW_LIMIT = 8;

const MAX_HISTORY_SAMPLES = 40;

export interface StackOverflowAlertInfo {
  message: string;
  detectedAt: Date;
}

export type { TaskManagerWindowEntry };

interface TaskManagerWindowContentProps {
  windows: TaskManagerWindowEntry[];
  activeWindowId: string | null;
  updatesCount: number;
  projectsCount: number;
  shortcutsCount: number;
  shortcuts?: TaskManagerShortcutItem[];
  availableApps?: TaskManagerAppOption[];
  activeThemeName?: string;
  userDisplayName?: string;
  userEmail?: string | null;
  isAuthenticated?: boolean;
  isAdmin?: boolean;
  stackErrorAlert?: StackOverflowAlertInfo | null;
  onDismissStackError?: () => void;
  renderWindowIcon: (iconKey: string, className?: string) => React.ReactNode;
  onFocusWindow: (windowId: string) => void;
  onMinimizeWindow: (windowId: string) => void;
  onToggleMaximizeWindow: (windowId: string) => void;
  onReloadWindow?: (windowId: string) => void;
  onCloseWindow: (windowId: string) => void;
  onMinimizeAll: () => void;
  onCloseOtherWindows: () => void;
  onOpenInternalApp?: (appId: string) => void;
  onOpenUrl?: (title: string, url: string, iconKey?: string) => void;
}

interface ProcessRowMenuState {
  windowId: string;
  x: number;
  y: number;
}

type PropertiesTab = 'geral' | 'recursos';
type PerfMetricKey = 'memory' | 'fps' | 'dom' | 'network';
type ProcessFilterType = 'all' | 'internal' | 'iframe' | 'system';
type ProcessSortKey = 'title' | 'type' | 'state' | 'dom' | 'zIndex' | 'size';

interface SparklineSvgProps {
  samples: number[];
  stroke: string;
  fill: string;
  maxValue?: number;
  height?: number;
  showGrid?: boolean;
}

const SparklineSvg: React.FC<SparklineSvgProps> = ({
  samples,
  stroke,
  fill,
  maxValue,
  height = 42,
  showGrid = false,
}) => {
  const width = 240;
  const { linePath, areaPath } = useMemo(
    () => buildSparklinePaths(samples, width, height, maxValue),
    [height, maxValue, samples]
  );

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full h-full block"
      aria-hidden="true"
    >
      {showGrid && (
        <g stroke="#e2e8f0" strokeWidth="1">
          <line x1="0" y1={height * 0.25} x2={width} y2={height * 0.25} />
          <line x1="0" y1={height * 0.5} x2={width} y2={height * 0.5} />
          <line x1="0" y1={height * 0.75} x2={width} y2={height * 0.75} />
          <line x1={width * 0.25} y1="0" x2={width * 0.25} y2={height} />
          <line x1={width * 0.5} y1="0" x2={width * 0.5} y2={height} />
          <line x1={width * 0.75} y1="0" x2={width * 0.75} y2={height} />
        </g>
      )}
      {areaPath && <path d={areaPath} fill={fill} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth={showGrid ? '2' : '1.75'}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const TaskManagerWindowContent: React.FC<TaskManagerWindowContentProps> = ({
  windows,
  activeWindowId,
  updatesCount,
  projectsCount,
  shortcutsCount,
  shortcuts = [],
  availableApps = [],
  activeThemeName = 'Padrão',
  userDisplayName = 'Visitante',
  userEmail = null,
  isAuthenticated = false,
  isAdmin = false,
  stackErrorAlert = null,
  onDismissStackError,
  renderWindowIcon,
  onFocusWindow,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onReloadWindow,
  onCloseWindow,
  onMinimizeAll,
  onCloseOtherWindows,
  onOpenInternalApp,
  onOpenUrl,
}) => {
  const [activeTab, setActiveTab] = useState<TaskManagerTab>('processes');
  const [perfMetric, setPerfMetric] = useState<PerfMetricKey>('memory');
  const [updateSpeedMs, setUpdateSpeedMs] = useState<UpdateSpeedMs>(1500);
  const [browserMemory, setBrowserMemory] = useState<BrowserMemoryInfo>(() => readBrowserMemory());
  const [domNodesCount, setDomNodesCount] = useState<number>(() =>
    typeof document !== 'undefined' ? document.querySelectorAll('*').length : 0
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoSnapshot>(() => readNetworkSnapshot());
  const [storageInfo, setStorageInfo] = useState<StorageInspection>(() => measureStorageUsage());
  const [resourceSummary, setResourceSummary] = useState(() => summarizePerformanceResources());
  const [hardwareInfo, setHardwareInfo] = useState<HardwareSnapshot>(() => readHardwareSnapshot());
  const [swStatus, setSwStatus] = useState<string>('Verificando...');

  // Live FPS / frame-time telemetry
  const [fpsValue, setFpsValue] = useState<number>(60);
  const [avgFrameMs, setAvgFrameMs] = useState<number>(16.6);
  const [maxSpikeMs, setMaxSpikeMs] = useState<number>(16.6);
  const lastFpsRef = useRef<number>(60);
  const frameStatsRef = useRef<{ frames: number; totalMs: number; maxMs: number; lastTs: number }>({
    frames: 0,
    totalMs: 0,
    maxMs: 0,
    lastTs: 0,
  });

  // Historical sparkline series
  const [memorySeries, setMemorySeries] = useState<number[]>([]);
  const [domSeries, setDomSeries] = useState<number[]>([]);
  const [fpsSeries, setFpsSeries] = useState<number[]>([]);
  const [networkCountSeries, setNetworkCountSeries] = useState<number[]>([]);

  // Per-window DOM cache updated on refresh tick
  const [windowDomMap, setWindowDomMap] = useState<Record<string, WindowDomStats>>({});

  // Process filters & sorting
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterType, setFilterType] = useState<ProcessFilterType>('all');
  const [sortKey, setSortKey] = useState<ProcessSortKey>('zIndex');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Session App History
  const [historyMap, setHistoryMap] = useState<Record<string, ProcessHistoryRecord>>(() =>
    loadSessionHistory()
  );
  const seenWindowIdsRef = useRef<Set<string>>(new Set());
  const lastHistoryTickRef = useRef<number>(Date.now());
  const windowsRef = useRef<TaskManagerWindowEntry[]>(windows);
  windowsRef.current = windows;

  // Users / Services expand state
  const [userExpanded, setUserExpanded] = useState<boolean>(true);
  const [storageExpanded, setStorageExpanded] = useState<'local' | 'session' | null>(null);

  // Run New Task dialog
  const [runTaskOpen, setRunTaskOpen] = useState<boolean>(false);
  const [runTaskUrl, setRunTaskUrl] = useState<string>('');
  const [runTaskTitle, setRunTaskTitle] = useState<string>('');
  const [runTaskError, setRunTaskError] = useState<string | null>(null);

  // Process Properties dialog & Row Context Menu
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [propertiesTab, setPropertiesTab] = useState<PropertiesTab>('geral');
  const [rowMenu, setRowMenu] = useState<ProcessRowMenuState | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const rowMenuRef = useRef<HTMLDivElement | null>(null);

  // Measure real FPS & frame times smoothly via rAF
  useEffect(() => {
    if (typeof window === 'undefined' || updateSpeedMs === 0) return;
    let rafId = 0;
    const loop = (ts: number) => {
      const stats = frameStatsRef.current;
      if (stats.lastTs > 0) {
        const dt = ts - stats.lastTs;
        if (dt > 0 && dt < 2000) {
          stats.frames += 1;
          stats.totalMs += dt;
          if (dt > stats.maxMs) stats.maxMs = dt;
        }
      }
      stats.lastTs = ts;
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      frameStatsRef.current.lastTs = 0;
    };
  }, [updateSpeedMs]);

  // Check Service Worker support / active registrations once
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      setSwStatus('Não suportado');
      return;
    }
    let mounted = true;
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        if (!mounted) return;
        setSwStatus(regs.length > 0 ? `Ativo (${regs.length} registro(s))` : 'Nenhum registrado');
      })
      .catch(() => {
        if (mounted) setSwStatus('Restrito');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const refreshMetrics = useCallback(() => {
    const nextMem = readBrowserMemory();
    const nextDom = typeof document !== 'undefined' ? document.querySelectorAll('*').length : 0;
    const nextNet = readNetworkSnapshot();
    const nextResources = summarizePerformanceResources();
    const nextStorage = measureStorageUsage();
    const nextHw = readHardwareSnapshot();
    const nowMs = Date.now();

    // Flush rAF FPS stats
    const fStats = frameStatsRef.current;
    let computedFps = lastFpsRef.current;
    if (fStats.frames > 0 && fStats.totalMs > 0) {
      const avg = fStats.totalMs / fStats.frames;
      computedFps = Math.min(240, Math.max(1, Math.round(1000 / avg)));
      lastFpsRef.current = computedFps;
      setFpsValue(computedFps);
      setAvgFrameMs(Math.round(avg * 10) / 10);
      setMaxSpikeMs(Math.round(fStats.maxMs * 10) / 10);
      fStats.frames = 0;
      fStats.totalMs = 0;
      fStats.maxMs = 0;
    }

    // Measure per-window DOM
    const currentWins = windowsRef.current;
    const nextDomMap: Record<string, WindowDomStats> = {};
    for (const w of currentWins) {
      nextDomMap[w.id] = measureWindowDomStats(w.id, nextDom);
    }

    setBrowserMemory(nextMem);
    setDomNodesCount(nextDom);
    setNetworkInfo(nextNet);
    setResourceSummary(nextResources);
    setStorageInfo(nextStorage);
    setHardwareInfo(nextHw);
    setWindowDomMap(nextDomMap);
    setLastUpdatedAt(new Date(nowMs));

    const usedMb =
      nextMem.supported && nextMem.usedJSHeapBytes !== null
        ? Math.round((nextMem.usedJSHeapBytes / (1024 * 1024)) * 10) / 10
        : 0;
    setMemorySeries((prev) => [...prev.slice(-(MAX_HISTORY_SAMPLES - 1)), usedMb]);
    setDomSeries((prev) => [...prev.slice(-(MAX_HISTORY_SAMPLES - 1)), nextDom]);
    setFpsSeries((prev) => [...prev.slice(-(MAX_HISTORY_SAMPLES - 1)), computedFps]);
    setNetworkCountSeries((prev) => [
      ...prev.slice(-(MAX_HISTORY_SAMPLES - 1)),
      nextResources.totalCount,
    ]);

    // Update session App History
    const deltaSec = Math.min(
      15,
      Math.max(0, (nowMs - lastHistoryTickRef.current) / 1000)
    );
    lastHistoryTickRef.current = nowMs;

    setHistoryMap((prev) => {
      const next: Record<string, ProcessHistoryRecord> = { ...prev };
      const openKeys = new Set<string>();

      for (const w of currentWins) {
        const key = `${w.mode}:${w.url || w.title}`;
        openKeys.add(key);
        const existing = next[key];
        const isNewInstance = !seenWindowIdsRef.current.has(w.id);
        if (isNewInstance) {
          seenWindowIdsRef.current.add(w.id);
        }
        const winDom = nextDomMap[w.id]?.domNodes ?? 0;
        const nextState: ProcessHistoryRecord['lastState'] = w.minimized
          ? 'Minimizado'
          : 'Ativo';
        next[key] = {
          key,
          title: w.title,
          iconKey: w.iconKey,
          mode: w.mode,
          url: w.url,
          openCount: (existing?.openCount ?? 0) + (isNewInstance ? 1 : 0),
          activeSeconds: (existing?.activeSeconds ?? 0) + (w.minimized ? 0 : deltaSec),
          maxDomNodes: Math.max(existing?.maxDomNodes ?? 0, winDom),
          reloadCount: Math.max(existing?.reloadCount ?? 0, w.reloadNonce ?? 0),
          lastSeenAt: nowMs,
          lastState: nextState,
        };
      }

      for (const key of Object.keys(next)) {
        if (!openKeys.has(key) && next[key].lastState !== 'Encerrado') {
          next[key] = { ...next[key], lastState: 'Encerrado' };
        }
      }

      saveSessionHistory(next);
      return next;
    });
  }, []);

  // Initial seed sample & live polling interval controlled by updateSpeedMs
  useEffect(() => {
    refreshMetrics();
  }, [refreshMetrics]);

  useEffect(() => {
    if (updateSpeedMs === 0) return;
    const timer = window.setInterval(refreshMetrics, updateSpeedMs);
    return () => window.clearInterval(timer);
  }, [refreshMetrics, updateSpeedMs]);

  const copyToClipboard = useCallback(async (value: string, fieldKey: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedField(fieldKey);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      setCopiedField(null);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const openProcessProperties = useCallback(
    (windowId: string) => {
      setRowMenu(null);
      setPropertiesTab('geral');
      setSelectedProcessId(windowId);
      refreshMetrics();
    },
    [refreshMetrics]
  );

  const handleRowContextMenu = useCallback(
    (e: React.MouseEvent<HTMLTableRowElement>, windowId: string) => {
      e.preventDefault();
      e.stopPropagation();
      const menuWidth = 228;
      const menuHeight = 290;
      const maxX = Math.max(8, window.innerWidth - menuWidth - 8);
      const maxY = Math.max(8, window.innerHeight - menuHeight - 8);
      setRowMenu({
        windowId,
        x: Math.min(e.clientX, maxX),
        y: Math.min(e.clientY, maxY),
      });
    },
    []
  );

  useEffect(() => {
    if (!rowMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rowMenuRef.current && rowMenuRef.current.contains(e.target as Node)) return;
      setRowMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRowMenu(null);
    };
    const handleScroll = () => setRowMenu(null);
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [rowMenu]);

  useEffect(() => {
    if (!selectedProcessId && !runTaskOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (runTaskOpen) setRunTaskOpen(false);
        else setSelectedProcessId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runTaskOpen, selectedProcessId]);

  const handleSortClick = useCallback(
    (key: ProcessSortKey) => {
      if (sortKey === key) {
        setSortAsc((prev) => !prev);
      } else {
        setSortKey(key);
        setSortAsc(key === 'title' || key === 'type' || key === 'state');
      }
    },
    [sortKey]
  );

  const sortedByZIndex = useMemo(
    () => [...windows].sort((a, b) => b.zIndex - a.zIndex),
    [windows]
  );

  const filteredAndSortedWindows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = windows.filter((w) => {
      if (filterType !== 'all' && getWindowModeCategory(w.mode) !== filterType) {
        return false;
      }
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        getWindowModeLabel(w.mode).toLowerCase().includes(q) ||
        (w.url ?? '').toLowerCase().includes(q)
      );
    });

    const getStateScore = (w: TaskManagerWindowEntry) => {
      if (w.minimized) return 2;
      if (activeWindowId === w.id) return 0;
      return 1;
    };

    return list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'title':
          cmp = a.title.localeCompare(b.title, 'pt-BR');
          break;
        case 'type':
          cmp = getWindowModeLabel(a.mode).localeCompare(getWindowModeLabel(b.mode), 'pt-BR');
          break;
        case 'state':
          cmp = getStateScore(a) - getStateScore(b);
          break;
        case 'dom':
          cmp = (windowDomMap[a.id]?.domNodes ?? 0) - (windowDomMap[b.id]?.domNodes ?? 0);
          break;
        case 'size':
          cmp = a.width * a.height - b.width * b.height;
          break;
        case 'zIndex':
        default:
          cmp = a.zIndex - b.zIndex;
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [activeWindowId, filterType, searchQuery, sortAsc, sortKey, windowDomMap, windows]);

  const historyList = useMemo(
    () => Object.values(historyMap).sort((a, b) => b.lastSeenAt - a.lastSeenAt),
    [historyMap]
  );

  const selectedProcess = useMemo(
    () => (selectedProcessId ? windows.find((w) => w.id === selectedProcessId) ?? null : null),
    [selectedProcessId, windows]
  );

  const rowMenuProcess = useMemo(
    () => (rowMenu ? windows.find((w) => w.id === rowMenu.windowId) ?? null : null),
    [rowMenu, windows]
  );

  useEffect(() => {
    if (selectedProcessId && !selectedProcess) {
      setSelectedProcessId(null);
    }
  }, [selectedProcess, selectedProcessId]);

  useEffect(() => {
    if (rowMenu && !rowMenuProcess) {
      setRowMenu(null);
    }
  }, [rowMenu, rowMenuProcess]);

  const selectedProcessRank = useMemo(() => {
    if (!selectedProcess) return 0;
    const idx = sortedByZIndex.findIndex((w) => w.id === selectedProcess.id);
    return idx >= 0 ? idx + 1 : 0;
  }, [selectedProcess, sortedByZIndex]);

  const selectedProcessDomStats = useMemo<WindowDomStats | null>(() => {
    if (!selectedProcess) return null;
    void lastUpdatedAt;
    void selectedProcess.width;
    void selectedProcess.height;
    void selectedProcess.maximized;
    void selectedProcess.minimized;
    return measureWindowDomStats(selectedProcess.id, domNodesCount);
  }, [domNodesCount, lastUpdatedAt, selectedProcess]);

  const visibleCount = windows.filter((w) => !w.minimized).length;
  const minimizedCount = windows.filter((w) => w.minimized).length;
  const otherWindowsCount = windows.filter((w) => w.mode !== 'task-manager').length;
  const maxZIndex = windows.reduce((max, w) => Math.max(max, w.zIndex), 0);

  const totalOpenWindowDom = useMemo(
    () =>
      Object.values(windowDomMap).reduce((sum, st) => sum + (st.found ? st.domNodes : 0), 0),
    [windowDomMap]
  );

  const usedBytes = browserMemory.usedJSHeapBytes ?? 0;
  const totalBytes = browserMemory.totalJSHeapBytes ?? 0;
  const limitBytes = browserMemory.heapLimitBytes ?? 0;
  const isMemoryExcessive =
    browserMemory.supported &&
    browserMemory.usedJSHeapBytes !== null &&
    browserMemory.usedJSHeapBytes > MEMORY_WARNING_THRESHOLD_BYTES;

  const isWindowStackCritical =
    windows.length >= WINDOW_STACK_OVERFLOW_LIMIT || Boolean(stackErrorAlert);
  const isWindowStackWarn =
    !isWindowStackCritical && windows.length >= WINDOW_STACK_WARN_LIMIT;

  const limitPercent =
    browserMemory.supported && limitBytes > 0
      ? Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10)
      : 0;
  const allocatedPercent =
    browserMemory.supported && totalBytes > 0
      ? Math.min(100, Math.round((usedBytes / totalBytes) * 1000) / 10)
      : 0;

  const memLimitMb =
    browserMemory.supported && limitBytes > 0
      ? Math.max(64, Math.round(limitBytes / (1024 * 1024)))
      : 256;

  const barColorClass =
    isMemoryExcessive || limitPercent >= 80
      ? 'bg-rose-600'
      : limitPercent >= 55
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  const handleExportReport = useCallback(() => {
    const payload = {
      generatedAt: new Date().toISOString(),
      theme: activeThemeName,
      updateSpeedMs,
      memory: {
        supported: browserMemory.supported,
        usedJSHeapBytes: browserMemory.usedJSHeapBytes,
        totalJSHeapBytes: browserMemory.totalJSHeapBytes,
        heapLimitBytes: browserMemory.heapLimitBytes,
      },
      domNodesTotal: domNodesCount,
      fps: fpsValue,
      avgFrameMs,
      maxSpikeMs,
      network: networkInfo,
      resources: resourceSummary,
      storageBytesOnly: {
        localStorageCount: storageInfo.local.count,
        localStorageApproxBytes: storageInfo.local.approxBytes,
        sessionStorageCount: storageInfo.session.count,
        sessionStorageApproxBytes: storageInfo.session.approxBytes,
      },
      hardware: hardwareInfo,
      processes: windows.map((w) => ({
        id: w.id,
        title: w.title,
        mode: w.mode,
        minimized: w.minimized,
        maximized: w.maximized,
        zIndex: w.zIndex,
        width: Math.round(w.width),
        height: Math.round(w.height),
        reloadNonce: w.reloadNonce ?? 0,
        domNodes: windowDomMap[w.id]?.domNodes ?? 0,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gerenciador-tarefas-relatorio-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [
    activeThemeName,
    avgFrameMs,
    browserMemory,
    domNodesCount,
    fpsValue,
    hardwareInfo,
    maxSpikeMs,
    networkInfo,
    resourceSummary,
    storageInfo,
    updateSpeedMs,
    windowDomMap,
    windows,
  ]);

  const handleRunCustomUrl = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!onOpenUrl) return;
      const safe = normalizeSafeHttpUrl(runTaskUrl);
      if (!safe) {
        setRunTaskError('Informe um endereço http:// ou https:// válido (ex.: https://wikipedia.org).');
        return;
      }
      let title = runTaskTitle.trim();
      if (!title) {
        try {
          title = new URL(safe).hostname;
        } catch {
          title = 'Nova Janela Web';
        }
      }
      setRunTaskError(null);
      setRunTaskUrl('');
      setRunTaskTitle('');
      setRunTaskOpen(false);
      onOpenUrl(title, safe, 'globe');
    },
    [onOpenUrl, runTaskTitle, runTaskUrl]
  );

  const handleClearHistory = useCallback(() => {
    clearSessionHistoryStorage();
    seenWindowIdsRef.current.clear();
    setHistoryMap({});
  }, []);

  const renderSortIcon = (key: ProcessSortKey) => {
    if (sortKey !== key) return null;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ml-0.5 text-sky-700" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-0.5 text-sky-700" />
    );
  };

  const navItems: Array<{ id: TaskManagerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'processes',
      label: 'Processos',
      icon: <Layers className="w-4 h-4 shrink-0" />,
      badge: windows.length,
    },
    {
      id: 'performance',
      label: 'Desempenho',
      icon: <Gauge className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'history',
      label: 'Histórico',
      icon: <History className="w-4 h-4 shrink-0" />,
      badge: historyList.length > 0 ? historyList.length : undefined,
    },
    {
      id: 'startup',
      label: 'Inicialização',
      icon: <Rocket className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'users',
      label: 'Usuários',
      icon: <User className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'details',
      label: 'Detalhes',
      icon: <List className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'services',
      label: 'Serviços',
      icon: <Server className="w-4 h-4 shrink-0" />,
    },
  ];

  const canLaunchNewTask = Boolean(onOpenInternalApp || onOpenUrl);

  return (
    <div className="flex flex-col gap-3">
      {/* Top Command Bar (Windows Task Manager style) */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Gerenciador de Tarefas
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                  updateSpeedMs === 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {updateSpeedMs === 0 ? (
                  <>
                    <Pause className="w-2.5 h-2.5" />
                    <span>Pausado</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    <span>Ao vivo</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {windows.length} processo(s) · {domNodesCount.toLocaleString('pt-BR')} nós DOM ·{' '}
              Atualizado {lastUpdatedAt.toLocaleTimeString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {canLaunchNewTask && (
            <button
              type="button"
              onClick={() => {
                setRunTaskError(null);
                setRunTaskOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Executar nova tarefa</span>
            </button>
          )}

          <label className="inline-flex items-center gap-1 h-8 px-2 text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg">
            <span>Taxa:</span>
            <select
              aria-label="Velocidade de atualização"
              value={updateSpeedMs}
              onChange={(e) => setUpdateSpeedMs(Number(e.target.value) as UpdateSpeedMs)}
              className="bg-transparent text-slate-900 font-semibold focus:outline-none cursor-pointer"
            >
              <option value={500}>Alta (0,5s)</option>
              <option value={1500}>Normal (1,5s)</option>
              <option value={4000}>Baixa (4s)</option>
              <option value={0}>Pausada</option>
            </select>
          </label>

          <button
            type="button"
            onClick={refreshMetrics}
            title="Atualizar métricas agora"
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          <button
            type="button"
            onClick={handleExportReport}
            title="Exportar relatório JSON de diagnóstico"
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exportar</span>
          </button>
        </div>
      </div>

      {/* System Warnings */}
      {isMemoryExcessive && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-300 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-rose-950"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-rose-900">
                Aviso de uso excessivo de memória ({formatBytes(usedBytes)} &gt; {MEMORY_WARNING_THRESHOLD_MB} MB)
              </p>
              <p className="text-rose-800 leading-relaxed">
                O consumo de memória JavaScript ultrapassou o limite recomendado. Encerre janelas não utilizadas para reduzir a carga.
              </p>
            </div>
          </div>
          {otherWindowsCount > 0 && (
            <button
              type="button"
              onClick={onCloseOtherWindows}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Encerrar outras</span>
            </button>
          )}
        </div>
      )}

      {(isWindowStackCritical || isWindowStackWarn) && (
        <div
          role="alert"
          className={`border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
            isWindowStackCritical
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isWindowStackCritical ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <div className="space-y-0.5">
              <p className={`font-bold ${isWindowStackCritical ? 'text-rose-900' : 'text-amber-900'}`}>
                {stackErrorAlert
                  ? 'Aviso de estouro de pilha detectado no gerenciamento de janelas'
                  : isWindowStackCritical
                  ? `Aviso de estouro de pilha de janelas (${windows.length}/${WINDOW_STACK_OVERFLOW_LIMIT})`
                  : `Alerta de pilha elevada de janelas (${windows.length} abertas)`}
              </p>
              <p className={isWindowStackCritical ? 'text-rose-800' : 'text-amber-800'}>
                {stackErrorAlert
                  ? `${stackErrorAlert.message} (${stackErrorAlert.detectedAt.toLocaleTimeString('pt-BR')})`
                  : `O empilhamento excessivo (${windows.length} ativas, z-index máx. ${maxZIndex}) pode degradar a fluidez.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {otherWindowsCount > 0 && (
              <button
                type="button"
                onClick={onCloseOtherWindows}
                className={`inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white rounded-lg cursor-pointer ${
                  isWindowStackCritical
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                <span>Reduzir pilha</span>
              </button>
            )}
            {stackErrorAlert && onDismissStackError && (
              <button
                type="button"
                onClick={onDismissStackError}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Limpar aviso
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Split: Left Windows-11 Navigation Rail + Active Panel */}
      <div className="flex flex-col md:flex-row gap-3 items-start">
        <nav
          aria-label="Seções do Gerenciador de Tarefas"
          className="w-full md:w-44 shrink-0 bg-white border border-slate-200 rounded-xl p-1.5 flex md:flex-col gap-1 overflow-x-auto"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 md:shrink ${
                  active
                    ? 'bg-sky-50 text-sky-900 font-semibold border border-sky-200'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span className={active ? 'text-sky-700' : 'text-slate-500'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded ${
                      active ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Tab Workspace */}
        <div className="flex-1 min-w-0 w-full space-y-3">
          {/* TAB 1: PROCESSOS */}
          {activeTab === 'processes' && (
            <>
              {/* Summary KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPerfMetric('memory');
                    setActiveTab('performance');
                  }}
                  className={`text-left bg-white border rounded-xl p-3 space-y-1.5 hover:border-sky-300 transition-colors cursor-pointer ${
                    isMemoryExcessive ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Memória JS</span>
                    <Cpu className={`w-3.5 h-3.5 ${isMemoryExcessive ? 'text-rose-600' : 'text-emerald-700'}`} />
                  </div>
                  <div className={`text-base font-bold font-mono tabular-nums ${isMemoryExcessive ? 'text-rose-700' : 'text-slate-900'}`}>
                    {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                      ? formatBytes(browserMemory.usedJSHeapBytes)
                      : 'Restrito'}
                  </div>
                  {browserMemory.supported && browserMemory.heapLimitBytes ? (
                    <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${barColorClass}`}
                        style={{ width: `${Math.max(2, limitPercent)}%` }}
                      />
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-500">Ver gráfico</p>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPerfMetric('fps');
                    setActiveTab('performance');
                  }}
                  className="text-left bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 hover:border-sky-300 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Fluidez (FPS)</span>
                    <Gauge className="w-3.5 h-3.5 text-sky-700" />
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {fpsValue} fps
                  </div>
                  <p className="text-[10px] font-mono tabular-nums text-slate-500">
                    {avgFrameMs} ms/quadro
                  </p>
                </button>

                <div
                  className={`bg-white border rounded-xl p-3 space-y-1.5 ${
                    isWindowStackCritical
                      ? 'border-rose-300 bg-rose-50/40'
                      : isWindowStackWarn
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Pilha de Janelas</span>
                    <Layers className="w-3.5 h-3.5 text-sky-700" />
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {windows.length}/{WINDOW_STACK_OVERFLOW_LIMIT}
                  </div>
                  <p className="text-[10px] font-mono tabular-nums text-slate-500">
                    {visibleCount} vis. · {minimizedCount} min.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPerfMetric('dom');
                    setActiveTab('performance');
                  }}
                  className="text-left bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 hover:border-sky-300 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Elementos DOM</span>
                    <Activity className="w-3.5 h-3.5 text-violet-700" />
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {domNodesCount.toLocaleString('pt-BR')}
                  </div>
                  <p className="text-[10px] font-mono tabular-nums text-slate-500">
                    {updatesCount} upd. · {projectsCount} proj.
                  </p>
                </button>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                    <div className="relative flex-1 min-w-[160px] max-w-xs">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filtrar processos por nome ou ID..."
                        className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                      />
                    </div>
                    <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-[11px]">
                      {(
                        [
                          { id: 'all', label: 'Todos' },
                          { id: 'internal', label: 'Apps' },
                          { id: 'iframe', label: 'Web' },
                          { id: 'system', label: 'Sistema' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFilterType(opt.id)}
                          className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                            filterType === opt.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={visibleCount === 0}
                      onClick={onMinimizeAll}
                      className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                      <span>Minimizar todas</span>
                    </button>
                    <button
                      type="button"
                      disabled={otherWindowsCount === 0}
                      onClick={onCloseOtherWindows}
                      className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Encerrar outras ({otherWindowsCount})</span>
                    </button>
                  </div>
                </div>

                {filteredAndSortedWindows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {windows.length === 0
                      ? 'Nenhuma janela aberta no momento.'
                      : 'Nenhum processo corresponde ao filtro atual.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 select-none">
                          <th
                            onClick={() => handleSortClick('title')}
                            className="py-2 px-3 cursor-pointer hover:bg-slate-100 whitespace-nowrap"
                          >
                            Nome {renderSortIcon('title')}
                          </th>
                          <th
                            onClick={() => handleSortClick('type')}
                            className="py-2 px-2.5 cursor-pointer hover:bg-slate-100 whitespace-nowrap"
                          >
                            Tipo {renderSortIcon('type')}
                          </th>
                          <th
                            onClick={() => handleSortClick('state')}
                            className="py-2 px-2.5 cursor-pointer hover:bg-slate-100 whitespace-nowrap"
                          >
                            Status {renderSortIcon('state')}
                          </th>
                          <th
                            onClick={() => handleSortClick('dom')}
                            className="py-2 px-2.5 cursor-pointer hover:bg-slate-100 whitespace-nowrap text-right"
                          >
                            DOM {renderSortIcon('dom')}
                          </th>
                          <th
                            onClick={() => handleSortClick('zIndex')}
                            className="py-2 px-2.5 cursor-pointer hover:bg-slate-100 whitespace-nowrap text-right"
                          >
                            Pilha {renderSortIcon('zIndex')}
                          </th>
                          <th className="py-2 px-3 text-right whitespace-nowrap">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAndSortedWindows.map((win) => {
                          const isFocused = activeWindowId === win.id && !win.minimized;
                          const isSelf = win.mode === 'task-manager';
                          const domStat = windowDomMap[win.id];
                          const isHeavyDom = domStat?.found && domStat.domSharePercent >= 25;
                          return (
                            <tr
                              key={`tm-row-${win.id}`}
                              onContextMenu={(e) => handleRowContextMenu(e, win.id)}
                              onDoubleClick={() => openProcessProperties(win.id)}
                              className={
                                selectedProcessId === win.id
                                  ? 'bg-sky-50/70'
                                  : isFocused
                                  ? 'bg-emerald-50/40'
                                  : 'hover:bg-slate-50'
                              }
                            >
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-2 min-w-[160px]">
                                  <span className="text-slate-700 shrink-0">
                                    {renderWindowIcon(win.iconKey, 'w-4 h-4')}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                                      {win.title}
                                    </p>
                                    <p className="text-[10px] font-mono text-slate-400 truncate max-w-[220px]">
                                      {win.id}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 px-2.5 whitespace-nowrap text-slate-600">
                                {getWindowModeLabel(win.mode)}
                              </td>
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                {win.minimized ? (
                                  <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200 rounded">
                                    Minimizada
                                  </span>
                                ) : isFocused ? (
                                  <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200 rounded">
                                    Em foco
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-medium bg-sky-50 text-sky-800 border border-sky-200 rounded">
                                    Segundo plano
                                  </span>
                                )}
                              </td>
                              <td
                                className={`py-2 px-2.5 whitespace-nowrap text-right font-mono tabular-nums ${
                                  isHeavyDom
                                    ? 'bg-amber-50 text-amber-900 font-semibold'
                                    : 'text-slate-700'
                                }`}
                              >
                                {domStat?.found ? `${domStat.domNodes} (${domStat.domSharePercent}%)` : '—'}
                              </td>
                              <td className="py-2 px-2.5 whitespace-nowrap text-right font-mono tabular-nums text-slate-600">
                                z:{win.zIndex}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {(!isFocused || win.minimized) && (
                                    <button
                                      type="button"
                                      onClick={() => onFocusWindow(win.id)}
                                      title={win.minimized ? 'Restaurar janela' : 'Trazer para frente'}
                                      className="px-1.5 py-1 text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                                    >
                                      {win.minimized ? 'Restaurar' : 'Focar'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openProcessProperties(win.id)}
                                    title="Verificar propriedades do processo"
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                                  >
                                    <Info className="w-3 h-3" />
                                    <span className="hidden xl:inline">Propriedades</span>
                                  </button>
                                  {!win.minimized && (
                                    <button
                                      type="button"
                                      onClick={() => onMinimizeWindow(win.id)}
                                      title="Minimizar janela"
                                      className="p-1 text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onToggleMaximizeWindow(win.id)}
                                    title={win.maximized ? 'Restaurar tamanho' : 'Maximizar janela'}
                                    className="p-1 text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                                  >
                                    {win.maximized ? (
                                      <Minimize2 className="w-3 h-3" />
                                    ) : (
                                      <Square className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCloseWindow(win.id)}
                                    title={isSelf ? 'Fechar Gerenciador de Tarefas' : 'Finalizar tarefa'}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>{isSelf ? 'Fechar' : 'Finalizar'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Dica: clique duplo ou botão direito em qualquer processo para abrir o menu completo e inspecionar propriedades.
              </p>
            </>
          )}

          {/* TAB 2: DESEMPENHO */}
          {activeTab === 'performance' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col lg:flex-row">
              {/* Mini sparkline cards selector */}
              <div className="lg:w-52 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 p-2 flex lg:flex-col gap-1.5 overflow-x-auto bg-slate-50/60">
                {(
                  [
                    {
                      id: 'memory' as PerfMetricKey,
                      title: 'Memória JS',
                      subtitle: browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                        ? `${formatBytes(browserMemory.usedJSHeapBytes)} (${limitPercent}%)`
                        : 'Restrito',
                      stroke: '#059669',
                      fill: 'rgba(16, 185, 129, 0.16)',
                      samples: memorySeries,
                      maxValue: memLimitMb,
                    },
                    {
                      id: 'fps' as PerfMetricKey,
                      title: 'Fluidez (FPS)',
                      subtitle: `${fpsValue} fps · ${avgFrameMs} ms`,
                      stroke: '#0284c7',
                      fill: 'rgba(14, 165, 233, 0.16)',
                      samples: fpsSeries,
                      maxValue: 120,
                    },
                    {
                      id: 'dom' as PerfMetricKey,
                      title: 'Árvore DOM',
                      subtitle: `${domNodesCount.toLocaleString('pt-BR')} nós`,
                      stroke: '#7c3aed',
                      fill: 'rgba(139, 92, 246, 0.16)',
                      samples: domSeries,
                      maxValue: Math.max(500, ...domSeries, domNodesCount) * 1.2,
                    },
                    {
                      id: 'network' as PerfMetricKey,
                      title: 'Rede & Recursos',
                      subtitle: `${resourceSummary.totalCount} req. · ${
                        networkInfo.online ? 'Online' : 'Offline'
                      }`,
                      stroke: '#d97706',
                      fill: 'rgba(245, 158, 11, 0.16)',
                      samples: networkCountSeries,
                      maxValue: Math.max(20, ...networkCountSeries, resourceSummary.totalCount) * 1.2,
                    },
                  ]
                ).map((card) => {
                  const selected = perfMetric === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setPerfMetric(card.id)}
                      className={`text-left p-2 rounded-lg border transition-colors cursor-pointer shrink-0 min-w-[140px] lg:min-w-0 flex items-center gap-2 ${
                        selected
                          ? 'bg-white border-sky-300 shadow-xs'
                          : 'bg-transparent border-transparent hover:bg-white/70'
                      }`}
                    >
                      <div className="w-12 h-9 rounded border border-slate-200 bg-white overflow-hidden shrink-0">
                        <SparklineSvg
                          samples={card.samples}
                          stroke={card.stroke}
                          fill={card.fill}
                          maxValue={card.maxValue}
                          height={36}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{card.title}</p>
                        <p className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                          {card.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Large selected graph + hardware specs */}
              <div className="flex-1 p-4 space-y-4 min-w-0">
                {perfMetric === 'memory' && (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">Memória JavaScript (Heap V8)</h4>
                        <p className="text-xs text-slate-500">
                          {browserMemory.supported
                            ? `Limite do heap da aba: ${formatBytes(limitBytes)}`
                            : 'Seu navegador não expõe performance.memory (disponível em Chromium).'}
                        </p>
                      </div>
                      <span className="text-lg font-bold font-mono tabular-nums text-emerald-700">
                        {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                          ? formatBytes(browserMemory.usedJSHeapBytes)
                          : 'N/D'}
                      </span>
                    </div>
                    <div className="h-44 w-full border border-slate-200 rounded-lg bg-slate-50/40 overflow-hidden">
                      <SparklineSvg
                        samples={memorySeries}
                        stroke="#059669"
                        fill="rgba(16, 185, 129, 0.18)"
                        maxValue={memLimitMb}
                        height={176}
                        showGrid
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Em uso</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                            ? formatBytes(browserMemory.usedJSHeapBytes)
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Alocado</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {browserMemory.supported && browserMemory.totalJSHeapBytes !== null
                            ? formatBytes(browserMemory.totalJSHeapBytes)
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Uso do alocado</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {browserMemory.supported ? `${allocatedPercent}%` : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">RAM do dispositivo</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {hardwareInfo.deviceMemoryGb ? `~${hardwareInfo.deviceMemoryGb} GB` : 'Restrito'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {perfMetric === 'fps' && (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">Fluidez da Interface &amp; Event Loop</h4>
                        <p className="text-xs text-slate-500">
                          Taxa real de quadros (requestAnimationFrame) e tempo de processamento por quadro.
                        </p>
                      </div>
                      <span className="text-lg font-bold font-mono tabular-nums text-sky-700">
                        {fpsValue} fps
                      </span>
                    </div>
                    <div className="h-44 w-full border border-slate-200 rounded-lg bg-slate-50/40 overflow-hidden">
                      <SparklineSvg
                        samples={fpsSeries}
                        stroke="#0284c7"
                        fill="rgba(14, 165, 233, 0.18)"
                        maxValue={120}
                        height={176}
                        showGrid
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Tempo médio</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">{avgFrameMs} ms</p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Maior pico</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">{maxSpikeMs} ms</p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Núcleos lógicos</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {hardwareInfo.cores ?? 'Restrito'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Plataforma</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900 truncate">
                          {hardwareInfo.platform}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {perfMetric === 'dom' && (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">Árvore DOM &amp; Renderização</h4>
                        <p className="text-xs text-slate-500">
                          Elementos ativos no documento e proporção atribuída às janelas abertas.
                        </p>
                      </div>
                      <span className="text-lg font-bold font-mono tabular-nums text-violet-700">
                        {domNodesCount.toLocaleString('pt-BR')} nós
                      </span>
                    </div>
                    <div className="h-44 w-full border border-slate-200 rounded-lg bg-slate-50/40 overflow-hidden">
                      <SparklineSvg
                        samples={domSeries}
                        stroke="#7c3aed"
                        fill="rgba(139, 92, 246, 0.18)"
                        maxValue={Math.max(500, ...domSeries, domNodesCount) * 1.2}
                        height={176}
                        showGrid
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Nas janelas</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {totalOpenWindowDom.toLocaleString('pt-BR')} nós
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Tela</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {hardwareInfo.screenRes}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Janela útil</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {hardwareInfo.viewportRes}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Escala DPR</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {hardwareInfo.pixelRatio}×
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {perfMetric === 'network' && (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">Rede &amp; Recursos Carregados</h4>
                        <p className="text-xs text-slate-500">
                          Entradas reais da Performance Resource Timing API nesta sessão.
                        </p>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${networkInfo.online ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {networkInfo.online ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                        <span>{networkInfo.online ? 'Online' : 'Offline'}</span>
                      </span>
                    </div>
                    <div className="h-44 w-full border border-slate-200 rounded-lg bg-slate-50/40 overflow-hidden">
                      <SparklineSvg
                        samples={networkCountSeries}
                        stroke="#d97706"
                        fill="rgba(245, 158, 11, 0.18)"
                        maxValue={Math.max(20, ...networkCountSeries, resourceSummary.totalCount) * 1.2}
                        height={176}
                        showGrid
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Recursos</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {resourceSummary.totalCount}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Transferido</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {formatBytes(resourceSummary.totalTransferBytes)}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Tipo / Velocidade</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {networkInfo.effectiveType
                            ? `${networkInfo.effectiveType.toUpperCase()}${networkInfo.downlinkMbps ? ` · ${networkInfo.downlinkMbps} Mbps` : ''}`
                            : 'N/D'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] uppercase text-slate-500 font-semibold">Latência RTT</p>
                        <p className="mt-0.5 font-mono font-bold text-slate-900">
                          {networkInfo.rttMs !== null ? `${networkInfo.rttMs} ms` : 'N/D'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                  <span>Idioma: <strong className="text-slate-700 font-mono">{hardwareInfo.language}</strong></span>
                  <span>Fuso: <strong className="text-slate-700 font-mono">{hardwareInfo.timezone}</strong></span>
                  <span>Tema ativo: <strong className="text-slate-700">{activeThemeName}</strong></span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HISTÓRICO DE APLICATIVOS */}
          {activeTab === 'history' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    Histórico de Uso da Sessão ({historyList.length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Tempo acumulado ativo, aberturas e pico de nós DOM por aplicativo nesta aba.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={historyList.length === 0}
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpar histórico</span>
                </button>
              </div>
              {historyList.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhum registro acumulado ainda nesta sessão.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3.5">Aplicativo</th>
                        <th className="py-2 px-3">Estado</th>
                        <th className="py-2 px-3 text-right">Aberturas</th>
                        <th className="py-2 px-3 text-right">Tempo ativo</th>
                        <th className="py-2 px-3 text-right">Pico DOM</th>
                        <th className="py-2 px-3.5 text-right">Recargas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {historyList.map((entry) => (
                        <tr key={entry.key} className="hover:bg-slate-50">
                          <td className="py-2 px-3.5">
                            <div className="flex items-center gap-2 min-w-[160px]">
                              <span className="text-slate-600 shrink-0">
                                {renderWindowIcon(entry.iconKey, 'w-4 h-4')}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate max-w-[240px]">
                                  {entry.title}
                                </p>
                                <p className="text-[10px] text-slate-500">
                                  {getWindowModeLabel(entry.mode)} · visto {new Date(entry.lastSeenAt).toLocaleTimeString('pt-BR')}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[10px] font-medium rounded border ${
                                entry.lastState === 'Ativo'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : entry.lastState === 'Minimizado'
                                  ? 'bg-sky-50 text-sky-800 border-sky-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {entry.lastState}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {entry.openCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatDurationSeconds(entry.activeSeconds)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {entry.maxDomNodes.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-700">
                            {entry.reloadCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: INICIALIZAÇÃO (Atalhos & Módulos do Desktop) */}
          {activeTab === 'startup' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Atalhos Fixados &amp; Módulos do Sistema ({shortcuts.length || shortcutsCount})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Itens configurados na Área de Trabalho e seu impacto estimado ao abrir.
                </p>
              </div>
              {shortcuts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhum atalho fixado listado. ({shortcutsCount} atalho(s) ativo(s) no desktop).
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3.5">Item</th>
                        <th className="py-2 px-3">Origem</th>
                        <th className="py-2 px-3">Impacto</th>
                        <th className="py-2 px-3.5 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shortcuts.map((sc) => {
                        const isExternal = isExternalHttpUrl(sc.url);
                        return (
                          <tr key={sc.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3.5">
                              <div className="flex items-center gap-2 min-w-[160px]">
                                <span className="text-slate-600 shrink-0">
                                  {renderWindowIcon(sc.iconKey, 'w-4 h-4')}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                                    {sc.title}
                                  </p>
                                  <p className="text-[10px] font-mono text-slate-400 truncate max-w-[260px]">
                                    {sc.url}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                              {sc.source === 'system' ? 'Sistema' : 'Personalizado'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded border ${
                                  isExternal
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}
                              >
                                {isExternal ? 'Médio (Iframe)' : 'Baixo (Interno)'}
                              </span>
                            </td>
                            <td className="py-2 px-3.5 text-right whitespace-nowrap">
                              {onOpenUrl ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenUrl(sc.title, sc.url, sc.iconKey)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>Abrir</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: USUÁRIOS */}
          {activeTab === 'users' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    Sessões Ativas (1)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Processos vinculados ao usuário conectado neste navegador.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={visibleCount === 0}
                  onClick={onMinimizeAll}
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>Minimizar sessão</span>
                </button>
              </div>

              <div className="p-3 space-y-2">
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setUserExpanded((prev) => !prev)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {userExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-800 border border-sky-200 flex items-center justify-center font-bold text-xs shrink-0">
                        {(userDisplayName || 'V').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {userDisplayName}{' '}
                          <span className="ml-1 px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded">
                            {isAdmin ? 'Admin' : isAuthenticated ? 'Autenticado' : 'Local'}
                          </span>
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {userEmail || 'Sessão convidada sem conta'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] font-mono tabular-nums text-slate-600 shrink-0">
                      <p className="font-semibold text-slate-900">{windows.length} janela(s)</p>
                      <p>{totalOpenWindowDom.toLocaleString('pt-BR')} nós DOM</p>
                    </div>
                  </button>

                  {userExpanded && (
                    <div className="divide-y divide-slate-100">
                      {sortedByZIndex.map((win) => (
                        <div
                          key={`usr-win-${win.id}`}
                          className="px-4 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2 min-w-0 pl-6">
                            {renderWindowIcon(win.iconKey, 'w-3.5 h-3.5')}
                            <span className="truncate font-medium text-slate-800">{win.title}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[10px] text-slate-500">
                              {windowDomMap[win.id]?.found ? `${windowDomMap[win.id].domNodes} DOM` : 'Min.'}
                            </span>
                            <button
                              type="button"
                              onClick={() => openProcessProperties(win.id)}
                              className="px-2 py-0.5 text-[10px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                            >
                              Propriedades
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: DETALHES */}
          {activeTab === 'details' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar ID, protocolo ou título..."
                    className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {filteredAndSortedWindows.length} processo(s) listado(s)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px] font-mono">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold font-sans">
                      <th className="py-2 px-3">ID do Processo</th>
                      <th className="py-2 px-2.5">Protocolo</th>
                      <th className="py-2 px-2.5">Estado</th>
                      <th className="py-2 px-2.5 text-right">z-index</th>
                      <th className="py-2 px-2.5 text-right">Posição</th>
                      <th className="py-2 px-2.5 text-right">Dimensão</th>
                      <th className="py-2 px-2.5 text-right">DOM</th>
                      <th className="py-2 px-2.5 text-right">Iframes</th>
                      <th className="py-2 px-2.5 text-right">Tempo ativo</th>
                      <th className="py-2 px-3 text-right font-sans">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAndSortedWindows.map((win) => {
                      const st = windowDomMap[win.id];
                      return (
                        <tr
                          key={`det-${win.id}`}
                          onContextMenu={(e) => handleRowContextMenu(e, win.id)}
                          onDoubleClick={() => openProcessProperties(win.id)}
                          className="hover:bg-slate-50"
                        >
                          <td className="py-1.5 px-3 text-slate-900 font-semibold max-w-[180px] truncate" title={`${win.title} (${win.id})`}>
                            {win.id}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap">
                            {getWindowProtocolLabel(win.url)}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-700 whitespace-nowrap">
                            {win.minimized
                              ? 'MIN'
                              : activeWindowId === win.id
                              ? 'FOCO'
                              : 'BG'}
                            {win.maximized ? '+MAX' : ''}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-700">{win.zIndex}</td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 whitespace-nowrap">
                            {Math.round(win.x)},{Math.round(win.y)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 whitespace-nowrap">
                            {Math.round(win.width)}×{Math.round(win.height)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-700">
                            {st?.found ? st.domNodes : '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-700">
                            {st?.found ? st.iframeCount : '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 whitespace-nowrap">
                            {formatUptime(win.openedAt, lastUpdatedAt.getTime())}
                          </td>
                          <td className="py-1.5 px-3 text-right whitespace-nowrap font-sans">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openProcessProperties(win.id)}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                              >
                                Props.
                              </button>
                              <button
                                type="button"
                                onClick={() => onCloseWindow(win.id)}
                                className="px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                              >
                                Encerrar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: SERVIÇOS & ARMAZENAMENTO */}
          {activeTab === 'services' && (
            <div className="space-y-3">
              {/* Service status cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Conectividade de Rede</span>
                    {networkInfo.online ? (
                      <Wifi className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-rose-600" />
                    )}
                  </div>
                  <p className={`text-sm font-bold ${networkInfo.online ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {networkInfo.online ? 'Online' : 'Offline'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {networkInfo.effectiveType
                      ? `${networkInfo.effectiveType.toUpperCase()} · RTT ${networkInfo.rttMs ?? '—'} ms`
                      : 'Sem detalhes de link'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Service Worker</span>
                    <Server className="w-4 h-4 text-sky-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">{swStatus}</p>
                  <p className="text-[11px] text-slate-500">Execução offline/cache do navegador</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Proteção de Pilha</span>
                    <Layers className={`w-4 h-4 ${isWindowStackCritical ? 'text-rose-600' : 'text-emerald-600'}`} />
                  </div>
                  <p className={`text-sm font-bold ${isWindowStackCritical ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {isWindowStackCritical ? 'Alerta Crítico' : isWindowStackWarn ? 'Atenção' : 'Normal'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {windows.length}/{WINDOW_STACK_OVERFLOW_LIMIT} janelas · máx z:{maxZIndex}
                  </p>
                </div>
              </div>

              {/* Local/Session Storage Inspector (Keys + Sizes only, never values) */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-slate-600" />
                    <span>Armazenamento Local (Apenas nomes e tamanhos)</span>
                  </h4>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {(
                    [
                      { id: 'local' as const, label: 'localStorage', data: storageInfo.local },
                      { id: 'session' as const, label: 'sessionStorage', data: storageInfo.session },
                    ]
                  ).map((area) => {
                    const expanded = storageExpanded === area.id;
                    return (
                      <div key={area.id}>
                        <button
                          type="button"
                          onClick={() => setStorageExpanded(expanded ? null : area.id)}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-left cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 font-mono font-semibold text-slate-900">
                            {expanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                            )}
                            {area.label}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {area.data.supported
                              ? `${area.data.count} chave(s) · ~${formatBytes(area.data.approxBytes)}`
                              : 'Indisponível'}
                          </span>
                        </button>
                        {expanded && (
                          <div className="px-4 pb-3 pt-1 bg-slate-50/60">
                            {area.data.keys.length === 0 ? (
                              <p className="text-[11px] text-slate-500">Nenhuma chave registrada.</p>
                            ) : (
                              <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                                {area.data.keys.map((k) => (
                                  <div
                                    key={`${area.id}-${k.name}`}
                                    className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] font-mono"
                                  >
                                    <span className="truncate text-slate-800">{k.name}</span>
                                    <span className="shrink-0 text-slate-500 tabular-nums">
                                      ~{formatBytes(k.approxBytes)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Performance Resource Timing Summary */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    Recursos Carregados por Tipo ({resourceSummary.totalCount})
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    Transferido: {formatBytes(resourceSummary.totalTransferBytes)}
                  </span>
                </div>
                {resourceSummary.categories.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nenhuma entrada de timing de recursos disponível.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <th className="py-2 px-3.5">Origem / Tipo</th>
                          <th className="py-2 px-3 text-right">Requisições</th>
                          <th className="py-2 px-3 text-right">Transferido</th>
                          <th className="py-2 px-3 text-right">Decodificado</th>
                          <th className="py-2 px-3.5 text-right">Tempo médio</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                        {resourceSummary.categories.map((cat) => (
                          <tr key={cat.initiatorType} className="hover:bg-slate-50">
                            <td className="py-1.5 px-3.5 font-semibold text-slate-900">
                              {cat.initiatorType}
                            </td>
                            <td className="py-1.5 px-3 text-right text-slate-700">{cat.count}</td>
                            <td className="py-1.5 px-3 text-right text-slate-700">
                              {formatBytes(cat.transferBytes)}
                            </td>
                            <td className="py-1.5 px-3 text-right text-slate-700">
                              {formatBytes(cat.decodedBytes)}
                            </td>
                            <td className="py-1.5 px-3.5 text-right text-slate-600">
                              {cat.avgDurationMs} ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Portal: Run New Task Modal */}
      {typeof document !== 'undefined' &&
        runTaskOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tm-run-task-title"
            onClick={() => setRunTaskOpen(false)}
            onContextMenu={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[10045] bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden text-xs text-slate-800"
            >
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-sky-700" />
                  <h3 id="tm-run-task-title" className="text-sm font-bold text-slate-900">
                    Executar nova tarefa
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRunTaskOpen(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4 max-h-[68vh] overflow-y-auto">
                {onOpenUrl && (
                  <form onSubmit={handleRunCustomUrl} className="space-y-2.5">
                    <p className="text-xs font-semibold text-slate-800">
                      Abrir endereço Web (http/https)
                    </p>
                    <input
                      type="text"
                      value={runTaskUrl}
                      onChange={(e) => {
                        setRunTaskUrl(e.target.value);
                        if (runTaskError) setRunTaskError(null);
                      }}
                      placeholder="https://exemplo.com"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                    />
                    <input
                      type="text"
                      value={runTaskTitle}
                      onChange={(e) => setRunTaskTitle(e.target.value)}
                      placeholder="Título da janela (opcional)"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                    />
                    {runTaskError && (
                      <p className="text-[11px] font-medium text-rose-700">{runTaskError}</p>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Abrir janela</span>
                      </button>
                    </div>
                  </form>
                )}

                {onOpenInternalApp && availableApps.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-slate-200">
                    <p className="text-xs font-semibold text-slate-800">
                      Ou iniciar um aplicativo interno do sistema
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {availableApps.map((app) => (
                        <button
                          key={`launch-${app.id}`}
                          type="button"
                          onClick={() => {
                            setRunTaskOpen(false);
                            onOpenInternalApp(app.id);
                          }}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-sky-50 hover:border-sky-200 text-left cursor-pointer transition-colors"
                        >
                          <span className="text-slate-700 shrink-0">
                            {renderWindowIcon(app.iconKey, 'w-4 h-4')}
                          </span>
                          <span className="truncate font-medium text-slate-800">{app.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Portal: Process Row Right-Click Context Menu */}
      {typeof document !== 'undefined' &&
        rowMenu &&
        rowMenuProcess &&
        createPortal(
          <div
            ref={rowMenuRef}
            role="menu"
            style={{ left: `${rowMenu.x}px`, top: `${rowMenu.y}px` }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="fixed z-[10050] w-56 bg-white/95 backdrop-blur-md border border-slate-200 rounded-lg shadow-2xl py-1.5 text-xs text-slate-800 select-none"
          >
            <div className="px-3 py-1.5 border-b border-slate-100 flex items-center gap-2">
              <span className="text-slate-600 shrink-0">
                {renderWindowIcon(rowMenuProcess.iconKey, 'w-3.5 h-3.5')}
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {rowMenuProcess.title}
              </span>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onFocusWindow(rowMenuProcess.id);
                setRowMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-700" />
              <span>{rowMenuProcess.minimized ? 'Restaurar janela' : 'Trazer para frente'}</span>
            </button>

            {!rowMenuProcess.minimized && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onMinimizeWindow(rowMenuProcess.id);
                  setRowMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5 text-slate-600" />
                <span>Minimizar</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleMaximizeWindow(rowMenuProcess.id);
                setRowMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
            >
              {rowMenuProcess.maximized ? (
                <Minimize2 className="w-3.5 h-3.5 text-slate-600" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{rowMenuProcess.maximized ? 'Restaurar tamanho' : 'Maximizar'}</span>
            </button>

            {rowMenuProcess.mode === 'iframe' && onReloadWindow && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onReloadWindow(rowMenuProcess.id);
                  setRowMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                <span>Recarregar página</span>
              </button>
            )}

            {isExternalHttpUrl(rowMenuProcess.url) && (
              <a
                href={rowMenuProcess.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                onClick={() => setRowMenu(null)}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 no-underline text-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                <span>Abrir em nova guia</span>
              </a>
            )}

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void copyToClipboard(rowMenuProcess.title, `menu-title-${rowMenuProcess.id}`);
                setRowMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-slate-600" />
              <span>Copiar título</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void copyToClipboard(rowMenuProcess.id, `menu-id-${rowMenuProcess.id}`);
                setRowMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-slate-600" />
              <span>Copiar ID do processo</span>
            </button>

            {rowMenuProcess.url && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void copyToClipboard(rowMenuProcess.url ?? '', `menu-url-${rowMenuProcess.id}`);
                  setRowMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-slate-600" />
                <span>Copiar endereço</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => openProcessProperties(rowMenuProcess.id)}
              className="w-full px-3 py-1.5 text-left hover:bg-sky-50 text-sky-900 font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-sky-700" />
              <span>Propriedades</span>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseWindow(rowMenuProcess.id);
                setRowMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-rose-700 font-semibold flex items-center gap-2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>
                {rowMenuProcess.mode === 'task-manager'
                  ? 'Fechar Gerenciador'
                  : 'Finalizar tarefa'}
              </span>
            </button>
          </div>,
          document.body
        )}

      {/* Portal: Process Properties Dialog */}
      {typeof document !== 'undefined' &&
        selectedProcess &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tm-process-props-title"
            onClick={() => setSelectedProcessId(null)}
            onContextMenu={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[10040] bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden text-xs text-slate-800"
            >
              {/* Dialog Header */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                    {renderWindowIcon(selectedProcess.iconKey, 'w-4 h-4')}
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="tm-process-props-title"
                      className="text-sm font-bold text-slate-900 truncate"
                    >
                      Propriedades · {selectedProcess.title}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 truncate">
                      {getWindowModeLabel(selectedProcess.mode)} · ID: {selectedProcess.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProcessId(null)}
                  aria-label="Fechar propriedades"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="px-4 pt-2.5 border-b border-slate-200 flex items-center gap-1 bg-white">
                <button
                  type="button"
                  onClick={() => setPropertiesTab('geral')}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    propertiesTab === 'geral'
                      ? 'border-sky-600 text-sky-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Geral
                </button>
                <button
                  type="button"
                  onClick={() => setPropertiesTab('recursos')}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    propertiesTab === 'recursos'
                      ? 'border-sky-600 text-sky-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Recursos &amp; DOM
                </button>
              </div>

              {/* Tab Content */}
              <div className="p-4 max-h-[60vh] overflow-y-auto space-y-3">
                {propertiesTab === 'geral' ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Estado atual
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {selectedProcess.minimized
                            ? 'Minimizada'
                            : activeWindowId === selectedProcess.id
                            ? 'Ativa em foco'
                            : 'Segundo plano'}
                          {selectedProcess.maximized ? ' · Maximizada' : ''}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Tipo / Protocolo
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {getWindowModeLabel(selectedProcess.mode)} ·{' '}
                          {getWindowProtocolLabel(selectedProcess.url)}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Iniciado em
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {selectedProcess.openedAt
                            ? new Date(selectedProcess.openedAt).toLocaleTimeString('pt-BR')
                            : 'Antes da coleta'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Tempo ativo
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {formatUptime(selectedProcess.openedAt, lastUpdatedAt.getTime())}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Pilha (z-index)
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          z:{selectedProcess.zIndex} · {selectedProcessRank}º de {windows.length}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Recargas
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {selectedProcess.reloadNonce ?? 0}
                        </p>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          ID do processo
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyToClipboard(selectedProcess.id, `props-id-${selectedProcess.id}`)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          {copiedField === `props-id-${selectedProcess.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="font-mono text-[11px] text-slate-800 break-all">
                        {selectedProcess.id}
                      </p>
                    </div>

                    {selectedProcess.url && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Endereço / Origem
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  selectedProcess.url ?? '',
                                  `props-url-${selectedProcess.id}`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              {copiedField === `props-url-${selectedProcess.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-700">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                            {isExternalHttpUrl(selectedProcess.url) && (
                              <a
                                href={selectedProcess.url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                referrerPolicy="no-referrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 no-underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Nova guia</span>
                              </a>
                            )}
                          </div>
                        </div>
                        <p className="font-mono text-[11px] text-slate-800 break-all">
                          {selectedProcess.url}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Elementos DOM da janela
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {selectedProcessDomStats?.found
                            ? `${selectedProcessDomStats.domNodes.toLocaleString('pt-BR')} (${selectedProcessDomStats.domSharePercent}%)`
                            : 'Janela minimizada'}
                        </span>
                      </div>
                      {selectedProcessDomStats?.found && (
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-sky-600 transition-all"
                            style={{
                              width: `${Math.max(2, selectedProcessDomStats.domSharePercent)}%`,
                            }}
                          />
                        </div>
                      )}
                      <p className="text-[11px] text-slate-500">
                        Total atual da aba: {domNodesCount.toLocaleString('pt-BR')} nós DOM.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Controles
                        </p>
                        <p className="mt-1 font-mono tabular-nums font-bold text-slate-900">
                          {selectedProcessDomStats?.found
                            ? selectedProcessDomStats.interactiveCount
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Iframes
                        </p>
                        <p className="mt-1 font-mono tabular-nums font-bold text-slate-900">
                          {selectedProcessDomStats?.found
                            ? selectedProcessDomStats.iframeCount
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Mídia / SVG
                        </p>
                        <p className="mt-1 font-mono tabular-nums font-bold text-slate-900">
                          {selectedProcessDomStats?.found
                            ? selectedProcessDomStats.mediaCount
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Posição (X, Y)
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {Math.round(selectedProcess.x)}px, {Math.round(selectedProcess.y)}px
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Tamanho salvo
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {Math.round(selectedProcess.width)}×{Math.round(selectedProcess.height)}
                        </p>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          Renderizado
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-slate-900">
                          {selectedProcessDomStats?.found
                            ? `${selectedProcessDomStats.renderedWidth}×${selectedProcessDomStats.renderedHeight}`
                            : 'Oculto'}
                        </p>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Memória JavaScript global da aba
                      </p>
                      <p className="font-mono tabular-nums text-slate-900">
                        {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                          ? `${formatBytes(browserMemory.usedJSHeapBytes)} em uso${
                              browserMemory.totalJSHeapBytes !== null
                                ? ` · ${formatBytes(browserMemory.totalJSHeapBytes)} alocados`
                                : ''
                            }`
                          : 'Não exposto pelo navegador atual'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Navegadores compartilham o heap JS entre todas as janelas da mesma aba.
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onFocusWindow(selectedProcess.id)}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    {selectedProcess.minimized ? 'Restaurar' : 'Focar'}
                  </button>
                  {!selectedProcess.minimized && (
                    <button
                      type="button"
                      onClick={() => onMinimizeWindow(selectedProcess.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      Minimizar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleMaximizeWindow(selectedProcess.id)}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    {selectedProcess.maximized ? 'Restaurar tam.' : 'Maximizar'}
                  </button>
                  {selectedProcess.mode === 'iframe' && onReloadWindow && (
                    <button
                      type="button"
                      onClick={() => onReloadWindow(selectedProcess.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      Recarregar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedProcess.id;
                      setSelectedProcessId(null);
                      onCloseWindow(targetId);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    {selectedProcess.mode === 'task-manager' ? 'Fechar janela' : 'Finalizar tarefa'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProcessId(null)}
                  className="px-3 py-1.5 text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

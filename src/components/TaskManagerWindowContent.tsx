import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Info,
  Layers,
  Minimize2,
  Minus,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { BrowserMemoryInfo, formatBytes, readBrowserMemory } from '../utils/firebaseTelemetry';

export const MEMORY_WARNING_THRESHOLD_MB = 200;
export const MEMORY_WARNING_THRESHOLD_BYTES = MEMORY_WARNING_THRESHOLD_MB * 1024 * 1024;
export const WINDOW_STACK_WARN_LIMIT = 6;
export const WINDOW_STACK_OVERFLOW_LIMIT = 8;

export interface StackOverflowAlertInfo {
  message: string;
  detectedAt: Date;
}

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

interface TaskManagerWindowContentProps {
  windows: TaskManagerWindowEntry[];
  activeWindowId: string | null;
  updatesCount: number;
  projectsCount: number;
  shortcutsCount: number;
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
}

interface WindowDomStats {
  found: boolean;
  domNodes: number;
  domSharePercent: number;
  iframeCount: number;
  interactiveCount: number;
  mediaCount: number;
  renderedWidth: number;
  renderedHeight: number;
}

interface ProcessRowMenuState {
  windowId: string;
  x: number;
  y: number;
}

type PropertiesTab = 'geral' | 'recursos';

function getWindowModeLabel(mode: string): string {
  if (mode === 'task-manager') return 'Gerenciador';
  if (mode === 'live-updates') return 'Monitor Ao Vivo';
  if (mode.startsWith('app-')) return 'App Interno';
  return 'Iframe Web';
}

function getWindowProtocolLabel(url?: string): string {
  if (!url) return 'N/D';
  if (url.startsWith('internal://')) return 'Interno (OS)';
  if (url.startsWith('https://')) return 'HTTPS';
  if (url.startsWith('http://')) return 'HTTP';
  return 'Personalizado';
}

function isExternalHttpUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

function formatUptime(openedAt?: number, nowMs = Date.now()): string {
  if (!openedAt || !Number.isFinite(openedAt)) return 'Sessão atual';
  const elapsedSec = Math.max(0, Math.floor((nowMs - openedAt) / 1000));
  const hours = Math.floor(elapsedSec / 3600);
  const minutes = Math.floor((elapsedSec % 3600) / 60);
  const seconds = elapsedSec % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

function findWindowElement(windowId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(windowId)
      : windowId.replace(/["\\]/g, '\\$&');
  return document.querySelector<HTMLElement>(`[data-window-id="${escaped}"]`);
}

function measureWindowDomStats(windowId: string, totalDomNodes: number): WindowDomStats {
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

export const TaskManagerWindowContent: React.FC<TaskManagerWindowContentProps> = ({
  windows,
  activeWindowId,
  updatesCount,
  projectsCount,
  shortcutsCount,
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
}) => {
  const [browserMemory, setBrowserMemory] = useState<BrowserMemoryInfo>(() => readBrowserMemory());
  const [domNodesCount, setDomNodesCount] = useState<number>(() =>
    typeof document !== 'undefined' ? document.querySelectorAll('*').length : 0
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());
  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [propertiesTab, setPropertiesTab] = useState<PropertiesTab>('geral');
  const [rowMenu, setRowMenu] = useState<ProcessRowMenuState | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const rowMenuRef = useRef<HTMLDivElement | null>(null);

  const deviceMemoryGb = useMemo(() => {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as Navigator & { deviceMemory?: number };
    return typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  }, []);

  const refreshMetrics = useCallback(() => {
    setBrowserMemory(readBrowserMemory());
    if (typeof document !== 'undefined') {
      setDomNodesCount(document.querySelectorAll('*').length);
    }
    setLastUpdatedAt(new Date());
  }, []);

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
      const menuWidth = 220;
      const menuHeight = 250;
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
    if (!selectedProcessId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSelectedProcessId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedProcessId]);

  useEffect(() => {
    const timer = window.setInterval(refreshMetrics, 1500);
    return () => window.clearInterval(timer);
  }, [refreshMetrics]);

  const sortedWindows = useMemo(
    () => [...windows].sort((a, b) => b.zIndex - a.zIndex),
    [windows]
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
    const idx = sortedWindows.findIndex((w) => w.id === selectedProcess.id);
    return idx >= 0 ? idx + 1 : 0;
  }, [selectedProcess, sortedWindows]);

  const selectedProcessDomStats = useMemo<WindowDomStats | null>(() => {
    if (!selectedProcess) return null;
    // Re-run whenever metrics refresh or window layout/state changes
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

  const barColorClass =
    isMemoryExcessive || limitPercent >= 80
      ? 'bg-rose-600'
      : limitPercent >= 55
      ? 'bg-amber-500'
      : 'bg-emerald-600';

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Gerenciador de Tarefas e Janelas
            </h3>
            <p className="text-xs text-slate-500">
              Monitore o uso de memória do navegador, a pilha de janelas e gerencie todos os processos abertos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            Atualizado {lastUpdatedAt.toLocaleTimeString('pt-BR')}
          </span>
          <button
            type="button"
            onClick={refreshMetrics}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Excessive Memory Warning (> 200MB) */}
      {isMemoryExcessive && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-950"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-rose-900">
                Aviso de uso excessivo de memória ({formatBytes(usedBytes)} &gt; {MEMORY_WARNING_THRESHOLD_MB} MB)
              </p>
              <p className="text-rose-800 leading-relaxed">
                O consumo de memória JavaScript do navegador ultrapassou o limite recomendado de{' '}
                {MEMORY_WARNING_THRESHOLD_MB} MB. Encerre janelas não utilizadas para reduzir a carga.
              </p>
            </div>
          </div>
          {otherWindowsCount > 0 && (
            <button
              type="button"
              onClick={onCloseOtherWindows}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 shrink-0 self-start sm:self-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Encerrar outras janelas</span>
            </button>
          )}
        </div>
      )}

      {/* Window Stack Overflow Warning */}
      {(isWindowStackCritical || isWindowStackWarn) && (
        <div
          role="alert"
          className={`border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            isWindowStackCritical
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isWindowStackCritical ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <div className="space-y-0.5">
              <p
                className={`font-bold ${
                  isWindowStackCritical ? 'text-rose-900' : 'text-amber-900'
                }`}
              >
                {stackErrorAlert
                  ? 'Aviso de estouro de pilha detectado no gerenciamento de janelas'
                  : isWindowStackCritical
                  ? `Aviso de estouro de pilha de janelas (${windows.length}/${WINDOW_STACK_OVERFLOW_LIMIT} janelas empilhadas)`
                  : `Alerta de pilha elevada de janelas (${windows.length} janelas abertas)`}
              </p>
              <p
                className={`leading-relaxed ${
                  isWindowStackCritical ? 'text-rose-800' : 'text-amber-800'
                }`}
              >
                {stackErrorAlert
                  ? `${stackErrorAlert.message} (${stackErrorAlert.detectedAt.toLocaleTimeString('pt-BR')})`
                  : `O empilhamento excessivo de janelas (${windows.length} ativas, z-index máximo ${maxZIndex}) pode degradar o desempenho e causar travamentos.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
            {otherWindowsCount > 0 && (
              <button
                type="button"
                onClick={onCloseOtherWindows}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white rounded-lg cursor-pointer ${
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

      {/* Browser Memory & Resource Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`bg-white border rounded-xl p-3.5 space-y-2 ${
            isMemoryExcessive ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Memória JS em Uso</span>
            <Cpu className={`w-3.5 h-3.5 ${isMemoryExcessive ? 'text-rose-600' : 'text-emerald-700'}`} />
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-lg font-bold font-mono tabular-nums ${
                isMemoryExcessive ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
                ? formatBytes(browserMemory.usedJSHeapBytes)
                : 'Restrito'}
            </span>
            {isMemoryExcessive && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 rounded">
                &gt; 200 MB
              </span>
            )}
          </div>
          {browserMemory.supported && browserMemory.heapLimitBytes ? (
            <div className="space-y-1">
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${barColorClass}`}
                  style={{ width: `${Math.max(2, limitPercent)}%` }}
                />
              </div>
              <p className="text-[11px] font-mono tabular-nums text-slate-500">
                {limitPercent}% do limite ({formatBytes(browserMemory.heapLimitBytes)})
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              {deviceMemoryGb ? `RAM estimada: ~${deviceMemoryGb} GB` : 'Navegador sem performance.memory'}
            </p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Heap Alocado</span>
            <span className="font-mono text-[11px] text-slate-400">V8 JS</span>
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
            {browserMemory.supported && browserMemory.totalJSHeapBytes !== null
              ? formatBytes(browserMemory.totalJSHeapBytes)
              : `${domNodesCount.toLocaleString('pt-BR')} nós`}
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            {browserMemory.supported
              ? `${allocatedPercent}% utilizado do heap alocado`
              : 'Elementos DOM ativos na aba'}
          </p>
        </div>

        <div
          className={`bg-white border rounded-xl p-3.5 space-y-2 ${
            isWindowStackCritical
              ? 'border-rose-300 bg-rose-50/40'
              : isWindowStackWarn
              ? 'border-amber-300 bg-amber-50/40'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pilha de Janelas</span>
            <Layers
              className={`w-3.5 h-3.5 ${
                isWindowStackCritical
                  ? 'text-rose-600'
                  : isWindowStackWarn
                  ? 'text-amber-600'
                  : 'text-sky-700'
              }`}
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-lg font-bold font-mono tabular-nums ${
                isWindowStackCritical
                  ? 'text-rose-700'
                  : isWindowStackWarn
                  ? 'text-amber-700'
                  : 'text-slate-900'
              }`}
            >
              {windows.length}/{WINDOW_STACK_OVERFLOW_LIMIT}
            </span>
            {isWindowStackCritical && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 rounded">
                Estouro
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            {visibleCount} visível(is) · {minimizedCount} min. · z:{maxZIndex}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>DOM &amp; Cache da Sessão</span>
            <span className="font-mono text-[11px] text-slate-400">DOM</span>
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
            {domNodesCount.toLocaleString('pt-BR')}
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            {updatesCount} updates · {projectsCount} proj. · {shortcutsCount} atalhos
          </p>
        </div>
      </div>

      {!browserMemory.supported && (
        <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
          O navegador atual não expõe <code className="font-mono">performance.memory</code> (recurso disponível em navegadores Chromium como Chrome e Edge). As contagens de elementos DOM e pilha de janelas continuam sendo monitoradas em tempo real.
        </div>
      )}

      {/* Active Windows / Processes Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Processos e Janelas do Sistema ({windows.length})
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={visibleCount === 0}
              onClick={onMinimizeAll}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
              <span>Minimizar todas</span>
            </button>
            <button
              type="button"
              disabled={otherWindowsCount === 0}
              onClick={onCloseOtherWindows}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Encerrar outras ({otherWindowsCount})</span>
            </button>
          </div>
        </div>

        {sortedWindows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma janela aberta no momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3.5">Janela / Processo</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3">Dimensão</th>
                  <th className="py-2.5 px-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedWindows.map((win) => {
                  const isFocused = activeWindowId === win.id && !win.minimized;
                  const isSelf = win.mode === 'task-manager';
                  return (
                    <tr
                      key={`tm-row-${win.id}`}
                      onContextMenu={(e) => handleRowContextMenu(e, win.id)}
                      className={
                        selectedProcessId === win.id
                          ? 'bg-sky-50/70'
                          : isFocused
                          ? 'bg-emerald-50/40'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <span className="text-slate-700 shrink-0">
                            {renderWindowIcon(win.iconKey, 'w-4 h-4')}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                              {win.title}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400">
                              ID: {win.id} · z:{win.zIndex}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                        {getWindowModeLabel(win.mode)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {win.minimized ? (
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 rounded">
                            Minimizada
                          </span>
                        ) : isFocused ? (
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-200 rounded">
                            Ativa em foco
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium bg-sky-50 text-sky-800 border border-sky-200 rounded">
                            Segundo plano
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600">
                        {win.maximized
                          ? 'Maximizada'
                          : `${Math.round(win.width)}×${Math.round(win.height)}`}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {(!isFocused || win.minimized) && (
                            <button
                              type="button"
                              onClick={() => onFocusWindow(win.id)}
                              title={win.minimized ? 'Restaurar janela' : 'Trazer para frente'}
                              className="px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                            >
                              {win.minimized ? 'Restaurar' : 'Focar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openProcessProperties(win.id)}
                            title="Verificar propriedades do processo"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 cursor-pointer"
                          >
                            <Info className="w-3 h-3" />
                            <span>Propriedades</span>
                          </button>
                          {!win.minimized && (
                            <button
                              type="button"
                              onClick={() => onMinimizeWindow(win.id)}
                              title="Minimizar janela"
                              className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleMaximizeWindow(win.id)}
                            title={win.maximized ? 'Restaurar tamanho' : 'Maximizar janela'}
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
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
                            title={isSelf ? 'Fechar Gerenciador de Tarefas' : 'Finalizar tarefa (Fechar janela)'}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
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

            <div className="my-1 border-t border-slate-100" />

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

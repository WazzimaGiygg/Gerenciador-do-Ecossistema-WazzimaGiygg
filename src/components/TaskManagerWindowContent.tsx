import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Layers,
  Minimize2,
  Minus,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { BrowserMemoryInfo, formatBytes, readBrowserMemory } from '../utils/firebaseTelemetry';

export interface TaskManagerWindowEntry {
  id: string;
  title: string;
  iconKey: string;
  mode: string;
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
  renderWindowIcon: (iconKey: string, className?: string) => React.ReactNode;
  onFocusWindow: (windowId: string) => void;
  onMinimizeWindow: (windowId: string) => void;
  onToggleMaximizeWindow: (windowId: string) => void;
  onCloseWindow: (windowId: string) => void;
  onMinimizeAll: () => void;
  onCloseOtherWindows: () => void;
}

function getWindowModeLabel(mode: string): string {
  if (mode === 'task-manager') return 'Gerenciador';
  if (mode === 'live-updates') return 'Monitor Ao Vivo';
  if (mode.startsWith('app-')) return 'App Interno';
  return 'Iframe Web';
}

export const TaskManagerWindowContent: React.FC<TaskManagerWindowContentProps> = ({
  windows,
  activeWindowId,
  updatesCount,
  projectsCount,
  shortcutsCount,
  renderWindowIcon,
  onFocusWindow,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onCloseWindow,
  onMinimizeAll,
  onCloseOtherWindows,
}) => {
  const [browserMemory, setBrowserMemory] = useState<BrowserMemoryInfo>(() => readBrowserMemory());
  const [domNodesCount, setDomNodesCount] = useState<number>(() =>
    typeof document !== 'undefined' ? document.querySelectorAll('*').length : 0
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());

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

  useEffect(() => {
    const timer = window.setInterval(refreshMetrics, 1500);
    return () => window.clearInterval(timer);
  }, [refreshMetrics]);

  const sortedWindows = useMemo(
    () => [...windows].sort((a, b) => b.zIndex - a.zIndex),
    [windows]
  );

  const visibleCount = windows.filter((w) => !w.minimized).length;
  const minimizedCount = windows.filter((w) => w.minimized).length;
  const otherWindowsCount = windows.filter((w) => w.mode !== 'task-manager').length;

  const usedBytes = browserMemory.usedJSHeapBytes ?? 0;
  const totalBytes = browserMemory.totalJSHeapBytes ?? 0;
  const limitBytes = browserMemory.heapLimitBytes ?? 0;
  const limitPercent =
    browserMemory.supported && limitBytes > 0
      ? Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10)
      : 0;
  const allocatedPercent =
    browserMemory.supported && totalBytes > 0
      ? Math.min(100, Math.round((usedBytes / totalBytes) * 1000) / 10)
      : 0;

  const barColorClass =
    limitPercent >= 80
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
              Monitore o uso de memória do navegador e gerencie todas as janelas abertas no Desktop.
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

      {/* Browser Memory & Resource Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Memória JS em Uso</span>
            <Cpu className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
            {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
              ? formatBytes(browserMemory.usedJSHeapBytes)
              : 'Restrito'}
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

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Janelas Abertas</span>
            <Layers className="w-3.5 h-3.5 text-sky-700" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
            {windows.length}
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            {visibleCount} visível(is) · {minimizedCount} minimizada(s)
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
          O navegador atual não expõe <code className="font-mono">performance.memory</code> (recurso disponível em navegadores Chromium como Chrome e Edge). As contagens de elementos DOM e janelas ativas continuam sendo monitoradas em tempo real.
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
                      className={isFocused ? 'bg-emerald-50/40' : 'hover:bg-slate-50'}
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
    </div>
  );
};

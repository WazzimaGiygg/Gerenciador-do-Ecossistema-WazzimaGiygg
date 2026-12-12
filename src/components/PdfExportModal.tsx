import React, { useMemo, useState } from 'react';
import { Calendar, Download, FileText, X } from 'lucide-react';
import { ProjectRecord, UpdateRecord } from '../types';
import {
  filterUpdatesForReport,
  formatReportPeriodLabel,
  generateUpdatesPdfReport,
  getUpdateDate,
  MONTH_NAMES_PT,
  PdfReportFilterOptions,
  PdfReportPeriodMode,
  toLocalIsoDate,
} from '../utils/pdfReport';

import { DateFilterValue } from '../utils/dateFilter';

interface PdfExportModalProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  defaultProjectId: string;
  defaultDateFilter?: DateFilterValue;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  projects,
  updates,
  defaultProjectId,
  defaultDateFilter,
  onClose,
}) => {
  const now = useMemo(() => new Date(), []);
  const [periodMode, setPeriodMode] = useState<PdfReportPeriodMode>(() => {
    if (defaultDateFilter?.mode === 'exact') return 'day';
    if (defaultDateFilter?.mode === 'month') return 'month';
    if (defaultDateFilter?.mode === 'year') return 'year';
    return 'day';
  });
  const [selectedDay, setSelectedDay] = useState<string>(
    () => defaultDateFilter?.exactDate || toLocalIsoDate(now)
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    defaultDateFilter && defaultDateFilter.month !== 'all'
      ? defaultDateFilter.month
      : now.getMonth() + 1
  );
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    defaultDateFilter && defaultDateFilter.year !== 'all'
      ? defaultDateFilter.year
      : now.getFullYear()
  );
  const [projectId, setProjectId] = useState<string>(defaultProjectId || 'all');
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([now.getFullYear()]);
    for (const u of updates) {
      yearSet.add(getUpdateDate(u).getFullYear());
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [updates, now]);

  const filterOptions: PdfReportFilterOptions = useMemo(
    () => ({
      periodMode,
      selectedDay,
      selectedMonth,
      selectedYear,
      projectId,
    }),
    [periodMode, selectedDay, selectedMonth, selectedYear, projectId]
  );

  const matchingUpdates = useMemo(() => {
    return filterUpdatesForReport(updates, filterOptions);
  }, [updates, filterOptions]);

  const periodLabel = useMemo(() => {
    return formatReportPeriodLabel(filterOptions);
  }, [filterOptions]);

  const handleDownloadPdf = () => {
    setExporting(true);
    setStatusMessage(null);
    try {
      const result = generateUpdatesPdfReport(updates, projects, filterOptions);
      setStatusMessage(`PDF "${result.fileName}" gerado com ${result.count} registro(s).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Erro ao gerar arquivo PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Exportar Lista de Relatórios em PDF
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
            aria-label="Fechar exportação em PDF"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Segmented Period Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Agrupamento por período
            </label>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'day', label: 'Por Dia' },
                  { id: 'month', label: 'Por Mês' },
                  { id: 'year', label: 'Por Ano' },
                  { id: 'all', label: 'Todo o Período' },
                ] as { id: PdfReportPeriodMode; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPeriodMode(tab.id);
                    setStatusMessage(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    periodMode === tab.id
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Period Controls + Project Scope */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {periodMode === 'day' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Selecionar Dia
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={selectedDay}
                    onChange={(e) => {
                      setSelectedDay(e.target.value);
                      setStatusMessage(null);
                    }}
                    className="w-full h-9 pl-9 pr-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}

            {periodMode === 'month' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mês</label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => {
                      setSelectedMonth(Number(e.target.value));
                      setStatusMessage(null);
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {MONTH_NAMES_PT.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ano</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(Number(e.target.value));
                      setStatusMessage(null);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {periodMode === 'year' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Selecionar Ano
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(Number(e.target.value));
                    setStatusMessage(null);
                  }}
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodMode === 'all' && (
              <div className="flex items-end">
                <div className="w-full h-9 px-3 flex items-center text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg">
                  Inclui todos os registros desde o início
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Projeto / Aba
              </label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setStatusMessage(null);
                }}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="all">Todos os projetos ({projects.length})</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.prefix})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Preview Summary & Mini Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{periodLabel}</span>
              <span className="font-mono tabular-nums text-emerald-800 font-semibold">
                {matchingUpdates.length} relatório(s) encontrado(s)
              </span>
            </div>

            {matchingUpdates.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-slate-600">
                  Nenhum update registrado em <strong className="font-medium">{periodLabel}</strong>.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {periodMode === 'day' && (
                    <button
                      type="button"
                      onClick={() => setPeriodMode('month')}
                      className="text-xs font-medium text-emerald-800 hover:underline underline-offset-4 cursor-pointer"
                    >
                      Ver por Mês ({MONTH_NAMES_PT[selectedMonth - 1]})
                    </button>
                  )}
                  {periodMode !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setPeriodMode('all')}
                      className="text-xs font-medium text-slate-700 hover:underline underline-offset-4 cursor-pointer"
                    >
                      Ver Todo o Período
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3 w-36">ID Update</th>
                      <th className="py-2 px-3 w-40">Projeto</th>
                      <th className="py-2 px-3">Descrição</th>
                      <th className="py-2 px-3 w-28 text-right">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {matchingUpdates.slice(0, 12).map((item) => {
                      const dt = getUpdateDate(item);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-semibold text-emerald-800 whitespace-nowrap">
                            {item.updateCode}
                          </td>
                          <td className="py-2 px-3 text-slate-700 truncate max-w-[160px]">
                            {item.projectName}
                          </td>
                          <td className="py-2 px-3 text-slate-800 truncate max-w-[230px]">
                            {item.description}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {new Intl.DateTimeFormat('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(dt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {matchingUpdates.length > 12 && (
                  <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-100 font-mono tabular-nums">
                    + {matchingUpdates.length - 12} outro(s) registro(s) serão incluídos no PDF.
                  </div>
                )}
              </div>
            )}
          </div>

          {statusMessage && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs text-emerald-900">
              {statusMessage}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Formato A4 paisagem · tabela completa com paginação
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={exporting || matchingUpdates.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Gerando PDF...' : 'Baixar Relatório PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

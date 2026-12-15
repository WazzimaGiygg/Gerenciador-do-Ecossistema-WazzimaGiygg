import React, { useMemo, useState } from 'react';
import {
  BookOpenText,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Filter,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { ProjectRecord, ReportSortOrder, UpdateRecord } from '../types';
import { getCategoryThemeForName, ResolvedCategoryItem } from '../utils/siteCategories';
import { ResolvedUpdatePreset } from '../utils/updatePresets';
import {
  filterUpdatesForReport,
  generateDailyNarrativePdfReport,
  getUpdateDate,
  toLocalIsoDate,
} from '../utils/pdfReport';
import { FormattedRichText } from './FormattedRichText';

interface DailyReportViewProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  categories: ResolvedCategoryItem[];
  updatePresets: ResolvedUpdatePreset[];
  isAdmin: boolean;
  onOpenInsertUpdate?: () => void;
  onOpenPdfModal?: () => void;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const dt =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

function formatLongPtDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

function formatShortChipDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export const DailyReportView: React.FC<DailyReportViewProps> = ({
  projects,
  updates,
  categories,
  updatePresets,
  isAdmin,
  onOpenInsertUpdate,
  onOpenPdfModal,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const yesterdayIso = useMemo(() => shiftIsoDate(todayIso, -1), [todayIso]);

  // Default to today if there are updates today, otherwise most recent date with updates (or today)
  const recentDatesWithCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of updates) {
      const iso = toLocalIsoDate(getUpdateDate(u));
      map.set(iso, (map.get(iso) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 10);
  }, [updates]);

  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const hasToday = updates.some((u) => toLocalIsoDate(getUpdateDate(u)) === todayIso);
    if (hasToday || recentDatesWithCounts.length === 0) return todayIso;
    return recentDatesWithCounts[0][0];
  });
  const [projectId, setProjectId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyDetailed, setOnlyDetailed] = useState<boolean>(false);
  const [sortOrder, setSortOrder] = useState<ReportSortOrder>('newest');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const dayEntries = useMemo(() => {
    const base = filterUpdatesForReport(updates, {
      periodMode: 'day',
      selectedDay,
      selectedMonth: Number(selectedDay.slice(5, 7)) || new Date().getMonth() + 1,
      selectedYear: Number(selectedDay.slice(0, 4)) || new Date().getFullYear(),
      projectId,
      categories: categoryFilter === 'all' ? [] : [categoryFilter],
      publishScope: isAdmin ? 'all' : 'published',
      sortOrder,
      orientation: 'portrait',
      includeSummaryBanner: true,
      reportTitle: 'Relatório Diário Detalhado',
      reportLayout: 'daily_narrative',
    });

    if (!onlyDetailed) return base;
    return base.filter((u) => Boolean(u.formattedDescription && u.formattedDescription.trim()));
  }, [updates, selectedDay, projectId, categoryFilter, isAdmin, sortOrder, onlyDetailed]);

  const detailedCount = useMemo(
    () => dayEntries.filter((u) => Boolean(u.formattedDescription && u.formattedDescription.trim())).length,
    [dayEntries]
  );

  const distinctProjectsCount = useMemo(
    () => new Set(dayEntries.map((u) => u.projectId)).size,
    [dayEntries]
  );

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of dayEntries) {
      const cat = item.category || 'Sistema';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [dayEntries]);

  const handleCopyCode = async (code: string, id: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleExportDailyPdf = () => {
    const parts = selectedDay.split('-');
    const brDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : selectedDay;
    const result = generateDailyNarrativePdfReport(
      onlyDetailed ? dayEntries : updates,
      projects,
      {
        periodMode: 'day',
        selectedDay,
        selectedMonth: Number(parts[1]) || new Date().getMonth() + 1,
        selectedYear: Number(parts[0]) || new Date().getFullYear(),
        projectId,
        categories: categoryFilter === 'all' ? [] : [categoryFilter],
        publishScope: isAdmin ? 'all' : 'published',
        sortOrder,
        orientation: 'portrait',
        includeSummaryBanner: true,
        includeUpdateInfoBoxes: true,
        reportTitle: `Relatório Diário — ${brDate}`,
      },
      categories.map((c) => c.name),
      categories,
      updatePresets
    );
    setExportStatus(`PDF "${result.fileName}" exportado com ${result.count} registro(s).`);
  };

  return (
    <section className="space-y-5">
      {/* Top Daily Navigation & Controls Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => {
                  setSelectedDay((d) => shiftIsoDate(d, -1));
                  setExportStatus(null);
                }}
                title="Dia anterior"
                className="h-9 px-2.5 text-slate-600 hover:bg-slate-100 border-r border-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="relative flex items-center">
                <Calendar className="w-3.5 h-3.5 text-emerald-700 ml-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={selectedDay}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedDay(e.target.value);
                      setExportStatus(null);
                    }
                  }}
                  aria-label="Data do relatório diário"
                  className="h-9 px-2 text-xs font-mono font-semibold text-slate-900 bg-transparent focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDay((d) => shiftIsoDate(d, 1));
                  setExportStatus(null);
                }}
                title="Próximo dia"
                className="h-9 px-2.5 text-slate-600 hover:bg-slate-100 border-l border-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedDay(todayIso);
                setExportStatus(null);
              }}
              className={`h-9 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                selectedDay === todayIso
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Hoje
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedDay(yesterdayIso);
                setExportStatus(null);
              }}
              className={`h-9 px-3 text-xs font-medium rounded-lg border cursor-pointer ${
                selectedDay === yesterdayIso
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Ontem
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onOpenInsertUpdate && (
              <button
                type="button"
                onClick={onOpenInsertUpdate}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Update Detalhado</span>
              </button>
            )}

            <button
              type="button"
              disabled={dayEntries.length === 0}
              onClick={handleExportDailyPdf}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Relatório Diário (PDF)</span>
            </button>

            {onOpenPdfModal && (
              <button
                type="button"
                onClick={onOpenPdfModal}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Personalizar PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Recent Dates Strip */}
        {recentDatesWithCounts.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-medium text-slate-500 shrink-0 mr-1">
              Dias com registros:
            </span>
            {recentDatesWithCounts.map(([iso, count]) => (
              <button
                key={`day-chip-${iso}`}
                type="button"
                onClick={() => {
                  setSelectedDay(iso);
                  setExportStatus(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDay === iso
                    ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{formatShortChipDate(iso)}</span>
                <span className="opacity-75">({count})</span>
              </button>
            ))}
          </div>
        )}

        {/* Secondary Filter Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filtros:</span>
            </div>

            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              aria-label="Filtrar por projeto"
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todos os projetos</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.prefix})
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as ReportSortOrder)}
              aria-label="Ordenação do relatório"
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="newest">Mais recentes primeiro</option>
              <option value="oldest">Ordem cronológica (manhã → noite)</option>
              <option value="project">Agrupados por Projeto</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyDetailed}
              onChange={(e) => setOnlyDetailed(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>Apenas updates com descrição detalhada</span>
          </label>
        </div>

        {exportStatus && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-xs text-emerald-900">
            {exportStatus}
          </div>
        )}
      </div>

      {/* Daily Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpenText className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900 capitalize">
              {formatLongPtDate(selectedDay)}
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            <span className="font-mono font-semibold text-slate-800">{dayEntries.length}</span>{' '}
            update(s) em{' '}
            <span className="font-mono font-semibold text-slate-800">{distinctProjectsCount}</span>{' '}
            projeto(s) ·{' '}
            <span className="font-mono font-semibold text-emerald-800">{detailedCount}</span>{' '}
            com descrição longa formatada
          </p>
        </div>

        {categoryBreakdown.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {categoryBreakdown.map(([catName, count]) => {
              const theme = getCategoryThemeForName(catName, categories);
              return (
                <span
                  key={`daily-cat-${catName}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border rounded-md ${theme.badgeClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                  <span>{catName}:</span>
                  <span className="font-mono tabular-nums">{count}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Daily Narrative Entries List */}
      {dayEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center space-y-3">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900">
            Nenhum update registrado para esta data com os filtros atuais
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Selecione outro dia com registros acima ou insira um novo update com descrição formatada.
          </p>
          {isAdmin && onOpenInsertUpdate && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenInsertUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Inserir update com texto longo
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {dayEntries.map((item, idx) => {
            const theme = getCategoryThemeForName(item.category, categories);
            const dt = getUpdateDate(item);
            const timeLabel = new Intl.DateTimeFormat('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }).format(dt);
            const hasLongDesc = Boolean(item.formattedDescription && item.formattedDescription.trim());

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-900">
                      {item.updateCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(item.updateCode, item.id)}
                      title="Copiar ID Update"
                      className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {item.projectName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded ${theme.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                      {item.category}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        item.published ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {item.published ? 'Publicado' : 'Rascunho'}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {timeLabel}
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                    {item.description}
                  </h3>

                  {hasLongDesc ? (
                    <div className="bg-slate-50/70 border border-slate-200/80 rounded-lg p-3.5 sm:p-4">
                      <FormattedRichText text={item.formattedDescription || ''} />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      Registro resumido sem texto longo adicional.
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

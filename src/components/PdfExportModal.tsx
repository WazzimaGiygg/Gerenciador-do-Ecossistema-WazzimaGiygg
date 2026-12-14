import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Calendar,
  Check,
  Download,
  FileText,
  Layers,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_UPDATE_CATEGORIES,
  ProjectRecord,
  ReportOrientation,
  ReportPeriodMode,
  ReportPresetRecord,
  ReportPublishScope,
  ReportSortOrder,
  UPDATE_CATEGORIES,
  UpdateCategory,
  UpdateRecord,
} from '../types';
import {
  BUILTIN_REPORT_PRESETS,
  BuiltinReportPreset,
  DEFAULT_REPORT_TITLE,
  filterUpdatesForReport,
  formatReportPeriodLabel,
  generateUpdatesPdfReport,
  getUpdateDate,
  MONTH_NAMES_PT,
  PdfReportFilterOptions,
  ReportPresetGroup,
  resolveSavedPresetOptions,
  toLocalIsoDate,
} from '../utils/pdfReport';
import { DateFilterValue } from '../utils/dateFilter';
import { sanitizeTextForDisplay } from '../utils/securityHardening';
import { makeSafeDocId } from '../utils/csvParser';
import { ResolvedCategoryItem } from '../utils/siteCategories';

interface PdfExportModalProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  availableCategories?: ResolvedCategoryItem[];
  defaultProjectId: string;
  defaultDateFilter?: DateFilterValue;
  isAdmin: boolean;
  userUid: string | null;
  onRecordTelemetry?: (delta: { reads?: number; writes?: number; deletes?: number; realtimePushes?: number }) => void;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  projects,
  updates,
  availableCategories,
  defaultProjectId,
  defaultDateFilter,
  isAdmin,
  userUid,
  onRecordTelemetry,
  onClose,
}) => {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toLocalIsoDate(now), [now]);

  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>(() => {
    if (defaultDateFilter?.mode === 'exact') return 'day';
    if (defaultDateFilter?.mode === 'month') return 'month';
    if (defaultDateFilter?.mode === 'year') return 'year';
    return 'day';
  });
  const [selectedDay, setSelectedDay] = useState<string>(
    () => defaultDateFilter?.exactDate || todayIso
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
  const [categories, setCategories] = useState<UpdateCategory[]>([]);
  const [publishScope, setPublishScope] = useState<ReportPublishScope>(
    isAdmin ? 'all' : 'published'
  );
  const [sortOrder, setSortOrder] = useState<ReportSortOrder>('newest');
  const [orientation, setOrientation] = useState<ReportOrientation>('landscape');
  const [includeSummaryBanner, setIncludeSummaryBanner] = useState<boolean>(true);
  const [reportTitle, setReportTitle] = useState<string>(DEFAULT_REPORT_TITLE);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetGroupFilter, setPresetGroupFilter] = useState<'all' | ReportPresetGroup>('all');
  const [presetSearch, setPresetSearch] = useState<string>('');

  // Firebase custom presets state
  const [savedPresets, setSavedPresets] = useState<ReportPresetRecord[]>([]);
  const [presetsLoading, setPresetsLoading] = useState<boolean>(true);
  const [showSaveForm, setShowSaveForm] = useState<boolean>(false);
  const [presetName, setPresetName] = useState<string>('');
  const [presetDesc, setPresetDesc] = useState<string>('');
  const [presetPublic, setPresetPublic] = useState<boolean>(true);
  const [savingPreset, setSavingPreset] = useState<boolean>(false);
  const [presetError, setPresetError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setPresetsLoading(true);
    const presetsQuery = isAdmin
      ? query(collection(db, 'report_presets'), limit(30))
      : query(collection(db, 'report_presets'), where('publicPreset', '==', true), limit(30));

    const unsubscribe = onSnapshot(
      presetsQuery,
      (snapshot) => {
        const rows: ReportPresetRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawCats = Array.isArray(data.categories) ? data.categories : [];
          const validCats = rawCats
            .map((c) => String(c || '').trim())
            .filter((c): c is UpdateCategory => c.length > 0);
          return {
            id: d.id,
            name: String(data.name || d.id),
            description: String(data.description || ''),
            reportTitle: String(data.reportTitle || DEFAULT_REPORT_TITLE),
            periodMode: (data.periodMode || 'all') as ReportPeriodMode,
            selectedDay: String(data.selectedDay || ''),
            selectedMonth: Number(data.selectedMonth || now.getMonth() + 1),
            selectedYear: Number(data.selectedYear || now.getFullYear()),
            projectId: String(data.projectId || 'all'),
            categories: validCats,
            publishScope: (data.publishScope || 'published') as ReportPublishScope,
            sortOrder: (data.sortOrder || 'newest') as ReportSortOrder,
            orientation: (data.orientation || 'landscape') as ReportOrientation,
            includeSummaryBanner: data.includeSummaryBanner !== false,
            publicPreset: Boolean(data.publicPreset),
            createdBy: String(data.createdBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
        setSavedPresets(rows);
        setPresetsLoading(false);
        onRecordTelemetry?.({ reads: Math.max(1, snapshot.docs.length), realtimePushes: 1 });
      },
      (err) => {
        setPresetsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'report_presets');
      }
    );

    return unsubscribe;
  }, [isAdmin, now, onRecordTelemetry]);

  const categoryOptions = useMemo(() => {
    if (availableCategories && availableCategories.length > 0) {
      return availableCategories.filter((c) => isAdmin || c.published).map((c) => c.name);
    }
    return UPDATE_CATEGORIES;
  }, [availableCategories, isAdmin]);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([now.getFullYear()]);
    for (const u of updates) {
      yearSet.add(getUpdateDate(u).getFullYear());
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [updates, now]);

  const presetContext = useMemo(
    () => ({
      todayIso,
      currentMonth: now.getMonth() + 1,
      currentYear: now.getFullYear(),
      activeProjectId: defaultProjectId || 'all',
    }),
    [todayIso, now, defaultProjectId]
  );

  const allAvailablePresets = useMemo<BuiltinReportPreset[]>(() => {
    const base = BUILTIN_REPORT_PRESETS.filter((p) => isAdmin || !p.adminOnly);
    const defaultSet = new Set(DEFAULT_UPDATE_CATEGORIES.map((c) => c.toLowerCase()));
    const dynamicCategoryPresets: BuiltinReportPreset[] = categoryOptions
      .filter((catName) => !defaultSet.has(catName.trim().toLowerCase()))
      .map((catName) => ({
        id: `builtin_cat_${makeSafeDocId(catName)}`,
        name: `Categoria: ${catName}`,
        description: `Todos os registros publicados classificados em "${catName}".`,
        group: 'category' as const,
        resolveOptions: (ctx) => ({
          periodMode: 'all',
          selectedDay: ctx.todayIso,
          selectedMonth: ctx.currentMonth,
          selectedYear: ctx.currentYear,
          projectId: 'all',
          categories: [catName],
          publishScope: 'published',
          sortOrder: 'newest',
          orientation: 'landscape',
          includeSummaryBanner: true,
          reportTitle: `Relatório da Categoria: ${catName}`,
        }),
      }));

    return [...base, ...dynamicCategoryPresets];
  }, [isAdmin, categoryOptions]);

  const visibleBuiltinPresets = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    return allAvailablePresets.filter((p) => {
      if (presetGroupFilter !== 'all' && p.group !== presetGroupFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allAvailablePresets, presetGroupFilter, presetSearch]);

  const filterOptions: PdfReportFilterOptions = useMemo(
    () => ({
      periodMode,
      selectedDay,
      selectedMonth,
      selectedYear,
      projectId,
      categories,
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      reportTitle,
    }),
    [
      periodMode,
      selectedDay,
      selectedMonth,
      selectedYear,
      projectId,
      categories,
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      reportTitle,
    ]
  );

  const matchingUpdates = useMemo(
    () => filterUpdatesForReport(updates, filterOptions),
    [updates, filterOptions]
  );

  const periodLabel = useMemo(() => formatReportPeriodLabel(filterOptions), [filterOptions]);

  const applyFilterOptions = (opts: PdfReportFilterOptions, presetId: string, presetLabel: string) => {
    setPeriodMode(opts.periodMode);
    setSelectedDay(opts.selectedDay || todayIso);
    setSelectedMonth(opts.selectedMonth || now.getMonth() + 1);
    setSelectedYear(opts.selectedYear || now.getFullYear());
    const validProject =
      opts.projectId === 'all' || projects.some((p) => p.id === opts.projectId)
        ? opts.projectId
        : 'all';
    setProjectId(validProject);
    setCategories(opts.categories);
    setPublishScope(!isAdmin && opts.publishScope === 'drafts' ? 'published' : opts.publishScope);
    setSortOrder(opts.sortOrder);
    setOrientation(opts.orientation);
    setIncludeSummaryBanner(opts.includeSummaryBanner);
    setReportTitle(opts.reportTitle || DEFAULT_REPORT_TITLE);
    setActivePresetId(presetId);
    setStatusMessage(`Pré-definição "${presetLabel}" aplicada ao relatório.`);
    setPresetError(null);
  };

  const handleToggleCategory = (cat: UpdateCategory) => {
    setActivePresetId(null);
    setStatusMessage(null);
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleSaveCustomPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !userUid) return;

    const cleanName = sanitizeTextForDisplay(presetName, BLUEPRINT_LIMITS.PRESET_NAME_MAX);
    const cleanDesc = sanitizeTextForDisplay(presetDesc, BLUEPRINT_LIMITS.PRESET_DESC_MAX);
    const cleanTitle =
      sanitizeTextForDisplay(reportTitle, BLUEPRINT_LIMITS.PRESET_TITLE_MAX) ||
      DEFAULT_REPORT_TITLE;

    if (!cleanName) {
      setPresetError('Informe um nome para salvar a pré-definição.');
      return;
    }

    const safeProjectId =
      projectId === 'all' || BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(projectId)
        ? projectId
        : 'all';

    const presetDocId = `preset_${makeSafeDocId(cleanName).slice(0, 40)}_${Date.now().toString(36)}`;
    const payload = {
      name: cleanName,
      description: cleanDesc,
      reportTitle: cleanTitle,
      periodMode,
      selectedDay: periodMode === 'day' ? selectedDay || todayIso : '',
      selectedMonth: Math.min(12, Math.max(1, Number(selectedMonth) || 1)),
      selectedYear: Math.min(2100, Math.max(2000, Number(selectedYear) || now.getFullYear())),
      projectId: safeProjectId,
      categories: categories.slice(0, 5),
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      publicPreset: presetPublic,
      createdBy: userUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    setSavingPreset(true);
    setPresetError(null);
    try {
      await setDoc(doc(db, 'report_presets', presetDocId), payload);
      onRecordTelemetry?.({ writes: 1 });
      setActivePresetId(presetDocId);
      setPresetName('');
      setPresetDesc('');
      setShowSaveForm(false);
      setStatusMessage(`Pré-definição "${cleanName}" salva no Firebase.`);
    } catch (err) {
      setPresetError(
        err instanceof Error ? err.message : 'Erro ao salvar pré-definição no Firebase.'
      );
      handleFirestoreError(err, OperationType.CREATE, `report_presets/${presetDocId}`);
    } finally {
      setSavingPreset(false);
    }
  };

  const handleDeleteSavedPreset = async (preset: ReportPresetRecord) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'report_presets', preset.id));
      onRecordTelemetry?.({ deletes: 1 });
      if (activePresetId === preset.id) {
        setActivePresetId(null);
      }
      setStatusMessage(`Pré-definição "${preset.name}" removida.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `report_presets/${preset.id}`);
    }
  };

  const handleDownloadPdf = (overrideOptions?: PdfReportFilterOptions) => {
    setExporting(true);
    setStatusMessage(null);
    try {
      const targetOptions = overrideOptions || filterOptions;
      const result = generateUpdatesPdfReport(updates, projects, targetOptions, categoryOptions);
      setStatusMessage(`PDF "${result.fileName}" gerado com ${result.count} registro(s).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Erro ao gerar arquivo PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                Relatórios PDF &amp; Pré-definições
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Escolha uma pré-definição pronta ou personalize período, categorias, ordem e formato.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer shrink-0"
            aria-label="Fechar exportação em PDF"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
          {/* Essential Built-in Presets Section */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Pré-definições Importantes
                </h3>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSaveForm((prev) => !prev);
                    setPresetError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {showSaveForm ? 'Cancelar salvamento' : 'Salvar configuração atual'}
                </button>
              )}
            </div>

            {isAdmin && showSaveForm && (
              <form
                onSubmit={(e) => void handleSaveCustomPreset(e)}
                className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3.5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nome da pré-definição
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.PRESET_NAME_MAX}
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="Ex.: Relatório Semanal de Correções"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Descrição curta
                    </label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.PRESET_DESC_MAX}
                      value={presetDesc}
                      onChange={(e) => setPresetDesc(e.target.value)}
                      placeholder="Finalidade deste modelo de relatório..."
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={presetPublic}
                      onChange={(e) => setPresetPublic(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    Visível para todos os visitantes (pré-definição pública)
                  </label>
                  <button
                    type="submit"
                    disabled={savingPreset}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingPreset ? 'Salvando...' : 'Salvar no Firebase'}
                  </button>
                </div>
                {presetError && (
                  <p className="text-xs text-red-700">{presetError}</p>
                )}
              </form>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'all', label: `Todas (${allAvailablePresets.length})` },
                    { id: 'period', label: 'Periódicos' },
                    { id: 'category', label: 'Por Categoria' },
                    { id: 'audit', label: 'Auditoria & Formato' },
                  ] as { id: 'all' | ReportPresetGroup; label: string }[]
                ).map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setPresetGroupFilter(grp.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      presetGroupFilter === grp.id
                        ? 'bg-white text-emerald-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={presetSearch}
                  onChange={(e) => setPresetSearch(e.target.value)}
                  placeholder="Buscar pré-definição..."
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {visibleBuiltinPresets.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-4 text-center text-xs text-slate-500">
                Nenhuma pré-definição encontrada para &ldquo;{presetSearch}&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-0.5">
                {visibleBuiltinPresets.map((preset) => {
                  const resolved = preset.resolveOptions(presetContext);
                  const count = filterUpdatesForReport(updates, resolved).length;
                  const isSelected = activePresetId === preset.id;

                  return (
                    <div
                      key={preset.id}
                      className={`border rounded-lg p-2.5 flex flex-col justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => applyFilterOptions(resolved, preset.id, preset.name)}
                        className="text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 leading-snug">
                            {preset.name}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-emerald-800 shrink-0">
                            {count}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                          {preset.description}
                        </p>
                      </button>

                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
                        <button
                          type="button"
                          onClick={() => applyFilterOptions(resolved, preset.id, preset.name)}
                          className="font-medium text-slate-700 hover:text-emerald-800 cursor-pointer"
                        >
                          {isSelected ? 'Selecionada' : 'Aplicar'}
                        </button>
                        <button
                          type="button"
                          disabled={count === 0 || exporting}
                          onClick={() => {
                            applyFilterOptions(resolved, preset.id, preset.name);
                            handleDownloadPdf(resolved);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Saved Custom Presets from Firebase */}
          {(presetsLoading || savedPresets.length > 0) && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Pré-definições Personalizadas (Firebase)
                </h3>
              </div>

              {presetsLoading ? (
                <p className="text-xs text-slate-500">Carregando pré-definições salvas...</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {savedPresets.map((preset) => {
                    const resolved = resolveSavedPresetOptions(preset, presetContext);
                    const count = filterUpdatesForReport(updates, resolved).length;
                    const isSelected = activePresetId === preset.id;

                    return (
                      <div
                        key={preset.id}
                        className={`border rounded-lg p-2.5 flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                            : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => applyFilterOptions(resolved, preset.id, preset.name)}
                            className="text-left flex-1 min-w-0 cursor-pointer space-y-0.5"
                          >
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {preset.name}
                            </div>
                            {preset.description && (
                              <p className="text-[11px] text-slate-500 line-clamp-2">
                                {preset.description}
                              </p>
                            )}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] font-mono tabular-nums text-emerald-800">
                              {count}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteSavedPreset(preset)}
                                title="Excluir pré-definição"
                                className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 text-[11px]">
                          <span className="text-slate-500">
                            {preset.publicPreset ? 'Pública' : 'Somente Admin'}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => applyFilterOptions(resolved, preset.id, preset.name)}
                              className="font-medium text-slate-700 hover:text-emerald-800 cursor-pointer"
                            >
                              Aplicar
                            </button>
                            <button
                              type="button"
                              disabled={count === 0 || exporting}
                              onClick={() => {
                                applyFilterOptions(resolved, preset.id, preset.name);
                                handleDownloadPdf(resolved);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline disabled:opacity-40 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              PDF
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Period & Scope Controls */}
          <section className="border-t border-slate-200 pt-4 space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Agrupamento por período
              </label>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full">
                {(
                  [
                    { id: 'day', label: 'Por Dia' },
                    { id: 'last7days', label: 'Últimos 7 Dias' },
                    { id: 'last30days', label: 'Últimos 30 Dias' },
                    { id: 'last90days', label: 'Últimos 90 Dias' },
                    { id: 'month', label: 'Por Mês' },
                    { id: 'year', label: 'Por Ano' },
                    { id: 'all', label: 'Todo o Período' },
                  ] as { id: ReportPeriodMode; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPeriodMode(tab.id);
                      setActivePresetId(null);
                      setStatusMessage(null);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                        setActivePresetId(null);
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
                        setActivePresetId(null);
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
                        setActivePresetId(null);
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
                      setActivePresetId(null);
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

              {(periodMode === 'last7days' ||
                periodMode === 'last30days' ||
                periodMode === 'last90days' ||
                periodMode === 'all') && (
                <div className="flex items-end">
                  <div className="w-full h-9 px-3 flex items-center text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg">
                    {periodMode === 'last7days'
                      ? 'Janela móvel dos últimos 7 dias'
                      : periodMode === 'last30days'
                      ? 'Janela móvel dos últimos 30 dias'
                      : periodMode === 'last90days'
                      ? 'Janela móvel trimestral dos últimos 90 dias'
                      : 'Inclui todos os registros desde o início'}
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
                    setActivePresetId(null);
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ordenação da tabela
                </label>
                <select
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value as ReportSortOrder);
                    setActivePresetId(null);
                  }}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="newest">Mais recentes primeiro</option>
                  <option value="oldest">Mais antigos primeiro</option>
                  <option value="project">Agrupado por Projeto</option>
                  <option value="code">Ordenado por ID Update</option>
                </select>
              </div>
            </div>

            {/* Categories + Status + PDF Title & Orientation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Categorias incluídas ({categories.length === 0 ? 'Todas' : categories.length})
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCategories([]);
                      setActivePresetId(null);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      categories.length === 0
                        ? 'bg-emerald-700 text-white border-emerald-700 font-medium'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Todas
                  </button>
                  {categoryOptions.map((cat) => {
                    const active = categories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-medium'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Visibilidade / Status
                  </label>
                  <select
                    value={publishScope}
                    onChange={(e) => {
                      setPublishScope(e.target.value as ReportPublishScope);
                      setActivePresetId(null);
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="published">Somente Publicados</option>
                    {isAdmin && <option value="all">Publicados + Rascunhos</option>}
                    {isAdmin && <option value="drafts">Somente Rascunhos</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Orientação A4
                  </label>
                  <select
                    value={orientation}
                    onChange={(e) => {
                      setOrientation(e.target.value as ReportOrientation);
                      setActivePresetId(null);
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="landscape">Paisagem (Horizontal)</option>
                    <option value="portrait">Retrato (Vertical)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Título impresso no cabeçalho do PDF
                </label>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.PRESET_TITLE_MAX}
                  value={reportTitle}
                  onChange={(e) => {
                    setReportTitle(e.target.value);
                    setActivePresetId(null);
                  }}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 sm:mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSummaryBanner}
                  onChange={(e) => {
                    setIncludeSummaryBanner(e.target.checked);
                    setActivePresetId(null);
                  }}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Incluir resumo de categorias
              </label>
            </div>
          </section>

          {/* Preview Summary & Mini Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{periodLabel}</span>
              <span className="font-mono tabular-nums text-emerald-800 font-semibold">
                {matchingUpdates.length} registro(s) encontrado(s)
              </span>
            </div>

            {matchingUpdates.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-slate-600">
                  Nenhum update encontrado para{' '}
                  <strong className="font-medium">{periodLabel}</strong> com os filtros atuais.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {periodMode === 'day' && (
                    <button
                      type="button"
                      onClick={() => setPeriodMode('last7days')}
                      className="text-xs font-medium text-emerald-800 hover:underline underline-offset-4 cursor-pointer"
                    >
                      Expandir para Últimos 7 Dias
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
              <div className="max-h-52 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3 w-36">ID Update</th>
                      <th className="py-2 px-3 w-36">Projeto</th>
                      <th className="py-2 px-3">Descrição</th>
                      <th className="py-2 px-3 w-24">Categoria</th>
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
                          <td className="py-2 px-3 text-slate-700 truncate max-w-[140px]">
                            {item.projectName}
                          </td>
                          <td className="py-2 px-3 text-slate-800 truncate max-w-[220px]">
                            {item.description}
                          </td>
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {item.category}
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
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Formato A4 {orientation === 'landscape' ? 'paisagem' : 'retrato'} · pré-definições sincronizadas no Firebase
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
              onClick={() => handleDownloadPdf()}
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

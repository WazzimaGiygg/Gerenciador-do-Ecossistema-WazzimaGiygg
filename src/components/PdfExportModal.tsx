import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Layers,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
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
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  CategoryColorToken,
  DEFAULT_UPDATE_CATEGORIES,
  ProjectRecord,
  ReportInfoBox,
  ReportOrientation,
  ReportPeriodMode,
  ReportPresetRecord,
  ReportPublishScope,
  ReportSortOrder,
  UPDATE_CATEGORIES,
  UpdateCategory,
  UpdateRecord,
  WikiInfoBoxTone,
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
import {
  CATEGORY_COLOR_PALETTE,
  getCategoryThemeForName,
  ResolvedCategoryItem,
} from '../utils/siteCategories';
import { ResolvedUpdatePreset } from '../utils/updatePresets';
import {
  BUILTIN_REPORT_INFOBOXES,
  buildUpdateLinkedInfoBoxes,
  WIKI_INFOBOX_TONES,
  WIKI_TONE_LIST,
} from '../utils/wikiInfoBoxes';

interface PdfExportModalProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  availableCategories?: ResolvedCategoryItem[];
  availableUpdatePresets?: ResolvedUpdatePreset[];
  defaultProjectId: string;
  defaultCategoryFilter?: string;
  defaultDateFilter?: DateFilterValue;
  isAdmin: boolean;
  userUid: string | null;
  onQuickCreateCategory?: (payload: {
    name: string;
    color: CategoryColorToken;
    description?: string;
    published?: boolean;
  }) => Promise<void>;
  onRecordTelemetry?: (delta: { reads?: number; writes?: number; deletes?: number; realtimePushes?: number }) => void;
  onClose: () => void;
}

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  projects,
  updates,
  availableCategories,
  availableUpdatePresets = [],
  defaultProjectId,
  defaultCategoryFilter,
  defaultDateFilter,
  isAdmin,
  userUid,
  onQuickCreateCategory,
  onRecordTelemetry,
  onClose,
}) => {
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toLocalIsoDate(now), [now]);

  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>(() => {
    if (defaultDateFilter?.mode === 'exact' || defaultDateFilter?.mode === 'yesterday') return 'day';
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
  const [categories, setCategories] = useState<UpdateCategory[]>(() =>
    defaultCategoryFilter && defaultCategoryFilter !== 'all' ? [defaultCategoryFilter] : []
  );
  const [selectedUpdatePresets, setSelectedUpdatePresets] = useState<string[]>([]);
  const [includePresetColumn, setIncludePresetColumn] = useState<boolean>(false);
  const [includeUpdateInfoBoxes, setIncludeUpdateInfoBoxes] = useState<boolean>(true);
  const [infoBoxes, setInfoBoxes] = useState<ReportInfoBox[]>([]);
  const [publishScope, setPublishScope] = useState<ReportPublishScope>(
    isAdmin ? 'all' : 'published'
  );
  const [sortOrder, setSortOrder] = useState<ReportSortOrder>('newest');
  const [orientation, setOrientation] = useState<ReportOrientation>('landscape');
  const [includeSummaryBanner, setIncludeSummaryBanner] = useState<boolean>(true);
  const [reportLayout, setReportLayout] = useState<'table' | 'daily_narrative'>('table');
  const [reportTitle, setReportTitle] = useState<string>(DEFAULT_REPORT_TITLE);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetGroupFilter, setPresetGroupFilter] = useState<'all' | ReportPresetGroup>('all');
  const [presetSearch, setPresetSearch] = useState<string>('');

  // Wikipedia-style report InfoBox creator/editor (rendered exclusively in PDF)
  const [showInfoBoxForm, setShowInfoBoxForm] = useState(false);
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [boxDraftName, setBoxDraftName] = useState('');
  const [boxDraftTone, setBoxDraftTone] = useState<WikiInfoBoxTone>('info');
  const [boxDraftTitle, setBoxDraftTitle] = useState('');
  const [boxDraftBody, setBoxDraftBody] = useState('');
  const [boxDraftMeta, setBoxDraftMeta] = useState('');
  const [boxDraftPlacement, setBoxDraftPlacement] = useState<'top' | 'bottom'>('top');
  const [boxError, setBoxError] = useState<string | null>(null);

  // Inline quick category creator state
  const [showQuickCatForm, setShowQuickCatForm] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatColor, setQuickCatColor] = useState<CategoryColorToken>('blue');
  const [savingQuickCat, setSavingQuickCat] = useState(false);
  const [quickCatError, setQuickCatError] = useState<string | null>(null);

  // Firebase custom presets state
  const [savedPresets, setSavedPresets] = useState<ReportPresetRecord[]>([]);
  const [presetsLoading, setPresetsLoading] = useState<boolean>(true);
  const [showSaveForm, setShowSaveForm] = useState<boolean>(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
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
          const rawPresets = Array.isArray(data.presets) ? data.presets : [];
          const validPresets = rawPresets
            .map((p) => String(p || '').trim())
            .filter((p) => p.length > 0);
          const rawInfoBoxes = Array.isArray(data.infoBoxes) ? data.infoBoxes : [];
          const validInfoBoxes: ReportInfoBox[] = rawInfoBoxes
            .slice(0, BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT)
            .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
            .map((b, idx) => ({
              id: String(b.id || `box_${idx}`).slice(0, 64),
              name: String(b.name || 'Informação').slice(0, BLUEPRINT_LIMITS.PRESET_NAME_MAX),
              tone: (['info', 'warning', 'alert', 'success', 'note'].includes(String(b.tone))
                ? String(b.tone)
                : 'info') as WikiInfoBoxTone,
              title: String(b.title || 'Informação').slice(0, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX),
              body: String(b.body || '').slice(0, BLUEPRINT_LIMITS.INFOBOX_BODY_MAX),
              ...(b.metaLabel
                ? { metaLabel: String(b.metaLabel).slice(0, BLUEPRINT_LIMITS.INFOBOX_META_MAX) }
                : {}),
              placement: b.placement === 'bottom' ? ('bottom' as const) : ('top' as const),
            }))
            .filter((b) => b.body.length > 0);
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
            presets: validPresets,
            includePresetColumn: Boolean(data.includePresetColumn),
            includeUpdateInfoBoxes: data.includeUpdateInfoBoxes !== false,
            infoBoxes: validInfoBoxes,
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

  const usedUpdatePresetNames = useMemo(() => {
    const names = new Set<string>();
    for (const u of updates) {
      const p = (u.preset || '').trim();
      if (p) names.add(p);
    }
    for (const p of availableUpdatePresets) {
      if (p.name.trim()) names.add(p.name.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [updates, availableUpdatePresets]);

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
          presets: [],
          includePresetColumn: true,
          publishScope: isAdmin ? 'all' : 'published',
          sortOrder: 'newest',
          orientation: 'landscape',
          includeSummaryBanner: true,
          reportTitle: `Relatório da Categoria: ${catName}`,
        }),
      }));

    const activePresetTags = Array.from(
      new Set(updates.map((u) => (u.preset || '').trim()).filter(Boolean))
    );
    const dynamicUpdatePresetReports: BuiltinReportPreset[] = activePresetTags.map((tagName) => ({
      id: `builtin_updpreset_${makeSafeDocId(tagName)}`,
      name: `Update: ${tagName}`,
      description: `Todos os updates marcados com a pré-definição "${tagName}".`,
      group: 'preset' as const,
      resolveOptions: (ctx) => ({
        periodMode: 'all',
        selectedDay: ctx.todayIso,
        selectedMonth: ctx.currentMonth,
        selectedYear: ctx.currentYear,
        projectId: 'all',
        categories: [],
        presets: [tagName],
        includePresetColumn: true,
        publishScope: isAdmin ? 'all' : 'published',
        sortOrder: 'newest',
        orientation: 'landscape',
        includeSummaryBanner: true,
        reportTitle: `Relatório por Pré-definição: ${tagName}`,
      }),
    }));

    return [...base, ...dynamicCategoryPresets, ...dynamicUpdatePresetReports];
  }, [isAdmin, categoryOptions, updates]);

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
      presets: selectedUpdatePresets,
      includePresetColumn,
      includeUpdateInfoBoxes,
      infoBoxes,
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      reportTitle,
      reportLayout,
    }),
    [
      periodMode,
      selectedDay,
      selectedMonth,
      selectedYear,
      projectId,
      categories,
      selectedUpdatePresets,
      includePresetColumn,
      includeUpdateInfoBoxes,
      infoBoxes,
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      reportTitle,
      reportLayout,
    ]
  );

  // Updates matching current period/project/visibility (ignoring category/preset chips) for live chip counts
  const scopeBaseUpdates = useMemo(
    () =>
      filterUpdatesForReport(updates, {
        ...filterOptions,
        categories: [],
        presets: [],
      }),
    [updates, filterOptions]
  );

  const categoryChipCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of scopeBaseUpdates) {
      const k = (u.category || '').trim().toLowerCase();
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [scopeBaseUpdates]);

  const presetChipCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of scopeBaseUpdates) {
      const p = (u.preset || '').trim().toLowerCase();
      if (p) map.set(p, (map.get(p) || 0) + 1);
    }
    return map;
  }, [scopeBaseUpdates]);

  const matchingUpdates = useMemo(
    () => filterUpdatesForReport(updates, filterOptions),
    [updates, filterOptions]
  );

  const previewCategoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of matchingUpdates) {
      const k = u.category.trim();
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [matchingUpdates]);

  const autoUpdateInfoBoxes = useMemo(
    () => buildUpdateLinkedInfoBoxes(matchingUpdates, availableUpdatePresets),
    [matchingUpdates, availableUpdatePresets]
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
    setSelectedUpdatePresets(opts.presets || []);
    setIncludePresetColumn(Boolean(opts.includePresetColumn));
    setIncludeUpdateInfoBoxes(opts.includeUpdateInfoBoxes !== false);
    if (Array.isArray(opts.infoBoxes)) {
      setInfoBoxes(opts.infoBoxes);
    }
    setPublishScope(!isAdmin && opts.publishScope === 'drafts' ? 'published' : opts.publishScope);
    setSortOrder(opts.sortOrder);
    setOrientation(opts.orientation);
    setIncludeSummaryBanner(opts.includeSummaryBanner);
    setReportLayout(opts.reportLayout === 'daily_narrative' ? 'daily_narrative' : 'table');
    setReportTitle(opts.reportTitle || DEFAULT_REPORT_TITLE);
    setActivePresetId(presetId);
    setStatusMessage(`Pré-definição "${presetLabel}" aplicada ao relatório.`);
    setPresetError(null);
  };

  const handleToggleBuiltinInfoBox = (builtinBox: ReportInfoBox) => {
    setActivePresetId(null);
    setStatusMessage(null);
    setInfoBoxes((prev) => {
      const exists = prev.some((b) => b.id === builtinBox.id);
      if (exists) {
        return prev.filter((b) => b.id !== builtinBox.id);
      }
      if (prev.length >= BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT) {
        setBoxError(`Máximo de ${BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT} caixas de informação por relatório.`);
        return prev;
      }
      setBoxError(null);
      return [...prev, { ...builtinBox }];
    });
  };

  const handleOpenNewInfoBox = () => {
    setEditingBoxId(null);
    setBoxDraftName('');
    setBoxDraftTone('info');
    setBoxDraftTitle('');
    setBoxDraftBody('');
    setBoxDraftMeta('');
    setBoxDraftPlacement('top');
    setBoxError(null);
    setShowInfoBoxForm((prev) => !prev);
  };

  const handleStartEditInfoBox = (box: ReportInfoBox) => {
    setEditingBoxId(box.id);
    setBoxDraftName(box.name);
    setBoxDraftTone(box.tone);
    setBoxDraftTitle(box.title);
    setBoxDraftBody(box.body);
    setBoxDraftMeta(box.metaLabel || '');
    setBoxDraftPlacement(box.placement === 'bottom' ? 'bottom' : 'top');
    setBoxError(null);
    setShowInfoBoxForm(true);
  };

  const handleSaveInfoBox = () => {
    setBoxError(null);
    const cleanTitle = sanitizeTextForDisplay(boxDraftTitle, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX);
    const cleanBody = sanitizeTextForDisplay(boxDraftBody, BLUEPRINT_LIMITS.INFOBOX_BODY_MAX);
    const cleanName =
      sanitizeTextForDisplay(boxDraftName || cleanTitle, BLUEPRINT_LIMITS.PRESET_NAME_MAX) ||
      cleanTitle;
    const cleanMeta = sanitizeTextForDisplay(boxDraftMeta, BLUEPRINT_LIMITS.INFOBOX_META_MAX);

    if (!cleanTitle) {
      setBoxError('Informe o título da caixa de informação.');
      return;
    }
    if (!cleanBody) {
      setBoxError('Informe o conteúdo da caixa de informação que aparecerá no PDF.');
      return;
    }

    if (!editingBoxId && infoBoxes.length >= BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT) {
      setBoxError(`Limite máximo de ${BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT} caixas personalizadas atingido.`);
      return;
    }

    const nextBox: ReportInfoBox = {
      id: editingBoxId || `wiki_${Date.now().toString(36)}`,
      name: cleanName,
      tone: boxDraftTone,
      title: cleanTitle,
      body: cleanBody,
      ...(cleanMeta ? { metaLabel: cleanMeta } : {}),
      placement: boxDraftPlacement,
    };

    setInfoBoxes((prev) =>
      editingBoxId ? prev.map((b) => (b.id === editingBoxId ? nextBox : b)) : [...prev, nextBox]
    );
    setActivePresetId(null);
    setEditingBoxId(null);
    setShowInfoBoxForm(false);
    setStatusMessage(`Caixa "${cleanTitle}" adicionada para exibição exclusiva no PDF.`);
  };

  const handleRemoveInfoBox = (id: string) => {
    setInfoBoxes((prev) => prev.filter((b) => b.id !== id));
    setActivePresetId(null);
    if (editingBoxId === id) {
      setEditingBoxId(null);
      setShowInfoBoxForm(false);
    }
  };

  const handleToggleCategory = (cat: UpdateCategory) => {
    setActivePresetId(null);
    setStatusMessage(null);
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleToggleUpdatePreset = (presetLabel: string) => {
    setActivePresetId(null);
    setStatusMessage(null);
    setSelectedUpdatePresets((prev) =>
      prev.includes(presetLabel)
        ? prev.filter((item) => item !== presetLabel)
        : [...prev, presetLabel]
    );
  };

  const handleCreateQuickCategoryInExport = async () => {
    if (!onQuickCreateCategory) return;
    setQuickCatError(null);
    const cleanName = quickCatName.trim();
    if (
      cleanName.length < BLUEPRINT_LIMITS.CATEGORY_NAME_MIN ||
      cleanName.length > BLUEPRINT_LIMITS.CATEGORY_NAME_MAX
    ) {
      setQuickCatError('O nome da categoria deve ter entre 1 e 40 caracteres.');
      return;
    }

    setSavingQuickCat(true);
    try {
      await onQuickCreateCategory({
        name: cleanName,
        color: quickCatColor,
        published: true,
      });
      setCategories((prev) => (prev.includes(cleanName) ? prev : [...prev, cleanName]));
      setQuickCatName('');
      setShowQuickCatForm(false);
      setStatusMessage(`Categoria "${cleanName}" criada e selecionada no filtro do PDF.`);
    } catch (err) {
      setQuickCatError(err instanceof Error ? err.message : 'Erro ao criar categoria.');
    } finally {
      setSavingQuickCat(false);
    }
  };

  const handleStartEditSavedPreset = (preset: ReportPresetRecord) => {
    const resolved = resolveSavedPresetOptions(preset, presetContext);
    applyFilterOptions(resolved, preset.id, preset.name);
    setEditingPresetId(preset.id);
    setPresetName(preset.name);
    setPresetDesc(preset.description);
    setPresetPublic(preset.publicPreset);
    setShowSaveForm(true);
    setPresetError(null);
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

    const sanitizedInfoBoxes = infoBoxes
      .slice(0, BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT)
      .map((box) => {
        const cleanMeta = box.metaLabel
          ? sanitizeTextForDisplay(box.metaLabel, BLUEPRINT_LIMITS.INFOBOX_META_MAX)
          : '';
        return {
          id: BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(box.id)
            ? box.id.slice(0, 64)
            : makeSafeDocId(box.id || 'infobox').slice(0, 64),
          name: sanitizeTextForDisplay(box.name, BLUEPRINT_LIMITS.PRESET_NAME_MAX) || 'Informação',
          tone: box.tone,
          title: sanitizeTextForDisplay(box.title, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX) || 'Informação',
          body: sanitizeTextForDisplay(box.body, BLUEPRINT_LIMITS.INFOBOX_BODY_MAX) || '—',
          ...(cleanMeta ? { metaLabel: cleanMeta } : {}),
          placement: box.placement === 'bottom' ? ('bottom' as const) : ('top' as const),
        };
      });

    const sharedFields = {
      name: cleanName,
      description: cleanDesc,
      reportTitle: cleanTitle,
      periodMode,
      selectedDay: periodMode === 'day' ? selectedDay || todayIso : '',
      selectedMonth: Math.min(12, Math.max(1, Math.round(Number(selectedMonth) || 1))),
      selectedYear: Math.min(2100, Math.max(2000, Math.round(Number(selectedYear) || now.getFullYear()))),
      projectId: safeProjectId,
      categories: categories.slice(0, 12),
      presets: selectedUpdatePresets.slice(0, 12),
      includePresetColumn,
      includeUpdateInfoBoxes,
      infoBoxes: sanitizedInfoBoxes,
      publishScope,
      sortOrder,
      orientation,
      includeSummaryBanner,
      publicPreset: presetPublic,
      updatedAt: serverTimestamp(),
    };

    setSavingPreset(true);
    setPresetError(null);
    try {
      if (editingPresetId) {
        await updateDoc(doc(db, 'report_presets', editingPresetId), sharedFields);
        onRecordTelemetry?.({ writes: 1 });
        setActivePresetId(editingPresetId);
        setStatusMessage(`Pré-definição "${cleanName}" atualizada no Firebase.`);
      } else {
        const presetDocId = `preset_${makeSafeDocId(cleanName).slice(0, 40)}_${Date.now().toString(36)}`;
        await setDoc(doc(db, 'report_presets', presetDocId), {
          ...sharedFields,
          createdBy: userUid,
          createdAt: serverTimestamp(),
        });
        onRecordTelemetry?.({ writes: 1 });
        setActivePresetId(presetDocId);
        setStatusMessage(`Pré-definição "${cleanName}" salva no Firebase.`);
      }
      setEditingPresetId(null);
      setPresetName('');
      setPresetDesc('');
      setShowSaveForm(false);
    } catch (err) {
      setPresetError(
        err instanceof Error ? err.message : 'Erro ao salvar pré-definição no Firebase.'
      );
      handleFirestoreError(
        err,
        editingPresetId ? OperationType.UPDATE : OperationType.CREATE,
        `report_presets/${editingPresetId || 'new'}`
      );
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
      if (editingPresetId === preset.id) {
        setEditingPresetId(null);
        setShowSaveForm(false);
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
      const result = generateUpdatesPdfReport(
        updates,
        projects,
        targetOptions,
        categoryOptions,
        availableCategories,
        availableUpdatePresets
      );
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
                    setEditingPresetId(null);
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
                {editingPresetId && (
                  <div className="flex items-center justify-between text-[11px] font-medium text-emerald-900">
                    <span>Editando pré-definição existente com os filtros atuais</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPresetId(null);
                        setPresetName('');
                        setPresetDesc('');
                      }}
                      className="underline cursor-pointer"
                    >
                      Criar nova ao invés de atualizar
                    </button>
                  </div>
                )}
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
                    {savingPreset
                      ? 'Salvando...'
                      : editingPresetId
                      ? 'Atualizar no Firebase'
                      : 'Salvar no Firebase'}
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
                    { id: 'preset', label: 'Por Pré-definição' },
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
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditSavedPreset(preset)}
                                  title="Editar pré-definição"
                                  className="p-1 text-slate-400 hover:text-emerald-700 rounded cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSavedPreset(preset)}
                                  title="Excluir pré-definição"
                                  className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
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

            {/* Categories + Update Presets Filter + Status + PDF Title & Orientation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Categorias incluídas ({categories.length === 0 ? 'Todas' : categories.length})
                  </label>
                  {isAdmin && onQuickCreateCategory && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickCatForm((prev) => !prev);
                        setQuickCatError(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                      <span>{showQuickCatForm ? 'Fechar' : '+ Nova categoria'}</span>
                    </button>
                  )}
                </div>

                {showQuickCatForm && isAdmin && onQuickCreateCategory && (
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={quickCatName}
                        onChange={(e) => setQuickCatName(e.target.value)}
                        placeholder="Nome da nova categoria..."
                        maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                        className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        disabled={savingQuickCat}
                        onClick={() => void handleCreateQuickCategoryInExport()}
                        className="h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        {savingQuickCat ? '...' : 'Criar e filtrar'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {CATEGORY_COLOR_PALETTE.map((c) => (
                        <button
                          key={`pdf-qcat-${c.id}`}
                          type="button"
                          title={c.label}
                          onClick={() => setQuickCatColor(c.id)}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center cursor-pointer ${
                            quickCatColor === c.id
                              ? 'border-slate-900 ring-2 ring-emerald-500/40'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full ${c.dotClass}`} />
                        </button>
                      ))}
                      {quickCatError && (
                        <span className="text-[11px] text-red-700 font-medium ml-1">{quickCatError}</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCategories([]);
                      setActivePresetId(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      categories.length === 0
                        ? 'bg-slate-900 text-white border-slate-900 font-medium'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>Todas</span>
                    <span className="font-mono text-[10px] opacity-80">{scopeBaseUpdates.length}</span>
                  </button>
                  {categoryOptions.map((cat) => {
                    const active = categories.includes(cat);
                    const theme = getCategoryThemeForName(cat, availableCategories || []);
                    const catCount = categoryChipCounts.get(cat.trim().toLowerCase()) || 0;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                          active
                            ? theme.activeButtonClass
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${active ? 'bg-white' : theme.dotClass}`} />
                        <span>{cat}</span>
                        <span className="font-mono text-[10px] opacity-80 tabular-nums">{catCount}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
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

                {usedUpdatePresetNames.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Filtrar por Pré-definição dos Updates ({selectedUpdatePresets.length === 0 ? 'Todas' : selectedUpdatePresets.length})
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUpdatePresets([]);
                          setActivePresetId(null);
                        }}
                        className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                          selectedUpdatePresets.length === 0
                            ? 'bg-emerald-700 text-white border-emerald-700 font-medium'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Todas
                      </button>
                      {usedUpdatePresetNames.map((pName) => {
                        const active = selectedUpdatePresets.includes(pName);
                        const pCount = presetChipCounts.get(pName.trim().toLowerCase()) || 0;
                        return (
                          <button
                            key={`up-chip-${pName}`}
                            type="button"
                            onClick={() => handleToggleUpdatePreset(pName)}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-medium'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <Layers className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate max-w-[160px]">{pName}</span>
                            <span className="font-mono text-[10px] opacity-75 tabular-nums">{pCount}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-6">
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
              <div className="sm:col-span-6 flex flex-wrap items-center gap-4 sm:pt-5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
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
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePresetColumn}
                    onChange={(e) => {
                      setIncludePresetColumn(e.target.checked);
                      setActivePresetId(null);
                    }}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Coluna na tabela (opcional)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Estilo de Layout do PDF
                </label>
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setReportLayout('table');
                      setActivePresetId(null);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      reportLayout === 'table'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tabela Estruturada
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportLayout('daily_narrative');
                      setOrientation('portrait');
                      setActivePresetId(null);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      reportLayout === 'daily_narrative'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Relatório Diário Detalhado (com descrições formatadas)
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Wikipedia-style Caixas de Informação (exclusivas do relatório PDF) */}
          <section className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#3366cc]" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                    Caixas de Informação do Relatório (Estilo Wikipédia · Apenas no PDF)
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Pré-definições exibidas como caixas informativas estilo Wikipédia exclusivamente dentro do relatório PDF (não aparecem na planilha do site).
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenNewInfoBox}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1e40af] bg-[#eff6ff] border border-[#bfdbfe] rounded-lg hover:bg-[#dbeafe] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showInfoBoxForm ? 'Fechar editor' : 'Nova caixa de informação'}</span>
              </button>
            </div>

            {/* Built-in Wikipedia Report InfoBoxes Chips + Update-linked InfoBoxes Toggle */}
            <div className="flex flex-wrap items-center gap-1.5">
              {BUILTIN_REPORT_INFOBOXES.map((builtin) => {
                const active = infoBoxes.some((b) => b.id === builtin.id);
                const toneTheme = WIKI_INFOBOX_TONES[builtin.tone];
                return (
                  <button
                    key={builtin.id}
                    type="button"
                    onClick={() => handleToggleBuiltinInfoBox(builtin)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded-md border transition-colors cursor-pointer ${
                      active
                        ? `${toneTheme.badgeClass} font-semibold ring-1 ring-inset ring-current/30`
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${toneTheme.stripeClass}`}
                    />
                    <span>{builtin.name}</span>
                    <span className="font-mono text-[10px] opacity-75">{toneTheme.wikiTag}</span>
                  </button>
                );
              })}

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-md cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={includeUpdateInfoBoxes}
                  onChange={(e) => {
                    setIncludeUpdateInfoBoxes(e.target.checked);
                    setActivePresetId(null);
                  }}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  Caixas automáticas dos updates ({autoUpdateInfoBoxes.length})
                </span>
              </label>
            </div>

            {/* Inline Custom Wikipedia InfoBox Builder */}
            {showInfoBoxForm && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {editingBoxId
                      ? 'Editar caixa de informação do PDF'
                      : 'Criar caixa de informação estilo Wikipédia para este PDF'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInfoBoxForm(false);
                      setEditingBoxId(null);
                    }}
                    className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {WIKI_TONE_LIST.map((t) => (
                    <button
                      key={`tone-pick-${t.id}`}
                      type="button"
                      onClick={() => setBoxDraftTone(t.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded border cursor-pointer ${
                        boxDraftTone === t.id
                          ? `${t.badgeClass} font-semibold ring-1 ring-current/30`
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${t.stripeClass}`} />
                      <span>{t.label}</span>
                      <span className="font-mono text-[10px] opacity-75">{t.wikiTag}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Título da caixa no PDF
                    </label>
                    <input
                      type="text"
                      value={boxDraftTitle}
                      onChange={(e) => setBoxDraftTitle(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX}
                      placeholder="Ex: Informação sobre a Migração"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nome identificador (opcional)
                    </label>
                    <input
                      type="text"
                      value={boxDraftName}
                      onChange={(e) => setBoxDraftName(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.PRESET_NAME_MAX}
                      placeholder="Ex: Predefinição:Migração"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Posição no PDF
                    </label>
                    <select
                      value={boxDraftPlacement}
                      onChange={(e) => setBoxDraftPlacement(e.target.value as 'top' | 'bottom')}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="top">Topo (antes da tabela)</option>
                      <option value="bottom">Rodapé (após a tabela)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Texto da caixa de informação (exibido apenas no PDF)
                  </label>
                  <textarea
                    rows={2}
                    value={boxDraftBody}
                    onChange={(e) => setBoxDraftBody(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.INFOBOX_BODY_MAX}
                    placeholder="Escreva a nota, aviso ou informação pertinente que deve aparecer destacada no relatório PDF..."
                    className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                  <div className="flex-1">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Barra de ficha / metadados (opcional)
                    </label>
                    <input
                      type="text"
                      value={boxDraftMeta}
                      onChange={(e) => setBoxDraftMeta(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.INFOBOX_META_MAX}
                      placeholder="Ex: Escopo: Segurança Wiki · Responsável: Administração"
                      className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveInfoBox}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    {editingBoxId ? 'Atualizar caixa' : 'Adicionar ao PDF'}
                  </button>
                </div>

                {boxError && <p className="text-xs text-red-700 font-medium">{boxError}</p>}
              </div>
            )}

            {/* Live Wikipedia-style Ambox/Infobox Preview List */}
            {(infoBoxes.length > 0 || (includeUpdateInfoBoxes && autoUpdateInfoBoxes.length > 0)) && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {infoBoxes.map((box) => {
                  const toneTheme = WIKI_INFOBOX_TONES[box.tone] || WIKI_INFOBOX_TONES.info;
                  return (
                    <div
                      key={box.id}
                      className={`border border-l-4 rounded-r-md overflow-hidden ${toneTheme.containerClass}`}
                    >
                      <div className="px-3 py-2 flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0 ${toneTheme.stripeClass}`}
                        >
                          {box.tone === 'info' && <Info className="w-3 h-3" />}
                          {box.tone === 'warning' && <AlertTriangle className="w-3 h-3" />}
                          {box.tone === 'alert' && <ShieldAlert className="w-3 h-3" />}
                          {box.tone === 'success' && <CheckCircle2 className="w-3 h-3" />}
                          {box.tone === 'note' && <BookOpen className="w-3 h-3" />}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className={`text-xs font-bold ${toneTheme.titleClass}`}>
                              {box.title}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-mono text-slate-500">
                                {box.placement === 'bottom' ? 'Rodapé do PDF' : 'Topo do PDF'}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-mono border rounded ${toneTheme.badgeClass}`}
                              >
                                {toneTheme.wikiTag}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStartEditInfoBox(box)}
                                title="Editar caixa"
                                className="p-0.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveInfoBox(box.id)}
                                title="Remover do PDF"
                                className="p-0.5 text-slate-500 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-800 leading-relaxed">{box.body}</p>
                        </div>
                      </div>
                      {box.metaLabel && (
                        <div
                          className={`px-3 py-1 border-t text-[10px] font-medium ${toneTheme.metaClass}`}
                        >
                          {box.metaLabel}
                        </div>
                      )}
                    </div>
                  );
                })}

                {includeUpdateInfoBoxes &&
                  autoUpdateInfoBoxes.map((box) => {
                    const toneTheme = WIKI_INFOBOX_TONES[box.tone] || WIKI_INFOBOX_TONES.info;
                    return (
                      <div
                        key={box.id}
                        className={`border border-l-4 rounded-r-md overflow-hidden ${toneTheme.containerClass}`}
                      >
                        <div className="px-3 py-2 flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0 ${toneTheme.stripeClass}`}
                          >
                            {box.tone === 'info' && <Info className="w-3 h-3" />}
                            {box.tone === 'warning' && <AlertTriangle className="w-3 h-3" />}
                            {box.tone === 'alert' && <ShieldAlert className="w-3 h-3" />}
                            {box.tone === 'success' && <CheckCircle2 className="w-3 h-3" />}
                            {box.tone === 'note' && <BookOpen className="w-3 h-3" />}
                          </span>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className={`text-xs font-bold ${toneTheme.titleClass}`}>
                                {box.title}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-mono border rounded ${toneTheme.badgeClass}`}
                              >
                                Automática dos updates · Acima da tabela no PDF
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-800 leading-relaxed">{box.body}</p>
                          </div>
                        </div>
                        {box.metaLabel && (
                          <div
                            className={`px-3 py-1 border-t text-[10px] font-medium ${toneTheme.metaClass}`}
                          >
                            {box.metaLabel}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Preview Summary & Mini Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{periodLabel}</span>
              <span className="font-mono tabular-nums text-emerald-800 font-semibold">
                {matchingUpdates.length} registro(s) encontrado(s)
              </span>
            </div>

            {previewCategoryCounts.length > 0 && (
              <div className="px-3.5 py-2 bg-white border-b border-slate-100 flex flex-wrap items-center gap-2">
                {previewCategoryCounts.map(([catName, count]) => {
                  const theme = getCategoryThemeForName(catName, availableCategories || []);
                  return (
                    <span
                      key={`prev-cat-${catName}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded ${theme.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                      <span>{catName}:</span>
                      <span className="font-mono tabular-nums">{count}</span>
                    </span>
                  );
                })}
              </div>
            )}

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
                <table className="w-full text-left border-collapse text-xs min-w-[580px]">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3 w-36">ID Update</th>
                      <th className="py-2 px-3 w-36">Projeto</th>
                      <th className="py-2 px-3">Descrição</th>
                      <th className="py-2 px-3 w-28">Categoria</th>
                      {includePresetColumn && <th className="py-2 px-3 w-32">Pré-definição</th>}
                      <th className="py-2 px-3 w-28 text-right">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {matchingUpdates.slice(0, 12).map((item) => {
                      const dt = getUpdateDate(item);
                      const theme = getCategoryThemeForName(item.category, availableCategories || []);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-semibold text-emerald-800 whitespace-nowrap">
                            {item.updateCode}
                          </td>
                          <td className="py-2 px-3 text-slate-700 truncate max-w-[140px]">
                            {item.projectName}
                          </td>
                          <td className="py-2 px-3 text-slate-800 max-w-[220px]">
                            <div className="truncate">{item.description}</div>
                            {item.formattedDescription && item.formattedDescription.trim() && (
                              <span className="inline-block mt-0.5 text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0 rounded">
                                + Texto longo formatado
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium border rounded ${theme.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                              {item.category}
                            </span>
                          </td>
                          {includePresetColumn && (
                            <td className="py-2 px-3 text-[11px] text-slate-600 truncate max-w-[130px]">
                              {item.preset?.trim() || '—'}
                            </td>
                          )}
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

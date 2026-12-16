import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpenText,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layers,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CategoryColorToken,
  ProjectRecord,
  UPDATE_CATEGORIES,
  UpdateCategory,
  UpdateRecord,
  WikiInfoBoxTone,
} from '../types';
import { buildAutoUpdateIdParts, generateAutoUpdateId } from '../utils/updateIdGenerator';
import {
  CATEGORY_COLOR_PALETTE,
  getCategoryThemeForName,
  ResolvedCategoryItem,
} from '../utils/siteCategories';
import { ResolvedUpdatePreset, resolvePresetDescription } from '../utils/updatePresets';
import { WIKI_TONE_LIST } from '../utils/wikiInfoBoxes';
import { sanitizeFormattedLongText } from '../utils/formattedText';
import { FormattedDescriptionEditor, FormattedRichText } from './FormattedRichText';

export type SortField = 'createdAt' | 'updateCode' | 'projectName';
export type SortDirection = 'asc' | 'desc';

interface SpreadsheetGridProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  categories?: ResolvedCategoryItem[];
  updatePresets?: ResolvedUpdatePreset[];
  loading: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  activeProjectId: string; // 'all' or projectId
  onSelectProject: (projectId: string) => void;
  currentDateProjectIds?: Set<string>;
  currentDateLabel?: string;
  mobileOptimized?: boolean;
  searchQuery: string;
  categoryFilter: string;
  hasDateFilter?: boolean;
  sortField: SortField;
  sortDirection: SortDirection;
  onToggleSort: (field: SortField) => void;
  showQuickInsert: boolean;
  onToggleQuickInsert: (open: boolean) => void;
  onCreateUpdate: (payload: {
    updateCode: string;
    projectId: string;
    description: string;
    formattedDescription?: string;
    category: UpdateCategory;
    preset?: string;
    published: boolean;
  }) => Promise<void>;
  onUpdateEntry: (
    id: string,
    payload: {
      updateCode: string;
      projectId: string;
      description: string;
      formattedDescription?: string;
      category: UpdateCategory;
      preset?: string;
      published: boolean;
    }
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSaveUpdatePreset?: (payload: {
    name: string;
    descriptionTemplate: string;
    category: UpdateCategory;
    projectId: string;
    boxTone?: WikiInfoBoxTone;
    boxTitle?: string;
    published: boolean;
  }) => Promise<void>;
  onDeleteUpdatePreset?: (id: string) => Promise<void>;
  onQuickCreateCategory?: (payload: {
    name: string;
    color: CategoryColorToken;
    description?: string;
    published?: boolean;
  }) => Promise<void>;
  onOpenNewProject: () => void;
  onEditProject: (project: ProjectRecord) => void;
  onSeedInitialData: () => Promise<void>;
  seeding: boolean;
  recentlyArrivedIds: Set<string>;
  onResetFilters: () => void;
}

function formatDateTime(ts: UpdateRecord['createdAt']): string {
  if (!ts) return 'Agora mesmo';
  const date = ts.toDate();
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const SpreadsheetGrid: React.FC<SpreadsheetGridProps> = ({
  projects,
  updates,
  categories,
  updatePresets = [],
  loading,
  isAdmin,
  isPrimaryAdmin,
  activeProjectId,
  onSelectProject,
  currentDateProjectIds,
  currentDateLabel,
  mobileOptimized = true,
  searchQuery,
  categoryFilter,
  hasDateFilter = false,
  sortField,
  sortDirection,
  onToggleSort,
  showQuickInsert,
  onToggleQuickInsert,
  onCreateUpdate,
  onUpdateEntry,
  onDeleteEntry,
  onSaveUpdatePreset,
  onDeleteUpdatePreset,
  onQuickCreateCategory,
  onOpenNewProject,
  onEditProject,
  onSeedInitialData,
  seeding,
  recentlyArrivedIds,
  onResetFilters,
}) => {
  const [selectedCell, setSelectedCell] = useState<{ rowId: string; colIndex: number; rowIndex: number } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick-insert form state
  const defaultProject = useMemo(() => {
    if (activeProjectId !== 'all') {
      return projects.find((p) => p.id === activeProjectId) || projects[0] || null;
    }
    return projects[0] || null;
  }, [activeProjectId, projects]);

  const [newCode, setNewCode] = useState('');
  const [autoCodeMode, setAutoCodeMode] = useState(true);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [newProjectId, setNewProjectId] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newFormattedDescription, setNewFormattedDescription] = useState('');
  const [showInsertFormatted, setShowInsertFormatted] = useState(false);
  const [newCategory, setNewCategory] = useState<UpdateCategory>('Sistema');
  const [newPresetId, setNewPresetId] = useState('');
  const [newPresetName, setNewPresetName] = useState('');
  const [newPublished, setNewPublished] = useState(true);
  const [insertError, setInsertError] = useState<string | null>(null);
  const [inserting, setInserting] = useState(false);

  // Inline preset creator state (inside quick-insert drawer)
  const [showPresetCreator, setShowPresetCreator] = useState(false);
  const [presetDraftName, setPresetDraftName] = useState('');
  const [presetDraftTemplate, setPresetDraftTemplate] = useState('');
  const [presetDraftCategory, setPresetDraftCategory] = useState<UpdateCategory>('Sistema');
  const [presetDraftProjectId, setPresetDraftProjectId] = useState('');
  const [presetDraftBoxTone, setPresetDraftBoxTone] = useState<WikiInfoBoxTone>('info');
  const [presetDraftBoxTitle, setPresetDraftBoxTitle] = useState('');
  const [presetDraftPublished, setPresetDraftPublished] = useState(true);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetCreatorError, setPresetCreatorError] = useState<string | null>(null);

  // Inline category creator state (shared cleanly by insert & edit)
  const [inlineCategoryTarget, setInlineCategoryTarget] = useState<'insert' | 'edit' | null>(null);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatColor, setQuickCatColor] = useState<CategoryColorToken>('emerald');
  const [quickCatDesc, setQuickCatDesc] = useState('');
  const [quickCatPublished, setQuickCatPublished] = useState(true);
  const [savingQuickCat, setSavingQuickCat] = useState(false);
  const [quickCatError, setQuickCatError] = useState<string | null>(null);

  // Inline row edit state
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFormattedDescription, setEditFormattedDescription] = useState('');
  const [editCategory, setEditCategory] = useState<UpdateCategory>('Sistema');
  const [editPresetName, setEditPresetName] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [expandedDetailRowIds, setExpandedDetailRowIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAllProjectTabs, setShowAllProjectTabs] = useState(false);

  const toggleRowDetailExpand = (id: string) => {
    setExpandedDetailRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const visibleTabProjects = useMemo(() => {
    if (showAllProjectTabs || !currentDateProjectIds) {
      return projects;
    }
    return projects.filter(
      (proj) => currentDateProjectIds.has(proj.id) || proj.id === activeProjectId
    );
  }, [projects, showAllProjectTabs, currentDateProjectIds, activeProjectId]);

  const hiddenProjectTabsCount = projects.length - visibleTabProjects.length;

  const availableCategoryNames = useMemo(() => {
    const base =
      categories && categories.length > 0
        ? categories.map((c) => c.name)
        : [...UPDATE_CATEGORIES];
    const extras = [newCategory, editCategory].filter(
      (val) => val && !base.some((b) => b.toLowerCase() === val.toLowerCase())
    );
    return [...base, ...extras];
  }, [categories, newCategory, editCategory]);

  const savedCustomPresets = useMemo(
    () => updatePresets.filter((p) => !p.isBuiltin),
    [updatePresets]
  );

  const builtinPresets = useMemo(
    () => updatePresets.filter((p) => p.isBuiltin),
    [updatePresets]
  );

  const selectedPresetObj = useMemo(
    () => updatePresets.find((p) => p.id === newPresetId) || null,
    [updatePresets, newPresetId]
  );

  const effectiveNewProjectId = newProjectId || defaultProject?.id || '';

  useEffect(() => {
    if (!showQuickInsert) return;
    setClockNow(new Date());
    const timer = setInterval(() => {
      setClockNow(new Date());
    }, 10000);
    return () => clearInterval(timer);
  }, [showQuickInsert]);

  const existingCodesSet = useMemo(() => {
    return new Set(updates.map((u) => u.updateCode));
  }, [updates]);

  const selectedInsertProject = useMemo(() => {
    return projects.find((p) => p.id === effectiveNewProjectId) || null;
  }, [projects, effectiveNewProjectId]);

  const autoIdParts = useMemo(() => {
    const prefix = selectedInsertProject?.prefix || 'UPD';
    const parts = buildAutoUpdateIdParts(prefix, clockNow, false);
    const resolvedFullId = generateAutoUpdateId(prefix, clockNow, existingCodesSet);
    return { ...parts, fullId: resolvedFullId };
  }, [selectedInsertProject, clockNow, existingCodesSet]);

  const displayedNewCode = autoCodeMode ? autoIdParts.fullId : newCode;

  const selectedUpdate = useMemo(() => {
    if (!selectedCell) return updates[0] || null;
    return updates.find((u) => u.id === selectedCell.rowId) || updates[0] || null;
  }, [selectedCell, updates]);

  const activeCellCoord = useMemo(() => {
    if (!selectedCell) return updates.length > 0 ? 'A1' : '—';
    const colLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const letter = colLetters[selectedCell.colIndex] || 'A';
    return `${letter}${selectedCell.rowIndex + 1}`;
  }, [selectedCell, updates.length]);

  const countsByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of updates) {
      map.set(item.projectId, (map.get(item.projectId) || 0) + 1);
    }
    return map;
  }, [updates]);

  const handleCopyCode = async (code: string, rowId: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(rowId);
      setTimeout(() => setCopiedId((prev) => (prev === rowId ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const suggestNextCode = (projectId: string) => {
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return '';
    return generateAutoUpdateId(proj.prefix, clockNow, existingCodesSet);
  };

  const handleSelectQuickInsertPreset = (presetId: string) => {
    setNewPresetId(presetId);
    if (!presetId) {
      setNewPresetName('');
      return;
    }
    const found = updatePresets.find((p) => p.id === presetId);
    if (!found) return;

    const targetProjId =
      found.projectId && projects.some((p) => p.id === found.projectId)
        ? found.projectId
        : effectiveNewProjectId;
    if (found.projectId && projects.some((p) => p.id === found.projectId)) {
      setNewProjectId(found.projectId);
      setClockNow(new Date());
    }
    const targetProjName =
      projects.find((p) => p.id === targetProjId)?.name || selectedInsertProject?.name || 'Projeto';

    setNewPresetName(found.name);
    setNewDescription(resolvePresetDescription(found.descriptionTemplate, targetProjName));
    setNewCategory(found.category);
    setNewPublished(found.published);
  };

  const handleOpenPresetCreator = () => {
    setPresetCreatorError(null);
    setPresetDraftName(newPresetName || '');
    setPresetDraftTemplate(newDescription.trim() || 'Atualização em {projeto}');
    setPresetDraftCategory(newCategory || 'Sistema');
    setPresetDraftProjectId('');
    setPresetDraftBoxTone('info');
    setPresetDraftBoxTitle('');
    setPresetDraftPublished(true);
    setShowPresetCreator((prev) => !prev);
  };

  const handleCreateUpdatePreset = async () => {
    if (!onSaveUpdatePreset) return;
    setPresetCreatorError(null);
    const cleanName = presetDraftName.trim();
    const cleanTemplate = presetDraftTemplate.trim();

    if (!cleanName || cleanName.length > BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX) {
      setPresetCreatorError('Informe um nome entre 1 e 80 caracteres para a pré-definição.');
      return;
    }
    if (!cleanTemplate || cleanTemplate.length > BLUEPRINT_LIMITS.UPDATE_DESC_MAX) {
      setPresetCreatorError('Informe o modelo de descrição (1 a 1000 caracteres).');
      return;
    }

    setSavingPreset(true);
    try {
      await onSaveUpdatePreset({
        name: cleanName,
        descriptionTemplate: cleanTemplate,
        category: presetDraftCategory || 'Sistema',
        projectId: presetDraftProjectId,
        boxTone: presetDraftBoxTone,
        boxTitle: presetDraftBoxTitle.trim().slice(0, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX),
        published: presetDraftPublished,
      });
      setNewPresetName(cleanName);
      setNewDescription(
        resolvePresetDescription(cleanTemplate, selectedInsertProject?.name || 'Projeto')
      );
      setNewCategory(presetDraftCategory || 'Sistema');
      setNewPublished(presetDraftPublished);
      setShowPresetCreator(false);
      setPresetDraftName('');
      setPresetDraftBoxTitle('');
    } catch (err) {
      setPresetCreatorError(
        err instanceof Error ? err.message : 'Não foi possível salvar a pré-definição.'
      );
    } finally {
      setSavingPreset(false);
    }
  };

  const handleOpenQuickCategory = (target: 'insert' | 'edit') => {
    setQuickCatError(null);
    setQuickCatName('');
    setQuickCatDesc('');
    setQuickCatColor('blue');
    setQuickCatPublished(true);
    setInlineCategoryTarget((prev) => (prev === target ? null : target));
  };

  const handleCreateQuickCategory = async () => {
    if (!onQuickCreateCategory || !inlineCategoryTarget) return;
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
        description: quickCatDesc.trim(),
        published: quickCatPublished,
      });
      if (inlineCategoryTarget === 'insert') {
        setNewCategory(cleanName);
      } else {
        setEditCategory(cleanName);
      }
      setInlineCategoryTarget(null);
      setQuickCatName('');
      setQuickCatDesc('');
    } catch (err) {
      setQuickCatError(err instanceof Error ? err.message : 'Não foi possível criar a categoria.');
    } finally {
      setSavingQuickCat(false);
    }
  };

  const handleQuickInsertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInsertError(null);

    const targetProjId = effectiveNewProjectId;
    const targetProj = projects.find((p) => p.id === targetProjId);
    if (!targetProjId || !targetProj) {
      setInsertError('Crie ou selecione um projeto antes de registrar um update.');
      return;
    }

    const trimmedCode = autoCodeMode
      ? generateAutoUpdateId(targetProj.prefix, new Date(), existingCodesSet)
      : newCode.trim();
    const trimmedDesc = newDescription.trim();

    if (
      trimmedCode.length < BLUEPRINT_LIMITS.UPDATE_CODE_MIN ||
      trimmedCode.length > BLUEPRINT_LIMITS.UPDATE_CODE_MAX ||
      !BLUEPRINT_LIMITS.UPDATE_CODE_PATTERN.test(trimmedCode)
    ) {
      setInsertError('ID Update deve ter 2–64 caracteres (apenas letras, números, ".", "_" ou "-").');
      return;
    }

    if (trimmedDesc.length < BLUEPRINT_LIMITS.UPDATE_DESC_MIN || trimmedDesc.length > BLUEPRINT_LIMITS.UPDATE_DESC_MAX) {
      setInsertError('A descrição deve ter entre 1 e 1000 caracteres.');
      return;
    }

    const cleanFormatted = sanitizeFormattedLongText(
      newFormattedDescription,
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );

    setInserting(true);
    try {
      await onCreateUpdate({
        updateCode: trimmedCode,
        projectId: targetProjId,
        description: trimmedDesc,
        formattedDescription: cleanFormatted,
        category: newCategory,
        preset: newPresetName.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX),
        published: newPublished,
      });
      setNewCode('');
      setAutoCodeMode(true);
      setNewDescription('');
      setNewFormattedDescription('');
      setShowInsertFormatted(false);
      setNewPresetId('');
      setNewPresetName('');
      setShowPresetCreator(false);
      setInlineCategoryTarget(null);
      onToggleQuickInsert(false);
    } catch (err) {
      setInsertError(err instanceof Error ? err.message : 'Não foi possível salvar a linha.');
    } finally {
      setInserting(false);
    }
  };

  const startEditingRow = (item: UpdateRecord) => {
    setEditingRowId(item.id);
    setEditCode(item.updateCode);
    setEditProjectId(item.projectId);
    setEditDescription(item.description);
    setEditFormattedDescription(item.formattedDescription || '');
    setEditCategory(item.category);
    setEditPresetName(item.preset || '');
    setEditPublished(item.published);
    setEditError(null);
    setConfirmDeleteId(null);
    setInlineCategoryTarget(null);
  };

  const handleSaveEdit = async (id: string) => {
    setEditError(null);
    const trimmedCode = editCode.trim();
    const trimmedDesc = editDescription.trim();

    if (
      trimmedCode.length < BLUEPRINT_LIMITS.UPDATE_CODE_MIN ||
      trimmedCode.length > BLUEPRINT_LIMITS.UPDATE_CODE_MAX ||
      !BLUEPRINT_LIMITS.UPDATE_CODE_PATTERN.test(trimmedCode)
    ) {
      setEditError('ID Update inválido.');
      return;
    }
    if (!trimmedDesc || trimmedDesc.length > BLUEPRINT_LIMITS.UPDATE_DESC_MAX) {
      setEditError('Descrição inválida.');
      return;
    }

    const cleanFormatted = sanitizeFormattedLongText(
      editFormattedDescription,
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );

    setSavingEdit(true);
    try {
      await onUpdateEntry(id, {
        updateCode: trimmedCode,
        projectId: editProjectId,
        description: trimmedDesc,
        formattedDescription: cleanFormatted,
        category: editCategory,
        preset: editPresetName.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX),
        published: editPublished,
      });
      setEditingRowId(null);
      setInlineCategoryTarget(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erro ao atualizar linha.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePublished = async (item: UpdateRecord) => {
    await onUpdateEntry(item.id, {
      updateCode: item.updateCode,
      projectId: item.projectId,
      description: item.description,
      formattedDescription: item.formattedDescription || '',
      category: item.category,
      preset: item.preset || '',
      published: !item.published,
    });
  };

  const hasActiveFilters =
    activeProjectId !== 'all' ||
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'all' ||
    hasDateFilter;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Spreadsheet Formula / Cell Inspector Bar (fx) */}
      <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-50 border-b border-slate-200 text-xs">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span className="font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-1 rounded min-w-[40px] sm:min-w-[44px] text-center tabular-nums">
            {activeCellCoord}
          </span>
          <span className="font-mono italic font-semibold text-emerald-700 select-none px-0.5 sm:px-1">fx</span>
        </div>
        <div className="h-4 w-px bg-slate-200 shrink-0" />
        <div className="flex-1 min-w-0 flex items-center gap-2 text-slate-700">
          {selectedUpdate ? (
            <>
              <span className="font-mono font-medium text-slate-900 shrink-0">{selectedUpdate.updateCode}</span>
              <span className="text-slate-300 shrink-0 hidden sm:inline" aria-hidden="true">/</span>
              <span className="truncate text-slate-600 hidden sm:inline">{selectedUpdate.description}</span>
            </>
          ) : (
            <span className="text-slate-400 truncate">Toque em um registro para inspecionar</span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && selectedUpdate && editingRowId !== selectedUpdate.id && (
            <button
              type="button"
              onClick={() => startEditingRow(selectedUpdate)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span className="hidden sm:inline">Editar selecionada</span>
              <span className="sm:hidden">Editar</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onToggleQuickInsert(!showQuickInsert);
                setInsertError(null);
              }}
              aria-expanded={showQuickInsert}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                showQuickInsert
                  ? 'text-emerald-900 bg-emerald-100 border border-emerald-300 hover:bg-emerald-200'
                  : 'text-white bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              <Plus className={`w-3 h-3 transition-transform ${showQuickInsert ? 'rotate-45' : ''}`} />
              <span className="hidden sm:inline">
                {showQuickInsert ? 'Fechar inserção' : 'Nova atualização'}
              </span>
              <span className="sm:hidden">{showQuickInsert ? 'Fechar' : 'Nova'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Quick-Insert Row Drawer */}
      {isAdmin && showQuickInsert && (
        <form
          onSubmit={handleQuickInsertSubmit}
          className="bg-emerald-50/50 border-b border-emerald-200 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <Plus className="w-4 h-4 text-emerald-700" />
              <span>Inserir nova linha na planilha</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onToggleQuickInsert(false);
                setInsertError(null);
              }}
              className="text-slate-500 hover:text-slate-800 p-1 rounded cursor-pointer"
              aria-label="Fechar inserção rápida"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-emerald-200 rounded-lg p-3 text-xs text-slate-700">
              <span>Nenhum projeto criado ainda. Crie uma aba de projeto primeiro ou importe os dados iniciais.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="px-3 py-1.5 font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 transition-colors cursor-pointer"
                >
                  Criar primeiro projeto
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Preset Selector & Inline Preset Creator */}
              <div className="bg-white border border-emerald-200/80 rounded-lg p-3 space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
                  <div className="flex-1 min-w-0">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                      <Layers className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Pré-definição (Caixa de Informação Wikipédia — exibida apenas no PDF)</span>
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <select
                        value={newPresetId}
                        onChange={(e) => handleSelectQuickInsertPreset(e.target.value)}
                        className="flex-1 min-w-[200px] h-9 px-2.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="">— Nenhuma (digitar manualmente) —</option>
                        {savedCustomPresets.length > 0 && (
                          <optgroup label="Pré-definições Salvas">
                            {savedCustomPresets.map((preset) => (
                              <option key={preset.id} value={preset.id}>
                                {preset.name} · [{preset.category}]
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {builtinPresets.length > 0 && (
                          <optgroup label="Pré-definições Integradas">
                            {builtinPresets.map((preset) => (
                              <option key={preset.id} value={preset.id}>
                                {preset.name} · [{preset.category}]
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      <input
                        type="text"
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        placeholder="Caixa de informação para PDF (opcional)"
                        maxLength={BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX}
                        className="w-full sm:w-56 h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />

                      {onSaveUpdatePreset && (
                        <button
                          type="button"
                          onClick={handleOpenPresetCreator}
                          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>{showPresetCreator ? 'Fechar' : '+ Nova pré-definição'}</span>
                        </button>
                      )}

                      {onDeleteUpdatePreset && selectedPresetObj && !selectedPresetObj.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteUpdatePreset(selectedPresetObj.id);
                            setNewPresetId('');
                          }}
                          title={`Excluir pré-definição "${selectedPresetObj.name}"`}
                          className="inline-flex items-center justify-center h-9 px-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {showPresetCreator && onSaveUpdatePreset && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-emerald-900">
                        Inserir nova pré-definição reutilizável no Firebase
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Use <code className="font-mono bg-slate-100 px-1 rounded">{'{projeto}'}</code> para preencher o nome da aba
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <div className="md:col-span-3">
                        <input
                          type="text"
                          value={presetDraftName}
                          onChange={(e) => setPresetDraftName(e.target.value)}
                          placeholder="Nome (ex: Hotfix Wiki)"
                          maxLength={BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX}
                          className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <input
                          type="text"
                          value={presetDraftTemplate}
                          onChange={(e) => setPresetDraftTemplate(e.target.value)}
                          placeholder="Modelo da descrição (ex: Correção rápida em {projeto})"
                          maxLength={BLUEPRINT_LIMITS.UPDATE_DESC_MAX}
                          className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <select
                          value={presetDraftCategory}
                          onChange={(e) => setPresetDraftCategory(e.target.value)}
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {availableCategoryNames.map((cat) => (
                            <option key={`pcat-${cat}`} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <select
                          value={presetDraftProjectId}
                          onChange={(e) => setPresetDraftProjectId(e.target.value)}
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          <option value="">Qualquer projeto</option>
                          {projects.map((p) => (
                            <option key={`pproj-${p.id}`} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          disabled={savingPreset}
                          onClick={() => void handleCreateUpdatePreset()}
                          className="w-full h-8 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {savingPreset ? '...' : 'Salvar'}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                      <div className="md:col-span-3">
                        <select
                          value={presetDraftBoxTone}
                          onChange={(e) => setPresetDraftBoxTone(e.target.value as WikiInfoBoxTone)}
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {WIKI_TONE_LIST.map((t) => (
                            <option key={`ptone-${t.id}`} value={t.id}>
                              Estilo Wikipédia: {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-5">
                        <input
                          type="text"
                          value={presetDraftBoxTitle}
                          onChange={(e) => setPresetDraftBoxTitle(e.target.value)}
                          placeholder="Título da caixa no PDF (opcional, usa o nome se vazio)"
                          maxLength={BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX}
                          className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div className="md:col-span-4 flex items-center justify-between gap-2 text-[11px]">
                        <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={presetDraftPublished}
                            onChange={(e) => setPresetDraftPublished(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          Publicar updates por padrão
                        </label>
                        {presetCreatorError && (
                          <span className="text-red-700 font-medium">{presetCreatorError}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Main Update Fields */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Projeto / Aba</label>
                  <select
                    value={effectiveNewProjectId}
                    onChange={(e) => {
                      setNewProjectId(e.target.value);
                      setClockNow(new Date());
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.prefix})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-slate-700">ID Update</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (autoCodeMode) {
                          setNewCode(autoIdParts.fullId);
                          setAutoCodeMode(false);
                        } else {
                          setAutoCodeMode(true);
                          setClockNow(new Date());
                        }
                      }}
                      className="text-[11px] font-medium text-emerald-800 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {autoCodeMode ? 'Manual' : 'Automático'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={displayedNewCode}
                    readOnly={autoCodeMode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder={suggestNextCode(effectiveNewProjectId) || 'SMT.B.C.0506.7EA'}
                    maxLength={BLUEPRINT_LIMITS.UPDATE_CODE_MAX}
                    className={`w-full h-9 px-2.5 font-mono text-xs border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                      autoCodeMode
                        ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-semibold'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                    required
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Descrição</label>
                  <input
                    type="text"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder='Ex: Definição de novos ID de updates "Super Mario TypeScript"'
                    maxLength={BLUEPRINT_LIMITS.UPDATE_DESC_MAX}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>

                <div className="md:col-span-2">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-xs font-medium text-slate-700">Categoria</label>
                    {onQuickCreateCategory && (
                      <button
                        type="button"
                        onClick={() => handleOpenQuickCategory('insert')}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-800 hover:underline underline-offset-2 cursor-pointer"
                      >
                        <Tag className="w-3 h-3" />
                        <span>{inlineCategoryTarget === 'insert' ? 'Fechar' : '+ Nova'}</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as UpdateCategory)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {availableCategoryNames.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1 flex md:flex-col justify-end md:items-end pt-0 md:pt-5">
                  <button
                    type="submit"
                    disabled={inserting}
                    className="w-full h-9 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {inserting ? 'Salvando...' : 'Registrar'}
                  </button>
                </div>
              </div>

              {/* Inline Category Creator (when toggled from Categoria field) */}
              {inlineCategoryTarget === 'insert' && onQuickCreateCategory && (
                <div className="bg-white border border-emerald-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-950 inline-flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-emerald-700" />
                      Inserir nova categoria e selecionar neste update
                    </span>
                    <button
                      type="button"
                      onClick={() => setInlineCategoryTarget(null)}
                      className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={quickCatName}
                        onChange={(e) => setQuickCatName(e.target.value)}
                        placeholder="Nome da categoria (ex: Segurança)"
                        maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                        className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={quickCatDesc}
                        onChange={(e) => setQuickCatDesc(e.target.value)}
                        placeholder="Descrição curta (opcional)"
                        maxLength={BLUEPRINT_LIMITS.CATEGORY_DESC_MAX}
                        className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1 flex-wrap">
                      {CATEGORY_COLOR_PALETTE.map((c) => (
                        <button
                          key={`qcat-c-${c.id}`}
                          type="button"
                          title={c.label}
                          onClick={() => setQuickCatColor(c.id)}
                          className={`w-5 h-5 rounded-full border flex items-center justify-center cursor-pointer ${
                            quickCatColor === c.id
                              ? 'border-slate-900 ring-2 ring-emerald-500/40'
                              : 'border-slate-200'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full ${c.dotClass}`} />
                        </button>
                      ))}
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={savingQuickCat}
                        onClick={() => void handleCreateQuickCategory()}
                        className="w-full h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        {savingQuickCat ? '...' : 'Criar categoria'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quickCatPublished}
                        onChange={(e) => setQuickCatPublished(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      Visível para visitantes públicos
                    </label>
                    {quickCatError && <span className="text-red-700 font-medium">{quickCatError}</span>}
                  </div>
                </div>
              )}

              {/* Optional Formatted Long Description for Relatório Diário */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInsertFormatted((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      showInsertFormatted || newFormattedDescription.trim().length > 0
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-emerald-900 border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    <BookOpenText className="w-3.5 h-3.5" />
                    <span>
                      {showInsertFormatted
                        ? 'Ocultar descrição formatada do Relatório Diário'
                        : 'Adicionar descrição formatada (texto longo · Relatório Diário)'}
                    </span>
                    {newFormattedDescription.trim().length > 0 && (
                      <span className="font-mono text-[10px] opacity-90">
                        ({newFormattedDescription.trim().length} chars)
                      </span>
                    )}
                    {showInsertFormatted ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {showInsertFormatted && (
                  <FormattedDescriptionEditor
                    value={newFormattedDescription}
                    onChange={setNewFormattedDescription}
                    rows={4}
                  />
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newPublished}
                  onChange={(e) => setNewPublished(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Publicar imediatamente em tempo real para todos os visitantes
              </label>
              {projects.length > 0 && autoCodeMode && (
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Auto: {autoIdParts.prefix} · dia {autoIdParts.dayHex} (hex) · mês {autoIdParts.monthHex} (hex) · {autoIdParts.timeStr} · ano {autoIdParts.yearHex} (hex)
                </span>
              )}
            </div>
            {insertError && <span className="text-xs font-medium text-red-700">{insertError}</span>}
          </div>
        </form>
      )}

      {/* Mobile Card List (Optimized Mobile Layout) */}
      {mobileOptimized && (
        <div className="block md:hidden divide-y divide-slate-200">
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`m-skel-${idx}`} className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="h-3.5 w-32 bg-slate-200 rounded animate-pulse" />
                  <div className="h-3 w-full bg-slate-100 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : updates.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-900">
                {hasActiveFilters
                  ? 'Nenhuma atualização encontrada com esses filtros'
                  : 'Nenhuma atualização registrada ainda'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {hasActiveFilters
                  ? 'Ajuste a busca ou altere a aba de projeto.'
                  : isAdmin
                  ? 'Insira a primeira linha ou carregue os dados iniciais.'
                  : 'Novas atualizações aparecerão aqui em tempo real.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => onToggleQuickInsert(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {hasActiveFilters ? 'Nova atualização' : 'Inserir primeira linha'}
                    </button>
                    {!hasActiveFilters && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={onSeedInitialData}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                      >
                        {seeding ? 'Importando...' : 'Carregar inicial'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            updates.map((item, rowIndex) => {
              const isEditing = editingRowId === item.id;
              const isRecent = recentlyArrivedIds.has(item.id);
              if (isEditing) {
                return (
                  <div key={`m-edit-${item.id}`} className="p-3.5 bg-emerald-50/50 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                      <span>Editando #{rowIndex + 1}</span>
                      <button
                        type="button"
                        onClick={() => setEditingRowId(null)}
                        className="text-slate-500 p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      className="w-full h-9 px-2.5 font-mono text-xs bg-white border border-slate-300 rounded"
                    />
                    <select
                      value={editProjectId}
                      onChange={(e) => setEditProjectId(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.prefix})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded"
                    />
                    <FormattedDescriptionEditor
                      value={editFormattedDescription}
                      onChange={setEditFormattedDescription}
                      rows={3}
                      label="Texto longo formatado (Relatório Diário)"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value=""
                        onChange={(e) => {
                          const p = updatePresets.find((item) => item.id === e.target.value);
                          if (!p) return;
                          const projName =
                            projects.find((pr) => pr.id === editProjectId)?.name || 'Projeto';
                          setEditPresetName(p.name);
                          setEditCategory(p.category);
                          setEditDescription(
                            resolvePresetDescription(p.descriptionTemplate, projName)
                          );
                        }}
                        className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded"
                      >
                        <option value="">Aplicar pré-definição...</option>
                        {updatePresets.map((p) => (
                          <option key={`med-p-${p.id}`} value={p.id}>
                            {p.name} ({p.category})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editPresetName}
                        onChange={(e) => setEditPresetName(e.target.value)}
                        placeholder="Pré-definição / etiqueta"
                        maxLength={BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as UpdateCategory)}
                          className="h-9 px-2 text-xs bg-white border border-slate-300 rounded"
                        >
                          {availableCategoryNames.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        {onQuickCreateCategory && (
                          <button
                            type="button"
                            onClick={() => handleOpenQuickCategory('edit')}
                            className="h-9 px-2 text-[11px] font-medium text-emerald-800 bg-white border border-emerald-200 rounded"
                          >
                            + Nova
                          </button>
                        )}
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={editPublished}
                          onChange={(e) => setEditPublished(e.target.checked)}
                        />
                        Publicado
                      </label>
                    </div>
                    {inlineCategoryTarget === 'edit' && onQuickCreateCategory && (
                      <div className="bg-white border border-emerald-200 rounded p-2.5 space-y-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={quickCatName}
                            onChange={(e) => setQuickCatName(e.target.value)}
                            placeholder="Nova categoria..."
                            maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                            className="flex-1 h-8 px-2 text-xs border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            disabled={savingQuickCat}
                            onClick={() => void handleCreateQuickCategory()}
                            className="h-8 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded"
                          >
                            {savingQuickCat ? '...' : 'Criar'}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {CATEGORY_COLOR_PALETTE.map((c) => (
                            <button
                              key={`mqcat-${c.id}`}
                              type="button"
                              onClick={() => setQuickCatColor(c.id)}
                              className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                quickCatColor === c.id ? 'border-slate-900' : 'border-slate-200'
                              }`}
                            >
                              <span className={`w-3 h-3 rounded-full ${c.dotClass}`} />
                            </button>
                          ))}
                        </div>
                        {quickCatError && <p className="text-[11px] text-red-700">{quickCatError}</p>}
                      </div>
                    )}
                    {editError && <p className="text-xs text-red-700">{editError}</p>}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingRowId(null)}
                        className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(item.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded"
                      >
                        {savingEdit ? 'Salvando...' : 'Salvar'}
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={`m-row-${item.id}`}
                  onClick={() => setSelectedCell({ rowId: item.id, colIndex: 0, rowIndex })}
                  className={`p-3.5 space-y-2 ${isRecent ? 'animate-row-arrive' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        #{rowIndex + 1}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                        {item.updateCode}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopyCode(item.updateCode, item.id);
                        }}
                        aria-label={`Copiar ${item.updateCode}`}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        item.published ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {item.published ? 'Publicado' : 'Rascunho'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-800 leading-relaxed break-words">
                    {item.description}
                  </p>

                  {item.formattedDescription && item.formattedDescription.trim().length > 0 && (
                    <div onClick={(e) => e.stopPropagation()} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => toggleRowDetailExpand(item.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
                      >
                        <BookOpenText className="w-3 h-3" />
                        <span>
                          {expandedDetailRowIds.has(item.id)
                            ? 'Ocultar descrição detalhada'
                            : 'Ler descrição detalhada (Relatório Diário)'}
                        </span>
                      </button>
                      {expandedDetailRowIds.has(item.id) && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <FormattedRichText text={item.formattedDescription} compact />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-medium text-slate-700 truncate max-w-[160px]">
                        {item.projectName}
                      </span>
                      {(() => {
                        const theme = getCategoryThemeForName(item.category, categories || []);
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium border rounded ${theme.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                            {item.category}
                          </span>
                        );
                      })()}
                    </div>
                    <span className="font-mono tabular-nums">{formatDateTime(item.createdAt)}</span>
                  </div>

                  {isAdmin && (
                    <div
                      className="pt-1.5 border-t border-slate-100 flex items-center justify-end gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteEntry(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded"
                          >
                            Confirmar exclusão
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 bg-white border border-slate-200 rounded"
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTogglePublished(item)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded inline-flex items-center gap-1"
                          >
                            {item.published ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>{item.published ? 'Rascunho' : 'Publicar'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditingRow(item)}
                            className="px-2.5 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="px-2.5 py-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Main Spreadsheet Table */}
      <div className={`${mobileOptimized ? 'hidden md:block ' : ''}overflow-x-auto`}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="w-12 py-2.5 px-2 text-center border-r border-slate-200 font-mono select-none">#</th>
              <th className="w-48 py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onToggleSort('updateCode')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>ID Update</span>
                  <ArrowUpDown
                    className={`w-3.5 h-3.5 ${sortField === 'updateCode' ? 'text-emerald-700' : 'text-slate-400'}`}
                  />
                </button>
              </th>
              <th className="w-56 py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onToggleSort('projectName')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Projeto / Aba</span>
                  <ArrowUpDown
                    className={`w-3.5 h-3.5 ${sortField === 'projectName' ? 'text-emerald-700' : 'text-slate-400'}`}
                  />
                </button>
              </th>
              <th className="min-w-[320px] py-2.5 px-3 border-r border-slate-200">Descrição</th>
              <th className="w-28 py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Categoria</th>
              <th className="w-28 py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">Status</th>
              <th className="w-40 py-2.5 px-3 border-r border-slate-200 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onToggleSort('createdAt')}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 cursor-pointer"
                >
                  <span>Registrado em</span>
                  <ArrowUpDown
                    className={`w-3.5 h-3.5 ${sortField === 'createdAt' ? 'text-emerald-700' : 'text-slate-400'}`}
                  />
                </button>
              </th>
              {isAdmin && <th className="w-32 py-2.5 px-3 text-right whitespace-nowrap">Ações</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="h-[42px]">
                  <td className="px-2 py-2.5 border-r border-slate-200 bg-slate-50/50">
                    <div className="h-3 w-4 mx-auto bg-slate-200 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-32 bg-slate-200 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-36 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-64 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-16 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="px-3 py-2.5 border-r border-slate-200">
                    <div className="h-3.5 w-24 bg-slate-100 rounded animate-pulse" />
                  </td>
                  {isAdmin && (
                    <td className="px-3 py-2.5">
                      <div className="h-3.5 w-16 ml-auto bg-slate-100 rounded animate-pulse" />
                    </td>
                  )}
                </tr>
              ))
            ) : updates.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="py-14 px-6 text-center">
                  <div className="max-w-md mx-auto space-y-3">
                    <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto" />
                    <h3 className="text-base font-semibold text-slate-900">
                      {hasActiveFilters
                        ? 'Nenhuma atualização encontrada com esses filtros'
                        : 'Nenhuma atualização registrada ainda'}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {hasActiveFilters
                        ? 'Ajuste a busca ou altere a aba de projeto para visualizar os registros existentes.'
                        : isAdmin
                        ? 'Comece inserindo uma nova linha na planilha ou importe diretamente os registros iniciais do arquivo General_Updates.'
                        : 'Assim que um administrador registrar uma nova linha no Firebase, ela aparecerá aqui em tempo real.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={onResetFilters}
                          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                        >
                          Limpar filtros
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => onToggleQuickInsert(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {hasActiveFilters ? 'Nova atualização' : 'Inserir primeira linha'}
                          </button>
                          {!hasActiveFilters && (
                            <button
                              type="button"
                              disabled={seeding}
                              onClick={onSeedInitialData}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              {seeding ? 'Importando...' : 'Carregar General_Updates inicial'}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              updates.map((item, rowIndex) => {
                const isEditing = editingRowId === item.id;
                const isRecent = recentlyArrivedIds.has(item.id);

                if (isEditing) {
                  return (
                    <tr key={item.id} className="bg-emerald-50/40">
                      <td className="px-2 py-2 border-r border-slate-200 text-center font-mono text-xs text-slate-500 tabular-nums">
                        {rowIndex + 1}
                      </td>
                      <td className="px-2 py-2 border-r border-slate-200">
                        <input
                          type="text"
                          value={editCode}
                          onChange={(e) => setEditCode(e.target.value)}
                          maxLength={BLUEPRINT_LIMITS.UPDATE_CODE_MAX}
                          className="w-full h-8 px-2 font-mono text-xs bg-white border border-emerald-500 rounded focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-2 border-r border-slate-200">
                        <select
                          value={editProjectId}
                          onChange={(e) => setEditProjectId(e.target.value)}
                          className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none"
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2 border-r border-slate-200 align-top">
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            maxLength={BLUEPRINT_LIMITS.UPDATE_DESC_MAX}
                            className="w-full h-8 px-2 text-xs bg-white border border-emerald-500 rounded focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            <select
                              value=""
                              onChange={(e) => {
                                const p = updatePresets.find((item) => item.id === e.target.value);
                                if (!p) return;
                                const projName =
                                  projects.find((pr) => pr.id === editProjectId)?.name || 'Projeto';
                                setEditPresetName(p.name);
                                setEditCategory(p.category);
                                setEditDescription(
                                  resolvePresetDescription(p.descriptionTemplate, projName)
                                );
                              }}
                              className="h-7 px-1.5 text-[11px] bg-white border border-slate-300 rounded focus:outline-none max-w-[170px]"
                            >
                              <option value="">Pré-definição...</option>
                              {updatePresets.map((p) => (
                                <option key={`ed-p-${p.id}`} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editPresetName}
                              onChange={(e) => setEditPresetName(e.target.value)}
                              placeholder="Etiqueta de pré-definição"
                              maxLength={BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX}
                              className="flex-1 h-7 px-2 text-[11px] bg-white border border-slate-300 rounded focus:outline-none"
                            />
                          </div>
                          <FormattedDescriptionEditor
                            value={editFormattedDescription}
                            onChange={setEditFormattedDescription}
                            rows={3}
                            label="Texto longo formatado (Relatório Diário)"
                          />
                          {editError && <p className="text-[11px] text-red-700">{editError}</p>}
                        </div>
                      </td>
                      <td className="px-2 py-2 border-r border-slate-200 align-top">
                        <div className="space-y-1.5">
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as UpdateCategory)}
                            className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded focus:outline-none"
                          >
                            {availableCategoryNames.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          {onQuickCreateCategory && (
                            <button
                              type="button"
                              onClick={() => handleOpenQuickCategory('edit')}
                              className="text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
                            >
                              {inlineCategoryTarget === 'edit' ? 'Fechar' : '+ Nova categoria'}
                            </button>
                          )}
                          {inlineCategoryTarget === 'edit' && onQuickCreateCategory && (
                            <div className="bg-white border border-emerald-200 rounded p-2 space-y-1.5 min-w-[180px]">
                              <input
                                type="text"
                                value={quickCatName}
                                onChange={(e) => setQuickCatName(e.target.value)}
                                placeholder="Nome..."
                                maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                                className="w-full h-7 px-2 text-[11px] border border-slate-300 rounded"
                              />
                              <div className="flex items-center gap-1 flex-wrap">
                                {CATEGORY_COLOR_PALETTE.map((c) => (
                                  <button
                                    key={`dqcat-${c.id}`}
                                    type="button"
                                    onClick={() => setQuickCatColor(c.id)}
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center cursor-pointer ${
                                      quickCatColor === c.id ? 'border-slate-900' : 'border-slate-200'
                                    }`}
                                  >
                                    <span className={`w-2.5 h-2.5 rounded-full ${c.dotClass}`} />
                                  </button>
                                ))}
                              </div>
                              {quickCatError && (
                                <p className="text-[10px] text-red-700">{quickCatError}</p>
                              )}
                              <button
                                type="button"
                                disabled={savingQuickCat}
                                onClick={() => void handleCreateQuickCategory()}
                                className="w-full h-7 px-2 text-[11px] font-semibold text-white bg-emerald-700 rounded cursor-pointer"
                              >
                                {savingQuickCat ? '...' : 'Criar'}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2 border-r border-slate-200 align-top">
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer pt-1.5">
                          <input
                            type="checkbox"
                            checked={editPublished}
                            onChange={(e) => setEditPublished(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          <span>{editPublished ? 'Publicado' : 'Rascunho'}</span>
                        </label>
                      </td>
                      <td className="px-3 py-2 border-r border-slate-200 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap align-top pt-3">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(item.id)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                          >
                            {savingEdit ? '...' : 'Salvar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRowId(null)}
                            className="px-2 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                const cellHighlight = (colIdx: number) =>
                  selectedCell?.rowId === item.id && selectedCell?.colIndex === colIdx
                    ? 'ring-2 ring-inset ring-emerald-700 bg-emerald-50/20'
                    : '';

                return (
                  <tr
                    key={item.id}
                    className={`group hover:bg-slate-50/90 transition-colors ${
                      isRecent ? 'animate-row-arrive' : ''
                    } ${!item.published ? 'bg-amber-50/30' : ''}`}
                  >
                    <td className="px-2 py-2.5 border-r border-slate-200 text-center font-mono text-xs text-slate-400 bg-slate-50/60 tabular-nums select-none">
                      {rowIndex + 1}
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 0, rowIndex })}
                      onDoubleClick={() => isAdmin && startEditingRow(item)}
                      className={`px-3 py-2.5 border-r border-slate-200 font-mono text-xs font-medium text-slate-900 whitespace-nowrap cursor-cell ${cellHighlight(
                        0
                      )}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{item.updateCode}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyCode(item.updateCode, item.id);
                          }}
                          title="Copiar ID Update"
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-700 p-0.5 rounded transition-opacity cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 1, rowIndex })}
                      onDoubleClick={() => isAdmin && startEditingRow(item)}
                      className={`px-3 py-2.5 border-r border-slate-200 text-xs text-slate-700 whitespace-nowrap cursor-cell ${cellHighlight(
                        1
                      )}`}
                    >
                      <span className="font-medium text-slate-800">{item.projectName}</span>
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 2, rowIndex })}
                      onDoubleClick={() => isAdmin && startEditingRow(item)}
                      className={`px-3 py-2.5 border-r border-slate-200 text-[13px] text-slate-800 leading-snug cursor-cell ${cellHighlight(
                        2
                      )}`}
                    >
                      <div className="space-y-1.5">
                        <div>{item.description}</div>
                        {item.formattedDescription && item.formattedDescription.trim().length > 0 && (
                          <div onClick={(e) => e.stopPropagation()} className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => toggleRowDetailExpand(item.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                            >
                              <BookOpenText className="w-3 h-3" />
                              <span>
                                {expandedDetailRowIds.has(item.id)
                                  ? 'Ocultar detalhamento'
                                  : 'Descrição detalhada'}
                              </span>
                            </button>
                            {expandedDetailRowIds.has(item.id) && (
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                                <FormattedRichText text={item.formattedDescription} compact />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 3, rowIndex })}
                      className={`px-3 py-2.5 border-r border-slate-200 text-xs whitespace-nowrap cursor-cell ${cellHighlight(
                        3
                      )}`}
                    >
                      {(() => {
                        const theme = getCategoryThemeForName(item.category, categories || []);
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded ${theme.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                            {item.category}
                          </span>
                        );
                      })()}
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 4, rowIndex })}
                      className={`px-3 py-2.5 border-r border-slate-200 text-xs whitespace-nowrap cursor-cell ${cellHighlight(
                        4
                      )}`}
                    >
                      {item.published ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Publicado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          Rascunho
                        </span>
                      )}
                    </td>

                    <td
                      onClick={() => setSelectedCell({ rowId: item.id, colIndex: 5, rowIndex })}
                      className={`px-3 py-2.5 border-r border-slate-200 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap cursor-cell ${cellHighlight(
                        5
                      )}`}
                    >
                      {formatDateTime(item.createdAt)}
                    </td>

                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteEntry(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleTogglePublished(item)}
                              title={item.published ? 'Mover para rascunho' : 'Publicar linha'}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              {item.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditingRow(item)}
                              title="Editar linha"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              title="Excluir linha"
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Spreadsheet Sheet Tabs Bar */}
      <div className="flex items-center justify-between gap-4 px-3 py-2 bg-slate-50 border-t border-slate-200 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onSelectProject('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeProjectId === 'all'
                ? 'bg-white text-slate-900 border border-slate-300 font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            Todas as Abas <span className="font-mono text-slate-400 ml-1 tabular-nums">{updates.length}</span>
          </button>

          {visibleTabProjects.map((proj) => {
            const isActive = activeProjectId === proj.id;
            const count = countsByProject.get(proj.id) || 0;
            return (
              <div key={proj.id} className="inline-flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectProject(proj.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-emerald-900 border border-emerald-300 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  <span className="font-mono text-[11px] text-emerald-700">{proj.prefix}</span>
                  <span>{proj.name}</span>
                  {activeProjectId === 'all' && (
                    <span className="font-mono text-slate-400 tabular-nums">{count}</span>
                  )}
                  {!proj.published && <EyeOff className="w-3 h-3 text-amber-700" />}
                </button>
                {isPrimaryAdmin && isActive && (
                  <button
                    type="button"
                    onClick={() => onEditProject(proj)}
                    title="Configurar aba do projeto (apenas 1º administrador)"
                    className="ml-0.5 p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {currentDateProjectIds && (hiddenProjectTabsCount > 0 || showAllProjectTabs) && (
            <button
              type="button"
              onClick={() => setShowAllProjectTabs((prev) => !prev)}
              title={
                showAllProjectTabs
                  ? `Mostrar apenas projetos da data atual (${currentDateLabel || 'hoje'})`
                  : `Exibir mais ${hiddenProjectTabsCount} projeto(s) de datas anteriores`
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllProjectTabs
                ? `Só data atual (${currentDateLabel || 'hoje'})`
                : `+${hiddenProjectTabsCount} anterior(es)`}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova Aba
            </button>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums shrink-0">
          <span>{updates.length} linha(s)</span>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  BookOpenText,
  Calendar,
  Download,
  FileText,
  FileUp,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import {
  CategoryColorToken,
  ProjectRecord,
  UpdateCategory,
  UpdateRecord,
  WikiInfoBoxTone,
} from '../types';
import { SortDirection, SortField, SpreadsheetGrid } from './SpreadsheetGrid';
import { DatePeriodFilterBar } from './DatePeriodFilterBar';
import {
  createYesterdayDateFilter,
  DateFilterValue,
  formatDateShortPt,
  formatIsoDatePt,
  getYesterdayIsoDate,
  isDateFilterActive,
  ProjectDateScope,
} from '../utils/dateFilter';
import { getColorTheme, ResolvedCategoryItem } from '../utils/siteCategories';
import { ResolvedUpdatePreset } from '../utils/updatePresets';

export interface ProjectSummaryRow {
  project: ProjectRecord;
  count: number;
  latestCode: string;
  latestDesc: string;
  lastActivityDate: Date | null;
}

export interface CategoryStats {
  counts: Map<string, number>;
  latestByCategory: Map<string, UpdateRecord>;
}

export interface SpreadsheetWindowContentProps {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  filteredUpdates: UpdateRecord[];
  visibleCategories: ResolvedCategoryItem[];
  resolvedUpdatePresets: ResolvedUpdatePreset[];
  categoryStats: CategoryStats;
  visibleProjectSummaryRows: ProjectSummaryRow[];
  dataLoading: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  userEmail: string | null;
  activeProjectId: string;
  onSelectProject: (projectId: string) => void;
  currentDateProjectIds: Set<string>;
  currentDayMonthPt: string;
  currentDatePt: string;
  currentDateKey: string;
  projectDateScope: ProjectDateScope;
  onSelectProjectDateScope: (scope: ProjectDateScope, userInitiated?: boolean) => void;
  mobileOptimized: boolean;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  categoryFilter: string;
  onChangeCategoryFilter: (cat: string) => void;
  dateFilter: DateFilterValue;
  onChangeDateFilter: (val: DateFilterValue) => void;
  availableUpdateYears: number[];
  sortField: SortField;
  sortDirection: SortDirection;
  onToggleSort: (field: SortField) => void;
  showQuickInsert: boolean;
  onToggleQuickInsert: (show: boolean) => void;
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
  onSaveUpdatePreset: (payload: {
    name: string;
    descriptionTemplate: string;
    category: UpdateCategory;
    projectId: string;
    boxTone?: WikiInfoBoxTone;
    boxTitle?: string;
    published: boolean;
  }) => Promise<void>;
  onDeleteUpdatePreset: (id: string) => Promise<void>;
  onQuickCreateCategory: (payload: {
    name: string;
    color: CategoryColorToken;
    description?: string;
    published?: boolean;
  }) => Promise<void>;
  onOpenNewProject: () => void;
  onEditProject: (proj: ProjectRecord) => void;
  onSeedInitialData: () => Promise<void>;
  seeding: boolean;
  recentlyArrivedIds: Set<string>;
  onResetFilters: () => void;
  onOpenDailyReport: () => void;
  onOpenPdfModal: () => void;
  onExportCsv: () => void;
  onOpenCsvModal: () => void;
  onOpenCategoryModal: () => void;
  onOpenAdminModal: () => void;
  onOpenSettingsModal: () => void;
  onSignOut: () => void;
}

export const SpreadsheetWindowContent: React.FC<SpreadsheetWindowContentProps> = ({
  projects,
  updates,
  filteredUpdates,
  visibleCategories,
  resolvedUpdatePresets,
  categoryStats,
  visibleProjectSummaryRows,
  dataLoading,
  isAdmin,
  isPrimaryAdmin,
  userEmail,
  activeProjectId,
  onSelectProject,
  currentDateProjectIds,
  currentDayMonthPt,
  currentDatePt,
  currentDateKey,
  projectDateScope,
  onSelectProjectDateScope,
  mobileOptimized,
  searchQuery,
  onChangeSearchQuery,
  categoryFilter,
  onChangeCategoryFilter,
  dateFilter,
  onChangeDateFilter,
  availableUpdateYears,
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
  onOpenDailyReport,
  onOpenPdfModal,
  onExportCsv,
  onOpenCsvModal,
  onOpenCategoryModal,
  onOpenAdminModal,
  onOpenSettingsModal,
  onSignOut,
}) => {
  return (
    <div className="space-y-6">
      {/* Spreadsheet Section */}
      <section className="space-y-4">
        {/* Workspace Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[160px] w-full sm:w-auto max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onChangeSearchQuery(e.target.value)}
                placeholder="Filtrar por ID Update, descrição ou projeto..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => onChangeCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todas as categorias ({updates.length})</option>
              {visibleCategories.map((cat) => (
                <option key={cat.slug} value={cat.name}>
                  {cat.name} ({categoryStats.counts.get(cat.name.trim().toLowerCase()) || 0})
                </option>
              ))}
            </select>

            <DatePeriodFilterBar
              value={dateFilter}
              onChange={onChangeDateFilter}
              availableYears={availableUpdateYears}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDailyReport}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpenText className="w-3.5 h-3.5 text-emerald-700" />
              Relatório Diário
            </button>

            <button
              type="button"
              onClick={onOpenPdfModal}
              disabled={updates.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Exportar PDF
            </button>

            <button
              type="button"
              onClick={onExportCsv}
              disabled={filteredUpdates.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onToggleQuickInsert(!showQuickInsert)}
                  aria-expanded={showQuickInsert}
                  className={`inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showQuickInsert
                      ? 'text-emerald-900 bg-emerald-100 border border-emerald-300 hover:bg-emerald-200'
                      : 'text-white bg-emerald-700 hover:bg-emerald-800 shadow-xs'
                  }`}
                >
                  <Plus className={`w-3.5 h-3.5 transition-transform ${showQuickInsert ? 'rotate-45' : ''}`} />
                  {showQuickInsert ? 'Fechar Inserção' : 'Nova Atualização'}
                </button>
                <button
                  type="button"
                  onClick={onOpenCsvModal}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Importar CSV
                </button>
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova Aba
                </button>
                <button
                  type="button"
                  onClick={onOpenCategoryModal}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Categorias
                </button>
                <button
                  type="button"
                  onClick={onOpenAdminModal}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admins
                </button>
                <button
                  type="button"
                  onClick={onOpenSettingsModal}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Extensões &amp; Config
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title={`Conectado como ${userEmail || ''}`}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive Site Categories Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onChangeCategoryFilter('all')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>Todas</span>
            <span className="font-mono tabular-nums text-[11px] opacity-80">
              {updates.length}
            </span>
          </button>
          {visibleCategories.map((cat) => {
            const theme = getColorTheme(cat.color);
            const count = categoryStats.counts.get(cat.name.trim().toLowerCase()) || 0;
            const active = categoryFilter === cat.name;
            return (
              <button
                key={`bar-${cat.slug}`}
                type="button"
                onClick={() => onChangeCategoryFilter(active ? 'all' : cat.name)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? theme.activeButtonClass
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${active ? 'bg-white' : theme.dotClass}`}
                />
                <span>{cat.name}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Previous-Day Performance Scope Notice */}
        {dateFilter.mode === 'yesterday' ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 bg-emerald-50/70 border border-emerald-200 rounded-lg text-xs text-emerald-950">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">
                Exibindo apenas atualizações do <strong>dia anterior ({formatIsoDatePt(getYesterdayIsoDate())})</strong> para evitar sobrecarga na planilha
                {' · '}
                <span className="font-mono tabular-nums">
                  {filteredUpdates.length} de {updates.length}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onChangeDateFilter({
                    ...dateFilter,
                    mode: 'exact',
                    exactDate: currentDateKey,
                  })
                }
                className="px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-200 rounded hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                Ver hoje ({currentDayMonthPt})
              </button>
              <button
                type="button"
                onClick={() => onChangeDateFilter({ ...dateFilter, mode: 'all' })}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Ver todas as datas
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">
                Mostrando{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {filteredUpdates.length}
                </span>{' '}
                de{' '}
                <span className="font-mono tabular-nums">{updates.length}</span> atualização(ões)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeDateFilter(createYesterdayDateFilter())}
              className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors self-start sm:self-auto cursor-pointer"
            >
              Voltar para dia anterior ({formatIsoDatePt(getYesterdayIsoDate()).slice(0, 5)})
            </button>
          </div>
        )}

        {/* Main Spreadsheet Component */}
        <SpreadsheetGrid
          projects={projects}
          updates={filteredUpdates}
          categories={visibleCategories}
          updatePresets={resolvedUpdatePresets}
          loading={dataLoading}
          isAdmin={isAdmin}
          isPrimaryAdmin={isPrimaryAdmin}
          activeProjectId={activeProjectId}
          onSelectProject={onSelectProject}
          currentDateProjectIds={currentDateProjectIds}
          currentDateLabel={currentDayMonthPt}
          mobileOptimized={mobileOptimized}
          searchQuery={searchQuery}
          categoryFilter={categoryFilter}
          hasDateFilter={isDateFilterActive(dateFilter)}
          sortField={sortField}
          sortDirection={sortDirection}
          onToggleSort={onToggleSort}
          showQuickInsert={showQuickInsert}
          onToggleQuickInsert={onToggleQuickInsert}
          onCreateUpdate={onCreateUpdate}
          onUpdateEntry={onUpdateEntry}
          onDeleteEntry={onDeleteEntry}
          onSaveUpdatePreset={onSaveUpdatePreset}
          onDeleteUpdatePreset={onDeleteUpdatePreset}
          onQuickCreateCategory={onQuickCreateCategory}
          onOpenNewProject={onOpenNewProject}
          onEditProject={onEditProject}
          onSeedInitialData={onSeedInitialData}
          seeding={seeding}
          recentlyArrivedIds={recentlyArrivedIds}
          onResetFilters={onResetFilters}
        />
      </section>

      {/* Projects Directory Summary */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Abas e Projetos Registrados</h2>
            <p className="text-xs text-slate-500 font-sans">
              {projectDateScope === 'today'
                ? `Auto-exibindo projetos da data atual (${currentDatePt}) · `
                : projectDateScope === 'month'
                ? `Exibindo projetos do mês atual (${currentDatePt.slice(3)}) · `
                : projectDateScope === 'year'
                ? `Exibindo projetos de ${currentDateKey.slice(0, 4)} · `
                : 'Exibindo todos os projetos registrados · '}
              <span className="font-mono tabular-nums text-slate-700">
                {visibleProjectSummaryRows.length} de {projects.length} projeto(s)
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Período de exibição dos projetos"
              className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto"
            >
              <button
                type="button"
                onClick={() => onSelectProjectDateScope('today', true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  projectDateScope === 'today'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoje ({currentDayMonthPt})
              </button>
              <button
                type="button"
                onClick={() => onSelectProjectDateScope('month', true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  projectDateScope === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Este Mês
              </button>
              <button
                type="button"
                onClick={() => onSelectProjectDateScope('year', true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  projectDateScope === 'year'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {currentDateKey.slice(0, 4)}
              </button>
              <button
                type="button"
                onClick={() => onSelectProjectDateScope('all', true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                  projectDateScope === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({projects.length})
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenNewProject}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar Projeto
              </button>
            )}
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
            Nenhuma aba de projeto cadastrada ainda.
          </div>
        ) : visibleProjectSummaryRows.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              Nenhum projeto criado ou atualizado em{' '}
              <span className="font-mono font-medium text-slate-800">
                {projectDateScope === 'today'
                  ? currentDatePt
                  : projectDateScope === 'month'
                  ? currentDatePt.slice(3)
                  : currentDateKey.slice(0, 4)}
              </span>
              .
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {projectDateScope === 'today' && (
                <button
                  type="button"
                  onClick={() => onSelectProjectDateScope('month')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  Ver mês atual
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectProjectDateScope('all')}
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                Mostrar todos ({projects.length})
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleProjectSummaryRows.map(
              ({ project, count, latestCode, latestDesc, lastActivityDate }) => {
                const isSelected = activeProjectId === project.id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => onSelectProject(isSelected ? 'all' : project.id)}
                    className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-emerald-600 ring-1 ring-emerald-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span className="font-semibold text-emerald-800">{project.prefix}</span>
                      <span>
                        {count} update(s) · {formatDateShortPt(lastActivityDate)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {project.name}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{latestDesc}</p>
                    <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Último ID:</span>
                      <span className="font-mono font-medium text-slate-800">
                        {latestCode}
                      </span>
                    </div>
                  </button>
                );
              }
            )}
          </div>
        )}
      </section>

      {/* Site Categories Directory Section */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Categorias do Portal</h2>
            <p className="text-xs text-slate-500">
              Navegue pelas atualizações organizadas por categoria e acompanhe os registros mais recentes.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenCategoryModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer self-start sm:self-auto"
            >
              <Tag className="w-3.5 h-3.5" />
              Gerenciar Categorias
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {visibleCategories.map((cat) => {
            const theme = getColorTheme(cat.color);
            const key = cat.name.trim().toLowerCase();
            const count = categoryStats.counts.get(key) || 0;
            const latest = categoryStats.latestByCategory.get(key);
            const active = categoryFilter === cat.name;

            return (
              <button
                key={`dir-${cat.slug}`}
                type="button"
                onClick={() => onChangeCategoryFilter(active ? 'all' : cat.name)}
                className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer space-y-2 ${
                  active
                    ? 'border-emerald-600 ring-1 ring-emerald-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded ${theme.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                    {cat.name}
                  </span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                    {count}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {cat.description || 'Registros classificados nesta categoria.'}
                </p>
                <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Último:</span>
                  <span className="font-mono font-medium text-slate-800 truncate max-w-[120px]">
                    {latest?.updateCode || '—'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

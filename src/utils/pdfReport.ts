import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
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

export type PdfReportPeriodMode = ReportPeriodMode;

export interface PdfReportFilterOptions {
  periodMode: ReportPeriodMode;
  selectedDay: string; // YYYY-MM-DD
  selectedMonth: number; // 1..12
  selectedYear: number; // YYYY
  projectId: string; // 'all' or project ID
  categories: UpdateCategory[]; // empty = all categories
  publishScope: ReportPublishScope;
  sortOrder: ReportSortOrder;
  orientation: ReportOrientation;
  includeSummaryBanner: boolean;
  reportTitle: string;
}

export interface ReportPresetResolutionContext {
  todayIso: string;
  currentMonth: number;
  currentYear: number;
  activeProjectId: string;
}

export type ReportPresetGroup = 'period' | 'category' | 'audit';

export interface BuiltinReportPreset {
  id: string;
  name: string;
  description: string;
  group: ReportPresetGroup;
  adminOnly?: boolean;
  resolveOptions: (ctx: ReportPresetResolutionContext) => PdfReportFilterOptions;
}

export const DEFAULT_REPORT_TITLE = 'Central de Updates — Relatório de Atualizações';

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getOffsetIsoDate(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const dt = new Date();
    dt.setDate(dt.getDate() + deltaDays);
    return toLocalIsoDate(dt);
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

export const BUILTIN_REPORT_PRESETS: BuiltinReportPreset[] = [
  // --- Periódicos ---
  {
    id: 'builtin_daily_bulletin',
    name: 'Boletim Diário (Hoje)',
    description: 'Updates publicados hoje em todos os projetos, ordenados do mais recente ao mais antigo.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'day',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Boletim Diário de Atualizações — Central de Updates',
    }),
  },
  {
    id: 'builtin_yesterday_closing',
    name: 'Fechamento de Ontem',
    description: 'Consolidação dos registros publicados no dia anterior para conferência matinal.',
    group: 'period',
    resolveOptions: (ctx) => {
      const yesterdayIso = getOffsetIsoDate(ctx.todayIso, -1);
      return {
        periodMode: 'day',
        selectedDay: yesterdayIso,
        selectedMonth: ctx.currentMonth,
        selectedYear: ctx.currentYear,
        projectId: 'all',
        categories: [],
        publishScope: 'published',
        sortOrder: 'newest',
        orientation: 'landscape',
        includeSummaryBanner: true,
        reportTitle: 'Fechamento do Dia Anterior — Central de Updates',
      };
    },
  },
  {
    id: 'builtin_weekly_digest',
    name: 'Resumo Semanal (7 dias)',
    description: 'Consolidado dos últimos 7 dias para acompanhamento semanal de entregas.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'last7days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Resumo Semanal de Atualizações (Últimos 7 Dias)',
    }),
  },
  {
    id: 'builtin_monthly_closing',
    name: 'Fechamento Mensal (Mês Atual)',
    description: 'Balanço do mês corrente agrupado por projeto para prestação de contas e arquivo.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'month',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'project',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: `Fechamento Mensal — ${MONTH_NAMES_PT[ctx.currentMonth - 1] || 'Mês'} ${ctx.currentYear}`,
    }),
  },
  {
    id: 'builtin_quarterly_90d',
    name: 'Relatório Trimestral (90 dias)',
    description: 'Visão consolidada dos últimos 90 dias agrupada por projeto para revisão trimestral.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'last90days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'project',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Relatório Trimestral de Evolução (Últimos 90 Dias)',
    }),
  },
  {
    id: 'builtin_annual_balance',
    name: 'Balancete Anual (Ano Atual)',
    description: 'Todas as entregas publicadas no ano corrente agrupadas por projeto.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'year',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'project',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: `Balancete Anual ${ctx.currentYear} — Ecossistema WazzimaGiygg`,
    }),
  },
  {
    id: 'builtin_active_project',
    name: 'Projeto em Foco (30 dias)',
    description: 'Updates dos últimos 30 dias para o projeto selecionado atualmente na planilha.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'last30days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: ctx.activeProjectId || 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Relatório Dedicado de Projeto (Últimos 30 Dias)',
    }),
  },
  {
    id: 'builtin_full_archive',
    name: 'Histórico Completo (Changelog)',
    description: 'Arquivo mestre com todo o histórico publicado, organizado por projeto.',
    group: 'period',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'project',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Changelog Completo — Ecossistema WazzimaGiygg',
    }),
  },

  // --- Por Categoria ---
  {
    id: 'builtin_system_security',
    name: 'Auditoria: Sistema & Estrutura',
    description: 'Mudanças estruturais, regras e sistema nos últimos 30 dias para auditoria técnica.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'last30days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Sistema', 'Estrutura'],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Relatório Técnico — Sistema & Estrutura (30 Dias)',
    }),
  },
  {
    id: 'builtin_system_core',
    name: 'Núcleo do Sistema & Extensões',
    description: 'Todo o histórico da categoria Sistema ordenado do mais recente ao mais antigo.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Sistema'],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Registro de Atualizações de Sistema & Segurança',
    }),
  },
  {
    id: 'builtin_bugfixes_30d',
    name: 'Relatório de Correções (30d)',
    description: 'Lista dedicada de correções aplicadas nos últimos 30 dias em todo o ecossistema.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'last30days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Correção'],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Relatório de Correções e Estabilidade (30 Dias)',
    }),
  },
  {
    id: 'builtin_bugfixes_all',
    name: 'Histórico Geral de Correções',
    description: 'Todas as correções registradas em todo o histórico, ordenadas por ID Update.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Correção'],
      publishScope: 'published',
      sortOrder: 'code',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Histórico Geral de Correções — Central de Updates',
    }),
  },
  {
    id: 'builtin_content_editorial',
    name: 'Conteúdo & Publicações Wiki',
    description: 'Atualizações editoriais e de conteúdo publicadas nos últimos 30 dias (A4 retrato).',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'last30days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Conteúdo'],
      publishScope: 'published',
      sortOrder: 'project',
      orientation: 'portrait',
      includeSummaryBanner: true,
      reportTitle: 'Boletim Editorial — Conteúdo & Publicações',
    }),
  },
  {
    id: 'builtin_structure_ids',
    name: 'Estrutura & Padronização',
    description: 'Mudanças estruturais de abas, prefixos e arquitetura ordenadas por código.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Estrutura'],
      publishScope: 'published',
      sortOrder: 'code',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Mapeamento Estrutural & Padronização de IDs',
    }),
  },
  {
    id: 'builtin_other_notices',
    name: 'Comunicados & Outros',
    description: 'Registros gerais da categoria Outro formatados em A4 retrato para leitura.',
    group: 'category',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: ['Outro'],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'portrait',
      includeSummaryBanner: true,
      reportTitle: 'Comunicados & Registros Complementares',
    }),
  },

  // --- Auditoria & Formato ---
  {
    id: 'builtin_compact_executive',
    name: 'Executivo Compacto (Retrato)',
    description: 'Resumo enxuto dos últimos 7 dias em A4 vertical sem cabeçalho de distribuição.',
    group: 'audit',
    resolveOptions: (ctx) => ({
      periodMode: 'last7days',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'newest',
      orientation: 'portrait',
      includeSummaryBanner: false,
      reportTitle: 'Resumo Executivo Semanal (Edição Compacta)',
    }),
  },
  {
    id: 'builtin_chronological_audit',
    name: 'Linha do Tempo Cronológica',
    description: 'Todo o histórico publicado do registro mais antigo ao mais novo para rastreabilidade.',
    group: 'audit',
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'published',
      sortOrder: 'oldest',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Linha do Tempo Cronológica — Central de Updates',
    }),
  },
  {
    id: 'builtin_admin_full_ledger',
    name: 'Auditoria Integral (Admin)',
    description: 'Inclui registros publicados e rascunhos agrupados por projeto para conferência total.',
    group: 'audit',
    adminOnly: true,
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'all',
      sortOrder: 'project',
      orientation: 'landscape',
      includeSummaryBanner: true,
      reportTitle: 'Auditoria Integral (Publicados + Rascunhos)',
    }),
  },
  {
    id: 'builtin_drafts_review',
    name: 'Revisão de Rascunhos (Admin)',
    description: 'Pendências não publicadas em todo o histórico para revisão administrativa.',
    group: 'audit',
    adminOnly: true,
    resolveOptions: (ctx) => ({
      periodMode: 'all',
      selectedDay: ctx.todayIso,
      selectedMonth: ctx.currentMonth,
      selectedYear: ctx.currentYear,
      projectId: 'all',
      categories: [],
      publishScope: 'drafts',
      sortOrder: 'newest',
      orientation: 'portrait',
      includeSummaryBanner: true,
      reportTitle: 'Auditoria Interna — Rascunhos Pendentes',
    }),
  },
];

export function resolveSavedPresetOptions(
  preset: ReportPresetRecord,
  ctx: ReportPresetResolutionContext
): PdfReportFilterOptions {
  return {
    periodMode: preset.periodMode,
    selectedDay: preset.selectedDay || ctx.todayIso,
    selectedMonth: preset.selectedMonth || ctx.currentMonth,
    selectedYear: preset.selectedYear || ctx.currentYear,
    projectId: preset.projectId || 'all',
    categories: Array.isArray(preset.categories) ? preset.categories : [],
    publishScope: preset.publishScope || 'all',
    sortOrder: preset.sortOrder || 'newest',
    orientation: preset.orientation || 'landscape',
    includeSummaryBanner: preset.includeSummaryBanner !== false,
    reportTitle: preset.reportTitle || DEFAULT_REPORT_TITLE,
  };
}

export function getUpdateDate(entry: UpdateRecord): Date {
  return entry.createdAt ? entry.createdAt.toDate() : new Date();
}

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function filterUpdatesForReport(
  updates: UpdateRecord[],
  options: PdfReportFilterOptions
): UpdateRecord[] {
  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const startOfLast7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
  const startOfLast30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
  const startOfLast90 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 89, 0, 0, 0, 0);

  const matched = updates.filter((entry) => {
    if (options.projectId !== 'all' && entry.projectId !== options.projectId) {
      return false;
    }

    if (options.categories.length > 0 && !options.categories.includes(entry.category)) {
      return false;
    }

    if (options.publishScope === 'published' && !entry.published) {
      return false;
    }
    if (options.publishScope === 'drafts' && entry.published) {
      return false;
    }

    const dt = getUpdateDate(entry);
    if (options.periodMode === 'day') {
      return toLocalIsoDate(dt) === options.selectedDay;
    }
    if (options.periodMode === 'last7days') {
      return dt.getTime() >= startOfLast7.getTime() && dt.getTime() <= endOfToday.getTime();
    }
    if (options.periodMode === 'last30days') {
      return dt.getTime() >= startOfLast30.getTime() && dt.getTime() <= endOfToday.getTime();
    }
    if (options.periodMode === 'last90days') {
      return dt.getTime() >= startOfLast90.getTime() && dt.getTime() <= endOfToday.getTime();
    }
    if (options.periodMode === 'month') {
      return dt.getMonth() + 1 === options.selectedMonth && dt.getFullYear() === options.selectedYear;
    }
    if (options.periodMode === 'year') {
      return dt.getFullYear() === options.selectedYear;
    }
    return true;
  });

  matched.sort((a, b) => {
    if (options.sortOrder === 'oldest') {
      return getUpdateDate(a).getTime() - getUpdateDate(b).getTime();
    }
    if (options.sortOrder === 'project') {
      const projCmp = a.projectName.localeCompare(b.projectName, 'pt-BR');
      if (projCmp !== 0) return projCmp;
      return getUpdateDate(b).getTime() - getUpdateDate(a).getTime();
    }
    if (options.sortOrder === 'code') {
      return a.updateCode.localeCompare(b.updateCode, 'pt-BR');
    }
    return getUpdateDate(b).getTime() - getUpdateDate(a).getTime();
  });

  return matched;
}

export function formatReportPeriodLabel(options: PdfReportFilterOptions): string {
  if (options.periodMode === 'day') {
    const parts = options.selectedDay.split('-');
    if (parts.length === 3) {
      return `Dia ${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return `Dia ${options.selectedDay}`;
  }
  if (options.periodMode === 'last7days') {
    return 'Últimos 7 dias';
  }
  if (options.periodMode === 'last30days') {
    return 'Últimos 30 dias';
  }
  if (options.periodMode === 'last90days') {
    return 'Últimos 90 dias (Trimestre)';
  }
  if (options.periodMode === 'month') {
    const monthName = MONTH_NAMES_PT[options.selectedMonth - 1] || `Mês ${options.selectedMonth}`;
    return `${monthName} de ${options.selectedYear}`;
  }
  if (options.periodMode === 'year') {
    return `Ano de ${options.selectedYear}`;
  }
  return 'Todo o histórico registrado';
}

function buildReportFileName(options: PdfReportFilterOptions): string {
  const catSlug =
    options.categories.length === 1
      ? `-${options.categories[0].toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')}`
      : '';
  if (options.periodMode === 'day') {
    return `relatorio-updates-${options.selectedDay || 'dia'}${catSlug}.pdf`;
  }
  if (options.periodMode === 'last7days') {
    return `relatorio-updates-7dias${catSlug}.pdf`;
  }
  if (options.periodMode === 'last30days') {
    return `relatorio-updates-30dias${catSlug}.pdf`;
  }
  if (options.periodMode === 'last90days') {
    return `relatorio-updates-90dias${catSlug}.pdf`;
  }
  if (options.periodMode === 'month') {
    const mm = String(options.selectedMonth).padStart(2, '0');
    return `relatorio-updates-${options.selectedYear}-${mm}${catSlug}.pdf`;
  }
  if (options.periodMode === 'year') {
    return `relatorio-updates-${options.selectedYear}${catSlug}.pdf`;
  }
  return `relatorio-updates-completo${catSlug}.pdf`;
}

function formatDateTimePt(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function generateUpdatesPdfReport(
  updates: UpdateRecord[],
  projects: ProjectRecord[],
  options: PdfReportFilterOptions,
  knownCategories?: string[]
): { fileName: string; count: number } {
  const filtered = filterUpdatesForReport(updates, options);
  const periodLabel = formatReportPeriodLabel(options);
  const projectObj =
    options.projectId === 'all' ? null : projects.find((p) => p.id === options.projectId) || null;
  const projectLabel = projectObj ? `${projectObj.name} (${projectObj.prefix})` : 'Todos os projetos';
  const categoryScopeLabel =
    options.categories.length > 0 ? options.categories.join(', ') : 'Todas as categorias';
  const publishLabel =
    options.publishScope === 'published'
      ? 'Publicados'
      : options.publishScope === 'drafts'
      ? 'Rascunhos'
      : 'Todos os status';

  const distinctProjects = new Set(filtered.map((u) => u.projectName)).size;
  const publishedCount = filtered.filter((u) => u.published).length;
  const draftCount = filtered.length - publishedCount;
  const allCats = Array.from(
    new Set([
      ...(knownCategories && knownCategories.length > 0 ? knownCategories : UPDATE_CATEGORIES),
      ...filtered.map((u) => u.category).filter(Boolean),
    ])
  );
  const categorySummary = allCats
    .map((cat) => {
      const c = filtered.filter((u) => u.category === cat).length;
      return c > 0 ? `${cat}: ${c}` : null;
    })
    .filter((v): v is string => Boolean(v))
    .join('  ·  ');

  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const isPortrait = options.orientation === 'portrait';

  // Header
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 29, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPortrait ? 12.5 : 14.5);
  const headerTitle = (options.reportTitle || DEFAULT_REPORT_TITLE).slice(0, 88);
  doc.text(headerTitle, marginX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isPortrait ? 8.2 : 9.2);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text(
    `Período: ${periodLabel}  |  Projeto: ${projectLabel}  |  Categorias: ${categoryScopeLabel}`,
    marginX,
    18.5
  );
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(`Escopo: ${publishLabel}`, marginX, 24);

  const generatedLabel = `Gerado em ${formatDateTimePt(new Date())}`;
  doc.setFontSize(isPortrait ? 8.2 : 9);
  doc.setTextColor(203, 213, 225);
  doc.text(generatedLabel, pageWidth - marginX, 11.5, { align: 'right' });
  doc.text(
    `${filtered.length} registro(s)  ·  ${distinctProjects} projeto(s)`,
    pageWidth - marginX,
    18.5,
    { align: 'right' }
  );

  let tableStartY = 34;

  if (options.includeSummaryBanner) {
    doc.setTextColor(51, 65, 85); // slate-700
    doc.setFontSize(8.4);
    const summaryLine = categorySummary
      ? `Distribuição: ${categorySummary}   |   Publicados: ${publishedCount} · Rascunhos: ${draftCount}`
      : 'Nenhum registro encontrado para os filtros desta pré-definição.';
    doc.text(summaryLine, marginX, 35.5);
    tableStartY = 40;
  }

  const rows = filtered.map((u, idx) => [
    String(idx + 1),
    u.updateCode,
    u.projectName,
    u.description,
    u.category,
    u.published ? 'Publicado' : 'Rascunho',
    formatDateTimePt(getUpdateDate(u)),
  ]);

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['#', 'ID Update', 'Projeto / Aba', 'Descrição', 'Categoria', 'Status', 'Registrado em']],
    body:
      rows.length > 0
        ? rows
        : [['—', '—', '—', 'Nenhum update encontrado para esta pré-definição.', '—', '—', '—']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: isPortrait ? 7.4 : 8.2,
      cellPadding: isPortrait ? 2 : 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [4, 120, 87], // emerald-700
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isPortrait ? 7.6 : 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: isPortrait
      ? {
          0: { cellWidth: 8, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
          1: { cellWidth: 29, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
          2: { cellWidth: 30, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 19 },
          5: { cellWidth: 18 },
          6: { cellWidth: 26, font: 'courier' },
        }
      : {
          0: { cellWidth: 10, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
          1: { cellWidth: 38, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
          2: { cellWidth: 44, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 23 },
          5: { cellWidth: 22 },
          6: { cellWidth: 33, font: 'courier' },
        },
    didDrawPage: (data) => {
      const totalPages = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Central de Updates · ${periodLabel}`, marginX, pageHeight - 8);
      doc.text(
        `Página ${data.pageNumber} de ${totalPages}`,
        pageWidth - marginX,
        pageHeight - 8,
        { align: 'right' }
      );
    },
  });

  const fileName = buildReportFileName(options);
  doc.save(fileName);
  return { fileName, count: filtered.length };
}

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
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
} from '../types';

import { ResolvedCategoryItem } from './siteCategories';
import { ResolvedUpdatePreset } from './updatePresets';
import { buildUpdateLinkedInfoBoxes, WIKI_INFOBOX_TONES } from './wikiInfoBoxes';
import {
  InlineSegment,
  parseFormattedBlocks,
  parseInlineSegments,
} from './formattedText';

export type PdfReportPeriodMode = ReportPeriodMode;

export interface PdfReportFilterOptions {
  periodMode: ReportPeriodMode;
  selectedDay: string; // YYYY-MM-DD
  selectedMonth: number; // 1..12
  selectedYear: number; // YYYY
  projectId: string; // 'all' or project ID
  categories: UpdateCategory[]; // empty = all categories
  presets?: string[]; // empty = all presets
  includePresetColumn?: boolean;
  includeUpdateInfoBoxes?: boolean;
  infoBoxes?: ReportInfoBox[];
  publishScope: ReportPublishScope;
  sortOrder: ReportSortOrder;
  orientation: ReportOrientation;
  includeSummaryBanner: boolean;
  reportTitle: string;
  reportLayout?: 'table' | 'daily_narrative';
}

export interface ReportPresetResolutionContext {
  todayIso: string;
  currentMonth: number;
  currentYear: number;
  activeProjectId: string;
}

export type ReportPresetGroup = 'period' | 'category' | 'preset' | 'audit';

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
    id: 'builtin_daily_detailed',
    name: 'Relatório Diário Detalhado (Hoje)',
    description: 'Edição narrativa em A4 retrato com as descrições longas formatadas de cada update de hoje.',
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
      orientation: 'portrait',
      includeSummaryBanner: true,
      reportTitle: 'Relatório Diário Detalhado — Central de Updates',
      reportLayout: 'daily_narrative',
    }),
  },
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
    presets: Array.isArray(preset.presets) ? preset.presets : [],
    includePresetColumn: Boolean(preset.includePresetColumn),
    includeUpdateInfoBoxes: preset.includeUpdateInfoBoxes !== false,
    infoBoxes: Array.isArray(preset.infoBoxes) ? preset.infoBoxes : [],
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

  const selectedCatsLower = new Set(
    (options.categories || []).map((c) => c.trim().toLowerCase()).filter(Boolean)
  );
  const selectedPresetsLower = new Set(
    (options.presets || []).map((p) => p.trim().toLowerCase()).filter(Boolean)
  );

  const matched = updates.filter((entry) => {
    if (options.projectId !== 'all' && entry.projectId !== options.projectId) {
      return false;
    }

    if (selectedCatsLower.size > 0) {
      const entryCat = (entry.category || '').trim().toLowerCase();
      if (!selectedCatsLower.has(entryCat)) {
        return false;
      }
    }

    if (selectedPresetsLower.size > 0) {
      const entryPreset = (entry.preset || '').trim().toLowerCase();
      if (!entryPreset || !selectedPresetsLower.has(entryPreset)) {
        return false;
      }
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
  const presetSlug =
    options.presets && options.presets.length === 1
      ? `-${options.presets[0].toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 20)}`
      : '';
  if (options.periodMode === 'day') {
    return `relatorio-updates-${options.selectedDay || 'dia'}${catSlug}${presetSlug}.pdf`;
  }
  if (options.periodMode === 'last7days') {
    return `relatorio-updates-7dias${catSlug}${presetSlug}.pdf`;
  }
  if (options.periodMode === 'last30days') {
    return `relatorio-updates-30dias${catSlug}${presetSlug}.pdf`;
  }
  if (options.periodMode === 'last90days') {
    return `relatorio-updates-90dias${catSlug}${presetSlug}.pdf`;
  }
  if (options.periodMode === 'month') {
    const mm = String(options.selectedMonth).padStart(2, '0');
    return `relatorio-updates-${options.selectedYear}-${mm}${catSlug}${presetSlug}.pdf`;
  }
  if (options.periodMode === 'year') {
    return `relatorio-updates-${options.selectedYear}${catSlug}${presetSlug}.pdf`;
  }
  return `relatorio-updates-completo${catSlug}${presetSlug}.pdf`;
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

const PDF_CATEGORY_RGB: Record<string, [number, number, number]> = {
  emerald: [6, 95, 70],
  blue: [30, 64, 175],
  rose: [159, 18, 57],
  amber: [146, 64, 14],
  violet: [91, 33, 182],
  cyan: [21, 94, 117],
  orange: [154, 52, 18],
  slate: [51, 65, 85],
};

function drawWikiToneBadge(
  doc: jsPDF,
  cx: number,
  cy: number,
  tone: ReportInfoBox['tone'],
  accentRgb: [number, number, number]
): void {
  const r = 2.6;
  doc.setFillColor(...accentRgb);
  doc.circle(cx, cy, r, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setFillColor(255, 255, 255);
  doc.setLineWidth(0.45);

  if (tone === 'info') {
    doc.circle(cx, cy - 1.05, 0.35, 'F');
    doc.line(cx, cy - 0.3, cx, cy + 1.3);
  } else if (tone === 'warning' || tone === 'alert') {
    doc.line(cx, cy - 1.35, cx, cy + 0.35);
    doc.circle(cx, cy + 1.15, 0.35, 'F');
  } else if (tone === 'success') {
    doc.line(cx - 1.15, cy + 0.05, cx - 0.25, cy + 0.95);
    doc.line(cx - 0.25, cy + 0.95, cx + 1.25, cy - 0.85);
  } else {
    doc.line(cx - 1.1, cy - 0.85, cx + 1.1, cy - 0.85);
    doc.line(cx - 1.1, cy, cx + 1.1, cy);
    doc.line(cx - 1.1, cy + 0.85, cx + 0.65, cy + 0.85);
  }
}

function drawWikiInfoBoxes(
  doc: jsPDF,
  boxes: ReportInfoBox[],
  startY: number,
  marginX: number,
  pageWidth: number,
  pageHeight: number,
  isPortrait: boolean,
  sectionHeading?: string
): number {
  if (boxes.length === 0) return startY;
  const maxContentWidth = pageWidth - marginX * 2;
  let cursorY = startY;

  if (sectionHeading) {
    if (cursorY + 18 > pageHeight - 16) {
      doc.addPage();
      cursorY = 14;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 8.2 : 8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(sectionHeading, marginX, cursorY);
    cursorY += 3.5;
  }

  for (const box of boxes) {
    const theme = WIKI_INFOBOX_TONES[box.tone] || WIKI_INFOBOX_TONES.info;
    const textX = marginX + 12.2;
    const textWidth = maxContentWidth - 15.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 8.2 : 8.8);
    const titleLines = doc.splitTextToSize(box.title, Math.max(40, textWidth - 28)) as string[];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isPortrait ? 7.4 : 7.9);
    const bodyLines = doc.splitTextToSize(box.body, textWidth) as string[];

    const cleanMeta = (box.metaLabel || '').trim();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isPortrait ? 6.8 : 7.2);
    const metaLines = cleanMeta ? (doc.splitTextToSize(cleanMeta, textWidth) as string[]) : [];

    const titleHeight = Math.max(1, titleLines.length) * 3.9;
    const bodyHeight = Math.max(1, bodyLines.length) * 3.7;
    const metaBoxHeight = metaLines.length > 0 ? metaLines.length * 3.4 + 2.6 : 0;
    const boxHeight = 3.2 + titleHeight + 1.0 + bodyHeight + (metaBoxHeight > 0 ? 2.0 + metaBoxHeight : 0) + 2.6;

    if (cursorY + boxHeight > pageHeight - 15) {
      doc.addPage();
      cursorY = 14;
    }

    // Background & outer border
    doc.setFillColor(...theme.bgRgb);
    doc.rect(marginX, cursorY, maxContentWidth, boxHeight, 'F');
    doc.setDrawColor(...theme.borderRgb);
    doc.setLineWidth(0.25);
    doc.rect(marginX, cursorY, maxContentWidth, boxHeight, 'S');

    // Wikipedia ambox left accent stripe
    doc.setFillColor(...theme.accentRgb);
    doc.rect(marginX, cursorY, 3.0, boxHeight, 'F');

    // Vector badge icon
    drawWikiToneBadge(doc, marginX + 7.4, cursorY + 6.4, box.tone, theme.accentRgb);

    // Header title + Wikipedia template tag
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 8.2 : 8.8);
    doc.setTextColor(...theme.titleRgb);
    doc.text(titleLines, textX, cursorY + 5.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...theme.accentRgb);
    doc.text(theme.wikiTag.toUpperCase(), pageWidth - marginX - 3.2, cursorY + 5.6, { align: 'right' });

    // Body text
    const bodyStartY = cursorY + 3.2 + titleHeight + 3.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isPortrait ? 7.4 : 7.9);
    doc.setTextColor(...theme.textRgb);
    doc.text(bodyLines, textX, bodyStartY);

    // Optional structured metadata bar (Infobox style)
    if (metaLines.length > 0) {
      const metaY = cursorY + boxHeight - metaBoxHeight;
      doc.setFillColor(...theme.metaBgRgb);
      doc.rect(marginX + 3.0, metaY, maxContentWidth - 3.02, metaBoxHeight - 0.1, 'F');
      doc.setDrawColor(...theme.borderRgb);
      doc.setLineWidth(0.2);
      doc.line(marginX + 3.0, metaY, pageWidth - marginX, metaY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isPortrait ? 6.8 : 7.2);
      doc.setTextColor(...theme.titleRgb);
      doc.text(metaLines, textX, metaY + 3.8);
    }

    cursorY += boxHeight + 3.0;
  }

  return cursorY;
}

function drawMixedInlineText(
  doc: jsPDF,
  segments: InlineSegment[],
  startX: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  pageHeight: number,
  baseColor: [number, number, number] = [30, 41, 59]
): number {
  let cursorX = startX;
  let cursorY = startY;

  const setSegmentFont = (segType: InlineSegment['type']) => {
    doc.setFontSize(fontSize);
    if (segType === 'bold') {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
    } else if (segType === 'italic') {
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(...baseColor);
    } else if (segType === 'code') {
      doc.setFont('courier', 'normal');
      doc.setTextColor(6, 95, 70);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...baseColor);
    }
  };

  for (const seg of segments) {
    const words = seg.value.split(/(\s+)/).filter((w) => w.length > 0);
    for (const token of words) {
      setSegmentFont(seg.type);
      const tokenWidth = doc.getTextWidth(token);
      if (cursorX > startX && cursorX + tokenWidth > startX + maxWidth) {
        cursorY += lineHeight;
        cursorX = startX;
        if (cursorY > pageHeight - 16) {
          doc.addPage();
          cursorY = 16;
        }
        if (/^\s+$/.test(token)) {
          continue;
        }
      }
      doc.text(token, cursorX, cursorY);
      cursorX += tokenWidth;
    }
  }

  return cursorY + lineHeight;
}

function drawDailyNarrativeEntries(
  doc: jsPDF,
  filtered: UpdateRecord[],
  startY: number,
  marginX: number,
  pageWidth: number,
  pageHeight: number,
  isPortrait: boolean,
  categoryRgbMap: Map<string, [number, number, number]>
): number {
  const maxContentWidth = pageWidth - marginX * 2;
  let cursorY = startY;

  if (filtered.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhum registro encontrado para este Relatório Diário.', marginX, cursorY + 4);
    return cursorY + 12;
  }

  for (let i = 0; i < filtered.length; i++) {
    const item = filtered[i];
    if (cursorY > pageHeight - 32) {
      doc.addPage();
      cursorY = 16;
    }

    const catRgb = categoryRgbMap.get(item.category.trim().toLowerCase()) || [4, 120, 87];
    const dtStr = formatDateTimePt(getUpdateDate(item));

    // Entry header strip
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(marginX, cursorY, maxContentWidth, 7.2, 'FD');

    doc.setFillColor(...catRgb);
    doc.rect(marginX, cursorY, 2.4, 7.2, 'F');

    doc.setFont('courier', 'bold');
    doc.setFontSize(isPortrait ? 7.6 : 8.2);
    doc.setTextColor(6, 95, 70);
    doc.text(`#${i + 1}  ${item.updateCode}`, marginX + 4.5, cursorY + 4.8);

    const codeEndOffset = marginX + 4.5 + doc.getTextWidth(`#${i + 1}  ${item.updateCode}`) + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 7.5 : 8);
    doc.setTextColor(30, 41, 59);
    doc.text(item.projectName.slice(0, isPortrait ? 34 : 50), codeEndOffset, cursorY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...catRgb);
    const statusText = `${item.category}  ·  ${item.published ? 'Publicado' : 'Rascunho'}  ·  ${dtStr}`;
    doc.text(statusText, pageWidth - marginX - 3, cursorY + 4.8, { align: 'right' });

    cursorY += 10.6;

    // Short headline description
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isPortrait ? 8.8 : 9.4);
    doc.setTextColor(15, 23, 42);
    const headlineLines = doc.splitTextToSize(item.description, maxContentWidth - 4) as string[];
    for (const line of headlineLines) {
      if (cursorY > pageHeight - 16) {
        doc.addPage();
        cursorY = 16;
      }
      doc.text(line, marginX + 2, cursorY);
      cursorY += 4.3;
    }

    // Long formatted description (when provided)
    const longRaw = (item.formattedDescription || '').trim();
    if (longRaw) {
      cursorY += 1.0;
      const blocks = parseFormattedBlocks(longRaw);
      const bodyFontSize = isPortrait ? 7.8 : 8.3;
      const bodyLineH = isPortrait ? 3.8 : 4.1;

      for (const block of blocks) {
        if (cursorY > pageHeight - 16) {
          doc.addPage();
          cursorY = 16;
        }

        if (block.type === 'heading') {
          cursorY += 0.8;
          cursorY = drawMixedInlineText(
            doc,
            parseInlineSegments(block.text),
            marginX + 2,
            cursorY,
            maxContentWidth - 4,
            block.level === 1 ? bodyFontSize + 1.0 : bodyFontSize + 0.4,
            bodyLineH + 0.4,
            pageHeight,
            [6, 95, 70]
          );
          continue;
        }

        if (block.type === 'bullet') {
          doc.setFillColor(4, 120, 87);
          doc.circle(marginX + 4.2, cursorY - 1.1, 0.7, 'F');
          cursorY = drawMixedInlineText(
            doc,
            parseInlineSegments(block.text),
            marginX + 7.2,
            cursorY,
            maxContentWidth - 9.2,
            bodyFontSize,
            bodyLineH,
            pageHeight
          );
          continue;
        }

        if (block.type === 'numbered') {
          doc.setFont('courier', 'bold');
          doc.setFontSize(bodyFontSize - 0.3);
          doc.setTextColor(4, 120, 87);
          doc.text(block.indexLabel, marginX + 2.6, cursorY);
          cursorY = drawMixedInlineText(
            doc,
            parseInlineSegments(block.text),
            marginX + 8.5,
            cursorY,
            maxContentWidth - 10.5,
            bodyFontSize,
            bodyLineH,
            pageHeight
          );
          continue;
        }

        if (block.type === 'quote') {
          const quoteStartY = cursorY - 2.6;
          const nextY = drawMixedInlineText(
            doc,
            parseInlineSegments(block.text),
            marginX + 6.5,
            cursorY,
            maxContentWidth - 9,
            bodyFontSize,
            bodyLineH,
            pageHeight,
            [51, 65, 85]
          );
          doc.setFillColor(4, 120, 87);
          doc.rect(marginX + 3.2, quoteStartY, 1.0, Math.max(3.5, nextY - quoteStartY - 1.2), 'F');
          cursorY = nextY;
          continue;
        }

        cursorY = drawMixedInlineText(
          doc,
          parseInlineSegments(block.text),
          marginX + 2,
          cursorY,
          maxContentWidth - 4,
          bodyFontSize,
          bodyLineH,
          pageHeight
        );
      }
    }

    cursorY += 3.5;
  }

  return cursorY;
}

export function generateUpdatesPdfReport(
  updates: UpdateRecord[],
  projects: ProjectRecord[],
  options: PdfReportFilterOptions,
  knownCategories?: string[],
  resolvedCategoryItems?: ResolvedCategoryItem[],
  updatePresets?: ResolvedUpdatePreset[]
): { fileName: string; count: number } {
  const filtered = filterUpdatesForReport(updates, options);
  const periodLabel = formatReportPeriodLabel(options);
  const projectObj =
    options.projectId === 'all' ? null : projects.find((p) => p.id === options.projectId) || null;
  const projectLabel = projectObj ? `${projectObj.name} (${projectObj.prefix})` : 'Todos os projetos';
  const categoryScopeLabel =
    options.categories.length > 0 ? options.categories.join(', ') : 'Todas as categorias';
  const presetScopeLabel =
    options.presets && options.presets.length > 0 ? options.presets.join(', ') : '';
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
      const c = filtered.filter((u) => u.category.trim().toLowerCase() === cat.trim().toLowerCase()).length;
      return c > 0 ? `${cat}: ${c}` : null;
    })
    .filter((v): v is string => Boolean(v))
    .join('  ·  ');

  const presetCounts = new Map<string, number>();
  for (const item of filtered) {
    const pName = (item.preset || '').trim();
    if (pName) {
      presetCounts.set(pName, (presetCounts.get(pName) || 0) + 1);
    }
  }
  const presetSummary = Array.from(presetCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name}: ${count}`)
    .join('  ·  ');

  const showPresetColumn = Boolean(options.includePresetColumn);

  const customInfoBoxes = Array.isArray(options.infoBoxes) ? options.infoBoxes : [];
  const updateLinkedInfoBoxes =
    options.includeUpdateInfoBoxes !== false
      ? buildUpdateLinkedInfoBoxes(filtered, updatePresets || [])
      : [];

  const topInfoBoxes = [
    ...customInfoBoxes.filter((b) => (b.placement || 'top') === 'top'),
    ...updateLinkedInfoBoxes,
  ];
  const bottomInfoBoxes = customInfoBoxes.filter((b) => b.placement === 'bottom');

  const categoryRgbMap = new Map<string, [number, number, number]>();
  if (resolvedCategoryItems) {
    for (const item of resolvedCategoryItems) {
      const rgb = PDF_CATEGORY_RGB[item.color] || PDF_CATEGORY_RGB.slate;
      categoryRgbMap.set(item.name.trim().toLowerCase(), rgb);
    }
  }

  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const maxContentWidth = pageWidth - marginX * 2;
  const isPortrait = options.orientation === 'portrait';

  // Header
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 31, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isPortrait ? 12.5 : 14.5);
  const headerTitle = (options.reportTitle || DEFAULT_REPORT_TITLE).slice(0, 88);
  doc.text(headerTitle, marginX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isPortrait ? 8 : 9);
  doc.setTextColor(203, 213, 225); // slate-300
  const filterMeta = `Período: ${periodLabel}  |  Projeto: ${projectLabel}  |  Categorias: ${categoryScopeLabel}`;
  doc.text(filterMeta.slice(0, isPortrait ? 92 : 138), marginX, 18.5);
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  const scopeMeta = presetScopeLabel
    ? `Escopo: ${publishLabel}  |  Pré-definições: ${presetScopeLabel}`
    : `Escopo: ${publishLabel}`;
  doc.text(scopeMeta.slice(0, isPortrait ? 98 : 148), marginX, 24.5);

  const generatedLabel = `Gerado em ${formatDateTimePt(new Date())}`;
  doc.setFontSize(isPortrait ? 8 : 8.8);
  doc.setTextColor(203, 213, 225);
  doc.text(generatedLabel, pageWidth - marginX, 11.5, { align: 'right' });
  doc.text(
    `${filtered.length} registro(s)  ·  ${distinctProjects} projeto(s)`,
    pageWidth - marginX,
    18.5,
    { align: 'right' }
  );

  let cursorY = 36;

  if (options.includeSummaryBanner) {
    doc.setTextColor(51, 65, 85); // slate-700
    doc.setFontSize(8.2);
    const baseSummary = categorySummary
      ? `Categorias: ${categorySummary}   |   Publicados: ${publishedCount} · Rascunhos: ${draftCount}`
      : 'Nenhum registro encontrado para os filtros desta pré-definição.';
    const wrappedBase = doc.splitTextToSize(baseSummary, maxContentWidth) as string[];
    doc.text(wrappedBase, marginX, 36.5);
    let nextY = 36.5 + wrappedBase.length * 4.2;

    if (presetSummary && showPresetColumn) {
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      const wrappedPresets = doc.splitTextToSize(
        `Pré-definições aplicadas: ${presetSummary}`,
        maxContentWidth
      ) as string[];
      doc.text(wrappedPresets, marginX, nextY + 0.5);
      nextY += wrappedPresets.length * 4 + 1;
    }
    cursorY = nextY + 2;
  }

  if (topInfoBoxes.length > 0) {
    cursorY = drawWikiInfoBoxes(
      doc,
      topInfoBoxes,
      cursorY,
      marginX,
      pageWidth,
      pageHeight,
      isPortrait
    );
  }

  const tableStartY = cursorY;

  const headRow = showPresetColumn
    ? [['#', 'ID Update', 'Projeto / Aba', 'Descrição', 'Categoria', 'Pré-definição', 'Status', 'Registrado em']]
    : [['#', 'ID Update', 'Projeto / Aba', 'Descrição', 'Categoria', 'Status', 'Registrado em']];

  const rows = filtered.map((u, idx) =>
    showPresetColumn
      ? [
          String(idx + 1),
          u.updateCode,
          u.projectName,
          u.description,
          u.category,
          u.preset?.trim() || '—',
          u.published ? 'Publicado' : 'Rascunho',
          formatDateTimePt(getUpdateDate(u)),
        ]
      : [
          String(idx + 1),
          u.updateCode,
          u.projectName,
          u.description,
          u.category,
          u.published ? 'Publicado' : 'Rascunho',
          formatDateTimePt(getUpdateDate(u)),
        ]
  );

  const emptyRow = showPresetColumn
    ? [['—', '—', '—', 'Nenhum update encontrado para esta pré-definição.', '—', '—', '—', '—']]
    : [['—', '—', '—', 'Nenhum update encontrado para esta pré-definição.', '—', '—', '—']];

  const columnStyles: Record<number, Record<string, unknown>> = showPresetColumn
    ? isPortrait
      ? {
          0: { cellWidth: 7, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
          1: { cellWidth: 26, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
          2: { cellWidth: 26, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 18, fontStyle: 'bold' },
          5: { cellWidth: 23, textColor: [71, 85, 105] },
          6: { cellWidth: 16 },
          7: { cellWidth: 24, font: 'courier' },
        }
      : {
          0: { cellWidth: 9, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
          1: { cellWidth: 35, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
          2: { cellWidth: 38, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 23, fontStyle: 'bold' },
          5: { cellWidth: 30, textColor: [71, 85, 105] },
          6: { cellWidth: 20 },
          7: { cellWidth: 29, font: 'courier' },
        }
    : isPortrait
    ? {
        0: { cellWidth: 8, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
        1: { cellWidth: 29, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
        2: { cellWidth: 30, fontStyle: 'bold' },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 19, fontStyle: 'bold' },
        5: { cellWidth: 18 },
        6: { cellWidth: 26, font: 'courier' },
      }
    : {
        0: { cellWidth: 10, halign: 'right', font: 'courier', textColor: [100, 116, 139] },
        1: { cellWidth: 38, font: 'courier', fontStyle: 'bold', textColor: [6, 95, 70] },
        2: { cellWidth: 44, fontStyle: 'bold' },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 23, fontStyle: 'bold' },
        5: { cellWidth: 22 },
        6: { cellWidth: 33, font: 'courier' },
      };

  if (options.reportLayout === 'daily_narrative') {
    const afterNarrativeY = drawDailyNarrativeEntries(
      doc,
      filtered,
      tableStartY,
      marginX,
      pageWidth,
      pageHeight,
      isPortrait,
      categoryRgbMap
    );

    if (bottomInfoBoxes.length > 0) {
      drawWikiInfoBoxes(
        doc,
        bottomInfoBoxes,
        afterNarrativeY + 2,
        marginX,
        pageWidth,
        pageHeight,
        isPortrait,
        'Informações e Notas Complementares do Relatório (Pré-definições)'
      );
    }

    const totalPages = doc.getNumberOfPages();
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      doc.setPage(pageNum);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Central de Updates · Relatório Diário · ${periodLabel}`, marginX, pageHeight - 8);
      doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
        align: 'right',
      });
    }

    const baseName = buildReportFileName(options).replace(/^relatorio-updates-/, 'relatorio-diario-');
    doc.save(baseName);
    return { fileName: baseName, count: filtered.length };
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: headRow,
    body: rows.length > 0 ? rows : emptyRow,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: isPortrait ? 7.2 : 8.1,
      cellPadding: isPortrait ? 1.9 : 2.4,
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
      fontSize: isPortrait ? 7.4 : 8.3,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const rawCat = String(data.cell.raw || '').trim().toLowerCase();
        const rgb = categoryRgbMap.get(rawCat);
        if (rgb) {
          data.cell.styles.textColor = rgb;
        }
      }
    },
  });

  if (bottomInfoBoxes.length > 0) {
    const lastTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    const afterTableY = typeof lastTableY === 'number' ? lastTableY + 6 : tableStartY + 12;
    drawWikiInfoBoxes(
      doc,
      bottomInfoBoxes,
      afterTableY,
      marginX,
      pageWidth,
      pageHeight,
      isPortrait,
      'Informações e Notas Complementares do Relatório (Pré-definições)'
    );
  }

  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Central de Updates · ${periodLabel}`, marginX, pageHeight - 8);
    doc.text(`Página ${pageNum} de ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = buildReportFileName(options);
  doc.save(fileName);
  return { fileName, count: filtered.length };
}

export function generateDailyNarrativePdfReport(
  updates: UpdateRecord[],
  projects: ProjectRecord[],
  options: Omit<PdfReportFilterOptions, 'reportLayout'>,
  knownCategories?: string[],
  resolvedCategoryItems?: ResolvedCategoryItem[],
  updatePresets?: ResolvedUpdatePreset[]
): { fileName: string; count: number } {
  return generateUpdatesPdfReport(
    updates,
    projects,
    {
      ...options,
      reportLayout: 'daily_narrative',
    },
    knownCategories,
    resolvedCategoryItems,
    updatePresets
  );
}

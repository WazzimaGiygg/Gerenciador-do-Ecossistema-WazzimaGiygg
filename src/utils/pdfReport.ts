import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ProjectRecord, UPDATE_CATEGORIES, UpdateRecord } from '../types';

export type PdfReportPeriodMode = 'day' | 'month' | 'year' | 'all';

export interface PdfReportFilterOptions {
  periodMode: PdfReportPeriodMode;
  selectedDay: string; // YYYY-MM-DD
  selectedMonth: number; // 1..12
  selectedYear: number; // YYYY
  projectId: string; // 'all' or project ID
}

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
  const matched = updates.filter((entry) => {
    if (options.projectId !== 'all' && entry.projectId !== options.projectId) {
      return false;
    }

    const dt = getUpdateDate(entry);
    if (options.periodMode === 'day') {
      return toLocalIsoDate(dt) === options.selectedDay;
    }
    if (options.periodMode === 'month') {
      return dt.getMonth() + 1 === options.selectedMonth && dt.getFullYear() === options.selectedYear;
    }
    if (options.periodMode === 'year') {
      return dt.getFullYear() === options.selectedYear;
    }
    return true;
  });

  matched.sort((a, b) => getUpdateDate(b).getTime() - getUpdateDate(a).getTime());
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
  if (options.periodMode === 'day') {
    return `relatorio-updates-${options.selectedDay || 'dia'}.pdf`;
  }
  if (options.periodMode === 'month') {
    const mm = String(options.selectedMonth).padStart(2, '0');
    return `relatorio-updates-${options.selectedYear}-${mm}.pdf`;
  }
  if (options.periodMode === 'year') {
    return `relatorio-updates-${options.selectedYear}.pdf`;
  }
  return 'relatorio-updates-completo.pdf';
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
  options: PdfReportFilterOptions
): { fileName: string; count: number } {
  const filtered = filterUpdatesForReport(updates, options);
  const periodLabel = formatReportPeriodLabel(options);
  const projectObj =
    options.projectId === 'all' ? null : projects.find((p) => p.id === options.projectId) || null;
  const projectLabel = projectObj ? `${projectObj.name} (${projectObj.prefix})` : 'Todos os projetos';

  const distinctProjects = new Set(filtered.map((u) => u.projectName)).size;
  const categorySummary = UPDATE_CATEGORIES.map((cat) => {
    const c = filtered.filter((u) => u.category === cat).length;
    return c > 0 ? `${cat}: ${c}` : null;
  })
    .filter((v): v is string => Boolean(v))
    .join('  ·  ');

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  // Header
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Central de Updates — Relatório de Atualizações', marginX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text(`Período: ${periodLabel}   |   Projeto: ${projectLabel}`, marginX, 19);

  const generatedLabel = `Gerado em ${formatDateTimePt(new Date())}`;
  doc.text(generatedLabel, pageWidth - marginX, 12, { align: 'right' });
  doc.text(
    `${filtered.length} registro(s)   ·   ${distinctProjects} projeto(s)`,
    pageWidth - marginX,
    19,
    { align: 'right' }
  );

  // Summary bar below header
  doc.setTextColor(51, 65, 85); // slate-700
  doc.setFontSize(8.5);
  const summaryLine = categorySummary
    ? `Distribuição por categoria: ${categorySummary}`
    : 'Nenhum registro encontrado para o período selecionado.';
  doc.text(summaryLine, marginX, 35);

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
    startY: 39,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['#', 'ID Update', 'Projeto / Aba', 'Descrição', 'Categoria', 'Status', 'Registrado em']],
    body:
      rows.length > 0
        ? rows
        : [['—', '—', '—', 'Nenhum update registrado neste período.', '—', '—', '—']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.5,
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
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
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
      doc.text(
        `Central de Updates · ${periodLabel}`,
        marginX,
        pageHeight - 8
      );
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

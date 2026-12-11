import { BLUEPRINT_LIMITS, ProjectRecord, UpdateCategory, UpdateRecord } from '../types';

export interface ParsedCsvRow {
  projectName: string;
  projectPrefix: string;
  updateCode: string;
  description: string;
  category: UpdateCategory;
}

export interface ParsedCsvResult {
  rows: ParsedCsvRow[];
  errors: string[];
}

export const DEFAULT_SEED_CSV = `Super Mario TypeScript,
ID Update,Descrição
SMT.B.C.FA.0846,"Definição de novos ID de updates ""Super Mario TypeScript"""
WazzimaGiygg Wiki (Wiki WazzimaGiygg),
ID Update,Descrição
WZW.B.C.D2.0902,"Definição de novos ID de updates ""Wiki WazzimaGiygg"""`;

/**
 * Parses an RFC-4180 CSV line supporting escaped quotes ("") inside quoted fields.
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function derivePrefixFromCode(code: string, fallbackName: string): string {
  const firstSegment = code.split('.')[0]?.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (firstSegment && firstSegment.length >= 2 && firstSegment.length <= 16) {
    return firstSegment;
  }
  const letters = fallbackName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return (letters || 'UPD').slice(0, 16);
}

export function makeSafeDocId(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return normalized || `proj-${Date.now()}`;
}

function inferCategory(description: string): UpdateCategory {
  const lower = description.toLowerCase();
  if (lower.includes('corre') || lower.includes('fix') || lower.includes('bug')) {
    return 'Correção';
  }
  if (lower.includes('id ') || lower.includes('defini') || lower.includes('estrutura')) {
    return 'Estrutura';
  }
  if (lower.includes('wiki') || lower.includes('texto') || lower.includes('artigo')) {
    return 'Conteúdo';
  }
  return 'Sistema';
}

/**
 * Supports both:
 * 1) Multi-section spreadsheet CSV (Project header line followed by "ID Update,Descrição")
 * 2) Flat CSV ("Projeto,ID Update,Descrição,Categoria")
 */
export function parseUpdatesCsv(rawText: string, defaultProjectName = 'Geral'): ParsedCsvResult {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: ParsedCsvRow[] = [];
  const errors: string[] = [];

  let activeProject = defaultProjectName;
  let isFlatMode = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const cells = parseCsvLine(lines[idx]);
    if (cells.length === 0) continue;

    const firstLower = (cells[0] || '').toLowerCase();
    const secondLower = (cells[1] || '').toLowerCase();

    // Detect flat header: Projeto, ID Update, Descrição
    if (
      (firstLower === 'projeto' || firstLower === 'project') &&
      (secondLower.includes('id') || secondLower.includes('código'))
    ) {
      isFlatMode = true;
      continue;
    }

    // Detect section header: "ID Update,Descrição"
    if (
      (firstLower === 'id update' || firstLower === 'id') &&
      (secondLower.includes('descri') || secondLower === 'description')
    ) {
      isFlatMode = false;
      continue;
    }

    // Detect project section title line (e.g. "Super Mario TypeScript," or single cell)
    if (!isFlatMode && cells[0] && (cells.length === 1 || (cells.length === 2 && cells[1] === ''))) {
      activeProject = cells[0].slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX);
      continue;
    }

    let projectName = activeProject;
    let updateCode = '';
    let description = '';
    let category: UpdateCategory = 'Sistema';

    if (isFlatMode && cells.length >= 3) {
      projectName = (cells[0] || defaultProjectName).slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX);
      updateCode = cells[1] || '';
      description = cells[2] || '';
      const rawCat = cells[3] as UpdateCategory | undefined;
      if (rawCat && ['Sistema', 'Conteúdo', 'Correção', 'Estrutura', 'Outro'].includes(rawCat)) {
        category = rawCat;
      } else {
        category = inferCategory(description);
      }
    } else if (cells.length >= 2) {
      updateCode = cells[0] || '';
      description = cells[1] || '';
      category = inferCategory(description);
    } else {
      errors.push(`Linha ${idx + 1}: formato inválido.`);
      continue;
    }

    if (
      updateCode.length < BLUEPRINT_LIMITS.UPDATE_CODE_MIN ||
      updateCode.length > BLUEPRINT_LIMITS.UPDATE_CODE_MAX ||
      !BLUEPRINT_LIMITS.UPDATE_CODE_PATTERN.test(updateCode)
    ) {
      errors.push(`Linha ${idx + 1}: ID Update "${updateCode}" inválido (use letras, números, ".", "_" ou "-").`);
      continue;
    }

    const sanitizedDesc = description.slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX).trim();
    if (!sanitizedDesc) {
      errors.push(`Linha ${idx + 1}: descrição vazia para ${updateCode}.`);
      continue;
    }

    rows.push({
      projectName,
      projectPrefix: derivePrefixFromCode(updateCode, projectName),
      updateCode,
      description: sanitizedDesc,
      category,
    });
  }

  return { rows, errors };
}

function escapeCsvField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportUpdatesToCsv(
  projects: ProjectRecord[],
  updates: UpdateRecord[],
  groupedByProject = true
): string {
  if (!groupedByProject) {
    const header = 'Projeto,ID Update,Descrição,Categoria,Status,Registrado em';
    const body = updates.map((u) => {
      const dt = u.createdAt ? u.createdAt.toDate().toISOString() : '';
      return [
        escapeCsvField(u.projectName),
        escapeCsvField(u.updateCode),
        escapeCsvField(u.description),
        escapeCsvField(u.category),
        escapeCsvField(u.published ? 'Publicado' : 'Rascunho'),
        escapeCsvField(dt),
      ].join(',');
    });
    return [header, ...body].join('\n');
  }

  const lines: string[] = [];
  const projectMap = new Map<string, UpdateRecord[]>();

  for (const project of projects) {
    projectMap.set(project.name, []);
  }

  for (const item of updates) {
    const list = projectMap.get(item.projectName) || [];
    list.push(item);
    projectMap.set(item.projectName, list);
  }

  for (const [projectName, list] of projectMap.entries()) {
    if (list.length === 0) continue;
    lines.push(`${escapeCsvField(projectName)},`);
    lines.push('ID Update,Descrição');
    for (const item of list) {
      lines.push(`${escapeCsvField(item.updateCode)},${escapeCsvField(item.description)}`);
    }
  }

  return lines.join('\n');
}

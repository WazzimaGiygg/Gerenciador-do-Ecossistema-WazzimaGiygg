import { BLUEPRINT_LIMITS } from '../types';

export const WAZZIMA_WORD_JSON_SCHEMA = 'wazzima-word-json/v1' as const;

export type WordBlockType =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'quote'
  | 'code'
  | 'bullet-list'
  | 'numbered-list'
  | 'table'
  | 'page-break'
  | 'divider';

export type WordTextAlign = 'left' | 'center' | 'right' | 'justify';

export interface WordTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  sup?: boolean;
  sub?: boolean;
  href?: string;
  color?: string;
  highlight?: string;
  fontFamily?: string;
  fontSizePt?: number;
}

export interface WordBlock {
  id: string;
  type: WordBlockType;
  align?: WordTextAlign;
  indentLevel?: number;
  runs?: WordTextRun[];
  items?: WordTextRun[][];
  rows?: WordTextRun[][][];
}

export interface WazzimaWordDocumentV1 {
  schema: typeof WAZZIMA_WORD_JSON_SCHEMA;
  id: string;
  title: string;
  author: string;
  pageOrientation: 'portrait' | 'landscape';
  fontFamily: string;
  fontSizePt: number;
  createdAtIso: string;
  updatedAtIso: string;
  blocks: WordBlock[];
  // Optional LibreOffice Writer metadata & page properties (backward-compatible)
  subject?: string;
  keywords?: string;
  comments?: string;
  lineSpacing?: number;
  pageMarginMm?: number;
  showHeader?: boolean;
  headerText?: string;
  showFooter?: boolean;
  footerText?: string;
  showPageNumbers?: boolean;
}

export interface WordDocumentStats {
  words: number;
  chars: number;
  charsNoSpaces: number;
  paragraphs: number;
  sentences: number;
  readingMinutes: number;
  estimatedPages: number;
  readabilityScore: number;
}

export const WORD_FONT_OPTIONS: Array<{ label: string; value: string; cssStack: string }> = [
  {
    label: 'Liberation Serif',
    value: 'Liberation Serif',
    cssStack: '"Liberation Serif", "Times New Roman", Georgia, serif',
  },
  {
    label: 'Liberation Sans',
    value: 'Liberation Sans',
    cssStack: '"Liberation Sans", Arial, Helvetica, sans-serif',
  },
  {
    label: 'Liberation Mono',
    value: 'Liberation Mono',
    cssStack: '"Liberation Mono", "Courier New", monospace',
  },
  { label: 'Calibri', value: 'Calibri', cssStack: 'Calibri, "Segoe UI", Arial, sans-serif' },
  { label: 'Arial', value: 'Arial', cssStack: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia', cssStack: 'Georgia, "Times New Roman", serif' },
  {
    label: 'Times New Roman',
    value: 'Times New Roman',
    cssStack: '"Times New Roman", Times, serif',
  },
  { label: 'Verdana', value: 'Verdana', cssStack: 'Verdana, Geneva, sans-serif' },
  {
    label: 'Courier New',
    value: 'Courier New',
    cssStack: '"Courier New", Courier, monospace',
  },
];

export const WRITER_LINE_SPACING_OPTIONS = [1.0, 1.15, 1.5, 2.0] as const;

export const WRITER_SPECIAL_CHAR_GROUPS: Array<{ label: string; chars: string[] }> = [
  {
    label: 'Editorial & Pontuação',
    chars: ['§', '¶', '†', '‡', '•', '…', '–', '—', '«', '»', '“', '”', '‘', '’', '¡', '¿', '°'],
  },
  {
    label: 'Símbolos & Moedas',
    chars: ['©', '®', '™', '€', '£', '¥', '¢', '¤', '‰', '№', '✓', '✕', '★', '☆'],
  },
  {
    label: 'Matemática & Lógica',
    chars: ['±', '×', '÷', '≠', '≈', '≡', '≤', '≥', '∞', '√', '∑', '∏', '∫', '∂', '∇', '∈', '∉', '∅'],
  },
  {
    label: 'Grego',
    chars: ['α', 'β', 'γ', 'δ', 'ε', 'θ', 'λ', 'μ', 'π', 'ρ', 'σ', 'τ', 'φ', 'ω', 'Δ', 'Θ', 'Σ', 'Ω'],
  },
  {
    label: 'Setas',
    chars: ['←', '↑', '→', '↓', '↔', '↕', '⇐', '⇑', '⇒', '⇓', '⇔', '↩', '↪'],
  },
];

export function sanitizeSafeHref(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href.slice(0, 500);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export const WORD_FONT_SIZE_PT_OPTIONS = [9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36] as const;

export const WORD_TEXT_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'Preto Padrão', hex: '#0f172a' },
  { label: 'Cinza Escuro', hex: '#475569' },
  { label: 'Azul Word', hex: '#1d4ed8' },
  { label: 'Azul Marinho', hex: '#1e3a8a' },
  { label: 'Verde Esmeralda', hex: '#047857' },
  { label: 'Vermelho Destaque', hex: '#be123c' },
  { label: 'Âmbar', hex: '#b45309' },
  { label: 'Roxo', hex: '#6d28d9' },
];

export const WORD_HIGHLIGHT_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'Sem realce', hex: '' },
  { label: 'Amarelo', hex: '#fef08a' },
  { label: 'Verde claro', hex: '#bbf7d0' },
  { label: 'Azul claro', hex: '#bae6fd' },
  { label: 'Rosa claro', hex: '#fbcfe8' },
  { label: 'Cinza suave', hex: '#e2e8f0' },
];

const ALLOWED_FONT_VALUES = new Set(WORD_FONT_OPTIONS.map((f) => f.value.toLowerCase()));

function makeBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeWordFontFamily(raw: unknown, fallback = 'Calibri'): string {
  if (typeof raw !== 'string') return fallback;
  const firstPart = raw.split(',')[0]?.replace(/['"]/g, '').trim().toLowerCase() || '';
  const match = WORD_FONT_OPTIONS.find((opt) => opt.value.toLowerCase() === firstPart);
  if (match) return match.value;
  return ALLOWED_FONT_VALUES.has(firstPart) ? firstPart : fallback;
}

export function getWordFontCssStack(fontValue: string): string {
  const clean = sanitizeWordFontFamily(fontValue, 'Calibri');
  return WORD_FONT_OPTIONS.find((f) => f.value === clean)?.cssStack || WORD_FONT_OPTIONS[0].cssStack;
}

export function sanitizeWordFontSizePt(raw: unknown, fallback = 12): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(72, Math.max(8, Math.round(raw)));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed.endsWith('pt')) {
      const n = Number.parseFloat(trimmed.slice(0, -2));
      if (Number.isFinite(n)) return Math.min(72, Math.max(8, Math.round(n)));
    }
    if (trimmed.endsWith('px')) {
      const px = Number.parseFloat(trimmed.slice(0, -2));
      if (Number.isFinite(px)) return Math.min(72, Math.max(8, Math.round((px * 72) / 96)));
    }
    const num = Number.parseFloat(trimmed);
    if (Number.isFinite(num)) return Math.min(72, Math.max(8, Math.round(num)));
  }
  return fallback;
}

export function sanitizeWordColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim();
  if (!s || s === 'transparent' || s === 'inherit' || s === 'initial') return undefined;
  if (/^#[0-9a-fA-F]{3}$/.test(s) || /^#[0-9a-fA-F]{6}$/.test(s)) {
    return s.toLowerCase();
  }
  const rgbMatch = s.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/i
  );
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, Number(rgbMatch[1])));
    const g = Math.min(255, Math.max(0, Number(rgbMatch[2])));
    const b = Math.min(255, Math.max(0, Number(rgbMatch[3])));
    const a = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (Number.isFinite(a) && a <= 0.05) return undefined;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  return undefined;
}

export function sanitizeWordAlign(raw: unknown): WordTextAlign {
  if (raw === 'center' || raw === 'right' || raw === 'justify') return raw;
  return 'left';
}

export function createEmptyWordDocument(author = 'Operador WazzimaGiygg'): WazzimaWordDocumentV1 {
  const now = new Date().toISOString();
  return {
    schema: WAZZIMA_WORD_JSON_SCHEMA,
    id: `word_${Date.now().toString(36)}`,
    title: 'Documento sem título',
    author: String(author || 'Operador WazzimaGiygg').slice(0, 120),
    pageOrientation: 'portrait',
    fontFamily: 'Calibri',
    fontSizePt: 12,
    createdAtIso: now,
    updatedAtIso: now,
    blocks: [
      {
        id: makeBlockId(),
        type: 'paragraph',
        align: 'left',
        runs: [{ text: '' }],
      },
    ],
  };
}

export function createTemplateWordDocument(author = 'Operador WazzimaGiygg'): WazzimaWordDocumentV1 {
  const now = new Date().toISOString();
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  return {
    schema: WAZZIMA_WORD_JSON_SCHEMA,
    id: `word_${Date.now().toString(36)}`,
    title: 'Relatorio_Editorial_WazzimaGiygg',
    author: String(author || 'Operador WazzimaGiygg').slice(0, 120),
    pageOrientation: 'portrait',
    fontFamily: 'Calibri',
    fontSizePt: 12,
    createdAtIso: now,
    updatedAtIso: now,
    blocks: [
      {
        id: makeBlockId(),
        type: 'heading1',
        align: 'left',
        runs: [{ text: 'Documento Editorial · Ecossistema WazzimaGiygg', bold: true }],
      },
      {
        id: makeBlockId(),
        type: 'paragraph',
        align: 'left',
        runs: [
          { text: 'Autor: ', bold: true },
          { text: `${author || 'Operador'}  ·  ` },
          { text: 'Data: ', bold: true },
          { text: dateLabel },
        ],
      },
      {
        id: makeBlockId(),
        type: 'divider',
      },
      {
        id: makeBlockId(),
        type: 'heading2',
        align: 'left',
        runs: [{ text: '1. Resumo Executivo', bold: true, color: '#1e3a8a' }],
      },
      {
        id: makeBlockId(),
        type: 'paragraph',
        align: 'justify',
        runs: [
          {
            text: 'Este editor permite redigir documentos com formatação completa (títulos, estilos de fonte, cores, alinhamentos e listas) e ',
          },
          { text: 'baixar o documento estruturado em JSON', bold: true },
          {
            text: ' diretamente para o seu computador ou importá-lo novamente no aplicativo a qualquer momento.',
          },
        ],
      },
      {
        id: makeBlockId(),
        type: 'bullet-list',
        items: [
          [{ text: 'Exportação portátil em formato ', }, { text: 'wazzima-word-json/v1', italic: true, highlight: '#fef08a' }, { text: ' (.json).' }],
          [{ text: 'Importação segura diretamente do seu computador ou da biblioteca Firestore.' }],
          [{ text: 'Preservação integral de negrito, itálico, sublinhado, cores, alinhamento e listas.' }],
        ],
      },
      {
        id: makeBlockId(),
        type: 'quote',
        align: 'left',
        runs: [
          {
            text: '«Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!» — Ecossistema WazzimaGiygg',
            italic: true,
          },
        ],
      },
    ],
  };
}

function coalesceRuns(runs: WordTextRun[]): WordTextRun[] {
  const result: WordTextRun[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const prev = result[result.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(run.bold) &&
      Boolean(prev.italic) === Boolean(run.italic) &&
      Boolean(prev.underline) === Boolean(run.underline) &&
      Boolean(prev.strike) === Boolean(run.strike) &&
      Boolean(prev.sup) === Boolean(run.sup) &&
      Boolean(prev.sub) === Boolean(run.sub) &&
      (prev.href || '') === (run.href || '') &&
      (prev.color || '') === (run.color || '') &&
      (prev.highlight || '') === (run.highlight || '') &&
      (prev.fontFamily || '') === (run.fontFamily || '') &&
      (prev.fontSizePt || 0) === (run.fontSizePt || 0)
    ) {
      prev.text += run.text;
    } else {
      const clean: WordTextRun = { text: run.text };
      if (run.bold) clean.bold = true;
      if (run.italic) clean.italic = true;
      if (run.underline) clean.underline = true;
      if (run.strike) clean.strike = true;
      if (run.sup) clean.sup = true;
      if (run.sub) clean.sub = true;
      if (run.href) clean.href = run.href;
      if (run.color) clean.color = run.color;
      if (run.highlight) clean.highlight = run.highlight;
      if (run.fontFamily) clean.fontFamily = run.fontFamily;
      if (run.fontSizePt) clean.fontSizePt = run.fontSizePt;
      result.push(clean);
    }
  }
  return result.length > 0 ? result : [{ text: '' }];
}

function sanitizeRunsArray(rawRuns: unknown, maxRuns = 400): WordTextRun[] {
  if (!Array.isArray(rawRuns)) return [{ text: '' }];
  const out: WordTextRun[] = [];
  for (const item of rawRuns.slice(0, maxRuns)) {
    if (typeof item === 'string') {
      out.push({ text: item.slice(0, 20_000) });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const text = typeof rec.text === 'string' ? rec.text.slice(0, 20_000) : '';
    const run: WordTextRun = { text };
    if (rec.bold === true) run.bold = true;
    if (rec.italic === true) run.italic = true;
    if (rec.underline === true) run.underline = true;
    if (rec.strike === true) run.strike = true;
    if (rec.sup === true) run.sup = true;
    if (rec.sub === true) run.sub = true;
    const href = sanitizeSafeHref(rec.href);
    if (href) run.href = href;
    const color = sanitizeWordColor(rec.color);
    if (color) run.color = color;
    const highlight = sanitizeWordColor(rec.highlight);
    if (highlight) run.highlight = highlight;
    if (typeof rec.fontFamily === 'string' && rec.fontFamily.trim()) {
      run.fontFamily = sanitizeWordFontFamily(rec.fontFamily);
    }
    if (typeof rec.fontSizePt === 'number' && Number.isFinite(rec.fontSizePt)) {
      run.fontSizePt = sanitizeWordFontSizePt(rec.fontSizePt);
    }
    out.push(run);
  }
  return coalesceRuns(out);
}

function createRunDomNode(run: WordTextRun): Node {
  if (!run.text) {
    return document.createTextNode('');
  }
  const hasStyle =
    Boolean(run.bold) ||
    Boolean(run.italic) ||
    Boolean(run.underline) ||
    Boolean(run.strike) ||
    Boolean(run.sup) ||
    Boolean(run.sub) ||
    Boolean(run.href) ||
    Boolean(run.color) ||
    Boolean(run.highlight) ||
    Boolean(run.fontFamily) ||
    Boolean(run.fontSizePt);

  if (!hasStyle) {
    return document.createTextNode(run.text);
  }

  let wrapperTag: 'span' | 'a' | 'sup' | 'sub' = 'span';
  const safeHref = run.href ? sanitizeSafeHref(run.href) : undefined;
  if (safeHref) wrapperTag = 'a';
  else if (run.sup) wrapperTag = 'sup';
  else if (run.sub) wrapperTag = 'sub';

  const el = document.createElement(wrapperTag);
  if (wrapperTag === 'a' && safeHref) {
    (el as HTMLAnchorElement).href = safeHref;
    (el as HTMLAnchorElement).target = '_blank';
    (el as HTMLAnchorElement).rel = 'noopener noreferrer';
    el.style.color = run.color || '#185abd';
    el.style.textDecoration = 'underline';
  }
  if (run.bold) el.style.fontWeight = 'bold';
  if (run.italic) el.style.fontStyle = 'italic';
  if (run.underline && run.strike) {
    el.style.textDecoration = 'underline line-through';
  } else if (run.underline) {
    el.style.textDecoration = 'underline';
  } else if (run.strike) {
    el.style.textDecoration = 'line-through';
  }
  if (run.color && wrapperTag !== 'a') el.style.color = run.color;
  if (run.highlight) el.style.backgroundColor = run.highlight;
  if (run.fontFamily) el.style.fontFamily = getWordFontCssStack(run.fontFamily);
  if (run.fontSizePt) el.style.fontSize = `${run.fontSizePt}pt`;

  if (wrapperTag === 'a' && (run.sup || run.sub)) {
    const inner = document.createElement(run.sup ? 'sup' : 'sub');
    inner.appendChild(document.createTextNode(run.text));
    el.appendChild(inner);
  } else {
    el.appendChild(document.createTextNode(run.text));
  }
  return el;
}

function appendRunsToElement(parent: HTMLElement, runs: WordTextRun[]): void {
  const nonEmpty = runs.some((r) => r.text.length > 0);
  if (!nonEmpty) {
    parent.appendChild(document.createElement('br'));
    return;
  }
  for (const run of runs) {
    if (!run.text) continue;
    const parts = run.text.split('\n');
    parts.forEach((part, idx) => {
      if (part.length > 0) {
        parent.appendChild(createRunDomNode({ ...run, text: part }));
      }
      if (idx < parts.length - 1) {
        parent.appendChild(document.createElement('br'));
      }
    });
  }
}

/**
 * Safely populates the contentEditable paper element using pure DOM construction
 * (createElement + createTextNode). Never uses innerHTML or raw HTML parsing.
 */
export function populateEditorElementSafely(
  container: HTMLElement,
  doc: WazzimaWordDocumentV1
): void {
  container.replaceChildren();

  const blocks = doc.blocks.length > 0 ? doc.blocks : createEmptyWordDocument(doc.author).blocks;

  for (const block of blocks) {
    if (block.type === 'divider') {
      const hr = document.createElement('hr');
      hr.className = 'my-4 border-t border-slate-300';
      container.appendChild(hr);
      continue;
    }

    if (block.type === 'page-break') {
      const pb = document.createElement('div');
      pb.setAttribute('data-page-break', 'true');
      pb.setAttribute('contenteditable', 'false');
      pb.className =
        'my-6 border-t border-dashed border-sky-500 text-center text-[10px] font-mono text-sky-700 select-none lo-page-break';
      const label = document.createElement('span');
      label.className = 'px-2 bg-white relative -top-2';
      label.textContent = 'Quebra de página';
      pb.appendChild(label);
      container.appendChild(pb);
      continue;
    }

    if (block.type === 'table') {
      const table = document.createElement('table');
      table.className = 'w-full border-collapse my-3 text-[0.95em] lo-writer-table';
      const tbody = document.createElement('tbody');
      const rows = block.rows && block.rows.length > 0 ? block.rows : [[[{ text: '' }]]];
      rows.forEach((rowCells, rIdx) => {
        const tr = document.createElement('tr');
        const cells = rowCells.length > 0 ? rowCells : [[{ text: '' }]];
        cells.forEach((cellRuns) => {
          const cell = document.createElement(rIdx === 0 ? 'th' : 'td');
          cell.className =
            rIdx === 0
              ? 'border border-slate-400 bg-slate-100 px-2.5 py-1.5 text-left font-semibold align-top'
              : 'border border-slate-300 px-2.5 py-1.5 align-top';
          appendRunsToElement(cell, cellRuns);
          tr.appendChild(cell);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      container.appendChild(table);
      continue;
    }

    if (block.type === 'bullet-list' || block.type === 'numbered-list') {
      const listEl = document.createElement(block.type === 'bullet-list' ? 'ul' : 'ol');
      listEl.className =
        block.type === 'bullet-list'
          ? 'list-disc pl-7 my-2 space-y-1'
          : 'list-decimal pl-7 my-2 space-y-1';
      if (block.indentLevel && block.indentLevel > 0) {
        listEl.style.marginLeft = `${Math.min(6, block.indentLevel) * 24}px`;
      }
      const items = block.items && block.items.length > 0 ? block.items : [[{ text: '' }]];
      for (const itemRuns of items) {
        const li = document.createElement('li');
        appendRunsToElement(li, itemRuns);
        listEl.appendChild(li);
      }
      container.appendChild(listEl);
      continue;
    }

    let tag: 'p' | 'h1' | 'h2' | 'h3' | 'blockquote' | 'pre' = 'p';
    let className = 'my-1.5 leading-relaxed min-h-[1.4em]';
    if (block.type === 'heading1') {
      tag = 'h1';
      className = 'text-2xl font-bold text-slate-900 mt-3 mb-2 leading-tight';
    } else if (block.type === 'heading2') {
      tag = 'h2';
      className = 'text-xl font-bold text-slate-900 mt-3 mb-1.5 leading-snug';
    } else if (block.type === 'heading3') {
      tag = 'h3';
      className = 'text-base font-bold text-slate-800 mt-2.5 mb-1 leading-snug';
    } else if (block.type === 'quote') {
      tag = 'blockquote';
      className =
        'my-2.5 px-3.5 py-2 border border-slate-200 rounded bg-slate-50/90 text-slate-700 italic';
    } else if (block.type === 'code') {
      tag = 'pre';
      className =
        'my-2.5 px-3.5 py-2.5 border border-slate-300 rounded bg-slate-100 font-mono text-[0.9em] text-slate-800 whitespace-pre-wrap';
    }

    const el = document.createElement(tag);
    el.className = className;
    if (block.align && block.align !== 'left') {
      el.style.textAlign = block.align;
    }
    if (block.indentLevel && block.indentLevel > 0) {
      el.style.marginLeft = `${Math.min(6, block.indentLevel) * 24}px`;
    }
    appendRunsToElement(el, block.runs || [{ text: '' }]);
    container.appendChild(el);
  }
}

function collectInlineRunsFromNode(
  node: Node,
  inherited: Omit<WordTextRun, 'text'>,
  out: WordTextRun[]
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (text.length > 0) {
      out.push({ ...inherited, text });
    }
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    if (out.length > 0) {
      out.push({ ...inherited, text: '\n' });
    }
    return;
  }

  const nextStyle: Omit<WordTextRun, 'text'> = { ...inherited };

  if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
  if (tag === 'i' || tag === 'em') nextStyle.italic = true;
  if (tag === 'u') nextStyle.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') nextStyle.strike = true;
  if (tag === 'sup') nextStyle.sup = true;
  if (tag === 'sub') nextStyle.sub = true;
  if (tag === 'a') {
    const safeHref = sanitizeSafeHref(el.getAttribute('href'));
    if (safeHref) nextStyle.href = safeHref;
  }

  if (tag === 'font') {
    const face = el.getAttribute('face');
    if (face) nextStyle.fontFamily = sanitizeWordFontFamily(face);
    const col = el.getAttribute('color');
    if (col) {
      const safeCol = sanitizeWordColor(col);
      if (safeCol) nextStyle.color = safeCol;
    }
    const sz = el.getAttribute('size');
    if (sz) {
      const mapPt: Record<string, number> = {
        '1': 9,
        '2': 10,
        '3': 12,
        '4': 14,
        '5': 18,
        '6': 24,
        '7': 36,
      };
      if (mapPt[sz]) nextStyle.fontSizePt = mapPt[sz];
    }
  }

  const st = el.style;
  if (st.fontWeight === 'bold' || st.fontWeight === '700' || Number(st.fontWeight) >= 600) {
    nextStyle.bold = true;
  } else if (st.fontWeight === 'normal' || st.fontWeight === '400') {
    delete nextStyle.bold;
  }
  if (st.fontStyle === 'italic') nextStyle.italic = true;
  const textDec = `${st.textDecorationLine || ''} ${st.textDecoration || ''}`;
  if (textDec.includes('underline')) nextStyle.underline = true;
  if (textDec.includes('line-through')) nextStyle.strike = true;

  const safeColor = sanitizeWordColor(st.color);
  if (safeColor) nextStyle.color = safeColor;
  const safeBg = sanitizeWordColor(st.backgroundColor);
  if (safeBg && safeBg !== '#ffffff') nextStyle.highlight = safeBg;
  if (st.fontFamily) nextStyle.fontFamily = sanitizeWordFontFamily(st.fontFamily);
  if (st.fontSize) nextStyle.fontSizePt = sanitizeWordFontSizePt(st.fontSize);

  for (const child of Array.from(el.childNodes)) {
    collectInlineRunsFromNode(child, nextStyle, out);
  }
}

function readBlockAlign(el: HTMLElement): WordTextAlign {
  const alignAttr = el.getAttribute('align');
  const styleAlign = el.style.textAlign;
  return sanitizeWordAlign(styleAlign || alignAttr);
}

function readIndentLevel(el: HTMLElement): number | undefined {
  const ml = el.style.marginLeft || el.style.paddingLeft || '';
  if (!ml.endsWith('px')) return undefined;
  const px = Number.parseFloat(ml.slice(0, -2));
  if (!Number.isFinite(px) || px < 12) return undefined;
  return Math.min(6, Math.round(px / 24));
}

export function extractDocumentFromEditorElement(
  container: HTMLElement,
  meta: {
    id: string;
    title: string;
    author: string;
    pageOrientation: 'portrait' | 'landscape';
    fontFamily: string;
    fontSizePt: number;
    createdAtIso: string;
    subject?: string;
    keywords?: string;
    comments?: string;
    lineSpacing?: number;
    pageMarginMm?: number;
    showHeader?: boolean;
    headerText?: string;
    showFooter?: boolean;
    footerText?: string;
    showPageNumbers?: boolean;
  }
): WazzimaWordDocumentV1 {
  const blocks: WordBlock[] = [];

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = child.textContent || '';
      if (txt.trim().length > 0) {
        blocks.push({
          id: makeBlockId(),
          type: 'paragraph',
          align: 'left',
          runs: [{ text: txt }],
        });
      }
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (el.getAttribute('data-page-break') === 'true') {
      blocks.push({ id: makeBlockId(), type: 'page-break' });
      continue;
    }

    if (tag === 'hr') {
      blocks.push({ id: makeBlockId(), type: 'divider' });
      continue;
    }

    if (tag === 'table') {
      const rows: WordTextRun[][][] = [];
      const trs = el.querySelectorAll('tr');
      trs.forEach((tr) => {
        const cells: WordTextRun[][] = [];
        Array.from(tr.children).forEach((cell) => {
          const ct = cell.tagName.toLowerCase();
          if (ct !== 'td' && ct !== 'th') return;
          const rawRuns: WordTextRun[] = [];
          collectInlineRunsFromNode(cell, {}, rawRuns);
          cells.push(coalesceRuns(rawRuns));
        });
        if (cells.length > 0) rows.push(cells);
      });
      if (rows.length > 0) {
        blocks.push({ id: makeBlockId(), type: 'table', rows });
      }
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: WordTextRun[][] = [];
      for (const liNode of Array.from(el.children)) {
        if (liNode.tagName.toLowerCase() !== 'li') continue;
        const rawRuns: WordTextRun[] = [];
        collectInlineRunsFromNode(liNode, {}, rawRuns);
        items.push(coalesceRuns(rawRuns));
      }
      const indentLevel = readIndentLevel(el);
      blocks.push({
        id: makeBlockId(),
        type: tag === 'ul' ? 'bullet-list' : 'numbered-list',
        ...(indentLevel !== undefined ? { indentLevel } : {}),
        items: items.length > 0 ? items : [[{ text: '' }]],
      });
      continue;
    }

    let type: WordBlockType = 'paragraph';
    if (tag === 'h1') type = 'heading1';
    else if (tag === 'h2') type = 'heading2';
    else if (tag === 'h3') type = 'heading3';
    else if (tag === 'blockquote') type = 'quote';
    else if (tag === 'pre') type = 'code';

    const rawRuns: WordTextRun[] = [];
    collectInlineRunsFromNode(el, {}, rawRuns);
    const cleanedRuns = coalesceRuns(rawRuns);
    const indentLevel = readIndentLevel(el);

    blocks.push({
      id: makeBlockId(),
      type,
      align: readBlockAlign(el),
      ...(indentLevel !== undefined ? { indentLevel } : {}),
      runs: cleanedRuns,
    });
  }

  const nowIso = new Date().toISOString();
  const doc: WazzimaWordDocumentV1 = {
    schema: WAZZIMA_WORD_JSON_SCHEMA,
    id: meta.id || `word_${Date.now().toString(36)}`,
    title: (meta.title || 'Documento sem título').trim().slice(0, 120) || 'Documento sem título',
    author: (meta.author || 'Operador WazzimaGiygg').trim().slice(0, 120) || 'Operador WazzimaGiygg',
    pageOrientation: meta.pageOrientation === 'landscape' ? 'landscape' : 'portrait',
    fontFamily: sanitizeWordFontFamily(meta.fontFamily, 'Calibri'),
    fontSizePt: sanitizeWordFontSizePt(meta.fontSizePt, 12),
    createdAtIso: meta.createdAtIso || nowIso,
    updatedAtIso: nowIso,
    blocks:
      blocks.length > 0
        ? blocks
        : [{ id: makeBlockId(), type: 'paragraph', align: 'left', runs: [{ text: '' }] }],
  };
  if (meta.subject) doc.subject = meta.subject.slice(0, 200);
  if (meta.keywords) doc.keywords = meta.keywords.slice(0, 200);
  if (meta.comments) doc.comments = meta.comments.slice(0, 600);
  if (typeof meta.lineSpacing === 'number') doc.lineSpacing = meta.lineSpacing;
  if (typeof meta.pageMarginMm === 'number') doc.pageMarginMm = meta.pageMarginMm;
  if (meta.showHeader !== undefined) doc.showHeader = meta.showHeader;
  if (meta.headerText !== undefined) doc.headerText = meta.headerText.slice(0, 200);
  if (meta.showFooter !== undefined) doc.showFooter = meta.showFooter;
  if (meta.footerText !== undefined) doc.footerText = meta.footerText.slice(0, 200);
  if (meta.showPageNumbers !== undefined) doc.showPageNumbers = meta.showPageNumbers;
  return doc;
}

export function isWazzimaWordPayload(obj: unknown): obj is WazzimaWordDocumentV1 {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return rec.schema === WAZZIMA_WORD_JSON_SCHEMA && Array.isArray(rec.blocks);
}

function sanitizeParsedWordV1(rec: Record<string, unknown>): WazzimaWordDocumentV1 {
  const now = new Date().toISOString();
  const rawBlocks = Array.isArray(rec.blocks) ? rec.blocks : [];
  const blocks: WordBlock[] = [];

  for (const rawBlk of rawBlocks.slice(0, 1500)) {
    if (!rawBlk || typeof rawBlk !== 'object') continue;
    const b = rawBlk as Record<string, unknown>;
    const rawType = String(b.type || 'paragraph') as WordBlockType;
    const validType: WordBlockType =
      rawType === 'heading1' ||
      rawType === 'heading2' ||
      rawType === 'heading3' ||
      rawType === 'quote' ||
      rawType === 'code' ||
      rawType === 'bullet-list' ||
      rawType === 'numbered-list' ||
      rawType === 'table' ||
      rawType === 'page-break' ||
      rawType === 'divider'
        ? rawType
        : 'paragraph';

    if (validType === 'divider' || validType === 'page-break') {
      blocks.push({
        id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : makeBlockId(),
        type: validType,
      });
      continue;
    }

    if (validType === 'table') {
      const rawRows = Array.isArray(b.rows) ? b.rows : [];
      const rows = rawRows.slice(0, 200).map((row) => {
        if (!Array.isArray(row)) return [[{ text: '' }]];
        return row.slice(0, 24).map((cell) => sanitizeRunsArray(cell, 120));
      });
      if (rows.length > 0) {
        blocks.push({
          id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : makeBlockId(),
          type: 'table',
          rows,
        });
      }
      continue;
    }

    const indentLevel =
      typeof b.indentLevel === 'number' && Number.isFinite(b.indentLevel) && b.indentLevel > 0
        ? Math.min(6, Math.round(b.indentLevel))
        : undefined;

    if (validType === 'bullet-list' || validType === 'numbered-list') {
      const rawItems = Array.isArray(b.items) ? b.items : [];
      const items = rawItems.slice(0, 500).map((it) => sanitizeRunsArray(it));
      blocks.push({
        id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : makeBlockId(),
        type: validType,
        ...(indentLevel !== undefined ? { indentLevel } : {}),
        items: items.length > 0 ? items : [[{ text: '' }]],
      });
      continue;
    }

    blocks.push({
      id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : makeBlockId(),
      type: validType,
      align: sanitizeWordAlign(b.align),
      ...(indentLevel !== undefined ? { indentLevel } : {}),
      runs: sanitizeRunsArray(b.runs),
    });
  }

  const sanitized: WazzimaWordDocumentV1 = {
    schema: WAZZIMA_WORD_JSON_SCHEMA,
    id:
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim().slice(0, 80)
        : `word_${Date.now().toString(36)}`,
    title:
      typeof rec.title === 'string' && rec.title.trim()
        ? rec.title.trim().slice(0, 120)
        : 'Documento Importado',
    author:
      typeof rec.author === 'string' && rec.author.trim()
        ? rec.author.trim().slice(0, 120)
        : 'Operador WazzimaGiygg',
    pageOrientation: rec.pageOrientation === 'landscape' ? 'landscape' : 'portrait',
    fontFamily: sanitizeWordFontFamily(rec.fontFamily, 'Calibri'),
    fontSizePt: sanitizeWordFontSizePt(rec.fontSizePt, 12),
    createdAtIso: typeof rec.createdAtIso === 'string' && rec.createdAtIso ? rec.createdAtIso : now,
    updatedAtIso: typeof rec.updatedAtIso === 'string' && rec.updatedAtIso ? rec.updatedAtIso : now,
    blocks:
      blocks.length > 0
        ? blocks
        : [{ id: makeBlockId(), type: 'paragraph', align: 'left', runs: [{ text: '' }] }],
  };
  if (typeof rec.subject === 'string') sanitized.subject = rec.subject.slice(0, 200);
  if (typeof rec.keywords === 'string') sanitized.keywords = rec.keywords.slice(0, 200);
  if (typeof rec.comments === 'string') sanitized.comments = rec.comments.slice(0, 600);
  if (typeof rec.lineSpacing === 'number' && Number.isFinite(rec.lineSpacing)) {
    sanitized.lineSpacing = Math.min(3, Math.max(0.8, rec.lineSpacing));
  }
  if (typeof rec.pageMarginMm === 'number' && Number.isFinite(rec.pageMarginMm)) {
    sanitized.pageMarginMm = Math.min(45, Math.max(8, Math.round(rec.pageMarginMm)));
  }
  if (typeof rec.showHeader === 'boolean') sanitized.showHeader = rec.showHeader;
  if (typeof rec.headerText === 'string') sanitized.headerText = rec.headerText.slice(0, 200);
  if (typeof rec.showFooter === 'boolean') sanitized.showFooter = rec.showFooter;
  if (typeof rec.footerText === 'string') sanitized.footerText = rec.footerText.slice(0, 200);
  if (typeof rec.showPageNumbers === 'boolean') sanitized.showPageNumbers = rec.showPageNumbers;
  return sanitized;
}

export function parseImportedWordJson(
  rawTextOrObj: string | unknown,
  fallbackTitle = 'Documento Importado'
):
  | {
      ok: true;
      doc: WazzimaWordDocumentV1;
      sourceKind: 'wazzima-word-v1' | 'firestore-wrapper' | 'plain-json';
    }
  | { ok: false; error: string } {
  let parsed: unknown = rawTextOrObj;
  if (typeof rawTextOrObj === 'string') {
    const trimmed = rawTextOrObj.trim();
    if (!trimmed) {
      return { ok: false, error: 'O arquivo JSON selecionado está vazio.' };
    }
    if (new TextEncoder().encode(trimmed).length > BLUEPRINT_LIMITS.JSON_MAX_BYTES * 2) {
      return {
        ok: false,
        error: 'O arquivo JSON excede o tamanho máximo suportado pelo editor.',
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        ok: false,
        error: 'Sintaxe JSON inválida. Selecione um arquivo .json válido exportado pelo Editor Word.',
      };
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'O arquivo JSON deve conter um objeto estruturado do documento.',
    };
  }

  const root = parsed as Record<string, unknown>;

  if (root.schema === WAZZIMA_WORD_JSON_SCHEMA && Array.isArray(root.blocks)) {
    return {
      ok: true,
      doc: sanitizeParsedWordV1(root),
      sourceKind: 'wazzima-word-v1',
    };
  }

  if (root.payload && typeof root.payload === 'object') {
    const inner = root.payload as Record<string, unknown>;
    if (inner.schema === WAZZIMA_WORD_JSON_SCHEMA && Array.isArray(inner.blocks)) {
      return {
        ok: true,
        doc: sanitizeParsedWordV1(inner),
        sourceKind: 'firestore-wrapper',
      };
    }
  }

  if (Array.isArray(root.blocks)) {
    return {
      ok: true,
      doc: sanitizeParsedWordV1(root),
      sourceKind: 'plain-json',
    };
  }

  // Fallback for generic JSON files ({ title, content / text / body / paragraphs })
  const now = new Date().toISOString();
  const inferredTitle =
    typeof root.title === 'string' && root.title.trim()
      ? root.title.trim().slice(0, 120)
      : typeof root.fileName === 'string' && root.fileName.trim()
      ? root.fileName.replace(/\.json$/i, '').slice(0, 120)
      : fallbackTitle;

  const textCandidate =
    typeof root.content === 'string'
      ? root.content
      : typeof root.text === 'string'
      ? root.text
      : typeof root.body === 'string'
      ? root.body
      : typeof root.description === 'string'
      ? root.description
      : Array.isArray(root.paragraphs)
      ? root.paragraphs.map((p) => String(p ?? '')).join('\n')
      : JSON.stringify(root, null, 2);

  const lines = textCandidate.split(/\r?\n/);
  const blocks: WordBlock[] = lines.slice(0, 1000).map((line) => ({
    id: makeBlockId(),
    type: 'paragraph',
    align: 'left',
    runs: [{ text: line }],
  }));

  return {
    ok: true,
    doc: {
      schema: WAZZIMA_WORD_JSON_SCHEMA,
      id: `word_${Date.now().toString(36)}`,
      title: inferredTitle,
      author: typeof root.author === 'string' ? root.author.slice(0, 120) : 'Importado via JSON',
      pageOrientation: 'portrait',
      fontFamily: 'Calibri',
      fontSizePt: 12,
      createdAtIso: now,
      updatedAtIso: now,
      blocks: blocks.length > 0 ? blocks : [{ id: makeBlockId(), type: 'paragraph', runs: [{ text: '' }] }],
    },
    sourceKind: 'plain-json',
  };
}

function estimatePortugueseSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-záàâãéêíóôõúüç]/g, '');
  if (!clean) return 0;
  const groups = clean.match(/[aeiouáàâãéêíóôõúü]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function computeWordStats(doc: WazzimaWordDocumentV1): WordDocumentStats {
  let fullText = '';
  let paragraphs = 0;
  let pageBreaks = 0;

  for (const blk of doc.blocks) {
    if (blk.type === 'divider') continue;
    if (blk.type === 'page-break') {
      pageBreaks += 1;
      continue;
    }
    if (blk.type === 'table') {
      for (const row of blk.rows || []) {
        for (const cell of row) {
          const line = cell.map((r) => r.text).join('');
          if (line.trim()) fullText += `${line} `;
        }
        fullText += '\n';
      }
      paragraphs += (blk.rows || []).length;
      continue;
    }
    if (blk.type === 'bullet-list' || blk.type === 'numbered-list') {
      const items = blk.items || [];
      paragraphs += items.length;
      for (const itemRuns of items) {
        const line = itemRuns.map((r) => r.text).join('');
        if (line.trim()) fullText += `${line}\n`;
      }
      continue;
    }
    paragraphs += 1;
    const line = (blk.runs || []).map((r) => r.text).join('');
    if (line.trim()) fullText += `${line}\n`;
  }

  const trimmed = fullText.trim();
  const wordList = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const words = wordList.length;
  const plain = fullText.replace(/\n/g, '');
  const chars = plain.length;
  const charsNoSpaces = plain.replace(/\s/g, '').length;
  const sentenceMatches = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0) : [];
  const sentences = Math.max(words > 0 ? 1 : 0, sentenceMatches.length);
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
  const estimatedPages = Math.max(1, pageBreaks + Math.ceil(Math.max(1, words) / 420));

  let readabilityScore = 0;
  if (words > 0 && sentences > 0) {
    const syllables = wordList.reduce((acc, w) => acc + estimatePortugueseSyllables(w), 0);
    // Flesch reading ease adapted for Portuguese (Martins et al.)
    const raw = 248.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    readabilityScore = Math.round(Math.min(100, Math.max(0, raw)));
  }

  return {
    words,
    chars,
    charsNoSpaces,
    paragraphs,
    sentences,
    readingMinutes,
    estimatedPages,
    readabilityScore,
  };
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function runsToMarkdown(runs: WordTextRun[] | undefined): string {
  if (!runs) return '';
  return runs
    .map((r) => {
      let t = r.text;
      if (!t) return '';
      if (r.bold) t = `**${t}**`;
      if (r.italic) t = `*${t}*`;
      if (r.strike) t = `~~${t}~~`;
      if (r.href) {
        const safe = sanitizeSafeHref(r.href);
        if (safe) t = `[${t}](${safe})`;
      }
      return t;
    })
    .join('');
}

export function exportWordDocumentAsMarkdown(doc: WazzimaWordDocumentV1): string {
  const lines: string[] = [];
  for (const blk of doc.blocks) {
    switch (blk.type) {
      case 'heading1':
        lines.push(`# ${runsToMarkdown(blk.runs)}\n`);
        break;
      case 'heading2':
        lines.push(`## ${runsToMarkdown(blk.runs)}\n`);
        break;
      case 'heading3':
        lines.push(`### ${runsToMarkdown(blk.runs)}\n`);
        break;
      case 'quote':
        lines.push(`> ${runsToMarkdown(blk.runs)}\n`);
        break;
      case 'code':
        lines.push('```\n' + (blk.runs || []).map((r) => r.text).join('') + '\n```\n');
        break;
      case 'divider':
      case 'page-break':
        lines.push('---\n');
        break;
      case 'bullet-list':
        (blk.items || []).forEach((it) => lines.push(`- ${runsToMarkdown(it)}`));
        lines.push('');
        break;
      case 'numbered-list':
        (blk.items || []).forEach((it, idx) => lines.push(`${idx + 1}. ${runsToMarkdown(it)}`));
        lines.push('');
        break;
      case 'table':
        (blk.rows || []).forEach((row, rIdx) => {
          lines.push(`| ${row.map((c) => runsToMarkdown(c).replace(/\|/g, '\\|')).join(' | ')} |`);
          if (rIdx === 0) {
            lines.push(`| ${row.map(() => '---').join(' | ')} |`);
          }
        });
        lines.push('');
        break;
      default:
        lines.push(`${runsToMarkdown(blk.runs)}\n`);
    }
  }
  return lines.join('\n').trim() + '\n';
}

export function exportWordDocumentAsPlainText(doc: WazzimaWordDocumentV1): string {
  const lines: string[] = [];
  for (const blk of doc.blocks) {
    if (blk.type === 'divider' || blk.type === 'page-break') {
      lines.push('----------------------------------------');
      continue;
    }
    if (blk.type === 'bullet-list') {
      (blk.items || []).forEach((it) => lines.push(`• ${it.map((r) => r.text).join('')}`));
      continue;
    }
    if (blk.type === 'numbered-list') {
      (blk.items || []).forEach((it, i) => lines.push(`${i + 1}. ${it.map((r) => r.text).join('')}`));
      continue;
    }
    if (blk.type === 'table') {
      (blk.rows || []).forEach((row) =>
        lines.push(row.map((c) => c.map((r) => r.text).join('')).join('\t'))
      );
      continue;
    }
    lines.push((blk.runs || []).map((r) => r.text).join(''));
  }
  return lines.join('\n\n').trim() + '\n';
}

function runsToSafeHtml(runs: WordTextRun[] | undefined): string {
  if (!runs) return '';
  return runs
    .map((r) => {
      let out = escapeHtmlText(r.text).replace(/\n/g, '<br/>');
      if (r.bold) out = `<strong>${out}</strong>`;
      if (r.italic) out = `<em>${out}</em>`;
      if (r.underline) out = `<u>${out}</u>`;
      if (r.strike) out = `<s>${out}</s>`;
      if (r.sup) out = `<sup>${out}</sup>`;
      if (r.sub) out = `<sub>${out}</sub>`;
      const styles: string[] = [];
      const col = sanitizeWordColor(r.color);
      if (col) styles.push(`color:${col}`);
      const hi = sanitizeWordColor(r.highlight);
      if (hi) styles.push(`background-color:${hi}`);
      if (r.fontFamily) styles.push(`font-family:${getWordFontCssStack(r.fontFamily)}`);
      if (r.fontSizePt) styles.push(`font-size:${sanitizeWordFontSizePt(r.fontSizePt)}pt`);
      if (styles.length > 0) out = `<span style="${styles.join(';')}">${out}</span>`;
      if (r.href) {
        const safe = sanitizeSafeHref(r.href);
        if (safe) {
          out = `<a href="${escapeHtmlText(safe)}" target="_blank" rel="noopener noreferrer">${out}</a>`;
        }
      }
      return out;
    })
    .join('');
}

export function exportWordDocumentAsSafeHtml(doc: WazzimaWordDocumentV1): string {
  const marginMm = doc.pageMarginMm ?? 18;
  const lineHeight = doc.lineSpacing ?? 1.5;
  const bodyParts: string[] = [];

  for (const blk of doc.blocks) {
    const alignStyle = blk.align && blk.align !== 'left' ? `text-align:${blk.align};` : '';
    const indentStyle =
      blk.indentLevel && blk.indentLevel > 0 ? `margin-left:${blk.indentLevel * 24}px;` : '';
    const styleAttr = alignStyle || indentStyle ? ` style="${alignStyle}${indentStyle}"` : '';

    switch (blk.type) {
      case 'heading1':
        bodyParts.push(`<h1${styleAttr}>${runsToSafeHtml(blk.runs)}</h1>`);
        break;
      case 'heading2':
        bodyParts.push(`<h2${styleAttr}>${runsToSafeHtml(blk.runs)}</h2>`);
        break;
      case 'heading3':
        bodyParts.push(`<h3${styleAttr}>${runsToSafeHtml(blk.runs)}</h3>`);
        break;
      case 'quote':
        bodyParts.push(
          `<blockquote${styleAttr}>${runsToSafeHtml(blk.runs)}</blockquote>`
        );
        break;
      case 'code':
        bodyParts.push(`<pre>${escapeHtmlText((blk.runs || []).map((r) => r.text).join(''))}</pre>`);
        break;
      case 'divider':
        bodyParts.push('<hr/>');
        break;
      case 'page-break':
        bodyParts.push('<div style="page-break-after:always;"></div>');
        break;
      case 'bullet-list':
        bodyParts.push(
          `<ul${styleAttr}>${(blk.items || []).map((it) => `<li>${runsToSafeHtml(it)}</li>`).join('')}</ul>`
        );
        break;
      case 'numbered-list':
        bodyParts.push(
          `<ol${styleAttr}>${(blk.items || []).map((it) => `<li>${runsToSafeHtml(it)}</li>`).join('')}</ol>`
        );
        break;
      case 'table':
        bodyParts.push(
          `<table><tbody>${(blk.rows || [])
            .map(
              (row, ri) =>
                `<tr>${row
                  .map((c) => {
                    const t = ri === 0 ? 'th' : 'td';
                    return `<${t}>${runsToSafeHtml(c)}</${t}>`;
                  })
                  .join('')}</tr>`
            )
            .join('')}</tbody></table>`
        );
        break;
      default:
        bodyParts.push(`<p${styleAttr}>${runsToSafeHtml(blk.runs)}</p>`);
    }
  }

  const headerHtml =
    doc.showHeader && doc.headerText
      ? `<header class="doc-header">${escapeHtmlText(doc.headerText)}</header>`
      : '';
  const footerHtml =
    doc.showFooter && doc.footerText
      ? `<footer class="doc-footer">${escapeHtmlText(doc.footerText)}</footer>`
      : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<title>${escapeHtmlText(doc.title)}</title>
<meta name="author" content="${escapeHtmlText(doc.author)}"/>
<style>
  body { font-family: ${getWordFontCssStack(doc.fontFamily)}; font-size: ${doc.fontSizePt}pt; line-height: ${lineHeight}; color: #1e293b; background: #e2e8f0; margin: 0; padding: 24px; }
  .sheet { background: #fff; max-width: ${doc.pageOrientation === 'landscape' ? '297mm' : '210mm'}; margin: 0 auto; padding: ${marginMm}mm; box-shadow: 0 2px 12px rgba(0,0,0,.08); }
  .doc-header { border-bottom: 1px solid #cbd5e1; padding-bottom: 8px; margin-bottom: 16px; font-size: 9pt; color: #64748b; }
  .doc-footer { border-top: 1px solid #cbd5e1; padding-top: 8px; margin-top: 24px; font-size: 9pt; color: #64748b; text-align: center; }
  blockquote { border: 1px solid #cbd5e1; background: #f8fafc; padding: 10px 14px; font-style: italic; margin: 12px 0; }
  pre { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 10px; font-family: "Liberation Mono", monospace; white-space: pre-wrap; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th, td { border: 1px solid #94a3b8; padding: 6px 10px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; }
  @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; max-width: none; } }
</style>
</head>
<body>
  <article class="sheet">
    ${headerHtml}
    ${bodyParts.join('\n    ')}
    ${footerHtml}
  </article>
</body>
</html>`;
}

export function normalizeWordFileName(title: string, ext: 'json' | 'html' | 'md' | 'txt' | 'doc'): string {
  const base = (title || 'documento_writer')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.(json|html|md|txt|doc)$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 95);
  return `${base || 'documento_writer'}.${ext}`;
}

export function normalizeWordJsonFileName(title: string): string {
  return normalizeWordFileName(title, 'json');
}

import { BLUEPRINT_LIMITS } from '../types';

export const WAZZIMA_WORD_JSON_SCHEMA = 'wazzima-word-json/v1' as const;

export type WordBlockType =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'quote'
  | 'bullet-list'
  | 'numbered-list'
  | 'divider';

export type WordTextAlign = 'left' | 'center' | 'right' | 'justify';

export interface WordTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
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
}

export interface WordDocumentStats {
  words: number;
  chars: number;
  charsNoSpaces: number;
  paragraphs: number;
}

export const WORD_FONT_OPTIONS: Array<{ label: string; value: string; cssStack: string }> = [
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
    Boolean(run.color) ||
    Boolean(run.highlight) ||
    Boolean(run.fontFamily) ||
    Boolean(run.fontSizePt);

  if (!hasStyle) {
    return document.createTextNode(run.text);
  }

  const span = document.createElement('span');
  if (run.bold) span.style.fontWeight = 'bold';
  if (run.italic) span.style.fontStyle = 'italic';
  if (run.underline && run.strike) {
    span.style.textDecoration = 'underline line-through';
  } else if (run.underline) {
    span.style.textDecoration = 'underline';
  } else if (run.strike) {
    span.style.textDecoration = 'line-through';
  }
  if (run.color) span.style.color = run.color;
  if (run.highlight) span.style.backgroundColor = run.highlight;
  if (run.fontFamily) span.style.fontFamily = getWordFontCssStack(run.fontFamily);
  if (run.fontSizePt) span.style.fontSize = `${run.fontSizePt}pt`;

  span.appendChild(document.createTextNode(run.text));
  return span;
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

    let tag: 'p' | 'h1' | 'h2' | 'h3' | 'blockquote' = 'p';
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
        'my-2.5 pl-3.5 py-1 border-l-2 border-sky-700 text-slate-700 italic bg-slate-50/70';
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

    if (tag === 'hr') {
      blocks.push({ id: makeBlockId(), type: 'divider' });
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
  return {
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
      rawType === 'bullet-list' ||
      rawType === 'numbered-list' ||
      rawType === 'divider'
        ? rawType
        : 'paragraph';

    if (validType === 'divider') {
      blocks.push({
        id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : makeBlockId(),
        type: 'divider',
      });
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

  return {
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

export function computeWordStats(doc: WazzimaWordDocumentV1): WordDocumentStats {
  let fullText = '';
  let paragraphs = 0;

  for (const blk of doc.blocks) {
    if (blk.type === 'divider') continue;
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
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const plain = fullText.replace(/\n/g, '');
  const chars = plain.length;
  const charsNoSpaces = plain.replace(/\s/g, '').length;

  return {
    words,
    chars,
    charsNoSpaces,
    paragraphs,
  };
}

export function normalizeWordJsonFileName(title: string): string {
  const base = (title || 'documento_word')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.json$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 95);
  return `${base || 'documento_word'}.json`;
}

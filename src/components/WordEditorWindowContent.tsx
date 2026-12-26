import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  BarChart3,
  Bold,
  Braces,
  Calendar,
  Check,
  ChevronRight,
  CloudUpload,
  Code2,
  Compass,
  Download,
  Eraser,
  FileCode2,
  FilePlus2,
  FileText,
  FolderOpen,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Omega,
  Palette,
  PanelRight,
  Pilcrow,
  Plus,
  Printer,
  Quote,
  Redo2,
  Replace,
  Ruler,
  Search,
  SlidersHorizontal,
  Sparkles,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Trash2,
  Underline,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, JsonFileRecord } from '../types';
import { computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';
import { exportBlobWithSaveDialog } from '../utils/fileDownload';
import {
  computeWordStats,
  createEmptyWordDocument,
  createTemplateWordDocument,
  exportWordDocumentAsMarkdown,
  exportWordDocumentAsPlainText,
  exportWordDocumentAsSafeHtml,
  extractDocumentFromEditorElement,
  getWordFontCssStack,
  isWazzimaWordPayload,
  normalizeWordFileName,
  normalizeWordJsonFileName,
  parseImportedWordJson,
  populateEditorElementSafely,
  sanitizeSafeHref,
  WAZZIMA_WORD_JSON_SCHEMA,
  WazzimaWordDocumentV1,
  WORD_FONT_OPTIONS,
  WORD_FONT_SIZE_PT_OPTIONS,
  WORD_HIGHLIGHT_COLORS,
  WORD_TEXT_COLORS,
  WordBlockType,
  WordTextAlign,
  WRITER_LINE_SPACING_OPTIONS,
  WRITER_SPECIAL_CHAR_GROUPS,
} from '../utils/wordDocument';

interface WordEditorWindowContentProps {
  isAdmin: boolean;
  authorName: string;
  jsonFiles: JsonFileRecord[];
  incomingDocumentSignal?: { doc: WazzimaWordDocumentV1; seq: number } | null;
  onSaveJsonFile?: (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => Promise<void>;
}

type WriterMenuId =
  | 'file'
  | 'edit'
  | 'view'
  | 'insert'
  | 'format'
  | 'styles'
  | 'table'
  | 'tools'
  | 'help';

type SidebarDeckTab = 'properties' | 'styles' | 'navigator' | 'stats' | 'json';

const BLOCK_STYLE_OPTIONS: Array<{
  value: WordBlockType;
  label: string;
  sample: string;
  tag: 'P' | 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE' | 'PRE';
}> = [
  { value: 'paragraph', label: 'Corpo de Texto', sample: 'Texto padrão de parágrafo', tag: 'P' },
  { value: 'heading1', label: 'Título 1', sample: 'Seção principal', tag: 'H1' },
  { value: 'heading2', label: 'Título 2', sample: 'Subseção', tag: 'H2' },
  { value: 'heading3', label: 'Título 3', sample: 'Tópico', tag: 'H3' },
  { value: 'quote', label: 'Citação', sample: '«Trecho destacado»', tag: 'BLOCKQUOTE' },
  { value: 'code', label: 'Pré-formatado', sample: 'monoespaçado()', tag: 'PRE' },
];

interface OutlineItem {
  index: number;
  kind: 'heading1' | 'heading2' | 'heading3' | 'table' | 'quote';
  text: string;
}

export const WordEditorWindowContent: React.FC<WordEditorWindowContentProps> = ({
  isAdmin,
  authorName,
  jsonFiles,
  incomingDocumentSignal,
  onSaveJsonFile,
}) => {
  const initialDoc = useMemo(() => createEmptyWordDocument(authorName), [authorName]);
  const [docMeta, setDocMeta] = useState<{
    id: string;
    title: string;
    author: string;
    pageOrientation: 'portrait' | 'landscape';
    fontFamily: string;
    fontSizePt: number;
    createdAtIso: string;
    subject: string;
    keywords: string;
    comments: string;
    lineSpacing: number;
    pageMarginMm: number;
    showHeader: boolean;
    headerText: string;
    showFooter: boolean;
    footerText: string;
    showPageNumbers: boolean;
  }>({
    id: initialDoc.id,
    title: initialDoc.title,
    author: initialDoc.author,
    pageOrientation: initialDoc.pageOrientation,
    fontFamily: initialDoc.fontFamily,
    fontSizePt: initialDoc.fontSizePt,
    createdAtIso: initialDoc.createdAtIso,
    subject: '',
    keywords: '',
    comments: '',
    lineSpacing: 1.5,
    pageMarginMm: 20,
    showHeader: false,
    headerText: '',
    showFooter: false,
    footerText: '',
    showPageNumbers: true,
  });

  const [snapshotDoc, setSnapshotDoc] = useState<WazzimaWordDocumentV1>(initialDoc);
  const [openMenu, setOpenMenu] = useState<WriterMenuId | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [viewMode, setViewMode] = useState<'page' | 'web'>('page');
  const [showRuler, setShowRuler] = useState<boolean>(true);
  const [showFormattingMarks, setShowFormattingMarks] = useState<boolean>(false);
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarDeckTab>('properties');
  const [activePopover, setActivePopover] = useState<'textColor' | 'highlight' | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  // Dialogs & bars
  const [findBarOpen, setFindBarOpen] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const [findMatchCase, setFindMatchCase] = useState<boolean>(false);
  const [findCount, setFindCount] = useState<number>(0);

  const [tableModalOpen, setTableModalOpen] = useState<boolean>(false);
  const [tableRowsInput, setTableRowsInput] = useState<number>(3);
  const [tableColsInput, setTableColsInput] = useState<number>(3);
  const [tableHasHeader, setTableHasHeader] = useState<boolean>(true);

  const [linkModalOpen, setLinkModalOpen] = useState<boolean>(false);
  const [linkTextInput, setLinkTextInput] = useState<string>('');
  const [linkUrlInput, setLinkUrlInput] = useState<string>('https://');

  const [charModalOpen, setCharModalOpen] = useState<boolean>(false);
  const [propsModalOpen, setPropsModalOpen] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState<boolean>(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);

  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    tone: 'ok' | 'error' | 'info';
  } | null>(null);
  const [savingToFirestore, setSavingToFirestore] = useState<boolean>(false);
  const [savePublishPublic, setSavePublishPublic] = useState<boolean>(true);
  const [saveFileNameInput, setSaveFileNameInput] = useState<string>('');
  const [saveDescriptionInput, setSaveDescriptionInput] = useState<string>('');
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const [selectionState, setSelectionState] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    sup: boolean;
    sub: boolean;
    align: WordTextAlign;
    blockType: WordBlockType;
    fontFamily: string;
    fontSizePt: number;
    insideTable: boolean;
  }>({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    sup: false,
    sub: false,
    align: 'left',
    blockType: 'paragraph',
    fontFamily: 'Liberation Serif',
    fontSizePt: 12,
    insideTable: false,
  });

  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledIncomingSeqRef = useRef<number>(0);
  const syncTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const docMetaRef = useRef(docMeta);
  docMetaRef.current = docMeta;

  const showNotice = useCallback((text: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    setStatusNotice({ text, tone });
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const cleanupWordPrintPortal = useCallback(() => {
    document.body.removeAttribute('data-printing-word');
    const existing = document.getElementById('wzm-print-portal');
    if (existing) existing.remove();
  }, []);

  const mountWordPrintPortal = useCallback(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    cleanupWordPrintPortal();

    const portal = document.createElement('div');
    portal.id = 'wzm-print-portal';

    const sheet = document.createElement('div');
    sheet.className = 'wzm-print-sheet';
    const meta = docMetaRef.current;
    sheet.setAttribute(
      'data-orientation',
      meta.pageOrientation === 'landscape' ? 'landscape' : 'portrait'
    );
    sheet.style.fontFamily = getWordFontCssStack(meta.fontFamily);
    sheet.style.fontSize = `${meta.fontSizePt}pt`;
    sheet.style.lineHeight = String(meta.lineSpacing || 1.5);

    if (meta.showHeader && meta.headerText.trim()) {
      const hdr = document.createElement('div');
      hdr.style.borderBottom = '1px solid #cbd5e1';
      hdr.style.paddingBottom = '6px';
      hdr.style.marginBottom = '14px';
      hdr.style.fontSize = '9pt';
      hdr.style.color = '#64748b';
      hdr.textContent = meta.headerText;
      sheet.appendChild(hdr);
    }

    const clonedContent = editorEl.cloneNode(true) as HTMLElement;
    clonedContent.removeAttribute('contenteditable');
    clonedContent.removeAttribute('role');
    clonedContent.removeAttribute('aria-multiline');
    clonedContent.removeAttribute('aria-label');
    clonedContent.className = 'break-words';
    clonedContent.style.minHeight = '0';
    clonedContent.querySelectorAll('[data-page-break="true"]').forEach((pb) => {
      const brk = document.createElement('div');
      brk.style.pageBreakAfter = 'always';
      brk.style.breakAfter = 'page';
      pb.replaceWith(brk);
    });
    sheet.appendChild(clonedContent);

    if (meta.showFooter && (meta.footerText.trim() || meta.showPageNumbers)) {
      const ftr = document.createElement('div');
      ftr.style.borderTop = '1px solid #cbd5e1';
      ftr.style.paddingTop = '6px';
      ftr.style.marginTop = '18px';
      ftr.style.fontSize = '9pt';
      ftr.style.color = '#64748b';
      ftr.style.textAlign = 'center';
      ftr.textContent = meta.footerText.trim() || meta.title;
      sheet.appendChild(ftr);
    }

    portal.appendChild(sheet);
    document.body.appendChild(portal);
    document.body.setAttribute('data-printing-word', 'true');
  }, [cleanupWordPrintPortal]);

  useEffect(() => {
    const onBeforePrint = () => mountWordPrintPortal();
    const onAfterPrint = () => cleanupWordPrintPortal();
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      cleanupWordPrintPortal();
    };
  }, [cleanupWordPrintPortal, mountWordPrintPortal]);

  const handlePrintDocument = useCallback(() => {
    mountWordPrintPortal();
    const prevTitle = document.title;
    const cleanTitle = docMetaRef.current.title.trim();
    if (cleanTitle) document.title = cleanTitle;
    try {
      window.print();
    } finally {
      document.title = prevTitle;
    }
  }, [mountWordPrintPortal]);

  const rebuildSnapshotFromDom = useCallback(() => {
    const el = editorRef.current;
    if (!el) return initialDoc;
    const nextDoc = extractDocumentFromEditorElement(el, docMetaRef.current);
    setSnapshotDoc(nextDoc);
    return nextDoc;
  }, [initialDoc]);

  const scheduleDomSync = useCallback(() => {
    setIsDirty(true);
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      rebuildSnapshotFromDom();
    }, 120);
  }, [rebuildSnapshotFromDom]);

  const loadDocumentIntoEditor = useCallback(
    (doc: WazzimaWordDocumentV1, noticeText?: string) => {
      const nextMeta = {
        id: doc.id,
        title: doc.title,
        author: doc.author || authorName,
        pageOrientation: doc.pageOrientation,
        fontFamily: doc.fontFamily,
        fontSizePt: doc.fontSizePt,
        createdAtIso: doc.createdAtIso,
        subject: doc.subject || '',
        keywords: doc.keywords || '',
        comments: doc.comments || '',
        lineSpacing: doc.lineSpacing ?? 1.5,
        pageMarginMm: doc.pageMarginMm ?? 20,
        showHeader: Boolean(doc.showHeader),
        headerText: doc.headerText || '',
        showFooter: Boolean(doc.showFooter),
        footerText: doc.footerText || '',
        showPageNumbers: doc.showPageNumbers ?? true,
      };
      docMetaRef.current = nextMeta;
      setDocMeta(nextMeta);
      setSnapshotDoc(doc);
      setIsDirty(false);

      if (editorRef.current) {
        populateEditorElementSafely(editorRef.current, doc);
      }
      if (noticeText) showNotice(noticeText, 'ok');
    },
    [authorName, showNotice]
  );

  useEffect(() => {
    if (editorRef.current) {
      populateEditorElementSafely(editorRef.current, initialDoc);
    }
  }, [initialDoc]);

  useEffect(() => {
    if (
      !incomingDocumentSignal ||
      incomingDocumentSignal.seq === lastHandledIncomingSeqRef.current
    ) {
      return;
    }
    lastHandledIncomingSeqRef.current = incomingDocumentSignal.seq;
    loadDocumentIntoEditor(
      incomingDocumentSignal.doc,
      `Documento "${incomingDocumentSignal.doc.title}" carregado no LibreOffice Writer.`
    );
  }, [incomingDocumentSignal, loadDocumentIntoEditor]);

  const refreshSelectionIndicators = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    if (!el.contains(sel.anchorNode)) return;

    let align: WordTextAlign = 'left';
    let blockType: WordBlockType = 'paragraph';
    let insideTable = false;

    let cursor: Node | null = sel.anchorNode;
    while (cursor && cursor !== el) {
      if (cursor.nodeType === Node.ELEMENT_NODE) {
        const nodeEl = cursor as HTMLElement;
        const tag = nodeEl.tagName.toLowerCase();
        if (tag === 'h1') blockType = 'heading1';
        else if (tag === 'h2') blockType = 'heading2';
        else if (tag === 'h3') blockType = 'heading3';
        else if (tag === 'blockquote') blockType = 'quote';
        else if (tag === 'pre') blockType = 'code';
        else if (tag === 'ul') blockType = 'bullet-list';
        else if (tag === 'ol') blockType = 'numbered-list';
        else if (tag === 'table') insideTable = true;

        const ta = nodeEl.style.textAlign || nodeEl.getAttribute('align');
        if (ta === 'center' || ta === 'right' || ta === 'justify' || ta === 'left') {
          align = ta;
        }
      }
      cursor = cursor.parentNode;
    }

    setSelectionState((prev) => ({
      ...prev,
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      sup: document.queryCommandState('superscript'),
      sub: document.queryCommandState('subscript'),
      align,
      blockType,
      insideTable,
    }));
  }, []);

  useEffect(() => {
    const onSelectionChange = () => refreshSelectionIndicators();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [refreshSelectionIndicators]);

  const applyEditorCommand = (command: string, value?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    scheduleDomSync();
    refreshSelectionIndicators();
  };

  const handleApplyFontFamily = (fontValue: string) => {
    const stack = getWordFontCssStack(fontValue);
    setDocMeta((prev) => ({ ...prev, fontFamily: fontValue }));
    setSelectionState((prev) => ({ ...prev, fontFamily: fontValue }));
    applyEditorCommand('fontName', stack);
  };

  const handleApplyFontSizePt = (pt: number) => {
    const el = editorRef.current;
    if (!el) return;
    setDocMeta((prev) => ({ ...prev, fontSizePt: pt }));
    setSelectionState((prev) => ({ ...prev, fontSizePt: pt }));
    el.focus();
    document.execCommand('fontSize', false, '7');
    el.querySelectorAll('font[size="7"]').forEach((fontNode) => {
      const span = document.createElement('span');
      span.style.fontSize = `${pt}pt`;
      while (fontNode.firstChild) span.appendChild(fontNode.firstChild);
      fontNode.parentNode?.replaceChild(span, fontNode);
    });
    scheduleDomSync();
    refreshSelectionIndicators();
  };

  const handleApplyBlockStyle = (styleType: WordBlockType) => {
    const option = BLOCK_STYLE_OPTIONS.find((o) => o.value === styleType);
    if (!option) return;
    applyEditorCommand('formatBlock', `<${option.tag}>`);
  };

  const handleApplyAlign = (align: WordTextAlign) => {
    const cmdMap: Record<WordTextAlign, string> = {
      left: 'justifyLeft',
      center: 'justifyCenter',
      right: 'justifyRight',
      justify: 'justifyFull',
    };
    applyEditorCommand(cmdMap[align]);
  };

  const insertDomNodeAtCaret = (node: Node) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      el.appendChild(node);
    }
    scheduleDomSync();
  };

  const handleInsertText = (text: string) => {
    insertDomNodeAtCaret(document.createTextNode(text));
  };

  const handleInsertDateTime = () => {
    const formatted = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    handleInsertText(formatted);
  };

  const handleInsertPageBreak = () => {
    const el = editorRef.current;
    if (!el) return;
    const pb = document.createElement('div');
    pb.setAttribute('data-page-break', 'true');
    pb.setAttribute('contenteditable', 'false');
    pb.className =
      'my-6 border-t border-dashed border-sky-500 text-center text-[10px] font-mono text-sky-700 select-none lo-page-break';
    const label = document.createElement('span');
    label.className = 'px-2 bg-white relative -top-2';
    label.textContent = 'Quebra de página';
    pb.appendChild(label);

    const nextP = document.createElement('p');
    nextP.className = 'my-1.5 leading-relaxed min-h-[1.4em]';
    nextP.appendChild(document.createElement('br'));

    el.appendChild(pb);
    el.appendChild(nextP);
    scheduleDomSync();
    showNotice('Quebra de página inserida.', 'info');
  };

  const handleInsertTable = (e: React.FormEvent) => {
    e.preventDefault();
    const rows = Math.max(1, Math.min(25, Math.round(tableRowsInput)));
    const cols = Math.max(1, Math.min(12, Math.round(tableColsInput)));

    const table = document.createElement('table');
    table.className = 'w-full border-collapse my-3 text-[0.95em] lo-writer-table';
    const tbody = document.createElement('tbody');
    for (let r = 0; r < rows; r += 1) {
      const tr = document.createElement('tr');
      for (let c = 0; c < cols; c += 1) {
        const isHeader = tableHasHeader && r === 0;
        const cell = document.createElement(isHeader ? 'th' : 'td');
        cell.className = isHeader
          ? 'border border-slate-400 bg-slate-100 px-2.5 py-1.5 text-left font-semibold align-top'
          : 'border border-slate-300 px-2.5 py-1.5 align-top';
        cell.textContent = isHeader ? `Coluna ${c + 1}` : '';
        if (!isHeader) cell.appendChild(document.createElement('br'));
        tr.appendChild(cell);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    const el = editorRef.current;
    if (el) {
      const spacer = document.createElement('p');
      spacer.className = 'my-1.5 leading-relaxed min-h-[1.4em]';
      spacer.appendChild(document.createElement('br'));
      el.appendChild(table);
      el.appendChild(spacer);
      scheduleDomSync();
    }
    setTableModalOpen(false);
    showNotice(`Tabela ${rows}×${cols} inserida.`, 'ok');
  };

  const getActiveTableCell = (): { table: HTMLTableElement; tr: HTMLTableRowElement; cellIndex: number } | null => {
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode || !editorRef.current) return null;
    let node: Node | null = sel.anchorNode;
    let cell: HTMLTableCellElement | null = null;
    while (node && node !== editorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as HTMLElement).tagName.toLowerCase();
        if (tag === 'td' || tag === 'th') cell = node as HTMLTableCellElement;
        if (tag === 'table' && cell) {
          const tr = cell.parentElement as HTMLTableRowElement;
          return { table: node as HTMLTableElement, tr, cellIndex: cell.cellIndex };
        }
      }
      node = node.parentNode;
    }
    return null;
  };

  const handleTableAction = (action: 'add-row' | 'add-col' | 'del-row' | 'del-col' | 'del-table') => {
    const info = getActiveTableCell();
    if (!info) {
      showNotice('Posicione o cursor dentro de uma tabela para editá-la.', 'info');
      return;
    }
    const { table, tr, cellIndex } = info;
    if (action === 'del-table') {
      table.remove();
      scheduleDomSync();
      return;
    }
    if (action === 'add-row') {
      const newRow = table.insertRow(tr.rowIndex + 1);
      for (let i = 0; i < tr.cells.length; i += 1) {
        const td = newRow.insertCell(i);
        td.className = 'border border-slate-300 px-2.5 py-1.5 align-top';
        td.appendChild(document.createElement('br'));
      }
    } else if (action === 'del-row') {
      if (table.rows.length <= 1) table.remove();
      else table.deleteRow(tr.rowIndex);
    } else if (action === 'add-col') {
      Array.from(table.rows).forEach((row, rIdx) => {
        const cell = document.createElement(rIdx === 0 && row.cells[0]?.tagName === 'TH' ? 'th' : 'td');
        cell.className =
          cell.tagName === 'TH'
            ? 'border border-slate-400 bg-slate-100 px-2.5 py-1.5 text-left font-semibold align-top'
            : 'border border-slate-300 px-2.5 py-1.5 align-top';
        cell.appendChild(document.createElement('br'));
        const refCell = row.cells[cellIndex + 1];
        row.insertBefore(cell, refCell || null);
      });
    } else if (action === 'del-col') {
      if (tr.cells.length <= 1) table.remove();
      else Array.from(table.rows).forEach((row) => row.deleteCell(cellIndex));
    }
    scheduleDomSync();
  };

  const handleInsertHyperlink = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeSafeHref(linkUrlInput);
    if (!safeUrl) {
      showNotice('Informe uma URL válida iniciando com https://, http:// ou mailto:.', 'error');
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.color = '#185abd';
    anchor.style.textDecoration = 'underline';
    anchor.textContent = linkTextInput.trim() || safeUrl;
    insertDomNodeAtCaret(anchor);
    setLinkModalOpen(false);
    setLinkTextInput('');
    setLinkUrlInput('https://');
    showNotice('Hiperlink inserido.', 'ok');
  };

  // Find & Replace inside contentEditable
  const countMatchesInEditor = useCallback((query: string, matchCase: boolean): number => {
    const el = editorRef.current;
    if (!el || !query) return 0;
    const text = el.textContent || '';
    const hay = matchCase ? text : text.toLowerCase();
    const needle = matchCase ? query : query.toLowerCase();
    let count = 0;
    let idx = 0;
    while ((idx = hay.indexOf(needle, idx)) !== -1) {
      count += 1;
      idx += needle.length;
    }
    return count;
  }, []);

  useEffect(() => {
    if (!findBarOpen) return;
    setFindCount(countMatchesInEditor(findQuery, findMatchCase));
  }, [countMatchesInEditor, findBarOpen, findMatchCase, findQuery, snapshotDoc]);

  const handleFindNext = () => {
    const el = editorRef.current;
    if (!el || !findQuery) return;
    // Use standard window.find if available
    const win = window as Window & {
      find?: (
        str: string,
        caseSensitive?: boolean,
        backwards?: boolean,
        wrapAround?: boolean
      ) => boolean;
    };
    el.focus();
    const found = win.find?.(findQuery, findMatchCase, false, true);
    if (!found) {
      showNotice(`"${findQuery}" não encontrado no documento.`, 'info');
    }
  };

  const handleReplaceAll = () => {
    const el = editorRef.current;
    if (!el || !findQuery) return;
    const flags = findMatchCase ? 'g' : 'gi';
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, flags);

    let replacements = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      textNodes.push(current as Text);
      current = walker.nextNode();
    }
    textNodes.forEach((tn) => {
      const val = tn.nodeValue || '';
      const matches = val.match(regex);
      if (matches && matches.length > 0) {
        replacements += matches.length;
        tn.nodeValue = val.replace(regex, replaceQuery);
      }
    });
    if (replacements > 0) {
      scheduleDomSync();
      showNotice(`${replacements} ocorrência(s) substituída(s).`, 'ok');
    } else {
      showNotice(`Nenhuma ocorrência de "${findQuery}" encontrada.`, 'info');
    }
  };

  const handleNewDocument = () => {
    const fresh = createEmptyWordDocument(authorName);
    loadDocumentIntoEditor(fresh, 'Novo documento de texto criado.');
  };

  const handleLoadTemplate = () => {
    const tpl = createTemplateWordDocument(authorName);
    loadDocumentIntoEditor(tpl, 'Modelo editorial inserido.');
  };

  const handleExportFormat = useCallback(
    async (format: 'json' | 'html' | 'md' | 'txt' | 'doc') => {
      try {
        const currentDoc = rebuildSnapshotFromDom();
        const fileName = normalizeWordFileName(currentDoc.title, format);
        let content = '';
        let mime = 'application/octet-stream';
        let desc = 'Documento';

        if (format === 'json') {
          content = JSON.stringify(currentDoc, null, 2);
          mime = 'application/json;charset=utf-8';
          desc = 'Documento Writer JSON (.json)';
        } else if (format === 'html') {
          content = exportWordDocumentAsSafeHtml(currentDoc);
          mime = 'text/html;charset=utf-8';
          desc = 'Página Web HTML (.html)';
        } else if (format === 'doc') {
          content = exportWordDocumentAsSafeHtml(currentDoc);
          mime = 'application/msword;charset=utf-8';
          desc = 'Documento compatível com Word/Writer (.doc)';
        } else if (format === 'md') {
          content = exportWordDocumentAsMarkdown(currentDoc);
          mime = 'text/markdown;charset=utf-8';
          desc = 'Markdown (.md)';
        } else {
          content = exportWordDocumentAsPlainText(currentDoc);
          mime = 'text/plain;charset=utf-8';
          desc = 'Texto simples (.txt)';
        }

        const blob = new Blob([content], { type: mime });
        const result = await exportBlobWithSaveDialog(blob, fileName, {
          mimeType: mime.split(';')[0],
          description: desc,
          extensions: [`.${format}`],
        });
        if (result.status === 'cancelled') {
          showNotice('Salvamento cancelado.', 'info');
          return;
        }
        setIsDirty(false);
        showNotice(
          `Arquivo "${result.fileName}" exportado (${formatBytes(result.sizeBytes)}).`,
          'ok'
        );
      } catch {
        showNotice('Não foi possível exportar o documento.', 'error');
      }
    },
    [rebuildSnapshotFromDom, showNotice]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        setFindBarOpen(true);
        window.setTimeout(() => findInputRef.current?.focus(), 20);
      } else if (k === 'h') {
        e.preventDefault();
        setFindBarOpen(true);
        window.setTimeout(() => findInputRef.current?.focus(), 20);
      } else if (k === 's') {
        e.preventDefault();
        void handleExportFormat('json');
      } else if (k === 'p') {
        e.preventDefault();
        handlePrintDocument();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExportFormat, handlePrintDocument]);

  const importJsonFileObject = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.txt') || lower.endsWith('.md')) {
      const text = await file.text();
      const lines = text.split(/\r?\n/);
      const doc = createEmptyWordDocument(authorName);
      doc.title = file.name.replace(/\.(txt|md)$/i, '');
      doc.blocks = lines.slice(0, 1000).map((line, i) => ({
        id: `imp_${i}`,
        type: 'paragraph',
        align: 'left',
        runs: [{ text: line }],
      }));
      loadDocumentIntoEditor(doc, `Texto "${file.name}" importado.`);
      return;
    }
    if (!lower.endsWith('.json') && file.type !== 'application/json') {
      showNotice('Selecione um arquivo .json, .txt ou .md.', 'error');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseImportedWordJson(text, file.name.replace(/\.json$/i, ''));
      if (parsed.ok === false) {
        showNotice(parsed.error, 'error');
        return;
      }
      loadDocumentIntoEditor(parsed.doc, `Importado "${file.name}".`);
    } catch {
      showNotice('Não foi possível ler o arquivo selecionado.', 'error');
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importJsonFileObject(file);
  };

  const handleDropOnWorkspace = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await importJsonFileObject(file);
  };

  const openSaveToLibraryModal = () => {
    const current = rebuildSnapshotFromDom();
    setSaveFileNameInput(normalizeWordJsonFileName(current.title));
    setSaveDescriptionInput(
      `Documento Writer (${computeWordStats(current).words} palavras)`.slice(
        0,
        BLUEPRINT_LIMITS.JSON_DESC_MAX
      )
    );
    setSaveDialogOpen(true);
  };

  const handleSaveToFirestoreLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !onSaveJsonFile) return;

    const current = rebuildSnapshotFromDom();
    const cleanFileName = normalizeWordJsonFileName(saveFileNameInput || current.title);
    const payload = current as unknown as Record<string, unknown>;
    const sizeBytes = computeJsonBytes(payload);
    if (sizeBytes > BLUEPRINT_LIMITS.JSON_MAX_BYTES) {
      showNotice(
        `O documento JSON (${formatBytes(sizeBytes)}) excede o limite de ${formatBytes(
          BLUEPRINT_LIMITS.JSON_MAX_BYTES
        )} do Firestore. Exporte localmente.`,
        'error'
      );
      return;
    }

    setSavingToFirestore(true);
    try {
      await onSaveJsonFile({
        fileName: cleanFileName,
        folder: 'documentos-word',
        description:
          saveDescriptionInput.trim().slice(0, BLUEPRINT_LIMITS.JSON_DESC_MAX) ||
          'Documento formatado Writer JSON',
        payload,
        sizeBytes,
        published: savePublishPublic,
      });
      setSaveDialogOpen(false);
      setIsDirty(false);
      showNotice(`Salvo em /json_files/documentos-word (${cleanFileName}).`, 'ok');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Erro ao gravar documento no Firestore.',
        'error'
      );
    } finally {
      setSavingToFirestore(false);
    }
  };

  const libraryWordFiles = useMemo(
    () =>
      jsonFiles.filter(
        (jf) => isWazzimaWordPayload(jf.payload as unknown) || jf.folder === 'documentos-word'
      ),
    [jsonFiles]
  );

  const stats = useMemo(() => computeWordStats(snapshotDoc), [snapshotDoc]);
  const currentJsonString = useMemo(() => JSON.stringify(snapshotDoc, null, 2), [snapshotDoc]);
  const currentJsonBytes = useMemo(
    () => new TextEncoder().encode(currentJsonString).length,
    [currentJsonString]
  );

  const outlineItems = useMemo<OutlineItem[]>(() => {
    const items: OutlineItem[] = [];
    snapshotDoc.blocks.forEach((b, idx) => {
      if (b.type === 'heading1' || b.type === 'heading2' || b.type === 'heading3' || b.type === 'quote') {
        const text = (b.runs || []).map((r) => r.text).join('').trim();
        if (text) items.push({ index: idx, kind: b.type, text });
      } else if (b.type === 'table') {
        items.push({
          index: idx,
          kind: 'table',
          text: `Tabela (${(b.rows || []).length}×${(b.rows?.[0] || []).length})`,
        });
      }
    });
    return items;
  }, [snapshotDoc.blocks]);

  const jumpToOutlineBlock = (blockIndex: number) => {
    const el = editorRef.current;
    if (!el) return;
    const target = el.children[blockIndex] as HTMLElement | undefined;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(target);
      range.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  };

  const paperWidthPx =
    viewMode === 'web'
      ? undefined
      : Math.round((docMeta.pageOrientation === 'landscape' ? 1056 : 794) * (zoomPercent / 100));
  const paperMinHeightPx = Math.round(
    (docMeta.pageOrientation === 'landscape' ? 700 : 1060) * (zoomPercent / 100)
  );
  const paperPaddingPx = Math.round((docMeta.pageMarginMm * 3.2) * (zoomPercent / 100));
  const rulerTicksCm = docMeta.pageOrientation === 'landscape' ? 28 : 21;

  const menuDefs: Array<{ id: WriterMenuId; label: string }> = [
    { id: 'file', label: 'Arquivo' },
    { id: 'edit', label: 'Editar' },
    { id: 'view', label: 'Exibir' },
    { id: 'insert', label: 'Inserir' },
    { id: 'format', label: 'Formatar' },
    { id: 'styles', label: 'Estilos' },
    { id: 'table', label: 'Tabela' },
    { id: 'tools', label: 'Ferramentas' },
    { id: 'help', label: 'Ajuda' },
  ];

  const menuBtnCls =
    'w-full px-3 py-1.5 text-left text-xs text-slate-800 hover:bg-[#185abd] hover:text-white flex items-center justify-between gap-4 cursor-pointer';

  const closeMenus = () => {
    setOpenMenu(null);
    setActivePopover(null);
  };

  return (
    <div
      onClick={closeMenus}
      className="bg-[#e8edf2] border border-slate-300 rounded-xl flex flex-col min-h-[640px] h-full relative overflow-hidden select-none text-slate-900"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.txt,.md,application/json,text/plain,text/markdown"
        onChange={(e) => void handleFileInputChange(e)}
        className="hidden"
      />

      {/* Title & Quick File Header */}
      <div className="bg-[#f3f5f8] border-b border-slate-300 px-3 py-1.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded bg-[#185abd] text-white flex items-center justify-center shrink-0">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={docMeta.title}
            maxLength={120}
            onChange={(e) => {
              const nextTitle = e.target.value;
              setDocMeta((prev) => ({ ...prev, title: nextTitle }));
              setSnapshotDoc((prev) => ({ ...prev, title: nextTitle || 'Documento sem título' }));
              setIsDirty(true);
            }}
            aria-label="Título do documento"
            className="w-full max-w-sm bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#185abd]"
          />
          <span className="hidden md:inline text-[11px] text-slate-500 whitespace-nowrap">
            Writer{isDirty ? ' · alterado' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleExportFormat('json')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#185abd] text-white rounded hover:bg-[#144ba0] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Salvar JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setLibraryModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#185abd]" />
            <span>Biblioteca ({libraryWordFiles.length})</span>
          </button>
          {isAdmin && onSaveJsonFile && (
            <button
              type="button"
              onClick={openSaveToLibraryModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5 text-emerald-700" />
              <span>Banco</span>
            </button>
          )}
        </div>
      </div>

      {/* LibreOffice Classic Menu Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#f8fafc] border-b border-slate-300 px-2 py-0.5 flex items-center gap-0.5 text-xs shrink-0 relative z-30 flex-wrap"
      >
        {menuDefs.map((m) => (
          <div key={m.id} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === m.id ? null : m.id))}
              onMouseEnter={() => {
                if (openMenu && openMenu !== m.id) setOpenMenu(m.id);
              }}
              className={`px-2 py-1 rounded text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                openMenu === m.id ? 'bg-[#185abd] text-white' : 'text-slate-800 hover:bg-slate-200'
              }`}
            >
              {m.label}
            </button>

            {openMenu === m.id && (
              <div className="absolute left-0 top-full mt-0.5 w-60 bg-white border border-slate-300 rounded shadow-lg py-1 z-50">
                {m.id === 'file' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { handleNewDocument(); setOpenMenu(null); }}>
                      <span>Novo documento</span><span className="opacity-60 font-mono text-[10px]">Ctrl+N</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleLoadTemplate(); setOpenMenu(null); }}>
                      <span>Novo a partir de modelo</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { fileInputRef.current?.click(); setOpenMenu(null); }}>
                      <span>Abrir arquivo (.json/.txt/.md)</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setLibraryModalOpen(true); setOpenMenu(null); }}>
                      <span>Biblioteca do Banco</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { void handleExportFormat('json'); setOpenMenu(null); }}>
                      <span>Salvar como JSON</span><span className="opacity-60 font-mono text-[10px]">Ctrl+S</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { void handleExportFormat('doc'); setOpenMenu(null); }}>
                      <span>Exportar como DOC (Word/Writer)</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { void handleExportFormat('html'); setOpenMenu(null); }}>
                      <span>Exportar como HTML</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { void handleExportFormat('md'); setOpenMenu(null); }}>
                      <span>Exportar como Markdown (.md)</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { void handleExportFormat('txt'); setOpenMenu(null); }}>
                      <span>Exportar como Texto (.txt)</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setPropsModalOpen(true); setOpenMenu(null); }}>
                      <span>Propriedades do documento</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handlePrintDocument(); setOpenMenu(null); }}>
                      <span>Imprimir / Exportar PDF</span><span className="opacity-60 font-mono text-[10px]">Ctrl+P</span>
                    </button>
                  </>
                )}

                {m.id === 'edit' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('undo'); setOpenMenu(null); }}>
                      <span>Desfazer</span><span className="opacity-60 font-mono text-[10px]">Ctrl+Z</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('redo'); setOpenMenu(null); }}>
                      <span>Refazer</span><span className="opacity-60 font-mono text-[10px]">Ctrl+Y</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('cut'); setOpenMenu(null); }}>
                      <span>Recortar</span><span className="opacity-60 font-mono text-[10px]">Ctrl+X</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('copy'); setOpenMenu(null); }}>
                      <span>Copiar</span><span className="opacity-60 font-mono text-[10px]">Ctrl+C</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('selectAll'); setOpenMenu(null); }}>
                      <span>Selecionar tudo</span><span className="opacity-60 font-mono text-[10px]">Ctrl+A</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setFindBarOpen(true); setOpenMenu(null); window.setTimeout(() => findInputRef.current?.focus(), 20); }}>
                      <span>Localizar e substituir</span><span className="opacity-60 font-mono text-[10px]">Ctrl+H</span>
                    </button>
                  </>
                )}

                {m.id === 'view' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { setViewMode('page'); setOpenMenu(null); }}>
                      <span>Visualização normal (página)</span><span>{viewMode === 'page' ? '✓' : ''}</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setViewMode('web'); setOpenMenu(null); }}>
                      <span>Visualização da web</span><span>{viewMode === 'web' ? '✓' : ''}</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setShowRuler((v) => !v); setOpenMenu(null); }}>
                      <span>Régua horizontal</span><span>{showRuler ? '✓' : ''}</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setShowFormattingMarks((v) => !v); setOpenMenu(null); }}>
                      <span>Marcas de formatação (¶)</span><span>{showFormattingMarks ? '✓' : ''}</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setShowSidebar((v) => !v); setOpenMenu(null); }}>
                      <span>Barra lateral</span><span>{showSidebar ? '✓' : ''}</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setZoomPercent(100); setOpenMenu(null); }}>
                      <span>Zoom 100%</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setZoomPercent((z) => Math.min(200, z + 15)); setOpenMenu(null); }}>
                      <span>Ampliar</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setZoomPercent((z) => Math.max(50, z - 15)); setOpenMenu(null); }}>
                      <span>Reduzir</span>
                    </button>
                  </>
                )}

                {m.id === 'insert' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { handleInsertPageBreak(); setOpenMenu(null); }}>
                      <span>Quebra de página</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('insertHorizontalRule'); setOpenMenu(null); }}>
                      <span>Linha horizontal</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setTableModalOpen(true); setOpenMenu(null); }}>
                      <span>Tabela...</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setLinkModalOpen(true); setOpenMenu(null); }}>
                      <span>Hiperlink...</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setCharModalOpen(true); setOpenMenu(null); }}>
                      <span>Caractere especial (Ω)...</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleInsertDateTime(); setOpenMenu(null); }}>
                      <span>Campo de data e hora</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setDocMeta((p) => ({ ...p, showHeader: !p.showHeader })); scheduleDomSync(); setOpenMenu(null); }}>
                      <span>Cabeçalho</span><span>{docMeta.showHeader ? '✓' : ''}</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setDocMeta((p) => ({ ...p, showFooter: !p.showFooter })); scheduleDomSync(); setOpenMenu(null); }}>
                      <span>Rodapé</span><span>{docMeta.showFooter ? '✓' : ''}</span>
                    </button>
                  </>
                )}

                {m.id === 'format' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('bold'); setOpenMenu(null); }}>
                      <span>Negrito</span><span className="opacity-60 font-mono text-[10px]">Ctrl+B</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('italic'); setOpenMenu(null); }}>
                      <span>Itálico</span><span className="opacity-60 font-mono text-[10px]">Ctrl+I</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('underline'); setOpenMenu(null); }}>
                      <span>Sublinhado</span><span className="opacity-60 font-mono text-[10px]">Ctrl+U</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('strikeThrough'); setOpenMenu(null); }}>
                      <span>Tachado</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('superscript'); setOpenMenu(null); }}>
                      <span>Sobrescrito</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('subscript'); setOpenMenu(null); }}>
                      <span>Subscrito</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { applyEditorCommand('removeFormat'); setOpenMenu(null); }}>
                      <span>Limpar formatação direta</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setPropsModalOpen(true); setOpenMenu(null); }}>
                      <span>Estilo de página...</span>
                    </button>
                  </>
                )}

                {m.id === 'styles' && (
                  <>
                    {BLOCK_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={menuBtnCls}
                        onClick={() => {
                          handleApplyBlockStyle(opt.value);
                          setOpenMenu(null);
                        }}
                      >
                        <span>{opt.label}</span>
                        <span>{selectionState.blockType === opt.value ? '✓' : ''}</span>
                      </button>
                    ))}
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { setShowSidebar(true); setSidebarTab('styles'); setOpenMenu(null); }}>
                      <span>Gerenciar estilos na barra lateral</span>
                    </button>
                  </>
                )}

                {m.id === 'table' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { setTableModalOpen(true); setOpenMenu(null); }}>
                      <span>Inserir tabela...</span>
                    </button>
                    <div className="my-1 border-t border-slate-200" />
                    <button type="button" className={menuBtnCls} onClick={() => { handleTableAction('add-row'); setOpenMenu(null); }}>
                      <span>Inserir linha abaixo</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleTableAction('add-col'); setOpenMenu(null); }}>
                      <span>Inserir coluna à direita</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleTableAction('del-row'); setOpenMenu(null); }}>
                      <span>Excluir linha</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleTableAction('del-col'); setOpenMenu(null); }}>
                      <span>Excluir coluna</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { handleTableAction('del-table'); setOpenMenu(null); }}>
                      <span>Excluir tabela</span>
                    </button>
                  </>
                )}

                {m.id === 'tools' && (
                  <>
                    <button type="button" className={menuBtnCls} onClick={() => { setShowSidebar(true); setSidebarTab('stats'); setOpenMenu(null); }}>
                      <span>Contagem de palavras e legibilidade</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setShowSidebar(true); setSidebarTab('navigator'); setOpenMenu(null); }}>
                      <span>Navegador de estrutura</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setShowSidebar(true); setSidebarTab('json'); setOpenMenu(null); }}>
                      <span>Inspecionar JSON estruturado</span>
                    </button>
                    <button type="button" className={menuBtnCls} onClick={() => { setFindBarOpen(true); setOpenMenu(null); }}>
                      <span>Localizar e substituir</span>
                    </button>
                  </>
                )}

                {m.id === 'help' && (
                  <button type="button" className={menuBtnCls} onClick={() => { setHelpModalOpen(true); setOpenMenu(null); }}>
                    <span>Sobre o Writer e atalhos</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Standard Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#f1f4f8] border-b border-slate-300 px-2.5 py-1 flex flex-wrap items-center gap-1 shrink-0 text-xs"
      >
        <button type="button" onClick={handleNewDocument} title="Novo documento" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <FilePlus2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => fileInputRef.current?.click()} title="Abrir arquivo (.json/.txt/.md)" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Upload className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => void handleExportFormat('json')} title="Salvar JSON (Ctrl+S)" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Download className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => void handleExportFormat('html')} title="Exportar HTML" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <FileCode2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={handlePrintDocument} title="Imprimir / PDF (Ctrl+P)" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Printer className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-1" />
        <button type="button" onClick={() => applyEditorCommand('undo')} title="Desfazer (Ctrl+Z)" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Undo2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('redo')} title="Refazer (Ctrl+Y)" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Redo2 className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-1" />
        <button
          type="button"
          onClick={() => {
            setFindBarOpen((v) => !v);
            window.setTimeout(() => findInputRef.current?.focus(), 20);
          }}
          title="Localizar e substituir (Ctrl+H)"
          className={`p-1.5 rounded cursor-pointer ${findBarOpen ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}
        >
          <Search className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowFormattingMarks((v) => !v)}
          title="Alternar marcas de formatação (¶)"
          className={`p-1.5 rounded cursor-pointer ${showFormattingMarks ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}
        >
          <Pilcrow className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowRuler((v) => !v)}
          title="Alternar régua horizontal"
          className={`p-1.5 rounded cursor-pointer ${showRuler ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}
        >
          <Ruler className="w-4 h-4" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-1" />
        <button type="button" onClick={() => setTableModalOpen(true)} title="Inserir tabela" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Table2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setLinkModalOpen(true)} title="Inserir hiperlink" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Link2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => setCharModalOpen(true)} title="Inserir caractere especial" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Omega className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('insertHorizontalRule')} title="Inserir linha divisória" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Minus className="w-4 h-4" />
        </button>
        <button type="button" onClick={handleInsertDateTime} title="Inserir data e hora" className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer">
          <Calendar className="w-4 h-4" />
        </button>
        <button type="button" onClick={handleLoadTemplate} title="Inserir modelo editorial" className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 text-[#185abd] font-medium whitespace-nowrap shrink-0 cursor-pointer">
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Modelo</span>
        </button>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setShowSidebar((v) => !v)}
          title="Mostrar ou ocultar barra lateral"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs cursor-pointer ${showSidebar ? 'bg-slate-200 text-slate-900 font-medium' : 'text-slate-700 hover:bg-slate-200'}`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Barra Lateral</span>
        </button>
      </div>

      {/* Formatting Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#f8fafc] border-b border-slate-300 px-2.5 py-1 flex flex-wrap items-center gap-1.5 shrink-0 text-xs"
      >
        <select
          value={selectionState.blockType}
          onChange={(e) => handleApplyBlockStyle(e.target.value as WordBlockType)}
          aria-label="Estilo de parágrafo"
          className="h-7 px-2 text-xs bg-white border border-slate-300 rounded cursor-pointer"
        >
          {BLOCK_STYLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={selectionState.fontFamily}
          onChange={(e) => handleApplyFontFamily(e.target.value)}
          aria-label="Família da fonte"
          className="h-7 px-2 text-xs bg-white border border-slate-300 rounded cursor-pointer max-w-[140px]"
        >
          {WORD_FONT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <select
          value={selectionState.fontSizePt}
          onChange={(e) => handleApplyFontSizePt(Number(e.target.value))}
          aria-label="Tamanho da fonte"
          className="h-7 px-1.5 text-xs font-mono bg-white border border-slate-300 rounded cursor-pointer"
        >
          {WORD_FONT_SIZE_PT_OPTIONS.map((pt) => (
            <option key={pt} value={pt}>
              {pt} pt
            </option>
          ))}
        </select>

        <span className="w-px h-5 bg-slate-300" />

        <button type="button" onClick={() => applyEditorCommand('bold')} title="Negrito (Ctrl+B)" className={`p-1.5 rounded cursor-pointer ${selectionState.bold ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('italic')} title="Itálico (Ctrl+I)" className={`p-1.5 rounded cursor-pointer ${selectionState.italic ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('underline')} title="Sublinhado (Ctrl+U)" className={`p-1.5 rounded cursor-pointer ${selectionState.underline ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('strikeThrough')} title="Tachado" className={`p-1.5 rounded cursor-pointer ${selectionState.strike ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('superscript')} title="Sobrescrito" className={`p-1.5 rounded cursor-pointer ${selectionState.sup ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Superscript className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('subscript')} title="Subscrito" className={`p-1.5 rounded cursor-pointer ${selectionState.sub ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <Subscript className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('removeFormat')} title="Limpar formatação direta" className="p-1.5 rounded text-rose-700 hover:bg-slate-200 cursor-pointer">
          <Eraser className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-slate-300" />

        {/* Text Color */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'textColor' ? null : 'textColor'))}
            title="Cor da fonte"
            className="p-1.5 rounded hover:bg-slate-200 text-[#185abd] cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          {activePopover === 'textColor' && (
            <div className="absolute left-0 top-full mt-1 z-40 w-44 bg-white border border-slate-300 rounded shadow-xl p-2 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-600">Cor do texto</p>
              <div className="grid grid-cols-4 gap-1.5">
                {WORD_TEXT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      applyEditorCommand('foreColor', c.hex);
                      setActivePopover(null);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className="w-7 h-7 rounded border border-slate-300 hover:scale-105 cursor-pointer"
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Highlight Color */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === 'highlight' ? null : 'highlight'))}
            title="Cor de realce"
            className="p-1.5 rounded hover:bg-slate-200 text-amber-600 cursor-pointer"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          {activePopover === 'highlight' && (
            <div className="absolute left-0 top-full mt-1 z-40 w-44 bg-white border border-slate-300 rounded shadow-xl p-2 space-y-1">
              <p className="text-[11px] font-semibold text-slate-600">Realce</p>
              {WORD_HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    applyEditorCommand('hiliteColor', c.hex || 'transparent');
                    setActivePopover(null);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1 text-[11px] rounded hover:bg-slate-100 text-left cursor-pointer"
                >
                  <span style={{ backgroundColor: c.hex || '#ffffff' }} className="w-3.5 h-3.5 rounded border border-slate-300 shrink-0" />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="w-px h-5 bg-slate-300" />

        {(
          [
            { id: 'left', icon: AlignLeft, title: 'Alinhar à esquerda' },
            { id: 'center', icon: AlignCenter, title: 'Centralizar' },
            { id: 'right', icon: AlignRight, title: 'Alinhar à direita' },
            { id: 'justify', icon: AlignJustify, title: 'Justificar' },
          ] as Array<{ id: WordTextAlign; icon: React.FC<{ className?: string }>; title: string }>
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              title={item.title}
              onClick={() => handleApplyAlign(item.id)}
              className={`p-1.5 rounded cursor-pointer ${selectionState.align === item.id ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}

        <span className="w-px h-5 bg-slate-300" />

        <button type="button" onClick={() => applyEditorCommand('insertUnorderedList')} title="Lista com marcadores" className={`p-1.5 rounded cursor-pointer ${selectionState.blockType === 'bullet-list' ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <List className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('insertOrderedList')} title="Lista numerada" className={`p-1.5 rounded cursor-pointer ${selectionState.blockType === 'numbered-list' ? 'bg-sky-200 text-sky-900' : 'text-slate-700 hover:bg-slate-200'}`}>
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('outdent')} title="Diminuir recuo" className="p-1.5 rounded text-slate-700 hover:bg-slate-200 cursor-pointer">
          <IndentDecrease className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => applyEditorCommand('indent')} title="Aumentar recuo" className="p-1.5 rounded text-slate-700 hover:bg-slate-200 cursor-pointer">
          <IndentIncrease className="w-3.5 h-3.5" />
        </button>

        <select
          value={docMeta.lineSpacing}
          onChange={(e) => {
            setDocMeta((prev) => ({ ...prev, lineSpacing: Number(e.target.value) }));
            scheduleDomSync();
          }}
          aria-label="Espaçamento entre linhas"
          title="Espaçamento entre linhas"
          className="h-7 px-1.5 text-xs font-mono bg-white border border-slate-300 rounded cursor-pointer"
        >
          {WRITER_LINE_SPACING_OPTIONS.map((ls) => (
            <option key={ls} value={ls}>
              {ls.toFixed(ls === 1 || ls === 2 ? 1 : 2)}×
            </option>
          ))}
        </select>

        {selectionState.insideTable && (
          <div className="flex items-center gap-1 pl-2 ml-1 border-l border-slate-300">
            <button type="button" onClick={() => handleTableAction('add-row')} className="px-1.5 py-0.5 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
              +Linha
            </button>
            <button type="button" onClick={() => handleTableAction('add-col')} className="px-1.5 py-0.5 text-[11px] bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
              +Col
            </button>
            <button type="button" onClick={() => handleTableAction('del-row')} className="px-1.5 py-0.5 text-[11px] bg-white border border-slate-300 rounded hover:bg-rose-50 text-rose-700 cursor-pointer">
              -Linha
            </button>
            <button type="button" onClick={() => handleTableAction('del-table')} className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer" title="Excluir tabela">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Find & Replace Bar */}
      {findBarOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-[#eef2f6] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs shrink-0"
        >
          <div className="flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleFindNext();
                } else if (e.key === 'Escape') {
                  setFindBarOpen(false);
                }
              }}
              placeholder="Localizar..."
              className="h-7 w-40 px-2 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#185abd]"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-600 min-w-[44px]">
              {findQuery ? `${findCount} enc.` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Replace className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              placeholder="Substituir por..."
              className="h-7 w-40 px-2 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#185abd]"
            />
          </div>
          <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={findMatchCase}
              onChange={(e) => setFindMatchCase(e.target.checked)}
              className="accent-[#185abd]"
            />
            <span>Diferenciar maiúsc./minúsc.</span>
          </label>
          <button type="button" onClick={handleFindNext} className="px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
            Próximo
          </button>
          <button type="button" onClick={handleReplaceAll} className="px-2.5 py-1 bg-[#185abd] text-white rounded hover:bg-[#144ba0] cursor-pointer">
            Substituir tudo
          </button>
          <button type="button" onClick={() => setFindBarOpen(false)} className="ml-auto p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer" aria-label="Fechar busca">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className={`px-3 py-1 text-xs flex items-center justify-between gap-2 border-b shrink-0 ${
            statusNotice.tone === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-200'
              : statusNotice.tone === 'info'
              ? 'bg-sky-50 text-sky-900 border-sky-200'
              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {statusNotice.tone === 'error' ? <AlertTriangle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            <span>{statusNotice.text}</span>
          </span>
          <button type="button" onClick={() => setStatusNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace: Ruler + Paper + LibreOffice Sidebar Deck */}
      <div className="flex-1 flex min-h-[420px] overflow-hidden relative">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => void handleDropOnWorkspace(e)}
          className={`flex-1 flex flex-col overflow-hidden bg-[#cfd6de] ${
            isDragOver ? 'ring-2 ring-inset ring-[#185abd]' : ''
          }`}
        >
          {/* Horizontal cm Ruler */}
          {showRuler && viewMode === 'page' && (
            <div className="bg-[#f1f4f8] border-b border-slate-300 h-6 flex items-center justify-center px-4 overflow-hidden shrink-0">
              <div
                style={{ width: `${paperWidthPx}px` }}
                className="relative h-4 bg-white border border-slate-300 shrink-0 overflow-hidden"
              >
                <div
                  style={{ width: `${paperPaddingPx}px` }}
                  className="absolute left-0 top-0 bottom-0 bg-slate-200 border-r border-slate-400"
                />
                <div
                  style={{ width: `${paperPaddingPx}px` }}
                  className="absolute right-0 top-0 bottom-0 bg-slate-200 border-l border-slate-400"
                />
                <div className="absolute inset-0 flex items-end justify-between px-1 text-[9px] font-mono text-slate-500 pointer-events-none">
                  {Array.from({ length: rulerTicksCm }).map((_, cm) => (
                    <span key={cm} className="leading-none">
                      {cm === 0 ? '' : cm % 2 === 0 ? cm : '·'}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Document Viewport */}
          <div className="flex-1 overflow-auto p-4 sm:p-8 flex justify-center items-start">
            <div
              style={{
                width: paperWidthPx ? `${paperWidthPx}px` : '100%',
                minHeight: viewMode === 'web' ? '100%' : `${paperMinHeightPx}px`,
                padding: viewMode === 'web' ? '28px 40px' : `${paperPaddingPx}px`,
                fontFamily: getWordFontCssStack(docMeta.fontFamily),
                fontSize: `${Math.round(docMeta.fontSizePt * (zoomPercent / 100))}pt`,
                lineHeight: docMeta.lineSpacing,
              }}
              className="bg-white border border-slate-300 shadow-sm text-slate-900 shrink-0 flex flex-col transition-[width] duration-150 select-text"
            >
              {/* Editable Header */}
              {docMeta.showHeader && (
                <div className="border-b border-slate-200 pb-2 mb-4">
                  <input
                    type="text"
                    value={docMeta.headerText}
                    onChange={(e) => {
                      setDocMeta((p) => ({ ...p, headerText: e.target.value }));
                      scheduleDomSync();
                    }}
                    placeholder="Cabeçalho do documento..."
                    className="w-full text-[10pt] text-slate-500 bg-transparent outline-none"
                  />
                </div>
              )}

              {/* ContentEditable Sheet */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Folha de edição de texto LibreOffice Writer"
                onInput={scheduleDomSync}
                onKeyUp={refreshSelectionIndicators}
                onMouseUp={refreshSelectionIndicators}
                className={`outline-none flex-1 min-h-[560px] select-text break-words ${
                  showFormattingMarks
                    ? '[&_p]:border [&_p]:border-dashed [&_p]:border-sky-200 [&_p::after]:content-["¶"] [&_p::after]:text-sky-400 [&_p::after]:ml-0.5 [&_p::after]:text-[0.85em]'
                    : ''
                }`}
              />

              {/* Editable Footer */}
              {docMeta.showFooter && (
                <div className="border-t border-slate-200 pt-2 mt-6 flex items-center justify-between gap-2 text-[10pt] text-slate-500">
                  <input
                    type="text"
                    value={docMeta.footerText}
                    onChange={(e) => {
                      setDocMeta((p) => ({ ...p, footerText: e.target.value }));
                      scheduleDomSync();
                    }}
                    placeholder="Rodapé do documento..."
                    className="flex-1 bg-transparent outline-none"
                  />
                  {docMeta.showPageNumbers && (
                    <span className="font-mono text-[9pt] tabular-nums shrink-0">
                      Página 1 de {stats.estimatedPages}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LibreOffice Right Sidebar Deck */}
        {showSidebar && (
          <aside className="w-72 bg-[#f3f5f8] border-l border-slate-300 flex flex-col shrink-0 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-300 flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>
                {sidebarTab === 'properties'
                  ? 'Propriedades'
                  : sidebarTab === 'styles'
                  ? 'Estilos de Parágrafo'
                  : sidebarTab === 'navigator'
                  ? 'Navegador'
                  : sidebarTab === 'stats'
                  ? 'Estatísticas'
                  : 'Inspetor JSON'}
              </span>
              <button
                type="button"
                onClick={() => setShowSidebar(false)}
                className="p-0.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar barra lateral"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              {sidebarTab === 'properties' && (
                <>
                  <div className="space-y-2 pb-3 border-b border-slate-200">
                    <p className="font-semibold text-slate-700">Página</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDocMeta((p) => ({ ...p, pageOrientation: 'portrait' }));
                          scheduleDomSync();
                        }}
                        className={`py-1 rounded border text-xs cursor-pointer ${
                          docMeta.pageOrientation === 'portrait'
                            ? 'bg-[#185abd] text-white border-[#185abd]'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Retrato A4
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDocMeta((p) => ({ ...p, pageOrientation: 'landscape' }));
                          scheduleDomSync();
                        }}
                        className={`py-1 rounded border text-xs cursor-pointer ${
                          docMeta.pageOrientation === 'landscape'
                            ? 'bg-[#185abd] text-white border-[#185abd]'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Paisagem A4
                      </button>
                    </div>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[11px] text-slate-600">
                        <span>Margens</span>
                        <span className="font-mono tabular-nums">{docMeta.pageMarginMm} mm</span>
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={40}
                        step={2}
                        value={docMeta.pageMarginMm}
                        onChange={(e) => {
                          setDocMeta((p) => ({ ...p, pageMarginMm: Number(e.target.value) }));
                          scheduleDomSync();
                        }}
                        className="w-full accent-[#185abd]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2 pb-3 border-b border-slate-200">
                    <p className="font-semibold text-slate-700">Cabeçalho e rodapé</p>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={docMeta.showHeader}
                        onChange={(e) => {
                          setDocMeta((p) => ({ ...p, showHeader: e.target.checked }));
                          scheduleDomSync();
                        }}
                        className="accent-[#185abd]"
                      />
                      <span>Exibir cabeçalho</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={docMeta.showFooter}
                        onChange={(e) => {
                          setDocMeta((p) => ({ ...p, showFooter: e.target.checked }));
                          scheduleDomSync();
                        }}
                        className="accent-[#185abd]"
                      />
                      <span>Exibir rodapé</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={docMeta.showPageNumbers}
                        onChange={(e) => {
                          setDocMeta((p) => ({ ...p, showPageNumbers: e.target.checked }));
                          scheduleDomSync();
                        }}
                        className="accent-[#185abd]"
                      />
                      <span>Numeração de página no rodapé</span>
                    </label>
                  </div>

                  <div className="space-y-2">
                    <p className="font-semibold text-slate-700">Ações rápidas</p>
                    <button
                      type="button"
                      onClick={() => handleApplyBlockStyle('code')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5 text-slate-600" />
                      <span>Bloco pré-formatado</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyBlockStyle('quote')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Quote className="w-3.5 h-3.5 text-[#185abd]" />
                      <span>Bloco de citação</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertPageBreak}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Quebra de página</span>
                    </button>
                  </div>
                </>
              )}

              {sidebarTab === 'styles' && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-slate-500">Clique para aplicar ao parágrafo atual:</p>
                  {BLOCK_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleApplyBlockStyle(opt.value)}
                      className={`w-full text-left p-2.5 rounded border cursor-pointer transition-colors ${
                        selectionState.blockType === opt.value
                          ? 'bg-sky-50 border-[#185abd] text-slate-900'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <p
                        className={
                          opt.value === 'heading1'
                            ? 'text-base font-bold'
                            : opt.value === 'heading2'
                            ? 'text-sm font-bold'
                            : opt.value === 'heading3'
                            ? 'text-xs font-bold'
                            : opt.value === 'quote'
                            ? 'text-xs italic'
                            : opt.value === 'code'
                            ? 'text-xs font-mono'
                            : 'text-xs font-medium'
                        }
                      >
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{opt.sample}</p>
                    </button>
                  ))}
                </div>
              )}

              {sidebarTab === 'navigator' && (
                <div className="space-y-1">
                  {outlineItems.length === 0 ? (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Adicione Títulos (1, 2 ou 3), citações ou tabelas para navegar rapidamente pela estrutura do documento.
                    </p>
                  ) : (
                    outlineItems.map((it) => (
                      <button
                        key={`${it.index}-${it.kind}`}
                        type="button"
                        onClick={() => jumpToOutlineBlock(it.index)}
                        className={`w-full flex items-center gap-1.5 py-1.5 px-2 rounded hover:bg-sky-100 text-left text-xs text-slate-800 cursor-pointer ${
                          it.kind === 'heading2' ? 'pl-4' : it.kind === 'heading3' ? 'pl-6' : ''
                        }`}
                      >
                        <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{it.text}</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {sidebarTab === 'stats' && (
                <div className="space-y-2.5">
                  <dl className="divide-y divide-slate-200 border border-slate-200 bg-white rounded">
                    {[
                      ['Páginas (estim.)', String(stats.estimatedPages)],
                      ['Palavras', String(stats.words)],
                      ['Caracteres', String(stats.chars)],
                      ['Sem espaços', String(stats.charsNoSpaces)],
                      ['Parágrafos', String(stats.paragraphs)],
                      ['Frases', String(stats.sentences)],
                      ['Tempo de leitura', stats.readingMinutes ? `${stats.readingMinutes} min` : '0 min'],
                      ['Legibilidade (PT)', stats.words > 0 ? `${stats.readabilityScore}/100` : '—'],
                      ['Tamanho JSON', formatBytes(currentJsonBytes)],
                    ].map(([k, v]) => (
                      <div key={k} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <dt className="text-slate-600">{k}</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-900">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Esquema ativo: <span className="font-mono">{WAZZIMA_WORD_JSON_SCHEMA}</span>
                  </p>
                </div>
              )}

              {sidebarTab === 'json' && (
                <pre className="p-2.5 bg-slate-950 text-emerald-200 rounded font-mono text-[10px] leading-relaxed overflow-auto max-h-[420px] select-text">
                  {currentJsonString}
                </pre>
              )}
            </div>
          </aside>
        )}

        {/* Right Icon Deck Rail (Authentic LibreOffice Sidebar Rail) */}
        <div className="w-9 bg-[#e6ebf1] border-l border-slate-300 flex flex-col items-center py-2 gap-1.5 shrink-0">
          {(
            [
              { id: 'properties', icon: SlidersHorizontal, title: 'Propriedades' },
              { id: 'styles', icon: FileText, title: 'Estilos' },
              { id: 'navigator', icon: Compass, title: 'Navegador' },
              { id: 'stats', icon: BarChart3, title: 'Estatísticas' },
              { id: 'json', icon: Braces, title: 'JSON ao vivo' },
            ] as Array<{ id: SidebarDeckTab; icon: React.FC<{ className?: string }>; title: string }>
          ).map((rail) => {
            const Icon = rail.icon;
            const active = showSidebar && sidebarTab === rail.id;
            return (
              <button
                key={rail.id}
                type="button"
                title={rail.title}
                onClick={() => {
                  if (showSidebar && sidebarTab === rail.id) {
                    setShowSidebar(false);
                  } else {
                    setSidebarTab(rail.id);
                    setShowSidebar(true);
                  }
                }}
                className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                  active
                    ? 'bg-[#185abd] text-white'
                    : 'text-slate-700 hover:bg-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Classic LibreOffice Writer Status Bar */}
      <div className="bg-[#f1f4f8] border-t border-slate-300 px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-700 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span>Pág. 1 de {stats.estimatedPages}</span>
          <span aria-hidden="true">·</span>
          <span>{stats.words} palavras, {stats.chars} caracteres</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline font-sans">Português (Brasil)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'page' ? 'web' : 'page'))}
            className="text-[11px] font-sans text-slate-700 hover:text-[#185abd] cursor-pointer"
          >
            {viewMode === 'page' ? 'Página' : 'Web'}
          </button>
          <input
            type="range"
            min={50}
            max={200}
            step={5}
            value={zoomPercent}
            onChange={(e) => setZoomPercent(Number(e.target.value))}
            aria-label="Zoom do documento"
            className="w-20 accent-[#185abd]"
          />
          <span className="w-9 text-right">{zoomPercent}%</span>
        </div>
      </div>

      {/* Table Insert Modal */}
      {tableModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setTableModalOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleInsertTable} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-xs overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold">Inserir tabela</span>
              <button type="button" onClick={() => setTableModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <label className="flex items-center justify-between gap-2">
                <span>Linhas:</span>
                <input type="number" min={1} max={25} value={tableRowsInput} onChange={(e) => setTableRowsInput(Number(e.target.value))} className="w-20 h-8 px-2 border border-slate-300 rounded font-mono" />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span>Colunas:</span>
                <input type="number" min={1} max={12} value={tableColsInput} onChange={(e) => setTableColsInput(Number(e.target.value))} className="w-20 h-8 px-2 border border-slate-300 rounded font-mono" />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={tableHasHeader} onChange={(e) => setTableHasHeader(e.target.checked)} className="accent-[#185abd]" />
                <span>Primeira linha como cabeçalho</span>
              </label>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setTableModalOpen(false)} className="px-3 py-1.5 bg-white border border-slate-300 rounded cursor-pointer">Cancelar</button>
              <button type="submit" className="px-3 py-1.5 bg-[#185abd] text-white font-semibold rounded cursor-pointer">Inserir</button>
            </div>
          </form>
        </div>
      )}

      {/* Hyperlink Modal */}
      {linkModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setLinkModalOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleInsertHyperlink} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-sm overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold">Inserir hiperlink</span>
              <button type="button" onClick={() => setLinkModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block space-y-1">
                <span>URL (https://, http:// ou mailto:)</span>
                <input type="text" required value={linkUrlInput} onChange={(e) => setLinkUrlInput(e.target.value)} className="w-full h-8 px-2 border border-slate-300 rounded font-mono" />
              </label>
              <label className="block space-y-1">
                <span>Texto exibido (opcional)</span>
                <input type="text" value={linkTextInput} onChange={(e) => setLinkTextInput(e.target.value)} className="w-full h-8 px-2 border border-slate-300 rounded" />
              </label>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setLinkModalOpen(false)} className="px-3 py-1.5 bg-white border border-slate-300 rounded cursor-pointer">Cancelar</button>
              <button type="submit" className="px-3 py-1.5 bg-[#185abd] text-white font-semibold rounded cursor-pointer">Inserir</button>
            </div>
          </form>
        </div>
      )}

      {/* Special Characters Modal */}
      {charModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setCharModalOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold">Caractere especial</span>
              <button type="button" onClick={() => setCharModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              {WRITER_SPECIAL_CHAR_GROUPS.map((g) => (
                <div key={g.label} className="space-y-1.5">
                  <p className="font-semibold text-slate-600">{g.label}</p>
                  <div className="grid grid-cols-9 gap-1">
                    {g.chars.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          handleInsertText(ch);
                          setCharModalOpen(false);
                        }}
                        className="h-8 border border-slate-200 rounded hover:bg-[#185abd] hover:text-white text-sm cursor-pointer"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Document Properties Modal */}
      {propsModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setPropsModalOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5"><Info className="w-4 h-4 text-[#185abd]" /> Propriedades do documento</span>
              <button type="button" onClick={() => setPropsModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block space-y-1">
                <span>Autor</span>
                <input type="text" value={docMeta.author} onChange={(e) => { setDocMeta((p) => ({ ...p, author: e.target.value })); scheduleDomSync(); }} className="w-full h-8 px-2 border border-slate-300 rounded" />
              </label>
              <label className="block space-y-1">
                <span>Assunto</span>
                <input type="text" value={docMeta.subject} onChange={(e) => { setDocMeta((p) => ({ ...p, subject: e.target.value })); scheduleDomSync(); }} className="w-full h-8 px-2 border border-slate-300 rounded" />
              </label>
              <label className="block space-y-1">
                <span>Palavras-chave</span>
                <input type="text" value={docMeta.keywords} onChange={(e) => { setDocMeta((p) => ({ ...p, keywords: e.target.value })); scheduleDomSync(); }} className="w-full h-8 px-2 border border-slate-300 rounded" />
              </label>
              <label className="block space-y-1">
                <span>Comentários</span>
                <textarea rows={3} value={docMeta.comments} onChange={(e) => { setDocMeta((p) => ({ ...p, comments: e.target.value })); scheduleDomSync(); }} className="w-full p-2 border border-slate-300 rounded" />
              </label>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button type="button" onClick={() => setPropsModalOpen(false)} className="px-4 py-1.5 bg-[#185abd] text-white font-semibold rounded cursor-pointer">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {helpModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setHelpModalOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold">Sobre o LibreOffice Writer</span>
              <button type="button" onClick={() => setHelpModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-2.5 text-slate-700 leading-relaxed">
              <p>Processador de texto inspirado no módulo Writer da suíte LibreOffice, mantendo compatibilidade total com arquivos wazzima-word-json/v1.</p>
              <p className="font-semibold text-slate-900">Atalhos principais:</p>
              <dl className="grid grid-cols-2 gap-1 font-mono text-[11px]">
                <dt>Ctrl+S</dt><dd>Salvar JSON</dd>
                <dt>Ctrl+P</dt><dd>Imprimir / PDF</dd>
                <dt>Ctrl+F / H</dt><dd>Localizar e substituir</dd>
                <dt>Ctrl+B / I / U</dt><dd>Negrito / Itálico / Subl.</dd>
                <dt>Ctrl+Z / Y</dt><dd>Desfazer / Refazer</dd>
              </dl>
            </div>
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button type="button" onClick={() => setHelpModalOpen(false)} className="px-4 py-1.5 bg-slate-900 text-white rounded cursor-pointer">Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Open from Site Library Modal */}
      {libraryModalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setLibraryModalOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#185abd]" />
                <span>Documentos no Banco (/json_files/documentos-word)</span>
              </span>
              <button type="button" onClick={() => setLibraryModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 space-y-2 text-xs">
              {libraryWordFiles.length === 0 ? (
                <div className="py-10 text-center text-slate-500 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <p>Nenhum documento salvo na biblioteca do site ainda.</p>
                </div>
              ) : (
                libraryWordFiles.map((jf) => (
                  <div key={jf.id} className="p-3 border border-slate-200 rounded flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-mono font-semibold text-slate-900 truncate">{jf.fileName}</p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {jf.description || 'Documento Writer JSON'} · {formatBytes(jf.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseImportedWordJson(jf.payload, jf.fileName);
                        if (parsed.ok) {
                          loadDocumentIntoEditor(parsed.doc, `Documento "${jf.fileName}" aberto da biblioteca.`);
                          setLibraryModalOpen(false);
                        } else {
                          showNotice(parsed.error, 'error');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded hover:bg-[#144ba0] cursor-pointer"
                    >
                      Abrir no Writer
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save Document to Firestore Modal (Admin only) */}
      {saveDialogOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setSaveDialogOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleSaveToFirestoreLibrary(e)} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">Salvar Documento no Banco</span>
              <button type="button" onClick={() => setSaveDialogOpen(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Nome do arquivo (.json)</span>
                <input type="text" required value={saveFileNameInput} onChange={(e) => setSaveFileNameInput(e.target.value)} className="w-full h-9 px-3 font-mono text-xs border border-slate-300 rounded" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Descrição</span>
                <input type="text" maxLength={BLUEPRINT_LIMITS.JSON_DESC_MAX} value={saveDescriptionInput} onChange={(e) => setSaveDescriptionInput(e.target.value)} className="w-full h-9 px-3 text-xs border border-slate-300 rounded" />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={savePublishPublic} onChange={(e) => setSavePublishPublic(e.target.checked)} className="w-4 h-4 accent-[#185abd]" />
                <span className="text-slate-700">Disponibilizar na Biblioteca para usuários logados</span>
              </label>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setSaveDialogOpen(false)} className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded cursor-pointer">Cancelar</button>
              <button type="submit" disabled={savingToFirestore} className="px-4 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded hover:bg-[#144ba0] disabled:opacity-60 cursor-pointer">
                {savingToFirestore ? 'Salvando...' : 'Salvar no Firestore'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

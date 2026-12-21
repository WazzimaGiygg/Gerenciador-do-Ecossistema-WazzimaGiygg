import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Braces,
  Calendar,
  Check,
  CloudUpload,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  FolderOpen,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Minus,
  Palette,
  Printer,
  Quote,
  Redo2,
  Sparkles,
  Strikethrough,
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
  extractDocumentFromEditorElement,
  getWordFontCssStack,
  isWazzimaWordPayload,
  normalizeWordJsonFileName,
  parseImportedWordJson,
  populateEditorElementSafely,
  WAZZIMA_WORD_JSON_SCHEMA,
  WazzimaWordDocumentV1,
  WORD_FONT_OPTIONS,
  WORD_FONT_SIZE_PT_OPTIONS,
  WORD_HIGHLIGHT_COLORS,
  WORD_TEXT_COLORS,
  WordBlockType,
  WordTextAlign,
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

type RibbonTabId = 'home' | 'insert' | 'layout';

const BLOCK_STYLE_OPTIONS: Array<{ value: WordBlockType; label: string; tag: 'P' | 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE' }> = [
  { value: 'paragraph', label: 'Normal (Parágrafo)', tag: 'P' },
  { value: 'heading1', label: 'Título 1', tag: 'H1' },
  { value: 'heading2', label: 'Título 2', tag: 'H2' },
  { value: 'heading3', label: 'Título 3', tag: 'H3' },
  { value: 'quote', label: 'Citação', tag: 'BLOCKQUOTE' },
];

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
  }>({
    id: initialDoc.id,
    title: initialDoc.title,
    author: initialDoc.author,
    pageOrientation: initialDoc.pageOrientation,
    fontFamily: initialDoc.fontFamily,
    fontSizePt: initialDoc.fontSizePt,
    createdAtIso: initialDoc.createdAtIso,
  });

  const [snapshotDoc, setSnapshotDoc] = useState<WazzimaWordDocumentV1>(initialDoc);
  const [ribbonTab, setRibbonTab] = useState<RibbonTabId>('home');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showJsonInspector, setShowJsonInspector] = useState<boolean>(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState<boolean>(false);
  const [activePopover, setActivePopover] = useState<'textColor' | 'highlight' | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    tone: 'ok' | 'error' | 'info';
  } | null>(null);
  const [savingToFirestore, setSavingToFirestore] = useState<boolean>(false);
  const [savePublishPublic, setSavePublishPublic] = useState<boolean>(true);
  const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
  const [saveFileNameInput, setSaveFileNameInput] = useState<string>('');
  const [saveDescriptionInput, setSaveDescriptionInput] = useState<string>('');

  // Live formatting toolbar active state
  const [selectionState, setSelectionState] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    align: WordTextAlign;
    blockType: WordBlockType;
    fontFamily: string;
    fontSizePt: number;
  }>({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    align: 'left',
    blockType: 'paragraph',
    fontFamily: 'Calibri',
    fontSizePt: 12,
  });

  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledIncomingSeqRef = useRef<number>(0);
  const syncTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const docMetaRef = useRef(docMeta);
  docMetaRef.current = docMeta;

  const showNotice = useCallback((text: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    setStatusNotice({ text, tone });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
    }, 4000);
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
    if (existing) {
      existing.remove();
    }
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

    const clonedContent = editorEl.cloneNode(true) as HTMLElement;
    clonedContent.removeAttribute('contenteditable');
    clonedContent.removeAttribute('role');
    clonedContent.removeAttribute('aria-multiline');
    clonedContent.removeAttribute('aria-label');
    clonedContent.className = 'leading-relaxed break-words';
    clonedContent.style.minHeight = '0';

    sheet.appendChild(clonedContent);
    portal.appendChild(sheet);
    document.body.appendChild(portal);
    document.body.setAttribute('data-printing-word', 'true');
  }, [cleanupWordPrintPortal]);

  useEffect(() => {
    const onBeforePrint = () => {
      mountWordPrintPortal();
    };
    const onAfterPrint = () => {
      cleanupWordPrintPortal();
    };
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
    if (cleanTitle) {
      document.title = cleanTitle;
    }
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
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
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
      };
      docMetaRef.current = nextMeta;
      setDocMeta(nextMeta);
      setSnapshotDoc(doc);

      if (editorRef.current) {
        populateEditorElementSafely(editorRef.current, doc);
      }
      if (noticeText) {
        showNotice(noticeText, 'ok');
      }
    },
    [authorName, showNotice]
  );

  // Initial mount population
  useEffect(() => {
    if (editorRef.current) {
      populateEditorElementSafely(editorRef.current, initialDoc);
    }
  }, [initialDoc]);

  // Handle incoming Word document opened from Aplicações or Explorador de Arquivos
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
      `Documento "${incomingDocumentSignal.doc.title}" carregado no Editor Word.`
    );
  }, [incomingDocumentSignal, loadDocumentIntoEditor]);

  const refreshSelectionIndicators = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    if (!el.contains(sel.anchorNode)) return;

    let align: WordTextAlign = 'left';
    let blockType: WordBlockType = 'paragraph';

    let cursor: Node | null = sel.anchorNode;
    while (cursor && cursor !== el) {
      if (cursor.nodeType === Node.ELEMENT_NODE) {
        const nodeEl = cursor as HTMLElement;
        const tag = nodeEl.tagName.toLowerCase();
        if (tag === 'h1') blockType = 'heading1';
        else if (tag === 'h2') blockType = 'heading2';
        else if (tag === 'h3') blockType = 'heading3';
        else if (tag === 'blockquote') blockType = 'quote';
        else if (tag === 'ul') blockType = 'bullet-list';
        else if (tag === 'ol') blockType = 'numbered-list';

        const ta = nodeEl.style.textAlign || nodeEl.getAttribute('align');
        if (ta === 'center' || ta === 'right' || ta === 'justify' || ta === 'left') {
          align = ta;
        }
      }
      cursor = cursor.parentNode;
    }

    const bold = document.queryCommandState('bold');
    const italic = document.queryCommandState('italic');
    const underline = document.queryCommandState('underline');
    const strike = document.queryCommandState('strikeThrough');

    setSelectionState((prev) => ({
      ...prev,
      bold,
      italic,
      underline,
      strike,
      align,
      blockType,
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

    // Use execCommand('fontSize', false, '7') as marker and replace with clean pt-sized span
    document.execCommand('fontSize', false, '7');
    const markerFonts = el.querySelectorAll('font[size="7"]');
    markerFonts.forEach((fontNode) => {
      const span = document.createElement('span');
      span.style.fontSize = `${pt}pt`;
      while (fontNode.firstChild) {
        span.appendChild(fontNode.firstChild);
      }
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

  const handleInsertDivider = () => {
    applyEditorCommand('insertHorizontalRule');
  };

  const handleInsertDateTime = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const formatted = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(formatted);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      scheduleDomSync();
    } else {
      applyEditorCommand('insertText', formatted);
    }
  };

  const handleNewDocument = () => {
    const fresh = createEmptyWordDocument(authorName);
    loadDocumentIntoEditor(fresh, 'Novo documento em branco criado.');
  };

  const handleLoadTemplate = () => {
    const tpl = createTemplateWordDocument(authorName);
    loadDocumentIntoEditor(tpl, 'Modelo institucional WazzimaGiygg inserido.');
  };

  const handleDownloadJsonToComputer = async () => {
    try {
      const currentDoc = rebuildSnapshotFromDom();
      const fileName = normalizeWordJsonFileName(currentDoc.title);
      const jsonString = JSON.stringify(currentDoc, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const result = await exportBlobWithSaveDialog(blob, fileName, {
        mimeType: 'application/json',
        description: 'Documento Word JSON (.json)',
        extensions: ['.json'],
      });
      if (result.status === 'cancelled') {
        showNotice('Salvamento cancelado pelo usuário.', 'info');
        return;
      }
      if (result.status === 'saved') {
        showNotice(
          `Arquivo "${result.fileName}" salvo no local escolhido (${formatBytes(result.sizeBytes)}).`,
          'ok'
        );
        return;
      }
      showNotice(
        `Download de "${result.fileName}" iniciado (${formatBytes(result.sizeBytes)}).`,
        'ok'
      );
    } catch {
      showNotice('Não foi possível baixar ou salvar o arquivo JSON.', 'error');
    }
  };

  const importJsonFileObject = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      showNotice('Selecione um arquivo com extensão .json.', 'error');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseImportedWordJson(text, file.name.replace(/\.json$/i, ''));
      if (parsed.ok === false) {
        showNotice(parsed.error, 'error');
        return;
      }
      loadDocumentIntoEditor(
        parsed.doc,
        `Importado "${file.name}" (${
          parsed.sourceKind === 'wazzima-word-v1'
            ? 'formato Word JSON nativo'
            : parsed.sourceKind === 'firestore-wrapper'
            ? 'exportação Firestore'
            : 'JSON convertido'
        }).`
      );
    } catch {
      showNotice('Não foi possível ler o arquivo JSON do computador.', 'error');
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
      `Documento Word (${computeWordStats(current).words} palavras)`.slice(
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
        )} do Firestore. Baixe localmente em JSON.`,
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
          'Documento formatado Word JSON',
        payload,
        sizeBytes,
        published: savePublishPublic,
      });
      setSaveDialogOpen(false);
      showNotice(`Salvo na pasta /json_files/documentos-word (${cleanFileName}).`, 'ok');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Erro ao gravar documento no Firestore.',
        'error'
      );
    } finally {
      setSavingToFirestore(false);
    }
  };

  const libraryWordFiles = useMemo(() => {
    return jsonFiles.filter((jf) => {
      const payload = jf.payload as unknown;
      return isWazzimaWordPayload(payload) || jf.folder === 'documentos-word';
    });
  }, [jsonFiles]);

  const stats = useMemo(() => computeWordStats(snapshotDoc), [snapshotDoc]);
  const currentJsonString = useMemo(() => JSON.stringify(snapshotDoc, null, 2), [snapshotDoc]);
  const currentJsonBytes = useMemo(
    () => new TextEncoder().encode(currentJsonString).length,
    [currentJsonString]
  );

  return (
    <div
      onClick={() => setActivePopover(null)}
      className="bg-slate-100 border border-slate-300 rounded-xl flex flex-col min-h-[600px] h-full relative overflow-hidden"
    >
      {/* Hidden native file input for importing JSON from PC */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleFileInputChange(e)}
        className="hidden"
      />

      {/* Classic Word Top Application Bar */}
      <div className="bg-[#185abd] text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-7 h-7 rounded bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0 flex-1 max-w-md">
            <input
              type="text"
              value={docMeta.title}
              maxLength={120}
              onChange={(e) => {
                const nextTitle = e.target.value;
                setDocMeta((prev) => ({ ...prev, title: nextTitle }));
                setSnapshotDoc((prev) => ({ ...prev, title: nextTitle || 'Documento sem título' }));
              }}
              aria-label="Título do documento Word"
              className="w-full bg-white/10 hover:bg-white/15 focus:bg-white text-white focus:text-slate-900 placeholder-white/70 text-xs font-semibold px-2.5 py-1 rounded border border-white/25 focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewDocument}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 rounded border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Novo</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-white text-[#185abd] hover:bg-sky-50 rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar JSON</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadJsonToComputer()}
            title="Abrir caixa de diálogo para salvar ou baixar o documento em JSON"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setLibraryModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 rounded border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Biblioteca ({libraryWordFiles.length})</span>
          </button>

          {isAdmin && onSaveJsonFile && (
            <button
              type="button"
              onClick={openSaveToLibraryModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 rounded border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Salvar no Banco</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrintDocument}
            title="Imprimir / Salvar PDF apenas da folha do documento"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 rounded border border-white/20 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Imprimir</span>
          </button>
        </div>
      </div>

      {/* Ribbon Tab Selector */}
      <div className="bg-[#f3f6fb] border-b border-slate-200 px-3 pt-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'home', label: 'Página Inicial' },
              { id: 'insert', label: 'Inserir' },
              { id: 'layout', label: 'Layout' },
            ] as Array<{ id: RibbonTabId; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setRibbonTab(t.id)}
              className={`px-3 py-1 text-xs rounded-t-md border-t border-x transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                ribbonTab === t.id
                  ? 'bg-white border-slate-200 text-[#185abd] font-semibold -mb-px pb-1.5'
                  : 'bg-transparent border-transparent text-slate-700 hover:bg-slate-200/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowJsonInspector((v) => !v)}
          className={`mb-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono rounded border whitespace-nowrap shrink-0 cursor-pointer ${
            showJsonInspector
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
          }`}
        >
          <Braces className="w-3 h-3" />
          <span>{showJsonInspector ? 'Ocultar JSON' : 'Ver JSON ao vivo'}</span>
        </button>
      </div>

      {/* Word Formatting Ribbon Content */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center gap-2 shrink-0 text-xs"
      >
        {ribbonTab === 'home' && (
          <>
            {/* Undo / Redo */}
            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => applyEditorCommand('undo')}
                title="Desfazer (Ctrl+Z)"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('redo')}
                title="Refazer (Ctrl+Y)"
                className="p-1.5 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Block Style + Font Family + Font Size */}
            <div className="flex flex-wrap items-center gap-1.5 pr-2 border-r border-slate-200">
              <select
                value={selectionState.blockType}
                onChange={(e) => handleApplyBlockStyle(e.target.value as WordBlockType)}
                aria-label="Estilo de parágrafo"
                className="h-7 px-2 text-xs bg-slate-50 border border-slate-300 rounded cursor-pointer"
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
                className="h-7 px-2 text-xs bg-slate-50 border border-slate-300 rounded cursor-pointer"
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
                className="h-7 px-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded cursor-pointer"
              >
                {WORD_FONT_SIZE_PT_OPTIONS.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt} pt
                  </option>
                ))}
              </select>
            </div>

            {/* Bold, Italic, Underline, Strikethrough */}
            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => applyEditorCommand('bold')}
                title="Negrito (Ctrl+B)"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.bold
                    ? 'bg-sky-100 text-sky-900 font-bold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('italic')}
                title="Itálico (Ctrl+I)"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.italic
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('underline')}
                title="Sublinhado (Ctrl+U)"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.underline
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('strikeThrough')}
                title="Tachado"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.strike
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Text Color & Highlight Popovers */}
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setActivePopover((prev) => (prev === 'textColor' ? null : 'textColor'))
                  }
                  title="Cor da fonte"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5 text-[#185abd]" />
                  <span className="hidden xl:inline text-[11px]">Cor</span>
                </button>
                {activePopover === 'textColor' && (
                  <div className="absolute left-0 top-full mt-1 z-40 w-44 bg-white border border-slate-300 rounded-lg shadow-xl p-2 space-y-1.5">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      Cor do Texto
                    </p>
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
                          className="w-7 h-7 rounded border border-slate-300 hover:scale-105 transition-transform cursor-pointer"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setActivePopover((prev) => (prev === 'highlight' ? null : 'highlight'))
                  }
                  title="Cor de realce (Marca-texto)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <Highlighter className="w-3.5 h-3.5 text-amber-600" />
                  <span className="hidden xl:inline text-[11px]">Realce</span>
                </button>
                {activePopover === 'highlight' && (
                  <div className="absolute left-0 top-full mt-1 z-40 w-44 bg-white border border-slate-300 rounded-lg shadow-xl p-2 space-y-1.5">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase">
                      Realce do Texto
                    </p>
                    <div className="space-y-1">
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
                          <span
                            style={{ backgroundColor: c.hex || '#ffffff' }}
                            className="w-3.5 h-3.5 rounded border border-slate-300 shrink-0"
                          />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Alignment */}
            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
              {(
                [
                  { id: 'left', icon: AlignLeft, title: 'Alinhar à esquerda' },
                  { id: 'center', icon: AlignCenter, title: 'Centralizar' },
                  { id: 'right', icon: AlignRight, title: 'Alinhar à direita' },
                  { id: 'justify', icon: AlignJustify, title: 'Justificar' },
                ] as Array<{ id: WordTextAlign; icon: React.FC<{ className?: string }>; title: string }>
              ).map((item) => {
                const Icon = item.icon;
                const active = selectionState.align === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.title}
                    onClick={() => handleApplyAlign(item.id)}
                    className={`p-1.5 rounded cursor-pointer ${
                      active ? 'bg-sky-100 text-sky-900' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            {/* Lists & Indent */}
            <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => applyEditorCommand('insertUnorderedList')}
                title="Lista com marcadores"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.blockType === 'bullet-list'
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('insertOrderedList')}
                title="Numeração"
                className={`p-1.5 rounded cursor-pointer ${
                  selectionState.blockType === 'numbered-list'
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('outdent')}
                title="Diminuir recuo"
                className="p-1.5 rounded text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <IndentDecrease className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyEditorCommand('indent')}
                title="Aumentar recuo"
                className="p-1.5 rounded text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <IndentIncrease className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Clear formatting */}
            <button
              type="button"
              onClick={() => applyEditorCommand('removeFormat')}
              title="Limpar toda a formatação do texto selecionado"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5 text-rose-600" />
              <span className="hidden xl:inline text-[11px]">Limpar</span>
            </button>
          </>
        )}

        {ribbonTab === 'insert' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleInsertDivider}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5 text-slate-600" />
              <span>Linha Divisória</span>
            </button>
            <button
              type="button"
              onClick={() => handleApplyBlockStyle('quote')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5 text-sky-700" />
              <span>Bloco de Citação</span>
            </button>
            <button
              type="button"
              onClick={handleInsertDateTime}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Inserir Data e Hora</span>
            </button>
            <button
              type="button"
              onClick={handleLoadTemplate}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky-50 border border-sky-200 text-sky-900 rounded hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-700" />
              <span>Inserir Modelo Editorial</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#185abd]" />
              <span>Importar .json do Computador</span>
            </button>
          </div>
        )}

        {ribbonTab === 'layout' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-slate-200 rounded overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setDocMeta((prev) => ({ ...prev, pageOrientation: 'portrait' }));
                  scheduleDomSync();
                }}
                className={`px-2.5 py-1 text-xs cursor-pointer ${
                  docMeta.pageOrientation === 'portrait'
                    ? 'bg-[#185abd] text-white font-semibold'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Retrato (A4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setDocMeta((prev) => ({ ...prev, pageOrientation: 'landscape' }));
                  scheduleDomSync();
                }}
                className={`px-2.5 py-1 text-xs border-l border-slate-200 cursor-pointer ${
                  docMeta.pageOrientation === 'landscape'
                    ? 'bg-[#185abd] text-white font-semibold'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Paisagem (A4)
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <span>Zoom da Folha:</span>
              <select
                value={zoomPercent}
                onChange={(e) => setZoomPercent(Number(e.target.value))}
                className="h-7 px-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded cursor-pointer"
              >
                <option value={75}>75%</option>
                <option value={90}>90%</option>
                <option value={100}>100%</option>
                <option value={115}>115%</option>
                <option value={130}>130%</option>
              </select>
            </label>

            <span className="text-[11px] font-mono text-slate-500">
              Esquema: {WAZZIMA_WORD_JSON_SCHEMA}
            </span>
          </div>
        )}
      </div>

      {/* Optional inline status banner */}
      {statusNotice && (
        <div
          role="status"
          className={`px-3.5 py-1.5 text-xs flex items-center justify-between gap-2 border-b shrink-0 ${
            statusNotice.tone === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-200'
              : statusNotice.tone === 'info'
              ? 'bg-sky-50 text-sky-900 border-sky-200'
              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {statusNotice.tone === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Check className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{statusNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dispensar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Workspace Body: Paper Surface + Optional Live JSON Inspector */}
      <div className="flex-1 flex min-h-[380px] overflow-hidden relative">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => void handleDropOnWorkspace(e)}
          className={`flex-1 overflow-auto p-4 sm:p-8 flex justify-center items-start bg-slate-200/80 transition-colors ${
            isDragOver ? 'ring-2 ring-inset ring-[#185abd] bg-sky-100/80' : ''
          }`}
        >
          <div
            style={{
              width:
                docMeta.pageOrientation === 'landscape'
                  ? `${Math.round(980 * (zoomPercent / 100))}px`
                  : `${Math.round(740 * (zoomPercent / 100))}px`,
              minHeight:
                docMeta.pageOrientation === 'landscape'
                  ? `${Math.round(620 * (zoomPercent / 100))}px`
                  : `${Math.round(860 * (zoomPercent / 100))}px`,
              fontFamily: getWordFontCssStack(docMeta.fontFamily),
              fontSize: `${Math.round(docMeta.fontSizePt * (zoomPercent / 100))}pt`,
            }}
            className="bg-white border border-slate-300 shadow-sm px-8 sm:px-14 py-10 sm:py-12 text-slate-900 shrink-0 transition-[width] duration-150"
          >
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Folha de edição de texto formatado"
              onInput={scheduleDomSync}
              onKeyUp={refreshSelectionIndicators}
              onMouseUp={refreshSelectionIndicators}
              className="outline-none min-h-[680px] leading-relaxed select-text break-words"
            />
          </div>
        </div>

        {showJsonInspector && (
          <aside className="w-80 lg:w-96 border-l border-slate-300 bg-slate-950 text-slate-100 flex flex-col shrink-0">
            <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-sky-300">
                {normalizeWordJsonFileName(docMeta.title)}
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {formatBytes(currentJsonBytes)}
              </span>
            </div>
            <pre className="p-3 text-[11px] font-mono leading-relaxed overflow-auto flex-1 text-emerald-200 select-text">
              {currentJsonString}
            </pre>
          </aside>
        )}
      </div>

      {/* Word Footer Status Bar */}
      <div className="bg-[#f3f6fb] border-t border-slate-300 px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span>Parágrafos: {stats.paragraphs}</span>
          <span>Palavras: {stats.words}</span>
          <span>Caracteres: {stats.chars}</span>
          <span>JSON: {formatBytes(currentJsonBytes)}</span>
        </div>
        <span className="truncate">
          {docMeta.pageOrientation === 'portrait' ? 'Retrato' : 'Paisagem'} · {docMeta.fontFamily}{' '}
          {docMeta.fontSizePt}pt · Zoom {zoomPercent}%
        </span>
      </div>

      {/* Open from Site Library Modal */}
      {libraryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Biblioteca de Documentos Word JSON"
          className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setLibraryModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#185abd]" />
                <span className="text-xs font-bold text-slate-900">
                  Documentos Word JSON no Banco (/json_files/documentos-word)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLibraryModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar biblioteca"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2 text-xs">
              {libraryWordFiles.length === 0 ? (
                <div className="py-10 text-center text-slate-500 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-medium text-slate-700">
                    Nenhum documento Word JSON salvo na biblioteca do site ainda.
                  </p>
                  <p>
                    Você pode baixar documentos em JSON diretamente para o computador ou importar um
                    arquivo .json clicando em Importar JSON.
                  </p>
                </div>
              ) : (
                libraryWordFiles.map((jf) => (
                  <div
                    key={jf.id}
                    className="p-3 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-mono font-semibold text-slate-900 truncate">
                        {jf.fileName}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {jf.description || 'Documento Word JSON'} · {formatBytes(jf.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseImportedWordJson(jf.payload, jf.fileName);
                        if (parsed.ok) {
                          loadDocumentIntoEditor(
                            parsed.doc,
                            `Documento "${jf.fileName}" aberto da biblioteca.`
                          );
                          setLibraryModalOpen(false);
                        } else {
                          showNotice(parsed.error, 'error');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded hover:bg-[#144ba0] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Abrir no Editor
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Salvar Documento Word JSON no Banco"
          className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setSaveDialogOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveToFirestoreLibrary(e)}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Salvar Documento Word JSON no Banco
              </span>
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Nome do arquivo (.json)</span>
                <input
                  type="text"
                  required
                  value={saveFileNameInput}
                  onChange={(e) => setSaveFileNameInput(e.target.value)}
                  className="w-full h-9 px-3 font-mono text-xs border border-slate-300 rounded-lg"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Descrição</span>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.JSON_DESC_MAX}
                  value={saveDescriptionInput}
                  onChange={(e) => setSaveDescriptionInput(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savePublishPublic}
                  onChange={(e) => setSavePublishPublic(e.target.checked)}
                  className="w-4 h-4 accent-[#185abd]"
                />
                <span className="text-slate-700">
                  Disponibilizar para leitura na Biblioteca de usuários logados
                </span>
              </label>
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingToFirestore}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded-lg hover:bg-[#144ba0] disabled:opacity-60 cursor-pointer"
              >
                {savingToFirestore ? 'Salvando...' : 'Salvar no Firestore'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

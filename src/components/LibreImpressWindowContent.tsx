import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  Download,
  FilePlus2,
  Italic,
  Maximize2,
  Play,
  Plus,
  Presentation,
  Square,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { exportBlobWithSaveDialog } from '../utils/fileDownload';

const STORAGE_KEY = 'wazzima_libre_impress_deck_v1';

interface ImpressElement {
  id: string;
  kind: 'text' | 'rect' | 'ellipse';
  x: number; // percent 0..100
  y: number; // percent 0..100
  w: number; // percent
  h: number; // percent
  text: string;
  fontSize: number; // px relative to 960x540
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color: string;
  fill?: string;
}

interface ImpressSlide {
  id: string;
  bg: string;
  notes: string;
  transition: 'none' | 'fade';
  elements: ImpressElement[];
}

interface ImpressDeckV1 {
  schema: 'wazzima-impress-json/v1';
  title: string;
  themeId: string;
  slides: ImpressSlide[];
}

const THEMES: Array<{ id: string; name: string; bg: string; titleColor: string; bodyColor: string; accent: string }> = [
  { id: 'alizarin', name: 'LibreOffice Claro', bg: '#ffffff', titleColor: '#0f172a', bodyColor: '#334155', accent: '#d04a02' },
  { id: 'midnight', name: 'Ardósia Escuro', bg: '#0f172a', titleColor: '#f8fafc', bodyColor: '#cbd5e1', accent: '#38bdf8' },
  { id: 'focus', name: 'Azul Institucional', bg: '#f1f5f9', titleColor: '#1e3a8a', bodyColor: '#334155', accent: '#185abd' },
  { id: 'nature', name: 'Verde Botânico', bg: '#f7faf7', titleColor: '#14532d', bodyColor: '#365314', accent: '#16a34a' },
  { id: 'sand', name: 'Editorial Areia', bg: '#faf7f2', titleColor: '#292524', bodyColor: '#57534e', accent: '#b45309' },
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function createSlideFromLayout(layout: 'title' | 'content' | 'two-col' | 'blank', theme = THEMES[0]): ImpressSlide {
  const id = makeId('sl');
  if (layout === 'blank') {
    return { id, bg: theme.bg, notes: '', transition: 'fade', elements: [] };
  }
  if (layout === 'title') {
    return {
      id,
      bg: theme.bg,
      notes: 'Notas do apresentador para o slide de abertura.',
      transition: 'fade',
      elements: [
        { id: makeId('el'), kind: 'rect', x: 6, y: 18, w: 1.4, h: 48, text: '', fontSize: 16, color: theme.accent, fill: theme.accent },
        { id: makeId('el'), kind: 'text', x: 10, y: 24, w: 80, h: 20, text: 'Título da Apresentação', fontSize: 44, bold: true, align: 'left', color: theme.titleColor },
        { id: makeId('el'), kind: 'text', x: 10, y: 48, w: 72, h: 16, text: 'Subtítulo ou contexto do projeto · WazzimaGiygg', fontSize: 22, align: 'left', color: theme.bodyColor },
      ],
    };
  }
  if (layout === 'two-col') {
    return {
      id,
      bg: theme.bg,
      notes: '',
      transition: 'fade',
      elements: [
        { id: makeId('el'), kind: 'text', x: 6, y: 8, w: 88, h: 12, text: 'Comparativo em Duas Colunas', fontSize: 32, bold: true, align: 'left', color: theme.titleColor },
        { id: makeId('el'), kind: 'text', x: 6, y: 26, w: 41, h: 56, text: '• Primeiro tópico\n• Detalhe complementar\n• Resultado esperado', fontSize: 20, align: 'left', color: theme.bodyColor },
        { id: makeId('el'), kind: 'text', x: 52, y: 26, w: 42, h: 56, text: '• Segundo tópico\n• Evidência prática\n• Próximo passo', fontSize: 20, align: 'left', color: theme.bodyColor },
      ],
    };
  }
  return {
    id,
    bg: theme.bg,
    notes: '',
    transition: 'fade',
    elements: [
      { id: makeId('el'), kind: 'text', x: 6, y: 8, w: 88, h: 12, text: 'Título do Slide', fontSize: 32, bold: true, align: 'left', color: theme.titleColor },
      { id: makeId('el'), kind: 'text', x: 6, y: 26, w: 88, h: 56, text: '• Adicione seus pontos principais aqui\n• Dê duplo clique para editar qualquer bloco de texto\n• Arraste para reposicionar no slide', fontSize: 22, align: 'left', color: theme.bodyColor },
    ],
  };
}

function createDefaultDeck(): ImpressDeckV1 {
  const theme = THEMES[0];
  return {
    schema: 'wazzima-impress-json/v1',
    title: 'Apresentacao_Impress',
    themeId: theme.id,
    slides: [createSlideFromLayout('title', theme), createSlideFromLayout('content', theme)],
  };
}

export const LibreImpressWindowContent: React.FC = () => {
  const [deck, setDeck] = useState<ImpressDeckV1>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ImpressDeckV1;
        if (parsed?.schema === 'wazzima-impress-json/v1' && parsed.slides?.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return createDefaultDeck();
  });

  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [editingElId, setEditingElId] = useState<string | null>(null);
  const [isPresenting, setIsPresenting] = useState<boolean>(false);
  const [presentIdx, setPresentIdx] = useState<number>(0);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(deck));
    } catch {
      // ignore
    }
  }, [deck]);

  const currentTheme = useMemo(
    () => THEMES.find((t) => t.id === deck.themeId) || THEMES[0],
    [deck.themeId]
  );

  const activeSlide = deck.slides[Math.min(activeSlideIdx, deck.slides.length - 1)] || deck.slides[0];
  const selectedEl = activeSlide.elements.find((e) => e.id === selectedElId) || null;

  const updateSlide = useCallback(
    (updater: (sl: ImpressSlide) => ImpressSlide) => {
      setDeck((prev) => ({
        ...prev,
        slides: prev.slides.map((sl, idx) => (idx === activeSlideIdx ? updater(sl) : sl)),
      }));
    },
    [activeSlideIdx]
  );

  const updateElement = useCallback(
    (elId: string, patch: Partial<ImpressElement>) => {
      updateSlide((sl) => ({
        ...sl,
        elements: sl.elements.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
      }));
    },
    [updateSlide]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const box = canvasRef.current?.getBoundingClientRect();
      if (!drag || !box) return;
      const dxPct = ((e.clientX - drag.startX) / box.width) * 100;
      const dyPct = ((e.clientY - drag.startY) / box.height) * 100;
      updateElement(drag.id, {
        x: Math.max(0, Math.min(95, Math.round((drag.origX + dxPct) * 2) / 2)),
        y: Math.max(0, Math.min(95, Math.round((drag.origY + dyPct) * 2) / 2)),
      });
    },
    [updateElement]
  );

  useEffect(() => {
    if (!isPresenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPresenting(false);
      else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setPresentIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setPresentIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deck.slides.length, isPresenting]);

  const applyThemeToDeck = (themeId: string) => {
    const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
    setDeck((prev) => ({
      ...prev,
      themeId: theme.id,
      slides: prev.slides.map((sl) => ({
        ...sl,
        bg: theme.bg,
        elements: sl.elements.map((el) =>
          el.kind === 'text'
            ? { ...el, color: el.fontSize >= 28 ? theme.titleColor : theme.bodyColor }
            : { ...el, fill: theme.accent, color: theme.accent }
        ),
      })),
    }));
  };

  const addElement = (kind: ImpressElement['kind']) => {
    const newEl: ImpressElement =
      kind === 'text'
        ? { id: makeId('el'), kind: 'text', x: 18, y: 38, w: 50, h: 16, text: 'Novo texto', fontSize: 22, align: 'left', color: currentTheme.bodyColor }
        : { id: makeId('el'), kind, x: 35, y: 35, w: 22, h: 24, text: '', fontSize: 16, color: '#ffffff', fill: currentTheme.accent };
    updateSlide((sl) => ({ ...sl, elements: [...sl.elements, newEl] }));
    setSelectedElId(newEl.id);
  };

  const handleExportJson = async () => {
    const blob = new Blob([JSON.stringify(deck, null, 2)], { type: 'application/json;charset=utf-8' });
    await exportBlobWithSaveDialog(blob, `${deck.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'impress'}.json`, {
      mimeType: 'application/json',
      description: 'Apresentação Impress JSON',
      extensions: ['.json'],
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as ImpressDeckV1;
      if (parsed?.schema === 'wazzima-impress-json/v1' && parsed.slides?.length > 0) {
        setDeck(parsed);
        setActiveSlideIdx(0);
      }
    } catch {
      // ignore invalid file
    }
  };

  const moveSlide = (dir: -1 | 1) => {
    const target = activeSlideIdx + dir;
    if (target < 0 || target >= deck.slides.length) return;
    setDeck((prev) => {
      const copy = [...prev.slides];
      const [item] = copy.splice(activeSlideIdx, 1);
      copy.splice(target, 0, item);
      return { ...prev, slides: copy };
    });
    setActiveSlideIdx(target);
  };

  return (
    <div className="bg-[#e8edf2] border border-slate-300 rounded-xl flex flex-col min-h-[620px] h-full overflow-hidden text-slate-900 select-none">
      <input ref={fileInputRef} type="file" accept=".json" onChange={(e) => void handleImportJson(e)} className="hidden" />

      {/* Header */}
      <div className="bg-[#f3f5f8] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded bg-[#d04a02] text-white flex items-center justify-center shrink-0">
            <Presentation className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={deck.title}
            onChange={(e) => setDeck((p) => ({ ...p, title: e.target.value }))}
            className="w-full max-w-xs bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-semibold"
            aria-label="Título da apresentação"
          />
          <span className="hidden md:inline text-[11px] text-slate-500">Impress</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPresentIdx(activeSlideIdx);
              setIsPresenting(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[#d04a02] text-white rounded hover:bg-[#b54002] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Apresentar</span>
          </button>
          <button type="button" onClick={() => setDeck(createDefaultDeck())} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Modelo</span>
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Abrir</span>
          </button>
          <button type="button" onClick={() => void handleExportJson()} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-[#f8fafc] border-b border-slate-300 px-2.5 py-1 flex flex-wrap items-center gap-1.5 text-xs shrink-0">
        <button
          type="button"
          onClick={() => {
            const sl = createSlideFromLayout('content', currentTheme);
            setDeck((p) => ({ ...p, slides: [...p.slides, sl] }));
            setActiveSlideIdx(deck.slides.length);
          }}
          className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#d04a02]" />
          <span>Novo slide</span>
        </button>
        <button type="button" onClick={() => addElement('text')} className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-200 rounded cursor-pointer">
          <Type className="w-3.5 h-3.5" />
          <span>Texto</span>
        </button>
        <button type="button" onClick={() => addElement('rect')} className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-200 rounded cursor-pointer">
          <Square className="w-3.5 h-3.5" />
          <span>Forma</span>
        </button>
        <button type="button" onClick={() => addElement('ellipse')} className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-200 rounded cursor-pointer">
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Elipse</span>
        </button>
        {selectedEl && (
          <>
            <span className="w-px h-5 bg-slate-300 mx-0.5" />
            <button type="button" onClick={() => updateElement(selectedEl.id, { bold: !selectedEl.bold })} className={`p-1.5 rounded cursor-pointer ${selectedEl.bold ? 'bg-orange-200' : 'hover:bg-slate-200'}`}>
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => updateElement(selectedEl.id, { italic: !selectedEl.italic })} className={`p-1.5 rounded cursor-pointer ${selectedEl.italic ? 'bg-orange-200' : 'hover:bg-slate-200'}`}>
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => updateElement(selectedEl.id, { align: 'left' })} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer"><AlignLeft className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => updateElement(selectedEl.id, { align: 'center' })} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer"><AlignCenter className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => updateElement(selectedEl.id, { align: 'right' })} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer"><AlignRight className="w-3.5 h-3.5" /></button>
            <input
              type="number"
              min={10}
              max={96}
              value={selectedEl.fontSize}
              onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) })}
              className="w-14 h-7 px-1.5 bg-white border border-slate-300 rounded font-mono"
              aria-label="Tamanho da fonte"
            />
            <input
              type="color"
              value={selectedEl.kind === 'text' ? selectedEl.color : selectedEl.fill || '#d04a02'}
              onChange={(e) =>
                updateElement(
                  selectedEl.id,
                  selectedEl.kind === 'text' ? { color: e.target.value } : { fill: e.target.value }
                )
              }
              className="w-7 h-7 border border-slate-300 rounded cursor-pointer"
              title="Cor"
            />
            <button
              type="button"
              onClick={() => {
                updateSlide((sl) => ({ ...sl, elements: sl.elements.filter((el) => el.id !== selectedEl.id) }));
                setSelectedElId(null);
              }}
              className="p-1.5 rounded text-rose-700 hover:bg-rose-50 cursor-pointer"
              title="Remover elemento"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Slide Sorter */}
        <aside className="w-44 bg-[#f3f5f8] border-r border-slate-300 p-2 flex flex-col gap-2 overflow-y-auto shrink-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 px-1">
            <span>Slides ({deck.slides.length})</span>
            <div className="flex items-center gap-0.5">
              <button type="button" onClick={() => moveSlide(-1)} className="p-0.5 hover:bg-slate-200 rounded cursor-pointer" title="Mover acima"><ArrowUp className="w-3 h-3" /></button>
              <button type="button" onClick={() => moveSlide(1)} className="p-0.5 hover:bg-slate-200 rounded cursor-pointer" title="Mover abaixo"><ArrowDown className="w-3 h-3" /></button>
              <button
                type="button"
                onClick={() => {
                  const clone: ImpressSlide = {
                    ...activeSlide,
                    id: makeId('sl'),
                    elements: activeSlide.elements.map((e) => ({ ...e, id: makeId('el') })),
                  };
                  setDeck((p) => {
                    const next = [...p.slides];
                    next.splice(activeSlideIdx + 1, 0, clone);
                    return { ...p, slides: next };
                  });
                  setActiveSlideIdx(activeSlideIdx + 1);
                }}
                className="p-0.5 hover:bg-slate-200 rounded cursor-pointer"
                title="Duplicar slide"
              >
                <Copy className="w-3 h-3" />
              </button>
              {deck.slides.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setDeck((p) => ({ ...p, slides: p.slides.filter((_, i) => i !== activeSlideIdx) }));
                    setActiveSlideIdx(Math.max(0, activeSlideIdx - 1));
                  }}
                  className="p-0.5 hover:bg-rose-100 text-rose-700 rounded cursor-pointer"
                  title="Excluir slide"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {deck.slides.map((sl, i) => (
            <button
              key={sl.id}
              type="button"
              onClick={() => {
                setActiveSlideIdx(i);
                setSelectedElId(null);
              }}
              className={`w-full text-left rounded p-1 border cursor-pointer ${
                i === activeSlideIdx ? 'border-[#d04a02] bg-orange-50' : 'border-slate-300 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="text-[10px] font-mono text-slate-500 mb-0.5">{i + 1}</div>
              <div style={{ backgroundColor: sl.bg }} className="aspect-video w-full rounded-sm border border-slate-200 relative overflow-hidden">
                {sl.elements.map((el) => (
                  <div
                    key={el.id}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      backgroundColor: el.kind !== 'text' ? el.fill : undefined,
                      borderRadius: el.kind === 'ellipse' ? '9999px' : undefined,
                      color: el.color,
                    }}
                    className="absolute text-[4px] leading-tight overflow-hidden whitespace-pre-wrap"
                  >
                    {el.kind === 'text' ? el.text : ''}
                  </div>
                ))}
              </div>
            </button>
          ))}
        </aside>

        {/* Center Slide Canvas */}
        <div className="flex-1 flex flex-col bg-[#cfd6de] overflow-hidden">
          <div
            className="flex-1 p-4 sm:p-6 flex items-center justify-center overflow-auto"
            onClick={() => {
              setSelectedElId(null);
              setEditingElId(null);
            }}
          >
            <div
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              style={{ backgroundColor: activeSlide.bg }}
              className="w-full max-w-[820px] aspect-video shadow-md border border-slate-300 relative overflow-hidden"
            >
              {activeSlide.elements.map((el) => {
                const isSel = selectedElId === el.id;
                const isEdit = editingElId === el.id;
                return (
                  <div
                    key={el.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (el.kind === 'text') setEditingElId(el.id);
                    }}
                    onPointerDown={(e) => {
                      if (isEdit) return;
                      e.stopPropagation();
                      setSelectedElId(el.id);
                      dragRef.current = {
                        id: el.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: el.x,
                        origY: el.y,
                      };
                    }}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      color: el.color,
                      backgroundColor: el.kind !== 'text' ? el.fill : undefined,
                      borderRadius: el.kind === 'ellipse' ? '9999px' : undefined,
                      fontSize: `${Math.max(10, Math.round(el.fontSize * 0.8))}px`,
                      fontWeight: el.bold ? 700 : 400,
                      fontStyle: el.italic ? 'italic' : 'normal',
                      textAlign: el.align || 'left',
                    }}
                    className={`absolute cursor-move whitespace-pre-wrap leading-snug ${
                      isSel ? 'ring-2 ring-[#d04a02] ring-offset-1' : 'hover:ring-1 hover:ring-slate-400'
                    }`}
                  >
                    {el.kind === 'text' && isEdit ? (
                      <textarea
                        autoFocus
                        value={el.text}
                        onChange={(e) => updateElement(el.id, { text: e.target.value })}
                        onBlur={() => setEditingElId(null)}
                        className="w-full h-full bg-white/90 text-slate-900 outline-none resize-none p-0.5 text-inherit font-inherit"
                      />
                    ) : el.kind === 'text' ? (
                      el.text
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Speaker Notes */}
          <div className="bg-[#f8fafc] border-t border-slate-300 px-3 py-1.5 shrink-0">
            <input
              type="text"
              value={activeSlide.notes}
              onChange={(e) => updateSlide((sl) => ({ ...sl, notes: e.target.value }))}
              placeholder="Notas do apresentador para este slide..."
              className="w-full h-7 px-2 bg-white border border-slate-300 rounded text-xs select-text"
            />
          </div>
        </div>

        {/* Right Theme & Layout Inspector */}
        <aside className="w-52 bg-[#f3f5f8] border-l border-slate-300 p-3 space-y-4 overflow-y-auto shrink-0 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-slate-700">Temas</p>
            <div className="space-y-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyThemeToDeck(t.id)}
                  className={`w-full flex items-center gap-2 p-1.5 rounded border text-left cursor-pointer ${
                    deck.themeId === t.id ? 'border-[#d04a02] bg-orange-50' : 'border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span style={{ backgroundColor: t.bg, borderColor: t.accent }} className="w-6 h-4 rounded-sm border-2 shrink-0" />
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-200">
            <p className="font-semibold text-slate-700">Inserir layout</p>
            {(
              [
                ['title', 'Slide de Título'],
                ['content', 'Título e Conteúdo'],
                ['two-col', 'Duas Colunas'],
                ['blank', 'Em Branco'],
              ] as const
            ).map(([layout, label]) => (
              <button
                key={layout}
                type="button"
                onClick={() => {
                  const sl = createSlideFromLayout(layout, currentTheme);
                  setDeck((p) => ({ ...p, slides: [...p.slides, sl] }));
                  setActiveSlideIdx(deck.slides.length);
                }}
                className="w-full py-1.5 px-2 bg-white border border-slate-300 rounded hover:bg-slate-50 text-left cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </aside>
      </div>

      {/* Fullscreen Slideshow Overlay */}
      {isPresenting && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950 flex flex-col items-center justify-center p-4"
          onClick={() => setPresentIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
        >
          {(() => {
            const sl = deck.slides[presentIdx] || deck.slides[0];
            return (
              <div
                style={{ backgroundColor: sl.bg }}
                className="w-full max-w-6xl aspect-video relative overflow-hidden shadow-2xl"
              >
                {sl.elements.map((el) => (
                  <div
                    key={el.id}
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      color: el.color,
                      backgroundColor: el.kind !== 'text' ? el.fill : undefined,
                      borderRadius: el.kind === 'ellipse' ? '9999px' : undefined,
                      fontSize: `clamp(14px, ${(el.fontSize / 12).toFixed(2)}vw, ${el.fontSize * 1.4}px)`,
                      fontWeight: el.bold ? 700 : 400,
                      fontStyle: el.italic ? 'italic' : 'normal',
                      textAlign: el.align || 'left',
                    }}
                    className="absolute whitespace-pre-wrap leading-snug"
                  >
                    {el.kind === 'text' ? el.text : null}
                  </div>
                ))}
              </div>
            );
          })()}

          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-4 flex items-center gap-3 text-xs text-slate-200 font-mono"
          >
            <button
              type="button"
              onClick={() => setPresentIdx((i) => Math.max(0, i - 1))}
              className="px-3 py-1 bg-slate-800 rounded hover:bg-slate-700 cursor-pointer"
            >
              Anterior
            </button>
            <span>
              {presentIdx + 1} / {deck.slides.length}
            </span>
            <button
              type="button"
              onClick={() => setPresentIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
              className="px-3 py-1 bg-slate-800 rounded hover:bg-slate-700 cursor-pointer"
            >
              Próximo
            </button>
            <button
              type="button"
              onClick={() => setIsPresenting(false)}
              className="inline-flex items-center gap-1 px-3 py-1 bg-rose-600 rounded hover:bg-rose-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Sair (Esc)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

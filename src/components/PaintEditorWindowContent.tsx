import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Braces,
  Check,
  Circle,
  CloudUpload,
  Copy,
  Download,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  PaintBucket,
  Paintbrush,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Sparkles,
  Square,
  Stamp,
  SunMedium,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Wand2,
  Wind,
  X,
  ZoomIn,
  ZoomOut,
  BoxSelect,
  Lasso,
  Blend,
  Combine,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, JsonFileRecord } from '../types';
import { computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';
import { dataUrlToBlob, exportBlobWithSaveDialog } from '../utils/fileDownload';
import { encodeImageDataToGifBlob } from '../utils/gifEncoder';
import {
  applyDodgeBurnDab,
  applyGimpFilterToImageData,
  blendModeToCompositeOp,
  computeFuzzySelectionBounds,
  computeImageHistogram,
  DEFAULT_FILTER_PARAMS,
  drawAirbrushDab,
  drawGradientOnContext,
  drawSoftBrushDab,
  GIMP_BLEND_MODES,
  GimpBlendMode,
  GimpFilterKind,
  GimpFilterParams,
  HistogramData,
} from '../utils/gimpFilters';
import {
  createEmptyPaintProject,
  drawOperationOnContext,
  floodFillCanvasContext,
  isWazzimaPaintPayload,
  MS_PAINT_PALETTE,
  normalizePaintFileName,
  PAINT_CANVAS_PRESETS,
  PaintOperation,
  PaintShapeFillMode,
  parseImportedPaintJson,
  renderPaintProjectToCanvas,
  sanitizePaintHexColor,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WazzimaPaintProjectV1,
} from '../utils/paintProject';
import { GimpFilterDialog } from './GimpFilterDialog';

interface PaintEditorWindowContentProps {
  isAdmin: boolean;
  authorName: string;
  jsonFiles: JsonFileRecord[];
  incomingProjectSignal?: { project: WazzimaPaintProjectV1; seq: number } | null;
  onSaveJsonFile?: (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => Promise<void>;
}

type GimpToolId =
  | 'select'
  | 'ellipse-select'
  | 'fuzzy-select'
  | 'pencil'
  | 'brush'
  | 'airbrush'
  | 'eraser'
  | 'fill'
  | 'gradient'
  | 'clone'
  | 'dodge-burn'
  | 'eyedropper'
  | 'text'
  | 'line'
  | 'rect'
  | 'ellipse';

type DockTab = 'layers' | 'histogram' | 'history' | 'json';
type TopMenuId =
  | 'file'
  | 'edit'
  | 'select'
  | 'image'
  | 'layer'
  | 'colors'
  | 'filters'
  | 'view'
  | null;

interface GimpLayerMeta {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..100
  blendMode: GimpBlendMode;
  thumbUrl: string;
}

interface LayerHistorySnapshot {
  meta: GimpLayerMeta;
  imageData: ImageData;
}

interface HistoryEntry {
  label: string;
  timestamp: string;
  width: number;
  height: number;
  activeLayerId: string;
  layers: LayerHistorySnapshot[];
  operations: PaintOperation[];
  hadRasterSnapshot: boolean;
}

interface SelectionState {
  kind: 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
}

const TOOL_GROUPS: Array<{
  title: string;
  tools: Array<{
    id: GimpToolId;
    label: string;
    shortcut: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    title: 'Seleção',
    tools: [
      { id: 'select', label: 'Seleção Retangular', shortcut: 'R', hint: 'Selecionar e mover área retangular', icon: BoxSelect },
      { id: 'ellipse-select', label: 'Seleção Elíptica', shortcut: 'E', hint: 'Selecionar área circular/elíptica', icon: Lasso },
      { id: 'fuzzy-select', label: 'Varinha Mágica', shortcut: 'U', hint: 'Selecionar região por similaridade de cor', icon: Wand2 },
    ],
  },
  {
    title: 'Pintura',
    tools: [
      { id: 'pencil', label: 'Lápis', shortcut: 'N', hint: 'Traço rígido pixel a pixel', icon: Pencil },
      { id: 'brush', label: 'Pincel', shortcut: 'P', hint: 'Pincel suave com dureza e opacidade', icon: Paintbrush },
      { id: 'airbrush', label: 'Aerógrafo', shortcut: 'A', hint: 'Pulverização suave (spray)', icon: Wind },
      { id: 'eraser', label: 'Borracha', shortcut: 'Shift+E', hint: 'Apaga revelando transparência', icon: Eraser },
      { id: 'fill', label: 'Balde de Tinta', shortcut: 'Shift+B', hint: 'Preenchimento contínuo com tolerância', icon: PaintBucket },
      { id: 'gradient', label: 'Gradiente', shortcut: 'G', hint: 'Degradê linear ou radial (Frente → Fundo)', icon: Blend },
      { id: 'clone', label: 'Clonar', shortcut: 'C', hint: 'Alt+Clique para definir origem e clonar pixels', icon: Stamp },
      { id: 'dodge-burn', label: 'Clarear / Escurecer', shortcut: 'Shift+D', hint: 'Ajusta exposição local sob o cursor', icon: SunMedium },
    ],
  },
  {
    title: 'Formas & Cor',
    tools: [
      { id: 'eyedropper', label: 'Conta-gotas', shortcut: 'O', hint: 'Capturar cor da imagem', icon: Pipette },
      { id: 'text', label: 'Texto', shortcut: 'T', hint: 'Inserir texto na camada ativa', icon: Type },
      { id: 'line', label: 'Linha', shortcut: 'L', hint: 'Linha reta (Shift = 45°)', icon: Minus },
      { id: 'rect', label: 'Retângulo', shortcut: 'Shift+R', hint: 'Retângulo ou quadrado (Shift)', icon: Square },
      { id: 'ellipse', label: 'Elipse', shortcut: 'Shift+O', hint: 'Elipse ou círculo (Shift)', icon: Circle },
    ],
  },
];

const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);
const PAINT_FONTS = ['Arial', 'Calibri', 'Georgia', 'Courier New', 'Verdana', 'Impact'] as const;
const ZOOM_STEPS = [50, 75, 100, 125, 150, 200, 300, 400] as const;
const MAX_HISTORY_ENTRIES = 18;

const INTERACTIVE_FILTERS = new Set<GimpFilterKind>([
  'brightness-contrast',
  'hue-saturation',
  'threshold',
  'posterize',
  'blur',
  'sharpen',
  'pixelate',
  'noise',
  'vignette',
]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function normalizeRect(x1: number, y1: number, x2: number, y2: number) {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

function createLayerCanvas(width: number, height: number, fillHex?: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  if (fillHex) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = fillHex;
      ctx.fillRect(0, 0, width, height);
    }
  }
  return c;
}

function renderLayerThumb(canvas: HTMLCanvasElement): string {
  try {
    const thumb = document.createElement('canvas');
    thumb.width = 40;
    thumb.height = 28;
    const tctx = thumb.getContext('2d');
    if (!tctx) return '';
    const scale = Math.min(40 / Math.max(1, canvas.width), 28 / Math.max(1, canvas.height));
    const dw = Math.max(1, canvas.width * scale);
    const dh = Math.max(1, canvas.height * scale);
    tctx.drawImage(canvas, (40 - dw) / 2, (28 - dh) / 2, dw, dh);
    return thumb.toDataURL('image/png');
  } catch {
    return '';
  }
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const PaintEditorWindowContent: React.FC<PaintEditorWindowContentProps> = ({
  isAdmin,
  authorName,
  jsonFiles,
  incomingProjectSignal,
  onSaveJsonFile,
}) => {
  const initialProject = useMemo(() => createEmptyPaintProject(authorName, 800, 520), [authorName]);

  const [projectMeta, setProjectMeta] = useState({
    id: initialProject.id,
    title: initialProject.title,
    author: initialProject.author,
    width: initialProject.width,
    height: initialProject.height,
    backgroundColor: initialProject.backgroundColor,
    createdAtIso: initialProject.createdAtIso,
  });

  // Layers (stored bottom-to-top internally)
  const [layers, setLayers] = useState<GimpLayerMeta[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');

  // Tools & Options
  const [activeTool, setActiveTool] = useState<GimpToolId>('brush');
  const [brushSize, setBrushSize] = useState<number>(10);
  const [brushOpacity, setBrushOpacity] = useState<number>(100);
  const [brushHardness, setBrushHardness] = useState<number>(65);
  const [fillTolerance, setFillTolerance] = useState<number>(28);
  const [shapeFillMode, setShapeFillMode] = useState<PaintShapeFillMode>('outline');
  const [gradientType, setGradientType] = useState<'linear' | 'radial'>('linear');
  const [dodgeMode, setDodgeMode] = useState<'dodge' | 'burn'>('dodge');

  // Foreground / Background colors (GIMP classic)
  const [fgColor, setFgColor] = useState<string>('#000000');
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [activeColorSlot, setActiveColorSlot] = useState<'fg' | 'bg'>('fg');

  // Text Options
  const [textFontFamily, setTextFontFamily] = useState<string>('Arial');
  const [textFontSize, setTextFontSize] = useState<number>(28);
  const [textBold, setTextBold] = useState<boolean>(false);

  // Clone source point
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);

  // View Options
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [showRulers, setShowRulers] = useState<boolean>(true);
  const [showRightDock, setShowRightDock] = useState<boolean>(true);
  const [activeDockTab, setActiveDockTab] = useState<DockTab>('layers');
  const [openTopMenu, setOpenTopMenu] = useState<TopMenuId>(null);
  const [showPaletteStrip, setShowPaletteStrip] = useState<boolean>(true);

  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [activeSelection, setActiveSelection] = useState<SelectionState | null>(null);
  const [textOverlay, setTextOverlay] = useState<{ x: number; y: number; value: string } | null>(null);

  // Histogram
  const [histogram, setHistogram] = useState<HistogramData | null>(null);

  // History UI mirror
  const [historyItems, setHistoryItems] = useState<Array<{ label: string; timestamp: string }>>([]);
  const [historyIdxState, setHistoryIdxState] = useState<number>(0);
  const [opsVersion, setOpsVersion] = useState<number>(0);

  // Dialogs & Modals
  const [filterDialog, setFilterDialog] = useState<{
    kind: GimpFilterKind;
    source: ImageData;
    bounds: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [resizeModalOpen, setResizeModalOpen] = useState<boolean>(false);
  const [resizeWInput, setResizeWInput] = useState<number>(800);
  const [resizeHInput, setResizeHInput] = useState<number>(520);
  const [resizeStretch, setResizeStretch] = useState<boolean>(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState<boolean>(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
  const [saveFileNameInput, setSaveFileNameInput] = useState<string>('');
  const [saveDescriptionInput, setSaveDescriptionInput] = useState<string>('');
  const [savePublishPublic, setSavePublishPublic] = useState<boolean>(true);
  const [savingToFirestore, setSavingToFirestore] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ text: string; tone: 'ok' | 'error' | 'info' } | null>(null);

  // Refs
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importAsLayerInputRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);

  const layerCanvasesRef = useRef<Record<string, HTMLCanvasElement>>({});
  const layersRef = useRef<GimpLayerMeta[]>([]);
  layersRef.current = layers;
  const activeLayerIdRef = useRef<string>('');
  activeLayerIdRef.current = activeLayerId;
  const projectMetaRef = useRef(projectMeta);
  projectMetaRef.current = projectMeta;

  const operationsRef = useRef<PaintOperation[]>([]);
  const hasRasterBaselineRef = useRef<boolean>(false);
  const historyRef = useRef<HistoryEntry[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const clipboardRef = useRef<HTMLCanvasElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const lastIncomingSeqRef = useRef<number>(0);

  const drawSessionRef = useRef<
    | {
        mode: 'stroke';
        tool: 'pencil' | 'brush' | 'airbrush' | 'eraser' | 'dodge-burn' | 'clone';
        color: string;
        size: number;
        opacity: number;
        hardness: number;
        points: Array<[number, number]>;
        cloneOrigin?: { x: number; y: number };
        cloneStart?: { x: number; y: number };
        cloneBuffer?: HTMLCanvasElement;
      }
    | {
        mode: 'shape';
        tool: 'line' | 'rect' | 'ellipse' | 'gradient';
        color: string;
        fillColor: string;
        size: number;
        fillMode: PaintShapeFillMode;
        gradientType: 'linear' | 'radial';
        opacity: number;
        startX: number;
        startY: number;
        currX: number;
        currY: number;
        shiftKey: boolean;
      }
    | {
        mode: 'select-new';
        kind: 'rect' | 'ellipse';
        startX: number;
        startY: number;
        currX: number;
        currY: number;
      }
    | {
        mode: 'select-move';
        origSel: SelectionState;
        offsetX: number;
        offsetY: number;
        currX: number;
        currY: number;
        floatingCanvas: HTMLCanvasElement;
      }
    | null
  >(null);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) ?? null,
    [activeLayerId, layers]
  );

  const showNotice = useCallback((text: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    setStatusNotice({ text, tone });
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Close top menus when clicking outside
  useEffect(() => {
    if (!openTopMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuBarRef.current && menuBarRef.current.contains(e.target as Node)) return;
      setOpenTopMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [openTopMenu]);

  const recompositeDisplay = useCallback((layersOverride?: GimpLayerMeta[]) => {
    const display = displayCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!display) return;
    const w = projectMetaRef.current.width;
    const h = projectMetaRef.current.height;
    if (display.width !== w || display.height !== h) {
      display.width = w;
      display.height = h;
    }
    if (preview && (preview.width !== w || preview.height !== h)) {
      preview.width = w;
      preview.height = h;
    }
    const ctx = display.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const list = layersOverride ?? layersRef.current;
    for (const layer of list) {
      if (!layer.visible) continue;
      const lc = layerCanvasesRef.current[layer.id];
      if (!lc) continue;
      ctx.save();
      ctx.globalAlpha = clamp(layer.opacity / 100, 0, 1);
      ctx.globalCompositeOperation = blendModeToCompositeOp(layer.blendMode);
      ctx.drawImage(lc, 0, 0);
      ctx.restore();
    }
  }, []);

  const refreshHistogram = useCallback(() => {
    const display = displayCanvasRef.current;
    if (!display || display.width <= 0 || display.height <= 0) return;
    const ctx = display.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    try {
      const data = ctx.getImageData(0, 0, display.width, display.height);
      setHistogram(computeImageHistogram(data, 64));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    recompositeDisplay(layers);
    if (activeDockTab === 'histogram') {
      refreshHistogram();
    }
  }, [activeDockTab, layers, recompositeDisplay, refreshHistogram]);

  const syncThumbnails = useCallback((targetLayerId?: string) => {
    setLayers((prev) =>
      prev.map((l) => {
        if (targetLayerId && l.id !== targetLayerId) return l;
        const lc = layerCanvasesRef.current[l.id];
        return lc ? { ...l, thumbUrl: renderLayerThumb(lc) } : l;
      })
    );
  }, []);

  const syncHistoryState = useCallback(() => {
    setHistoryItems(historyRef.current.map((h) => ({ label: h.label, timestamp: h.timestamp })));
    setHistoryIdxState(historyIndexRef.current);
    setOpsVersion((v) => v + 1);
  }, []);

  const pushHistory = useCallback(
    (label: string, opToAppend?: PaintOperation, markRaster = false, nextLayersOverride?: GimpLayerMeta[]) => {
      if (opToAppend) {
        operationsRef.current = [...operationsRef.current, opToAppend];
      }
      if (markRaster) {
        hasRasterBaselineRef.current = true;
      }

      const layerList = nextLayersOverride ?? layersRef.current;
      const w = projectMetaRef.current.width;
      const h = projectMetaRef.current.height;
      const snapshots: LayerHistorySnapshot[] = [];

      for (const meta of layerList) {
        const lc = layerCanvasesRef.current[meta.id];
        if (!lc) continue;
        const lctx = lc.getContext('2d', { willReadFrequently: true });
        if (!lctx) continue;
        const thumbUrl = renderLayerThumb(lc);
        snapshots.push({
          meta: { ...meta, thumbUrl },
          imageData: lctx.getImageData(0, 0, lc.width, lc.height),
        });
      }

      const entry: HistoryEntry = {
        label,
        timestamp: nowTimeLabel(),
        width: w,
        height: h,
        activeLayerId: activeLayerIdRef.current,
        layers: snapshots,
        operations: [...operationsRef.current],
        hadRasterSnapshot: hasRasterBaselineRef.current,
      };

      const sliced = historyRef.current.slice(0, historyIndexRef.current + 1);
      sliced.push(entry);
      if (sliced.length > MAX_HISTORY_ENTRIES) {
        sliced.shift();
      }
      historyRef.current = sliced;
      historyIndexRef.current = sliced.length - 1;
      setLayers(snapshots.map((s) => s.meta));
      syncHistoryState();
      recompositeDisplay(snapshots.map((s) => s.meta));
      if (activeDockTab === 'histogram') refreshHistogram();
    },
    [activeDockTab, recompositeDisplay, refreshHistogram, syncHistoryState]
  );

  const jumpToHistoryIndex = useCallback(
    (targetIdx: number) => {
      const snap = historyRef.current[targetIdx];
      if (!snap) return;
      historyIndexRef.current = targetIdx;

      const nextCanvases: Record<string, HTMLCanvasElement> = {};
      const nextMetas: GimpLayerMeta[] = [];
      for (const ls of snap.layers) {
        const c = document.createElement('canvas');
        c.width = ls.imageData.width;
        c.height = ls.imageData.height;
        c.getContext('2d', { willReadFrequently: true })?.putImageData(ls.imageData, 0, 0);
        nextCanvases[ls.meta.id] = c;
        nextMetas.push({ ...ls.meta });
      }
      layerCanvasesRef.current = nextCanvases;
      operationsRef.current = [...snap.operations];
      hasRasterBaselineRef.current = snap.hadRasterSnapshot;

      const nextMeta = { ...projectMetaRef.current, width: snap.width, height: snap.height };
      projectMetaRef.current = nextMeta;
      setProjectMeta(nextMeta);
      layersRef.current = nextMetas;
      setLayers(nextMetas);

      const safeActive = nextMetas.some((m) => m.id === snap.activeLayerId)
        ? snap.activeLayerId
        : nextMetas[nextMetas.length - 1]?.id || '';
      activeLayerIdRef.current = safeActive;
      setActiveLayerId(safeActive);

      setActiveSelection(null);
      recompositeDisplay(nextMetas);
      syncHistoryState();
      if (activeDockTab === 'histogram') refreshHistogram();
    },
    [activeDockTab, recompositeDisplay, refreshHistogram, syncHistoryState]
  );

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    jumpToHistoryIndex(historyIndexRef.current - 1);
  }, [jumpToHistoryIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    jumpToHistoryIndex(historyIndexRef.current + 1);
  }, [jumpToHistoryIndex]);

  const clearPreviewCanvas = useCallback(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    preview.getContext('2d')?.clearRect(0, 0, preview.width, preview.height);
  }, []);

  // Animated Marching Ants Selection Border (authentic GIMP feel!)
  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const pctx = preview.getContext('2d');
    if (!pctx) return;

    if (!activeSelection || activeSelection.w < 2 || activeSelection.h < 2) {
      if (!drawSessionRef.current) pctx.clearRect(0, 0, preview.width, preview.height);
      return;
    }

    let offset = 0;
    const drawAnts = () => {
      if (drawSessionRef.current) return;
      pctx.clearRect(0, 0, preview.width, preview.height);
      const { x, y, w, h, kind } = activeSelection;
      pctx.save();
      pctx.lineWidth = 1;
      const strokeShape = () => {
        if (kind === 'ellipse') {
          pctx.beginPath();
          pctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          pctx.stroke();
        } else {
          pctx.strokeRect(x + 0.5, y + 0.5, w, h);
        }
      };
      pctx.setLineDash([5, 5]);
      pctx.strokeStyle = '#000000';
      pctx.lineDashOffset = -offset;
      strokeShape();
      pctx.strokeStyle = '#ffffff';
      pctx.lineDashOffset = -offset + 5;
      strokeShape();
      pctx.restore();
      offset = (offset + 1) % 10;
    };

    drawAnts();
    const timer = window.setInterval(drawAnts, 120);
    return () => window.clearInterval(timer);
  }, [activeSelection]);

  // Initial Canvas Mount (single background layer)
  useEffect(() => {
    const w = initialProject.width;
    const h = initialProject.height;
    const bgId = 'layer_bg';
    const bgCanvas = createLayerCanvas(w, h, '#ffffff');
    layerCanvasesRef.current = { [bgId]: bgCanvas };
    const bgMeta: GimpLayerMeta = {
      id: bgId,
      name: 'Plano de Fundo',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'normal',
      thumbUrl: renderLayerThumb(bgCanvas),
    };
    layersRef.current = [bgMeta];
    activeLayerIdRef.current = bgId;
    setLayers([bgMeta]);
    setActiveLayerId(bgId);
    operationsRef.current = [];
    hasRasterBaselineRef.current = false;
    historyRef.current = [];
    historyIndexRef.current = -1;
    pushHistory('Documento criado', undefined, false, [bgMeta]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadProjectOntoCanvas = useCallback(
    async (project: WazzimaPaintProjectV1, noticeText?: string) => {
      const safeW = clamp(Math.round(project.width || 800), 64, 2400);
      const safeH = clamp(Math.round(project.height || 520), 64, 1800);
      const bgId = `layer_bg_${Date.now().toString(36)}`;
      const bgCanvas = createLayerCanvas(safeW, safeH, '#ffffff');

      await renderPaintProjectToCanvas(bgCanvas, { ...project, width: safeW, height: safeH });

      const nextMeta = {
        id: project.id,
        title: project.title,
        author: project.author || authorName,
        width: bgCanvas.width,
        height: bgCanvas.height,
        backgroundColor: project.backgroundColor || '#ffffff',
        createdAtIso: project.createdAtIso,
      };
      projectMetaRef.current = nextMeta;
      setProjectMeta(nextMeta);

      layerCanvasesRef.current = { [bgId]: bgCanvas };
      const bgMeta: GimpLayerMeta = {
        id: bgId,
        name: 'Plano de Fundo',
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'normal',
        thumbUrl: renderLayerThumb(bgCanvas),
      };
      layersRef.current = [bgMeta];
      activeLayerIdRef.current = bgId;
      setLayers([bgMeta]);
      setActiveLayerId(bgId);
      setActiveSelection(null);
      setTextOverlay(null);
      clearPreviewCanvas();

      operationsRef.current = [...project.operations];
      hasRasterBaselineRef.current = Boolean(project.rasterSnapshotDataUrl);
      historyRef.current = [];
      historyIndexRef.current = -1;
      pushHistory(`Aberto: ${project.title}`, undefined, hasRasterBaselineRef.current, [bgMeta]);
      if (noticeText) showNotice(noticeText, 'ok');
    },
    [authorName, clearPreviewCanvas, pushHistory, showNotice]
  );

  useEffect(() => {
    if (!incomingProjectSignal) return;
    if (incomingProjectSignal.seq === lastIncomingSeqRef.current) return;
    lastIncomingSeqRef.current = incomingProjectSignal.seq;
    void loadProjectOntoCanvas(
      incomingProjectSignal.project,
      `Modelo "${incomingProjectSignal.project.title}" aberto no Editor.`
    );
  }, [incomingProjectSignal, loadProjectOntoCanvas]);

  // --- Layer Management ---
  const getActiveEditableLayer = useCallback((): { meta: GimpLayerMeta; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null => {
    const meta = layersRef.current.find((l) => l.id === activeLayerIdRef.current);
    if (!meta) return null;
    if (!meta.visible) {
      showNotice(`A camada "${meta.name}" está oculta. Ative o ícone de olho para editar.`, 'info');
      return null;
    }
    if (meta.locked) {
      showNotice(`A camada "${meta.name}" está bloqueada.`, 'info');
      return null;
    }
    const canvas = layerCanvasesRef.current[meta.id];
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return null;
    return { meta, canvas, ctx };
  }, [showNotice]);

  const handleAddLayer = useCallback(
    (nameOverride?: string, fillHex?: string, sourceCanvas?: HTMLCanvasElement) => {
      const w = projectMetaRef.current.width;
      const h = projectMetaRef.current.height;
      const id = `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const c = createLayerCanvas(w, h, fillHex);
      if (sourceCanvas) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const sx = Math.max(0, Math.round((w - sourceCanvas.width) / 2));
          const sy = Math.max(0, Math.round((h - sourceCanvas.height) / 2));
          ctx.drawImage(sourceCanvas, sx, sy);
        }
      }
      layerCanvasesRef.current[id] = c;
      const meta: GimpLayerMeta = {
        id,
        name: nameOverride || `Camada ${layersRef.current.length + 1}`,
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'normal',
        thumbUrl: renderLayerThumb(c),
      };
      const idx = layersRef.current.findIndex((l) => l.id === activeLayerIdRef.current);
      const next = [...layersRef.current];
      next.splice(idx >= 0 ? idx + 1 : next.length, 0, meta);
      layersRef.current = next;
      activeLayerIdRef.current = id;
      setActiveLayerId(id);
      pushHistory(`Nova camada: ${meta.name}`, undefined, true, next);
      showNotice(`Camada "${meta.name}" criada.`, 'info');
    },
    [pushHistory, showNotice]
  );

  const handleDuplicateLayer = useCallback(() => {
    const srcMeta = layersRef.current.find((l) => l.id === activeLayerIdRef.current);
    const srcCanvas = srcMeta ? layerCanvasesRef.current[srcMeta.id] : null;
    if (!srcMeta || !srcCanvas) return;
    const id = `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const copy = createLayerCanvas(srcCanvas.width, srcCanvas.height);
    copy.getContext('2d')?.drawImage(srcCanvas, 0, 0);
    layerCanvasesRef.current[id] = copy;
    const dupMeta: GimpLayerMeta = {
      ...srcMeta,
      id,
      name: `${srcMeta.name} (Cópia)`,
      thumbUrl: renderLayerThumb(copy),
    };
    const idx = layersRef.current.findIndex((l) => l.id === srcMeta.id);
    const next = [...layersRef.current];
    next.splice(idx + 1, 0, dupMeta);
    layersRef.current = next;
    activeLayerIdRef.current = id;
    setActiveLayerId(id);
    pushHistory(`Duplicar: ${srcMeta.name}`, undefined, true, next);
  }, [pushHistory]);

  const handleDeleteLayer = useCallback(
    (targetId?: string) => {
      const id = targetId ?? activeLayerIdRef.current;
      if (layersRef.current.length <= 1) {
        showNotice('A imagem precisa ter pelo menos uma camada.', 'info');
        return;
      }
      const idx = layersRef.current.findIndex((l) => l.id === id);
      if (idx < 0) return;
      const removed = layersRef.current[idx];
      const next = layersRef.current.filter((l) => l.id !== id);
      delete layerCanvasesRef.current[id];
      const nextActive = next[Math.max(0, idx - 1)].id;
      layersRef.current = next;
      activeLayerIdRef.current = nextActive;
      setActiveLayerId(nextActive);
      pushHistory(`Excluir camada: ${removed.name}`, undefined, true, next);
    },
    [pushHistory, showNotice]
  );

  const handleMergeDown = useCallback(() => {
    const idx = layersRef.current.findIndex((l) => l.id === activeLayerIdRef.current);
    if (idx <= 0) {
      showNotice('Não há camada abaixo para mesclar.', 'info');
      return;
    }
    const topMeta = layersRef.current[idx];
    const bottomMeta = layersRef.current[idx - 1];
    const topC = layerCanvasesRef.current[topMeta.id];
    const bottomC = layerCanvasesRef.current[bottomMeta.id];
    if (!topC || !bottomC) return;
    const bctx = bottomC.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;

    bctx.save();
    bctx.globalAlpha = clamp(topMeta.opacity / 100, 0, 1);
    bctx.globalCompositeOperation = blendModeToCompositeOp(topMeta.blendMode);
    bctx.drawImage(topC, 0, 0);
    bctx.restore();

    delete layerCanvasesRef.current[topMeta.id];
    const next = layersRef.current.filter((l) => l.id !== topMeta.id);
    layersRef.current = next;
    activeLayerIdRef.current = bottomMeta.id;
    setActiveLayerId(bottomMeta.id);
    pushHistory(`Mesclar abaixo (${topMeta.name})`, undefined, true, next);
  }, [pushHistory, showNotice]);

  const handleFlattenImage = useCallback(() => {
    const w = projectMetaRef.current.width;
    const h = projectMetaRef.current.height;
    const flat = createLayerCanvas(w, h, '#ffffff');
    const fctx = flat.getContext('2d', { willReadFrequently: true });
    if (!fctx) return;
    for (const l of layersRef.current) {
      if (!l.visible) continue;
      const lc = layerCanvasesRef.current[l.id];
      if (!lc) continue;
      fctx.save();
      fctx.globalAlpha = clamp(l.opacity / 100, 0, 1);
      fctx.globalCompositeOperation = blendModeToCompositeOp(l.blendMode);
      fctx.drawImage(lc, 0, 0);
      fctx.restore();
    }
    const flatId = `layer_flat_${Date.now().toString(36)}`;
    layerCanvasesRef.current = { [flatId]: flat };
    const flatMeta: GimpLayerMeta = {
      id: flatId,
      name: 'Imagem Achatada',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'normal',
      thumbUrl: renderLayerThumb(flat),
    };
    layersRef.current = [flatMeta];
    activeLayerIdRef.current = flatId;
    setActiveLayerId(flatId);
    pushHistory('Achatar imagem', undefined, true, [flatMeta]);
    showNotice('Todas as camadas visíveis foram achatadas.', 'ok');
  }, [pushHistory, showNotice]);

  const handleMoveLayer = useCallback(
    (direction: 'up' | 'down') => {
      const idx = layersRef.current.findIndex((l) => l.id === activeLayerIdRef.current);
      if (idx < 0) return;
      const swapWith = direction === 'up' ? idx + 1 : idx - 1;
      if (swapWith < 0 || swapWith >= layersRef.current.length) return;
      const next = [...layersRef.current];
      const [item] = next.splice(idx, 1);
      next.splice(swapWith, 0, item);
      layersRef.current = next;
      pushHistory(`Mover camada: ${item.name}`, undefined, true, next);
    },
    [pushHistory]
  );

  // --- Selection / Clipboard Helpers ---
  const handleSelectAll = useCallback(() => {
    setActiveSelection({
      kind: 'rect',
      x: 0,
      y: 0,
      w: projectMetaRef.current.width,
      h: projectMetaRef.current.height,
    });
  }, []);

  const handleSelectNone = useCallback(() => {
    setActiveSelection(null);
    clearPreviewCanvas();
  }, [clearPreviewCanvas]);

  const handleDeleteSelection = useCallback(() => {
    if (!activeSelection || activeSelection.w < 1 || activeSelection.h < 1) return;
    const target = getActiveEditableLayer();
    if (!target) return;
    const { ctx } = target;
    ctx.save();
    if (activeSelection.kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(
        activeSelection.x + activeSelection.w / 2,
        activeSelection.y + activeSelection.h / 2,
        activeSelection.w / 2,
        activeSelection.h / 2,
        0,
        0,
        Math.PI * 2
      );
      ctx.clip();
    }
    ctx.clearRect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
    ctx.restore();
    pushHistory('Apagar seleção', {
      kind: 'clear-rect',
      color: bgColor,
      x: activeSelection.x,
      y: activeSelection.y,
      w: activeSelection.w,
      h: activeSelection.h,
    }, true);
    setActiveSelection(null);
    clearPreviewCanvas();
  }, [activeSelection, bgColor, clearPreviewCanvas, getActiveEditableLayer, pushHistory]);

  const handleCopySelection = useCallback(
    (cut = false) => {
      const target = getActiveEditableLayer();
      if (!target) return;
      const sel = activeSelection ?? {
        kind: 'rect' as const,
        x: 0,
        y: 0,
        w: target.canvas.width,
        h: target.canvas.height,
      };
      const buf = document.createElement('canvas');
      buf.width = Math.max(1, sel.w);
      buf.height = Math.max(1, sel.h);
      const bctx = buf.getContext('2d');
      if (!bctx) return;
      if (sel.kind === 'ellipse') {
        bctx.beginPath();
        bctx.ellipse(sel.w / 2, sel.h / 2, sel.w / 2, sel.h / 2, 0, 0, Math.PI * 2);
        bctx.clip();
      }
      bctx.drawImage(target.canvas, sel.x, sel.y, sel.w, sel.h, 0, 0, sel.w, sel.h);
      clipboardRef.current = buf;
      if (cut) {
        handleDeleteSelection();
        showNotice('Área recortada para a área de transferência.', 'info');
      } else {
        showNotice('Área copiada. Use Colar como Camada.', 'info');
      }
    },
    [activeSelection, getActiveEditableLayer, handleDeleteSelection, showNotice]
  );

  const handlePasteAsLayer = useCallback(() => {
    if (!clipboardRef.current) {
      showNotice('A área de transferência do editor está vazia.', 'info');
      return;
    }
    handleAddLayer('Camada Colada', undefined, clipboardRef.current);
  }, [handleAddLayer, showNotice]);

  const handleCropToSelection = useCallback(() => {
    if (!activeSelection || activeSelection.w < 8 || activeSelection.h < 8) {
      showNotice('Faça uma seleção válida primeiro para recortar a imagem.', 'info');
      return;
    }
    const { x, y, w, h } = activeSelection;
    const nextMetas: GimpLayerMeta[] = [];
    for (const l of layersRef.current) {
      const lc = layerCanvasesRef.current[l.id];
      if (!lc) continue;
      const cropped = createLayerCanvas(w, h);
      cropped.getContext('2d')?.drawImage(lc, x, y, w, h, 0, 0, w, h);
      layerCanvasesRef.current[l.id] = cropped;
      nextMetas.push({ ...l, thumbUrl: renderLayerThumb(cropped) });
    }
    const nextMeta = { ...projectMetaRef.current, width: w, height: h };
    projectMetaRef.current = nextMeta;
    setProjectMeta(nextMeta);
    setActiveSelection(null);
    clearPreviewCanvas();
    pushHistory(`Recortar imagem (${w}×${h})`, undefined, true, nextMetas);
    showNotice(`Imagem recortada para ${w} × ${h} px.`, 'ok');
  }, [activeSelection, clearPreviewCanvas, pushHistory, showNotice]);

  // --- Filters & Color Adjustments ---
  const applyFilterDirectly = useCallback(
    (kind: GimpFilterKind, params: GimpFilterParams, label: string) => {
      const target = getActiveEditableLayer();
      if (!target) return;
      const { canvas, ctx } = target;
      const bounds = activeSelection
        ? {
            x: clamp(Math.floor(activeSelection.x), 0, canvas.width - 1),
            y: clamp(Math.floor(activeSelection.y), 0, canvas.height - 1),
            w: clamp(Math.floor(activeSelection.w), 1, canvas.width),
            h: clamp(Math.floor(activeSelection.h), 1, canvas.height),
          }
        : { x: 0, y: 0, w: canvas.width, h: canvas.height };

      const w = Math.min(bounds.w, canvas.width - bounds.x);
      const h = Math.min(bounds.h, canvas.height - bounds.y);
      if (w <= 0 || h <= 0) return;
      const src = ctx.getImageData(bounds.x, bounds.y, w, h);
      const out = applyGimpFilterToImageData(src, kind, params);
      ctx.putImageData(out, bounds.x, bounds.y);
      pushHistory(label, undefined, true);
      showNotice(`Filtro "${label}" aplicado à camada ativa.`, 'ok');
    },
    [activeSelection, getActiveEditableLayer, pushHistory, showNotice]
  );

  const openOrApplyFilter = useCallback(
    (kind: GimpFilterKind, label: string) => {
      setOpenTopMenu(null);
      if (!INTERACTIVE_FILTERS.has(kind)) {
        applyFilterDirectly(kind, DEFAULT_FILTER_PARAMS, label);
        return;
      }
      const target = getActiveEditableLayer();
      if (!target) return;
      const { canvas, ctx } = target;
      const bounds = activeSelection
        ? {
            x: clamp(Math.floor(activeSelection.x), 0, canvas.width - 1),
            y: clamp(Math.floor(activeSelection.y), 0, canvas.height - 1),
            w: Math.min(Math.floor(activeSelection.w), canvas.width - Math.floor(activeSelection.x)),
            h: Math.min(Math.floor(activeSelection.h), canvas.height - Math.floor(activeSelection.y)),
          }
        : { x: 0, y: 0, w: canvas.width, h: canvas.height };
      if (bounds.w <= 0 || bounds.h <= 0) return;
      setFilterDialog({
        kind,
        source: ctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h),
        bounds,
      });
    },
    [activeSelection, applyFilterDirectly, getActiveEditableLayer]
  );

  // --- Image Transforms (applies across all layers!) ---
  const handleApplyTransform = useCallback(
    (action: 'rotate-cw' | 'rotate-ccw' | 'rotate-180' | 'flip-h' | 'flip-v') => {
      setOpenTopMenu(null);
      const oldW = projectMetaRef.current.width;
      const oldH = projectMetaRef.current.height;
      const swapsDims = action === 'rotate-cw' || action === 'rotate-ccw';
      const newW = swapsDims ? oldH : oldW;
      const newH = swapsDims ? oldW : oldH;

      const nextMetas: GimpLayerMeta[] = [];
      for (const l of layersRef.current) {
        const lc = layerCanvasesRef.current[l.id];
        if (!lc) continue;
        const out = createLayerCanvas(newW, newH);
        const octx = out.getContext('2d');
        if (octx) {
          octx.save();
          if (action === 'rotate-cw') {
            octx.translate(newW, 0);
            octx.rotate(Math.PI / 2);
          } else if (action === 'rotate-ccw') {
            octx.translate(0, newH);
            octx.rotate(-Math.PI / 2);
          } else if (action === 'rotate-180') {
            octx.translate(newW, newH);
            octx.rotate(Math.PI);
          } else if (action === 'flip-h') {
            octx.translate(newW, 0);
            octx.scale(-1, 1);
          } else if (action === 'flip-v') {
            octx.translate(0, newH);
            octx.scale(1, -1);
          }
          octx.drawImage(lc, 0, 0);
          octx.restore();
        }
        layerCanvasesRef.current[l.id] = out;
        nextMetas.push({ ...l, thumbUrl: renderLayerThumb(out) });
      }

      const nextMeta = { ...projectMetaRef.current, width: newW, height: newH };
      projectMetaRef.current = nextMeta;
      setProjectMeta(nextMeta);
      setActiveSelection(null);
      clearPreviewCanvas();
      const labels: Record<typeof action, string> = {
        'rotate-cw': 'Girar 90° horário',
        'rotate-ccw': 'Girar 90° anti-horário',
        'rotate-180': 'Girar 180°',
        'flip-h': 'Espelhar horizontalmente',
        'flip-v': 'Espelhar verticalmente',
      };
      pushHistory(labels[action], action === 'rotate-cw' || action === 'flip-h' || action === 'flip-v' ? { kind: 'transform', action } : undefined, true, nextMetas);
    },
    [clearPreviewCanvas, pushHistory]
  );

  const handleFillLayerWithColor = useCallback(
    (colorHex: string | null, label: string) => {
      const target = getActiveEditableLayer();
      if (!target) return;
      const { canvas, ctx } = target;
      ctx.save();
      if (activeSelection) {
        if (activeSelection.kind === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(
            activeSelection.x + activeSelection.w / 2,
            activeSelection.y + activeSelection.h / 2,
            activeSelection.w / 2,
            activeSelection.h / 2,
            0,
            0,
            Math.PI * 2
          );
          ctx.clip();
        }
        if (colorHex === null) {
          ctx.clearRect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
        } else {
          ctx.fillStyle = colorHex;
          ctx.fillRect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
        }
      } else if (colorHex === null) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = colorHex;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.restore();
      pushHistory(label, colorHex ? { kind: 'clear', color: colorHex } : undefined, true);
    },
    [activeSelection, getActiveEditableLayer, pushHistory]
  );

  const handleConfirmResize = (e: React.FormEvent) => {
    e.preventDefault();
    const nextW = clamp(Math.round(Number(resizeWInput) || 800), 64, 2400);
    const nextH = clamp(Math.round(Number(resizeHInput) || 520), 64, 1800);
    const nextMetas: GimpLayerMeta[] = [];

    for (const l of layersRef.current) {
      const lc = layerCanvasesRef.current[l.id];
      if (!lc) continue;
      const out = createLayerCanvas(nextW, nextH);
      const octx = out.getContext('2d');
      if (octx) {
        if (resizeStretch) {
          octx.drawImage(lc, 0, 0, nextW, nextH);
        } else {
          octx.drawImage(lc, 0, 0);
        }
      }
      layerCanvasesRef.current[l.id] = out;
      nextMetas.push({ ...l, thumbUrl: renderLayerThumb(out) });
    }

    const nextMeta = { ...projectMetaRef.current, width: nextW, height: nextH };
    projectMetaRef.current = nextMeta;
    setProjectMeta(nextMeta);
    setResizeModalOpen(false);
    setActiveSelection(null);
    clearPreviewCanvas();
    pushHistory(`Redimensionar (${nextW}×${nextH})`, undefined, true, nextMetas);
    showNotice(`Tela redimensionada para ${nextW} × ${nextH} px.`, 'ok');
  };

  // --- Pointer Interactions ---
  const getCanvasPointFromClient = (clientX: number, clientY: number): [number, number] => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return [
      Math.round(clamp((clientX - rect.left) * scaleX, 0, canvas.width)),
      Math.round(clamp((clientY - rect.top) * scaleY, 0, canvas.height)),
    ];
  };

  const commitTextOverlay = useCallback(() => {
    if (!textOverlay) return;
    if (!textOverlay.value.trim()) {
      setTextOverlay(null);
      return;
    }
    const target = getActiveEditableLayer();
    if (!target) {
      setTextOverlay(null);
      return;
    }
    const op: PaintOperation = {
      kind: 'text',
      color: fgColor,
      fontFamily: textFontFamily,
      fontSizePx: textFontSize,
      bold: textBold,
      text: textOverlay.value,
      x: textOverlay.x,
      y: textOverlay.y,
    };
    target.ctx.save();
    target.ctx.globalAlpha = clamp(brushOpacity / 100, 0.05, 1);
    drawOperationOnContext(target.ctx, op);
    target.ctx.restore();
    pushHistory(`Texto: "${textOverlay.value.slice(0, 14)}"`, op);
    setTextOverlay(null);
  }, [brushOpacity, fgColor, getActiveEditableLayer, pushHistory, textBold, textFontFamily, textFontSize, textOverlay]);

  const constrainShapeEnd = (
    sx: number,
    sy: number,
    rx: number,
    ry: number,
    tool: 'line' | 'rect' | 'ellipse' | 'gradient',
    shiftKey: boolean
  ): [number, number] => {
    if (!shiftKey) return [rx, ry];
    const dx = rx - sx;
    const dy = ry - sy;
    if (tool === 'line' || tool === 'gradient') {
      const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const dist = Math.hypot(dx, dy);
      return [Math.round(sx + Math.cos(snapped) * dist), Math.round(sy + Math.sin(snapped) * dist)];
    }
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return [sx + (dx >= 0 ? side : -side), sy + (dy >= 0 ? side : -side)];
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    setOpenTopMenu(null);

    if (textOverlay) commitTextOverlay();

    const display = displayCanvasRef.current;
    const dctx = display?.getContext('2d', { willReadFrequently: true });
    if (!display || !dctx) return;

    const [x, y] = getCanvasPointFromClient(e.clientX, e.clientY);
    const isRight = e.button === 2;
    const primary = isRight ? bgColor : fgColor;
    const secondary = isRight ? fgColor : bgColor;

    // Eyedropper samples the visible composited canvas!
    if (activeTool === 'eyedropper') {
      const data = dctx.getImageData(
        clamp(x, 0, display.width - 1),
        clamp(y, 0, display.height - 1),
        1,
        1
      ).data;
      const picked = rgbToHex(data[0], data[1], data[2]);
      if (isRight || activeColorSlot === 'bg') setBgColor(picked);
      else setFgColor(picked);
      showNotice(`Cor capturada: ${picked.toUpperCase()}`, 'info');
      return;
    }

    // Fuzzy Select (Varinha Mágica) inspects active layer or composited image
    if (activeTool === 'fuzzy-select') {
      const bounds = computeFuzzySelectionBounds(dctx, x, y, fillTolerance);
      if (bounds) {
        setActiveSelection({ kind: 'rect', ...bounds });
        showNotice(`Seleção difusa: ${bounds.w} × ${bounds.h} px`, 'info');
      } else {
        setActiveSelection(null);
      }
      return;
    }

    // Clone Alt+Click picks origin from active/composited canvas
    if (activeTool === 'clone' && e.altKey) {
      setCloneSource({ x, y });
      showNotice(`Origem do Carimbo definida em (${x}, ${y}).`, 'info');
      return;
    }

    const target = getActiveEditableLayer();
    if (!target) return;
    const { canvas: activeCanvas, ctx: activeCtx } = target;

    if (activeTool === 'fill') {
      floodFillCanvasContext(activeCtx, x, y, primary, fillTolerance);
      pushHistory('Balde de tinta', { kind: 'fill', color: primary, x, y }, true);
      return;
    }

    if (activeTool === 'text') {
      setActiveSelection(null);
      setTextOverlay({ x, y, value: '' });
      window.setTimeout(() => textAreaRef.current?.focus(), 30);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'select' || activeTool === 'ellipse-select') {
      if (
        activeSelection &&
        activeSelection.w > 2 &&
        activeSelection.h > 2 &&
        x >= activeSelection.x &&
        x <= activeSelection.x + activeSelection.w &&
        y >= activeSelection.y &&
        y <= activeSelection.y + activeSelection.h
      ) {
        const floating = document.createElement('canvas');
        floating.width = activeSelection.w;
        floating.height = activeSelection.h;
        const fctx = floating.getContext('2d');
        if (fctx) {
          if (activeSelection.kind === 'ellipse') {
            fctx.beginPath();
            fctx.ellipse(activeSelection.w / 2, activeSelection.h / 2, activeSelection.w / 2, activeSelection.h / 2, 0, 0, Math.PI * 2);
            fctx.clip();
          }
          fctx.drawImage(activeCanvas, activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h, 0, 0, activeSelection.w, activeSelection.h);
          activeCtx.save();
          if (activeSelection.kind === 'ellipse') {
            activeCtx.beginPath();
            activeCtx.ellipse(activeSelection.x + activeSelection.w / 2, activeSelection.y + activeSelection.h / 2, activeSelection.w / 2, activeSelection.h / 2, 0, 0, Math.PI * 2);
            activeCtx.clip();
          }
          activeCtx.clearRect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
          activeCtx.restore();
          recompositeDisplay();

          drawSessionRef.current = {
            mode: 'select-move',
            origSel: activeSelection,
            offsetX: x - activeSelection.x,
            offsetY: y - activeSelection.y,
            currX: activeSelection.x,
            currY: activeSelection.y,
            floatingCanvas: floating,
          };
          return;
        }
      }

      setActiveSelection(null);
      clearPreviewCanvas();
      drawSessionRef.current = {
        mode: 'select-new',
        kind: activeTool === 'ellipse-select' ? 'ellipse' : 'rect',
        startX: x,
        startY: y,
        currX: x,
        currY: y,
      };
      return;
    }

    if (activeTool === 'clone') {
      if (!cloneSource) {
        showNotice('Segure Alt e clique na imagem para definir o ponto de origem antes de clonar.', 'info');
        e.currentTarget.releasePointerCapture(e.pointerId);
        return;
      }
      const cloneBuf = document.createElement('canvas');
      cloneBuf.width = activeCanvas.width;
      cloneBuf.height = activeCanvas.height;
      cloneBuf.getContext('2d')?.drawImage(display, 0, 0);
      drawSessionRef.current = {
        mode: 'stroke',
        tool: 'clone',
        color: primary,
        size: brushSize,
        opacity: brushOpacity,
        hardness: brushHardness,
        points: [[x, y]],
        cloneOrigin: cloneSource,
        cloneStart: { x, y },
        cloneBuffer: cloneBuf,
      };
      return;
    }

    if (
      activeTool === 'pencil' ||
      activeTool === 'brush' ||
      activeTool === 'airbrush' ||
      activeTool === 'eraser' ||
      activeTool === 'dodge-burn'
    ) {
      setActiveSelection(null);
      clearPreviewCanvas();
      const effectiveSize = activeTool === 'pencil' ? Math.max(1, Math.min(8, brushSize)) : brushSize;

      drawSessionRef.current = {
        mode: 'stroke',
        tool: activeTool,
        color: primary,
        size: effectiveSize,
        opacity: brushOpacity,
        hardness: activeTool === 'pencil' ? 100 : brushHardness,
        points: [[x, y]],
      };

      // Initial dab
      if (activeTool === 'brush') {
        drawSoftBrushDab(activeCtx, x, y, effectiveSize / 2, primary, brushHardness, brushOpacity);
      } else if (activeTool === 'eraser') {
        drawSoftBrushDab(activeCtx, x, y, effectiveSize / 2, '#000000', brushHardness, brushOpacity, true);
      } else if (activeTool === 'airbrush') {
        drawAirbrushDab(activeCtx, x, y, effectiveSize, primary, brushOpacity);
      } else if (activeTool === 'dodge-burn') {
        applyDodgeBurnDab(activeCtx, x, y, effectiveSize, dodgeMode, brushOpacity);
      } else {
        drawOperationOnContext(activeCtx, {
          kind: 'stroke',
          tool: 'pencil',
          color: primary,
          size: effectiveSize,
          points: [[x, y]],
        });
      }
      recompositeDisplay();
      return;
    }

    if (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'gradient') {
      clearPreviewCanvas();
      drawSessionRef.current = {
        mode: 'shape',
        tool: activeTool,
        color: primary,
        fillColor: secondary,
        size: brushSize,
        fillMode: shapeFillMode,
        gradientType,
        opacity: brushOpacity,
        startX: x,
        startY: y,
        currX: x,
        currY: y,
        shiftKey: e.shiftKey,
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = getCanvasPointFromClient(e.clientX, e.clientY);
    setCursorPos({ x, y });
    const sess = drawSessionRef.current;
    if (!sess) return;

    const preview = previewCanvasRef.current;
    const pctx = preview?.getContext('2d');

    if (sess.mode === 'stroke') {
      const targetCanvas = layerCanvasesRef.current[activeLayerIdRef.current];
      const ctx = targetCanvas?.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const last = sess.points[sess.points.length - 1];
      if (last && last[0] === x && last[1] === y) return;

      const dist = Math.hypot(x - last[0], y - last[1]);
      const steps = Math.max(1, Math.ceil(dist / Math.max(1, sess.size * 0.22)));

      if (sess.tool === 'pencil') {
        ctx.save();
        ctx.globalAlpha = clamp(sess.opacity / 100, 0.05, 1);
        ctx.strokeStyle = sess.color;
        ctx.lineWidth = sess.size;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.moveTo(last[0], last[1]);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      } else if (sess.tool === 'brush' || sess.tool === 'eraser') {
        for (let i = 1; i <= steps; i += 1) {
          const px = last[0] + ((x - last[0]) * i) / steps;
          const py = last[1] + ((y - last[1]) * i) / steps;
          drawSoftBrushDab(
            ctx,
            px,
            py,
            sess.size / 2,
            sess.color,
            sess.hardness,
            sess.opacity,
            sess.tool === 'eraser'
          );
        }
      } else if (sess.tool === 'airbrush') {
        drawAirbrushDab(ctx, x, y, sess.size, sess.color, sess.opacity);
      } else if (sess.tool === 'dodge-burn') {
        applyDodgeBurnDab(ctx, x, y, sess.size, dodgeMode, sess.opacity);
      } else if (sess.tool === 'clone' && sess.cloneOrigin && sess.cloneStart && sess.cloneBuffer) {
        const dx = x - sess.cloneStart.x;
        const dy = y - sess.cloneStart.y;
        const r = Math.max(2, sess.size / 2);
        ctx.save();
        ctx.globalAlpha = clamp(sess.opacity / 100, 0.05, 1);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          sess.cloneBuffer,
          sess.cloneOrigin.x + dx - r,
          sess.cloneOrigin.y + dy - r,
          r * 2,
          r * 2,
          x - r,
          y - r,
          r * 2,
          r * 2
        );
        ctx.restore();
      }

      sess.points.push([x, y]);
      recompositeDisplay();
      return;
    }

    if (sess.mode === 'shape' && preview && pctx) {
      const [ex, ey] = constrainShapeEnd(sess.startX, sess.startY, x, y, sess.tool, e.shiftKey);
      sess.currX = ex;
      sess.currY = ey;
      sess.shiftKey = e.shiftKey;
      pctx.clearRect(0, 0, preview.width, preview.height);

      if (sess.tool === 'gradient') {
        pctx.save();
        pctx.strokeStyle = '#38bdf8';
        pctx.lineWidth = 1.5;
        pctx.setLineDash([4, 4]);
        pctx.beginPath();
        pctx.moveTo(sess.startX, sess.startY);
        pctx.lineTo(ex, ey);
        pctx.stroke();
        pctx.fillStyle = sess.color;
        pctx.beginPath();
        pctx.arc(sess.startX, sess.startY, 4, 0, Math.PI * 2);
        pctx.fill();
        pctx.fillStyle = sess.fillColor;
        pctx.beginPath();
        pctx.arc(ex, ey, 4, 0, Math.PI * 2);
        pctx.fill();
        pctx.restore();
        return;
      }

      pctx.save();
      pctx.globalAlpha = clamp(sess.opacity / 100, 0.05, 1);
      if (sess.tool === 'line') {
        drawOperationOnContext(pctx, {
          kind: 'line',
          color: sess.color,
          size: sess.size,
          x1: sess.startX,
          y1: sess.startY,
          x2: ex,
          y2: ey,
        });
      } else {
        const box = normalizeRect(sess.startX, sess.startY, ex, ey);
        drawOperationOnContext(pctx, {
          kind: sess.tool,
          color: sess.color,
          fillColor: sess.fillColor,
          size: sess.size,
          fillMode: sess.fillMode,
          ...box,
        });
      }
      pctx.restore();
      return;
    }

    if (sess.mode === 'select-new' && preview && pctx) {
      sess.currX = x;
      sess.currY = y;
      const box = normalizeRect(sess.startX, sess.startY, x, y);
      pctx.clearRect(0, 0, preview.width, preview.height);
      if (box.w >= 2 && box.h >= 2) {
        pctx.save();
        pctx.strokeStyle = '#38bdf8';
        pctx.lineWidth = 1;
        pctx.setLineDash([4, 4]);
        if (sess.kind === 'ellipse') {
          pctx.beginPath();
          pctx.ellipse(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2, 0, 0, Math.PI * 2);
          pctx.stroke();
        } else {
          pctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w, box.h);
        }
        pctx.restore();
      }
      return;
    }

    if (sess.mode === 'select-move' && preview && pctx) {
      const nx = x - sess.offsetX;
      const ny = y - sess.offsetY;
      sess.currX = nx;
      sess.currY = ny;
      pctx.clearRect(0, 0, preview.width, preview.height);
      pctx.drawImage(sess.floatingCanvas, nx, ny);
      pctx.save();
      pctx.strokeStyle = '#38bdf8';
      pctx.lineWidth = 1;
      pctx.setLineDash([5, 4]);
      pctx.strokeRect(nx + 0.5, ny + 0.5, sess.origSel.w, sess.origSel.h);
      pctx.restore();
    }
  };

  const finishCanvasPointerSession = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sess = drawSessionRef.current;
    if (!sess) return;
    drawSessionRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const targetCanvas = layerCanvasesRef.current[activeLayerIdRef.current];
    const ctx = targetCanvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    if (sess.mode === 'stroke') {
      const toolLabel =
        sess.tool === 'brush'
          ? 'Pincel'
          : sess.tool === 'pencil'
          ? 'Lápis'
          : sess.tool === 'eraser'
          ? 'Borracha'
          : sess.tool === 'airbrush'
          ? 'Aerógrafo'
          : sess.tool === 'clone'
          ? 'Clonar'
          : 'Clarear/Escurecer';
      const op: PaintOperation | undefined =
        sess.tool === 'pencil' || sess.tool === 'brush' || sess.tool === 'eraser'
          ? { kind: 'stroke', tool: sess.tool, color: sess.color, size: sess.size, points: sess.points }
          : undefined;
      pushHistory(toolLabel, op, !op);
      return;
    }

    if (sess.mode === 'shape') {
      clearPreviewCanvas();
      if (sess.tool === 'gradient') {
        ctx.save();
        if (activeSelection) {
          ctx.beginPath();
          if (activeSelection.kind === 'ellipse') {
            ctx.ellipse(
              activeSelection.x + activeSelection.w / 2,
              activeSelection.y + activeSelection.h / 2,
              activeSelection.w / 2,
              activeSelection.h / 2,
              0,
              0,
              Math.PI * 2
            );
          } else {
            ctx.rect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
          }
          ctx.clip();
        }
        drawGradientOnContext(
          ctx,
          sess.startX,
          sess.startY,
          sess.currX,
          sess.currY,
          sess.color,
          sess.fillColor,
          sess.gradientType,
          sess.opacity
        );
        ctx.restore();
        pushHistory(`Gradiente (${sess.gradientType === 'radial' ? 'Radial' : 'Linear'})`, undefined, true);
        return;
      }

      let op: PaintOperation;
      if (sess.tool === 'line') {
        op = { kind: 'line', color: sess.color, size: sess.size, x1: sess.startX, y1: sess.startY, x2: sess.currX, y2: sess.currY };
      } else {
        const box = normalizeRect(sess.startX, sess.startY, sess.currX, sess.currY);
        op = { kind: sess.tool, color: sess.color, fillColor: sess.fillColor, size: sess.size, fillMode: sess.fillMode, ...box };
      }
      ctx.save();
      ctx.globalAlpha = clamp(sess.opacity / 100, 0.05, 1);
      drawOperationOnContext(ctx, op);
      ctx.restore();
      pushHistory(sess.tool === 'line' ? 'Linha' : sess.tool === 'rect' ? 'Retângulo' : 'Elipse', op);
      return;
    }

    if (sess.mode === 'select-new') {
      const box = normalizeRect(sess.startX, sess.startY, sess.currX, sess.currY);
      if (box.w >= 3 && box.h >= 3) setActiveSelection({ kind: sess.kind, ...box });
      else {
        setActiveSelection(null);
        clearPreviewCanvas();
      }
      return;
    }

    if (sess.mode === 'select-move') {
      clearPreviewCanvas();
      ctx.drawImage(sess.floatingCanvas, sess.currX, sess.currY);
      pushHistory('Mover seleção', undefined, true);
      setActiveSelection({ ...sess.origSel, x: sess.currX, y: sess.currY });
    }
  };

  // --- Keyboard Shortcuts (GIMP style!) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }
      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (lower === 'y' || (e.shiftKey && lower === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'a' && !e.shiftKey) {
        e.preventDefault();
        handleSelectAll();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && lower === 'a') {
        e.preventDefault();
        handleSelectNone();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'c') {
        e.preventDefault();
        handleCopySelection(false);
      } else if ((e.ctrlKey || e.metaKey) && lower === 'x') {
        e.preventDefault();
        handleCopySelection(true);
      } else if ((e.ctrlKey || e.metaKey) && lower === 'v') {
        e.preventDefault();
        handlePasteAsLayer();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeSelection) {
          e.preventDefault();
          handleDeleteSelection();
        }
      } else if (e.key === 'Escape') {
        setOpenTopMenu(null);
        setTextOverlay(null);
        setActiveSelection(null);
        clearPreviewCanvas();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lower === 'x') {
          setFgColor(bgColor);
          setBgColor(fgColor);
        } else if (lower === 'd' && !e.shiftKey) {
          setFgColor('#000000');
          setBgColor('#ffffff');
        } else if (lower === 'r' && e.shiftKey) setActiveTool('rect');
        else if (lower === 'r') setActiveTool('select');
        else if (lower === 'e' && e.shiftKey) setActiveTool('eraser');
        else if (lower === 'e') setActiveTool('ellipse-select');
        else if (lower === 'u') setActiveTool('fuzzy-select');
        else if (lower === 'n') setActiveTool('pencil');
        else if (lower === 'p') setActiveTool('brush');
        else if (lower === 'a') setActiveTool('airbrush');
        else if (lower === 'b' && e.shiftKey) setActiveTool('fill');
        else if (lower === 'g') setActiveTool('gradient');
        else if (lower === 'c') setActiveTool('clone');
        else if (lower === 'd' && e.shiftKey) setActiveTool('dodge-burn');
        else if (lower === 'o' && e.shiftKey) setActiveTool('ellipse');
        else if (lower === 'o') setActiveTool('eyedropper');
        else if (lower === 't') setActiveTool('text');
        else if (lower === 'l') setActiveTool('line');
        else if (e.key === '[') setBrushSize((s) => Math.max(1, s - 2));
        else if (e.key === ']') setBrushSize((s) => Math.min(96, s + 2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSelection,
    bgColor,
    clearPreviewCanvas,
    fgColor,
    handleCopySelection,
    handleDeleteSelection,
    handlePasteAsLayer,
    handleRedo,
    handleSelectAll,
    handleSelectNone,
    handleUndo,
  ]);

  // --- Flattened Canvas Export Helpers ---
  const buildFlattenedExportCanvas = (fillWhiteBg = false): HTMLCanvasElement => {
    const w = projectMetaRef.current.width;
    const h = projectMetaRef.current.height;
    const out = createLayerCanvas(w, h, fillWhiteBg ? '#ffffff' : undefined);
    const octx = out.getContext('2d', { willReadFrequently: true });
    if (octx) {
      for (const l of layersRef.current) {
        if (!l.visible) continue;
        const lc = layerCanvasesRef.current[l.id];
        if (!lc) continue;
        octx.save();
        octx.globalAlpha = clamp(l.opacity / 100, 0, 1);
        octx.globalCompositeOperation = blendModeToCompositeOp(l.blendMode);
        octx.drawImage(lc, 0, 0);
        octx.restore();
      }
    }
    return out;
  };

  const buildCurrentPaintProject = useCallback(
    (includeRasterSnapshot: boolean): WazzimaPaintProjectV1 => {
      const meta = projectMetaRef.current;
      const ops = operationsRef.current.slice(-2400);
      let rasterSnapshotDataUrl: string | undefined;
      if (includeRasterSnapshot) {
        try {
          const flat = buildFlattenedExportCanvas(false);
          const url = flat.toDataURL('image/png');
          if (url.length <= 4_200_000) rasterSnapshotDataUrl = url;
        } catch {
          // ignore
        }
      }
      return {
        schema: WAZZIMA_PAINT_JSON_SCHEMA,
        id: meta.id,
        title: meta.title.trim() || 'Desenho_sem_titulo',
        author: meta.author || authorName,
        width: meta.width,
        height: meta.height,
        backgroundColor: meta.backgroundColor || '#ffffff',
        createdAtIso: meta.createdAtIso,
        updatedAtIso: new Date().toISOString(),
        operations: ops,
        ...(rasterSnapshotDataUrl ? { rasterSnapshotDataUrl } : {}),
      };
    },
    [authorName]
  );

  const liveModelPreview = useMemo(() => {
    void opsVersion;
    return buildCurrentPaintProject(false);
  }, [buildCurrentPaintProject, opsVersion, projectMeta]);

  const liveJsonSizeBytes = useMemo(() => computeJsonBytes(liveModelPreview), [liveModelPreview]);

  const reportExportResult = (
    formatLabel: string,
    result: Awaited<ReturnType<typeof exportBlobWithSaveDialog>>
  ) => {
    if (result.status === 'cancelled') showNotice(`Exportação ${formatLabel} cancelada.`, 'info');
    else if (result.status === 'saved') showNotice(`${formatLabel} salvo: "${result.fileName}" (${formatBytes(result.sizeBytes)}).`, 'ok');
    else showNotice(`Download ${formatLabel}: ${result.fileName} (${formatBytes(result.sizeBytes)}).`, 'ok');
  };

  const handleExportFormat = async (fmt: 'png' | 'jpg' | 'webp' | 'gif' | 'json') => {
    setOpenTopMenu(null);
    try {
      if (fmt === 'json') {
        const project = buildCurrentPaintProject(true);
        const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' });
        const result = await exportBlobWithSaveDialog(blob, normalizePaintFileName(project.title, 'json'), {
          mimeType: 'application/json',
          description: 'Modelo Paint JSON (.json)',
          extensions: ['.json'],
        });
        reportExportResult('JSON', result);
        return;
      }
      const flat = buildFlattenedExportCanvas(fmt === 'jpg');
      if (fmt === 'gif') {
        const ctx = flat.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        const result = await exportBlobWithSaveDialog(
          () => encodeImageDataToGifBlob(ctx.getImageData(0, 0, flat.width, flat.height)),
          normalizePaintFileName(projectMeta.title, 'gif'),
          { mimeType: 'image/gif', description: 'Imagem GIF (.gif)', extensions: ['.gif'] }
        );
        reportExportResult('GIF', result);
        return;
      }
      const mime = fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
      const baseName = normalizePaintFileName(projectMeta.title, 'png').replace(/\.png$/i, `.${fmt}`);
      const result = await exportBlobWithSaveDialog(
        () => dataUrlToBlob(flat.toDataURL(mime, 0.92), mime),
        baseName,
        { mimeType: mime, description: `Imagem ${fmt.toUpperCase()}`, extensions: [`.${fmt}`] }
      );
      reportExportResult(fmt.toUpperCase(), result);
    } catch {
      showNotice(`Falha ao exportar em ${fmt.toUpperCase()}.`, 'error');
    }
  };

  const processImportedFile = useCallback(
    async (file: File, asLayer = false) => {
      const lower = file.name.toLowerCase();
      if (!asLayer && (lower.endsWith('.json') || file.type === 'application/json')) {
        try {
          const text = await file.text();
          const parsed = parseImportedPaintJson(text, file.name.replace(/\.json$/i, ''));
          if (parsed.ok === false) {
            showNotice(parsed.error, 'error');
            return;
          }
          await loadProjectOntoCanvas(parsed.project, `Modelo "${file.name}" importado.`);
        } catch {
          showNotice('Não foi possível ler o arquivo JSON.', 'error');
        }
        return;
      }

      if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(lower)) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Falha ao abrir imagem'));
            el.src = objectUrl;
          });
          if (asLayer) {
            const tmp = createLayerCanvas(
              Math.min(projectMetaRef.current.width, img.naturalWidth || 400),
              Math.min(projectMetaRef.current.height, img.naturalHeight || 300)
            );
            tmp.getContext('2d')?.drawImage(img, 0, 0, tmp.width, tmp.height);
            handleAddLayer(file.name.replace(/\.[^.]+$/, '').slice(0, 32), undefined, tmp);
            showNotice(`Imagem "${file.name}" aberta como nova camada.`, 'ok');
            return;
          }
          const tw = clamp(img.naturalWidth || 800, 64, 2400);
          const th = clamp(img.naturalHeight || 520, 64, 1800);
          const bgId = `layer_img_${Date.now().toString(36)}`;
          const bgCanvas = createLayerCanvas(tw, th);
          bgCanvas.getContext('2d')?.drawImage(img, 0, 0, tw, th);
          layerCanvasesRef.current = { [bgId]: bgCanvas };
          const meta: GimpLayerMeta = {
            id: bgId,
            name: file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Imagem',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'normal',
            thumbUrl: renderLayerThumb(bgCanvas),
          };
          const nextProj = {
            ...projectMetaRef.current,
            title: file.name.replace(/\.[^.]+$/, '').slice(0, 120) || 'Imagem_Importada',
            width: tw,
            height: th,
          };
          projectMetaRef.current = nextProj;
          setProjectMeta(nextProj);
          layersRef.current = [meta];
          activeLayerIdRef.current = bgId;
          setActiveLayerId(bgId);
          operationsRef.current = [];
          setActiveSelection(null);
          historyRef.current = [];
          historyIndexRef.current = -1;
          pushHistory(`Imagem: ${file.name}`, undefined, true, [meta]);
          showNotice(`Imagem "${file.name}" aberta (${tw} × ${th} px).`, 'ok');
        } catch {
          showNotice('Arquivo de imagem inválido ou corrompido.', 'error');
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
        return;
      }
      showNotice('Formato não suportado. Use .json, .png, .jpg, .gif ou .webp.', 'error');
    },
    [handleAddLayer, loadProjectOntoCanvas, pushHistory, showNotice]
  );

  const savedPaintJsonModels = useMemo(
    () => jsonFiles.filter((jf) => isWazzimaPaintPayload(jf.payload as unknown) || jf.folder === 'modelos-paint'),
    [jsonFiles]
  );

  const handleSaveToFirestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveJsonFile) return;
    const structuredModel = buildCurrentPaintProject(false);
    const payload = structuredModel as unknown as Record<string, unknown>;
    const sizeBytes = computeJsonBytes(payload);
    if (sizeBytes > BLUEPRINT_LIMITS.JSON_MAX_BYTES) {
      showNotice('Modelo grande demais para o Firestore. Use Exportar → JSON (Modelo).', 'error');
      return;
    }
    const safeFileName = normalizePaintFileName(saveFileNameInput || structuredModel.title, 'json').slice(0, BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX);
    setSavingToFirestore(true);
    try {
      await onSaveJsonFile({
        fileName: safeFileName,
        folder: 'modelos-paint',
        description: (saveDescriptionInput.trim() || `Modelo GIMP/Paint (${structuredModel.width}×${structuredModel.height})`).slice(0, BLUEPRINT_LIMITS.JSON_DESC_MAX),
        payload,
        sizeBytes,
        published: savePublishPublic,
      });
      setSaveDialogOpen(false);
      showNotice(`Modelo "${safeFileName}" salvo em /json_files/modelos-paint.`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Falha ao salvar no Firestore.', 'error');
    } finally {
      setSavingToFirestore(false);
    }
  };

  const handleStepZoom = (dir: -1 | 1) => {
    const idx = ZOOM_STEPS.findIndex((z) => z >= zoomPercent);
    const curr = idx === -1 ? 2 : idx;
    setZoomPercent(ZOOM_STEPS[clamp(curr + dir, 0, ZOOM_STEPS.length - 1)]);
  };

  const activeToolMeta = ALL_TOOLS.find((t) => t.id === activeTool) ?? ALL_TOOLS[0];
  const displayWidthPx = Math.round((projectMeta.width * zoomPercent) / 100);
  const displayHeightPx = Math.round((projectMeta.height * zoomPercent) / 100);
  const rulerStep = zoomPercent >= 200 ? 50 : zoomPercent >= 100 ? 100 : 200;

  const menuDefs: Array<{
    id: Exclude<TopMenuId, null>;
    label: string;
    items: Array<{ label: string; shortcut?: string; onClick: () => void; dividerBefore?: boolean; disabled?: boolean }>;
  }> = [
    {
      id: 'file',
      label: 'Arquivo',
      items: [
        { label: 'Novo em branco', shortcut: 'Ctrl+N', onClick: () => { setOpenTopMenu(null); void loadProjectOntoCanvas(createEmptyPaintProject(authorName, projectMeta.width, projectMeta.height), 'Novo documento criado.'); } },
        { label: 'Abrir imagem / JSON...', onClick: () => { setOpenTopMenu(null); fileInputRef.current?.click(); } },
        { label: 'Abrir imagem como camada...', onClick: () => { setOpenTopMenu(null); importAsLayerInputRef.current?.click(); } },
        { label: `Modelos salvos (${savedPaintJsonModels.length})`, onClick: () => { setOpenTopMenu(null); setLibraryModalOpen(true); } },
        ...(isAdmin && onSaveJsonFile
          ? [{
              label: 'Salvar modelo no Banco...',
              onClick: () => {
                setOpenTopMenu(null);
                setSaveFileNameInput(normalizePaintFileName(projectMeta.title, 'json'));
                setSaveDescriptionInput(`Modelo Studio (${projectMeta.width}×${projectMeta.height})`);
                setSaveDialogOpen(true);
              },
            }]
          : []),
        { label: 'Exportar como PNG', dividerBefore: true, onClick: () => void handleExportFormat('png') },
        { label: 'Exportar como JPG', onClick: () => void handleExportFormat('jpg') },
        { label: 'Exportar como WebP', onClick: () => void handleExportFormat('webp') },
        { label: 'Exportar como GIF (GIF89a)', onClick: () => void handleExportFormat('gif') },
        { label: 'Exportar como JSON (Modelo)', onClick: () => void handleExportFormat('json') },
      ],
    },
    {
      id: 'edit',
      label: 'Editar',
      items: [
        { label: 'Desfazer', shortcut: 'Ctrl+Z', disabled: historyIdxState <= 0, onClick: () => { setOpenTopMenu(null); handleUndo(); } },
        { label: 'Refazer', shortcut: 'Ctrl+Y', disabled: historyIdxState >= historyItems.length - 1, onClick: () => { setOpenTopMenu(null); handleRedo(); } },
        { label: 'Recortar', shortcut: 'Ctrl+X', dividerBefore: true, onClick: () => { setOpenTopMenu(null); handleCopySelection(true); } },
        { label: 'Copiar', shortcut: 'Ctrl+C', onClick: () => { setOpenTopMenu(null); handleCopySelection(false); } },
        { label: 'Colar como Nova Camada', shortcut: 'Ctrl+V', onClick: () => { setOpenTopMenu(null); handlePasteAsLayer(); } },
        { label: 'Preencher com Cor de Frente', dividerBefore: true, onClick: () => { setOpenTopMenu(null); handleFillLayerWithColor(fgColor, 'Preencher (Frente)'); } },
        { label: 'Preencher com Cor de Fundo', onClick: () => { setOpenTopMenu(null); handleFillLayerWithColor(bgColor, 'Preencher (Fundo)'); } },
        { label: 'Limpar para Transparência', onClick: () => { setOpenTopMenu(null); handleFillLayerWithColor(null, 'Limpar transparência'); } },
      ],
    },
    {
      id: 'select',
      label: 'Selecionar',
      items: [
        { label: 'Tudo', shortcut: 'Ctrl+A', onClick: () => { setOpenTopMenu(null); handleSelectAll(); } },
        { label: 'Nenhum', shortcut: 'Ctrl+Shift+A', disabled: !activeSelection, onClick: () => { setOpenTopMenu(null); handleSelectNone(); } },
        { label: 'Apagar Seleção', shortcut: 'Del', disabled: !activeSelection, onClick: () => { setOpenTopMenu(null); handleDeleteSelection(); } },
        { label: 'Recortar Imagem para Seleção', dividerBefore: true, disabled: !activeSelection, onClick: () => { setOpenTopMenu(null); handleCropToSelection(); } },
      ],
    },
    {
      id: 'image',
      label: 'Imagem',
      items: [
        { label: 'Redimensionar Tela...', onClick: () => { setOpenTopMenu(null); setResizeWInput(projectMeta.width); setResizeHInput(projectMeta.height); setResizeModalOpen(true); } },
        { label: 'Girar 90° Horário', dividerBefore: true, onClick: () => handleApplyTransform('rotate-cw') },
        { label: 'Girar 90° Anti-horário', onClick: () => handleApplyTransform('rotate-ccw') },
        { label: 'Girar 180°', onClick: () => handleApplyTransform('rotate-180') },
        { label: 'Espelhar Horizontalmente', dividerBefore: true, onClick: () => handleApplyTransform('flip-h') },
        { label: 'Espelhar Verticalmente', onClick: () => handleApplyTransform('flip-v') },
        { label: 'Achatar Imagem (Flatten)', dividerBefore: true, onClick: () => { setOpenTopMenu(null); handleFlattenImage(); } },
      ],
    },
    {
      id: 'layer',
      label: 'Camada',
      items: [
        { label: 'Nova Camada Transparente', onClick: () => { setOpenTopMenu(null); handleAddLayer(); } },
        { label: 'Duplicar Camada', onClick: () => { setOpenTopMenu(null); handleDuplicateLayer(); } },
        { label: 'Mesclar Abaixo', disabled: layers.findIndex((l) => l.id === activeLayerId) <= 0, onClick: () => { setOpenTopMenu(null); handleMergeDown(); } },
        { label: 'Subir Camada', dividerBefore: true, onClick: () => { setOpenTopMenu(null); handleMoveLayer('up'); } },
        { label: 'Descer Camada', onClick: () => { setOpenTopMenu(null); handleMoveLayer('down'); } },
        { label: 'Excluir Camada', dividerBefore: true, disabled: layers.length <= 1, onClick: () => { setOpenTopMenu(null); handleDeleteLayer(); } },
      ],
    },
    {
      id: 'colors',
      label: 'Cores',
      items: [
        { label: 'Brilho e Contraste...', onClick: () => openOrApplyFilter('brightness-contrast', 'Brilho e Contraste') },
        { label: 'Matiz, Saturação e Luminosidade...', onClick: () => openOrApplyFilter('hue-saturation', 'Matiz e Saturação') },
        { label: 'Limiar (Threshold)...', onClick: () => openOrApplyFilter('threshold', 'Limiar') },
        { label: 'Posterizar...', onClick: () => openOrApplyFilter('posterize', 'Posterizar') },
        { label: 'Inverter Cores', dividerBefore: true, onClick: () => openOrApplyFilter('invert', 'Inverter cores') },
        { label: 'Dessaturar (Preto e Branco)', onClick: () => openOrApplyFilter('grayscale', 'Dessaturar') },
        { label: 'Sépia', onClick: () => openOrApplyFilter('sepia', 'Sépia') },
      ],
    },
    {
      id: 'filters',
      label: 'Filtros',
      items: [
        { label: 'Desfoque Gaussiano...', onClick: () => openOrApplyFilter('blur', 'Desfoque Gaussiano') },
        { label: 'Nitidez (Sharpen)...', onClick: () => openOrApplyFilter('sharpen', 'Nitidez') },
        { label: 'Pixelizar...', dividerBefore: true, onClick: () => openOrApplyFilter('pixelate', 'Pixelizar') },
        { label: 'Ruído / Grão...', onClick: () => openOrApplyFilter('noise', 'Ruído / Grão') },
        { label: 'Vinheta...', onClick: () => openOrApplyFilter('vignette', 'Vinheta') },
        { label: 'Detectar Bordas (Sobel)', dividerBefore: true, onClick: () => openOrApplyFilter('edge-detect', 'Detectar bordas') },
        { label: 'Relevo (Emboss)', onClick: () => openOrApplyFilter('emboss', 'Relevo') },
      ],
    },
    {
      id: 'view',
      label: 'Visualizar',
      items: [
        { label: showRulers ? 'Ocultar Réguas (px)' : 'Mostrar Réguas (px)', onClick: () => { setOpenTopMenu(null); setShowRulers((v) => !v); } },
        { label: showGrid ? 'Ocultar Grade Auxiliar' : 'Mostrar Grade Auxiliar', onClick: () => { setOpenTopMenu(null); setShowGrid((v) => !v); } },
        { label: showPaletteStrip ? 'Ocultar Paleta Rápida' : 'Mostrar Paleta Rápida', onClick: () => { setOpenTopMenu(null); setShowPaletteStrip((v) => !v); } },
        { label: showRightDock ? 'Ocultar Painel Lateral' : 'Mostrar Painel Lateral', onClick: () => { setOpenTopMenu(null); setShowRightDock((v) => !v); } },
        { label: 'Zoom 100%', dividerBefore: true, onClick: () => { setOpenTopMenu(null); setZoomPercent(100); } },
        { label: 'Zoom 200%', onClick: () => { setOpenTopMenu(null); setZoomPercent(200); } },
        { label: 'Inspecionar JSON', onClick: () => { setOpenTopMenu(null); setShowRightDock(true); setActiveDockTab('json'); } },
      ],
    },
  ];

  // Rendered top-to-bottom in the dock (reverse of internal draw stack)
  const dockLayers = useMemo(() => [...layers].reverse(), [layers]);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void processImportedFile(file, false);
      }}
      className="bg-[#23262a] border border-[#3f444c] text-slate-100 rounded-xl flex flex-col min-h-[640px] relative select-none overflow-hidden"
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json,image/png,image/jpeg,image/gif,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void processImportedFile(f, false);
        }}
        className="hidden"
      />
      <input
        ref={importAsLayerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void processImportedFile(f, true);
        }}
        className="hidden"
      />

      {/* Classic GIMP Top Title + Menu Bar */}
      <div
        ref={menuBarRef}
        className="bg-[#1c1f23] border-b border-[#383d45] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 relative z-40"
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          <div className="w-6 h-6 rounded bg-amber-600/90 flex items-center justify-center shrink-0 mr-1" title="GNU Image Studio (inspirado no GIMP)">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <input
            type="text"
            aria-label="Nome do projeto"
            value={projectMeta.title}
            onChange={(e) => setProjectMeta((prev) => ({ ...prev, title: e.target.value.slice(0, 120) }))}
            className="bg-[#2b2e33] hover:bg-[#34383f] focus:bg-white focus:text-slate-900 text-[11px] font-semibold px-2 py-0.5 rounded border border-[#3f444c] focus:outline-none w-36 sm:w-44 mr-1"
          />

          <nav className="flex flex-wrap items-center gap-0.5" aria-label="Menus do editor">
            {menuDefs.map((menu) => (
              <div key={menu.id} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenTopMenu((curr) => (curr === menu.id ? null : menu.id))}
                  className={`px-2 py-1 text-[11px] rounded transition-colors cursor-pointer ${
                    openTopMenu === menu.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-200 hover:bg-[#353941]'
                  }`}
                >
                  {menu.label}
                </button>
                {openTopMenu === menu.id && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-1 w-60 bg-[#2b2e33] border border-[#4a4f5a] rounded-lg shadow-2xl py-1 z-50 text-[11px]"
                  >
                    {menu.items.map((item) => (
                      <React.Fragment key={item.label}>
                        {item.dividerBefore && <div className="my-1 border-t border-[#3f444c]" />}
                        <button
                          type="button"
                          role="menuitem"
                          disabled={item.disabled}
                          onClick={item.onClick}
                          className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-slate-100 hover:bg-sky-600 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                        >
                          <span className="truncate">{item.label}</span>
                          {item.shortcut && (
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </div>

        {/* Quick Export Actions */}
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdxState <= 0}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded bg-[#2b2e33] hover:bg-[#3a3f48] border border-[#3f444c] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdxState >= historyItems.length - 1}
            title="Refazer (Ctrl+Y)"
            className="p-1.5 rounded bg-[#2b2e33] hover:bg-[#3a3f48] border border-[#3f444c] disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleExportFormat('png')}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportFormat('jpg')}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded cursor-pointer"
          >
            <span>JPG</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportFormat('json')}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded cursor-pointer"
          >
            <Braces className="w-3 h-3" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRightDock((v) => !v)}
            title={showRightDock ? 'Ocultar dock lateral' : 'Mostrar dock lateral'}
            className="p-1.5 rounded bg-[#2b2e33] hover:bg-[#3a3f48] border border-[#3f444c] cursor-pointer"
          >
            {showRightDock ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Contextual Tool Options Strip */}
      <div className="bg-[#2b2e33] border-b border-[#3f444c] px-3 py-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-200">
        <div className="flex items-center gap-1.5 font-semibold text-sky-300 pr-2 border-r border-[#454a54]">
          <activeToolMeta.icon className="w-3.5 h-3.5" />
          <span>{activeToolMeta.label}</span>
          <span className="text-[10px] font-mono text-slate-400">({activeToolMeta.shortcut})</span>
        </div>

        {(activeTool === 'pencil' ||
          activeTool === 'brush' ||
          activeTool === 'airbrush' ||
          activeTool === 'eraser' ||
          activeTool === 'clone' ||
          activeTool === 'dodge-burn' ||
          activeTool === 'line' ||
          activeTool === 'rect' ||
          activeTool === 'ellipse') && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-400">Tam:</span>
            <input
              type="range"
              min={1}
              max={64}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-sky-500 cursor-pointer"
            />
            <span className="w-9 font-mono tabular-nums text-right">{brushSize}px</span>
          </label>
        )}

        {(activeTool === 'brush' ||
          activeTool === 'airbrush' ||
          activeTool === 'eraser' ||
          activeTool === 'gradient' ||
          activeTool === 'clone' ||
          activeTool === 'dodge-burn' ||
          activeTool === 'line' ||
          activeTool === 'rect' ||
          activeTool === 'ellipse' ||
          activeTool === 'text') && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-400">Opac:</span>
            <input
              type="range"
              min={5}
              max={100}
              value={brushOpacity}
              onChange={(e) => setBrushOpacity(Number(e.target.value))}
              className="w-16 accent-sky-500 cursor-pointer"
            />
            <span className="w-8 font-mono tabular-nums text-right">{brushOpacity}%</span>
          </label>
        )}

        {(activeTool === 'brush' || activeTool === 'eraser') && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-400">Dureza:</span>
            <input
              type="range"
              min={0}
              max={100}
              value={brushHardness}
              onChange={(e) => setBrushHardness(Number(e.target.value))}
              className="w-16 accent-sky-500 cursor-pointer"
            />
            <span className="w-8 font-mono tabular-nums text-right">{brushHardness}%</span>
          </label>
        )}

        {(activeTool === 'fill' || activeTool === 'fuzzy-select') && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-400">Tolerância:</span>
            <input
              type="range"
              min={0}
              max={120}
              value={fillTolerance}
              onChange={(e) => setFillTolerance(Number(e.target.value))}
              className="w-20 accent-sky-500 cursor-pointer"
            />
            <span className="w-7 font-mono tabular-nums text-right">{fillTolerance}</span>
          </label>
        )}

        {(activeTool === 'rect' || activeTool === 'ellipse') && (
          <div className="inline-flex items-center gap-1 bg-[#1e2126] p-0.5 rounded border border-[#3f444c]">
            {(
              [
                { id: 'outline', label: 'Contorno' },
                { id: 'filled', label: 'Sólida' },
                { id: 'both', label: 'Ambos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShapeFillMode(opt.id)}
                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                  shapeFillMode === opt.id ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {activeTool === 'gradient' && (
          <div className="inline-flex items-center gap-1 bg-[#1e2126] p-0.5 rounded border border-[#3f444c]">
            {(['linear', 'radial'] as const).map((gt) => (
              <button
                key={gt}
                type="button"
                onClick={() => setGradientType(gt)}
                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                  gradientType === gt ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300'
                }`}
              >
                {gt === 'linear' ? 'Linear' : 'Radial'}
              </button>
            ))}
          </div>
        )}

        {activeTool === 'dodge-burn' && (
          <div className="inline-flex items-center gap-1 bg-[#1e2126] p-0.5 rounded border border-[#3f444c]">
            {(['dodge', 'burn'] as const).map((dm) => (
              <button
                key={dm}
                type="button"
                onClick={() => setDodgeMode(dm)}
                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                  dodgeMode === dm ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300'
                }`}
              >
                {dm === 'dodge' ? 'Clarear' : 'Escurecer'}
              </button>
            ))}
          </div>
        )}

        {activeTool === 'clone' && (
          <span className="text-[10px] font-mono text-amber-300">
            {cloneSource ? `Origem: (${cloneSource.x}, ${cloneSource.y})` : 'Alt+Clique para definir origem'}
          </span>
        )}

        {activeTool === 'text' && (
          <div className="flex items-center gap-1.5">
            <select
              value={textFontFamily}
              onChange={(e) => setTextFontFamily(e.target.value)}
              className="h-6 px-1.5 text-[11px] bg-[#1e2126] border border-[#454a54] rounded text-slate-100"
            >
              {PAINT_FONTS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <input
              type="number"
              min={10}
              max={120}
              value={textFontSize}
              onChange={(e) => setTextFontSize(clamp(Number(e.target.value) || 24, 10, 120))}
              className="h-6 w-12 px-1 text-[11px] font-mono bg-[#1e2126] border border-[#454a54] rounded"
            />
            <button
              type="button"
              onClick={() => setTextBold((b) => !b)}
              className={`h-6 px-2 rounded border text-[11px] font-bold cursor-pointer ${
                textBold ? 'bg-sky-600 border-sky-500 text-white' : 'bg-[#1e2126] border-[#454a54] text-slate-300'
              }`}
            >
              N
            </button>
          </div>
        )}

        {activeSelection && (
          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-sky-300">
              Sel: {activeSelection.w}×{activeSelection.h}px
            </span>
            <button
              type="button"
              onClick={handleCropToSelection}
              className="px-2 py-0.5 text-[10px] bg-[#353941] hover:bg-sky-700 border border-[#4c515c] rounded cursor-pointer"
            >
              Recortar tela
            </button>
            <button
              type="button"
              onClick={handleDeleteSelection}
              className="px-2 py-0.5 text-[10px] bg-rose-900/60 hover:bg-rose-700 border border-rose-500/50 rounded cursor-pointer"
            >
              Apagar (Del)
            </button>
          </div>
        )}
      </div>

      {/* Optional Quick Color Palette Strip */}
      {showPaletteStrip && (
        <div className="bg-[#23262a] border-b border-[#383d45] px-3 py-1 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {MS_PAINT_PALETTE.slice(0, 18).map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => (activeColorSlot === 'bg' ? setBgColor(hex) : setFgColor(hex))}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setBgColor(hex);
                }}
                style={{ backgroundColor: hex }}
                title={`${hex.toUpperCase()} (Esq = Frente · Dir = Fundo)`}
                className="w-4 h-4 rounded-xs border border-[#525763] hover:scale-110 transition-transform cursor-pointer"
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5 ml-auto text-[10px] text-slate-400">
            <span>Rápido:</span>
            <button type="button" onClick={() => openOrApplyFilter('brightness-contrast', 'Brilho e Contraste')} className="px-1.5 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-200 cursor-pointer">
              Brilho/Contr.
            </button>
            <button type="button" onClick={() => openOrApplyFilter('hue-saturation', 'Matiz e Saturação')} className="px-1.5 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-200 cursor-pointer">
              Matiz/Sat.
            </button>
            <button type="button" onClick={() => openOrApplyFilter('blur', 'Desfoque Gaussiano')} className="px-1.5 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-200 cursor-pointer">
              Desfoque
            </button>
            <button type="button" onClick={() => openOrApplyFilter('grayscale', 'Dessaturar')} className="px-1.5 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-200 cursor-pointer">
              P&amp;B
            </button>
            <button type="button" onClick={() => openOrApplyFilter('invert', 'Inverter cores')} className="px-1.5 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-200 cursor-pointer">
              Inverter
            </button>
          </div>
        </div>
      )}

      {/* Status Notice */}
      {statusNotice && (
        <div
          className={`px-3 py-1 border-b text-[11px] flex items-center justify-between gap-2 ${
            statusNotice.tone === 'error'
              ? 'bg-rose-950/80 border-rose-500/40 text-rose-200'
              : statusNotice.tone === 'info'
              ? 'bg-sky-950/80 border-sky-500/40 text-sky-200'
              : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main GIMP 3-Column Studio */}
      <div className="flex-1 flex min-h-[420px] overflow-hidden relative">
        {/* LEFT: GIMP Toolbox */}
        <aside className="w-16 sm:w-[76px] bg-[#2b2e33] border-r border-[#3f444c] p-1.5 flex flex-col justify-between gap-2 shrink-0 overflow-y-auto">
          <div className="space-y-2">
            {TOOL_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500 px-0.5 truncate">
                  {group.title}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {group.tools.map((tool) => {
                    const Icon = tool.icon;
                    const active = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          if (textOverlay) commitTextOverlay();
                          setActiveTool(tool.id);
                        }}
                        title={`${tool.label} (${tool.shortcut}) — ${tool.hint}`}
                        aria-label={tool.label}
                        className={`aspect-square rounded flex items-center justify-center border transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                            : 'bg-[#353941] border-[#454a54] text-slate-200 hover:bg-[#414752]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Classic GIMP FG/BG Color Swatches */}
          <div className="pt-2 border-t border-[#3f444c] flex flex-col items-center gap-1.5">
            <div className="relative w-12 h-11">
              <button
                type="button"
                onClick={() => setActiveColorSlot('bg')}
                title={`Cor de Fundo: ${bgColor.toUpperCase()}`}
                style={{ backgroundColor: bgColor }}
                className={`absolute bottom-0 right-0 w-7 h-7 rounded-xs border-2 cursor-pointer ${
                  activeColorSlot === 'bg' ? 'border-sky-400 z-10' : 'border-slate-300'
                }`}
              />
              <button
                type="button"
                onClick={() => setActiveColorSlot('fg')}
                title={`Cor de Frente: ${fgColor.toUpperCase()}`}
                style={{ backgroundColor: fgColor }}
                className={`absolute top-0 left-0 w-7 h-7 rounded-xs border-2 cursor-pointer ${
                  activeColorSlot === 'fg' ? 'border-sky-400 z-20' : 'border-slate-100 z-10'
                }`}
              />
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const prevFg = fgColor;
                  setFgColor(bgColor);
                  setBgColor(prevFg);
                }}
                title="Inverter Frente/Fundo (X)"
                className="px-1.5 py-0.5 text-[10px] rounded bg-[#353941] hover:bg-[#454a54] border border-[#4a4f5a] cursor-pointer"
              >
                ⇄
              </button>
              <button
                type="button"
                onClick={() => {
                  setFgColor('#000000');
                  setBgColor('#ffffff');
                }}
                title="Redefinir Preto/Branco (D)"
                className="px-1.5 py-0.5 text-[10px] rounded bg-[#353941] hover:bg-[#454a54] border border-[#4a4f5a] cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            </div>
            <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#353941] hover:bg-[#454a54] border border-[#4a4f5a] text-[10px] cursor-pointer">
              <input
                type="color"
                aria-label="Escolher cor personalizada"
                value={activeColorSlot === 'bg' ? bgColor : fgColor}
                onChange={(e) => {
                  const v = sanitizePaintHexColor(e.target.value, '#000000');
                  if (activeColorSlot === 'bg') setBgColor(v);
                  else setFgColor(v);
                }}
                className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
              />
              <span>{activeColorSlot === 'bg' ? 'BG' : 'FG'}</span>
            </label>
          </div>
        </aside>

        {/* CENTER: Viewport with Optional Rulers + Checkerboard Alpha Canvas */}
        <div className="flex-1 overflow-auto bg-[#1b1d21] p-4 sm:p-6 flex items-start justify-center relative">
          {isDragOver && (
            <div className="absolute inset-3 z-30 bg-sky-950/80 border-2 border-dashed border-sky-400 rounded-xl flex flex-col items-center justify-center text-white pointer-events-none">
              <ImageIcon className="w-10 h-10 mb-2 text-sky-300" />
              <p className="text-sm font-semibold">Solte aqui seu .json ou imagem</p>
              <p className="text-xs text-sky-200 mt-1">JSON, PNG, JPG, GIF ou WebP</p>
            </div>
          )}

          <div className="inline-grid grid-cols-[auto_auto] grid-rows-[auto_auto] shrink-0">
            {/* Ruler Corner */}
            {showRulers && (
              <div className="w-6 h-5 bg-[#26292e] border-b border-r border-[#3f444c] flex items-center justify-center text-[8px] font-mono text-slate-400">
                px
              </div>
            )}
            {/* Top Horizontal Ruler */}
            {showRulers && (
              <div
                style={{ width: `${displayWidthPx}px` }}
                className="h-5 bg-[#26292e] border-b border-[#3f444c] relative overflow-hidden"
              >
                {Array.from({ length: Math.ceil(projectMeta.width / rulerStep) + 1 }, (_, i) => i * rulerStep).map((px) => (
                  <span
                    key={`rx-${px}`}
                    style={{ left: `${Math.round((px * zoomPercent) / 100)}px` }}
                    className="absolute bottom-0 h-2.5 border-l border-[#525866] pl-0.5 text-[8px] font-mono text-slate-400 leading-none"
                  >
                    {px}
                  </span>
                ))}
              </div>
            )}
            {/* Left Vertical Ruler */}
            {showRulers && (
              <div
                style={{ height: `${displayHeightPx}px` }}
                className="w-6 bg-[#26292e] border-r border-[#3f444c] relative overflow-hidden"
              >
                {Array.from({ length: Math.ceil(projectMeta.height / rulerStep) + 1 }, (_, i) => i * rulerStep).map((py) => (
                  <span
                    key={`ry-${py}`}
                    style={{ top: `${Math.round((py * zoomPercent) / 100)}px` }}
                    className="absolute right-0.5 border-t border-[#525866] pt-0.5 text-[8px] font-mono text-slate-400 leading-none"
                  >
                    {py}
                  </span>
                ))}
              </div>
            )}

            {/* Artboard with Transparency Checkerboard */}
            <div
              style={{
                width: `${displayWidthPx}px`,
                height: `${displayHeightPx}px`,
                backgroundImage:
                  'linear-gradient(45deg, #2d3138 25%, transparent 25%), linear-gradient(-45deg, #2d3138 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d3138 75%), linear-gradient(-45deg, transparent 75%, #2d3138 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                backgroundColor: '#3f444d',
              }}
              className="relative shadow-2xl border border-[#525866]"
            >
              <canvas
                ref={displayCanvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={finishCanvasPointerSession}
                onPointerCancel={finishCanvasPointerSession}
                onPointerLeave={() => setCursorPos(null)}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  width: '100%',
                  height: '100%',
                  imageRendering: zoomPercent >= 150 ? 'pixelated' : 'auto',
                  cursor: activeTool === 'text' ? 'text' : 'crosshair',
                }}
                className="block touch-none"
              />
              <canvas
                ref={previewCanvasRef}
                style={{
                  width: '100%',
                  height: '100%',
                  imageRendering: zoomPercent >= 150 ? 'pixelated' : 'auto',
                }}
                className="absolute inset-0 pointer-events-none block"
              />

              {/* Pixel Grid */}
              {showGrid && zoomPercent >= 100 && (
                <div
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(56,189,248,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.22) 1px, transparent 1px)',
                    backgroundSize: `${Math.max(8, Math.round((16 * zoomPercent) / 100))}px ${Math.max(8, Math.round((16 * zoomPercent) / 100))}px`,
                  }}
                  className="absolute inset-0 pointer-events-none"
                />
              )}

              {/* Floating Text Input */}
              {textOverlay && (
                <div
                  style={{
                    left: `${(textOverlay.x * zoomPercent) / 100}px`,
                    top: `${(textOverlay.y * zoomPercent) / 100}px`,
                  }}
                  className="absolute z-20 bg-white/95 border-2 border-dashed border-sky-500 rounded p-1.5 shadow-xl min-w-[200px]"
                >
                  <textarea
                    ref={textAreaRef}
                    rows={2}
                    value={textOverlay.value}
                    onChange={(e) => setTextOverlay((p) => (p ? { ...p, value: e.target.value } : null))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        commitTextOverlay();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setTextOverlay(null);
                      }
                    }}
                    placeholder="Digite o texto..."
                    style={{
                      color: fgColor,
                      fontFamily: textFontFamily,
                      fontSize: `${Math.min(32, Math.max(12, textFontSize))}px`,
                      fontWeight: textBold ? 'bold' : 'normal',
                    }}
                    className="w-full bg-transparent focus:outline-none resize min-w-[180px]"
                  />
                  <div className="flex justify-end gap-1 mt-1 pt-1 border-t border-slate-200">
                    <button type="button" onClick={() => setTextOverlay(null)} className="px-2 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer">
                      Cancelar
                    </button>
                    <button type="button" onClick={commitTextOverlay} className="px-2 py-0.5 text-[10px] font-semibold bg-sky-600 text-white rounded hover:bg-sky-700 cursor-pointer">
                      Aplicar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: GIMP Dockable Panels (Camadas, Histograma, Histórico, JSON) */}
        {showRightDock && (
          <aside className="w-64 sm:w-72 bg-[#2b2e33] border-l border-[#3f444c] flex flex-col shrink-0 overflow-hidden">
            {/* Dock Tabs */}
            <div className="grid grid-cols-4 bg-[#23262a] border-b border-[#3f444c] text-[10px] font-semibold">
              {(
                [
                  { id: 'layers' as DockTab, label: 'Camadas', icon: Layers },
                  { id: 'histogram' as DockTab, label: 'Histog.', icon: BarChart3 },
                  { id: 'history' as DockTab, label: 'Histór.', icon: History },
                  { id: 'json' as DockTab, label: 'JSON', icon: Braces },
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeDockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveDockTab(tab.id)}
                    className={`py-2 px-1 flex flex-col items-center gap-0.5 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500 text-sky-300 bg-[#2b2e33]'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* DOCK: LAYERS */}
            {activeDockTab === 'layers' && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Active layer blend mode & opacity */}
                {activeLayer && (
                  <div className="p-2.5 border-b border-[#3f444c] space-y-2 text-[11px]">
                    <label className="flex items-center gap-2">
                      <span className="text-slate-400 shrink-0">Modo:</span>
                      <select
                        value={activeLayer.blendMode}
                        onChange={(e) => {
                          const mode = e.target.value as GimpBlendMode;
                          setLayers((prev) => prev.map((l) => (l.id === activeLayer.id ? { ...l, blendMode: mode } : l)));
                        }}
                        className="flex-1 h-7 px-1.5 bg-[#1e2126] border border-[#454a54] rounded text-[11px] text-slate-100"
                      >
                        {GIMP_BLEND_MODES.map((m) => (
                          <option key={m.id} value={m.id}>{m.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      <span className="text-slate-400 shrink-0">Opac:</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeLayer.opacity}
                        onChange={(e) => {
                          const op = Number(e.target.value);
                          setLayers((prev) => prev.map((l) => (l.id === activeLayer.id ? { ...l, opacity: op } : l)));
                        }}
                        className="flex-1 accent-sky-500 cursor-pointer"
                      />
                      <span className="w-8 font-mono tabular-nums text-right text-slate-200">{activeLayer.opacity}%</span>
                    </label>
                  </div>
                )}

                {/* Layer Stack */}
                <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                  {dockLayers.map((layer) => {
                    const isSelected = layer.id === activeLayerId;
                    return (
                      <div
                        key={layer.id}
                        onClick={() => setActiveLayerId(layer.id)}
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-900/45 border-sky-500/70'
                            : 'bg-[#25282d] border-[#3a3e47] hover:bg-[#31353c]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)));
                          }}
                          title={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                          className="p-1 text-slate-300 hover:text-white cursor-pointer shrink-0"
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                        </button>
                        <div
                          style={{
                            backgroundImage:
                              'linear-gradient(45deg, #2d3138 25%, transparent 25%), linear-gradient(-45deg, #2d3138 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d3138 75%), linear-gradient(-45deg, transparent 75%, #2d3138 75%)',
                            backgroundSize: '8px 8px',
                            backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
                          }}
                          className="w-10 h-7 rounded-xs border border-[#4d5360] overflow-hidden shrink-0 bg-[#3f444d]"
                        >
                          {layer.thumbUrl && <img src={layer.thumbUrl} alt="" className="w-full h-full object-contain" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          {renamingLayerId === layer.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onBlur={() => {
                                const trimmed = renameDraft.trim();
                                if (trimmed) {
                                  setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, name: trimmed.slice(0, 40) } : l)));
                                }
                                setRenamingLayerId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                if (e.key === 'Escape') setRenamingLayerId(null);
                              }}
                              className="w-full px-1 py-0.5 text-[11px] bg-white text-slate-900 rounded focus:outline-none"
                            />
                          ) : (
                            <p
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setRenamingLayerId(layer.id);
                                setRenameDraft(layer.name);
                              }}
                              className="text-[11px] font-medium text-slate-100 truncate"
                              title="Clique duplo para renomear"
                            >
                              {layer.name}
                            </p>
                          )}
                          <p className="text-[9px] font-mono text-slate-400 truncate">
                            {GIMP_BLEND_MODES.find((m) => m.id === layer.blendMode)?.label} · {layer.opacity}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, locked: !l.locked } : l)));
                          }}
                          title={layer.locked ? 'Desbloquear camada' : 'Bloquear edição'}
                          className="p-1 text-slate-400 hover:text-amber-300 cursor-pointer shrink-0"
                        >
                          {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3" />}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Layer Footer Toolbar */}
                <div className="p-1.5 border-t border-[#3f444c] bg-[#23262a] flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    <button type="button" onClick={() => handleAddLayer()} title="Nova camada transparente" className="p-1.5 rounded hover:bg-[#3a3f48] text-slate-200 cursor-pointer">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={handleDuplicateLayer} title="Duplicar camada ativa" className="p-1.5 rounded hover:bg-[#3a3f48] text-slate-200 cursor-pointer">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => handleMoveLayer('up')} title="Subir camada" className="p-1.5 rounded hover:bg-[#3a3f48] text-slate-200 cursor-pointer">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => handleMoveLayer('down')} title="Descer camada" className="p-1.5 rounded hover:bg-[#3a3f48] text-slate-200 cursor-pointer">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={handleMergeDown} title="Mesclar com camada abaixo" className="p-1.5 rounded hover:bg-[#3a3f48] text-slate-200 cursor-pointer">
                      <Combine className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteLayer()}
                    disabled={layers.length <= 1}
                    title="Excluir camada ativa"
                    className="p-1.5 rounded hover:bg-rose-900/60 text-rose-300 disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* DOCK: HISTOGRAM */}
            {activeDockTab === 'histogram' && (
              <div className="p-3 space-y-3 text-[11px] flex-1 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-100">Histograma RGB</span>
                  <button type="button" onClick={refreshHistogram} className="px-2 py-0.5 text-[10px] bg-[#353941] hover:bg-[#454a54] rounded cursor-pointer">
                    Atualizar
                  </button>
                </div>
                <div className="h-36 bg-[#1b1d21] border border-[#3f444c] rounded-lg p-1.5 overflow-hidden">
                  {histogram ? (
                    <svg viewBox="0 0 128 80" preserveAspectRatio="none" className="w-full h-full">
                      {(['r', 'g', 'b', 'lum'] as const).map((ch) => {
                        const arr = histogram[ch];
                        const pts = arr
                          .map((v, i) => `${(i / Math.max(1, arr.length - 1)) * 128},${80 - v * 76}`)
                          .join(' ');
                        const color =
                          ch === 'r' ? 'rgba(248,113,113,0.75)' : ch === 'g' ? 'rgba(74,222,128,0.75)' : ch === 'b' ? 'rgba(96,165,250,0.75)' : 'rgba(241,245,249,0.9)';
                        return <polyline key={ch} fill="none" stroke={color} strokeWidth={ch === 'lum' ? '1.3' : '0.9'} points={pts} />;
                      })}
                    </svg>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-500">Sem dados</div>
                  )}
                </div>
                {histogram && (
                  <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                    <div className="bg-[#23262a] border border-[#3f444c] rounded p-2">
                      <p className="text-slate-400 font-sans">Média (Lum.)</p>
                      <p className="text-sm font-bold text-white">{histogram.meanBrightness} / 255</p>
                    </div>
                    <div className="bg-[#23262a] border border-[#3f444c] rounded p-2">
                      <p className="text-slate-400 font-sans">Pixels</p>
                      <p className="text-sm font-bold text-white">{histogram.totalPixels.toLocaleString('pt-BR')}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DOCK: UNDO HISTORY */}
            {activeDockTab === 'history' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-3 py-2 border-b border-[#3f444c] text-[10px] text-slate-400 flex items-center justify-between">
                  <span>Clique para voltar a qualquer etapa</span>
                  <span className="font-mono">{historyIdxState + 1}/{historyItems.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                  {historyItems.map((item, idx) => {
                    const current = idx === historyIdxState;
                    const future = idx > historyIdxState;
                    return (
                      <button
                        key={`hist-${idx}-${item.timestamp}`}
                        type="button"
                        onClick={() => jumpToHistoryIndex(idx)}
                        className={`w-full px-2.5 py-1.5 rounded text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer border ${
                          current
                            ? 'bg-sky-700/60 border-sky-400 text-white font-semibold'
                            : future
                            ? 'bg-[#23262a] border-transparent text-slate-500 hover:bg-[#31353c]'
                            : 'bg-[#25282d] border-transparent text-slate-200 hover:bg-[#31353c]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="text-[9px] font-mono shrink-0 opacity-75">{item.timestamp}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DOCK: JSON INSPECTOR */}
            {activeDockTab === 'json' && (
              <div className="flex-1 flex flex-col min-h-0 bg-[#1a1d21]">
                <div className="px-2.5 py-1.5 border-b border-[#3f444c] flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{formatBytes(liveJsonSizeBytes)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(JSON.stringify(liveModelPreview, null, 2));
                      setCopiedJson(true);
                      window.setTimeout(() => setCopiedJson(false), 1600);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2f333a] hover:bg-[#3f444c] text-slate-100 cursor-pointer"
                  >
                    {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJson ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <pre className="flex-1 p-2.5 text-[10px] font-mono text-emerald-300 overflow-auto leading-relaxed select-text">
                  {JSON.stringify(liveModelPreview, null, 2)}
                </pre>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="bg-[#1c1f23] border-t border-[#383d45] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-slate-200">{cursorPos ? `${cursorPos.x}, ${cursorPos.y} px` : '—'}</span>
          <span>·</span>
          <span>{projectMeta.width} × {projectMeta.height} px</span>
          <span>·</span>
          <span>{layers.length} camada(s)</span>
          {activeLayer && (
            <>
              <span>·</span>
              <span className="text-sky-300 truncate max-w-[160px]">{activeLayer.name}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRulers((v) => !v)}
            className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
              showRulers ? 'bg-sky-900/60 border-sky-500/60 text-sky-200' : 'bg-[#2b2e33] border-[#3f444c]'
            }`}
          >
            <Ruler className="w-3 h-3" />
            <span>Réguas</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
              showGrid ? 'bg-sky-900/60 border-sky-500/60 text-sky-200' : 'bg-[#2b2e33] border-[#3f444c]'
            }`}
          >
            <Grid className="w-3 h-3" />
            <span>Grade</span>
          </button>
          <div className="flex items-center gap-1 bg-[#2b2e33] border border-[#3f444c] rounded px-1">
            <button type="button" onClick={() => handleStepZoom(-1)} aria-label="Reduzir zoom" className="p-0.5 hover:text-white cursor-pointer">
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="w-9 text-center text-slate-100 font-semibold">{zoomPercent}%</span>
            <button type="button" onClick={() => handleStepZoom(1)} aria-label="Ampliar zoom" className="p-0.5 hover:text-white cursor-pointer">
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive GIMP Filter Dialog */}
      {filterDialog && (
        <GimpFilterDialog
          kind={filterDialog.kind}
          sourceImageData={filterDialog.source}
          hasSelection={Boolean(activeSelection)}
          onCancel={() => setFilterDialog(null)}
          onApply={(params) => {
            const { kind, source, bounds } = filterDialog;
            setFilterDialog(null);
            const target = getActiveEditableLayer();
            if (!target) return;
            const out = applyGimpFilterToImageData(source, kind, params);
            target.ctx.putImageData(out, bounds.x, bounds.y);
            pushHistory(`Filtro: ${kind}`, undefined, true);
            showNotice(`Ajuste aplicado à camada "${target.meta.name}".`, 'ok');
          }}
        />
      )}

      {/* Resize Modal */}
      {resizeModalOpen && (
        <div role="dialog" aria-modal="true" onClick={() => setResizeModalOpen(false)} className="fixed inset-0 z-[96] bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmResize} onClick={(e) => e.stopPropagation()} className="bg-[#2b2e33] border border-[#454952] text-slate-100 rounded-xl shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-[#23262a] border-b border-[#3f444c] flex items-center justify-between">
              <span className="font-bold">Redimensionar Tela</span>
              <button type="button" onClick={() => setResizeModalOpen(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {PAINT_CANVAS_PRESETS.map((p) => (
                  <button key={p.label} type="button" onClick={() => { setResizeWInput(p.width); setResizeHInput(p.height); }} className="px-2 py-1 text-[10px] bg-[#353941] hover:bg-[#454a54] rounded border border-[#4a4f5a] cursor-pointer">
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-slate-300 font-semibold">Largura (px)</span>
                  <input type="number" min={64} max={2400} value={resizeWInput} onChange={(e) => setResizeWInput(Number(e.target.value) || 800)} className="w-full h-8 px-2.5 bg-[#1e2126] border border-[#454a54] rounded font-mono" />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-300 font-semibold">Altura (px)</span>
                  <input type="number" min={64} max={1800} value={resizeHInput} onChange={(e) => setResizeHInput(Number(e.target.value) || 520)} className="w-full h-8 px-2.5 bg-[#1e2126] border border-[#454a54] rounded font-mono" />
                </label>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={resizeStretch} onChange={(e) => setResizeStretch(e.target.checked)} />
                <span>Escalar conteúdo das camadas para o novo tamanho</span>
              </label>
            </div>
            <div className="px-4 py-2.5 bg-[#23262a] border-t border-[#3f444c] flex justify-end gap-2">
              <button type="button" onClick={() => setResizeModalOpen(false)} className="px-3 py-1.5 bg-[#353941] border border-[#4c515c] rounded cursor-pointer">Cancelar</button>
              <button type="submit" className="px-3 py-1.5 font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded cursor-pointer">Aplicar</button>
            </div>
          </form>
        </div>
      )}

      {/* Saved Models Library Modal */}
      {libraryModalOpen && (
        <div role="dialog" aria-modal="true" onClick={() => setLibraryModalOpen(false)} className="fixed inset-0 z-[96] bg-black/60 flex items-center justify-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="bg-[#2b2e33] border border-[#454952] text-slate-100 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-[#23262a] border-b border-[#3f444c] flex items-center justify-between">
              <span className="font-bold">Modelos Salvos (.json)</span>
              <button type="button" onClick={() => setLibraryModalOpen(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {savedPaintJsonModels.length === 0 ? (
                <div className="text-center py-6 space-y-2 text-slate-400">
                  <FolderOpen className="w-8 h-8 mx-auto text-slate-600" />
                  <p>Nenhum modelo salvo no banco.</p>
                </div>
              ) : (
                savedPaintJsonModels.map((jf) => (
                  <button
                    key={jf.id}
                    type="button"
                    onClick={() => {
                      const parsed = parseImportedPaintJson(jf.payload, jf.fileName);
                      if (parsed.ok) {
                        void loadProjectOntoCanvas(parsed.project, `Modelo "${jf.fileName}" carregado.`);
                        setLibraryModalOpen(false);
                      } else showNotice(parsed.error, 'error');
                    }}
                    className="w-full p-2.5 bg-[#23262a] hover:bg-[#343942] border border-[#3f444c] rounded-lg text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-white truncate">{jf.fileName}</p>
                      <p className="text-[10px] text-slate-400 truncate">{jf.description || 'Modelo JSON'}</p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{formatBytes(jf.sizeBytes)}</span>
                  </button>
                ))
              )}
            </div>
            <div className="px-4 py-2.5 bg-[#23262a] border-t border-[#3f444c] flex items-center justify-between">
              <button type="button" onClick={() => { setLibraryModalOpen(false); fileInputRef.current?.click(); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#353941] hover:bg-[#454a54] border border-[#4c515c] rounded cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Importar arquivo</span>
              </button>
              <button type="button" onClick={() => setLibraryModalOpen(false)} className="px-3 py-1.5 font-semibold bg-sky-600 rounded cursor-pointer">Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Save Model to Firestore Modal */}
      {saveDialogOpen && (
        <div role="dialog" aria-modal="true" onClick={() => setSaveDialogOpen(false)} className="fixed inset-0 z-[96] bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveToFirestoreSubmit} onClick={(e) => e.stopPropagation()} className="bg-[#2b2e33] border border-[#454952] text-slate-100 rounded-xl shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-[#23262a] border-b border-[#3f444c] flex items-center justify-between">
              <span className="font-bold inline-flex items-center gap-1.5"><CloudUpload className="w-4 h-4 text-sky-400" /> Salvar Modelo no Banco</span>
              <button type="button" onClick={() => setSaveDialogOpen(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block space-y-1">
                <span className="font-semibold">Nome do arquivo (.json)</span>
                <input type="text" required value={saveFileNameInput} onChange={(e) => setSaveFileNameInput(e.target.value)} className="w-full h-8 px-2.5 bg-[#1e2126] border border-[#454a54] rounded font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Descrição</span>
                <input type="text" value={saveDescriptionInput} onChange={(e) => setSaveDescriptionInput(e.target.value)} className="w-full h-8 px-2.5 bg-[#1e2126] border border-[#454a54] rounded" />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={savePublishPublic} onChange={(e) => setSavePublishPublic(e.target.checked)} />
                <span>Publicar na biblioteca do sistema</span>
              </label>
            </div>
            <div className="px-4 py-2.5 bg-[#23262a] border-t border-[#3f444c] flex justify-end gap-2">
              <button type="button" onClick={() => setSaveDialogOpen(false)} className="px-3 py-1.5 bg-[#353941] border border-[#4c515c] rounded cursor-pointer">Cancelar</button>
              <button type="submit" disabled={savingToFirestore} className="px-3 py-1.5 font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded disabled:opacity-50 cursor-pointer">
                {savingToFirestore ? 'Salvando...' : 'Salvar Modelo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

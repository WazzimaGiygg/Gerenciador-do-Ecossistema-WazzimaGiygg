import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Braces,
  Check,
  Circle,
  CloudUpload,
  Copy,
  Crop,
  Download,
  Eraser,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid,
  Image as ImageIcon,
  Minus,
  PaintBucket,
  Palette,
  Pencil,
  Pipette,
  Redo2,
  RotateCw,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BLUEPRINT_LIMITS, JsonFileRecord } from '../types';
import { computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';
import { dataUrlToBlob, exportBlobWithSaveDialog } from '../utils/fileDownload';
import { encodeImageDataToGifBlob } from '../utils/gifEncoder';
import {
  createEmptyPaintProject,
  drawOperationOnContext,
  floodFillCanvasContext,
  isWazzimaPaintPayload,
  MS_PAINT_PALETTE,
  normalizePaintFileName,
  PAINT_BRUSH_SIZES,
  PAINT_CANVAS_PRESETS,
  PaintOperation,
  PaintShapeFillMode,
  PaintToolId,
  parseImportedPaintJson,
  renderPaintProjectToCanvas,
  sanitizePaintHexColor,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WazzimaPaintProjectV1,
} from '../utils/paintProject';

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

interface CanvasHistorySnapshot {
  imageData: ImageData;
  width: number;
  height: number;
  operations: PaintOperation[];
  hadRasterSnapshot: boolean;
}

interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TOOL_ITEMS: Array<{
  id: PaintToolId;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pencil', label: 'Lápis', hint: 'Traço fino preciso', icon: Pencil },
  { id: 'brush', label: 'Pincel', hint: 'Traço suave ajustável', icon: Palette },
  { id: 'eraser', label: 'Borracha', hint: 'Apaga usando a Cor 2', icon: Eraser },
  { id: 'fill', label: 'Balde', hint: 'Preenchimento contínuo', icon: PaintBucket },
  { id: 'eyedropper', label: 'Conta-gotas', hint: 'Capturar cor da tela', icon: Pipette },
  { id: 'text', label: 'Texto', hint: 'Inserir texto na imagem', icon: Type },
  { id: 'line', label: 'Linha', hint: 'Linha reta (Shift = 45°)', icon: Minus },
  { id: 'rect', label: 'Retângulo', hint: 'Retângulo ou quadrado (Shift)', icon: Square },
  { id: 'ellipse', label: 'Elipse', hint: 'Elipse ou círculo (Shift)', icon: Circle },
  { id: 'select', label: 'Selecionar', hint: 'Selecionar e mover área', icon: Crop },
];

const PAINT_FONTS = ['Arial', 'Calibri', 'Georgia', 'Courier New', 'Verdana'] as const;
const ZOOM_STEPS = [50, 75, 100, 125, 150, 200, 300] as const;
const MAX_HISTORY_ENTRIES = 28;

function clampCoord(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function normalizeRect(x1: number, y1: number, x2: number, y2: number): SelectionRect {
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  return { x, y, w, h };
}

export const PaintEditorWindowContent: React.FC<PaintEditorWindowContentProps> = ({
  isAdmin,
  authorName,
  jsonFiles,
  incomingProjectSignal,
  onSaveJsonFile,
}) => {
  const initialProject = useMemo(() => createEmptyPaintProject(authorName, 800, 520), [authorName]);

  const [projectMeta, setProjectMeta] = useState<{
    id: string;
    title: string;
    author: string;
    width: number;
    height: number;
    backgroundColor: string;
    createdAtIso: string;
  }>({
    id: initialProject.id,
    title: initialProject.title,
    author: initialProject.author,
    width: initialProject.width,
    height: initialProject.height,
    backgroundColor: initialProject.backgroundColor,
    createdAtIso: initialProject.createdAtIso,
  });

  const [activeTool, setActiveTool] = useState<PaintToolId>('brush');
  const [strokeSize, setStrokeSize] = useState<number>(4);
  const [shapeFillMode, setShapeFillMode] = useState<PaintShapeFillMode>('outline');
  const [primaryColor, setPrimaryColor] = useState<string>('#000000');
  const [secondaryColor, setSecondaryColor] = useState<string>('#ffffff');
  const [activeColorSlot, setActiveColorSlot] = useState<'primary' | 'secondary'>('primary');

  const [textFontFamily, setTextFontFamily] = useState<string>('Arial');
  const [textFontSize, setTextFontSize] = useState<number>(24);
  const [textBold, setTextBold] = useState<boolean>(false);

  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [opsVersion, setOpsVersion] = useState<number>(0);

  const [activeSelection, setActiveSelection] = useState<SelectionRect | null>(null);
  const [textOverlay, setTextOverlay] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);

  const [showJsonInspector, setShowJsonInspector] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState<boolean>(false);
  const [resizeModalOpen, setResizeModalOpen] = useState<boolean>(false);
  const [resizeWInput, setResizeWInput] = useState<number>(800);
  const [resizeHInput, setResizeHInput] = useState<number>(520);
  const [resizeStretch, setResizeStretch] = useState<boolean>(false);

  const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
  const [saveFileNameInput, setSaveFileNameInput] = useState<string>('');
  const [saveDescriptionInput, setSaveDescriptionInput] = useState<string>('');
  const [savePublishPublic, setSavePublishPublic] = useState<boolean>(true);
  const [savingToFirestore, setSavingToFirestore] = useState<boolean>(false);

  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    tone: 'ok' | 'error' | 'info';
  } | null>(null);

  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  const operationsRef = useRef<PaintOperation[]>([]);
  const hasRasterBaselineRef = useRef<boolean>(false);
  const historyRef = useRef<CanvasHistorySnapshot[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const noticeTimerRef = useRef<number | null>(null);
  const lastIncomingSeqRef = useRef<number>(0);

  const drawSessionRef = useRef<
    | {
        mode: 'stroke';
        tool: 'pencil' | 'brush' | 'eraser';
        color: string;
        size: number;
        points: Array<[number, number]>;
      }
    | {
        mode: 'shape';
        tool: 'line' | 'rect' | 'ellipse';
        color: string;
        fillColor: string;
        size: number;
        fillMode: PaintShapeFillMode;
        startX: number;
        startY: number;
        currX: number;
        currY: number;
        shiftKey: boolean;
      }
    | {
        mode: 'select-new';
        startX: number;
        startY: number;
        currX: number;
        currY: number;
      }
    | {
        mode: 'select-move';
        origRect: SelectionRect;
        offsetX: number;
        offsetY: number;
        currX: number;
        currY: number;
        floatingCanvas: HTMLCanvasElement;
      }
    | null
  >(null);

  const projectMetaRef = useRef(projectMeta);
  projectMetaRef.current = projectMeta;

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
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(
      historyIndexRef.current >= 0 && historyIndexRef.current < historyRef.current.length - 1
    );
    setOpsVersion((v) => v + 1);
  }, []);

  const pushHistorySnapshot = useCallback(
    (opToAppend?: PaintOperation, markRaster = false) => {
      const canvas = mainCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (opToAppend) {
        operationsRef.current = [...operationsRef.current, opToAppend];
      }
      if (markRaster) {
        hasRasterBaselineRef.current = true;
      }

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const nextSnapshot: CanvasHistorySnapshot = {
        imageData,
        width: canvas.width,
        height: canvas.height,
        operations: [...operationsRef.current],
        hadRasterSnapshot: hasRasterBaselineRef.current,
      };

      const sliced = historyRef.current.slice(0, historyIndexRef.current + 1);
      sliced.push(nextSnapshot);
      if (sliced.length > MAX_HISTORY_ENTRIES) {
        sliced.shift();
      }
      historyRef.current = sliced;
      historyIndexRef.current = sliced.length - 1;
      syncHistoryFlags();
    },
    [syncHistoryFlags]
  );

  const resetHistoryWithCurrentCanvas = useCallback(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current = [
      {
        imageData,
        width: canvas.width,
        height: canvas.height,
        operations: [...operationsRef.current],
        hadRasterSnapshot: hasRasterBaselineRef.current,
      },
    ];
    historyIndexRef.current = 0;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  // Initial white canvas mount
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!canvas || !preview) return;
    canvas.width = initialProject.width;
    canvas.height = initialProject.height;
    preview.width = initialProject.width;
    preview.height = initialProject.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    operationsRef.current = [];
    hasRasterBaselineRef.current = false;
    resetHistoryWithCurrentCanvas();
  }, [initialProject.height, initialProject.width, resetHistoryWithCurrentCanvas]);

  const clearPreviewCanvas = useCallback(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const pctx = preview.getContext('2d');
    if (!pctx) return;
    pctx.clearRect(0, 0, preview.width, preview.height);
  }, []);

  // Draw dashed selection marquee when activeSelection exists
  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    const pctx = preview.getContext('2d');
    if (!pctx) return;
    if (drawSessionRef.current) return;
    pctx.clearRect(0, 0, preview.width, preview.height);
    if (!activeSelection || activeSelection.w < 2 || activeSelection.h < 2) return;

    pctx.save();
    pctx.strokeStyle = '#0f172a';
    pctx.lineWidth = 1;
    pctx.setLineDash([5, 4]);
    pctx.strokeRect(
      activeSelection.x + 0.5,
      activeSelection.y + 0.5,
      activeSelection.w,
      activeSelection.h
    );
    pctx.strokeStyle = '#ffffff';
    pctx.lineDashOffset = 4;
    pctx.strokeRect(
      activeSelection.x + 0.5,
      activeSelection.y + 0.5,
      activeSelection.w,
      activeSelection.h
    );
    pctx.restore();
  }, [activeSelection]);

  const loadProjectOntoCanvas = useCallback(
    async (project: WazzimaPaintProjectV1, noticeText?: string) => {
      const canvas = mainCanvasRef.current;
      const preview = previewCanvasRef.current;
      if (!canvas || !preview) return;

      const safeW = Math.min(2400, Math.max(64, Math.round(project.width || 800)));
      const safeH = Math.min(1800, Math.max(64, Math.round(project.height || 520)));
      preview.width = safeW;
      preview.height = safeH;
      clearPreviewCanvas();
      setActiveSelection(null);
      setTextOverlay(null);

      await renderPaintProjectToCanvas(canvas, { ...project, width: safeW, height: safeH });

      const nextMeta = {
        id: project.id,
        title: project.title,
        author: project.author || authorName,
        width: canvas.width,
        height: canvas.height,
        backgroundColor: project.backgroundColor || '#ffffff',
        createdAtIso: project.createdAtIso,
      };
      projectMetaRef.current = nextMeta;
      setProjectMeta(nextMeta);
      preview.width = canvas.width;
      preview.height = canvas.height;

      operationsRef.current = [...project.operations];
      hasRasterBaselineRef.current = Boolean(project.rasterSnapshotDataUrl);
      resetHistoryWithCurrentCanvas();
      if (noticeText) showNotice(noticeText, 'ok');
    },
    [authorName, clearPreviewCanvas, resetHistoryWithCurrentCanvas, showNotice]
  );

  // Sync incoming project from AppsFolder / FileExplorer
  useEffect(() => {
    if (!incomingProjectSignal) return;
    if (incomingProjectSignal.seq === lastIncomingSeqRef.current) return;
    lastIncomingSeqRef.current = incomingProjectSignal.seq;
    void loadProjectOntoCanvas(
      incomingProjectSignal.project,
      `Modelo "${incomingProjectSignal.project.title}" carregado no Paint.`
    );
  }, [incomingProjectSignal, loadProjectOntoCanvas]);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    const targetIdx = historyIndexRef.current - 1;
    const snap = historyRef.current[targetIdx];
    const canvas = mainCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!snap || !canvas || !preview) return;

    canvas.width = snap.width;
    canvas.height = snap.height;
    preview.width = snap.width;
    preview.height = snap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.putImageData(snap.imageData, 0, 0);

    historyIndexRef.current = targetIdx;
    operationsRef.current = [...snap.operations];
    hasRasterBaselineRef.current = snap.hadRasterSnapshot;
    setProjectMeta((prev) => ({ ...prev, width: snap.width, height: snap.height }));
    setActiveSelection(null);
    clearPreviewCanvas();
    syncHistoryFlags();
  }, [clearPreviewCanvas, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const targetIdx = historyIndexRef.current + 1;
    const snap = historyRef.current[targetIdx];
    const canvas = mainCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!snap || !canvas || !preview) return;

    canvas.width = snap.width;
    canvas.height = snap.height;
    preview.width = snap.width;
    preview.height = snap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.putImageData(snap.imageData, 0, 0);

    historyIndexRef.current = targetIdx;
    operationsRef.current = [...snap.operations];
    hasRasterBaselineRef.current = snap.hadRasterSnapshot;
    setProjectMeta((prev) => ({ ...prev, width: snap.width, height: snap.height }));
    setActiveSelection(null);
    clearPreviewCanvas();
    syncHistoryFlags();
  }, [clearPreviewCanvas, syncHistoryFlags]);

  const handleDeleteSelection = useCallback(() => {
    if (!activeSelection || activeSelection.w < 1 || activeSelection.h < 1) return;
    const canvas = mainCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const op: PaintOperation = {
      kind: 'clear-rect',
      color: secondaryColor,
      x: activeSelection.x,
      y: activeSelection.y,
      w: activeSelection.w,
      h: activeSelection.h,
    };
    drawOperationOnContext(ctx, op);
    pushHistorySnapshot(op);
    setActiveSelection(null);
    clearPreviewCanvas();
  }, [activeSelection, clearPreviewCanvas, pushHistorySnapshot, secondaryColor]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete selection, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeSelection) {
          e.preventDefault();
          handleDeleteSelection();
        }
      } else if (e.key === 'Escape') {
        setActiveSelection(null);
        setTextOverlay(null);
        clearPreviewCanvas();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSelection, clearPreviewCanvas, handleDeleteSelection, handleRedo, handleUndo]);

  const buildCurrentPaintProject = useCallback(
    (includeRasterSnapshot: boolean): WazzimaPaintProjectV1 => {
      const canvas = mainCanvasRef.current;
      const meta = projectMetaRef.current;
      const w = canvas?.width || meta.width;
      const h = canvas?.height || meta.height;

      // Limit structured operations for safe serialization
      const ops = operationsRef.current.slice(-2400);
      let rasterSnapshotDataUrl: string | undefined;
      if (includeRasterSnapshot && canvas) {
        try {
          const url = canvas.toDataURL('image/png');
          if (url.length <= 4_200_000) {
            rasterSnapshotDataUrl = url;
          }
        } catch {
          // Ignore snapshot encoding errors
        }
      }

      return {
        schema: WAZZIMA_PAINT_JSON_SCHEMA,
        id: meta.id,
        title: meta.title.trim() || 'Desenho_sem_titulo',
        author: meta.author || authorName,
        width: w,
        height: h,
        backgroundColor: meta.backgroundColor || '#ffffff',
        createdAtIso: meta.createdAtIso,
        updatedAtIso: new Date().toISOString(),
        operations: ops,
        ...(rasterSnapshotDataUrl ? { rasterSnapshotDataUrl } : {}),
      };
    },
    [authorName]
  );

  // Live JSON payload preview (lightweight structured ops only so inspector stays responsive)
  const liveModelPreview = useMemo(() => {
    void opsVersion;
    return buildCurrentPaintProject(false);
  }, [buildCurrentPaintProject, opsVersion, projectMeta]);

  const liveJsonSizeBytes = useMemo(() => computeJsonBytes(liveModelPreview), [liveModelPreview]);

  const getCanvasPointFromClient = (clientX: number, clientY: number): [number, number] => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const x = Math.round(clampCoord((clientX - rect.left) * scaleX, 0, canvas.width));
    const y = Math.round(clampCoord((clientY - rect.top) * scaleY, 0, canvas.height));
    return [x, y];
  };

  const commitTextOverlay = useCallback(() => {
    if (!textOverlay) return;
    const trimmed = textOverlay.value;
    if (!trimmed.trim()) {
      setTextOverlay(null);
      return;
    }
    const canvas = mainCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const op: PaintOperation = {
      kind: 'text',
      color: primaryColor,
      fontFamily: textFontFamily,
      fontSizePx: textFontSize,
      bold: textBold,
      text: trimmed,
      x: textOverlay.x,
      y: textOverlay.y,
    };
    drawOperationOnContext(ctx, op);
    pushHistorySnapshot(op);
    setTextOverlay(null);
  }, [primaryColor, pushHistorySnapshot, textBold, textFontFamily, textFontSize, textOverlay]);

  const constrainShapeEnd = (
    startX: number,
    startY: number,
    rawX: number,
    rawY: number,
    tool: 'line' | 'rect' | 'ellipse',
    shiftKey: boolean
  ): [number, number] => {
    if (!shiftKey) return [rawX, rawY];
    const dx = rawX - startX;
    const dy = rawY - startY;
    if (tool === 'line') {
      const angle = Math.atan2(dy, dx);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const dist = Math.hypot(dx, dy);
      return [
        Math.round(startX + Math.cos(snapped) * dist),
        Math.round(startY + Math.sin(snapped) * dist),
      ];
    }
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return [
      startX + (dx >= 0 ? side : -side),
      startY + (dy >= 0 ? side : -side),
    ];
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();

    if (textOverlay) {
      commitTextOverlay();
    }

    const canvas = mainCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const [x, y] = getCanvasPointFromClient(e.clientX, e.clientY);
    const isRightButton = e.button === 2;
    const activeColor = isRightButton ? secondaryColor : primaryColor;
    const altColor = isRightButton ? primaryColor : secondaryColor;

    if (activeTool === 'eyedropper') {
      const px = clampCoord(x, 0, canvas.width - 1);
      const py = clampCoord(y, 0, canvas.height - 1);
      const data = ctx.getImageData(px, py, 1, 1).data;
      const picked = rgbToHex(data[0], data[1], data[2]);
      if (isRightButton || activeColorSlot === 'secondary') {
        setSecondaryColor(picked);
      } else {
        setPrimaryColor(picked);
      }
      showNotice(`Cor capturada: ${picked.toUpperCase()}`, 'info');
      return;
    }

    if (activeTool === 'fill') {
      floodFillCanvasContext(ctx, x, y, activeColor);
      pushHistorySnapshot({ kind: 'fill', color: activeColor, x, y });
      return;
    }

    if (activeTool === 'text') {
      setActiveSelection(null);
      setTextOverlay({ x, y, value: '' });
      window.setTimeout(() => textAreaRef.current?.focus(), 30);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'select') {
      if (
        activeSelection &&
        activeSelection.w > 2 &&
        activeSelection.h > 2 &&
        x >= activeSelection.x &&
        x <= activeSelection.x + activeSelection.w &&
        y >= activeSelection.y &&
        y <= activeSelection.y + activeSelection.h
      ) {
        // Lift pixels into floating buffer
        const floating = document.createElement('canvas');
        floating.width = activeSelection.w;
        floating.height = activeSelection.h;
        const fctx = floating.getContext('2d');
        if (fctx) {
          fctx.drawImage(
            canvas,
            activeSelection.x,
            activeSelection.y,
            activeSelection.w,
            activeSelection.h,
            0,
            0,
            activeSelection.w,
            activeSelection.h
          );
          // Clear original region on main canvas with secondaryColor
          ctx.save();
          ctx.fillStyle = sanitizePaintHexColor(secondaryColor, '#ffffff');
          ctx.fillRect(activeSelection.x, activeSelection.y, activeSelection.w, activeSelection.h);
          ctx.restore();

          drawSessionRef.current = {
            mode: 'select-move',
            origRect: activeSelection,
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
        startX: x,
        startY: y,
        currX: x,
        currY: y,
      };
      return;
    }

    if (activeTool === 'pencil' || activeTool === 'brush' || activeTool === 'eraser') {
      setActiveSelection(null);
      clearPreviewCanvas();
      const effectiveColor =
        activeTool === 'eraser' ? (isRightButton ? primaryColor : secondaryColor) : activeColor;
      const effectiveSize =
        activeTool === 'pencil' ? Math.min(4, strokeSize) : activeTool === 'eraser' ? Math.max(6, strokeSize) : strokeSize;

      drawSessionRef.current = {
        mode: 'stroke',
        tool: activeTool,
        color: effectiveColor,
        size: effectiveSize,
        points: [[x, y]],
      };

      // Draw initial dot immediately
      drawOperationOnContext(ctx, {
        kind: 'stroke',
        tool: activeTool,
        color: effectiveColor,
        size: effectiveSize,
        points: [[x, y]],
      });
      return;
    }

    if (activeTool === 'line' || activeTool === 'rect' || activeTool === 'ellipse') {
      setActiveSelection(null);
      clearPreviewCanvas();
      drawSessionRef.current = {
        mode: 'shape',
        tool: activeTool,
        color: activeColor,
        fillColor: altColor,
        size: strokeSize,
        fillMode: shapeFillMode,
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

    const mainCtx = mainCanvasRef.current?.getContext('2d', { willReadFrequently: true });
    const preview = previewCanvasRef.current;
    const pctx = preview?.getContext('2d');

    if (sess.mode === 'stroke' && mainCtx) {
      const last = sess.points[sess.points.length - 1];
      if (last && last[0] === x && last[1] === y) return;
      mainCtx.save();
      mainCtx.strokeStyle = sess.color;
      mainCtx.lineWidth = sess.size;
      mainCtx.lineCap = sess.tool === 'pencil' ? 'square' : 'round';
      mainCtx.lineJoin = sess.tool === 'pencil' ? 'miter' : 'round';
      mainCtx.beginPath();
      mainCtx.moveTo(last[0], last[1]);
      mainCtx.lineTo(x, y);
      mainCtx.stroke();
      mainCtx.restore();
      sess.points.push([x, y]);
      return;
    }

    if (sess.mode === 'shape' && preview && pctx) {
      const [ex, ey] = constrainShapeEnd(
        sess.startX,
        sess.startY,
        x,
        y,
        sess.tool,
        e.shiftKey
      );
      sess.currX = ex;
      sess.currY = ey;
      sess.shiftKey = e.shiftKey;

      pctx.clearRect(0, 0, preview.width, preview.height);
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
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
        });
      }
      return;
    }

    if (sess.mode === 'select-new' && preview && pctx) {
      sess.currX = x;
      sess.currY = y;
      const rect = normalizeRect(sess.startX, sess.startY, x, y);
      pctx.clearRect(0, 0, preview.width, preview.height);
      if (rect.w >= 2 && rect.h >= 2) {
        pctx.save();
        pctx.strokeStyle = '#0f172a';
        pctx.lineWidth = 1;
        pctx.setLineDash([5, 4]);
        pctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w, rect.h);
        pctx.restore();
      }
      return;
    }

    if (sess.mode === 'select-move' && preview && pctx) {
      const nextX = x - sess.offsetX;
      const nextY = y - sess.offsetY;
      sess.currX = nextX;
      sess.currY = nextY;
      pctx.clearRect(0, 0, preview.width, preview.height);
      pctx.drawImage(sess.floatingCanvas, nextX, nextY);
      pctx.save();
      pctx.strokeStyle = '#0284c7';
      pctx.lineWidth = 1;
      pctx.setLineDash([5, 4]);
      pctx.strokeRect(nextX + 0.5, nextY + 0.5, sess.origRect.w, sess.origRect.h);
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

    const mainCtx = mainCanvasRef.current?.getContext('2d', { willReadFrequently: true });
    if (!mainCtx) return;

    if (sess.mode === 'stroke') {
      pushHistorySnapshot({
        kind: 'stroke',
        tool: sess.tool,
        color: sess.color,
        size: sess.size,
        points: sess.points,
      });
      return;
    }

    if (sess.mode === 'shape') {
      clearPreviewCanvas();
      let op: PaintOperation;
      if (sess.tool === 'line') {
        op = {
          kind: 'line',
          color: sess.color,
          size: sess.size,
          x1: sess.startX,
          y1: sess.startY,
          x2: sess.currX,
          y2: sess.currY,
        };
      } else {
        const box = normalizeRect(sess.startX, sess.startY, sess.currX, sess.currY);
        op = {
          kind: sess.tool,
          color: sess.color,
          fillColor: sess.fillColor,
          size: sess.size,
          fillMode: sess.fillMode,
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
        };
      }
      drawOperationOnContext(mainCtx, op);
      pushHistorySnapshot(op);
      return;
    }

    if (sess.mode === 'select-new') {
      const rect = normalizeRect(sess.startX, sess.startY, sess.currX, sess.currY);
      if (rect.w >= 3 && rect.h >= 3) {
        setActiveSelection(rect);
      } else {
        setActiveSelection(null);
        clearPreviewCanvas();
      }
      return;
    }

    if (sess.mode === 'select-move') {
      clearPreviewCanvas();
      mainCtx.drawImage(sess.floatingCanvas, sess.currX, sess.currY);
      pushHistorySnapshot(
        {
          kind: 'clear-rect',
          color: secondaryColor,
          x: sess.origRect.x,
          y: sess.origRect.y,
          w: sess.origRect.w,
          h: sess.origRect.h,
        },
        true
      );
      setActiveSelection({
        x: sess.currX,
        y: sess.currY,
        w: sess.origRect.w,
        h: sess.origRect.h,
      });
    }
  };

  const handleApplyTransform = (action: 'rotate-cw' | 'flip-h' | 'flip-v') => {
    const canvas = mainCanvasRef.current;
    const preview = previewCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !preview || !ctx) return;

    const op: PaintOperation = { kind: 'transform', action };
    drawOperationOnContext(ctx, op);
    preview.width = canvas.width;
    preview.height = canvas.height;
    setProjectMeta((prev) => ({
      ...prev,
      width: canvas.width,
      height: canvas.height,
    }));
    setActiveSelection(null);
    clearPreviewCanvas();
    pushHistorySnapshot(op);
  };

  const handleClearCanvas = () => {
    const canvas = mainCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const op: PaintOperation = { kind: 'clear', color: secondaryColor };
    drawOperationOnContext(ctx, op);
    setActiveSelection(null);
    clearPreviewCanvas();
    pushHistorySnapshot(op);
    showNotice('Tela limpa com a Cor 2.', 'info');
  };

  const handleNewBlankCanvas = () => {
    const blank = createEmptyPaintProject(authorName, projectMeta.width, projectMeta.height);
    void loadProjectOntoCanvas(blank, 'Novo desenho em branco criado.');
  };

  const handleConfirmResize = (e: React.FormEvent) => {
    e.preventDefault();
    const nextW = Math.min(2400, Math.max(64, Math.round(Number(resizeWInput) || 800)));
    const nextH = Math.min(1800, Math.max(64, Math.round(Number(resizeHInput) || 520)));
    const canvas = mainCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!canvas || !preview) return;

    const temp = document.createElement('canvas');
    temp.width = canvas.width;
    temp.height = canvas.height;
    const tctx = temp.getContext('2d');
    if (tctx) tctx.drawImage(canvas, 0, 0);

    canvas.width = nextW;
    canvas.height = nextH;
    preview.width = nextW;
    preview.height = nextH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = sanitizePaintHexColor(secondaryColor, '#ffffff');
      ctx.fillRect(0, 0, nextW, nextH);
      if (resizeStretch) {
        ctx.drawImage(temp, 0, 0, nextW, nextH);
      } else {
        ctx.drawImage(temp, 0, 0);
      }
    }

    setProjectMeta((prev) => ({ ...prev, width: nextW, height: nextH }));
    setResizeModalOpen(false);
    setActiveSelection(null);
    clearPreviewCanvas();
    pushHistorySnapshot(undefined, true);
    showNotice(`Tela redimensionada para ${nextW} × ${nextH} px.`, 'ok');
  };

  // --- Export Handlers: PNG, JPG, GIF, JSON (Modelo) ---
  const reportExportResult = (
    formatLabel: string,
    result: Awaited<ReturnType<typeof exportBlobWithSaveDialog>>
  ) => {
    if (result.status === 'cancelled') {
      showNotice(`Exportação ${formatLabel} cancelada pelo usuário.`, 'info');
      return;
    }
    if (result.status === 'saved') {
      showNotice(
        `${formatLabel} salvo em "${result.fileName}" (${formatBytes(result.sizeBytes)}).`,
        'ok'
      );
      return;
    }
    showNotice(
      `Download ${formatLabel} iniciado: ${result.fileName} (${formatBytes(result.sizeBytes)}).`,
      'ok'
    );
  };

  const handleExportPng = async () => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const fileName = normalizePaintFileName(projectMeta.title, 'png');
    try {
      const result = await exportBlobWithSaveDialog(
        () => dataUrlToBlob(canvas.toDataURL('image/png'), 'image/png'),
        fileName,
        {
          mimeType: 'image/png',
          description: 'Imagem PNG (.png)',
          extensions: ['.png'],
        }
      );
      reportExportResult('PNG', result);
    } catch {
      showNotice('Falha ao gerar ou salvar arquivo PNG.', 'error');
    }
  };

  const handleExportJpg = async () => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const fileName = normalizePaintFileName(projectMeta.title, 'jpg');
    try {
      const result = await exportBlobWithSaveDialog(
        () => {
          const out = document.createElement('canvas');
          out.width = canvas.width;
          out.height = canvas.height;
          const octx = out.getContext('2d');
          if (!octx) {
            throw new Error('Contexto 2D indisponível');
          }
          octx.fillStyle = '#ffffff';
          octx.fillRect(0, 0, out.width, out.height);
          octx.drawImage(canvas, 0, 0);
          return dataUrlToBlob(out.toDataURL('image/jpeg', 0.92), 'image/jpeg');
        },
        fileName,
        {
          mimeType: 'image/jpeg',
          description: 'Imagem JPEG (.jpg)',
          extensions: ['.jpg', '.jpeg'],
        }
      );
      reportExportResult('JPG', result);
    } catch {
      showNotice('Falha ao gerar ou salvar arquivo JPG.', 'error');
    }
  };

  const handleExportGif = async () => {
    const canvas = mainCanvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;
    const fileName = normalizePaintFileName(projectMeta.title, 'gif');
    try {
      const result = await exportBlobWithSaveDialog(
        () => {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          return encodeImageDataToGifBlob(imageData);
        },
        fileName,
        {
          mimeType: 'image/gif',
          description: 'Imagem GIF (.gif)',
          extensions: ['.gif'],
        }
      );
      reportExportResult('GIF', result);
    } catch {
      showNotice('Erro ao codificar ou salvar imagem GIF.', 'error');
    }
  };

  const handleExportJsonModel = async () => {
    try {
      const project = buildCurrentPaintProject(true);
      const jsonStr = JSON.stringify(project, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const fileName = normalizePaintFileName(project.title, 'json');
      const result = await exportBlobWithSaveDialog(blob, fileName, {
        mimeType: 'application/json',
        description: 'Modelo Paint JSON (.json)',
        extensions: ['.json'],
      });
      reportExportResult('JSON (Modelo)', result);
    } catch {
      showNotice('Falha ao exportar modelo JSON.', 'error');
    }
  };

  // --- Import JSON Model or Raster Image ---
  const processImportedFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json') || file.type === 'application/json') {
        try {
          const text = await file.text();
          const parsed = parseImportedPaintJson(text, file.name.replace(/\.json$/i, ''));
          if (parsed.ok === false) {
            showNotice(parsed.error, 'error');
            return;
          }
          await loadProjectOntoCanvas(
            parsed.project,
            `Modelo "${file.name}" importado no Editor Paint.`
          );
        } catch {
          showNotice('Não foi possível ler o arquivo JSON selecionado.', 'error');
        }
        return;
      }

      if (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(lower)) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Falha ao decodificar imagem'));
            el.src = objectUrl;
          });
          const canvas = mainCanvasRef.current;
          const preview = previewCanvasRef.current;
          if (!canvas || !preview) return;
          const targetW = Math.min(2400, Math.max(64, img.naturalWidth || 800));
          const targetH = Math.min(1800, Math.max(64, img.naturalHeight || 520));
          canvas.width = targetW;
          canvas.height = targetH;
          preview.width = targetW;
          preview.height = targetH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
          }
          const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Imagem_Importada';
          setProjectMeta((prev) => ({
            ...prev,
            title: cleanTitle.slice(0, 120),
            width: targetW,
            height: targetH,
          }));
          operationsRef.current = [];
          setActiveSelection(null);
          clearPreviewCanvas();
          pushHistorySnapshot(undefined, true);
          showNotice(
            `Imagem "${file.name}" importada (${targetW} × ${targetH} px).`,
            'ok'
          );
        } catch {
          showNotice('Arquivo de imagem inválido ou corrompido.', 'error');
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
        return;
      }

      showNotice('Formato não suportado. Use .json, .png, .jpg ou .gif.', 'error');
    },
    [clearPreviewCanvas, loadProjectOntoCanvas, pushHistorySnapshot, showNotice]
  );

  const savedPaintJsonModels = useMemo(() => {
    return jsonFiles.filter((jf) => {
      const payload = jf.payload as unknown;
      return isWazzimaPaintPayload(payload) || jf.folder === 'modelos-paint';
    });
  }, [jsonFiles]);

  const handleSaveToFirestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveJsonFile) return;

    // Persist structured vector/command operations JSON (no large raster blob) per Firestore quota rules
    const structuredModel = buildCurrentPaintProject(false);
    const payload = structuredModel as unknown as Record<string, unknown>;
    const sizeBytes = computeJsonBytes(payload);
    if (sizeBytes > BLUEPRINT_LIMITS.JSON_MAX_BYTES) {
      showNotice(
        'O modelo possui muitas operações para salvar no Firestore. Use "JSON (Modelo)" para download local.',
        'error'
      );
      return;
    }

    const safeFileName = normalizePaintFileName(
      saveFileNameInput || structuredModel.title,
      'json'
    ).slice(0, BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX);

    setSavingToFirestore(true);
    try {
      await onSaveJsonFile({
        fileName: safeFileName,
        folder: 'modelos-paint',
        description: (
          saveDescriptionInput.trim() ||
          `Modelo Paint (${structuredModel.width}×${structuredModel.height}, ${structuredModel.operations.length} ops)`
        ).slice(0, BLUEPRINT_LIMITS.JSON_DESC_MAX),
        payload,
        sizeBytes,
        published: savePublishPublic,
      });
      setSaveDialogOpen(false);
      showNotice(`Modelo "${safeFileName}" salvo em /json_files/modelos-paint.`, 'ok');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Falha ao salvar modelo Paint no Firestore.',
        'error'
      );
    } finally {
      setSavingToFirestore(false);
    }
  };

  const handleStepZoom = (dir: -1 | 1) => {
    const idx = ZOOM_STEPS.findIndex((z) => z >= zoomPercent);
    const currentIdx = idx === -1 ? 2 : idx;
    const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, currentIdx + dir));
    setZoomPercent(ZOOM_STEPS[nextIdx]);
  };

  const activeToolMeta = TOOL_ITEMS.find((t) => t.id === activeTool) || TOOL_ITEMS[0];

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
        if (file) void processImportedFile(file);
      }}
      className="bg-slate-100 border border-slate-300 rounded-xl flex flex-col min-h-[620px] relative select-none"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json,image/png,image/jpeg,image/gif,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void processImportedFile(file);
        }}
        className="hidden"
      />

      {/* Top Paint Title & Export Bar */}
      <div className="bg-slate-900 text-white px-3 py-2 rounded-t-xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded bg-sky-600 flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Nome do projeto no Paint"
                value={projectMeta.title}
                onChange={(e) =>
                  setProjectMeta((prev) => ({
                    ...prev,
                    title: e.target.value.slice(0, 120),
                  }))
                }
                className="bg-slate-800 hover:bg-slate-700 focus:bg-white focus:text-slate-900 text-xs font-semibold px-2 py-1 rounded border border-slate-700 focus:outline-none w-44 sm:w-56"
              />
              <span className="hidden md:inline text-[11px] font-mono text-slate-400">
                Wazzima Paint
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewBlankCanvas}
            title="Limpar e criar novo desenho em branco"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Novo</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar modelo .json ou imagem .png/.jpg/.gif"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-300" />
            <span>Importar</span>
          </button>

          <div className="h-5 w-px bg-slate-700 mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={() => void handleExportPng()}
            title="Abrir caixa de diálogo para salvar ou baixar em PNG"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportJpg()}
            title="Abrir caixa de diálogo para salvar ou baixar em JPG"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JPG</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportGif()}
            title="Abrir caixa de diálogo para salvar ou baixar em GIF (GIF89a)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-violet-600 hover:bg-violet-500 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>GIF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportJsonModel()}
            title="Abrir caixa de diálogo para salvar ou baixar o modelo editável em JSON"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Braces className="w-3.5 h-3.5" />
            <span>JSON (Modelo)</span>
          </button>

          <button
            type="button"
            onClick={() => setLibraryModalOpen(true)}
            title="Abrir biblioteca de modelos Paint salvos"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Modelos ({savedPaintJsonModels.length})</span>
          </button>

          {isAdmin && onSaveJsonFile && (
            <button
              type="button"
              onClick={() => {
                setSaveFileNameInput(normalizePaintFileName(projectMeta.title, 'json'));
                setSaveDescriptionInput(
                  `Modelo Paint (${projectMeta.width}×${projectMeta.height})`
                );
                setSaveDialogOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-700 hover:bg-slate-600 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Salvar no Banco</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowJsonInspector((v) => !v)}
            title="Visualizar estrutura JSON do modelo atual"
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded border whitespace-nowrap shrink-0 cursor-pointer ${
              showJsonInspector
                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
          >
            <Braces className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* MS Paint Classic Ribbon Controls */}
      <div className="bg-white border-b border-slate-300 px-3 py-2 flex flex-wrap items-center gap-3 text-xs">
        {/* Undo / Redo */}
        <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-4 h-4 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Y)"
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        {/* Tools 10 buttons */}
        <div className="flex flex-wrap items-center gap-1 pr-2 border-r border-slate-200">
          {TOOL_ITEMS.map((item) => {
            const IconComp = item.icon;
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (textOverlay) commitTextOverlay();
                  setActiveTool(item.id);
                }}
                title={`${item.label} — ${item.hint}`}
                className={`px-2 py-1.5 rounded border inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-600 text-white border-sky-700 shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <IconComp className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stroke Sizes */}
        <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
          <span className="text-[11px] text-slate-500 font-medium mr-1">Traço:</span>
          {PAINT_BRUSH_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setStrokeSize(sz)}
              title={`Espessura ${sz}px`}
              className={`h-7 min-w-7 px-1.5 rounded border font-mono text-[11px] tabular-nums cursor-pointer ${
                strokeSize === sz
                  ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>

        {/* Contextual Tool Options (Shapes / Text / Selection) */}
        {(activeTool === 'rect' || activeTool === 'ellipse') && (
          <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
            <span className="text-[11px] text-slate-500 font-medium mr-1">Forma:</span>
            {(
              [
                { id: 'outline', label: 'Contorno' },
                { id: 'filled', label: 'Sólida' },
                { id: 'both', label: 'Ambos' },
              ] as Array<{ id: PaintShapeFillMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setShapeFillMode(opt.id)}
                className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                  shapeFillMode === opt.id
                    ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {activeTool === 'text' && (
          <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
            <select
              aria-label="Fonte do texto"
              value={textFontFamily}
              onChange={(e) => setTextFontFamily(e.target.value)}
              className="h-7 px-1.5 text-[11px] bg-white border border-slate-300 rounded"
            >
              {PAINT_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <input
              type="number"
              aria-label="Tamanho da fonte"
              min={10}
              max={96}
              value={textFontSize}
              onChange={(e) =>
                setTextFontSize(Math.min(96, Math.max(10, Number(e.target.value) || 20)))
              }
              className="h-7 w-14 px-1.5 text-[11px] font-mono bg-white border border-slate-300 rounded"
            />
            <button
              type="button"
              onClick={() => setTextBold((b) => !b)}
              className={`h-7 px-2 rounded border text-xs font-bold cursor-pointer ${
                textBold
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              N
            </button>
          </div>
        )}

        {activeSelection && (
          <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
            <button
              type="button"
              onClick={handleDeleteSelection}
              className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
            >
              Limpar Seleção (Del)
            </button>
          </div>
        )}

        {/* Image Transforms & Resize */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleApplyTransform('rotate-cw')}
            title="Girar imagem 90° em sentido horário"
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={() => handleApplyTransform('flip-h')}
            title="Espelhar horizontalmente"
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={() => handleApplyTransform('flip-v')}
            title="Espelhar verticalmente"
            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            <FlipVertical2 className="w-3.5 h-3.5 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={() => {
              setResizeWInput(projectMeta.width);
              setResizeHInput(projectMeta.height);
              setResizeModalOpen(true);
            }}
            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Redimensionar
          </button>
          <button
            type="button"
            onClick={handleClearCanvas}
            title="Limpar tela usando Cor 2"
            className="p-1.5 rounded border border-slate-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Classic Color Bar (Color 1 / Color 2 + 28 Swatches + Custom Color) */}
      <div className="bg-slate-50 border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveColorSlot('primary')}
            title="Cor 1 (Botão esquerdo / Traço / Texto)"
            className={`px-2 py-1 rounded border flex items-center gap-1.5 text-[11px] cursor-pointer ${
              activeColorSlot === 'primary'
                ? 'bg-sky-50 border-sky-500 font-semibold text-sky-950'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            <span
              style={{ backgroundColor: primaryColor }}
              className="w-4 h-4 rounded-xs border border-slate-400 inline-block"
            />
            <span>Cor 1</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveColorSlot('secondary')}
            title="Cor 2 (Botão direito / Borracha / Preenchimento)"
            className={`px-2 py-1 rounded border flex items-center gap-1.5 text-[11px] cursor-pointer ${
              activeColorSlot === 'secondary'
                ? 'bg-sky-50 border-sky-500 font-semibold text-sky-950'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            <span
              style={{ backgroundColor: secondaryColor }}
              className="w-4 h-4 rounded-xs border border-slate-400 inline-block"
            />
            <span>Cor 2</span>
          </button>
        </div>

        {/* 28 Classic Swatches in 2 rows of 14 */}
        <div className="grid grid-cols-14 gap-1">
          {MS_PAINT_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => {
                if (activeColorSlot === 'secondary') setSecondaryColor(hex);
                else setPrimaryColor(hex);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setSecondaryColor(hex);
              }}
              style={{ backgroundColor: hex }}
              title={`${hex.toUpperCase()} (Clique = ${activeColorSlot === 'secondary' ? 'Cor 2' : 'Cor 1'} · Botão direito = Cor 2)`}
              className="w-5 h-5 rounded-xs border border-slate-400 hover:scale-110 transition-transform cursor-pointer"
            />
          ))}
        </div>

        {/* Custom Color Picker */}
        <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] text-slate-700 cursor-pointer hover:bg-slate-100">
          <input
            type="color"
            aria-label="Editar cor personalizada"
            value={activeColorSlot === 'secondary' ? secondaryColor : primaryColor}
            onChange={(e) => {
              const val = sanitizePaintHexColor(e.target.value, '#000000');
              if (activeColorSlot === 'secondary') setSecondaryColor(val);
              else setPrimaryColor(val);
            }}
            className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
          />
          <span>Editar cores</span>
        </label>
      </div>

      {/* Status Notice Strip */}
      {statusNotice && (
        <div
          className={`px-3 py-1.5 border-b text-xs flex items-center justify-between gap-2 ${
            statusNotice.tone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : statusNotice.tone === 'info'
              ? 'bg-sky-50 border-sky-200 text-sky-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Drafting Area + Optional Live JSON Inspector */}
      <div className="flex-1 flex min-h-[380px] overflow-hidden relative">
        <div className="flex-1 overflow-auto bg-[#cbd5e1] p-4 sm:p-6 flex items-start justify-center relative">
          {/* Drag-and-Drop Overlay */}
          {isDragOver && (
            <div className="absolute inset-3 z-30 bg-sky-950/75 border-2 border-dashed border-sky-300 rounded-xl flex flex-col items-center justify-center text-white pointer-events-none">
              <ImageIcon className="w-10 h-10 mb-2 text-sky-300" />
              <p className="text-sm font-semibold">Solte aqui seu .json (modelo) ou imagem</p>
              <p className="text-xs text-sky-200 mt-1">
                Formatos aceitos: JSON, PNG, JPG, GIF e WebP
              </p>
            </div>
          )}

          {/* Zoomed Canvas Artboard */}
          <div
            style={{
              width: `${Math.round((projectMeta.width * zoomPercent) / 100)}px`,
              height: `${Math.round((projectMeta.height * zoomPercent) / 100)}px`,
            }}
            className="relative bg-white shadow-lg border border-slate-500 shrink-0"
          >
            <canvas
              ref={mainCanvasRef}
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
                cursor:
                  activeTool === 'eyedropper' || activeTool === 'fill'
                    ? 'crosshair'
                    : activeTool === 'text'
                    ? 'text'
                    : 'crosshair',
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

            {/* Optional Pixel Grid Overlay */}
            {showGrid && zoomPercent >= 100 && (
              <div
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(15,23,42,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.12) 1px, transparent 1px)',
                  backgroundSize: `${Math.max(8, Math.round((16 * zoomPercent) / 100))}px ${Math.max(8, Math.round((16 * zoomPercent) / 100))}px`,
                }}
                className="absolute inset-0 pointer-events-none"
              />
            )}

            {/* Floating Text Placement Input */}
            {textOverlay && (
              <div
                style={{
                  left: `${(textOverlay.x * zoomPercent) / 100}px`,
                  top: `${(textOverlay.y * zoomPercent) / 100}px`,
                }}
                className="absolute z-20 bg-white/95 border-2 border-dashed border-sky-600 rounded p-1.5 shadow-lg min-w-[200px]"
              >
                <textarea
                  ref={textAreaRef}
                  rows={2}
                  value={textOverlay.value}
                  onChange={(e) =>
                    setTextOverlay((prev) => (prev ? { ...prev, value: e.target.value } : null))
                  }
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
                    color: primaryColor,
                    fontFamily: textFontFamily,
                    fontSize: `${Math.min(32, Math.max(12, textFontSize))}px`,
                    fontWeight: textBold ? 'bold' : 'normal',
                  }}
                  className="w-full bg-transparent focus:outline-none resize min-w-[180px]"
                />
                <div className="flex justify-end gap-1 mt-1 pt-1 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setTextOverlay(null)}
                    className="px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={commitTextOverlay}
                    className="px-2 py-0.5 text-[11px] font-semibold bg-sky-600 text-white rounded hover:bg-sky-700 cursor-pointer"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live JSON Model Inspector Side Panel */}
        {showJsonInspector && (
          <aside className="w-full sm:w-80 lg:w-96 border-l border-slate-300 bg-slate-950 text-slate-100 flex flex-col shrink-0">
            <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Braces className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-xs font-mono font-semibold truncate">
                  {normalizePaintFileName(projectMeta.title, 'json')}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(JSON.stringify(liveModelPreview, null, 2));
                    setCopiedJson(true);
                    window.setTimeout(() => setCopiedJson(false), 1800);
                  }}
                  className="px-2 py-1 text-[10px] font-mono bg-slate-800 hover:bg-slate-700 rounded inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedJson ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedJson ? 'Copiado' : 'Copiar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonInspector(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="px-3 py-1.5 bg-slate-900/60 border-b border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
              <span>Schema: {WAZZIMA_PAINT_JSON_SCHEMA}</span>
              <span>{formatBytes(liveJsonSizeBytes)}</span>
            </div>
            <pre className="flex-1 p-3 text-[11px] font-mono text-emerald-300 overflow-auto leading-relaxed select-text">
              {JSON.stringify(liveModelPreview, null, 2)}
            </pre>
          </aside>
        )}
      </div>

      {/* Bottom Tabular Status & Zoom Bar */}
      <div className="bg-slate-50 border-t border-slate-300 rounded-b-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span>Ferramenta: {activeToolMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span>
            Cursor: {cursorPos ? `${cursorPos.x}, ${cursorPos.y} px` : '—'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Tela: {projectMeta.width} × {projectMeta.height} px
          </span>
          <span aria-hidden="true">·</span>
          <span>{operationsRef.current.length} operação(ões)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            title="Alternar grade auxiliar"
            className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 cursor-pointer ${
              showGrid
                ? 'bg-sky-100 border-sky-400 text-sky-900 font-semibold'
                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Grid className="w-3 h-3" />
            <span>Grade</span>
          </button>

          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded px-1">
            <button
              type="button"
              onClick={() => handleStepZoom(-1)}
              className="p-0.5 hover:bg-slate-100 rounded cursor-pointer"
              aria-label="Reduzir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-11 text-center font-semibold text-slate-800">{zoomPercent}%</span>
            <button
              type="button"
              onClick={() => handleStepZoom(1)}
              className="p-0.5 hover:bg-slate-100 rounded cursor-pointer"
              aria-label="Ampliar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Resize Canvas Modal */}
      {resizeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Redimensionar tela"
          className="fixed inset-0 z-[96] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setResizeModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmResize}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Redimensionar Tela de Desenho
              </span>
              <button
                type="button"
                onClick={() => setResizeModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-700">
              <div className="flex flex-wrap gap-1.5">
                {PAINT_CANVAS_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setResizeWInput(preset.width);
                      setResizeHInput(preset.height);
                    }}
                    className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Largura (px)</span>
                  <input
                    type="number"
                    min={64}
                    max={2400}
                    value={resizeWInput}
                    onChange={(e) => setResizeWInput(Number(e.target.value) || 800)}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Altura (px)</span>
                  <input
                    type="number"
                    min={64}
                    max={1800}
                    value={resizeHInput}
                    onChange={(e) => setResizeHInput(Number(e.target.value) || 520)}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resizeStretch}
                  onChange={(e) => setResizeStretch(e.target.checked)}
                />
                <span>Redimensionar/esticar o desenho atual junto com a tela</span>
              </label>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResizeModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Aplicar Dimensões
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Saved Paint Models Library Modal */}
      {libraryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Biblioteca de Modelos Paint"
          className="fixed inset-0 z-[96] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setLibraryModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Modelos Paint Salvos (.json)
              </span>
              <button
                type="button"
                onClick={() => setLibraryModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-2 text-xs">
              {savedPaintJsonModels.length === 0 ? (
                <div className="text-center py-6 space-y-2 text-slate-500">
                  <Palette className="w-8 h-8 mx-auto text-slate-300" />
                  <p>Nenhum modelo Paint salvo no banco até o momento.</p>
                  <p className="text-[11px]">
                    Use &ldquo;Importar&rdquo; para abrir arquivos .json ou imagens do seu computador.
                  </p>
                </div>
              ) : (
                savedPaintJsonModels.map((jf) => (
                  <button
                    key={jf.id}
                    type="button"
                    onClick={() => {
                      const parsed = parseImportedPaintJson(jf.payload, jf.fileName);
                      if (parsed.ok) {
                        void loadProjectOntoCanvas(
                          parsed.project,
                          `Modelo "${jf.fileName}" carregado.`
                        );
                        setLibraryModalOpen(false);
                      } else {
                        showNotice(parsed.error, 'error');
                      }
                    }}
                    className="w-full p-2.5 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-400 rounded-lg text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 truncate">
                        {jf.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {jf.description || 'Modelo Paint JSON'}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {formatBytes(jf.sizeBytes)}
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setLibraryModalOpen(false);
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar do Computador</span>
              </button>
              <button
                type="button"
                onClick={() => setLibraryModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Model to Firestore Modal (Admin) */}
      {saveDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Salvar modelo Paint no Banco"
          className="fixed inset-0 z-[96] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setSaveDialogOpen(false)}
        >
          <form
            onSubmit={handleSaveToFirestoreSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Salvar Modelo Paint (.json) no Firestore
              </span>
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-700">
              <p className="text-[11px] text-slate-500">
                Salva o modelo vetorial/operacional leve (<span className="font-mono">modelos-paint</span>)
                sem armazenar imagens binárias no banco.
              </p>
              <label className="block space-y-1">
                <span className="font-semibold">Nome do arquivo (.json)</span>
                <input
                  type="text"
                  required
                  value={saveFileNameInput}
                  onChange={(e) => setSaveFileNameInput(e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Descrição</span>
                <input
                  type="text"
                  value={saveDescriptionInput}
                  onChange={(e) => setSaveDescriptionInput(e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savePublishPublic}
                  onChange={(e) => setSavePublishPublic(e.target.checked)}
                />
                <span>Publicar modelo para visualização na biblioteca do sistema</span>
              </label>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveDialogOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingToFirestore}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {savingToFirestore ? 'Salvando...' : 'Salvar Modelo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

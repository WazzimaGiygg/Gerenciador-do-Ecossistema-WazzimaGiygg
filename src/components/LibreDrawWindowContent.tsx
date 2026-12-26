import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Circle,
  Copy,
  Diamond,
  Download,
  Grid,
  Minus,
  MousePointer2,
  Pencil,
  Redo2,
  Shapes,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { exportBlobWithSaveDialog } from '../utils/fileDownload';

type DrawTool =
  | 'select'
  | 'rect'
  | 'roundrect'
  | 'ellipse'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'line'
  | 'arrow'
  | 'pen'
  | 'text';

interface DrawShape {
  id: string;
  kind: Exclude<DrawTool, 'select'>;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  dashed?: boolean;
  text?: string;
  points?: Array<{ x: number; y: number }>;
}

const STORAGE_KEY = 'wazzima_libre_draw_doc_v1';

function makeId(): string {
  return `shp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function starPoints(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const scale = i % 2 === 0 ? 1 : 0.45;
    pts.push(`${(cx + Math.cos(angle) * rx * scale).toFixed(1)},${(cy + Math.sin(angle) * ry * scale).toFixed(1)}`);
  }
  return pts.join(' ');
}

const DEFAULT_SHAPES: DrawShape[] = [
  { id: 's1', kind: 'roundrect', x: 100, y: 120, w: 170, h: 72, fill: '#fef9c3', stroke: '#ca8a04', strokeWidth: 2, opacity: 1, text: 'Início' },
  { id: 's2', kind: 'arrow', x: 270, y: 156, w: 80, h: 0, fill: 'none', stroke: '#334155', strokeWidth: 2, opacity: 1 },
  { id: 's3', kind: 'diamond', x: 350, y: 100, w: 160, h: 112, fill: '#dbeafe', stroke: '#1d4ed8', strokeWidth: 2, opacity: 1, text: 'Decisão?' },
  { id: 's4', kind: 'arrow', x: 510, y: 156, w: 80, h: 0, fill: 'none', stroke: '#334155', strokeWidth: 2, opacity: 1 },
  { id: 's5', kind: 'rect', x: 590, y: 120, w: 170, h: 72, fill: '#dcfce7', stroke: '#15803d', strokeWidth: 2, opacity: 1, text: 'Conclusão' },
];

export const LibreDrawWindowContent: React.FC = () => {
  const [shapes, setShapes] = useState<DrawShape[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DrawShape[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_SHAPES;
  });

  const [history, setHistory] = useState<DrawShape[][]>([]);
  const [future, setFuture] = useState<DrawShape[][]>([]);
  const [tool, setTool] = useState<DrawTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fillColor, setFillColor] = useState<string>('#fef08a');
  const [strokeColor, setStrokeColor] = useState<string>('#1e293b');
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [snapGrid, setSnapGrid] = useState<boolean>(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<{ mode: 'draw' | 'move'; id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(shapes));
    } catch {
      // ignore
    }
  }, [shapes]);

  const snap = (v: number) => (snapGrid ? Math.round(v / 10) * 10 : Math.round(v));

  const pushHistory = useCallback((curr: DrawShape[]) => {
    setHistory((h) => [...h.slice(-24), curr]);
    setFuture([]);
  }, []);

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: snap(((e.clientX - rect.left) / rect.width) * 960),
      y: snap(((e.clientY - rect.top) / rect.height) * 540),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = toSvgCoords(e);
    if (tool === 'select') {
      setSelectedId(null);
      return;
    }
    pushHistory(shapes);
    const id = makeId();
    const newShape: DrawShape =
      tool === 'pen'
        ? { id, kind: 'pen', x: 0, y: 0, w: 0, h: 0, fill: 'none', stroke: strokeColor, strokeWidth, opacity: 1, points: [pt] }
        : tool === 'text'
        ? { id, kind: 'text', x: pt.x, y: pt.y, w: 160, h: 32, fill: 'none', stroke: strokeColor, strokeWidth: 1, opacity: 1, text: 'Texto vetorial' }
        : {
            id,
            kind: tool,
            x: pt.x,
            y: pt.y,
            w: 1,
            h: 1,
            fill: tool === 'line' || tool === 'arrow' ? 'none' : fillColor,
            stroke: strokeColor,
            strokeWidth,
            opacity: 1,
          };
    setShapes((prev) => [...prev, newShape]);
    setSelectedId(id);
    if (tool !== 'text') {
      draftRef.current = { mode: 'draw', id, startX: pt.x, startY: pt.y, origX: pt.x, origY: pt.y };
    } else {
      setTool('select');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = draftRef.current;
    if (!d) return;
    const pt = toSvgCoords(e);
    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== d.id) return s;
        if (d.mode === 'move') {
          return { ...s, x: d.origX + (pt.x - d.startX), y: d.origY + (pt.y - d.startY) };
        }
        if (s.kind === 'pen') {
          return { ...s, points: [...(s.points || []), pt] };
        }
        if (s.kind === 'line' || s.kind === 'arrow') {
          return { ...s, w: pt.x - d.startX, h: pt.y - d.startY };
        }
        return {
          ...s,
          x: Math.min(d.startX, pt.x),
          y: Math.min(d.startY, pt.y),
          w: Math.max(8, Math.abs(pt.x - d.startX)),
          h: Math.max(8, Math.abs(pt.y - d.startY)),
        };
      })
    );
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [shapes, ...f]);
    setHistory((h) => h.slice(0, -1));
    setShapes(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, shapes]);
    setFuture((f) => f.slice(1));
    setShapes(next);
  };

  const selectedShape = shapes.find((s) => s.id === selectedId) || null;

  const handleExportSvg = async () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const rawSvg = serializer.serializeToString(svgRef.current);
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    await exportBlobWithSaveDialog(blob, 'desenho_draw.svg', {
      mimeType: 'image/svg+xml',
      description: 'Vetor SVG',
      extensions: ['.svg'],
    });
  };

  const handleExportJson = async () => {
    const blob = new Blob([JSON.stringify({ schema: 'wazzima-draw-json/v1', shapes }, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    await exportBlobWithSaveDialog(blob, 'desenho_draw.json', {
      mimeType: 'application/json',
      description: 'Projeto Draw JSON',
      extensions: ['.json'],
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { shapes?: DrawShape[] };
      if (Array.isArray(parsed.shapes)) {
        pushHistory(shapes);
        setShapes(parsed.shapes);
      }
    } catch {
      // ignore
    }
  };

  const tools: Array<{ id: DrawTool; icon: React.FC<{ className?: string }>; label: string }> = [
    { id: 'select', icon: MousePointer2, label: 'Selecionar' },
    { id: 'rect', icon: Square, label: 'Retângulo' },
    { id: 'roundrect', icon: Shapes, label: 'Arredondado' },
    { id: 'ellipse', icon: Circle, label: 'Elipse' },
    { id: 'diamond', icon: Diamond, label: 'Losango' },
    { id: 'triangle', icon: Triangle, label: 'Triângulo' },
    { id: 'star', icon: Star, label: 'Estrela' },
    { id: 'line', icon: Minus, label: 'Linha' },
    { id: 'arrow', icon: ArrowRight, label: 'Seta' },
    { id: 'pen', icon: Pencil, label: 'Mão livre' },
    { id: 'text', icon: Type, label: 'Texto' },
  ];

  return (
    <div className="bg-[#e8edf2] border border-slate-300 rounded-xl flex flex-col min-h-[620px] h-full overflow-hidden text-slate-900 select-none">
      <input ref={fileInputRef} type="file" accept=".json" onChange={(e) => void handleImportJson(e)} className="hidden" />

      {/* Header */}
      <div className="bg-[#f3f5f8] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#c99200] text-white flex items-center justify-center shrink-0">
            <Shapes className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold">Desenho Vetorial · Draw</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={handleUndo} className="p-1.5 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer" title="Desfazer"><Undo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={handleRedo} className="p-1.5 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer" title="Refazer"><Redo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setShowGrid((v) => !v)} className={`p-1.5 border rounded cursor-pointer ${showGrid ? 'bg-amber-200 border-amber-400' : 'bg-white border-slate-300'}`} title="Grade"><Grid className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"><Upload className="w-3.5 h-3.5" /><span>Abrir</span></button>
          <button type="button" onClick={() => void handleExportJson()} className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"><Download className="w-3.5 h-3.5" /><span>JSON</span></button>
          <button type="button" onClick={() => void handleExportSvg()} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#c99200] text-white rounded hover:bg-[#ad7d00] cursor-pointer"><Download className="w-3.5 h-3.5" /><span>SVG</span></button>
        </div>
      </div>

      {/* Properties Bar */}
      <div className="bg-[#f8fafc] border-b border-slate-300 px-3 py-1 flex flex-wrap items-center gap-3 text-xs shrink-0">
        <label className="inline-flex items-center gap-1.5">
          <span>Preenchimento</span>
          <input
            type="color"
            value={selectedShape?.fill && selectedShape.fill !== 'none' ? selectedShape.fill : fillColor}
            onChange={(e) => {
              setFillColor(e.target.value);
              if (selectedShape) setShapes((p) => p.map((s) => (s.id === selectedShape.id ? { ...s, fill: e.target.value } : s)));
            }}
            className="w-6 h-6 border border-slate-300 rounded cursor-pointer"
          />
        </label>
        <label className="inline-flex items-center gap-1.5">
          <span>Contorno</span>
          <input
            type="color"
            value={selectedShape?.stroke || strokeColor}
            onChange={(e) => {
              setStrokeColor(e.target.value);
              if (selectedShape) setShapes((p) => p.map((s) => (s.id === selectedShape.id ? { ...s, stroke: e.target.value } : s)));
            }}
            className="w-6 h-6 border border-slate-300 rounded cursor-pointer"
          />
        </label>
        <label className="inline-flex items-center gap-1.5">
          <span>Espessura</span>
          <input
            type="number"
            min={1}
            max={14}
            value={selectedShape?.strokeWidth ?? strokeWidth}
            onChange={(e) => {
              const v = Number(e.target.value);
              setStrokeWidth(v);
              if (selectedShape) setShapes((p) => p.map((s) => (s.id === selectedShape.id ? { ...s, strokeWidth: v } : s)));
            }}
            className="w-12 h-6 px-1 border border-slate-300 rounded font-mono bg-white"
          />
        </label>
        <label className="inline-flex items-center gap-1 cursor-pointer">
          <input type="checkbox" checked={snapGrid} onChange={(e) => setSnapGrid(e.target.checked)} className="accent-[#c99200]" />
          <span>Alinhar à grade</span>
        </label>

        {selectedShape && (
          <div className="flex items-center gap-1.5 ml-auto">
            <input
              type="text"
              value={selectedShape.text || ''}
              onChange={(e) => setShapes((p) => p.map((s) => (s.id === selectedShape.id ? { ...s, text: e.target.value } : s)))}
              placeholder="Rótulo..."
              className="h-6 w-32 px-2 bg-white border border-slate-300 rounded text-xs"
            />
            <button
              type="button"
              onClick={() => {
                pushHistory(shapes);
                const copy: DrawShape = { ...selectedShape, id: makeId(), x: selectedShape.x + 20, y: selectedShape.y + 20 };
                setShapes((p) => [...p, copy]);
                setSelectedId(copy.id);
              }}
              className="p-1 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
              title="Duplicar"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                pushHistory(shapes);
                setShapes((p) => p.filter((s) => s.id !== selectedShape.id));
                setSelectedId(null);
              }}
              className="p-1 bg-white border border-slate-300 rounded text-rose-700 hover:bg-rose-50 cursor-pointer"
              title="Excluir"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Toolbox + SVG Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside className="w-12 bg-[#f3f5f8] border-r border-slate-300 p-1.5 flex flex-col items-center gap-1 shrink-0 overflow-y-auto">
          {tools.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => setTool(t.id)}
                className={`w-8 h-8 rounded flex items-center justify-center cursor-pointer ${
                  tool === t.id ? 'bg-[#c99200] text-white' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </aside>

        <div className="flex-1 bg-[#cfd6de] p-4 flex items-center justify-center overflow-auto">
          <svg
            ref={svgRef}
            viewBox="0 0 960 540"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => {
              draftRef.current = null;
            }}
            className="w-full max-w-[920px] aspect-video bg-white shadow-md border border-slate-300 cursor-crosshair"
          >
            <defs>
              <pattern id="lo-draw-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="1" />
              </pattern>
              <marker id="lo-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#334155" />
              </marker>
            </defs>

            {showGrid && <rect width="960" height="540" fill="url(#lo-draw-grid)" />}

            {shapes.map((s) => {
              const isSel = selectedId === s.id;
              const startMove = (e: React.PointerEvent) => {
                if (tool !== 'select') return;
                e.stopPropagation();
                setSelectedId(s.id);
                const rect = svgRef.current?.getBoundingClientRect();
                if (!rect) return;
                pushHistory(shapes);
                draftRef.current = {
                  mode: 'move',
                  id: s.id,
                  startX: snap(((e.clientX - rect.left) / rect.width) * 960),
                  startY: snap(((e.clientY - rect.top) / rect.height) * 540),
                  origX: s.x,
                  origY: s.y,
                };
              };
              const strokeDash = s.dashed ? '6 4' : undefined;
              const common = {
                fill: s.fill,
                stroke: isSel ? '#c99200' : s.stroke,
                strokeWidth: isSel ? s.strokeWidth + 1 : s.strokeWidth,
                strokeDasharray: strokeDash,
                opacity: s.opacity,
                onPointerDown: startMove,
                style: { cursor: tool === 'select' ? 'move' : 'crosshair' },
              };
              const cx = s.x + s.w / 2;
              const cy = s.y + s.h / 2;

              return (
                <g key={s.id}>
                  {s.kind === 'rect' && <rect x={s.x} y={s.y} width={s.w} height={s.h} {...common} />}
                  {s.kind === 'roundrect' && <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={12} {...common} />}
                  {s.kind === 'ellipse' && <ellipse cx={cx} cy={cy} rx={s.w / 2} ry={s.h / 2} {...common} />}
                  {s.kind === 'diamond' && (
                    <polygon points={`${cx},${s.y} ${s.x + s.w},${cy} ${cx},${s.y + s.h} ${s.x},${cy}`} {...common} />
                  )}
                  {s.kind === 'triangle' && (
                    <polygon points={`${cx},${s.y} ${s.x + s.w},${s.y + s.h} ${s.x},${s.y + s.h}`} {...common} />
                  )}
                  {s.kind === 'star' && <polygon points={starPoints(cx, cy, s.w / 2, s.h / 2)} {...common} />}
                  {s.kind === 'line' && (
                    <line x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h} {...common} />
                  )}
                  {s.kind === 'arrow' && (
                    <line x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h} markerEnd="url(#lo-arrow)" {...common} />
                  )}
                  {s.kind === 'pen' && s.points && (
                    <polyline
                      points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill="none"
                      stroke={isSel ? '#c99200' : s.stroke}
                      strokeWidth={s.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      onPointerDown={startMove}
                    />
                  )}
                  {s.text && s.kind !== 'line' && s.kind !== 'arrow' && s.kind !== 'pen' && (
                    <text
                      x={s.kind === 'text' ? s.x : cx}
                      y={s.kind === 'text' ? s.y + 18 : cy + 5}
                      textAnchor={s.kind === 'text' ? 'start' : 'middle'}
                      fontSize={s.kind === 'text' ? 18 : 14}
                      fontWeight={500}
                      fill="#0f172a"
                      pointerEvents="none"
                    >
                      {s.text}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Status Bar */}
      <div className="bg-[#f1f4f8] border-t border-slate-300 px-3 py-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 shrink-0">
        <span>Objetos vetoriais: {shapes.length}</span>
        <span>960×540 px · Ferramenta: {tool}</span>
      </div>
    </div>
  );
};

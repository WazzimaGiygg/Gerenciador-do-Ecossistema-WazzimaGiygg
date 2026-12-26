import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import {
  applyGimpFilterToImageData,
  DEFAULT_FILTER_PARAMS,
  GimpFilterKind,
  GimpFilterParams,
} from '../utils/gimpFilters';

interface SliderConfig {
  key: keyof GimpFilterParams;
  label: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}

const FILTER_DIALOG_META: Partial<
  Record<GimpFilterKind, { title: string; subtitle: string; sliders: SliderConfig[] }>
> = {
  'brightness-contrast': {
    title: 'Brilho e Contraste',
    subtitle: 'Ajuste tonal no estilo GEGL (Cores → Brilho e Contraste)',
    sliders: [
      { key: 'brightness', label: 'Brilho', min: -100, max: 100 },
      { key: 'contrast', label: 'Contraste', min: -100, max: 100 },
    ],
  },
  'hue-saturation': {
    title: 'Matiz, Saturação e Luminosidade',
    subtitle: 'Rotação de matiz e intensidade cromática (Cores → Matiz e Saturação)',
    sliders: [
      { key: 'hue', label: 'Matiz', min: -180, max: 180, unit: '°' },
      { key: 'saturation', label: 'Saturação', min: -100, max: 100, unit: '%' },
      { key: 'lightness', label: 'Luminosidade', min: -100, max: 100, unit: '%' },
    ],
  },
  threshold: {
    title: 'Limiar (Threshold)',
    subtitle: 'Converte pixels em preto e branco conforme o corte de luminância',
    sliders: [{ key: 'threshold', label: 'Limiar', min: 0, max: 255 }],
  },
  posterize: {
    title: 'Posterizar',
    subtitle: 'Reduz os níveis de cor por canal',
    sliders: [{ key: 'levels', label: 'Níveis', min: 2, max: 16 }],
  },
  blur: {
    title: 'Desfoque Gaussiano',
    subtitle: 'Suavização espacial separável',
    sliders: [{ key: 'radius', label: 'Raio', min: 1, max: 8, unit: ' px' }],
  },
  sharpen: {
    title: 'Nitidez (Sharpen)',
    subtitle: 'Realce de contornos via convolução',
    sliders: [{ key: 'amount', label: 'Intensidade', min: 10, max: 100, unit: '%' }],
  },
  pixelate: {
    title: 'Pixelizar',
    subtitle: 'Agrupa pixels em blocos uniformes',
    sliders: [{ key: 'blockSize', label: 'Tamanho do bloco', min: 2, max: 32, unit: ' px' }],
  },
  noise: {
    title: 'Ruído / Grão',
    subtitle: 'Adiciona granulação aleatória à camada ou seleção',
    sliders: [{ key: 'amount', label: 'Intensidade', min: 5, max: 100, unit: '%' }],
  },
  vignette: {
    title: 'Vinheta',
    subtitle: 'Escurecimento suave nas bordas',
    sliders: [{ key: 'amount', label: 'Força', min: 10, max: 100, unit: '%' }],
  },
};

interface GimpFilterDialogProps {
  kind: GimpFilterKind;
  sourceImageData: ImageData;
  hasSelection: boolean;
  onApply: (params: GimpFilterParams) => void;
  onCancel: () => void;
}

export const GimpFilterDialog: React.FC<GimpFilterDialogProps> = ({
  kind,
  sourceImageData,
  hasSelection,
  onApply,
  onCancel,
}) => {
  const [params, setParams] = useState<GimpFilterParams>({ ...DEFAULT_FILTER_PARAMS });
  const [showOriginal, setShowOriginal] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const meta = FILTER_DIALOG_META[kind] ?? {
    title: 'Ajuste de Imagem',
    subtitle: 'Pré-visualização em tempo real',
    sliders: [],
  };

  // Downscaled working preview for snappy real-time slider feedback
  const previewSource = useMemo<ImageData>(() => {
    const maxDim = 420;
    const { width, height } = sourceImageData;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const pw = Math.max(1, Math.round(width * scale));
    const ph = Math.max(1, Math.round(height * scale));
    if (scale >= 0.99) return sourceImageData;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = width;
    srcCanvas.height = height;
    srcCanvas.getContext('2d')?.putImageData(sourceImageData, 0, 0);

    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = pw;
    dstCanvas.height = ph;
    const dctx = dstCanvas.getContext('2d', { willReadFrequently: true });
    if (!dctx) return sourceImageData;
    dctx.drawImage(srcCanvas, 0, 0, pw, ph);
    return dctx.getImageData(0, 0, pw, ph);
  }, [sourceImageData]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = previewSource.width;
    canvas.height = previewSource.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const out = showOriginal
      ? previewSource
      : applyGimpFilterToImageData(previewSource, kind, params);
    ctx.putImageData(out, 0, 0);
  }, [kind, params, previewSource, showOriginal]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={onCancel}
      className="fixed inset-0 z-[98] bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#2b2e33] border border-[#454952] text-slate-100 rounded-xl shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-2.5 bg-[#23262a] border-b border-[#3f444c] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h4 className="font-bold text-slate-100 truncate">{meta.title}</h4>
              <p className="text-[10px] text-slate-400 truncate">
                {meta.subtitle}
                {hasSelection ? ' · Aplicado à seleção ativa' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar"
            className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Live Preview */}
          <div className="bg-[#1b1d21] border border-[#3f444c] rounded-lg p-2 flex flex-col items-center gap-2">
            <div
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #2d3138 25%, transparent 25%), linear-gradient(-45deg, #2d3138 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d3138 75%), linear-gradient(-45deg, transparent 75%, #2d3138 75%)',
                backgroundSize: '12px 12px',
                backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
              }}
              className="max-h-56 overflow-hidden rounded border border-[#454952] flex items-center justify-center"
            >
              <canvas
                ref={previewCanvasRef}
                className="max-h-56 max-w-full w-auto h-auto block"
              />
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showOriginal}
                onChange={(e) => setShowOriginal(e.target.checked)}
              />
              <span>Comparar com original (Dividir visualização)</span>
            </label>
          </div>

          {/* Sliders */}
          <div className="space-y-3">
            {meta.sliders.map((slider) => (
              <label key={slider.key} className="block space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-200">{slider.label}</span>
                  <span className="font-mono tabular-nums text-sky-300 font-semibold">
                    {params[slider.key]}
                    {slider.unit ?? ''}
                  </span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step ?? 1}
                  value={params[slider.key]}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setParams((prev) => ({ ...prev, [slider.key]: v }));
                  }}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#23262a] border-t border-[#3f444c] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setParams({ ...DEFAULT_FILTER_PARAMS })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-[#353941] hover:bg-[#40454e] border border-[#4c515c] rounded cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Redefinir</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 text-[11px] font-medium text-slate-200 bg-[#353941] hover:bg-[#40454e] border border-[#4c515c] rounded cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onApply(params)}
              className="px-3.5 py-1.5 text-[11px] font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded cursor-pointer"
            >
              Aplicar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

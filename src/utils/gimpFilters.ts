export type GimpBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const GIMP_BLEND_MODES: Array<{
  id: GimpBlendMode;
  label: string;
  compositeOp: GlobalCompositeOperation;
}> = [
  { id: 'normal', label: 'Normal', compositeOp: 'source-over' },
  { id: 'multiply', label: 'Multiplicar', compositeOp: 'multiply' },
  { id: 'screen', label: 'Tela', compositeOp: 'screen' },
  { id: 'overlay', label: 'Sobrepor', compositeOp: 'overlay' },
  { id: 'darken', label: 'Escurecer', compositeOp: 'darken' },
  { id: 'lighten', label: 'Clarear', compositeOp: 'lighten' },
  { id: 'color-dodge', label: 'Subexposição (Dodge)', compositeOp: 'color-dodge' },
  { id: 'color-burn', label: 'Superexposição (Burn)', compositeOp: 'color-burn' },
  { id: 'hard-light', label: 'Luz Dura', compositeOp: 'hard-light' },
  { id: 'soft-light', label: 'Luz Suave', compositeOp: 'soft-light' },
  { id: 'difference', label: 'Diferença', compositeOp: 'difference' },
  { id: 'exclusion', label: 'Exclusão', compositeOp: 'exclusion' },
  { id: 'hue', label: 'Matiz', compositeOp: 'hue' },
  { id: 'saturation', label: 'Saturação', compositeOp: 'saturation' },
  { id: 'color', label: 'Cor', compositeOp: 'color' },
  { id: 'luminosity', label: 'Luminosidade', compositeOp: 'luminosity' },
];

export function blendModeToCompositeOp(mode: GimpBlendMode): GlobalCompositeOperation {
  return GIMP_BLEND_MODES.find((m) => m.id === mode)?.compositeOp ?? 'source-over';
}

export type GimpFilterKind =
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'threshold'
  | 'posterize'
  | 'blur'
  | 'sharpen'
  | 'pixelate'
  | 'noise'
  | 'vignette'
  | 'invert'
  | 'grayscale'
  | 'sepia'
  | 'edge-detect'
  | 'emboss';

export interface GimpFilterParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  hue: number; // -180..180
  saturation: number; // -100..100
  lightness: number; // -100..100
  threshold: number; // 0..255
  levels: number; // 2..16
  radius: number; // 1..10
  amount: number; // 1..100
  blockSize: number; // 2..40
}

export const DEFAULT_FILTER_PARAMS: GimpFilterParams = {
  brightness: 0,
  contrast: 0,
  hue: 0,
  saturation: 0,
  lightness: 0,
  threshold: 128,
  levels: 4,
  radius: 2,
  amount: 45,
  blockSize: 8,
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function applyConvolution(
  src: ImageData,
  kernel: number[],
  divisor = 1,
  bias = 0
): ImageData {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data);
  const kSize = Math.round(Math.sqrt(kernel.length));
  const half = Math.floor(kSize / 2);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = 0; ky < kSize; ky += 1) {
        const sy = Math.max(0, Math.min(height - 1, y + ky - half));
        for (let kx = 0; kx < kSize; kx += 1) {
          const sx = Math.max(0, Math.min(width - 1, x + kx - half));
          const wt = kernel[ky * kSize + kx];
          const off = (sy * width + sx) * 4;
          r += data[off] * wt;
          g += data[off + 1] * wt;
          b += data[off + 2] * wt;
        }
      }
      const dst = (y * width + x) * 4;
      out[dst] = clampByte(r / divisor + bias);
      out[dst + 1] = clampByte(g / divisor + bias);
      out[dst + 2] = clampByte(b / divisor + bias);
      out[dst + 3] = data[dst + 3];
    }
  }
  return new ImageData(out, width, height);
}

function applySeparableBoxBlur(src: ImageData, radius: number): ImageData {
  const r = Math.max(1, Math.min(10, Math.round(radius)));
  const { width, height } = src;
  const temp = new Uint8ClampedArray(src.data.length);
  const out = new Uint8ClampedArray(src.data.length);
  const input = src.data;

  // Horizontal pass
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let aa = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);
      for (let ix = x0; ix <= x1; ix += 1) {
        const off = (y * width + ix) * 4;
        rr += input[off];
        gg += input[off + 1];
        bb += input[off + 2];
        aa += input[off + 3];
        cnt += 1;
      }
      const dst = (y * width + x) * 4;
      temp[dst] = rr / cnt;
      temp[dst + 1] = gg / cnt;
      temp[dst + 2] = bb / cnt;
      temp[dst + 3] = aa / cnt;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x += 1) {
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let aa = 0;
      let cnt = 0;
      for (let iy = y0; iy <= y1; iy += 1) {
        const off = (iy * width + x) * 4;
        rr += temp[off];
        gg += temp[off + 1];
        bb += temp[off + 2];
        aa += temp[off + 3];
        cnt += 1;
      }
      const dst = (y * width + x) * 4;
      out[dst] = rr / cnt;
      out[dst + 1] = gg / cnt;
      out[dst + 2] = bb / cnt;
      out[dst + 3] = aa / cnt;
    }
  }

  return new ImageData(out, width, height);
}

export function applyGimpFilterToImageData(
  source: ImageData,
  kind: GimpFilterKind,
  params: GimpFilterParams = DEFAULT_FILTER_PARAMS
): ImageData {
  const { width, height } = source;
  if (kind === 'blur') {
    const first = applySeparableBoxBlur(source, params.radius);
    return params.radius >= 3 ? applySeparableBoxBlur(first, Math.max(1, params.radius - 1)) : first;
  }

  if (kind === 'sharpen') {
    const strength = Math.max(0.15, Math.min(2.2, params.amount / 35));
    return applyConvolution(source, [
      0, -strength, 0,
      -strength, 1 + 4 * strength, -strength,
      0, -strength, 0,
    ]);
  }

  if (kind === 'edge-detect') {
    const data = source.data;
    const out = new Uint8ClampedArray(data.length);
    const gray = new Float32Array(width * height);
    for (let i = 0; i < width * height; i += 1) {
      const off = i * 4;
      gray[i] = 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2];
    }
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(width - 1, x + 1);
        const ym = Math.max(0, y - 1);
        const yp = Math.min(height - 1, y + 1);
        const gx =
          -gray[ym * width + xm] + gray[ym * width + xp] -
          2 * gray[y * width + xm] + 2 * gray[y * width + xp] -
          gray[yp * width + xm] + gray[yp * width + xp];
        const gy =
          -gray[ym * width + xm] - 2 * gray[ym * width + x] - gray[ym * width + xp] +
          gray[yp * width + xm] + 2 * gray[yp * width + x] + gray[yp * width + xp];
        const mag = clampByte(Math.hypot(gx, gy));
        const off = (y * width + x) * 4;
        out[off] = mag;
        out[off + 1] = mag;
        out[off + 2] = mag;
        out[off + 3] = data[off + 3];
      }
    }
    return new ImageData(out, width, height);
  }

  if (kind === 'emboss') {
    return applyConvolution(source, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128);
  }

  if (kind === 'pixelate') {
    const block = Math.max(2, Math.min(48, Math.round(params.blockSize)));
    const data = source.data;
    const out = new Uint8ClampedArray(data);
    for (let by = 0; by < height; by += block) {
      for (let bx = 0; bx < width; bx += block) {
        let rr = 0;
        let gg = 0;
        let bb = 0;
        let aa = 0;
        let cnt = 0;
        const yEnd = Math.min(height, by + block);
        const xEnd = Math.min(width, bx + block);
        for (let y = by; y < yEnd; y += 1) {
          for (let x = bx; x < xEnd; x += 1) {
            const off = (y * width + x) * 4;
            rr += data[off];
            gg += data[off + 1];
            bb += data[off + 2];
            aa += data[off + 3];
            cnt += 1;
          }
        }
        const ar = rr / cnt;
        const ag = gg / cnt;
        const ab = bb / cnt;
        const aavg = aa / cnt;
        for (let y = by; y < yEnd; y += 1) {
          for (let x = bx; x < xEnd; x += 1) {
            const off = (y * width + x) * 4;
            out[off] = ar;
            out[off + 1] = ag;
            out[off + 2] = ab;
            out[off + 3] = aavg;
          }
        }
      }
    }
    return new ImageData(out, width, height);
  }

  // Per-pixel color adjustments
  const out = new Uint8ClampedArray(source.data);
  const brightDelta = params.brightness * 2.55;
  const contrastFactor =
    (259 * (params.contrast * 2.55 + 255)) / (255 * (259 - params.contrast * 2.55));
  const hueShift = params.hue / 360;
  const satMult = 1 + params.saturation / 100;
  const lightDelta = params.lightness / 100;
  const levels = Math.max(2, Math.min(16, Math.round(params.levels)));
  const step = 255 / (levels - 1);
  const noiseAmp = Math.max(0, params.amount) * 1.4;
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.hypot(cx, cy) || 1;
  const vigStrength = Math.max(0, Math.min(1, params.amount / 100));

  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const a = out[i + 3];
    if (a === 0 && kind !== 'noise') continue;

    switch (kind) {
      case 'invert':
        out[i] = 255 - r;
        out[i + 1] = 255 - g;
        out[i + 2] = 255 - b;
        break;
      case 'grayscale': {
        const lum = clampByte(0.2126 * r + 0.7152 * g + 0.0722 * b);
        out[i] = lum;
        out[i + 1] = lum;
        out[i + 2] = lum;
        break;
      }
      case 'sepia':
        out[i] = clampByte(r * 0.393 + g * 0.769 + b * 0.189);
        out[i + 1] = clampByte(r * 0.349 + g * 0.686 + b * 0.168);
        out[i + 2] = clampByte(r * 0.272 + g * 0.534 + b * 0.131);
        break;
      case 'threshold': {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const val = lum >= params.threshold ? 255 : 0;
        out[i] = val;
        out[i + 1] = val;
        out[i + 2] = val;
        break;
      }
      case 'posterize':
        out[i] = clampByte(Math.round(r / step) * step);
        out[i + 1] = clampByte(Math.round(g / step) * step);
        out[i + 2] = clampByte(Math.round(b / step) * step);
        break;
      case 'brightness-contrast':
        out[i] = clampByte(contrastFactor * (r + brightDelta - 128) + 128);
        out[i + 1] = clampByte(contrastFactor * (g + brightDelta - 128) + 128);
        out[i + 2] = clampByte(contrastFactor * (b + brightDelta - 128) + 128);
        break;
      case 'hue-saturation': {
        const [h, s, l] = rgbToHsl(r, g, b);
        const nh = (h + hueShift + 10) % 1;
        const ns = Math.max(0, Math.min(1, s * satMult));
        const nl = Math.max(0, Math.min(1, l + lightDelta));
        const [nr, ng, nb] = hslToRgb(nh, ns, nl);
        out[i] = nr;
        out[i + 1] = ng;
        out[i + 2] = nb;
        break;
      }
      case 'noise': {
        const delta = (Math.random() - 0.5) * 2 * noiseAmp;
        out[i] = clampByte(r + delta);
        out[i + 1] = clampByte(g + delta);
        out[i + 2] = clampByte(b + delta);
        break;
      }
      case 'vignette': {
        const px = (i / 4) % width;
        const py = Math.floor(i / 4 / width);
        const dist = Math.hypot(px - cx, py - cy) / maxDist;
        const factor = Math.max(0, 1 - Math.pow(dist, 2.2) * vigStrength * 1.15);
        out[i] = clampByte(r * factor);
        out[i + 1] = clampByte(g * factor);
        out[i + 2] = clampByte(b * factor);
        break;
      }
      default:
        break;
    }
  }

  return new ImageData(out, width, height);
}

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  lum: number[];
  meanBrightness: number;
  opaquePixels: number;
  totalPixels: number;
}

export function computeImageHistogram(imageData: ImageData, bins = 64): HistogramData {
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const lum = new Array<number>(bins).fill(0);
  const data = imageData.data;
  const totalPixels = imageData.width * imageData.height;
  // Subsample large images for instant updates
  const stride = totalPixels > 250_000 ? Math.max(1, Math.floor(totalPixels / 150_000)) : 1;

  let opaquePixels = 0;
  let sumLum = 0;
  let counted = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const off = p * 4;
    if (data[off + 3] < 8) continue;
    opaquePixels += 1;
    const rv = data[off];
    const gv = data[off + 1];
    const bv = data[off + 2];
    const lv = 0.2126 * rv + 0.7152 * gv + 0.0722 * bv;
    r[Math.min(bins - 1, Math.floor((rv / 256) * bins))] += 1;
    g[Math.min(bins - 1, Math.floor((gv / 256) * bins))] += 1;
    b[Math.min(bins - 1, Math.floor((bv / 256) * bins))] += 1;
    lum[Math.min(bins - 1, Math.floor((lv / 256) * bins))] += 1;
    sumLum += lv;
    counted += 1;
  }

  const maxBin = Math.max(1, ...r, ...g, ...b, ...lum);
  return {
    r: r.map((v) => v / maxBin),
    g: g.map((v) => v / maxBin),
    b: b.map((v) => v / maxBin),
    lum: lum.map((v) => v / maxBin),
    meanBrightness: counted > 0 ? Math.round(sumLum / counted) : 0,
    opaquePixels: opaquePixels * stride,
    totalPixels,
  };
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 6) {
    return [
      Number.parseInt(clean.slice(0, 2), 16) || 0,
      Number.parseInt(clean.slice(2, 4), 16) || 0,
      Number.parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [0, 0, 0];
}

export function drawSoftBrushDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorHex: string,
  hardnessPercent: number,
  opacityPercent: number,
  isEraser = false
): void {
  const safeR = Math.max(0.5, radius);
  const [cr, cg, cb] = parseHexToRgb(colorHex);
  const alpha = Math.max(0.01, Math.min(1, opacityPercent / 100));
  const hardness = Math.max(0, Math.min(0.99, hardnessPercent / 100));

  ctx.save();
  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
  }
  if (hardness >= 0.96 || safeR <= 1.5) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = isEraser ? '#000000' : colorHex;
    ctx.beginPath();
    ctx.arc(x, y, safeR, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(x, y, safeR * hardness, x, y, safeR);
    if (isEraser) {
      grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha})`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, safeR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAirbrushDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorHex: string,
  opacityPercent: number
): void {
  const safeR = Math.max(2, radius);
  const density = Math.min(48, Math.max(10, Math.round(safeR * 1.4)));
  const alpha = Math.max(0.05, Math.min(0.75, (opacityPercent / 100) * 0.45));
  ctx.save();
  ctx.fillStyle = colorHex;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < density; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * safeR;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const dotSize = Math.random() < 0.7 ? 1 : 1.5;
    ctx.fillRect(x + dx, y + dy, dotSize, dotSize);
  }
  ctx.restore();
}

export function applyDodgeBurnDab(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  mode: 'dodge' | 'burn',
  strengthPercent: number
): void {
  const r = Math.max(2, Math.round(radius));
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + r));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(cy + r));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;

  const img = ctx.getImageData(x0, y0, w, h);
  const d = img.data;
  const power = Math.max(0.02, Math.min(0.28, (strengthPercent / 100) * 0.16));
  const sign = mode === 'dodge' ? 1 : -1;

  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      const dist = Math.hypot(x0 + px - cx, y0 + py - cy);
      if (dist > r) continue;
      const falloff = 1 - dist / r;
      const off = (py * w + px) * 4;
      if (d[off + 3] === 0) continue;
      const factor = 1 + sign * power * falloff;
      d[off] = clampByte(d[off] * factor + (mode === 'dodge' ? 6 * falloff : 0));
      d[off + 1] = clampByte(d[off + 1] * factor + (mode === 'dodge' ? 6 * falloff : 0));
      d[off + 2] = clampByte(d[off + 2] * factor + (mode === 'dodge' ? 6 * falloff : 0));
    }
  }
  ctx.putImageData(img, x0, y0);
}

export function drawGradientOnContext(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  fgHex: string,
  bgHex: string,
  type: 'linear' | 'radial',
  opacityPercent: number
): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist < 1) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0.01, Math.min(1, opacityPercent / 100));
  const grad =
    type === 'radial'
      ? ctx.createRadialGradient(x1, y1, 0, x1, y1, dist)
      : ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, fgHex);
  grad.addColorStop(1, bgHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

export function computeFuzzySelectionBounds(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  tolerance: number
): { x: number; y: number; w: number; h: number } | null {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  const data = ctx.getImageData(0, 0, width, height).data;
  const baseOff = (sy * width + sx) * 4;
  const tr = data[baseOff];
  const tg = data[baseOff + 1];
  const tb = data[baseOff + 2];
  const ta = data[baseOff + 3];

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  visited[sy * width + sx] = 1;

  let minX = sx;
  let minY = sy;
  let maxX = sx;
  let maxY = sy;

  const maxSteps = width * height;
  let steps = 0;

  while (stack.length > 0 && steps < maxSteps) {
    const idx = stack.pop()!;
    steps += 1;
    const x = idx % width;
    const y = Math.floor(idx / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < width - 1 ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y < height - 1 ? idx + width : -1,
    ];
    for (const ni of neighbors) {
      if (ni < 0 || visited[ni]) continue;
      const off = ni * 4;
      if (
        Math.abs(data[off] - tr) <= tolerance &&
        Math.abs(data[off + 1] - tg) <= tolerance &&
        Math.abs(data[off + 2] - tb) <= tolerance &&
        Math.abs(data[off + 3] - ta) <= tolerance
      ) {
        visited[ni] = 1;
        stack.push(ni);
      }
    }
  }

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  if (w < 2 || h < 2) return null;
  return { x: minX, y: minY, w, h };
}

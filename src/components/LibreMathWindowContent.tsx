import React, { useEffect, useState } from 'react';
import { Copy, Download, Sigma, Trash2 } from 'lucide-react';
import { exportBlobWithSaveDialog } from '../utils/fileDownload';

const STORAGE_KEY = 'wazzima_libre_math_saved_v1';

interface SavedFormula {
  id: string;
  label: string;
  source: string;
}

const ELEMENT_GROUPS: Array<{ label: string; items: Array<{ label: string; snippet: string }> }> = [
  {
    label: 'Estruturas',
    items: [
      { label: 'Fração a/b', snippet: '\\frac{a}{b}' },
      { label: 'Raiz √x', snippet: '\\sqrt{x}' },
      { label: 'Potência xⁿ', snippet: 'x^{n}' },
      { label: 'Índice xᵢ', snippet: 'x_{i}' },
    ],
  },
  {
    label: 'Cálculo',
    items: [
      { label: 'Somatório ∑', snippet: '\\sum_{i=1}^{n} x_i' },
      { label: 'Produtório ∏', snippet: '\\prod_{i=1}^{n} a_i' },
      { label: 'Integral ∫', snippet: '\\int_{a}^{b} f(x) dx' },
      { label: 'Limite lim', snippet: '\\lim_{x \\to 0} \\frac{\\sin x}{x}' },
    ],
  },
  {
    label: 'Símbolos & Relações',
    items: [
      { label: '±', snippet: '±' },
      { label: '×', snippet: '×' },
      { label: '÷', snippet: '÷' },
      { label: '≠', snippet: '≠' },
      { label: '≤', snippet: '≤' },
      { label: '≥', snippet: '≥' },
      { label: '≈', snippet: '≈' },
      { label: '∞', snippet: '∞' },
      { label: '⇒', snippet: '⇒' },
      { label: '⇔', snippet: '⇔' },
    ],
  },
  {
    label: 'Grego',
    items: [
      { label: 'α', snippet: 'α' },
      { label: 'β', snippet: 'β' },
      { label: 'γ', snippet: 'γ' },
      { label: 'δ', snippet: 'δ' },
      { label: 'Δ', snippet: 'Δ' },
      { label: 'λ', snippet: 'λ' },
      { label: 'μ', snippet: 'μ' },
      { label: 'π', snippet: 'π' },
      { label: 'σ', snippet: 'σ' },
      { label: 'Ω', snippet: 'Ω' },
    ],
  },
];

// Safe pure-JSX MathML/math renderer (no innerHTML, no eval)
function renderFormulaNode(input: string): React.ReactNode {
  const s = input
    .replace(/\\to/g, '→')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\delta/g, 'δ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\int/g, '∫')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\lim/g, 'lim');

  const out: React.ReactNode[] = [];
  let i = 0;

  const readBraced = (): string => {
    while (i < s.length && s[i] === ' ') i += 1;
    if (s[i] !== '{') {
      return s[i++] || '';
    }
    let depth = 0;
    let content = '';
    i += 1; // skip {
    while (i < s.length) {
      const ch = s[i++];
      if (ch === '{') {
        depth += 1;
        content += ch;
      } else if (ch === '}') {
        if (depth === 0) break;
        depth -= 1;
        content += ch;
      } else {
        content += ch;
      }
    }
    return content;
  };

  while (i < s.length) {
    if (s.startsWith('\\frac', i)) {
      i += 5;
      const num = readBraced();
      const den = readBraced();
      out.push(
        <span key={i} className="inline-flex flex-col items-center align-middle mx-1 leading-tight">
          <span className="border-b border-slate-900 px-1.5 pb-0.5 text-[0.88em]">{renderFormulaNode(num)}</span>
          <span className="px-1.5 pt-0.5 text-[0.88em]">{renderFormulaNode(den)}</span>
        </span>
      );
      continue;
    }
    if (s.startsWith('\\sqrt', i)) {
      i += 5;
      const inner = readBraced();
      out.push(
        <span key={i} className="inline-flex items-baseline mx-0.5">
          <span className="text-[1.15em] leading-none">√</span>
          <span className="border-t border-slate-900 px-1 text-[0.95em]">{renderFormulaNode(inner)}</span>
        </span>
      );
      continue;
    }
    const ch = s[i];
    if (ch === '^') {
      i += 1;
      const sup = readBraced();
      out.push(
        <sup key={`sup_${i}`} className="text-[0.68em] align-super">
          {renderFormulaNode(sup)}
        </sup>
      );
      continue;
    }
    if (ch === '_') {
      i += 1;
      const sub = readBraced();
      out.push(
        <sub key={`sub_${i}`} className="text-[0.68em] align-sub">
          {renderFormulaNode(sub)}
        </sub>
      );
      continue;
    }
    out.push(<React.Fragment key={`t_${i}`}>{ch}</React.Fragment>);
    i += 1;
  }
  return out;
}

const DEFAULT_SAVED: SavedFormula[] = [
  { id: 'f1', label: 'Bhaskara', source: 'x = \\frac{-b ± \\sqrt{b^{2} - 4ac}}{2a}' },
  { id: 'f2', label: 'Identidade de Euler', source: 'e^{i\\pi} + 1 = 0' },
  { id: 'f3', label: 'Média Aritmética', source: 'μ = \\frac{1}{n} \\sum_{i=1}^{n} x_{i}' },
  { id: 'f4', label: 'Teorema de Pitágoras', source: 'a^{2} + b^{2} = c^{2}' },
];

export const LibreMathWindowContent: React.FC = () => {
  const [source, setSource] = useState<string>(DEFAULT_SAVED[0].source);
  const [labelInput, setLabelInput] = useState<string>('Nova fórmula');
  const [saved, setSaved] = useState<SavedFormula[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedFormula[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_SAVED;
  });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // ignore
    }
  }, [saved]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 2500);
  };

  const handleSave = () => {
    if (!source.trim()) return;
    setSaved((prev) => [{ id: `eq_${Date.now().toString(36)}`, label: labelInput.trim() || 'Fórmula', source }, ...prev.slice(0, 29)]);
    flash('Fórmula salva no histórico local.');
  };

  const handleExportTxt = async () => {
    const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
    await exportBlobWithSaveDialog(blob, `${(labelInput || 'formula').replace(/[^a-zA-Z0-9_-]/g, '_')}.tex`, {
      mimeType: 'text/plain',
      description: 'Código da fórmula (.tex)',
      extensions: ['.tex'],
    });
  };

  return (
    <div className="bg-[#e8edf2] border border-slate-300 rounded-xl flex flex-col min-h-[600px] h-full overflow-hidden text-slate-900">
      <div className="bg-[#f3f5f8] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#7c3aed] text-white flex items-center justify-center shrink-0">
            <Sigma className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-semibold">Editor de Fórmulas · Math</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(source);
              flash('Código copiado.');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportTxt()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#7c3aed] text-white rounded hover:bg-[#6d28d9] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar .tex</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-3 py-1 bg-violet-50 border-b border-violet-200 text-xs text-violet-900 shrink-0">
          {notice}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Elements Panel */}
        <aside className="w-56 bg-[#f3f5f8] border-r border-slate-300 p-3 space-y-3 overflow-y-auto shrink-0 text-xs">
          {ELEMENT_GROUPS.map((g) => (
            <div key={g.label} className="space-y-1.5">
              <p className="font-semibold text-slate-700">{g.label}</p>
              <div className="grid grid-cols-2 gap-1">
                {g.items.map((it) => (
                  <button
                    key={it.label}
                    type="button"
                    onClick={() => setSource((prev) => `${prev}${prev ? ' ' : ''}${it.snippet}`)}
                    className="px-1.5 py-1 bg-white border border-slate-200 rounded hover:bg-violet-50 hover:border-violet-400 text-[11px] truncate cursor-pointer"
                    title={it.snippet}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>

        {/* Center Preview + Editor */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <div className="flex-1 bg-white p-8 flex items-center justify-center overflow-auto border-b border-slate-300">
            <div className="text-3xl sm:text-4xl font-serif text-slate-900 tracking-wide text-center leading-relaxed select-text">
              {source.trim() ? renderFormulaNode(source) : <span className="text-slate-300 text-base">Pré-visualização da fórmula</span>}
            </div>
          </div>

          <div className="bg-[#f8fafc] p-3 space-y-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="Nome da fórmula"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded w-56"
              />
              <button
                type="button"
                onClick={handleSave}
                className="px-3 h-8 bg-slate-900 text-white rounded text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                Salvar fórmula
              </button>
              <button
                type="button"
                onClick={() => setSource('')}
                className="px-3 h-8 bg-white border border-slate-300 rounded text-xs hover:bg-slate-100 cursor-pointer"
              >
                Limpar
              </button>
            </div>
            <textarea
              rows={3}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Ex: x = \frac{-b ± \sqrt{b^{2} - 4ac}}{2a}"
              className="w-full p-2.5 font-mono text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#7c3aed] select-text"
            />
          </div>
        </div>

        {/* Right Saved Equations */}
        <aside className="w-56 bg-[#f3f5f8] border-l border-slate-300 p-3 space-y-2 overflow-y-auto shrink-0 text-xs">
          <p className="font-semibold text-slate-700">Fórmulas salvas ({saved.length})</p>
          <div className="space-y-1.5">
            {saved.map((f) => (
              <div key={f.id} className="p-2 bg-white border border-slate-200 rounded space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSource(f.source);
                      setLabelInput(f.label);
                    }}
                    className="font-semibold text-slate-900 hover:text-[#7c3aed] truncate text-left cursor-pointer"
                  >
                    {f.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaved((p) => p.filter((x) => x.id !== f.id))}
                    className="text-slate-400 hover:text-rose-700 cursor-pointer"
                    title="Excluir"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <p className="font-mono text-[10px] text-slate-500 truncate">{f.source}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};

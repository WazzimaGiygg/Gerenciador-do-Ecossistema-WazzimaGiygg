import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  Download,
  FilePlus2,
  FunctionSquare,
  Italic,
  Percent,
  Plus,
  Sigma,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { exportBlobWithSaveDialog } from '../utils/fileDownload';
import {
  CalcCellData,
  CalcNumberFormat,
  CalcSheet,
  CalcWorkbookV1,
  cellKey,
  colIndexToLetter,
  createDefaultCalcWorkbook,
  evaluateSheetCell,
  exportSheetToCsv,
  formatCalcValue,
} from '../utils/calcEngine';

const STORAGE_KEY = 'wazzima_libre_calc_workbook_v1';

const BG_SWATCHES = ['#ffffff', '#fef9c3', '#dcfce7', '#dbeafe', '#fce7f3', '#e2e8f0'];

export const LibreCalcWindowContent: React.FC = () => {
  const [workbook, setWorkbook] = useState<CalcWorkbookV1>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CalcWorkbookV1;
        if (parsed?.schema === 'wazzima-calc-json/v1' && Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted local cache
    }
    return createDefaultCalcWorkbook();
  });

  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [formulaDraft, setFormulaDraft] = useState<string>('');
  const [showChartPanel, setShowChartPanel] = useState<boolean>(false);
  const [showFnModal, setShowFnModal] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workbook));
    } catch {
      // ignore quota errors
    }
  }, [workbook]);

  const activeSheet = useMemo<CalcSheet>(
    () => workbook.sheets.find((s) => s.id === workbook.activeSheetId) || workbook.sheets[0],
    [workbook]
  );

  const selectedKey = cellKey(selectedCell.row, selectedCell.col);
  const selectedData: CalcCellData = activeSheet.cells[selectedKey] || { raw: '' };

  useEffect(() => {
    setFormulaDraft(activeSheet.cells[selectedKey]?.raw || '');
  }, [activeSheet, selectedKey]);

  const evaluatedMap = useMemo(() => {
    const memo = new Map<string, number | string | boolean>();
    const out = new Map<string, number | string | boolean>();
    for (const k of Object.keys(activeSheet.cells)) {
      out.set(k, evaluateSheetCell(activeSheet, k, new Set(), memo));
    }
    return out;
  }, [activeSheet]);

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const updateCell = useCallback(
    (key: string, patch: Partial<CalcCellData>) => {
      setWorkbook((prev) => ({
        ...prev,
        updatedAtIso: new Date().toISOString(),
        sheets: prev.sheets.map((sh) => {
          if (sh.id !== activeSheet.id) return sh;
          const prevCell = sh.cells[key] || { raw: '' };
          const nextCell: CalcCellData = { ...prevCell, ...patch };
          const nextCells = { ...sh.cells };
          if (!nextCell.raw && !nextCell.bg && !nextCell.bold && !nextCell.italic && !nextCell.format) {
            delete nextCells[key];
          } else {
            nextCells[key] = nextCell;
          }
          return { ...sh, cells: nextCells };
        }),
      }));
    },
    [activeSheet.id]
  );

  const commitFormula = () => {
    updateCell(selectedKey, { raw: formulaDraft });
    setEditingCell(null);
  };

  const handleAutoSum = () => {
    const col = selectedCell.col;
    let startRow = selectedCell.row - 1;
    while (startRow >= 0 && activeSheet.cells[cellKey(startRow, col)]?.raw) {
      startRow -= 1;
    }
    const r0 = startRow + 1;
    const r1 = selectedCell.row - 1;
    if (r0 <= r1) {
      const f = `=SUM(${cellKey(r0, col)}:${cellKey(r1, col)})`;
      setFormulaDraft(f);
      updateCell(selectedKey, { raw: f, bold: true });
      showToast(`AutoSoma inserida: ${f}`);
    } else {
      setFormulaDraft('=SUM(A1:A5)');
      setEditingCell(selectedKey);
    }
  };

  const handleSortColumn = (dir: 'asc' | 'desc') => {
    const col = selectedCell.col;
    const rowIndices: number[] = [];
    for (let r = 1; r < activeSheet.rows; r += 1) {
      if (activeSheet.cells[cellKey(r, col)]?.raw) rowIndices.push(r);
    }
    if (rowIndices.length < 2) {
      showToast('Selecione uma coluna com pelo menos 2 linhas preenchidas (abaixo do cabeçalho).');
      return;
    }
    const rowsData = rowIndices.map((r) => {
      const rowObj: Record<number, CalcCellData> = {};
      for (let c = 0; c < activeSheet.cols; c += 1) {
        const d = activeSheet.cells[cellKey(r, c)];
        if (d) rowObj[c] = d;
      }
      const val = evaluatedMap.get(cellKey(r, col)) ?? '';
      return { val, rowObj };
    });
    rowsData.sort((a, b) => {
      const an = Number(a.val);
      const bn = Number(b.val);
      const cmp =
        Number.isFinite(an) && Number.isFinite(bn)
          ? an - bn
          : String(a.val).localeCompare(String(b.val), 'pt-BR');
      return dir === 'asc' ? cmp : -cmp;
    });
    setWorkbook((prev) => ({
      ...prev,
      sheets: prev.sheets.map((sh) => {
        if (sh.id !== activeSheet.id) return sh;
        const nextCells = { ...sh.cells };
        rowIndices.forEach((r, idx) => {
          for (let c = 0; c < sh.cols; c += 1) {
            delete nextCells[cellKey(r, c)];
            const cell = rowsData[idx].rowObj[c];
            if (cell) nextCells[cellKey(r, c)] = cell;
          }
        });
        return { ...sh, cells: nextCells };
      }),
    }));
    showToast(`Coluna ${colIndexToLetter(col)} ordenada (${dir === 'asc' ? 'A→Z' : 'Z→A'}).`);
  };

  const handleAddSheet = () => {
    const id = `sheet_${Date.now().toString(36)}`;
    const name = `Planilha${workbook.sheets.length + 1}`;
    setWorkbook((prev) => ({
      ...prev,
      activeSheetId: id,
      sheets: [...prev.sheets, { id, name, rows: 40, cols: 14, cells: {} }],
    }));
  };

  const handleExportJson = async () => {
    const blob = new Blob([JSON.stringify(workbook, null, 2)], { type: 'application/json;charset=utf-8' });
    await exportBlobWithSaveDialog(blob, `${workbook.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'calc'}.json`, {
      mimeType: 'application/json',
      description: 'Planilha Calc JSON',
      extensions: ['.json'],
    });
    showToast('Planilha exportada em JSON.');
  };

  const handleExportCsv = async () => {
    const csv = exportSheetToCsv(activeSheet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    await exportBlobWithSaveDialog(blob, `${activeSheet.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`, {
      mimeType: 'text/csv',
      description: 'Planilha CSV',
      extensions: ['.csv'],
    });
    showToast('Planilha exportada em CSV (UTF-8).');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    if (file.name.toLowerCase().endsWith('.csv')) {
      const sep = text.includes(';') ? ';' : ',';
      const cells: Record<string, CalcCellData> = {};
      text.split(/\r?\n/).slice(0, 100).forEach((line, r) => {
        if (!line.trim()) return;
        line.split(sep).slice(0, 20).forEach((val, c) => {
          cells[cellKey(r, c)] = { raw: val.replace(/^"|"$/g, '').trim() };
        });
      });
      setWorkbook((prev) => ({
        ...prev,
        sheets: prev.sheets.map((s) => (s.id === activeSheet.id ? { ...s, cells } : s)),
      }));
      showToast(`CSV "${file.name}" importado.`);
      return;
    }
    try {
      const parsed = JSON.parse(text) as CalcWorkbookV1;
      if (parsed?.schema === 'wazzima-calc-json/v1' && Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
        setWorkbook(parsed);
        showToast(`Pasta de trabalho "${file.name}" carregada.`);
      } else {
        showToast('Arquivo JSON inválido para o Calc.');
      }
    } catch {
      showToast('Erro ao ler arquivo JSON.');
    }
  };

  const chartSeries = useMemo(() => {
    const items: Array<{ label: string; value: number }> = [];
    for (let r = 1; r < activeSheet.rows; r += 1) {
      const label = String(evaluatedMap.get(cellKey(r, 0)) ?? '').trim();
      const rawVal = evaluatedMap.get(cellKey(r, 4)) ?? evaluatedMap.get(cellKey(r, 1));
      const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
      if (label && Number.isFinite(num) && !label.toLowerCase().startsWith('total') && !label.toLowerCase().startsWith('média')) {
        items.push({ label: label.slice(0, 16), value: Math.max(0, num) });
      }
    }
    return items.slice(0, 12);
  }, [activeSheet.rows, evaluatedMap]);

  const maxChartVal = Math.max(1, ...chartSeries.map((i) => i.value));

  const moveSelection = (dr: number, dc: number) => {
    setSelectedCell((prev) => ({
      row: Math.max(0, Math.min(activeSheet.rows - 1, prev.row + dr)),
      col: Math.max(0, Math.min(activeSheet.cols - 1, prev.col + dc)),
    }));
  };

  return (
    <div className="bg-[#e8edf2] border border-slate-300 rounded-xl flex flex-col min-h-[620px] h-full overflow-hidden text-slate-900 select-none">
      <input ref={fileInputRef} type="file" accept=".json,.csv" onChange={(e) => void handleImportFile(e)} className="hidden" />

      {/* Header */}
      <div className="bg-[#f3f5f8] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded bg-[#18a303] text-white flex items-center justify-center shrink-0">
            <Table2 className="w-3.5 h-3.5" />
          </div>
          <input
            type="text"
            value={workbook.title}
            onChange={(e) => setWorkbook((p) => ({ ...p, title: e.target.value }))}
            className="w-full max-w-xs bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-semibold"
            aria-label="Nome da planilha Calc"
          />
          <span className="hidden md:inline text-[11px] text-slate-500">Calc</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWorkbook(createDefaultCalcWorkbook())}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Modelo</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#18a303] text-white rounded hover:bg-[#148602] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="bg-[#f8fafc] border-b border-slate-300 px-2.5 py-1 flex flex-wrap items-center gap-1 shrink-0 text-xs">
        <button
          type="button"
          onClick={() => updateCell(selectedKey, { bold: !selectedData.bold })}
          title="Negrito"
          className={`p-1.5 rounded cursor-pointer ${selectedData.bold ? 'bg-emerald-200 text-emerald-950' : 'hover:bg-slate-200'}`}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => updateCell(selectedKey, { italic: !selectedData.italic })}
          title="Itálico"
          className={`p-1.5 rounded cursor-pointer ${selectedData.italic ? 'bg-emerald-200 text-emerald-950' : 'hover:bg-slate-200'}`}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-0.5" />
        <button type="button" onClick={() => updateCell(selectedKey, { align: 'left' })} className={`p-1.5 rounded cursor-pointer ${selectedData.align === 'left' ? 'bg-emerald-200' : 'hover:bg-slate-200'}`} title="Esquerda">
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => updateCell(selectedKey, { align: 'center' })} className={`p-1.5 rounded cursor-pointer ${selectedData.align === 'center' ? 'bg-emerald-200' : 'hover:bg-slate-200'}`} title="Centralizar">
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => updateCell(selectedKey, { align: 'right' })} className={`p-1.5 rounded cursor-pointer ${selectedData.align === 'right' ? 'bg-emerald-200' : 'hover:bg-slate-200'}`} title="Direita">
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-0.5" />
        <select
          value={selectedData.format || 'general'}
          onChange={(e) => updateCell(selectedKey, { format: e.target.value as CalcNumberFormat })}
          aria-label="Formato numérico"
          className="h-7 px-2 text-xs bg-white border border-slate-300 rounded cursor-pointer"
        >
          <option value="general">Geral</option>
          <option value="number">Número (0,00)</option>
          <option value="currency">Moeda (R$)</option>
          <option value="percent">Percentual (%)</option>
        </select>
        <button type="button" onClick={() => updateCell(selectedKey, { format: 'percent' })} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer" title="Percentual">
          <Percent className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-5 bg-slate-300 mx-0.5" />
        <div className="flex items-center gap-1">
          {BG_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => updateCell(selectedKey, { bg: hex === '#ffffff' ? undefined : hex })}
              style={{ backgroundColor: hex }}
              title={`Fundo ${hex}`}
              className="w-4 h-4 rounded border border-slate-400 cursor-pointer"
            />
          ))}
        </div>
        <span className="w-px h-5 bg-slate-300 mx-0.5" />
        <button type="button" onClick={handleAutoSum} className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 cursor-pointer" title="AutoSoma">
          <Sigma className="w-3.5 h-3.5 text-[#18a303]" />
          <span>Soma</span>
        </button>
        <button type="button" onClick={() => handleSortColumn('asc')} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer" title="Ordenar A→Z">
          <ArrowDownAZ className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => handleSortColumn('desc')} className="p-1.5 rounded hover:bg-slate-200 cursor-pointer" title="Ordenar Z→A">
          <ArrowUpZA className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowFnModal(true)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 cursor-pointer"
          title="Assistente de funções"
        >
          <FunctionSquare className="w-3.5 h-3.5 text-[#18a303]" />
          <span>Funções</span>
        </button>
        <button
          type="button"
          onClick={() => setShowChartPanel((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${showChartPanel ? 'bg-emerald-200 text-emerald-950 font-medium' : 'hover:bg-slate-200'}`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Gráfico</span>
        </button>
      </div>

      {/* Formula Bar */}
      <div className="bg-white border-b border-slate-300 px-2 py-1 flex items-center gap-2 shrink-0 text-xs">
        <div className="w-16 h-7 px-2 bg-slate-100 border border-slate-300 rounded font-mono font-semibold flex items-center justify-center">
          {selectedKey}
        </div>
        <span className="font-mono text-slate-500 font-semibold">fx</span>
        <input
          type="text"
          value={formulaDraft}
          onChange={(e) => setFormulaDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitFormula();
              moveSelection(1, 0);
            } else if (e.key === 'Escape') {
              setFormulaDraft(selectedData.raw);
            }
          }}
          placeholder="Digite um valor ou fórmula (ex: =SUM(B2:D2) ou =SOMA(B2:D2))"
          className="flex-1 h-7 px-2 border border-slate-300 rounded font-mono text-xs focus:outline-none focus:ring-1 focus:ring-[#18a303] select-text"
        />
        <button
          type="button"
          onClick={commitFormula}
          className="px-2.5 h-7 bg-[#18a303] text-white rounded text-xs font-medium cursor-pointer"
        >
          Aplicar
        </button>
      </div>

      {notice && (
        <div className="px-3 py-1 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 shrink-0">
          {notice}
        </div>
      )}

      {/* Grid + Optional Chart Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-auto bg-white">
          <table className="border-collapse table-fixed text-xs w-max">
            <thead>
              <tr>
                <th className="w-10 h-6 bg-slate-200 border border-slate-300 sticky top-0 left-0 z-20" />
                {Array.from({ length: activeSheet.cols }).map((_, c) => (
                  <th
                    key={c}
                    className={`w-28 h-6 border border-slate-300 text-[11px] font-mono font-semibold sticky top-0 z-10 ${
                      selectedCell.col === c ? 'bg-emerald-100 text-emerald-950' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {colIndexToLetter(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: activeSheet.rows }).map((_, r) => (
                <tr key={r}>
                  <td
                    className={`h-7 border border-slate-300 text-[11px] font-mono text-center sticky left-0 z-10 ${
                      selectedCell.row === r ? 'bg-emerald-100 text-emerald-950 font-semibold' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {r + 1}
                  </td>
                  {Array.from({ length: activeSheet.cols }).map((__, c) => {
                    const key = cellKey(r, c);
                    const isSel = selectedCell.row === r && selectedCell.col === c;
                    const isEdit = editingCell === key;
                    const cell = activeSheet.cells[key];
                    const evaluated = evaluatedMap.get(key) ?? '';
                    const display =
                      cell?.raw !== undefined && cell.raw !== ''
                        ? formatCalcValue(evaluated, cell.format)
                        : '';
                    const alignCls =
                      cell?.align === 'right'
                        ? 'text-right'
                        : cell?.align === 'center'
                        ? 'text-center'
                        : 'text-left';

                    return (
                      <td
                        key={c}
                        onClick={() => {
                          if (editingCell && editingCell !== key) commitFormula();
                          setSelectedCell({ row: r, col: c });
                        }}
                        onDoubleClick={() => {
                          setSelectedCell({ row: r, col: c });
                          setFormulaDraft(cell?.raw || '');
                          setEditingCell(key);
                        }}
                        style={{ backgroundColor: cell?.bg }}
                        className={`h-7 px-1.5 border border-slate-200 font-mono tabular-nums truncate cursor-cell ${alignCls} ${
                          cell?.bold ? 'font-bold' : ''
                        } ${cell?.italic ? 'italic' : ''} ${
                          isSel ? 'ring-2 ring-inset ring-[#18a303] z-[5] relative' : ''
                        }`}
                      >
                        {isEdit ? (
                          <input
                            autoFocus
                            value={formulaDraft}
                            onChange={(e) => setFormulaDraft(e.target.value)}
                            onBlur={commitFormula}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                commitFormula();
                                moveSelection(1, 0);
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitFormula();
                                moveSelection(0, 1);
                              } else if (e.key === 'Escape') {
                                setEditingCell(null);
                                setFormulaDraft(cell?.raw || '');
                              }
                            }}
                            className="w-full h-full bg-white outline-none text-xs font-mono"
                          />
                        ) : (
                          display
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {showChartPanel && (
          <aside className="w-72 bg-[#f3f5f8] border-l border-slate-300 p-3 flex flex-col gap-3 shrink-0 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Gráfico de Barras (Auto)</span>
              <button type="button" onClick={() => setShowChartPanel(false)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            {chartSeries.length === 0 ? (
              <p className="text-xs text-slate-600">
                Preencha rótulos na coluna A e números na coluna B ou E para visualizar o gráfico.
              </p>
            ) : (
              <div className="bg-white border border-slate-200 rounded p-3 space-y-2">
                {chartSeries.map((item) => (
                  <div key={item.label} className="space-y-0.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="truncate text-slate-700">{item.label}</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {item.value.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
                      <div
                        style={{ width: `${Math.round((item.value / maxChartVal) * 100)}%` }}
                        className="h-full bg-[#18a303]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Sheet Tabs + Status Bar */}
      <div className="bg-[#f1f4f8] border-t border-slate-300 px-2 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {workbook.sheets.map((sh) => (
            <div
              key={sh.id}
              onClick={() => setWorkbook((p) => ({ ...p, activeSheetId: sh.id }))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border cursor-pointer whitespace-nowrap ${
                sh.id === activeSheet.id
                  ? 'bg-white border-[#18a303] text-[#18a303] font-semibold'
                  : 'bg-slate-200 border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{sh.name}</span>
              {workbook.sheets.length > 1 && sh.id === activeSheet.id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rest = workbook.sheets.filter((s) => s.id !== sh.id);
                    setWorkbook((p) => ({ ...p, sheets: rest, activeSheetId: rest[0].id }));
                  }}
                  title="Remover planilha"
                  className="hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={handleAddSheet}
            title="Nova planilha"
            className="p-1 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="font-mono tabular-nums text-slate-600">
          {selectedKey} · {selectedData.raw ? `Bruto: ${selectedData.raw.slice(0, 32)}` : 'Vazia'}
        </span>
      </div>

      {/* Functions Reference Modal */}
      {showFnModal && (
        <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setShowFnModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white border border-slate-300 rounded-lg shadow-2xl w-full max-w-md overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold">Funções suportadas (EN / PT-BR)</span>
              <button type="button" onClick={() => setShowFnModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto">
              {[
                ['=SUM(B2:D2) / =SOMA()', 'Soma de valores'],
                ['=AVERAGE(B2:D2) / =MEDIA()', 'Média aritmética'],
                ['=MIN() / =MAX()', 'Mínimo / Máximo'],
                ['=MEDIAN() / =MED()', 'Mediana'],
                ['=COUNT() / =CONT.NUM()', 'Contagem de números'],
                ['=COUNTA() / =CONT.VALORES()', 'Contagem de células preenchidas'],
                ['=IF(cond; a; b) / =SE()', 'Lógica condicional'],
                ['=ROUND(x; n) / =ARRED()', 'Arredondamento'],
                ['=SQRT(x) / =RAIZ()', 'Raiz quadrada'],
                ['=POWER(x; y) / =POTENCIA()', 'Potência'],
                ['=PRODUCT() / =MULT()', 'Multiplicação'],
                ['=CONCAT(a; b) / =UPPER() / =LOWER()', 'Funções de texto'],
                ['=TODAY() / =HOJE() / =PI()', 'Data atual e constante Pi'],
              ].map(([fn, desc]) => (
                <button
                  key={fn}
                  type="button"
                  onClick={() => {
                    const tpl = fn.split(' ')[0];
                    setFormulaDraft(tpl);
                    setShowFnModal(false);
                  }}
                  className="w-full text-left p-2 border border-slate-200 rounded hover:bg-emerald-50 flex flex-col gap-0.5 cursor-pointer"
                >
                  <span className="font-mono font-semibold text-[#18a303]">{fn}</span>
                  <span className="text-slate-600 text-[11px]">{desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

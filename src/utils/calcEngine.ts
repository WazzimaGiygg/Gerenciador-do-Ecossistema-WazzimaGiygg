export type CalcNumberFormat = 'general' | 'number' | 'currency' | 'percent';

export interface CalcCellData {
  raw: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  format?: CalcNumberFormat;
}

export interface CalcSheet {
  id: string;
  name: string;
  rows: number;
  cols: number;
  cells: Record<string, CalcCellData>;
}

export interface CalcWorkbookV1 {
  schema: 'wazzima-calc-json/v1';
  title: string;
  updatedAtIso: string;
  sheets: CalcSheet[];
  activeSheetId: string;
}

export function colIndexToLetter(index: number): string {
  let n = index;
  let out = '';
  while (n >= 0) {
    out = String.fromCharCode((n % 26) + 65) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

export function letterToColIndex(col: string): number {
  let acc = 0;
  for (let i = 0; i < col.length; i += 1) {
    acc = acc * 26 + (col.charCodeAt(i) - 64);
  }
  return acc - 1;
}

export function cellKey(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = ref.trim().toUpperCase().match(/^\$?([A-Z]{1,3})\$?(\d{1,4})$/);
  if (!m) return null;
  const col = letterToColIndex(m[1]);
  const row = Number(m[2]) - 1;
  if (col < 0 || row < 0) return null;
  return { row, col };
}

export function expandRangeRefs(startRef: string, endRef: string): string[] {
  const a = parseCellRef(startRef);
  const b = parseCellRef(endRef);
  if (!a || !b) return [];
  const r0 = Math.min(a.row, b.row);
  const r1 = Math.max(a.row, b.row);
  const c0 = Math.min(a.col, b.col);
  const c1 = Math.max(a.col, b.col);
  const keys: string[] = [];
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      keys.push(cellKey(r, c));
      if (keys.length >= 2500) return keys;
    }
  }
  return keys;
}

type CalcVal = number | string | boolean;

function toNum(v: CalcVal): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const cleaned = v.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function isErrorStr(v: CalcVal): boolean {
  return typeof v === 'string' && v.startsWith('#');
}

// Pure recursive-descent formula evaluator (no eval/Function)
export function evaluateSheetCell(
  sheet: CalcSheet,
  key: string,
  visiting: Set<string> = new Set(),
  memo: Map<string, CalcVal> = new Map()
): CalcVal {
  const upperKey = key.toUpperCase();
  if (memo.has(upperKey)) return memo.get(upperKey)!;
  if (visiting.has(upperKey)) return '#CICLO!';

  const raw = (sheet.cells[upperKey]?.raw ?? '').trim();
  if (!raw) {
    memo.set(upperKey, '');
    return '';
  }
  if (!raw.startsWith('=')) {
    const numericCandidate = raw.replace(/\s/g, '');
    if (/^-?\d+([.,]\d+)?$/.test(numericCandidate)) {
      const n = Number(numericCandidate.replace(',', '.'));
      if (Number.isFinite(n)) {
        memo.set(upperKey, n);
        return n;
      }
    }
    memo.set(upperKey, raw);
    return raw;
  }

  visiting.add(upperKey);
  const expr = raw.slice(1);
  let result: CalcVal = '#ERRO!';
  try {
    result = parseFormulaExpression(expr, sheet, visiting, memo);
  } catch {
    result = '#ERRO!';
  }
  visiting.delete(upperKey);
  memo.set(upperKey, result);
  return result;
}

type Token =
  | { kind: 'num'; val: number }
  | { kind: 'str'; val: string }
  | { kind: 'id'; val: string }
  | { kind: 'op'; val: string }
  | { kind: 'punc'; val: string };

function tokenizeFormula(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      let s = '';
      i += 1;
      while (i < input.length && input[i] !== '"') {
        s += input[i];
        i += 1;
      }
      i += 1;
      tokens.push({ kind: 'str', val: s });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      let numStr = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        numStr += input[i];
        i += 1;
      }
      tokens.push({ kind: 'num', val: Number(numStr) });
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let id = '';
      while (i < input.length && /[A-Za-z0-9_.$]/.test(input[i])) {
        id += input[i];
        i += 1;
      }
      tokens.push({ kind: 'id', val: id.toUpperCase() });
      continue;
    }
    const two = input.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>' || two === '!=') {
      tokens.push({ kind: 'op', val: two });
      i += 2;
      continue;
    }
    if ('+-*/^=<>&'.includes(ch)) {
      tokens.push({ kind: 'op', val: ch });
      i += 1;
      continue;
    }
    if ('(),;:'.includes(ch)) {
      tokens.push({ kind: 'punc', val: ch });
      i += 1;
      continue;
    }
    throw new Error('Unexpected character');
  }
  return tokens;
}

function parseFormulaExpression(
  expr: string,
  sheet: CalcSheet,
  visiting: Set<string>,
  memo: Map<string, CalcVal>
): CalcVal {
  const tokens = tokenizeFormula(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const evalRangeOrExpr = (): CalcVal[] => {
    const t0 = peek();
    if (
      t0?.kind === 'id' &&
      tokens[pos + 1]?.kind === 'punc' &&
      tokens[pos + 1].val === ':' &&
      tokens[pos + 2]?.kind === 'id'
    ) {
      const start = next() as { kind: 'id'; val: string };
      next(); // :
      const end = next() as { kind: 'id'; val: string };
      const refs = expandRangeRefs(start.val, end.val);
      return refs.map((ref) => evaluateSheetCell(sheet, ref, visiting, memo));
    }
    return [parseComparison()];
  };

  const callFunction = (name: string, argsRaw: CalcVal[][]): CalcVal => {
    const flat = argsRaw.flat();
    const numericArgs = flat
      .filter((v) => v !== '' && typeof v !== 'boolean')
      .map((v) => toNum(v))
      .filter((n) => Number.isFinite(n));

    switch (name) {
      case 'SUM':
      case 'SOMA':
        return numericArgs.reduce((a, b) => a + b, 0);
      case 'AVERAGE':
      case 'MEDIA':
        return numericArgs.length
          ? numericArgs.reduce((a, b) => a + b, 0) / numericArgs.length
          : 0;
      case 'MIN':
        return numericArgs.length ? Math.min(...numericArgs) : 0;
      case 'MAX':
        return numericArgs.length ? Math.max(...numericArgs) : 0;
      case 'MEDIAN':
      case 'MED': {
        if (!numericArgs.length) return 0;
        const sorted = [...numericArgs].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      }
      case 'PRODUCT':
      case 'MULT':
        return numericArgs.length ? numericArgs.reduce((a, b) => a * b, 1) : 0;
      case 'COUNT':
      case 'CONT.NUM':
        return numericArgs.length;
      case 'COUNTA':
      case 'CONT.VALORES':
        return flat.filter((v) => String(v).trim() !== '').length;
      case 'IF':
      case 'SE': {
        const cond = argsRaw[0]?.[0];
        const truthy = typeof cond === 'boolean' ? cond : Number(cond) !== 0 && cond !== '';
        return truthy ? (argsRaw[1]?.[0] ?? '') : (argsRaw[2]?.[0] ?? '');
      }
      case 'ROUND':
      case 'ARRED': {
        const v = toNum(argsRaw[0]?.[0] ?? 0);
        const d = Math.max(0, Math.min(10, Math.round(toNum(argsRaw[1]?.[0] ?? 0))));
        const f = Math.pow(10, d);
        return Math.round(v * f) / f;
      }
      case 'ABS':
        return Math.abs(toNum(argsRaw[0]?.[0] ?? 0));
      case 'SQRT':
      case 'RAIZ': {
        const v = toNum(argsRaw[0]?.[0] ?? 0);
        return v < 0 ? '#NUM!' : Math.sqrt(v);
      }
      case 'POWER':
      case 'POTENCIA':
        return Math.pow(toNum(argsRaw[0]?.[0] ?? 0), toNum(argsRaw[1]?.[0] ?? 1));
      case 'CONCAT':
      case 'CONCATENAR':
        return flat.map((v) => String(v)).join('');
      case 'UPPER':
      case 'MAIUSCULA':
        return String(argsRaw[0]?.[0] ?? '').toUpperCase();
      case 'LOWER':
      case 'MINUSCULA':
        return String(argsRaw[0]?.[0] ?? '').toLowerCase();
      case 'LEN':
      case 'NUM.CARACT':
        return String(argsRaw[0]?.[0] ?? '').length;
      case 'TODAY':
      case 'HOJE':
        return new Intl.DateTimeFormat('pt-BR').format(new Date());
      case 'PI':
        return Math.PI;
      default:
        return '#NOME?';
    }
  };

  const parsePrimary = (): CalcVal => {
    const t = peek();
    if (!t) return 0;
    if (t.kind === 'num') {
      next();
      return t.val;
    }
    if (t.kind === 'str') {
      next();
      return t.val;
    }
    if (t.kind === 'punc' && t.val === '(') {
      next();
      const val = parseComparison();
      if (peek()?.kind === 'punc' && peek()?.val === ')') next();
      return val;
    }
    if (t.kind === 'id') {
      next();
      if (t.val === 'TRUE' || t.val === 'VERDADEIRO') return true;
      if (t.val === 'FALSE' || t.val === 'FALSO') return false;
      if (peek()?.kind === 'punc' && peek()?.val === '(') {
        next(); // (
        const args: CalcVal[][] = [];
        while (peek() && !(peek()?.kind === 'punc' && peek()?.val === ')')) {
          args.push(evalRangeOrExpr());
          if (peek()?.kind === 'punc' && (peek()?.val === ',' || peek()?.val === ';')) {
            next();
          } else {
            break;
          }
        }
        if (peek()?.kind === 'punc' && peek()?.val === ')') next();
        return callFunction(t.val, args);
      }
      if (parseCellRef(t.val)) {
        return evaluateSheetCell(sheet, t.val, visiting, memo);
      }
      return '#NOME?';
    }
    return '#ERRO!';
  };

  const parseUnary = (): CalcVal => {
    const t = peek();
    if (t?.kind === 'op' && t.val === '-') {
      next();
      const v = toNum(parseUnary());
      return Number.isFinite(v) ? -v : '#VALOR!';
    }
    if (t?.kind === 'op' && t.val === '+') {
      next();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePower = (): CalcVal => {
    let left = parseUnary();
    while (peek()?.kind === 'op' && peek()?.val === '^') {
      next();
      const right = parseUnary();
      if (isErrorStr(left)) return left;
      if (isErrorStr(right)) return right;
      left = Math.pow(toNum(left), toNum(right));
    }
    return left;
  };

  const parseMulDiv = (): CalcVal => {
    let left = parsePower();
    while (peek()?.kind === 'op' && (peek()?.val === '*' || peek()?.val === '/')) {
      const op = next() as { kind: 'op'; val: string };
      const right = parsePower();
      if (isErrorStr(left)) return left;
      if (isErrorStr(right)) return right;
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALOR!';
      if (op.val === '/') {
        if (b === 0) return '#DIV/0!';
        left = a / b;
      } else {
        left = a * b;
      }
    }
    return left;
  };

  const parseAddSub = (): CalcVal => {
    let left = parseMulDiv();
    while (
      peek()?.kind === 'op' &&
      (peek()?.val === '+' || peek()?.val === '-' || peek()?.val === '&')
    ) {
      const op = next() as { kind: 'op'; val: string };
      const right = parseMulDiv();
      if (isErrorStr(left)) return left;
      if (isErrorStr(right)) return right;
      if (op.val === '&') {
        left = `${String(left)}${String(right)}`;
        continue;
      }
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALOR!';
      left = op.val === '+' ? a + b : a - b;
    }
    return left;
  };

  const parseComparison = (): CalcVal => {
    let left = parseAddSub();
    while (true) {
      const tok = peek();
      if (!tok || tok.kind !== 'op' || !['=', '<>', '!=', '<', '>', '<=', '>='].includes(tok.val)) {
        break;
      }
      const op = next() as { kind: 'op'; val: string };
      const right = parseAddSub();
      if (op.val === '=') left = left == right;
      else if (op.val === '<>' || op.val === '!=') left = left != right;
      else if (op.val === '<') left = toNum(left) < toNum(right);
      else if (op.val === '>') left = toNum(left) > toNum(right);
      else if (op.val === '<=') left = toNum(left) <= toNum(right);
      else if (op.val === '>=') left = toNum(left) >= toNum(right);
    }
    return left;
  };

  return parseComparison();
}

export function formatCalcValue(val: CalcVal, format: CalcNumberFormat = 'general'): string {
  if (typeof val === 'boolean') return val ? 'VERDADEIRO' : 'FALSO';
  if (typeof val === 'string') return val;
  if (!Number.isFinite(val)) return '#NUM!';
  if (format === 'currency') {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  }
  if (format === 'percent') {
    return `${(val * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  }
  if (format === 'number') {
    return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
}

export function createDefaultCalcWorkbook(): CalcWorkbookV1 {
  const sheetId = 'sheet_1';
  return {
    schema: 'wazzima-calc-json/v1',
    title: 'Pasta_de_Trabalho_Calc',
    updatedAtIso: new Date().toISOString(),
    activeSheetId: sheetId,
    sheets: [
      {
        id: sheetId,
        name: 'Planilha1',
        rows: 40,
        cols: 14,
        cells: {
          A1: { raw: 'Categoria', bold: true, bg: '#e2e8f0' },
          B1: { raw: 'Jan', bold: true, bg: '#e2e8f0', align: 'right' },
          C1: { raw: 'Fev', bold: true, bg: '#e2e8f0', align: 'right' },
          D1: { raw: 'Mar', bold: true, bg: '#e2e8f0', align: 'right' },
          E1: { raw: 'Total', bold: true, bg: '#dbeafe', align: 'right' },
          A2: { raw: 'Infraestrutura' },
          B2: { raw: '1200', format: 'currency', align: 'right' },
          C2: { raw: '1350', format: 'currency', align: 'right' },
          D2: { raw: '1280', format: 'currency', align: 'right' },
          E2: { raw: '=SUM(B2:D2)', bold: true, format: 'currency', align: 'right' },
          A3: { raw: 'Design & Mídia' },
          B3: { raw: '650', format: 'currency', align: 'right' },
          C3: { raw: '720', format: 'currency', align: 'right' },
          D3: { raw: '840', format: 'currency', align: 'right' },
          E3: { raw: '=SUM(B3:D3)', bold: true, format: 'currency', align: 'right' },
          A4: { raw: 'Documentação' },
          B4: { raw: '410', format: 'currency', align: 'right' },
          C4: { raw: '390', format: 'currency', align: 'right' },
          D4: { raw: '520', format: 'currency', align: 'right' },
          E4: { raw: '=SUM(B4:D4)', bold: true, format: 'currency', align: 'right' },
          A5: { raw: 'Total Mensal', bold: true, bg: '#f1f5f9' },
          B5: { raw: '=SUM(B2:B4)', bold: true, bg: '#f1f5f9', format: 'currency', align: 'right' },
          C5: { raw: '=SUM(C2:C4)', bold: true, bg: '#f1f5f9', format: 'currency', align: 'right' },
          D5: { raw: '=SUM(D2:D4)', bold: true, bg: '#f1f5f9', format: 'currency', align: 'right' },
          E5: { raw: '=SUM(E2:E4)', bold: true, bg: '#dcfce7', format: 'currency', align: 'right' },
          A7: { raw: 'Média trimestral:', bold: true },
          B7: { raw: '=AVERAGE(E2:E4)', format: 'currency', align: 'right' },
        },
      },
    ],
  };
}

export function exportSheetToCsv(sheet: CalcSheet): string {
  const memo = new Map<string, CalcVal>();
  let maxRow = 0;
  let maxCol = 0;
  Object.keys(sheet.cells).forEach((k) => {
    const p = parseCellRef(k);
    if (p && sheet.cells[k]?.raw) {
      if (p.row > maxRow) maxRow = p.row;
      if (p.col > maxCol) maxCol = p.col;
    }
  });
  const lines: string[] = [];
  for (let r = 0; r <= maxRow; r += 1) {
    const rowVals: string[] = [];
    for (let c = 0; c <= maxCol; c += 1) {
      const k = cellKey(r, c);
      const val = evaluateSheetCell(sheet, k, new Set(), memo);
      const str = String(val ?? '');
      if (str.includes(';') || str.includes('"') || str.includes('\n')) {
        rowVals.push(`"${str.replace(/"/g, '""')}"`);
      } else {
        rowVals.push(str);
      }
    }
    lines.push(rowVals.join(';'));
  }
  return '\uFEFF' + lines.join('\n');
}

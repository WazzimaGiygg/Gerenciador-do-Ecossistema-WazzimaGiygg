import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bomb,
  Flag,
  HelpCircle,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';

type DifficultyId = 'beginner' | 'intermediate' | 'expert' | 'custom';
type GameStatus = 'idle' | 'playing' | 'won' | 'lost';
type ToolMode = 'reveal' | 'flag';

interface DifficultyPreset {
  id: Exclude<DifficultyId, 'custom'>;
  label: string;
  rows: number;
  cols: number;
  mines: number;
}

const DIFFICULTY_PRESETS: DifficultyPreset[] = [
  { id: 'beginner', label: 'Iniciante (9×9)', rows: 9, cols: 9, mines: 10 },
  { id: 'intermediate', label: 'Intermediário (16×16)', rows: 16, cols: 16, mines: 40 },
  { id: 'expert', label: 'Avançado (30×16)', rows: 16, cols: 30, mines: 99 },
];

const BEST_TIMES_STORAGE_KEY = 'wzm_os_minesweeper_records_v1';

interface BestTimesRecord {
  beginner: number | null;
  intermediate: number | null;
  expert: number | null;
}

interface CellState {
  row: number;
  col: number;
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  isQuestion: boolean;
  adjacentMines: number;
  isExploded?: boolean;
  isWrongFlag?: boolean;
}

function loadBestTimes(): BestTimesRecord {
  if (typeof window === 'undefined') {
    return { beginner: null, intermediate: null, expert: null };
  }
  try {
    const raw = window.localStorage.getItem(BEST_TIMES_STORAGE_KEY);
    if (!raw) return { beginner: null, intermediate: null, expert: null };
    const parsed = JSON.parse(raw) as Partial<BestTimesRecord>;
    return {
      beginner: typeof parsed.beginner === 'number' ? parsed.beginner : null,
      intermediate: typeof parsed.intermediate === 'number' ? parsed.intermediate : null,
      expert: typeof parsed.expert === 'number' ? parsed.expert : null,
    };
  } catch {
    return { beginner: null, intermediate: null, expert: null };
  }
}

function saveBestTimes(next: BestTimesRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BEST_TIMES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore localStorage quota errors
  }
}

function createEmptyBoard(rows: number, cols: number): CellState[][] {
  const board: CellState[][] = [];
  for (let r = 0; r < rows; r += 1) {
    const rowArr: CellState[] = [];
    for (let c = 0; c < cols; c += 1) {
      rowArr.push({
        row: r,
        col: c,
        isMine: false,
        isRevealed: false,
        isFlagged: false,
        isQuestion: false,
        adjacentMines: 0,
      });
    }
    board.push(rowArr);
  }
  return board;
}

function getNeighbors(rows: number, cols: number, r: number, c: number): Array<[number, number]> {
  const list: Array<[number, number]> = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        list.push([nr, nc]);
      }
    }
  }
  return list;
}

function populateMines(
  board: CellState[][],
  rows: number,
  cols: number,
  mineCount: number,
  safeRow: number,
  safeCol: number
): CellState[][] {
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  const safeZone = new Set<string>();
  safeZone.add(`${safeRow},${safeCol}`);
  if (rows * cols - mineCount >= 9) {
    for (const [nr, nc] of getNeighbors(rows, cols, safeRow, safeCol)) {
      safeZone.add(`${nr},${nc}`);
    }
  }

  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (!safeZone.has(`${r},${c}`)) {
        candidates.push([r, c]);
      }
    }
  }

  // Fisher-Yates shuffle
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const placed = Math.min(mineCount, candidates.length);
  for (let i = 0; i < placed; i += 1) {
    const [mr, mc] = candidates[i];
    next[mr][mc].isMine = true;
  }

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (next[r][c].isMine) continue;
      let count = 0;
      for (const [nr, nc] of getNeighbors(rows, cols, r, c)) {
        if (next[nr][nc].isMine) count += 1;
      }
      next[r][c].adjacentMines = count;
    }
  }

  return next;
}

function floodReveal(
  board: CellState[][],
  rows: number,
  cols: number,
  startRow: number,
  startCol: number
): CellState[][] {
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  const queue: Array<[number, number]> = [[startRow, startCol]];
  const visited = new Set<string>([`${startRow},${startCol}`]);

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const cell = next[r][c];
    if (cell.isFlagged || cell.isMine) continue;

    cell.isRevealed = true;
    cell.isQuestion = false;

    if (cell.adjacentMines === 0) {
      for (const [nr, nc] of getNeighbors(rows, cols, r, c)) {
        const key = `${nr},${nc}`;
        if (!visited.has(key) && !next[nr][nc].isRevealed && !next[nr][nc].isFlagged) {
          visited.add(key);
          queue.push([nr, nc]);
        }
      }
    }
  }

  return next;
}

function checkWin(board: CellState[][]): boolean {
  for (const row of board) {
    for (const cell of row) {
      if (!cell.isMine && !cell.isRevealed) {
        return false;
      }
    }
  }
  return true;
}

function formatLedNumber(val: number): string {
  const clamped = Math.max(-99, Math.min(999, Math.trunc(val)));
  if (clamped < 0) {
    return `-${String(Math.abs(clamped)).padStart(2, '0')}`;
  }
  return String(clamped).padStart(3, '0');
}

const NUMBER_COLOR_MAP: Record<number, string> = {
  1: 'text-blue-700',
  2: 'text-emerald-700',
  3: 'text-red-600',
  4: 'text-indigo-900',
  5: 'text-rose-900',
  6: 'text-teal-700',
  7: 'text-zinc-900',
  8: 'text-slate-600',
};

function renderSmileyFace(status: GameStatus, isPressing: boolean): React.ReactNode {
  if (status === 'lost') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#fde047" stroke="#854d0e" strokeWidth="1.5" />
        <path d="M7.5 8.5 L10 11 M10 8.5 L7.5 11" stroke="#18181b" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M14 8.5 L16.5 11 M16.5 8.5 L14 11" stroke="#18181b" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M8.5 16.5 Q12 13.5 15.5 16.5" fill="none" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === 'won') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#fde047" stroke="#854d0e" strokeWidth="1.5" />
        <rect x="6.5" y="8" width="4.5" height="3" rx="0.8" fill="#18181b" />
        <rect x="13" y="8" width="4.5" height="3" rx="0.8" fill="#18181b" />
        <line x1="11" y1="9" x2="13" y2="9" stroke="#18181b" strokeWidth="1.3" />
        <path d="M8.5 14.5 Q12 17.5 15.5 14.5" fill="none" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (isPressing) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#fde047" stroke="#854d0e" strokeWidth="1.5" />
        <circle cx="9" cy="9.5" r="1.2" fill="#18181b" />
        <circle cx="15" cy="9.5" r="1.2" fill="#18181b" />
        <circle cx="12" cy="15" r="2" fill="none" stroke="#18181b" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#fde047" stroke="#854d0e" strokeWidth="1.5" />
      <circle cx="9" cy="9.5" r="1.2" fill="#18181b" />
      <circle cx="15" cy="9.5" r="1.2" fill="#18181b" />
      <path d="M8.5 14.2 Q12 17.2 15.5 14.2" fill="none" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export const MinesweeperWindowContent: React.FC = () => {
  const [difficulty, setDifficulty] = useState<DifficultyId>('beginner');
  const [rows, setRows] = useState<number>(9);
  const [cols, setCols] = useState<number>(9);
  const [mineCount, setMineCount] = useState<number>(10);

  const [customOpen, setCustomOpen] = useState<boolean>(false);
  const [customRowsInput, setCustomRowsInput] = useState<number>(12);
  const [customColsInput, setCustomColsInput] = useState<number>(16);
  const [customMinesInput, setCustomMinesInput] = useState<number>(28);

  const [board, setBoard] = useState<CellState[][]>(() => createEmptyBoard(9, 9));
  const [status, setStatus] = useState<GameStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [toolMode, setToolMode] = useState<ToolMode>('reveal');
  const [allowQuestionMarks, setAllowQuestionMarks] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isPressingBoard, setIsPressingBoard] = useState<boolean>(false);
  const [bestTimes, setBestTimes] = useState<BestTimesRecord>(() => loadBestTimes());
  const [newRecordAchieved, setNewRecordAchieved] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);

  const playTone = useCallback(
    (type: 'reveal' | 'flag' | 'boom' | 'win') => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const now = ctx.currentTime;

        if (type === 'reveal') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(660, now + 0.045);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.055);
        } else if (type === 'flag') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(410, now);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.065);
        } else if (type === 'boom') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.32);
        } else if (type === 'win') {
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            const t = now + idx * 0.08;
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.07, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.17);
          });
        }
      } catch {
        // Ignore browser audio restriction errors
      }
    },
    [soundEnabled]
  );

  // Game timer
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => Math.min(999, prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Clean up audio context on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  const resetGame = useCallback(
    (nextRows = rows, nextCols = cols, nextMines = mineCount, nextDiff = difficulty) => {
      setDifficulty(nextDiff);
      setRows(nextRows);
      setCols(nextCols);
      setMineCount(nextMines);
      setBoard(createEmptyBoard(nextRows, nextCols));
      setStatus('idle');
      setElapsedSeconds(0);
      setIsPressingBoard(false);
      setNewRecordAchieved(false);
    },
    [rows, cols, mineCount, difficulty]
  );

  const handleSelectDifficulty = (preset: DifficultyPreset) => {
    setCustomOpen(false);
    resetGame(preset.rows, preset.cols, preset.mines, preset.id);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clampedR = Math.max(5, Math.min(24, Math.floor(customRowsInput) || 9));
    const clampedC = Math.max(5, Math.min(30, Math.floor(customColsInput) || 9));
    const maxAllowedMines = Math.max(1, clampedR * clampedC - 9);
    const clampedM = Math.max(1, Math.min(maxAllowedMines, Math.floor(customMinesInput) || 10));
    setCustomRowsInput(clampedR);
    setCustomColsInput(clampedC);
    setCustomMinesInput(clampedM);
    setCustomOpen(false);
    resetGame(clampedR, clampedC, clampedM, 'custom');
  };

  const finalizeLoss = useCallback((workingBoard: CellState[][], hitRow: number, hitCol: number) => {
    const revealed = workingBoard.map((row) =>
      row.map((cell) => {
        if (cell.row === hitRow && cell.col === hitCol) {
          return { ...cell, isRevealed: true, isExploded: true };
        }
        if (cell.isMine && !cell.isFlagged) {
          return { ...cell, isRevealed: true };
        }
        if (!cell.isMine && cell.isFlagged) {
          return { ...cell, isWrongFlag: true };
        }
        return cell;
      })
    );
    setBoard(revealed);
    setStatus('lost');
    playTone('boom');
  }, [playTone]);

  const finalizeWin = useCallback(
    (workingBoard: CellState[][]) => {
      const wonBoard = workingBoard.map((row) =>
        row.map((cell) =>
          cell.isMine && !cell.isFlagged
            ? { ...cell, isFlagged: true, isQuestion: false }
            : cell
        )
      );
      setBoard(wonBoard);
      setStatus('won');
      playTone('win');

      if (difficulty !== 'custom') {
        const finalTime = Math.max(1, elapsedSeconds);
        const currentBest = bestTimes[difficulty];
        if (currentBest === null || finalTime < currentBest) {
          const updated: BestTimesRecord = { ...bestTimes, [difficulty]: finalTime };
          setBestTimes(updated);
          saveBestTimes(updated);
          setNewRecordAchieved(true);
        }
      }
    },
    [bestTimes, difficulty, elapsedSeconds, playTone]
  );

  const handleToggleFlag = useCallback(
    (r: number, c: number) => {
      if (status === 'won' || status === 'lost') return;
      const target = board[r]?.[c];
      if (!target || target.isRevealed) return;

      const next = board.map((row) => row.map((cell) => ({ ...cell })));
      const cell = next[r][c];
      if (!cell.isFlagged && !cell.isQuestion) {
        cell.isFlagged = true;
      } else if (cell.isFlagged) {
        cell.isFlagged = false;
        cell.isQuestion = allowQuestionMarks;
      } else {
        cell.isQuestion = false;
      }
      setBoard(next);
      playTone('flag');
    },
    [allowQuestionMarks, board, playTone, status]
  );

  const handleRevealCell = useCallback(
    (r: number, c: number) => {
      if (status === 'won' || status === 'lost') return;

      let workingBoard = board;
      if (status === 'idle') {
        workingBoard = populateMines(board, rows, cols, mineCount, r, c);
        setStatus('playing');
      }

      const target = workingBoard[r]?.[c];
      if (!target || target.isFlagged) return;

      // Chording on an already revealed numbered cell
      if (target.isRevealed) {
        if (target.adjacentMines === 0) return;
        const neighbors = getNeighbors(rows, cols, r, c);
        const flaggedNeighbors = neighbors.filter(([nr, nc]) => workingBoard[nr][nc].isFlagged).length;
        if (flaggedNeighbors !== target.adjacentMines) return;

        let next = workingBoard;
        let hitMineCoord: [number, number] | null = null;
        let revealedAnything = false;

        for (const [nr, nc] of neighbors) {
          const nCell = next[nr][nc];
          if (nCell.isRevealed || nCell.isFlagged) continue;
          revealedAnything = true;
          if (nCell.isMine) {
            hitMineCoord = [nr, nc];
            break;
          }
          next = floodReveal(next, rows, cols, nr, nc);
        }

        if (hitMineCoord) {
          finalizeLoss(next, hitMineCoord[0], hitMineCoord[1]);
          return;
        }
        if (revealedAnything) {
          if (checkWin(next)) {
            finalizeWin(next);
          } else {
            setBoard(next);
            playTone('reveal');
          }
        }
        return;
      }

      if (target.isMine) {
        finalizeLoss(workingBoard, r, c);
        return;
      }

      const revealedBoard = floodReveal(workingBoard, rows, cols, r, c);
      if (checkWin(revealedBoard)) {
        finalizeWin(revealedBoard);
      } else {
        setBoard(revealedBoard);
        playTone('reveal');
      }
    },
    [board, cols, finalizeLoss, finalizeWin, mineCount, playTone, rows, status]
  );

  const handleCellPrimaryAction = (r: number, c: number) => {
    const target = board[r]?.[c];
    if (!target) return;
    if (toolMode === 'flag' && !target.isRevealed) {
      handleToggleFlag(r, c);
    } else {
      handleRevealCell(r, c);
    }
  };

  const flaggedCount = useMemo(() => {
    let count = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell.isFlagged) count += 1;
      }
    }
    return count;
  }, [board]);

  const revealedSafeCount = useMemo(() => {
    let count = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell.isRevealed && !cell.isMine) count += 1;
      }
    }
    return count;
  }, [board]);

  const totalSafeCells = Math.max(0, rows * cols - mineCount);
  const remainingMines = mineCount - flaggedCount;
  const cellSizeClass = cols >= 24 ? 'w-7 h-7 text-xs' : cols >= 16 ? 'w-8 h-8 text-sm' : 'w-9 h-9 text-sm';

  return (
    <div className="space-y-4 select-none">
      {/* Top Difficulty & Utility Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {DIFFICULTY_PRESETS.map((preset) => {
              const active = difficulty === preset.id && !customOpen;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectDifficulty(preset)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCustomOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                customOpen || difficulty === 'custom'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Personalizado</span>
            </button>
          </div>
        </div>

        {/* Controls: Reveal/Flag Mode, Question Marks, Sound, Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Modo de clique principal"
          >
            <button
              type="button"
              onClick={() => setToolMode('reveal')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode === 'reveal'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Bomb className="w-3.5 h-3.5 text-slate-700" />
              <span>Abrir</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode('flag')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                toolMode === 'flag'
                  ? 'bg-white text-rose-800 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Flag className="w-3.5 h-3.5 text-rose-600" />
              <span>Bandeira</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAllowQuestionMarks((v) => !v)}
            title="Alternar marcação de interrogação (?) com botão direito"
            className={`inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              allowQuestionMarks
                ? 'bg-sky-50 border-sky-200 text-sky-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>?</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Silenciar efeitos sonoros' : 'Ativar efeitos sonoros'}
            aria-label={soundEnabled ? 'Silenciar som' : 'Ativar som'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={() => resetGame()}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Novo Jogo</span>
          </button>
        </div>
      </div>

      {/* Custom Board Configurator */}
      {customOpen && (
        <form
          onSubmit={handleApplyCustom}
          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs"
        >
          <div className="space-y-1">
            <label className="block font-medium text-slate-700">Linhas (5–24)</label>
            <input
              type="number"
              min={5}
              max={24}
              value={customRowsInput}
              onChange={(e) => setCustomRowsInput(Number(e.target.value))}
              className="w-24 h-8 px-2.5 font-mono border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-medium text-slate-700">Colunas (5–30)</label>
            <input
              type="number"
              min={5}
              max={30}
              value={customColsInput}
              onChange={(e) => setCustomColsInput(Number(e.target.value))}
              className="w-24 h-8 px-2.5 font-mono border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-medium text-slate-700">Minas</label>
            <input
              type="number"
              min={1}
              max={Math.max(1, customRowsInput * customColsInput - 9)}
              value={customMinesInput}
              onChange={(e) => setCustomMinesInput(Number(e.target.value))}
              className="w-24 h-8 px-2.5 font-mono border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="submit"
            className="h-8 px-4 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
          >
            Aplicar Tabuleiro
          </button>
        </form>
      )}

      {/* Main Classic OS Minesweeper Chassis */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col items-center gap-4">
        <div
          className="bg-[#c0c0c0] p-3 border-2 border-t-white border-l-white border-r-[#808080] border-b-[#808080] shadow-inner max-w-full overflow-x-auto"
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Classic Sunken LCD Header (Mines Left · Smiley Reset · Timer) */}
          <div className="bg-[#c0c0c0] border-2 border-t-[#808080] border-l-[#808080] border-r-white border-b-white px-2.5 py-2 mb-3 flex items-center justify-between gap-4 min-w-[240px]">
            <div
              aria-label={`Minas restantes: ${remainingMines}`}
              className="bg-slate-950 text-rose-500 font-mono text-xl font-bold tracking-wider px-2 py-0.5 border border-[#808080] tabular-nums min-w-[64px] text-center"
            >
              {formatLedNumber(remainingMines)}
            </div>

            <button
              type="button"
              onClick={() => resetGame()}
              title="Reiniciar partida"
              aria-label="Reiniciar Campo Minado"
              className="w-10 h-10 bg-[#c0c0c0] border-2 border-t-white border-l-white border-r-[#808080] border-b-[#808080] active:border-t-[#808080] active:border-l-[#808080] active:border-r-white active:border-b-white flex items-center justify-center cursor-pointer shrink-0"
            >
              {renderSmileyFace(status, isPressingBoard)}
            </button>

            <div
              aria-label={`Tempo decorrido: ${elapsedSeconds} segundos`}
              className="bg-slate-950 text-rose-500 font-mono text-xl font-bold tracking-wider px-2 py-0.5 border border-[#808080] tabular-nums min-w-[64px] text-center"
            >
              {formatLedNumber(elapsedSeconds)}
            </div>
          </div>

          {/* Sunken Grid Matrix */}
          <div
            className="inline-grid border-2 border-t-[#808080] border-l-[#808080] border-r-white border-b-white bg-[#bdbdbd]"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            }}
            onMouseLeave={() => setIsPressingBoard(false)}
          >
            {board.map((row) =>
              row.map((cell) => {
                const key = `${cell.row}-${cell.col}`;
                if (cell.isRevealed) {
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleRevealCell(cell.row, cell.col)}
                      onContextMenu={(e) => e.preventDefault()}
                      aria-label={
                        cell.isMine
                          ? 'Mina detonada'
                          : cell.adjacentMines > 0
                          ? `Casa revelada com ${cell.adjacentMines} mina(s) ao redor`
                          : 'Casa vazia revelada'
                      }
                      className={`${cellSizeClass} border border-[#9e9e9e] flex items-center justify-center font-mono font-extrabold leading-none transition-colors ${
                        cell.isExploded
                          ? 'bg-red-600 text-white'
                          : 'bg-[#dcdcdc]'
                      }`}
                    >
                      {cell.isMine ? (
                        <Bomb
                          className={`w-4 h-4 ${
                            cell.isExploded ? 'text-white' : 'text-slate-900'
                          }`}
                        />
                      ) : cell.adjacentMines > 0 ? (
                        <span className={NUMBER_COLOR_MAP[cell.adjacentMines] || 'text-slate-800'}>
                          {cell.adjacentMines}
                        </span>
                      ) : null}
                    </button>
                  );
                }

                return (
                  <button
                    key={key}
                    type="button"
                    onMouseDown={(e) => {
                      if (e.button === 0 && (status === 'idle' || status === 'playing')) {
                        setIsPressingBoard(true);
                      }
                    }}
                    onMouseUp={() => setIsPressingBoard(false)}
                    onClick={() => handleCellPrimaryAction(cell.row, cell.col)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleToggleFlag(cell.row, cell.col);
                    }}
                    aria-label={
                      cell.isFlagged
                        ? 'Casa marcada com bandeira'
                        : cell.isQuestion
                        ? 'Casa marcada com dúvida'
                        : 'Casa fechada'
                    }
                    className={`${cellSizeClass} bg-[#c6c6c6] border-2 border-t-white border-l-white border-r-[#7b7b7b] border-b-[#7b7b7b] hover:bg-[#d2d2d2] active:border-[#808080] flex items-center justify-center leading-none cursor-pointer transition-colors`}
                  >
                    {cell.isWrongFlag ? (
                      <span className="text-red-700 font-bold text-sm" title="Bandeira incorreta">
                        ×
                      </span>
                    ) : cell.isFlagged ? (
                      <Flag className="w-4 h-4 text-red-600 fill-red-600" />
                    ) : cell.isQuestion ? (
                      <span className="font-mono font-bold text-slate-900">?</span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Game Result Banner */}
        {(status === 'won' || status === 'lost') && (
          <div
            role="status"
            className={`w-full max-w-xl rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              status === 'won'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div className="space-y-0.5">
              <p className="font-bold text-sm">
                {status === 'won'
                  ? newRecordAchieved
                    ? 'Vitória! Novo recorde pessoal registrado!'
                    : 'Vitória! Você desarmou todo o campo.'
                  : 'Fim de jogo! Uma mina foi detonada.'}
              </p>
              <p className="font-mono text-[11px] opacity-80 tabular-nums">
                Tempo final: {elapsedSeconds}s · Casas seguras abertas: {revealedSafeCount}/{totalSafeCells}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetGame()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Jogar Novamente
            </button>
          </div>
        )}

        {/* Quiet Metadata & Local Best Times */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-medium text-slate-800">
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
              Melhores tempos:
            </span>
            <span className="font-mono tabular-nums">
              Iniciante: {bestTimes.beginner !== null ? `${bestTimes.beginner}s` : '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Intermediário: {bestTimes.intermediate !== null ? `${bestTimes.intermediate}s` : '—'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Avançado: {bestTimes.expert !== null ? `${bestTimes.expert}s` : '—'}
            </span>
            {(bestTimes.beginner !== null ||
              bestTimes.intermediate !== null ||
              bestTimes.expert !== null) && (
              <button
                type="button"
                onClick={() => {
                  const cleared = { beginner: null, intermediate: null, expert: null };
                  setBestTimes(cleared);
                  saveBestTimes(cleared);
                }}
                className="text-[11px] text-slate-500 hover:text-slate-900 underline ml-1 cursor-pointer"
              >
                Zerar recordes
              </button>
            )}
          </div>

          <div className="text-[11px] text-slate-500">
            Clique esquerdo: abrir · Botão direito: bandeira · Clique em número satisfeito: abrir vizinhos
          </div>
        </div>
      </div>
    </div>
  );
};

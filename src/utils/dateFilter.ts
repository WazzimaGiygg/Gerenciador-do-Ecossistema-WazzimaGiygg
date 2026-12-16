export type DateFilterMode = 'all' | 'yesterday' | 'exact' | 'day' | 'month' | 'year' | 'custom';

export interface DateFilterValue {
  mode: DateFilterMode;
  exactDate: string; // YYYY-MM-DD
  day: number | 'all'; // 1..31 or 'all'
  month: number | 'all'; // 1..12 or 'all'
  year: number | 'all'; // YYYY or 'all'
}

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDate(referenceDate: Date = new Date()): Date {
  const d = new Date(referenceDate);
  d.setDate(d.getDate() - 1);
  return d;
}

export function getYesterdayIsoDate(referenceDate: Date = new Date()): string {
  return toLocalIsoDate(getYesterdayDate(referenceDate));
}

export function createDefaultDateFilter(referenceDate: Date = new Date()): DateFilterValue {
  return {
    mode: 'all',
    exactDate: toLocalIsoDate(referenceDate),
    day: referenceDate.getDate(),
    month: referenceDate.getMonth() + 1,
    year: referenceDate.getFullYear(),
  };
}

export function createYesterdayDateFilter(referenceDate: Date = new Date()): DateFilterValue {
  const yesterday = getYesterdayDate(referenceDate);
  return {
    mode: 'yesterday',
    exactDate: toLocalIsoDate(yesterday),
    day: yesterday.getDate(),
    month: yesterday.getMonth() + 1,
    year: yesterday.getFullYear(),
  };
}

export function isDateFilterActive(filter: DateFilterValue): boolean {
  if (filter.mode === 'all') return false;
  if (filter.mode === 'yesterday') return true;
  if (filter.mode === 'exact') return Boolean(filter.exactDate);
  if (filter.mode === 'day') return filter.day !== 'all';
  if (filter.mode === 'month') return filter.month !== 'all' || filter.year !== 'all';
  if (filter.mode === 'year') return filter.year !== 'all';
  return filter.day !== 'all' || filter.month !== 'all' || filter.year !== 'all';
}

export function matchesDateFilter(date: Date | null, filter: DateFilterValue): boolean {
  if (!isDateFilterActive(filter)) return true;
  if (!date || Number.isNaN(date.getTime())) return false;

  if (filter.mode === 'yesterday') {
    return toLocalIsoDate(date) === getYesterdayIsoDate();
  }

  if (filter.mode === 'exact') {
    return toLocalIsoDate(date) === filter.exactDate;
  }

  if (filter.mode === 'day') {
    return filter.day === 'all' || date.getDate() === filter.day;
  }

  if (filter.mode === 'month') {
    const monthMatches = filter.month === 'all' || date.getMonth() + 1 === filter.month;
    const yearMatches = filter.year === 'all' || date.getFullYear() === filter.year;
    return monthMatches && yearMatches;
  }

  if (filter.mode === 'year') {
    return filter.year === 'all' || date.getFullYear() === filter.year;
  }

  // 'custom' (combinable day + month + year)
  const dayMatches = filter.day === 'all' || date.getDate() === filter.day;
  const monthMatches = filter.month === 'all' || date.getMonth() + 1 === filter.month;
  const yearMatches = filter.year === 'all' || date.getFullYear() === filter.year;
  return dayMatches && monthMatches && yearMatches;
}

export function parseUnknownDateValue(val: unknown): Date | null {
  if (val === null || val === undefined) return null;

  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }

  if (typeof val === 'object') {
    if ('toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      const d = (val as { toDate: () => Date }).toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const obj = val as Record<string, unknown>;
    const sec =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
        ? obj._seconds
        : null;
    if (sec !== null && Number.isFinite(sec)) {
      const d = new Date(sec * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  if (typeof val === 'number' && Number.isFinite(val)) {
    const ms = val > 1e12 ? val : val > 1e9 ? val * 1000 : null;
    if (ms === null) return null;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;

    // Date-only YYYY-MM-DD (avoid UTC midnight shifting back a day in negative timezones)
    const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (isoDateOnly) {
      const [, y, m, d] = isoDateOnly;
      const parsed = new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    // Brazilian DD/MM/YYYY or DD/MM/YYYY HH:mm(:ss)
    const brDate = /^(\d{2})\/(\d{2})\/(\d{4})(?:[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (brDate) {
      const [, dd, mm, yyyy, hh, min, sec] = brDate;
      const parsed = new Date(
        Number(yyyy),
        Number(mm) - 1,
        Number(dd),
        hh ? Number(hh) : 12,
        min ? Number(min) : 0,
        sec ? Number(sec) : 0
      );
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    // Full ISO / RFC timestamp
    const ts = Date.parse(s);
    if (!Number.isNaN(ts)) {
      const parsed = new Date(ts);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }

  return null;
}

const CANDIDATE_DATE_KEYS = [
  'createdAt',
  'created_at',
  'publishedAt',
  'published_at',
  'date',
  'data',
  'dateKey',
  'timestamp',
  'updatedAt',
  'updated_at',
  'lastModified',
  'modifiedAt',
  'revisionDate',
  'created',
  'modified',
  'enrolledAt',
  'lastVerifiedAt',
] as const;

export function extractDocumentDate(rawObject: Record<string, unknown>): Date | null {
  for (const key of CANDIDATE_DATE_KEYS) {
    if (key in rawObject) {
      const parsed = parseUnknownDateValue(rawObject[key]);
      if (parsed) return parsed;
    }
  }

  // Fallback: check nested metadata or data objects if present
  for (const nestedKey of ['meta', 'metadata', 'info']) {
    const nested = rawObject[nestedKey];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      const nestedRecord = nested as Record<string, unknown>;
      for (const key of CANDIDATE_DATE_KEYS) {
        if (key in nestedRecord) {
          const parsed = parseUnknownDateValue(nestedRecord[key]);
          if (parsed) return parsed;
        }
      }
    }
  }

  return null;
}

export function collectAvailableYears(dates: (Date | null)[]): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  for (const d of dates) {
    if (d && !Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      if (y >= 1990 && y <= 2100) {
        years.add(y);
      }
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function formatDateShortPt(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return 'Sem data';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export type ProjectDateScope = 'today' | 'month' | 'year' | 'all';

export function formatIsoDatePt(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function matchesCurrentDateScope(
  dates: (Date | null | undefined)[],
  scope: ProjectDateScope,
  referenceIsoDate: string
): boolean {
  if (scope === 'all') return true;
  const refPrefix =
    scope === 'today'
      ? referenceIsoDate
      : scope === 'month'
      ? referenceIsoDate.slice(0, 7)
      : referenceIsoDate.slice(0, 4);

  for (const d of dates) {
    if (!d || Number.isNaN(d.getTime())) continue;
    const iso = toLocalIsoDate(d);
    if (scope === 'today' && iso === refPrefix) return true;
    if (scope === 'month' && iso.startsWith(refPrefix)) return true;
    if (scope === 'year' && iso.startsWith(refPrefix)) return true;
  }
  return false;
}


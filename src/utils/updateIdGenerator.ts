import { BLUEPRINT_LIMITS } from '../types';

export interface AutoUpdateIdParts {
  prefix: string;
  dayHex: string;
  monthHex: string;
  timeStr: string;
  yearHex: string;
  fullId: string;
}

/**
 * Generates an automatic update ID following:
 * <PROJECT_PREFIX>.<DAY_HEX>.<MONTH_HEX>.<HHMM>.<YEAR_HEX>
 * Example for Dec 11, 2026 08:46 on prefix SMT: SMT.B.C.0846.7EA
 */
export function buildAutoUpdateIdParts(
  projectPrefix: string,
  date: Date = new Date(),
  includeSeconds = false
): AutoUpdateIdParts {
  const cleanPrefix =
    projectPrefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9._-]/g, '')
      .slice(0, BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX) || 'UPD';

  const dayHex = date.getDate().toString(16).toUpperCase();
  const monthHex = (date.getMonth() + 1).toString(16).toUpperCase();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const timeStr = includeSeconds ? `${hh}${mm}${ss}` : `${hh}${mm}`;
  const yearHex = date.getFullYear().toString(16).toUpperCase();

  const fullId = `${cleanPrefix}.${dayHex}.${monthHex}.${timeStr}.${yearHex}`.slice(
    0,
    BLUEPRINT_LIMITS.UPDATE_CODE_MAX
  );

  return {
    prefix: cleanPrefix,
    dayHex,
    monthHex,
    timeStr,
    yearHex,
    fullId,
  };
}

export function generateAutoUpdateId(
  projectPrefix: string,
  date: Date = new Date(),
  existingCodes?: Set<string>
): string {
  const primary = buildAutoUpdateIdParts(projectPrefix, date, false).fullId;
  if (!existingCodes || !existingCodes.has(primary)) {
    return primary;
  }

  const withSeconds = buildAutoUpdateIdParts(projectPrefix, date, true).fullId;
  if (!existingCodes.has(withSeconds)) {
    return withSeconds;
  }

  let seq = 2;
  while (existingCodes.has(`${withSeconds}.${seq}`)) {
    seq += 1;
  }
  return `${withSeconds}.${seq}`.slice(0, BLUEPRINT_LIMITS.UPDATE_CODE_MAX);
}

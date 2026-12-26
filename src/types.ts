import { Timestamp } from 'firebase/firestore';

export type UpdateCategory = string;

export const DEFAULT_UPDATE_CATEGORIES = [
  'Sistema',
  'Conteúdo',
  'Correção',
  'Estrutura',
  'Outro',
] as const;

export const UPDATE_CATEGORIES: string[] = [...DEFAULT_UPDATE_CATEGORIES];

// Synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  PROJECT_NAME_MIN: 1,
  PROJECT_NAME_MAX: 100,
  PROJECT_PREFIX_MIN: 1,
  PROJECT_PREFIX_MAX: 16,
  PROJECT_PREFIX_PATTERN: /^[A-Z0-9._-]+$/,
  PROJECT_DESC_MAX: 300,
  UPDATE_CODE_MIN: 2,
  UPDATE_CODE_MAX: 64,
  UPDATE_CODE_PATTERN: /^[A-Za-z0-9._-]+$/,
  UPDATE_DESC_MIN: 1,
  UPDATE_DESC_MAX: 1000,
  UPDATE_FORMATTED_DESC_MAX: 4000,
  AUTHOR_NAME_MIN: 1,
  AUTHOR_NAME_MAX: 80,
  EMAIL_MIN: 5,
  EMAIL_MAX: 128,
  EMAIL_PATTERN: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  DOC_ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  JSON_FILE_NAME_MIN: 1,
  JSON_FILE_NAME_MAX: 120,
  JSON_FILE_NAME_PATTERN: /^[a-zA-Z0-9._-]+$/,
  JSON_FOLDER_MIN: 1,
  JSON_FOLDER_MAX: 64,
  JSON_DESC_MAX: 300,
  JSON_MAX_BYTES: 900000,
  EXTENSION_ID_MAX: 64,
  EXTENSION_NAME_MAX: 100,
  EXTENSION_DESC_MAX: 300,
  ANNOUNCEMENT_MAX: 300,
  PRESET_NAME_MAX: 80,
  PRESET_DESC_MAX: 240,
  PRESET_TITLE_MAX: 120,
  CATEGORY_NAME_MIN: 1,
  CATEGORY_NAME_MAX: 40,
  CATEGORY_SLUG_PATTERN: /^[a-z0-9_-]+$/,
  CATEGORY_DESC_MAX: 200,
  UPDATE_PRESET_NAME_MAX: 80,
  INFOBOX_TITLE_MAX: 120,
  INFOBOX_BODY_MAX: 600,
  INFOBOX_META_MAX: 160,
  INFOBOX_MAX_COUNT: 8,
  ECOSYSTEM_TITLE_MAX: 120,
  ECOSYSTEM_SUBTITLE_MAX: 240,
  ECOSYSTEM_MOTTO_MAX: 160,
  ECOSYSTEM_BODY_MAX: 6000,
  ECOSYSTEM_FEATURED_MAX: 8,
  DESKTOP_GRID_SIZE: 16,
  DESKTOP_SHORTCUT_TITLE_MAX: 80,
  DESKTOP_SHORTCUT_URL_MAX: 500,
  DESKTOP_SHORTCUTS_MAX: 64,
} as const;

export const FIRESTORE_SPARK_QUOTAS = {
  DAILY_READS: 50_000,
  DAILY_WRITES: 40_000,
  DAILY_REALTIME_UPDATES: 50_000,
  DOC_MAX_BYTES: 1_048_576, // 1 MiB hard Firestore document cap
  STORAGE_FREE_BYTES: 1_073_741_824, // 1 GiB Spark free tier storage
} as const;

export interface ProjectRecord {
  id: string;
  name: string;
  prefix: string;
  description: string;
  published: boolean;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UpdateRecord {
  id: string;
  updateCode: string;
  projectId: string;
  projectName: string;
  description: string;
  formattedDescription?: string;
  category: UpdateCategory;
  preset?: string;
  published: boolean;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type WikiInfoBoxTone = 'info' | 'warning' | 'alert' | 'success' | 'note';

export interface ReportInfoBox {
  id: string;
  name: string;
  tone: WikiInfoBoxTone;
  title: string;
  body: string;
  metaLabel?: string;
  placement?: 'top' | 'bottom';
}

export interface UpdatePresetRecord {
  id: string;
  name: string;
  descriptionTemplate: string;
  category: UpdateCategory;
  projectId: string; // '' = qualquer projeto ou projectId específico
  boxTone?: WikiInfoBoxTone;
  boxTitle?: string;
  published: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminInviteRecord {
  id: string;
  email: string;
  label: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export interface JsonFileRecord {
  id: string;
  fileName: string;
  folder: string;
  description: string;
  payload: Record<string, unknown>;
  sizeBytes: number;
  published: boolean;
  uploadedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UsageLogRecord {
  id: string; // YYYY-MM-DD
  dateKey: string;
  reads: number;
  writes: number;
  deletes: number;
  realtimePushes: number;
  bytesWritten: number;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface AdminTotpStatusRecord {
  id: string; // email
  email: string;
  uid: string;
  enabled: boolean;
  enrolledAt: Timestamp | null;
  lastVerifiedAt: Timestamp | null;
}

export type SiteThemeId =
  | 'default'
  | 'win1'
  | 'win31'
  | 'win95'
  | 'win98'
  | 'winme'
  | 'winxp'
  | 'win7'
  | 'win10'
  | 'win11'
  | 'wikidiota'
  | 'stardew'
  | 'tf2'
  | 'genshin';

export type DesktopThemePreference = 'auto' | SiteThemeId;

export type SiteExtensionCategory = 'themes' | 'security' | 'mobile' | 'system';

export interface SiteExtensionRecord {
  id: string;
  extensionId: string;
  name: string;
  description: string;
  category: SiteExtensionCategory;
  enabled: boolean;
  activeTheme: SiteThemeId;
  publicConfig: boolean;
  updatedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SiteSettingsRecord {
  id: string;
  announcementEnabled: boolean;
  announcementText: string;
  readOnlyNoticeMode: boolean;
  defaultProjectScope: 'today' | 'month' | 'year' | 'all';
  updatesQueryLimit: number;
  strictSecurityMode: boolean;
  publicConfig: boolean;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type ReportPeriodMode =
  | 'day'
  | 'last7days'
  | 'last30days'
  | 'last90days'
  | 'month'
  | 'year'
  | 'all';
export type ReportPublishScope = 'all' | 'published' | 'drafts';
export type ReportSortOrder = 'newest' | 'oldest' | 'project' | 'code';
export type ReportOrientation = 'landscape' | 'portrait';

export interface ReportPresetRecord {
  id: string;
  name: string;
  description: string;
  reportTitle: string;
  periodMode: ReportPeriodMode;
  selectedDay: string;
  selectedMonth: number;
  selectedYear: number;
  projectId: string;
  categories: UpdateCategory[];
  presets?: string[];
  includePresetColumn?: boolean;
  includeUpdateInfoBoxes?: boolean;
  infoBoxes?: ReportInfoBox[];
  publishScope: ReportPublishScope;
  sortOrder: ReportSortOrder;
  orientation: ReportOrientation;
  includeSummaryBanner: boolean;
  publicPreset: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type CategoryColorToken =
  | 'emerald'
  | 'blue'
  | 'rose'
  | 'amber'
  | 'violet'
  | 'cyan'
  | 'orange'
  | 'slate';

export interface SiteCategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: CategoryColorToken;
  sortOrder: number;
  published: boolean;
  isSystemDefault: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EcosystemPageRecord {
  id: string; // matches shareUid
  shareUid: string;
  title: string;
  subtitle: string;
  motto: string;
  bodyFormatted: string;
  featuredProjectIds: string[];
  includeLiveMetrics: boolean;
  published: boolean;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type DesktopWallpaperCategory = 'photo' | 'gradient' | 'pattern';

export type DesktopWallpaperId =
  | 'default'
  | 'midnight'
  | 'slate'
  | 'emerald'
  | 'sunset'
  | 'ocean'
  | 'crimson-velvet'
  | 'indigo-horizon'
  | 'forest-moss'
  | 'amber-eclipse'
  | 'arctic-violet'
  | 'deep-copper'
  | 'teal-aurora'
  | 'rose-dusk'
  | 'charcoal-gold'
  | 'alpine-twilight'
  | 'coastal-mist'
  | 'pine-canopy'
  | 'desert-dunes'
  | 'crystal-bloom'
  | 'aurora-ridge'
  | 'sakura-dusk'
  | 'volcanic-ember'
  | 'nordic-fjord'
  | 'cyber-nebula'
  | 'golden-savanna'
  | 'ice-glacier'
  | 'canyon-stars'
  | 'rainy-tokyo'
  | 'bamboo-mist'
  | 'moonlit-lake'
  | 'autumn-ridge'
  | 'obsidian-glass'
  | 'misty-lighthouse'
  | 'lavender-dusk'
  | 'snowy-cabin'
  | 'emerald-waterfall'
  | 'solar-eclipse'
  | 'satin-silk'
  | 'blueprint'
  | 'topo'
  | 'obsidian-dot'
  | 'graphite-wave'
  | 'hex-mesh'
  | 'isometric-grid'
  | 'carbon-weave'
  | 'diagonal-grid'
  | 'radial-sonar'
  | 'micro-plus'
  | 'chevron-weave'
  | 'tri-mesh'
  | 'circuit-trace';

export type DesktopShortcutSource = 'default' | 'custom' | 'dynamic' | 'internal';

export interface DesktopShortcutItem {
  id: string;
  title: string;
  url: string;
  iconKey: string;
  x: number;
  y: number;
  source: DesktopShortcutSource;
}

export interface DesktopWorkspaceRecord {
  id: string; // matches uid
  uid: string;
  shortcuts: DesktopShortcutItem[];
  wallpaperId: DesktopWallpaperId;
  themeId?: DesktopThemePreference;
  updatedAt: Timestamp | null;
}

export type ActiveWorkspaceTab =
  | 'sheet'
  | 'daily'
  | 'ecosystem'
  | 'desktop'
  | 'commits'
  | 'users'
  | 'firebase'
  | 'files'
  | 'repos'
  | 'sistema'
  | 'apps'
  | 'word'
  | 'calc'
  | 'impress'
  | 'draw'
  | 'math'
  | 'paint'
  | 'minesweeper'
  | 'help';

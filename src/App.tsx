import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AlertTriangle,
  KeyRound,
  LogIn,
  LogOut,
  Puzzle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  AdminInviteRecord,
  AdminTotpStatusRecord,
  BLUEPRINT_LIMITS,
  CategoryColorToken,
  DesktopShortcutItem,
  DesktopThemePreference,
  DesktopWallpaperId,
  EcosystemPageRecord,
  JsonFileRecord,
  ProjectRecord,
  SiteCategoryRecord,
  SiteExtensionRecord,
  SiteSettingsRecord,
  SiteThemeId,
  UpdateCategory,
  UpdatePresetRecord,
  UpdateRecord,
  UsageLogRecord,
} from './types';
import {
  DEFAULT_SEED_CSV,
  exportUpdatesToCsv,
  makeSafeDocId,
  ParsedCsvRow,
  parseUpdatesCsv,
} from './utils/csvParser';
import {
  BrowserMemoryInfo,
  computeJsonBytes,
  getTodayDateKey,
  loadDailySessionTelemetry,
  readBrowserMemory,
  saveDailySessionTelemetry,
  SessionTelemetry,
} from './utils/firebaseTelemetry';
import { SortDirection, SortField } from './components/SpreadsheetGrid';
import { AdminManagerModal, CsvImportModal, ProjectModal } from './components/AdminModals';
import { DatabaseManagementPanel, ManagedCollectionName } from './components/DatabaseManagementPanel';
import {
  EditableSiteExtensionPayload,
  FileExplorerWindowContent,
} from './components/FileExplorerWindowContent';
import { HelpWindowContent } from './components/HelpWindowContent';
import { BlueScreenOfDeath } from './components/BlueScreenOfDeath';
import { JsonUploadModal } from './components/JsonUploadModal';
import { MinesweeperWindowContent } from './components/MinesweeperWindowContent';
import { TotpAuthModal, TotpLockNotice } from './components/TotpAuthModal';
import { GitHubCommitsMonitor } from './components/GitHubCommitsMonitor';
import { clearCachedGitHubData, GitHubCommitEntry } from './services/githubCommitsService';
import { generateAutoUpdateId } from './utils/updateIdGenerator';
import { PdfExportModal } from './components/PdfExportModal';
import { UnifiedUsersManager } from './components/UnifiedUsersManager';
import { PrivacyModalTab, PrivacyShieldModal } from './components/PrivacyShieldModal';
import {
  collectAvailableYears,
  createYesterdayDateFilter,
  DateFilterValue,
  formatIsoDatePt,
  isDateFilterActive,
  matchesCurrentDateScope,
  matchesDateFilter,
  ProjectDateScope,
  toLocalIsoDate,
} from './utils/dateFilter';
import { CHRONUS_DENIED_MESSAGE } from './lib/trackingNetworkRules';
import {
  clearSensitivePortalSessionData,
  evaluateTrackingProtection,
  installAntiTrackingWatchers,
  reportServerTorBlock,
  TrackingProtectionResult,
} from './utils/antiTracking';
import {
  applySiteThemeToDocument,
  BOT_AGENT_CHECK_INTERVAL_MS,
  BOT_AGENT_INACTIVITY_LIMIT_MS,
  BUILTIN_EXTENSIONS_CATALOG,
  DEFAULT_SITE_SETTINGS,
  GLOBAL_SETTINGS_DOC_ID,
  MOBILE_ADAPTIVE_EXTENSION_ID,
  resolveActiveSiteTheme,
  resolveExtensionEnabled,
  SESSION_BOT_AGENTS_EXTENSION_ID,
  SITE_THEMES_EXTENSION_ID,
  VALID_DESKTOP_THEME_PREFS,
  VALID_SITE_THEME_IDS,
  WIKI_SECURITY_EXTENSION_ID,
} from './utils/siteExtensions';
import {
  installWikiSecurityHardening,
  sanitizeTextForDisplay,
} from './utils/securityHardening';
import { AdminSettingsModal } from './components/AdminSettingsModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import {
  DEFAULT_CATEGORY_SEEDS,
  normalizeCategorySlug,
  ResolvedCategoryItem,
  resolveMergedCategories,
  VALID_CATEGORY_COLORS,
} from './utils/siteCategories';
import { mergeUpdatePresets } from './utils/updatePresets';
import { DailyReportView } from './components/DailyReportView';
import { EcosystemPageView } from './components/EcosystemPageView';
import {
  DesktopInternalAppId,
  DesktopWorkspaceView,
} from './components/DesktopWorkspaceView';
import { ThemeIntroOverlay } from './components/ThemeIntroOverlay';
import { SpreadsheetWindowContent } from './components/SpreadsheetWindowContent';
import { AppsFolderWindowContent } from './components/AppsFolderWindowContent';
import { PaintEditorWindowContent } from './components/PaintEditorWindowContent';
import { LibreCalcWindowContent } from './components/LibreCalcWindowContent';
import { LibreImpressWindowContent } from './components/LibreImpressWindowContent';
import { LibreDrawWindowContent } from './components/LibreDrawWindowContent';
import { LibreMathWindowContent } from './components/LibreMathWindowContent';
import { WordEditorWindowContent } from './components/WordEditorWindowContent';
import {
  DEFAULT_DESKTOP_SHORTCUTS,
  DESKTOP_WALLPAPERS,
  findEmptyGridPosition,
  sanitizeDesktopUrl,
} from './config/desktopCatalog';
import { sanitizeFormattedLongText } from './utils/formattedText';
import { detectMobileClient, MobileBlockStatus } from './utils/deviceGate';
import {
  BrowserCompatibilityStatus,
  detectBraveBrowserAsync,
  evaluateBrowserCompatibility,
} from './utils/browserGate';
import { ChromiumCompatibilityGate } from './components/ChromiumCompatibilityGate';
import { WazzimaPaintProjectV1 } from './utils/paintProject';
import { WazzimaWordDocumentV1 } from './utils/wordDocument';

const GUEST_DESKTOP_STORAGE_KEY = 'wzm_desktop_workspace_v1';
const LAST_ACTIVITY_STORAGE_KEY = 'wazzima_last_activity_at';
const CHROMIUM_COMPAT_ACK_STORAGE_KEY = 'wzm_chromium_compat_ack_v1';
const VALID_DESKTOP_SOURCES = new Set(['default', 'custom', 'dynamic', 'internal']);
const VALID_DESKTOP_WALLPAPER_IDS = new Set(DESKTOP_WALLPAPERS.map((w) => w.id));

function isValidWallpaperId(raw: unknown): raw is DesktopWallpaperId {
  return typeof raw === 'string' && VALID_DESKTOP_WALLPAPER_IDS.has(raw as DesktopWallpaperId);
}

function isValidDesktopThemePref(raw: unknown): raw is DesktopThemePreference {
  return (
    typeof raw === 'string' && VALID_DESKTOP_THEME_PREFS.has(raw as DesktopThemePreference)
  );
}

function sanitizeDesktopShortcutList(rawList: unknown): DesktopShortcutItem[] {
  if (!Array.isArray(rawList)) return DEFAULT_DESKTOP_SHORTCUTS;
  const seenIds = new Set<string>();
  const clean: DesktopShortcutItem[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawId = String(obj.id || '').trim();
    if (!rawId || !BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(rawId) || rawId.length > 64) continue;
    if (seenIds.has(rawId)) continue;
    const url = sanitizeDesktopUrl(String(obj.url || ''));
    if (!url) continue;
    const title = sanitizeTextForDisplay(
      String(obj.title || 'Atalho'),
      BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_TITLE_MAX
    );
    if (!title) continue;
    const rawIconKey = String(obj.iconKey || 'globe').trim();
    const iconKey =
      rawIconKey.length <= 300 && /^https?:\/\/[^\s<>"]+$/i.test(rawIconKey)
        ? rawIconKey
        : rawIconKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'globe';
    const xRaw = typeof obj.x === 'number' && Number.isFinite(obj.x) ? Math.floor(obj.x) : 0;
    const yRaw = typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.floor(obj.y) : 0;
    const x = Math.max(0, Math.min(BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE - 1, xRaw));
    const y = Math.max(0, Math.min(BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE - 1, yRaw));
    const rawSource = String(obj.source || 'custom');
    const source = VALID_DESKTOP_SOURCES.has(rawSource)
      ? (rawSource as DesktopShortcutItem['source'])
      : 'custom';
    seenIds.add(rawId);
    clean.push({ id: rawId, title, url, iconKey, x, y, source });
    if (clean.length >= BLUEPRINT_LIMITS.DESKTOP_SHORTCUTS_MAX) break;
  }
  return clean;
}

function parseWorkspaceRouteFromLocation(): {
  initialLaunchApp: DesktopInternalAppId | null;
  shareUid: string | null;
} {
  if (typeof window === 'undefined') {
    return { initialLaunchApp: null, shareUid: null };
  }
  try {
    const url = new URL(window.location.href);
    const rawEco = (
      url.searchParams.get('eco') ||
      url.searchParams.get('ecosystem') ||
      ''
    ).trim();
    if (rawEco && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(rawEco) && rawEco.length <= 128) {
      return {
        initialLaunchApp: 'ecosystem',
        shareUid: rawEco,
      };
    }
    const tabParam = (url.searchParams.get('tab') || '').trim().toLowerCase();
    if (tabParam === 'ecossistema' || tabParam === 'ecosystem') {
      return { initialLaunchApp: 'ecosystem', shareUid: null };
    }
    if (
      tabParam === 'sheet' ||
      tabParam === 'daily' ||
      tabParam === 'commits' ||
      tabParam === 'users' ||
      tabParam === 'firebase' ||
      tabParam === 'files' ||
      tabParam === 'repos' ||
      tabParam === 'sistema' ||
      tabParam === 'apps' ||
      tabParam === 'word' ||
      tabParam === 'calc' ||
      tabParam === 'impress' ||
      tabParam === 'draw' ||
      tabParam === 'math' ||
      tabParam === 'paint' ||
      tabParam === 'minesweeper' ||
      tabParam === 'help'
    ) {
      return { initialLaunchApp: tabParam, shareUid: null };
    }
    const hash = window.location.hash || '';
    const hashMatch = hash.match(/^#\/ecossistema(?:\/([a-zA-Z0-9_-]{1,128}))?$/i);
    if (hashMatch) {
      const hashUid = hashMatch[1] || null;
      return {
        initialLaunchApp: 'ecosystem',
        shareUid:
          hashUid && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(hashUid) ? hashUid : null,
      };
    }
  } catch {
    // Ignore malformed URLs safely
  }
  return { initialLaunchApp: null, shareUid: null };
}

function parseEcosystemDoc(id: string, data: Record<string, unknown>): EcosystemPageRecord {
  const rawFeatured = Array.isArray(data.featuredProjectIds) ? data.featuredProjectIds : [];
  const featuredProjectIds = rawFeatured
    .map((item) => String(item || '').trim())
    .filter((item) => BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(item))
    .slice(0, BLUEPRINT_LIMITS.ECOSYSTEM_FEATURED_MAX);

  return {
    id,
    shareUid: String(data.shareUid || id),
    title: sanitizeTextForDisplay(
      String(data.title || 'Ecossistema WazzimaGiygg'),
      BLUEPRINT_LIMITS.ECOSYSTEM_TITLE_MAX
    ),
    subtitle: sanitizeTextForDisplay(
      String(data.subtitle || ''),
      BLUEPRINT_LIMITS.ECOSYSTEM_SUBTITLE_MAX
    ),
    motto: sanitizeTextForDisplay(
      String(data.motto || ''),
      BLUEPRINT_LIMITS.ECOSYSTEM_MOTTO_MAX
    ),
    bodyFormatted: sanitizeFormattedLongText(
      String(data.bodyFormatted || ''),
      BLUEPRINT_LIMITS.ECOSYSTEM_BODY_MAX
    ),
    featuredProjectIds,
    includeLiveMetrics: data.includeLiveMetrics !== false,
    published: Boolean(data.published),
    authorId: String(data.authorId || ''),
    authorName: sanitizeTextForDisplay(
      String(data.authorName || 'Equipe WazzimaGiygg'),
      BLUEPRINT_LIMITS.AUTHOR_NAME_MAX
    ),
    createdAt: (data.createdAt as Timestamp) || null,
    updatedAt: (data.updatedAt as Timestamp) || null,
  };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const isPrimaryAdmin = Boolean(
    isAdmin && user?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [initialLaunchApp] = useState<DesktopInternalAppId | null>(
    () => parseWorkspaceRouteFromLocation().initialLaunchApp
  );
  const [focusedInternalApp, setFocusedInternalApp] = useState<DesktopInternalAppId | null>(
    () => parseWorkspaceRouteFromLocation().initialLaunchApp
  );
  const [openAppSignal, setOpenAppSignal] = useState<{
    app: DesktopInternalAppId;
    seq: number;
    maximized?: boolean;
  } | null>(null);
  const [activeEcosystemShareUid, setActiveEcosystemShareUid] = useState<string | null>(
    () => parseWorkspaceRouteFromLocation().shareUid
  );
  const [ecosystemPages, setEcosystemPages] = useState<EcosystemPageRecord[]>([]);
  const [targetedEcosystemPage, setTargetedEcosystemPage] =
    useState<EcosystemPageRecord | null>(null);
  const [targetedEcosystemStatus, setTargetedEcosystemStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'not-found'
  >('idle');
  const [ecosystemCreateTrigger, setEcosystemCreateTrigger] = useState(0);

  // Desktop workspace state (loaded exclusively after verified login + TOTP from Firestore /desktop/{uid})
  const [desktopShortcuts, setDesktopShortcuts] = useState<DesktopShortcutItem[]>([]);
  const [desktopWallpaperId, setDesktopWallpaperId] = useState<DesktopWallpaperId>('default');
  const [desktopThemePref, setDesktopThemePref] = useState<DesktopThemePreference>('auto');
  const [desktopPrefsLoaded, setDesktopPrefsLoaded] = useState(false);
  const [desktopUnsaved, setDesktopUnsaved] = useState(false);
  const [desktopSaving, setDesktopSaving] = useState(false);
  const hasPlayedSiteOpenIntroRef = useRef(false);
  const [activeThemeIntro, setActiveThemeIntro] = useState<{
    themeId: SiteThemeId;
    seq: number;
  } | null>(null);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [jsonFiles, setJsonFiles] = useState<JsonFileRecord[]>([]);
  const [adminInvites, setAdminInvites] = useState<AdminInviteRecord[]>([]);
  const [totpStatuses, setTotpStatuses] = useState<AdminTotpStatusRecord[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLogRecord[]>([]);
  const [totpVerified, setTotpVerified] = useState(false);
  const [totpGate, setTotpGate] = useState<{
    mode: 'enroll' | 'verify';
    email: string;
    secret: string | null;
    isAdminCandidate: boolean;
    isInvitedAdmin: boolean;
    hasUserTotpDoc: boolean;
  } | null>(null);
  const verifiedTotpContextRef = useRef<{
    email: string;
    secret: string;
    isAdminCandidate: boolean;
    isInvitedAdmin: boolean;
    hasUserTotpDoc: boolean;
  } | null>(null);
  const [botLockNotice, setBotLockNotice] = useState<TotpLockNotice | null>(null);
  const lastUserActivityAtRef = useRef<number>(Date.now());
  const lastSavedActivityTsRef = useRef<number>(0);
  const windowHiddenSinceRef = useRef<number | null>(null);

  const [dataLoading, setDataLoading] = useState(true);
  const [liveSyncedAt, setLiveSyncedAt] = useState<Date | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Telemetry & Browser Memory
  const [telemetry, setTelemetry] = useState<SessionTelemetry>(() => loadDailySessionTelemetry());
  const [browserMemory, setBrowserMemory] = useState<BrowserMemoryInfo>(() => readBrowserMemory());
  const [syncingUsage, setSyncingUsage] = useState(false);

  // Filters & sorting
  const [activeProjectId, setActiveProjectId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(() => createYesterdayDateFilter());
  const [currentDateKey, setCurrentDateKey] = useState<string>(() => toLocalIsoDate(new Date()));
  const [projectDateScope, setProjectDateScope] = useState<ProjectDateScope>('today');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // UI modals & drawers
  const [showQuickInsert, setShowQuickInsert] = useState(false);
  const [projectModalState, setProjectModalState] = useState<{ open: boolean; project: ProjectRecord | null }>({
    open: false,
    project: null,
  });
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [jsonUploadOpen, setJsonUploadOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [commitsRefreshTrigger, setCommitsRefreshTrigger] = useState(0);
  const [usersCreateTrigger, setUsersCreateTrigger] = useState(0);
  const [pendingWordDocumentSignal, setPendingWordDocumentSignal] = useState<{
    doc: WazzimaWordDocumentV1;
    seq: number;
  } | null>(null);
  const [pendingPaintProjectSignal, setPendingPaintProjectSignal] = useState<{
    project: WazzimaPaintProjectV1;
    seq: number;
  } | null>(null);
  const [privacyModalState, setPrivacyModalState] = useState<{
    open: boolean;
    tab: PrivacyModalTab;
  }>({ open: false, tab: 'anti-tracking' });
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [firestoreCategories, setFirestoreCategories] = useState<SiteCategoryRecord[]>([]);
  const [savedUpdatePresets, setSavedUpdatePresets] = useState<UpdatePresetRecord[]>([]);
  const [siteExtensions, setSiteExtensions] = useState<SiteExtensionRecord[]>([]);
  const [extensionsGateStatus, setExtensionsGateStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [extensionsError, setExtensionsError] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettingsRecord | null>(null);
  const userSelectedProjectScopeRef = useRef(false);
  const [trackingProtection, setTrackingProtection] = useState<TrackingProtectionResult>(() =>
    evaluateTrackingProtection()
  );
  const [mobileBlock, setMobileBlock] = useState<MobileBlockStatus>(() => detectMobileClient());
  const [browserGate, setBrowserGate] = useState<BrowserCompatibilityStatus>(() =>
    evaluateBrowserCompatibility()
  );
  const [chromiumCompatAckBrowser, setChromiumCompatAckBrowser] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem(CHROMIUM_COMPAT_ACK_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncDeviceGate = () => {
      setMobileBlock(detectMobileClient());
    };
    window.addEventListener('resize', syncDeviceGate);
    window.addEventListener('orientationchange', syncDeviceGate);
    return () => {
      window.removeEventListener('resize', syncDeviceGate);
      window.removeEventListener('orientationchange', syncDeviceGate);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void detectBraveBrowserAsync().then((isBrave) => {
      if (!active || !isBrave) return;
      setBrowserGate(evaluateBrowserCompatibility({ forceBraveDetected: true }));
    });
    return () => {
      active = false;
    };
  }, []);

  const isGoogleAuthenticated = Boolean(user && user.emailVerified);
  const canAccessPortal =
    trackingProtection.allowed &&
    !mobileBlock.blocked &&
    browserGate.allowed &&
    authReady &&
    isGoogleAuthenticated &&
    totpVerified &&
    !totpGate;

  useEffect(() => {
    const applyBlockedLockdown = (blockedResult: TrackingProtectionResult) => {
      clearSensitivePortalSessionData();
      clearCachedGitHubData();
      setProjects([]);
      setUpdates([]);
      setJsonFiles([]);
      setEcosystemPages([]);
      setTargetedEcosystemPage(null);
      setTargetedEcosystemStatus('idle');
      setAdminInvites([]);
      setTotpStatuses([]);
      setUsageLogs([]);
      setFirestoreCategories([]);
      setSavedUpdatePresets([]);
      setSiteExtensions([]);
      setSiteSettings(null);
      setDesktopShortcuts([]);
      document.title = CHRONUS_DENIED_MESSAGE;
      setTrackingProtection(blockedResult);
    };

    const stopWatchers = installAntiTrackingWatchers(applyBlockedLockdown);

    let cancelled = false;
    const verifyServerTorBarrier = async () => {
      try {
        const res = await fetch('/api/security/tor-check', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (cancelled) return;
        const contentType = res.headers.get('content-type') || '';
        const payload = contentType.includes('application/json')
          ? ((await res.json()) as {
              allowed?: boolean;
              torBlocked?: boolean;
              reason?: string;
              layer?: string;
            })
          : null;
        if (res.status === 403 || payload?.allowed === false || payload?.torBlocked === true) {
          applyBlockedLockdown(
            reportServerTorBlock(
              payload?.reason ||
                `${CHRONUS_DENIED_MESSAGE} (Conexão via navegador Tor, rede anônima ou nó de saída bloqueada)`,
              payload?.layer || 'tor-exit-node-ip-shield'
            )
          );
        }
      } catch {
        // Ignore when running without backend API endpoint
      }
    };
    void verifyServerTorBarrier();

    return () => {
      cancelled = true;
      stopWatchers();
    };
  }, []);

  useEffect(() => {
    const syncToday = () => {
      const nextKey = toLocalIsoDate(new Date());
      setCurrentDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };
    const timer = window.setInterval(syncToday, 60_000);
    document.addEventListener('visibilitychange', syncToday);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);

  // Mandatory Real-Time Firebase Extensions Gate (must load before opening site)
  useEffect(() => {
    if (!canAccessPortal) {
      setSiteExtensions([]);
      setExtensionsGateStatus('loading');
      setExtensionsError(null);
      return;
    }

    let settled = false;
    setExtensionsGateStatus('loading');
    setExtensionsError(null);

    const extQuery = query(
      collection(db, 'site_extensions'),
      where('publicConfig', '==', true),
      limit(50)
    );

    const watchdogTimer = window.setTimeout(() => {
      if (!settled) {
        setExtensionsGateStatus('error');
        setExtensionsError(
          'Tempo esgotado ao carregar as extensões obrigatórias do Firebase. Verifique sua conexão para abrir o portal.'
        );
      }
    }, 12_000);

    const unsubscribe = onSnapshot(
      extQuery,
      (snapshot) => {
        if (snapshot.metadata.fromCache && typeof navigator !== 'undefined' && !navigator.onLine) {
          settled = true;
          window.clearTimeout(watchdogTimer);
          setExtensionsGateStatus('error');
          setExtensionsError(
            'Sem conexão ativa com o Firebase para validar e carregar as extensões em tempo real.'
          );
          return;
        }

        const next: SiteExtensionRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawTheme = String(data.activeTheme || 'default') as SiteThemeId;
          return {
            id: d.id,
            extensionId: String(data.extensionId || d.id),
            name: String(data.name || d.id),
            description: String(data.description || ''),
            category: (data.category || 'system') as SiteExtensionRecord['category'],
            enabled: Boolean(data.enabled),
            activeTheme: VALID_SITE_THEME_IDS.has(rawTheme) ? rawTheme : 'default',
            publicConfig: Boolean(data.publicConfig),
            updatedBy: String(data.updatedBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });

        settled = true;
        window.clearTimeout(watchdogTimer);
        setSiteExtensions(next);
        setExtensionsGateStatus('ready');
        setExtensionsError(null);
      },
      (err) => {
        settled = true;
        window.clearTimeout(watchdogTimer);
        setExtensionsGateStatus('error');
        setExtensionsError(
          err instanceof Error
            ? err.message
            : 'Falha ao sincronizar extensões no Firebase.'
        );
      }
    );

    return () => {
      window.clearTimeout(watchdogTimer);
      unsubscribe();
    };
  }, [canAccessPortal]);

  // Real-time Global Site Settings listener
  useEffect(() => {
    if (!canAccessPortal) {
      setSiteSettings(null);
      return;
    }
    const settingsQuery = query(
      collection(db, 'site_settings'),
      where('publicConfig', '==', true),
      limit(10)
    );
    const unsubscribe = onSnapshot(
      settingsQuery,
      (snapshot) => {
        const globalDoc =
          snapshot.docs.find((d) => d.id === GLOBAL_SETTINGS_DOC_ID) || snapshot.docs[0];
        if (!globalDoc) {
          setSiteSettings(null);
          return;
        }
        const data = globalDoc.data();
        const scope = String(data.defaultProjectScope || 'today');
        const validScope: ProjectDateScope =
          scope === 'today' || scope === 'month' || scope === 'year' || scope === 'all'
            ? scope
            : 'today';
        const rawLimit = Number(data.updatesQueryLimit || 200);
        const clampedLimit = Math.min(500, Math.max(50, Number.isFinite(rawLimit) ? rawLimit : 200));

        const parsed: SiteSettingsRecord = {
          id: globalDoc.id,
          announcementEnabled: Boolean(data.announcementEnabled),
          announcementText: sanitizeTextForDisplay(
            String(data.announcementText || ''),
            BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX
          ),
          readOnlyNoticeMode: Boolean(data.readOnlyNoticeMode),
          defaultProjectScope: validScope,
          updatesQueryLimit: clampedLimit,
          strictSecurityMode: data.strictSecurityMode !== false,
          publicConfig: Boolean(data.publicConfig),
          updatedBy: String(data.updatedBy || ''),
          updatedAt: data.updatedAt || null,
        };
        setSiteSettings(parsed);
        if (!userSelectedProjectScopeRef.current) {
          setProjectDateScope(parsed.defaultProjectScope);
        }
      },
      () => {
        // Ignore settings read errors gracefully; defaults apply
      }
    );

    return unsubscribe;
  }, [canAccessPortal]);

  const activeSiteTheme = useMemo(() => resolveActiveSiteTheme(siteExtensions), [siteExtensions]);
  const effectiveDesktopThemeId: SiteThemeId =
    desktopThemePref === 'auto' ? activeSiteTheme : desktopThemePref;
  const securityExtensionEnabled = useMemo(
    () => resolveExtensionEnabled(siteExtensions, WIKI_SECURITY_EXTENSION_ID, true),
    [siteExtensions]
  );
  const mobileExtensionEnabled = useMemo(
    () => resolveExtensionEnabled(siteExtensions, MOBILE_ADAPTIVE_EXTENSION_ID, true),
    [siteExtensions]
  );
  const botAgentsExtensionEnabled = useMemo(
    () => resolveExtensionEnabled(siteExtensions, SESSION_BOT_AGENTS_EXTENSION_ID, true),
    [siteExtensions]
  );

  useEffect(() => {
    applySiteThemeToDocument(effectiveDesktopThemeId);
  }, [effectiveDesktopThemeId]);

  useEffect(() => {
    if (!canAccessPortal) {
      hasPlayedSiteOpenIntroRef.current = false;
      setActiveThemeIntro(null);
      return;
    }
    if (
      extensionsGateStatus === 'ready' &&
      desktopPrefsLoaded &&
      !hasPlayedSiteOpenIntroRef.current
    ) {
      hasPlayedSiteOpenIntroRef.current = true;
      setActiveThemeIntro({
        themeId: effectiveDesktopThemeId,
        seq: Date.now(),
      });
    }
  }, [canAccessPortal, extensionsGateStatus, desktopPrefsLoaded, effectiveDesktopThemeId]);

  const handleReplayThemeIntro = useCallback(
    (themeId?: SiteThemeId) => {
      setActiveThemeIntro({
        themeId: themeId || effectiveDesktopThemeId,
        seq: Date.now(),
      });
    },
    [effectiveDesktopThemeId]
  );

  useEffect(() => {
    const strictActive =
      (siteSettings ? siteSettings.strictSecurityMode : DEFAULT_SITE_SETTINGS.strictSecurityMode) &&
      securityExtensionEnabled;
    return installWikiSecurityHardening(strictActive);
  }, [siteSettings, securityExtensionEnabled]);

  const lockDesktopByBotAgents = useCallback(
    (reason: string) => {
      try {
        sessionStorage.removeItem('totp_verified_uid');
        sessionStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      } catch {
        // Ignore storage access errors
      }

      const ctx = verifiedTotpContextRef.current;
      const emailLower = ctx?.email || (user?.email || '').toLowerCase();

      setIsAdmin(false);
      setTotpVerified(false);
      setBotLockNotice({
        reason,
        lockedAtIso: new Date().toISOString(),
      });

      if (ctx && ctx.secret) {
        setTotpGate({
          mode: 'verify',
          email: emailLower,
          secret: ctx.secret,
          isAdminCandidate: ctx.isAdminCandidate,
          isInvitedAdmin: ctx.isInvitedAdmin,
          hasUserTotpDoc: ctx.hasUserTotpDoc,
        });
      } else if (emailLower) {
        setTotpGate({
          mode: 'enroll',
          email: emailLower,
          secret: null,
          isAdminCandidate: false,
          isInvitedAdmin: false,
          hasUserTotpDoc: false,
        });
      }
    },
    [user]
  );

  // Bot Agents Watchdog Extension: checks every 1 minute whether the logged-in user
  // keeps the window open/visible and has not been inactive for more than 5 minutes.
  useEffect(() => {
    if (!canAccessPortal || extensionsGateStatus !== 'ready' || !botAgentsExtensionEnabled) {
      windowHiddenSinceRef.current = null;
      return;
    }

    const persistActivityTimestamp = (ts: number, force = false) => {
      if (!force && ts - lastSavedActivityTsRef.current < 5_000) return;
      lastSavedActivityTsRef.current = ts;
      try {
        sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts));
      } catch {
        // Ignore storage access errors
      }
    };

    const now = Date.now();
    if (now - lastUserActivityAtRef.current >= BOT_AGENT_INACTIVITY_LIMIT_MS) {
      lockDesktopByBotAgents(
        'Os bots agentes detectaram inatividade superior a 5 minutos na sessão. Confirme no Google Autenticador para desbloquear.'
      );
      return;
    }

    windowHiddenSinceRef.current = document.hidden ? now : null;

    const recordActivity = () => {
      if (document.hidden) return;
      const ts = Date.now();
      lastUserActivityAtRef.current = ts;
      persistActivityTimestamp(ts);
    };

    const runBotVerification = () => {
      const checkTs = Date.now();
      const idleDurationMs = checkTs - lastUserActivityAtRef.current;

      if (document.hidden) {
        const hiddenMs =
          windowHiddenSinceRef.current !== null ? checkTs - windowHiddenSinceRef.current : 0;
        const hiddenMinutes = Math.max(1, Math.round(hiddenMs / 60_000));
        lockDesktopByBotAgents(
          `Verificação de minuto em minuto: janela fechada, minimizada ou oculta (${hiddenMinutes} min). Confirme no Google Autenticador para desbloquear.`
        );
        return;
      }

      if (idleDurationMs >= BOT_AGENT_INACTIVITY_LIMIT_MS) {
        const idleMinutes = Math.max(5, Math.floor(idleDurationMs / 60_000));
        lockDesktopByBotAgents(
          `Verificação de minuto em minuto: usuário inativo por mais de 5 minutos (${idleMinutes} min sem atividade). Confirme no Google Autenticador para desbloquear.`
        );
      }
    };

    const handleVisibilityChange = () => {
      const ts = Date.now();
      if (document.hidden) {
        windowHiddenSinceRef.current = ts;
        persistActivityTimestamp(lastUserActivityAtRef.current, true);
        return;
      }

      const hiddenDurationMs =
        windowHiddenSinceRef.current !== null ? ts - windowHiddenSinceRef.current : 0;
      const idleDurationMs = ts - lastUserActivityAtRef.current;

      if (idleDurationMs >= BOT_AGENT_INACTIVITY_LIMIT_MS) {
        const idleMinutes = Math.max(5, Math.floor(idleDurationMs / 60_000));
        lockDesktopByBotAgents(
          `Retorno à janela após ${idleMinutes} minutos de inatividade (limite de 5 min excedido). Confirme no Google Autenticador para desbloquear.`
        );
        return;
      }

      if (hiddenDurationMs >= BOT_AGENT_CHECK_INTERVAL_MS) {
        const hiddenMinutes = Math.max(1, Math.round(hiddenDurationMs / 60_000));
        lockDesktopByBotAgents(
          `A janela permaneceu fechada ou em segundo plano durante o ciclo de vigilância (${hiddenMinutes} min). Confirme no Google Autenticador para desbloquear.`
        );
        return;
      }

      windowHiddenSinceRef.current = null;
      lastUserActivityAtRef.current = ts;
      persistActivityTimestamp(ts, true);
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'wheel',
      'touchstart',
      'pointerdown',
      'scroll',
      'focus',
    ];

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const botCheckTimer = window.setInterval(runBotVerification, BOT_AGENT_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(botCheckTimer);
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [canAccessPortal, extensionsGateStatus, botAgentsExtensionEnabled, lockDesktopByBotAgents]);

  // Highlight newly arrived real-time rows
  const seenUpdateIdsRef = useRef<Set<string>>(new Set());
  const initialSnapshotDoneRef = useRef(false);
  const [recentlyArrivedIds, setRecentlyArrivedIds] = useState<Set<string>>(new Set());

  if (fatalError) {
    throw fatalError;
  }

  const bumpTelemetry = useCallback((delta: Partial<Omit<SessionTelemetry, 'dateKey'>>) => {
    setTelemetry((prev) => {
      const today = getTodayDateKey();
      const base = prev.dateKey === today ? prev : loadDailySessionTelemetry();
      const next: SessionTelemetry = {
        dateKey: today,
        reads: base.reads + (delta.reads || 0),
        writes: base.writes + (delta.writes || 0),
        deletes: base.deletes + (delta.deletes || 0),
        realtimePushes: base.realtimePushes + (delta.realtimePushes || 0),
        bytesRead: base.bytesRead + (delta.bytesRead || 0),
        bytesWritten: base.bytesWritten + (delta.bytesWritten || 0),
      };
      saveDailySessionTelemetry(next);
      return next;
    });
    setBrowserMemory(readBrowserMemory());
  }, []);

  const captureFirestoreError = useCallback(
    (err: unknown, op: OperationType, path: string | null) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
    []
  );

  // 1. Auth readiness & Mandatory Google + Google Authenticator (TOTP) verification gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthMessage(null);

      if (!currentUser) {
        verifiedTotpContextRef.current = null;
        setBotLockNotice(null);
        setIsAdmin(false);
        setTotpVerified(false);
        setTotpGate(null);
        setAuthReady(true);
        return;
      }

      const emailLower = (currentUser.email || '').toLowerCase();
      if (!currentUser.emailVerified || !emailLower) {
        verifiedTotpContextRef.current = null;
        setBotLockNotice(null);
        setIsAdmin(false);
        setTotpVerified(false);
        setTotpGate(null);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      const isPrimary = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

      try {
        let isInvited = false;
        if (!isPrimary) {
          const inviteSnap = await getDoc(doc(db, 'admin_invites', emailLower));
          bumpTelemetry({ reads: 1 });
          isInvited = inviteSnap.exists();
        }

        const userTotpSnap = await getDoc(doc(db, 'user_totp', currentUser.uid));
        bumpTelemetry({ reads: 1 });

        let activeTotpData: Record<string, unknown> | null =
          userTotpSnap.exists() && userTotpSnap.data().enabled
            ? (userTotpSnap.data() as Record<string, unknown>)
            : null;

        if (!activeTotpData && isInvited) {
          const legacyAdminTotpSnap = await getDoc(doc(db, 'admin_totp', currentUser.uid));
          bumpTelemetry({ reads: 1 });
          if (legacyAdminTotpSnap.exists() && legacyAdminTotpSnap.data().enabled) {
            activeTotpData = legacyAdminTotpSnap.data() as Record<string, unknown>;
          }
        }

        if (!activeTotpData) {
          verifiedTotpContextRef.current = null;
          setIsAdmin(false);
          setTotpVerified(false);
          setTotpGate({
            mode: 'enroll',
            email: emailLower,
            secret: null,
            isAdminCandidate: isPrimary || isInvited,
            isInvitedAdmin: isInvited,
            hasUserTotpDoc: false,
          });
          return;
        }

        const activeSecret = String(activeTotpData.secret || '');
        verifiedTotpContextRef.current = {
          email: emailLower,
          secret: activeSecret,
          isAdminCandidate: isPrimary || isInvited,
          isInvitedAdmin: isInvited,
          hasUserTotpDoc: userTotpSnap.exists(),
        };

        const lastVerified = activeTotpData.lastVerifiedAt as Timestamp | undefined;
        const lastVerifiedMs = lastVerified ? lastVerified.toMillis() : 0;
        const withinTwelveHours = Date.now() - lastVerifiedMs < 12 * 60 * 60 * 1000;
        const sessionVerified = sessionStorage.getItem('totp_verified_uid') === currentUser.uid;

        if (withinTwelveHours && sessionVerified && userTotpSnap.exists()) {
          const rawLastActivity = Number(sessionStorage.getItem(LAST_ACTIVITY_STORAGE_KEY) || '0');
          const validLastActivity =
            Number.isFinite(rawLastActivity) && rawLastActivity > 0 ? rawLastActivity : Date.now();
          lastUserActivityAtRef.current = validLastActivity;
          lastSavedActivityTsRef.current = validLastActivity;
          if (!rawLastActivity) {
            try {
              sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(validLastActivity));
            } catch {
              // Ignore storage access errors
            }
          }
          setIsAdmin(isPrimary || isInvited);
          setTotpVerified(true);
          setTotpGate(null);
        } else {
          setIsAdmin(false);
          setTotpVerified(false);
          setTotpGate({
            mode: 'verify',
            email: emailLower,
            secret: activeSecret,
            isAdminCandidate: isPrimary || isInvited,
            isInvitedAdmin: isInvited,
            hasUserTotpDoc: userTotpSnap.exists(),
          });
        }
      } catch {
        verifiedTotpContextRef.current = null;
        setIsAdmin(false);
        setTotpVerified(false);
        setTotpGate(null);
        setAuthMessage(
          'Não foi possível validar sua sessão do Google Autenticador. Tente novamente ou reconecte sua conta Google.'
        );
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [bumpTelemetry]);

  // 2. Real-time Projects listener
  useEffect(() => {
    if (!canAccessPortal) {
      setProjects([]);
      return;
    }

    const projectsQuery = isAdmin
      ? query(collection(db, 'projects'), limit(100))
      : query(collection(db, 'projects'), where('published', '==', true), limit(100));

    let firstBatch = true;
    const unsubscribe = onSnapshot(
      projectsQuery,
      (snapshot) => {
        const next: ProjectRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            prefix: String(data.prefix || ''),
            description: String(data.description || ''),
            published: Boolean(data.published),
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
            createdBy: String(data.createdBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        next.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR'));
        setProjects(next);

        const changedCount = firstBatch ? snapshot.docs.length : snapshot.docChanges().length;
        if (changedCount > 0) {
          bumpTelemetry({
            reads: changedCount,
            realtimePushes: firstBatch ? 0 : 1,
            bytesRead: computeJsonBytes(next),
          });
        }
        firstBatch = false;
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'projects');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, captureFirestoreError, bumpTelemetry]);

  // 3. Real-time Updates listener
  const effectiveUpdatesLimit = siteSettings?.updatesQueryLimit || 200;
  useEffect(() => {
    if (!canAccessPortal) {
      setUpdates([]);
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    const updatesQuery = isAdmin
      ? query(collection(db, 'updates'), limit(effectiveUpdatesLimit))
      : query(collection(db, 'updates'), where('published', '==', true), limit(effectiveUpdatesLimit));

    let firstBatch = true;
    const unsubscribe = onSnapshot(
      updatesQuery,
      (snapshot) => {
        const next: UpdateRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            updateCode: String(data.updateCode || ''),
            projectId: String(data.projectId || ''),
            projectName: String(data.projectName || ''),
            description: String(data.description || ''),
            formattedDescription: data.formattedDescription
              ? String(data.formattedDescription).slice(0, BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX)
              : '',
            category:
              String(data.category || 'Sistema')
                .trim()
                .slice(0, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX) || 'Sistema',
            preset: data.preset ? String(data.preset).slice(0, BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX) : '',
            published: Boolean(data.published),
            authorId: String(data.authorId || ''),
            authorName: String(data.authorName || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });

        if (initialSnapshotDoneRef.current) {
          const newlyAdded = next
            .filter((item) => !seenUpdateIdsRef.current.has(item.id))
            .map((item) => item.id);
          if (newlyAdded.length > 0) {
            setRecentlyArrivedIds(new Set(newlyAdded));
            setTimeout(() => setRecentlyArrivedIds(new Set()), 2200);
          }
        }
        seenUpdateIdsRef.current = new Set(next.map((item) => item.id));
        initialSnapshotDoneRef.current = true;

        setUpdates(next);
        setLiveSyncedAt(new Date());
        setDataLoading(false);

        const changedCount = firstBatch ? snapshot.docs.length : snapshot.docChanges().length;
        if (changedCount > 0) {
          bumpTelemetry({
            reads: changedCount,
            realtimePushes: firstBatch ? 0 : 1,
            bytesRead: computeJsonBytes(next),
          });
        }
        firstBatch = false;
      },
      (err) => {
        setDataLoading(false);
        captureFirestoreError(err, OperationType.LIST, 'updates');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, effectiveUpdatesLimit, captureFirestoreError, bumpTelemetry]);

  // 4. Real-time JSON Files listener
  useEffect(() => {
    if (!canAccessPortal) {
      setJsonFiles([]);
      return;
    }

    const jsonQuery = isAdmin
      ? query(collection(db, 'json_files'), limit(100))
      : query(collection(db, 'json_files'), where('published', '==', true), limit(100));

    let firstBatch = true;
    const unsubscribe = onSnapshot(
      jsonQuery,
      (snapshot) => {
        const next: JsonFileRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fileName: String(data.fileName || d.id),
            folder: String(data.folder || 'geral'),
            description: String(data.description || ''),
            payload: (data.payload && typeof data.payload === 'object' ? data.payload : {}) as Record<string, unknown>,
            sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
            published: Boolean(data.published),
            uploadedBy: String(data.uploadedBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setJsonFiles(next);

        const changedCount = firstBatch ? snapshot.docs.length : snapshot.docChanges().length;
        if (changedCount > 0) {
          bumpTelemetry({
            reads: changedCount,
            realtimePushes: firstBatch ? 0 : 1,
            bytesRead: computeJsonBytes(next),
          });
        }
        firstBatch = false;
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'json_files');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, captureFirestoreError, bumpTelemetry]);

  // 5a. Real-time Admin Invites & TOTP Status listeners (1st Administrator only)
  useEffect(() => {
    if (!canAccessPortal || !isPrimaryAdmin) {
      setAdminInvites([]);
      setTotpStatuses([]);
      return;
    }

    const invitesQuery = query(collection(db, 'admin_invites'), limit(50));
    const unsubInvites = onSnapshot(
      invitesQuery,
      (snapshot) => {
        const next: AdminInviteRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            email: String(data.email || d.id),
            label: String(data.label || ''),
            addedBy: String(data.addedBy || ''),
            createdAt: data.createdAt || null,
          };
        });
        setAdminInvites(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'admin_invites');
      }
    );

    const totpStatusQuery = query(collection(db, 'admin_totp_status'), limit(50));
    const unsubTotpStatus = onSnapshot(
      totpStatusQuery,
      (snapshot) => {
        const next: AdminTotpStatusRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            email: String(data.email || d.id),
            uid: String(data.uid || ''),
            enabled: Boolean(data.enabled),
            enrolledAt: data.enrolledAt || null,
            lastVerifiedAt: data.lastVerifiedAt || null,
          };
        });
        setTotpStatuses(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'admin_totp_status');
      }
    );

    return () => {
      unsubInvites();
      unsubTotpStatus();
    };
  }, [canAccessPortal, isPrimaryAdmin, captureFirestoreError]);

  // 5b. Real-time Usage Logs listener (Admin only)
  useEffect(() => {
    if (!canAccessPortal || !isAdmin) {
      setUsageLogs([]);
      return;
    }

    const usageQuery = query(collection(db, 'usage_logs'), limit(30));
    const unsubUsage = onSnapshot(
      usageQuery,
      (snapshot) => {
        const next: UsageLogRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            dateKey: String(data.dateKey || d.id),
            reads: Number(data.reads) || 0,
            writes: Number(data.writes) || 0,
            deletes: Number(data.deletes) || 0,
            realtimePushes: Number(data.realtimePushes) || 0,
            bytesWritten: Number(data.bytesWritten) || 0,
            updatedBy: String(data.updatedBy || ''),
            updatedAt: data.updatedAt || null,
          };
        });
        next.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setUsageLogs(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'usage_logs');
      }
    );

    return () => {
      unsubUsage();
    };
  }, [canAccessPortal, isAdmin, captureFirestoreError]);

  // 6. Real-time Categories listener
  useEffect(() => {
    if (!canAccessPortal) {
      setFirestoreCategories([]);
      return;
    }

    const categoriesQuery = isAdmin
      ? query(collection(db, 'categories'), limit(60))
      : query(collection(db, 'categories'), where('published', '==', true), limit(60));

    const unsubscribe = onSnapshot(
      categoriesQuery,
      (snapshot) => {
        const next: SiteCategoryRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawColor = String(data.color || 'slate') as CategoryColorToken;
          return {
            id: d.id,
            name: String(data.name || d.id),
            slug: String(data.slug || d.id),
            description: String(data.description || ''),
            color: VALID_CATEGORY_COLORS.has(rawColor) ? rawColor : 'slate',
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
            published: Boolean(data.published),
            isSystemDefault: Boolean(data.isSystemDefault),
            createdBy: String(data.createdBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setFirestoreCategories(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'categories');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, captureFirestoreError]);

  // 7. Real-time Update Presets listener (Admin only)
  useEffect(() => {
    if (!canAccessPortal || !isAdmin) {
      setSavedUpdatePresets([]);
      return;
    }

    const presetsQuery = query(collection(db, 'update_presets'), limit(60));
    const unsubscribe = onSnapshot(
      presetsQuery,
      (snapshot) => {
        const next: UpdatePresetRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || d.id),
            descriptionTemplate: String(data.descriptionTemplate || ''),
            category:
              String(data.category || 'Sistema')
                .trim()
                .slice(0, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX) || 'Sistema',
            projectId: String(data.projectId || ''),
            boxTone: data.boxTone ? (String(data.boxTone) as UpdatePresetRecord['boxTone']) : undefined,
            boxTitle: data.boxTitle ? String(data.boxTitle) : undefined,
            published: data.published !== false,
            createdBy: String(data.createdBy || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setSavedUpdatePresets(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'update_presets');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, captureFirestoreError]);

  const requestOpenDesktopApp = useCallback(
    (app: DesktopInternalAppId, maximized?: boolean) => {
      setOpenAppSignal((prev) => ({
        app,
        seq: (prev?.seq || 0) + 1,
        maximized,
      }));
    },
    []
  );

  const openWordEditor = useCallback(
    (doc?: WazzimaWordDocumentV1) => {
      if (doc) {
        setPendingWordDocumentSignal((prev) => ({
          doc,
          seq: (prev?.seq || 0) + 1,
        }));
      }
      requestOpenDesktopApp('word');
    },
    [requestOpenDesktopApp]
  );

  const openPaintEditor = useCallback(
    (project?: WazzimaPaintProjectV1) => {
      if (project) {
        setPendingPaintProjectSignal((prev) => ({
          project,
          seq: (prev?.seq || 0) + 1,
        }));
      }
      requestOpenDesktopApp('paint');
    },
    [requestOpenDesktopApp]
  );

  // 8. Real-time Shareable Ecosystem Pages listener + UID / Desktop deep-link routing
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseWorkspaceRouteFromLocation();
      if (parsed.initialLaunchApp) {
        requestOpenDesktopApp(
          parsed.initialLaunchApp,
          parsed.initialLaunchApp === 'ecosystem'
        );
        if (parsed.initialLaunchApp === 'ecosystem') {
          setActiveEcosystemShareUid(parsed.shareUid);
        }
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [requestOpenDesktopApp]);

  useEffect(() => {
    if (typeof window === 'undefined' || !canAccessPortal || extensionsGateStatus !== 'ready') {
      return;
    }
    try {
      const url = new URL(window.location.href);
      if (focusedInternalApp === 'ecosystem') {
        url.searchParams.delete('ecosystem');
        if (activeEcosystemShareUid) {
          url.searchParams.set('eco', activeEcosystemShareUid);
          url.searchParams.delete('tab');
        } else {
          url.searchParams.delete('eco');
          url.searchParams.set('tab', 'ecossistema');
        }
      } else {
        url.searchParams.delete('eco');
        url.searchParams.delete('ecosystem');
        if (url.searchParams.get('tab')) {
          url.searchParams.delete('tab');
        }
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors inside restricted frames
    }
  }, [canAccessPortal, extensionsGateStatus, focusedInternalApp, activeEcosystemShareUid]);

  useEffect(() => {
    if (!canAccessPortal) {
      setEcosystemPages([]);
      return;
    }

    const ecoQuery = isAdmin
      ? query(collection(db, 'ecosystem_pages'), limit(40))
      : query(collection(db, 'ecosystem_pages'), where('published', '==', true), limit(40));

    const unsubscribe = onSnapshot(
      ecoQuery,
      (snapshot) => {
        const next = snapshot.docs.map((d) =>
          parseEcosystemDoc(d.id, d.data() as Record<string, unknown>)
        );
        next.sort((a, b) => {
          const tA = a.updatedAt ? a.updatedAt.toMillis() : 0;
          const tB = b.updatedAt ? b.updatedAt.toMillis() : 0;
          return tB - tA;
        });
        setEcosystemPages(next);
      },
      (err) => {
        captureFirestoreError(err, OperationType.LIST, 'ecosystem_pages');
      }
    );

    return unsubscribe;
  }, [canAccessPortal, isAdmin, captureFirestoreError]);

  useEffect(() => {
    if (!canAccessPortal) {
      setTargetedEcosystemPage(null);
      setTargetedEcosystemStatus('idle');
      return;
    }
    if (!activeEcosystemShareUid) {
      setTargetedEcosystemPage(null);
      setTargetedEcosystemStatus('idle');
      return;
    }

    const fromList = ecosystemPages.find((item) => item.shareUid === activeEcosystemShareUid);
    if (fromList) {
      setTargetedEcosystemPage(fromList);
      setTargetedEcosystemStatus('loaded');
      return;
    }

    let cancelled = false;
    setTargetedEcosystemStatus('loading');
    getDoc(doc(db, 'ecosystem_pages', activeEcosystemShareUid))
      .then((snap) => {
        if (cancelled) return;
        bumpTelemetry({ reads: 1 });
        if (!snap.exists()) {
          setTargetedEcosystemPage(null);
          setTargetedEcosystemStatus('not-found');
          return;
        }
        const parsed = parseEcosystemDoc(snap.id, snap.data() as Record<string, unknown>);
        if (!parsed.published && !isAdmin) {
          setTargetedEcosystemPage(null);
          setTargetedEcosystemStatus('not-found');
          return;
        }
        setTargetedEcosystemPage(parsed);
        setTargetedEcosystemStatus('loaded');
      })
      .catch(() => {
        if (cancelled) return;
        setTargetedEcosystemPage(null);
        setTargetedEcosystemStatus('not-found');
      });

    return () => {
      cancelled = true;
    };
  }, [canAccessPortal, activeEcosystemShareUid, ecosystemPages, isAdmin, bumpTelemetry]);

  // 9. Desktop Workspace loader (/desktop/{uid} strictly for authenticated users)
  useEffect(() => {
    if (!canAccessPortal || !user) {
      setDesktopShortcuts([]);
      setDesktopWallpaperId('default');
      setDesktopThemePref('auto');
      setDesktopUnsaved(false);
      setDesktopPrefsLoaded(false);
      return;
    }

    let cancelled = false;
    setDesktopPrefsLoaded(false);
    getDoc(doc(db, 'desktop', user.uid))
      .then((snap) => {
        if (cancelled) return;
        bumpTelemetry({ reads: 1 });
        if (!snap.exists()) {
          setDesktopShortcuts(DEFAULT_DESKTOP_SHORTCUTS);
          setDesktopWallpaperId('default');
          setDesktopThemePref('auto');
          setDesktopUnsaved(false);
          setDesktopPrefsLoaded(true);
          return;
        }
        const data = snap.data() as Record<string, unknown>;
        const cleanShortcuts = sanitizeDesktopShortcutList(data.shortcuts);
        const hasAppsShortcut = cleanShortcuts.some((s) => s.url === 'internal://tab/apps');
        const hydratedShortcuts = [...cleanShortcuts];
        if (!hasAppsShortcut && hydratedShortcuts.length < BLUEPRINT_LIMITS.DESKTOP_SHORTCUTS_MAX) {
          const appsDefault = DEFAULT_DESKTOP_SHORTCUTS.find(
            (s) => s.url === 'internal://tab/apps'
          );
          const occupied = new Set(hydratedShortcuts.map((s) => `${s.x},${s.y}`));
          const slot =
            appsDefault && !occupied.has(`${appsDefault.x},${appsDefault.y}`)
              ? { x: appsDefault.x, y: appsDefault.y }
              : findEmptyGridPosition(hydratedShortcuts);
          if (appsDefault && slot) {
            hydratedShortcuts.push({ ...appsDefault, x: slot.x, y: slot.y });
          }
        }
        const cleanWallpaper = isValidWallpaperId(data.wallpaperId)
          ? data.wallpaperId
          : 'default';
        const cleanThemePref = isValidDesktopThemePref(data.themeId) ? data.themeId : 'auto';
        setDesktopShortcuts(hydratedShortcuts);
        setDesktopWallpaperId(cleanWallpaper);
        setDesktopThemePref(cleanThemePref);
        setDesktopUnsaved(false);
        setDesktopPrefsLoaded(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setDesktopPrefsLoaded(true);
        captureFirestoreError(err, OperationType.GET, `desktop/${user.uid}`);
      });

    return () => {
      cancelled = true;
    };
  }, [canAccessPortal, user, bumpTelemetry, captureFirestoreError]);

  // Auth actions
  const handleSignIn = async () => {
    if (mobileBlock.blocked || !browserGate.allowed) return;
    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com o Google.';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        // Ignora fechamento manual ou clique duplicado
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthMessage(
          'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site nas configurações da barra de endereço e tente entrar novamente.'
        );
      } else {
        setAuthMessage(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    clearSensitivePortalSessionData();
    clearCachedGitHubData();
    try {
      sessionStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      window.localStorage.removeItem(GUEST_DESKTOP_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    verifiedTotpContextRef.current = null;
    setBotLockNotice(null);
    setTotpVerified(false);
    setTotpGate(null);
    setIsAdmin(false);
    setProjects([]);
    setUpdates([]);
    setJsonFiles([]);
    setEcosystemPages([]);
    setTargetedEcosystemPage(null);
    setTargetedEcosystemStatus('idle');
    setAdminInvites([]);
    setTotpStatuses([]);
    setUsageLogs([]);
    setFirestoreCategories([]);
    setSavedUpdatePresets([]);
    setSiteExtensions([]);
    setSiteSettings(null);
    setDesktopShortcuts([]);
    setActiveProjectId('all');
    setShowQuickInsert(false);
    setCsvModalOpen(false);
    setAdminModalOpen(false);
    setJsonUploadOpen(false);
    setPdfModalOpen(false);
    setSettingsModalOpen(false);
    setCategoryModalOpen(false);
    setPrivacyModalState({ open: false, tab: 'anti-tracking' });
    setProjectModalState({ open: false, project: null });
    await signOut(auth);
  };

  const availableUpdateYears = useMemo(() => {
    return collectAvailableYears(
      updates.map((item) => (item.createdAt ? item.createdAt.toDate() : null))
    );
  }, [updates]);

  // Filtered & sorted rows
  const filteredUpdates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dateActive = isDateFilterActive(dateFilter);

    const list = updates.filter((item) => {
      if (activeProjectId !== 'all' && item.projectId !== activeProjectId) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (dateActive) {
        const entryDate = item.createdAt ? item.createdAt.toDate() : new Date();
        if (!matchesDateFilter(entryDate, dateFilter)) {
          return false;
        }
      }
      if (q) {
        const hay = `${item.updateCode} ${item.projectName} ${item.description} ${
          item.formattedDescription || ''
        } ${item.category} ${
          isAdmin ? item.preset || '' : ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'updateCode') {
        cmp = a.updateCode.localeCompare(b.updateCode, 'pt-BR');
      } else if (sortField === 'projectName') {
        cmp = a.projectName.localeCompare(b.projectName, 'pt-BR');
      } else {
        const timeA = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const timeB = b.createdAt ? b.createdAt.toMillis() : Date.now();
        cmp = timeA - timeB;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [updates, activeProjectId, categoryFilter, dateFilter, searchQuery, sortField, sortDirection]);

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  // CRUD Mutations (Admin only)
  const getAuthorDisplayName = () => {
    const raw = user?.displayName || user?.email?.split('@')[0] || 'Administrador';
    return raw.trim().slice(0, BLUEPRINT_LIMITS.AUTHOR_NAME_MAX) || 'Administrador';
  };

  const handleCreateUpdate = async (payload: {
    updateCode: string;
    projectId: string;
    description: string;
    formattedDescription?: string;
    category: UpdateCategory;
    preset?: string;
    published: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const proj = projects.find((p) => p.id === payload.projectId);
    if (!proj) throw new Error('Projeto selecionado não encontrado.');

    const cleanPreset = sanitizeTextForDisplay(
      payload.preset || '',
      BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX
    );
    const cleanFormatted = sanitizeFormattedLongText(
      payload.formattedDescription || '',
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );

    const docPayload = {
      updateCode: payload.updateCode.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_CODE_MAX),
      projectId: proj.id,
      projectName: proj.name.slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX),
      description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX),
      ...(cleanFormatted ? { formattedDescription: cleanFormatted } : {}),
      category: payload.category,
      ...(cleanPreset ? { preset: cleanPreset } : {}),
      published: payload.published,
      authorId: user.uid,
      authorName: getAuthorDisplayName(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'updates'), docPayload);
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(docPayload) });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'updates');
    }
  };

  const handleUpdateEntry = async (
    id: string,
    payload: {
      updateCode: string;
      projectId: string;
      description: string;
      formattedDescription?: string;
      category: UpdateCategory;
      preset?: string;
      published: boolean;
    }
  ) => {
    if (!user || !isAdmin) return;
    const proj = projects.find((p) => p.id === payload.projectId);
    if (!proj) throw new Error('Projeto selecionado não encontrado.');

    const cleanPreset = sanitizeTextForDisplay(
      payload.preset || '',
      BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX
    );
    const cleanFormatted = sanitizeFormattedLongText(
      payload.formattedDescription || '',
      BLUEPRINT_LIMITS.UPDATE_FORMATTED_DESC_MAX
    );

    const patch = {
      updateCode: payload.updateCode.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_CODE_MAX),
      projectId: proj.id,
      projectName: proj.name.slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX),
      description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX),
      formattedDescription: cleanFormatted,
      category: payload.category,
      preset: cleanPreset,
      published: payload.published,
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, 'updates', id), patch);
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `updates/${id}`);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'updates', id));
      bumpTelemetry({ deletes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `updates/${id}`);
    }
  };

  const handleSaveProject = async (data: {
    id?: string;
    name: string;
    prefix: string;
    description: string;
    published: boolean;
    sortOrder: number;
    autoRegisterInitialUpdate?: boolean;
    initialUpdateDescription?: string;
    initialUpdateCategory?: UpdateCategory;
    initialUpdatePreset?: string;
  }) => {
    if (!user || !isAdmin) return;

    const upperPrefix = data.prefix.trim().toUpperCase();

    if (data.id) {
      if (!isPrimaryAdmin) {
        throw new Error('Apenas o primeiro administrador pode alterar projetos já adicionados.');
      }
      const existingProj = projects.find((p) => p.id === data.id) || null;
      const prefixConflict = projects.find(
        (p) => p.id !== data.id && p.prefix.trim().toUpperCase() === upperPrefix
      );
      if (prefixConflict) {
        throw new Error(
          `O prefixo "${upperPrefix}" já está em uso pelo projeto "${prefixConflict.name}".`
        );
      }

      const prefixChanged = existingProj && existingProj.prefix.toUpperCase() !== upperPrefix;
      if (prefixChanged) {
        const nextPrefixSnap = await getDoc(doc(db, 'project_prefixes', upperPrefix));
        bumpTelemetry({ reads: 1 });
        if (nextPrefixSnap.exists()) {
          throw new Error(`O prefixo "${upperPrefix}" já está reservado por outro projeto.`);
        }
      }

      const patch = {
        name: data.name,
        prefix: upperPrefix,
        description: data.description,
        published: data.published,
        sortOrder: data.sortOrder,
        updatedAt: serverTimestamp(),
      };
      try {
        if (prefixChanged && existingProj) {
          const batch = writeBatch(db);
          batch.update(doc(db, 'projects', data.id), patch);
          batch.set(doc(db, 'project_prefixes', upperPrefix), {
            prefix: upperPrefix,
            projectId: data.id,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
          batch.delete(doc(db, 'project_prefixes', existingProj.prefix.toUpperCase()));
          await batch.commit();
          bumpTelemetry({ writes: 2, deletes: 1, bytesWritten: computeJsonBytes(patch) });
        } else {
          await updateDoc(doc(db, 'projects', data.id), patch);
          bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${data.id}`);
      }
      return;
    }

    const prefixConflict = projects.find(
      (p) => p.prefix.trim().toUpperCase() === upperPrefix
    );
    if (prefixConflict) {
      throw new Error(
        `O prefixo "${upperPrefix}" já está em uso pelo projeto "${prefixConflict.name}".`
      );
    }

    const prefixRef = doc(db, 'project_prefixes', upperPrefix);
    const prefixSnap = await getDoc(prefixRef);
    bumpTelemetry({ reads: 1 });
    if (prefixSnap.exists()) {
      throw new Error(`O prefixo "${upperPrefix}" já está em uso por outro projeto.`);
    }

    const candidateId = makeSafeDocId(data.name);
    const existingWithId = projects.some((p) => p.id === candidateId);
    const finalId = existingWithId ? `${candidateId}-${Date.now().toString(36)}` : candidateId;
    const payload = {
      name: data.name,
      prefix: upperPrefix,
      description: data.description,
      published: data.published,
      sortOrder: data.sortOrder,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const prefixPayload = {
      prefix: upperPrefix,
      projectId: finalId,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'projects', finalId), payload);
      batch.set(prefixRef, prefixPayload);

      let totalBytes = computeJsonBytes(payload) + computeJsonBytes(prefixPayload);
      let writeCount = 2;

      if (data.autoRegisterInitialUpdate) {
        const existingCodes = new Set(updates.map((u) => u.updateCode));
        const autoCode = generateAutoUpdateId(upperPrefix, new Date(), existingCodes);
        const initialDesc = (
          data.initialUpdateDescription || `Definição de novos ID de updates "${data.name}"`
        )
          .trim()
          .slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX);

        const cleanInitialPreset = sanitizeTextForDisplay(
          data.initialUpdatePreset || '',
          BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX
        );
        const initialUpdatePayload = {
          updateCode: autoCode,
          projectId: finalId,
          projectName: data.name.slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX),
          description: initialDesc,
          category: (data.initialUpdateCategory || 'Estrutura').slice(
            0,
            BLUEPRINT_LIMITS.CATEGORY_NAME_MAX
          ),
          ...(cleanInitialPreset ? { preset: cleanInitialPreset } : {}),
          published: data.published,
          authorId: user.uid,
          authorName: getAuthorDisplayName(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        batch.set(doc(collection(db, 'updates')), initialUpdatePayload);
        totalBytes += computeJsonBytes(initialUpdatePayload);
        writeCount += 1;
      }

      await batch.commit();
      setActiveProjectId(finalId);
      bumpTelemetry({
        writes: writeCount,
        bytesWritten: totalBytes,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `projects/${finalId}`);
    }
  };

  const handleImportCsvRows = async (rows: ParsedCsvRow[]) => {
    if (!user || !isAdmin || rows.length === 0) return;

    const projectLookup = new Map<string, ProjectRecord>();
    const usedPrefixes = new Set<string>();
    for (const p of projects) {
      projectLookup.set(p.name.toLowerCase(), p);
      usedPrefixes.add(p.prefix.trim().toUpperCase());
    }

    let nextOrder = projects.length;
    let writeCount = 0;
    let totalWrittenBytes = 0;
    const authorName = getAuthorDisplayName();

    let batch = writeBatch(db);
    let batchOps = 0;
    const pendingBatches: Array<ReturnType<typeof writeBatch>> = [];

    const flushBatchIfNeeded = (neededOps: number) => {
      if (batchOps > 0 && batchOps + neededOps > 450) {
        pendingBatches.push(batch);
        batch = writeBatch(db);
        batchOps = 0;
      }
    };

    for (const row of rows) {
      const key = row.projectName.toLowerCase();
      let targetProject = projectLookup.get(key);
      const safeRowName =
        row.projectName.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX) || 'Projeto CSV';
      const neededOps = targetProject ? 1 : 3;
      flushBatchIfNeeded(neededOps);

      if (!targetProject) {
        const sanitizedPrefix = row.projectPrefix
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9._-]/g, '')
          .slice(0, BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX);
        const candidatePrefix = sanitizedPrefix || 'CSV';
        if (usedPrefixes.has(candidatePrefix)) {
          throw new Error(
            `O prefixo "${candidatePrefix}" (para "${safeRowName}") já pertence a outro projeto cadastrado. Use um prefixo exclusivo no CSV.`
          );
        }
        usedPrefixes.add(candidatePrefix);

        const newProjId = makeSafeDocId(safeRowName);
        const projRef = doc(db, 'projects', newProjId);
        const createdProj: ProjectRecord = {
          id: newProjId,
          name: safeRowName,
          prefix: candidatePrefix,
          description: '',
          published: true,
          sortOrder: nextOrder,
          createdBy: user.uid,
          createdAt: null,
          updatedAt: null,
        };
        nextOrder += 1;
        projectLookup.set(key, createdProj);
        targetProject = createdProj;

        const projWrite = {
          name: createdProj.name,
          prefix: createdProj.prefix,
          description: '',
          published: true,
          sortOrder: createdProj.sortOrder,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        const prefixWrite = {
          prefix: createdProj.prefix,
          projectId: newProjId,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        };
        batch.set(projRef, projWrite);
        batch.set(doc(db, 'project_prefixes', createdProj.prefix), prefixWrite);
        batchOps += 2;
        writeCount += 2;
        totalWrittenBytes += computeJsonBytes(projWrite) + computeJsonBytes(prefixWrite);
      }

      const safeDesc = row.description.trim().slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX) || '—';
      const safeCode =
        row.updateCode
          .trim()
          .replace(/[^A-Za-z0-9._-]/g, '')
          .slice(0, BLUEPRINT_LIMITS.UPDATE_CODE_MAX) || `${targetProject.prefix}.CSV`;
      const safeCategory =
        (row.category || 'Sistema').trim().slice(0, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX) || 'Sistema';

      const updateRef = doc(collection(db, 'updates'));
      const updateWrite = {
        updateCode: safeCode.length >= 2 ? safeCode : `${safeCode}0`,
        projectId: targetProject.id,
        projectName: targetProject.name,
        description: safeDesc,
        category: safeCategory,
        published: true,
        authorId: user.uid,
        authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(updateRef, updateWrite);
      batchOps += 1;
      writeCount += 1;
      totalWrittenBytes += computeJsonBytes(updateWrite);
    }

    if (batchOps > 0) {
      pendingBatches.push(batch);
    }

    try {
      for (const b of pendingBatches) {
        await b.commit();
      }
      bumpTelemetry({ writes: writeCount, bytesWritten: totalWrittenBytes });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'updates/batch');
    }
  };

  const handleSeedInitialData = async () => {
    setSeeding(true);
    try {
      const parsed = parseUpdatesCsv(DEFAULT_SEED_CSV);
      if (parsed.rows.length > 0) {
        await handleImportCsvRows(parsed.rows);
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleAddAdmin = async (email: string, label: string) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode autorizar novos administradores.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    const payload = {
      email: normalizedEmail,
      label,
      addedBy: user.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'admin_invites', normalizedEmail), payload);
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admin_invites/${normalizedEmail}`);
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode revogar administradores.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await deleteDoc(doc(db, 'admin_invites', normalizedEmail));
      bumpTelemetry({ deletes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_invites/${normalizedEmail}`);
    }
  };

  const handleResetAdminTotp = async (email: string, uid: string) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode resetar o 2FA de administradores.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    const batch = writeBatch(db);
    if (uid) {
      batch.delete(doc(db, 'user_totp', uid));
      batch.delete(doc(db, 'admin_totp', uid));
    }
    batch.delete(doc(db, 'admin_totp_status', normalizedEmail));
    try {
      await batch.commit();
      bumpTelemetry({ deletes: uid ? 3 : 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_totp_status/${normalizedEmail}`);
    }
  };

  const handleToggleExtension = async (extensionId: string, nextEnabled: boolean) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode ativar ou desativar extensões.');
    }

    const existing = siteExtensions.find(
      (ext) => ext.extensionId === extensionId || ext.id === extensionId
    );
    const seed = BUILTIN_EXTENSIONS_CATALOG.find((item) => item.extensionId === extensionId);
    const extRef = doc(db, 'site_extensions', extensionId);

    try {
      if (existing) {
        const patch = {
          enabled: nextEnabled,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(extRef, patch);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
      } else {
        const payload = {
          extensionId,
          name: (seed?.name || extensionId).slice(0, BLUEPRINT_LIMITS.EXTENSION_NAME_MAX),
          description: (seed?.description || '').slice(0, BLUEPRINT_LIMITS.EXTENSION_DESC_MAX),
          category: seed?.category || 'system',
          enabled: nextEnabled,
          activeTheme: seed?.defaultTheme || 'default',
          publicConfig: true,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(extRef, payload);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_extensions/${extensionId}`);
    }
  };

  const handleSelectSiteTheme = async (themeId: SiteThemeId) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode alterar o tema nas extensões.');
    }

    const existing = siteExtensions.find(
      (ext) => ext.extensionId === SITE_THEMES_EXTENSION_ID || ext.id === SITE_THEMES_EXTENSION_ID
    );
    const seed = BUILTIN_EXTENSIONS_CATALOG.find(
      (item) => item.extensionId === SITE_THEMES_EXTENSION_ID
    );
    const extRef = doc(db, 'site_extensions', SITE_THEMES_EXTENSION_ID);

    try {
      if (existing) {
        const patch = {
          activeTheme: themeId,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(extRef, patch);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
      } else {
        const payload = {
          extensionId: SITE_THEMES_EXTENSION_ID,
          name: seed?.name || 'Temas Clássicos do Site',
          description: seed?.description || '',
          category: 'themes' as const,
          enabled: themeId !== 'default',
          activeTheme: themeId,
          publicConfig: true,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(extRef, payload);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
      }
      if (desktopThemePref !== 'auto') {
        setDesktopThemePref('auto');
        setDesktopUnsaved(true);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_extensions/${SITE_THEMES_EXTENSION_ID}`);
    }
  };

  const handleSaveSiteExtension = async (payload: EditableSiteExtensionPayload) => {
    if (!user || !isPrimaryAdmin) {
      throw new Error(
        'Somente o primeiro administrador pode editar e salvar aplicações de extensão.'
      );
    }

    const cleanId = payload.extensionId.trim();
    if (!cleanId || !BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(cleanId)) {
      throw new Error('Identificador de extensão inválido.');
    }

    const existing = siteExtensions.find(
      (ext) => ext.extensionId === cleanId || ext.id === cleanId
    );
    const extRef = doc(db, 'site_extensions', cleanId);

    const sanitizedName = payload.name.trim().slice(0, BLUEPRINT_LIMITS.EXTENSION_NAME_MAX);
    const sanitizedDesc = payload.description.trim().slice(0, BLUEPRINT_LIMITS.EXTENSION_DESC_MAX);
    const validTheme: SiteThemeId = VALID_SITE_THEME_IDS.has(payload.activeTheme)
      ? payload.activeTheme
      : 'default';

    try {
      if (existing) {
        const patch = {
          name: sanitizedName,
          description: sanitizedDesc,
          category: payload.category,
          enabled: Boolean(payload.enabled),
          activeTheme: validTheme,
          publicConfig: true,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(extRef, patch);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
      } else {
        const newDoc = {
          extensionId: cleanId,
          name: sanitizedName,
          description: sanitizedDesc,
          category: payload.category,
          enabled: Boolean(payload.enabled),
          activeTheme: validTheme,
          publicConfig: true,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(extRef, newDoc);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(newDoc) });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_extensions/${cleanId}`);
    }
  };

  const handleSaveSiteSettings = async (
    nextSettings: Omit<SiteSettingsRecord, 'id' | 'updatedBy' | 'updatedAt'>
  ) => {
    if (!user || !isAdmin) return;
    if (!siteSettings && !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode inicializar as configurações globais.');
    }
    const settingsRef = doc(db, 'site_settings', GLOBAL_SETTINGS_DOC_ID);
    const payload = {
      announcementEnabled: nextSettings.announcementEnabled,
      announcementText: sanitizeTextForDisplay(
        nextSettings.announcementText,
        BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX
      ),
      readOnlyNoticeMode: nextSettings.readOnlyNoticeMode,
      defaultProjectScope: nextSettings.defaultProjectScope,
      updatesQueryLimit: Math.min(
        500,
        Math.max(50, Math.round(Number(nextSettings.updatesQueryLimit) || 200))
      ),
      strictSecurityMode: isPrimaryAdmin
        ? nextSettings.strictSecurityMode
        : siteSettings?.strictSecurityMode ?? true,
      publicConfig: true,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };

    try {
      if (siteSettings) {
        await updateDoc(settingsRef, payload);
      } else {
        await setDoc(settingsRef, payload);
      }
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_settings/${GLOBAL_SETTINGS_DOC_ID}`);
    }
  };

  const resolvedCategories = useMemo(
    () => resolveMergedCategories(firestoreCategories, updates),
    [firestoreCategories, updates]
  );

  const resolvedUpdatePresets = useMemo(
    () => mergeUpdatePresets(savedUpdatePresets),
    [savedUpdatePresets]
  );

  const visibleCategories = useMemo(
    () => resolvedCategories.filter((cat) => isAdmin || cat.published),
    [resolvedCategories, isAdmin]
  );

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    const latestByCategory = new Map<string, UpdateRecord>();
    for (const u of updates) {
      const key = (u.category || '').trim().toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
      if (!latestByCategory.has(key)) {
        latestByCategory.set(key, u);
      }
    }
    return { counts, latestByCategory };
  }, [updates]);

  const handleSaveCategory = async (payload: {
    id?: string;
    name: string;
    slug: string;
    description: string;
    color: CategoryColorToken;
    sortOrder: number;
    published: boolean;
    isSystemDefault: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const cleanName = sanitizeTextForDisplay(payload.name, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);
    const cleanDesc = sanitizeTextForDisplay(payload.description, BLUEPRINT_LIMITS.CATEGORY_DESC_MAX);
    const safeSlug = normalizeCategorySlug(payload.slug || cleanName);
    const docId = payload.id && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(payload.id) ? payload.id : safeSlug;
    const existingRecord = firestoreCategories.find((c) => c.id === docId);

    try {
      if (existingRecord) {
        const patch = {
          name: cleanName,
          slug: safeSlug,
          description: cleanDesc,
          color: payload.color,
          sortOrder: payload.sortOrder,
          published: payload.published,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'categories', docId), patch);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
      } else {
        const newDoc = {
          name: cleanName,
          slug: safeSlug,
          description: cleanDesc,
          color: payload.color,
          sortOrder: payload.sortOrder,
          published: payload.published,
          isSystemDefault: isPrimaryAdmin ? payload.isSystemDefault : false,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'categories', docId), newDoc);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(newDoc) });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `categories/${docId}`);
    }
  };

  const handleDeleteCategory = async (category: ResolvedCategoryItem) => {
    if (!user || !isAdmin || !category.persistedInFirestore || category.isSystemDefault) return;
    try {
      await deleteDoc(doc(db, 'categories', category.id));
      bumpTelemetry({ deletes: 1 });
      if (categoryFilter.toLowerCase() === category.name.trim().toLowerCase()) {
        setCategoryFilter('all');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `categories/${category.id}`);
    }
  };

  const handleSeedDefaultCategories = async () => {
    if (!user || !isPrimaryAdmin) {
      throw new Error('Somente o primeiro administrador pode sincronizar as categorias padrão do sistema.');
    }
    const batch = writeBatch(db);
    let count = 0;
    for (const seed of DEFAULT_CATEGORY_SEEDS) {
      const exists = firestoreCategories.some((c) => c.id === seed.slug || c.slug === seed.slug);
      if (!exists) {
        batch.set(doc(db, 'categories', seed.slug), {
          name: seed.name,
          slug: seed.slug,
          description: seed.description,
          color: seed.color,
          sortOrder: seed.sortOrder,
          published: true,
          isSystemDefault: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
    }
    if (count === 0) return;
    try {
      await batch.commit();
      bumpTelemetry({ writes: count });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'categories/seed');
    }
  };

  const handleQuickCreateCategory = async (payload: {
    name: string;
    color: CategoryColorToken;
    description?: string;
    published?: boolean;
  }) => {
    const cleanName = sanitizeTextForDisplay(payload.name, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);
    const safeSlug = normalizeCategorySlug(cleanName);
    await handleSaveCategory({
      name: cleanName,
      slug: safeSlug,
      description: sanitizeTextForDisplay(
        payload.description || 'Categoria criada diretamente no registro de atualizações.',
        BLUEPRINT_LIMITS.CATEGORY_DESC_MAX
      ),
      color: payload.color,
      sortOrder: resolvedCategories.length,
      published: payload.published !== false,
      isSystemDefault: false,
    });
  };

  const handleSaveUpdatePreset = async (payload: {
    name: string;
    descriptionTemplate: string;
    category: UpdateCategory;
    projectId: string;
    boxTone?: UpdatePresetRecord['boxTone'];
    boxTitle?: string;
    published: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const cleanName = sanitizeTextForDisplay(payload.name, BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX);
    const cleanTemplate = sanitizeTextForDisplay(
      payload.descriptionTemplate,
      BLUEPRINT_LIMITS.UPDATE_DESC_MAX
    );
    const cleanCat =
      sanitizeTextForDisplay(payload.category, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX) || 'Sistema';
    const safeProjectId =
      payload.projectId && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(payload.projectId)
        ? payload.projectId
        : '';
    const cleanBoxTitle = payload.boxTitle
      ? sanitizeTextForDisplay(payload.boxTitle, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX)
      : '';
    const presetId = `${makeSafeDocId(cleanName)}-${Date.now().toString(36)}`;
    const record = {
      name: cleanName,
      descriptionTemplate: cleanTemplate,
      category: cleanCat,
      projectId: safeProjectId,
      ...(payload.boxTone ? { boxTone: payload.boxTone } : {}),
      ...(cleanBoxTitle ? { boxTitle: cleanBoxTitle } : {}),
      published: payload.published,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'update_presets', presetId), record);
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(record) });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `update_presets/${presetId}`);
    }
  };

  const handleDeleteUpdatePreset = async (id: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'update_presets', id));
      bumpTelemetry({ deletes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `update_presets/${id}`);
    }
  };

  const handleSaveEcosystemPage = async (payload: {
    shareUid: string;
    title: string;
    subtitle: string;
    motto: string;
    bodyFormatted: string;
    featuredProjectIds: string[];
    includeLiveMetrics: boolean;
    published: boolean;
    isNew: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const cleanUid = payload.shareUid.trim();
    if (!cleanUid || !BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(cleanUid)) {
      throw new Error('Identificador UID inválido.');
    }

    const cleanFeatured = payload.featuredProjectIds
      .filter((id) => BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(id))
      .slice(0, BLUEPRINT_LIMITS.ECOSYSTEM_FEATURED_MAX);

    const ref = doc(db, 'ecosystem_pages', cleanUid);
    if (payload.isNew) {
      const existingSnap = await getDoc(ref);
      bumpTelemetry({ reads: 1 });
      if (existingSnap.exists()) {
        throw new Error(`Já existe uma página registrada com o UID "${cleanUid}".`);
      }
      const record = {
        shareUid: cleanUid,
        title: sanitizeTextForDisplay(payload.title, BLUEPRINT_LIMITS.ECOSYSTEM_TITLE_MAX),
        subtitle: sanitizeTextForDisplay(
          payload.subtitle,
          BLUEPRINT_LIMITS.ECOSYSTEM_SUBTITLE_MAX
        ),
        motto: sanitizeTextForDisplay(payload.motto, BLUEPRINT_LIMITS.ECOSYSTEM_MOTTO_MAX),
        bodyFormatted: sanitizeFormattedLongText(
          payload.bodyFormatted,
          BLUEPRINT_LIMITS.ECOSYSTEM_BODY_MAX
        ),
        featuredProjectIds: cleanFeatured,
        includeLiveMetrics: payload.includeLiveMetrics,
        published: payload.published,
        authorId: user.uid,
        authorName: getAuthorDisplayName(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, record);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(record) });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `ecosystem_pages/${cleanUid}`);
      }
    } else {
      const patch = {
        title: sanitizeTextForDisplay(payload.title, BLUEPRINT_LIMITS.ECOSYSTEM_TITLE_MAX),
        subtitle: sanitizeTextForDisplay(
          payload.subtitle,
          BLUEPRINT_LIMITS.ECOSYSTEM_SUBTITLE_MAX
        ),
        motto: sanitizeTextForDisplay(payload.motto, BLUEPRINT_LIMITS.ECOSYSTEM_MOTTO_MAX),
        bodyFormatted: sanitizeFormattedLongText(
          payload.bodyFormatted,
          BLUEPRINT_LIMITS.ECOSYSTEM_BODY_MAX
        ),
        featuredProjectIds: cleanFeatured,
        includeLiveMetrics: payload.includeLiveMetrics,
        published: payload.published,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(ref, patch);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(patch) });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `ecosystem_pages/${cleanUid}`);
      }
    }
  };

  const handleDeleteEcosystemPage = async (shareUid: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'ecosystem_pages', shareUid));
      bumpTelemetry({ deletes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ecosystem_pages/${shareUid}`);
    }
  };

  const handleSaveDesktopWorkspace = useCallback(
    async (
      overrideShortcuts?: DesktopShortcutItem[],
      overrideWallpaperId?: DesktopWallpaperId,
      overrideThemePref?: DesktopThemePreference
    ) => {
      if (!canAccessPortal || !user || !user.emailVerified) {
        setDesktopUnsaved(false);
        return;
      }

      const cleanShortcuts = sanitizeDesktopShortcutList(overrideShortcuts ?? desktopShortcuts);
      const cleanWallpaper =
        overrideWallpaperId && isValidWallpaperId(overrideWallpaperId)
          ? overrideWallpaperId
          : desktopWallpaperId;
      const cleanThemePref =
        overrideThemePref && isValidDesktopThemePref(overrideThemePref)
          ? overrideThemePref
          : desktopThemePref;

      setDesktopSaving(true);
      const payload = {
        uid: user.uid,
        shortcuts: cleanShortcuts,
        wallpaperId: cleanWallpaper,
        themeId: cleanThemePref,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'desktop', user.uid), payload);
        bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
        setDesktopUnsaved(false);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `desktop/${user.uid}`);
      } finally {
        setDesktopSaving(false);
      }
    },
    [canAccessPortal, desktopShortcuts, desktopWallpaperId, desktopThemePref, user, bumpTelemetry]
  );

  const handleChangeDesktopState = useCallback(
    (
      nextShortcuts: DesktopShortcutItem[],
      nextWallpaperId?: DesktopWallpaperId,
      nextThemePref?: DesktopThemePreference
    ) => {
      if (!canAccessPortal || !user || !user.emailVerified) {
        return;
      }
      const cleanShortcuts = sanitizeDesktopShortcutList(nextShortcuts);
      const cleanWallpaper =
        nextWallpaperId && isValidWallpaperId(nextWallpaperId)
          ? nextWallpaperId
          : desktopWallpaperId;
      const cleanThemePref =
        nextThemePref && isValidDesktopThemePref(nextThemePref)
          ? nextThemePref
          : desktopThemePref;
      setDesktopShortcuts(cleanShortcuts);
      if (nextWallpaperId && isValidWallpaperId(nextWallpaperId)) {
        setDesktopWallpaperId(cleanWallpaper);
      }
      if (nextThemePref && isValidDesktopThemePref(nextThemePref)) {
        setDesktopThemePref(cleanThemePref);
      }
      setDesktopUnsaved(true);
    },
    [canAccessPortal, desktopWallpaperId, desktopThemePref, user]
  );

  const handleSelectDesktopTheme = useCallback(
    (nextPref: DesktopThemePreference) => {
      if (!canAccessPortal || !user || !user.emailVerified) {
        return;
      }
      const cleanPref = isValidDesktopThemePref(nextPref) ? nextPref : 'auto';
      setDesktopThemePref(cleanPref);
      setDesktopUnsaved(true);
    },
    [canAccessPortal, user]
  );

  const handleResetDesktopDefaults = useCallback(() => {
    handleChangeDesktopState(DEFAULT_DESKTOP_SHORTCUTS, 'default', 'auto');
  }, [handleChangeDesktopState]);

  useEffect(() => {
    if (!desktopUnsaved || !canAccessPortal || !user) return;
    const timer = window.setTimeout(() => {
      void handleSaveDesktopWorkspace();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [desktopUnsaved, canAccessPortal, user, handleSaveDesktopWorkspace]);

  const handleCompleteTotpEnrollment = async (secret: string) => {
    if (!user || !totpGate) return;
    const emailLower = totpGate.email;
    const batch = writeBatch(db);
    batch.set(doc(db, 'user_totp', user.uid), {
      uid: user.uid,
      email: emailLower,
      secret,
      enabled: true,
      enrolledAt: serverTimestamp(),
      lastVerifiedAt: serverTimestamp(),
    });
    let writeCount = 1;

    if (totpGate.isInvitedAdmin) {
      batch.set(doc(db, 'admin_totp', user.uid), {
        uid: user.uid,
        email: emailLower,
        secret,
        enabled: true,
        enrolledAt: serverTimestamp(),
        lastVerifiedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admin_totp_status', emailLower), {
        email: emailLower,
        uid: user.uid,
        enabled: true,
        enrolledAt: serverTimestamp(),
        lastVerifiedAt: serverTimestamp(),
      });
      writeCount += 2;
    }

    try {
      await batch.commit();
      const nowTs = Date.now();
      lastUserActivityAtRef.current = nowTs;
      lastSavedActivityTsRef.current = nowTs;
      windowHiddenSinceRef.current = null;
      sessionStorage.setItem('totp_verified_uid', user.uid);
      sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowTs));
      verifiedTotpContextRef.current = {
        email: emailLower,
        secret,
        isAdminCandidate: totpGate.isAdminCandidate,
        isInvitedAdmin: totpGate.isInvitedAdmin,
        hasUserTotpDoc: true,
      };
      setBotLockNotice(null);
      setIsAdmin(totpGate.isAdminCandidate);
      setTotpVerified(true);
      setTotpGate(null);
      bumpTelemetry({ writes: writeCount });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `user_totp/${user.uid}`);
    }
  };

  const handleCompleteTotpVerification = async () => {
    if (!user || !totpGate) return;
    const emailLower = totpGate.email;
    const batch = writeBatch(db);
    const userTotpRef = doc(db, 'user_totp', user.uid);

    if (totpGate.hasUserTotpDoc) {
      batch.update(userTotpRef, {
        lastVerifiedAt: serverTimestamp(),
      });
    } else if (totpGate.secret) {
      batch.set(userTotpRef, {
        uid: user.uid,
        email: emailLower,
        secret: totpGate.secret,
        enabled: true,
        enrolledAt: serverTimestamp(),
        lastVerifiedAt: serverTimestamp(),
      });
    }

    let readCount = 0;
    let writeCount = 1;

    if (totpGate.isInvitedAdmin) {
      const adminTotpRef = doc(db, 'admin_totp', user.uid);
      const adminTotpSnap = await getDoc(adminTotpRef);
      readCount += 1;
      if (adminTotpSnap.exists()) {
        batch.update(adminTotpRef, {
          lastVerifiedAt: serverTimestamp(),
        });
      } else if (totpGate.secret) {
        batch.set(adminTotpRef, {
          uid: user.uid,
          email: emailLower,
          secret: totpGate.secret,
          enabled: true,
          enrolledAt: serverTimestamp(),
          lastVerifiedAt: serverTimestamp(),
        });
      }
      const statusRef = doc(db, 'admin_totp_status', emailLower);
      const statusSnap = await getDoc(statusRef);
      readCount += 1;
      if (statusSnap.exists()) {
        batch.update(statusRef, {
          lastVerifiedAt: serverTimestamp(),
        });
      } else {
        batch.set(statusRef, {
          email: emailLower,
          uid: user.uid,
          enabled: true,
          enrolledAt: serverTimestamp(),
          lastVerifiedAt: serverTimestamp(),
        });
      }
      writeCount += 2;
    }

    try {
      await batch.commit();
      const nowTs = Date.now();
      lastUserActivityAtRef.current = nowTs;
      lastSavedActivityTsRef.current = nowTs;
      windowHiddenSinceRef.current = null;
      sessionStorage.setItem('totp_verified_uid', user.uid);
      sessionStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowTs));
      verifiedTotpContextRef.current = {
        email: emailLower,
        secret: totpGate.secret || verifiedTotpContextRef.current?.secret || '',
        isAdminCandidate: totpGate.isAdminCandidate,
        isInvitedAdmin: totpGate.isInvitedAdmin,
        hasUserTotpDoc: true,
      };
      setBotLockNotice(null);
      setIsAdmin(totpGate.isAdminCandidate);
      setTotpVerified(true);
      setTotpGate(null);
      bumpTelemetry({ reads: readCount, writes: writeCount });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `user_totp/${user.uid}`);
    }
  };

  const handleSaveJsonFile = async (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const stripUndefinedDeep = (value: unknown): unknown => {
      if (value === undefined) return undefined;
      if (value === null || typeof value !== 'object') return value;
      if (Array.isArray(value)) {
        return value.map((item) => (item === undefined ? null : stripUndefinedDeep(item)));
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefinedDeep(v);
        }
      }
      return out;
    };

    const sanitizedPayload = stripUndefinedDeep(data.payload) as Record<string, unknown>;
    if (Object.keys(sanitizedPayload).length > 100) {
      throw new Error(
        'O objeto JSON possui mais de 100 chaves no nível principal. Agrupe os dados antes de gravar.'
      );
    }
    const sanitizedSizeBytes = Math.round(computeJsonBytes(sanitizedPayload));
    if (sanitizedSizeBytes > BLUEPRINT_LIMITS.JSON_MAX_BYTES) {
      throw new Error('O arquivo JSON excede o limite de 900 KB por documento no Firestore.');
    }
    const safeFileName =
      data.fileName
        .trim()
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/\.{2,}/g, '.')
        .slice(0, BLUEPRINT_LIMITS.JSON_FILE_NAME_MAX) || 'arquivo.json';
    const safeFolder =
      data.folder
        .trim()
        .replace(/\.{2,}/g, '.')
        .replace(/[<>:"|?*\\]/g, '')
        .slice(0, BLUEPRINT_LIMITS.JSON_FOLDER_MAX) || 'geral';
    const safeDescription = data.description.trim().slice(0, BLUEPRINT_LIMITS.JSON_DESC_MAX);
    const docId = `${makeSafeDocId(safeFileName)}-${Date.now().toString(36)}`;
    const record = {
      fileName: safeFileName,
      folder: safeFolder,
      description: safeDescription,
      payload: sanitizedPayload,
      sizeBytes: sanitizedSizeBytes,
      published: data.published,
      uploadedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'json_files', docId), record);
      bumpTelemetry({ writes: 1, bytesWritten: sanitizedSizeBytes });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `json_files/${docId}`);
    }
  };

  const handleDeleteManagedDocument = async (collectionName: ManagedCollectionName, docId: string) => {
    if (!user || !isAdmin) return;
    if (
      (collectionName === 'projects' ||
        collectionName === 'admin_invites' ||
        collectionName === 'usage_logs') &&
      !isPrimaryAdmin
    ) {
      throw new Error('Apenas o primeiro administrador pode excluir registros desta coleção.');
    }
    try {
      if (collectionName === 'projects') {
        const proj = projects.find((p) => p.id === docId);
        const batch = writeBatch(db);
        batch.delete(doc(db, 'projects', docId));
        if (proj?.prefix) {
          batch.delete(doc(db, 'project_prefixes', proj.prefix.toUpperCase()));
        }
        await batch.commit();
        bumpTelemetry({ deletes: proj?.prefix ? 2 : 1 });
      } else {
        await deleteDoc(doc(db, collectionName, docId));
        bumpTelemetry({ deletes: 1 });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${docId}`);
    }
  };

  const handleSyncUsageToFirestore = async () => {
    if (!user || !isAdmin) return;
    setSyncingUsage(true);
    const dateKey = telemetry.dateKey;
    const logRef = doc(db, 'usage_logs', dateKey);
    const toSafeInt = (value: unknown): number =>
      Math.max(0, Math.min(1_000_000_000, Math.round(Number(value) || 0)));
    try {
      const existingSnap = await getDoc(logRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        await updateDoc(logRef, {
          reads: Math.max(toSafeInt(existingData.reads), toSafeInt(telemetry.reads)),
          writes: Math.min(
            1_000_000_000,
            Math.max(toSafeInt(existingData.writes), toSafeInt(telemetry.writes)) + 1
          ),
          deletes: Math.max(toSafeInt(existingData.deletes), toSafeInt(telemetry.deletes)),
          realtimePushes: Math.max(
            toSafeInt(existingData.realtimePushes),
            toSafeInt(telemetry.realtimePushes)
          ),
          bytesWritten: Math.max(
            toSafeInt(existingData.bytesWritten),
            toSafeInt(telemetry.bytesWritten)
          ),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(logRef, {
          dateKey,
          reads: Math.min(1_000_000_000, toSafeInt(telemetry.reads) + 1),
          writes: Math.min(1_000_000_000, toSafeInt(telemetry.writes) + 1),
          deletes: toSafeInt(telemetry.deletes),
          realtimePushes: toSafeInt(telemetry.realtimePushes),
          bytesWritten: toSafeInt(telemetry.bytesWritten),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
      bumpTelemetry({ reads: 1, writes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `usage_logs/${dateKey}`);
    } finally {
      setSyncingUsage(false);
    }
  };

  const handleResetSessionTelemetry = () => {
    const fresh: SessionTelemetry = {
      dateKey: getTodayDateKey(),
      reads: 0,
      writes: 0,
      deletes: 0,
      realtimePushes: 0,
      bytesRead: 0,
      bytesWritten: 0,
    };
    saveDailySessionTelemetry(fresh);
    setTelemetry(fresh);
  };

  const handleExportCsv = () => {
    const csvContent = exportUpdatesToCsv(projects, filteredUpdates, true);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'central_updates.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePromoteCommitToUpdate = async (commit: GitHubCommitEntry) => {
    if (!user || !isAdmin) return;
    const matchedProj = projects.find(
      (p) => p.name.toLowerCase() === commit.repoName.toLowerCase()
    );
    const usedPrefixes = new Set(projects.map((p) => p.prefix.trim().toUpperCase()));
    let safePrefix = matchedProj?.prefix || '';
    if (!matchedProj) {
      const basePrefix =
        commit.repoName
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 6) || 'GH';
      safePrefix = basePrefix.slice(0, BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX);
      let suffixNum = 2;
      while (usedPrefixes.has(safePrefix)) {
        const suffixStr = String(suffixNum);
        safePrefix = `${basePrefix.slice(0, BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX - suffixStr.length)}${suffixStr}`;
        suffixNum += 1;
      }
    }
    const projectId = matchedProj?.id || makeSafeDocId(commit.repoName);
    const projectName = (matchedProj?.name || commit.repoName).slice(
      0,
      BLUEPRINT_LIMITS.PROJECT_NAME_MAX
    );

    const headlineLower = commit.headline.toLowerCase();
    let category: UpdateCategory = 'Sistema';
    if (headlineLower.startsWith('fix') || headlineLower.includes('corri')) {
      category = 'Correção';
    } else if (headlineLower.startsWith('feat') || headlineLower.includes('add')) {
      category = 'Conteúdo';
    } else if (headlineLower.startsWith('refactor') || headlineLower.startsWith('chore')) {
      category = 'Estrutura';
    }

    const existingCodes = new Set(updates.map((u) => u.updateCode));
    const updateCode = generateAutoUpdateId(safePrefix, new Date(), existingCodes);
    const description = `[${commit.branch || 'main'}] ${commit.headline} (${commit.authorName})`.slice(
      0,
      BLUEPRINT_LIMITS.UPDATE_DESC_MAX
    );

    const batch = writeBatch(db);
    let writeCount = 0;
    let writtenBytes = 0;

    if (!matchedProj) {
      const projPayload = {
        name: projectName,
        prefix: safePrefix,
        description: `Repositório GitHub WazzimaGiygg/${commit.repoName}`.slice(
          0,
          BLUEPRINT_LIMITS.PROJECT_DESC_MAX
        ),
        published: true,
        sortOrder: projects.length,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const prefixPayload = {
        prefix: safePrefix,
        projectId,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      };
      batch.set(doc(db, 'projects', projectId), projPayload);
      batch.set(doc(db, 'project_prefixes', safePrefix), prefixPayload);
      writeCount += 2;
      writtenBytes += computeJsonBytes(projPayload) + computeJsonBytes(prefixPayload);
    }

    const updatePayload = {
      updateCode,
      projectId,
      projectName,
      description,
      category,
      published: true,
      authorId: user.uid,
      authorName: getAuthorDisplayName(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(collection(db, 'updates')), updatePayload);
    writeCount += 1;
    writtenBytes += computeJsonBytes(updatePayload);

    try {
      await batch.commit();
      bumpTelemetry({ writes: writeCount, bytesWritten: writtenBytes });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'updates/commit');
    }
  };

  const projectSummaryRows = useMemo(() => {
    return projects.map((p) => {
      const projUpdates = updates.filter((u) => u.projectId === p.id);
      const latest = projUpdates[0];
      const activityDates: (Date | null)[] = [
        p.createdAt ? p.createdAt.toDate() : null,
        p.updatedAt ? p.updatedAt.toDate() : null,
        ...projUpdates.flatMap((u) => [
          u.createdAt ? u.createdAt.toDate() : null,
          u.updatedAt ? u.updatedAt.toDate() : null,
        ]),
      ];
      let lastActivityDate: Date | null = null;
      for (const d of activityDates) {
        if (d && (!lastActivityDate || d.getTime() > lastActivityDate.getTime())) {
          lastActivityDate = d;
        }
      }
      return {
        project: p,
        count: projUpdates.length,
        latestCode: latest?.updateCode || '—',
        latestDesc: latest?.description || 'Sem registros publicados ainda.',
        activityDates,
        lastActivityDate,
      };
    });
  }, [projects, updates]);

  const currentDateProjectIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of projectSummaryRows) {
      if (matchesCurrentDateScope(row.activityDates, 'today', currentDateKey)) {
        ids.add(row.project.id);
      }
    }
    return ids;
  }, [projectSummaryRows, currentDateKey]);

  const visibleProjectSummaryRows = useMemo(() => {
    return projectSummaryRows.filter((row) =>
      matchesCurrentDateScope(row.activityDates, projectDateScope, currentDateKey)
    );
  }, [projectSummaryRows, projectDateScope, currentDateKey]);

  const currentDatePt = formatIsoDatePt(currentDateKey);
  const currentDayMonthPt = currentDatePt.slice(0, 5);

  const renderDesktopAppWindow = (appId: DesktopInternalAppId): React.ReactNode => {
    switch (appId) {
      case 'daily':
        return (
          <DailyReportView
            projects={projects}
            updates={updates}
            categories={visibleCategories}
            updatePresets={resolvedUpdatePresets}
            isAdmin={isAdmin}
            onOpenInsertUpdate={() => {
              requestOpenDesktopApp('sheet');
              setShowQuickInsert(true);
            }}
            onOpenPdfModal={() => setPdfModalOpen(true)}
          />
        );
      case 'ecosystem':
        return (
          <EcosystemPageView
            pages={ecosystemPages}
            activeShareUid={activeEcosystemShareUid}
            sharedEditionFetchStatus={targetedEcosystemStatus}
            resolvedSharedEdition={targetedEcosystemPage}
            projects={projects}
            updates={updates}
            categories={visibleCategories}
            isAdmin={isAdmin}
            currentAuthorName={getAuthorDisplayName()}
            onSelectShareUid={(uid) => setActiveEcosystemShareUid(uid)}
            onSaveEcosystemPage={handleSaveEcosystemPage}
            onDeleteEcosystemPage={handleDeleteEcosystemPage}
            onNavigateToProject={(projectId) => {
              setActiveProjectId(projectId);
              requestOpenDesktopApp('sheet');
            }}
            onNavigateToSheet={() => {
              requestOpenDesktopApp('sheet');
            }}
            onOpenPrivacyModal={(tab) => setPrivacyModalState({ open: true, tab })}
            externalCreateTrigger={ecosystemCreateTrigger}
          />
        );
      case 'commits':
        return (
          <GitHubCommitsMonitor
            isAdmin={isAdmin}
            onPromoteCommitToUpdate={handlePromoteCommitToUpdate}
            externalRefreshTrigger={commitsRefreshTrigger}
          />
        );
      case 'users':
        return (
          <UnifiedUsersManager
            isAdmin={isAdmin}
            currentActor={
              user && isAdmin
                ? {
                    uid: user.uid,
                    name: getAuthorDisplayName(),
                    email: user.email || '',
                  }
                : null
            }
            onRecordTelemetry={bumpTelemetry}
            onSignIn={() => void handleSignIn()}
            externalCreateTrigger={usersCreateTrigger}
          />
        );
      case 'firebase':
        return (
          <DatabaseManagementPanel
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            projects={projects}
            updates={updates}
            jsonFiles={jsonFiles}
            adminInvites={adminInvites}
            usageLogs={usageLogs}
            telemetry={telemetry}
            browserMemory={browserMemory}
            onRefreshMemory={() => setBrowserMemory(readBrowserMemory())}
            onSyncUsageToFirestore={handleSyncUsageToFirestore}
            onResetSessionTelemetry={handleResetSessionTelemetry}
            onOpenJsonUpload={() => setJsonUploadOpen(true)}
            onDeleteDocument={handleDeleteManagedDocument}
            onRecordTelemetry={bumpTelemetry}
            onImportJsonToLocalStore={handleSaveJsonFile}
            onOpenFileExplorer={() => requestOpenDesktopApp('files')}
            syncingUsage={syncingUsage}
            onSignIn={() => void handleSignIn()}
          />
        );
      case 'files':
        return (
          <FileExplorerWindowContent
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            projects={projects}
            updates={updates}
            jsonFiles={jsonFiles}
            adminInvites={adminInvites}
            usageLogs={usageLogs}
            siteExtensions={siteExtensions}
            ecosystemPages={ecosystemPages}
            activeThemeId={effectiveDesktopThemeId}
            initialLocation="root"
            onOpenJsonUpload={() => setJsonUploadOpen(true)}
            onDeleteDocument={handleDeleteManagedDocument}
            onSaveSiteExtension={handleSaveSiteExtension}
            onOpenDatabasePanel={() => requestOpenDesktopApp('firebase')}
            onOpenEcosystemApp={() => requestOpenDesktopApp('ecosystem')}
            onOpenHelpApp={() => requestOpenDesktopApp('help')}
            onOpenWordEditor={openWordEditor}
            onOpenPaintEditor={openPaintEditor}
            onOpenDesktopApp={(targetApp) => requestOpenDesktopApp(targetApp)}
          />
        );
      case 'repos':
        return (
          <FileExplorerWindowContent
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            projects={projects}
            updates={updates}
            jsonFiles={jsonFiles}
            adminInvites={adminInvites}
            usageLogs={usageLogs}
            siteExtensions={siteExtensions}
            ecosystemPages={ecosystemPages}
            activeThemeId={effectiveDesktopThemeId}
            initialLocation="network"
            onOpenJsonUpload={() => setJsonUploadOpen(true)}
            onDeleteDocument={handleDeleteManagedDocument}
            onSaveSiteExtension={handleSaveSiteExtension}
            onOpenDatabasePanel={() => requestOpenDesktopApp('firebase')}
            onOpenEcosystemApp={() => requestOpenDesktopApp('ecosystem')}
            onOpenHelpApp={() => requestOpenDesktopApp('help')}
            onOpenWordEditor={openWordEditor}
            onOpenPaintEditor={openPaintEditor}
            onOpenDesktopApp={(targetApp) => requestOpenDesktopApp(targetApp)}
          />
        );
      case 'sistema':
        return (
          <FileExplorerWindowContent
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            projects={projects}
            updates={updates}
            jsonFiles={jsonFiles}
            adminInvites={adminInvites}
            usageLogs={usageLogs}
            siteExtensions={siteExtensions}
            ecosystemPages={ecosystemPages}
            activeThemeId={effectiveDesktopThemeId}
            initialLocation="sistema"
            onOpenJsonUpload={() => setJsonUploadOpen(true)}
            onDeleteDocument={handleDeleteManagedDocument}
            onSaveSiteExtension={handleSaveSiteExtension}
            onOpenDatabasePanel={() => requestOpenDesktopApp('firebase')}
            onOpenEcosystemApp={() => requestOpenDesktopApp('ecosystem')}
            onOpenHelpApp={() => requestOpenDesktopApp('help')}
            onOpenWordEditor={openWordEditor}
            onOpenPaintEditor={openPaintEditor}
            onOpenDesktopApp={(targetApp) => requestOpenDesktopApp(targetApp)}
          />
        );
      case 'apps':
        return (
          <AppsFolderWindowContent
            jsonFiles={jsonFiles}
            onOpenApp={(targetApp, maximized) => requestOpenDesktopApp(targetApp, maximized)}
            onOpenWordWithDocument={openWordEditor}
            onOpenPaintWithProject={openPaintEditor}
          />
        );
      case 'word':
        return (
          <WordEditorWindowContent
            isAdmin={isAdmin}
            authorName={getAuthorDisplayName()}
            jsonFiles={jsonFiles}
            incomingDocumentSignal={pendingWordDocumentSignal}
            onSaveJsonFile={isAdmin ? handleSaveJsonFile : undefined}
          />
        );
      case 'calc':
        return <LibreCalcWindowContent />;
      case 'impress':
        return <LibreImpressWindowContent />;
      case 'draw':
        return <LibreDrawWindowContent />;
      case 'math':
        return <LibreMathWindowContent />;
      case 'paint':
        return (
          <PaintEditorWindowContent
            isAdmin={isAdmin}
            authorName={getAuthorDisplayName()}
            jsonFiles={jsonFiles}
            incomingProjectSignal={pendingPaintProjectSignal}
            onSaveJsonFile={isAdmin ? handleSaveJsonFile : undefined}
          />
        );
      case 'minesweeper':
        return <MinesweeperWindowContent />;
      case 'help':
        return (
          <HelpWindowContent
            onOpenApp={(targetApp) => requestOpenDesktopApp(targetApp)}
            onOpenPrivacyModal={(tab) => setPrivacyModalState({ open: true, tab })}
            onReplayThemeIntro={() => handleReplayThemeIntro()}
          />
        );
      case 'sheet':
      default:
        return (
          <SpreadsheetWindowContent
            projects={projects}
            updates={updates}
            filteredUpdates={filteredUpdates}
            visibleCategories={visibleCategories}
            resolvedUpdatePresets={resolvedUpdatePresets}
            categoryStats={categoryStats}
            visibleProjectSummaryRows={visibleProjectSummaryRows}
            dataLoading={dataLoading}
            isAdmin={isAdmin}
            isPrimaryAdmin={isPrimaryAdmin}
            userEmail={user?.email || null}
            activeProjectId={activeProjectId}
            onSelectProject={setActiveProjectId}
            currentDateProjectIds={currentDateProjectIds}
            currentDayMonthPt={currentDayMonthPt}
            currentDatePt={currentDatePt}
            currentDateKey={currentDateKey}
            projectDateScope={projectDateScope}
            onSelectProjectDateScope={(scope, userInitiated) => {
              if (userInitiated) {
                userSelectedProjectScopeRef.current = true;
              }
              setProjectDateScope(scope);
            }}
            mobileOptimized={mobileExtensionEnabled}
            searchQuery={searchQuery}
            onChangeSearchQuery={setSearchQuery}
            categoryFilter={categoryFilter}
            onChangeCategoryFilter={setCategoryFilter}
            dateFilter={dateFilter}
            onChangeDateFilter={setDateFilter}
            availableUpdateYears={availableUpdateYears}
            sortField={sortField}
            sortDirection={sortDirection}
            onToggleSort={handleToggleSort}
            showQuickInsert={showQuickInsert}
            onToggleQuickInsert={setShowQuickInsert}
            onCreateUpdate={handleCreateUpdate}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
            onSaveUpdatePreset={handleSaveUpdatePreset}
            onDeleteUpdatePreset={handleDeleteUpdatePreset}
            onQuickCreateCategory={handleQuickCreateCategory}
            onOpenNewProject={() => setProjectModalState({ open: true, project: null })}
            onEditProject={(proj) => {
              if (isPrimaryAdmin) {
                setProjectModalState({ open: true, project: proj });
              }
            }}
            onSeedInitialData={handleSeedInitialData}
            seeding={seeding}
            recentlyArrivedIds={recentlyArrivedIds}
            onResetFilters={() => {
              setActiveProjectId('all');
              setSearchQuery('');
              setCategoryFilter('all');
              setDateFilter((prev) => ({ ...prev, mode: 'all' }));
            }}
            onOpenDailyReport={() => requestOpenDesktopApp('daily')}
            onOpenPdfModal={() => setPdfModalOpen(true)}
            onExportCsv={handleExportCsv}
            onOpenCsvModal={() => setCsvModalOpen(true)}
            onOpenCategoryModal={() => setCategoryModalOpen(true)}
            onOpenAdminModal={() => setAdminModalOpen(true)}
            onOpenSettingsModal={() => setSettingsModalOpen(true)}
            onSignOut={() => void handleSignOut()}
          />
        );
    }
  };

  if (!trackingProtection.allowed) {
    const isTorOrAnonymizerBlock =
      trackingProtection.layer === 'tor-anonymizer-ua-shield' ||
      trackingProtection.layer === 'tor-browser-fingerprint-shield' ||
      trackingProtection.layer === 'tor-exit-node-ip-shield' ||
      trackingProtection.layer === 'darkweb-origin-shield' ||
      trackingProtection.layer === 'darkweb-referrer-shield' ||
      trackingProtection.layer === 'ancestor-darkweb-shield';

    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <section
          role="alert"
          className="max-w-lg w-full bg-slate-900 border border-rose-500/40 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3 text-rose-400">
            <ShieldCheck className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-bold tracking-tight">
              {trackingProtection.layer === 'iframe-ancestors-shield'
                ? 'Acesso Restrito · Iframe Não Autorizado'
                : isTorOrAnonymizerBlock
                ? 'Acesso Restrito · Navegador Tor ou Rede Anônima Bloqueada'
                : 'Acesso Restrito · Proteção Anti-Rastreio'}
            </h1>
          </div>
          <p className="text-sm font-mono text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
            {CHRONUS_DENIED_MESSAGE}
          </p>
          {trackingProtection.reason && (
            <p className="text-xs text-slate-300 leading-relaxed">{trackingProtection.reason}</p>
          )}
          {isTorOrAnonymizerBlock && (
            <p className="text-xs text-slate-400 leading-relaxed">
              O acesso via Tor Browser, Mullvad Browser, Tails, redes .onion/I2P ou nós de saída anônimos é bloqueado. Utilize um navegador Desktop padrão.
            </p>
          )}
          {trackingProtection.layer && (
            <p className="text-[11px] font-mono text-slate-400">
              Camada acionada: {trackingProtection.layer}
            </p>
          )}
        </section>
      </main>
    );
  }

  if (mobileBlock.blocked) {
    return (
      <BlueScreenOfDeath
        variant="mobile-restriction"
        mobileBlock={mobileBlock}
        onRetryDeviceCheck={() => setMobileBlock(detectMobileClient())}
        onReload={() => window.location.reload()}
      />
    );
  }

  const refreshBrowserGate = () => {
    const next = evaluateBrowserCompatibility();
    setBrowserGate(next);
    void detectBraveBrowserAsync().then((isBrave) => {
      if (isBrave) {
        setBrowserGate(evaluateBrowserCompatibility({ forceBraveDetected: true }));
      }
    });
  };

  if (!browserGate.allowed) {
    return (
      <BlueScreenOfDeath
        variant="browser-restriction"
        browserGate={browserGate}
        onRetryBrowserCheck={refreshBrowserGate}
        onReload={() => window.location.reload()}
      />
    );
  }

  const needsChromiumWarningConfirmation =
    browserGate.requiresWarning && chromiumCompatAckBrowser !== browserGate.browserName;

  if (needsChromiumWarningConfirmation) {
    return (
      <ChromiumCompatibilityGate
        browserGate={browserGate}
        onAcknowledge={() => {
          try {
            window.sessionStorage.setItem(
              CHROMIUM_COMPAT_ACK_STORAGE_KEY,
              browserGate.browserName
            );
          } catch {
            // Ignora indisponibilidade de sessionStorage
          }
          setChromiumCompatAckBrowser(browserGate.browserName);
        }}
        onRetryBrowserCheck={refreshBrowserGate}
      />
    );
  }

  if (!authReady) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <section
          role="status"
          className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-3 text-emerald-400">
            <RefreshCw className="w-5 h-5 shrink-0 animate-spin" />
            <h1 className="text-lg font-bold tracking-tight text-white">
              Verificando sessão Google
            </h1>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Validando suas credenciais antes de carregar o ambiente de trabalho.
          </p>
        </section>
      </main>
    );
  }

  if (!isGoogleAuthenticated || !totpVerified || totpGate) {
    if (isGoogleAuthenticated && totpGate) {
      return (
        <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <TotpAuthModal
            embedded
            mode={totpGate.mode}
            email={totpGate.email}
            existingSecret={totpGate.secret}
            lockNotice={botLockNotice}
            onCompleteEnrollment={handleCompleteTotpEnrollment}
            onCompleteVerification={handleCompleteTotpVerification}
            onSignOut={handleSignOut}
          />
        </main>
      );
    }

    if (isGoogleAuthenticated && !totpVerified) {
      return (
        <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <section
            role="alert"
            className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 space-y-5 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-rose-400">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold tracking-tight text-white">
                Verificação Google Autenticador pendente
              </h1>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              {authMessage ||
                'É obrigatório concluir a validação de 6 dígitos no Google Autenticador antes de acessar o site.'}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 rounded-lg hover:bg-emerald-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </section>
        </main>
      );
    }

    const unverifiedAccount = Boolean(user && !user.emailVerified);
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <section className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 space-y-6 shadow-2xl">
          <div className="space-y-2">
            <p className="text-xs font-medium text-emerald-400">
              Central de Updates · WazzimaGiygg
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Login obrigatório em 2 etapas
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Entre com sua conta Google verificada e confirme o código de 6 dígitos do{' '}
              <strong className="text-white">Google Autenticador</strong> para acessar o ambiente
              Desktop, relatórios e páginas do ecossistema.
            </p>
          </div>

          {browserGate.requiresWarning && (
            <div
              role="status"
              className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-200 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-100">
                  Aviso de Compatibilidade ({browserGate.browserName})
                </p>
                <p className="text-[11px] text-amber-200/90 mt-0.5">
                  Navegador baseado em Chromium em modo assistido. Recomendado usar o Google Chrome oficial.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-slate-800/80 px-3 py-2 text-white font-semibold">
              <LogIn className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>1. Conta Google</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-slate-400 font-medium">
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>2. Autenticador</span>
            </div>
          </div>

          {unverifiedAccount && (
            <div
              role="alert"
              className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs text-amber-200 space-y-1"
            >
              <p className="font-semibold text-amber-100">Conta sem e-mail verificado</p>
              <p>
                A conta conectada ({user?.email || 'sem e-mail'}) não possui verificação ativa.
                Saia e escolha uma conta Google verificada.
              </p>
            </div>
          )}

          {authMessage && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
            >
              {authMessage}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleSignIn()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-slate-950 bg-white rounded-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin text-slate-700" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              <span>{authLoading ? 'Conectando...' : 'Entrar com Google'}</span>
            </button>

            {unverifiedAccount && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair da conta atual</span>
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-1.5 text-xs text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Google + Google Autenticador
              </span>
              <span>Somente Desktop</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Dados protegidos somente após login · Arquivamento no Wayback Machine bloqueado.
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (extensionsGateStatus === 'error') {
    return (
      <BlueScreenOfDeath
        variant="unexpected-error"
        stopCode="FIREBASE_EXTENSIONS_BOOT_FAILURE"
        errorTitle="Falha crítica ao carregar extensões do sistema"
        errorMessage={
          extensionsError ||
          'O portal não conseguiu carregar as extensões sincronizadas em tempo real necessárias para inicializar o sistema.'
        }
        errorSource="Inicializador de Extensões do Sistema (Firestore)"
        activeAccountEmail={user?.email || null}
        isPermissionError={Boolean(
          extensionsError &&
            /permission|permiss[aã]o|insufficient/i.test(extensionsError)
        )}
        occurredAtIso={new Date().toISOString()}
        canLogout={Boolean(user)}
        onReload={() => window.location.reload()}
        onLogout={() => void handleSignOut()}
      />
    );
  }

  if (extensionsGateStatus !== 'ready') {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <section
          role="status"
          className="max-w-lg w-full bg-slate-900 border border-slate-700 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-3 text-emerald-400">
            <Puzzle className="w-6 h-6 shrink-0 animate-pulse" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
              Carregando extensões do Firebase...
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Sincronizando extensões e tema ativo no Firebase antes de abrir o portal.
          </p>
        </section>
      </main>
    );
  }

  return (
    <div
      data-noarchive="true"
      translate="no"
      className="h-dvh w-screen overflow-hidden relative bg-slate-950 text-slate-900"
    >
      {authMessage && (
        <div
          role="alert"
          className="fixed top-3 right-3 z-[120] max-w-sm bg-rose-950/95 border border-rose-500/50 text-rose-100 rounded-lg px-4 py-2.5 text-xs shadow-2xl flex items-center justify-between gap-3"
        >
          <span>{authMessage}</span>
          <button
            type="button"
            onClick={() => setAuthMessage(null)}
            className="text-rose-300 hover:text-white font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      <DesktopWorkspaceView
        shortcuts={desktopShortcuts}
        wallpaperId={desktopWallpaperId}
        activeThemeId={effectiveDesktopThemeId}
        desktopThemePref={desktopThemePref}
        globalAdminThemeId={activeSiteTheme}
        hasUnsavedChanges={desktopUnsaved}
        saving={desktopSaving}
        isAuthenticated={Boolean(user && user.emailVerified)}
        isAdmin={isAdmin}
        userDisplayName={getAuthorDisplayName()}
        userEmail={user?.email || null}
        userPhotoUrl={user?.photoURL || null}
        projects={projects}
        updates={updates}
        initialLaunchApp={initialLaunchApp}
        openAppSignal={openAppSignal}
        announcementText={
          siteSettings?.announcementEnabled && siteSettings.announcementText
            ? siteSettings.announcementText
            : null
        }
        readOnlyNoticeMode={Boolean(siteSettings?.readOnlyNoticeMode)}
        browserCompatibilityNotice={
          browserGate.requiresWarning
            ? `Aviso de Compatibilidade: exibindo em ${browserGate.browserName} (motor Chromium). O navegador homologado oficialmente é o Google Chrome.`
            : null
        }
        renderAppWindow={renderDesktopAppWindow}
        onActiveInternalAppChange={setFocusedInternalApp}
        onChangeDesktopState={handleChangeDesktopState}
        onSelectDesktopTheme={handleSelectDesktopTheme}
        onReplayThemeIntro={handleReplayThemeIntro}
        onForceSave={() => handleSaveDesktopWorkspace()}
        onResetDefaults={handleResetDesktopDefaults}
        onOpenPdfModal={() => setPdfModalOpen(true)}
        onOpenPrivacyModal={(tab) => setPrivacyModalState({ open: true, tab })}
        onOpenQuickInsert={() => setShowQuickInsert(true)}
        onOpenCategoryModal={() => setCategoryModalOpen(true)}
        onOpenAdminModal={() => setAdminModalOpen(true)}
        onOpenSettingsModal={() => setSettingsModalOpen(true)}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {activeThemeIntro && (
        <ThemeIntroOverlay
          key={activeThemeIntro.seq}
          themeId={activeThemeIntro.themeId}
          onComplete={() => setActiveThemeIntro(null)}
        />
      )}

      {/* Global Modals (Always layered above Desktop windows) */}
      <div className="relative z-[100]">
        {isAdmin && projectModalState.open && (
          <ProjectModal
            project={projectModalState.project}
            existingProjects={projects}
            categories={visibleCategories}
            updatePresets={resolvedUpdatePresets}
            isPrimaryAdmin={isPrimaryAdmin}
            nextSortOrder={projects.length}
            onClose={() => setProjectModalState({ open: false, project: null })}
            onSave={handleSaveProject}
          />
        )}

        {isAdmin && csvModalOpen && (
          <CsvImportModal
            onClose={() => setCsvModalOpen(false)}
            onImportRows={handleImportCsvRows}
          />
        )}

        {isAdmin && adminModalOpen && (
          <AdminManagerModal
            isPrimaryAdmin={isPrimaryAdmin}
            bootstrappedEmail={BOOTSTRAPPED_ADMIN_EMAIL}
            invites={adminInvites}
            totpStatuses={totpStatuses}
            onClose={() => setAdminModalOpen(false)}
            onAddAdmin={handleAddAdmin}
            onRemoveAdmin={handleRemoveAdmin}
            onResetAdminTotp={handleResetAdminTotp}
          />
        )}

        {isAdmin && settingsModalOpen && (
          <AdminSettingsModal
            isPrimaryAdmin={isPrimaryAdmin}
            extensions={siteExtensions}
            extensionsLoaded={extensionsGateStatus === 'ready'}
            siteSettings={siteSettings}
            onToggleExtension={handleToggleExtension}
            onSelectSiteTheme={handleSelectSiteTheme}
            onSaveSiteSettings={handleSaveSiteSettings}
            onClose={() => setSettingsModalOpen(false)}
          />
        )}

        {isAdmin && jsonUploadOpen && (
          <JsonUploadModal
            onClose={() => setJsonUploadOpen(false)}
            onSaveJsonFile={handleSaveJsonFile}
          />
        )}

        {isAdmin && categoryModalOpen && (
          <CategoryManagerModal
            isPrimaryAdmin={isPrimaryAdmin}
            categories={resolvedCategories}
            updates={updates}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onSeedDefaults={handleSeedDefaultCategories}
            onClose={() => setCategoryModalOpen(false)}
          />
        )}

        {pdfModalOpen && (
          <PdfExportModal
            projects={projects}
            updates={updates}
            availableCategories={resolvedCategories}
            availableUpdatePresets={resolvedUpdatePresets}
            defaultProjectId={activeProjectId}
            defaultCategoryFilter={categoryFilter}
            defaultDateFilter={dateFilter}
            isAdmin={isAdmin}
            userUid={user?.uid || null}
            onQuickCreateCategory={handleQuickCreateCategory}
            onRecordTelemetry={bumpTelemetry}
            onClose={() => setPdfModalOpen(false)}
          />
        )}

        {privacyModalState.open && (
          <PrivacyShieldModal
            initialTab={privacyModalState.tab}
            onClose={() => setPrivacyModalState((prev) => ({ ...prev, open: false }))}
          />
        )}
      </div>
    </div>
  );
}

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
  BookOpenText,
  Database,
  Download,
  FileText,
  FileUp,
  GitCommitHorizontal,
  Globe,
  LogOut,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Tag,
  Users,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  FIREBASE_META,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ActiveWorkspaceTab,
  AdminInviteRecord,
  AdminTotpStatusRecord,
  BLUEPRINT_LIMITS,
  CategoryColorToken,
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
import { SortDirection, SortField, SpreadsheetGrid } from './components/SpreadsheetGrid';
import { AdminManagerModal, CsvImportModal, ProjectModal } from './components/AdminModals';
import { DatabaseManagementPanel, ManagedCollectionName } from './components/DatabaseManagementPanel';
import { JsonUploadModal } from './components/JsonUploadModal';
import { TotpAuthModal } from './components/TotpAuthModal';
import { GitHubCommitsMonitor } from './components/GitHubCommitsMonitor';
import { GitHubCommitEntry } from './services/githubCommitsService';
import { generateAutoUpdateId } from './utils/updateIdGenerator';
import { PdfExportModal } from './components/PdfExportModal';
import { UnifiedUsersManager } from './components/UnifiedUsersManager';
import { WikiFooter } from './components/WikiFooter';
import { PrivacyModalTab, PrivacyShieldModal } from './components/PrivacyShieldModal';
import { DatePeriodFilterBar } from './components/DatePeriodFilterBar';
import {
  collectAvailableYears,
  createDefaultDateFilter,
  DateFilterValue,
  formatDateShortPt,
  formatIsoDatePt,
  isDateFilterActive,
  matchesCurrentDateScope,
  matchesDateFilter,
  ProjectDateScope,
  toLocalIsoDate,
} from './utils/dateFilter';
import { CHRONUS_DENIED_MESSAGE } from './lib/trackingNetworkRules';
import {
  evaluateTrackingProtection,
  installAntiTrackingWatchers,
  TrackingProtectionResult,
} from './utils/antiTracking';
import {
  applySiteThemeToDocument,
  BUILTIN_EXTENSIONS_CATALOG,
  DEFAULT_SITE_SETTINGS,
  GLOBAL_SETTINGS_DOC_ID,
  MOBILE_ADAPTIVE_EXTENSION_ID,
  resolveActiveSiteTheme,
  resolveExtensionEnabled,
  SITE_THEMES_EXTENSION_ID,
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
  getColorTheme,
  normalizeCategorySlug,
  ResolvedCategoryItem,
  resolveMergedCategories,
  VALID_CATEGORY_COLORS,
} from './utils/siteCategories';
import { mergeUpdatePresets } from './utils/updatePresets';
import { DailyReportView } from './components/DailyReportView';
import { EcosystemPageView } from './components/EcosystemPageView';
import { sanitizeFormattedLongText } from './utils/formattedText';

function parseEcosystemRouteFromLocation(): {
  openEcosystem: boolean;
  shareUid: string | null;
} {
  if (typeof window === 'undefined') {
    return { openEcosystem: false, shareUid: null };
  }
  try {
    const url = new URL(window.location.href);
    const rawEco = (
      url.searchParams.get('eco') ||
      url.searchParams.get('ecosystem') ||
      ''
    ).trim();
    if (rawEco && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(rawEco) && rawEco.length <= 128) {
      return { openEcosystem: true, shareUid: rawEco };
    }
    const tabParam = (url.searchParams.get('tab') || '').trim().toLowerCase();
    if (tabParam === 'ecossistema' || tabParam === 'ecosystem') {
      return { openEcosystem: true, shareUid: null };
    }
    const hash = window.location.hash || '';
    const hashMatch = hash.match(/^#\/ecossistema(?:\/([a-zA-Z0-9_-]{1,128}))?$/i);
    if (hashMatch) {
      const hashUid = hashMatch[1] || null;
      return {
        openEcosystem: true,
        shareUid:
          hashUid && BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(hashUid) ? hashUid : null,
      };
    }
  } catch {
    // Ignore malformed URLs safely
  }
  return { openEcosystem: false, shareUid: null };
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

  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>(() =>
    parseEcosystemRouteFromLocation().openEcosystem ? 'ecosystem' : 'sheet'
  );
  const [activeEcosystemShareUid, setActiveEcosystemShareUid] = useState<string | null>(
    () => parseEcosystemRouteFromLocation().shareUid
  );
  const [ecosystemPages, setEcosystemPages] = useState<EcosystemPageRecord[]>([]);
  const [targetedEcosystemPage, setTargetedEcosystemPage] =
    useState<EcosystemPageRecord | null>(null);
  const [targetedEcosystemStatus, setTargetedEcosystemStatus] = useState<
    'idle' | 'loading' | 'loaded' | 'not-found'
  >('idle');
  const [ecosystemCreateTrigger, setEcosystemCreateTrigger] = useState(0);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [jsonFiles, setJsonFiles] = useState<JsonFileRecord[]>([]);
  const [adminInvites, setAdminInvites] = useState<AdminInviteRecord[]>([]);
  const [totpStatuses, setTotpStatuses] = useState<AdminTotpStatusRecord[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLogRecord[]>([]);
  const [totpGate, setTotpGate] = useState<{
    mode: 'enroll' | 'verify';
    email: string;
    secret: string | null;
  } | null>(null);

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
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(() => createDefaultDateFilter());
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
  const [extensionsRetryTick, setExtensionsRetryTick] = useState(0);
  const [siteSettings, setSiteSettings] = useState<SiteSettingsRecord | null>(null);
  const userSelectedProjectScopeRef = useRef(false);
  const [trackingProtection, setTrackingProtection] = useState<TrackingProtectionResult>(() =>
    evaluateTrackingProtection()
  );

  useEffect(() => {
    return installAntiTrackingWatchers((blockedResult) => {
      setTrackingProtection(blockedResult);
    });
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
  }, [extensionsRetryTick]);

  // Real-time Global Site Settings listener
  useEffect(() => {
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
  }, []);

  const activeSiteTheme = useMemo(() => resolveActiveSiteTheme(siteExtensions), [siteExtensions]);
  const securityExtensionEnabled = useMemo(
    () => resolveExtensionEnabled(siteExtensions, WIKI_SECURITY_EXTENSION_ID, true),
    [siteExtensions]
  );
  const mobileExtensionEnabled = useMemo(
    () => resolveExtensionEnabled(siteExtensions, MOBILE_ADAPTIVE_EXTENSION_ID, true),
    [siteExtensions]
  );

  useEffect(() => {
    applySiteThemeToDocument(activeSiteTheme);
  }, [activeSiteTheme]);

  useEffect(() => {
    const strictActive =
      (siteSettings ? siteSettings.strictSecurityMode : DEFAULT_SITE_SETTINGS.strictSecurityMode) &&
      securityExtensionEnabled;
    return installWikiSecurityHardening(strictActive);
  }, [siteSettings, securityExtensionEnabled]);

  // Highlight newly arrived real-time rows
  const seenUpdateIdsRef = useRef<Set<string>>(new Set());
  const initialSnapshotDoneRef = useRef(false);
  const [recentlyArrivedIds, setRecentlyArrivedIds] = useState<Set<string>>(new Set());

  const sheetSectionRef = useRef<HTMLElement | null>(null);
  const projectsSectionRef = useRef<HTMLElement | null>(null);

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

  // 1. Auth readiness & Admin + Google Authenticator verification gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthMessage(null);

      if (!currentUser) {
        setIsAdmin(false);
        setTotpGate(null);
        setAuthReady(true);
        return;
      }

      const emailLower = (currentUser.email || '').toLowerCase();
      if (!currentUser.emailVerified || !emailLower) {
        setIsAdmin(false);
        setTotpGate(null);
        setAuthReady(true);
        return;
      }

      // First / primary administrator is exempt from Google Authenticator 2FA
      if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
        setIsAdmin(true);
        setTotpGate(null);
        setAuthReady(true);
        return;
      }

      try {
        const inviteSnap = await getDoc(doc(db, 'admin_invites', emailLower));
        bumpTelemetry({ reads: 1 });
        if (!inviteSnap.exists()) {
          setIsAdmin(false);
          setTotpGate(null);
          return;
        }

        const totpSnap = await getDoc(doc(db, 'admin_totp', currentUser.uid));
        bumpTelemetry({ reads: 1 });

        if (!totpSnap.exists() || !totpSnap.data().enabled) {
          setIsAdmin(false);
          setTotpGate({ mode: 'enroll', email: emailLower, secret: null });
          return;
        }

        const totpData = totpSnap.data();
        const lastVerified = totpData.lastVerifiedAt as Timestamp | undefined;
        const lastVerifiedMs = lastVerified ? lastVerified.toMillis() : 0;
        const withinTwelveHours = Date.now() - lastVerifiedMs < 12 * 60 * 60 * 1000;
        const sessionVerified = sessionStorage.getItem('totp_verified_uid') === currentUser.uid;

        if (withinTwelveHours && sessionVerified) {
          setIsAdmin(true);
          setTotpGate(null);
        } else {
          setIsAdmin(false);
          setTotpGate({
            mode: 'verify',
            email: emailLower,
            secret: String(totpData.secret || ''),
          });
        }
      } catch {
        setIsAdmin(false);
        setTotpGate(null);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [bumpTelemetry]);

  // 2. Real-time Projects listener
  useEffect(() => {
    if (!authReady) return;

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
  }, [authReady, isAdmin, captureFirestoreError, bumpTelemetry]);

  // 3. Real-time Updates listener
  const effectiveUpdatesLimit = siteSettings?.updatesQueryLimit || 200;
  useEffect(() => {
    if (!authReady) return;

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
  }, [authReady, isAdmin, effectiveUpdatesLimit, captureFirestoreError, bumpTelemetry]);

  // 4. Real-time JSON Files listener
  useEffect(() => {
    if (!authReady) return;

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
  }, [authReady, isAdmin, captureFirestoreError, bumpTelemetry]);

  // 5. Real-time Admin Invites, TOTP Status & Usage Logs listeners (Admin only)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminInvites([]);
      setTotpStatuses([]);
      setUsageLogs([]);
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
      unsubInvites();
      unsubTotpStatus();
      unsubUsage();
    };
  }, [authReady, isAdmin, captureFirestoreError]);

  // 6. Real-time Categories listener
  useEffect(() => {
    if (!authReady) return;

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
  }, [authReady, isAdmin, captureFirestoreError]);

  // 7. Real-time Update Presets listener (Admin only)
  useEffect(() => {
    if (!authReady || !isAdmin) {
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
  }, [authReady, isAdmin, captureFirestoreError]);

  // 8. Real-time Shareable Ecosystem Pages listener + UID deep-link routing
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseEcosystemRouteFromLocation();
      if (parsed.openEcosystem) {
        setActiveTab('ecosystem');
        setActiveEcosystemShareUid(parsed.shareUid);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (activeTab === 'ecosystem') {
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
        if (url.searchParams.get('tab') === 'ecossistema') {
          url.searchParams.delete('tab');
        }
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors inside restricted frames
    }
  }, [activeTab, activeEcosystemShareUid]);

  useEffect(() => {
    if (!authReady) return;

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
  }, [authReady, isAdmin, captureFirestoreError]);

  useEffect(() => {
    if (!authReady) return;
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
  }, [authReady, activeEcosystemShareUid, ecosystemPages, isAdmin, bumpTelemetry]);

  // Auth actions
  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com o Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthMessage(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    sessionStorage.removeItem('totp_verified_uid');
    setTotpGate(null);
    await signOut(auth);
    setShowQuickInsert(false);
    setCsvModalOpen(false);
    setAdminModalOpen(false);
    setJsonUploadOpen(false);
    setProjectModalState({ open: false, project: null });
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

    const batch = writeBatch(db);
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

    for (const row of rows) {
      const key = row.projectName.toLowerCase();
      let targetProject = projectLookup.get(key);

      if (!targetProject) {
        const candidatePrefix = row.projectPrefix
          .trim()
          .toUpperCase()
          .slice(0, BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX);
        if (usedPrefixes.has(candidatePrefix)) {
          throw new Error(
            `O prefixo "${candidatePrefix}" (para "${row.projectName}") já pertence a outro projeto cadastrado. Use um prefixo exclusivo no CSV.`
          );
        }
        usedPrefixes.add(candidatePrefix);

        const newProjId = makeSafeDocId(row.projectName);
        const projRef = doc(db, 'projects', newProjId);
        const createdProj: ProjectRecord = {
          id: newProjId,
          name: row.projectName.slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX),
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
        writeCount += 2;
        totalWrittenBytes += computeJsonBytes(projWrite) + computeJsonBytes(prefixWrite);
      }

      const updateRef = doc(collection(db, 'updates'));
      const updateWrite = {
        updateCode: row.updateCode.slice(0, BLUEPRINT_LIMITS.UPDATE_CODE_MAX),
        projectId: targetProject.id,
        projectName: targetProject.name,
        description: row.description.slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX),
        category: row.category,
        published: true,
        authorId: user.uid,
        authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(updateRef, updateWrite);
      writeCount += 1;
      totalWrittenBytes += computeJsonBytes(updateWrite);
    }

    try {
      await batch.commit();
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
    if (!user || !isAdmin) return;
    const payload = {
      email,
      label,
      addedBy: user.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'admin_invites', email), payload);
      bumpTelemetry({ writes: 1, bytesWritten: computeJsonBytes(payload) });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admin_invites/${email}`);
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'admin_invites', email));
      bumpTelemetry({ deletes: 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_invites/${email}`);
    }
  };

  const handleResetAdminTotp = async (email: string, uid: string) => {
    if (!user || !isAdmin) return;
    const batch = writeBatch(db);
    if (uid) {
      batch.delete(doc(db, 'admin_totp', uid));
    }
    batch.delete(doc(db, 'admin_totp_status', email));
    try {
      await batch.commit();
      bumpTelemetry({ deletes: uid ? 2 : 1 });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_totp_status/${email}`);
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
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_extensions/${SITE_THEMES_EXTENSION_ID}`);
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
      updatesQueryLimit: nextSettings.updatesQueryLimit,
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
          isSystemDefault: payload.isSystemDefault,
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
    if (!user || !isAdmin) return;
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

  const handleCompleteTotpEnrollment = async (secret: string) => {
    if (!user || !totpGate) return;
    const emailLower = totpGate.email;
    const batch = writeBatch(db);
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
    try {
      await batch.commit();
      sessionStorage.setItem('totp_verified_uid', user.uid);
      setTotpGate(null);
      setIsAdmin(true);
      bumpTelemetry({ writes: 2 });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admin_totp/${user.uid}`);
    }
  };

  const handleCompleteTotpVerification = async () => {
    if (!user || !totpGate) return;
    const emailLower = totpGate.email;
    const batch = writeBatch(db);
    batch.update(doc(db, 'admin_totp', user.uid), {
      lastVerifiedAt: serverTimestamp(),
    });
    const statusRef = doc(db, 'admin_totp_status', emailLower);
    const statusSnap = await getDoc(statusRef);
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
    try {
      await batch.commit();
      sessionStorage.setItem('totp_verified_uid', user.uid);
      setTotpGate(null);
      setIsAdmin(true);
      bumpTelemetry({ reads: 1, writes: 2 });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admin_totp/${user.uid}`);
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
    const docId = `${makeSafeDocId(data.fileName)}-${Date.now().toString(36)}`;
    const record = {
      fileName: data.fileName,
      folder: data.folder,
      description: data.description,
      payload: data.payload,
      sizeBytes: data.sizeBytes,
      published: data.published,
      uploadedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'json_files', docId), record);
      bumpTelemetry({ writes: 1, bytesWritten: data.sizeBytes });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `json_files/${docId}`);
    }
  };

  const handleDeleteManagedDocument = async (collectionName: ManagedCollectionName, docId: string) => {
    if (!user || !isAdmin) return;
    if (collectionName === 'projects' && !isPrimaryAdmin) {
      throw new Error('Apenas o primeiro administrador pode alterar ou excluir projetos já adicionados.');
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
    try {
      const existingSnap = await getDoc(logRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        await updateDoc(logRef, {
          reads: Math.max(Number(existingData.reads) || 0, telemetry.reads),
          writes: Math.max(Number(existingData.writes) || 0, telemetry.writes) + 1,
          deletes: Math.max(Number(existingData.deletes) || 0, telemetry.deletes),
          realtimePushes: Math.max(Number(existingData.realtimePushes) || 0, telemetry.realtimePushes),
          bytesWritten: Math.max(Number(existingData.bytesWritten) || 0, telemetry.bytesWritten),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(logRef, {
          dateKey,
          reads: telemetry.reads + 1,
          writes: telemetry.writes + 1,
          deletes: telemetry.deletes,
          realtimePushes: telemetry.realtimePushes,
          bytesWritten: telemetry.bytesWritten,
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

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    setActiveTab('sheet');
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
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

  const syncedTimeLabel = liveSyncedAt
    ? new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(liveSyncedAt)
    : 'Conectando';

  if (!trackingProtection.allowed) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <section
          role="alert"
          className="max-w-lg w-full bg-slate-900 border border-rose-500/40 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3 text-rose-400">
            <ShieldCheck className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-bold tracking-tight">
              Acesso Restrito · Proteção Anti-Rastreio
            </h1>
          </div>
          <p className="text-sm font-mono text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
            {CHRONUS_DENIED_MESSAGE}
          </p>
          {trackingProtection.reason && (
            <p className="text-xs text-slate-300 leading-relaxed">{trackingProtection.reason}</p>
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

  if (extensionsGateStatus !== 'ready') {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <section
          role={extensionsGateStatus === 'error' ? 'alert' : 'status'}
          className="max-w-lg w-full bg-slate-900 border border-slate-700 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-3 text-emerald-400">
            {extensionsGateStatus === 'error' ? (
              <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0" />
            ) : (
              <Puzzle className="w-6 h-6 shrink-0 animate-pulse" />
            )}
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
              {extensionsGateStatus === 'error'
                ? 'Acesso Bloqueado · Extensões não carregadas'
                : 'Carregando extensões do Firebase...'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {extensionsGateStatus === 'error'
              ? 'O portal não pode abrir sem carregar as extensões sincronizadas em tempo real no Firebase.'
              : 'Sincronizando extensões e tema ativo no Firebase antes de abrir o portal.'}
          </p>
          {extensionsError && (
            <p className="text-xs font-mono text-rose-200 bg-rose-950/60 border border-rose-500/30 rounded-lg px-3.5 py-2.5 break-words">
              {extensionsError}
            </p>
          )}
          {extensionsGateStatus === 'error' && (
            <button
              type="button"
              onClick={() => setExtensionsRetryTick((t) => t + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tentar carregar novamente
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-hidden">
      {/* Global Admin Announcement Bar (if enabled in site_settings) */}
      {siteSettings?.announcementEnabled && siteSettings.announcementText && (
        <div className="bg-emerald-900 text-emerald-50 text-xs px-3 sm:px-6 py-2 text-center border-b border-emerald-800">
          <span>{siteSettings.announcementText}</span>
        </div>
      )}

      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#planilha"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection(sheetSectionRef);
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            Central de Updates
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection(sheetSectionRef)}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'sheet' ? 'text-slate-900 font-semibold' : ''
              }`}
            >
              Planilha
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(projectsSectionRef)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Projetos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ecosystem')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'ecosystem' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Ecossistema
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('commits')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'commits' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Commits
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'users' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Usuários
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('firebase')}
              className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'firebase' ? 'text-emerald-800 font-semibold' : ''
              }`}
            >
              Banco &amp; JSON
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {activeTab === 'commits' ? (
              <button
                type="button"
                onClick={() => setCommitsRefreshTrigger((c) => c + 1)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Atualizar Commits</span>
              </button>
            ) : isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'firebase') {
                    setJsonUploadOpen(true);
                  } else if (activeTab === 'users') {
                    setUsersCreateTrigger((c) => c + 1);
                  } else if (activeTab === 'ecosystem') {
                    setEcosystemCreateTrigger((c) => c + 1);
                  } else if (activeTab === 'daily') {
                    setActiveTab('sheet');
                    setShowQuickInsert(true);
                  } else {
                    setShowQuickInsert((prev) => !prev);
                    scrollToSection(sheetSectionRef);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {activeTab === 'firebase'
                    ? 'Novo JSON'
                    : activeTab === 'users'
                    ? 'Novo Usuário'
                    : activeTab === 'ecosystem'
                    ? 'Nova Edição UID'
                    : 'Novo Update'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleSignIn()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authLoading ? 'Conectando...' : 'Entrar como Admin'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
        {siteSettings?.readOnlyNoticeMode && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg px-3.5 py-2 text-xs text-blue-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
            <span>
              Modo de auditoria e acompanhamento institucional ativo · Registros publicados são
              somente leitura para visitantes.
            </span>
          </div>
        )}
        {/* Intro & Workspace Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {activeTab === 'sheet'
                ? 'Planilha de Atualizações em Tempo Real'
                : activeTab === 'daily'
                ? 'Relatório Diário de Atualizações'
                : activeTab === 'ecosystem'
                ? 'Ecossistema WazzimaGiygg'
                : activeTab === 'commits'
                ? 'Commits em Tempo Real · WazzimaGiygg'
                : activeTab === 'users'
                ? 'Gestão Unificada de Usuários · Ecossistema Wiki'
                : `Gestão de Espaço, Uso e JSON · ${FIREBASE_META.projectId}`}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {activeTab === 'sheet'
                ? 'Acompanhe novos IDs de updates e alterações por projeto conforme são registradas no Firebase pelos administradores.'
                : activeTab === 'daily'
                ? 'Consulte dia a dia as atualizações completas com textos longos formatados e exporte a edição diária em PDF.'
                : activeTab === 'ecosystem'
                ? 'Explore a arquitetura, os repositórios, as diretrizes de privacidade e publique edições compartilháveis por link UID.'
                : activeTab === 'commits'
                ? 'Monitore commits enviados em tempo real para todos os repositórios públicos de WazzimaGiygg no GitHub, inspecione arquivos alterados e promova registros para a planilha.'
                : activeTab === 'users'
                ? 'Centralize usuários, cargos, grupos burocráticos e bloqueios dos bancos Firebase de Wiki-alternative, Wiki-WazzimaGiygg-World e NotMediaWiki-Beta-.'
                : 'Monitore espaço ocupado por coleção, memória ativa, leituras, gravações e todos os documentos JSON armazenados no Firestore.'}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2 max-w-full">
            {/* Clean Segmented Workspace Switcher (Mobile & Desktop quick switch) */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-end max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab('sheet')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'sheet'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Planilha
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('daily')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'daily'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpenText className="w-3.5 h-3.5" />
                Relatório Diário
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ecosystem')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'ecosystem'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Ecossistema
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('commits')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'commits'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GitCommitHorizontal className="w-3.5 h-3.5" />
                Commits GitHub
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Usuários (3 Wikis)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('firebase')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'firebase'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Banco &amp; JSON
              </button>
            </div>

            {isAdmin && activeTab !== 'sheet' && (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" />
                  Categorias
                </button>
                <button
                  type="button"
                  onClick={() => setAdminModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admins
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Extensões &amp; Config
                </button>
              </div>
            )}

            {/* Clean Unboxed Metadata */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span className="text-slate-700 font-sans font-medium">Sincronizado em tempo real</span>
              <span aria-hidden="true">·</span>
              <span>{projects.length} projeto(s)</span>
              <span aria-hidden="true">·</span>
              <span>{updates.length} update(s)</span>
              <span aria-hidden="true">·</span>
              <span>{jsonFiles.length} JSON(s)</span>
              <span aria-hidden="true">·</span>
              <span>Leitura {syncedTimeLabel}</span>
            </div>
          </div>
        </div>

        {/* Signed-in Status & Non-Admin Notice */}
        {authMessage && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-xs text-red-800">
            {authMessage}
          </div>
        )}

        {user && !isAdmin && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <span>
              Sessão conectada como <strong className="font-semibold">{user.email}</strong> (somente leitura — apenas administradores autorizados podem inserir dados).
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1 font-medium text-amber-950 bg-white border border-amber-300 rounded hover:bg-amber-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        )}

        {activeTab === 'daily' ? (
          <DailyReportView
            projects={projects}
            updates={updates}
            categories={visibleCategories}
            updatePresets={resolvedUpdatePresets}
            isAdmin={isAdmin}
            onOpenInsertUpdate={() => {
              setActiveTab('sheet');
              setShowQuickInsert(true);
            }}
            onOpenPdfModal={() => setPdfModalOpen(true)}
          />
        ) : activeTab === 'ecosystem' ? (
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
              setActiveTab('sheet');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNavigateToSheet={() => {
              setActiveTab('sheet');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenPrivacyModal={(tab) => setPrivacyModalState({ open: true, tab })}
            externalCreateTrigger={ecosystemCreateTrigger}
          />
        ) : activeTab === 'commits' ? (
          <GitHubCommitsMonitor
            isAdmin={isAdmin}
            onPromoteCommitToUpdate={handlePromoteCommitToUpdate}
            externalRefreshTrigger={commitsRefreshTrigger}
          />
        ) : activeTab === 'users' ? (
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
        ) : activeTab === 'firebase' ? (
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
            syncingUsage={syncingUsage}
            onSignIn={() => void handleSignIn()}
          />
        ) : (
          <>
            {/* Spreadsheet Section */}
            <section ref={sheetSectionRef} id="planilha" className="space-y-5">
              {/* Workspace Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[160px] w-full sm:w-auto max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filtrar por ID Update, descrição ou projeto..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filtrar por categoria"
                    className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="all">Todas as categorias ({updates.length})</option>
                    {visibleCategories.map((cat) => (
                      <option key={cat.slug} value={cat.name}>
                        {cat.name} ({categoryStats.counts.get(cat.name.trim().toLowerCase()) || 0})
                      </option>
                    ))}
                  </select>

                  <DatePeriodFilterBar
                    value={dateFilter}
                    onChange={setDateFilter}
                    availableYears={availableUpdateYears}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('daily')}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpenText className="w-3.5 h-3.5 text-emerald-700" />
                    Relatório Diário
                  </button>

                  <button
                    type="button"
                    onClick={() => setPdfModalOpen(true)}
                    disabled={updates.length === 0}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Exportar PDF
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={filteredUpdates.length === 0}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV
                  </button>

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCsvModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        Importar CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setProjectModalState({ open: true, project: null })}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nova Aba
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        Categorias
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Admins
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        Extensões &amp; Config
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        title={`Conectado como ${user?.email || ''}`}
                        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sair
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Interactive Site Categories Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>Todas</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    {updates.length}
                  </span>
                </button>
                {visibleCategories.map((cat) => {
                  const theme = getColorTheme(cat.color);
                  const count = categoryStats.counts.get(cat.name.trim().toLowerCase()) || 0;
                  const active = categoryFilter === cat.name;
                  return (
                    <button
                      key={`bar-${cat.slug}`}
                      type="button"
                      onClick={() => setCategoryFilter(active ? 'all' : cat.name)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? theme.activeButtonClass
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${active ? 'bg-white' : theme.dotClass}`}
                      />
                      <span>{cat.name}</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-80">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Main Spreadsheet Component */}
              <SpreadsheetGrid
                projects={projects}
                updates={filteredUpdates}
                categories={visibleCategories}
                updatePresets={resolvedUpdatePresets}
                loading={dataLoading}
                isAdmin={isAdmin}
                isPrimaryAdmin={isPrimaryAdmin}
                activeProjectId={activeProjectId}
                onSelectProject={setActiveProjectId}
                currentDateProjectIds={currentDateProjectIds}
                currentDateLabel={currentDayMonthPt}
                mobileOptimized={mobileExtensionEnabled}
                searchQuery={searchQuery}
                categoryFilter={categoryFilter}
                hasDateFilter={isDateFilterActive(dateFilter)}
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
              />
            </section>

            {/* Projects Directory Summary */}
            <section ref={projectsSectionRef} id="projetos" className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Abas e Projetos Registrados</h2>
                  <p className="text-xs text-slate-500 font-sans">
                    {projectDateScope === 'today'
                      ? `Auto-exibindo projetos da data atual (${currentDatePt}) · `
                      : projectDateScope === 'month'
                      ? `Exibindo projetos do mês atual (${currentDatePt.slice(3)}) · `
                      : projectDateScope === 'year'
                      ? `Exibindo projetos de ${currentDateKey.slice(0, 4)} · `
                      : 'Exibindo todos os projetos registrados · '}
                    <span className="font-mono tabular-nums text-slate-700">
                      {visibleProjectSummaryRows.length} de {projects.length} projeto(s)
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Período de exibição dos projetos"
                    className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        userSelectedProjectScopeRef.current = true;
                        setProjectDateScope('today');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        projectDateScope === 'today'
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hoje ({currentDayMonthPt})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        userSelectedProjectScopeRef.current = true;
                        setProjectDateScope('month');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        projectDateScope === 'month'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Este Mês
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        userSelectedProjectScopeRef.current = true;
                        setProjectDateScope('year');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        projectDateScope === 'year'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {currentDateKey.slice(0, 4)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        userSelectedProjectScopeRef.current = true;
                        setProjectDateScope('all');
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                        projectDateScope === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Todos ({projects.length})
                    </button>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setProjectModalState({ open: true, project: null })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar Projeto
                    </button>
                  )}
                </div>
              </div>

              {projects.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                  Nenhuma aba de projeto cadastrada ainda.
                </div>
              ) : visibleProjectSummaryRows.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
                  <span>
                    Nenhum projeto criado ou atualizado em{' '}
                    <span className="font-mono font-medium text-slate-800">
                      {projectDateScope === 'today'
                        ? currentDatePt
                        : projectDateScope === 'month'
                        ? currentDatePt.slice(3)
                        : currentDateKey.slice(0, 4)}
                    </span>
                    .
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {projectDateScope === 'today' && (
                      <button
                        type="button"
                        onClick={() => setProjectDateScope('month')}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        Ver mês atual
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setProjectDateScope('all')}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                    >
                      Mostrar todos ({projects.length})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleProjectSummaryRows.map(
                    ({ project, count, latestCode, latestDesc, lastActivityDate }) => {
                      const isSelected = activeProjectId === project.id;
                      return (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => {
                            setActiveProjectId(isSelected ? 'all' : project.id);
                            scrollToSection(sheetSectionRef);
                          }}
                          className={`text-left bg-white border rounded-xl p-4 transition-colors cursor-pointer space-y-2 ${
                            isSelected
                              ? 'border-emerald-600 ring-1 ring-emerald-600'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                            <span className="font-semibold text-emerald-800">{project.prefix}</span>
                            <span>
                              {count} update(s) · {formatDateShortPt(lastActivityDate)}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {project.name}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-2">{latestDesc}</p>
                          <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                            <span>Último ID:</span>
                            <span className="font-mono font-medium text-slate-800">
                              {latestCode}
                            </span>
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              )}
            </section>

            {/* Site Categories Directory Section */}
            <section id="categorias" className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Categorias do Portal</h2>
                  <p className="text-xs text-slate-500">
                    Navegue pelas atualizações organizadas por categoria e acompanhe os registros mais recentes.
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer self-start sm:self-auto"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    Gerenciar Categorias
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {visibleCategories.map((cat) => {
                  const theme = getColorTheme(cat.color);
                  const key = cat.name.trim().toLowerCase();
                  const count = categoryStats.counts.get(key) || 0;
                  const latest = categoryStats.latestByCategory.get(key);
                  const active = categoryFilter === cat.name;

                  return (
                    <button
                      key={`dir-${cat.slug}`}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(active ? 'all' : cat.name);
                        scrollToSection(sheetSectionRef);
                      }}
                      className={`text-left bg-white border rounded-xl p-3.5 transition-colors cursor-pointer space-y-2 ${
                        active
                          ? 'border-emerald-600 ring-1 ring-emerald-600'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded ${theme.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                          {cat.name}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                          {count}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {cat.description || 'Registros classificados nesta categoria.'}
                      </p>
                      <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Último:</span>
                        <span className="font-mono font-medium text-slate-800 truncate max-w-[120px]">
                          {latest?.updateCode || '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>

      {/* WikiWazzimaGiygg Institutional & Anti-Tracking Footer */}
      <WikiFooter
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenPrivacyModal={(tab) => setPrivacyModalState({ open: true, tab })}
        firebaseProjectId={FIREBASE_META.projectId}
        userEmail={user?.email || null}
        isAdmin={isAdmin}
        onSignIn={() => void handleSignIn()}
      />

      {/* Admin Modals */}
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

      {user && totpGate && (
        <TotpAuthModal
          mode={totpGate.mode}
          email={totpGate.email}
          existingSecret={totpGate.secret}
          onCompleteEnrollment={handleCompleteTotpEnrollment}
          onCompleteVerification={handleCompleteTotpVerification}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}

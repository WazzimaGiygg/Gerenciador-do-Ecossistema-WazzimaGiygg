import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  Bell,
  Bomb,
  BookOpen,
  Braces,
  Check,
  ClipboardPaste,
  Copy,
  Cpu,
  Database,
  Edit3,
  ExternalLink,
  FileText,
  FileUp,
  Folder,
  GitCommitHorizontal,
  Globe,
  Grid,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Info,
  KeyRound,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Move,
  Network,
  Newspaper,
  Palette,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Presentation,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shapes,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Square,
  Table2,
  Tag,
  Trash2,
  User as UserIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  ALL_DESKTOP_CATALOG_LINKS,
  DESKTOP_START_LINKS,
  DESKTOP_TOOLS_LINKS,
  DESKTOP_WALLPAPER_CATEGORIES,
  DESKTOP_WALLPAPERS,
  DESKTOP_WIKI_LINKS,
  DesktopMenuLink,
  findEmptyGridPosition,
  isSameOriginDesktopUrl,
  parseInternalAction,
  sanitizeDesktopUrl,
} from '../config/desktopCatalog';
import {
  BLUEPRINT_LIMITS,
  DesktopShortcutItem,
  DesktopThemePreference,
  DesktopWallpaperCategory,
  DesktopWallpaperId,
  ProjectRecord,
  SiteThemeId,
  UpdateRecord,
} from '../types';
import { DesktopWallpaperSurface } from './DesktopWallpaperSurface';
import { sanitizeTextForDisplay } from '../utils/securityHardening';
import { PrivacyModalTab } from './PrivacyShieldModal';
import { getAntiTrackingSnapshot } from '../utils/antiTracking';
import { formatBytes, readBrowserMemory } from '../utils/firebaseTelemetry';
import { getSiteThemeDefinition, SITE_THEME_CATALOG } from '../utils/siteExtensions';
import {
  MEMORY_WARNING_THRESHOLD_BYTES,
  MEMORY_WARNING_THRESHOLD_MB,
  StackOverflowAlertInfo,
  TaskManagerWindowContent,
  WINDOW_STACK_OVERFLOW_LIMIT,
  WINDOW_STACK_WARN_LIMIT,
} from './TaskManagerWindowContent';

export type DesktopInternalAppId =
  | 'sheet'
  | 'daily'
  | 'ecosystem'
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

export type DesktopWindowMode =
  | 'iframe'
  | 'live-updates'
  | 'task-manager'
  | 'app-sheet'
  | 'app-daily'
  | 'app-ecosystem'
  | 'app-commits'
  | 'app-users'
  | 'app-firebase'
  | 'app-files'
  | 'app-repos'
  | 'app-sistema'
  | 'app-apps'
  | 'app-word'
  | 'app-calc'
  | 'app-impress'
  | 'app-draw'
  | 'app-math'
  | 'app-paint'
  | 'app-minesweeper'
  | 'app-help';

const INTERNAL_APP_META: Record<
  DesktopInternalAppId,
  { title: string; iconKey: string; mode: DesktopWindowMode }
> = {
  sheet: {
    title: 'Planilha de Atualizações em Tempo Real',
    iconKey: 'table',
    mode: 'app-sheet',
  },
  daily: {
    title: 'Relatório Diário de Atualizações',
    iconKey: 'book-open',
    mode: 'app-daily',
  },
  ecosystem: {
    title: 'Ecossistema WazzimaGiygg (UID)',
    iconKey: 'globe',
    mode: 'app-ecosystem',
  },
  commits: {
    title: 'Commits em Tempo Real · WazzimaGiygg',
    iconKey: 'git-commit',
    mode: 'app-commits',
  },
  users: {
    title: 'Gestão Unificada de Usuários (3 Wikis)',
    iconKey: 'users',
    mode: 'app-users',
  },
  firebase: {
    title: 'Banco & Textos · Firestore',
    iconKey: 'database',
    mode: 'app-firebase',
  },
  files: {
    title: 'Explorador de Arquivos Unificado',
    iconKey: 'folder',
    mode: 'app-files',
  },
  repos: {
    title: 'Ambiente de Rede · Repositórios GitHub',
    iconKey: 'network',
    mode: 'app-repos',
  },
  sistema: {
    title: 'Sistema & Extensões (.app)',
    iconKey: 'cpu',
    mode: 'app-sistema',
  },
  apps: {
    title: 'Aplicações',
    iconKey: 'apps-folder',
    mode: 'app-apps',
  },
  word: {
    title: 'LibreOffice Writer · Editor de Texto',
    iconKey: 'word-doc',
    mode: 'app-word',
  },
  calc: {
    title: 'LibreOffice Calc · Planilhas',
    iconKey: 'calc-sheet',
    mode: 'app-calc',
  },
  impress: {
    title: 'LibreOffice Impress · Apresentações',
    iconKey: 'impress-slides',
    mode: 'app-impress',
  },
  draw: {
    title: 'LibreOffice Draw · Desenho Vetorial',
    iconKey: 'draw-vector',
    mode: 'app-draw',
  },
  math: {
    title: 'LibreOffice Math · Fórmulas',
    iconKey: 'math-formula',
    mode: 'app-math',
  },
  paint: {
    title: 'Editor de Imagem (GIMP)',
    iconKey: 'paint-palette',
    mode: 'app-paint',
  },
  minesweeper: {
    title: 'Campo Minado',
    iconKey: 'bomb',
    mode: 'app-minesweeper',
  },
  help: {
    title: 'Central de Ajuda & README',
    iconKey: 'help-circle',
    mode: 'app-help',
  },
};

function modeToInternalAppId(mode: DesktopWindowMode): DesktopInternalAppId | null {
  switch (mode) {
    case 'app-sheet':
      return 'sheet';
    case 'app-daily':
      return 'daily';
    case 'app-ecosystem':
      return 'ecosystem';
    case 'app-commits':
      return 'commits';
    case 'app-users':
      return 'users';
    case 'app-firebase':
      return 'firebase';
    case 'app-files':
      return 'files';
    case 'app-repos':
      return 'repos';
    case 'app-sistema':
      return 'sistema';
    case 'app-apps':
      return 'apps';
    case 'app-word':
      return 'word';
    case 'app-calc':
      return 'calc';
    case 'app-impress':
      return 'impress';
    case 'app-draw':
      return 'draw';
    case 'app-math':
      return 'math';
    case 'app-paint':
      return 'paint';
    case 'app-minesweeper':
      return 'minesweeper';
    case 'app-help':
      return 'help';
    default:
      return null;
  }
}

export interface DesktopWorkspaceViewProps {
  shortcuts: DesktopShortcutItem[];
  wallpaperId: DesktopWallpaperId;
  activeThemeId: SiteThemeId;
  desktopThemePref: DesktopThemePreference;
  globalAdminThemeId: SiteThemeId;
  hasUnsavedChanges: boolean;
  saving: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  userDisplayName: string;
  userEmail: string | null;
  userPhotoUrl: string | null;
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  initialLaunchApp?: DesktopInternalAppId | null;
  openAppSignal?: { app: DesktopInternalAppId; seq: number; maximized?: boolean } | null;
  announcementText?: string | null;
  readOnlyNoticeMode?: boolean;
  browserCompatibilityNotice?: string | null;
  renderAppWindow: (appId: DesktopInternalAppId) => React.ReactNode;
  onActiveInternalAppChange?: (appId: DesktopInternalAppId | null) => void;
  onChangeDesktopState: (
    nextShortcuts: DesktopShortcutItem[],
    nextWallpaperId?: DesktopWallpaperId
  ) => void;
  onSelectDesktopTheme: (pref: DesktopThemePreference) => void;
  onReplayThemeIntro?: (themeId?: SiteThemeId) => void;
  onForceSave: () => Promise<void>;
  onResetDefaults: () => void;
  onOpenPdfModal: () => void;
  onOpenPrivacyModal: (tab: PrivacyModalTab) => void;
  onOpenQuickInsert?: () => void;
  onOpenCategoryModal?: () => void;
  onOpenAdminModal?: () => void;
  onOpenSettingsModal?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

interface FloatingWindowItem {
  id: string;
  title: string;
  url: string;
  iconKey: string;
  mode: DesktopWindowMode;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
  reloadNonce?: number;
  openedAt?: number;
}

type OpenMenuType = 'start' | 'wiki' | 'tools' | 'notifications' | 'user' | null;

interface MenuItemContextPayload {
  id: string;
  label: string;
  iconKey: string;
  url?: string;
  description?: string;
  source?: DesktopShortcutItem['source'];
  onOpen: () => void;
  extraAction?: {
    label: string;
    onClick: () => void;
  };
}

interface ContextMenuState {
  x: number;
  y: number;
  scope: 'desktop' | 'taskbar' | 'window-header' | 'window-body' | 'menu-item';
  targetCell: { x: number; y: number } | null;
  targetShortcut: DesktopShortcutItem | null;
  targetWindowId: string | null;
  targetMenuItem?: MenuItemContextPayload | null;
  selectedText?: string;
  isEditableTarget?: boolean;
  editableEl?: HTMLInputElement | HTMLTextAreaElement | HTMLElement | null;
}

function renderDesktopIcon(iconKey: string, className = 'w-5 h-5'): React.ReactNode {
  if (/^https?:\/\//i.test(iconKey)) {
    return (
      <img
        src={iconKey}
        alt=""
        className={`${className} object-contain rounded-sm`}
        referrerPolicy="no-referrer"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    );
  }
  switch (iconKey) {
    case 'table':
      return <Table2 className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'git-commit':
      return <GitCommitHorizontal className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'key':
      return <KeyRound className={className} />;
    case 'edit':
      return <Edit3 className={className} />;
    case 'layout':
      return <LayoutTemplate className={className} />;
    case 'braces':
      return <Braces className={className} />;
    case 'library':
      return <BookOpen className={className} />;
    case 'file-text':
    case 'word-doc':
      return <FileText className={className} />;
    case 'calc-sheet':
      return <Table2 className={className} />;
    case 'impress-slides':
      return <Presentation className={className} />;
    case 'draw-vector':
      return <Shapes className={className} />;
    case 'math-formula':
      return <Sigma className={className} />;
    case 'folder':
      return <Folder className={className} />;
    case 'apps-folder':
      return <Layers className={className} />;
    case 'paint-palette':
      return <Palette className={className} />;
    case 'network':
      return <Network className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'help-circle':
      return <HelpCircle className={className} />;
    case 'bomb':
      return <Bomb className={className} />;
    case 'lock':
      return <Lock className={className} />;
    case 'message':
      return <MessageSquare className={className} />;
    case 'settings':
      return <Settings className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'shield-alert':
      return <ShieldAlert className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'image':
      return <ImageIcon className={className} />;
    case 'file-up':
      return <FileUp className={className} />;
    case 'grid':
      return <LayoutGrid className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'newspaper':
      return <Newspaper className={className} />;
    case 'life-buoy':
      return <LifeBuoy className={className} />;
    case 'user':
      return <UserIcon className={className} />;
    case 'printer':
      return <Printer className={className} />;
    default:
      return <AppWindow className={className} />;
  }
}

function renderWindowsFlagMark(
  sizeClass = 'w-3.5 h-3.5',
  themeId: SiteThemeId = 'win95'
): React.ReactNode {
  if (themeId === 'wikidiota') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="#fffdf6" stroke="#18181b" strokeWidth="1.4" />
        <path
          d="M4.2 5.5 L6 11 L8 6.8 L10 11 L11.8 5.5"
          fill="none"
          stroke="#dc2626"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (themeId === 'stardew') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <path
          d="M8 1.5 L10 5.5 L14.5 6.2 L11.2 9.4 L12 14 L8 11.8 L4 14 L4.8 9.4 L1.5 6.2 L6 5.5 Z"
          fill="#fde047"
          stroke="#431e08"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (themeId === 'tf2') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="#faf5ed" strokeWidth="2.4" />
        <line x1="8" y1="1.5" x2="8" y2="14.5" stroke="#a34717" strokeWidth="2" />
        <line x1="1.5" y1="8" x2="14.5" y2="8" stroke="#a34717" strokeWidth="2" />
        <circle cx="8" cy="8" r="2.2" fill="#faf5ed" />
      </svg>
    );
  }
  if (themeId === 'genshin') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <path
          d="M8 1 Q8.7 7.3 15 8 Q8.7 8.7 8 15 Q7.3 8.7 1 8 Q7.3 7.3 8 1 Z"
          fill="#1e2433"
          stroke="#fff3d6"
          strokeWidth="0.9"
        />
      </svg>
    );
  }
  if (themeId === 'win11') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <rect x="1.5" y="1.5" width="6" height="6" rx="0.7" fill="#60cdff" />
        <rect x="8.5" y="1.5" width="6" height="6" rx="0.7" fill="#60cdff" />
        <rect x="1.5" y="8.5" width="6" height="6" rx="0.7" fill="#4cc2ff" />
        <rect x="8.5" y="8.5" width="6" height="6" rx="0.7" fill="#4cc2ff" />
      </svg>
    );
  }
  if (themeId === 'win10') {
    return (
      <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
        <polygon points="1.5,3 7,2.2 7,7.5 1.5,7.5" fill="#ffffff" />
        <polygon points="8,2.1 14.5,1.2 14.5,7.5 8,7.5" fill="#ffffff" />
        <polygon points="1.5,8.5 7,8.5 7,13.8 1.5,13" fill="#ffffff" />
        <polygon points="8,8.5 14.5,8.5 14.5,14.8 8,13.9" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className={`${sizeClass} shrink-0`} aria-hidden="true">
      <rect x="1" y="2" width="6" height="5" fill="#ea4335" />
      <rect x="8" y="2" width="7" height="5" fill="#34a853" />
      <rect x="1" y="8" width="6" height="6" fill="#4285f4" />
      <rect x="8" y="8" width="7" height="6" fill="#fbbc05" />
    </svg>
  );
}

export const DesktopWorkspaceView: React.FC<DesktopWorkspaceViewProps> = ({
  shortcuts,
  wallpaperId,
  activeThemeId,
  desktopThemePref,
  globalAdminThemeId,
  hasUnsavedChanges,
  saving,
  isAuthenticated,
  isAdmin,
  userDisplayName,
  userEmail,
  userPhotoUrl,
  projects,
  updates,
  initialLaunchApp = null,
  openAppSignal = null,
  announcementText = null,
  readOnlyNoticeMode = false,
  browserCompatibilityNotice = null,
  renderAppWindow,
  onActiveInternalAppChange,
  onChangeDesktopState,
  onSelectDesktopTheme,
  onReplayThemeIntro,
  onForceSave,
  onResetDefaults,
  onOpenPdfModal,
  onOpenPrivacyModal,
  onOpenQuickInsert,
  onOpenCategoryModal,
  onOpenAdminModal,
  onOpenSettingsModal,
  onSignIn,
  onSignOut,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const desktopAreaRef = useRef<HTMLDivElement | null>(null);
  const zCounterRef = useRef<number>(20);
  const initialLaunchHandledRef = useRef<boolean>(false);
  const lastHandledOpenSeqRef = useRef<number>(-1);

  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [windows, setWindows] = useState<FloatingWindowItem[]>([]);
  const windowsRef = useRef<FloatingWindowItem[]>([]);
  windowsRef.current = windows;
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [enteringWindowIds, setEnteringWindowIds] = useState<Record<string, boolean>>({});
  const [closingWindowIds, setClosingWindowIds] = useState<Record<string, boolean>>({});
  const [minimizingWindowIds, setMinimizingWindowIds] = useState<Record<string, boolean>>({});
  const [morphingWindowIds, setMorphingWindowIds] = useState<Record<string, boolean>>({});
  const [draggingWindowId, setDraggingWindowId] = useState<string | null>(null);
  const windowAnimTimersRef = useRef<Map<string, number>>(new Map());
  const [openMenu, setOpenMenu] = useState<OpenMenuType>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [draggedShortcutId, setDraggedShortcutId] = useState<string | null>(null);
  const [dragOverCell, setDragOverCell] = useState<string | null>(null);
  const [shakeCell, setShakeCell] = useState<string | null>(null);

  const [clockNow, setClockNow] = useState(() => new Date());
  const [statusToast, setStatusToast] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [unreadNotifications, setUnreadNotifications] = useState<number>(2);
  const [liveFeedSearch, setLiveFeedSearch] = useState('');
  const [excessiveMemoryBytes, setExcessiveMemoryBytes] = useState<number | null>(null);
  const [memoryWarningDismissed, setMemoryWarningDismissed] = useState(false);
  const [stackErrorAlert, setStackErrorAlert] = useState<StackOverflowAlertInfo | null>(null);
  const [stackWarningDismissedAtCount, setStackWarningDismissedAtCount] = useState<number | null>(
    null
  );

  // Modals inside Desktop
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customTargetCell, setCustomTargetCell] = useState<{ x: number; y: number } | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customUrl, setCustomUrl] = useState('https://');
  const [customIconKey, setCustomIconKey] = useState('globe');
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [themesModalOpen, setThemesModalOpen] = useState(false);
  const [themesModalTab, setThemesModalTab] = useState<'themes' | 'wallpapers'>('themes');
  const [wallpaperCategoryFilter, setWallpaperCategoryFilter] = useState<
    'all' | DesktopWallpaperCategory
  >('all');
  const [shortcutPropertiesTarget, setShortcutPropertiesTarget] =
    useState<DesktopShortcutItem | null>(null);
  const [copiedShortcutUrl, setCopiedShortcutUrl] = useState(false);

  const openPersonalizationModal = useCallback((tab: 'themes' | 'wallpapers' = 'themes') => {
    setThemesModalTab(tab);
    setThemesModalOpen(true);
  }, []);

  // Dragging floating windows
  const dragSessionRef = useRef<{
    windowId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const clearWindowTimer = useCallback((timerKey: string) => {
    const existing = windowAnimTimersRef.current.get(timerKey);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      windowAnimTimersRef.current.delete(timerKey);
    }
  }, []);

  useEffect(() => {
    const timersMap = windowAnimTimersRef.current;
    return () => {
      for (const timerId of timersMap.values()) {
        window.clearTimeout(timerId);
      }
      timersMap.clear();
    };
  }, []);

  const scheduleEnterAnimation = useCallback(
    (windowId: string) => {
      clearWindowTimer(`enter:${windowId}`);
      clearWindowTimer(`close:${windowId}`);
      clearWindowTimer(`min:${windowId}`);
      setClosingWindowIds((prev) => {
        if (!prev[windowId]) return prev;
        const next = { ...prev };
        delete next[windowId];
        return next;
      });
      setMinimizingWindowIds((prev) => {
        if (!prev[windowId]) return prev;
        const next = { ...prev };
        delete next[windowId];
        return next;
      });
      setEnteringWindowIds((prev) => ({ ...prev, [windowId]: true }));
      const tid = window.setTimeout(() => {
        windowAnimTimersRef.current.delete(`enter:${windowId}`);
        setEnteringWindowIds((prev) => {
          if (!prev[windowId]) return prev;
          const next = { ...prev };
          delete next[windowId];
          return next;
        });
      }, 240);
      windowAnimTimersRef.current.set(`enter:${windowId}`, tid);
    },
    [clearWindowTimer]
  );

  const scheduleBoundsTransition = useCallback(
    (windowId: string) => {
      clearWindowTimer(`morph:${windowId}`);
      setMorphingWindowIds((prev) => ({ ...prev, [windowId]: true }));
      const tid = window.setTimeout(() => {
        windowAnimTimersRef.current.delete(`morph:${windowId}`);
        setMorphingWindowIds((prev) => {
          if (!prev[windowId]) return prev;
          const next = { ...prev };
          delete next[windowId];
          return next;
        });
      }, 270);
      windowAnimTimersRef.current.set(`morph:${windowId}`, tid);
    },
    [clearWindowTimer]
  );

  const showToast = useCallback((text: string, isError = false) => {
    setStatusToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const timer = window.setTimeout(() => setStatusToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [statusToast]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Monitor browser memory (> 200 MB) and JS stack overflow errors
  useEffect(() => {
    const checkMemory = () => {
      const mem = readBrowserMemory();
      if (mem.supported && mem.usedJSHeapBytes !== null && mem.usedJSHeapBytes > MEMORY_WARNING_THRESHOLD_BYTES) {
        setExcessiveMemoryBytes(mem.usedJSHeapBytes);
      } else {
        setExcessiveMemoryBytes(null);
        setMemoryWarningDismissed(false);
      }
    };

    checkMemory();
    const timer = window.setInterval(checkMemory, 4000);

    const handleRuntimeError = (event: ErrorEvent) => {
      const msg = String(event.message || '');
      const errObj = event.error;
      const isStackOverflow =
        errObj instanceof RangeError ||
        /maximum call stack|stack overflow|too much recursion/i.test(msg);
      if (isStackOverflow) {
        setStackErrorAlert({
          message: msg || 'Estouro de pilha (Maximum call stack size exceeded).',
          detectedAt: new Date(),
        });
      }
    };

    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
      const isStackOverflow =
        reason instanceof RangeError ||
        /maximum call stack|stack overflow|too much recursion/i.test(msg);
      if (isStackOverflow) {
        setStackErrorAlert({
          message: msg || 'Estouro de pilha assíncrono detectado.',
          detectedAt: new Date(),
        });
      }
    };

    window.addEventListener('error', handleRuntimeError);
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('error', handleRuntimeError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  useEffect(() => {
    if (windows.length < WINDOW_STACK_WARN_LIMIT) {
      setStackWarningDismissedAtCount(null);
    }
  }, [windows.length]);

  // Global mouse drag handlers for floating windows
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const sess = dragSessionRef.current;
      if (!sess) return;
      const areaRect = desktopAreaRef.current?.getBoundingClientRect();
      const maxW = areaRect ? Math.max(240, areaRect.width - 140) : 960;
      const maxH = areaRect ? Math.max(180, areaRect.height - 60) : 520;
      const nextX = Math.max(0, Math.min(maxW, sess.origX + (e.clientX - sess.startClientX)));
      const nextY = Math.max(0, Math.min(maxH, sess.origY + (e.clientY - sess.startClientY)));

      setWindows((prev) =>
        prev.map((w) =>
          w.id === sess.windowId && !w.maximized ? { ...w, x: nextX, y: nextY } : w
        )
      );
    };

    const handleMouseUp = () => {
      if (dragSessionRef.current) {
        dragSessionRef.current = null;
        setDraggingWindowId(null);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  // Sync browser fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleBrowserFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {
        showToast('Tela cheia bloqueada pelo navegador.', true);
      });
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, [showToast]);

  // Notify parent when active internal app changes (e.g. URL sync for Ecossistema)
  useEffect(() => {
    if (!onActiveInternalAppChange) return;
    const activeWin = windows.find((w) => w.id === activeWindowId && !w.minimized);
    onActiveInternalAppChange(activeWin ? modeToInternalAppId(activeWin.mode) : null);
  }, [activeWindowId, onActiveInternalAppChange, windows]);

  const currentWallpaper = useMemo(
    () => DESKTOP_WALLPAPERS.find((w) => w.id === wallpaperId) || DESKTOP_WALLPAPERS[0],
    [wallpaperId]
  );

  const activeTheme = useMemo(
    () => getSiteThemeDefinition(activeThemeId),
    [activeThemeId]
  );
  const isRetroTheme = activeTheme.id !== 'default';
  const useCustomWallpaper = !isRetroTheme || wallpaperId !== 'default';
  const filteredWallpapers = useMemo(() => {
    if (wallpaperCategoryFilter === 'all') return DESKTOP_WALLPAPERS;
    return DESKTOP_WALLPAPERS.filter((wp) => wp.category === wallpaperCategoryFilter);
  }, [wallpaperCategoryFilter]);
  const wallpaperQuickPicks = useMemo(() => DESKTOP_WALLPAPERS.slice(0, 6), []);
  const isBevelRetro =
    activeTheme.id === 'win1' ||
    activeTheme.id === 'win31' ||
    activeTheme.id === 'win95' ||
    activeTheme.id === 'win98' ||
    activeTheme.id === 'winme';
  const isClassicFrame =
    isBevelRetro ||
    activeTheme.id === 'winxp' ||
    activeTheme.id === 'win7' ||
    activeTheme.id === 'stardew' ||
    activeTheme.id === 'tf2';
  const isLightRetroMenu =
    isClassicFrame && activeTheme.id !== 'tf2'
      ? true
      : activeTheme.id === 'wikidiota' || activeTheme.id === 'genshin';
  const isLightTaskbar = isBevelRetro;
  const lightMenuHoverClass =
    activeTheme.id === 'wikidiota'
      ? 'group rounded hover:bg-[#facc15] hover:text-[#18181b]'
      : activeTheme.id === 'stardew'
      ? 'group rounded hover:bg-[#a8581d] hover:text-white'
      : activeTheme.id === 'genshin'
      ? 'group rounded hover:bg-[#2c3854] hover:text-[#f7e7c4]'
      : activeTheme.id === 'winxp' || activeTheme.id === 'win7'
      ? 'group rounded hover:bg-[#316ac5] hover:text-white'
      : 'group hover:bg-[#000080] hover:text-white';
  const lightMenuIconHoverClass =
    activeTheme.id === 'wikidiota'
      ? 'group-hover:text-[#18181b]'
      : activeTheme.id === 'genshin'
      ? 'group-hover:text-[#f7e7c4]'
      : 'group-hover:text-white';

  const shortcutByCell = useMemo(() => {
    const map = new Map<string, DesktopShortcutItem>();
    for (const s of shortcuts) {
      map.set(`${s.x},${s.y}`, s);
    }
    return map;
  }, [shortcuts]);

  const bringWindowToFront = useCallback(
    (windowId: string) => {
      const target = windowsRef.current.find((w) => w.id === windowId);
      const wasHidden = Boolean(target?.minimized || minimizingWindowIds[windowId] || closingWindowIds[windowId]);
      clearWindowTimer(`close:${windowId}`);
      clearWindowTimer(`min:${windowId}`);
      if (wasHidden) {
        scheduleEnterAnimation(windowId);
      }
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setActiveWindowId(windowId);
      setWindows((prev) =>
        prev.map((w) => (w.id === windowId ? { ...w, minimized: false, zIndex: nextZ } : w))
      );
    },
    [clearWindowTimer, closingWindowIds, minimizingWindowIds, scheduleEnterAnimation]
  );

  const openInternalAppWindow = useCallback(
    (appId: DesktopInternalAppId, forceMaximized?: boolean) => {
      setOpenMenu(null);
      setContextMenu(null);
      const meta = INTERNAL_APP_META[appId];
      const winId = `win_app_${appId}`;
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;

      const existingNow = windowsRef.current.find((w) => w.mode === meta.mode);
      if (existingNow) {
        const willRestore = existingNow.minimized || Boolean(closingWindowIds[existingNow.id]) || Boolean(minimizingWindowIds[existingNow.id]);
        const targetMaximized = forceMaximized ?? existingNow.maximized;
        if (willRestore) {
          scheduleEnterAnimation(existingNow.id);
        } else if (targetMaximized !== existingNow.maximized) {
          scheduleBoundsTransition(existingNow.id);
        }
      } else {
        scheduleEnterAnimation(winId);
      }

      setWindows((prev) => {
        const existing = prev.find((w) => w.mode === meta.mode);
        if (existing) {
          return prev.map((w) =>
            w.id === existing.id
              ? {
                  ...w,
                  minimized: false,
                  maximized: forceMaximized ?? w.maximized,
                  zIndex: nextZ,
                }
              : w
          );
        }

        const offset = (prev.length % 5) * 24;
        const areaWidth =
          desktopAreaRef.current?.clientWidth ||
          (typeof window !== 'undefined' ? window.innerWidth : 1200);
        const areaHeight =
          desktopAreaRef.current?.clientHeight ||
          (typeof window !== 'undefined' ? window.innerHeight - 48 : 680);
        const isNarrowViewport = areaWidth < 768;
        const defaultW = Math.min(1140, Math.max(320, areaWidth - 56));
        const defaultH = Math.min(680, Math.max(300, areaHeight - 44));

        const nextWin: FloatingWindowItem = {
          id: winId,
          title: meta.title,
          url: `internal://tab/${appId}`,
          iconKey: meta.iconKey,
          mode: meta.mode,
          x: Math.max(12, Math.min(areaWidth - defaultW - 12, 32 + offset)),
          y: Math.max(10, Math.min(areaHeight - defaultH - 10, 18 + offset)),
          width: defaultW,
          height: defaultH,
          minimized: false,
          maximized: Boolean(forceMaximized || isNarrowViewport),
          zIndex: nextZ,
          openedAt: Date.now(),
        };

        return [...prev, nextWin];
      });
      setActiveWindowId(winId);
    },
    [closingWindowIds, minimizingWindowIds, scheduleBoundsTransition, scheduleEnterAnimation]
  );

  const openTaskManagerWindow = useCallback(() => {
    setOpenMenu(null);
    setContextMenu(null);
    const winId = 'win_task_manager';
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;

    const existingNow = windowsRef.current.find((w) => w.mode === 'task-manager');
    if (!existingNow || existingNow.minimized || closingWindowIds[existingNow.id] || minimizingWindowIds[existingNow.id]) {
      scheduleEnterAnimation(winId);
    }

    setWindows((prev) => {
      const existing = prev.find((w) => w.mode === 'task-manager');
      if (existing) {
        return prev.map((w) =>
          w.id === existing.id ? { ...w, minimized: false, zIndex: nextZ } : w
        );
      }

      const areaWidth =
        desktopAreaRef.current?.clientWidth ||
        (typeof window !== 'undefined' ? window.innerWidth : 1200);
      const areaHeight =
        desktopAreaRef.current?.clientHeight ||
        (typeof window !== 'undefined' ? window.innerHeight - 48 : 680);
      const isNarrowViewport = areaWidth < 768;
      const defaultW = Math.min(1040, Math.max(320, areaWidth - 56));
      const defaultH = Math.min(660, Math.max(300, areaHeight - 48));

      const nextWin: FloatingWindowItem = {
        id: winId,
        title: 'Gerenciador de Tarefas · Janelas & Memória',
        url: 'internal://task-manager',
        iconKey: 'activity',
        mode: 'task-manager',
        x: Math.max(12, Math.round((areaWidth - defaultW) / 2)),
        y: Math.max(12, Math.round((areaHeight - defaultH) / 2)),
        width: defaultW,
        height: defaultH,
        minimized: false,
        maximized: isNarrowViewport,
        zIndex: nextZ,
        openedAt: Date.now(),
      };

      return [...prev, nextWin];
    });
    setActiveWindowId(winId);
  }, [closingWindowIds, minimizingWindowIds, scheduleEnterAnimation]);

  const openWindowUrl = useCallback(
    (
      title: string,
      rawUrl: string,
      iconKey = 'globe',
      mode: DesktopWindowMode = 'iframe'
    ) => {
      setOpenMenu(null);
      setContextMenu(null);

      if (mode === 'iframe') {
        const internal = parseInternalAction(rawUrl);
        if (internal) {
          if (internal.kind === 'tab') {
            if (internal.tab === 'desktop') return;
            openInternalAppWindow(internal.tab);
            return;
          }
          if (internal.action === 'pdf') {
            onOpenPdfModal();
            return;
          }
          if (internal.action === 'privacy') {
            onOpenPrivacyModal('anti-tracking');
            return;
          }
          if (internal.action === 'live-updates') {
            mode = 'live-updates';
          }
        }
      }

      if (mode === 'live-updates') {
        const existingLive = windows.find((w) => w.mode === 'live-updates');
        if (existingLive) {
          bringWindowToFront(existingLive.id);
          return;
        }
      }

      const safeUrl =
        mode === 'live-updates' ? 'internal://live-updates' : sanitizeDesktopUrl(rawUrl);
      if (!safeUrl) {
        showToast('URL inválida ou bloqueada por segurança.', true);
        return;
      }

      zCounterRef.current += 1;
      const offset = (windows.length % 5) * 28;
      const areaWidth = desktopAreaRef.current?.clientWidth || 1000;
      const areaHeight = desktopAreaRef.current?.clientHeight || 560;
      const isNarrowViewport = areaWidth < 768;
      const defaultW = Math.min(920, Math.max(320, areaWidth - 72));
      const defaultH = Math.min(580, Math.max(260, areaHeight - 56));

      const winId = `win_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nextWin: FloatingWindowItem = {
        id: winId,
        title: sanitizeTextForDisplay(title, BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_TITLE_MAX),
        url: safeUrl,
        iconKey,
        mode,
        x: Math.max(12, Math.min(areaWidth - defaultW - 12, 36 + offset)),
        y: Math.max(12, Math.min(areaHeight - defaultH - 12, 24 + offset)),
        width: defaultW,
        height: defaultH,
        minimized: false,
        maximized: isNarrowViewport,
        zIndex: zCounterRef.current,
        openedAt: Date.now(),
      };

      scheduleEnterAnimation(winId);
      setWindows((prev) => [...prev, nextWin]);
      setActiveWindowId(winId);
    },
    [
      bringWindowToFront,
      onOpenPdfModal,
      onOpenPrivacyModal,
      openInternalAppWindow,
      scheduleEnterAnimation,
      showToast,
      windows,
    ]
  );

  // Deep-link initial launch (e.g., ?eco=UID opens Ecossistema maximized inside Desktop)
  useEffect(() => {
    if (initialLaunchHandledRef.current || !initialLaunchApp) return;
    initialLaunchHandledRef.current = true;
    openInternalAppWindow(initialLaunchApp, initialLaunchApp === 'ecosystem');
  }, [initialLaunchApp, openInternalAppWindow]);

  // External open signal from parent (e.g., Commit promoted to Planilha, or Daily -> Planilha)
  useEffect(() => {
    if (!openAppSignal || openAppSignal.seq === lastHandledOpenSeqRef.current) return;
    lastHandledOpenSeqRef.current = openAppSignal.seq;
    openInternalAppWindow(openAppSignal.app, openAppSignal.maximized);
  }, [openAppSignal, openInternalAppWindow]);

  const closeWindowsByIds = useCallback(
    (rawIds: string[]) => {
      const ids = rawIds.filter((id) => !closingWindowIds[id]);
      if (ids.length === 0) return;
      const idSet = new Set(ids);

      if (activeWindowId && idSet.has(activeWindowId)) {
        const nextTop = windowsRef.current
          .filter((w) => !w.minimized && !idSet.has(w.id) && !closingWindowIds[w.id])
          .sort((a, b) => a.zIndex - b.zIndex)
          .slice(-1)[0];
        setActiveWindowId(nextTop ? nextTop.id : null);
      }

      setClosingWindowIds((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });

      for (const id of ids) {
        clearWindowTimer(`enter:${id}`);
        clearWindowTimer(`close:${id}`);
        const tid = window.setTimeout(() => {
          windowAnimTimersRef.current.delete(`close:${id}`);
          setWindows((prev) => prev.filter((w) => w.id !== id));
          setClosingWindowIds((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
          setMorphingWindowIds((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }, 170);
        windowAnimTimersRef.current.set(`close:${id}`, tid);
      }
    },
    [activeWindowId, clearWindowTimer, closingWindowIds]
  );

  const minimizeWindowsByIds = useCallback(
    (rawIds: string[]) => {
      const ids = rawIds.filter((id) => !minimizingWindowIds[id] && !closingWindowIds[id]);
      if (ids.length === 0) return;
      const idSet = new Set(ids);

      if (activeWindowId && idSet.has(activeWindowId)) {
        const nextVisible = windowsRef.current
          .filter((w) => !w.minimized && !idSet.has(w.id) && !minimizingWindowIds[w.id])
          .sort((a, b) => a.zIndex - b.zIndex)
          .slice(-1)[0];
        setActiveWindowId(nextVisible ? nextVisible.id : null);
      }

      setMinimizingWindowIds((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });

      for (const id of ids) {
        clearWindowTimer(`enter:${id}`);
        clearWindowTimer(`min:${id}`);
        const tid = window.setTimeout(() => {
          windowAnimTimersRef.current.delete(`min:${id}`);
          setWindows((prev) =>
            prev.map((w) => (w.id === id ? { ...w, minimized: true } : w))
          );
          setMinimizingWindowIds((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }, 175);
        windowAnimTimersRef.current.set(`min:${id}`, tid);
      }
    },
    [activeWindowId, clearWindowTimer, closingWindowIds, minimizingWindowIds]
  );

  const handleCloseWindow = (windowId: string) => {
    closeWindowsByIds([windowId]);
  };

  const handleMinimizeWindow = (windowId: string) => {
    minimizeWindowsByIds([windowId]);
  };

  // Scoped keyboard shortcuts for Desktop workspace
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setContextMenu(null);
        setShortcutPropertiesTarget(null);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void onForceSave()
          .then(() => showToast('Desktop salvo com sucesso.'))
          .catch(() => showToast('Falha ao salvar desktop.', true));
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm' && activeWindowId) {
        e.preventDefault();
        minimizeWindowsByIds([activeWindowId]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeWindowId, minimizeWindowsByIds, onForceSave, showToast]);

  const handleToggleMaximizeWindow = (windowId: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    scheduleBoundsTransition(windowId);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === windowId
          ? { ...w, maximized: !w.maximized, minimized: false, zIndex: nextZ }
          : w
      )
    );
    setActiveWindowId(windowId);
  };

  const handleRestoreWindowBounds = (windowId: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    scheduleBoundsTransition(windowId);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === windowId
          ? { ...w, maximized: false, minimized: false, zIndex: nextZ }
          : w
      )
    );
    setActiveWindowId(windowId);
  };

  const handleCenterWindow = (windowId: string) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const areaW = rect ? rect.width : 1024;
    const areaH = rect ? Math.max(300, rect.height - 48) : 640;
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    scheduleBoundsTransition(windowId);
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== windowId) return w;
        const safeW = Math.min(Math.max(320, w.width), Math.max(320, areaW - 32));
        const safeH = Math.min(Math.max(260, w.height), Math.max(260, areaH - 32));
        return {
          ...w,
          width: Math.round(safeW),
          height: Math.round(safeH),
          x: Math.max(8, Math.round((areaW - safeW) / 2)),
          y: Math.max(8, Math.round((areaH - safeH) / 2)),
          maximized: false,
          minimized: false,
          zIndex: nextZ,
        };
      })
    );
    setActiveWindowId(windowId);
  };

  const handleDefaultSizeWindow = (windowId: string) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const areaW = rect ? rect.width : 1024;
    const areaH = rect ? Math.max(300, rect.height - 48) : 640;
    const targetW = Math.round(Math.min(860, Math.max(340, areaW - 64)));
    const targetH = Math.round(Math.min(580, Math.max(280, areaH - 64)));
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    scheduleBoundsTransition(windowId);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === windowId
          ? {
              ...w,
              width: targetW,
              height: targetH,
              x: Math.max(8, Math.round((areaW - targetW) / 2)),
              y: Math.max(8, Math.round((areaH - targetH) / 2)),
              maximized: false,
              minimized: false,
              zIndex: nextZ,
            }
          : w
      )
    );
    setActiveWindowId(windowId);
  };

  const handleSnapWindow = (windowId: string, side: 'left' | 'right') => {
    const rect = containerRef.current?.getBoundingClientRect();
    const areaW = rect ? rect.width : 1024;
    const areaH = rect ? Math.max(300, rect.height - 48) : 640;
    const halfW = Math.max(300, Math.floor(areaW / 2));
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    scheduleBoundsTransition(windowId);
    setWindows((prev) =>
      prev.map((w) =>
        w.id === windowId
          ? {
              ...w,
              x: side === 'left' ? 0 : Math.max(0, areaW - halfW),
              y: 0,
              width: halfW,
              height: areaH,
              maximized: false,
              minimized: false,
              zIndex: nextZ,
            }
          : w
      )
    );
    setActiveWindowId(windowId);
  };

  const handleReloadWindow = (windowId: string) => {
    const target = windowsRef.current.find((w) => w.id === windowId);
    if (!target) return;
    if (target.mode === 'iframe') {
      setWindows((prev) =>
        prev.map((w) =>
          w.id === windowId ? { ...w, reloadNonce: (w.reloadNonce || 0) + 1 } : w
        )
      );
      showToast(`Janela "${target.title}" recarregada.`);
      return;
    }
    void onForceSave()
      .then(() => showToast(`Janela "${target.title}" sincronizada.`))
      .catch(() => showToast(`Janela "${target.title}" atualizada localmente.`));
  };

  const handleTaskbarWindowClick = (win: FloatingWindowItem) => {
    if (win.minimized || minimizingWindowIds[win.id]) {
      bringWindowToFront(win.id);
    } else if (activeWindowId === win.id) {
      handleMinimizeWindow(win.id);
    } else {
      bringWindowToFront(win.id);
    }
  };

  const handleShowOrMinimizeAll = () => {
    if (windows.length === 0) return;
    const allMinimized = windows.every((w) => w.minimized);
    if (allMinimized) {
      for (const w of windows) {
        scheduleEnterAnimation(w.id);
      }
      setWindows((prev) => prev.map((w) => ({ ...w, minimized: false })));
      const last = windows[windows.length - 1];
      if (last) setActiveWindowId(last.id);
    } else {
      minimizeWindowsByIds(windows.filter((w) => !w.minimized).map((w) => w.id));
    }
  };

  const handleDropOnCell = (targetX: number, targetY: number) => {
    setDragOverCell(null);
    if (!draggedShortcutId) return;

    const existingAtTarget = shortcuts.find(
      (s) => s.id !== draggedShortcutId && s.x === targetX && s.y === targetY
    );
    if (existingAtTarget) {
      const cellKey = `${targetX},${targetY}`;
      setShakeCell(cellKey);
      window.setTimeout(() => setShakeCell(null), 500);
      showToast('Esta célula da grade já possui um atalho.', true);
      setDraggedShortcutId(null);
      return;
    }

    const next = shortcuts.map((s) =>
      s.id === draggedShortcutId ? { ...s, x: targetX, y: targetY } : s
    );
    onChangeDesktopState(next);
    setDraggedShortcutId(null);
  };

  const handleRemoveShortcut = (shortcutId: string) => {
    const next = shortcuts.filter((s) => s.id !== shortcutId);
    onChangeDesktopState(next);
    setContextMenu(null);
    showToast('Atalho removido do desktop.');
  };

  const handleAddShortcut = (
    title: string,
    rawUrl: string,
    iconKey: string,
    source: DesktopShortcutItem['source'],
    preferredCell?: { x: number; y: number } | null
  ): boolean => {
    if (shortcuts.length >= BLUEPRINT_LIMITS.DESKTOP_SHORTCUTS_MAX) {
      showToast(
        `Limite máximo de ${BLUEPRINT_LIMITS.DESKTOP_SHORTCUTS_MAX} atalhos atingido.`,
        true
      );
      return false;
    }

    const safeUrl = sanitizeDesktopUrl(rawUrl);
    if (!safeUrl) {
      setCustomFormError('Informe uma URL válida iniciando com https:// ou http://.');
      return false;
    }

    const cleanTitle = sanitizeTextForDisplay(
      title,
      BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_TITLE_MAX
    );
    if (!cleanTitle) {
      setCustomFormError('Informe um título para o atalho.');
      return false;
    }

    const preferredFree =
      preferredCell &&
      !shortcuts.some((s) => s.x === preferredCell.x && s.y === preferredCell.y)
        ? preferredCell
        : findEmptyGridPosition(shortcuts);

    if (!preferredFree) {
      showToast('Não há espaço livre na grade 16×16 do desktop.', true);
      return false;
    }

    const nextShortcut: DesktopShortcutItem = {
      id: `sc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      url: safeUrl,
      iconKey: iconKey.slice(0, 300) || 'globe',
      x: preferredFree.x,
      y: preferredFree.y,
      source,
    };

    onChangeDesktopState([...shortcuts, nextShortcut]);
    showToast(`Atalho "${cleanTitle}" adicionado ao desktop.`);
    return true;
  };

  const handleCreateCustomShortcutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomFormError(null);
    const added = handleAddShortcut(
      customTitle,
      customUrl,
      customIconKey,
      'custom',
      customTargetCell
    );
    if (added) {
      setCustomModalOpen(false);
      setCustomTargetCell(null);
      setCustomTitle('');
      setCustomUrl('https://');
      setCustomIconKey('globe');
    }
  };

  const handleDesktopContextMenu = (
    e: React.MouseEvent,
    cellCoords: { x: number; y: number } | null,
    shortcut: DesktopShortcutItem | null
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setOpenMenu(null);

    const rect = containerRef.current?.getBoundingClientRect();
    const relX = rect ? Math.min(e.clientX - rect.left, rect.width - 235) : e.clientX;
    const relY = rect ? Math.min(e.clientY - rect.top, rect.height - 240) : e.clientY;

    setContextMenu({
      x: Math.max(8, relX),
      y: Math.max(8, relY),
      scope: 'desktop',
      targetCell: cellCoords,
      targetShortcut: shortcut,
      targetWindowId: null,
    });
  };

  const handleTaskbarContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpenMenu(null);

    const rect = containerRef.current?.getBoundingClientRect();
    const relX = rect ? Math.min(e.clientX - rect.left, rect.width - 268) : e.clientX;
    const relY = rect ? Math.max(8, rect.height - 48 - 196) : Math.max(8, e.clientY - 196);

    setContextMenu({
      x: Math.max(8, relX),
      y: relY,
      scope: 'taskbar',
      targetCell: null,
      targetShortcut: null,
      targetWindowId: null,
    });
  };

  const handleWindowHeaderContextMenu = (
    e: React.MouseEvent,
    win: FloatingWindowItem,
    fromIconButton = false,
    fromTaskbarButton = false
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setOpenMenu(null);
    if (!fromTaskbarButton) {
      bringWindowToFront(win.id);
    }

    const rect = containerRef.current?.getBoundingClientRect();
    const menuW = 256;
    const menuH = win.mode === 'iframe' ? 375 : 340;
    const anchorX = fromIconButton
      ? e.currentTarget.getBoundingClientRect().left
      : e.clientX;
    const anchorY = fromIconButton
      ? e.currentTarget.getBoundingClientRect().bottom + 2
      : fromTaskbarButton
      ? e.currentTarget.getBoundingClientRect().top - menuH - 6
      : e.clientY;
    const relX = rect
      ? Math.min(anchorX - rect.left, rect.width - menuW - 8)
      : anchorX;
    const relY = rect
      ? Math.min(anchorY - rect.top, rect.height - 48 - menuH - 8)
      : anchorY;

    setContextMenu({
      x: Math.max(8, relX),
      y: Math.max(8, relY),
      scope: 'window-header',
      targetCell: null,
      targetShortcut: null,
      targetWindowId: win.id,
      targetMenuItem: null,
    });
  };

  const handleMenuItemContextMenu = (
    e: React.MouseEvent,
    payload: MenuItemContextPayload
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    const menuW = 256;
    const menuH = payload.url ? (payload.url.startsWith('internal://') ? 225 : 265) : 130;
    const relX = rect
      ? Math.min(e.clientX - rect.left, rect.width - menuW - 8)
      : e.clientX;
    const relY = rect
      ? Math.min(e.clientY - rect.top, rect.height - 48 - menuH - 8)
      : e.clientY;

    setContextMenu({
      x: Math.max(8, relX),
      y: Math.max(8, relY),
      scope: 'menu-item',
      targetCell: null,
      targetShortcut: null,
      targetWindowId: null,
      targetMenuItem: payload,
    });
  };

  const handleWindowBodyContextMenu = (
    e: React.MouseEvent,
    win: FloatingWindowItem
  ) => {
    // Preserve custom context menus handled by embedded OS apps (e.g., Campo Minado, Explorador, Paint)
    if (e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    setOpenMenu(null);
    bringWindowToFront(win.id);

    const rawTarget = e.target as HTMLElement | null;
    const inputTarget = rawTarget?.closest('input, textarea') as
      | HTMLInputElement
      | HTMLTextAreaElement
      | null;
    const contentEditableTarget = rawTarget?.closest(
      '[contenteditable="true"], [contenteditable=""]'
    ) as HTMLElement | null;
    const isEditableTarget = Boolean(
      (inputTarget && !inputTarget.readOnly && !inputTarget.disabled) ||
        contentEditableTarget
    );

    let selectedText = '';
    if (
      inputTarget &&
      typeof inputTarget.selectionStart === 'number' &&
      typeof inputTarget.selectionEnd === 'number' &&
      inputTarget.selectionEnd > inputTarget.selectionStart
    ) {
      selectedText = inputTarget.value.slice(
        inputTarget.selectionStart,
        inputTarget.selectionEnd
      );
    } else if (typeof window !== 'undefined') {
      selectedText = window.getSelection()?.toString() || '';
    }

    const rect = containerRef.current?.getBoundingClientRect();
    const menuW = 264;
    const menuH = 330;
    const relX = rect
      ? Math.min(e.clientX - rect.left, rect.width - menuW - 8)
      : e.clientX;
    const relY = rect
      ? Math.min(e.clientY - rect.top, rect.height - 48 - menuH - 8)
      : e.clientY;

    setContextMenu({
      x: Math.max(8, relX),
      y: Math.max(8, relY),
      scope: 'window-body',
      targetCell: null,
      targetShortcut: null,
      targetWindowId: win.id,
      selectedText,
      isEditableTarget,
      editableEl: inputTarget || contentEditableTarget || null,
    });
  };

  const handlePasteIntoElement = async (
    targetEl: HTMLInputElement | HTMLTextAreaElement | HTMLElement | null | undefined
  ) => {
    if (!targetEl) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      targetEl.focus();
      if (
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement
      ) {
        const start = targetEl.selectionStart ?? targetEl.value.length;
        const end = targetEl.selectionEnd ?? targetEl.value.length;
        const nextVal =
          targetEl.value.slice(0, start) + text + targetEl.value.slice(end);
        const nativeSetter = Object.getOwnPropertyDescriptor(
          targetEl instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype,
          'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(targetEl, nextVal);
          targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          targetEl.setRangeText(text, start, end, 'end');
        }
        const nextPos = start + text.length;
        targetEl.setSelectionRange(nextPos, nextPos);
      } else {
        document.execCommand('insertText', false, text);
      }
      showToast('Texto colado.');
    } catch {
      showToast('Use Ctrl+V para colar neste navegador.', true);
    }
  };

  const shieldSnapshot = useMemo(() => getAntiTrackingSnapshot(), []);

  const filteredCatalogLinks = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return ALL_DESKTOP_CATALOG_LINKS;
    return ALL_DESKTOP_CATALOG_LINKS.filter(
      (link) =>
        link.name.toLowerCase().includes(q) ||
        link.description.toLowerCase().includes(q) ||
        link.url.toLowerCase().includes(q)
    );
  }, [catalogSearch]);

  const filteredLiveUpdates = useMemo(() => {
    const q = liveFeedSearch.trim().toLowerCase();
    const list = q
      ? updates.filter((u) =>
          `${u.updateCode} ${u.projectName} ${u.description} ${u.category}`
            .toLowerCase()
            .includes(q)
        )
      : updates;
    return list.slice(0, 40);
  }, [liveFeedSearch, updates]);

  const clockTimeStr = clockNow.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const clockDateStr = clockNow.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <main
      aria-label="Desktop WazzimaGiygg Core"
      data-desktop-theme={activeTheme.id}
      style={isRetroTheme ? { fontFamily: activeTheme.fontFamily } : undefined}
      className="desktop-shell h-dvh w-screen overflow-hidden flex flex-col isolate bg-slate-950"
    >
      {/* Main Full-Viewport Desktop Environment Container */}
      <div
        ref={containerRef}
        onClick={() => {
          setOpenMenu(null);
          setContextMenu(null);
        }}
        style={useCustomWallpaper ? undefined : { background: activeTheme.desktopBackgroundCss }}
        className={`relative w-full flex-1 overflow-hidden select-none flex flex-col ${
          useCustomWallpaper ? currentWallpaper.surfaceClass : ''
        }`}
      >
        {useCustomWallpaper && (
          <DesktopWallpaperSurface
            wallpaper={currentWallpaper}
            variant="desktop"
            className="absolute inset-0 z-0"
          />
        )}
        {/* Chromium Compatibility Mode Notice */}
        {browserCompatibilityNotice && (
          <div
            role="status"
            className="bg-amber-950/90 backdrop-blur-xs border-b border-amber-500/40 px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] text-amber-100 z-20 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate font-medium">{browserCompatibilityNotice}</span>
            </div>
            <span className="text-[10px] font-mono text-amber-300 whitespace-nowrap shrink-0">
              MODO DE COMPATIBILIDADE CHROMIUM
            </span>
          </div>
        )}

        {/* Optional Admin Announcement / Read-Only Notice Strip */}
        {((announcementText && !announcementDismissed) || readOnlyNoticeMode) && (
          <div className="bg-slate-950/75 backdrop-blur-xs border-b border-white/10 px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] text-slate-200 z-20 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                {announcementText && !announcementDismissed
                  ? announcementText
                  : 'Modo de auditoria e acompanhamento institucional ativo · Registros publicados são somente leitura para visitantes.'}
              </span>
            </div>
            {announcementText && !announcementDismissed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAnnouncementDismissed(true);
                }}
                aria-label="Dispensar aviso"
                className="p-0.5 text-slate-400 hover:text-white rounded cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* 16x16 Interactive Grid Surface + Floating Windows */}
        <div
          ref={desktopAreaRef}
          onContextMenu={(e) => handleDesktopContextMenu(e, null, null)}
          className="relative z-10 flex-1 overflow-hidden"
        >
          {/* Desktop Grid (16x16 on md+, responsive auto-fill grid on mobile) */}
          <div className="hidden md:grid grid-cols-[repeat(16,minmax(0,1fr))] grid-rows-[repeat(16,minmax(0,1fr))] w-full h-full p-2.5 gap-0.5">
            {Array.from({ length: BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE }).map((_, y) =>
              Array.from({ length: BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE }).map((__, x) => {
                const key = `${x},${y}`;
                const icon = shortcutByCell.get(key) || null;
                const isDragOver = dragOverCell === key;
                const isShake = shakeCell === key;

                return (
                  <div
                    key={key}
                    onContextMenu={(e) => handleDesktopContextMenu(e, { x, y }, icon)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverCell !== key) setDragOverCell(key);
                    }}
                    onDragLeave={() => {
                      if (dragOverCell === key) setDragOverCell(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnCell(x, y);
                    }}
                    className={`relative rounded transition-colors flex items-center justify-center ${
                      isDragOver
                        ? 'bg-sky-500/35 ring-1 ring-sky-300/60'
                        : currentWallpaper.gridLineClass
                    } ${isShake ? 'animate-pulse bg-rose-500/30' : ''}`}
                  >
                    {icon && (
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          setDraggedShortcutId(icon.id);
                          e.dataTransfer.setData('text/plain', icon.id);
                        }}
                        onDragEnd={() => {
                          setDraggedShortcutId(null);
                          setDragOverCell(null);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openWindowUrl(icon.title, icon.url, icon.iconKey);
                        }}
                        onContextMenu={(e) => handleDesktopContextMenu(e, { x, y }, icon)}
                        title={`${icon.title} — Clique para abrir ou arraste para mover`}
                        className={`w-full h-full flex flex-col items-center justify-center gap-1 p-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer ${
                          activeTheme.id === 'win1' ||
                          activeTheme.id === 'win31' ||
                          activeTheme.id === 'wikidiota'
                            ? 'hover:bg-black/15'
                            : 'hover:bg-white/15'
                        } ${draggedShortcutId === icon.id ? 'opacity-50' : ''}`}
                      >
                        <span
                          className={
                            activeTheme.id === 'win31'
                              ? 'text-slate-900 bg-white/85 p-1 border border-black'
                              : activeTheme.id === 'win1'
                              ? 'text-black bg-white p-1 border-2 border-black'
                              : activeTheme.id === 'wikidiota'
                              ? 'text-[#18181b] bg-[#fef9c3] p-1 border border-[#18181b] rounded'
                              : 'text-white drop-shadow'
                          }
                        >
                          {renderDesktopIcon(icon.iconKey, 'w-5 h-5')}
                        </span>
                        <span
                          style={{
                            backgroundColor: activeTheme.iconLabelBg,
                            color: activeTheme.iconLabelText,
                          }}
                          className={`text-[10px] leading-tight font-medium px-1 py-0.5 max-w-full truncate ${
                            activeTheme.id === 'win1'
                              ? 'border border-black'
                              : activeTheme.id === 'default' ||
                                activeTheme.id === 'winxp' ||
                                activeTheme.id === 'win7' ||
                                activeTheme.id === 'win11' ||
                                activeTheme.id === 'wikidiota' ||
                                activeTheme.id === 'stardew' ||
                                activeTheme.id === 'tf2' ||
                                activeTheme.id === 'genshin'
                              ? 'rounded'
                              : ''
                          }`}
                        >
                          {icon.title}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Mobile / Tablet Responsive Grid Fallback */}
          <div className="md:hidden grid grid-cols-3 sm:grid-cols-4 gap-2.5 p-3 overflow-y-auto h-full content-start">
            {shortcuts.map((icon) => (
              <button
                key={`mob-${icon.id}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openWindowUrl(icon.title, icon.url, icon.iconKey);
                }}
                onContextMenu={(e) =>
                  handleDesktopContextMenu(e, { x: icon.x, y: icon.y }, icon)
                }
                className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg cursor-pointer min-h-[76px] ${
                  activeTheme.id === 'win31' || activeTheme.id === 'win1'
                    ? 'bg-white/90 border-2 border-black text-black'
                    : activeTheme.id === 'wikidiota'
                    ? 'bg-[#fef9c3] border-2 border-[#18181b] text-[#18181b]'
                    : 'bg-white/10 border border-white/15 text-white hover:bg-white/20'
                }`}
              >
                {renderDesktopIcon(icon.iconKey, 'w-6 h-6')}
                <span className="text-[11px] font-medium text-center line-clamp-2 leading-tight">
                  {icon.title}
                </span>
              </button>
            ))}
          </div>

          {/* Floating Windows Layer */}
          {windows.map((win) => {
            if (win.minimized) return null;
            const isActive = activeWindowId === win.id;
            const isEntering = Boolean(enteringWindowIds[win.id]);
            const isClosing = Boolean(closingWindowIds[win.id]);
            const isMinimizing = Boolean(minimizingWindowIds[win.id]);
            const isMorphing = Boolean(morphingWindowIds[win.id]) && draggingWindowId !== win.id;
            const internalAppId = modeToInternalAppId(win.mode);
            const hasLightTitlebar =
              activeTheme.id === 'win7' ||
              activeTheme.id === 'win11' ||
              activeTheme.id === 'wikidiota' ||
              (!isActive &&
                (activeTheme.id === 'win1' ||
                  activeTheme.id === 'win31' ||
                  activeTheme.id === 'win10' ||
                  activeTheme.id === 'genshin'));

            const winCtrlClass =
              activeTheme.id === 'winxp'
                ? 'w-6 h-6 rounded border border-white/70 bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer'
                : activeTheme.id === 'win7'
                ? 'w-7 h-5 rounded-sm border border-white/60 bg-white/40 hover:bg-white/65 text-[#091e3a] flex items-center justify-center cursor-pointer'
                : activeTheme.id === 'win10'
                ? `w-8 h-6 flex items-center justify-center cursor-pointer transition-colors ${
                    isActive
                      ? 'text-white hover:bg-white/20'
                      : 'text-slate-700 hover:bg-black/10'
                  }`
                : activeTheme.id === 'win11'
                ? 'w-7 h-6 rounded-md text-slate-800 hover:bg-black/10 flex items-center justify-center cursor-pointer transition-colors'
                : activeTheme.id === 'wikidiota'
                ? 'w-6 h-5 rounded border border-[#18181b] bg-white hover:bg-[#18181b] hover:text-white text-[#18181b] flex items-center justify-center cursor-pointer'
                : activeTheme.id === 'stardew'
                ? 'w-6 h-5 rounded border border-[#753915] bg-[#fdf0ce] hover:bg-[#f7d99c] text-[#431e08] flex items-center justify-center cursor-pointer'
                : activeTheme.id === 'tf2'
                ? 'w-6 h-5 rounded border border-white/25 bg-black/25 hover:bg-black/45 text-[#faf5ed] flex items-center justify-center cursor-pointer'
                : activeTheme.id === 'genshin'
                ? `w-6 h-6 rounded-full border border-[#d3bc8e]/60 flex items-center justify-center cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#d3bc8e]/15 text-[#f7e7c4] hover:bg-[#d3bc8e]/35'
                      : 'bg-black/10 text-slate-700 hover:bg-black/20'
                  }`
                : isBevelRetro
                ? 'w-5 h-5 desktop-bevel-outset flex items-center justify-center cursor-pointer text-black'
                : 'w-6 h-6 rounded bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer';

            const animStateClass = isClosing
              ? 'desktop-window-closing'
              : isMinimizing
              ? 'desktop-window-minimizing'
              : isEntering
              ? 'desktop-window-enter'
              : '';

            return (
              <div
                key={win.id}
                data-window-id={win.id}
                onClick={(e) => {
                  e.stopPropagation();
                  bringWindowToFront(win.id);
                }}
                onContextMenu={(e) => handleWindowBodyContextMenu(e, win)}
                style={
                  win.maximized
                    ? {
                        top: '0px',
                        left: '0px',
                        width: '100%',
                        height: '100%',
                        zIndex: win.zIndex,
                        backgroundColor: activeTheme.windowFrameBg,
                        border: isRetroTheme ? activeTheme.windowBorderCss : undefined,
                        borderRadius: '0px',
                      }
                    : {
                        top: `${win.y}px`,
                        left: `${win.x}px`,
                        width: `${win.width}px`,
                        height: `${win.height}px`,
                        zIndex: win.zIndex,
                        backgroundColor: activeTheme.windowFrameBg,
                        border: isRetroTheme ? activeTheme.windowBorderCss : undefined,
                        borderRadius: `${activeTheme.windowRadiusPx}px`,
                      }
                }
                className={`desktop-window ${animStateClass} ${
                  isMorphing ? 'desktop-window-bounds-transition' : ''
                } absolute flex flex-col text-slate-900 overflow-hidden ${
                  win.maximized
                    ? 'rounded-none'
                    : 'resize min-w-[300px] min-h-[240px]'
                } ${
                  isClassicFrame
                    ? 'p-[2px]'
                    : isRetroTheme
                    ? ''
                    : `shadow-2xl border ${
                        isActive ? 'border-sky-500 ring-1 ring-sky-400/50' : 'border-slate-700/60'
                      }`
                }`}
              >
                {/* Window Header (Draggable) */}
                <div
                  onMouseDown={(e) => {
                    if (win.maximized) return;
                    if ((e.target as HTMLElement).closest('button, a')) return;
                    e.stopPropagation();
                    bringWindowToFront(win.id);
                    setDraggingWindowId(win.id);
                    dragSessionRef.current = {
                      windowId: win.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: win.x,
                      origY: win.y,
                    };
                  }}
                  onDoubleClick={() => handleToggleMaximizeWindow(win.id)}
                  onContextMenu={(e) => handleWindowHeaderContextMenu(e, win)}
                  style={{
                    background: isActive
                      ? activeTheme.titlebarCss
                      : activeTheme.inactiveTitlebarCss,
                    color: isActive
                      ? activeTheme.titleTextColor
                      : activeTheme.inactiveTitleTextColor,
                  }}
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-2 select-none shrink-0 ${
                    win.maximized ? '' : 'cursor-move'
                  } ${
                    activeTheme.id === 'win1' || activeTheme.id === 'win31'
                      ? 'border-b border-black'
                      : activeTheme.id === 'win11' || (activeTheme.id === 'win10' && !isActive)
                      ? 'border-b border-slate-200'
                      : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleWindowHeaderContextMenu(e, win, true);
                      }}
                      title="Menu da janela"
                      aria-label="Abrir menu da janela"
                      className={`shrink-0 p-0.5 rounded cursor-pointer transition-colors ${
                        hasLightTitlebar ? 'hover:bg-black/10' : 'hover:bg-white/20'
                      }`}
                    >
                      {renderDesktopIcon(win.iconKey, 'w-4 h-4')}
                    </button>
                    <span className="text-xs font-semibold truncate">{win.title}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {win.mode === 'iframe' && (
                      <a
                        href={win.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        title="Abrir em nova guia caso o site bloqueie incorporação"
                        className={`px-2 py-0.5 text-[11px] font-medium inline-flex items-center gap-1 no-underline rounded ${
                          hasLightTitlebar
                            ? 'bg-black/10 hover:bg-black/20 text-slate-900 border border-black/15'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                        }`}
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span className="hidden sm:inline">Nova guia</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMinimizeWindow(win.id);
                      }}
                      title="Minimizar"
                      aria-label="Minimizar janela"
                      style={
                        isBevelRetro
                          ? {
                              backgroundColor: activeTheme.closeBtnBgCss,
                              color: activeTheme.closeBtnTextColor,
                            }
                          : undefined
                      }
                      className={winCtrlClass}
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMaximizeWindow(win.id);
                      }}
                      title={win.maximized ? 'Restaurar tamanho' : 'Maximizar'}
                      aria-label={win.maximized ? 'Restaurar janela' : 'Maximizar janela'}
                      style={
                        isBevelRetro
                          ? {
                              backgroundColor: activeTheme.closeBtnBgCss,
                              color: activeTheme.closeBtnTextColor,
                            }
                          : undefined
                      }
                      className={winCtrlClass}
                    >
                      <Square className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseWindow(win.id);
                      }}
                      title="Fechar"
                      aria-label="Fechar janela"
                      style={
                        activeTheme.id === 'winxp' ||
                        activeTheme.id === 'win7' ||
                        activeTheme.id === 'wikidiota' ||
                        activeTheme.id === 'stardew' ||
                        activeTheme.id === 'tf2'
                          ? {
                              background: activeTheme.closeBtnBgCss,
                              color: activeTheme.closeBtnTextColor,
                            }
                          : isBevelRetro
                          ? {
                              backgroundColor: activeTheme.closeBtnBgCss,
                              color: activeTheme.closeBtnTextColor,
                            }
                          : undefined
                      }
                      className={
                        activeTheme.id === 'winxp'
                          ? 'w-6 h-6 rounded border border-white flex items-center justify-center cursor-pointer shadow-xs'
                          : activeTheme.id === 'win7'
                          ? 'w-8 h-5 rounded-sm border border-white/75 flex items-center justify-center cursor-pointer shadow-xs'
                          : activeTheme.id === 'win10'
                          ? `w-8 h-6 flex items-center justify-center cursor-pointer transition-colors hover:bg-[#e81123] hover:text-white ${
                              isActive ? 'text-white' : 'text-slate-700'
                            }`
                          : activeTheme.id === 'win11'
                          ? 'w-7 h-6 rounded-md text-slate-800 hover:bg-[#c42b1c] hover:text-white flex items-center justify-center cursor-pointer transition-colors'
                          : activeTheme.id === 'wikidiota'
                          ? 'w-6 h-5 rounded border border-[#18181b] flex items-center justify-center cursor-pointer'
                          : activeTheme.id === 'stardew'
                          ? 'w-6 h-5 rounded border border-[#753915] flex items-center justify-center cursor-pointer'
                          : activeTheme.id === 'tf2'
                          ? 'w-6 h-5 rounded border border-white/30 flex items-center justify-center cursor-pointer'
                          : activeTheme.id === 'genshin'
                          ? `w-6 h-6 rounded-full border border-[#d3bc8e]/60 flex items-center justify-center cursor-pointer transition-colors hover:bg-rose-700 hover:text-white ${
                              isActive ? 'bg-[#d3bc8e]/20 text-[#f7e7c4]' : 'bg-black/10 text-slate-700'
                            }`
                          : isBevelRetro
                          ? winCtrlClass
                          : 'w-6 h-6 rounded bg-white/15 hover:bg-rose-600 flex items-center justify-center cursor-pointer'
                      }
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Window Content Body */}
                {internalAppId ? (
                  <div className="flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-5 select-text min-h-0">
                    {renderAppWindow(internalAppId)}
                  </div>
                ) : win.mode === 'task-manager' ? (
                  <div className="flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-5 select-text min-h-0">
                    <TaskManagerWindowContent
                      windows={windows}
                      activeWindowId={activeWindowId}
                      updatesCount={updates.length}
                      projectsCount={projects.length}
                      shortcutsCount={shortcuts.length}
                      shortcuts={shortcuts.map((s) => ({
                        id: s.id,
                        title: s.title,
                        url: s.url,
                        iconKey: s.iconKey,
                        source: s.source,
                      }))}
                      availableApps={(Object.entries(INTERNAL_APP_META) as Array<
                        [DesktopInternalAppId, { title: string; iconKey: string; mode: DesktopWindowMode }]
                      >).map(([id, meta]) => ({
                        id,
                        title: meta.title,
                        iconKey: meta.iconKey,
                      }))}
                      activeThemeName={activeTheme.name}
                      userDisplayName={userDisplayName}
                      userEmail={userEmail}
                      isAuthenticated={isAuthenticated}
                      isAdmin={isAdmin}
                      stackErrorAlert={stackErrorAlert}
                      onDismissStackError={() => setStackErrorAlert(null)}
                      renderWindowIcon={renderDesktopIcon}
                      onFocusWindow={bringWindowToFront}
                      onMinimizeWindow={handleMinimizeWindow}
                      onToggleMaximizeWindow={handleToggleMaximizeWindow}
                      onReloadWindow={handleReloadWindow}
                      onCloseWindow={handleCloseWindow}
                      onMinimizeAll={() => {
                        minimizeWindowsByIds(windows.filter((w) => !w.minimized).map((w) => w.id));
                      }}
                      onCloseOtherWindows={() => {
                        closeWindowsByIds(
                          windows.filter((w) => w.mode !== 'task-manager').map((w) => w.id)
                        );
                        setActiveWindowId(win.id);
                      }}
                      onOpenInternalApp={(appId) =>
                        openInternalAppWindow(appId as DesktopInternalAppId)
                      }
                      onOpenUrl={(title, url, iconKey) => openWindowUrl(title, url, iconKey)}
                    />
                  </div>
                ) : win.mode === 'live-updates' ? (
                  <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-3 select-text">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          Monitor de Updates Sincronizados ({updates.length})
                        </h4>
                        <p className="text-xs text-slate-500">
                          {projects.length} projeto(s) ativo(s) · clique para abrir na Planilha
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="search"
                          value={liveFeedSearch}
                          onChange={(e) => setLiveFeedSearch(e.target.value)}
                          placeholder="Filtrar updates..."
                          className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => openInternalAppWindow('sheet')}
                          className="h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                        >
                          Ir para Planilha
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
                      {filteredLiveUpdates.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500">
                          Nenhum update correspondente encontrado.
                        </p>
                      ) : (
                        filteredLiveUpdates.map((item) => (
                          <div
                            key={item.id}
                            className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-emerald-800">
                                  {item.updateCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-slate-900">
                                  {item.projectName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-500">{item.category}</span>
                              </div>
                              <p className="text-slate-700 leading-snug">{item.description}</p>
                            </div>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                              {item.createdAt
                                ? item.createdAt.toDate().toLocaleDateString('pt-BR')
                                : 'Agora'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col bg-white min-h-0">
                    <div className="px-3 py-1 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span className="font-mono truncate">{win.url}</span>
                      <a
                        href={win.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-blue-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        Abrir externamente
                      </a>
                    </div>
                    {isSameOriginDesktopUrl(win.url) ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 bg-slate-50 text-slate-700">
                        <ShieldAlert className="w-8 h-8 text-amber-600" />
                        <p className="text-sm font-semibold text-slate-900">
                          Visualização embutida bloqueada por segurança
                        </p>
                        <p className="text-xs max-w-md text-slate-600">
                          Por proteção contra escape de isolamento, endereços do próprio portal não são carregados dentro de janelas incorporadas.
                        </p>
                        <a
                          href={win.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          referrerPolicy="no-referrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Abrir em nova aba
                        </a>
                      </div>
                    ) : (
                      <iframe
                        key={`${win.id}:${win.reloadNonce || 0}`}
                        src={win.url}
                        title={win.title}
                        referrerPolicy="no-referrer"
                        sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                        className="w-full flex-1 border-0 bg-white"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Alerts & Status Toasts (Memory > 200MB, Window Stack Overflow & Toasts) */}
        <div className="absolute bottom-14 right-4 z-40 flex flex-col items-end gap-2 max-w-[calc(100%-2rem)] sm:max-w-md pointer-events-none">
          {excessiveMemoryBytes !== null && !memoryWarningDismissed && (
            <div
              role="alert"
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto w-full bg-rose-950/95 border border-rose-400/60 text-rose-50 rounded-xl px-3.5 py-2.5 text-xs shadow-2xl space-y-2 backdrop-blur-sm"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-bold text-white">
                    Uso excessivo de memória ({formatBytes(excessiveMemoryBytes)} &gt; {MEMORY_WARNING_THRESHOLD_MB} MB)
                  </p>
                  <p className="text-rose-200 leading-snug">
                    O navegador ultrapassou {MEMORY_WARNING_THRESHOLD_MB} MB de heap JS. Feche janelas não utilizadas.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => openTaskManagerWindow()}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white text-rose-950 rounded hover:bg-rose-100 cursor-pointer"
                >
                  Gerenciar Tarefas
                </button>
                <button
                  type="button"
                  onClick={() => setMemoryWarningDismissed(true)}
                  className="px-2 py-1 text-[11px] text-rose-200 hover:text-white cursor-pointer"
                >
                  Dispensar
                </button>
              </div>
            </div>
          )}

          {(stackErrorAlert !== null ||
            (windows.length >= WINDOW_STACK_WARN_LIMIT &&
              (stackWarningDismissedAtCount === null ||
                windows.length > stackWarningDismissedAtCount))) && (
            <div
              role="alert"
              onClick={(e) => e.stopPropagation()}
              className={`pointer-events-auto w-full border rounded-xl px-3.5 py-2.5 text-xs shadow-2xl space-y-2 backdrop-blur-sm ${
                stackErrorAlert !== null || windows.length >= WINDOW_STACK_OVERFLOW_LIMIT
                  ? 'bg-rose-950/95 border-rose-400/60 text-rose-50'
                  : 'bg-amber-950/95 border-amber-400/60 text-amber-50'
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    stackErrorAlert !== null || windows.length >= WINDOW_STACK_OVERFLOW_LIMIT
                      ? 'text-rose-300'
                      : 'text-amber-300'
                  }`}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-bold text-white">
                    {stackErrorAlert
                      ? 'Estouro de pilha detectado no sistema'
                      : windows.length >= WINDOW_STACK_OVERFLOW_LIMIT
                      ? `Estouro de pilha de janelas (${windows.length}/${WINDOW_STACK_OVERFLOW_LIMIT})`
                      : `Pilha elevada de janelas (${windows.length} abertas)`}
                  </p>
                  <p className="text-slate-200 leading-snug">
                    {stackErrorAlert
                      ? stackErrorAlert.message
                      : `Muitas janelas empilhadas simultaneamente podem causar lentidão ou estouro de pilha.`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => openTaskManagerWindow()}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                >
                  Gerenciar Tarefas
                </button>
                {windows.length >= WINDOW_STACK_WARN_LIMIT && (
                  <button
                    type="button"
                    onClick={() => {
                      const excessIds = [...windows]
                        .sort((a, b) => b.zIndex - a.zIndex)
                        .slice(3)
                        .map((w) => w.id);
                      closeWindowsByIds(excessIds);
                      showToast('Pilha de janelas reduzida para as 3 mais recentes.');
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-500 cursor-pointer"
                  >
                    Fechar excedentes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (stackErrorAlert) setStackErrorAlert(null);
                    setStackWarningDismissedAtCount(windows.length);
                  }}
                  className="px-2 py-1 text-[11px] text-slate-200 hover:text-white cursor-pointer"
                >
                  Dispensar
                </button>
              </div>
            </div>
          )}

          {statusToast && (
            <div
              role="status"
              className={`pointer-events-auto px-3.5 py-2 rounded-lg text-xs font-medium text-white shadow-lg ${
                statusToast.isError ? 'bg-rose-600' : 'bg-emerald-700'
              }`}
            >
              {statusToast.text}
            </div>
          )}
        </div>

        {/* Scoped Desktop, Taskbar & Window Context Menu */}
        {contextMenu && (
          <div
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              left: `${contextMenu.x}px`,
              ...(contextMenu.scope === 'taskbar'
                ? { bottom: '52px' }
                : { top: `${contextMenu.y}px` }),
              zIndex: Math.max(9999, zCounterRef.current + 100),
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute w-64 shadow-2xl p-1.5 text-xs ${
              isBevelRetro || activeTheme.id === 'win10'
                ? ''
                : 'rounded-lg backdrop-blur-md'
            }`}
          >
            {contextMenu.scope === 'menu-item' && contextMenu.targetMenuItem ? (
              (() => {
                const item = contextMenu.targetMenuItem;
                const itemHover = isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10';
                const dividerCls = `my-1 border-t ${isLightRetroMenu ? 'border-slate-400' : 'border-white/10'}`;
                const isExternal = Boolean(item.url && /^https?:\/\//i.test(item.url));
                const existingShortcut = item.url
                  ? shortcuts.find((s) => s.url === item.url) || null
                  : null;
                return (
                  <>
                    <div
                      className={`px-2.5 py-1.5 mb-1 flex items-center gap-2 border-b ${
                        isLightRetroMenu ? 'border-slate-400/70' : 'border-white/10'
                      }`}
                    >
                      <span className="shrink-0 opacity-85">
                        {renderDesktopIcon(item.iconKey, 'w-3.5 h-3.5')}
                      </span>
                      <span className="text-[11px] font-semibold truncate">{item.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        setOpenMenu(null);
                        item.onOpen();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left font-medium cursor-pointer ${itemHover}`}
                    >
                      <AppWindow className="w-3.5 h-3.5 shrink-0" />
                      <span>Abrir</span>
                    </button>
                    {isExternal && item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        onClick={() => {
                          setContextMenu(null);
                          setOpenMenu(null);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded no-underline ${itemHover}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Abrir em nova guia</span>
                      </a>
                    )}
                    {item.extraAction && (
                      <button
                        type="button"
                        onClick={() => {
                          const action = item.extraAction!;
                          setContextMenu(null);
                          setOpenMenu(null);
                          action.onClick();
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                      >
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.extraAction.label}</span>
                      </button>
                    )}
                    {item.url && (
                      <>
                        <div className={dividerCls} />
                        {existingShortcut ? (
                          <button
                            type="button"
                            onClick={() => {
                              handleRemoveShortcut(existingShortcut.id);
                              setContextMenu(null);
                            }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${
                              isLightRetroMenu
                                ? 'text-rose-700 hover:bg-rose-700 hover:text-white'
                                : 'text-rose-300 hover:bg-rose-500/20'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Remover da Área de Trabalho</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              handleAddShortcut(
                                item.label,
                                item.url!,
                                item.iconKey,
                                item.source || (item.url!.startsWith('internal://') ? 'internal' : 'dynamic')
                              );
                              setContextMenu(null);
                            }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>Enviar para Área de Trabalho</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const urlToCopy = item.url!;
                            setContextMenu(null);
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard
                                .writeText(urlToCopy)
                                .then(() => showToast('Endereço copiado para a área de transferência.'))
                                .catch(() => showToast('Não foi possível copiar o endereço.', true));
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span>Copiar endereço</span>
                        </button>
                        <div className={dividerCls} />
                        <button
                          type="button"
                          onClick={() => {
                            setCopiedShortcutUrl(false);
                            setShortcutPropertiesTarget(
                              existingShortcut || {
                                id: item.id,
                                title: item.label,
                                url: item.url!,
                                iconKey: item.iconKey,
                                x: 0,
                                y: 0,
                                source:
                                  item.source ||
                                  (item.url!.startsWith('internal://') ? 'internal' : 'dynamic'),
                              }
                            );
                            setContextMenu(null);
                            setOpenMenu(null);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                        >
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          <span>Propriedades</span>
                        </button>
                      </>
                    )}
                    {!item.url && item.description && (
                      <>
                        <div className={dividerCls} />
                        <p
                          className={`px-2.5 py-1 text-[11px] leading-snug ${
                            isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          {item.description}
                        </p>
                      </>
                    )}
                  </>
                );
              })()
            ) : contextMenu.scope === 'window-header' ? (
              (() => {
                const win = windows.find((w) => w.id === contextMenu.targetWindowId);
                if (!win) return null;
                const itemHover = isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10';
                const dividerCls = `my-1 border-t ${isLightRetroMenu ? 'border-slate-400' : 'border-white/10'}`;
                const hintCls = `ml-auto text-[10px] font-mono ${isLightRetroMenu ? 'opacity-60' : 'text-slate-400'}`;
                return (
                  <>
                    <div
                      className={`px-2.5 py-1.5 mb-1 flex items-center gap-2 border-b ${
                        isLightRetroMenu ? 'border-slate-400/70' : 'border-white/10'
                      }`}
                    >
                      <span className="shrink-0 opacity-85">
                        {renderDesktopIcon(win.iconKey, 'w-3.5 h-3.5')}
                      </span>
                      <span className="text-[11px] font-semibold truncate">{win.title}</span>
                    </div>
                    <button
                      type="button"
                      disabled={!win.maximized && !win.minimized}
                      onClick={() => {
                        setContextMenu(null);
                        handleRestoreWindowBounds(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left disabled:opacity-40 cursor-pointer disabled:cursor-default ${itemHover}`}
                    >
                      <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Restaurar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleCenterWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <Move className="w-3.5 h-3.5 shrink-0" />
                      <span>Mover para o centro</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleDefaultSizeWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                      <span>Tamanho padrão</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleSnapWindow(win.id, 'left');
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <PanelLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>Encaixar à esquerda</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleSnapWindow(win.id, 'right');
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <PanelRight className="w-3.5 h-3.5 shrink-0" />
                      <span>Encaixar à direita</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleMinimizeWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <Minus className="w-3.5 h-3.5 shrink-0" />
                      <span>Minimizar</span>
                    </button>
                    <button
                      type="button"
                      disabled={win.maximized}
                      onClick={() => {
                        setContextMenu(null);
                        handleToggleMaximizeWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left disabled:opacity-40 cursor-pointer disabled:cursor-default ${itemHover}`}
                    >
                      <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Maximizar</span>
                    </button>
                    <div className={dividerCls} />
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleReloadWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Atualizar janela</span>
                    </button>
                    {win.mode === 'iframe' && (
                      <a
                        href={win.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        onClick={() => setContextMenu(null)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded no-underline ${itemHover}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Abrir em nova guia</span>
                      </a>
                    )}
                    {windows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setContextMenu(null);
                          closeWindowsByIds(
                            windows.filter((w) => w.id !== win.id).map((w) => w.id)
                          );
                          setActiveWindowId(win.id);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                      >
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>Fechar outras janelas</span>
                      </button>
                    )}
                    <div className={dividerCls} />
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleCloseWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left font-medium cursor-pointer ${
                        isLightRetroMenu
                          ? 'text-rose-700 hover:bg-rose-700 hover:text-white'
                          : 'text-rose-300 hover:bg-rose-500/25'
                      }`}
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>Fechar</span>
                      <span className={hintCls}>Alt+F4</span>
                    </button>
                  </>
                );
              })()
            ) : contextMenu.scope === 'window-body' ? (
              (() => {
                const win = windows.find((w) => w.id === contextMenu.targetWindowId);
                if (!win) return null;
                const itemHover = isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10';
                const dividerCls = `my-1 border-t ${isLightRetroMenu ? 'border-slate-400' : 'border-white/10'}`;
                const hintCls = `ml-auto text-[10px] font-mono ${isLightRetroMenu ? 'opacity-60' : 'text-slate-400'}`;
                const hasSelection = Boolean(contextMenu.selectedText);
                return (
                  <>
                    <button
                      type="button"
                      disabled={!hasSelection}
                      onClick={() => {
                        const text = contextMenu.selectedText || '';
                        setContextMenu(null);
                        if (text && navigator.clipboard?.writeText) {
                          void navigator.clipboard
                            .writeText(text)
                            .then(() => showToast('Texto copiado para a área de transferência.'))
                            .catch(() => showToast('Não foi possível copiar o texto.', true));
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left disabled:opacity-40 cursor-pointer disabled:cursor-default ${itemHover}`}
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copiar</span>
                      <span className={hintCls}>Ctrl+C</span>
                    </button>
                    {contextMenu.isEditableTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          const el = contextMenu.editableEl;
                          setContextMenu(null);
                          void handlePasteIntoElement(el);
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                      >
                        <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                        <span>Colar</span>
                        <span className={hintCls}>Ctrl+V</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const el = contextMenu.editableEl;
                        setContextMenu(null);
                        if (
                          el instanceof HTMLInputElement ||
                          el instanceof HTMLTextAreaElement
                        ) {
                          el.focus();
                          el.select();
                        } else {
                          try {
                            document.execCommand('selectAll');
                          } catch {
                            // Ignore if browser forbids selectAll
                          }
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Selecionar tudo</span>
                      <span className={hintCls}>Ctrl+A</span>
                    </button>
                    <div className={dividerCls} />
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleReloadWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Atualizar</span>
                    </button>
                    {win.mode === 'iframe' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setContextMenu(null);
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard
                                .writeText(win.url)
                                .then(() => showToast('Endereço da página copiado.'))
                                .catch(() => showToast('Não foi possível copiar o endereço.', true));
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span>Copiar endereço</span>
                        </button>
                        <a
                          href={win.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          referrerPolicy="no-referrer"
                          onClick={() => setContextMenu(null)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded no-underline ${itemHover}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>Abrir em nova guia</span>
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleCenterWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <Move className="w-3.5 h-3.5 shrink-0" />
                      <span>Centralizar janela</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleToggleMaximizeWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      {win.maximized ? (
                        <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{win.maximized ? 'Restaurar tamanho' : 'Maximizar janela'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleMinimizeWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <Minus className="w-3.5 h-3.5 shrink-0" />
                      <span>Minimizar janela</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        openTaskManagerWindow();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left cursor-pointer ${itemHover}`}
                    >
                      <Activity className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                      <span>Gerenciador de Tarefas</span>
                      <span className={hintCls}>Ctrl+Shift+Esc</span>
                    </button>
                    <div className={dividerCls} />
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        handleCloseWindow(win.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-left font-medium cursor-pointer ${
                        isLightRetroMenu
                          ? 'text-rose-700 hover:bg-rose-700 hover:text-white'
                          : 'text-rose-300 hover:bg-rose-500/25'
                      }`}
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>Fechar janela</span>
                      <span className={hintCls}>Alt+F4</span>
                    </button>
                  </>
                );
              })()
            ) : contextMenu.scope === 'taskbar' ? (
              <>
                <button
                  type="button"
                  onClick={() => openTaskManagerWindow()}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left font-medium cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  <span>Gerenciador de Tarefas</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInternalAppWindow('files')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left font-medium cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>Explorador de Arquivos</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInternalAppWindow('repos')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left font-medium cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Network className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                  <span>Ambiente de Rede (Repositórios)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInternalAppWindow('sistema')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left font-medium cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                  <span>Sistema &amp; Extensões (.app)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInternalAppWindow('help')}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left font-medium cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  <span>Central de Ajuda &amp; README</span>
                </button>
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400' : 'border-white/10'
                  }`}
                />
                <button
                  type="button"
                  disabled={windows.length === 0}
                  onClick={() => {
                    setContextMenu(null);
                    handleShowOrMinimizeAll();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left disabled:opacity-45 cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {windows.length > 0 && windows.every((w) => w.minimized)
                      ? 'Restaurar todas as janelas'
                      : 'Minimizar todas as janelas'}
                  </span>
                </button>
                {windows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      closeWindowsByIds(windows.map((w) => w.id));
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                      isLightRetroMenu
                        ? 'text-rose-700 hover:bg-rose-700 hover:text-white'
                        : 'text-rose-300 hover:bg-rose-500/20'
                    }`}
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Fechar todas ({windows.length})</span>
                  </button>
                )}
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400' : 'border-white/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setThemesModalOpen(true);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span>Temas do Desktop ({activeTheme.name})</span>
                </button>
              </>
            ) : contextMenu.targetShortcut ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    openWindowUrl(
                      contextMenu.targetShortcut!.title,
                      contextMenu.targetShortcut!.url,
                      contextMenu.targetShortcut!.iconKey
                    )
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <AppWindow className="w-3.5 h-3.5 shrink-0" />
                  <span>Abrir</span>
                </button>
                {!contextMenu.targetShortcut.url.startsWith('internal://') && (
                  <a
                    href={contextMenu.targetShortcut.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    onClick={() => setContextMenu(null)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded no-underline ${
                      isLightRetroMenu ? lightMenuHoverClass : 'text-slate-100 hover:bg-white/10'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Abrir em nova guia</span>
                  </a>
                )}
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400' : 'border-white/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setCopiedShortcutUrl(false);
                    setShortcutPropertiesTarget(contextMenu.targetShortcut);
                    setContextMenu(null);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Propriedades</span>
                </button>
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400' : 'border-white/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveShortcut(contextMenu.targetShortcut!.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu
                      ? 'text-rose-700 hover:bg-rose-700 hover:text-white'
                      : 'text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover atalho</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCustomTargetCell(contextMenu.targetCell);
                    setCustomFormError(null);
                    setContextMenu(null);
                    setCustomModalOpen(true);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Adicionar Atalho Customizado</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setCatalogModalOpen(true);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5 shrink-0" />
                  <span>Adicionar dos Links Dinâmicos</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    openPersonalizationModal('themes');
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span>Temas do Desktop ({activeTheme.name})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    openPersonalizationModal('wallpapers');
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Papéis de Parede ({currentWallpaper.label})</span>
                </button>
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400' : 'border-white/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    void onForceSave()
                      .then(() => showToast('Desktop atualizado e salvo.'))
                      .catch(() => showToast('Erro ao salvar desktop.', true));
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>Salvar / Atualizar Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onResetDefaults();
                    showToast('Atalhos padrão restaurados.');
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-left cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'hover:bg-white/10'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Restaurar Padrões</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Taskbar Popups (Start, Wiki Not Pédia, Ferramentas, Notificações, Usuário) */}
        {openMenu === 'start' && (
          <div
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute left-2.5 bottom-12 z-50 w-80 max-h-[75vh] overflow-hidden shadow-2xl flex ${
              isBevelRetro || activeTheme.id === 'win10' ? '' : 'rounded-xl backdrop-blur-md'
            }`}
          >
            {/* Classic Windows Vertical Sidebar Banner on Win95/98/Me */}
            {(activeTheme.id === 'win95' ||
              activeTheme.id === 'win98' ||
              activeTheme.id === 'winme') && (
              <div
                style={{ background: activeTheme.titlebarCss }}
                className="w-7 shrink-0 flex items-end justify-center pb-3 text-white font-bold text-[11px] tracking-wider"
              >
                <span className="[writing-mode:vertical-rl] rotate-180 select-none">
                  {activeTheme.name}
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {(activeTheme.id === 'winxp' ||
                activeTheme.id === 'win7' ||
                activeTheme.id === 'wikidiota' ||
                activeTheme.id === 'stardew' ||
                activeTheme.id === 'tf2' ||
                activeTheme.id === 'genshin') && (
                <div
                  style={{
                    background: activeTheme.titlebarCss,
                    color: activeTheme.titleTextColor,
                  }}
                  className="-mx-2 -mt-2 mb-2 px-3 py-2.5 flex items-center justify-between gap-2 border-b border-black/15"
                >
                  <span className="text-xs font-bold truncate">
                    {userDisplayName || 'WazzimaGiygg Core'}
                  </span>
                  <span className="text-[10px] opacity-90">{activeTheme.name}</span>
                </div>
              )}
              <p
                className={`px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider ${
                  isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                Aplicativos · Central de Updates
              </p>
            {(
              [
                'apps',
                'word',
                'calc',
                'impress',
                'draw',
                'math',
                'paint',
                'sheet',
                'daily',
                'ecosystem',
                'commits',
                'users',
                'firebase',
                'files',
                'repos',
                'sistema',
                'minesweeper',
                'help',
              ] as DesktopInternalAppId[]
            ).map((appId) => {
              const meta = INTERNAL_APP_META[appId];
              return (
                <button
                  key={`start-app-${appId}`}
                  type="button"
                  onClick={() => openInternalAppWindow(appId)}
                  onContextMenu={(e) =>
                    handleMenuItemContextMenu(e, {
                      id: `start-app-${appId}`,
                      label: meta.title,
                      iconKey: meta.iconKey,
                      url: `internal://tab/${appId}`,
                      source: 'internal',
                      onOpen: () => openInternalAppWindow(appId),
                    })
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                    isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`shrink-0 ${
                      isLightRetroMenu
                        ? `text-emerald-700 ${lightMenuIconHoverClass}`
                        : 'text-emerald-400'
                    }`}
                  >
                    {renderDesktopIcon(meta.iconKey, 'w-4 h-4')}
                  </span>
                  <span className="truncate">{meta.title}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenPdfModal();
              }}
              onContextMenu={(e) =>
                handleMenuItemContextMenu(e, {
                  id: 'start-action-pdf',
                  label: 'Exportar Relatório PDF',
                  iconKey: 'printer',
                  url: 'internal://action/pdf',
                  source: 'internal',
                  onOpen: () => onOpenPdfModal(),
                })
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
              }`}
            >
              <Printer
                className={`w-4 h-4 shrink-0 ${
                  isLightRetroMenu
                    ? `text-emerald-700 ${lightMenuIconHoverClass}`
                    : 'text-emerald-400'
                }`}
              />
              <span className="truncate">Exportar Relatório PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenPrivacyModal('anti-tracking');
              }}
              onContextMenu={(e) =>
                handleMenuItemContextMenu(e, {
                  id: 'start-action-privacy',
                  label: 'Portal LGPD & Anti-Rastreio',
                  iconKey: 'shield',
                  url: 'internal://action/privacy',
                  source: 'internal',
                  onOpen: () => onOpenPrivacyModal('anti-tracking'),
                })
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
              }`}
            >
              <Shield
                className={`w-4 h-4 shrink-0 ${
                  isLightRetroMenu
                    ? `text-emerald-700 ${lightMenuIconHoverClass}`
                    : 'text-emerald-400'
                }`}
              />
              <span className="truncate">Portal LGPD &amp; Anti-Rastreio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setThemesModalOpen(true);
              }}
              onContextMenu={(e) =>
                handleMenuItemContextMenu(e, {
                  id: 'start-action-themes',
                  label: `Temas do Desktop (${activeTheme.name})`,
                  iconKey: 'paint-palette',
                  description: 'Alterne entre os 14 temas visuais e 52 papéis de parede do Desktop.',
                  onOpen: () => openPersonalizationModal('themes'),
                  extraAction: {
                    label: `Abrir Papéis de Parede (${DESKTOP_WALLPAPERS.length})`,
                    onClick: () => openPersonalizationModal('wallpapers'),
                  },
                })
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
              }`}
            >
              <Palette
                className={`w-4 h-4 shrink-0 ${
                  isLightRetroMenu
                    ? `text-sky-700 ${lightMenuIconHoverClass}`
                    : 'text-sky-400'
                }`}
              />
              <span className="truncate">Temas do Desktop ({activeTheme.name})</span>
            </button>

            {isAdmin && (
              <>
                <div
                  className={`my-1 border-t ${
                    isLightRetroMenu ? 'border-slate-400/70' : 'border-white/10'
                  }`}
                />
                <p
                  className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider ${
                    isLightRetroMenu ? 'text-slate-600' : 'text-amber-300'
                  }`}
                >
                  Administração
                </p>
                {onOpenQuickInsert && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      openInternalAppWindow('sheet');
                      onOpenQuickInsert();
                    }}
                    onContextMenu={(e) =>
                      handleMenuItemContextMenu(e, {
                        id: 'start-admin-insert',
                        label: 'Inserir Novo Update',
                        iconKey: 'activity',
                        description: 'Abre a Planilha já com o formulário de novo registro.',
                        onOpen: () => {
                          openInternalAppWindow('sheet');
                          onOpenQuickInsert();
                        },
                      })
                    }
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                      isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                    }`}
                  >
                    <Plus
                      className={`w-4 h-4 shrink-0 ${
                        isLightRetroMenu
                          ? `text-emerald-700 ${lightMenuIconHoverClass}`
                          : 'text-emerald-400'
                      }`}
                    />
                    <span>Inserir Novo Update</span>
                  </button>
                )}
                {onOpenCategoryModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenCategoryModal();
                    }}
                    onContextMenu={(e) =>
                      handleMenuItemContextMenu(e, {
                        id: 'start-admin-categories',
                        label: 'Gerenciar Categorias',
                        iconKey: 'settings',
                        description: 'Abre o gerenciador de categorias dos updates.',
                        onOpen: () => onOpenCategoryModal(),
                      })
                    }
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                      isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                    }`}
                  >
                    <Tag
                      className={`w-4 h-4 shrink-0 ${
                        isLightRetroMenu
                          ? `text-sky-700 ${lightMenuIconHoverClass}`
                          : 'text-sky-400'
                      }`}
                    />
                    <span>Gerenciar Categorias</span>
                  </button>
                )}
                {onOpenAdminModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenAdminModal();
                    }}
                    onContextMenu={(e) =>
                      handleMenuItemContextMenu(e, {
                        id: 'start-admin-totp',
                        label: 'Admins & TOTP',
                        iconKey: 'shield',
                        description: 'Gerencia administradores convidados e verificação em duas etapas.',
                        onOpen: () => onOpenAdminModal(),
                      })
                    }
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                      isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                    }`}
                  >
                    <ShieldCheck
                      className={`w-4 h-4 shrink-0 ${
                        isLightRetroMenu
                          ? `text-emerald-700 ${lightMenuIconHoverClass}`
                          : 'text-emerald-400'
                      }`}
                    />
                    <span>Admins &amp; TOTP</span>
                  </button>
                )}
                {onOpenSettingsModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenSettingsModal();
                    }}
                    onContextMenu={(e) =>
                      handleMenuItemContextMenu(e, {
                        id: 'start-admin-settings',
                        label: 'Extensões & Config Global',
                        iconKey: 'settings',
                        description: 'Ajusta extensões globais, tema padrão e limites do portal.',
                        onOpen: () => onOpenSettingsModal(),
                      })
                    }
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                      isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                    }`}
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>Extensões &amp; Config Global</span>
                  </button>
                )}
              </>
            )}

            <div
              className={`my-1 border-t ${
                isLightRetroMenu ? 'border-slate-400/70' : 'border-white/10'
              }`}
            />
            <p
              className={`px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider ${
                isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              Portal WazzimaGiygg
            </p>
            {DESKTOP_START_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openWindowUrl(item.name, item.url, item.iconKey)}
                onContextMenu={(e) =>
                  handleMenuItemContextMenu(e, {
                    id: item.id,
                    label: item.name,
                    iconKey: item.iconKey,
                    url: item.url,
                    description: item.description,
                    source: item.url.startsWith('internal://') ? 'internal' : 'dynamic',
                    onOpen: () => openWindowUrl(item.name, item.url, item.iconKey),
                  })
                }
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                  isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                }`}
              >
                <span
                  className={`shrink-0 ${
                    isLightRetroMenu
                      ? `text-sky-700 ${lightMenuIconHoverClass}`
                      : 'text-sky-400'
                  }`}
                >
                  {renderDesktopIcon(item.iconKey, 'w-4 h-4')}
                </span>
                <span className="truncate">{item.name}</span>
              </button>
            ))}
            <div
              className={`my-1 border-t ${
                isLightRetroMenu ? 'border-slate-400/70' : 'border-white/10'
              }`}
            />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onSignOut();
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer ${
                  isLightRetroMenu
                    ? 'text-rose-700 hover:bg-rose-100'
                    : 'text-rose-300 hover:bg-rose-500/20'
                }`}
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sair do Sistema</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onSignIn();
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer ${
                  isLightRetroMenu
                    ? 'text-emerald-800 hover:bg-emerald-100'
                    : 'text-emerald-300 hover:bg-emerald-500/20'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Entrar com Google</span>
              </button>
            )}
            </div>
          </div>
        )}

        {openMenu === 'wiki' && (
          <div
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute left-24 sm:left-28 bottom-12 z-50 w-72 max-h-[380px] overflow-y-auto shadow-2xl p-2 space-y-0.5 ${
              isBevelRetro || activeTheme.id === 'win10' ? '' : 'rounded-xl backdrop-blur-md'
            }`}
          >
            <p
              className={`px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider ${
                isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              Wiki Not Pédia · Suíte Editorial
            </p>
            {DESKTOP_WIKI_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openWindowUrl(item.name, item.url, item.iconKey)}
                onContextMenu={(e) =>
                  handleMenuItemContextMenu(e, {
                    id: item.id,
                    label: item.name,
                    iconKey: item.iconKey,
                    url: item.url,
                    description: item.description,
                    source: item.url.startsWith('internal://') ? 'internal' : 'dynamic',
                    onOpen: () => openWindowUrl(item.name, item.url, item.iconKey),
                  })
                }
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                  isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                }`}
              >
                <span
                  className={`shrink-0 ${
                    isLightRetroMenu
                      ? `text-emerald-700 ${lightMenuIconHoverClass}`
                      : 'text-emerald-400'
                  }`}
                >
                  {renderDesktopIcon(item.iconKey, 'w-4 h-4')}
                </span>
                <span className="truncate">{item.name}</span>
              </button>
            ))}
          </div>
        )}

        {openMenu === 'tools' && (
          <div
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute left-36 sm:left-56 bottom-12 z-50 w-80 max-h-[400px] overflow-y-auto shadow-2xl p-2 space-y-0.5 ${
              isBevelRetro || activeTheme.id === 'win10' ? '' : 'rounded-xl backdrop-blur-md'
            }`}
          >
            <p
              className={`px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider ${
                isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              Ferramentas &amp; Aplicativos
            </p>
            <button
              type="button"
              onClick={() =>
                openWindowUrl(
                  'Monitor de Updates Ao Vivo',
                  'internal://live-updates',
                  'activity',
                  'live-updates'
                )
              }
              onContextMenu={(e) =>
                handleMenuItemContextMenu(e, {
                  id: 'tools-live-updates',
                  label: 'Monitor de Updates Ao Vivo',
                  iconKey: 'activity',
                  url: 'internal://live-updates',
                  source: 'internal',
                  onOpen: () =>
                    openWindowUrl(
                      'Monitor de Updates Ao Vivo',
                      'internal://live-updates',
                      'activity',
                      'live-updates'
                    ),
                })
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                isLightRetroMenu
                  ? 'rounded bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-700 hover:text-white font-medium'
                  : 'rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>Monitor de Updates Ao Vivo ({updates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => openTaskManagerWindow()}
              onContextMenu={(e) =>
                handleMenuItemContextMenu(e, {
                  id: 'tools-task-manager',
                  label: 'Gerenciador de Tarefas',
                  iconKey: 'activity',
                  description: 'Exibe janelas abertas, uso de memória e alertas de pilha (Ctrl+Shift+Esc).',
                  onOpen: () => openTaskManagerWindow(),
                })
              }
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left cursor-pointer ${
                isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0 text-sky-400" />
              <span>Gerenciador de Tarefas (Janelas &amp; Memória)</span>
            </button>
            {DESKTOP_TOOLS_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openWindowUrl(item.name, item.url, item.iconKey)}
                onContextMenu={(e) =>
                  handleMenuItemContextMenu(e, {
                    id: item.id,
                    label: item.name,
                    iconKey: item.iconKey,
                    url: item.url,
                    description: item.description,
                    source: item.url.startsWith('internal://') ? 'internal' : 'dynamic',
                    onOpen: () => openWindowUrl(item.name, item.url, item.iconKey),
                  })
                }
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                  isLightRetroMenu ? lightMenuHoverClass : 'rounded-lg hover:bg-white/10'
                }`}
              >
                <span
                  className={`shrink-0 ${
                    isLightRetroMenu
                      ? `text-sky-700 ${lightMenuIconHoverClass}`
                      : 'text-sky-400'
                  }`}
                >
                  {renderDesktopIcon(item.iconKey, 'w-4 h-4')}
                </span>
                <span className="truncate">{item.name}</span>
              </button>
            ))}
          </div>
        )}

        {openMenu === 'notifications' && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute right-12 bottom-12 z-50 w-80 max-h-[380px] overflow-y-auto shadow-2xl p-3 space-y-2.5 text-xs ${
              isBevelRetro || activeTheme.id === 'win10' ? '' : 'rounded-xl backdrop-blur-md'
            }`}
          >
            <div
              className={`flex items-center justify-between border-b pb-2 ${
                isLightRetroMenu ? 'border-slate-300' : 'border-white/10'
              }`}
            >
              <span className="font-semibold">Notificações do Desktop</span>
              <button
                type="button"
                onClick={() => setUnreadNotifications(0)}
                className={`text-[11px] hover:underline cursor-pointer ${
                  isLightRetroMenu ? 'text-blue-800' : 'text-sky-400'
                }`}
              >
                Marcar lidas
              </button>
            </div>

            <div
              className={`p-2.5 rounded-lg border space-y-1 ${
                isLightRetroMenu
                  ? 'bg-white border-slate-300 text-slate-800'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <p
                className={`font-semibold ${
                  isLightRetroMenu ? 'text-emerald-800' : 'text-emerald-400'
                }`}
              >
                Escudo Anti-Rastreio Ativo
              </p>
              <p className={`leading-relaxed ${isLightRetroMenu ? 'text-slate-700' : 'text-slate-300'}`}>
                {shieldSnapshot.linksHardened} link(s) protegido(s) ·{' '}
                {shieldSnapshot.trackersBlocked} rastreador(es) bloqueado(s). Sem exposição de IP ou
                geolocalização externa.
              </p>
            </div>

            <div
              className={`p-2.5 rounded-lg border space-y-1 ${
                isLightRetroMenu
                  ? 'bg-white border-slate-300 text-slate-800'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <p
                className={`font-semibold ${
                  isLightRetroMenu ? 'text-sky-800' : 'text-sky-400'
                }`}
              >
                Central de Updates Sincronizada
              </p>
              <p className={isLightRetroMenu ? 'text-slate-700' : 'text-slate-300'}>
                {projects.length} projeto(s) e {updates.length} update(s) disponíveis neste
                ambiente.
              </p>
            </div>

            {updates.slice(0, 2).map((u) => (
              <div
                key={`notif-${u.id}`}
                className={`p-2.5 rounded-lg border space-y-0.5 ${
                  isLightRetroMenu
                    ? 'bg-white border-slate-300 text-slate-800'
                    : 'bg-white/5 border-white/10'
                }`}
              >
                <p
                  className={`font-mono text-[11px] ${
                    isLightRetroMenu ? 'text-emerald-800 font-semibold' : 'text-emerald-300'
                  }`}
                >
                  {u.updateCode} · {u.projectName}
                </p>
                <p className={`line-clamp-2 ${isLightRetroMenu ? 'text-slate-700' : 'text-slate-300'}`}>
                  {u.description}
                </p>
              </div>
            ))}
          </div>
        )}

        {openMenu === 'user' && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: activeTheme.menuBg,
              color: activeTheme.menuText,
              border: activeTheme.menuBorderCss,
            }}
            className={`desktop-popup absolute right-2.5 bottom-12 z-50 w-80 max-h-[80vh] overflow-y-auto shadow-2xl p-3 space-y-3 text-xs ${
              isBevelRetro || activeTheme.id === 'win10' ? '' : 'rounded-xl backdrop-blur-md'
            }`}
          >
            <div
              className={`flex items-center gap-3 pb-2.5 border-b ${
                isLightRetroMenu ? 'border-slate-300' : 'border-white/10'
              }`}
            >
              {userPhotoUrl ? (
                <img
                  src={userPhotoUrl}
                  alt={userDisplayName}
                  className="w-10 h-10 rounded-full border border-white/20 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-sky-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                  {(userDisplayName || 'W').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-semibold truncate">{userDisplayName || 'Visitante'}</p>
                <p
                  className={`text-[11px] truncate ${
                    isLightRetroMenu ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  {userEmail || 'Sessão local no navegador'}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-[11px] font-semibold ${
                    isLightRetroMenu ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Tema do Desktop
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    setThemesModalOpen(true);
                  }}
                  className={`text-[11px] underline cursor-pointer ${
                    isLightRetroMenu ? 'text-blue-800' : 'text-sky-400'
                  }`}
                >
                  Pré-visualizar todos
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SITE_THEME_CATALOG.map((theme) => {
                  const isCurrent = activeTheme.id === theme.id;
                  return (
                    <button
                      key={`user-theme-${theme.id}`}
                      type="button"
                      onClick={() => {
                        onSelectDesktopTheme(theme.id);
                        showToast(`Tema alterado para ${theme.name}.`);
                      }}
                      className={`px-2 py-1.5 rounded text-[11px] text-left border transition-colors cursor-pointer flex items-center gap-1.5 ${
                        isCurrent
                          ? 'bg-sky-600 text-white border-sky-400 font-semibold'
                          : isLightRetroMenu
                          ? 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-black/30 shrink-0"
                        style={{ backgroundColor: theme.desktopColor }}
                      />
                      <span className="truncate">{theme.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-[11px] font-semibold ${
                    isLightRetroMenu ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Papel de parede
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    openPersonalizationModal('wallpapers');
                  }}
                  className={`text-[11px] underline cursor-pointer whitespace-nowrap shrink-0 ${
                    isLightRetroMenu ? 'text-blue-800' : 'text-sky-400'
                  }`}
                >
                  Ver todos ({DESKTOP_WALLPAPERS.length})
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {wallpaperQuickPicks.map((wp) => {
                  const isCurrentWp = wallpaperId === wp.id && useCustomWallpaper;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      title={wp.label}
                      onClick={() => {
                        onChangeDesktopState(shortcuts, wp.id);
                        showToast(`Papel de parede: ${wp.label}.`);
                      }}
                      className={`group relative aspect-video rounded overflow-hidden border transition-all cursor-pointer ${
                        isCurrentWp
                          ? 'border-sky-400 ring-2 ring-sky-400/50'
                          : isLightRetroMenu
                          ? 'border-slate-300 hover:border-slate-500'
                          : 'border-white/15 hover:border-white/40'
                      }`}
                    >
                      <DesktopWallpaperSurface
                        wallpaper={wp}
                        variant="thumbnail"
                        className="absolute inset-0"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-1 py-0.5 text-[9px] font-medium text-white truncate text-left">
                        {wp.label}
                      </span>
                      {isCurrentWp && (
                        <span className="absolute top-1 right-1 bg-sky-600 text-white rounded-full p-0.5 shadow">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`pt-1 border-t space-y-1 ${
                isLightRetroMenu ? 'border-slate-300' : 'border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  void onForceSave()
                    .then(() => showToast('Configurações e atalhos salvos.'))
                    .catch(() => showToast('Erro ao salvar.', true));
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-black/10 text-left cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-500" />
                <span>Salvar alterações ({hasUnsavedChanges ? 'pendente' : 'salvo'})</span>
              </button>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSignOut();
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer ${
                    isLightRetroMenu
                      ? 'text-rose-700 hover:bg-rose-100'
                      : 'text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair da conta</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSignIn();
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer ${
                    isLightRetroMenu
                      ? 'text-emerald-800 hover:bg-emerald-100'
                      : 'text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Entrar com Google (Sincronizar)</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom Taskbar (Era-Authentic Full-Viewport Desktop Controls) */}
        <div
          onClick={(e) => e.stopPropagation()}
          onContextMenu={handleTaskbarContextMenu}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            handleShowOrMinimizeAll();
          }}
          style={{
            background: activeTheme.taskbarBgCss,
            borderTop: activeTheme.taskbarBorderTopCss,
            color: activeTheme.taskbarTextColor,
          }}
          className="h-12 px-2.5 flex items-center justify-between gap-2 shrink-0 z-40"
        >
          {/* Left: Start, Wiki Not Pédia, Ferramentas + Open Windows */}
          <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'start' ? null : 'start'))}
              style={{
                background:
                  openMenu === 'start' && activeTheme.id === 'default'
                    ? '#0284c7'
                    : activeTheme.startBtnBgCss,
                color: activeTheme.startBtnTextColor,
                border: activeTheme.startBtnBorderCss,
                borderRadius: `${activeTheme.startBtnRadiusPx}px`,
              }}
              className={`desktop-start-btn desktop-taskbar-btn ${
                isBevelRetro && openMenu === 'start'
                  ? 'desktop-bevel-pressed'
                  : isBevelRetro
                  ? 'desktop-bevel-outset'
                  : ''
              } inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors`}
            >
              {isRetroTheme ? (
                renderWindowsFlagMark('w-3.5 h-3.5', activeTheme.id)
              ) : (
                <AppWindow className="w-3.5 h-3.5" />
              )}
              <span>Iniciar</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'wiki' ? null : 'wiki'))}
              className={`desktop-taskbar-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLightTaskbar
                  ? `desktop-bevel-outset text-black ${
                      openMenu === 'wiki' ? 'desktop-bevel-pressed bg-white/70 font-semibold' : 'bg-white/25 hover:bg-white/50'
                    }`
                  : openMenu === 'wiki'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-100'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Wiki Not Pédia</span>
              <span className="sm:hidden">Wiki</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
              className={`desktop-taskbar-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isLightTaskbar
                  ? `desktop-bevel-outset text-black ${
                      openMenu === 'tools' ? 'desktop-bevel-pressed bg-white/70 font-semibold' : 'bg-white/25 hover:bg-white/50'
                    }`
                  : openMenu === 'tools'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-100'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Ferramentas</span>
            </button>

            {/* Open / Minimized Window Tabs */}
            <div className="flex items-center gap-1 px-1 overflow-x-auto min-w-0">
              {windows.map((win) => {
                const isActive = activeWindowId === win.id && !win.minimized;
                const classicBtnClass = isLightTaskbar
                  ? isActive
                    ? 'desktop-bevel-pressed bg-[#e6e6e6] text-black font-bold border border-black/40'
                    : win.minimized
                    ? 'desktop-bevel-outset bg-black/5 text-slate-700'
                    : 'desktop-bevel-outset bg-white/35 text-black hover:bg-white/55'
                  : activeTheme.id === 'win10'
                  ? isActive
                    ? 'bg-white/20 text-white border-b-2 border-[#0078d7] font-semibold'
                    : win.minimized
                    ? 'bg-white/5 text-slate-300 border-b border-white/25 hover:bg-white/15'
                    : 'bg-white/10 text-white border-b-2 border-white/40 hover:bg-white/20'
                  : activeTheme.id === 'win11'
                  ? isActive
                    ? 'bg-white/18 text-white border border-white/15 border-b-2 border-b-[#60cdff] rounded-md font-semibold'
                    : win.minimized
                    ? 'bg-white/5 text-slate-300 border border-white/10 rounded-md hover:bg-white/12'
                    : 'bg-white/10 text-white border border-white/10 border-b-2 border-b-white/40 rounded-md hover:bg-white/15'
                  : activeTheme.id === 'win7'
                  ? isActive
                    ? 'bg-white/30 text-white border border-white/55 shadow-inner font-semibold'
                    : win.minimized
                    ? 'bg-white/10 text-slate-200 border border-white/20 hover:bg-white/20'
                    : 'bg-white/20 text-white border border-white/35 hover:bg-white/30'
                  : activeTheme.id === 'wikidiota'
                  ? isActive
                    ? 'bg-[#facc15] text-[#18181b] font-bold border border-[#18181b]'
                    : win.minimized
                    ? 'bg-white/5 text-zinc-400 border border-white/10 hover:bg-white/10'
                    : 'bg-white/15 text-[#fef9c3] border border-[#facc15]/40 hover:bg-white/20'
                  : activeTheme.id === 'stardew'
                  ? isActive
                    ? 'bg-[#f7d99c] text-[#431e08] font-bold border border-[#753915]'
                    : win.minimized
                    ? 'bg-black/20 text-amber-200/75 border border-amber-900/40 hover:bg-black/30'
                    : 'bg-amber-900/45 text-[#fff3d1] border border-amber-400/35 hover:bg-amber-900/65'
                  : activeTheme.id === 'tf2'
                  ? isActive
                    ? 'bg-[#b8383b] text-[#faf5ed] font-bold border border-[#cf6a32]'
                    : win.minimized
                    ? 'bg-white/5 text-stone-400 border border-white/10 hover:bg-white/12'
                    : 'bg-white/10 text-[#f5eee2] border border-stone-500/45 hover:bg-white/20'
                  : activeTheme.id === 'genshin'
                  ? isActive
                    ? 'bg-[#e5cf9e] text-[#1e2433] font-bold border border-[#fff3d6]'
                    : win.minimized
                    ? 'bg-white/5 text-slate-300 border border-[#d3bc8e]/20 hover:bg-white/12'
                    : 'bg-white/10 text-[#f4efe4] border border-[#d3bc8e]/40 hover:bg-white/20'
                  : isActive
                  ? 'bg-sky-600/85 text-white border border-sky-300/70 font-semibold'
                  : win.minimized
                  ? 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/15'
                  : 'bg-white/15 text-white border border-white/20 hover:bg-white/25';

                return (
                  <button
                    key={`tb-${win.id}`}
                    type="button"
                    onClick={() => handleTaskbarWindowClick(win)}
                    onContextMenu={(e) =>
                      handleWindowHeaderContextMenu(e, win, false, true)
                    }
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      handleTaskbarWindowClick(win);
                    }}
                    title={win.title}
                    className={`desktop-taskbar-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] max-w-[170px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${classicBtnClass}`}
                  >
                    <span className="shrink-0">
                      {renderDesktopIcon(win.iconKey, 'w-3 h-3')}
                    </span>
                    <span className="truncate">{win.title}</span>
                  </button>
                );
              })}
            </div>

            {windows.length > 0 && (
              <button
                type="button"
                onClick={handleShowOrMinimizeAll}
                title="Mostrar / Minimizar todas as janelas"
                className={`desktop-taskbar-btn p-1.5 rounded-md shrink-0 cursor-pointer ${
                  isLightTaskbar
                    ? 'desktop-bevel-outset bg-white/30 text-black hover:bg-white/50'
                    : 'bg-white/10 hover:bg-white/20 text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right: Themes, Quick Add, Catalog, Save, Fullscreen, Tray (Notifications + Clock & User) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setThemesModalOpen(true);
              }}
              title={`Alterar tema do Desktop (Atual: ${activeTheme.name})`}
              className={`desktop-taskbar-btn inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                isLightTaskbar
                  ? 'desktop-bevel-outset bg-white/35 hover:bg-white/60 text-black'
                  : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Temas</span>
              <span className="hidden xl:inline font-mono opacity-80">· {activeTheme.name}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCustomTargetCell(null);
                setCustomFormError(null);
                setCustomModalOpen(true);
              }}
              title="Adicionar novo atalho no Desktop"
              className={`desktop-taskbar-btn hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                isLightTaskbar
                  ? 'desktop-bevel-outset bg-white/30 hover:bg-white/55 text-black'
                  : 'bg-white/10 hover:bg-white/20 text-slate-100'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Atalho</span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogModalOpen(true)}
              title="Catálogo WazzimaGiygg"
              className={`desktop-taskbar-btn hidden lg:inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                isLightTaskbar
                  ? 'desktop-bevel-outset bg-white/30 hover:bg-white/55 text-black'
                  : 'bg-white/10 hover:bg-white/20 text-slate-100'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Catálogo</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void onForceSave()
                  .then(() => showToast('Desktop salvo com sucesso.'))
                  .catch(() => showToast('Erro ao salvar desktop.', true))
              }
              title={
                isAuthenticated
                  ? hasUnsavedChanges
                    ? 'Salvar alterações no Firebase'
                    : 'Sincronizado no Firebase'
                  : 'Salvo localmente no navegador'
              }
              className={`desktop-taskbar-btn inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                hasUnsavedChanges
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : isLightTaskbar
                  ? 'desktop-bevel-outset bg-white/30 hover:bg-white/55 text-black'
                  : 'bg-white/10 hover:bg-white/20 text-slate-200'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {saving ? 'Salvando...' : hasUnsavedChanges ? 'Salvar' : 'Salvo'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              title={isBrowserFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
              aria-label={isBrowserFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
              className={`desktop-taskbar-btn p-1.5 rounded-md cursor-pointer ${
                isLightTaskbar
                  ? 'desktop-bevel-outset bg-white/30 hover:bg-white/55 text-black'
                  : 'bg-white/10 hover:bg-white/20 text-slate-100'
              }`}
            >
              {isBrowserFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {/* System Tray */}
            <div
              style={{ background: activeTheme.trayBgCss }}
              className={`desktop-tray-sunken flex items-center gap-1 px-1.5 py-0.5 ${
                isRetroTheme ? '' : 'rounded-md'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setOpenMenu((m) => (m === 'notifications' ? null : 'notifications'));
                  setUnreadNotifications(0);
                }}
                title="Notificações do sistema"
                className={`relative p-1 rounded cursor-pointer ${
                  isLightTaskbar ? 'text-black hover:bg-black/10' : 'text-slate-100 hover:bg-white/15'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'user' ? null : 'user'))}
                title="Conta, temas, papel de parede e salvamento"
                className={`px-1.5 py-0.5 rounded text-right leading-tight cursor-pointer ${
                  isLightTaskbar ? 'hover:bg-black/10 text-black' : 'hover:bg-white/15 text-white'
                }`}
              >
                <div className="text-[11px] font-mono font-semibold tabular-nums">
                  {clockTimeStr}
                </div>
                <div
                  className={`text-[9.5px] font-mono tabular-nums ${
                    isLightTaskbar ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {clockDateStr}
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Custom Shortcut Modal */}
      {customModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar novo atalho no Desktop"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Adicionar Novo Atalho</h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomShortcutSubmit} className="p-5 space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Título do Atalho
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_TITLE_MAX}
                  required
                  placeholder="Ex.: Portal WazzimaGiygg"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  URL (https://...)
                </label>
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_URL_MAX}
                  required
                  placeholder="https://wazzimagiygg.com/..."
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Ícone do Atalho
                </label>
                <select
                  value={customIconKey}
                  onChange={(e) => setCustomIconKey(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="globe">Globo / Portal</option>
                  <option value="folder">Pasta / Explorador</option>
                  <option value="network">Ambiente de Rede / Repositórios</option>
                  <option value="bomb">Campo Minado / Bomba</option>
                  <option value="book-open">Enciclopédia / Livro</option>
                  <option value="file-text">Arquivo de Texto</option>
                  <option value="key">Criptografia / Chave</option>
                  <option value="shield">Privacidade / LGPD</option>
                  <option value="database">Banco de Dados</option>
                  <option value="wrench">Ferramenta</option>
                  <option value="message">Chat / Contato</option>
                </select>
              </div>

              {customFormError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {customFormError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  Salvar Atalho
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dynamic Catalog Modal (Add from Repository Links or Open Directly) */}
      {catalogModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Catálogo de Links do Ecossistema WazzimaGiygg"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Catálogo de Links · WazzimaGiygg Core
                </h3>
                <p className="text-xs text-slate-500">
                  Adicione ferramentas oficiais ao Desktop ou abra diretamente em uma janela.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Buscar ferramenta, portal ou módulo..."
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {filteredCatalogLinks.map((link: DesktopMenuLink) => {
                const alreadyAdded = shortcuts.some((s) => s.url === link.url);
                return (
                  <div
                    key={link.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 text-emerald-700 shrink-0">
                        {renderDesktopIcon(link.iconKey, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-slate-900">{link.name}</p>
                        <p className="text-[11px] text-slate-600">{link.description}</p>
                        <p className="text-[10.5px] font-mono text-slate-400 truncate">
                          {link.url}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogModalOpen(false);
                          openWindowUrl(link.name, link.url, link.iconKey);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => {
                          handleAddShortcut(
                            link.name,
                            link.url,
                            link.iconKey,
                            link.url.startsWith('internal://') ? 'internal' : 'dynamic'
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                          alreadyAdded
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {alreadyAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            No Desktop
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            Fixar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Desktop Themes Gallery Modal (Windows 1.0, 3.1, 95, 98, Me, XP & Modern) */}
      {themesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Personalização do Desktop WazzimaGiygg"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-4xl w-full max-h-[88dvh] flex flex-col overflow-hidden text-slate-900">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {themesModalTab === 'wallpapers' ? (
                  <ImageIcon className="w-5 h-5 text-sky-700 shrink-0" />
                ) : (
                  <Palette className="w-5 h-5 text-sky-700 shrink-0" />
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Personalização do Desktop · Temas &amp; Papéis de Parede
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Alterne entre eras do Windows ou escolha entre {DESKTOP_WALLPAPERS.length} papéis de parede em alta resolução, gradientes e padrões geométricos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setThemesModalOpen(false)}
                aria-label="Fechar janela de personalização"
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section Tabs */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
                <button
                  type="button"
                  onClick={() => setThemesModalTab('themes')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    themesModalTab === 'themes'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Temas ({SITE_THEME_CATALOG.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThemesModalTab('wallpapers')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    themesModalTab === 'wallpapers'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Papéis de Parede ({DESKTOP_WALLPAPERS.length})</span>
                </button>
              </div>

              {themesModalTab === 'themes' ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-600">
                    Tema ativo:{' '}
                    <strong className="text-slate-900">{activeTheme.name}</strong>
                    {desktopThemePref === 'auto' && ' (Padrão global)'}
                  </span>
                  {onReplayThemeIntro && (
                    <button
                      type="button"
                      onClick={() => onReplayThemeIntro(activeTheme.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Ver introdução</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDesktopTheme('auto');
                      const globalDef = getSiteThemeDefinition(globalAdminThemeId);
                      showToast(`Seguindo tema padrão do portal (${globalDef.name}).`);
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      desktopThemePref === 'auto'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Usar padrão ({getSiteThemeDefinition(globalAdminThemeId).name})
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
                    {DESKTOP_WALLPAPER_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setWallpaperCategoryFilter(cat.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          wallpaperCategoryFilter === cat.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {isRetroTheme && wallpaperId !== 'default' && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeDesktopState(shortcuts, 'default');
                        showToast(`Fundo original do tema ${activeTheme.name} restaurado.`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Fundo do tema</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {themesModalTab === 'themes' ? (
              <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SITE_THEME_CATALOG.map((theme) => {
                  const isSelected = activeTheme.id === theme.id;
                  return (
                    <button
                      key={`desk-theme-${theme.id}`}
                      type="button"
                      onClick={() => {
                        onSelectDesktopTheme(theme.id);
                        showToast(`Tema "${theme.name}" aplicado ao Desktop.`);
                      }}
                      className={`text-left border rounded-xl p-3 transition-all cursor-pointer space-y-2.5 ${
                        isSelected
                          ? 'border-sky-600 ring-2 ring-sky-500/30 bg-sky-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Authentic Mini Desktop & Window Preview */}
                      <div
                        className="h-24 border border-slate-400 overflow-hidden flex flex-col justify-between relative"
                        style={{
                          background: theme.desktopBackgroundCss,
                          borderRadius: `${Math.min(6, theme.windowRadiusPx)}px`,
                        }}
                      >
                        <div className="p-2 flex-1 flex items-center justify-center">
                          <div
                            className="w-4/5 h-14 overflow-hidden flex flex-col shadow-sm"
                            style={{
                              backgroundColor: theme.windowFrameBg,
                              border: theme.windowBorderCss,
                              borderRadius: `${Math.min(6, theme.windowRadiusPx)}px`,
                            }}
                          >
                            <div
                              className="h-4 px-1.5 flex items-center justify-between text-[9px] font-bold"
                              style={{
                                background: theme.titlebarCss,
                                color: theme.titleTextColor,
                              }}
                            >
                              <span className="truncate">{theme.name}</span>
                              <span
                                className="px-1 leading-tight"
                                style={{
                                  background: theme.closeBtnBgCss,
                                  color: theme.closeBtnTextColor,
                                }}
                                aria-hidden="true"
                              >
                                ×
                              </span>
                            </div>
                            <div
                              className="flex-1 m-[2px]"
                              style={{ backgroundColor: theme.windowBg }}
                            />
                          </div>
                        </div>

                        {/* Mini Taskbar Preview */}
                        <div
                          className="h-4 px-1.5 flex items-center justify-between"
                          style={{
                            background: theme.taskbarBgCss,
                            borderTop: theme.taskbarBorderTopCss,
                            color: theme.taskbarTextColor,
                          }}
                        >
                          <span
                            className="px-1.5 text-[8px] font-bold leading-tight"
                            style={{
                              background: theme.startBtnBgCss,
                              color: theme.startBtnTextColor,
                              borderRadius: `${Math.min(6, theme.startBtnRadiusPx)}px`,
                            }}
                          >
                            Iniciar
                          </span>
                          <span className="text-[8px] font-mono opacity-80">12:00</span>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{theme.name}</span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-800">
                              <Check className="w-3 h-3" />
                              Ativo
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-500">{theme.era}</p>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {theme.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Papel de parede atual:{' '}
                    <strong className="text-slate-900">
                      {useCustomWallpaper
                        ? currentWallpaper.label
                        : `Fundo original (${activeTheme.name})`}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    {filteredWallpapers.length} de {DESKTOP_WALLPAPERS.length} opções
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredWallpapers.map((wp) => {
                    const isSelected = wallpaperId === wp.id && useCustomWallpaper;
                    const categoryLabel =
                      wp.category === 'photo'
                        ? 'Paisagem & Arte'
                        : wp.category === 'pattern'
                        ? 'Geométrico'
                        : 'Gradiente';
                    return (
                      <button
                        key={`wp-gallery-${wp.id}`}
                        type="button"
                        onClick={() => {
                          onChangeDesktopState(shortcuts, wp.id);
                          showToast(`Papel de parede "${wp.label}" aplicado.`);
                        }}
                        className={`group text-left border rounded-xl overflow-hidden transition-all cursor-pointer flex flex-col ${
                          isSelected
                            ? 'border-sky-600 ring-2 ring-sky-500/30 bg-sky-50/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                          <DesktopWallpaperSurface
                            wallpaper={wp}
                            variant="thumbnail"
                            className="w-full h-full transition-transform duration-200 group-hover:scale-[1.03]"
                          />
                          {isSelected && (
                            <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-semibold shadow-sm">
                              <Check className="w-3 h-3" />
                              Ativo
                            </span>
                          )}
                          {/* Subtle simulated taskbar to preview desktop composition */}
                          <div
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-3 bg-slate-950/65 backdrop-blur-[1px] flex items-center justify-between px-1.5"
                          >
                            <span className="w-3 h-1.5 rounded-[1px] bg-white/60" />
                            <span className="w-5 h-1 rounded-[1px] bg-white/40" />
                          </div>
                        </div>

                        <div className="p-3 space-y-1 flex-1 flex flex-col">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {wp.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">{categoryLabel}</p>
                          <p className="text-[11px] text-slate-600 leading-snug">
                            {wp.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                {isAuthenticated
                  ? 'Sincronizado na sua conta e no navegador.'
                  : 'Entre com sua conta Google para salvar alterações na nuvem.'}
              </span>
              <button
                type="button"
                onClick={() => setThemesModalOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Shortcut Properties Popup ("Propriedades" via Right-Click on any Shortcut) */}
      {shortcutPropertiesTarget &&
        (() => {
          const target = shortcutPropertiesTarget;
          const isExternal = !target.url.startsWith('internal://');
          const parsedInternal = parseInternalAction(target.url);
          const catalogMatch = ALL_DESKTOP_CATALOG_LINKS.find((l) => l.url === target.url);

          let parsedUrlHost = 'Workspace Local (WazzimaGiygg Core)';
          let parsedUrlProtocol = 'internal://';
          let parsedUrlPath = target.url.replace(/^internal:\/\//, '/');
          if (isExternal) {
            try {
              const u = new URL(target.url);
              parsedUrlHost = u.hostname;
              parsedUrlProtocol = u.protocol.replace(':', '').toUpperCase();
              parsedUrlPath = `${u.pathname}${u.search}${u.hash}` || '/';
            } catch {
              parsedUrlHost = 'URL externa';
              parsedUrlProtocol = 'WEB';
            }
          }

          const internalTabMeta =
            parsedInternal?.kind === 'tab' && parsedInternal.tab !== 'desktop'
              ? INTERNAL_APP_META[parsedInternal.tab]
              : null;

          const openWinMatch = windows.find((w) => {
            if (parsedInternal?.kind === 'tab') {
              return modeToInternalAppId(w.mode) === parsedInternal.tab;
            }
            if (parsedInternal?.kind === 'action' && parsedInternal.action === 'live-updates') {
              return w.mode === 'live-updates';
            }
            return w.url === target.url;
          });

          const windowStatusLabel = openWinMatch
            ? openWinMatch.minimized
              ? 'Aberta (minimizada na barra de tarefas)'
              : activeWindowId === openWinMatch.id
              ? 'Aberta e em primeiro plano'
              : 'Aberta em segundo plano'
            : 'Fechada no momento';

          const sourceLabel =
            target.source === 'internal'
              ? 'Módulo Interno do Sistema'
              : target.source === 'default'
              ? 'Atalho Padrão do Ecossistema'
              : target.source === 'dynamic'
              ? 'Catálogo Dinâmico WazzimaGiygg'
              : 'Personalizado pelo Usuário';

          const typeLabel =
            parsedInternal?.kind === 'tab'
              ? 'Aplicação Interna do OS'
              : parsedInternal?.kind === 'action'
              ? 'Ação / Ferramenta do Sistema'
              : target.source === 'custom'
              ? 'Atalho Web Personalizado'
              : 'Portal / Ferramenta Web WazzimaGiygg';

          const menuSectionLabel = catalogMatch
            ? catalogMatch.menuTarget === 'menu_iniciar'
              ? 'Menu Iniciar'
              : catalogMatch.menuTarget === 'wiki_pedia'
              ? 'Wiki Not Pédia'
              : 'Ferramentas'
            : 'Desktop (Grade 16×16)';

          const internalDetailsMap: Record<
            string,
            { summary: string; details: string[]; liveMetric?: string }
          > = {
            'tab/sheet': {
              summary:
                'Planilha principal em tempo real para consulta, filtragem, criação e auditoria de updates por projeto.',
              details: [
                'Sincronização contínua com o Firestore e filtros por categoria, data e código de atualização.',
                'Suporte a inserção rápida, edição inline (para administradores) e exportação CSV/PDF.',
              ],
              liveMetric: `${updates.length} update(s) · ${projects.length} projeto(s) ativo(s)`,
            },
            'tab/daily': {
              summary:
                'Relatório diário organizado por data com descrições formatadas e caixas informativas editoriais.',
              details: [
                'Ideal para acompanhamento cronológico de mudanças e leitura rápida de publicações diárias.',
                'Integração direta com a Planilha de Atualizações.',
              ],
              liveMetric: `${updates.length} registro(s) disponíveis para leitura`,
            },
            'tab/ecosystem': {
              summary:
                'Apresentação institucional do Ecossistema WazzimaGiygg com geração e visualização de páginas compartilháveis por UID.',
              details: [
                'Exibe manifesto, pilares estruturais, plataformas conectadas e edições públicas por UID.',
                'Permite publicar e compartilhar links dedicados com métricas em tempo real.',
              ],
            },
            'tab/commits': {
              summary:
                'Monitor em tempo real dos commits e alterações recentes nos repositórios GitHub da organização WazzimaGiygg.',
              details: [
                'Acompanha histórico de commits, autores, hashes e mensagens em múltiplos repositórios.',
                'Permite promover commits relevantes diretamente para a Planilha de Updates.',
              ],
            },
            'tab/users': {
              summary:
                'Painel unificado de administração e consulta de usuários das 3 Wikis integradas ao ecossistema.',
              details: [
                'Gerenciamento centralizado de contas, status e permissões administrativas.',
                'Acesso protegido por autenticação e verificação em duas etapas (2FA TOTP) para admins.',
              ],
            },
            'tab/firebase': {
              summary:
                'Painel de banco de dados e textos (Firestore) com inspeção de coleções, documentos JSON e consumo da cota Spark.',
              details: [
                'Monitora leituras, escritas, exclusões e uso de heap de memória do navegador.',
                'Permite envio, inspeção e manutenção de arquivos de texto estruturados (JSON).',
              ],
            },
            'tab/files': {
              summary:
                'Explorador de Arquivos unificado estilo sistema operacional, reunindo Banco Central, pastas, arquivos de texto e Ambiente de Rede.',
              details: [
                'Classifica coleções do Firestore como pastas e arquivos JSON como arquivos de texto editáveis/visualizáveis.',
                'Inclui árvore lateral de navegação, menus de contexto e acesso rápido ao diretório /sistema.',
              ],
            },
            'tab/repos': {
              summary:
                'Navegador em formato Ambiente de Rede que unifica todos os repositórios GitHub do ecossistema em pastas e arquivos classificados.',
              details: [
                'Organiza código-fonte, documentações, imagens e configurações de cada repositório conectado.',
                'Visualização nativa em grade ou tabela com pré-visualização de conteúdo.',
              ],
            },
            'tab/sistema': {
              summary:
                'Diretório principal do sistema operacional (/sistema), contendo a hierarquia extensões > extensões com aplicações editáveis (.app).',
              details: [
                'Permite editar configurações e extensões do site em modo visual ou JSON bruto sincronizado no Firestore.',
                'Clique com o botão direito na pasta sistema dentro do explorador para ver o dossiê completo do Ecossistema WazzimaGiygg.',
              ],
              liveMetric: `Tema ativo: ${activeTheme.name} (${activeTheme.era})`,
            },
            'tab/apps': {
              summary:
                'Pasta de Aplicações do Desktop WazzimaGiygg, reunindo o Editor de Texto Formatado (Word) e todos os programas internos.',
              details: [
                'Contém o Editor de Texto Formatado estilo Word com exportação e importação em JSON (.json).',
                'Permite abrir documentos salvos, importar arquivos do computador e iniciar qualquer aplicativo do sistema.',
              ],
            },
            'tab/word': {
              summary:
                'Editor de texto inspirado no LibreOffice Writer, com barra de menus, régua, tabelas, estilos, navegador e exportação multipadrão.',
              details: [
                'Inclui localizar/substituir, cabeçalho/rodapé, caracteres especiais, marcas de formatação (¶), legibilidade e inspetor JSON.',
                'Mantém compatibilidade total com wazzima-word-json/v1 e exporta em JSON, DOC, HTML, Markdown, TXT e PDF.',
              ],
            },
            'tab/calc': {
              summary:
                'Planilha eletrônica inspirada no LibreOffice Calc com múltiplas abas, fórmulas EN/PT-BR e gráficos.',
              details: [
                'Avaliador seguro de fórmulas (SUM/SOMA, AVERAGE/MEDIA, IF/SE, MIN, MAX, MEDIAN, ROUND, SQRT, etc.) com proteção contra ciclos.',
                'Suporta formatação numérica (R$, %), ordenação, AutoSoma e importação/exportação CSV e JSON.',
              ],
            },
            'tab/impress': {
              summary:
                'Editor de apresentações de slides inspirado no LibreOffice Impress.',
              details: [
                'Organizador de slides com 4 layouts, 5 temas visuais, blocos arrastáveis e notas do apresentador.',
                'Inclui modo apresentação em tela cheia com navegação por teclado e exportação JSON.',
              ],
            },
            'tab/draw': {
              summary:
                'Editor vetorial e de fluxogramas SVG inspirado no LibreOffice Draw.',
              details: [
                'Formas geométricas, fluxogramas, setas, texto vetorial, mão livre, grade com alinhamento e desfazer/refazer.',
                'Exporta arquivos SVG vetoriais reais e projetos JSON.',
              ],
            },
            'tab/math': {
              summary:
                'Editor de fórmulas e equações matemáticas inspirado no LibreOffice Math.',
              details: [
                'Biblioteca de estruturas (frações, raízes, potências, índices), operadores, letras gregas e pré-visualização imediata.',
                'Permite salvar fórmulas localmente, copiar o código e exportar em .tex.',
              ],
            },
            'tab/paint': {
              summary:
                'Editor de Imagem inspirado no GIMP integrado à pasta Aplicações, com camadas, modos de mesclagem e filtros.',
              details: [
                'Ferramentas de pintura e seleção com 16 modos de mesclagem, histograma RGB e histórico clicável.',
                'Exporta para JSON (modelo wazzima-paint-json/v1), PNG, JPG, WebP e GIF (GIF89a).',
              ],
            },
            'tab/minesweeper': {
              summary:
                'Jogo clássico de Campo Minado integrado nativamente ao Desktop WazzimaGiygg Core.',
              details: [
                'Modos Iniciante (9×9), Intermediário (16×16) e Avançado (30×16) com cronômetro e bandeiras.',
                'Persistência local de melhores tempos e recordes no navegador.',
              ],
            },
            'tab/help': {
              summary:
                'Central de Ajuda do sistema operacional com documentação de atalhos, recursos de segurança e README completo do repositório.',
              details: [
                'Explica a navegação por janelas, Explorador de Arquivos, Campo Minado e camadas de proteção.',
                'Oferece acesso direto ao README e aos principais aplicativos internos.',
              ],
            },
            'action/pdf': {
              summary:
                'Gerador de relatórios em PDF com seleção de período, projeto, orientação da folha e caixas informativas configuráveis.',
              details: [
                'Permite pré-visualizar e exportar boletins estruturados de atualizações.',
                'Compatível com filtros personalizados e predefinições salvas.',
              ],
            },
            'action/privacy': {
              summary:
                'Portal de conformidade LGPD e Escudo Anti-Rastreio do ecossistema WazzimaGiygg.',
              details: [
                'Detalha proteção contra Wayback Machine, bloqueio ativo a navegadores Tor/redes anônimas e isolamento de sessão.',
                'Zero exposição pública de endereços IP ou rastreadores comerciais.',
              ],
              liveMetric: `${shieldSnapshot.linksHardened} link(s) protegido(s) · ${shieldSnapshot.trackersBlocked} rastreador(es) bloqueado(s)`,
            },
            'live-updates': {
              summary:
                'Janela flutuante com stream ao vivo das atualizações mais recentes publicadas na Central de Updates.',
              details: [
                'Busca instantânea por código, projeto, categoria ou descrição.',
                'Sincronizada em tempo real com a planilha principal.',
              ],
              liveMetric: `${updates.length} update(s) · ${projects.length} projeto(s)`,
            },
          };

          const internalKey =
            parsedInternal?.kind === 'tab'
              ? `tab/${parsedInternal.tab}`
              : parsedInternal?.kind === 'action'
              ? parsedInternal.action === 'live-updates'
                ? 'live-updates'
                : `action/${parsedInternal.action}`
              : '';

          const resolvedInfo = internalKey ? internalDetailsMap[internalKey] : undefined;
          const descriptionText =
            resolvedInfo?.summary ||
            catalogMatch?.description ||
            (isExternal
              ? `Atalho externo apontando para ${parsedUrlHost}. Pode ser aberto em janela incorporada no Desktop ou diretamente em uma nova guia.`
              : 'Atalho integrado ao ambiente WazzimaGiygg Core.');

          const securitySummary = isExternal
            ? 'Navegação externa com política no-referrer, rel="noopener noreferrer nofollow" e sandbox restrito na janela flutuante.'
            : 'Execução local protegida por sessão autenticada, barreira anti-Wayback Machine e bloqueio contra saída Tor.';

          const persistenceSummary = isAuthenticated
            ? `Sincronizado na conta (${userEmail || userDisplayName || 'autenticada'}) e cache local`
            : 'Salvo localmente no navegador (localStorage)';

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Propriedades de ${target.title}`}
              onClick={() => setShortcutPropertiesTarget(null)}
              className="fixed inset-0 z-[95] bg-slate-950/55 flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-xl max-h-[86dvh] flex flex-col overflow-hidden text-slate-900 select-text"
              >
                {/* OS Properties Title Bar */}
                <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-700 shrink-0">
                      {renderDesktopIcon(target.iconKey, 'w-4 h-4')}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      Propriedades de {target.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShortcutPropertiesTarget(null)}
                    aria-label="Fechar propriedades do atalho"
                    className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-slate-700">
                  {/* Identity Header */}
                  <div className="flex items-start gap-3.5 border-b border-slate-200 pb-4">
                    <div className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center shrink-0">
                      {renderDesktopIcon(target.iconKey, 'w-6 h-6')}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {target.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{descriptionText}</p>
                      <div className="pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                        <span>{typeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{menuSectionLabel}</span>
                        {resolvedInfo?.liveMetric && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-700">
                              {resolvedInfo.liveMetric}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Key-Value Technical Details */}
                  <section className="space-y-2">
                    <h4 className="text-[11px] font-bold text-slate-900 uppercase tracking-wide">
                      Especificações do Atalho
                    </h4>
                    <dl className="border border-slate-200 rounded-lg divide-y divide-slate-200 bg-slate-50/50">
                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3 items-baseline">
                        <dt className="text-[11px] font-semibold text-slate-500">Destino / Alvo</dt>
                        <dd className="font-mono text-[11px] text-slate-900 break-all flex items-start justify-between gap-2">
                          <span>{target.url}</span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(target.url);
                              setCopiedShortcutUrl(true);
                              window.setTimeout(() => setCopiedShortcutUrl(false), 1800);
                            }}
                            title="Copiar endereço do atalho"
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-sans font-medium bg-white border border-slate-300 rounded hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
                          >
                            {copiedShortcutUrl ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                        </dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">
                          {isExternal ? 'Domínio / Protocolo' : 'Módulo / Rota'}
                        </dt>
                        <dd className="font-mono text-[11px] text-slate-800 break-all">
                          {parsedUrlHost} · {parsedUrlProtocol} ({parsedUrlPath})
                        </dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">Origem</dt>
                        <dd className="text-slate-800">{sourceLabel}</dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">
                          Posição na Grade
                        </dt>
                        <dd className="font-mono tabular-nums text-[11px] text-slate-800">
                          Coluna {target.x + 1}, Linha {target.y + 1} (célula {target.x},{target.y}{' '}
                          em grade {BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE}×
                          {BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE})
                        </dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">
                          Estado da Janela
                        </dt>
                        <dd className="text-slate-800">{windowStatusLabel}</dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">Identificador</dt>
                        <dd className="font-mono text-[11px] text-slate-600 break-all">
                          {target.id} · ícone: {target.iconKey}
                        </dd>
                      </div>

                      <div className="px-3.5 py-2 grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-1 sm:gap-3">
                        <dt className="text-[11px] font-semibold text-slate-500">Persistência</dt>
                        <dd className="text-slate-700">{persistenceSummary}</dd>
                      </div>
                    </dl>
                  </section>

                  {/* Capabilities / Functional Notes */}
                  {resolvedInfo && resolvedInfo.details.length > 0 && (
                    <section className="space-y-1.5">
                      <h4 className="text-[11px] font-bold text-slate-900 uppercase tracking-wide">
                        Recursos &amp; Comportamento
                      </h4>
                      <ul className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 bg-white text-slate-600 leading-relaxed list-disc pl-7">
                        {resolvedInfo.details.map((detail, idx) => (
                          <li key={idx}>{detail}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Security & Privacy */}
                  <section className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Segurança &amp; Privacidade</span>
                    </p>
                    <p className="text-slate-600 leading-relaxed">{securitySummary}</p>
                    {internalTabMeta && (
                      <p className="text-[11px] text-slate-500 pt-0.5">
                        Janela associada: {internalTabMeta.title}
                      </p>
                    )}
                  </section>
                </div>

                {/* Footer */}
                <div className="px-4 py-3 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShortcutPropertiesTarget(null);
                        openWindowUrl(target.title, target.url, target.iconKey);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                    >
                      <AppWindow className="w-3.5 h-3.5" />
                      <span>Abrir atalho</span>
                    </button>
                    {isExternal && (
                      <a
                        href={target.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 no-underline whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir em nova guia</span>
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShortcutPropertiesTarget(null)}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </main>
  );
};

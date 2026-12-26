import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderGit2,
  FolderOpen,
  Globe,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  List,
  Lock,
  Monitor,
  Network,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { WAZZIMAGIYGG_REPOSITORIES } from '../config/externalRepos';
import { FIREBASE_META } from '../firebase';
import {
  buildGitHubBlobUrl,
  buildGitHubRawUrl,
  fetchAllWazzimaGiyggRepos,
  fetchRepositoryFileContent,
  fetchRepositoryTree,
  getCachedRepositoryFileContent,
  getCachedRepositoryTree,
  GITHUB_ORG_OR_USER,
  GitHubRateLimitInfo,
  GitHubRepoFileContentResult,
  GitHubRepoSummary,
  GitHubRepoTreeResult,
  GitHubTreeEntry,
  loadCachedRepos,
  RepoFileClassification,
} from '../services/githubCommitsService';
import {
  AdminInviteRecord,
  BLUEPRINT_LIMITS,
  EcosystemPageRecord,
  JsonFileRecord,
  ProjectRecord,
  SiteExtensionCategory,
  SiteExtensionRecord,
  SiteThemeId,
  UpdateRecord,
  UsageLogRecord,
} from '../types';
import { computeFirestoreDocBytes, computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';
import {
  BUILTIN_EXTENSIONS_CATALOG,
  getSiteThemeDefinition,
  SITE_THEME_CATALOG,
  VALID_SITE_THEME_IDS,
} from '../utils/siteExtensions';
import {
  isWazzimaPaintPayload,
  parseImportedPaintJson,
  WazzimaPaintProjectV1,
} from '../utils/paintProject';
import {
  isWazzimaWordPayload,
  parseImportedWordJson,
  WazzimaWordDocumentV1,
} from '../utils/wordDocument';
import type { DesktopInternalAppId } from './DesktopWorkspaceView';

export type ExplorerCollectionName =
  | 'projects'
  | 'updates'
  | 'json_files'
  | 'admin_invites'
  | 'usage_logs';

export type ExplorerInitialLocation = 'root' | 'db' | 'network' | 'sistema' | 'apps';

export type ExplorerClassificationFilter =
  | 'all'
  | 'folder'
  | 'app'
  | 'text'
  | 'code'
  | 'image'
  | 'document'
  | 'binary';

export interface EditableSiteExtensionPayload {
  extensionId: string;
  name: string;
  description: string;
  category: SiteExtensionCategory;
  enabled: boolean;
  activeTheme: SiteThemeId;
  publicConfig: boolean;
}

export interface ExplorerTextFileItem {
  kind: 'db';
  key: string;
  collection: ExplorerCollectionName;
  subfolder?: string;
  id: string;
  fileName: string;
  originalName: string;
  subtitle: string;
  typeLabel: string;
  classification: RepoFileClassification;
  sizeBytes: number;
  payloadBytes: number;
  updatedAtLabel: string;
  updatedAtMs: number;
  deletable: boolean;
  rawObject: Record<string, unknown>;
}

export interface ExplorerRepoFileItem {
  kind: 'repo-file';
  key: string;
  repoName: string;
  branch: string;
  path: string;
  parentPath: string;
  fileName: string;
  subtitle: string;
  typeLabel: string;
  shortBadge: string;
  classification: RepoFileClassification;
  isTextPreviewable: boolean;
  isImagePreviewable: boolean;
  sizeBytes: number;
  sha: string;
  rawUrl: string;
  htmlUrl: string;
  updatedAtLabel: string;
  updatedAtMs: number;
}

export interface ExplorerSystemAppFileItem {
  kind: 'system-app';
  key: string;
  extensionId: string;
  fileName: string;
  originalName: string;
  subtitle: string;
  typeLabel: string;
  classification: RepoFileClassification;
  category: SiteExtensionCategory;
  enabled: boolean;
  activeTheme: SiteThemeId;
  publicConfig: boolean;
  description: string;
  persistedInFirestore: boolean;
  sizeBytes: number;
  updatedAtLabel: string;
  updatedAtMs: number;
  editable: boolean;
  rawObject: Record<string, unknown>;
}

export interface ExplorerInstalledAppFileItem {
  kind: 'installed-app';
  key: string;
  appId: DesktopInternalAppId;
  fileName: string;
  originalName: string;
  subtitle: string;
  typeLabel: string;
  classification: RepoFileClassification;
  description: string;
  sizeBytes: number;
  updatedAtLabel: string;
  updatedAtMs: number;
  rawObject: Record<string, unknown>;
}

export type ExplorerAnyFileItem =
  | ExplorerTextFileItem
  | ExplorerRepoFileItem
  | ExplorerSystemAppFileItem
  | ExplorerInstalledAppFileItem;

interface ExplorerFolderNode {
  id: string;
  name: string;
  subtitle: string;
  typeLabel: string;
  kind:
    | 'drive-db'
    | 'drive-apps'
    | 'drive-sistema'
    | 'drive-network'
    | 'system-folder'
    | 'db-collection'
    | 'db-subfolder'
    | 'repo-root'
    | 'repo-dir';
  targetPath: string[];
  repo?: GitHubRepoSummary;
  itemCount: number;
  totalBytes: number;
  updatedAtLabel: string;
  isIndexed?: boolean;
}

interface FileExplorerWindowContentProps {
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  jsonFiles: JsonFileRecord[];
  adminInvites: AdminInviteRecord[];
  usageLogs: UsageLogRecord[];
  siteExtensions?: SiteExtensionRecord[];
  ecosystemPages?: EcosystemPageRecord[];
  activeThemeId?: SiteThemeId;
  initialLocation?: ExplorerInitialLocation;
  onOpenJsonUpload?: () => void;
  onDeleteDocument?: (collectionName: ExplorerCollectionName, docId: string) => Promise<void>;
  onSaveSiteExtension?: (payload: EditableSiteExtensionPayload) => Promise<void>;
  onOpenDatabasePanel?: () => void;
  onOpenEcosystemApp?: () => void;
  onOpenHelpApp?: () => void;
  onOpenWordEditor?: (doc?: WazzimaWordDocumentV1) => void;
  onOpenPaintEditor?: (project?: WazzimaPaintProjectV1) => void;
  onOpenDesktopApp?: (appId: DesktopInternalAppId) => void;
}

function getInitialPath(initialLocation: ExplorerInitialLocation): string[] {
  if (initialLocation === 'db') return ['db'];
  if (initialLocation === 'network') return ['network'];
  if (initialLocation === 'sistema') return ['sistema', 'extensoes', 'extensoes'];
  if (initialLocation === 'apps') return ['apps'];
  return [];
}

function serializeFirestoreValue(val: unknown): unknown {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializeFirestoreValue);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function formatTs(ts: ProjectRecord['updatedAt'] | UsageLogRecord['updatedAt']): string {
  if (!ts) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

function formatIsoDatePt(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function toTextFileName(rawName: string): string {
  const clean = (rawName || 'documento').trim().replace(/[\\/:*?"<>|]/g, '_');
  if (clean.toLowerCase().endsWith('.json')) {
    return `${clean.slice(0, -5)}.txt`;
  }
  if (clean.toLowerCase().endsWith('.txt')) {
    return clean;
  }
  return `${clean}.txt`;
}

const COLLECTION_META: Record<
  ExplorerCollectionName,
  { label: string; description: string }
> = {
  updates: {
    label: 'updates',
    description: 'Pasta de atualizações em tempo real (arquivos de texto)',
  },
  projects: {
    label: 'projects',
    description: 'Pasta de abas e projetos registrados',
  },
  json_files: {
    label: 'json_files',
    description: 'Pasta de arquivos de texto importados / JSON',
  },
  admin_invites: {
    label: 'admin_invites',
    description: 'Pasta restrita de convites administrativos',
  },
  usage_logs: {
    label: 'usage_logs',
    description: 'Pasta restrita de registros de uso diário',
  },
};

const CLASSIFICATION_FILTERS: Array<{
  id: ExplorerClassificationFilter;
  label: string;
}> = [
  { id: 'all', label: 'Todos' },
  { id: 'folder', label: 'Pastas' },
  { id: 'app', label: 'Aplicações (.app)' },
  { id: 'text', label: 'Texto & JSON' },
  { id: 'code', label: 'Código-fonte' },
  { id: 'image', label: 'Imagens' },
  { id: 'document', label: 'Documentos' },
  { id: 'binary', label: 'Outros' },
];

function renderFileClassificationIcon(
  classification: RepoFileClassification,
  className = 'w-4 h-4'
): React.ReactNode {
  switch (classification) {
    case 'folder':
      return <Folder className={`${className} text-amber-500 fill-amber-100`} />;
    case 'app':
      return <AppWindow className={`${className} text-indigo-700`} />;
    case 'code':
      return <Code2 className={`${className} text-indigo-700`} />;
    case 'image':
      return <ImageIcon className={`${className} text-emerald-700`} />;
    case 'document':
      return <FileSpreadsheet className={`${className} text-rose-700`} />;
    case 'binary':
      return <FileArchive className={`${className} text-slate-600`} />;
    case 'text':
    default:
      return <FileText className={`${className} text-sky-700`} />;
  }
}

export const FileExplorerWindowContent: React.FC<FileExplorerWindowContentProps> = ({
  isAdmin,
  isPrimaryAdmin,
  projects,
  updates,
  jsonFiles,
  adminInvites,
  usageLogs,
  siteExtensions = [],
  ecosystemPages = [],
  activeThemeId = 'default',
  initialLocation = 'root',
  onOpenJsonUpload,
  onDeleteDocument,
  onSaveSiteExtension,
  onOpenDatabasePanel,
  onOpenEcosystemApp,
  onOpenHelpApp,
  onOpenWordEditor,
  onOpenPaintEditor,
  onOpenDesktopApp,
}) => {
  const startPath = useMemo(() => getInitialPath(initialLocation), [initialLocation]);
  const [currentPath, setCurrentPath] = useState<string[]>(startPath);
  const [history, setHistory] = useState<string[][]>([startPath]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [viewMode, setViewMode] = useState<'grid' | 'details'>('details');
  const [showPreviewPane, setShowPreviewPane] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'name' | 'sizeDesc' | 'dateDesc' | 'type'>('name');
  const [classificationFilter, setClassificationFilter] =
    useState<ExplorerClassificationFilter>('all');
  const [networkViewMode, setNetworkViewMode] = useState<'shares' | 'unified-index'>('shares');

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [notepadFile, setNotepadFile] = useState<ExplorerAnyFileItem | null>(null);
  const [appEditorTab, setAppEditorTab] = useState<'form' | 'raw'>('form');
  const [appDraft, setAppDraft] = useState<EditableSiteExtensionPayload | null>(null);
  const [appRawJson, setAppRawJson] = useState<string>('');
  const [appEditorError, setAppEditorError] = useState<string | null>(null);
  const [appEditorSavedMsg, setAppEditorSavedMsg] = useState<string | null>(null);
  const [savingAppFile, setSavingAppFile] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<ExplorerTextFileItem | null>(null);
  const [sistemaPropertiesOpen, setSistemaPropertiesOpen] = useState<boolean>(false);
  const [openTopMenu, setOpenTopMenu] = useState<
    'arquivo' | 'editar' | 'exibir' | 'informacoes' | 'ajuda' | null
  >(null);
  const [pathCopiedNotice, setPathCopiedNotice] = useState<boolean>(false);
  const [itemPropertiesModal, setItemPropertiesModal] = useState<{
    title: string;
    subtitle: string;
    rows: Array<{ label: string; value: string; mono?: boolean }>;
  } | null>(null);
  const [explorerHelpModalMode, setExplorerHelpModalMode] = useState<'guide' | 'about' | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const topMenuBarRef = useRef<HTMLDivElement | null>(null);
  const [explorerContextMenu, setExplorerContextMenu] = useState<{
    x: number;
    y: number;
    folder?: ExplorerFolderNode;
    file?: ExplorerAnyFileItem;
  } | null>(null);

  // GitHub Network Neighborhood ("Ambiente de Rede") state
  const [repos, setRepos] = useState<GitHubRepoSummary[]>(() => loadCachedRepos());
  const [reposLoading, setReposLoading] = useState<boolean>(false);
  const [reposError, setReposError] = useState<string | null>(null);
  const [rateLimit, setRateLimit] = useState<GitHubRateLimitInfo>({
    coreRemaining: null,
    coreLimit: null,
    coreResetAt: null,
    searchRemaining: null,
    searchLimit: null,
    searchResetAt: null,
  });
  const [repoTrees, setRepoTrees] = useState<Record<string, GitHubRepoTreeResult>>({});
  const [loadingRepoTreeName, setLoadingRepoTreeName] = useState<string | null>(null);
  const [repoTreeErrors, setRepoTreeErrors] = useState<Record<string, string>>({});
  const [indexingAllProgress, setIndexingAllProgress] = useState<{
    current: number;
    total: number;
    repoName: string;
  } | null>(null);

  // Loaded file content for GitHub files (preview & notepad)
  const [repoFileContents, setRepoFileContents] = useState<
    Record<string, GitHubRepoFileContentResult>
  >({});
  const [loadingFileKey, setLoadingFileKey] = useState<string | null>(null);
  const [fileContentErrors, setFileContentErrors] = useState<Record<string, string>>({});

  const rateLimitRef = useRef(rateLimit);
  rateLimitRef.current = rateLimit;

  const isNetworkScope = currentPath[0] === 'network';
  const activeRepoName =
    currentPath[0] === 'network' && currentPath.length >= 2 ? currentPath[1] : null;
  const activeRepoSummary = useMemo(
    () => (activeRepoName ? repos.find((r) => r.name === activeRepoName) || null : null),
    [repos, activeRepoName]
  );

  const loadReposList = useCallback(async (force = false) => {
    if (!force && repos.length > 0) return;
    setReposLoading(true);
    setReposError(null);
    try {
      const res = await fetchAllWazzimaGiyggRepos(rateLimitRef.current);
      setRepos(res.repos);
      setRateLimit(res.rateLimit);
      // Hydrate any cached trees already in memory
      const hydrated: Record<string, GitHubRepoTreeResult> = {};
      for (const r of res.repos) {
        const cached = getCachedRepositoryTree(r.name, r.defaultBranch);
        if (cached) hydrated[r.name] = cached;
      }
      if (Object.keys(hydrated).length > 0) {
        setRepoTrees((prev) => ({ ...hydrated, ...prev }));
      }
    } catch (err) {
      setReposError(err instanceof Error ? err.message : 'Falha ao consultar Ambiente de Rede GitHub.');
    } finally {
      setReposLoading(false);
    }
  }, [repos.length]);

  // Initial load of repositories list so Network Neighborhood & root counts are ready
  useEffect(() => {
    void loadReposList(false);
  }, [loadReposList]);

  const mountRepositoryTree = useCallback(
    async (repo: GitHubRepoSummary, forceRefresh = false): Promise<GitHubRepoTreeResult | null> => {
      if (!forceRefresh) {
        const existing = repoTrees[repo.name] || getCachedRepositoryTree(repo.name, repo.defaultBranch);
        if (existing) {
          if (!repoTrees[repo.name]) {
            setRepoTrees((prev) => ({ ...prev, [repo.name]: existing }));
          }
          return existing;
        }
      }

      setLoadingRepoTreeName(repo.name);
      setRepoTreeErrors((prev) => {
        const next = { ...prev };
        delete next[repo.name];
        return next;
      });

      try {
        const res = await fetchRepositoryTree(
          repo.name,
          repo.defaultBranch,
          rateLimitRef.current,
          forceRefresh
        );
        setRateLimit(res.rateLimit);
        setRepoTrees((prev) => ({ ...prev, [repo.name]: res.tree }));
        return res.tree;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao montar repositório na rede.';
        setRepoTreeErrors((prev) => ({ ...prev, [repo.name]: msg }));
        return null;
      } finally {
        setLoadingRepoTreeName((curr) => (curr === repo.name ? null : curr));
      }
    },
    [repoTrees]
  );

  // Auto-mount tree when navigating into a repository
  useEffect(() => {
    if (activeRepoSummary && !repoTrees[activeRepoSummary.name] && !repoTreeErrors[activeRepoSummary.name]) {
      void mountRepositoryTree(activeRepoSummary, false);
    }
  }, [activeRepoSummary, repoTrees, repoTreeErrors, mountRepositoryTree]);

  const handleIndexAllRepositories = async () => {
    let targetRepos = repos;
    if (targetRepos.length === 0) {
      setReposLoading(true);
      try {
        const res = await fetchAllWazzimaGiyggRepos(rateLimitRef.current);
        setRepos(res.repos);
        setRateLimit(res.rateLimit);
        targetRepos = res.repos;
      } catch (err) {
        setReposError(err instanceof Error ? err.message : 'Falha ao listar repositórios.');
        setReposLoading(false);
        return;
      } finally {
        setReposLoading(false);
      }
    }

    const toFetch = targetRepos.filter(
      (r) => !repoTrees[r.name] && !getCachedRepositoryTree(r.name, r.defaultBranch)
    );
    if (toFetch.length === 0) {
      setNetworkViewMode('unified-index');
      return;
    }

    setNetworkViewMode('unified-index');
    for (let i = 0; i < toFetch.length; i += 1) {
      const repo = toFetch[i];
      setIndexingAllProgress({
        current: i + 1,
        total: toFetch.length,
        repoName: repo.name,
      });
      await mountRepositoryTree(repo, false);
    }
    setIndexingAllProgress(null);
  };

  const loadRepoFileContent = useCallback(
    async (file: ExplorerRepoFileItem) => {
      if (!file.isTextPreviewable && !file.isImagePreviewable) return;
      if (repoFileContents[file.key]) return;
      const memCached = getCachedRepositoryFileContent(file.repoName, file.path, file.branch);
      if (memCached) {
        setRepoFileContents((prev) => ({ ...prev, [file.key]: memCached }));
        return;
      }
      if (file.isImagePreviewable && !file.isTextPreviewable) {
        // Images preview directly from rawUrl without consuming REST API quota
        setRepoFileContents((prev) => ({
          ...prev,
          [file.key]: {
            repoName: file.repoName,
            branch: file.branch,
            path: file.path,
            sizeBytes: file.sizeBytes,
            encoding: 'binary',
            isBinary: true,
            textContent: null,
            rawUrl: file.rawUrl,
            htmlUrl: file.htmlUrl,
          },
        }));
        return;
      }

      setLoadingFileKey(file.key);
      setFileContentErrors((prev) => {
        const next = { ...prev };
        delete next[file.key];
        return next;
      });
      try {
        const res = await fetchRepositoryFileContent(
          file.repoName,
          file.path,
          file.branch,
          rateLimitRef.current
        );
        setRateLimit(res.rateLimit);
        setRepoFileContents((prev) => ({ ...prev, [file.key]: res.file }));
      } catch (err) {
        setFileContentErrors((prev) => ({
          ...prev,
          [file.key]: err instanceof Error ? err.message : 'Erro ao ler arquivo.',
        }));
      } finally {
        setLoadingFileKey((curr) => (curr === file.key ? null : curr));
      }
    },
    [repoFileContents]
  );

  const navigateTo = (nextPath: string[]) => {
    const normalized = nextPath.filter(Boolean);
    const same =
      normalized.length === currentPath.length &&
      normalized.every((seg, i) => seg === currentPath[i]);
    if (same) return;

    const nextHistory = [...history.slice(0, historyIndex + 1), normalized];
    setHistory(nextHistory);
    setHistoryIndex(nextHistory.length - 1);
    setCurrentPath(normalized);
    setSelectedItemId(null);
    setExplorerContextMenu(null);
  };

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const canGoUp = currentPath.length > 0;

  const handleBack = () => {
    if (!canGoBack) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setCurrentPath(history[nextIdx]);
    setSelectedItemId(null);
  };

  const handleForward = () => {
    if (!canGoForward) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setCurrentPath(history[nextIdx]);
    setSelectedItemId(null);
  };

  const handleUp = () => {
    if (!canGoUp) return;
    navigateTo(currentPath.slice(0, -1));
  };

  // All Firestore JSON documents classified as "Arquivo de texto"
  const allDbTextFiles = useMemo<ExplorerTextFileItem[]>(() => {
    const items: ExplorerTextFileItem[] = [];

    for (const p of projects) {
      const raw = serializeFirestoreValue({
        id: p.id,
        name: p.name,
        prefix: p.prefix,
        description: p.description,
        published: p.published,
        sortOrder: p.sortOrder,
        createdBy: p.createdBy,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }) as Record<string, unknown>;
      items.push({
        kind: 'db',
        key: `db:projects/${p.id}`,
        collection: 'projects',
        id: p.id,
        fileName: toTextFileName(`${p.prefix}_${p.name}`),
        originalName: `${p.prefix} · ${p.name}`,
        subtitle: p.published ? 'Público' : 'Rascunho',
        typeLabel: 'Arquivo de texto',
        classification: 'text',
        sizeBytes: computeFirestoreDocBytes('projects', p.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(p.updatedAt),
        updatedAtMs: p.updatedAt ? p.updatedAt.toMillis() : 0,
        deletable: isPrimaryAdmin && Boolean(onDeleteDocument),
        rawObject: raw,
      });
    }

    for (const u of updates) {
      const raw = serializeFirestoreValue({
        id: u.id,
        updateCode: u.updateCode,
        projectId: u.projectId,
        projectName: u.projectName,
        description: u.description,
        formattedDescription: u.formattedDescription || '',
        category: u.category,
        published: u.published,
        authorId: u.authorId,
        authorName: u.authorName,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      }) as Record<string, unknown>;
      items.push({
        kind: 'db',
        key: `db:updates/${u.id}`,
        collection: 'updates',
        id: u.id,
        fileName: toTextFileName(u.updateCode),
        originalName: u.updateCode,
        subtitle: `${u.projectName} · ${u.category}`,
        typeLabel: 'Arquivo de texto',
        classification: 'text',
        sizeBytes: computeFirestoreDocBytes('updates', u.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(u.updatedAt || u.createdAt),
        updatedAtMs: (u.updatedAt || u.createdAt)?.toMillis() || 0,
        deletable: isAdmin && Boolean(onDeleteDocument),
        rawObject: raw,
      });
    }

    for (const jf of jsonFiles) {
      const raw = serializeFirestoreValue({
        id: jf.id,
        fileName: jf.fileName,
        folder: jf.folder,
        description: jf.description,
        payload: jf.payload,
        sizeBytes: jf.sizeBytes,
        published: jf.published,
        uploadedBy: jf.uploadedBy,
        createdAt: jf.createdAt,
        updatedAt: jf.updatedAt,
      }) as Record<string, unknown>;
      items.push({
        kind: 'db',
        key: `db:json_files/${jf.id}`,
        collection: 'json_files',
        subfolder: (jf.folder || 'geral').trim() || 'geral',
        id: jf.id,
        fileName: toTextFileName(jf.fileName),
        originalName: jf.fileName,
        subtitle: `Subpasta: ${jf.folder || 'geral'}`,
        typeLabel: 'Arquivo de texto',
        classification: 'text',
        sizeBytes: computeFirestoreDocBytes('json_files', jf.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(jf.updatedAt || jf.createdAt),
        updatedAtMs: (jf.updatedAt || jf.createdAt)?.toMillis() || 0,
        deletable: isAdmin && Boolean(onDeleteDocument),
        rawObject: raw,
      });
    }

    if (isAdmin) {
      for (const inv of adminInvites) {
        const raw = serializeFirestoreValue({
          id: inv.id,
          email: inv.email,
          label: inv.label,
          addedBy: inv.addedBy,
          createdAt: inv.createdAt,
        }) as Record<string, unknown>;
        items.push({
          kind: 'db',
          key: `db:admin_invites/${inv.id}`,
          collection: 'admin_invites',
          id: inv.id,
          fileName: toTextFileName(inv.email),
          originalName: inv.email,
          subtitle: inv.label,
          typeLabel: 'Arquivo de texto',
          classification: 'text',
          sizeBytes: computeFirestoreDocBytes('admin_invites', inv.id, raw),
          payloadBytes: computeJsonBytes(raw),
          updatedAtLabel: formatTs(inv.createdAt),
          updatedAtMs: inv.createdAt ? inv.createdAt.toMillis() : 0,
          deletable: isPrimaryAdmin && Boolean(onDeleteDocument),
          rawObject: raw,
        });
      }

      for (const log of usageLogs) {
        const raw = serializeFirestoreValue({
          id: log.id,
          dateKey: log.dateKey,
          reads: log.reads,
          writes: log.writes,
          deletes: log.deletes,
          realtimePushes: log.realtimePushes,
          bytesWritten: log.bytesWritten,
          updatedBy: log.updatedBy,
          updatedAt: log.updatedAt,
        }) as Record<string, unknown>;
        items.push({
          kind: 'db',
          key: `db:usage_logs/${log.id}`,
          collection: 'usage_logs',
          id: log.id,
          fileName: `usage_${log.dateKey}.txt`,
          originalName: `usage_${log.dateKey}.json`,
          subtitle: `${log.reads} leituras · ${log.writes} gravações`,
          typeLabel: 'Arquivo de texto',
          classification: 'text',
          sizeBytes: computeFirestoreDocBytes('usage_logs', log.id, raw),
          payloadBytes: computeJsonBytes(raw),
          updatedAtLabel: formatTs(log.updatedAt),
          updatedAtMs: log.updatedAt ? log.updatedAt.toMillis() : 0,
          deletable: isPrimaryAdmin && Boolean(onDeleteDocument),
          rawObject: raw,
        });
      }
    }

    return items;
  }, [projects, updates, jsonFiles, adminInvites, usageLogs, isAdmin, isPrimaryAdmin, onDeleteDocument]);

  const dbCollectionFolders = useMemo<ExplorerFolderNode[]>(() => {
    const cols: ExplorerCollectionName[] = isAdmin
      ? ['updates', 'projects', 'json_files', 'admin_invites', 'usage_logs']
      : ['updates', 'projects', 'json_files'];

    return cols.map((col) => {
      const files = allDbTextFiles.filter((f) => f.collection === col);
      return {
        id: `folder:db/${col}`,
        name: COLLECTION_META[col].label,
        subtitle: COLLECTION_META[col].description,
        typeLabel: 'Pasta (Coleção)',
        kind: 'db-collection',
        targetPath: ['db', col],
        itemCount: files.length,
        totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
        updatedAtLabel: 'Tempo real',
      };
    });
  }, [allDbTextFiles, isAdmin]);

  const dbJsonSubfolders = useMemo<ExplorerFolderNode[]>(() => {
    const map = new Map<string, ExplorerTextFileItem[]>();
    for (const f of allDbTextFiles) {
      if (f.collection !== 'json_files') continue;
      const folder = f.subfolder || 'geral';
      const arr = map.get(folder) || [];
      arr.push(f);
      map.set(folder, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
      .map(([folderName, files]) => ({
        id: `folder:db/json_files/${folderName}`,
        name: folderName,
        subtitle: 'Subpasta lógica em json_files',
        typeLabel: 'Pasta',
        kind: 'db-subfolder',
        targetPath: ['db', 'json_files', folderName],
        itemCount: files.length,
        totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
        updatedAtLabel: '—',
      }));
  }, [allDbTextFiles]);

  // All mounted repository files across all indexed repos (for unified classification & search)
  const allIndexedRepoFiles = useMemo<ExplorerRepoFileItem[]>(() => {
    const list: ExplorerRepoFileItem[] = [];
    for (const repo of repos) {
      const tree = repoTrees[repo.name];
      if (!tree) continue;
      const updatedLabel = formatIsoDatePt(repo.pushedAt);
      const updatedMs = repo.pushedAt ? new Date(repo.pushedAt).getTime() || 0 : 0;

      for (const entry of tree.entries) {
        if (entry.type !== 'blob') continue;
        list.push({
          kind: 'repo-file',
          key: `repo:${repo.name}:${entry.path}`,
          repoName: repo.name,
          branch: tree.branch,
          path: entry.path,
          parentPath: entry.parentPath,
          fileName: entry.name,
          subtitle: `\\\\${GITHUB_ORG_OR_USER}\\${repo.name}${entry.parentPath ? `\\${entry.parentPath.replace(/\//g, '\\')}` : ''}`,
          typeLabel: entry.classification.typeLabel,
          shortBadge: entry.classification.shortBadge,
          classification: entry.classification.classification,
          isTextPreviewable: entry.classification.isTextPreviewable,
          isImagePreviewable: entry.classification.isImagePreviewable,
          sizeBytes: entry.sizeBytes,
          sha: entry.sha,
          rawUrl: buildGitHubRawUrl(repo.name, tree.branch, entry.path),
          htmlUrl: buildGitHubBlobUrl(repo.name, tree.branch, entry.path),
          updatedAtLabel: updatedLabel,
          updatedAtMs: updatedMs,
        });
      }
    }
    return list;
  }, [repos, repoTrees]);

  // System Extensions classified as "Arquivo de aplicação editável" inside sistema > extensões > extensões
  const allSystemAppFiles = useMemo<ExplorerSystemAppFileItem[]>(() => {
    const mergedMap = new Map<
      string,
      {
        extensionId: string;
        name: string;
        description: string;
        category: SiteExtensionCategory;
        enabled: boolean;
        activeTheme: SiteThemeId;
        publicConfig: boolean;
        persistedInFirestore: boolean;
        updatedBy: string;
        createdAt: unknown;
        updatedAt: unknown;
        updatedAtLabel: string;
        updatedAtMs: number;
      }
    >();

    for (const seed of BUILTIN_EXTENSIONS_CATALOG) {
      mergedMap.set(seed.extensionId, {
        extensionId: seed.extensionId,
        name: seed.name,
        description: seed.description,
        category: seed.category,
        enabled: seed.defaultEnabled,
        activeTheme: seed.defaultTheme,
        publicConfig: true,
        persistedInFirestore: false,
        updatedBy: 'system',
        createdAt: null,
        updatedAt: null,
        updatedAtLabel: 'Catálogo padrão',
        updatedAtMs: 0,
      });
    }

    for (const ext of siteExtensions) {
      const id = ext.extensionId || ext.id;
      mergedMap.set(id, {
        extensionId: id,
        name: ext.name,
        description: ext.description,
        category: ext.category,
        enabled: Boolean(ext.enabled),
        activeTheme: VALID_SITE_THEME_IDS.has(ext.activeTheme) ? ext.activeTheme : 'default',
        publicConfig: Boolean(ext.publicConfig),
        persistedInFirestore: true,
        updatedBy: ext.updatedBy,
        createdAt: ext.createdAt,
        updatedAt: ext.updatedAt,
        updatedAtLabel: formatTs(ext.updatedAt || ext.createdAt),
        updatedAtMs: (ext.updatedAt || ext.createdAt)?.toMillis() || 0,
      });
    }

    return Array.from(mergedMap.values()).map((ext) => {
      const raw = serializeFirestoreValue({
        extensionId: ext.extensionId,
        name: ext.name,
        description: ext.description,
        category: ext.category,
        enabled: ext.enabled,
        activeTheme: ext.activeTheme,
        publicConfig: ext.publicConfig,
        updatedBy: ext.updatedBy,
        createdAt: ext.createdAt,
        updatedAt: ext.updatedAt,
      }) as Record<string, unknown>;

      return {
        kind: 'system-app',
        key: `sistema:ext:${ext.extensionId}`,
        extensionId: ext.extensionId,
        fileName: `${ext.extensionId}.app`,
        originalName: ext.name,
        subtitle: `${ext.enabled ? 'Ativa' : 'Inativa'} · ${ext.category}${
          ext.extensionId === 'site-themes' ? ` · Tema: ${ext.activeTheme}` : ''
        }`,
        typeLabel: 'Arquivo de aplicação editável',
        classification: 'app',
        category: ext.category,
        enabled: ext.enabled,
        activeTheme: ext.activeTheme,
        publicConfig: ext.publicConfig,
        description: ext.description,
        persistedInFirestore: ext.persistedInFirestore,
        sizeBytes: computeFirestoreDocBytes('site_extensions', ext.extensionId, raw),
        updatedAtLabel: ext.updatedAtLabel,
        updatedAtMs: ext.updatedAtMs,
        editable: isPrimaryAdmin && Boolean(onSaveSiteExtension),
        rawObject: raw,
      };
    });
  }, [siteExtensions, isPrimaryAdmin, onSaveSiteExtension]);

  const sistemaOuterExtensoesFolder = useMemo<ExplorerFolderNode>(
    () => ({
      id: 'folder:sistema/extensoes',
      name: 'extensões',
      subtitle: 'Pasta principal de extensões dentro de /sistema',
      typeLabel: 'Pasta de Extensões',
      kind: 'system-folder',
      targetPath: ['sistema', 'extensoes'],
      itemCount: 1,
      totalBytes: allSystemAppFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
      updatedAtLabel: 'Sistema OS',
    }),
    [allSystemAppFiles]
  );

  const sistemaInnerExtensoesFolder = useMemo<ExplorerFolderNode>(
    () => ({
      id: 'folder:sistema/extensoes/extensoes',
      name: 'extensões',
      subtitle: 'Pasta das extensões editáveis (/sistema/extensões/extensões)',
      typeLabel: 'Pasta das Extensões',
      kind: 'system-folder',
      targetPath: ['sistema', 'extensoes', 'extensoes'],
      itemCount: allSystemAppFiles.length,
      totalBytes: allSystemAppFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
      updatedAtLabel: 'Tempo real',
    }),
    [allSystemAppFiles]
  );

  // Classification counts for indexed repo files
  const indexedRepoStats = useMemo(() => {
    const counts: Record<RepoFileClassification, number> = {
      folder: 0,
      app: allSystemAppFiles.length,
      text: 0,
      code: 0,
      image: 0,
      document: 0,
      binary: 0,
    };
    const scopeFiles = activeRepoName
      ? allIndexedRepoFiles.filter((f) => f.repoName === activeRepoName)
      : allIndexedRepoFiles;

    for (const f of scopeFiles) {
      counts[f.classification] = (counts[f.classification] || 0) + 1;
    }
    if (activeRepoName && repoTrees[activeRepoName]) {
      counts.folder = repoTrees[activeRepoName].entries.filter((e) => e.type === 'tree').length;
    } else {
      counts.folder = Object.values(repoTrees).reduce(
        (sum, t) => sum + t.entries.filter((e) => e.type === 'tree').length,
        0
      );
    }
    return {
      totalFiles: scopeFiles.length,
      indexedRepoCount: Object.keys(repoTrees).length,
      counts,
    };
  }, [allIndexedRepoFiles, activeRepoName, repoTrees, allSystemAppFiles.length]);

  // Installed Desktop Applications inside /Aplicações
  const allInstalledAppFiles = useMemo<ExplorerInstalledAppFileItem[]>(() => {
    const entries: Array<{
      appId: DesktopInternalAppId;
      fileName: string;
      originalName: string;
      subtitle: string;
      description: string;
    }> = [
      {
        appId: 'word',
        fileName: 'LibreOffice_Writer.app',
        originalName: 'LibreOffice Writer (Texto)',
        subtitle: 'LibreOffice · Processador de texto JSON/DOC/HTML/MD/TXT',
        description:
          'Processador de texto inspirado no LibreOffice Writer com menus, régua, tabelas, estilos, navegador e exportação multipadrão.',
      },
      {
        appId: 'calc',
        fileName: 'LibreOffice_Calc.app',
        originalName: 'LibreOffice Calc (Planilhas)',
        subtitle: 'LibreOffice · Planilha com fórmulas EN/PT-BR e gráficos',
        description:
          'Planilha multi-aba com fórmulas, gráficos de barras, ordenação e exportação CSV/JSON.',
      },
      {
        appId: 'impress',
        fileName: 'LibreOffice_Impress.app',
        originalName: 'LibreOffice Impress (Apresentações)',
        subtitle: 'LibreOffice · Slides com temas e tela cheia',
        description:
          'Editor de apresentações de slides com temas, notas do apresentador e modo tela cheia.',
      },
      {
        appId: 'draw',
        fileName: 'LibreOffice_Draw.app',
        originalName: 'LibreOffice Draw (Vetor)',
        subtitle: 'LibreOffice · Desenho vetorial e fluxogramas SVG',
        description:
          'Editor vetorial SVG com formas geométricas, setas, grade magnética e exportação SVG/JSON.',
      },
      {
        appId: 'math',
        fileName: 'LibreOffice_Math.app',
        originalName: 'LibreOffice Math (Fórmulas)',
        subtitle: 'LibreOffice · Compositor de equações (.tex)',
        description:
          'Editor de equações matemáticas com símbolos, pré-visualização imediata e histórico local.',
      },
      {
        appId: 'paint',
        fileName: 'Editor_de_Imagem_GIMP.app',
        originalName: 'Editor de Imagem (GIMP)',
        subtitle: 'GIMP Studio · Camadas, filtros, JSON/PNG/JPG/WebP/GIF',
        description:
          'Editor gráfico inspirado no GIMP com camadas, modos de mesclagem, filtros interativos e exportação multipadrão.',
      },
      {
        appId: 'sheet',
        fileName: 'Planilha_Updates.app',
        originalName: 'Planilha de Atualizações em Tempo Real',
        subtitle: 'Produtividade · Central de Updates',
        description: 'Planilha colaborativa em tempo real da Central de Updates.',
      },
      {
        appId: 'daily',
        fileName: 'Relatorio_Diario.app',
        originalName: 'Relatório Diário de Atualizações',
        subtitle: 'Produtividade · Boletim Diário',
        description: 'Visualizador diário formatado e exportação PDF.',
      },
      {
        appId: 'ecosystem',
        fileName: 'Ecossistema_UID.app',
        originalName: 'Ecossistema WazzimaGiygg (UID)',
        subtitle: 'Portal · Edições Compartilháveis',
        description: 'Gerenciamento e publicação de páginas institucionais por UID.',
      },
      {
        appId: 'minesweeper',
        fileName: 'Campo_Minado.app',
        originalName: 'Campo Minado',
        subtitle: 'Entretenimento · Clássico OS',
        description: 'Jogo clássico Campo Minado integrado com recordes locais.',
      },
      {
        appId: 'help',
        fileName: 'Central_de_Ajuda_README.app',
        originalName: 'Central de Ajuda & README',
        subtitle: 'Documentação · Guia do Sistema',
        description: 'Manual do Desktop, atalhos e README completo do repositório.',
      },
    ];

    return entries.map((entry) => {
      const rawObject: Record<string, unknown> = {
        appId: entry.appId,
        name: entry.originalName,
        description: entry.description,
        location: '/Aplicações',
        launchUrl: `internal://tab/${entry.appId}`,
      };
      return {
        kind: 'installed-app',
        key: `apps:${entry.appId}`,
        appId: entry.appId,
        fileName: entry.fileName,
        originalName: entry.originalName,
        subtitle: entry.subtitle,
        typeLabel: 'Aplicativo do Sistema (.app)',
        classification: 'app',
        description: entry.description,
        sizeBytes: computeJsonBytes(rawObject),
        updatedAtLabel: 'Sistema OS',
        updatedAtMs: 0,
        rawObject,
      };
    });
  }, []);

  // Root drives ("Este Computador")
  const rootDrives = useMemo<ExplorerFolderNode[]>(() => {
    const dbTotalBytes = allDbTextFiles.reduce((s, f) => s + f.sizeBytes, 0);
    const appsTotalBytes = allInstalledAppFiles.reduce((s, f) => s + f.sizeBytes, 0);
    const sistemaTotalBytes = allSystemAppFiles.reduce((s, f) => s + f.sizeBytes, 0);
    const reposTotalBytes = repos.reduce((s, r) => s + r.sizeKb * 1024, 0);
    return [
      {
        id: 'drive:db',
        name: `Banco Central (${FIREBASE_META.projectId})`,
        subtitle: 'Unidade Local · Coleções Firestore e arquivos de texto JSON',
        typeLabel: 'Unidade Local',
        kind: 'drive-db',
        targetPath: ['db'],
        itemCount: dbCollectionFolders.length,
        totalBytes: dbTotalBytes,
        updatedAtLabel: 'Tempo real',
      },
      {
        id: 'drive:apps',
        name: 'Aplicações',
        subtitle: 'Pasta de Aplicações · Inclui Editor de Texto Formatado (Word · JSON)',
        typeLabel: 'Pasta de Aplicações',
        kind: 'drive-apps',
        targetPath: ['apps'],
        itemCount: allInstalledAppFiles.length,
        totalBytes: appsTotalBytes,
        updatedAtLabel: 'Sistema OS',
      },
      {
        id: 'drive:sistema',
        name: 'sistema',
        subtitle: 'Pasta Principal do Sistema · Contém extensões > extensões (.app editáveis)',
        typeLabel: 'Pasta Principal do Sistema',
        kind: 'drive-sistema',
        targetPath: ['sistema'],
        itemCount: 1,
        totalBytes: sistemaTotalBytes,
        updatedAtLabel: 'Sistema OS',
      },
      {
        id: 'drive:network',
        name: `Ambiente de Rede (${GITHUB_ORG_OR_USER})`,
        subtitle: 'Locais de Rede · Repositórios GitHub e todos os arquivos classificados',
        typeLabel: 'Ambiente de Rede',
        kind: 'drive-network',
        targetPath: ['network'],
        itemCount: repos.length,
        totalBytes: reposTotalBytes,
        updatedAtLabel: repos[0]?.pushedAt ? formatIsoDatePt(repos[0].pushedAt) : 'Rede GitHub',
      },
    ];
  }, [allDbTextFiles, allInstalledAppFiles, allSystemAppFiles, dbCollectionFolders.length, repos]);

  // Network Share nodes for every repository ("Ambiente de Rede")
  const repoNetworkNodes = useMemo<ExplorerFolderNode[]>(() => {
    return repos.map((repo) => {
      const tree = repoTrees[repo.name];
      const blobEntries = tree ? tree.entries.filter((e) => e.type === 'blob') : [];
      const totalBytes = tree
        ? blobEntries.reduce((s, e) => s + e.sizeBytes, 0)
        : repo.sizeKb * 1024;
      const flags: string[] = [];
      if (repo.language) flags.push(repo.language);
      flags.push(`branch: ${repo.defaultBranch}`);
      if (repo.fork) flags.push('fork');
      if (repo.archived) flags.push('arquivado');

      return {
        id: `repo-share:${repo.name}`,
        name: repo.name,
        subtitle: repo.description ? `${repo.description} (${flags.join(' · ')})` : flags.join(' · '),
        typeLabel: 'Ambiente de Rede (Repositório)',
        kind: 'repo-root',
        targetPath: ['network', repo.name],
        repo,
        itemCount: tree ? tree.entries.length : 0,
        totalBytes,
        updatedAtLabel: formatIsoDatePt(repo.pushedAt),
        isIndexed: Boolean(tree),
      };
    });
  }, [repos, repoTrees]);

  // Compute visibleFolders & visibleFiles for currentPath + searchQuery + classificationFilter
  const { visibleFolders, visibleFiles } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let folders: ExplorerFolderNode[] = [];
    let files: ExplorerAnyFileItem[] = [];

    // 1. Root: Este Computador []
    if (currentPath.length === 0) {
      if (q) {
        folders = [
          ...rootDrives,
          sistemaOuterExtensoesFolder,
          sistemaInnerExtensoesFolder,
          ...dbCollectionFolders,
          ...repoNetworkNodes,
        ].filter(
          (fl) => fl.name.toLowerCase().includes(q) || fl.subtitle.toLowerCase().includes(q)
        );
        files = [
          ...allInstalledAppFiles.filter(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              f.description.toLowerCase().includes(q)
          ),
          ...allSystemAppFiles.filter(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              f.description.toLowerCase().includes(q)
          ),
          ...allDbTextFiles.filter(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              f.subtitle.toLowerCase().includes(q)
          ),
          ...allIndexedRepoFiles.filter(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.path.toLowerCase().includes(q) ||
              f.repoName.toLowerCase().includes(q)
          ),
        ];
      } else {
        folders = rootDrives;
        files = [];
      }
    }
    // 1a. Pasta Aplicações ['apps']
    else if (currentPath[0] === 'apps') {
      folders = [];
      if (classificationFilter === 'all' || classificationFilter === 'app') {
        files = allInstalledAppFiles.filter(
          (f) =>
            !q ||
            f.fileName.toLowerCase().includes(q) ||
            f.originalName.toLowerCase().includes(q) ||
            f.description.toLowerCase().includes(q)
        );
      } else {
        files = [];
      }
    }
    // 1b. Sistema drive ['sistema', ...] -> sistema > extensões > extensões > *.app
    else if (currentPath[0] === 'sistema') {
      const matchAppQuery = (f: ExplorerSystemAppFileItem) =>
        !q ||
        f.fileName.toLowerCase().includes(q) ||
        f.originalName.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.typeLabel.toLowerCase().includes(q);

      if (currentPath.length === 1) {
        // Inside /sistema -> shows folder "extensões"
        if (classificationFilter === 'all' || classificationFilter === 'folder') {
          folders = q
            ? [sistemaOuterExtensoesFolder, sistemaInnerExtensoesFolder].filter(
                (fl) =>
                  fl.name.toLowerCase().includes(q) || fl.subtitle.toLowerCase().includes(q)
              )
            : [sistemaOuterExtensoesFolder];
        }
        if (q || classificationFilter === 'app') {
          files = allSystemAppFiles.filter(matchAppQuery);
        }
      } else if (currentPath.length === 2 && currentPath[1] === 'extensoes') {
        // Inside /sistema/extensões -> shows nested folder "extensões"
        if (classificationFilter === 'all' || classificationFilter === 'folder') {
          folders = [sistemaInnerExtensoesFolder].filter(
            (fl) =>
              !q || fl.name.toLowerCase().includes(q) || fl.subtitle.toLowerCase().includes(q)
          );
        }
        if (q || classificationFilter === 'app') {
          files = allSystemAppFiles.filter(matchAppQuery);
        }
      } else {
        // Inside /sistema/extensões/extensões -> lists all extensions as editable .app files
        folders = [];
        if (classificationFilter === 'all' || classificationFilter === 'app') {
          files = allSystemAppFiles.filter(matchAppQuery);
        } else {
          files = [];
        }
      }
    }
    // 2. Local DB Drive ['db', ...]
    else if (currentPath[0] === 'db') {
      if (currentPath.length === 1) {
        if (q) {
          folders = [...dbCollectionFolders, ...dbJsonSubfolders].filter(
            (fl) => fl.name.toLowerCase().includes(q) || fl.subtitle.toLowerCase().includes(q)
          );
          files = allDbTextFiles.filter(
            (f) =>
              f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              f.subtitle.toLowerCase().includes(q) ||
              JSON.stringify(f.rawObject).toLowerCase().includes(q)
          );
        } else {
          folders = dbCollectionFolders;
        }
      } else if (currentPath.length === 2) {
        const col = currentPath[1] as ExplorerCollectionName;
        if (col === 'json_files') {
          folders = q
            ? dbJsonSubfolders.filter((fl) => fl.name.toLowerCase().includes(q))
            : dbJsonSubfolders;
        }
        if (q || col !== 'json_files') {
          files = allDbTextFiles.filter(
            (f) =>
              f.collection === col &&
              (!q ||
                f.fileName.toLowerCase().includes(q) ||
                f.originalName.toLowerCase().includes(q) ||
                f.subtitle.toLowerCase().includes(q) ||
                JSON.stringify(f.rawObject).toLowerCase().includes(q))
          );
        }
      } else {
        const col = currentPath[1] as ExplorerCollectionName;
        const sub = currentPath[2];
        files = allDbTextFiles.filter(
          (f) =>
            f.collection === col &&
            f.subfolder === sub &&
            (!q ||
              f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              JSON.stringify(f.rawObject).toLowerCase().includes(q))
        );
      }
    }
    // 3. Network Neighborhood ['network', ...]
    else if (currentPath[0] === 'network') {
      if (currentPath.length === 1) {
        // Network root
        if (networkViewMode === 'unified-index' || classificationFilter !== 'all') {
          if (classificationFilter === 'folder') {
            folders = repoNetworkNodes.filter(
              (n) => !q || n.name.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)
            );
            // Also include directories of indexed repos when searching
            if (q) {
              for (const repo of repos) {
                const tree = repoTrees[repo.name];
                if (!tree) continue;
                for (const entry of tree.entries) {
                  if (entry.type !== 'tree') continue;
                  if (!entry.path.toLowerCase().includes(q)) continue;
                  folders.push({
                    id: `folder:repo:${repo.name}:${entry.path}`,
                    name: `${repo.name}/${entry.path}`,
                    subtitle: `Pasta em \\\\${GITHUB_ORG_OR_USER}\\${repo.name}`,
                    typeLabel: 'Pasta de Rede',
                    kind: 'repo-dir',
                    targetPath: ['network', repo.name, ...entry.path.split('/')],
                    repo,
                    itemCount: 0,
                    totalBytes: 0,
                    updatedAtLabel: formatIsoDatePt(repo.pushedAt),
                  });
                }
              }
            }
          } else {
            folders =
              classificationFilter === 'all'
                ? repoNetworkNodes.filter(
                    (n) => !q || n.name.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)
                  )
                : [];
            files = allIndexedRepoFiles.filter(
              (f) =>
                (classificationFilter === 'all' || f.classification === classificationFilter) &&
                (!q ||
                  f.fileName.toLowerCase().includes(q) ||
                  f.path.toLowerCase().includes(q) ||
                  f.repoName.toLowerCase().includes(q) ||
                  f.typeLabel.toLowerCase().includes(q))
            );
          }
        } else {
          folders = repoNetworkNodes.filter(
            (n) => !q || n.name.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)
          );
          if (q) {
            files = allIndexedRepoFiles.filter(
              (f) =>
                f.fileName.toLowerCase().includes(q) ||
                f.path.toLowerCase().includes(q) ||
                f.repoName.toLowerCase().includes(q)
            );
          }
        }
      } else {
        // Inside a specific repository ['network', repoName, ...subpath]
        const repoName = currentPath[1];
        const repo = repos.find((r) => r.name === repoName);
        const tree = repoTrees[repoName];
        const subPath = currentPath.slice(2).join('/');

        if (tree) {
          const isFilteringRecursively =
            Boolean(q) || (classificationFilter !== 'all' && classificationFilter !== 'folder');

          const dirEntries = tree.entries.filter((e: GitHubTreeEntry) => {
            if (e.type !== 'tree') return false;
            if (isFilteringRecursively) {
              const inScope = !subPath || e.path.startsWith(`${subPath}/`);
              return inScope && (!q || e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q));
            }
            return e.parentPath === subPath;
          });

          if (classificationFilter === 'all' || classificationFilter === 'folder') {
            folders = dirEntries.map((dir) => {
              const prefix = `${dir.path}/`;
              let childFiles = 0;
              let dirBytes = 0;
              for (const item of tree.entries) {
                if (item.path.startsWith(prefix) && item.type === 'blob') {
                  childFiles += 1;
                  dirBytes += item.sizeBytes;
                }
              }
              return {
                id: `folder:repo:${repoName}:${dir.path}`,
                name: isFilteringRecursively && subPath ? dir.path.slice(subPath.length + 1) : isFilteringRecursively ? dir.path : dir.name,
                subtitle: `\\\\${GITHUB_ORG_OR_USER}\\${repoName}\\${dir.path.replace(/\//g, '\\')}`,
                typeLabel: 'Pasta',
                kind: 'repo-dir' as const,
                targetPath: ['network', repoName, ...dir.path.split('/')],
                repo,
                itemCount: childFiles,
                totalBytes: dirBytes,
                updatedAtLabel: repo ? formatIsoDatePt(repo.pushedAt) : '—',
              };
            });
          }

          if (classificationFilter !== 'folder') {
            files = allIndexedRepoFiles.filter((f) => {
              if (f.repoName !== repoName) return false;
              if (classificationFilter !== 'all' && f.classification !== classificationFilter) {
                return false;
              }
              if (isFilteringRecursively) {
                const inScope = !subPath || f.path.startsWith(`${subPath}/`);
                return (
                  inScope &&
                  (!q ||
                    f.fileName.toLowerCase().includes(q) ||
                    f.path.toLowerCase().includes(q) ||
                    f.typeLabel.toLowerCase().includes(q))
                );
              }
              return f.parentPath === subPath;
            });
          }
        }
      }
    }

    // Apply classification filter for DB files as well
    if (currentPath[0] === 'db') {
      if (classificationFilter === 'folder') {
        files = [];
      } else if (classificationFilter !== 'all' && classificationFilter !== 'text') {
        files = [];
      }
    }

    const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const sortedFiles = [...files].sort((a, b) => {
      if (sortBy === 'sizeDesc') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'dateDesc') return b.updatedAtMs - a.updatedAtMs;
      if (sortBy === 'type') {
        return a.typeLabel.localeCompare(b.typeLabel, 'pt-BR') || a.fileName.localeCompare(b.fileName, 'pt-BR');
      }
      return a.fileName.localeCompare(b.fileName, 'pt-BR');
    });

    return { visibleFolders: sortedFolders, visibleFiles: sortedFiles };
  }, [
    currentPath,
    searchQuery,
    classificationFilter,
    networkViewMode,
    sortBy,
    rootDrives,
    allInstalledAppFiles,
    sistemaOuterExtensoesFolder,
    sistemaInnerExtensoesFolder,
    allSystemAppFiles,
    dbCollectionFolders,
    dbJsonSubfolders,
    allDbTextFiles,
    repoNetworkNodes,
    allIndexedRepoFiles,
    repos,
    repoTrees,
  ]);

  const selectedFile = useMemo(
    () => visibleFiles.find((f) => f.key === selectedItemId) || null,
    [visibleFiles, selectedItemId]
  );

  const selectedFolder = useMemo(
    () => visibleFolders.find((fl) => fl.id === selectedItemId) || null,
    [visibleFolders, selectedItemId]
  );

  // Sync editable application draft whenever opening a .app file
  useEffect(() => {
    if (notepadFile && notepadFile.kind === 'system-app') {
      const initialDraft: EditableSiteExtensionPayload = {
        extensionId: notepadFile.extensionId,
        name: notepadFile.originalName,
        description: notepadFile.description,
        category: notepadFile.category,
        enabled: notepadFile.enabled,
        activeTheme: notepadFile.activeTheme,
        publicConfig: true,
      };
      setAppDraft(initialDraft);
      setAppRawJson(JSON.stringify(initialDraft, null, 2));
      setAppEditorTab('form');
      setAppEditorError(null);
      setAppEditorSavedMsg(null);
    } else {
      setAppDraft(null);
      setAppRawJson('');
      setAppEditorError(null);
      setAppEditorSavedMsg(null);
    }
  }, [notepadFile]);

  // Auto-load content for preview when selecting a repo file
  useEffect(() => {
    if (showPreviewPane && selectedFile && selectedFile.kind === 'repo-file') {
      void loadRepoFileContent(selectedFile);
    }
  }, [showPreviewPane, selectedFile, loadRepoFileContent]);

  // Also ensure content loads when opening Bloco de Notas
  useEffect(() => {
    if (notepadFile && notepadFile.kind === 'repo-file') {
      void loadRepoFileContent(notepadFile);
    }
  }, [notepadFile, loadRepoFileContent]);

  const handleSaveEditableSystemApp = async () => {
    if (!notepadFile || notepadFile.kind !== 'system-app' || !appDraft) return;
    if (!onSaveSiteExtension) {
      setAppEditorError('Manipulador de salvamento indisponível.');
      return;
    }

    let candidate: EditableSiteExtensionPayload = appDraft;
    if (appEditorTab === 'raw') {
      try {
        const parsed = JSON.parse(appRawJson) as Record<string, unknown>;
        const rawCategory = String(parsed.category || appDraft.category);
        const validCategory: SiteExtensionCategory =
          rawCategory === 'themes' ||
          rawCategory === 'security' ||
          rawCategory === 'mobile' ||
          rawCategory === 'system'
            ? rawCategory
            : 'system';
        const rawTheme = String(parsed.activeTheme || 'default') as SiteThemeId;
        if (!VALID_SITE_THEME_IDS.has(rawTheme)) {
          setAppEditorError(
            `Tema inválido ("${rawTheme}"). Use um dos temas oficiais do catálogo.`
          );
          return;
        }
        candidate = {
          extensionId: notepadFile.extensionId,
          name: String(parsed.name || ''),
          description: String(parsed.description || ''),
          category: validCategory,
          enabled: Boolean(parsed.enabled),
          activeTheme: rawTheme,
          publicConfig: true,
        };
      } catch {
        setAppEditorError('JSON inválido no código da aplicação. Corrija a sintaxe antes de salvar.');
        return;
      }
    }

    const trimmedName = candidate.name.trim();
    const trimmedDesc = candidate.description.trim();
    if (trimmedName.length < 1 || trimmedName.length > BLUEPRINT_LIMITS.EXTENSION_NAME_MAX) {
      setAppEditorError(
        `O nome da aplicação deve ter entre 1 e ${BLUEPRINT_LIMITS.EXTENSION_NAME_MAX} caracteres.`
      );
      return;
    }
    if (trimmedDesc.length > BLUEPRINT_LIMITS.EXTENSION_DESC_MAX) {
      setAppEditorError(
        `A descrição não pode ultrapassar ${BLUEPRINT_LIMITS.EXTENSION_DESC_MAX} caracteres.`
      );
      return;
    }

    setSavingAppFile(true);
    setAppEditorError(null);
    setAppEditorSavedMsg(null);
    try {
      const cleanPayload: EditableSiteExtensionPayload = {
        ...candidate,
        name: trimmedName,
        description: trimmedDesc,
        publicConfig: true,
      };
      await onSaveSiteExtension(cleanPayload);
      setAppDraft(cleanPayload);
      setAppRawJson(JSON.stringify(cleanPayload, null, 2));
      setAppEditorSavedMsg('Aplicação atualizada no Firestore em tempo real.');
    } catch (err) {
      setAppEditorError(
        err instanceof Error ? err.message : 'Erro ao gravar arquivo de aplicação.'
      );
    } finally {
      setSavingAppFile(false);
    }
  };

  const getFileTextPayload = (file: ExplorerAnyFileItem): string | null => {
    if (file.kind === 'db' || file.kind === 'system-app' || file.kind === 'installed-app') {
      return JSON.stringify(file.rawObject, null, 2);
    }
    return repoFileContents[file.key]?.textContent ?? null;
  };

  const tryOpenDbFileInWordEditor = (file: ExplorerAnyFileItem): boolean => {
    if (!onOpenWordEditor || file.kind !== 'db' || file.collection !== 'json_files') {
      return false;
    }
    const payload = file.rawObject.payload;
    if (!isWazzimaWordPayload(payload) && file.subfolder !== 'documentos-word') {
      return false;
    }
    const parsed = parseImportedWordJson(payload ?? file.rawObject, file.originalName);
    if (!parsed.ok) return false;
    onOpenWordEditor(parsed.doc);
    return true;
  };

  const tryOpenDbFileInPaintEditor = (file: ExplorerAnyFileItem): boolean => {
    if (!onOpenPaintEditor || file.kind !== 'db' || file.collection !== 'json_files') {
      return false;
    }
    const payload = file.rawObject.payload;
    if (!isWazzimaPaintPayload(payload) && file.subfolder !== 'modelos-paint') {
      return false;
    }
    const parsed = parseImportedPaintJson(payload ?? file.rawObject, file.originalName);
    if (!parsed.ok) return false;
    onOpenPaintEditor(parsed.project);
    return true;
  };

  const openExplorerFile = (file: ExplorerAnyFileItem) => {
    if (file.kind === 'installed-app') {
      if (file.appId === 'word' && onOpenWordEditor) {
        onOpenWordEditor(undefined);
        return;
      }
      if (file.appId === 'paint' && onOpenPaintEditor) {
        onOpenPaintEditor(undefined);
        return;
      }
      if (onOpenDesktopApp) {
        onOpenDesktopApp(file.appId);
        return;
      }
    }
    setNotepadFile(file);
  };

  const handleDownloadFile = async (
    file: ExplorerAnyFileItem,
    extOverride?: 'txt' | 'json' | 'app'
  ) => {
    if (file.kind === 'db' || file.kind === 'system-app' || file.kind === 'installed-app') {
      const defaultExt =
        file.kind === 'system-app' || file.kind === 'installed-app' ? 'app' : 'txt';
      const ext = extOverride || defaultExt;
      const content = JSON.stringify(file.rawObject, null, 2);
      const mime =
        ext === 'json'
          ? 'application/json;charset=utf-8;'
          : 'text/plain;charset=utf-8;';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = file.fileName.replace(/\.(txt|app)$/i, '');
      a.download = `${baseName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    const loaded = repoFileContents[file.key];
    if (loaded?.textContent !== null && loaded?.textContent !== undefined) {
      const blob = new Blob([loaded.textContent], { type: 'text/plain;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = extOverride === 'txt' && !file.fileName.endsWith('.txt') ? `${file.fileName}.txt` : file.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    try {
      const res = await fetch(file.rawUrl);
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch {
      // Ignore download failures
    }
  };

  const handleCopyContent = async (file: ExplorerAnyFileItem) => {
    const payload = getFileTextPayload(file);
    if (payload === null) {
      if (file.kind === 'repo-file') {
        try {
          await navigator.clipboard.writeText(file.rawUrl);
          setCopiedKey(file.key);
          window.setTimeout(() => setCopiedKey((prev) => (prev === file.key ? null : prev)), 1500);
        } catch {
          // Ignore clipboard error
        }
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedKey(file.key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === file.key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleExecuteDelete = async (file: ExplorerTextFileItem) => {
    if (!onDeleteDocument) return;
    setDeletingKey(file.key);
    try {
      await onDeleteDocument(file.collection, file.id);
      if (selectedItemId === file.key) setSelectedItemId(null);
      if (notepadFile?.key === file.key) setNotepadFile(null);
      setConfirmDeleteFile(null);
    } finally {
      setDeletingKey(null);
    }
  };

  const openFolderNode = (folder: ExplorerFolderNode) => {
    navigateTo(folder.targetPath);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenTopMenu(null);
        setExplorerContextMenu(null);
        setItemPropertiesModal(null);
        setExplorerHelpModalMode(null);
      }
    };
    const handleMouseDownOutside = (e: MouseEvent) => {
      if (
        openTopMenu &&
        topMenuBarRef.current &&
        !topMenuBarRef.current.contains(e.target as Node)
      ) {
        setOpenTopMenu(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDownOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDownOutside);
    };
  }, [openTopMenu]);

  const currentLocationPathLabel =
    currentPath.length === 0 ? 'Este Computador' : `/${currentPath.join('/')}`;

  const handleCopyCurrentPath = async () => {
    try {
      await navigator.clipboard.writeText(currentLocationPathLabel);
      setPathCopiedNotice(true);
      window.setTimeout(() => setPathCopiedNotice(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const openCurrentSelectionProperties = () => {
    if (selectedFile) {
      const rows: Array<{ label: string; value: string; mono?: boolean }> = [
        { label: 'Nome do arquivo', value: selectedFile.fileName, mono: true },
        { label: 'Tipo / Classificação', value: selectedFile.typeLabel },
        { label: 'Tamanho', value: formatBytes(selectedFile.sizeBytes), mono: true },
        { label: 'Atualizado em', value: selectedFile.updatedAtLabel },
      ];
      if (selectedFile.kind === 'installed-app') {
        rows.push(
          { label: 'Pasta', value: '/Aplicações', mono: true },
          { label: 'ID do aplicativo', value: selectedFile.appId, mono: true },
          { label: 'Descrição', value: selectedFile.description }
        );
      } else if (selectedFile.kind === 'system-app') {
        rows.push(
          { label: 'Caminho do sistema', value: '/sistema/extensões/extensões', mono: true },
          { label: 'ID da extensão', value: selectedFile.extensionId, mono: true },
          { label: 'Categoria', value: selectedFile.category },
          { label: 'Estado', value: selectedFile.enabled ? 'Ativa' : 'Inativa' },
          { label: 'Tema associado', value: selectedFile.activeTheme, mono: true },
          { label: 'Descrição', value: selectedFile.description }
        );
      } else if (selectedFile.kind === 'db') {
        rows.push(
          {
            label: 'Coleção Firestore',
            value: `/${selectedFile.collection}${selectedFile.subfolder ? `/${selectedFile.subfolder}` : ''}`,
            mono: true,
          },
          { label: 'ID do documento', value: selectedFile.id, mono: true },
          { label: 'Nome original', value: selectedFile.originalName },
          { label: 'Payload JSON', value: formatBytes(selectedFile.payloadBytes), mono: true }
        );
      } else {
        rows.push(
          { label: 'Repositório', value: `${GITHUB_ORG_OR_USER}/${selectedFile.repoName}`, mono: true },
          { label: 'Branch', value: selectedFile.branch, mono: true },
          { label: 'Caminho no repositório', value: selectedFile.path, mono: true },
          { label: 'SHA do objeto', value: selectedFile.sha, mono: true }
        );
      }
      setItemPropertiesModal({
        title: `Propriedades de ${selectedFile.fileName}`,
        subtitle: selectedFile.typeLabel,
        rows,
      });
      return;
    }

    if (selectedFolder) {
      if (
        selectedFolder.kind === 'drive-sistema' ||
        selectedFolder.targetPath[0] === 'sistema'
      ) {
        setSistemaPropertiesOpen(true);
        return;
      }
      const rows: Array<{ label: string; value: string; mono?: boolean }> = [
        { label: 'Nome da pasta', value: selectedFolder.name, mono: true },
        { label: 'Tipo', value: selectedFolder.typeLabel },
        { label: 'Caminho', value: `/${selectedFolder.targetPath.join('/')}`, mono: true },
        { label: 'Itens contidos', value: String(selectedFolder.itemCount), mono: true },
        { label: 'Tamanho total', value: formatBytes(selectedFolder.totalBytes), mono: true },
        { label: 'Atualizado em', value: selectedFolder.updatedAtLabel },
        { label: 'Descrição', value: selectedFolder.subtitle },
      ];
      if (selectedFolder.repo) {
        rows.push(
          { label: 'Branch padrão', value: selectedFolder.repo.defaultBranch, mono: true },
          {
            label: 'Linguagem principal',
            value: selectedFolder.repo.language || 'Não informada',
          }
        );
      }
      setItemPropertiesModal({
        title: `Propriedades de ${selectedFolder.name}`,
        subtitle: selectedFolder.typeLabel,
        rows,
      });
      return;
    }

    if (currentPath[0] === 'sistema') {
      setSistemaPropertiesOpen(true);
      return;
    }

    openFolderSummaryInfo();
  };

  const openFolderSummaryInfo = () => {
    const folderBytes = visibleFolders.reduce((sum, f) => sum + f.totalBytes, 0);
    const filesBytes = visibleFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
    const scopeLabel =
      currentPath.length === 0
        ? 'Este Computador (Banco Central, Aplicações, Sistema e Rede)'
        : currentPath[0] === 'db'
        ? 'Banco Central (Firestore)'
        : currentPath[0] === 'apps'
        ? 'Pasta de Aplicações (/Aplicações)'
        : currentPath[0] === 'sistema'
        ? 'Sistema OS (/sistema)'
        : 'Ambiente de Rede (GitHub)';
    setItemPropertiesModal({
      title: `Informações de ${currentLocationPathLabel}`,
      subtitle: scopeLabel,
      rows: [
        { label: 'Local atual', value: currentLocationPathLabel, mono: true },
        { label: 'Escopo', value: scopeLabel },
        { label: 'Subpastas / locais visíveis', value: String(visibleFolders.length), mono: true },
        { label: 'Arquivos visíveis', value: String(visibleFiles.length), mono: true },
        {
          label: 'Tamanho acumulado (visível)',
          value: formatBytes(folderBytes + filesBytes),
          mono: true,
        },
        { label: 'Filtro de classificação', value: classificationFilter },
        { label: 'Modo de exibição', value: viewMode === 'details' ? 'Detalhes' : 'Ícones' },
        {
          label: 'Tema ativo',
          value: `${getSiteThemeDefinition(activeThemeId).name} (${activeThemeId})`,
        },
      ],
    });
  };

  // Top-level directories for the expanded repository in the left sidebar tree
  const activeRepoTopDirs = useMemo<GitHubTreeEntry[]>(() => {
    if (!activeRepoName || !repoTrees[activeRepoName]) return [];
    return repoTrees[activeRepoName].entries
      .filter((e) => e.type === 'tree' && e.parentPath === '')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [activeRepoName, repoTrees]);

  const activeRepoTreeError = activeRepoName ? repoTreeErrors[activeRepoName] || null : null;
  const isMountingActiveRepo = Boolean(activeRepoName && loadingRepoTreeName === activeRepoName);

  const selectedRepoFileLoaded =
    selectedFile?.kind === 'repo-file' ? repoFileContents[selectedFile.key] || null : null;
  const notepadRepoFileLoaded =
    notepadFile?.kind === 'repo-file' ? repoFileContents[notepadFile.key] || null : null;

  const activeGithubHref =
    selectedFile?.kind === 'repo-file'
      ? selectedFile.htmlUrl
      : selectedFolder?.repo
      ? selectedFolder.repo.htmlUrl
      : activeRepoSummary
      ? activeRepoSummary.htmlUrl
      : null;

  const handleRefreshCurrentLocation = () => {
    if (activeRepoSummary) {
      void mountRepositoryTree(activeRepoSummary, true);
    } else {
      void loadReposList(true);
    }
  };

  return (
    <div
      onClick={() => {
        setExplorerContextMenu(null);
        setOpenTopMenu(null);
      }}
      className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[560px] relative select-none"
    >
      {/* Windows-style Top Header Sliding Menu Bar (Arquivo, Editar, Exibir, Informações, Ajuda) */}
      <div
        ref={topMenuBarRef}
        role="menubar"
        aria-label="Menu do Explorador de Arquivos"
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-100/95 border-b border-slate-200 px-2 py-1 flex items-center justify-between gap-2 rounded-t-xl relative z-30"
      >
        <div className="flex items-center gap-0.5 flex-wrap">
          {/* Menu: Arquivo */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openTopMenu === 'arquivo'}
              onClick={() => setOpenTopMenu((prev) => (prev === 'arquivo' ? null : 'arquivo'))}
              onMouseEnter={() => {
                if (openTopMenu !== null && openTopMenu !== 'arquivo') {
                  setOpenTopMenu('arquivo');
                }
              }}
              className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                openTopMenu === 'arquivo'
                  ? 'bg-sky-700 text-white font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/80 font-medium'
              }`}
            >
              Arquivo
            </button>

            {openTopMenu === 'arquivo' && (
              <div
                role="menu"
                className="explorer-menu-slide absolute left-0 top-full mt-0.5 z-[85] w-72 bg-white border border-slate-300 rounded-md shadow-xl py-1 text-xs text-slate-800"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!selectedFolder && !selectedFile}
                  onClick={() => {
                    if (selectedFolder) {
                      openFolderNode(selectedFolder);
                    } else if (selectedFile) {
                      openExplorerFile(selectedFile);
                    }
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Abrir item selecionado</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Enter</span>
                </button>

                {isAdmin && onOpenJsonUpload && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenJsonUpload();
                      setOpenTopMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Novo arquivo de texto...</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleRefreshCurrentLocation();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>Atualizar pasta / rede</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">F5</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={!selectedFile}
                  onClick={() => {
                    if (selectedFile) {
                      void handleDownloadFile(selectedFile);
                    }
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Baixar arquivo selecionado</span>
                </button>

                {activeGithubHref ? (
                  <a
                    href={activeGithubHref}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    role="menuitem"
                    onClick={() => setOpenTopMenu(null)}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 no-underline text-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>Abrir no GitHub</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left opacity-40 cursor-not-allowed"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Abrir no GitHub</span>
                  </button>
                )}

                {selectedFile?.kind === 'db' && selectedFile.deletable && (
                  <>
                    <div className="my-1 border-t border-slate-200" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setConfirmDeleteFile(selectedFile);
                        setOpenTopMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Excluir arquivo...</span>
                    </button>
                  </>
                )}

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    openCurrentSelectionProperties();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 font-medium cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span>Propriedades</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Alt+Enter</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    navigateTo([]);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Ir para Este Computador</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    navigateTo(['apps']);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 text-[#185abd] shrink-0" />
                  <span>Ir para Aplicações</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    navigateTo(['sistema', 'extensoes', 'extensoes']);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>Ir para /sistema/extensões/extensões</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    navigateTo(['network']);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <Network className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Ir para Ambiente de Rede</span>
                </button>
              </div>
            )}
          </div>

          {/* Menu: Editar */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openTopMenu === 'editar'}
              onClick={() => setOpenTopMenu((prev) => (prev === 'editar' ? null : 'editar'))}
              onMouseEnter={() => {
                if (openTopMenu !== null && openTopMenu !== 'editar') {
                  setOpenTopMenu('editar');
                }
              }}
              className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                openTopMenu === 'editar'
                  ? 'bg-sky-700 text-white font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/80 font-medium'
              }`}
            >
              Editar
            </button>

            {openTopMenu === 'editar' && (
              <div
                role="menu"
                className="explorer-menu-slide absolute left-0 top-full mt-0.5 z-[85] w-72 bg-white border border-slate-300 rounded-md shadow-xl py-1 text-xs text-slate-800"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={selectedFile?.kind !== 'system-app'}
                  onClick={() => {
                    if (selectedFile?.kind === 'system-app') {
                      setNotepadFile(selectedFile);
                    }
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-indigo-50 hover:text-indigo-950 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>Editar aplicação selecionada (.app)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={!selectedFile}
                  onClick={() => {
                    if (selectedFile) {
                      void handleCopyContent(selectedFile);
                    }
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Copy className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Copiar conteúdo / URL</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Ctrl+C</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void handleCopyCurrentPath();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Copiar caminho atual</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={visibleFolders.length === 0 && visibleFiles.length === 0}
                  onClick={() => {
                    if (visibleFolders.length > 0) {
                      setSelectedItemId(visibleFolders[0].id);
                    } else if (visibleFiles.length > 0) {
                      setSelectedItemId(visibleFiles[0].key);
                    }
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Selecionar primeiro item</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={selectedItemId === null}
                  onClick={() => {
                    setSelectedItemId(null);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Desmarcar seleção</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenTopMenu(null);
                    window.setTimeout(() => searchInputRef.current?.focus(), 20);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Pesquisar nesta pasta</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Ctrl+F</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={!searchQuery && classificationFilter === 'all'}
                  onClick={() => {
                    setSearchQuery('');
                    setClassificationFilter('all');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Limpar busca e filtros</span>
                </button>
              </div>
            )}
          </div>

          {/* Menu: Exibir */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openTopMenu === 'exibir'}
              onClick={() => setOpenTopMenu((prev) => (prev === 'exibir' ? null : 'exibir'))}
              onMouseEnter={() => {
                if (openTopMenu !== null && openTopMenu !== 'exibir') {
                  setOpenTopMenu('exibir');
                }
              }}
              className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                openTopMenu === 'exibir'
                  ? 'bg-sky-700 text-white font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/80 font-medium'
              }`}
            >
              Exibir
            </button>

            {openTopMenu === 'exibir' && (
              <div
                role="menu"
                className="explorer-menu-slide absolute left-0 top-full mt-0.5 z-[85] w-68 bg-white border border-slate-300 rounded-md shadow-xl py-1 text-xs text-slate-800"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setViewMode('grid');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Ícones grandes</span>
                  </span>
                  {viewMode === 'grid' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setViewMode('details');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Detalhes</span>
                  </span>
                  {viewMode === 'details' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowPreviewPane((v) => !v);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Eye className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Painel de visualização</span>
                  </span>
                  {showPreviewPane && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    navigateTo(['network']);
                    void handleIndexAllRepositories();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <FolderGit2 className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Índice Unificado (Repositórios)</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSortBy('name');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <span>Ordenar por Nome</span>
                  {sortBy === 'name' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSortBy('type');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <span>Ordenar por Classificação / Tipo</span>
                  {sortBy === 'type' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSortBy('sizeDesc');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <span>Ordenar por Maior tamanho</span>
                  {sortBy === 'sizeDesc' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSortBy('dateDesc');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <span>Ordenar por Mais recente</span>
                  {sortBy === 'dateDesc' && <Check className="w-3.5 h-3.5 text-sky-700 shrink-0" />}
                </button>
              </div>
            )}
          </div>

          {/* Menu: Informações */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openTopMenu === 'informacoes'}
              onClick={() =>
                setOpenTopMenu((prev) => (prev === 'informacoes' ? null : 'informacoes'))
              }
              onMouseEnter={() => {
                if (openTopMenu !== null && openTopMenu !== 'informacoes') {
                  setOpenTopMenu('informacoes');
                }
              }}
              className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                openTopMenu === 'informacoes'
                  ? 'bg-sky-700 text-white font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/80 font-medium'
              }`}
            >
              Informações
            </button>

            {openTopMenu === 'informacoes' && (
              <div
                role="menu"
                className="explorer-menu-slide absolute left-0 top-full mt-0.5 z-[85] w-72 bg-white border border-slate-300 rounded-md shadow-xl py-1 text-xs text-slate-800"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    openCurrentSelectionProperties();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 font-medium cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Propriedades da seleção / pasta</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSistemaPropertiesOpen(true);
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-indigo-50 hover:text-indigo-950 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>Propriedades de /sistema (Ecossistema)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    openFolderSummaryInfo();
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Resumo da pasta atual</span>
                </button>

                {(onOpenDatabasePanel || onOpenEcosystemApp) && (
                  <div className="my-1 border-t border-slate-200" />
                )}

                {onOpenDatabasePanel && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenDatabasePanel();
                      setOpenTopMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Cotas &amp; JSON Firestore</span>
                  </button>
                )}

                {onOpenEcosystemApp && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenEcosystemApp();
                      setOpenTopMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>Abrir Ecossistema (UID)</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Menu: Ajuda */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openTopMenu === 'ajuda'}
              onClick={() => setOpenTopMenu((prev) => (prev === 'ajuda' ? null : 'ajuda'))}
              onMouseEnter={() => {
                if (openTopMenu !== null && openTopMenu !== 'ajuda') {
                  setOpenTopMenu('ajuda');
                }
              }}
              className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                openTopMenu === 'ajuda'
                  ? 'bg-sky-700 text-white font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/80 font-medium'
              }`}
            >
              Ajuda
            </button>

            {openTopMenu === 'ajuda' && (
              <div
                role="menu"
                className="explorer-menu-slide absolute left-0 top-full mt-0.5 z-[85] w-68 bg-white border border-slate-300 rounded-md shadow-xl py-1 text-xs text-slate-800"
              >
                {onOpenHelpApp && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenHelpApp();
                      setOpenTopMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 font-medium cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                    <span>Central de Ajuda &amp; README</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExplorerHelpModalMode('guide');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-sky-50 hover:text-sky-950 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                  <span>Guia do Explorador de Arquivos</span>
                </button>

                <div className="my-1 border-t border-slate-200" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExplorerHelpModalMode('about');
                    setOpenTopMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-100 cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Sobre o Explorador WazzimaGiygg</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <span className="hidden md:inline text-[11px] font-mono text-slate-500 truncate max-w-[260px] pr-1">
          {pathCopiedNotice ? 'Caminho copiado' : currentLocationPathLabel}
        </span>
      </div>

      {/* OS Top Toolbar: Navigation + Address Bar + Search */}
      <div className="bg-slate-50 border-b border-slate-200 px-3 py-2.5 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={handleBack}
            title="Voltar"
            aria-label="Voltar"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={handleForward}
            title="Avançar"
            aria-label="Avançar"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGoUp}
            onClick={handleUp}
            title="Pasta acima"
            aria-label="Subir um nível"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeRepoSummary) {
                void mountRepositoryTree(activeRepoSummary, true);
              } else {
                void loadReposList(true);
              }
            }}
            title="Atualizar pasta / rede"
            aria-label="Atualizar"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                reposLoading || isMountingActiveRepo ? 'animate-spin text-sky-700' : ''
              }`}
            />
          </button>
        </div>

        {/* OS Address / Breadcrumb Bar */}
        <div className="flex-1 min-w-[220px] h-8 px-2.5 bg-white border border-slate-300 rounded-lg flex items-center gap-1 overflow-x-auto text-xs">
          {currentPath[0] === 'network' ? (
            <Network className="w-3.5 h-3.5 text-sky-700 shrink-0 mr-1" />
          ) : currentPath[0] === 'db' ? (
            <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0 mr-1" />
          ) : currentPath[0] === 'apps' ? (
            <AppWindow className="w-3.5 h-3.5 text-[#185abd] shrink-0 mr-1" />
          ) : currentPath[0] === 'sistema' ? (
            <Cpu className="w-3.5 h-3.5 text-indigo-700 shrink-0 mr-1" />
          ) : (
            <Monitor className="w-3.5 h-3.5 text-slate-700 shrink-0 mr-1" />
          )}
          <button
            type="button"
            onClick={() => navigateTo([])}
            className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-medium text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Este Computador
          </button>
          {currentPath.map((seg, idx) => {
            const label =
              idx === 0 && seg === 'db'
                ? 'Banco Central'
                : idx === 0 && seg === 'apps'
                ? 'Aplicações'
                : idx === 0 && seg === 'network'
                ? `Ambiente de Rede (${GITHUB_ORG_OR_USER})`
                : idx === 0 && seg === 'sistema'
                ? 'sistema'
                : currentPath[0] === 'sistema' && seg === 'extensoes'
                ? 'extensões'
                : seg;
            return (
              <React.Fragment key={`bc-${seg}-${idx}`}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => navigateTo(currentPath.slice(0, idx + 1))}
                  className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-mono text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {label}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isNetworkScope
                ? 'Pesquisar repositórios e arquivos...'
                : 'Pesquisar pastas e arquivos...'
            }
            className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>
      </div>

      {/* Secondary Command Ribbon */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {currentPath[0] === 'network' ? (
            <>
              {currentPath.length === 1 && (
                <>
                  <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setNetworkViewMode('shares')}
                      className={`h-8 px-2.5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        networkViewMode === 'shares'
                          ? 'bg-sky-50 text-sky-900 font-semibold'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Server className="w-3.5 h-3.5" />
                      <span>Repositórios ({repos.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleIndexAllRepositories()}
                      className={`h-8 px-2.5 inline-flex items-center gap-1.5 border-l border-slate-200 whitespace-nowrap shrink-0 cursor-pointer ${
                        networkViewMode === 'unified-index'
                          ? 'bg-sky-50 text-sky-900 font-semibold'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <FolderGit2 className="w-3.5 h-3.5" />
                      <span>
                        Índice Unificado ({indexedRepoStats.totalFiles} arq.)
                      </span>
                    </button>
                  </div>

                  {indexingAllProgress && (
                    <span className="text-[11px] font-mono text-sky-800 tabular-nums whitespace-nowrap">
                      Indexando {indexingAllProgress.current}/{indexingAllProgress.total}:{' '}
                      {indexingAllProgress.repoName}...
                    </span>
                  )}
                </>
              )}

              {activeRepoSummary && (
                <a
                  href={activeRepoSummary.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  referrerPolicy="no-referrer"
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-700" />
                  <span>GitHub ({activeRepoSummary.defaultBranch})</span>
                </a>
              )}
            </>
          ) : (
            <>
              {isAdmin && onOpenJsonUpload && (
                <button
                  type="button"
                  onClick={onOpenJsonUpload}
                  className="inline-flex items-center gap-1.5 h-8 px-3 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Arquivo de Texto</span>
                </button>
              )}
              {onOpenDatabasePanel && (
                <button
                  type="button"
                  onClick={onOpenDatabasePanel}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Cotas &amp; JSON Firestore</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'name' | 'sizeDesc' | 'dateDesc' | 'type')
            }
            aria-label="Ordenar arquivos"
            className="h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="name">Ordenar: Nome</option>
            <option value="type">Ordenar: Classificação / Tipo</option>
            <option value="sizeDesc">Ordenar: Maior tamanho</option>
            <option value="dateDesc">Ordenar: Mais recente</option>
          </select>

          <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Ícones grandes"
              className={`h-8 px-2.5 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-sky-50 text-sky-900 font-semibold'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ícones</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('details')}
              title="Lista detalhada"
              className={`h-8 px-2.5 inline-flex items-center gap-1 border-l border-slate-200 whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'details'
                  ? 'bg-sky-50 text-sky-900 font-semibold'
                  : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Detalhes</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPreviewPane((v) => !v)}
            title="Painel de visualização"
            className={`h-8 px-2.5 inline-flex items-center gap-1.5 border rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              showPreviewPane
                ? 'bg-sky-50 border-sky-200 text-sky-900 font-medium'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Visualização</span>
          </button>
        </div>
      </div>

      {/* Classification Filter Strip (when inside Network Neighborhood or Sistema) */}
      {(isNetworkScope || currentPath[0] === 'sistema') && (
        <div className="bg-slate-50/70 border-b border-slate-200 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-500 font-medium mr-1">Classificação:</span>
            {CLASSIFICATION_FILTERS.filter((cf) =>
              currentPath[0] === 'sistema'
                ? cf.id === 'all' || cf.id === 'folder' || cf.id === 'app'
                : cf.id !== 'app'
            ).map((cf) => {
              const isActive = classificationFilter === cf.id;
              const count =
                currentPath[0] === 'sistema'
                  ? cf.id === 'all'
                    ? allSystemAppFiles.length
                    : cf.id === 'app'
                    ? allSystemAppFiles.length
                    : 2
                  : cf.id === 'all'
                  ? indexedRepoStats.totalFiles
                  : indexedRepoStats.counts[cf.id as RepoFileClassification] || 0;
              return (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => {
                    setClassificationFilter(cf.id);
                    if (
                      isNetworkScope &&
                      currentPath.length === 1 &&
                      cf.id !== 'all' &&
                      cf.id !== 'folder' &&
                      Object.keys(repoTrees).length === 0
                    ) {
                      void handleIndexAllRepositories();
                    }
                  }}
                  className={`px-2 py-1 rounded border text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900 font-semibold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cf.label}
                  {count > 0 && (
                    <span className="ml-1 font-mono tabular-nums opacity-75">({count})</span>
                  )}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-slate-500 tabular-nums">
            {currentPath[0] === 'sistema'
              ? `${allSystemAppFiles.length} aplicação(ões) editável(eis) em /sistema/extensões/extensões`
              : `${indexedRepoStats.indexedRepoCount}/${repos.length} repo(s) indexado(s)${
                  rateLimit.coreRemaining !== null
                    ? ` · API GitHub: ${rateLimit.coreRemaining}/${rateLimit.coreLimit}`
                    : ''
                }`}
          </span>
        </div>
      )}

      {/* Main 3-Pane Explorer Area */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[390px] max-h-[540px]">
        {/* Left Navigation Tree (Este Computador: Banco Central + sistema + Ambiente de Rede) */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-2.5 overflow-y-auto space-y-2">
          <div>
            <button
              type="button"
              onClick={() => navigateTo([])}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                currentPath.length === 0
                  ? 'bg-slate-200 text-slate-950 font-semibold'
                  : 'text-slate-800 hover:bg-slate-200/60 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Monitor className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span className="truncate">Este Computador</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">4</span>
            </button>
          </div>

          {/* Drive 0: Aplicações */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => navigateTo(['apps'])}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                currentPath[0] === 'apps'
                  ? 'bg-sky-100 text-sky-950 font-semibold'
                  : 'text-slate-700 hover:bg-slate-200/60 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <AppWindow className="w-3.5 h-3.5 text-[#185abd] shrink-0" />
                <span className="truncate">Aplicações</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {allInstalledAppFiles.length}
              </span>
            </button>
          </div>

          {/* Drive 1: Banco Central */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => navigateTo(['db'])}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                currentPath[0] === 'db' && currentPath.length === 1
                  ? 'bg-emerald-100 text-emerald-950 font-semibold'
                  : 'text-slate-700 hover:bg-slate-200/60 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <HardDrive className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">Banco Central</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {dbCollectionFolders.length}
              </span>
            </button>

            <div className="pl-3 space-y-0.5">
              {dbCollectionFolders.map((folder) => {
                const col = folder.targetPath[1];
                const isSelected =
                  currentPath[0] === 'db' && currentPath[1] === col && currentPath.length === 2;
                return (
                  <div key={folder.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => openFolderNode(folder)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                        isSelected
                          ? 'bg-sky-100 text-sky-950 font-semibold'
                          : 'text-slate-700 hover:bg-slate-200/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {currentPath[0] === 'db' && currentPath[1] === col ? (
                          <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        ) : (
                          <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                        <span className="font-mono truncate">{folder.name}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {folder.itemCount}
                      </span>
                    </button>

                    {col === 'json_files' && dbJsonSubfolders.length > 0 && (
                      <div className="pl-3.5 space-y-0.5">
                        {dbJsonSubfolders.map((sub) => {
                          const isSubActive =
                            currentPath[0] === 'db' &&
                            currentPath[1] === 'json_files' &&
                            currentPath[2] === sub.name;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => openFolderNode(sub)}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                                isSubActive
                                  ? 'bg-sky-100 text-sky-950 font-semibold'
                                  : 'text-slate-600 hover:bg-slate-200/60'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                <Folder className="w-3 h-3 text-amber-500 shrink-0" />
                                <span className="truncate">{sub.name}</span>
                              </span>
                              <span className="font-mono text-[10px] text-slate-500">
                                {sub.itemCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Drive 2: sistema > extensões > extensões */}
          <div className="space-y-0.5 pt-1 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigateTo(['sistema'])}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const sistemaNode = rootDrives.find((d) => d.kind === 'drive-sistema');
                if (sistemaNode) {
                  setSelectedItemId(sistemaNode.id);
                  setExplorerContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    folder: sistemaNode,
                  });
                }
              }}
              title="Pasta sistema · Clique direito para Propriedades do Ecossistema"
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                currentPath[0] === 'sistema' && currentPath.length === 1
                  ? 'bg-indigo-100 text-indigo-950 font-semibold'
                  : 'text-slate-700 hover:bg-slate-200/60 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Cpu className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span className="font-mono truncate">sistema</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">1</span>
            </button>

            <div className="pl-3 space-y-0.5">
              <button
                type="button"
                onClick={() => navigateTo(['sistema', 'extensoes'])}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                  currentPath[0] === 'sistema' &&
                  currentPath[1] === 'extensoes' &&
                  currentPath.length === 2
                    ? 'bg-sky-100 text-sky-950 font-semibold'
                    : 'text-slate-700 hover:bg-slate-200/60'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {currentPath[0] === 'sistema' && currentPath[1] === 'extensoes' ? (
                    <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  )}
                  <span className="font-mono truncate">extensões</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">1</span>
              </button>

              <div className="pl-3.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigateTo(['sistema', 'extensoes', 'extensoes'])}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                    currentPath[0] === 'sistema' &&
                    currentPath[1] === 'extensoes' &&
                    currentPath[2] === 'extensoes'
                      ? 'bg-indigo-100 text-indigo-950 font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/60'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {currentPath[0] === 'sistema' && currentPath[2] === 'extensoes' ? (
                      <FolderOpen className="w-3 h-3 text-indigo-600 shrink-0" />
                    ) : (
                      <Folder className="w-3 h-3 text-indigo-600 shrink-0" />
                    )}
                    <span className="font-mono truncate">extensões</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {allSystemAppFiles.length}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Drive 3: Ambiente de Rede (Repositórios GitHub) */}
          <div className="space-y-0.5 pt-1 border-t border-slate-200">
            <button
              type="button"
              onClick={() => navigateTo(['network'])}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                currentPath[0] === 'network' && currentPath.length === 1
                  ? 'bg-sky-100 text-sky-950 font-semibold'
                  : 'text-slate-700 hover:bg-slate-200/60 font-medium'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Network className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                <span className="truncate">Ambiente de Rede</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {repos.length}
              </span>
            </button>

            <div className="pl-3 space-y-0.5">
              {repos.map((repo) => {
                const isRepoActive = activeRepoName === repo.name;
                const isRepoRoot = isRepoActive && currentPath.length === 2;
                const isIndexed = Boolean(repoTrees[repo.name]);
                return (
                  <div key={`tree-repo-${repo.id}`} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigateTo(['network', repo.name])}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] text-left cursor-pointer ${
                        isRepoRoot
                          ? 'bg-sky-100 text-sky-950 font-semibold'
                          : isRepoActive
                          ? 'bg-slate-200/70 text-slate-900 font-medium'
                          : 'text-slate-700 hover:bg-slate-200/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Server
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isIndexed ? 'text-sky-700' : 'text-slate-400'
                          }`}
                        />
                        <span className="font-mono truncate">{repo.name}</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {isIndexed
                          ? repoTrees[repo.name].entries.filter((e) => e.type === 'blob').length
                          : '—'}
                      </span>
                    </button>

                    {isRepoActive && activeRepoTopDirs.length > 0 && (
                      <div className="pl-3.5 space-y-0.5">
                        {activeRepoTopDirs.map((dir) => {
                          const isDirActive =
                            currentPath.length >= 3 && currentPath[2] === dir.name;
                          return (
                            <button
                              key={`tree-dir-${repo.name}-${dir.path}`}
                              type="button"
                              onClick={() => navigateTo(['network', repo.name, dir.name])}
                              className={`w-full flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] text-left cursor-pointer ${
                                isDirActive
                                  ? 'bg-sky-100 text-sky-950 font-semibold'
                                  : 'text-slate-600 hover:bg-slate-200/60'
                              }`}
                            >
                              <Folder className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="font-mono truncate">{dir.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center Main File/Folder View */}
        <div
          className={`${
            showPreviewPane ? 'lg:col-span-5' : 'lg:col-span-9'
          } overflow-y-auto p-3 bg-white`}
        >
          {(reposLoading && currentPath[0] === 'network' && repos.length === 0) ||
          isMountingActiveRepo ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 text-xs text-slate-600 space-y-2.5">
              <RefreshCw className="w-7 h-7 text-sky-600 animate-spin" />
              <p className="font-semibold text-slate-800">
                {isMountingActiveRepo
                  ? `Montando árvore de arquivos de \\\\${GITHUB_ORG_OR_USER}\\${activeRepoName}...`
                  : `Conectando ao Ambiente de Rede (${GITHUB_ORG_OR_USER})...`}
              </p>
              <p className="text-slate-500">
                Classificando pastas e arquivos via API oficial do GitHub.
              </p>
            </div>
          ) : (currentPath[0] === 'network' && reposError && repos.length === 0) ||
            activeRepoTreeError ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 text-xs text-rose-700 space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500" />
              <div className="space-y-1 max-w-md">
                <p className="font-semibold text-slate-900">
                  Falha ao acessar local de rede GitHub
                </p>
                <p className="text-rose-700 font-mono text-[11px]">
                  {activeRepoTreeError || reposError}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (activeRepoSummary) {
                    void mountRepositoryTree(activeRepoSummary, true);
                  } else {
                    void loadReposList(true);
                  }
                }}
                className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : visibleFolders.length === 0 && visibleFiles.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-6 text-xs text-slate-500 space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-300" />
              <p className="font-medium text-slate-700">Esta pasta está vazia.</p>
              <p>
                Nenhum arquivo, pasta ou local de rede correspondente encontrado para os filtros atuais.
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {visibleFolders.map((folder) => {
                const isSel = selectedItemId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItemId(folder.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      openFolderNode(folder);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedItemId(folder.id);
                      setExplorerContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        folder,
                      });
                    }}
                    title={`${folder.name} · ${folder.typeLabel} · Clique duplo para abrir`}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      isSel
                        ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                        : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    {folder.kind === 'drive-db' ? (
                      <HardDrive className="w-10 h-10 text-emerald-700" />
                    ) : folder.kind === 'drive-apps' ? (
                      <AppWindow className="w-10 h-10 text-[#185abd]" />
                    ) : folder.kind === 'drive-sistema' ? (
                      <Cpu className="w-10 h-10 text-indigo-700" />
                    ) : folder.kind === 'drive-network' ? (
                      <Network className="w-10 h-10 text-sky-700" />
                    ) : folder.kind === 'repo-root' ? (
                      <Server className="w-10 h-10 text-sky-700" />
                    ) : (
                      <Folder className="w-10 h-10 text-amber-500 fill-amber-100" />
                    )}
                    <span className="text-xs font-mono font-semibold text-slate-900 break-all line-clamp-2">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {folder.kind === 'repo-root'
                        ? folder.isIndexed
                          ? `Rede · ${folder.itemCount} itens`
                          : `Rede · ${formatBytes(folder.totalBytes)}`
                        : `${folder.typeLabel} · ${folder.itemCount}`}
                    </span>
                  </button>
                );
              })}

              {visibleFiles.map((file) => {
                const isSel = selectedItemId === file.key;
                return (
                  <button
                    key={file.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedItemId(file.key);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      openExplorerFile(file);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedItemId(file.key);
                      setExplorerContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        file,
                      });
                    }}
                    title={`${file.fileName} · ${file.typeLabel} (${formatBytes(file.sizeBytes)}) · Clique duplo para abrir`}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      isSel
                        ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                        : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    {renderFileClassificationIcon(file.classification, 'w-10 h-10')}
                    <span className="text-xs font-mono font-medium text-slate-900 break-all line-clamp-2">
                      {file.fileName}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {file.typeLabel} · {formatBytes(file.sizeBytes)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-slate-50">
                  <th className="py-2 px-2.5">Nome</th>
                  <th className="py-2 px-2.5">Tipo / Classificação</th>
                  <th className="py-2 px-2.5">Local / Origem</th>
                  <th className="py-2 px-2.5 text-right">Tamanho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleFolders.map((folder) => {
                  const isSel = selectedItemId === folder.id;
                  return (
                    <tr
                      key={folder.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItemId(folder.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openFolderNode(folder);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedItemId(folder.id);
                        setExplorerContextMenu({ x: e.clientX, y: e.clientY, folder });
                      }}
                      className={`cursor-pointer ${
                        isSel ? 'bg-sky-50 text-sky-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                        <span className="inline-flex items-center gap-2">
                          {folder.kind === 'drive-db' ? (
                            <HardDrive className="w-4 h-4 text-emerald-700 shrink-0" />
                          ) : folder.kind === 'drive-apps' ? (
                            <AppWindow className="w-4 h-4 text-[#185abd] shrink-0" />
                          ) : folder.kind === 'drive-sistema' ? (
                            <Cpu className="w-4 h-4 text-indigo-700 shrink-0" />
                          ) : folder.kind === 'drive-network' ? (
                            <Network className="w-4 h-4 text-sky-700 shrink-0" />
                          ) : folder.kind === 'repo-root' ? (
                            <Server className="w-4 h-4 text-sky-700 shrink-0" />
                          ) : (
                            <Folder className="w-4 h-4 text-amber-500 fill-amber-100 shrink-0" />
                          )}
                          <span className="truncate max-w-[200px]">{folder.name}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                        {folder.typeLabel}
                      </td>
                      <td className="py-2 px-2.5 text-slate-500 truncate max-w-[200px]">
                        {folder.kind === 'repo-root'
                          ? `\\\\${GITHUB_ORG_OR_USER}\\${folder.name}`
                          : folder.subtitle}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatBytes(folder.totalBytes)}
                        {folder.itemCount > 0 ? ` (${folder.itemCount})` : ''}
                      </td>
                    </tr>
                  );
                })}

                {visibleFiles.map((file) => {
                  const isSel = selectedItemId === file.key;
                  return (
                    <tr
                      key={file.key}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItemId(file.key);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openExplorerFile(file);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedItemId(file.key);
                        setExplorerContextMenu({ x: e.clientX, y: e.clientY, file });
                      }}
                      className={`cursor-pointer ${
                        isSel ? 'bg-sky-50 text-sky-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-mono text-slate-900">
                        <span className="inline-flex items-center gap-2">
                          {renderFileClassificationIcon(file.classification, 'w-4 h-4 shrink-0')}
                          <span className="truncate max-w-[190px]">{file.fileName}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                        {file.typeLabel}
                      </td>
                      <td className="py-2 px-2.5 text-slate-500 truncate max-w-[190px] font-mono text-[11px]">
                        {file.kind === 'repo-file'
                          ? file.subtitle
                          : file.kind === 'installed-app'
                          ? '/Aplicações'
                          : file.kind === 'system-app'
                          ? '/sistema/extensões/extensões'
                          : `/${file.collection}`}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatBytes(file.sizeBytes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Right OS Preview Pane */}
        {showPreviewPane && (
          <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50 flex flex-col min-h-[220px]">
            {selectedFile ? (
              <>
                <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    {renderFileClassificationIcon(selectedFile.classification, 'w-4 h-4 shrink-0')}
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                        {selectedFile.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {selectedFile.typeLabel} · {formatBytes(selectedFile.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openExplorerFile(selectedFile)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {selectedFile.kind === 'system-app'
                      ? 'Editar Aplicação'
                      : selectedFile.kind === 'installed-app'
                      ? 'Executar App'
                      : 'Abrir'}
                  </button>
                </div>

                <div className="px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center gap-1.5 bg-white/60">
                  {onOpenWordEditor &&
                    selectedFile.kind === 'db' &&
                    selectedFile.collection === 'json_files' &&
                    (isWazzimaWordPayload(selectedFile.rawObject.payload) ||
                      selectedFile.subfolder === 'documentos-word') && (
                      <button
                        type="button"
                        onClick={() => {
                          tryOpenDbFileInWordEditor(selectedFile);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#185abd] rounded hover:bg-[#144ba0] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Abrir no Editor Word</span>
                      </button>
                    )}
                  {onOpenPaintEditor &&
                    selectedFile.kind === 'db' &&
                    selectedFile.collection === 'json_files' &&
                    (isWazzimaPaintPayload(selectedFile.rawObject.payload) ||
                      selectedFile.subfolder === 'modelos-paint') && (
                      <button
                        type="button"
                        onClick={() => {
                          tryOpenDbFileInPaintEditor(selectedFile);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Palette className="w-3 h-3" />
                        <span>Abrir no Editor Paint</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => void handleCopyContent(selectedFile)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === selectedFile.key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>
                          {selectedFile.kind === 'repo-file' && !selectedFile.isTextPreviewable
                            ? 'Copiar URL raw'
                            : 'Copiar texto'}
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFile(selectedFile)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar</span>
                  </button>
                  {selectedFile.kind === 'db' && selectedFile.deletable && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFile(selectedFile)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Excluir</span>
                    </button>
                  )}
                  {selectedFile.kind === 'repo-file' && (
                    <a
                      href={selectedFile.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-800 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>GitHub</span>
                    </a>
                  )}
                </div>

                {selectedFile.kind === 'system-app' ? (
                  <div className="p-3.5 overflow-auto flex-1 space-y-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-900">{selectedFile.originalName}</p>
                      <p className="text-slate-600 leading-relaxed">{selectedFile.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      <span>Estado: {selectedFile.enabled ? 'Ativa' : 'Inativa'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Categoria: {selectedFile.category}</span>
                      {selectedFile.extensionId === 'site-themes' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Tema: {selectedFile.activeTheme}</span>
                        </>
                      )}
                    </div>
                    <pre className="p-2.5 text-[11px] font-mono text-slate-800 bg-white border border-slate-200 rounded-lg overflow-auto leading-relaxed select-text">
                      {JSON.stringify(selectedFile.rawObject, null, 2)}
                    </pre>
                  </div>
                ) : selectedFile.kind === 'installed-app' ? (
                  <div className="p-3.5 overflow-auto flex-1 space-y-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-900">{selectedFile.originalName}</p>
                      <p className="text-slate-600 leading-relaxed">{selectedFile.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openExplorerFile(selectedFile)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded-lg hover:bg-[#144ba0] cursor-pointer"
                    >
                      Executar {selectedFile.originalName}
                    </button>
                  </div>
                ) : selectedFile.kind === 'db' ? (
                  <pre className="p-3.5 text-[11px] font-mono text-slate-800 overflow-auto flex-1 leading-relaxed select-text">
                    {JSON.stringify(selectedFile.rawObject, null, 2)}
                  </pre>
                ) : loadingFileKey === selectedFile.key ? (
                  <div className="p-6 m-auto text-center text-xs text-slate-500 space-y-2">
                    <RefreshCw className="w-5 h-5 text-sky-600 animate-spin mx-auto" />
                    <p>Carregando conteúdo do repositório...</p>
                  </div>
                ) : fileContentErrors[selectedFile.key] ? (
                  <div className="p-5 m-auto text-center text-xs text-rose-700 space-y-2">
                    <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
                    <p className="font-mono text-[11px]">{fileContentErrors[selectedFile.key]}</p>
                  </div>
                ) : selectedFile.isImagePreviewable ? (
                  <div className="p-4 flex-1 flex flex-col items-center justify-center gap-3 overflow-auto bg-slate-100">
                    <img
                      src={selectedFile.rawUrl}
                      alt={selectedFile.fileName}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-64 object-contain border border-slate-200 bg-white rounded"
                    />
                    <span className="text-[11px] font-mono text-slate-500">
                      {selectedFile.path}
                    </span>
                  </div>
                ) : selectedRepoFileLoaded?.textContent !== null &&
                  selectedRepoFileLoaded?.textContent !== undefined ? (
                  <pre className="p-3.5 text-[11px] font-mono text-slate-800 overflow-auto flex-1 leading-relaxed select-text">
                    {selectedRepoFileLoaded.textContent}
                  </pre>
                ) : (
                  <div className="p-5 m-auto text-center space-y-2.5 max-w-xs text-xs text-slate-600">
                    {renderFileClassificationIcon(selectedFile.classification, 'w-10 h-10 mx-auto')}
                    <p className="font-mono font-semibold text-slate-900">
                      {selectedFile.fileName}
                    </p>
                    <p>{selectedFile.typeLabel}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {formatBytes(selectedFile.sizeBytes)} · SHA {selectedFile.sha.slice(0, 7)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDownloadFile(selectedFile)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Baixar arquivo
                    </button>
                  </div>
                )}
              </>
            ) : selectedFolder ? (
              <div className="p-5 m-auto text-center space-y-2.5 max-w-xs">
                {selectedFolder.kind === 'drive-db' ? (
                  <HardDrive className="w-12 h-12 text-emerald-700 mx-auto" />
                ) : selectedFolder.kind === 'drive-apps' ? (
                  <AppWindow className="w-12 h-12 text-[#185abd] mx-auto" />
                ) : selectedFolder.kind === 'drive-sistema' ? (
                  <Cpu className="w-12 h-12 text-indigo-700 mx-auto" />
                ) : selectedFolder.kind === 'drive-network' ? (
                  <Network className="w-12 h-12 text-sky-700 mx-auto" />
                ) : selectedFolder.kind === 'repo-root' ? (
                  <Server className="w-12 h-12 text-sky-700 mx-auto" />
                ) : (
                  <Folder className="w-12 h-12 text-amber-500 fill-amber-100 mx-auto" />
                )}
                <div>
                  <p className="text-xs font-mono font-bold text-slate-900">
                    {selectedFolder.name}
                  </p>
                  <p className="text-[11px] text-slate-500">Tipo: {selectedFolder.typeLabel}</p>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{selectedFolder.subtitle}</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  {selectedFolder.itemCount > 0 ? `${selectedFolder.itemCount} item(ns) · ` : ''}
                  {formatBytes(selectedFolder.totalBytes)}
                </p>
                <button
                  type="button"
                  onClick={() => openFolderNode(selectedFolder)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 whitespace-nowrap cursor-pointer"
                >
                  {selectedFolder.kind === 'repo-root' ? 'Acessar Ambiente de Rede' : 'Abrir pasta'}
                </button>
              </div>
            ) : (
              <div className="p-6 m-auto text-center text-xs text-slate-500 space-y-1.5">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-medium text-slate-700">Visualizador Unificado</p>
                <p>
                  Navegue no Banco Central ou monte qualquer repositório do Ambiente de Rede. Clique duplo abre pastas e arquivos.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* OS Status Bar */}
      <div className="bg-slate-50 border-t border-slate-200 rounded-b-xl px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
        <span>
          {visibleFolders.length} pasta(s)/locais · {visibleFiles.length} arquivo(s)
        </span>
        <span className="truncate">
          {selectedFile
            ? `${selectedFile.fileName} (${selectedFile.typeLabel} · ${formatBytes(selectedFile.sizeBytes)})`
            : selectedFolder
            ? `${selectedFolder.name} (${selectedFolder.typeLabel})`
            : currentPath.length === 0
            ? 'Este Computador (Banco Central + sistema + Ambiente de Rede)'
            : `/${currentPath.join('/')}`}
        </span>
      </div>

      {/* Explorer Right-Click Context Menu */}
      {explorerContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(
              explorerContextMenu.x,
              typeof window !== 'undefined' ? window.innerWidth - 220 : explorerContextMenu.x
            )}px`,
            top: `${Math.min(
              explorerContextMenu.y,
              typeof window !== 'undefined' ? window.innerHeight - 220 : explorerContextMenu.y
            )}px`,
          }}
          className="fixed z-[90] w-56 bg-white border border-slate-300 rounded-lg shadow-xl p-1 text-xs text-slate-800"
        >
          {explorerContextMenu.folder && (
            <>
              <button
                type="button"
                onClick={() => {
                  openFolderNode(explorerContextMenu.folder!);
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 hover:text-sky-900 text-left font-medium cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {explorerContextMenu.folder.kind === 'repo-root'
                    ? 'Montar ambiente de rede'
                    : 'Abrir pasta'}
                </span>
              </button>
              {explorerContextMenu.folder.repo && (
                <a
                  href={explorerContextMenu.folder.repo.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  referrerPolicy="no-referrer"
                  onClick={() => setExplorerContextMenu(null)}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left no-underline text-slate-700"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-700" />
                  <span>Abrir repositório no GitHub</span>
                </a>
              )}
              {(explorerContextMenu.folder.kind === 'drive-sistema' ||
                explorerContextMenu.folder.targetPath[0] === 'sistema') && (
                <>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => {
                      setSistemaPropertiesOpen(true);
                      setExplorerContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-indigo-50 hover:text-indigo-950 text-left font-medium cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Propriedades</span>
                  </button>
                </>
              )}
            </>
          )}
          {explorerContextMenu.file && (
            <>
              <button
                type="button"
                onClick={() => {
                  openExplorerFile(explorerContextMenu.file!);
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 hover:text-sky-900 text-left font-medium cursor-pointer"
              >
                {explorerContextMenu.file.kind === 'system-app' ? (
                  <Edit3 className="w-3.5 h-3.5 text-indigo-700" />
                ) : explorerContextMenu.file.kind === 'installed-app' ? (
                  <AppWindow className="w-3.5 h-3.5 text-[#185abd]" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-sky-700" />
                )}
                <span>
                  {explorerContextMenu.file.kind === 'system-app'
                    ? 'Editar arquivo de aplicação'
                    : explorerContextMenu.file.kind === 'installed-app'
                    ? 'Executar aplicativo'
                    : explorerContextMenu.file.kind === 'repo-file' &&
                      explorerContextMenu.file.isImagePreviewable
                    ? 'Visualizar imagem'
                    : 'Abrir no Bloco de Notas'}
                </span>
              </button>
              {onOpenWordEditor &&
                explorerContextMenu.file.kind === 'db' &&
                explorerContextMenu.file.collection === 'json_files' &&
                (isWazzimaWordPayload(explorerContextMenu.file.rawObject.payload) ||
                  explorerContextMenu.file.subfolder === 'documentos-word') && (
                  <button
                    type="button"
                    onClick={() => {
                      tryOpenDbFileInWordEditor(explorerContextMenu.file!);
                      setExplorerContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 text-[#185abd] text-left font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Abrir no Editor Word</span>
                  </button>
                )}
              {onOpenPaintEditor &&
                explorerContextMenu.file.kind === 'db' &&
                explorerContextMenu.file.collection === 'json_files' &&
                (isWazzimaPaintPayload(explorerContextMenu.file.rawObject.payload) ||
                  explorerContextMenu.file.subfolder === 'modelos-paint') && (
                  <button
                    type="button"
                    onClick={() => {
                      tryOpenDbFileInPaintEditor(explorerContextMenu.file!);
                      setExplorerContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-rose-50 text-rose-700 text-left font-semibold cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Abrir no Editor Paint</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => {
                  void handleCopyContent(explorerContextMenu.file!);
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>
                  {explorerContextMenu.file.kind === 'repo-file' &&
                  !explorerContextMenu.file.isTextPreviewable
                    ? 'Copiar URL raw'
                    : 'Copiar conteúdo'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDownloadFile(
                    explorerContextMenu.file!,
                    explorerContextMenu.file!.kind === 'system-app' ? 'app' : 'txt'
                  );
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {explorerContextMenu.file.kind === 'system-app'
                    ? 'Baixar aplicação (.app)'
                    : explorerContextMenu.file.kind === 'db'
                    ? 'Baixar como .txt'
                    : 'Baixar arquivo'}
                </span>
              </button>
              {(explorerContextMenu.file.kind === 'db' ||
                explorerContextMenu.file.kind === 'system-app') && (
                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadFile(explorerContextMenu.file!, 'json');
                    setExplorerContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar fonte (.json)</span>
                </button>
              )}
              {explorerContextMenu.file.kind === 'repo-file' && (
                <a
                  href={explorerContextMenu.file.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  referrerPolicy="no-referrer"
                  onClick={() => setExplorerContextMenu(null)}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left no-underline text-slate-700"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-700" />
                  <span>Ver arquivo no GitHub</span>
                </a>
              )}
              {explorerContextMenu.file.kind === 'db' && explorerContextMenu.file.deletable && (
                <>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => {
                      if (explorerContextMenu.file?.kind === 'db') {
                        setConfirmDeleteFile(explorerContextMenu.file);
                      }
                      setExplorerContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-rose-700 hover:bg-rose-50 text-left cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir arquivo</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* OS Text & File Viewer ("Bloco de Notas") Modal */}
      {notepadFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualizador — ${notepadFile.fileName}`}
          className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setNotepadFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {renderFileClassificationIcon(notepadFile.classification, 'w-4 h-4 shrink-0')}
                <span className="text-xs font-mono font-bold text-slate-900 truncate">
                  {notepadFile.fileName} — {notepadFile.typeLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNotepadFile(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar visualizador"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono text-[11px] text-slate-500 truncate max-w-md">
                {notepadFile.kind === 'system-app'
                  ? `Pasta: /sistema/extensões/extensões · ${formatBytes(notepadFile.sizeBytes)}`
                  : notepadFile.kind === 'installed-app'
                  ? `Pasta: /Aplicações · ${formatBytes(notepadFile.sizeBytes)}`
                  : notepadFile.kind === 'db'
                  ? `Pasta: /${notepadFile.collection}${notepadFile.subfolder ? `/${notepadFile.subfolder}` : ''} · ${formatBytes(notepadFile.sizeBytes)}`
                  : `\\\\${GITHUB_ORG_OR_USER}\\${notepadFile.repoName}\\${notepadFile.path.replace(/\//g, '\\')} · ${formatBytes(notepadFile.sizeBytes)}`}
              </span>
              <div className="flex items-center gap-1.5">
                {onOpenWordEditor &&
                  notepadFile.kind === 'db' &&
                  notepadFile.collection === 'json_files' &&
                  (isWazzimaWordPayload(notepadFile.rawObject.payload) ||
                    notepadFile.subfolder === 'documentos-word') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (tryOpenDbFileInWordEditor(notepadFile)) {
                          setNotepadFile(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#185abd] rounded hover:bg-[#144ba0] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Abrir no Editor Word</span>
                    </button>
                  )}
                {onOpenPaintEditor &&
                  notepadFile.kind === 'db' &&
                  notepadFile.collection === 'json_files' &&
                  (isWazzimaPaintPayload(notepadFile.rawObject.payload) ||
                    notepadFile.subfolder === 'modelos-paint') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (tryOpenDbFileInPaintEditor(notepadFile)) {
                          setNotepadFile(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Abrir no Editor Paint</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => void handleCopyContent(notepadFile)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === notepadFile.key ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadFile(notepadFile)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {notepadFile.kind === 'system-app'
                      ? 'Baixar .app'
                      : notepadFile.kind === 'db'
                      ? 'Salvar .txt'
                      : 'Baixar'}
                  </span>
                </button>
                {notepadFile.kind === 'repo-file' && (
                  <a
                    href={notepadFile.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>GitHub</span>
                  </a>
                )}
              </div>
            </div>

            {notepadFile.kind === 'system-app' && appDraft ? (
              <div className="p-4 overflow-y-auto flex-1 space-y-4 bg-white text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setAppEditorTab('form')}
                      className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        appEditorTab === 'form'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Editor Visual da Aplicação
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAppRawJson(JSON.stringify(appDraft, null, 2));
                        setAppEditorTab('raw');
                      }}
                      className={`px-3 py-1.5 text-xs font-medium border-l border-slate-200 cursor-pointer ${
                        appEditorTab === 'raw'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Código Editável (.app JSON)
                    </button>
                  </div>

                  {!notepadFile.editable && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Somente o primeiro administrador pode gravar no Firestore</span>
                    </span>
                  )}
                </div>

                {appEditorError && (
                  <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs">
                    {appEditorError}
                  </div>
                )}
                {appEditorSavedMsg && (
                  <div className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{appEditorSavedMsg}</span>
                  </div>
                )}

                {appEditorTab === 'form' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="font-semibold text-slate-700">ID da Aplicação</span>
                        <input
                          type="text"
                          value={appDraft.extensionId}
                          disabled
                          className="w-full h-9 px-3 font-mono text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-600"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-semibold text-slate-700">Categoria</span>
                        <select
                          value={appDraft.category}
                          onChange={(e) =>
                            setAppDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    category: e.target.value as SiteExtensionCategory,
                                  }
                                : prev
                            )
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="themes">themes (Temas)</option>
                          <option value="security">security (Segurança)</option>
                          <option value="mobile">mobile (Mobile)</option>
                          <option value="system">system (Sistema)</option>
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="font-semibold text-slate-700">
                        Nome da Aplicação (máx. {BLUEPRINT_LIMITS.EXTENSION_NAME_MAX} caracteres)
                      </span>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.EXTENSION_NAME_MAX}
                        value={appDraft.name}
                        onChange={(e) =>
                          setAppDraft((prev) =>
                            prev ? { ...prev, name: e.target.value } : prev
                          )
                        }
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-semibold text-slate-700">
                        Descrição (máx. {BLUEPRINT_LIMITS.EXTENSION_DESC_MAX} caracteres)
                      </span>
                      <textarea
                        rows={3}
                        maxLength={BLUEPRINT_LIMITS.EXTENSION_DESC_MAX}
                        value={appDraft.description}
                        onChange={(e) =>
                          setAppDraft((prev) =>
                            prev ? { ...prev, description: e.target.value } : prev
                          )
                        }
                        className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <label className="block space-y-1">
                        <span className="font-semibold text-slate-700">Tema Padrão Associado</span>
                        <select
                          value={appDraft.activeTheme}
                          onChange={(e) =>
                            setAppDraft((prev) =>
                              prev
                                ? { ...prev, activeTheme: e.target.value as SiteThemeId }
                                : prev
                            )
                          }
                          className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          {SITE_THEME_CATALOG.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.id})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center gap-2.5 h-9 px-3 border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={appDraft.enabled}
                          onChange={(e) =>
                            setAppDraft((prev) =>
                              prev ? { ...prev, enabled: e.target.checked } : prev
                            )
                          }
                          className="w-4 h-4 accent-indigo-700"
                        />
                        <span className="font-semibold text-slate-800">
                          Aplicação Ativa no Portal ({appDraft.enabled ? 'Ativa' : 'Inativa'})
                        </span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-500">
                      Edite diretamente a estrutura JSON da aplicação editável e clique em Salvar alterações.
                    </p>
                    <textarea
                      rows={13}
                      value={appRawJson}
                      onChange={(e) => setAppRawJson(e.target.value)}
                      spellCheck={false}
                      className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-slate-500">
                    Caminho: /sistema/extensões/extensões/{notepadFile.fileName}
                  </span>
                  <button
                    type="button"
                    disabled={!notepadFile.editable || savingAppFile}
                    onClick={() => void handleSaveEditableSystemApp()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 rounded-lg hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingAppFile ? 'Salvando...' : 'Salvar alterações no Firebase'}</span>
                  </button>
                </div>
              </div>
            ) : notepadFile.kind === 'system-app' ? (
              <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
                {JSON.stringify(notepadFile.rawObject, null, 2)}
              </pre>
            ) : notepadFile.kind === 'installed-app' ? (
              <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
                {JSON.stringify(notepadFile.rawObject, null, 2)}
              </pre>
            ) : notepadFile.kind === 'db' ? (
              <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
                {JSON.stringify(notepadFile.rawObject, null, 2)}
              </pre>
            ) : loadingFileKey === notepadFile.key ? (
              <div className="p-10 flex-1 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                <RefreshCw className="w-6 h-6 text-sky-600 animate-spin" />
                <span>Baixando conteúdo do arquivo...</span>
              </div>
            ) : notepadFile.kind === 'repo-file' && notepadFile.isImagePreviewable ? (
              <div className="p-6 flex-1 flex items-center justify-center bg-slate-100 overflow-auto">
                <img
                  src={notepadFile.rawUrl}
                  alt={notepadFile.fileName}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[60vh] object-contain border border-slate-200 bg-white rounded"
                />
              </div>
            ) : notepadRepoFileLoaded?.textContent !== null &&
              notepadRepoFileLoaded?.textContent !== undefined ? (
              <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
                {notepadRepoFileLoaded.textContent}
              </pre>
            ) : (
              <div className="p-10 flex-1 flex flex-col items-center justify-center text-xs text-slate-600 gap-3">
                {renderFileClassificationIcon(notepadFile.classification, 'w-12 h-12')}
                <p className="font-mono font-semibold text-slate-900">{notepadFile.fileName}</p>
                <p>Visualização de texto indisponível para este formato binário.</p>
                <button
                  type="button"
                  onClick={() => void handleDownloadFile(notepadFile)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Baixar arquivo ({formatBytes(notepadFile.sizeBytes)})
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog (Firestore only) */}
      {confirmDeleteFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[96] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-900">Excluir arquivo de texto?</h4>
              <p className="text-xs text-slate-600">
                Isso removerá permanentemente{' '}
                <span className="font-mono font-semibold">{confirmDeleteFile.fileName}</span> da pasta{' '}
                <span className="font-mono">/{confirmDeleteFile.collection}</span> no Firestore.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteFile(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingKey === confirmDeleteFile.key}
                onClick={() => void handleExecuteDelete(confirmDeleteFile)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingKey === confirmDeleteFile.key ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ecosystem Properties Popup ("Propriedades da pasta sistema") */}
      {sistemaPropertiesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Propriedades de sistema — Ecossistema WazzimaGiygg"
          className="fixed inset-0 z-[97] bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setSistemaPropertiesOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
          >
            {/* OS Properties Title Bar */}
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-4 h-4 text-indigo-700 shrink-0" />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  Propriedades de sistema — Ecossistema WazzimaGiygg
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSistemaPropertiesOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar propriedades"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs text-slate-700 bg-white select-text">
              {/* Hero Summary */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <Globe className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h3 className="text-lg font-bold text-slate-900">
                      Ecossistema WazzimaGiygg
                    </h3>
                  </div>
                  <p className="text-xs italic text-slate-600">
                    «Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!»
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Arquitetura aberta de conhecimento, enciclopédias independentes, ferramentas
                    editoriais e transparência operacional em tempo real com isolamento por login,
                    escudo anti-rastreio e barreiras contra arquivamento e redes anonimizadoras.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                    <span className="font-mono text-slate-700">/sistema</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Tema ativo: {getSiteThemeDefinition(activeThemeId).name} (
                      {getSiteThemeDefinition(activeThemeId).era})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      Banco: {FIREBASE_META.projectId} / {FIREBASE_META.databaseId}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Ecosystem & System Counters */}
              <section className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Indicadores em Tempo Real do Ecossistema
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Projetos / Abas</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {projects.length}
                    </p>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Updates Ativos</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {updates.length}
                    </p>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Textos / JSON</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {jsonFiles.length}
                    </p>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Extensões (.app)</p>
                    <p className="text-base font-bold font-mono tabular-nums text-indigo-800">
                      {allSystemAppFiles.filter((e) => e.enabled).length}/{allSystemAppFiles.length}
                    </p>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Páginas UID</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {ecosystemPages.length}
                    </p>
                  </div>
                  <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                    <p className="text-[11px] text-slate-500">Plataformas / Repos</p>
                    <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                      {Math.max(repos.length, WAZZIMAGIYGG_REPOSITORIES.length)}
                    </p>
                  </div>
                </div>
              </section>

              {/* Structural Pillars & Legal Compliance */}
              <section className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Pilares Estruturais, Licenciamento e Segurança
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 border border-slate-200 rounded-lg space-y-1">
                    <p className="font-semibold text-slate-900">Conhecimento Aberto</p>
                    <p className="text-slate-600 leading-relaxed">
                      Acervo textual sob licença Creative Commons CC BY-SA 4.0 e motores de código
                      aberto sob GNU GPL v2.0+.
                    </p>
                  </div>
                  <div className="p-3.5 border border-slate-200 rounded-lg space-y-1">
                    <p className="font-semibold text-slate-900">Privacidade &amp; LGPD</p>
                    <p className="text-slate-600 leading-relaxed">
                      Conformidade com a LGPD (Lei nº 13.709/2018) e Marco Civil (Lei nº
                      12.965/2014). Zero exposição pública de IPs ou telemetria comercial.
                    </p>
                  </div>
                  <div className="p-3.5 border border-slate-200 rounded-lg space-y-1">
                    <p className="font-semibold text-slate-900">Barreiras de Proteção</p>
                    <p className="text-slate-600 leading-relaxed">
                      Acesso restrito a sessão autenticada, 2FA TOTP para admins, bloqueio
                      anti-Wayback Machine e bloqueio ativo contra saída Tor/anonimizadores.
                    </p>
                  </div>
                </div>
              </section>

              {/* Connected WazzimaGiygg Platforms & Repositories */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                    Plataformas e Bancos Conectados ({WAZZIMAGIYGG_REPOSITORIES.length})
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Organização GitHub: {GITHUB_ORG_OR_USER}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">Plataforma</th>
                        <th className="py-2 px-3">Descrição</th>
                        <th className="py-2 px-3">Firestore / Banco</th>
                        <th className="py-2 px-3 text-right">Coleções</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {WAZZIMAGIYGG_REPOSITORIES.map((platform) => (
                        <tr key={platform.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            <a
                              href={platform.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              referrerPolicy="no-referrer"
                              className="inline-flex items-center gap-1 text-sky-800 hover:underline"
                            >
                              <span>{platform.name}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </td>
                          <td className="py-2 px-3 text-slate-600">{platform.description}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500 max-w-[180px] truncate">
                            {platform.projectId} · {platform.firestoreDatabaseId}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {platform.collections.length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Published UID Ecosystem Pages */}
              <section className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Edições Compartilháveis do Ecossistema (UID)
                </h4>
                {ecosystemPages.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                    Nenhuma edição personalizada por UID salva no momento. Use o aplicativo
                    Ecossistema WazzimaGiygg (UID) para publicar edições compartilháveis.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {ecosystemPages.map((page) => (
                      <div key={page.shareUid} className="p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900 truncate">{page.title}</p>
                          <p className="text-[11px] text-slate-600 truncate">{page.subtitle}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            UID: {page.shareUid} · Autor: {page.authorName} ·{' '}
                            {page.published ? 'Público' : 'Rascunho'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* System Extensions & Portals Summary */}
              <section className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Aplicações do Sistema (/sistema/extensões/extensões) &amp; Portais
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 border border-slate-200 rounded-lg space-y-1.5">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Extensões Editáveis (.app)</span>
                    </p>
                    <ul className="space-y-1 text-[11px] text-slate-600">
                      {allSystemAppFiles.map((ext) => (
                        <li key={ext.key} className="flex items-center justify-between gap-2">
                          <span className="font-mono text-slate-800 truncate">{ext.fileName}</span>
                          <span className="shrink-0">
                            {ext.enabled ? 'Ativa' : 'Inativa'} · {ext.category}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3 border border-slate-200 rounded-lg space-y-1.5">
                    <p className="font-semibold text-slate-900">Portais &amp; Ferramentas Oficiais</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                      <a
                        href="https://wazzimagiygg.com/home.html"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Portal Home
                      </a>
                      <a
                        href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/P%C3%A1gina_principal"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Wiki World
                      </a>
                      <a
                        href="https://ciphersafex.wazzimagiygg.com"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        CipherSafeX
                      </a>
                      <a
                        href="https://quill-sync.wazzimagiygg.com/"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Quill Sync
                      </a>
                      <a
                        href="https://tabwriter.wazzimagiygg.com/"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Tab Writer
                      </a>
                      <a
                        href="https://encryptojson.wazzimagiygg.com/"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Encrypto JSON
                      </a>
                      <a
                        href="https://wazzimagiygg.com/bibliotecas/"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Bibliotecas de Estudo
                      </a>
                      <a
                        href="https://wazzimagiygg.com/admin/privacidade/compromisso/"
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        referrerPolicy="no-referrer"
                        className="text-sky-800 hover:underline truncate"
                      >
                        Compromisso Privacidade
                      </a>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Footer Action Bar */}
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-500">
                Propriedades de /sistema · Ecossistema WazzimaGiygg
              </span>
              <div className="flex items-center gap-2">
                {onOpenEcosystemApp && (
                  <button
                    type="button"
                    onClick={() => {
                      setSistemaPropertiesOpen(false);
                      onOpenEcosystemApp();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Abrir Ecossistema (UID)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSistemaPropertiesOpen(false)}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Generic File / Folder Properties Dialog ("Propriedades") */}
      {itemPropertiesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={itemPropertiesModal.title}
          className="fixed inset-0 z-[97] bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setItemPropertiesModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Info className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {itemPropertiesModal.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setItemPropertiesModal(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar propriedades"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs text-slate-700 select-text">
              <p className="text-slate-500 border-b border-slate-200 pb-2">
                {itemPropertiesModal.subtitle}
              </p>
              <dl className="space-y-2">
                {itemPropertiesModal.rows.map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-3 gap-2 items-start border-b border-slate-100 pb-1.5 last:border-b-0"
                  >
                    <dt className="font-semibold text-slate-600">{row.label}</dt>
                    <dd
                      className={`col-span-2 text-slate-900 break-words ${
                        row.mono ? 'font-mono tabular-nums text-[11px]' : ''
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setItemPropertiesModal(null)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explorer Help & About Dialog ("Ajuda" menu) */}
      {explorerHelpModalMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            explorerHelpModalMode === 'guide'
              ? 'Guia do Explorador de Arquivos'
              : 'Sobre o Explorador WazzimaGiygg'
          }
          className="fixed inset-0 z-[97] bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setExplorerHelpModalMode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <HelpCircle className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {explorerHelpModalMode === 'guide'
                    ? 'Guia do Explorador de Arquivos'
                    : 'Sobre o Explorador WazzimaGiygg'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExplorerHelpModalMode(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                aria-label="Fechar ajuda"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed select-text">
              {explorerHelpModalMode === 'guide' ? (
                <>
                  <p className="font-semibold text-slate-900">
                    Navegação Unificada (Estilo Sistema Operacional)
                  </p>
                  <ul className="space-y-1.5 list-disc pl-4">
                    <li>
                      <strong className="text-slate-900">Banco Central:</strong> armazena coleções
                      Firestore em tempo real classificadas como arquivos de texto (.txt).
                    </li>
                    <li>
                      <strong className="text-slate-900">sistema &gt; extensões &gt; extensões:</strong>{' '}
                      contém todas as aplicações editáveis (.app) e exibe propriedades completas do
                      ecossistema ao selecionar Propriedades.
                    </li>
                    <li>
                      <strong className="text-slate-900">Ambiente de Rede:</strong> conecta cada
                      repositório GitHub como um compartilhamento de rede com classificação por tipo
                      e índice unificado.
                    </li>
                    <li>
                      <strong className="text-slate-900">Menu Superior:</strong> utilize Arquivo,
                      Editar, Exibir, Informações e Ajuda para abrir, copiar, baixar, ordenar ou
                      inspecionar propriedades da pasta atual.
                    </li>
                  </ul>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <Monitor className="w-6 h-6 text-sky-700 shrink-0" />
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        Explorador Unificado WazzimaGiygg
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tema ativo: {getSiteThemeDefinition(activeThemeId).name} (
                        {getSiteThemeDefinition(activeThemeId).era})
                      </p>
                    </div>
                  </div>
                  <p>
                    Navegador de arquivos integrado ao workspace com suporte a arquivos Firestore,
                    extensões do sistema (.app) e repositórios GitHub em rede.
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Projeto: {FIREBASE_META.projectId} · Repositórios: {repos.length} · Extensões:{' '}
                    {allSystemAppFiles.length}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Licenças: CC BY-SA 4.0 (conteúdo) · GNU GPL v2.0+ (código).
                  </p>
                </>
              )}
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              {onOpenHelpApp && (
                <button
                  type="button"
                  onClick={() => {
                    setExplorerHelpModalMode(null);
                    onOpenHelpApp();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                >
                  Abrir Central de Ajuda
                </button>
              )}
              <button
                type="button"
                onClick={() => setExplorerHelpModalMode(null)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

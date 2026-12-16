import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderGit2,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Monitor,
  Network,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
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
  JsonFileRecord,
  ProjectRecord,
  UpdateRecord,
  UsageLogRecord,
} from '../types';
import { computeFirestoreDocBytes, computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';

export type ExplorerCollectionName =
  | 'projects'
  | 'updates'
  | 'json_files'
  | 'admin_invites'
  | 'usage_logs';

export type ExplorerInitialLocation = 'root' | 'db' | 'network';

export type ExplorerClassificationFilter =
  | 'all'
  | 'folder'
  | 'text'
  | 'code'
  | 'image'
  | 'document'
  | 'binary';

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

export type ExplorerAnyFileItem = ExplorerTextFileItem | ExplorerRepoFileItem;

interface ExplorerFolderNode {
  id: string;
  name: string;
  subtitle: string;
  typeLabel: string;
  kind: 'drive-db' | 'drive-network' | 'db-collection' | 'db-subfolder' | 'repo-root' | 'repo-dir';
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
  initialLocation?: ExplorerInitialLocation;
  onOpenJsonUpload?: () => void;
  onDeleteDocument?: (collectionName: ExplorerCollectionName, docId: string) => Promise<void>;
  onOpenDatabasePanel?: () => void;
}

function getInitialPath(initialLocation: ExplorerInitialLocation): string[] {
  if (initialLocation === 'db') return ['db'];
  if (initialLocation === 'network') return ['network'];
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
  initialLocation = 'root',
  onOpenJsonUpload,
  onDeleteDocument,
  onOpenDatabasePanel,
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
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<ExplorerTextFileItem | null>(null);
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
          deletable: Boolean(onDeleteDocument),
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
          deletable: Boolean(onDeleteDocument),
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

  // Classification counts for indexed repo files
  const indexedRepoStats = useMemo(() => {
    const counts: Record<RepoFileClassification, number> = {
      folder: 0,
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
  }, [allIndexedRepoFiles, activeRepoName, repoTrees]);

  // Root drives ("Este Computador")
  const rootDrives = useMemo<ExplorerFolderNode[]>(() => {
    const dbTotalBytes = allDbTextFiles.reduce((s, f) => s + f.sizeBytes, 0);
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
  }, [allDbTextFiles, dbCollectionFolders.length, repos]);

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
        folders = [...rootDrives, ...dbCollectionFolders, ...repoNetworkNodes].filter(
          (fl) => fl.name.toLowerCase().includes(q) || fl.subtitle.toLowerCase().includes(q)
        );
        files = [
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

  const getFileTextPayload = (file: ExplorerAnyFileItem): string | null => {
    if (file.kind === 'db') {
      return JSON.stringify(file.rawObject, null, 2);
    }
    return repoFileContents[file.key]?.textContent ?? null;
  };

  const handleDownloadFile = async (
    file: ExplorerAnyFileItem,
    extOverride?: 'txt' | 'json'
  ) => {
    if (file.kind === 'db') {
      const ext = extOverride || 'txt';
      const content = JSON.stringify(file.rawObject, null, 2);
      const mime = ext === 'txt' ? 'text/plain;charset=utf-8;' : 'application/json;charset=utf-8;';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = file.fileName.replace(/\.txt$/i, '');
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

  return (
    <div
      onClick={() => setExplorerContextMenu(null)}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[560px] relative select-none"
    >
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
                : idx === 0 && seg === 'network'
                ? `Ambiente de Rede (${GITHUB_ORG_OR_USER})`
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

      {/* Classification Filter Strip (when inside Network Neighborhood or Repo) */}
      {isNetworkScope && (
        <div className="bg-slate-50/70 border-b border-slate-200 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-500 font-medium mr-1">Classificação:</span>
            {CLASSIFICATION_FILTERS.map((cf) => {
              const isActive = classificationFilter === cf.id;
              const count =
                cf.id === 'all'
                  ? indexedRepoStats.totalFiles
                  : indexedRepoStats.counts[cf.id as RepoFileClassification] || 0;
              return (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => {
                    setClassificationFilter(cf.id);
                    if (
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
            {indexedRepoStats.indexedRepoCount}/{repos.length} repo(s) indexado(s)
            {rateLimit.coreRemaining !== null ? ` · API GitHub: ${rateLimit.coreRemaining}/${rateLimit.coreLimit}` : ''}
          </span>
        </div>
      )}

      {/* Main 3-Pane Explorer Area */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[390px] max-h-[540px]">
        {/* Left Navigation Tree (Este Computador: Banco Central + Ambiente de Rede) */}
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
              <span className="font-mono text-[11px] text-slate-500">2</span>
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

          {/* Drive 2: Ambiente de Rede (Repositórios GitHub) */}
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
                      setNotepadFile(file);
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
                        setNotepadFile(file);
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
                        {file.kind === 'repo-file' ? file.subtitle : `/${file.collection}`}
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
                    onClick={() => setNotepadFile(selectedFile)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Abrir
                  </button>
                </div>

                <div className="px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center gap-1.5 bg-white/60">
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

                {selectedFile.kind === 'db' ? (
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
      <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 tabular-nums">
        <span>
          {visibleFolders.length} pasta(s)/locais · {visibleFiles.length} arquivo(s)
        </span>
        <span className="truncate">
          {selectedFile
            ? `${selectedFile.fileName} (${selectedFile.typeLabel} · ${formatBytes(selectedFile.sizeBytes)})`
            : selectedFolder
            ? `${selectedFolder.name} (${selectedFolder.typeLabel})`
            : currentPath.length === 0
            ? 'Este Computador (Banco Central + Ambiente de Rede)'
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
            </>
          )}
          {explorerContextMenu.file && (
            <>
              <button
                type="button"
                onClick={() => {
                  setNotepadFile(explorerContextMenu.file!);
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 hover:text-sky-900 text-left font-medium cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-sky-700" />
                <span>
                  {explorerContextMenu.file.kind === 'repo-file' &&
                  explorerContextMenu.file.isImagePreviewable
                    ? 'Visualizar imagem'
                    : 'Abrir no Bloco de Notas'}
                </span>
              </button>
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
                  void handleDownloadFile(explorerContextMenu.file!, 'txt');
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {explorerContextMenu.file.kind === 'db' ? 'Baixar como .txt' : 'Baixar arquivo'}
                </span>
              </button>
              {explorerContextMenu.file.kind === 'db' && (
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
                {notepadFile.kind === 'db'
                  ? `Pasta: /${notepadFile.collection}${notepadFile.subfolder ? `/${notepadFile.subfolder}` : ''} · ${formatBytes(notepadFile.sizeBytes)}`
                  : `\\\\${GITHUB_ORG_OR_USER}\\${notepadFile.repoName}\\${notepadFile.path.replace(/\//g, '\\')} · ${formatBytes(notepadFile.sizeBytes)}`}
              </span>
              <div className="flex items-center gap-1.5">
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
                  <span>{notepadFile.kind === 'db' ? 'Salvar .txt' : 'Baixar'}</span>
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

            {notepadFile.kind === 'db' ? (
              <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
                {JSON.stringify(notepadFile.rawObject, null, 2)}
              </pre>
            ) : loadingFileKey === notepadFile.key ? (
              <div className="p-10 flex-1 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                <RefreshCw className="w-6 h-6 text-sky-600 animate-spin" />
                <span>Baixando conteúdo do arquivo...</span>
              </div>
            ) : notepadFile.isImagePreviewable ? (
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
    </div>
  );
};

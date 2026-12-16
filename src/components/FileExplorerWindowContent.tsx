import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Database,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { FIREBASE_META } from '../firebase';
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

export interface ExplorerTextFileItem {
  key: string;
  collection: ExplorerCollectionName;
  subfolder?: string;
  id: string;
  fileName: string;
  originalName: string;
  subtitle: string;
  sizeBytes: number;
  payloadBytes: number;
  updatedAtLabel: string;
  updatedAtMs: number;
  deletable: boolean;
  rawObject: Record<string, unknown>;
}

interface ExplorerFolderNode {
  id: string;
  name: string;
  collection: ExplorerCollectionName;
  subfolder?: string;
  description: string;
  itemCount: number;
  totalBytes: number;
}

interface FileExplorerWindowContentProps {
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  jsonFiles: JsonFileRecord[];
  adminInvites: AdminInviteRecord[];
  usageLogs: UsageLogRecord[];
  onOpenJsonUpload?: () => void;
  onDeleteDocument?: (collectionName: ExplorerCollectionName, docId: string) => Promise<void>;
  onOpenDatabasePanel?: () => void;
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

export const FileExplorerWindowContent: React.FC<FileExplorerWindowContentProps> = ({
  isAdmin,
  isPrimaryAdmin,
  projects,
  updates,
  jsonFiles,
  adminInvites,
  usageLogs,
  onOpenJsonUpload,
  onDeleteDocument,
  onOpenDatabasePanel,
}) => {
  // Navigation path: [] = Root, ['updates'] = collection folder, ['json_files', 'configs'] = subfolder
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [history, setHistory] = useState<string[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [viewMode, setViewMode] = useState<'grid' | 'details'>('grid');
  const [showPreviewPane, setShowPreviewPane] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'name' | 'sizeDesc' | 'dateDesc'>('name');

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [notepadFile, setNotepadFile] = useState<ExplorerTextFileItem | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<ExplorerTextFileItem | null>(null);
  const [explorerContextMenu, setExplorerContextMenu] = useState<{
    x: number;
    y: number;
    folder?: ExplorerFolderNode;
    file?: ExplorerTextFileItem;
  } | null>(null);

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

  // All JSON documents classified as "Arquivo de texto"
  const allTextFiles = useMemo<ExplorerTextFileItem[]>(() => {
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
        key: `projects/${p.id}`,
        collection: 'projects',
        id: p.id,
        fileName: toTextFileName(`${p.prefix}_${p.name}`),
        originalName: `${p.prefix} · ${p.name}`,
        subtitle: p.published ? 'Público' : 'Rascunho',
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
        key: `updates/${u.id}`,
        collection: 'updates',
        id: u.id,
        fileName: toTextFileName(u.updateCode),
        originalName: u.updateCode,
        subtitle: `${u.projectName} · ${u.category}`,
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
        key: `json_files/${jf.id}`,
        collection: 'json_files',
        subfolder: (jf.folder || 'geral').trim() || 'geral',
        id: jf.id,
        fileName: toTextFileName(jf.fileName),
        originalName: jf.fileName,
        subtitle: `Subpasta: ${jf.folder || 'geral'}`,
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
          key: `admin_invites/${inv.id}`,
          collection: 'admin_invites',
          id: inv.id,
          fileName: toTextFileName(inv.email),
          originalName: inv.email,
          subtitle: inv.label,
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
          key: `usage_logs/${log.id}`,
          collection: 'usage_logs',
          id: log.id,
          fileName: `usage_${log.dateKey}.txt`,
          originalName: `usage_${log.dateKey}.json`,
          subtitle: `${log.reads} leituras · ${log.writes} gravações`,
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

  // Collections classified as Folders ("Pastas")
  const collectionFolders = useMemo<ExplorerFolderNode[]>(() => {
    const cols: ExplorerCollectionName[] = isAdmin
      ? ['updates', 'projects', 'json_files', 'admin_invites', 'usage_logs']
      : ['updates', 'projects', 'json_files'];

    return cols.map((col) => {
      const files = allTextFiles.filter((f) => f.collection === col);
      return {
        id: `folder:${col}`,
        name: COLLECTION_META[col].label,
        collection: col,
        description: COLLECTION_META[col].description,
        itemCount: files.length,
        totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
      };
    });
  }, [allTextFiles, isAdmin]);

  // Subfolders inside json_files
  const jsonSubfolders = useMemo<ExplorerFolderNode[]>(() => {
    const map = new Map<string, ExplorerTextFileItem[]>();
    for (const f of allTextFiles) {
      if (f.collection !== 'json_files') continue;
      const folder = f.subfolder || 'geral';
      const arr = map.get(folder) || [];
      arr.push(f);
      map.set(folder, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
      .map(([folderName, files]) => ({
        id: `folder:json_files/${folderName}`,
        name: folderName,
        collection: 'json_files',
        subfolder: folderName,
        description: `Subpasta lógica em json_files`,
        itemCount: files.length,
        totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
      }));
  }, [allTextFiles]);

  // Visible folders & text files for currentPath + searchQuery
  const { visibleFolders, visibleFiles } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let folders: ExplorerFolderNode[] = [];
    let files: ExplorerTextFileItem[] = [];

    if (q) {
      // OS-style recursive search across current scope (or entire root)
      if (currentPath.length === 0) {
        folders = [...collectionFolders, ...jsonSubfolders].filter(
          (fl) =>
            fl.name.toLowerCase().includes(q) || fl.description.toLowerCase().includes(q)
        );
        files = allTextFiles.filter(
          (f) =>
            f.fileName.toLowerCase().includes(q) ||
            f.originalName.toLowerCase().includes(q) ||
            f.subtitle.toLowerCase().includes(q) ||
            JSON.stringify(f.rawObject).toLowerCase().includes(q)
        );
      } else if (currentPath.length === 1) {
        const col = currentPath[0] as ExplorerCollectionName;
        if (col === 'json_files') {
          folders = jsonSubfolders.filter((fl) => fl.name.toLowerCase().includes(q));
        }
        files = allTextFiles.filter(
          (f) =>
            f.collection === col &&
            (f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              f.subtitle.toLowerCase().includes(q) ||
              JSON.stringify(f.rawObject).toLowerCase().includes(q))
        );
      } else {
        const col = currentPath[0] as ExplorerCollectionName;
        const sub = currentPath[1];
        files = allTextFiles.filter(
          (f) =>
            f.collection === col &&
            f.subfolder === sub &&
            (f.fileName.toLowerCase().includes(q) ||
              f.originalName.toLowerCase().includes(q) ||
              JSON.stringify(f.rawObject).toLowerCase().includes(q))
        );
      }
    } else if (currentPath.length === 0) {
      folders = collectionFolders;
      files = [];
    } else if (currentPath.length === 1) {
      const col = currentPath[0] as ExplorerCollectionName;
      if (col === 'json_files') {
        folders = jsonSubfolders;
        files = [];
      } else {
        files = allTextFiles.filter((f) => f.collection === col);
      }
    } else {
      const col = currentPath[0] as ExplorerCollectionName;
      const sub = currentPath[1];
      files = allTextFiles.filter((f) => f.collection === col && f.subfolder === sub);
    }

    const sortedFiles = [...files].sort((a, b) => {
      if (sortBy === 'sizeDesc') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'dateDesc') return b.updatedAtMs - a.updatedAtMs;
      return a.fileName.localeCompare(b.fileName, 'pt-BR');
    });

    return { visibleFolders: folders, visibleFiles: sortedFiles };
  }, [currentPath, searchQuery, collectionFolders, jsonSubfolders, allTextFiles, sortBy]);

  const selectedFile = useMemo(
    () => visibleFiles.find((f) => f.key === selectedItemId) || null,
    [visibleFiles, selectedItemId]
  );

  const selectedFolder = useMemo(
    () => visibleFolders.find((fl) => fl.id === selectedItemId) || null,
    [visibleFolders, selectedItemId]
  );

  const handleDownloadFile = (file: ExplorerTextFileItem, ext: 'txt' | 'json') => {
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
  };

  const handleCopyContent = async (file: ExplorerTextFileItem) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(file.rawObject, null, 2));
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
    if (folder.subfolder) {
      navigateTo([folder.collection, folder.subfolder]);
    } else {
      navigateTo([folder.collection]);
    }
  };

  return (
    <div
      onClick={() => setExplorerContextMenu(null)}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[540px] relative select-none"
    >
      {/* OS Top Toolbar: Navigation + Address Bar + Search + View Switcher */}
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
        </div>

        {/* OS Address / Breadcrumb Bar */}
        <div className="flex-1 min-w-[200px] h-8 px-2.5 bg-white border border-slate-300 rounded-lg flex items-center gap-1 overflow-x-auto text-xs">
          <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0 mr-1" />
          <button
            type="button"
            onClick={() => navigateTo([])}
            className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-medium text-slate-800 whitespace-nowrap cursor-pointer"
          >
            Banco Central ({FIREBASE_META.projectId})
          </button>
          {currentPath.map((seg, idx) => (
            <React.Fragment key={`bc-${seg}-${idx}`}>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => navigateTo(currentPath.slice(0, idx + 1))}
                className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-mono text-slate-900 whitespace-nowrap cursor-pointer"
              >
                {seg}
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar pastas e textos..."
            className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* Secondary Command Ribbon (New File, Sort, View Mode, Preview Toggle) */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && onOpenJsonUpload && (
            <button
              type="button"
              onClick={onOpenJsonUpload}
              className="inline-flex items-center gap-1.5 h-8 px-3 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Arquivo de Texto</span>
            </button>
          )}
          {onOpenDatabasePanel && (
            <button
              type="button"
              onClick={onOpenDatabasePanel}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-emerald-700" />
              <span>Cotas &amp; JSON Firestore</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'sizeDesc' | 'dateDesc')}
            aria-label="Ordenar arquivos"
            className="h-8 px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="name">Ordenar: Nome</option>
            <option value="sizeDesc">Ordenar: Maior tamanho</option>
            <option value="dateDesc">Ordenar: Mais recente</option>
          </select>

          <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Ícones grandes"
              className={`h-8 px-2.5 inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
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
              className={`h-8 px-2.5 inline-flex items-center gap-1 border-l border-slate-200 cursor-pointer ${
                viewMode === 'details'
                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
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
            className={`h-8 px-2.5 inline-flex items-center gap-1.5 border rounded-lg cursor-pointer ${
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

      {/* Main 3-Pane Explorer Area */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[390px] max-h-[540px]">
        {/* Left Navigation Tree (Folders) */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-2.5 overflow-y-auto space-y-1">
          <p className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Pastas (Coleções)
          </p>
          <button
            type="button"
            onClick={() => navigateTo([])}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
              currentPath.length === 0
                ? 'bg-emerald-100 text-emerald-950 font-semibold'
                : 'text-slate-700 hover:bg-slate-200/60'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">Raiz (Todas as Pastas)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500">{collectionFolders.length}</span>
          </button>

          <div className="pl-2 space-y-0.5">
            {collectionFolders.map((folder) => {
              const isSelected = currentPath[0] === folder.collection && currentPath.length === 1;
              const isExpanded = currentPath[0] === folder.collection;
              return (
                <div key={folder.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => openFolderNode(folder)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                      isSelected
                        ? 'bg-sky-100 text-sky-950 font-semibold'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {isExpanded ? (
                        <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <span className="font-mono truncate">{folder.name}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {folder.itemCount}
                    </span>
                  </button>

                  {folder.collection === 'json_files' && jsonSubfolders.length > 0 && (
                    <div className="pl-4 space-y-0.5">
                      {jsonSubfolders.map((sub) => {
                        const isSubActive =
                          currentPath[0] === 'json_files' && currentPath[1] === sub.subfolder;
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
                              <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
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
        </aside>

        {/* Center Main File/Folder View */}
        <div
          className={`${
            showPreviewPane ? 'lg:col-span-5' : 'lg:col-span-9'
          } overflow-y-auto p-3 bg-white`}
        >
          {visibleFolders.length === 0 && visibleFiles.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-6 text-xs text-slate-500 space-y-2">
              <FolderOpen className="w-8 h-8 text-slate-300" />
              <p className="font-medium text-slate-700">Esta pasta está vazia.</p>
              <p>Nenhum arquivo de texto ou subpasta correspondente encontrado.</p>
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
                    title={`${folder.name} · Pasta (${folder.itemCount} arquivo(s) de texto) · Clique duplo para abrir`}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      isSel
                        ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                        : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <Folder className="w-10 h-10 text-amber-500 fill-amber-100" />
                    <span className="text-xs font-mono font-semibold text-slate-900 break-all line-clamp-2">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Pasta · {folder.itemCount} arq.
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
                    title={`${file.fileName} · Arquivo de texto (${formatBytes(file.sizeBytes)}) · Clique duplo para abrir`}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                      isSel
                        ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                        : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <FileText className="w-10 h-10 text-sky-700" />
                    <span className="text-xs font-mono font-medium text-slate-900 break-all line-clamp-2">
                      {file.fileName}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Arquivo de texto · {formatBytes(file.sizeBytes)}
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
                  <th className="py-2 px-2.5">Tipo</th>
                  <th className="py-2 px-2.5">Modificado em</th>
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
                          <Folder className="w-4 h-4 text-amber-500 fill-amber-100 shrink-0" />
                          <span>{folder.name}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-slate-600">Pasta</td>
                      <td className="py-2 px-2.5 text-slate-500">—</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatBytes(folder.totalBytes)} ({folder.itemCount})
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
                          <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                          <span className="truncate max-w-[200px]">{file.fileName}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">
                        Arquivo de texto
                      </td>
                      <td className="py-2 px-2.5 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                        {file.updatedAtLabel}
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
                    <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                        {selectedFile.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tipo: Arquivo de texto · {formatBytes(selectedFile.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotepadFile(selectedFile)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 shrink-0 cursor-pointer"
                  >
                    Abrir
                  </button>
                </div>

                <div className="px-3.5 py-2 border-b border-slate-200 flex flex-wrap items-center gap-1.5 bg-white/60">
                  <button
                    type="button"
                    onClick={() => void handleCopyContent(selectedFile)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                  >
                    {copiedKey === selectedFile.key ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar texto</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(selectedFile, 'txt')}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Baixar .txt</span>
                  </button>
                  {selectedFile.deletable && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFile(selectedFile)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Excluir</span>
                    </button>
                  )}
                </div>

                <pre className="p-3.5 text-[11px] font-mono text-slate-800 overflow-auto flex-1 leading-relaxed select-text">
                  {JSON.stringify(selectedFile.rawObject, null, 2)}
                </pre>
              </>
            ) : selectedFolder ? (
              <div className="p-5 m-auto text-center space-y-2.5 max-w-xs">
                <Folder className="w-12 h-12 text-amber-500 fill-amber-100 mx-auto" />
                <div>
                  <p className="text-xs font-mono font-bold text-slate-900">
                    {selectedFolder.name}
                  </p>
                  <p className="text-[11px] text-slate-500">Tipo: Pasta</p>
                </div>
                <p className="text-xs text-slate-600">{selectedFolder.description}</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  {selectedFolder.itemCount} arquivo(s) de texto · {formatBytes(selectedFolder.totalBytes)}
                </p>
                <button
                  type="button"
                  onClick={() => openFolderNode(selectedFolder)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  Abrir pasta
                </button>
              </div>
            ) : (
              <div className="p-6 m-auto text-center text-xs text-slate-500 space-y-1.5">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-medium text-slate-700">Visualizador de Arquivos</p>
                <p>
                  Clique em uma pasta ou arquivo de texto para visualizar os detalhes, ou clique duas vezes para abrir.
                </p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* OS Status Bar */}
      <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
        <span>
          {visibleFolders.length} pasta(s) · {visibleFiles.length} arquivo(s) de texto
        </span>
        <span className="truncate">
          {selectedFile
            ? `${selectedFile.fileName} (Arquivo de texto · ${formatBytes(selectedFile.sizeBytes)})`
            : selectedFolder
            ? `${selectedFolder.name} (Pasta · ${selectedFolder.itemCount} itens)`
            : `/${currentPath.join('/')}`}
        </span>
      </div>

      {/* Explorer Right-Click Context Menu */}
      {explorerContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(explorerContextMenu.x, typeof window !== 'undefined' ? window.innerWidth - 210 : explorerContextMenu.x)}px`,
            top: `${Math.min(explorerContextMenu.y, typeof window !== 'undefined' ? window.innerHeight - 210 : explorerContextMenu.y)}px`,
          }}
          className="fixed z-[90] w-52 bg-white border border-slate-300 rounded-lg shadow-xl p-1 text-xs text-slate-800"
        >
          {explorerContextMenu.folder && (
            <button
              type="button"
              onClick={() => {
                openFolderNode(explorerContextMenu.folder!);
                setExplorerContextMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 hover:text-sky-900 text-left font-medium cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
              <span>Abrir pasta</span>
            </button>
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
                <span>Abrir no Bloco de Notas</span>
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
                <span>Copiar conteúdo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadFile(explorerContextMenu.file!, 'txt');
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar como .txt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadFile(explorerContextMenu.file!, 'json');
                  setExplorerContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar fonte (.json)</span>
              </button>
              {explorerContextMenu.file.deletable && (
                <>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteFile(explorerContextMenu.file!);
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

      {/* OS Text Viewer ("Bloco de Notas") Modal */}
      {notepadFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Bloco de Notas — ${notepadFile.fileName}`}
          className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setNotepadFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                <span className="text-xs font-mono font-bold text-slate-900 truncate">
                  {notepadFile.fileName} — Bloco de Notas (Arquivo de texto)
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
              <span className="font-mono text-[11px] text-slate-500">
                Pasta: /{notepadFile.collection}
                {notepadFile.subfolder ? `/${notepadFile.subfolder}` : ''} · {formatBytes(notepadFile.sizeBytes)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyContent(notepadFile)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                >
                  {copiedKey === notepadFile.key ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar texto</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadFile(notepadFile, 'txt')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Salvar .txt</span>
                </button>
              </div>
            </div>

            <pre className="p-4 text-xs font-mono text-slate-900 overflow-auto flex-1 leading-relaxed bg-white select-text">
              {JSON.stringify(notepadFile.rawObject, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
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
                Isso removerá permanentemente <span className="font-mono font-semibold">{confirmDeleteFile.fileName}</span> da pasta{' '}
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

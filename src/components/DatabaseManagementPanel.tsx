import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { FIREBASE_META } from '../firebase';
import {
  AdminInviteRecord,
  FIRESTORE_SPARK_QUOTAS,
  JsonFileRecord,
  ProjectRecord,
  UpdateRecord,
  UsageLogRecord,
} from '../types';
import {
  BrowserMemoryInfo,
  computeFirestoreDocBytes,
  computeJsonBytes,
  formatBytes,
  SessionTelemetry,
} from '../utils/firebaseTelemetry';
import { MultiRepoDatabaseManager } from './MultiRepoDatabaseManager';
import { FileExplorerWindowContent } from './FileExplorerWindowContent';
import { DatePeriodFilterBar } from './DatePeriodFilterBar';
import {
  collectAvailableYears,
  createDefaultDateFilter,
  DateFilterValue,
  extractDocumentDate,
  isDateFilterActive,
  matchesDateFilter,
} from '../utils/dateFilter';

export type ManagedCollectionName =
  | 'projects'
  | 'updates'
  | 'json_files'
  | 'admin_invites'
  | 'usage_logs';

export interface UnifiedJsonDocument {
  key: string;
  collection: ManagedCollectionName;
  id: string;
  label: string;
  subtitle: string;
  sizeBytes: number;
  payloadBytes: number;
  updatedAtLabel: string;
  deletable: boolean;
  rawObject: Record<string, unknown>;
}

interface DatabaseManagementPanelProps {
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  jsonFiles: JsonFileRecord[];
  adminInvites: AdminInviteRecord[];
  usageLogs: UsageLogRecord[];
  telemetry: SessionTelemetry;
  browserMemory: BrowserMemoryInfo;
  onRefreshMemory: () => void;
  onSyncUsageToFirestore: () => Promise<void>;
  onResetSessionTelemetry: () => void;
  onOpenJsonUpload: () => void;
  onDeleteDocument: (collectionName: ManagedCollectionName, docId: string) => Promise<void>;
  onRecordTelemetry: (delta: { reads?: number; deletes?: number; bytesRead?: number }) => void;
  onImportJsonToLocalStore: (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => Promise<void>;
  onOpenFileExplorer?: () => void;
  syncingUsage: boolean;
  onSignIn: () => void;
}

function serializeFirestoreValue(val: unknown): unknown {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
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

export const DatabaseManagementPanel: React.FC<DatabaseManagementPanelProps> = ({
  isAdmin,
  isPrimaryAdmin,
  projects,
  updates,
  jsonFiles,
  adminInvites,
  usageLogs,
  telemetry,
  browserMemory,
  onRefreshMemory,
  onSyncUsageToFirestore,
  onResetSessionTelemetry,
  onOpenJsonUpload,
  onDeleteDocument,
  onRecordTelemetry,
  onImportJsonToLocalStore,
  onOpenFileExplorer,
  syncingUsage,
  onSignIn,
}) => {
  const [scopeTab, setScopeTab] = useState<'local' | 'explorer' | 'repos'>('local');
  const [collectionFilter, setCollectionFilter] = useState<'all' | ManagedCollectionName>('all');
  const [jsonSearch, setJsonSearch] = useState('');
  const [docDateFilter, setDocDateFilter] = useState<DateFilterValue>(() => createDefaultDateFilter());
  const [sortBy, setSortBy] = useState<'sizeDesc' | 'collection' | 'label'>('sizeDesc');
  const [selectedDocKey, setSelectedDocKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const unifiedDocs = useMemo<UnifiedJsonDocument[]>(() => {
    const docs: UnifiedJsonDocument[] = [];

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
      docs.push({
        key: `projects/${p.id}`,
        collection: 'projects',
        id: p.id,
        label: `${p.prefix} · ${p.name}`,
        subtitle: p.published ? 'Público' : 'Rascunho',
        sizeBytes: computeFirestoreDocBytes('projects', p.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(p.updatedAt),
        deletable: isPrimaryAdmin,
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
        category: u.category,
        published: u.published,
        authorId: u.authorId,
        authorName: u.authorName,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      }) as Record<string, unknown>;
      docs.push({
        key: `updates/${u.id}`,
        collection: 'updates',
        id: u.id,
        label: u.updateCode,
        subtitle: `${u.projectName} · ${u.category}`,
        sizeBytes: computeFirestoreDocBytes('updates', u.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(u.updatedAt),
        deletable: isAdmin,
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
      docs.push({
        key: `json_files/${jf.id}`,
        collection: 'json_files',
        id: jf.id,
        label: jf.fileName,
        subtitle: `Pasta: ${jf.folder}`,
        sizeBytes: computeFirestoreDocBytes('json_files', jf.id, raw),
        payloadBytes: computeJsonBytes(raw),
        updatedAtLabel: formatTs(jf.updatedAt),
        deletable: isAdmin,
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
        docs.push({
          key: `admin_invites/${inv.id}`,
          collection: 'admin_invites',
          id: inv.id,
          label: inv.email,
          subtitle: inv.label,
          sizeBytes: computeFirestoreDocBytes('admin_invites', inv.id, raw),
          payloadBytes: computeJsonBytes(raw),
          updatedAtLabel: formatTs(inv.createdAt),
          deletable: isPrimaryAdmin,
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
        docs.push({
          key: `usage_logs/${log.id}`,
          collection: 'usage_logs',
          id: log.id,
          label: `usage_${log.dateKey}.json`,
          subtitle: `${log.reads} leituras · ${log.writes} gravações`,
          sizeBytes: computeFirestoreDocBytes('usage_logs', log.id, raw),
          payloadBytes: computeJsonBytes(raw),
          updatedAtLabel: formatTs(log.updatedAt),
          deletable: isPrimaryAdmin,
          rawObject: raw,
        });
      }
    }

    return docs;
  }, [projects, updates, jsonFiles, adminInvites, usageLogs, isAdmin, isPrimaryAdmin]);

  const storageBreakdown = useMemo(() => {
    const collections: ManagedCollectionName[] = isAdmin
      ? ['updates', 'projects', 'json_files', 'admin_invites', 'usage_logs']
      : ['updates', 'projects', 'json_files'];

    return collections.map((col) => {
      const items = unifiedDocs.filter((d) => d.collection === col);
      const totalBytes = items.reduce((sum, d) => sum + d.sizeBytes, 0);
      const maxDocBytes = items.reduce((max, d) => Math.max(max, d.sizeBytes), 0);
      return {
        collection: col,
        count: items.length,
        totalBytes,
        maxDocBytes,
        access: col === 'admin_invites' || col === 'usage_logs' ? 'Somente Admin' : 'Leitura pública / Escrita Admin',
      };
    });
  }, [unifiedDocs, isAdmin]);

  const totalDbBytes = useMemo(
    () => unifiedDocs.reduce((sum, d) => sum + d.sizeBytes, 0),
    [unifiedDocs]
  );

  const totalPayloadRamBytes = useMemo(
    () => unifiedDocs.reduce((sum, d) => sum + d.payloadBytes, 0),
    [unifiedDocs]
  );

  const maxDocAcrossDb = useMemo(
    () => unifiedDocs.reduce((max, d) => Math.max(max, d.sizeBytes), 0),
    [unifiedDocs]
  );

  const availableDocYears = useMemo(() => {
    return collectAvailableYears(unifiedDocs.map((d) => extractDocumentDate(d.rawObject)));
  }, [unifiedDocs]);

  const filteredDocs = useMemo(() => {
    const q = jsonSearch.trim().toLowerCase();
    const dateActive = isDateFilterActive(docDateFilter);
    const list = unifiedDocs.filter((docItem) => {
      if (collectionFilter !== 'all' && docItem.collection !== collectionFilter) return false;
      if (dateActive) {
        const docDate = extractDocumentDate(docItem.rawObject);
        if (!matchesDateFilter(docDate, docDateFilter)) {
          return false;
        }
      }
      if (q) {
        const serialized = JSON.stringify(docItem.rawObject).toLowerCase();
        if (
          !docItem.key.toLowerCase().includes(q) &&
          !docItem.label.toLowerCase().includes(q) &&
          !serialized.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'sizeDesc') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'collection') return a.collection.localeCompare(b.collection) || a.label.localeCompare(b.label);
      return a.label.localeCompare(b.label, 'pt-BR');
    });

    return list;
  }, [unifiedDocs, collectionFilter, jsonSearch, docDateFilter, sortBy]);

  const selectedDoc = useMemo(() => {
    if (!selectedDocKey) return filteredDocs[0] || null;
    return filteredDocs.find((d) => d.key === selectedDocKey) || filteredDocs[0] || null;
  }, [filteredDocs, selectedDocKey]);

  const todayPersistedLog = useMemo(
    () => usageLogs.find((l) => l.dateKey === telemetry.dateKey) || null,
    [usageLogs, telemetry.dateKey]
  );

  const combinedTodayReads = Math.max(telemetry.reads, todayPersistedLog?.reads || 0);
  const combinedTodayWrites = Math.max(telemetry.writes, todayPersistedLog?.writes || 0);
  const combinedTodayRealtime = Math.max(telemetry.realtimePushes, todayPersistedLog?.realtimePushes || 0);

  const handleDownloadSingleFile = (docItem: UnifiedJsonDocument, ext: 'txt' | 'json' = 'txt') => {
    const content = JSON.stringify(docItem.rawObject, null, 2);
    const mime = ext === 'txt' ? 'text/plain;charset=utf-8;' : 'application/json;charset=utf-8;';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docItem.collection}_${docItem.id}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadFullBackupJson = () => {
    const grouped: Record<string, Record<string, unknown>[]> = {
      projects: [],
      updates: [],
      json_files: [],
      ...(isAdmin ? { admin_invites: [], usage_logs: [] } : {}),
    };
    for (const d of unifiedDocs) {
      if (!grouped[d.collection]) grouped[d.collection] = [];
      grouped[d.collection].push(d.rawObject);
    }
    const bundle = {
      exportedAt: new Date().toISOString(),
      firebaseProjectId: FIREBASE_META.projectId,
      firestoreDatabaseId: FIREBASE_META.databaseId,
      totalDocuments: unifiedDocs.length,
      estimatedFirestoreBytes: totalDbBytes,
      collections: grouped,
    };
    const content = JSON.stringify(bundle, null, 2);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${FIREBASE_META.projectId}_firestore_backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async (docItem: UnifiedJsonDocument) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(docItem.rawObject, null, 2));
      setCopiedKey(docItem.key);
      setTimeout(() => setCopiedKey((prev) => (prev === docItem.key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleConfirmDelete = async (docItem: UnifiedJsonDocument) => {
    setDeletingKey(docItem.key);
    try {
      await onDeleteDocument(docItem.collection, docItem.id);
      setConfirmDeleteKey(null);
    } finally {
      setDeletingKey(null);
    }
  };

  const storagePercent = ((totalDbBytes / FIRESTORE_SPARK_QUOTAS.STORAGE_FREE_BYTES) * 100).toFixed(5);
  const readsPercent = Math.min(100, (combinedTodayReads / FIRESTORE_SPARK_QUOTAS.DAILY_READS) * 100);
  const writesPercent = Math.min(100, (combinedTodayWrites / FIRESTORE_SPARK_QUOTAS.DAILY_WRITES) * 100);
  const maxDocPercent = ((maxDocAcrossDb / FIRESTORE_SPARK_QUOTAS.DOC_MAX_BYTES) * 100).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Database Identity Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-700" />
            <h2 className="text-lg font-semibold text-slate-900">
              Banco de Dados Firebase · {FIREBASE_META.projectId}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
            <span>Instância: {FIREBASE_META.databaseId}</span>
            <span aria-hidden="true">·</span>
            <span>Auth: {FIREBASE_META.authDomain}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenFileExplorer && (
            <button
              type="button"
              onClick={onOpenFileExplorer}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
              <span>Abrir Explorador (Janela)</span>
            </button>
          )}
          <a
            href={FIREBASE_META.consoleDataUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <span>Console Dados</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={FIREBASE_META.consoleUsageUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <span>Console Cotas</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleDownloadFullBackupJson}
            disabled={unifiedDocs.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup Completo (.json)</span>
          </button>
        </div>
      </div>

      {/* Scope Switcher: Local Database, OS File Explorer, vs 7 WazzimaGiygg Repositories */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        <button
          type="button"
          onClick={() => setScopeTab('local')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            scopeTab === 'local' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Banco Central (Este Site)
        </button>
        <button
          type="button"
          onClick={() => setScopeTab('explorer')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            scopeTab === 'explorer' ? 'bg-white text-sky-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
          <span>Explorador de Arquivos (Pastas &amp; Textos)</span>
        </button>
        <button
          type="button"
          onClick={() => setScopeTab('repos')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            scopeTab === 'repos' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Outros 7 Projetos (Repositórios WazzimaGiygg)
        </button>
      </div>

      {scopeTab === 'explorer' ? (
        <FileExplorerWindowContent
          isAdmin={isAdmin}
          isPrimaryAdmin={isPrimaryAdmin}
          projects={projects}
          updates={updates}
          jsonFiles={jsonFiles}
          adminInvites={adminInvites}
          usageLogs={usageLogs}
          onOpenJsonUpload={onOpenJsonUpload}
          onDeleteDocument={onDeleteDocument}
        />
      ) : scopeTab === 'repos' ? (
        <MultiRepoDatabaseManager
          isAdmin={isAdmin}
          onRecordTelemetry={onRecordTelemetry}
          onImportJsonToLocalStore={onImportJsonToLocalStore}
        />
      ) : (
        <>

      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            Modo leitura pública: coleções privadas (<span className="font-mono">admin_invites</span>,{' '}
            <span className="font-mono">usage_logs</span> e rascunhos) exigem autenticação de administrador.
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="px-3 py-1.5 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Entrar como Admin
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip: Storage, Memory, Reads, Writes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Espaço no Firestore</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {formatBytes(totalDbBytes)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {unifiedDocs.length} docs · {storagePercent}% de 1 GiB
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Memória Ativa (RAM)</span>
            <button
              type="button"
              onClick={onRefreshMemory}
              title="Atualizar leitura de memória"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {browserMemory.supported && browserMemory.usedJSHeapBytes !== null
              ? formatBytes(browserMemory.usedJSHeapBytes)
              : formatBytes(totalPayloadRamBytes)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {browserMemory.supported && browserMemory.heapLimitBytes !== null
              ? `Snapshot: ${formatBytes(totalPayloadRamBytes)} · Limite JS: ${formatBytes(browserMemory.heapLimitBytes)}`
              : `Payload JSON carregado em RAM`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Leituras & Tempo Real (Hoje)</span>
            <span className="font-mono tabular-nums">{readsPercent.toFixed(2)}%</span>
          </div>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {combinedTodayReads.toLocaleString('pt-BR')}
          </p>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-600" style={{ width: `${Math.max(readsPercent, 1)}%` }} />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Tempo real: {combinedTodayRealtime} · Cota: 50.000/dia
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Gravações & Exclusões (Hoje)</span>
            <span className="font-mono tabular-nums">{writesPercent.toFixed(2)}%</span>
          </div>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {combinedTodayWrites.toLocaleString('pt-BR')}
          </p>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-slate-800" style={{ width: `${Math.max(writesPercent, 1)}%` }} />
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Exclusões: {telemetry.deletes} · Cota: 40.000/dia
          </p>
        </div>
      </div>

      {/* Collection Space & Usage Ledger Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Ocupação por Pasta (Coleção)
              </h3>
              <p className="text-xs text-slate-500">
                Coleções classificadas como Pastas · Maior arquivo de texto: <span className="font-mono tabular-nums">{formatBytes(maxDocAcrossDb)}</span> ({maxDocPercent}% do limite de 1 MiB)
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 border-r border-slate-200">Pasta (Coleção)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">Arquivos de Texto</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">Espaço</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">Maior Arquivo</th>
                  <th className="py-2.5 px-3">Política de Acesso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {storageBreakdown.map((row) => (
                  <tr key={row.collection} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono font-medium text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Folder className="w-3.5 h-3.5 text-amber-500 fill-amber-100 shrink-0" />
                        <span>/{row.collection}</span>
                        <span className="text-[10px] font-sans text-slate-500 font-normal">(Pasta)</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                      {row.count}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                      {formatBytes(row.totalBytes)}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-600">
                      {formatBytes(row.maxDocBytes)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{row.access}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Medição de Leituras & Gravações</h3>
              <p className="text-xs text-slate-500">
                Sessão local + histórico sincronizado em <span className="font-mono">/usage_logs</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onResetSessionTelemetry}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                Zerar local
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={syncingUsage}
                  onClick={() => void onSyncUsageToFirestore()}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {syncingUsage ? 'Salvando...' : 'Gravar snapshot'}
                </button>
              )}
            </div>
          </div>

          <div className="p-4 space-y-3 text-xs flex-1">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono tabular-nums">
              <div>
                <span className="block text-[11px] font-sans text-slate-500">Lido na sessão</span>
                <span className="text-sm font-semibold text-slate-900">{formatBytes(telemetry.bytesRead)}</span>
              </div>
              <div>
                <span className="block text-[11px] font-sans text-slate-500">Gravado na sessão</span>
                <span className="text-sm font-semibold text-slate-900">{formatBytes(telemetry.bytesWritten)}</span>
              </div>
            </div>

            {isAdmin ? (
              usageLogs.length === 0 ? (
                <p className="text-slate-500">
                  Nenhum registro diário salvo em <span className="font-mono">/usage_logs</span> ainda. Clique em &ldquo;Gravar snapshot&rdquo; para persistir o uso de hoje no Firestore.
                </p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-2.5">Data</th>
                        <th className="py-2 px-2.5 text-right">Leituras</th>
                        <th className="py-2 px-2.5 text-right">Gravações</th>
                        <th className="py-2 px-2.5 text-right">Volume</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {usageLogs.slice(0, 5).map((log) => (
                        <tr key={log.id}>
                          <td className="py-1.5 px-2.5 text-slate-800">{log.dateKey}</td>
                          <td className="py-1.5 px-2.5 text-right text-slate-700">{log.reads}</td>
                          <td className="py-1.5 px-2.5 text-right text-slate-700">{log.writes}</td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600">{formatBytes(log.bytesWritten)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <p className="text-slate-500">
                Os contadores diários da sessão são medidos localmente neste navegador. Entre como administrador para gravar e consultar o histórico em <span className="font-mono">/usage_logs</span>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Unified JSON Explorer across all Firebase collections */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Todos os Arquivos de Texto (JSON) nas Pastas do Firebase ({filteredDocs.length})
            </h3>
            <p className="text-xs text-slate-500">
              Todos os JSONs classificados como <strong>Arquivo de texto</strong> e coleções como <strong>Pastas</strong> em <span className="font-mono">{FIREBASE_META.databaseId}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={jsonSearch}
                onChange={(e) => setJsonSearch(e.target.value)}
                placeholder="Buscar pasta ou arquivo de texto..."
                className="h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value as 'all' | ManagedCollectionName)}
              aria-label="Filtrar pasta"
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">Todas as pastas</option>
              <option value="json_files">Pasta: /json_files</option>
              <option value="updates">Pasta: /updates</option>
              <option value="projects">Pasta: /projects</option>
              {isAdmin && <option value="admin_invites">Pasta: /admin_invites</option>}
              {isAdmin && <option value="usage_logs">Pasta: /usage_logs</option>}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'sizeDesc' | 'collection' | 'label')}
              aria-label="Ordenar arquivos"
              className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="sizeDesc">Maior tamanho primeiro</option>
              <option value="collection">Por pasta</option>
              <option value="label">Por nome / ID</option>
            </select>

            <DatePeriodFilterBar
              value={docDateFilter}
              onChange={setDocDateFilter}
              availableYears={availableDocYears}
              compact
            />

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenJsonUpload}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Arquivo Texto</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Document List Table */}
          <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                <tr className="text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 border-r border-slate-200">Pasta (Coleção)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">Arquivo de Texto</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">Bytes</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-slate-500">
                      Nenhum arquivo de texto encontrado para os filtros atuais.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((docItem) => {
                    const isSelected = selectedDoc?.key === docItem.key;
                    return (
                      <tr
                        key={docItem.key}
                        onClick={() => setSelectedDocKey(docItem.key)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>/{docItem.collection}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">
                          <p className="font-mono font-medium text-slate-900 truncate max-w-[240px] flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                            <span className="truncate">{docItem.label}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                            Arquivo de texto · {docItem.subtitle} · {docItem.updatedAtLabel}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatBytes(docItem.sizeBytes)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {confirmDeleteKey === docItem.key ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingKey === docItem.key}
                                onClick={() => void handleConfirmDelete(docItem)}
                                className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDownloadSingleFile(docItem, 'txt')}
                                title="Baixar arquivo de texto (.txt)"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {docItem.deletable && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(docItem.key)}
                                  title="Excluir arquivo do Firestore"
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Right: Live Text File Inspector */}
          <div className="lg:col-span-5 bg-slate-50 flex flex-col max-h-[460px]">
            {selectedDoc ? (
              <>
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                    <div className="min-w-0">
                      <span className="block font-mono text-xs font-semibold text-slate-900 truncate">
                        {selectedDoc.key}
                      </span>
                      <span className="block text-[10px] text-slate-500">
                        Tipo: Arquivo de texto · Pasta: /{selectedDoc.collection}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyJson(selectedDoc)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      {copiedKey === selectedDoc.key ? (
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
                      onClick={() => handleDownloadSingleFile(selectedDoc, 'txt')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.txt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSingleFile(selectedDoc, 'json')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                    >
                      <span>.json</span>
                    </button>
                  </div>
                </div>

                <div className="px-4 py-2 border-b border-slate-200 text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-2 tabular-nums">
                  <span>Payload: {formatBytes(selectedDoc.payloadBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Firestore estimado: {formatBytes(selectedDoc.sizeBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {((selectedDoc.sizeBytes / FIRESTORE_SPARK_QUOTAS.DOC_MAX_BYTES) * 100).toFixed(3)}% de 1 MiB
                  </span>
                </div>

                <pre className="p-4 text-xs font-mono text-slate-800 overflow-auto flex-1 leading-relaxed">
                  {JSON.stringify(selectedDoc.rawObject, null, 2)}
                </pre>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500 m-auto">
                Selecione um arquivo de texto à esquerda para visualizar o conteúdo.
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

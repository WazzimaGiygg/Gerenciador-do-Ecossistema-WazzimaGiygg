import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderGit2,
  Lock,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  ExternalRepoDatabaseConfig,
  getConsoleDataUrl,
  getConsoleUsageUrl,
  WAZZIMAGIYGG_REPOSITORIES,
} from '../config/externalRepos';
import {
  deleteExternalFirestoreDocument,
  ExternalScannedDoc,
  fetchGitHubRawJson,
  fetchGitHubRepoJsonFiles,
  GitHubJsonFileEntry,
  RepositoryScanResult,
  scanRepositoryFirestore,
  scanSingleCollection,
} from '../services/externalRepoService';
import { FIRESTORE_SPARK_QUOTAS } from '../types';
import { computeJsonBytes, formatBytes } from '../utils/firebaseTelemetry';
import { DatePeriodFilterBar } from './DatePeriodFilterBar';
import {
  collectAvailableYears,
  createDefaultDateFilter,
  DateFilterValue,
  extractDocumentDate,
  formatDateShortPt,
  isDateFilterActive,
  matchesDateFilter,
} from '../utils/dateFilter';

interface MultiRepoDatabaseManagerProps {
  isAdmin: boolean;
  onRecordTelemetry: (delta: { reads?: number; deletes?: number; bytesRead?: number }) => void;
  onImportJsonToLocalStore: (data: {
    fileName: string;
    folder: string;
    description: string;
    payload: Record<string, unknown>;
    sizeBytes: number;
    published: boolean;
  }) => Promise<void>;
}

type InspectorTab = 'collections' | 'firestore_docs' | 'github_jsons';

export const MultiRepoDatabaseManager: React.FC<MultiRepoDatabaseManagerProps> = ({
  isAdmin,
  onRecordTelemetry,
  onImportJsonToLocalStore,
}) => {
  const [selectedRepoId, setSelectedRepoId] = useState<string>(WAZZIMAGIYGG_REPOSITORIES[0].id);
  const [scanResults, setScanResults] = useState<Record<string, RepositoryScanResult>>({});
  const [scanningRepoId, setScanningRepoId] = useState<string | null>(null);
  const [scanningAll, setScanningAll] = useState(false);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('collections');
  const [customCollection, setCustomCollection] = useState('');
  const [customQueryLoading, setCustomQueryLoading] = useState(false);
  const [docSearch, setDocSearch] = useState('');
  const [docDateFilter, setDocDateFilter] = useState<DateFilterValue>(() => createDefaultDateFilter());
  const [selectedDocKey, setSelectedDocKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // GitHub JSON files cache per repo
  const [githubFilesByRepo, setGithubFilesByRepo] = useState<Record<string, GitHubJsonFileEntry[]>>({});
  const [loadingGithubRepoId, setLoadingGithubRepoId] = useState<string | null>(null);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [selectedGithubFile, setSelectedGithubFile] = useState<{
    entry: GitHubJsonFileEntry;
    content: Record<string, unknown> | null;
    loading: boolean;
  } | null>(null);

  const selectedRepo = useMemo<ExternalRepoDatabaseConfig>(
    () => WAZZIMAGIYGG_REPOSITORIES.find((r) => r.id === selectedRepoId) || WAZZIMAGIYGG_REPOSITORIES[0],
    [selectedRepoId]
  );

  const activeScan = scanResults[selectedRepo.id] || null;
  const activeGithubFiles = githubFilesByRepo[selectedRepo.id] || [];

  const handleScanRepo = async (repo: ExternalRepoDatabaseConfig) => {
    setScanningRepoId(repo.id);
    setActionFeedback(null);
    try {
      const result = await scanRepositoryFirestore(repo, 40);
      setScanResults((prev) => ({ ...prev, [repo.id]: result }));
      onRecordTelemetry({ reads: result.totalReads, bytesRead: result.totalBytes });
    } finally {
      setScanningRepoId(null);
    }
  };

  const handleScanAllRepos = async () => {
    setScanningAll(true);
    setActionFeedback(null);
    try {
      for (const repo of WAZZIMAGIYGG_REPOSITORIES) {
        setScanningRepoId(repo.id);
        const result = await scanRepositoryFirestore(repo, 25);
        setScanResults((prev) => ({ ...prev, [repo.id]: result }));
        onRecordTelemetry({ reads: result.totalReads, bytesRead: result.totalBytes });
      }
    } finally {
      setScanningRepoId(null);
      setScanningAll(false);
    }
  };

  const handleCustomCollectionQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customCollection.trim();
    if (!trimmed) return;
    setCustomQueryLoading(true);
    setActionFeedback(null);

    try {
      const { status, docs } = await scanSingleCollection(selectedRepo.firestoreDatabaseId, trimmed, 50);
      onRecordTelemetry({ reads: status.docCount > 0 ? status.docCount : 1, bytesRead: status.totalBytes });

      setScanResults((prev) => {
        const existing = prev[selectedRepo.id] || {
          repoId: selectedRepo.id,
          databaseId: selectedRepo.firestoreDatabaseId,
          scannedAt: new Date().toISOString(),
          collections: [],
          docs: [],
          totalBytes: 0,
          totalReads: 0,
        };

        const filteredCols = existing.collections.filter((c) => c.collection !== trimmed);
        const filteredDocs = existing.docs.filter((d) => d.collection !== trimmed);
        const nextCols = [status, ...filteredCols];
        const nextDocs = [...docs, ...filteredDocs];

        return {
          ...prev,
          [selectedRepo.id]: {
            ...existing,
            scannedAt: new Date().toISOString(),
            collections: nextCols,
            docs: nextDocs,
            totalBytes: nextDocs.reduce((sum, d) => sum + d.sizeBytes, 0),
          },
        };
      });
      setInspectorTab('firestore_docs');
      setCustomCollection('');
    } finally {
      setCustomQueryLoading(false);
    }
  };

  const handleLoadGithubJsons = async (repo: ExternalRepoDatabaseConfig) => {
    setLoadingGithubRepoId(repo.id);
    setGithubError(null);
    setInspectorTab('github_jsons');
    try {
      const list = await fetchGitHubRepoJsonFiles(repo.repoSlug, repo.branch);
      setGithubFilesByRepo((prev) => ({ ...prev, [repo.id]: list }));
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Erro ao listar JSONs no GitHub.');
    } finally {
      setLoadingGithubRepoId(null);
    }
  };

  const handleInspectGithubJson = async (entry: GitHubJsonFileEntry) => {
    setSelectedGithubFile({ entry, content: null, loading: true });
    try {
      const content = await fetchGitHubRawJson(entry.rawUrl);
      setSelectedGithubFile({ entry, content, loading: false });
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'Falha ao carregar JSON do GitHub.');
      setSelectedGithubFile(null);
    }
  };

  const handleImportGithubJsonToFirestore = async (
    entry: GitHubJsonFileEntry,
    content: Record<string, unknown>
  ) => {
    if (!isAdmin) return;
    const safeName = entry.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const sizeBytes = computeJsonBytes(content);
    if (sizeBytes > 900000) {
      setActionFeedback(`"${entry.name}" tem ${formatBytes(sizeBytes)} e excede o limite de 900 KB por documento.`);
      return;
    }
    await onImportJsonToLocalStore({
      fileName: safeName,
      folder: selectedRepo.repoSlug.slice(0, 64),
      description: `Importado de ${selectedRepo.repoSlug}/${entry.path}`,
      payload: content,
      sizeBytes,
      published: false,
    });
    setActionFeedback(`Arquivo "${safeName}" gravado em /json_files do banco local.`);
  };

  const handleDeleteExternalDoc = async (docItem: ExternalScannedDoc) => {
    if (!isAdmin) return;
    setActionFeedback(null);
    try {
      await deleteExternalFirestoreDocument(
        selectedRepo.firestoreDatabaseId,
        docItem.collection,
        docItem.id
      );
      onRecordTelemetry({ deletes: 1 });
      setScanResults((prev) => {
        const cur = prev[selectedRepo.id];
        if (!cur) return prev;
        const nextDocs = cur.docs.filter((d) => d.key !== docItem.key);
        return {
          ...prev,
          [selectedRepo.id]: {
            ...cur,
            docs: nextDocs,
            totalBytes: nextDocs.reduce((sum, d) => sum + d.sizeBytes, 0),
          },
        };
      });
      setConfirmDeleteKey(null);
      setActionFeedback(`Documento ${docItem.key} excluído do banco ${selectedRepo.firestoreDatabaseId}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setActionFeedback(`Exclusão bloqueada pelas regras do banco ${selectedRepo.firestoreDatabaseId}: ${msg}`);
      setConfirmDeleteKey(null);
    }
  };

  const handleCopyText = async (key: string, value: unknown) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadJson = (filename: string, data: unknown, asTxt = false) => {
    const content = JSON.stringify(data, null, 2);
    const mime = asTxt ? 'text/plain;charset=utf-8;' : 'application/json;charset=utf-8;';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = asTxt ? filename.replace(/\.json$/i, '.txt') : filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const availableDocYears = useMemo(() => {
    if (!activeScan) return collectAvailableYears([]);
    return collectAvailableYears(activeScan.docs.map((d) => extractDocumentDate(d.rawObject)));
  }, [activeScan]);

  const filteredDocs = useMemo(() => {
    if (!activeScan) return [];
    const q = docSearch.trim().toLowerCase();
    const dateActive = isDateFilterActive(docDateFilter);
    return activeScan.docs
      .filter((d) => {
        if (dateActive) {
          const docDate = extractDocumentDate(d.rawObject);
          if (!matchesDateFilter(docDate, docDateFilter)) {
            return false;
          }
        }
        if (!q) return true;
        return (
          d.key.toLowerCase().includes(q) ||
          d.label.toLowerCase().includes(q) ||
          JSON.stringify(d.rawObject).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.sizeBytes - a.sizeBytes);
  }, [activeScan, docSearch, docDateFilter]);

  const selectedDoc = useMemo(() => {
    if (!filteredDocs.length) return null;
    if (!selectedDocKey) return filteredDocs[0];
    return filteredDocs.find((d) => d.key === selectedDocKey) || filteredDocs[0];
  }, [filteredDocs, selectedDocKey]);

  const accessibleColsCount = activeScan
    ? activeScan.collections.filter((c) => c.status === 'ok').length
    : 0;
  const restrictedColsCount = activeScan
    ? activeScan.collections.filter((c) => c.status === 'restricted').length
    : 0;

  return (
    <div className="space-y-6">
      {/* Multi-Repository Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Repositórios &amp; Bancos Conectados ao Projeto wzzm-ce3fc ({WAZZIMAGIYGG_REPOSITORIES.length})
            </h3>
            <p className="text-xs text-slate-500">
              Inspecione ao vivo as instâncias Firestore e os arquivos JSON de cada repositório do ecossistema WazzimaGiygg.
            </p>
          </div>
          <button
            type="button"
            disabled={scanningAll}
            onClick={() => void handleScanAllRepos()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanningAll ? 'animate-spin' : ''}`} />
            <span>{scanningAll ? 'Escaneando bancos...' : 'Escanear Todos os Bancos'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-2.5 px-3 border-r border-slate-200">Projeto / Repositório</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Instância Firestore</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right">Coleções</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right">Docs Lidos</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right">Espaço Medido</th>
                <th className="py-2.5 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {WAZZIMAGIYGG_REPOSITORIES.map((repo) => {
                const isSelected = repo.id === selectedRepo.id;
                const res = scanResults[repo.id];
                const isScanning = scanningRepoId === repo.id;
                return (
                  <tr
                    key={repo.id}
                    onClick={() => {
                      setSelectedRepoId(repo.id);
                      setSelectedDocKey(null);
                      setSelectedGithubFile(null);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 border-r border-slate-200">
                      <p className="font-semibold text-slate-900">{repo.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">WazzimaGiygg/{repo.repoSlug}</p>
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 font-mono text-[11px] text-slate-700">
                      {repo.firestoreDatabaseId}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                      {repo.collections.length}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-800">
                      {res ? res.docs.length : '—'}
                    </td>
                    <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                      {res ? formatBytes(res.totalBytes) : 'Não escaneado'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isScanning}
                          onClick={() => {
                            setSelectedRepoId(repo.id);
                            void handleScanRepo(repo);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                        >
                          {isScanning ? 'Lendo...' : 'Escanear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRepoId(repo.id);
                            void handleLoadGithubJsons(repo);
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                        >
                          JSONs GitHub
                        </button>
                        <a
                          href={repo.repoUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir repositório no GitHub"
                          className="p-1 text-slate-500 hover:text-slate-900"
                        >
                          <FolderGit2 className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={getConsoleDataUrl(repo.projectId, repo.firestoreDatabaseId)}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir no Console Firebase"
                          className="p-1 text-slate-500 hover:text-slate-900"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Repository Deep Management Workspace */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700" />
              <h3 className="text-base font-semibold text-slate-900">{selectedRepo.name}</h3>
            </div>
            <p className="text-xs text-slate-600">{selectedRepo.description}</p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
              <span>Banco: {selectedRepo.firestoreDatabaseId}</span>
              <span aria-hidden="true">·</span>
              <span>App ID: {selectedRepo.appId}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getConsoleUsageUrl(selectedRepo.projectId, selectedRepo.firestoreDatabaseId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <span>Cotas no Console</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {activeScan && activeScan.docs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadJson(`${selectedRepo.repoSlug}_firestore_dump.json`, {
                    repository: selectedRepo.repoUrl,
                    projectId: selectedRepo.projectId,
                    databaseId: selectedRepo.firestoreDatabaseId,
                    scannedAt: activeScan.scannedAt,
                    totalDocs: activeScan.docs.length,
                    totalBytes: activeScan.totalBytes,
                    documents: activeScan.docs.map((d) => ({
                      collection: d.collection,
                      id: d.id,
                      data: d.rawObject,
                    })),
                  })
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar Dump (.json)</span>
              </button>
            )}
            <button
              type="button"
              disabled={scanningRepoId === selectedRepo.id}
              onClick={() => void handleScanRepo(selectedRepo)}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanningRepoId === selectedRepo.id ? 'animate-spin' : ''}`} />
              <span>{scanningRepoId === selectedRepo.id ? 'Escaneando...' : 'Escanear Agora'}</span>
            </button>
          </div>
        </div>

        {/* 4-column Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/60">
          <div className="p-3.5">
            <span className="block text-[11px] text-slate-500">Documentos Lidos (amostra)</span>
            <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
              {activeScan ? activeScan.docs.length : '—'}
            </span>
          </div>
          <div className="p-3.5">
            <span className="block text-[11px] text-slate-500">Espaço Medido</span>
            <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
              {activeScan ? formatBytes(activeScan.totalBytes) : '—'}
            </span>
          </div>
          <div className="p-3.5">
            <span className="block text-[11px] text-slate-500">Coleções Acessíveis / Restritas</span>
            <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
              {activeScan ? `${accessibleColsCount} / ${restrictedColsCount}` : `0 / ${selectedRepo.collections.length}`}
            </span>
          </div>
          <div className="p-3.5">
            <span className="block text-[11px] text-slate-500">JSONs no Repositório GitHub</span>
            <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
              {githubFilesByRepo[selectedRepo.id] ? activeGithubFiles.length : 'Não listado'}
            </span>
          </div>
        </div>

        {/* Sub-navigation & Custom Collection Probe */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setInspectorTab('collections')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                inspectorTab === 'collections' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pastas / Coleções ({selectedRepo.collections.length})
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('firestore_docs')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                inspectorTab === 'firestore_docs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arquivos de Texto Firestore ({activeScan?.docs.length || 0})
            </button>
            <button
              type="button"
              onClick={() => {
                setInspectorTab('github_jsons');
                if (!githubFilesByRepo[selectedRepo.id]) {
                  void handleLoadGithubJsons(selectedRepo);
                }
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                inspectorTab === 'github_jsons' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arquivos de Texto no GitHub ({activeGithubFiles.length})
            </button>
          </div>

          <form onSubmit={handleCustomCollectionQuery} className="flex items-center gap-2">
            <input
              type="text"
              value={customCollection}
              onChange={(e) => setCustomCollection(e.target.value)}
              placeholder="Consultar coleção (ex: articles)..."
              className="h-8 px-3 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={customQueryLoading || !customCollection.trim()}
              className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {customQueryLoading ? 'Lendo...' : 'Consultar'}
            </button>
          </form>
        </div>

        {actionFeedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900">
            {actionFeedback}
          </div>
        )}

        {/* Tab 1: Collections & Status */}
        {inspectorTab === 'collections' && (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            {!activeScan ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-xs text-slate-600">
                  Clique em <strong>Escanear Agora</strong> para consultar ao vivo as {selectedRepo.collections.length}{' '}
                  coleções mapeadas de <strong>{selectedRepo.name}</strong> ({selectedRepo.firestoreDatabaseId}).
                </p>
                <button
                  type="button"
                  onClick={() => void handleScanRepo(selectedRepo)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Escanear Coleções do Banco
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr className="text-slate-600 font-semibold">
                    <th className="py-2.5 px-3 border-r border-slate-200">Pasta (Coleção)</th>
                    <th className="py-2.5 px-3 border-r border-slate-200">Estado de Acesso</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 text-right">Arquivos de Texto (até 40)</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 text-right">Espaço Medido</th>
                    <th className="py-2.5 px-3 text-right">Maior Arquivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeScan.collections.map((col) => (
                    <tr key={col.collection} className="hover:bg-slate-50">
                      <td className="py-2 px-3 border-r border-slate-200 font-mono font-medium text-slate-900">
                        <span className="inline-flex items-center gap-1.5">
                          <Folder className="w-3.5 h-3.5 text-amber-500 fill-amber-100 shrink-0" />
                          <span>/{col.collection}</span>
                          <span className="text-[10px] font-sans text-slate-500 font-normal">(Pasta)</span>
                        </span>
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200">
                        {col.status === 'ok' ? (
                          <span className="text-emerald-700 font-medium">Acessível</span>
                        ) : col.status === 'restricted' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Lock className="w-3 h-3" />
                            Restrito (firestore.rules)
                          </span>
                        ) : (
                          <span className="text-red-700">{col.errorMessage || 'Erro'}</span>
                        )}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                        {col.docCount}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                        {formatBytes(col.totalBytes)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatBytes(col.maxDocBytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Tab 2: Live Firestore Documents / Articles Inspector */}
        {inspectorTab === 'firestore_docs' && (
          <div>
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px] flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Buscar artigos/documentos por título, coleção, ID ou conteúdo..."
                  className="flex-1 text-xs bg-transparent focus:outline-none"
                />
              </div>
              <DatePeriodFilterBar
                value={docDateFilter}
                onChange={setDocDateFilter}
                availableYears={availableDocYears}
                compact
              />
            </div>

            {filteredDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <p>
                  {activeScan
                    ? docSearch.trim() || isDateFilterActive(docDateFilter)
                      ? 'Nenhum artigo ou documento corresponde aos filtros de busca e data selecionados.'
                      : 'Nenhum documento retornado pelas coleções acessíveis.'
                    : 'Execute o scan do banco para carregar os artigos e documentos JSON.'}
                </p>
                {activeScan && (docSearch.trim() || isDateFilterActive(docDateFilter)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDocSearch('');
                      setDocDateFilter((prev) => ({ ...prev, mode: 'all' }));
                    }}
                    className="px-3 py-1.5 font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-slate-200 max-h-[420px] overflow-y-auto divide-y divide-slate-200">
                  {filteredDocs.map((d) => {
                    const isSel = selectedDoc?.key === d.key;
                    const docDate = extractDocumentDate(d.rawObject);
                    return (
                      <div
                        key={d.key}
                        onClick={() => setSelectedDocKey(d.key)}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs ${
                          isSel ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-mono font-medium text-slate-900 truncate">{d.label}</p>
                            <p className="font-mono text-[11px] text-slate-500 truncate tabular-nums">
                              Arquivo de texto · Pasta /{d.key}
                              {docDate ? ` · ${formatDateShortPt(docDate)}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums text-slate-700">{formatBytes(d.sizeBytes)}</span>
                          {isAdmin &&
                            (confirmDeleteKey === d.key ? (
                              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteExternalDoc(d)}
                                  className="px-2 py-0.5 text-[11px] text-white bg-red-600 rounded cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-0.5 text-[11px] text-slate-600 bg-slate-100 rounded cursor-pointer"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteKey(d.key);
                                }}
                                title="Excluir documento"
                                className="p-1 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="lg:col-span-6 bg-slate-50 flex flex-col max-h-[420px]">
                  {selectedDoc && (
                    <>
                      <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                          {selectedDoc.key}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {((selectedDoc.sizeBytes / FIRESTORE_SPARK_QUOTAS.DOC_MAX_BYTES) * 100).toFixed(3)}% de 1 MiB
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(selectedDoc.key, selectedDoc.rawObject)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            {copiedKey === selectedDoc.key ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadJson(`${selectedRepo.repoSlug}_${selectedDoc.id}.json`, selectedDoc.rawObject, true)
                            }
                            title="Baixar Arquivo de Texto (.txt)"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>.txt</span>
                          </button>
                        </div>
                      </div>
                      <pre className="p-4 text-xs font-mono text-slate-800 overflow-auto flex-1 leading-relaxed">
                        {JSON.stringify(selectedDoc.rawObject, null, 2)}
                      </pre>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: GitHub Repository .json Files */}
        {inspectorTab === 'github_jsons' && (
          <div>
            {githubError && (
              <div className="p-4 bg-red-50 border-b border-red-200 text-xs text-red-800">{githubError}</div>
            )}

            {loadingGithubRepoId === selectedRepo.id ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Consultando arquivos .json em github.com/WazzimaGiygg/{selectedRepo.repoSlug}...
              </div>
            ) : activeGithubFiles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <p>Nenhum arquivo .json listado ainda para este repositório.</p>
                <button
                  type="button"
                  onClick={() => void handleLoadGithubJsons(selectedRepo)}
                  className="px-3 py-1.5 font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Buscar no GitHub
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-slate-200 max-h-[420px] overflow-y-auto divide-y divide-slate-200">
                  {activeGithubFiles.map((file) => {
                    const isSel = selectedGithubFile?.entry.path === file.path;
                    return (
                      <div
                        key={file.path}
                        onClick={() => void handleInspectGithubJson(file)}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs ${
                          isSel ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-mono font-medium text-slate-900 truncate">{file.name}</p>
                            <p className="font-mono text-[11px] text-slate-500 truncate">
                              Arquivo de texto · {file.path}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-slate-700 shrink-0">
                          {formatBytes(file.sizeBytes)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="lg:col-span-6 bg-slate-50 flex flex-col max-h-[420px]">
                  {selectedGithubFile ? (
                    selectedGithubFile.loading ? (
                      <div className="p-8 text-center text-xs text-slate-500 m-auto">Carregando JSON...</div>
                    ) : (
                      <>
                        <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {selectedGithubFile.entry.name}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isAdmin && selectedGithubFile.content && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleImportGithubJsonToFirestore(
                                    selectedGithubFile.entry,
                                    selectedGithubFile.content as Record<string, unknown>
                                  )
                                }
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                              >
                                Gravar no /json_files
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadJson(selectedGithubFile.entry.name, selectedGithubFile.content, true)
                              }
                              title="Baixar Arquivo de Texto (.txt)"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>.txt</span>
                            </button>
                          </div>
                        </div>
                        <pre className="p-4 text-xs font-mono text-slate-800 overflow-auto flex-1 leading-relaxed">
                          {JSON.stringify(selectedGithubFile.content, null, 2)}
                        </pre>
                      </>
                    )
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-500 m-auto">
                      Clique em qualquer arquivo .json à esquerda para visualizar o conteúdo do repositório.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

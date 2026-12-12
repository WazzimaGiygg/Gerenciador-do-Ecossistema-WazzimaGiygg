import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  Pause,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  exportCommitsToCsv,
  fetchAllWazzimaGiyggRepos,
  fetchGlobalLatestCommits,
  fetchPublicPushHeads,
  fetchRepositoryCommits,
  fetchSingleCommitDetail,
  GITHUB_REPOS_PROFILE_URL,
  GitHubCommitDetail,
  GitHubCommitEntry,
  GitHubRateLimitInfo,
  GitHubRepoSummary,
  loadCachedCommits,
  loadCachedRepos,
  mergeCommits,
  saveCachedCommits,
} from '../services/githubCommitsService';
import { DatePeriodFilterBar } from './DatePeriodFilterBar';
import {
  collectAvailableYears,
  createDefaultDateFilter,
  DateFilterValue,
  isDateFilterActive,
  matchesDateFilter,
  parseUnknownDateValue,
} from '../utils/dateFilter';

interface GitHubCommitsMonitorProps {
  isAdmin: boolean;
  onPromoteCommitToUpdate: (commit: GitHubCommitEntry) => Promise<void>;
  externalRefreshTrigger: number;
}

const POLL_INTERVAL_SECONDS = 30;

function formatDateTimePt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatRelativePt(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'agora';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s atrás`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}min atrás`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h atrás`;
  const days = Math.floor(hr / 24);
  if (days < 30) return `${days}d atrás`;
  const months = Math.floor(days / 30);
  return `${months}m atrás`;
}

function formatTimeClock(date: Date | null): string {
  if (!date) return 'Aguardando';
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export const GitHubCommitsMonitor: React.FC<GitHubCommitsMonitorProps> = ({
  isAdmin,
  onPromoteCommitToUpdate,
  externalRefreshTrigger,
}) => {
  const [repos, setRepos] = useState<GitHubRepoSummary[]>(() => loadCachedRepos());
  const [commits, setCommits] = useState<GitHubCommitEntry[]>(() => loadCachedCommits());
  const [totalSearchCount, setTotalSearchCount] = useState<number>(0);
  const [searchPage, setSearchPage] = useState<number>(1);
  const [rateLimit, setRateLimit] = useState<GitHubRateLimitInfo>({
    coreRemaining: null,
    coreLimit: null,
    coreResetAt: null,
    searchRemaining: null,
    searchLimit: null,
    searchResetAt: null,
  });

  const [selectedRepoName, setSelectedRepoName] = useState<string>('all');
  const [repoSearch, setRepoSearch] = useState('');
  const [commitSearch, setCommitSearch] = useState('');
  const [authorFilter, setAuthorFilter] = useState<string>('all');
  const [commitDateFilter, setCommitDateFilter] = useState<DateFilterValue>(() => createDefaultDateFilter());
  const [hideForks, setHideForks] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [batchSyncing, setBatchSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Live auto-refresh polling
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [countdown, setCountdown] = useState<number>(POLL_INTERVAL_SECONDS);

  // Track which repos already had a dedicated /commits call in this session
  const [syncedRepoNames, setSyncedRepoNames] = useState<Set<string>>(() => new Set());
  const [recentlyArrivedKeys, setRecentlyArrivedKeys] = useState<Set<string>>(() => new Set());
  const hasInitialLoadedRef = useRef<boolean>(false);

  // Selection & detail inspector
  const [selectedCommitKey, setSelectedCommitKey] = useState<string | null>(null);
  const [commitDetail, setCommitDetail] = useState<GitHubCommitDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [expandedPatchFile, setExpandedPatchFile] = useState<string | null>(null);

  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [promotingKey, setPromotingKey] = useState<string | null>(null);
  const [promotedKeys, setPromotedKeys] = useState<Set<string>>(() => new Set());
  const [promoteFeedback, setPromoteFeedback] = useState<string | null>(null);

  const rateLimitRef = useRef<GitHubRateLimitInfo>(rateLimit);
  rateLimitRef.current = rateLimit;
  const commitsRef = useRef<GitHubCommitEntry[]>(commits);
  commitsRef.current = commits;
  const reposRef = useRef<GitHubRepoSummary[]>(repos);
  reposRef.current = repos;

  const syncLiveFeed = useCallback(async (isInitialOrManual = false) => {
    setLoading(true);
    setErrorMsg(null);
    let currentRate = { ...rateLimitRef.current };

    try {
      const tasks: Promise<void>[] = [];

      // 1. Refresh repository list on initial load or manual trigger
      if (isInitialOrManual || reposRef.current.length === 0) {
        tasks.push(
          fetchAllWazzimaGiyggRepos(currentRate).then((res) => {
            currentRate = { ...currentRate, ...res.rateLimit };
            setRepos(res.repos);
          })
        );
      }

      // 2. Global commit search (100 latest commits across all WazzimaGiygg repos)
      let incomingSearchCommits: GitHubCommitEntry[] = [];
      tasks.push(
        fetchGlobalLatestCommits(currentRate, 1, 100).then((res) => {
          currentRate = { ...currentRate, ...res.rateLimit };
          incomingSearchCommits = res.commits;
          setTotalSearchCount(res.totalCount);
        })
      );

      // 3. Public PushEvents for ultra-fast detection of recent pushes (even non-author commits)
      let pushHeads: { repoName: string; sha: string; branch: string; createdAt: string }[] = [];
      tasks.push(
        fetchPublicPushHeads(currentRate).then((res) => {
          currentRate = { ...currentRate, ...res.rateLimit };
          pushHeads = res.heads;
        })
      );

      await Promise.all(tasks);

      // Check if any PushEvent head SHA is missing from our commit set
      const knownShas = new Set<string>(incomingSearchCommits.map((c) => `${c.repoName}:${c.sha}`));
      for (const existing of commitsRef.current) {
        knownShas.add(`${existing.repoName}:${existing.sha}`);
      }

      const missingPushRepos = Array.from(
        new Set(
          pushHeads
            .filter((h) => !knownShas.has(`${h.repoName}:${h.sha}`))
            .map((h) => h.repoName)
        )
      ).slice(0, 4);

      const extraRepoCommits: GitHubCommitEntry[] = [];
      if (missingPushRepos.length > 0 && (currentRate.coreRemaining === null || currentRate.coreRemaining > 5)) {
        const extraResults = await Promise.allSettled(
          missingPushRepos.map((repoName) => fetchRepositoryCommits(repoName, currentRate, undefined, 10))
        );
        for (const r of extraResults) {
          if (r.status === 'fulfilled') {
            currentRate = { ...currentRate, ...r.value.rateLimit };
            extraRepoCommits.push(...r.value.commits);
          }
        }
      }

      const combinedIncoming = [...incomingSearchCommits, ...extraRepoCommits];
      setCommits((prev) => {
        const { merged, newlyAddedKeys } = mergeCommits(prev, combinedIncoming);
        if (hasInitialLoadedRef.current && newlyAddedKeys.length > 0) {
          setRecentlyArrivedKeys(new Set(newlyAddedKeys));
          setTimeout(() => setRecentlyArrivedKeys(new Set()), 3000);
        }
        hasInitialLoadedRef.current = true;
        return merged;
      });

      setRateLimit(currentRate);
      setLastSyncedAt(new Date());
      setCountdown(POLL_INTERVAL_SECONDS);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao consultar API do GitHub.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    void syncLiveFeed(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External refresh trigger from Top Bar CTA
  useEffect(() => {
    if (externalRefreshTrigger > 0) {
      void syncLiveFeed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRefreshTrigger]);

  // Live auto-refresh timer
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void syncLiveFeed(false);
          return POLL_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefresh, syncLiveFeed]);

  // Load dedicated repo commits when a specific repo is selected
  const handleSelectRepo = async (repoName: string, forceFetch = false) => {
    setSelectedRepoName(repoName);
    setSelectedCommitKey(null);
    setCommitDetail(null);

    if (repoName === 'all') return;
    if (!forceFetch && syncedRepoNames.has(repoName)) return;

    const repoObj = repos.find((r) => r.name === repoName);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchRepositoryCommits(
        repoName,
        rateLimitRef.current,
        repoObj?.defaultBranch,
        40
      );
      setRateLimit(res.rateLimit);
      setSyncedRepoNames((prev) => new Set(prev).add(repoName));
      setCommits((prev) => mergeCommits(prev, res.commits).merged);
      setLastSyncedAt(new Date());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Erro ao carregar commits de ${repoName}.`);
    } finally {
      setLoading(false);
    }
  };

  // Batch sync next 8 unsynced repositories safely respecting rate limit
  const handleBatchSyncNextRepos = async () => {
    const unsynced = repos.filter((r) => !syncedRepoNames.has(r.name)).slice(0, 8);
    if (unsynced.length === 0) return;

    if (rateLimitRef.current.coreRemaining !== null && rateLimitRef.current.coreRemaining <= unsynced.length + 2) {
      setErrorMsg(
        `Cota da API REST do GitHub baixa (${rateLimitRef.current.coreRemaining} restantes). Aguarde a renovação para sincronizar mais repositórios.`
      );
      return;
    }

    setBatchSyncing(true);
    setErrorMsg(null);
    let currentRate = { ...rateLimitRef.current };
    const collected: GitHubCommitEntry[] = [];
    const newlySynced: string[] = [];

    try {
      for (const repo of unsynced) {
        try {
          const res = await fetchRepositoryCommits(repo.name, currentRate, repo.defaultBranch, 15);
          currentRate = res.rateLimit;
          collected.push(...res.commits);
          newlySynced.push(repo.name);
        } catch {
          newlySynced.push(repo.name);
        }
      }

      if (collected.length > 0) {
        setCommits((prev) => mergeCommits(prev, collected).merged);
      }
      setSyncedRepoNames((prev) => {
        const next = new Set(prev);
        for (const n of newlySynced) next.add(n);
        return next;
      });
      setRateLimit(currentRate);
      setLastSyncedAt(new Date());
    } finally {
      setBatchSyncing(false);
    }
  };

  // Load older historical page via Search API
  const handleLoadOlderPage = async () => {
    const nextPage = searchPage + 1;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const res = await fetchGlobalLatestCommits(rateLimitRef.current, nextPage, 100);
      setRateLimit(res.rateLimit);
      setTotalSearchCount(res.totalCount);
      setSearchPage(nextPage);
      setCommits((prev) => mergeCommits(prev, res.commits).merged);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível carregar mais commits históricos.');
    } finally {
      setLoadingMore(false);
    }
  };

  // Inspect single commit files/diff
  const handleInspectCommit = async (commit: GitHubCommitEntry) => {
    if (selectedCommitKey === commit.key) {
      setSelectedCommitKey(null);
      setCommitDetail(null);
      return;
    }
    setSelectedCommitKey(commit.key);
    setCommitDetail(null);
    setDetailError(null);
    setExpandedPatchFile(null);
    setDetailLoading(true);
    try {
      const res = await fetchSingleCommitDetail(commit.repoName, commit.sha, rateLimitRef.current);
      setRateLimit(res.rateLimit);
      setCommitDetail(res.detail);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Erro ao carregar arquivos modificados.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCopySha = async (sha: string) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      setTimeout(() => setCopiedSha((prev) => (prev === sha ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePromoteCommit = async (commit: GitHubCommitEntry) => {
    if (!isAdmin) return;
    setPromotingKey(commit.key);
    setPromoteFeedback(null);
    try {
      await onPromoteCommitToUpdate(commit);
      setPromotedKeys((prev) => new Set(prev).add(commit.key));
      setPromoteFeedback(`Commit ${commit.shortSha} (${commit.repoName}) registrado na planilha de updates.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar commit na planilha.');
    } finally {
      setPromotingKey(null);
    }
  };

  const repoCommitCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of commits) {
      map.set(c.repoName, (map.get(c.repoName) || 0) + 1);
    }
    return map;
  }, [commits]);

  const forkRepoNames = useMemo(() => {
    const set = new Set<string>();
    for (const r of repos) {
      if (r.fork) set.add(r.name);
    }
    return set;
  }, [repos]);

  const uniqueAuthors = useMemo(() => {
    const set = new Set<string>();
    for (const c of commits) {
      if (c.authorName) set.add(c.authorName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [commits]);

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    return repos.filter((r) => {
      if (hideForks && r.fork) return false;
      if (!q) return true;
      return `${r.name} ${r.description} ${r.language || ''}`.toLowerCase().includes(q);
    });
  }, [repos, repoSearch, hideForks]);

  const availableCommitYears = useMemo(() => {
    return collectAvailableYears(commits.map((c) => parseUnknownDateValue(c.committedAt)));
  }, [commits]);

  const filteredCommits = useMemo(() => {
    const q = commitSearch.trim().toLowerCase();
    const dateActive = isDateFilterActive(commitDateFilter);
    return commits.filter((c) => {
      if (selectedRepoName !== 'all' && c.repoName !== selectedRepoName) return false;
      if (hideForks && forkRepoNames.has(c.repoName)) return false;
      if (authorFilter !== 'all' && c.authorName !== authorFilter) return false;
      if (dateActive) {
        const dt = parseUnknownDateValue(c.committedAt);
        if (!matchesDateFilter(dt, commitDateFilter)) return false;
      }
      if (!q) return true;
      return `${c.sha} ${c.repoName} ${c.message} ${c.authorName} ${c.authorLogin || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [commits, selectedRepoName, hideForks, forkRepoNames, authorFilter, commitDateFilter, commitSearch]);

  const selectedCommit = useMemo(() => {
    if (!selectedCommitKey) return null;
    return commits.find((c) => c.key === selectedCommitKey) || null;
  }, [commits, selectedCommitKey]);

  const activeReposLast7Days = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return repos.filter((r) => new Date(r.pushedAt).getTime() >= weekAgo).length;
  }, [repos]);

  const latestCommit = commits[0] || null;

  const handleExportCommitsCsv = () => {
    const csv = exportCommitsToCsv(filteredCommits);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      selectedRepoName === 'all'
        ? 'wazzimagiygg_commits.csv'
        : `commits_${selectedRepoName}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Repositórios Públicos</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{repos.length}</p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {activeReposLast7Days} atualizado(s) nos últimos 7 dias
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Commits Carregados</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{commits.length}</p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {totalSearchCount > 0
              ? `${totalSearchCount.toLocaleString('pt-BR')} indexados no GitHub`
              : `${syncedRepoNames.size} repositório(s) lido(s) diretamente`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Último Commit Detectado</p>
          <p className="text-sm font-semibold text-slate-900 truncate">
            {latestCommit ? latestCommit.repoName : 'Carregando...'}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
            {latestCommit
              ? `${latestCommit.shortSha} · ${formatRelativePt(latestCommit.committedAt)}`
              : '—'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Monitoramento &amp; Cota GitHub</p>
          <p className="text-sm font-semibold text-emerald-800 font-mono tabular-nums">
            {autoRefresh ? `Tempo real · ${countdown}s` : 'Monitoramento pausado'}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            Search {rateLimit.searchRemaining ?? '—'}/{rateLimit.searchLimit ?? 10} · Core{' '}
            {rateLimit.coreRemaining ?? '—'}/{rateLimit.coreLimit ?? 60}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[230px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={commitSearch}
              onChange={(e) => setCommitSearch(e.target.value)}
              placeholder="Filtrar por SHA, mensagem, repositório ou autor..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={selectedRepoName}
            onChange={(e) => void handleSelectRepo(e.target.value)}
            aria-label="Filtrar por repositório"
            className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg max-w-[230px] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Todos os repositórios ({repos.length})</option>
            {repos.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            value={authorFilter}
            onChange={(e) => setAuthorFilter(e.target.value)}
            aria-label="Filtrar por autor"
            className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg max-w-[180px] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">Todos os autores</option>
            {uniqueAuthors.map((author) => (
              <option key={author} value={author}>
                {author}
              </option>
            ))}
          </select>

          <DatePeriodFilterBar
            value={commitDateFilter}
            onChange={setCommitDateFilter}
            availableYears={availableCommitYears}
          />

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-1.5">
            <input
              type="checkbox"
              checked={hideForks}
              onChange={(e) => setHideForks(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="whitespace-nowrap">Ocultar forks</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAutoRefresh((prev) => !prev);
              setCountdown(POLL_INTERVAL_SECONDS);
            }}
            className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoRefresh ? `Auto (${countdown}s)` : 'Retomar Auto'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (selectedRepoName !== 'all') {
                void handleSelectRepo(selectedRepoName, true);
              } else {
                void syncLiveFeed(true);
              }
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Sincronizando...' : 'Atualizar Agora'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCommitsCsv}
            disabled={filteredCommits.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <a
            href={GITHUB_REPOS_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>GitHub WazzimaGiygg</span>
          </a>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-red-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-900 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {promoteFeedback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <span>{promoteFeedback}</span>
          <button
            type="button"
            onClick={() => setPromoteFeedback(null)}
            className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Workspace: Repositories Directory (Left) + Commits Grid (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Directory: All 67+ WazzimaGiygg Repositories */}
        <aside className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="p-3.5 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                Repositórios ({filteredRepos.length})
              </h2>
              <button
                type="button"
                disabled={batchSyncing || syncedRepoNames.size >= repos.length}
                onClick={() => void handleBatchSyncNextRepos()}
                title="Buscar commits recentes dos próximos 8 repositórios ainda não carregados"
                className="text-[11px] font-medium text-emerald-800 hover:underline underline-offset-4 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                {batchSyncing ? 'Lendo lote...' : 'Sincronizar +8 repos'}
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={repoSearch}
                onChange={(e) => setRepoSearch(e.target.value)}
                placeholder="Buscar repositório..."
                className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => void handleSelectRepo('all')}
              className={`w-full text-left px-3.5 py-2.5 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                selectedRepoName === 'all'
                  ? 'bg-emerald-50 text-emerald-950 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="truncate">Todos os repositórios</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {commits.length}
              </span>
            </button>

            {filteredRepos.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                Nenhum repositório corresponde ao filtro atual.
              </div>
            ) : (
              filteredRepos.map((repo) => {
                const isSelected = selectedRepoName === repo.name;
                const cachedCount = repoCommitCountMap.get(repo.name) || 0;
                const directlySynced = syncedRepoNames.has(repo.name);
                return (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => void handleSelectRepo(repo.name)}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer space-y-0.5 ${
                      isSelected ? 'bg-emerald-50 text-emerald-950' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          isSelected ? 'font-semibold text-emerald-950' : 'font-medium text-slate-900'
                        }`}
                      >
                        {repo.name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {cachedCount > 0 ? cachedCount : '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums truncate">
                      <span>{repo.language || 'Texto'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativePt(repo.pushedAt)}</span>
                      {repo.fork && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>fork</span>
                        </>
                      )}
                      {directlySynced && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-sans">sinc.</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Column: Spreadsheet Commits Grid + Commit Diff Inspector */}
        <div className="space-y-4 min-w-0">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Formula / Summary Strip */}
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-semibold text-slate-600 shrink-0">fx</span>
                <span className="text-slate-400">|</span>
                <span className="font-mono text-slate-800 truncate">
                  {selectedCommit
                    ? `${selectedCommit.repoFullName}@${selectedCommit.shortSha} — ${selectedCommit.headline}`
                    : selectedRepoName === 'all'
                    ? `Stream consolidado · ${filteredCommits.length} commit(s) exibido(s)`
                    : `WazzimaGiygg/${selectedRepoName} · ${filteredCommits.length} commit(s) carregado(s)`}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                Última leitura {formatTimeClock(lastSyncedAt)}
              </span>
            </div>

            {/* Commits Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3 w-11 text-right font-mono">#</th>
                    <th className="py-2.5 px-3 w-28">SHA</th>
                    <th className="py-2.5 px-3 w-52">Repositório</th>
                    <th className="py-2.5 px-3 min-w-[260px]">Mensagem do Commit</th>
                    <th className="py-2.5 px-3 w-40">Autor</th>
                    <th className="py-2.5 px-3 w-40">Data / Hora</th>
                    <th className="py-2.5 px-3 w-40 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading && filteredCommits.length === 0 ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="h-10">
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-6 ml-auto" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-16" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-32" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-3/4" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-24" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-28" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="h-3 bg-slate-100 rounded w-16 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : filteredCommits.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 px-6 text-center space-y-3">
                        <p className="text-sm font-medium text-slate-800">
                          Nenhum commit encontrado para os filtros aplicados.
                        </p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Se você selecionou um repositório mais antigo ou recém-criado, clique abaixo para consultar diretamente a branch no GitHub.
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-1">
                          {selectedRepoName !== 'all' && (
                            <button
                              type="button"
                              onClick={() => void handleSelectRepo(selectedRepoName, true)}
                              className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                            >
                              Buscar commits de {selectedRepoName}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRepoName('all');
                              setCommitSearch('');
                              setAuthorFilter('all');
                              setCommitDateFilter((prev) => ({ ...prev, mode: 'all' }));
                              setHideForks(false);
                            }}
                            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            Limpar Filtros
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredCommits.map((commit, idx) => {
                      const isSelected = selectedCommitKey === commit.key;
                      const isFresh = recentlyArrivedKeys.has(commit.key);
                      const isPromoted = promotedKeys.has(commit.key);
                      const isPromoting = promotingKey === commit.key;
                      return (
                        <tr
                          key={commit.key}
                          onClick={() => void handleInspectCommit(commit)}
                          className={`h-10 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50/90'
                              : isFresh
                              ? 'bg-emerald-50/60'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-slate-400">
                            {idx + 1}
                          </td>

                          <td className="px-3 py-2 font-mono tabular-nums">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-semibold text-emerald-800">{commit.shortSha}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopySha(commit.sha);
                                }}
                                title="Copiar SHA completo"
                                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                                aria-label={`Copiar SHA ${commit.shortSha}`}
                              >
                                {copiedSha === commit.sha ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="px-3 py-2 max-w-[220px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleSelectRepo(commit.repoName);
                              }}
                              className="text-left font-medium text-slate-800 hover:text-emerald-800 hover:underline underline-offset-2 truncate block w-full cursor-pointer"
                              title={commit.repoFullName}
                            >
                              {commit.repoName}
                            </button>
                          </td>

                          <td className="px-3 py-2 text-slate-900 max-w-md">
                            <div className="truncate font-medium">{commit.headline}</div>
                          </td>

                          <td className="px-3 py-2 text-slate-600 max-w-[160px] truncate">
                            {commit.authorName}
                          </td>

                          <td
                            className="px-3 py-2 text-slate-600 font-mono tabular-nums whitespace-nowrap"
                            title={commit.committedAt}
                          >
                            {formatDateTimePt(commit.committedAt)}
                          </td>

                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div
                              className="inline-flex items-center justify-end gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={isPromoting || isPromoted}
                                  onClick={() => void handlePromoteCommit(commit)}
                                  title="Registrar commit na planilha de Updates"
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded border transition-colors cursor-pointer ${
                                    isPromoted
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  {isPromoted ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>Registrado</span>
                                    </>
                                  ) : (
                                    <>
                                      <PlusCircle className="w-3 h-3" />
                                      <span>{isPromoting ? 'Salvando...' : 'Planilha'}</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <a
                                href={commit.htmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Abrir commit no GitHub"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 px-1.5 py-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer / Pagination Strip */}
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Exibindo {filteredCommits.length} de {commits.length} commits carregados
              </span>
              {selectedRepoName === 'all' ? (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadOlderPage()}
                  className="text-xs font-medium text-emerald-800 hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore
                    ? 'Carregando página anterior...'
                    : `Carregar +100 commits anteriores (pág. ${searchPage + 1})`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSelectRepo('all')}
                  className="text-xs font-medium text-emerald-800 hover:underline underline-offset-4 cursor-pointer"
                >
                  Voltar para todos os repositórios
                </button>
              )}
            </div>
          </div>

          {/* Commit Diff & Metadata Inspector */}
          {selectedCommit && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                      <GitCommitHorizontal className="w-3.5 h-3.5" />
                      {selectedCommit.sha}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedCommit.repoFullName}</span>
                    {selectedCommit.branch && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <GitBranch className="w-3 h-3" />
                          {selectedCommit.branch}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 break-words">
                    {selectedCommit.headline}
                  </h3>
                  {selectedCommit.body && (
                    <pre className="text-xs text-slate-600 whitespace-pre-wrap font-sans pt-1">
                      {selectedCommit.body}
                    </pre>
                  )}
                  <p className="text-xs text-slate-500 pt-1">
                    Autor: <strong className="font-medium text-slate-700">{selectedCommit.authorName}</strong>
                    {selectedCommit.authorEmail ? ` (${selectedCommit.authorEmail})` : ''} ·{' '}
                    {formatDateTimePt(selectedCommit.committedAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={promotingKey === selectedCommit.key || promotedKeys.has(selectedCommit.key)}
                      onClick={() => void handlePromoteCommit(selectedCommit)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>
                        {promotedKeys.has(selectedCommit.key)
                          ? 'Registrado na Planilha'
                          : promotingKey === selectedCommit.key
                          ? 'Salvando...'
                          : 'Registrar na Planilha'}
                      </span>
                    </button>
                  )}
                  <a
                    href={selectedCommit.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver no GitHub</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCommitKey(null);
                      setCommitDetail(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Fechar detalhes do commit"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {detailLoading ? (
                <div className="text-xs text-slate-500 py-4">Carregando arquivos alterados...</div>
              ) : detailError ? (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {detailError}
                </div>
              ) : commitDetail ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-800">
                      Arquivos alterados ({commitDetail.files.length})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700">+{commitDetail.totalAdditions} adições</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-700">-{commitDetail.totalDeletions} remoções</span>
                  </div>

                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {commitDetail.files.map((file) => {
                      const isExpanded = expandedPatchFile === file.filename;
                      return (
                        <div key={file.filename} className="text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPatchFile(isExpanded ? null : file.filename)
                            }
                            className="w-full px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 text-left cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2 font-mono text-slate-800 truncate">
                              <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{file.filename}</span>
                            </span>
                            <span className="inline-flex items-center gap-2 font-mono tabular-nums shrink-0 text-[11px]">
                              <span className="text-slate-500">{file.status}</span>
                              <span className="text-emerald-700">+{file.additions}</span>
                              <span className="text-rose-700">-{file.deletions}</span>
                            </span>
                          </button>
                          {isExpanded && file.patch && (
                            <pre className="px-3 py-2.5 bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                              {file.patch}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

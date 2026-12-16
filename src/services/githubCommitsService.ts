export const GITHUB_ORG_OR_USER = 'WazzimaGiygg';
export const GITHUB_REPOS_PROFILE_URL = 'https://github.com/WazzimaGiygg?tab=repositories';

export interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  description: string;
  htmlUrl: string;
  defaultBranch: string;
  language: string | null;
  pushedAt: string;
  updatedAt: string;
  stargazersCount: number;
  openIssuesCount: number;
  sizeKb: number;
  fork: boolean;
  archived: boolean;
}

export interface GitHubCommitEntry {
  key: string;
  sha: string;
  shortSha: string;
  repoName: string;
  repoFullName: string;
  repoUrl: string;
  branch: string | null;
  message: string;
  headline: string;
  body: string;
  authorName: string;
  authorEmail: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  committedAt: string;
  htmlUrl: string;
  source: 'search' | 'repo' | 'events';
}

export interface GitHubCommitFileDiff {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface GitHubCommitDetail {
  sha: string;
  repoName: string;
  totalAdditions: number;
  totalDeletions: number;
  totalChanges: number;
  files: GitHubCommitFileDiff[];
}

export interface GitHubRateLimitInfo {
  coreRemaining: number | null;
  coreLimit: number | null;
  coreResetAt: number | null;
  searchRemaining: number | null;
  searchLimit: number | null;
  searchResetAt: number | null;
}

const REPOS_CACHE_KEY = 'wzzm_gh_repos_cache_v1';
const COMMITS_CACHE_KEY = 'wzzm_gh_commits_cache_v1';
const GITHUB_HEADERS: HeadersInit = {
  Accept: 'application/vnd.github+json',
};

const commitDetailCache = new Map<string, GitHubCommitDetail>();

function parseRateLimitHeaders(
  headers: Headers,
  kind: 'core' | 'search',
  prev: GitHubRateLimitInfo
): GitHubRateLimitInfo {
  const remRaw = headers.get('x-ratelimit-remaining');
  const limRaw = headers.get('x-ratelimit-limit');
  const resetRaw = headers.get('x-ratelimit-reset');

  const remaining = remRaw !== null ? Number(remRaw) : null;
  const limit = limRaw !== null ? Number(limRaw) : null;
  const resetAt = resetRaw !== null ? Number(resetRaw) * 1000 : null;

  if (kind === 'search') {
    return {
      ...prev,
      searchRemaining: Number.isFinite(remaining) ? remaining : prev.searchRemaining,
      searchLimit: Number.isFinite(limit) ? limit : prev.searchLimit,
      searchResetAt: Number.isFinite(resetAt) ? resetAt : prev.searchResetAt,
    };
  }

  return {
    ...prev,
    coreRemaining: Number.isFinite(remaining) ? remaining : prev.coreRemaining,
    coreLimit: Number.isFinite(limit) ? limit : prev.coreLimit,
    coreResetAt: Number.isFinite(resetAt) ? resetAt : prev.coreResetAt,
  };
}

export function loadCachedRepos(): GitHubRepoSummary[] {
  try {
    const raw = localStorage.getItem(REPOS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GitHubRepoSummary[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedRepos(repos: GitHubRepoSummary[]): void {
  try {
    localStorage.setItem(REPOS_CACHE_KEY, JSON.stringify(repos));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedCommits(): GitHubCommitEntry[] {
  try {
    const raw = localStorage.getItem(COMMITS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GitHubCommitEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedCommits(commits: GitHubCommitEntry[]): void {
  try {
    localStorage.setItem(COMMITS_CACHE_KEY, JSON.stringify(commits.slice(0, 450)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedGitHubData(): void {
  commitDetailCache.clear();
  try {
    localStorage.removeItem(REPOS_CACHE_KEY);
    localStorage.removeItem(COMMITS_CACHE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function splitCommitMessage(rawMessage: string): { headline: string; body: string } {
  const normalized = (rawMessage || '').trim();
  const idx = normalized.indexOf('\n');
  if (idx === -1) {
    return { headline: normalized || '(sem mensagem)', body: '' };
  }
  return {
    headline: normalized.slice(0, idx).trim() || '(sem mensagem)',
    body: normalized.slice(idx + 1).trim(),
  };
}

interface RawGitHubRepoApi {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  language: string | null;
  pushed_at: string | null;
  updated_at: string | null;
  stargazers_count?: number;
  open_issues_count?: number;
  size?: number;
  fork?: boolean;
  archived?: boolean;
}

export async function fetchAllWazzimaGiyggRepos(
  prevRate: GitHubRateLimitInfo
): Promise<{ repos: GitHubRepoSummary[]; rateLimit: GitHubRateLimitInfo }> {
  let rateLimit = { ...prevRate };
  const all: GitHubRepoSummary[] = [];

  for (let page = 1; page <= 3; page += 1) {
    const url = `https://api.github.com/users/${GITHUB_ORG_OR_USER}/repos?per_page=100&sort=pushed&direction=desc&page=${page}`;
    const res = await fetch(url, { headers: GITHUB_HEADERS });
    rateLimit = parseRateLimitHeaders(res.headers, 'core', rateLimit);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Erro ao listar repositórios (${res.status}): ${errText || res.statusText}`);
    }

    const batch = (await res.json()) as RawGitHubRepoApi[];
    for (const r of batch) {
      all.push({
        id: r.id,
        name: r.name,
        fullName: r.full_name,
        description: r.description || '',
        htmlUrl: r.html_url,
        defaultBranch: r.default_branch || 'main',
        language: r.language,
        pushedAt: r.pushed_at || r.updated_at || new Date(0).toISOString(),
        updatedAt: r.updated_at || r.pushed_at || new Date(0).toISOString(),
        stargazersCount: r.stargazers_count || 0,
        openIssuesCount: r.open_issues_count || 0,
        sizeKb: r.size || 0,
        fork: Boolean(r.fork),
        archived: Boolean(r.archived),
      });
    }

    if (batch.length < 100) {
      break;
    }
  }

  all.sort((a, b) => new Date(b.pushedAt).getTime() - new Date(a.pushedAt).getTime());
  saveCachedRepos(all);
  return { repos: all, rateLimit };
}

interface RawSearchCommitItem {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { name?: string; email?: string; date?: string };
    committer?: { name?: string; email?: string; date?: string };
  };
  author?: { login?: string; avatar_url?: string } | null;
  repository: {
    name: string;
    full_name: string;
    html_url: string;
    default_branch?: string;
    owner?: { login?: string };
  };
}

export async function fetchGlobalLatestCommits(
  prevRate: GitHubRateLimitInfo,
  page = 1,
  perPage = 100
): Promise<{ commits: GitHubCommitEntry[]; totalCount: number; rateLimit: GitHubRateLimitInfo }> {
  const url = `https://api.github.com/search/commits?q=author:${GITHUB_ORG_OR_USER}&sort=committer-date&order=desc&per_page=${perPage}&page=${page}`;
  const res = await fetch(url, { headers: GITHUB_HEADERS });
  const rateLimit = parseRateLimitHeaders(res.headers, 'search', prevRate);

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errBody?.message || `GitHub Search API retornou HTTP ${res.status}.`);
  }

  const data = (await res.json()) as {
    total_count?: number;
    items?: RawSearchCommitItem[];
  };

  const commits: GitHubCommitEntry[] = [];
  for (const item of data.items || []) {
    const repoFull = item.repository?.full_name || '';
    const ownerLogin = item.repository?.owner?.login || repoFull.split('/')[0] || '';
    if (ownerLogin.toLowerCase() !== GITHUB_ORG_OR_USER.toLowerCase()) {
      continue;
    }

    const { headline, body } = splitCommitMessage(item.commit?.message || '');
    const committedAt =
      item.commit?.committer?.date || item.commit?.author?.date || new Date().toISOString();
    const repoName = item.repository?.name || repoFull.split('/')[1] || repoFull;

    commits.push({
      key: `${repoFull}:${item.sha}`,
      sha: item.sha,
      shortSha: item.sha.slice(0, 7),
      repoName,
      repoFullName: repoFull,
      repoUrl: item.repository?.html_url || `https://github.com/${repoFull}`,
      branch: item.repository?.default_branch || null,
      message: item.commit?.message || '',
      headline,
      body,
      authorName: item.commit?.author?.name || item.author?.login || GITHUB_ORG_OR_USER,
      authorEmail: item.commit?.author?.email || '',
      authorLogin: item.author?.login || null,
      authorAvatarUrl: item.author?.avatar_url || null,
      committedAt,
      htmlUrl: item.html_url || `https://github.com/${repoFull}/commit/${item.sha}`,
      source: 'search',
    });
  }

  return {
    commits,
    totalCount: typeof data.total_count === 'number' ? data.total_count : commits.length,
    rateLimit,
  };
}

interface RawRepoCommitApi {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { name?: string; email?: string; date?: string };
    committer?: { name?: string; email?: string; date?: string };
  };
  author?: { login?: string; avatar_url?: string } | null;
}

export async function fetchRepositoryCommits(
  repoName: string,
  prevRate: GitHubRateLimitInfo,
  branch?: string,
  perPage = 30
): Promise<{ commits: GitHubCommitEntry[]; rateLimit: GitHubRateLimitInfo }> {
  const repoFull = `${GITHUB_ORG_OR_USER}/${repoName}`;
  const branchParam = branch ? `&sha=${encodeURIComponent(branch)}` : '';
  const url = `https://api.github.com/repos/${GITHUB_ORG_OR_USER}/${encodeURIComponent(
    repoName
  )}/commits?per_page=${perPage}${branchParam}`;

  const res = await fetch(url, { headers: GITHUB_HEADERS });
  const rateLimit = parseRateLimitHeaders(res.headers, 'core', prevRate);

  if (res.status === 409) {
    // Empty repository (Git Repository is empty)
    return { commits: [], rateLimit };
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errBody?.message || `Erro ao buscar commits de ${repoName} (${res.status}).`);
  }

  const list = (await res.json()) as RawRepoCommitApi[];
  const commits: GitHubCommitEntry[] = list.map((item) => {
    const { headline, body } = splitCommitMessage(item.commit?.message || '');
    const committedAt =
      item.commit?.committer?.date || item.commit?.author?.date || new Date().toISOString();
    return {
      key: `${repoFull}:${item.sha}`,
      sha: item.sha,
      shortSha: item.sha.slice(0, 7),
      repoName,
      repoFullName: repoFull,
      repoUrl: `https://github.com/${repoFull}`,
      branch: branch || null,
      message: item.commit?.message || '',
      headline,
      body,
      authorName: item.commit?.author?.name || item.author?.login || 'Autor desconhecido',
      authorEmail: item.commit?.author?.email || '',
      authorLogin: item.author?.login || null,
      authorAvatarUrl: item.author?.avatar_url || null,
      committedAt,
      htmlUrl: item.html_url,
      source: 'repo',
    };
  });

  return { commits, rateLimit };
}

interface RawPublicEvent {
  id: string;
  type: string;
  created_at: string;
  repo?: { name?: string };
  payload?: {
    ref?: string;
    head?: string;
  };
}

export async function fetchPublicPushHeads(
  prevRate: GitHubRateLimitInfo
): Promise<{
  heads: { repoName: string; sha: string; branch: string; createdAt: string }[];
  rateLimit: GitHubRateLimitInfo;
}> {
  const url = `https://api.github.com/users/${GITHUB_ORG_OR_USER}/events/public?per_page=50`;
  const res = await fetch(url, { headers: GITHUB_HEADERS });
  const rateLimit = parseRateLimitHeaders(res.headers, 'core', rateLimitOrPrev(prevRate));

  if (!res.ok) {
    return { heads: [], rateLimit };
  }

  const events = (await res.json()) as RawPublicEvent[];
  const heads: { repoName: string; sha: string; branch: string; createdAt: string }[] = [];

  for (const ev of events) {
    if (ev.type !== 'PushEvent') continue;
    const fullName = ev.repo?.name || '';
    if (!fullName.toLowerCase().startsWith(`${GITHUB_ORG_OR_USER.toLowerCase()}/`)) continue;
    const sha = ev.payload?.head;
    if (!sha) continue;
    const repoName = fullName.split('/')[1] || fullName;
    const ref = ev.payload?.ref || '';
    const branch = ref.replace(/^refs\/heads\//, '') || 'main';
    heads.push({
      repoName,
      sha,
      branch,
      createdAt: ev.created_at,
    });
  }

  return { heads, rateLimit };
}

function rateLimitOrPrev(prev: GitHubRateLimitInfo): GitHubRateLimitInfo {
  return prev;
}

export async function fetchSingleCommitDetail(
  repoName: string,
  sha: string,
  prevRate: GitHubRateLimitInfo
): Promise<{ detail: GitHubCommitDetail; rateLimit: GitHubRateLimitInfo }> {
  const cacheKey = `${repoName}:${sha}`;
  const cached = commitDetailCache.get(cacheKey);
  if (cached) {
    return { detail: cached, rateLimit: prevRate };
  }

  const url = `https://api.github.com/repos/${GITHUB_ORG_OR_USER}/${encodeURIComponent(
    repoName
  )}/commits/${encodeURIComponent(sha)}`;
  const res = await fetch(url, { headers: GITHUB_HEADERS });
  const rateLimit = parseRateLimitHeaders(res.headers, 'core', prevRate);

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errBody?.message || `Erro ao carregar detalhes do commit (${res.status}).`);
  }

  const raw = (await res.json()) as {
    sha: string;
    stats?: { additions?: number; deletions?: number; total?: number };
    files?: {
      filename: string;
      status: string;
      additions?: number;
      deletions?: number;
      changes?: number;
      patch?: string;
    }[];
  };

  const detail: GitHubCommitDetail = {
    sha: raw.sha || sha,
    repoName,
    totalAdditions: raw.stats?.additions || 0,
    totalDeletions: raw.stats?.deletions || 0,
    totalChanges: raw.stats?.total || 0,
    files: (raw.files || []).map((f) => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions || 0,
      deletions: f.deletions || 0,
      changes: f.changes || 0,
      patch: f.patch,
    })),
  };

  commitDetailCache.set(cacheKey, detail);
  return { detail, rateLimit };
}

export function mergeCommits(
  existing: GitHubCommitEntry[],
  incoming: GitHubCommitEntry[]
): { merged: GitHubCommitEntry[]; newlyAddedKeys: string[] } {
  const map = new Map<string, GitHubCommitEntry>();
  for (const item of existing) {
    map.set(item.key, item);
  }

  const newlyAddedKeys: string[] = [];
  for (const item of incoming) {
    const prev = map.get(item.key);
    if (!prev) {
      newlyAddedKeys.push(item.key);
      map.set(item.key, item);
    } else if (!prev.branch && item.branch) {
      map.set(item.key, { ...prev, branch: item.branch });
    }
  }

  const merged = Array.from(map.values()).sort(
    (a, b) => new Date(b.committedAt).getTime() - new Date(a.committedAt).getTime()
  );

  saveCachedCommits(merged);
  return { merged, newlyAddedKeys };
}

export function exportCommitsToCsv(commits: GitHubCommitEntry[]): string {
  const esc = (v: string) => {
    const clean = (v || '').replace(/\r?\n/g, ' ').trim();
    if (clean.includes(',') || clean.includes('"')) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const header = ['SHA Curto', 'SHA Completo', 'Repositorio', 'Branch', 'Mensagem', 'Autor', 'Data', 'Link GitHub'];
  const lines = commits.map((c) =>
    [
      esc(c.shortSha),
      esc(c.sha),
      esc(c.repoName),
      esc(c.branch || 'main'),
      esc(c.headline),
      esc(c.authorName),
      esc(c.committedAt),
      esc(c.htmlUrl),
    ].join(',')
  );
  return [header.join(','), ...lines].join('\n');
}

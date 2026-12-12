import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import { getFirestoreInstanceForDatabase } from './externalRepoService';
import { parseUnknownDateValue } from '../utils/dateFilter';

export type WikiUserDbKey =
  | 'wiki-alternative'
  | 'wiki-wazzimagiygg-world'
  | 'notmediawiki-beta';

export interface WikiUserDbDescriptor {
  key: WikiUserDbKey;
  name: string;
  shortName: string;
  repoSlug: string;
  repoUrl: string;
  databaseId: string;
  projectId: string;
  userCollectionLabel: string;
}

export const UNIFIED_USER_DATABASES: WikiUserDbDescriptor[] = [
  {
    key: 'wiki-alternative',
    name: 'Wiki Alternative',
    shortName: 'Wiki Alt',
    repoSlug: 'Wiki-alternative',
    repoUrl: 'https://github.com/WazzimaGiygg/Wiki-alternative',
    databaseId: 'ai-studio-wikizeroenciclop-0a14dc90-3ab3-47bc-8306-ca5bc2953699',
    projectId: 'wzzm-ce3fc',
    userCollectionLabel: '/users · /userpage · /banned_users',
  },
  {
    key: 'wiki-wazzimagiygg-world',
    name: 'Wiki WazzimaGiygg World',
    shortName: 'Wiki World',
    repoSlug: 'Wiki-WazzimaGiygg-World',
    repoUrl: 'https://github.com/WazzimaGiygg/Wiki-WazzimaGiygg-World',
    databaseId: 'ai-studio-wazzimagiyggwiki-8815c014-b1e6-4a12-b244-4842f591bfbe',
    projectId: 'wzzm-ce3fc',
    userCollectionLabel: '/user_roles · /bureaucrat_logs',
  },
  {
    key: 'notmediawiki-beta',
    name: 'NotMediaWiki Beta',
    shortName: 'NotMediaWiki',
    repoSlug: 'NotMediaWiki-Beta-',
    repoUrl: 'https://github.com/WazzimaGiygg/NotMediaWiki-Beta-',
    databaseId: 'ai-studio-88ce2285-e77c-419a-ac56-39b2ade858c5',
    projectId: 'wzzm-ce3fc',
    userCollectionLabel: '/users · /userpage · /bannedusers',
  },
];

export const WIKI_ALT_ROLES = [
  'leitor',
  'editor',
  'moderador',
  'checkuser',
  'arbcom',
  'admin',
  'administrador',
  'superadmin',
] as const;

export const NOTMEDIAWIKI_ROLES = [
  'reader',
  'editor',
  'moderator',
  'sysop',
  'bureaucrat',
  'bot',
] as const;

export const WORLD_USER_GROUPS = [
  'burocrata',
  'administrador',
  'eliminador',
  'reversor',
  'autorrevisor',
  'confirmado',
  'bot',
  'bloqueado',
] as const;

export type WorldUserGroup = (typeof WORLD_USER_GROUPS)[number];

export type UnifiedRoleTier =
  | 'superadmin'
  | 'admin'
  | 'moderator'
  | 'editor'
  | 'reader'
  | 'bot';

export interface RepoUserAccount {
  repoKey: WikiUserDbKey;
  databaseId: string;
  uid: string;
  displayName: string;
  username: string;
  email: string;
  photoURL: string;
  role: string;
  groups: string[];
  roleTier: UnifiedRoleTier;
  isBanned: boolean;
  banReason: string;
  totpEnabled: boolean;
  editCount: number;
  karma: number | null;
  verificationStatus: string;
  sourceCollections: string[];
  hasExplicitAccountDoc: boolean;
  createdAt: Date | null;
  lastActivityAt: Date | null;
  rawData: Record<string, unknown>;
}

export interface UnifiedUserIdentity {
  identityKey: string;
  primaryUid: string;
  displayName: string;
  username: string;
  email: string;
  photoURL: string;
  highestTier: UnifiedRoleTier;
  anyBanned: boolean;
  allBanned: boolean;
  anyTotp: boolean;
  totalEdits: number;
  latestActivityAt: Date | null;
  earliestCreatedAt: Date | null;
  accountsByRepo: Partial<Record<WikiUserDbKey, RepoUserAccount>>;
  accountCount: number;
}

export interface RepoFetchSummary {
  repoKey: WikiUserDbKey;
  repoName: string;
  databaseId: string;
  status: 'ok' | 'partial' | 'error';
  count: number;
  reads: number;
  errorMessage?: string;
  unblockRequestsCount: number;
}

export interface UnifiedUsersSnapshot {
  records: RepoUserAccount[];
  identities: UnifiedUserIdentity[];
  summaries: RepoFetchSummary[];
  totalReads: number;
  fetchedAt: string;
}

export interface AdminActor {
  uid: string;
  name: string;
  email: string;
}

const TIER_RANK: Record<UnifiedRoleTier, number> = {
  superadmin: 6,
  admin: 5,
  moderator: 4,
  editor: 3,
  bot: 2,
  reader: 1,
};

export function classifyRoleTier(role: string, groups: string[] = []): UnifiedRoleTier {
  const tokens = [role, ...groups].map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (tokens.some((t) => ['superadmin', 'burocrata', 'bureaucrat', 'founder'].includes(t))) {
    return 'superadmin';
  }
  if (tokens.some((t) => ['admin', 'administrador', 'sysop'].includes(t))) {
    return 'admin';
  }
  if (tokens.some((t) => ['moderador', 'moderator', 'checkuser', 'arbcom', 'arbitrador', 'eliminador', 'reversor'].includes(t))) {
    return 'moderator';
  }
  if (tokens.some((t) => t === 'bot')) {
    return 'bot';
  }
  if (tokens.some((t) => ['leitor', 'reader', 'convidado', 'leitor_ativo'].includes(t))) {
    return 'reader';
  }
  return 'editor';
}

function pickStr(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim().length > 0) {
      return v.trim();
    }
  }
  return '';
}

function pickNum(...vals: unknown[]): number {
  for (const v of vals) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
  }
  return 0;
}

function pickBestDate(...vals: unknown[]): Date | null {
  for (const v of vals) {
    const parsed = parseUnknownDateValue(v);
    if (parsed) return parsed;
  }
  return null;
}

function serializePlain(val: unknown): unknown {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(val)) return val.map(serializePlain);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializePlain(v);
    }
    return out;
  }
  return val;
}

async function safeGetCollectionDocs(
  databaseId: string,
  collectionName: string,
  maxDocs = 250
): Promise<{ docs: { id: string; data: Record<string, unknown> }[]; reads: number; error?: string }> {
  try {
    const targetDb = getFirestoreInstanceForDatabase(databaseId);
    const snap = await getDocs(query(collection(targetDb, collectionName), limit(maxDocs)));
    const docs = snap.docs.map((d) => ({
      id: d.id,
      data: serializePlain(d.data()) as Record<string, unknown>,
    }));
    return { docs, reads: Math.max(1, docs.length) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { docs: [], reads: 1, error: msg };
  }
}

async function fetchWikiAlternativeUsers(): Promise<{
  accounts: RepoUserAccount[];
  summary: RepoFetchSummary;
}> {
  const meta = UNIFIED_USER_DATABASES[0];
  const [usersRes, userpageRes, bannedRes, adminsRes, unblockRes] = await Promise.all([
    safeGetCollectionDocs(meta.databaseId, 'users', 250),
    safeGetCollectionDocs(meta.databaseId, 'userpage', 250),
    safeGetCollectionDocs(meta.databaseId, 'banned_users', 250),
    safeGetCollectionDocs(meta.databaseId, 'admins', 100),
    safeGetCollectionDocs(meta.databaseId, 'unblock_requests', 100),
  ]);

  const totalReads =
    usersRes.reads + userpageRes.reads + bannedRes.reads + adminsRes.reads + unblockRes.reads;

  const byUid = new Map<
    string,
    {
      users?: Record<string, unknown>;
      userpage?: Record<string, unknown>;
      banned?: Record<string, unknown>;
      adminDoc?: Record<string, unknown>;
      sources: Set<string>;
    }
  >();

  const ensure = (id: string) => {
    let entry = byUid.get(id);
    if (!entry) {
      entry = { sources: new Set<string>() };
      byUid.set(id, entry);
    }
    return entry;
  };

  for (const d of usersRes.docs) {
    const uid = pickStr(d.data.uid, d.data.id, d.id);
    const e = ensure(uid);
    e.users = d.data;
    e.sources.add('users');
  }
  for (const d of userpageRes.docs) {
    const uid = pickStr(d.data.uid, d.data.id, d.id);
    const e = ensure(uid);
    e.userpage = d.data;
    e.sources.add('userpage');
  }
  for (const d of bannedRes.docs) {
    const uid = pickStr(d.data.uid, d.data.userId, d.id);
    const e = ensure(uid);
    e.banned = d.data;
    e.sources.add('banned_users');
  }
  for (const d of adminsRes.docs) {
    const uid = pickStr(d.data.uid, d.id);
    const e = ensure(uid);
    e.adminDoc = d.data;
    e.sources.add('admins');
  }

  const accounts: RepoUserAccount[] = [];
  for (const [uid, entry] of byUid.entries()) {
    const u = entry.users || {};
    const up = entry.userpage || {};
    const b = entry.banned || {};

    const role = pickStr(
      u.role,
      u.group,
      up.role,
      up.group,
      entry.adminDoc ? 'admin' : '',
      'editor'
    );
    const groups = Array.from(
      new Set(
        [
          pickStr(u.role),
          pickStr(u.group),
          pickStr(up.role),
          pickStr(up.group),
          entry.adminDoc ? 'admin' : '',
        ].filter(Boolean)
      )
    );
    const isBanned =
      Boolean(u.isBanned) ||
      Boolean(up.isBanned) ||
      Boolean(entry.banned);
    const banReason = pickStr(u.banReason, up.banReason, b.reason, b.banReason);
    const displayName = pickStr(u.displayName, up.displayName, u.name, up.name, u.username, up.username, uid);
    const username = pickStr(u.username, up.username, u.displayName, up.displayName, uid);
    const email = pickStr(u.email, up.email).toLowerCase();
    const photoURL = pickStr(u.photoURL, up.photoURL, u.avatarUrl, up.avatarUrl);
    const editCount = pickNum(u.editCount, up.editCount, u.edits, up.edits);
    const createdAt = pickBestDate(u.createdAt, up.createdAt, u.joinedAt);
    const lastActivityAt = pickBestDate(u.updatedAt, u.lastLoginAt, up.updatedAt, b.bannedAt, createdAt);

    accounts.push({
      repoKey: meta.key,
      databaseId: meta.databaseId,
      uid,
      displayName,
      username,
      email,
      photoURL,
      role,
      groups,
      roleTier: classifyRoleTier(role, groups),
      isBanned,
      banReason,
      totpEnabled: Boolean(u.totpEnabled || u.twoFactorEnabled || up.totpEnabled),
      editCount,
      karma: typeof u.karma === 'number' ? u.karma : null,
      verificationStatus: '',
      sourceCollections: Array.from(entry.sources),
      hasExplicitAccountDoc: Boolean(entry.users || entry.userpage),
      createdAt,
      lastActivityAt,
      rawData: {
        ...(entry.users ? { users: entry.users } : {}),
        ...(entry.userpage ? { userpage: entry.userpage } : {}),
        ...(entry.banned ? { banned_users: entry.banned } : {}),
        ...(entry.adminDoc ? { admins: entry.adminDoc } : {}),
      },
    });
  }

  const coreErrors = [usersRes.error, userpageRes.error].filter(Boolean);
  return {
    accounts,
    summary: {
      repoKey: meta.key,
      repoName: meta.name,
      databaseId: meta.databaseId,
      status: coreErrors.length === 2 ? 'error' : coreErrors.length > 0 ? 'partial' : 'ok',
      count: accounts.length,
      reads: totalReads,
      errorMessage: coreErrors[0],
      unblockRequestsCount: unblockRes.docs.length,
    },
  };
}

async function fetchWikiWorldUsers(): Promise<{
  accounts: RepoUserAccount[];
  summary: RepoFetchSummary;
}> {
  const meta = UNIFIED_USER_DATABASES[1];
  const [rolesRes, recentRes, unblockRes] = await Promise.all([
    safeGetCollectionDocs(meta.databaseId, 'user_roles', 250),
    safeGetCollectionDocs(meta.databaseId, 'recent_changes', 150),
    safeGetCollectionDocs(meta.databaseId, 'unblock_requests', 100),
  ]);

  const totalReads = rolesRes.reads + recentRes.reads + unblockRes.reads;

  // Count edits and discover active authors from recent_changes
  const editsByUid = new Map<
    string,
    { count: number; name: string; latestAt: Date | null; earliestAt: Date | null }
  >();
  for (const rc of recentRes.docs) {
    const authorId = pickStr(rc.data.authorId);
    const authorName = pickStr(rc.data.author);
    if (!authorId) continue;
    const ts = pickBestDate(rc.data.timestamp, rc.data.createdAt);
    const prev = editsByUid.get(authorId) || {
      count: 0,
      name: authorName || authorId,
      latestAt: null,
      earliestAt: null,
    };
    prev.count += 1;
    if (authorName) prev.name = authorName;
    if (ts) {
      if (!prev.latestAt || ts.getTime() > prev.latestAt.getTime()) prev.latestAt = ts;
      if (!prev.earliestAt || ts.getTime() < prev.earliestAt.getTime()) prev.earliestAt = ts;
    }
    editsByUid.set(authorId, prev);
  }

  const byUid = new Map<string, RepoUserAccount>();

  for (const d of rolesRes.docs) {
    const uid = pickStr(d.data.uid, d.id);
    const groups = Array.isArray(d.data.groups)
      ? d.data.groups.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      : [];
    const primaryRole =
      WORLD_USER_GROUPS.find((g) => groups.includes(g)) || groups[0] || 'confirmado';
    const rcInfo = editsByUid.get(uid);
    const username = pickStr(d.data.username, rcInfo?.name, uid);
    const email = pickStr(d.data.email).toLowerCase();
    const updatedAt = pickBestDate(d.data.updatedAt, rcInfo?.latestAt);

    byUid.set(uid, {
      repoKey: meta.key,
      databaseId: meta.databaseId,
      uid,
      displayName: username,
      username,
      email,
      photoURL: '',
      role: primaryRole,
      groups,
      roleTier: classifyRoleTier(primaryRole, groups),
      isBanned: groups.includes('bloqueado'),
      banReason: groups.includes('bloqueado') ? 'Grupo "bloqueado" ativo em user_roles' : '',
      totpEnabled: false,
      editCount: rcInfo?.count || 0,
      karma: null,
      verificationStatus: '',
      sourceCollections: ['user_roles'],
      hasExplicitAccountDoc: true,
      createdAt: rcInfo?.earliestAt || updatedAt,
      lastActivityAt: updatedAt,
      rawData: { user_roles: d.data },
    });
  }

  // Also expose active authors found in recent_changes who don't yet have a user_roles record
  for (const [uid, rcInfo] of editsByUid.entries()) {
    if (byUid.has(uid) || uid === 'anonymous' || uid === 'system') continue;
    byUid.set(uid, {
      repoKey: meta.key,
      databaseId: meta.databaseId,
      uid,
      displayName: rcInfo.name,
      username: rcInfo.name,
      email: '',
      photoURL: '',
      role: 'editor',
      groups: ['confirmado'],
      roleTier: 'editor',
      isBanned: false,
      banReason: '',
      totpEnabled: false,
      editCount: rcInfo.count,
      karma: null,
      verificationStatus: '',
      sourceCollections: ['recent_changes'],
      hasExplicitAccountDoc: false,
      createdAt: rcInfo.earliestAt,
      lastActivityAt: rcInfo.latestAt,
      rawData: { discoveredFrom: 'recent_changes', editCountSample: rcInfo.count },
    });
  }

  const accounts = Array.from(byUid.values());
  return {
    accounts,
    summary: {
      repoKey: meta.key,
      repoName: meta.name,
      databaseId: meta.databaseId,
      status: rolesRes.error ? 'error' : 'ok',
      count: accounts.length,
      reads: totalReads,
      errorMessage: rolesRes.error,
      unblockRequestsCount: unblockRes.docs.length,
    },
  };
}

async function fetchNotMediaWikiUsers(): Promise<{
  accounts: RepoUserAccount[];
  summary: RepoFetchSummary;
}> {
  const meta = UNIFIED_USER_DATABASES[2];
  const [usersRes, userpageRes, bannedRes, verifRes, unblockRes] = await Promise.all([
    safeGetCollectionDocs(meta.databaseId, 'users', 250),
    safeGetCollectionDocs(meta.databaseId, 'userpage', 250),
    safeGetCollectionDocs(meta.databaseId, 'bannedusers', 250),
    safeGetCollectionDocs(meta.databaseId, 'account_verifications', 250),
    safeGetCollectionDocs(meta.databaseId, 'unblock_requests', 100),
  ]);

  const totalReads =
    usersRes.reads + userpageRes.reads + bannedRes.reads + verifRes.reads + unblockRes.reads;

  const byUid = new Map<
    string,
    {
      users?: Record<string, unknown>;
      userpage?: Record<string, unknown>;
      banned?: Record<string, unknown>;
      verification?: Record<string, unknown>;
      sources: Set<string>;
    }
  >();

  const ensure = (id: string) => {
    let entry = byUid.get(id);
    if (!entry) {
      entry = { sources: new Set<string>() };
      byUid.set(id, entry);
    }
    return entry;
  };

  for (const d of usersRes.docs) {
    if (d.id.startsWith('usr-')) continue;
    const uid = pickStr(d.data.uid, d.id);
    const e = ensure(uid);
    e.users = d.data;
    e.sources.add('users');
  }
  for (const d of userpageRes.docs) {
    const uid = pickStr(d.data.uid, d.id);
    const e = ensure(uid);
    e.userpage = d.data;
    e.sources.add('userpage');
  }
  for (const d of bannedRes.docs) {
    const uid = pickStr(d.data.uid, d.id);
    const e = ensure(uid);
    e.banned = d.data;
    e.sources.add('bannedusers');
  }
  for (const d of verifRes.docs) {
    const uid = pickStr(d.data.userId, d.id);
    const e = ensure(uid);
    e.verification = d.data;
    e.sources.add('account_verifications');
  }

  const accounts: RepoUserAccount[] = [];
  for (const [uid, entry] of byUid.entries()) {
    const u = entry.users || {};
    const up = entry.userpage || {};
    const b = entry.banned || {};
    const v = entry.verification || {};

    const role = pickStr(u.role, u.group, up.role, up.group, 'editor');
    const groups = Array.from(
      new Set([pickStr(u.role), pickStr(u.group), pickStr(up.role)].filter(Boolean))
    );
    const isBanned = Boolean(u.isBanned) || Boolean(up.isBanned) || Boolean(entry.banned);
    const banReason = pickStr(u.banReason, b.reason, b.banReason);
    const displayName = pickStr(u.displayName, up.displayName, u.username, up.username, uid);
    const username = pickStr(u.username, up.username, u.displayName, up.displayName, uid);
    const email = pickStr(u.email, up.email).toLowerCase();
    const photoURL = pickStr(u.photoURL, up.photoURL);
    const editCount = pickNum(u.editCount, up.editCount);
    const karma = typeof u.karma === 'number' ? u.karma : null;
    const createdAt = pickBestDate(u.createdAt, up.createdAt, u.totpEnrolledAt);
    const lastActivityAt = pickBestDate(
      u.lastLoginAt,
      u.syncedToCloudAt,
      u.updatedAt,
      up.updatedAt,
      u.bannedAt,
      createdAt
    );

    accounts.push({
      repoKey: meta.key,
      databaseId: meta.databaseId,
      uid,
      displayName,
      username,
      email,
      photoURL,
      role,
      groups,
      roleTier: classifyRoleTier(role, groups),
      isBanned,
      banReason,
      totpEnabled: Boolean(u.totpEnabled),
      editCount,
      karma,
      verificationStatus: pickStr(v.status, v.verificationStatus),
      sourceCollections: Array.from(entry.sources),
      hasExplicitAccountDoc: Boolean(entry.users || entry.userpage),
      createdAt,
      lastActivityAt,
      rawData: {
        ...(entry.users ? { users: entry.users } : {}),
        ...(entry.userpage ? { userpage: entry.userpage } : {}),
        ...(entry.banned ? { bannedusers: entry.banned } : {}),
        ...(entry.verification ? { account_verifications: entry.verification } : {}),
      },
    });
  }

  return {
    accounts,
    summary: {
      repoKey: meta.key,
      repoName: meta.name,
      databaseId: meta.databaseId,
      status: usersRes.error ? 'error' : 'ok',
      count: accounts.length,
      reads: totalReads,
      errorMessage: usersRes.error,
      unblockRequestsCount: unblockRes.docs.length,
    },
  };
}

export function buildUnifiedIdentities(records: RepoUserAccount[]): UnifiedUserIdentity[] {
  const groups = new Map<string, RepoUserAccount[]>();
  const emailToKey = new Map<string, string>();
  const uidToKey = new Map<string, string>();

  for (const rec of records) {
    const emailNorm = rec.email.trim().toLowerCase();
    const uidNorm = rec.uid.trim();

    let key =
      (emailNorm && emailToKey.get(emailNorm)) ||
      (uidNorm && uidToKey.get(uidNorm)) ||
      '';

    if (!key) {
      key = emailNorm ? `email:${emailNorm}` : `uid:${uidNorm}`;
    }

    if (emailNorm) emailToKey.set(emailNorm, key);
    if (uidNorm) uidToKey.set(uidNorm, key);

    const arr = groups.get(key) || [];
    arr.push(rec);
    groups.set(key, arr);
  }

  const identities: UnifiedUserIdentity[] = [];
  for (const [identityKey, items] of groups.entries()) {
    const accountsByRepo: Partial<Record<WikiUserDbKey, RepoUserAccount>> = {};
    for (const acc of items) {
      const existing = accountsByRepo[acc.repoKey];
      if (!existing || acc.hasExplicitAccountDoc) {
        accountsByRepo[acc.repoKey] = acc;
      }
    }

    const linked = Object.values(accountsByRepo).filter((x): x is RepoUserAccount => Boolean(x));
    let highestTier: UnifiedRoleTier = 'reader';
    for (const acc of linked) {
      if (TIER_RANK[acc.roleTier] > TIER_RANK[highestTier]) {
        highestTier = acc.roleTier;
      }
    }

    let latestActivityAt: Date | null = null;
    let earliestCreatedAt: Date | null = null;
    for (const acc of linked) {
      const dt = acc.lastActivityAt || acc.createdAt;
      if (dt && (!latestActivityAt || dt.getTime() > latestActivityAt.getTime())) {
        latestActivityAt = dt;
      }
      const cr = acc.createdAt || acc.lastActivityAt;
      if (cr && (!earliestCreatedAt || cr.getTime() < earliestCreatedAt.getTime())) {
        earliestCreatedAt = cr;
      }
    }

    const displayName =
      linked.find((a) => a.displayName && a.displayName !== a.uid)?.displayName ||
      linked[0]?.displayName ||
      linked[0]?.uid ||
      'Usuário';
    const username =
      linked.find((a) => a.username && a.username !== a.uid)?.username ||
      displayName;
    const email = linked.find((a) => a.email)?.email || '';
    const photoURL = linked.find((a) => a.photoURL)?.photoURL || '';
    const primaryUid = linked[0]?.uid || '';

    identities.push({
      identityKey,
      primaryUid,
      displayName,
      username,
      email,
      photoURL,
      highestTier,
      anyBanned: linked.some((a) => a.isBanned),
      allBanned: linked.length > 0 && linked.every((a) => a.isBanned),
      anyTotp: linked.some((a) => a.totpEnabled),
      totalEdits: linked.reduce((sum, a) => sum + a.editCount, 0),
      latestActivityAt,
      earliestCreatedAt,
      accountsByRepo,
      accountCount: linked.length,
    });
  }

  identities.sort((a, b) => {
    const tierDiff = TIER_RANK[b.highestTier] - TIER_RANK[a.highestTier];
    if (tierDiff !== 0) return tierDiff;
    const countDiff = b.accountCount - a.accountCount;
    if (countDiff !== 0) return countDiff;
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  return identities;
}

export async function fetchAllUnifiedUsers(): Promise<UnifiedUsersSnapshot> {
  const [altRes, worldRes, nmRes] = await Promise.all([
    fetchWikiAlternativeUsers(),
    fetchWikiWorldUsers(),
    fetchNotMediaWikiUsers(),
  ]);

  const records = [...altRes.accounts, ...worldRes.accounts, ...nmRes.accounts];
  const identities = buildUnifiedIdentities(records);
  const summaries = [altRes.summary, worldRes.summary, nmRes.summary];
  const totalReads = summaries.reduce((sum, s) => sum + s.reads, 0);

  return {
    records,
    identities,
    summaries,
    totalReads,
    fetchedAt: new Date().toISOString(),
  };
}

export function translateExternalUserError(repoKey: WikiUserDbKey, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const meta = UNIFIED_USER_DATABASES.find((d) => d.key === repoKey);
  const name = meta?.name || repoKey;

  if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
    if (repoKey === 'wiki-wazzimagiygg-world') {
      return `Permissão negada em ${name}: as regras desse banco exigem que sua conta tenha 2FA ativo na própria coleção /user_two_factor desse banco e cargo "burocrata".`;
    }
    return `Permissão negada em ${name}: certifique-se de estar autenticado como administrador autorizado nas firestore.rules desse banco.`;
  }
  return `Erro em ${name}: ${msg}`;
}

export async function updateRepoUserRole(
  repoKey: WikiUserDbKey,
  uid: string,
  params: {
    newRole?: string;
    newGroups?: string[];
    previousGroups?: string[];
    reason?: string;
    displayName: string;
    username: string;
    email: string;
  },
  actor: AdminActor
): Promise<void> {
  const meta = UNIFIED_USER_DATABASES.find((d) => d.key === repoKey)!;
  const targetDb = getFirestoreInstanceForDatabase(meta.databaseId);
  const now = new Date().toISOString();

  try {
    if (repoKey === 'wiki-wazzimagiygg-world') {
      const nextGroups = Array.from(new Set(params.newGroups || []));
      const prevGroups = params.previousGroups || [];
      const added = nextGroups.filter((g) => !prevGroups.includes(g));
      const removed = prevGroups.filter((g) => !nextGroups.includes(g));

      await setDoc(
        doc(targetDb, 'user_roles', uid),
        {
          uid,
          username: params.username || params.displayName || uid,
          ...(params.email ? { email: params.email } : {}),
          groups: nextGroups,
          updatedAt: now,
          updatedBy: actor.name,
          updatedByUid: actor.uid,
        },
        { merge: true }
      );

      await addDoc(collection(targetDb, 'bureaucrat_logs'), {
        timestamp: now,
        bureaucratUid: actor.uid,
        bureaucratName: actor.name,
        targetUid: uid,
        targetName: params.username || params.displayName || uid,
        addedGroups: added,
        removedGroups: removed,
        reason: (params.reason || '').trim() || 'Alteração via Gestão Unificada de Usuários',
        expiry: 'Indefinido',
      });
      return;
    }

    const role = (params.newRole || 'editor').trim();
    const userRef = doc(targetDb, 'users', uid);
    await setDoc(
      userRef,
      {
        uid,
        displayName: params.displayName || params.username || uid,
        username: params.username || params.displayName || uid,
        ...(params.email ? { email: params.email } : {}),
        role,
        ...(repoKey === 'wiki-alternative' ? { group: role } : {}),
        updatedAt: now,
      },
      { merge: true }
    );

    const userpageRef = doc(targetDb, 'userpage', uid);
    const upSnap = await getDoc(userpageRef);
    if (upSnap.exists()) {
      await setDoc(
        userpageRef,
        {
          role,
          ...(repoKey === 'wiki-alternative' ? { group: role } : {}),
          updatedAt: now,
        },
        { merge: true }
      );
    }
  } catch (err) {
    throw new Error(translateExternalUserError(repoKey, err));
  }
}

export async function setRepoUserBanStatus(
  repoKey: WikiUserDbKey,
  uid: string,
  params: {
    ban: boolean;
    reason: string;
    account: RepoUserAccount;
  },
  actor: AdminActor
): Promise<void> {
  const meta = UNIFIED_USER_DATABASES.find((d) => d.key === repoKey)!;
  const targetDb = getFirestoreInstanceForDatabase(meta.databaseId);
  const now = new Date().toISOString();
  const cleanReason = params.reason.trim() || 'Bloqueio administrativo unificado';

  try {
    if (repoKey === 'wiki-wazzimagiygg-world') {
      const prevGroups = params.account.groups;
      const nextGroups = params.ban
        ? Array.from(new Set([...prevGroups, 'bloqueado']))
        : prevGroups.filter((g) => g !== 'bloqueado');

      await updateRepoUserRole(
        repoKey,
        uid,
        {
          newGroups: nextGroups,
          previousGroups: prevGroups,
          reason: params.ban ? `Bloqueio: ${cleanReason}` : `Desbloqueio: ${cleanReason}`,
          displayName: params.account.displayName,
          username: params.account.username,
          email: params.account.email,
        },
        actor
      );
      return;
    }

    const banCol = repoKey === 'wiki-alternative' ? 'banned_users' : 'bannedusers';

    await setDoc(
      doc(targetDb, 'users', uid),
      {
        uid,
        displayName: params.account.displayName || uid,
        username: params.account.username || uid,
        ...(params.account.email ? { email: params.account.email } : {}),
        role: params.account.role || 'editor',
        isBanned: params.ban,
        banReason: params.ban ? cleanReason : '',
        ...(repoKey === 'notmediawiki-beta' && params.ban ? { bannedAt: now } : {}),
        updatedAt: now,
      },
      { merge: true }
    );

    if (params.ban) {
      await setDoc(doc(targetDb, banCol, uid), {
        uid,
        username: params.account.username || params.account.displayName || uid,
        reason: cleanReason,
        bannedBy: actor.name,
        bannedByUid: actor.uid,
        bannedAt: now,
      });
    } else {
      await deleteDoc(doc(targetDb, banCol, uid)).catch(() => {});
    }
  } catch (err) {
    throw new Error(translateExternalUserError(repoKey, err));
  }
}

export async function provisionRepoUserAccount(
  repoKey: WikiUserDbKey,
  payload: {
    uid: string;
    displayName: string;
    username: string;
    email: string;
    role: string;
    worldGroups?: string[];
  },
  actor: AdminActor
): Promise<void> {
  const meta = UNIFIED_USER_DATABASES.find((d) => d.key === repoKey)!;
  const targetDb = getFirestoreInstanceForDatabase(meta.databaseId);
  const now = new Date().toISOString();
  const uid = payload.uid.trim();
  const displayName = payload.displayName.trim() || payload.username.trim() || uid;
  const username = payload.username.trim() || displayName;
  const email = payload.email.trim().toLowerCase();

  try {
    if (repoKey === 'wiki-wazzimagiygg-world') {
      const groups =
        payload.worldGroups && payload.worldGroups.length > 0
          ? payload.worldGroups
          : ['confirmado'];
      await setDoc(doc(targetDb, 'user_roles', uid), {
        uid,
        username,
        ...(email ? { email } : {}),
        groups,
        updatedAt: now,
        updatedBy: actor.name,
        updatedByUid: actor.uid,
      });
      await addDoc(collection(targetDb, 'bureaucrat_logs'), {
        timestamp: now,
        bureaucratUid: actor.uid,
        bureaucratName: actor.name,
        targetUid: uid,
        targetName: username,
        addedGroups: groups,
        removedGroups: [],
        reason: 'Provisionamento via Gestão Unificada de Usuários',
        expiry: 'Indefinido',
      });
      return;
    }

    const baseDoc: Record<string, unknown> = {
      uid,
      id: uid,
      displayName,
      username,
      ...(email ? { email } : {}),
      role: payload.role,
      ...(repoKey === 'wiki-alternative' ? { group: payload.role } : {}),
      isBanned: false,
      editCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    if (repoKey === 'notmediawiki-beta') {
      baseDoc.karma = 10;
      baseDoc.positiveVotesReceived = 0;
      baseDoc.negativeVotesReceived = 0;
      baseDoc.totpEnabled = false;
    }

    await setDoc(doc(targetDb, 'users', uid), baseDoc, { merge: true });
  } catch (err) {
    throw new Error(translateExternalUserError(repoKey, err));
  }
}

export async function deleteRepoUserAccount(
  repoKey: WikiUserDbKey,
  uid: string
): Promise<void> {
  const meta = UNIFIED_USER_DATABASES.find((d) => d.key === repoKey)!;
  const targetDb = getFirestoreInstanceForDatabase(meta.databaseId);

  try {
    if (repoKey === 'wiki-wazzimagiygg-world') {
      await deleteDoc(doc(targetDb, 'user_roles', uid));
      return;
    }

    await deleteDoc(doc(targetDb, 'users', uid));
    await deleteDoc(doc(targetDb, 'userpage', uid)).catch(() => {});
    const banCol = repoKey === 'wiki-alternative' ? 'banned_users' : 'bannedusers';
    await deleteDoc(doc(targetDb, banCol, uid)).catch(() => {});
  } catch (err) {
    throw new Error(translateExternalUserError(repoKey, err));
  }
}

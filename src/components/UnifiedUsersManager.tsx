import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getConsoleDataUrl } from '../config/externalRepos';
import {
  AdminActor,
  deleteRepoUserAccount,
  fetchAllUnifiedUsers,
  NOTMEDIAWIKI_ROLES,
  provisionRepoUserAccount,
  RepoUserAccount,
  setRepoUserBanStatus,
  UNIFIED_USER_DATABASES,
  UnifiedRoleTier,
  UnifiedUserIdentity,
  UnifiedUsersSnapshot,
  updateRepoUserRole,
  WIKI_ALT_ROLES,
  WikiUserDbKey,
  WORLD_USER_GROUPS,
} from '../services/unifiedUsersService';
import { DatePeriodFilterBar } from './DatePeriodFilterBar';
import {
  collectAvailableYears,
  createDefaultDateFilter,
  DateFilterValue,
  formatDateShortPt,
  isDateFilterActive,
  matchesDateFilter,
} from '../utils/dateFilter';

interface UnifiedUsersManagerProps {
  isAdmin: boolean;
  currentActor: AdminActor | null;
  onRecordTelemetry: (delta: { reads?: number; writes?: number; deletes?: number }) => void;
  onSignIn: () => void;
  externalCreateTrigger?: number;
}

const TIER_LABELS: Record<UnifiedRoleTier, string> = {
  superadmin: 'Superadmin / Burocrata',
  admin: 'Admin / Sysop',
  moderator: 'Moderador / Auditor',
  editor: 'Editor',
  reader: 'Leitor',
  bot: 'Bot',
};

function formatDateTimePt(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const UnifiedUsersManager: React.FC<UnifiedUsersManagerProps> = ({
  isAdmin,
  currentActor,
  onRecordTelemetry,
  onSignIn,
  externalCreateTrigger = 0,
}) => {
  const [snapshot, setSnapshot] = useState<UnifiedUsersSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // View & Filters
  const [viewMode, setViewMode] = useState<'unified' | 'per_db'>('unified');
  const [searchQuery, setSearchQuery] = useState('');
  const [dbFilter, setDbFilter] = useState<'all' | WikiUserDbKey>('all');
  const [tierFilter, setTierFilter] = useState<'all' | UnifiedRoleTier>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'banned' | 'totp'>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(() => createDefaultDateFilter());

  // Selection & Inspector
  const [selectedIdentityKey, setSelectedIdentityKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedJsonRepo, setExpandedJsonRepo] = useState<WikiUserDbKey | null>(null);

  // Per-repo edit drafts inside Inspector
  const [roleDrafts, setRoleDrafts] = useState<Partial<Record<WikiUserDbKey, string>>>({});
  const [worldGroupsDraft, setWorldGroupsDraft] = useState<string[]>([]);
  const [actionReason, setActionReason] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmDeleteRepo, setConfirmDeleteRepo] = useState<WikiUserDbKey | null>(null);

  // New User Provision Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newUid, setNewUid] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTargetDbs, setNewTargetDbs] = useState<Set<WikiUserDbKey>>(
    () => new Set(['wiki-alternative', 'wiki-wazzimagiygg-world', 'notmediawiki-beta'])
  );
  const [newAltRole, setNewAltRole] = useState<string>('editor');
  const [newNmwRole, setNewNmwRole] = useState<string>('editor');
  const [newWorldGroups, setNewWorldGroups] = useState<string[]>(['confirmado']);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAllUnifiedUsers();
      setSnapshot(data);
      onRecordTelemetry({ reads: data.totalReads });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao carregar usuários dos 3 bancos Firebase.');
    } finally {
      setLoading(false);
    }
  }, [onRecordTelemetry]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (externalCreateTrigger > 0 && isAdmin) {
      setCreateModalOpen(true);
    }
  }, [externalCreateTrigger, isAdmin]);

  const identities = useMemo(() => snapshot?.identities || [], [snapshot]);
  const records = useMemo(() => snapshot?.records || [], [snapshot]);

  const availableYears = useMemo(() => {
    return collectAvailableYears(
      records.flatMap((r) => [r.lastActivityAt, r.createdAt])
    );
  }, [records]);

  const filteredIdentities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dateActive = isDateFilterActive(dateFilter);

    return identities.filter((idObj) => {
      if (dbFilter !== 'all' && !idObj.accountsByRepo[dbFilter]) return false;
      if (tierFilter !== 'all' && idObj.highestTier !== tierFilter) return false;
      if (statusFilter === 'banned' && !idObj.anyBanned) return false;
      if (statusFilter === 'active' && idObj.anyBanned) return false;
      if (statusFilter === 'totp' && !idObj.anyTotp) return false;

      if (dateActive) {
        const refDate = idObj.latestActivityAt || idObj.earliestCreatedAt;
        if (!matchesDateFilter(refDate, dateFilter)) return false;
      }

      if (q) {
        const linkedText = Object.values(idObj.accountsByRepo)
          .filter((a): a is RepoUserAccount => Boolean(a))
          .map((a) => `${a.role} ${a.groups.join(' ')} ${a.uid} ${a.username}`)
          .join(' ');
        const hay = `${idObj.displayName} ${idObj.username} ${idObj.email} ${idObj.primaryUid} ${linkedText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [identities, searchQuery, dbFilter, tierFilter, statusFilter, dateFilter]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dateActive = isDateFilterActive(dateFilter);

    return records.filter((rec) => {
      if (dbFilter !== 'all' && rec.repoKey !== dbFilter) return false;
      if (tierFilter !== 'all' && rec.roleTier !== tierFilter) return false;
      if (statusFilter === 'banned' && !rec.isBanned) return false;
      if (statusFilter === 'active' && rec.isBanned) return false;
      if (statusFilter === 'totp' && !rec.totpEnabled) return false;

      if (dateActive) {
        if (!matchesDateFilter(rec.lastActivityAt || rec.createdAt, dateFilter)) return false;
      }

      if (q) {
        const hay = `${rec.displayName} ${rec.username} ${rec.email} ${rec.uid} ${rec.role} ${rec.groups.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, searchQuery, dbFilter, tierFilter, statusFilter, dateFilter]);

  const selectedIdentity = useMemo<UnifiedUserIdentity | null>(() => {
    if (filteredIdentities.length === 0) return null;
    if (selectedIdentityKey) {
      const found = filteredIdentities.find((i) => i.identityKey === selectedIdentityKey);
      if (found) return found;
    }
    return filteredIdentities[0];
  }, [filteredIdentities, selectedIdentityKey]);

  // Keep draft inputs synchronized with selected identity
  useEffect(() => {
    if (!selectedIdentity) return;
    setRoleDrafts({
      'wiki-alternative': selectedIdentity.accountsByRepo['wiki-alternative']?.role || 'editor',
      'notmediawiki-beta': selectedIdentity.accountsByRepo['notmediawiki-beta']?.role || 'editor',
    });
    setWorldGroupsDraft(
      selectedIdentity.accountsByRepo['wiki-wazzimagiygg-world']?.groups || ['confirmado']
    );
    setConfirmDeleteRepo(null);
    setExpandedJsonRepo(null);
  }, [selectedIdentity]);

  // KPIs
  const kpis = useMemo(() => {
    const adminsCount = identities.filter(
      (i) => i.highestTier === 'superadmin' || i.highestTier === 'admin'
    ).length;
    const bannedCount = identities.filter((i) => i.anyBanned).length;
    const totpCount = identities.filter((i) => i.anyTotp).length;
    const multiDbCount = identities.filter((i) => i.accountCount > 1).length;
    const unblockTotal = (snapshot?.summaries || []).reduce(
      (sum, s) => sum + s.unblockRequestsCount,
      0
    );
    return { adminsCount, bannedCount, totpCount, multiDbCount, unblockTotal };
  }, [identities, snapshot]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveRole = async (repoKey: WikiUserDbKey, account: RepoUserAccount) => {
    if (!isAdmin || !currentActor) return;
    setBusyAction(`role:${repoKey}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      if (repoKey === 'wiki-wazzimagiygg-world') {
        await updateRepoUserRole(
          repoKey,
          account.uid,
          {
            newGroups: worldGroupsDraft,
            previousGroups: account.groups,
            reason: actionReason,
            displayName: account.displayName,
            username: account.username,
            email: account.email,
          },
          currentActor
        );
      } else {
        const nextRole = roleDrafts[repoKey] || account.role;
        await updateRepoUserRole(
          repoKey,
          account.uid,
          {
            newRole: nextRole,
            displayName: account.displayName,
            username: account.username,
            email: account.email,
          },
          currentActor
        );
      }
      onRecordTelemetry({ writes: 1 });
      setFeedbackMsg(`Permissões de "${account.displayName}" atualizadas em ${repoKey}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar cargo.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleBan = async (
    repoKey: WikiUserDbKey,
    account: RepoUserAccount,
    ban: boolean
  ) => {
    if (!isAdmin || !currentActor) return;
    setBusyAction(`ban:${repoKey}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await setRepoUserBanStatus(
        repoKey,
        account.uid,
        {
          ban,
          reason: actionReason || 'Moderação via Gestão Unificada',
          account,
        },
        currentActor
      );
      onRecordTelemetry({ writes: 2 });
      setFeedbackMsg(
        ban
          ? `Usuário "${account.displayName}" bloqueado em ${repoKey}.`
          : `Bloqueio de "${account.displayName}" removido em ${repoKey}.`
      );
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao alterar bloqueio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGlobalBanToggle = async (identity: UnifiedUserIdentity, ban: boolean) => {
    if (!isAdmin || !currentActor) return;
    const linked = Object.values(identity.accountsByRepo).filter(
      (a): a is RepoUserAccount => Boolean(a)
    );
    if (linked.length === 0) return;

    setBusyAction('global-ban');
    setErrorMsg(null);
    setFeedbackMsg(null);
    const succeeded: string[] = [];
    const failed: string[] = [];

    for (const acc of linked) {
      try {
        await setRepoUserBanStatus(
          acc.repoKey,
          acc.uid,
          {
            ban,
            reason: actionReason || 'Ação administrativa global nas 3 Wikis',
            account: acc,
          },
          currentActor
        );
        onRecordTelemetry({ writes: 2 });
        succeeded.push(acc.repoKey);
      } catch (err) {
        failed.push(err instanceof Error ? err.message : acc.repoKey);
      }
    }

    if (succeeded.length > 0) {
      setFeedbackMsg(
        `${ban ? 'Bloqueio' : 'Desbloqueio'} global aplicado para "${identity.displayName}" em: ${succeeded.join(', ')}.`
      );
    }
    if (failed.length > 0) {
      setErrorMsg(failed.join(' | '));
    }
    setBusyAction(null);
    await loadAll();
  };

  const handleProvisionIntoRepo = async (
    repoKey: WikiUserDbKey,
    identity: UnifiedUserIdentity
  ) => {
    if (!isAdmin || !currentActor) return;
    setBusyAction(`provision:${repoKey}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const defaultRole =
        repoKey === 'wiki-alternative'
          ? roleDrafts['wiki-alternative'] || 'editor'
          : repoKey === 'notmediawiki-beta'
          ? roleDrafts['notmediawiki-beta'] || 'editor'
          : 'confirmado';

      await provisionRepoUserAccount(
        repoKey,
        {
          uid: identity.primaryUid,
          displayName: identity.displayName,
          username: identity.username,
          email: identity.email,
          role: defaultRole,
          worldGroups: worldGroupsDraft.length > 0 ? worldGroupsDraft : ['confirmado'],
        },
        currentActor
      );
      onRecordTelemetry({ writes: 1 });
      setFeedbackMsg(`Conta "${identity.displayName}" provisionada em ${repoKey}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao provisionar usuário.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteRepoAccount = async (repoKey: WikiUserDbKey, account: RepoUserAccount) => {
    if (!isAdmin) return;
    setBusyAction(`delete:${repoKey}`);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await deleteRepoUserAccount(repoKey, account.uid);
      onRecordTelemetry({ deletes: 1 });
      setConfirmDeleteRepo(null);
      setFeedbackMsg(`Registro de "${account.displayName}" removido de ${repoKey}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao excluir registro.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !currentActor) return;
    setCreateError(null);

    const uid = newUid.trim();
    const displayName = newDisplayName.trim();
    if (!uid || !/^[a-zA-Z0-9_.-]{3,128}$/.test(uid)) {
      setCreateError('Informe um UID válido (3–128 caracteres, sem espaços).');
      return;
    }
    if (!displayName) {
      setCreateError('Informe o nome de exibição do usuário.');
      return;
    }
    if (newTargetDbs.size === 0) {
      setCreateError('Selecione ao menos um banco de dados Firebase de destino.');
      return;
    }

    setCreatingUser(true);
    const errors: string[] = [];
    const created: string[] = [];

    try {
      for (const dbKey of newTargetDbs) {
        try {
          await provisionRepoUserAccount(
            dbKey,
            {
              uid,
              displayName,
              username: newUsername.trim() || displayName,
              email: newEmail.trim(),
              role: dbKey === 'wiki-alternative' ? newAltRole : newNmwRole,
              worldGroups: newWorldGroups,
            },
            currentActor
          );
          onRecordTelemetry({ writes: 1 });
          created.push(dbKey);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : dbKey);
        }
      }

      if (created.length > 0) {
        setFeedbackMsg(`Usuário "${displayName}" registrado em: ${created.join(', ')}.`);
        await loadAll();
      }
      if (errors.length > 0) {
        setCreateError(errors.join(' | '));
      } else {
        setNewUid('');
        setNewDisplayName('');
        setNewUsername('');
        setNewEmail('');
        setCreateModalOpen(false);
      }
    } finally {
      setCreatingUser(false);
    }
  };

  const handleExportCsv = () => {
    const escape = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'UID',
      'Nome',
      'Username',
      'Email',
      'Nivel',
      'Wiki-alternative',
      'Wiki-WazzimaGiygg-World',
      'NotMediaWiki-Beta',
      'Banido',
      '2FA',
      'Edicoes',
    ].join(',');
    const lines = filteredIdentities.map((idObj) => {
      const alt = idObj.accountsByRepo['wiki-alternative'];
      const world = idObj.accountsByRepo['wiki-wazzimagiygg-world'];
      const nmw = idObj.accountsByRepo['notmediawiki-beta'];
      return [
        idObj.primaryUid,
        idObj.displayName,
        idObj.username,
        idObj.email,
        TIER_LABELS[idObj.highestTier],
        alt ? `${alt.role}${alt.isBanned ? ' (banido)' : ''}` : '—',
        world ? world.groups.join('|') || world.role : '—',
        nmw ? `${nmw.role}${nmw.isBanned ? ' (banido)' : ''}` : '—',
        idObj.anyBanned ? 'Sim' : 'Não',
        idObj.anyTotp ? 'Ativo' : 'Não',
        idObj.totalEdits,
      ]
        .map(escape)
        .join(',');
    });
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'usuarios_unificados_wazzimagiygg.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setDbFilter('all');
    setTierFilter('all');
    setStatusFilter('all');
    setDateFilter((prev) => ({ ...prev, mode: 'all' }));
  };

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Identidades Unificadas</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {identities.length}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {records.length} registro(s) · {kpis.multiDbCount} em múltiplos bancos
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Contas por Repositório</p>
          <p className="text-sm font-bold text-slate-900 font-mono tabular-nums pt-1">
            Alt {snapshot?.summaries[0]?.count ?? 0} · World {snapshot?.summaries[1]?.count ?? 0} · NMW {snapshot?.summaries[2]?.count ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            3 bancos Firestore no projeto wzzm-ce3fc
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Admins, Burocratas &amp; 2FA</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpis.adminsCount}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {kpis.totpCount} conta(s) com TOTP ativo detectado
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Bloqueados &amp; Apelos</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {kpis.bannedCount}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {kpis.unblockTotal} pedido(s) de desbloqueio lido(s)
          </p>
        </div>
      </div>

      {/* 3 Firebase Database Connection Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {UNIFIED_USER_DATABASES.map((dbMeta) => {
          const sum = snapshot?.summaries.find((s) => s.repoKey === dbMeta.key);
          return (
            <div
              key={dbMeta.key}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {dbMeta.name}
                  </span>
                  <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums shrink-0">
                    {sum ? `${sum.count} usuário(s)` : 'Lendo...'}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 truncate" title={dbMeta.databaseId}>
                  {dbMeta.databaseId}
                </p>
                <p className="text-[11px] text-slate-600 font-mono">
                  {dbMeta.userCollectionLabel}
                </p>
                {sum?.errorMessage && (
                  <p className="text-[11px] text-amber-800">
                    Leitura parcial: {sum.errorMessage}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 text-[11px]">
                <a
                  href={dbMeta.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-600 hover:text-slate-900 hover:underline underline-offset-2 inline-flex items-center gap-1"
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={getConsoleDataUrl(dbMeta.projectId, dbMeta.databaseId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-800 hover:underline underline-offset-2 inline-flex items-center gap-1"
                >
                  <span>Console Firestore</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            Modo leitura unificada: entre como administrador para alterar cargos, banir/desbloquear ou provisionar usuários nos bancos Firebase.
          </span>
          <button
            type="button"
            onClick={onSignIn}
            className="px-3 py-1.5 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Entrar como Admin
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nome, @user, e-mail, UID ou cargo..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={dbFilter}
              onChange={(e) => setDbFilter(e.target.value as 'all' | WikiUserDbKey)}
              aria-label="Filtrar por banco"
              className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todos os 3 bancos</option>
              {UNIFIED_USER_DATABASES.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'all' | UnifiedRoleTier)}
              aria-label="Filtrar por cargo"
              className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todos os cargos</option>
              <option value="superadmin">Superadmin / Burocrata</option>
              <option value="admin">Admin / Sysop</option>
              <option value="moderator">Moderador / Auditor</option>
              <option value="editor">Editor</option>
              <option value="reader">Leitor</option>
              <option value="bot">Bot</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'banned' | 'totp')}
              aria-label="Filtrar por status"
              className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="all">Todos os status</option>
              <option value="active">Somente ativos</option>
              <option value="banned">Banidos / Bloqueados</option>
              <option value="totp">Com 2FA (TOTP)</option>
            </select>

            <DatePeriodFilterBar
              value={dateFilter}
              onChange={setDateFilter}
              availableYears={availableYears}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('unified')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'unified'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Identidade
              </button>
              <button
                type="button"
                onClick={() => setViewMode('per_db')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'per_db'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Banco
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Lendo...' : 'Sincronizar'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredIdentities.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Novo Usuário</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-red-800">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-900 cursor-pointer"
            aria-label="Fechar erro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Workspace: Unified Directory (Left) + Cross-DB User Inspector (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-800">
              {viewMode === 'unified'
                ? `Identidades Unificadas (${filteredIdentities.length})`
                : `Contas por Banco Firebase (${filteredRecords.length})`}
            </span>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {snapshot ? `Leitura ${formatDateTimePt(new Date(snapshot.fetchedAt))}` : 'Conectando...'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
            {loading && identities.length === 0 ? (
              <div className="p-8 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : viewMode === 'unified' ? (
              filteredIdentities.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <Users className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-medium text-slate-800">
                    Nenhum usuário encontrado com os filtros atuais
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                    <tr className="text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Usuário</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Wiki Alt</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Wiki World</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">NotMediaWiki</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Edições</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredIdentities.map((idObj) => {
                      const isSel = selectedIdentity?.identityKey === idObj.identityKey;
                      const alt = idObj.accountsByRepo['wiki-alternative'];
                      const world = idObj.accountsByRepo['wiki-wazzimagiygg-world'];
                      const nmw = idObj.accountsByRepo['notmediawiki-beta'];

                      return (
                        <tr
                          key={idObj.identityKey}
                          onClick={() => setSelectedIdentityKey(idObj.identityKey)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-3 max-w-[220px]">
                            <p className="font-semibold text-slate-900 truncate">
                              {idObj.displayName}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 truncate">
                              {idObj.email || idObj.primaryUid}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {alt ? (
                              <span className={alt.isBanned ? 'text-red-700 font-semibold' : 'text-slate-800'}>
                                {alt.role}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {world ? (
                              <span className={world.isBanned ? 'text-red-700 font-semibold' : 'text-slate-800'}>
                                {world.groups.length > 0 ? world.groups[0] : world.role}
                                {world.groups.length > 1 ? ` +${world.groups.length - 1}` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {nmw ? (
                              <span className={nmw.isBanned ? 'text-red-700 font-semibold' : 'text-slate-800'}>
                                {nmw.role}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {idObj.totalEdits}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                            {idObj.anyBanned ? (
                              <span className="text-red-700 font-semibold">Bloqueado</span>
                            ) : idObj.anyTotp ? (
                              <span className="text-emerald-800 font-medium">Ativo · 2FA</span>
                            ) : (
                              <span className="text-slate-600">Ativo</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            ) : filteredRecords.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-800">
                  Nenhuma conta encontrada para os filtros selecionados
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                  <tr className="text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Banco</th>
                    <th className="py-2.5 px-3">Usuário / UID</th>
                    <th className="py-2.5 px-3">Cargo / Grupos</th>
                    <th className="py-2.5 px-3">Data</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRecords.map((rec) => {
                    const dbLabel =
                      UNIFIED_USER_DATABASES.find((d) => d.key === rec.repoKey)?.shortName ||
                      rec.repoKey;
                    const linkedIdentity = identities.find(
                      (i) => i.accountsByRepo[rec.repoKey]?.uid === rec.uid
                    );
                    const isSel =
                      linkedIdentity && selectedIdentity?.identityKey === linkedIdentity.identityKey;

                    return (
                      <tr
                        key={`${rec.repoKey}:${rec.uid}`}
                        onClick={() => linkedIdentity && setSelectedIdentityKey(linkedIdentity.identityKey)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-medium text-emerald-900 whitespace-nowrap">
                          {dbLabel}
                        </td>
                        <td className="py-2.5 px-3 max-w-[200px]">
                          <p className="font-semibold text-slate-900 truncate">{rec.displayName}</p>
                          <p className="text-[11px] font-mono text-slate-500 truncate">
                            {rec.email || rec.uid}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">
                          {rec.repoKey === 'wiki-wazzimagiygg-world'
                            ? rec.groups.join(', ') || rec.role
                            : rec.role}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDateShortPt(rec.lastActivityAt || rec.createdAt)}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] whitespace-nowrap">
                          {rec.isBanned ? (
                            <span className="text-red-700 font-semibold">Bloqueado</span>
                          ) : (
                            <span className="text-slate-700">Ativo</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right: Cross-Database User Inspector & Actions */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!selectedIdentity ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-2">
              <Users className="w-7 h-7 text-slate-400 mx-auto" />
              <p>Selecione qualquer usuário na lista para inspecionar e gerenciar suas contas nos 3 bancos Firebase.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {/* Identity Header */}
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-semibold text-slate-900 truncate">
                      {selectedIdentity.displayName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span>{TIER_LABELS[selectedIdentity.highestTier]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {selectedIdentity.accountCount}/3 banco(s)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {selectedIdentity.totalEdits} edição(ões)
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      selectedIdentity.anyBanned ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {selectedIdentity.anyBanned ? 'Com Bloqueio' : 'Regular'}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs">
                  {selectedIdentity.email && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">E-mail:</span>
                      <span className="font-mono text-slate-900 truncate">{selectedIdentity.email}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">UID principal:</span>
                    <div className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-slate-900 truncate">
                        {selectedIdentity.primaryUid}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyText('uid', selectedIdentity.primaryUid)}
                        className="text-slate-400 hover:text-slate-800 cursor-pointer shrink-0"
                        title="Copiar UID"
                      >
                        {copiedKey === 'uid' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Última atividade:</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {formatDateTimePt(selectedIdentity.latestActivityAt)}
                    </span>
                  </div>
                </div>

                {/* Global Admin Action Strip */}
                {isAdmin && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      placeholder="Motivo para auditoria / bloqueio (opcional)..."
                      className="w-full h-8 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'global-ban'}
                        onClick={() => void handleGlobalBanToggle(selectedIdentity, true)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Bloquear nos bancos vinculados</span>
                      </button>
                      {selectedIdentity.anyBanned && (
                        <button
                          type="button"
                          disabled={busyAction === 'global-ban'}
                          onClick={() => void handleGlobalBanToggle(selectedIdentity, false)}
                          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Desbloquear em todos</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Per-Database Account Management Cards */}
              {UNIFIED_USER_DATABASES.map((dbMeta) => {
                const account = selectedIdentity.accountsByRepo[dbMeta.key];
                const isWorld = dbMeta.key === 'wiki-wazzimagiygg-world';
                const roleOptions =
                  dbMeta.key === 'wiki-alternative' ? WIKI_ALT_ROLES : NOTMEDIAWIKI_ROLES;

                return (
                  <div key={dbMeta.key} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {dbMeta.name}
                        </span>
                      </div>
                      {account ? (
                        <span
                          className={`text-[11px] font-mono ${
                            account.isBanned ? 'text-red-700 font-semibold' : 'text-emerald-800'
                          }`}
                        >
                          {account.isBanned ? 'Bloqueado' : 'Registrado'}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Não cadastrado</span>
                      )}
                    </div>

                    {!account ? (
                      <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                        <span className="text-slate-600">
                          Sem documento de conta neste banco.
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={busyAction === `provision:${dbMeta.key}`}
                            onClick={() => void handleProvisionIntoRepo(dbMeta.key, selectedIdentity)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-emerald-900 bg-white border border-emerald-300 rounded hover:bg-emerald-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            <span>
                              {busyAction === `provision:${dbMeta.key}` ? 'Criando...' : 'Provisionar'}
                            </span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                          <span>Coleções: {account.sourceCollections.join(', ')}</span>
                          {account.editCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{account.editCount} edições</span>
                            </>
                          )}
                          {account.totpEnabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-800 font-sans font-medium">2FA ativo</span>
                            </>
                          )}
                          {account.verificationStatus && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{account.verificationStatus}</span>
                            </>
                          )}
                        </div>

                        {account.isBanned && account.banReason && (
                          <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                            Motivo do bloqueio: {account.banReason}
                          </p>
                        )}

                        {isAdmin ? (
                          <div className="space-y-2.5">
                            {isWorld ? (
                              <div className="space-y-2">
                                <div className="flex flex-wrap gap-1.5">
                                  {WORLD_USER_GROUPS.map((grp) => {
                                    const checked = worldGroupsDraft.includes(grp);
                                    return (
                                      <button
                                        key={grp}
                                        type="button"
                                        onClick={() =>
                                          setWorldGroupsDraft((prev) =>
                                            prev.includes(grp)
                                              ? prev.filter((g) => g !== grp)
                                              : [...prev, grp]
                                          )
                                        }
                                        className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                                          checked
                                            ? grp === 'bloqueado'
                                              ? 'bg-red-50 border-red-300 text-red-900 font-semibold'
                                              : 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                        }`}
                                      >
                                        {grp}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busyAction === `role:${dbMeta.key}`}
                                    onClick={() => void handleSaveRole(dbMeta.key, account)}
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                                  >
                                    {busyAction === `role:${dbMeta.key}`
                                      ? 'Salvando...'
                                      : 'Salvar Grupos'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedJsonRepo((prev) =>
                                        prev === dbMeta.key ? null : dbMeta.key
                                      )
                                    }
                                    className="px-2.5 py-1.5 text-xs text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                                  >
                                    {expandedJsonRepo === dbMeta.key ? 'Ocultar JSON' : 'Ver JSON'}
                                  </button>
                                  {account.hasExplicitAccountDoc && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteRepo(dbMeta.key)}
                                      className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer ml-auto"
                                      title="Remover user_roles deste banco"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={roleDrafts[dbMeta.key] || account.role}
                                  onChange={(e) =>
                                    setRoleDrafts((prev) => ({
                                      ...prev,
                                      [dbMeta.key]: e.target.value,
                                    }))
                                  }
                                  aria-label={`Cargo em ${dbMeta.name}`}
                                  className="h-8 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                                >
                                  {roleOptions.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={busyAction === `role:${dbMeta.key}`}
                                  onClick={() => void handleSaveRole(dbMeta.key, account)}
                                  className="h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                                >
                                  {busyAction === `role:${dbMeta.key}` ? 'Salvando...' : 'Aplicar'}
                                </button>

                                <button
                                  type="button"
                                  disabled={busyAction === `ban:${dbMeta.key}`}
                                  onClick={() =>
                                    void handleToggleBan(dbMeta.key, account, !account.isBanned)
                                  }
                                  className={`h-8 px-2.5 text-xs font-medium rounded-md border cursor-pointer ${
                                    account.isBanned
                                      ? 'text-emerald-900 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                      : 'text-red-800 bg-white border-red-200 hover:bg-red-50'
                                  }`}
                                >
                                  {account.isBanned ? 'Desbanir' : 'Banir'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedJsonRepo((prev) =>
                                      prev === dbMeta.key ? null : dbMeta.key
                                    )
                                  }
                                  className="h-8 px-2 text-xs text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                                >
                                  {expandedJsonRepo === dbMeta.key ? 'Ocultar' : 'JSON'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRepo(dbMeta.key)}
                                  className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer ml-auto"
                                  title={`Excluir conta de ${dbMeta.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {confirmDeleteRepo === dbMeta.key && (
                              <div className="flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                                <span className="text-[11px] text-red-900">
                                  Excluir registro deste usuário em {dbMeta.shortName}?
                                </span>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busyAction === `delete:${dbMeta.key}`}
                                    onClick={() => void handleDeleteRepoAccount(dbMeta.key, account)}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRepo(null)}
                                    className="px-2 py-1 text-[11px] text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
                                  >
                                    Não
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-slate-700">
                            <span className="font-mono">
                              Cargo/Grupos: {isWorld ? account.groups.join(', ') : account.role}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedJsonRepo((prev) =>
                                  prev === dbMeta.key ? null : dbMeta.key
                                )
                              }
                              className="px-2 py-1 text-[11px] text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                            >
                              {expandedJsonRepo === dbMeta.key ? 'Ocultar JSON' : 'Ver JSON'}
                            </button>
                          </div>
                        )}

                        {expandedJsonRepo === dbMeta.key && (
                          <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-800 overflow-x-auto max-h-52">
                            {JSON.stringify(account.rawData, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Provision New User Across Multiple Databases Modal */}
      {isAdmin && createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Cadastrar Usuário nos Bancos Firebase
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUserSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">UID do Usuário</label>
                  <input
                    type="text"
                    value={newUid}
                    onChange={(e) => setNewUid(e.target.value)}
                    placeholder="Ex: FirebaseAuthUID123"
                    className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">E-mail Google</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="usuario@exemplo.com"
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nome de Exibição</label>
                  <input
                    type="text"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Ex: Ana Beatriz"
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Ex: anabeatriz"
                    className="w-full h-9 px-3 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block font-medium text-slate-700">Bancos de Destino</label>
                <div className="space-y-2">
                  {UNIFIED_USER_DATABASES.map((dbMeta) => {
                    const checked = newTargetDbs.has(dbMeta.key);
                    return (
                      <div
                        key={dbMeta.key}
                        className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                      >
                        <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setNewTargetDbs((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(dbMeta.key);
                                else next.delete(dbMeta.key);
                                return next;
                              });
                            }}
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          <span>{dbMeta.name}</span>
                        </label>

                        {checked && dbMeta.key === 'wiki-alternative' && (
                          <select
                            value={newAltRole}
                            onChange={(e) => setNewAltRole(e.target.value)}
                            className="h-7 px-2 font-mono bg-white border border-slate-300 rounded"
                          >
                            {WIKI_ALT_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}

                        {checked && dbMeta.key === 'notmediawiki-beta' && (
                          <select
                            value={newNmwRole}
                            onChange={(e) => setNewNmwRole(e.target.value)}
                            className="h-7 px-2 font-mono bg-white border border-slate-300 rounded"
                          >
                            {NOTMEDIAWIKI_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}

                        {checked && dbMeta.key === 'wiki-wazzimagiygg-world' && (
                          <select
                            value={newWorldGroups[0] || 'confirmado'}
                            onChange={(e) => setNewWorldGroups([e.target.value])}
                            className="h-7 px-2 font-mono bg-white border border-slate-300 rounded"
                          >
                            {WORLD_USER_GROUPS.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {createError && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-red-800 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {creatingUser ? 'Registrando...' : 'Registrar nos Bancos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

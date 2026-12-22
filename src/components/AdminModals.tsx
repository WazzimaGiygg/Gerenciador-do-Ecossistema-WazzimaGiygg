import React, { useMemo, useState } from 'react';
import { FileUp, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import {
  AdminInviteRecord,
  AdminTotpStatusRecord,
  BLUEPRINT_LIMITS,
  ProjectRecord,
  UPDATE_CATEGORIES,
  UpdateCategory,
} from '../types';
import { DEFAULT_SEED_CSV, ParsedCsvRow, parseUpdatesCsv } from '../utils/csvParser';
import { buildAutoUpdateIdParts } from '../utils/updateIdGenerator';
import { ResolvedCategoryItem } from '../utils/siteCategories';
import { ResolvedUpdatePreset, resolvePresetDescription } from '../utils/updatePresets';

interface ProjectModalProps {
  project: ProjectRecord | null;
  existingProjects: ProjectRecord[];
  categories?: ResolvedCategoryItem[];
  updatePresets?: ResolvedUpdatePreset[];
  isPrimaryAdmin: boolean;
  nextSortOrder: number;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    name: string;
    prefix: string;
    description: string;
    published: boolean;
    sortOrder: number;
    autoRegisterInitialUpdate?: boolean;
    initialUpdateDescription?: string;
    initialUpdateCategory?: UpdateCategory;
    initialUpdatePreset?: string;
  }) => Promise<void>;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  project,
  existingProjects,
  categories = [],
  updatePresets = [],
  isPrimaryAdmin,
  nextSortOrder,
  onClose,
  onSave,
}) => {
  const isLockedForAdmin = Boolean(project && !isPrimaryAdmin);
  const [name, setName] = useState(project?.name || '');
  const [prefix, setPrefix] = useState(project?.prefix || '');
  const [description, setDescription] = useState(project?.description || '');
  const [published, setPublished] = useState(project ? project.published : true);
  const [sortOrder, setSortOrder] = useState(project ? project.sortOrder : nextSortOrder);
  const [autoRegisterInitial, setAutoRegisterInitial] = useState(!project);
  const [initialUpdateDesc, setInitialUpdateDesc] = useState('');
  const [initialUpdateCategory, setInitialUpdateCategory] = useState<UpdateCategory>('Estrutura');
  const [initialUpdatePreset, setInitialUpdatePreset] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categoryNames = useMemo(() => {
    if (categories.length > 0) return categories.map((c) => c.name);
    return [...UPDATE_CATEGORIES];
  }, [categories]);

  const upperPrefix = prefix.trim().toUpperCase();

  const conflictingProject = useMemo(() => {
    if (!upperPrefix) return null;
    return (
      existingProjects.find(
        (p) => p.id !== project?.id && p.prefix.trim().toUpperCase() === upperPrefix
      ) || null
    );
  }, [existingProjects, project?.id, upperPrefix]);

  const previewParts = useMemo(() => {
    return buildAutoUpdateIdParts(prefix || 'PRJ', new Date(), false);
  }, [prefix]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isLockedForAdmin) {
      setError('Apenas o primeiro administrador pode alterar projetos já adicionados.');
      return;
    }

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (!trimmedName || trimmedName.length > BLUEPRINT_LIMITS.PROJECT_NAME_MAX) {
      setError('Nome do projeto deve ter entre 1 e 100 caracteres.');
      return;
    }
    if (
      !upperPrefix ||
      upperPrefix.length > BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX ||
      !BLUEPRINT_LIMITS.PROJECT_PREFIX_PATTERN.test(upperPrefix)
    ) {
      setError('Prefixo deve usar apenas letras maiúsculas, números, ".", "_" ou "-".');
      return;
    }
    if (conflictingProject) {
      setError(
        `O prefixo "${upperPrefix}" já está em uso pelo projeto "${conflictingProject.name}". Escolha um prefixo exclusivo.`
      );
      return;
    }
    if (trimmedDesc.length > BLUEPRINT_LIMITS.PROJECT_DESC_MAX) {
      setError('Descrição deve ter no máximo 300 caracteres.');
      return;
    }

    setSaving(true);
    try {
      const defaultInitialDesc = `Definição de novos ID de updates "${trimmedName}"`;
      await onSave({
        id: project?.id,
        name: trimmedName,
        prefix: upperPrefix,
        description: trimmedDesc,
        published,
        sortOrder: Number.isFinite(sortOrder) && sortOrder >= 0 ? sortOrder : 0,
        autoRegisterInitialUpdate: !project && autoRegisterInitial,
        initialUpdateDescription: (initialUpdateDesc.trim() || defaultInitialDesc).slice(
          0,
          BLUEPRINT_LIMITS.UPDATE_DESC_MAX
        ),
        initialUpdateCategory,
        initialUpdatePreset: initialUpdatePreset.trim().slice(
          0,
          BLUEPRINT_LIMITS.UPDATE_PRESET_NAME_MAX
        ),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o projeto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            {project ? 'Editar Aba de Projeto' : 'Nova Aba de Projeto'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isLockedForAdmin && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
              Somente o primeiro administrador tem permissão para alterar projetos já adicionados.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nome do Projeto / Aba</label>
              <input
                type="text"
                value={name}
                disabled={isLockedForAdmin}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Super Mario TypeScript"
                maxLength={BLUEPRINT_LIMITS.PROJECT_NAME_MAX}
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-50"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Prefixo ID</label>
              <input
                type="text"
                value={prefix}
                disabled={isLockedForAdmin}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                placeholder="SMT"
                maxLength={BLUEPRINT_LIMITS.PROJECT_PREFIX_MAX}
                className={`w-full h-9 px-3 font-mono text-sm border rounded-lg focus:outline-none focus:ring-2 disabled:bg-slate-50 ${
                  conflictingProject
                    ? 'border-red-400 focus:ring-red-600 text-red-900'
                    : 'border-slate-300 focus:ring-emerald-600'
                }`}
                required
              />
            </div>
          </div>

          {conflictingProject && (
            <p className="text-xs text-red-700 font-medium">
              Prefixo "{upperPrefix}" já pertence ao projeto "{conflictingProject.name}". Não é permitido repetir prefixos.
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descrição (opcional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumo do projeto ou convenção de IDs"
              maxLength={BLUEPRINT_LIMITS.PROJECT_DESC_MAX}
              className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Aba visível publicamente
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">Ordem:</label>
              <input
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-20 h-8 px-2 font-mono text-xs border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>

          {!project && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRegisterInitial}
                    onChange={(e) => setAutoRegisterInitial(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Registrar ID Update automático ao criar esta aba
                </label>
                <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                  {previewParts.fullId}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                Formato: Prefixo ({previewParts.prefix}) · Dia hex ({previewParts.dayHex}) · Mês hex ({previewParts.monthHex}) · Horário ({previewParts.timeStr}) · Ano hex ({previewParts.yearHex})
              </p>

              {autoRegisterInitial && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value=""
                      onChange={(e) => {
                        const found = updatePresets.find((p) => p.id === e.target.value);
                        if (!found) return;
                        setInitialUpdatePreset(found.name);
                        setInitialUpdateCategory(found.category);
                        setInitialUpdateDesc(
                          resolvePresetDescription(found.descriptionTemplate, name.trim() || 'Projeto')
                        );
                      }}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="">Pré-definição (opcional)...</option>
                      {updatePresets.map((p) => (
                        <option key={`pm-p-${p.id}`} value={p.id}>
                          {p.name} · [{p.category}]
                        </option>
                      ))}
                    </select>
                    <select
                      value={initialUpdateCategory}
                      onChange={(e) => setInitialUpdateCategory(e.target.value)}
                      className="w-full h-8 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {categoryNames.map((cat) => (
                        <option key={`pm-c-${cat}`} value={cat}>
                          Categoria: {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={initialUpdateDesc}
                    onChange={(e) => setInitialUpdateDesc(e.target.value)}
                    placeholder={`Definição de novos ID de updates "${name.trim() || 'Projeto'}"`}
                    maxLength={BLUEPRINT_LIMITS.UPDATE_DESC_MAX}
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}
            </div>
          )}

          {error && <p className="text-xs text-red-700 font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(conflictingProject) || isLockedForAdmin}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : project ? 'Salvar Alterações' : 'Criar Aba'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CsvImportModalProps {
  onClose: () => void;
  onImportRows: (rows: ParsedCsvRow[]) => Promise<void>;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({ onClose, onImportRows }) => {
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!csvText.trim()) return { rows: [], errors: [] };
    return parseUpdatesCsv(csvText);
  }, [csvText]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmImport = async () => {
    if (parsed.rows.length === 0) return;
    setSubmitError(null);
    setImporting(true);
    try {
      await onImportRows(parsed.rows);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Falha ao importar linhas para o Firebase.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileUp className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Importar Planilha CSV</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              Aceita o formato multi-seção (<span className="font-mono">Nome do Projeto,</span> +{' '}
              <span className="font-mono">ID Update,Descrição</span>) ou CSV tabular padrão.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCsvText(DEFAULT_SEED_CSV)}
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                Carregar exemplo General_Updates
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Abrir .csv</span>
                <input type="file" accept=".csv,.txt" onChange={handleFileChange} className="sr-only" />
              </label>
            </div>
          </div>

          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={7}
            placeholder={'Super Mario TypeScript,\nID Update,Descrição\nSMT.B.C.FA.0846,"Definição de novos ID de updates ""Super Mario TypeScript"""'}
            className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />

          {parsed.errors.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Avisos de leitura:</p>
              {parsed.errors.slice(0, 4).map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </div>
          )}

          {parsed.rows.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-700 flex items-center justify-between">
                <span>Pré-visualização ({parsed.rows.length} registro(s) pronto(s))</span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                {parsed.rows.map((row, idx) => (
                  <div key={`${row.updateCode}-${idx}`} className="px-3 py-2 text-xs grid grid-cols-12 gap-2">
                    <span className="col-span-3 font-mono font-medium text-slate-900 truncate">
                      {row.updateCode}
                    </span>
                    <span className="col-span-3 text-slate-600 truncate">{row.projectName}</span>
                    <span className="col-span-6 text-slate-800 truncate">{row.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {submitError && <p className="text-xs font-medium text-red-700">{submitError}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={importing || parsed.rows.length === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            {importing ? 'Importando...' : `Importar ${parsed.rows.length} linha(s)`}
          </button>
        </div>
      </div>
    </div>
  );
};

interface AdminManagerModalProps {
  isPrimaryAdmin: boolean;
  bootstrappedEmail: string;
  invites: AdminInviteRecord[];
  totpStatuses: AdminTotpStatusRecord[];
  onClose: () => void;
  onAddAdmin: (email: string, label: string) => Promise<void>;
  onRemoveAdmin: (email: string) => Promise<void>;
  onResetAdminTotp: (email: string, uid: string) => Promise<void>;
}

export const AdminManagerModal: React.FC<AdminManagerModalProps> = ({
  isPrimaryAdmin,
  bootstrappedEmail,
  invites,
  totpStatuses,
  onClose,
  onAddAdmin,
  onRemoveAdmin,
  onResetAdminTotp,
}) => {
  const [email, setEmail] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin) return;
    setError(null);
    const normalized = email.trim().toLowerCase();
    const trimmedLabel = label.trim() || normalized.split('@')[0];

    if (
      normalized.length < BLUEPRINT_LIMITS.EMAIL_MIN ||
      normalized.length > BLUEPRINT_LIMITS.EMAIL_MAX ||
      !BLUEPRINT_LIMITS.EMAIL_PATTERN.test(normalized)
    ) {
      setError('Informe um e-mail Google válido.');
      return;
    }

    if (normalized === bootstrappedEmail) {
      setError('Este e-mail já é o administrador principal.');
      return;
    }

    setSaving(true);
    try {
      await onAddAdmin(normalized, trimmedLabel.slice(0, 80));
      setEmail('');
      setLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autorizar administrador.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">Administradores Autorizados</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isPrimaryAdmin ? (
            <form onSubmit={handleAdd} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p className="text-xs font-medium text-slate-700">
                Autorizar novo administrador (deverá ativar o Google Autenticador no primeiro login)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@gmail.com"
                  required
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Nome / Cargo (opcional)"
                  maxLength={80}
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                {error ? <span className="text-xs text-red-700">{error}</span> : <span />}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {saving ? 'Adicionando...' : 'Autorizar Admin'}
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900">
              Por segurança, somente o primeiro administrador pode visualizar a lista completa, autorizar ou revogar administradores e resetar o 2FA.
            </div>
          )}

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-emerald-50/40">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">{bootstrappedEmail}</p>
                <p className="text-[11px] text-slate-500">
                  Primeiro administrador · Login protegido por Google Autenticador
                </p>
              </div>
              <span className="text-[11px] font-medium text-emerald-800 shrink-0">Principal</span>
            </div>

            {isPrimaryAdmin &&
              invites.map((inv) => {
                const totpStatus = totpStatuses.find((s) => s.email === inv.email);
                return (
                  <div key={inv.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">{inv.email}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {inv.label} ·{' '}
                        <span className={totpStatus?.enabled ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                          {totpStatus?.enabled ? 'Google Autenticador ativo' : 'Aguardando ativação 2FA'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {totpStatus?.enabled && (
                        <button
                          type="button"
                          onClick={() => void onResetAdminTotp(inv.email, totpStatus.uid)}
                          className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          Resetar 2FA
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onRemoveAdmin(inv.id)}
                        title="Revogar acesso"
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};

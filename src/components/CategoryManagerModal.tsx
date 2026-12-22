import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, RefreshCw, Tag, Trash2, X } from 'lucide-react';
import { BLUEPRINT_LIMITS, CategoryColorToken, UpdateRecord } from '../types';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_CATEGORY_SEEDS,
  getColorTheme,
  normalizeCategorySlug,
  ResolvedCategoryItem,
} from '../utils/siteCategories';

interface CategoryManagerModalProps {
  isPrimaryAdmin?: boolean;
  categories: ResolvedCategoryItem[];
  updates: UpdateRecord[];
  onSaveCategory: (payload: {
    id?: string;
    name: string;
    slug: string;
    description: string;
    color: CategoryColorToken;
    sortOrder: number;
    published: boolean;
    isSystemDefault: boolean;
  }) => Promise<void>;
  onDeleteCategory: (category: ResolvedCategoryItem) => Promise<void>;
  onSeedDefaults: () => Promise<void>;
  onClose: () => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isPrimaryAdmin = true,
  categories,
  updates,
  onSaveCategory,
  onDeleteCategory,
  onSeedDefaults,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingIsDefault, setEditingIsDefault] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<CategoryColorToken>('emerald');
  const [sortOrder, setSortOrder] = useState<number>(categories.length);
  const [published, setPublished] = useState<boolean>(true);

  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const countsByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of updates) {
      const key = (u.category || '').trim().toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [updates]);

  const unpersistedDefaultsCount = useMemo(() => {
    return DEFAULT_CATEGORY_SEEDS.filter(
      (seed) => !categories.some((c) => c.slug === seed.slug && c.persistedInFirestore)
    ).length;
  }, [categories]);

  const resetForm = () => {
    setEditingId(null);
    setEditingIsDefault(false);
    setName('');
    setDescription('');
    setColor('emerald');
    setSortOrder(categories.length);
    setPublished(true);
    setError(null);
  };

  const handleStartEdit = (cat: ResolvedCategoryItem) => {
    setEditingId(cat.persistedInFirestore ? cat.id : cat.slug);
    setEditingIsDefault(cat.isSystemDefault);
    setName(cat.name);
    setDescription(cat.description);
    setColor(cat.color);
    setSortOrder(cat.sortOrder);
    setPublished(cat.published);
    setError(null);
    setStatusMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (
      trimmedName.length < BLUEPRINT_LIMITS.CATEGORY_NAME_MIN ||
      trimmedName.length > BLUEPRINT_LIMITS.CATEGORY_NAME_MAX
    ) {
      setError('O nome da categoria deve ter entre 1 e 40 caracteres.');
      return;
    }

    if (trimmedDesc.length > BLUEPRINT_LIMITS.CATEGORY_DESC_MAX) {
      setError('A descrição pode ter no máximo 200 caracteres.');
      return;
    }

    const slug = normalizeCategorySlug(trimmedName);
    const duplicate = categories.find(
      (c) =>
        (c.name.trim().toLowerCase() === trimmedName.toLowerCase() || c.slug === slug) &&
        c.id !== editingId &&
        c.slug !== editingId
    );
    if (duplicate) {
      setError(`Já existe uma categoria chamada "${duplicate.name}".`);
      return;
    }

    setSaving(true);
    try {
      const targetId = editingId || slug;
      await onSaveCategory({
        id: targetId,
        name: trimmedName,
        slug: editingIsDefault && editingId ? editingId : slug,
        description: trimmedDesc,
        color,
        sortOrder: Number.isFinite(sortOrder) && sortOrder >= 0 ? sortOrder : 0,
        published,
        isSystemDefault: editingIsDefault,
      });
      setStatusMessage(
        editingId
          ? `Categoria "${trimmedName}" atualizada no Firebase.`
          : `Categoria "${trimmedName}" adicionada ao site.`
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar categoria.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    setError(null);
    setStatusMessage(null);
    try {
      await onSeedDefaults();
      setStatusMessage('Categorias padrão sincronizadas no Firebase.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar categorias padrão.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDeleteClick = async (cat: ResolvedCategoryItem) => {
    setError(null);
    setStatusMessage(null);
    setDeletingId(cat.id);
    try {
      await onDeleteCategory(cat);
      if (editingId === cat.id) {
        resetForm();
      }
      setStatusMessage(`Categoria "${cat.name}" removida.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir categoria.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                Sistema de Categorias do Site
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Gerencie rótulos, cores, ordem e visibilidade das categorias na planilha e relatórios.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer shrink-0"
            aria-label="Fechar gerenciador de categorias"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
          {unpersistedDefaultsCount > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-700">
                {unpersistedDefaultsCount} categoria(s) padrão ainda não estão gravadas na coleção{' '}
                <span className="font-mono font-medium">categories</span> do Firebase.
              </span>
              {isPrimaryAdmin ? (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedClick()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
                  {seeding ? 'Sincronizando...' : 'Sincronizar Padrões'}
                </button>
              ) : (
                <span className="text-[11px] font-medium text-amber-800">
                  Sincronização restrita ao 1º Administrador.
                </span>
              )}
            </div>
          )}

          {/* Create / Edit Category Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                {editingId ? 'Editar Categoria' : 'Nova Categoria'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-4 cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Nome da categoria
                </label>
                <input
                  type="text"
                  required
                  disabled={editingIsDefault}
                  maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Segurança, API, Interface"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Cor do emblema
                </label>
                <select
                  value={color}
                  onChange={(e) => setColor(e.target.value as CategoryColorToken)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {CATEGORY_COLOR_PALETTE.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Ordem de exibição
                </label>
                <input
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.CATEGORY_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descreva quais updates pertencem a esta categoria..."
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Visível para visitantes no filtro
                </label>
                {name.trim() && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium border rounded-md ${
                      getColorTheme(color).badgeClass
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${getColorTheme(color).dotClass}`} />
                    {name.trim()}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Adicionar Categoria'}
              </button>
            </div>
          </form>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {statusMessage && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs text-emerald-900">
              {statusMessage}
            </div>
          )}

          {/* Category List */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Categorias Ativas ({categories.length})
            </h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {categories.map((cat) => {
                const theme = getColorTheme(cat.color);
                const count = countsByCategory.get(cat.name.trim().toLowerCase()) || 0;
                return (
                  <div
                    key={`${cat.id}-${cat.slug}`}
                    className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium border rounded-md ${theme.badgeClass}`}
                        >
                          <span className={`w-2 h-2 rounded-full ${theme.dotClass}`} />
                          {cat.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {count} update(s)
                        </span>
                        {cat.isSystemDefault && (
                          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            Padrão
                          </span>
                        )}
                        {!cat.published && (
                          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            Oculta
                          </span>
                        )}
                      </div>
                      {cat.description && (
                        <p className="text-xs text-slate-600">{cat.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(cat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                      {cat.persistedInFirestore && !cat.isSystemDefault && (
                        <button
                          type="button"
                          disabled={deletingId === cat.id}
                          onClick={() => void handleDeleteClick(cat)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Sincronizado com a coleção <span className="font-mono">categories</span> do Firestore
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

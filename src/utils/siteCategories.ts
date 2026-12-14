import {
  BLUEPRINT_LIMITS,
  CategoryColorToken,
  SiteCategoryRecord,
  UpdateRecord,
} from '../types';

export interface CategoryColorTheme {
  id: CategoryColorToken;
  label: string;
  dotClass: string;
  badgeClass: string;
  activeButtonClass: string;
}

export const CATEGORY_COLOR_PALETTE: CategoryColorTheme[] = [
  {
    id: 'emerald',
    label: 'Esmeralda',
    dotClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    activeButtonClass: 'bg-emerald-700 text-white border-emerald-700',
  },
  {
    id: 'blue',
    label: 'Azul',
    dotClass: 'bg-blue-600',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    activeButtonClass: 'bg-blue-700 text-white border-blue-700',
  },
  {
    id: 'rose',
    label: 'Rosa / Correção',
    dotClass: 'bg-rose-600',
    badgeClass: 'bg-rose-50 text-rose-900 border-rose-200',
    activeButtonClass: 'bg-rose-700 text-white border-rose-700',
  },
  {
    id: 'amber',
    label: 'Âmbar',
    dotClass: 'bg-amber-600',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
    activeButtonClass: 'bg-amber-700 text-white border-amber-700',
  },
  {
    id: 'violet',
    label: 'Violeta',
    dotClass: 'bg-violet-600',
    badgeClass: 'bg-violet-50 text-violet-900 border-violet-200',
    activeButtonClass: 'bg-violet-700 text-white border-violet-700',
  },
  {
    id: 'cyan',
    label: 'Ciano',
    dotClass: 'bg-cyan-600',
    badgeClass: 'bg-cyan-50 text-cyan-950 border-cyan-200',
    activeButtonClass: 'bg-cyan-700 text-white border-cyan-700',
  },
  {
    id: 'orange',
    label: 'Laranja',
    dotClass: 'bg-orange-600',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    activeButtonClass: 'bg-orange-700 text-white border-orange-700',
  },
  {
    id: 'slate',
    label: 'Cinza Neutro',
    dotClass: 'bg-slate-600',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    activeButtonClass: 'bg-slate-800 text-white border-slate-800',
  },
];

export const VALID_CATEGORY_COLORS = new Set<CategoryColorToken>(
  CATEGORY_COLOR_PALETTE.map((c) => c.id)
);

export interface DefaultCategorySeed {
  slug: string;
  name: string;
  description: string;
  color: CategoryColorToken;
  sortOrder: number;
}

export const DEFAULT_CATEGORY_SEEDS: DefaultCategorySeed[] = [
  {
    slug: 'sistema',
    name: 'Sistema',
    description: 'Alterações de núcleo, extensões, integrações Firebase e regras operacionais.',
    color: 'emerald',
    sortOrder: 0,
  },
  {
    slug: 'conteudo',
    name: 'Conteúdo',
    description: 'Publicações editoriais, páginas da Wiki, textos e acervos informativos.',
    color: 'blue',
    sortOrder: 1,
  },
  {
    slug: 'correcao',
    name: 'Correção',
    description: 'Ajustes de bugs, estabilidade, links quebrados e correções emergenciais.',
    color: 'rose',
    sortOrder: 2,
  },
  {
    slug: 'estrutura',
    name: 'Estrutura',
    description: 'Novos prefixos, padronização de IDs, layouts, menus e organização de dados.',
    color: 'amber',
    sortOrder: 3,
  },
  {
    slug: 'outro',
    name: 'Outro',
    description: 'Registros gerais e comunicados complementares fora das categorias principais.',
    color: 'slate',
    sortOrder: 4,
  },
];

export interface ResolvedCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: CategoryColorToken;
  sortOrder: number;
  published: boolean;
  isSystemDefault: boolean;
  persistedInFirestore: boolean;
}

export function normalizeCategorySlug(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);
  return normalized || `cat-${Date.now().toString(36)}`;
}

export function getColorTheme(color: CategoryColorToken | string | undefined): CategoryColorTheme {
  return (
    CATEGORY_COLOR_PALETTE.find((item) => item.id === color) ||
    CATEGORY_COLOR_PALETTE[CATEGORY_COLOR_PALETTE.length - 1]
  );
}

export function resolveMergedCategories(
  firestoreCategories: SiteCategoryRecord[],
  updates: UpdateRecord[] = []
): ResolvedCategoryItem[] {
  const bySlug = new Map<string, ResolvedCategoryItem>();
  const seenNamesLower = new Set<string>();

  for (const seed of DEFAULT_CATEGORY_SEEDS) {
    bySlug.set(seed.slug, {
      id: seed.slug,
      name: seed.name,
      slug: seed.slug,
      description: seed.description,
      color: seed.color,
      sortOrder: seed.sortOrder,
      published: true,
      isSystemDefault: true,
      persistedInFirestore: false,
    });
  }

  for (const record of firestoreCategories) {
    const slug = record.slug || normalizeCategorySlug(record.name);
    const prev = bySlug.get(slug);
    bySlug.set(slug, {
      id: record.id,
      name: record.name,
      slug,
      description: record.description,
      color: VALID_CATEGORY_COLORS.has(record.color) ? record.color : 'slate',
      sortOrder: Number.isFinite(record.sortOrder) ? record.sortOrder : prev?.sortOrder ?? 10,
      published: record.published,
      isSystemDefault: Boolean(record.isSystemDefault || prev?.isSystemDefault),
      persistedInFirestore: true,
    });
  }

  const merged = Array.from(bySlug.values());
  for (const item of merged) {
    seenNamesLower.add(item.name.trim().toLowerCase());
  }

  // Preserve any custom category already present on historical update rows
  for (const upd of updates) {
    const name = (upd.category || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seenNamesLower.has(key)) {
      seenNamesLower.add(key);
      merged.push({
        id: normalizeCategorySlug(name),
        name,
        slug: normalizeCategorySlug(name),
        description: 'Categoria utilizada em registros existentes.',
        color: 'violet',
        sortOrder: 99,
        published: true,
        isSystemDefault: false,
        persistedInFirestore: false,
      });
    }
  }

  merged.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  return merged;
}

export function getCategoryThemeForName(
  categoryName: string,
  categories: ResolvedCategoryItem[]
): CategoryColorTheme {
  const lower = (categoryName || '').trim().toLowerCase();
  const match = categories.find(
    (c) => c.name.trim().toLowerCase() === lower || c.slug.toLowerCase() === lower
  );
  if (match) {
    return getColorTheme(match.color);
  }
  return getColorTheme('slate');
}

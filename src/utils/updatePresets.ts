import { BLUEPRINT_LIMITS, UpdateCategory, UpdatePresetRecord, WikiInfoBoxTone } from '../types';

export interface ResolvedUpdatePreset {
  id: string;
  name: string;
  descriptionTemplate: string;
  category: UpdateCategory;
  projectId: string;
  boxTone?: WikiInfoBoxTone;
  boxTitle?: string;
  published: boolean;
  isBuiltin: boolean;
}

export const BUILTIN_UPDATE_PRESETS: ResolvedUpdatePreset[] = [
  {
    id: 'builtin-bugfix',
    name: 'Correção de Bug / Estabilidade',
    descriptionTemplate: 'Correção de estabilidade e resolução de falhas em {projeto}',
    category: 'Correção',
    projectId: '',
    boxTone: 'warning',
    boxTitle: 'Nota de Correção e Estabilidade',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-security',
    name: 'Segurança & Anti-Rastreio',
    descriptionTemplate: 'Amadurecimento na segurança e camadas anti-rastreio de {projeto}',
    category: 'Sistema',
    projectId: '',
    boxTone: 'alert',
    boxTitle: 'Segurança e Blindagem Anti-Rastreio',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-ids',
    name: 'Padronização de IDs / Estrutura',
    descriptionTemplate: 'Definição e padronização de novos IDs de updates "{projeto}"',
    category: 'Estrutura',
    projectId: '',
    boxTone: 'note',
    boxTitle: 'Padronização Estrutural de Identificadores',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-feature',
    name: 'Nova Funcionalidade / Extensão',
    descriptionTemplate: 'Implementação de nova funcionalidade sincronizada em tempo real em {projeto}',
    category: 'Sistema',
    projectId: '',
    boxTone: 'info',
    boxTitle: 'Nova Funcionalidade Sincronizada',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-wiki-content',
    name: 'Atualização de Conteúdo / Wiki',
    descriptionTemplate: 'Atualização e revisão de conteúdo editorial na página de {projeto}',
    category: 'Conteúdo',
    projectId: '',
    boxTone: 'success',
    boxTitle: 'Atualização Editorial da Wiki',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-mobile',
    name: 'Otimização Mobile / Layout',
    descriptionTemplate: 'Otimização da versão mobile e layout responsivo em {projeto}',
    category: 'Estrutura',
    projectId: '',
    boxTone: 'note',
    boxTitle: 'Otimização de Interface e Mobile',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-theme',
    name: 'Tema Visual / Aparência',
    descriptionTemplate: 'Aplicação e ajustes de tema visual em {projeto}',
    category: 'Sistema',
    projectId: '',
    boxTone: 'info',
    boxTitle: 'Extensão de Tema Visual',
    published: true,
    isBuiltin: true,
  },
  {
    id: 'builtin-notice',
    name: 'Informação / Comunicado Operacional',
    descriptionTemplate: 'Informação: ',
    category: 'Sistema',
    projectId: '',
    boxTone: 'info',
    boxTitle: 'Informação Operacional do Ecossistema',
    published: true,
    isBuiltin: true,
  },
];

export function mergeUpdatePresets(
  savedPresets: UpdatePresetRecord[]
): ResolvedUpdatePreset[] {
  const custom: ResolvedUpdatePreset[] = savedPresets.map((item) => ({
    id: item.id,
    name: item.name,
    descriptionTemplate: item.descriptionTemplate,
    category: item.category,
    projectId: item.projectId || '',
    boxTone: item.boxTone,
    boxTitle: item.boxTitle,
    published: item.published,
    isBuiltin: false,
  }));
  custom.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return [...custom, ...BUILTIN_UPDATE_PRESETS];
}

export function resolvePresetDescription(template: string, projectName: string): string {
  const cleanProj = projectName.trim() || 'Projeto';
  return template
    .replace(/\{projeto\}/gi, cleanProj)
    .replace(/\{project\}/gi, cleanProj)
    .slice(0, BLUEPRINT_LIMITS.UPDATE_DESC_MAX);
}

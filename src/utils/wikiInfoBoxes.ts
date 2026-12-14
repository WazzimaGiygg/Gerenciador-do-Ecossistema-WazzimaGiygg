import { BLUEPRINT_LIMITS, ReportInfoBox, UpdateRecord, WikiInfoBoxTone } from '../types';
import { ResolvedUpdatePreset } from './updatePresets';

export interface WikiToneTheme {
  id: WikiInfoBoxTone;
  label: string;
  wikiTag: string;
  shortDesc: string;
  // Tailwind preview classes (rendered only inside PDF builder preview)
  containerClass: string;
  stripeClass: string;
  badgeClass: string;
  titleClass: string;
  metaClass: string;
  // jsPDF RGB tuples
  accentRgb: [number, number, number];
  bgRgb: [number, number, number];
  borderRgb: [number, number, number];
  titleRgb: [number, number, number];
  textRgb: [number, number, number];
  metaBgRgb: [number, number, number];
}

export const WIKI_INFOBOX_TONES: Record<WikiInfoBoxTone, WikiToneTheme> = {
  info: {
    id: 'info',
    label: 'Informação',
    wikiTag: '{{Informação}}',
    shortDesc: 'Estilo azul Wikipédia para contexto geral e notas explicativas.',
    containerClass: 'bg-[#f8fbff] border-[#a3c2f0] border-l-[#3366cc]',
    stripeClass: 'bg-[#3366cc]',
    badgeClass: 'bg-[#eaf3ff] text-[#1d4ed8] border-[#bfdbfe]',
    titleClass: 'text-[#1e3a8a]',
    metaClass: 'bg-[#eef5ff] border-[#cfe0fa] text-[#1e40af]',
    accentRgb: [51, 102, 204], // Wikipedia blue #3366CC
    bgRgb: [244, 248, 255],
    borderRgb: [191, 214, 247],
    titleRgb: [30, 58, 138],
    textRgb: [30, 41, 59],
    metaBgRgb: [232, 241, 254],
  },
  warning: {
    id: 'warning',
    label: 'Aviso',
    wikiTag: '{{Aviso}}',
    shortDesc: 'Estilo âmbar Wikipédia para pendências, ressalvas e revisões.',
    containerClass: 'bg-[#fffdf5] border-[#f3d17a] border-l-[#f28500]',
    stripeClass: 'bg-[#f28500]',
    badgeClass: 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]',
    titleClass: 'text-[#92400e]',
    metaClass: 'bg-[#fef7dc] border-[#f6df9d] text-[#92400e]',
    accentRgb: [217, 119, 6],
    bgRgb: [255, 251, 235],
    borderRgb: [245, 212, 130],
    titleRgb: [146, 64, 14],
    textRgb: [51, 41, 24],
    metaBgRgb: [254, 243, 199],
  },
  alert: {
    id: 'alert',
    label: 'Alerta / Segurança',
    wikiTag: '{{Alerta}}',
    shortDesc: 'Estilo vermelho Wikipédia para alertas críticos e segurança.',
    containerClass: 'bg-[#fff7f7] border-[#f1b5b5] border-l-[#b32424]',
    stripeClass: 'bg-[#b32424]',
    badgeClass: 'bg-[#fee2e2] text-[#991b1b] border-[#fecaca]',
    titleClass: 'text-[#7f1d1d]',
    metaClass: 'bg-[#fef0f0] border-[#f6c8c8] text-[#991b1b]',
    accentRgb: [179, 36, 36], // Wikipedia red #B32424
    bgRgb: [254, 242, 242],
    borderRgb: [243, 189, 189],
    titleRgb: [127, 29, 29],
    textRgb: [51, 30, 30],
    metaBgRgb: [254, 226, 226],
  },
  success: {
    id: 'success',
    label: 'Verificado',
    wikiTag: '{{Verificado}}',
    shortDesc: 'Estilo verde Wikipédia para itens homologados e validados.',
    containerClass: 'bg-[#f6fdf9] border-[#a7e0c2] border-l-[#047857]',
    stripeClass: 'bg-[#047857]',
    badgeClass: 'bg-[#d1fae5] text-[#065f46] border-[#a7f3d0]',
    titleClass: 'text-[#064e3b]',
    metaClass: 'bg-[#eafaf2] border-[#bcead2] text-[#065f46]',
    accentRgb: [4, 120, 87],
    bgRgb: [236, 253, 245],
    borderRgb: [167, 224, 194],
    titleRgb: [6, 78, 59],
    textRgb: [20, 48, 38],
    metaBgRgb: [209, 250, 229],
  },
  note: {
    id: 'note',
    label: 'Nota Técnica',
    wikiTag: '{{Ficha}}',
    shortDesc: 'Estilo ardósia Wikipédia para metodologia, ficha técnica e fontes.',
    containerClass: 'bg-[#f8fafc] border-[#cbd5e1] border-l-[#475569]',
    stripeClass: 'bg-[#475569]',
    badgeClass: 'bg-[#e2e8f0] text-[#334155] border-[#cbd5e1]',
    titleClass: 'text-[#0f172a]',
    metaClass: 'bg-[#f1f5f9] border-[#d8e0ea] text-[#334155]',
    accentRgb: [71, 85, 105],
    bgRgb: [248, 250, 252],
    borderRgb: [203, 213, 225],
    titleRgb: [15, 23, 42],
    textRgb: [51, 65, 85],
    metaBgRgb: [241, 245, 249],
  },
};

export const WIKI_TONE_LIST: WikiToneTheme[] = [
  WIKI_INFOBOX_TONES.info,
  WIKI_INFOBOX_TONES.warning,
  WIKI_INFOBOX_TONES.alert,
  WIKI_INFOBOX_TONES.success,
  WIKI_INFOBOX_TONES.note,
];

export const BUILTIN_REPORT_INFOBOXES: ReportInfoBox[] = [
  {
    id: 'wiki_info_geral',
    name: 'Informação Geral',
    tone: 'info',
    title: 'Informação do Relatório',
    body: 'Este documento consolida registros oficiais sincronizados na Central de Updates do Ecossistema WazzimaGiygg para consulta técnica, histórico e auditoria.',
    metaLabel: 'Escopo: Relatório Oficial  ·  Exibição exclusiva no PDF',
    placement: 'top',
  },
  {
    id: 'wiki_aviso_revisao',
    name: 'Aviso Operacional',
    tone: 'warning',
    title: 'Aviso sobre Revisões e Rascunhos',
    body: 'Registros marcados como rascunho ou implementações recentes podem passar por validação complementar antes da consolidação definitiva nas abas públicas.',
    metaLabel: 'Status: Conferência Administrativa  ·  Referência interna',
    placement: 'top',
  },
  {
    id: 'wiki_alerta_seguranca',
    name: 'Segurança & Privacidade',
    tone: 'alert',
    title: 'Conformidade de Segurança e Anti-Rastreio',
    body: 'Relatório gerado localmente sem envio de dados a terceiros, preservando o isolamento de credenciais e as camadas anti-rastreio do ecossistema.',
    metaLabel: 'Política: Zero Telemetria Externa  ·  Governança RBAC',
    placement: 'bottom',
  },
  {
    id: 'wiki_verificado_ids',
    name: 'Padronização Verificada',
    tone: 'success',
    title: 'Integridade dos Identificadores (ID Update)',
    body: 'Os códigos listados seguem o formato estruturado Prefixo.DiaHex.MêsHex.Horário.AnoHex com unicidade garantida por projeto no Firebase.',
    metaLabel: 'Validação: Padrão Oficial Central de Updates',
    placement: 'bottom',
  },
  {
    id: 'wiki_ficha_metodologia',
    name: 'Ficha Metodológica',
    tone: 'note',
    title: 'Critérios de Filtragem e Ordenação',
    body: 'A listagem abaixo reflete estritamente os filtros de período, projeto, categorias e pré-definições aplicados no momento da exportação em PDF.',
    metaLabel: 'Formato: A4 Estruturado  ·  Snapshot Firebase em tempo real',
    placement: 'top',
  },
];

function inferToneFromPresetContext(name: string, category: string): WikiInfoBoxTone {
  const hay = `${name} ${category}`.toLowerCase();
  if (hay.includes('seguran') || hay.includes('alerta') || hay.includes('anti-rastreio')) {
    return 'alert';
  }
  if (hay.includes('corre') || hay.includes('bug') || hay.includes('aviso') || hay.includes('hotfix')) {
    return 'warning';
  }
  if (hay.includes('verific') || hay.includes('publica') || hay.includes('conclu')) {
    return 'success';
  }
  if (hay.includes('estrutura') || hay.includes('id') || hay.includes('mobile') || hay.includes('ficha')) {
    return 'note';
  }
  return 'info';
}

export function buildUpdateLinkedInfoBoxes(
  filteredUpdates: UpdateRecord[],
  updatePresets: ResolvedUpdatePreset[]
): ReportInfoBox[] {
  const grouped = new Map<
    string,
    { displayName: string; items: UpdateRecord[] }
  >();

  for (const item of filteredUpdates) {
    const rawPreset = (item.preset || '').trim();
    if (!rawPreset) continue;
    const key = rawPreset.toLowerCase();
    const existing = grouped.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      grouped.set(key, { displayName: rawPreset, items: [item] });
    }
  }

  const presetMap = new Map<string, ResolvedUpdatePreset>();
  for (const preset of updatePresets) {
    presetMap.set(preset.name.trim().toLowerCase(), preset);
  }

  const boxes: ReportInfoBox[] = [];
  let idx = 0;
  for (const [key, group] of grouped.entries()) {
    const matchedDef = presetMap.get(key);
    const sampleCategory = matchedDef?.category || group.items[0]?.category || 'Sistema';
    const tone: WikiInfoBoxTone =
      matchedDef?.boxTone || inferToneFromPresetContext(group.displayName, sampleCategory);
    const codes = group.items.slice(0, 5).map((u) => u.updateCode);
    const extraCount = group.items.length > 5 ? ` (+${group.items.length - 5})` : '';
    const rawBody = matchedDef?.descriptionTemplate
      ? matchedDef.descriptionTemplate.replace(/\{projeto\}/gi, 'projetos listados')
      : `Registros do relatório classificados sob a pré-definição "${group.displayName}".`;

    boxes.push({
      id: `upd_box_${idx++}`,
      name: group.displayName.slice(0, BLUEPRINT_LIMITS.PRESET_NAME_MAX),
      tone,
      title: (matchedDef?.boxTitle || group.displayName).slice(0, BLUEPRINT_LIMITS.INFOBOX_TITLE_MAX),
      body: rawBody.slice(0, BLUEPRINT_LIMITS.INFOBOX_BODY_MAX),
      metaLabel: `Categoria: ${sampleCategory}  ·  ${group.items.length} registro(s): ${codes.join(', ')}${extraCount}`.slice(
        0,
        BLUEPRINT_LIMITS.INFOBOX_META_MAX
      ),
      placement: 'bottom',
    });

    if (boxes.length >= BLUEPRINT_LIMITS.INFOBOX_MAX_COUNT) {
      break;
    }
  }

  return boxes;
}

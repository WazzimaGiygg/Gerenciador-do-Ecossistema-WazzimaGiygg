import {
  ActiveWorkspaceTab,
  BLUEPRINT_LIMITS,
  DesktopShortcutItem,
  DesktopWallpaperId,
} from '../types';

export type DesktopMenuTarget = 'menu_iniciar' | 'wiki_pedia' | 'ferramentas';

export interface DesktopMenuLink {
  id: string;
  name: string;
  url: string;
  iconKey: string;
  menuTarget: DesktopMenuTarget;
  description: string;
}

export const DESKTOP_WALLPAPERS: Array<{
  id: DesktopWallpaperId;
  label: string;
  surfaceClass: string;
  gridLineClass: string;
}> = [
  {
    id: 'default',
    label: 'WazzimaGiygg Slate',
    surfaceClass: 'bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950',
    gridLineClass: 'hover:bg-white/10 border-white/5',
  },
  {
    id: 'midnight',
    label: 'Azul Noturno Core',
    surfaceClass: 'bg-gradient-to-br from-[#0b1528] via-[#102646] to-[#0a1930]',
    gridLineClass: 'hover:bg-sky-400/10 border-white/5',
  },
  {
    id: 'emerald',
    label: 'Esmeralda Institucional',
    surfaceClass: 'bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950',
    gridLineClass: 'hover:bg-emerald-400/10 border-white/5',
  },
  {
    id: 'slate',
    label: 'Papel Grafite',
    surfaceClass: 'bg-gradient-to-br from-neutral-900 via-zinc-800 to-stone-900',
    gridLineClass: 'hover:bg-white/10 border-white/5',
  },
];

// Authentic Start Menu links from WazzimaGiygg/wazzimagiygg desktop/script.js
export const DESKTOP_START_LINKS: DesktopMenuLink[] = [
  {
    id: 'internal-sheet',
    name: 'Planilha de Updates',
    url: 'internal://tab/sheet',
    iconKey: 'table',
    menuTarget: 'menu_iniciar',
    description: 'Alternar para a planilha em tempo real da Central de Updates',
  },
  {
    id: 'internal-daily',
    name: 'Relatório Diário',
    url: 'internal://tab/daily',
    iconKey: 'book-open',
    menuTarget: 'menu_iniciar',
    description: 'Consultar atualizações diárias com descrição formatada',
  },
  {
    id: 'internal-ecosystem',
    name: 'Ecossistema WazzimaGiygg',
    url: 'internal://tab/ecosystem',
    iconKey: 'globe',
    menuTarget: 'menu_iniciar',
    description: 'Abrir página institucional compartilhável por UID',
  },
  {
    id: 'internal-file-explorer',
    name: 'Explorador de Arquivos',
    url: 'internal://tab/files',
    iconKey: 'folder',
    menuTarget: 'menu_iniciar',
    description: 'Navegador unificado de Banco Central, pastas, textos e Ambiente de Rede',
  },
  {
    id: 'internal-repos-explorer',
    name: 'Ambiente de Rede (Repositórios)',
    url: 'internal://tab/repos',
    iconKey: 'network',
    menuTarget: 'menu_iniciar',
    description: 'Navegador de arquivos de repositórios GitHub em formato Ambiente de Rede',
  },
  {
    id: 'internal-sistema-explorer',
    name: 'Sistema & Extensões (.app)',
    url: 'internal://tab/sistema',
    iconKey: 'cpu',
    menuTarget: 'menu_iniciar',
    description: 'Abrir pasta sistema > extensões > extensões com aplicações editáveis',
  },
  {
    id: 'internal-apps-folder',
    name: 'Pasta Aplicações',
    url: 'internal://tab/apps',
    iconKey: 'apps-folder',
    menuTarget: 'menu_iniciar',
    description: 'Abrir pasta Aplicações com Editor de Texto (Word) e aplicativos do sistema',
  },
  {
    id: 'internal-word-editor',
    name: 'Editor de Texto (Word)',
    url: 'internal://tab/word',
    iconKey: 'word-doc',
    menuTarget: 'menu_iniciar',
    description: 'Editor de texto formatado estilo Word com exportação e importação em JSON',
  },
  {
    id: 'internal-paint-editor',
    name: 'Editor de Imagem (Paint)',
    url: 'internal://tab/paint',
    iconKey: 'paint-palette',
    menuTarget: 'menu_iniciar',
    description: 'Editor de imagem estilo MS Paint com exportação para JSON (modelo), PNG, JPG e GIF',
  },
  {
    id: 'internal-minesweeper',
    name: 'Campo Minado',
    url: 'internal://tab/minesweeper',
    iconKey: 'bomb',
    menuTarget: 'menu_iniciar',
    description: 'Jogo clássico de Campo Minado integrado ao Desktop',
  },
  {
    id: 'internal-help',
    name: 'Ajuda & README',
    url: 'internal://tab/help',
    iconKey: 'help-circle',
    menuTarget: 'menu_iniciar',
    description: 'Central de ajuda do OS, documentação e README do repositório',
  },
  {
    id: 'termos-servico',
    name: 'Termos de Serviço',
    url: 'https://wazzimagiygg.com/pdf/?uid=Termos%20de%20Servi%C3%A7o.pdf',
    iconKey: 'file-text',
    menuTarget: 'menu_iniciar',
    description: 'Termos oficiais de uso do ecossistema WazzimaGiygg',
  },
  {
    id: 'politica-privacidade',
    name: 'Política de Privacidade',
    url: 'https://wazzimagiygg.com/pdf/?uid=Pol%C3%ADtica%20de%20Privacidade.pdf',
    iconKey: 'lock',
    menuTarget: 'menu_iniciar',
    description: 'Política de proteção de dados e conformidade LGPD',
  },
  {
    id: 'fale-admin',
    name: 'Fale com a Administração',
    url: 'https://wazzimagiygg.com/html/?uid=a13IwrEoc1Jmdi2I3Hve',
    iconKey: 'message',
    menuTarget: 'menu_iniciar',
    description: 'Canal de atendimento administrativo WazzimaGiygg',
  },
  {
    id: 'gerenciador-gespai',
    name: 'Gerenciador GESPAI',
    url: 'https://wazzimagiygg.com/gespai/',
    iconKey: 'settings',
    menuTarget: 'menu_iniciar',
    description: 'Painel de gerenciamento GESPAI',
  },
  {
    id: 'doacao',
    name: 'Faça uma doação',
    url: 'https://wazzimagiygg.com/donate/',
    iconKey: 'heart',
    menuTarget: 'menu_iniciar',
    description: 'Apoiar a infraestrutura independente WazzimaGiygg',
  },
  {
    id: 'privacidade',
    name: 'Compromisso com sua privacidade',
    url: 'https://wazzimagiygg.com/admin/privacidade/compromisso/',
    iconKey: 'shield',
    menuTarget: 'menu_iniciar',
    description: 'Dossiê de privacidade e análise sobre a Wikipédia',
  },
];

// Authentic Wiki Not Pédia / Core Tool links from WazzimaGiygg/wazzimagiygg desktop/script.js
export const DESKTOP_WIKI_LINKS: DesktopMenuLink[] = [
  {
    id: 'criptografia-texto',
    name: 'Criptografia de Texto',
    url: 'https://ciphersafex.wazzimagiygg.com',
    iconKey: 'key',
    menuTarget: 'wiki_pedia',
    description: 'CipherSafeX · Cifragem segura de textos e notas',
  },
  {
    id: 'editor-quill',
    name: 'Editor Quill Sync',
    url: 'https://quill-sync.wazzimagiygg.com/',
    iconKey: 'edit',
    menuTarget: 'wiki_pedia',
    description: 'Editor colaborativo sincronizado em nuvem',
  },
  {
    id: 'tab-writer',
    name: 'Tab Writer',
    url: 'https://tabwriter.wazzimagiygg.com/',
    iconKey: 'layout',
    menuTarget: 'wiki_pedia',
    description: 'Compositor de tabelas e rascunhos estruturados',
  },
  {
    id: 'encrypto-json',
    name: 'Encrypto JSON',
    url: 'https://encryptojson.wazzimagiygg.com/',
    iconKey: 'braces',
    menuTarget: 'wiki_pedia',
    description: 'Proteção e criptografia de payloads JSON',
  },
  {
    id: 'bibliotecas-estudo',
    name: 'Bibliotecas de Estudo',
    url: 'https://wazzimagiygg.com/bibliotecas/',
    iconKey: 'library',
    menuTarget: 'wiki_pedia',
    description: 'Acervo de pesquisa e documentação do ecossistema',
  },
  {
    id: 'wiki-world-home',
    name: 'Wiki WazzimaGiygg World',
    url: 'https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/P%C3%A1gina_principal',
    iconKey: 'globe',
    menuTarget: 'wiki_pedia',
    description: 'Enciclopédia principal WikiWazzimaGiygg',
  },
  {
    id: 'chat-contato',
    name: 'Chat (Contato)',
    url: 'https://wazzimagiygg.com/html/?uid=a13IwrEoc1Jmdi2I3Hve',
    iconKey: 'message',
    menuTarget: 'wiki_pedia',
    description: 'Contato direto com a moderação Wiki Not Pédia',
  },
];

// Authentic Tools & home.html Portal Links from WazzimaGiygg/wazzimagiygg desktop/menu.json + home.html
export const DESKTOP_TOOLS_LINKS: DesktopMenuLink[] = [
  {
    id: 'mudancas-recentes',
    name: 'Mudanças Recentes (WNP)',
    url: 'https://wazzimagiygg.com/wikinotpedia/',
    iconKey: 'activity',
    menuTarget: 'ferramentas',
    description: 'Feed de alterações recentes da Wiki Not Pédia',
  },
  {
    id: 'procurar-wnpx',
    name: 'Procurar artigo WNPX',
    url: 'https://wazzimagiygg.com/simplearticles/',
    iconKey: 'search',
    menuTarget: 'ferramentas',
    description: 'Busca rápida de artigos WNPX',
  },
  {
    id: 'chat-interno',
    name: 'Chat Online interno',
    url: 'https://wazzimagiygg.com/chat/',
    iconKey: 'message',
    menuTarget: 'ferramentas',
    description: 'Comunicação interna entre operadores',
  },
  {
    id: 'upload-imagem',
    name: 'Upload de Imagem',
    url: 'https://wazzimagiygg.com/uploadimagem/',
    iconKey: 'image',
    menuTarget: 'ferramentas',
    description: 'Repositório de envio de imagens do ecossistema',
  },
  {
    id: 'upload-pdf',
    name: 'Upload PDF',
    url: 'https://wazzimagiygg.com/uploadpdf.html',
    iconKey: 'file-up',
    menuTarget: 'ferramentas',
    description: 'Publicação e envio de documentos PDF',
  },
  {
    id: 'hub-aplicativos',
    name: 'Hub de Aplicativos',
    url: 'https://wazzimagiygg.com/forumapplication/',
    iconKey: 'grid',
    menuTarget: 'ferramentas',
    description: 'Catálogo de aplicativos e fóruns WazzimaGiygg',
  },
  {
    id: 'ferramentas-adicionais',
    name: 'Ferramentas adicionais',
    url: 'https://wazzimagiygg.com/desktop/menu.html',
    iconKey: 'wrench',
    menuTarget: 'ferramentas',
    description: 'Menu expandido de utilidades do Desktop',
  },
  {
    id: 'portal-home',
    name: 'Portal WazzimaGiygg (Home)',
    url: 'https://wazzimagiygg.com/home.html',
    iconKey: 'newspaper',
    menuTarget: 'ferramentas',
    description: 'Edição principal e seções WikiWorld, Acadêmico e UWG Books',
  },
  {
    id: 'relatorio-wikipedia',
    name: 'Dossiê Wikipédia / Chronus',
    url: 'https://wazzimagiygg.com/relatorio-wikipedia.html',
    iconKey: 'shield-alert',
    menuTarget: 'ferramentas',
    description: 'Relatório documentado de abusos e apuração LGPD',
  },
  {
    id: 'suporte-ticket',
    name: 'Suporte (Tickets)',
    url: 'https://support.wazzimagiygg.com/',
    iconKey: 'life-buoy',
    menuTarget: 'ferramentas',
    description: 'Central de tickets de suporte',
  },
  {
    id: 'painel-usuario',
    name: 'Painel da Conta',
    url: 'https://painel.wazzimagiygg.com/',
    iconKey: 'user',
    menuTarget: 'ferramentas',
    description: 'Gerenciamento da conta de usuário WazzimaGiygg',
  },
  {
    id: 'internal-commits',
    name: 'Commits GitHub (Monitor)',
    url: 'internal://tab/commits',
    iconKey: 'git-commit',
    menuTarget: 'ferramentas',
    description: 'Monitoramento em tempo real dos repositórios GitHub',
  },
  {
    id: 'internal-users',
    name: 'Usuários (3 Wikis)',
    url: 'internal://tab/users',
    iconKey: 'users',
    menuTarget: 'ferramentas',
    description: 'Gestão unificada dos bancos das 3 Wikis',
  },
  {
    id: 'internal-firebase',
    name: 'Banco & Textos (Firestore)',
    url: 'internal://tab/firebase',
    iconKey: 'database',
    menuTarget: 'ferramentas',
    description: 'Gestão de pastas (coleções), uso e arquivos de texto',
  },
  {
    id: 'internal-file-explorer-tools',
    name: 'Explorador de Arquivos Unificado',
    url: 'internal://tab/files',
    iconKey: 'folder',
    menuTarget: 'ferramentas',
    description: 'Navegar em Banco Central e Ambiente de Rede como em um sistema operacional',
  },
  {
    id: 'internal-repos-tools',
    name: 'Ambiente de Rede (Repositórios)',
    url: 'internal://tab/repos',
    iconKey: 'network',
    menuTarget: 'ferramentas',
    description: 'Classificar e explorar todos os arquivos dos repositórios GitHub',
  },
  {
    id: 'internal-sistema-tools',
    name: 'Sistema & Extensões (.app)',
    url: 'internal://tab/sistema',
    iconKey: 'cpu',
    menuTarget: 'ferramentas',
    description: 'Abrir sistema > extensões > extensões e editar extensões do site',
  },
  {
    id: 'internal-apps-tools',
    name: 'Pasta Aplicações',
    url: 'internal://tab/apps',
    iconKey: 'apps-folder',
    menuTarget: 'ferramentas',
    description: 'Pasta com Editor de Texto (Word) e todos os aplicativos internos',
  },
  {
    id: 'internal-word-tools',
    name: 'Editor de Texto Formatado (Word)',
    url: 'internal://tab/word',
    iconKey: 'word-doc',
    menuTarget: 'ferramentas',
    description: 'Editor estilo Word com download e importação de arquivos JSON',
  },
  {
    id: 'internal-paint-tools',
    name: 'Editor de Imagem (Paint)',
    url: 'internal://tab/paint',
    iconKey: 'paint-palette',
    menuTarget: 'ferramentas',
    description: 'Editor de imagem estilo MS Paint com exportação para JSON, PNG, JPG e GIF',
  },
  {
    id: 'internal-minesweeper-tools',
    name: 'Campo Minado (Jogo)',
    url: 'internal://tab/minesweeper',
    iconKey: 'bomb',
    menuTarget: 'ferramentas',
    description: 'Abrir o jogo clássico Campo Minado com recordes locais',
  },
  {
    id: 'internal-help-tools',
    name: 'Central de Ajuda & README',
    url: 'internal://tab/help',
    iconKey: 'help-circle',
    menuTarget: 'ferramentas',
    description: 'Guia do sistema, atalhos e README completo do repositório',
  },
  {
    id: 'internal-pdf',
    name: 'Exportar Relatório PDF',
    url: 'internal://action/pdf',
    iconKey: 'printer',
    menuTarget: 'ferramentas',
    description: 'Abrir gerador de relatório PDF com caixas informativas',
  },
  {
    id: 'internal-lgpd',
    name: 'Portal LGPD & Anti-Rastreio',
    url: 'internal://action/privacy',
    iconKey: 'shield',
    menuTarget: 'ferramentas',
    description: 'Consultar camadas de proteção e conformidade legal',
  },
];

export const ALL_DESKTOP_CATALOG_LINKS: DesktopMenuLink[] = [
  ...DESKTOP_START_LINKS,
  ...DESKTOP_WIKI_LINKS,
  ...DESKTOP_TOOLS_LINKS,
];

export const DEFAULT_DESKTOP_SHORTCUTS: DesktopShortcutItem[] = [
  {
    id: 'shortcut-sheet',
    title: 'Planilha',
    url: 'internal://tab/sheet',
    iconKey: 'table',
    x: 0,
    y: 0,
    source: 'internal',
  },
  {
    id: 'shortcut-daily',
    title: 'Relatório Diário',
    url: 'internal://tab/daily',
    iconKey: 'book-open',
    x: 0,
    y: 1,
    source: 'internal',
  },
  {
    id: 'shortcut-ecosystem',
    title: 'Ecossistema',
    url: 'internal://tab/ecosystem',
    iconKey: 'globe',
    x: 0,
    y: 2,
    source: 'internal',
  },
  {
    id: 'shortcut-commits',
    title: 'Commits GitHub',
    url: 'internal://tab/commits',
    iconKey: 'git-commit',
    x: 0,
    y: 3,
    source: 'internal',
  },
  {
    id: 'shortcut-users',
    title: 'Usuários Wikis',
    url: 'internal://tab/users',
    iconKey: 'users',
    x: 0,
    y: 4,
    source: 'internal',
  },
  {
    id: 'shortcut-firebase',
    title: 'Banco & JSON',
    url: 'internal://tab/firebase',
    iconKey: 'database',
    x: 0,
    y: 5,
    source: 'internal',
  },
  {
    id: 'shortcut-ciphersafex',
    title: 'CipherSafeX',
    url: 'https://ciphersafex.wazzimagiygg.com',
    iconKey: 'key',
    x: 1,
    y: 0,
    source: 'default',
  },
  {
    id: 'shortcut-quillsync',
    title: 'Quill Sync',
    url: 'https://quill-sync.wazzimagiygg.com/',
    iconKey: 'edit',
    x: 1,
    y: 1,
    source: 'default',
  },
  {
    id: 'shortcut-tabwriter',
    title: 'Tab Writer',
    url: 'https://tabwriter.wazzimagiygg.com/',
    iconKey: 'layout',
    x: 1,
    y: 2,
    source: 'default',
  },
  {
    id: 'shortcut-encryptojson',
    title: 'Encrypto JSON',
    url: 'https://encryptojson.wazzimagiygg.com/',
    iconKey: 'braces',
    x: 1,
    y: 3,
    source: 'default',
  },
  {
    id: 'shortcut-repos-network',
    title: 'Ambiente de Rede',
    url: 'internal://tab/repos',
    iconKey: 'network',
    x: 1,
    y: 4,
    source: 'internal',
  },
  {
    id: 'shortcut-wikiworld',
    title: 'Wiki World',
    url: 'https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/P%C3%A1gina_principal',
    iconKey: 'globe',
    x: 2,
    y: 0,
    source: 'default',
  },
  {
    id: 'shortcut-lgpd-dossier',
    title: 'Dossiê LGPD',
    url: 'internal://action/privacy',
    iconKey: 'shield',
    x: 2,
    y: 1,
    source: 'internal',
  },
  {
    id: 'shortcut-live-monitor',
    title: 'Monitor Ao Vivo',
    url: 'internal://live-updates',
    iconKey: 'activity',
    x: 2,
    y: 2,
    source: 'internal',
  },
  {
    id: 'shortcut-export-pdf',
    title: 'Exportar PDF',
    url: 'internal://action/pdf',
    iconKey: 'printer',
    x: 2,
    y: 3,
    source: 'internal',
  },
  {
    id: 'shortcut-file-explorer',
    title: 'Explorador de Arquivos',
    url: 'internal://tab/files',
    iconKey: 'folder',
    x: 2,
    y: 4,
    source: 'internal',
  },
  {
    id: 'shortcut-minesweeper',
    title: 'Campo Minado',
    url: 'internal://tab/minesweeper',
    iconKey: 'bomb',
    x: 2,
    y: 5,
    source: 'internal',
  },
  {
    id: 'shortcut-sistema',
    title: 'Sistema',
    url: 'internal://tab/sistema',
    iconKey: 'cpu',
    x: 3,
    y: 0,
    source: 'internal',
  },
  {
    id: 'shortcut-help',
    title: 'Ajuda & README',
    url: 'internal://tab/help',
    iconKey: 'help-circle',
    x: 3,
    y: 1,
    source: 'internal',
  },
  {
    id: 'shortcut-apps',
    title: 'Aplicações',
    url: 'internal://tab/apps',
    iconKey: 'apps-folder',
    x: 3,
    y: 2,
    source: 'internal',
  },
];

export function isValidDesktopUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_URL_MAX) {
    return false;
  }
  if (trimmed.startsWith('internal://')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeDesktopUrl(raw: string): string {
  const trimmed = (raw || '').trim().slice(0, BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_URL_MAX);
  return isValidDesktopUrl(trimmed) ? trimmed : '';
}

export function parseInternalAction(
  url: string
):
  | { kind: 'tab'; tab: ActiveWorkspaceTab }
  | { kind: 'action'; action: 'pdf' | 'privacy' | 'live-updates' }
  | null {
  if (!url.startsWith('internal://')) return null;
  if (url.startsWith('internal://tab/')) {
    const tab = url.slice('internal://tab/'.length) as ActiveWorkspaceTab;
    if (
      tab === 'sheet' ||
      tab === 'daily' ||
      tab === 'ecosystem' ||
      tab === 'desktop' ||
      tab === 'commits' ||
      tab === 'users' ||
      tab === 'firebase' ||
      tab === 'files' ||
      tab === 'repos' ||
      tab === 'sistema' ||
      tab === 'apps' ||
      tab === 'word' ||
      tab === 'paint' ||
      tab === 'minesweeper' ||
      tab === 'help'
    ) {
      return { kind: 'tab', tab };
    }
  }
  if (url === 'internal://action/pdf') {
    return { kind: 'action', action: 'pdf' };
  }
  if (url === 'internal://action/privacy') {
    return { kind: 'action', action: 'privacy' };
  }
  if (url === 'internal://live-updates') {
    return { kind: 'action', action: 'live-updates' };
  }
  return null;
}

export function findEmptyGridPosition(
  shortcuts: DesktopShortcutItem[]
): { x: number; y: number } | null {
  const occupied = new Set(shortcuts.map((s) => `${s.x},${s.y}`));
  for (let x = 0; x < BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE; x += 1) {
    for (let y = 0; y < BLUEPRINT_LIMITS.DESKTOP_GRID_SIZE; y += 1) {
      if (!occupied.has(`${x},${y}`)) {
        return { x, y };
      }
    }
  }
  return null;
}

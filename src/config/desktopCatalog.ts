import {
  ActiveWorkspaceTab,
  BLUEPRINT_LIMITS,
  DesktopShortcutItem,
  DesktopWallpaperCategory,
  DesktopWallpaperId,
} from '../types';
import wpAlpineTwilight from '../assets/images/wp_alpine_twilight_1797881289327.jpg';
import wpAuroraRidge from '../assets/images/wp_aurora_ridge_1797881291045.jpg';
import wpCoastalMist from '../assets/images/wp_coastal_mist_1797881288996.jpg';
import wpCrystalBloom from '../assets/images/wp_crystal_bloom_1797881289602.jpg';
import wpDesertDunes from '../assets/images/wp_desert_dunes_1797881289260.jpg';
import wpPineCanopy from '../assets/images/wp_pine_canopy_1797881289675.jpg';

export type DesktopMenuTarget = 'menu_iniciar' | 'wiki_pedia' | 'ferramentas';

export interface DesktopMenuLink {
  id: string;
  name: string;
  url: string;
  iconKey: string;
  menuTarget: DesktopMenuTarget;
  description: string;
}

export interface DesktopWallpaperOption {
  id: DesktopWallpaperId;
  label: string;
  description: string;
  category: DesktopWallpaperCategory;
  surfaceClass: string;
  gridLineClass: string;
  backgroundCss: string;
  backgroundSize?: string;
  imageSrc?: string;
  scrimCss?: string;
  patternVariant?: 'topo' | 'graphite-wave';
}

export const DESKTOP_WALLPAPER_CATEGORIES: Array<{
  id: 'all' | DesktopWallpaperCategory;
  label: string;
}> = [
  { id: 'all', label: 'Todos' },
  { id: 'photo', label: 'Paisagens & Arte' },
  { id: 'gradient', label: 'Gradientes' },
  { id: 'pattern', label: 'Geométricos' },
];

export const DESKTOP_WALLPAPERS: DesktopWallpaperOption[] = [
  {
    id: 'default',
    label: 'WazzimaGiygg Slate',
    description: 'Gradiente clássico em ardósia escura e toque esmeralda.',
    category: 'gradient',
    surfaceClass: 'bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950',
    gridLineClass: 'hover:bg-white/10 border-white/5',
    backgroundCss:
      'linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #022c22 100%)',
  },
  {
    id: 'crystal-bloom',
    label: 'Flor de Vidro',
    description: 'Fitas translúcidas de safira sobre azul meia-noite.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-sky-300/15 border-white/5',
    backgroundCss:
      'radial-gradient(circle at 20% 25%, #1d4ed8 0%, #0f172a 55%, #020617 100%)',
    imageSrc: wpCrystalBloom,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.28) 0%, rgba(2,6,23,0.14) 52%, rgba(2,6,23,0.40) 100%)',
  },
  {
    id: 'alpine-twilight',
    label: 'Crepúsculo Alpino',
    description: 'Picos nevados sob hora azul e horizonte âmbar suave.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-white/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #172554 0%, #334155 58%, #0f172a 100%)',
    imageSrc: wpAlpineTwilight,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.32) 0%, rgba(2,6,23,0.18) 50%, rgba(2,6,23,0.42) 100%)',
  },
  {
    id: 'aurora-ridge',
    label: 'Aurora Boreal',
    description: 'Luzes serenas em verde-sálvia sobre montanhas noturnas.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-emerald-300/15 border-white/5',
    backgroundCss:
      'linear-gradient(160deg, #042f2e 0%, #0f172a 55%, #020617 100%)',
    imageSrc: wpAuroraRidge,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.24) 0%, rgba(2,6,23,0.14) 55%, rgba(2,6,23,0.38) 100%)',
  },
  {
    id: 'desert-dunes',
    label: 'Dunas do Entardecer',
    description: 'Curvas esculpidas pelo vento em bronze e grafite.',
    category: 'photo',
    surfaceClass: 'bg-stone-950',
    gridLineClass: 'hover:bg-amber-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(145deg, #292524 0%, #44403c 45%, #0c0a09 100%)',
    imageSrc: wpDesertDunes,
    scrimCss:
      'linear-gradient(180deg, rgba(12,10,9,0.26) 0%, rgba(12,10,9,0.16) 52%, rgba(12,10,9,0.42) 100%)',
  },
  {
    id: 'pine-canopy',
    label: 'Floresta de Neblina',
    description: 'Vale de pinheiros envolto em névoa matinal.',
    category: 'photo',
    surfaceClass: 'bg-emerald-950',
    gridLineClass: 'hover:bg-emerald-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #1f2937 0%, #064e3b 60%, #022c22 100%)',
    imageSrc: wpPineCanopy,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.38) 0%, rgba(2,6,23,0.22) 48%, rgba(2,6,23,0.44) 100%)',
  },
  {
    id: 'coastal-mist',
    label: 'Horizonte Atlântico',
    description: 'Mar calmo em tons de ardósia azulada sob crepúsculo.',
    category: 'photo',
    surfaceClass: 'bg-slate-900',
    gridLineClass: 'hover:bg-white/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #334155 0%, #1e293b 52%, #0f172a 100%)',
    imageSrc: wpCoastalMist,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.32) 0%, rgba(15,23,42,0.20) 50%, rgba(15,23,42,0.40) 100%)',
  },
  {
    id: 'midnight',
    label: 'Azul Noturno Core',
    description: 'Profundidade azulada estável para longas sessões.',
    category: 'gradient',
    surfaceClass: 'bg-gradient-to-br from-[#0b1528] via-[#102646] to-[#0a1930]',
    gridLineClass: 'hover:bg-sky-400/10 border-white/5',
    backgroundCss:
      'linear-gradient(135deg, #0b1528 0%, #102646 50%, #0a1930 100%)',
  },
  {
    id: 'emerald',
    label: 'Esmeralda Institucional',
    description: 'Paleta verde-profundo sóbria e equilibrada.',
    category: 'gradient',
    surfaceClass: 'bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950',
    gridLineClass: 'hover:bg-emerald-400/10 border-white/5',
    backgroundCss:
      'linear-gradient(135deg, #022c22 0%, #134e4a 48%, #020617 100%)',
  },
  {
    id: 'slate',
    label: 'Papel Grafite',
    description: 'Neutros quentes em carvão e zinco fosco.',
    category: 'gradient',
    surfaceClass: 'bg-gradient-to-br from-neutral-900 via-zinc-800 to-stone-900',
    gridLineClass: 'hover:bg-white/10 border-white/5',
    backgroundCss:
      'linear-gradient(135deg, #171717 0%, #27272a 52%, #1c1917 100%)',
  },
  {
    id: 'sunset',
    label: 'Horizonte Âmbar',
    description: 'Atmosfera de fim de tarde em ameixa, ardósia e cobre.',
    category: 'gradient',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-amber-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 80% 60% at 82% 18%, rgba(217, 119, 6, 0.34), transparent 60%), radial-gradient(ellipse 70% 55% at 15% 85%, rgba(88, 28, 135, 0.30), transparent 65%), linear-gradient(145deg, #0f172a 0%, #1e1b2e 52%, #291d1a 100%)',
  },
  {
    id: 'ocean',
    label: 'Oceano Profundo',
    description: 'Camadas oceânicas em ciano petróleo e azul abissal.',
    category: 'gradient',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-cyan-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 75% 60% at 22% 16%, rgba(14, 165, 233, 0.24), transparent 60%), radial-gradient(ellipse 70% 55% at 80% 82%, rgba(20, 184, 166, 0.22), transparent 60%), linear-gradient(150deg, #041c2c 0%, #0b2e42 50%, #062129 100%)',
  },
  {
    id: 'blueprint',
    label: 'Malha Técnica',
    description: 'Grade arquitetônica fina sobre azul de projeto.',
    category: 'pattern',
    surfaceClass: 'bg-[#0a1f3d]',
    gridLineClass: 'hover:bg-sky-300/15 border-white/5',
    backgroundCss:
      'linear-gradient(rgba(148, 197, 255, 0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 197, 255, 0.11) 1px, transparent 1px), linear-gradient(rgba(148, 197, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 197, 255, 0.05) 1px, transparent 1px), linear-gradient(135deg, #081a33 0%, #0c274d 55%, #07162b 100%)',
    backgroundSize: '120px 120px, 120px 120px, 24px 24px, 24px 24px, 100% 100%',
  },
  {
    id: 'obsidian-dot',
    label: 'Obsidiana Pontilhada',
    description: 'Matriz minimalista de pontos sobre carvão mate.',
    category: 'pattern',
    surfaceClass: 'bg-[#0e1116]',
    gridLineClass: 'hover:bg-white/10 border-white/5',
    backgroundCss:
      'radial-gradient(rgba(226, 232, 240, 0.18) 1px, transparent 1px), radial-gradient(ellipse 70% 55% at 50% 0%, rgba(51, 65, 85, 0.35), transparent 70%), linear-gradient(180deg, #11161e 0%, #0b0e14 100%)',
    backgroundSize: '26px 26px, 100% 100%, 100% 100%',
  },
  {
    id: 'topo',
    label: 'Curvas de Nível',
    description: 'Linhas topográficas discretas sobre ardósia escura.',
    category: 'pattern',
    surfaceClass: 'bg-[#0f1722]',
    gridLineClass: 'hover:bg-emerald-300/10 border-white/5',
    backgroundCss:
      'linear-gradient(145deg, #0c1620 0%, #13212c 52%, #0a141d 100%)',
    patternVariant: 'topo',
  },
  {
    id: 'graphite-wave',
    label: 'Ondas de Grafite',
    description: 'Camadas geométricas suaves em tons monocromáticos.',
    category: 'pattern',
    surfaceClass: 'bg-[#121316]',
    gridLineClass: 'hover:bg-white/10 border-white/5',
    backgroundCss:
      'linear-gradient(155deg, #1c1e24 0%, #111317 58%, #0a0b0e 100%)',
    patternVariant: 'graphite-wave',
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

const STRICT_INTERNAL_URL_REGEX = /^internal:\/\/[a-zA-Z0-9/_-]+$/;
const STRICT_EXTERNAL_URL_UNSAFE_CHARS_REGEX = /[\s<>"]/;

export function isValidDesktopUrl(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.DESKTOP_SHORTCUT_URL_MAX) {
    return false;
  }
  if (trimmed.startsWith('internal://')) {
    return STRICT_INTERNAL_URL_REGEX.test(trimmed);
  }
  if (STRICT_EXTERNAL_URL_UNSAFE_CHARS_REGEX.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSameOriginDesktopUrl(raw: string): boolean {
  if (typeof window === 'undefined' || !raw || raw.startsWith('internal://')) {
    return false;
  }
  try {
    const parsed = new URL(raw);
    return parsed.origin === window.location.origin;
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

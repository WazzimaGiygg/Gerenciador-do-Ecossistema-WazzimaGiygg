import { SiteExtensionCategory, SiteExtensionRecord, SiteSettingsRecord, SiteThemeId } from '../types';

export const SITE_THEMES_EXTENSION_ID = 'site-themes';
export const WIKI_SECURITY_EXTENSION_ID = 'wiki-security-hardening';
export const MOBILE_ADAPTIVE_EXTENSION_ID = 'mobile-adaptive-ui';
export const GLOBAL_SETTINGS_DOC_ID = 'global';

export interface SiteThemeDefinition {
  id: SiteThemeId;
  name: string;
  era: string;
  description: string;
  desktopColor: string;
  windowBg: string;
  titlebarCss: string;
  titleTextColor: string;
  accentColor: string;
}

export const SITE_THEME_CATALOG: SiteThemeDefinition[] = [
  {
    id: 'default',
    name: 'Padrão Moderno',
    era: 'Atual',
    description: 'Interface limpa de alta legibilidade da Central de Updates.',
    desktopColor: '#f8fafc',
    windowBg: '#ffffff',
    titlebarCss: '#0f172a',
    titleTextColor: '#ffffff',
    accentColor: '#047857',
  },
  {
    id: 'win31',
    name: 'Windows 3.1',
    era: '1992 · Program Manager',
    description: 'Janelas cinza clássico, bordas chanfradas 1px e barra azul-marinho.',
    desktopColor: '#c0c0c0',
    windowBg: '#ffffff',
    titlebarCss: '#000080',
    titleTextColor: '#ffffff',
    accentColor: '#000080',
  },
  {
    id: 'win95',
    name: 'Windows 95',
    era: '1995 · Clássico 95',
    description: 'Área de trabalho verde-petróleo (#008080), relevo 3D e botões cinza.',
    desktopColor: '#008080',
    windowBg: '#c0c0c0',
    titlebarCss: '#000080',
    titleTextColor: '#ffffff',
    accentColor: '#000080',
  },
  {
    id: 'win98',
    name: 'Windows 98',
    era: '1998 · Plus! Gradiente',
    description: 'Barra de título em degradê azul clássico do Windows 98 e relevo nítido.',
    desktopColor: '#008080',
    windowBg: '#d4d0c8',
    titlebarCss: 'linear-gradient(90deg, #000080 0%, #1084d0 100%)',
    titleTextColor: '#ffffff',
    accentColor: '#1084d0',
  },
  {
    id: 'winme',
    name: 'Windows Me',
    era: '2000 · Millennium Edition',
    description: 'Paleta #D4D0C8 suave, azul Millennium (#0A246A -> #A6CAF0) e desktop #3A6EA5.',
    desktopColor: '#3a6ea5',
    windowBg: '#d4d0c8',
    titlebarCss: 'linear-gradient(90deg, #0a246a 0%, #3a6ea5 55%, #a6caf0 100%)',
    titleTextColor: '#ffffff',
    accentColor: '#0a246a',
  },
];

export const VALID_SITE_THEME_IDS: ReadonlySet<SiteThemeId> = new Set([
  'default',
  'win31',
  'win95',
  'win98',
  'winme',
]);

export interface BuiltinExtensionSeed {
  extensionId: string;
  name: string;
  description: string;
  category: SiteExtensionCategory;
  defaultEnabled: boolean;
  defaultTheme: SiteThemeId;
}

export const BUILTIN_EXTENSIONS_CATALOG: BuiltinExtensionSeed[] = [
  {
    extensionId: SITE_THEMES_EXTENSION_ID,
    name: 'Temas Clássicos do Site (Windows 3.1 / 95 / 98 / Me)',
    description:
      'Permite ativar temas visuais retrô (Windows 3.1, Windows 95, Windows 98 e Windows Me) carregados automaticamente na abertura do site.',
    category: 'themes',
    defaultEnabled: false,
    defaultTheme: 'default',
  },
  {
    extensionId: WIKI_SECURITY_EXTENSION_ID,
    name: 'Blindagem Reforçada da Wiki',
    description:
      'Ativa verificações rígidas de sanitização de conteúdo, isolamento de links externos e validação contínua de sessão administrativa.',
    category: 'security',
    defaultEnabled: true,
    defaultTheme: 'default',
  },
  {
    extensionId: MOBILE_ADAPTIVE_EXTENSION_ID,
    name: 'Layout Mobile Adaptativo',
    description:
      'Habilita visualização otimizada em cartões para smartphones, barra rápida de abas e alvos táteis ampliados.',
    category: 'mobile',
    defaultEnabled: true,
    defaultTheme: 'default',
  },
];

export const DEFAULT_SITE_SETTINGS: Omit<SiteSettingsRecord, 'id' | 'updatedBy' | 'updatedAt'> = {
  announcementEnabled: false,
  announcementText: '',
  readOnlyNoticeMode: false,
  defaultProjectScope: 'today',
  updatesQueryLimit: 200,
  strictSecurityMode: true,
  publicConfig: true,
};

export function resolveExtensionEnabled(
  extensions: SiteExtensionRecord[],
  extensionId: string,
  fallback = false
): boolean {
  const found = extensions.find((ext) => ext.extensionId === extensionId || ext.id === extensionId);
  return found ? Boolean(found.enabled) : fallback;
}

export function resolveActiveSiteTheme(extensions: SiteExtensionRecord[]): SiteThemeId {
  const themeExt = extensions.find(
    (ext) => ext.extensionId === SITE_THEMES_EXTENSION_ID || ext.id === SITE_THEMES_EXTENSION_ID
  );
  if (!themeExt || !themeExt.enabled) {
    return 'default';
  }
  return VALID_SITE_THEME_IDS.has(themeExt.activeTheme) ? themeExt.activeTheme : 'default';
}

export function applySiteThemeToDocument(themeId: SiteThemeId): void {
  if (typeof document === 'undefined') return;
  const resolved = VALID_SITE_THEME_IDS.has(themeId) ? themeId : 'default';
  document.documentElement.setAttribute('data-site-theme', resolved);
}

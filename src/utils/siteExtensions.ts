import {
  DesktopThemePreference,
  SiteExtensionCategory,
  SiteExtensionRecord,
  SiteSettingsRecord,
  SiteThemeId,
} from '../types';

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
  desktopBackgroundCss: string;
  windowBg: string;
  windowFrameBg: string;
  windowBorderCss: string;
  windowRadiusPx: number;
  titlebarCss: string;
  inactiveTitlebarCss: string;
  titleTextColor: string;
  inactiveTitleTextColor: string;
  accentColor: string;
  taskbarBgCss: string;
  taskbarBorderTopCss: string;
  taskbarTextColor: string;
  startBtnBgCss: string;
  startBtnTextColor: string;
  startBtnBorderCss: string;
  startBtnRadiusPx: number;
  closeBtnBgCss: string;
  closeBtnTextColor: string;
  fontFamily: string;
  menuBg: string;
  menuText: string;
  menuBorderCss: string;
  trayBgCss: string;
  iconLabelBg: string;
  iconLabelText: string;
}

export const SITE_THEME_CATALOG: SiteThemeDefinition[] = [
  {
    id: 'default',
    name: 'Padrão Moderno',
    era: 'Atual · WazzimaGiygg Core',
    description: 'Interface moderna em ardósia e esmeralda com papéis de parede personalizáveis.',
    desktopColor: '#0f172a',
    desktopBackgroundCss: 'linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #022c22 100%)',
    windowBg: '#ffffff',
    windowFrameBg: '#ffffff',
    windowBorderCss: '1px solid rgba(51, 65, 85, 0.65)',
    windowRadiusPx: 12,
    titlebarCss: 'linear-gradient(90deg, #005a9e 0%, #0078d7 100%)',
    inactiveTitlebarCss: '#1e293b',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#e2e8f0',
    accentColor: '#047857',
    taskbarBgCss: 'rgba(2, 6, 23, 0.95)',
    taskbarBorderTopCss: '1px solid rgba(255, 255, 255, 0.14)',
    taskbarTextColor: '#ffffff',
    startBtnBgCss: 'rgba(255, 255, 255, 0.12)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid rgba(255, 255, 255, 0.16)',
    startBtnRadiusPx: 6,
    closeBtnBgCss: 'rgba(255, 255, 255, 0.16)',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    menuBg: 'rgba(15, 23, 42, 0.96)',
    menuText: '#f1f5f9',
    menuBorderCss: '1px solid rgba(255, 255, 255, 0.15)',
    trayBgCss: 'rgba(255, 255, 255, 0.08)',
    iconLabelBg: 'rgba(0, 0, 0, 0.58)',
    iconLabelText: '#ffffff',
  },
  {
    id: 'win1',
    name: 'Windows 1.0',
    era: '1985 · MS-DOS Executive',
    description: 'Molduras planas em preto e ciano (#008080), zero arredondamento e alto contraste.',
    desktopColor: '#008080',
    desktopBackgroundCss:
      'repeating-conic-gradient(#008080 0% 25%, #007373 0% 50%) 0 0 / 8px 8px',
    windowBg: '#ffffff',
    windowFrameBg: '#ffffff',
    windowBorderCss: '2px solid #000000',
    windowRadiusPx: 0,
    titlebarCss: '#0000aa',
    inactiveTitlebarCss: '#ffffff',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#000000',
    accentColor: '#0000aa',
    taskbarBgCss: '#c0c0c0',
    taskbarBorderTopCss: '2px solid #000000',
    taskbarTextColor: '#000000',
    startBtnBgCss: '#ffffff',
    startBtnTextColor: '#000000',
    startBtnBorderCss: '2px solid #000000',
    startBtnRadiusPx: 0,
    closeBtnBgCss: '#000000',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
    menuBg: '#ffffff',
    menuText: '#000000',
    menuBorderCss: '2px solid #000000',
    trayBgCss: '#ffffff',
    iconLabelBg: '#ffffff',
    iconLabelText: '#000000',
  },
  {
    id: 'win31',
    name: 'Windows 3.1',
    era: '1992 · Program Manager',
    description: 'Janelas cinza clássico (#C0C0C0), bordas chanfradas nítidas e barra azul-marinho.',
    desktopColor: '#c0c0c0',
    desktopBackgroundCss: 'linear-gradient(180deg, #c0c0c0 0%, #b4b4b4 100%)',
    windowBg: '#ffffff',
    windowFrameBg: '#c0c0c0',
    windowBorderCss: '2px solid #000000',
    windowRadiusPx: 0,
    titlebarCss: '#000080',
    inactiveTitlebarCss: '#ffffff',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#000000',
    accentColor: '#000080',
    taskbarBgCss: '#c0c0c0',
    taskbarBorderTopCss: '2px solid #000000',
    taskbarTextColor: '#000000',
    startBtnBgCss: '#d4d0c8',
    startBtnTextColor: '#000000',
    startBtnBorderCss: '2px solid #000000',
    startBtnRadiusPx: 0,
    closeBtnBgCss: '#c0c0c0',
    closeBtnTextColor: '#000000',
    fontFamily: "'Tahoma', 'MS Sans Serif', Arial, sans-serif",
    menuBg: '#c0c0c0',
    menuText: '#000000',
    menuBorderCss: '2px solid #000000',
    trayBgCss: '#d4d0c8',
    iconLabelBg: '#000080',
    iconLabelText: '#ffffff',
  },
  {
    id: 'win95',
    name: 'Windows 95',
    era: '1995 · Clássico 95',
    description: 'Área de trabalho verde-petróleo (#008080), relevo 3D e barra de tarefas cinza.',
    desktopColor: '#008080',
    desktopBackgroundCss: '#008080',
    windowBg: '#c0c0c0',
    windowFrameBg: '#c0c0c0',
    windowBorderCss: '2px solid #dfdfdf',
    windowRadiusPx: 0,
    titlebarCss: '#000080',
    inactiveTitlebarCss: '#808080',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#d4d0c8',
    accentColor: '#000080',
    taskbarBgCss: '#c0c0c0',
    taskbarBorderTopCss: '2px solid #ffffff',
    taskbarTextColor: '#000000',
    startBtnBgCss: '#c0c0c0',
    startBtnTextColor: '#000000',
    startBtnBorderCss: '2px outset #ffffff',
    startBtnRadiusPx: 0,
    closeBtnBgCss: '#c0c0c0',
    closeBtnTextColor: '#000000',
    fontFamily: "'Tahoma', 'MS Sans Serif', Arial, sans-serif",
    menuBg: '#c0c0c0',
    menuText: '#000000',
    menuBorderCss: '2px outset #ffffff',
    trayBgCss: '#c0c0c0',
    iconLabelBg: '#008080',
    iconLabelText: '#ffffff',
  },
  {
    id: 'win98',
    name: 'Windows 98',
    era: '1998 · Plus! Gradiente',
    description: 'Barra de título em degradê azul clássico do Windows 98 e relevo 3D refinado.',
    desktopColor: '#008080',
    desktopBackgroundCss: 'linear-gradient(160deg, #008080 0%, #006c75 65%, #005860 100%)',
    windowBg: '#d4d0c8',
    windowFrameBg: '#d4d0c8',
    windowBorderCss: '2px solid #ece9d8',
    windowRadiusPx: 0,
    titlebarCss: 'linear-gradient(90deg, #000080 0%, #1084d0 100%)',
    inactiveTitlebarCss: 'linear-gradient(90deg, #808080 0%, #b5b5b5 100%)',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#e5e5e5',
    accentColor: '#1084d0',
    taskbarBgCss: '#d4d0c8',
    taskbarBorderTopCss: '2px solid #ffffff',
    taskbarTextColor: '#000000',
    startBtnBgCss: '#d4d0c8',
    startBtnTextColor: '#000000',
    startBtnBorderCss: '2px outset #ffffff',
    startBtnRadiusPx: 0,
    closeBtnBgCss: '#d4d0c8',
    closeBtnTextColor: '#000000',
    fontFamily: "'Tahoma', 'MS Sans Serif', Arial, sans-serif",
    menuBg: '#d4d0c8',
    menuText: '#000000',
    menuBorderCss: '2px outset #ffffff',
    trayBgCss: '#d4d0c8',
    iconLabelBg: '#004e66',
    iconLabelText: '#ffffff',
  },
  {
    id: 'winme',
    name: 'Windows Me',
    era: '2000 · Millennium Edition',
    description: 'Paleta #D4D0C8 suave, azul Millennium (#0A246A -> #A6CAF0) e desktop #3A6EA5.',
    desktopColor: '#3a6ea5',
    desktopBackgroundCss: 'linear-gradient(165deg, #3a6ea5 0%, #2d5a8a 60%, #1e4268 100%)',
    windowBg: '#d4d0c8',
    windowFrameBg: '#d4d0c8',
    windowBorderCss: '2px solid #e8e5dd',
    windowRadiusPx: 2,
    titlebarCss: 'linear-gradient(90deg, #0a246a 0%, #3a6ea5 58%, #a6caf0 100%)',
    inactiveTitlebarCss: 'linear-gradient(90deg, #7a7a7a 0%, #c0c0c0 100%)',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#f1f1f1',
    accentColor: '#0a246a',
    taskbarBgCss: '#d4d0c8',
    taskbarBorderTopCss: '2px solid #ffffff',
    taskbarTextColor: '#000000',
    startBtnBgCss: '#d4d0c8',
    startBtnTextColor: '#000000',
    startBtnBorderCss: '2px outset #ffffff',
    startBtnRadiusPx: 2,
    closeBtnBgCss: '#d4d0c8',
    closeBtnTextColor: '#000000',
    fontFamily: "'Tahoma', 'Verdana', Arial, sans-serif",
    menuBg: '#d4d0c8',
    menuText: '#000000',
    menuBorderCss: '2px outset #ffffff',
    trayBgCss: '#d4d0c8',
    iconLabelBg: 'rgba(10, 36, 106, 0.72)',
    iconLabelText: '#ffffff',
  },
  {
    id: 'winxp',
    name: 'Windows XP',
    era: '2001 · Luna Azul (Bliss)',
    description: 'Barra Luna azul brilhante, botão Iniciar verde clássico e colinas Bliss.',
    desktopColor: '#245edb',
    desktopBackgroundCss:
      'radial-gradient(ellipse 140% 58% at 22% 106%, #3f8a22 0%, #58a62d 44%, transparent 62%), radial-gradient(ellipse 120% 52% at 88% 104%, #2f7518 0%, #4b9427 40%, transparent 58%), linear-gradient(180deg, #1b5ec8 0%, #4a95ec 46%, #92caf7 70%, #58a62d 76%, #37781c 100%)',
    windowBg: '#ece9d8',
    windowFrameBg: '#ece9d8',
    windowBorderCss: '2px solid #0054e3',
    windowRadiusPx: 8,
    titlebarCss:
      'linear-gradient(180deg, #0997ff 0%, #0053ee 16%, #0050ee 84%, #003ddc 100%)',
    inactiveTitlebarCss:
      'linear-gradient(180deg, #9db9eb 0%, #7697dc 50%, #6889cf 100%)',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#e9f1ff',
    accentColor: '#0054e3',
    taskbarBgCss:
      'linear-gradient(180deg, #3168d5 0%, #245edb 18%, #1f53c8 86%, #1941a5 100%)',
    taskbarBorderTopCss: '1px solid #3f8cf3',
    taskbarTextColor: '#ffffff',
    startBtnBgCss:
      'linear-gradient(180deg, #62bd49 0%, #3d9c2a 48%, #2e7f20 92%, #246a18 100%)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid #225c16',
    startBtnRadiusPx: 10,
    closeBtnBgCss: 'linear-gradient(180deg, #f27c63 0%, #dc4326 60%, #b92b12 100%)',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Tahoma', 'Trebuchet MS', 'Segoe UI', sans-serif",
    menuBg: '#ffffff',
    menuText: '#0f172a',
    menuBorderCss: '2px solid #0054e3',
    trayBgCss: 'linear-gradient(180deg, #1597eb 0%, #0c7fd8 55%, #096bc2 100%)',
    iconLabelBg: 'rgba(11, 51, 134, 0.65)',
    iconLabelText: '#ffffff',
  },
];

export const VALID_SITE_THEME_IDS: ReadonlySet<SiteThemeId> = new Set([
  'default',
  'win1',
  'win31',
  'win95',
  'win98',
  'winme',
  'winxp',
]);

export const VALID_DESKTOP_THEME_PREFS: ReadonlySet<DesktopThemePreference> = new Set([
  'auto',
  'default',
  'win1',
  'win31',
  'win95',
  'win98',
  'winme',
  'winxp',
]);

export function getSiteThemeDefinition(themeId: SiteThemeId): SiteThemeDefinition {
  return (
    SITE_THEME_CATALOG.find((item) => item.id === themeId) || SITE_THEME_CATALOG[0]
  );
}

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
    name: 'Temas do Desktop (Windows 1.0 / 3.1 / 95 / 98 / Me / XP)',
    description:
      'Permite ativar temas visuais clássicos (Windows 1.0, 3.1, 95, 98, Me e XP) como tema padrão global ao abrir o site.',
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


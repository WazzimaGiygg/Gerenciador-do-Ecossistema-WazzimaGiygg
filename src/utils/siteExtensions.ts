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
export const SESSION_BOT_AGENTS_EXTENSION_ID = 'session-watchdog-bots';
export const GLOBAL_SETTINGS_DOC_ID = 'global';

export const BOT_AGENT_CHECK_INTERVAL_MS = 60_000;
export const BOT_AGENT_INACTIVITY_LIMIT_MS = 5 * 60 * 1000;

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
  {
    id: 'win7',
    name: 'Windows 7',
    era: '2009 · Aero Glass',
    description: 'Vidro translúcido Aero, orbe Iniciar luminoso, aurora azul e botões brilhantes.',
    desktopColor: '#1253a4',
    desktopBackgroundCss:
      'radial-gradient(circle at 52% 44%, #45b3f5 0%, #1d6bc4 42%, #0c3570 76%, #061836 100%)',
    windowBg: '#ffffff',
    windowFrameBg: 'rgba(182, 218, 246, 0.9)',
    windowBorderCss: '1px solid rgba(18, 65, 118, 0.78)',
    windowRadiusPx: 8,
    titlebarCss:
      'linear-gradient(180deg, rgba(214, 236, 254, 0.96) 0%, rgba(164, 208, 244, 0.92) 48%, rgba(132, 188, 236, 0.92) 52%, rgba(168, 214, 248, 0.95) 100%)',
    inactiveTitlebarCss:
      'linear-gradient(180deg, rgba(232, 242, 250, 0.94) 0%, rgba(206, 224, 240, 0.92) 100%)',
    titleTextColor: '#091e3a',
    inactiveTitleTextColor: '#475569',
    accentColor: '#1e78d6',
    taskbarBgCss:
      'linear-gradient(180deg, rgba(64, 108, 158, 0.88) 0%, rgba(22, 52, 92, 0.94) 48%, rgba(12, 32, 62, 0.96) 100%)',
    taskbarBorderTopCss: '1px solid rgba(255, 255, 255, 0.45)',
    taskbarTextColor: '#ffffff',
    startBtnBgCss:
      'radial-gradient(circle at 36% 28%, #8ce0ff 0%, #1f87df 52%, #0b3c7a 100%)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid rgba(255, 255, 255, 0.65)',
    startBtnRadiusPx: 999,
    closeBtnBgCss: 'linear-gradient(180deg, #f39a8e 0%, #db422c 50%, #b52412 100%)',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Segoe UI', 'DM Sans', Arial, sans-serif",
    menuBg: '#f6f9fd',
    menuText: '#0f172a',
    menuBorderCss: '1px solid rgba(30, 90, 160, 0.65)',
    trayBgCss: 'rgba(8, 24, 48, 0.42)',
    iconLabelBg: 'rgba(8, 30, 68, 0.62)',
    iconLabelText: '#ffffff',
  },
  {
    id: 'win10',
    name: 'Windows 10',
    era: '2015 · Fluent Design',
    description: 'Bordas retas nítidas, barra de tarefas escura com acento ciano e menu Fluent.',
    desktopColor: '#004e98',
    desktopBackgroundCss:
      'radial-gradient(ellipse 85% 75% at 62% 48%, rgba(56, 189, 248, 0.42) 0%, rgba(14, 116, 204, 0.25) 45%, transparent 72%), linear-gradient(135deg, #00142e 0%, #00356b 48%, #0063b1 86%, #001c3d 100%)',
    windowBg: '#ffffff',
    windowFrameBg: '#ffffff',
    windowBorderCss: '1px solid #0078d7',
    windowRadiusPx: 0,
    titlebarCss: '#0078d7',
    inactiveTitlebarCss: '#ffffff',
    titleTextColor: '#ffffff',
    inactiveTitleTextColor: '#475569',
    accentColor: '#0078d7',
    taskbarBgCss: 'rgba(16, 16, 16, 0.96)',
    taskbarBorderTopCss: '1px solid rgba(255, 255, 255, 0.14)',
    taskbarTextColor: '#ffffff',
    startBtnBgCss: 'rgba(255, 255, 255, 0.08)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid transparent',
    startBtnRadiusPx: 0,
    closeBtnBgCss: '#e81123',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Segoe UI', 'DM Sans', Arial, sans-serif",
    menuBg: '#1f1f1f',
    menuText: '#f8fafc',
    menuBorderCss: '1px solid rgba(255, 255, 255, 0.18)',
    trayBgCss: 'rgba(255, 255, 255, 0.05)',
    iconLabelBg: 'rgba(0, 20, 46, 0.68)',
    iconLabelText: '#ffffff',
  },
  {
    id: 'win11',
    name: 'Windows 11',
    era: '2021 · Mica & Bloom',
    description: 'Cantos arredondados suaves, textura Mica, papel de parede Bloom e azul celeste.',
    desktopColor: '#0b2b5e',
    desktopBackgroundCss:
      'radial-gradient(ellipse 82% 72% at 52% 48%, rgba(96, 165, 250, 0.65) 0%, rgba(37, 99, 235, 0.42) 38%, rgba(30, 58, 138, 0.22) 64%, transparent 80%), radial-gradient(circle at 36% 62%, rgba(56, 189, 248, 0.35) 0%, transparent 55%), linear-gradient(155deg, #06132b 0%, #0b244d 50%, #103b7a 100%)',
    windowBg: '#ffffff',
    windowFrameBg: '#f3f6fb',
    windowBorderCss: '1px solid rgba(148, 163, 184, 0.55)',
    windowRadiusPx: 10,
    titlebarCss: '#f3f6fb',
    inactiveTitlebarCss: '#eef2f7',
    titleTextColor: '#0f172a',
    inactiveTitleTextColor: '#64748b',
    accentColor: '#0067c0',
    taskbarBgCss: 'rgba(28, 32, 42, 0.9)',
    taskbarBorderTopCss: '1px solid rgba(255, 255, 255, 0.16)',
    taskbarTextColor: '#ffffff',
    startBtnBgCss: 'rgba(96, 205, 255, 0.16)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid rgba(96, 205, 255, 0.32)',
    startBtnRadiusPx: 8,
    closeBtnBgCss: '#c42b1c',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Segoe UI Variable', 'Segoe UI', 'DM Sans', sans-serif",
    menuBg: 'rgba(32, 36, 46, 0.96)',
    menuText: '#f8fafc',
    menuBorderCss: '1px solid rgba(255, 255, 255, 0.16)',
    trayBgCss: 'rgba(255, 255, 255, 0.08)',
    iconLabelBg: 'rgba(6, 19, 43, 0.62)',
    iconLabelText: '#ffffff',
  },
  {
    id: 'wikidiota',
    name: 'Wikidiota da Wikiomite',
    era: 'Paródia · Enciclopédia Satírica',
    description: 'Caderno pautado caótico com faixa amarela de paródia, tinta preta e selo editorial.',
    desktopColor: '#f4efe0',
    desktopBackgroundCss:
      'repeating-linear-gradient(0deg, transparent, transparent 27px, rgba(59, 130, 246, 0.14) 27px, rgba(59, 130, 246, 0.14) 28px), radial-gradient(circle at 82% 18%, rgba(250, 204, 21, 0.34) 0%, transparent 44%), linear-gradient(135deg, #fbf7e8 0%, #f1ead3 100%)',
    windowBg: '#fffdf6',
    windowFrameBg: '#fef9c3',
    windowBorderCss: '2px solid #18181b',
    windowRadiusPx: 4,
    titlebarCss:
      'repeating-linear-gradient(-45deg, #facc15 0px, #facc15 14px, #fde047 14px, #fde047 28px)',
    inactiveTitlebarCss: '#e4e4e7',
    titleTextColor: '#18181b',
    inactiveTitleTextColor: '#3f3f46',
    accentColor: '#dc2626',
    taskbarBgCss: '#18181b',
    taskbarBorderTopCss: '3px solid #facc15',
    taskbarTextColor: '#fef9c3',
    startBtnBgCss: '#facc15',
    startBtnTextColor: '#18181b',
    startBtnBorderCss: '2px solid #18181b',
    startBtnRadiusPx: 4,
    closeBtnBgCss: '#dc2626',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Georgia', 'Times New Roman', serif",
    menuBg: '#fffdf5',
    menuText: '#18181b',
    menuBorderCss: '2px solid #18181b',
    trayBgCss: '#27272a',
    iconLabelBg: '#18181b',
    iconLabelText: '#fef08a',
  },
  {
    id: 'stardew',
    name: 'Stardew Valley',
    era: 'Pelican Town · Madeira & Pergaminho',
    description: 'Molduras de carvalho dourado, pergaminho aconchegante, pasto verde e botão Junimo.',
    desktopColor: '#3a73b8',
    desktopBackgroundCss:
      'radial-gradient(ellipse 130% 55% at 25% 105%, #4a8f33 0%, #3a7626 48%, transparent 62%), radial-gradient(ellipse 110% 45% at 85% 102%, #397525 0%, #2a5b1a 46%, transparent 60%), linear-gradient(180deg, #3b7cc4 0%, #6eb5e5 48%, #bce0f7 68%, #4d9135 74%, #2d5d1e 100%)',
    windowBg: '#fff8e6',
    windowFrameBg: '#f7d99c',
    windowBorderCss: '3px solid #753915',
    windowRadiusPx: 6,
    titlebarCss: 'linear-gradient(180deg, #cf7a34 0%, #a8581d 100%)',
    inactiveTitlebarCss: 'linear-gradient(180deg, #b88b61 0%, #8c6440 100%)',
    titleTextColor: '#fff8e1',
    inactiveTitleTextColor: '#fef3c7',
    accentColor: '#a8581d',
    taskbarBgCss: 'linear-gradient(180deg, #9a4f1b 0%, #6e340e 100%)',
    taskbarBorderTopCss: '3px solid #e09f4c',
    taskbarTextColor: '#fff3d1',
    startBtnBgCss: 'linear-gradient(180deg, #68b836 0%, #3e801d 100%)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '2px solid #234d0e',
    startBtnRadiusPx: 6,
    closeBtnBgCss: '#c9382b',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Trebuchet MS', 'DM Sans', sans-serif",
    menuBg: '#fdf0ce',
    menuText: '#431e08',
    menuBorderCss: '3px solid #753915',
    trayBgCss: 'rgba(62, 26, 7, 0.55)',
    iconLabelBg: 'rgba(94, 42, 12, 0.85)',
    iconLabelText: '#fff8db',
  },
  {
    id: 'tf2',
    name: 'Team Fortress 2',
    era: 'Mann Co. · RED vs BLU',
    description: 'Estilo industrial retrô da Mann Co. com tons RED, aço fosco e laranja Australium.',
    desktopColor: '#262320',
    desktopBackgroundCss:
      'radial-gradient(circle at 22% 28%, rgba(184, 56, 59, 0.3) 0%, transparent 48%), radial-gradient(circle at 82% 72%, rgba(88, 133, 162, 0.3) 0%, transparent 48%), linear-gradient(145deg, #2d2925 0%, #1d1b19 60%, #141210 100%)',
    windowBg: '#f5f0e8',
    windowFrameBg: '#d4c7b4',
    windowBorderCss: '2px solid #4a423a',
    windowRadiusPx: 4,
    titlebarCss: 'linear-gradient(90deg, #9e302b 0%, #b8383b 55%, #cf6a32 100%)',
    inactiveTitlebarCss: '#4a443e',
    titleTextColor: '#faf5ed',
    inactiveTitleTextColor: '#e7dfd5',
    accentColor: '#cf6a32',
    taskbarBgCss: 'linear-gradient(180deg, #322d28 0%, #1e1b18 100%)',
    taskbarBorderTopCss: '2px solid #cf6a32',
    taskbarTextColor: '#f5eee2',
    startBtnBgCss: 'linear-gradient(180deg, #cf6a32 0%, #a34717 100%)',
    startBtnTextColor: '#ffffff',
    startBtnBorderCss: '1px solid #f09a65',
    startBtnRadiusPx: 4,
    closeBtnBgCss: '#8c2320',
    closeBtnTextColor: '#ffffff',
    fontFamily: "'Plus Jakarta Sans', 'Trebuchet MS', sans-serif",
    menuBg: '#282420',
    menuText: '#f5efe6',
    menuBorderCss: '2px solid #cf6a32',
    trayBgCss: 'rgba(0, 0, 0, 0.35)',
    iconLabelBg: 'rgba(29, 26, 23, 0.88)',
    iconLabelText: '#f5eee2',
  },
  {
    id: 'genshin',
    name: 'Genshin Impact',
    era: 'Teyvat · Celestia & Ouro Estelar',
    description: 'Céu estrelado de Teyvat, painéis em marfim com filigranas douradas e acento astral.',
    desktopColor: '#1a254d',
    desktopBackgroundCss:
      'radial-gradient(circle at 20% 25%, rgba(253, 224, 141, 0.24) 0%, transparent 42%), radial-gradient(circle at 78% 70%, rgba(96, 165, 250, 0.3) 0%, transparent 50%), radial-gradient(1.5px 1.5px at 18% 35%, rgba(255,255,255,0.8) 50%, transparent 100%), radial-gradient(2px 2px at 72% 22%, rgba(255,244,200,0.9) 50%, transparent 100%), radial-gradient(1.5px 1.5px at 45% 15%, rgba(255,255,255,0.75) 50%, transparent 100%), linear-gradient(160deg, #101733 0%, #1c2c5b 52%, #2c4a86 100%)',
    windowBg: '#fbf8f1',
    windowFrameBg: '#f4efe4',
    windowBorderCss: '2px solid #d3bc8e',
    windowRadiusPx: 12,
    titlebarCss: 'linear-gradient(90deg, #273147 0%, #3a4766 75%, #49597e 100%)',
    inactiveTitlebarCss: '#d8d2c5',
    titleTextColor: '#f7e7c4',
    inactiveTitleTextColor: '#334155',
    accentColor: '#c89b3c',
    taskbarBgCss: 'rgba(24, 30, 48, 0.95)',
    taskbarBorderTopCss: '2px solid #d3bc8e',
    taskbarTextColor: '#f4efe4',
    startBtnBgCss: 'linear-gradient(180deg, #e5cf9e 0%, #c6a463 100%)',
    startBtnTextColor: '#1e2433',
    startBtnBorderCss: '1px solid #fff3d6',
    startBtnRadiusPx: 999,
    closeBtnBgCss: 'rgba(211, 188, 142, 0.22)',
    closeBtnTextColor: '#f7e7c4',
    fontFamily: "'Plus Jakarta Sans', 'DM Sans', sans-serif",
    menuBg: '#f5efe3',
    menuText: '#283042',
    menuBorderCss: '2px solid #c9af7b',
    trayBgCss: 'rgba(211, 188, 142, 0.14)',
    iconLabelBg: 'rgba(24, 31, 52, 0.82)',
    iconLabelText: '#f7e7c4',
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
  'win7',
  'win10',
  'win11',
  'wikidiota',
  'stardew',
  'tf2',
  'genshin',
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
  'win7',
  'win10',
  'win11',
  'wikidiota',
  'stardew',
  'tf2',
  'genshin',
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
    name: 'Temas do Desktop (Windows & Mundos Temáticos)',
    description:
      'Permite ativar temas do Windows (1.0 ao 11), Wikidiota da Wikiomite, Stardew Valley, Team Fortress 2 e Genshin Impact como tema padrão global.',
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
  {
    extensionId: SESSION_BOT_AGENTS_EXTENSION_ID,
    name: 'Bots Agentes de Vigília (Inatividade 5m)',
    description:
      'Bots verificam de minuto em minuto se o usuário logado está com a janela oculta ou inativo por mais de 5 minutos, bloqueando o desktop e exigindo o Google Autenticador.',
    category: 'security',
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


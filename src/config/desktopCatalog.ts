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
import wpSakuraDusk from '../assets/images/wp_sakura_dusk_1797947790912.jpg';
import wpVolcanicEmber from '../assets/images/wp_volcanic_ember_1797947793040.jpg';
import wpNordicFjord from '../assets/images/wp_nordic_fjord_1797947793338.jpg';
import wpCyberNebula from '../assets/images/wp_cyber_nebula_1797947792447.jpg';
import wpGoldenSavanna from '../assets/images/wp_golden_savanna_1797947792817.jpg';
import wpIceGlacier from '../assets/images/wp_ice_glacier_1797947793153.jpg';
import wpCanyonStars from '../assets/images/wp_canyon_stars_1797947924457.jpg';
import wpRainyTokyo from '../assets/images/wp_rainy_tokyo_1797947927189.jpg';
import wpBambooMist from '../assets/images/wp_bamboo_mist_1797947925737.jpg';
import wpMoonlitLake from '../assets/images/wp_moonlit_lake_1797947925889.jpg';
import wpAutumnRidge from '../assets/images/wp_autumn_ridge_1797947927927.jpg';
import wpObsidianGlass from '../assets/images/wp_obsidian_glass_1797947926174.jpg';
import wpMistyLighthouse from '../assets/images/wp_misty_lighthouse_1797948046710.jpg';
import wpLavenderDusk from '../assets/images/wp_lavender_dusk_1797948046453.jpg';
import wpSnowyCabin from '../assets/images/wp_snowy_cabin_1797948046341.jpg';
import wpEmeraldWaterfall from '../assets/images/wp_emerald_waterfall_1797948048639.jpg';
import wpSolarEclipse from '../assets/images/wp_solar_eclipse_1797948047484.jpg';
import wpSatinSilk from '../assets/images/wp_satin_silk_1797948047685.jpg';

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
  patternVariant?:
    | 'topo'
    | 'graphite-wave'
    | 'hex-mesh'
    | 'isometric-grid'
    | 'diagonal-grid'
    | 'radial-sonar'
    | 'micro-plus'
    | 'chevron-weave'
    | 'tri-mesh'
    | 'circuit-trace';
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
    id: 'sakura-dusk',
    label: 'Crepúsculo Sakura',
    description: 'Monte Fuji refletido no lago índigo sob céu rosado e cerejeira.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-rose-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #0f172a 0%, #312e4b 55%, #1e1b2e 100%)',
    imageSrc: wpSakuraDusk,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.14) 55%, rgba(15,23,42,0.36) 100%)',
  },
  {
    id: 'volcanic-ember',
    label: 'Brasa Vulcânica',
    description: 'Falésias de basalto escuro com brilho suave de cobre no horizonte.',
    category: 'photo',
    surfaceClass: 'bg-stone-950',
    gridLineClass: 'hover:bg-orange-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #18181b 0%, #27272a 58%, #0c0a09 100%)',
    imageSrc: wpVolcanicEmber,
    scrimCss:
      'linear-gradient(180deg, rgba(9,9,11,0.30) 0%, rgba(9,9,11,0.16) 52%, rgba(9,9,11,0.42) 100%)',
  },
  {
    id: 'nordic-fjord',
    label: 'Fiorde Nórdico',
    description: 'Águas glaciais em petróleo profundo entre picos enevoados.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-cyan-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #334155 0%, #164e63 58%, #0f172a 100%)',
    imageSrc: wpNordicFjord,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.30) 0%, rgba(15,23,42,0.18) 52%, rgba(15,23,42,0.40) 100%)',
  },
  {
    id: 'cyber-nebula',
    label: 'Nebulosa Cósmica',
    description: 'Poeira estelar discreta em índigo profundo e violeta ardósia.',
    category: 'photo',
    surfaceClass: 'bg-[#05070e]',
    gridLineClass: 'hover:bg-indigo-300/15 border-white/5',
    backgroundCss:
      'radial-gradient(circle at 75% 70%, #1e1b4b 0%, #090d1a 55%, #020308 100%)',
    imageSrc: wpCyberNebula,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.18) 0%, rgba(2,6,23,0.08) 55%, rgba(2,6,23,0.30) 100%)',
  },
  {
    id: 'golden-savanna',
    label: 'Savana ao Anoitecer',
    description: 'Silhueta de acácia sob céu noturno com transição âmbar suave.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-amber-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #0f172a 0%, #334155 58%, #451a03 100%)',
    imageSrc: wpGoldenSavanna,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.24) 0%, rgba(2,6,23,0.14) 55%, rgba(12,10,9,0.38) 100%)',
  },
  {
    id: 'ice-glacier',
    label: 'Geleira Ártica',
    description: 'Cristas de gelo translúcido em safira sob crepúsculo polar.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-sky-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #1e3a5f 0%, #1e293b 55%, #020617 100%)',
    imageSrc: wpIceGlacier,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.28) 0%, rgba(2,6,23,0.16) 52%, rgba(2,6,23,0.40) 100%)',
  },
  {
    id: 'canyon-stars',
    label: 'Cânion Estelar',
    description: 'Silhueta de cânion desértico sob céu noturno e Via Láctea sutil.',
    category: 'photo',
    surfaceClass: 'bg-[#090d1a]',
    gridLineClass: 'hover:bg-indigo-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #0b1124 0%, #1f1b2e 58%, #1c1311 100%)',
    imageSrc: wpCanyonStars,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.22) 0%, rgba(2,6,23,0.10) 55%, rgba(12,10,9,0.34) 100%)',
  },
  {
    id: 'rainy-tokyo',
    label: 'Chuva na Metrópole',
    description: 'Janela chuvosa com luzes urbanas desfocadas em ardósia e âmbar.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-cyan-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #1e293b 0%, #0f172a 60%, #020617 100%)',
    imageSrc: wpRainyTokyo,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.28) 0%, rgba(2,6,23,0.16) 55%, rgba(2,6,23,0.40) 100%)',
  },
  {
    id: 'bamboo-mist',
    label: 'Bosque de Bambu',
    description: 'Bambuzal esmeralda imerso em neblina calma de amanhecer.',
    category: 'photo',
    surfaceClass: 'bg-[#0b1f1a]',
    gridLineClass: 'hover:bg-emerald-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #1f332c 0%, #0d261e 60%, #051410 100%)',
    imageSrc: wpBambooMist,
    scrimCss:
      'linear-gradient(180deg, rgba(2,18,14,0.32) 0%, rgba(2,18,14,0.18) 55%, rgba(2,18,14,0.38) 100%)',
  },
  {
    id: 'moonlit-lake',
    label: 'Lago ao Luar',
    description: 'Lago alpino espelhado refletindo lua crescente e pinheiros noturnos.',
    category: 'photo',
    surfaceClass: 'bg-[#080f1e]',
    gridLineClass: 'hover:bg-slate-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #0b1528 0%, #1e293b 58%, #020617 100%)',
    imageSrc: wpMoonlitLake,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.24) 0%, rgba(2,6,23,0.12) 55%, rgba(2,6,23,0.36) 100%)',
  },
  {
    id: 'autumn-ridge',
    label: 'Serra de Outono',
    description: 'Cordilheiras em névoa com folhagem borgonha e cobre suave.',
    category: 'photo',
    surfaceClass: 'bg-slate-950',
    gridLineClass: 'hover:bg-amber-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #273449 0%, #3b2626 60%, #141115 100%)',
    imageSrc: wpAutumnRidge,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.24) 0%, rgba(15,23,42,0.14) 55%, rgba(12,10,9,0.38) 100%)',
  },
  {
    id: 'obsidian-glass',
    label: 'Vidro Obsidiana',
    description: 'Ondas translúcidas 3D escuras com reflexo sutil em esmeralda e prata.',
    category: 'photo',
    surfaceClass: 'bg-[#0b0e11]',
    gridLineClass: 'hover:bg-teal-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(145deg, #111618 0%, #0b1414 55%, #07090b 100%)',
    imageSrc: wpObsidianGlass,
    scrimCss:
      'linear-gradient(180deg, rgba(7,9,11,0.18) 0%, rgba(7,9,11,0.08) 55%, rgba(7,9,11,0.30) 100%)',
  },
  {
    id: 'misty-lighthouse',
    label: 'Farol na Neblina',
    description: 'Silhueta solitária de farol em falésia escura sobre mar sereno.',
    category: 'photo',
    surfaceClass: 'bg-slate-900',
    gridLineClass: 'hover:bg-sky-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #334155 0%, #1e293b 58%, #0f172a 100%)',
    imageSrc: wpMistyLighthouse,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.16) 55%, rgba(15,23,42,0.40) 100%)',
  },
  {
    id: 'lavender-dusk',
    label: 'Colinas de Lavanda',
    description: 'Ondulações suaves em violeta crepuscular sob céu índigo.',
    category: 'photo',
    surfaceClass: 'bg-[#171728]',
    gridLineClass: 'hover:bg-purple-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #1e293b 0%, #312e4b 58%, #1a1626 100%)',
    imageSrc: wpLavenderDusk,
    scrimCss:
      'linear-gradient(180deg, rgba(15,23,42,0.24) 0%, rgba(15,23,42,0.12) 55%, rgba(15,12,24,0.36) 100%)',
  },
  {
    id: 'snowy-cabin',
    label: 'Cabana na Neve',
    description: 'Refúgio iluminado em pinheiral nevado sob hora azul nórdica.',
    category: 'photo',
    surfaceClass: 'bg-[#091224]',
    gridLineClass: 'hover:bg-sky-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #0b1930 0%, #1e293b 58%, #0f172a 100%)',
    imageSrc: wpSnowyCabin,
    scrimCss:
      'linear-gradient(180deg, rgba(2,6,23,0.24) 0%, rgba(2,6,23,0.12) 55%, rgba(2,6,23,0.36) 100%)',
  },
  {
    id: 'emerald-waterfall',
    label: 'Cascata Esmeralda',
    description: 'Queda d’água em longa exposição entre musgo escuro e neblina.',
    category: 'photo',
    surfaceClass: 'bg-[#091813]',
    gridLineClass: 'hover:bg-emerald-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(180deg, #132922 0%, #0a1f18 58%, #05110d 100%)',
    imageSrc: wpEmeraldWaterfall,
    scrimCss:
      'linear-gradient(180deg, rgba(4,16,12,0.26) 0%, rgba(4,16,12,0.14) 55%, rgba(4,16,12,0.38) 100%)',
  },
  {
    id: 'solar-eclipse',
    label: 'Eclipse Solar',
    description: 'Coroa estelar prateada sutil em espaço profundo minimalista.',
    category: 'photo',
    surfaceClass: 'bg-[#06080c]',
    gridLineClass: 'hover:bg-slate-200/15 border-white/5',
    backgroundCss:
      'radial-gradient(circle at 70% 38%, #1e293b 0%, #07090e 42%, #030406 100%)',
    imageSrc: wpSolarEclipse,
    scrimCss:
      'linear-gradient(180deg, rgba(3,4,6,0.16) 0%, rgba(3,4,6,0.08) 55%, rgba(3,4,6,0.28) 100%)',
  },
  {
    id: 'satin-silk',
    label: 'Seda Meia-Noite',
    description: 'Dobras foscas em azul-noite e ameixa com luz suave lateral.',
    category: 'photo',
    surfaceClass: 'bg-[#12151f]',
    gridLineClass: 'hover:bg-indigo-200/15 border-white/5',
    backgroundCss:
      'linear-gradient(140deg, #141926 0%, #241e2e 55%, #0d0f16 100%)',
    imageSrc: wpSatinSilk,
    scrimCss:
      'linear-gradient(180deg, rgba(13,15,22,0.16) 0%, rgba(13,15,22,0.08) 55%, rgba(13,15,22,0.28) 100%)',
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
    id: 'crimson-velvet',
    label: 'Veludo Carmim',
    description: 'Borgonha profundo, ameixa escura e luz quente sutil.',
    category: 'gradient',
    surfaceClass: 'bg-[#1a0a12]',
    gridLineClass: 'hover:bg-rose-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 75% 58% at 20% 22%, rgba(190, 24, 93, 0.26), transparent 62%), radial-gradient(ellipse 68% 55% at 82% 84%, rgba(127, 29, 29, 0.34), transparent 64%), linear-gradient(140deg, #160912 0%, #27101b 52%, #11090f 100%)',
  },
  {
    id: 'indigo-horizon',
    label: 'Horizonte Índigo',
    description: 'Degradê atmosférico em índigo real, violeta e prata fria.',
    category: 'gradient',
    surfaceClass: 'bg-[#0e1026]',
    gridLineClass: 'hover:bg-indigo-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 80% 56% at 78% 20%, rgba(99, 102, 241, 0.28), transparent 62%), radial-gradient(ellipse 70% 55% at 18% 82%, rgba(56, 189, 248, 0.16), transparent 65%), linear-gradient(145deg, #0b0e20 0%, #1a1b3d 52%, #0d1326 100%)',
  },
  {
    id: 'forest-moss',
    label: 'Musgo Boreal',
    description: 'Verde-oliva profundo, pinho e sombra serena de floresta.',
    category: 'gradient',
    surfaceClass: 'bg-[#0d1813]',
    gridLineClass: 'hover:bg-lime-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 78% 58% at 28% 18%, rgba(101, 163, 13, 0.18), transparent 62%), radial-gradient(ellipse 70% 55% at 76% 80%, rgba(16, 185, 129, 0.16), transparent 64%), linear-gradient(150deg, #09140f 0%, #18291f 52%, #0a120d 100%)',
  },
  {
    id: 'amber-eclipse',
    label: 'Eclipse Âmbar',
    description: 'Bronze quente e café escuro fundidos em obsidiana fosca.',
    category: 'gradient',
    surfaceClass: 'bg-[#17110d]',
    gridLineClass: 'hover:bg-amber-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 72% 54% at 72% 24%, rgba(245, 158, 11, 0.24), transparent 62%), radial-gradient(ellipse 68% 58% at 18% 82%, rgba(120, 53, 15, 0.34), transparent 66%), linear-gradient(145deg, #0e0c0b 0%, #231812 52%, #110d0b 100%)',
  },
  {
    id: 'arctic-violet',
    label: 'Violeta Ártico',
    description: 'Lavanda fria, ardósia azulada e ameixa suave para foco calmo.',
    category: 'gradient',
    surfaceClass: 'bg-[#121020]',
    gridLineClass: 'hover:bg-purple-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 76% 56% at 24% 20%, rgba(167, 139, 250, 0.22), transparent 64%), radial-gradient(ellipse 70% 54% at 80% 78%, rgba(56, 189, 248, 0.14), transparent 64%), linear-gradient(150deg, #0e0f1f 0%, #1d1936 52%, #0c1020 100%)',
  },
  {
    id: 'deep-copper',
    label: 'Cobre Profundo',
    description: 'Terracota escura, carvão defumado e reflexo cobre-rosado.',
    category: 'gradient',
    surfaceClass: 'bg-[#191112]',
    gridLineClass: 'hover:bg-orange-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 76% 56% at 78% 18%, rgba(234, 88, 12, 0.22), transparent 62%), radial-gradient(ellipse 70% 56% at 22% 84%, rgba(159, 18, 57, 0.24), transparent 64%), linear-gradient(145deg, #130c0c 0%, #261614 52%, #0f0a0b 100%)',
  },
  {
    id: 'teal-aurora',
    label: 'Aurora Turquesa',
    description: 'Ciano marinho, turquesa profundo e ardósia noturna.',
    category: 'gradient',
    surfaceClass: 'bg-[#07191f]',
    gridLineClass: 'hover:bg-teal-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 78% 58% at 20% 24%, rgba(45, 212, 191, 0.24), transparent 62%), radial-gradient(ellipse 72% 56% at 82% 78%, rgba(14, 116, 144, 0.30), transparent 65%), linear-gradient(145deg, #04151c 0%, #0b2a33 52%, #06131a 100%)',
  },
  {
    id: 'rose-dusk',
    label: 'Crepúsculo Rosé',
    description: 'Rosa queimado, ameixa acetinada e azul meia-noite.',
    category: 'gradient',
    surfaceClass: 'bg-[#1a111f]',
    gridLineClass: 'hover:bg-pink-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 76% 56% at 78% 22%, rgba(244, 114, 182, 0.20), transparent 62%), radial-gradient(ellipse 70% 58% at 20% 80%, rgba(55, 48, 163, 0.28), transparent 65%), linear-gradient(150deg, #0f1021 0%, #28172b 54%, #120d1a 100%)',
  },
  {
    id: 'charcoal-gold',
    label: 'Carvão & Ouro',
    description: 'Grafite fosco com brilho discreto de ocre dourado e âmbar.',
    category: 'gradient',
    surfaceClass: 'bg-[#141310]',
    gridLineClass: 'hover:bg-yellow-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 70% 52% at 74% 18%, rgba(202, 138, 4, 0.20), transparent 62%), radial-gradient(ellipse 68% 58% at 22% 84%, rgba(63, 63, 70, 0.34), transparent 66%), linear-gradient(145deg, #111110 0%, #1f1d18 54%, #0b0b0a 100%)',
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
  {
    id: 'hex-mesh',
    label: 'Malha Hexagonal',
    description: 'Colmeia vetorial sutil em petróleo escuro e aço escovado.',
    category: 'pattern',
    surfaceClass: 'bg-[#0b161b]',
    gridLineClass: 'hover:bg-teal-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 75% 58% at 50% 15%, rgba(20, 184, 166, 0.14), transparent 70%), linear-gradient(150deg, #0a171c 0%, #0f2027 55%, #070f13 100%)',
    patternVariant: 'hex-mesh',
  },
  {
    id: 'isometric-grid',
    label: 'Grade Isométrica',
    description: 'Malha tridimensional de losangos em azul-índigo discreto.',
    category: 'pattern',
    surfaceClass: 'bg-[#0c1120]',
    gridLineClass: 'hover:bg-indigo-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 78% 60% at 75% 18%, rgba(99, 102, 241, 0.16), transparent 68%), linear-gradient(145deg, #0b1020 0%, #141c33 55%, #080c17 100%)',
    patternVariant: 'isometric-grid',
  },
  {
    id: 'carbon-weave',
    label: 'Trama de Carbono',
    description: 'Textura diagonal fosca inspirada em fibra de carbono.',
    category: 'pattern',
    surfaceClass: 'bg-[#111317]',
    gridLineClass: 'hover:bg-white/10 border-white/5',
    backgroundCss:
      'linear-gradient(27deg, rgba(255,255,255,0.03) 5px, transparent 5px) 0 5px, linear-gradient(207deg, rgba(255,255,255,0.03) 5px, transparent 5px) 10px 0, linear-gradient(27deg, rgba(0,0,0,0.28) 5px, transparent 5px) 0 10px, linear-gradient(207deg, rgba(0,0,0,0.28) 5px, transparent 5px) 10px 5px, linear-gradient(135deg, #1b1e24 0%, #111318 58%, #0a0c10 100%)',
    backgroundSize: '20px 20px, 20px 20px, 20px 20px, 20px 20px, 100% 100%',
  },
  {
    id: 'diagonal-grid',
    label: 'Malha Diagonal',
    description: 'Trama geométrica cruzada em 45° sobre grafite azulado.',
    category: 'pattern',
    surfaceClass: 'bg-[#0c121b]',
    gridLineClass: 'hover:bg-sky-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 72% 54% at 25% 20%, rgba(56, 189, 248, 0.14), transparent 68%), linear-gradient(145deg, #0b121c 0%, #141e2e 55%, #090e17 100%)',
    patternVariant: 'diagonal-grid',
  },
  {
    id: 'radial-sonar',
    label: 'Anéis de Radar',
    description: 'Arcos concêntricos minimalistas em ciano escuro e ardósia.',
    category: 'pattern',
    surfaceClass: 'bg-[#07131a]',
    gridLineClass: 'hover:bg-cyan-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(circle at 82% 18%, rgba(34, 211, 238, 0.14), transparent 58%), linear-gradient(155deg, #06131a 0%, #0d212b 58%, #050d12 100%)',
    patternVariant: 'radial-sonar',
  },
  {
    id: 'micro-plus',
    label: 'Matriz em Cruz',
    description: 'Grade técnica de pequenos sinais de precisão sobre carvão.',
    category: 'pattern',
    surfaceClass: 'bg-[#101216]',
    gridLineClass: 'hover:bg-emerald-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 70% 56% at 50% 0%, rgba(52, 211, 153, 0.11), transparent 70%), linear-gradient(180deg, #13161b 0%, #0b0d11 100%)',
    patternVariant: 'micro-plus',
  },
  {
    id: 'chevron-weave',
    label: 'Ondas Chevron',
    description: 'Linhas em zigue-zague sutis inspiradas em arquitetura moderna.',
    category: 'pattern',
    surfaceClass: 'bg-[#0f131b]',
    gridLineClass: 'hover:bg-slate-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 76% 56% at 25% 18%, rgba(148, 163, 184, 0.14), transparent 68%), linear-gradient(145deg, #0d121a 0%, #17202e 54%, #090d14 100%)',
    patternVariant: 'chevron-weave',
  },
  {
    id: 'tri-mesh',
    label: 'Triangulação Suave',
    description: 'Malha geométrica triangular discreta sobre azul profundo.',
    category: 'pattern',
    surfaceClass: 'bg-[#0b1320]',
    gridLineClass: 'hover:bg-sky-200/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 75% 58% at 78% 20%, rgba(59, 130, 246, 0.15), transparent 68%), linear-gradient(150deg, #09111f 0%, #122038 55%, #070d17 100%)',
    patternVariant: 'tri-mesh',
  },
  {
    id: 'circuit-trace',
    label: 'Trilhas de Circuito',
    description: 'Geometria sutil de placa lógica em verde-esmeralda escuro.',
    category: 'pattern',
    surfaceClass: 'bg-[#081513]',
    gridLineClass: 'hover:bg-emerald-300/10 border-white/5',
    backgroundCss:
      'radial-gradient(ellipse 74% 56% at 50% 15%, rgba(16, 185, 129, 0.13), transparent 70%), linear-gradient(155deg, #061311 0%, #0d221d 55%, #050d0b 100%)',
    patternVariant: 'circuit-trace',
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
    name: 'LibreOffice Writer (Texto)',
    url: 'internal://tab/word',
    iconKey: 'word-doc',
    menuTarget: 'menu_iniciar',
    description: 'Editor de texto estilo LibreOffice Writer com tabelas, régua, estilos e exportação JSON/DOC/HTML/MD/TXT',
  },
  {
    id: 'internal-calc-app',
    name: 'LibreOffice Calc (Planilha)',
    url: 'internal://tab/calc',
    iconKey: 'calc-sheet',
    menuTarget: 'menu_iniciar',
    description: 'Planilhas multi-aba com fórmulas (SUM/SOMA, AVERAGE/MEDIA, IF/SE), gráficos e exportação CSV/JSON',
  },
  {
    id: 'internal-impress-app',
    name: 'LibreOffice Impress (Slides)',
    url: 'internal://tab/impress',
    iconKey: 'impress-slides',
    menuTarget: 'menu_iniciar',
    description: 'Apresentações de slides com temas, notas do apresentador e modo tela cheia',
  },
  {
    id: 'internal-draw-app',
    name: 'LibreOffice Draw (Vetor)',
    url: 'internal://tab/draw',
    iconKey: 'draw-vector',
    menuTarget: 'menu_iniciar',
    description: 'Editor vetorial e de fluxogramas SVG com formas, setas, grade e exportação SVG/JSON',
  },
  {
    id: 'internal-math-app',
    name: 'LibreOffice Math (Fórmulas)',
    url: 'internal://tab/math',
    iconKey: 'math-formula',
    menuTarget: 'menu_iniciar',
    description: 'Compositor de fórmulas matemáticas com biblioteca de símbolos e exportação .tex',
  },
  {
    id: 'internal-paint-editor',
    name: 'Editor de Imagem (GIMP)',
    url: 'internal://tab/paint',
    iconKey: 'paint-palette',
    menuTarget: 'menu_iniciar',
    description: 'Editor de imagem estilo GIMP com camadas, filtros e exportação JSON, PNG, JPG, WebP e GIF',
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
    name: 'LibreOffice Writer (Texto)',
    url: 'internal://tab/word',
    iconKey: 'word-doc',
    menuTarget: 'ferramentas',
    description: 'Processador de texto estilo LibreOffice Writer com exportação JSON, DOC, HTML, MD e TXT',
  },
  {
    id: 'internal-calc-tools',
    name: 'LibreOffice Calc (Planilha)',
    url: 'internal://tab/calc',
    iconKey: 'calc-sheet',
    menuTarget: 'ferramentas',
    description: 'Planilhas multi-aba com fórmulas, gráficos e exportação CSV/JSON',
  },
  {
    id: 'internal-impress-tools',
    name: 'LibreOffice Impress (Slides)',
    url: 'internal://tab/impress',
    iconKey: 'impress-slides',
    menuTarget: 'ferramentas',
    description: 'Editor de apresentações de slides com temas e modo tela cheia',
  },
  {
    id: 'internal-draw-tools',
    name: 'LibreOffice Draw (Vetor)',
    url: 'internal://tab/draw',
    iconKey: 'draw-vector',
    menuTarget: 'ferramentas',
    description: 'Editor de desenho vetorial e fluxogramas com exportação SVG/JSON',
  },
  {
    id: 'internal-math-tools',
    name: 'LibreOffice Math (Fórmulas)',
    url: 'internal://tab/math',
    iconKey: 'math-formula',
    menuTarget: 'ferramentas',
    description: 'Editor de fórmulas matemáticas com símbolos e exportação .tex',
  },
  {
    id: 'internal-paint-tools',
    name: 'Editor de Imagem (GIMP)',
    url: 'internal://tab/paint',
    iconKey: 'paint-palette',
    menuTarget: 'ferramentas',
    description: 'Editor de imagem estilo GIMP com camadas, filtros e exportação PNG/JPG/WebP/GIF/JSON',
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
      tab === 'calc' ||
      tab === 'impress' ||
      tab === 'draw' ||
      tab === 'math' ||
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

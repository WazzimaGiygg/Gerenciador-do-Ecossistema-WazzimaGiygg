import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SiteThemeId } from '../types';
import { getSiteThemeDefinition, SiteThemeDefinition } from '../utils/siteExtensions';

export interface ThemeIntroOverlayProps {
  themeId: SiteThemeId;
  onComplete: () => void;
}

const INTRO_HOLD_MS = 1950;
const INTRO_REDUCED_HOLD_MS = 380;
const INTRO_EXIT_MS = 340;

function ClassicFourPaneFlag({ size = 56 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-md"
    >
      {/* Trailing retro squares */}
      <rect x="4" y="16" width="5" height="5" fill="#ef4444" opacity="0.7" />
      <rect x="11" y="14" width="6" height="6" fill="#22c55e" opacity="0.85" />
      <rect x="5" y="29" width="5" height="5" fill="#3b82f6" opacity="0.7" />
      <rect x="11" y="38" width="6" height="6" fill="#eab308" opacity="0.85" />
      {/* Main waving 4-pane window */}
      <path
        d="M20 14C26 11 32 12 37 15L35 30C30 28 24 27 18 29L20 14Z"
        fill="#ef4444"
        stroke="#111827"
        strokeWidth="1.6"
      />
      <path
        d="M40 16C46 18 51 17 56 14L54 29C49 32 44 33 38 30L40 16Z"
        fill="#22c55e"
        stroke="#111827"
        strokeWidth="1.6"
      />
      <path
        d="M17 32C23 30 29 31 34 33L32 49C27 46 21 45 15 48L17 32Z"
        fill="#3b82f6"
        stroke="#111827"
        strokeWidth="1.6"
      />
      <path
        d="M37 33C43 35 48 34 53 32L51 47C46 50 41 51 35 49L37 33Z"
        fill="#eab308"
        stroke="#111827"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function ModernFourSquareLogo({
  color = '#60cdff',
  tilted = false,
  size = 56,
}: {
  color?: string;
  tilted?: boolean;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={tilted ? { transform: 'perspective(180px) rotateY(-14deg)' } : undefined}
      className="shrink-0"
    >
      <rect x="8" y="8" width="22" height="22" fill={color} />
      <rect x="34" y="8" width="22" height="22" fill={color} />
      <rect x="8" y="34" width="22" height="22" fill={color} />
      <rect x="34" y="34" width="22" height="22" fill={color} />
    </svg>
  );
}

function renderThemeBootScene(theme: SiteThemeDefinition) {
  switch (theme.id) {
    case 'win1':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 select-none"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="theme-intro-win1-scan w-full max-w-md bg-white border-2 border-black shadow-[6px_6px_0px_#000000]">
            <div className="bg-[#0000aa] text-white px-3 py-1.5 flex items-center justify-between text-xs font-bold border-b-2 border-black">
              <span>MS-DOS Executive · Windows 1.0</span>
              <span>1985</span>
            </div>
            <div className="p-6 flex flex-col items-center text-center gap-4 text-black">
              <div className="grid grid-cols-2 gap-1 p-1 border-2 border-black bg-[#008080]">
                <span className="w-6 h-6 bg-[#0000aa] block border border-black" />
                <span className="w-6 h-6 bg-white block border border-black" />
                <span className="w-6 h-6 bg-white block border border-black" />
                <span className="w-6 h-6 bg-[#0000aa] block border border-black" />
              </div>
              <div className="space-y-1">
                <p className="text-lg font-bold tracking-tight text-black">
                  Microsoft Windows 1.0
                </p>
                <p className="text-xs text-black/80">
                  WazzimaGiygg Shell · Carregando ambiente...
                </p>
              </div>
              <div className="w-full h-4 border-2 border-black bg-white p-0.5">
                <div className="theme-intro-linear-fill w-full h-full bg-[#0000aa]" />
              </div>
            </div>
          </div>
        </div>
      );

    case 'win31':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 select-none"
          style={{
            background: 'linear-gradient(180deg, #008080 0%, #005c5c 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="theme-intro-core-scale w-full max-w-md bg-[#c0c0c0] border-2 border-black shadow-[5px_5px_0px_rgba(0,0,0,0.45)]">
            <div className="bg-[#000080] text-white px-3 py-1.5 flex items-center justify-between text-xs font-bold border-b-2 border-black">
              <span>Program Manager</span>
              <span>Windows 3.1</span>
            </div>
            <div className="p-6 bg-white m-1.5 border border-[#808080] flex flex-col items-center text-center gap-4 text-black">
              <ClassicFourPaneFlag size={56} />
              <div className="space-y-1">
                <p className="text-xl font-bold tracking-tight text-[#000080]">
                  Windows 3.1
                </p>
                <p className="text-xs text-slate-700">
                  Iniciando Program Manager · WazzimaGiygg
                </p>
              </div>
              <div className="w-full h-3.5 bg-[#c0c0c0] border border-black p-0.5 overflow-hidden">
                <div className="theme-intro-linear-fill w-full h-full bg-[#000080]" />
              </div>
            </div>
          </div>
        </div>
      );

    case 'win95':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-between overflow-hidden select-none"
          style={{
            background:
              'radial-gradient(ellipse 90% 60% at 50% 42%, #b9e2f5 0%, #7ec3e6 38%, #008080 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="theme-intro-flag-float flex flex-col items-center gap-4 bg-[#c0c0c0]/95 border-2 border-white shadow-[inset_-2px_-2px_0px_#808080,6px_6px_0px_rgba(0,0,0,0.28)] px-8 py-7 max-w-md">
              <ClassicFourPaneFlag size={68} />
              <div className="space-y-1 text-slate-900">
                <p className="text-2xl font-black tracking-tight">
                  Windows <span className="text-[#000080]">95</span>
                </p>
                <p className="text-xs font-medium text-slate-700">
                  Iniciando WazzimaGiygg Desktop Clássico...
                </p>
              </div>
            </div>
          </div>
          <div className="w-full h-3 bg-[#808080] border-t-2 border-white overflow-hidden relative">
            <div
              className="theme-intro-bottom-sweep h-full w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, #000080 40%, #38bdf8 75%, transparent 100%)',
              }}
            />
          </div>
        </div>
      );

    case 'win98':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-between overflow-hidden select-none"
          style={{
            background:
              'radial-gradient(ellipse 85% 65% at 50% 42%, #dbeafe 0%, #7dd3fc 36%, #006c75 76%, #004e58 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="theme-intro-flag-float flex flex-col items-center gap-4 px-8 py-7 bg-white/85 backdrop-blur-sm border-2 border-[#ece9d8] shadow-[4px_4px_18px_rgba(0,0,0,0.28)] max-w-md">
              <ClassicFourPaneFlag size={72} />
              <div className="space-y-1">
                <p className="text-2xl font-black tracking-tight text-[#000080]">
                  Windows <span className="text-[#1084d0]">98</span>
                </p>
                <p className="text-xs font-semibold text-slate-700">
                  Plus! Gradiente · Preparando área de trabalho...
                </p>
              </div>
            </div>
          </div>
          <div className="w-full h-3 bg-[#d4d0c8] border-t-2 border-white overflow-hidden relative">
            <div
              className="theme-intro-bottom-sweep h-full w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, #1084d0 35%, #60a5fa 65%, transparent 100%)',
              }}
            />
          </div>
        </div>
      );

    case 'winme':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-between overflow-hidden select-none"
          style={{
            background:
              'linear-gradient(165deg, #ffffff 0%, #e7eef7 48%, #3a6ea5 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="theme-intro-flag-float flex flex-col items-center gap-4 px-8 py-7 bg-[#f8fafc] border-2 border-[#a6caf0] rounded-sm shadow-xl max-w-md">
              <ClassicFourPaneFlag size={68} />
              <div className="space-y-1">
                <p className="text-2xl font-black tracking-tight text-[#0a246a]">
                  Windows <span className="text-[#3a6ea5]">Me</span>
                </p>
                <p className="text-xs font-medium text-slate-600">
                  Millennium Edition · WazzimaGiygg Portal
                </p>
              </div>
              <div className="w-60 h-1.5 bg-[#d4d0c8] overflow-hidden rounded-full">
                <div
                  className="theme-intro-linear-fill w-full h-full"
                  style={{
                    background: 'linear-gradient(90deg, #0a246a 0%, #3a6ea5 55%, #a6caf0 100%)',
                  }}
                />
              </div>
            </div>
          </div>
          <div
            className="w-full h-2.5 overflow-hidden relative"
            style={{ background: 'linear-gradient(90deg, #0a246a 0%, #3a6ea5 55%, #a6caf0 100%)' }}
          >
            <div className="theme-intro-bottom-sweep h-full w-1/4 bg-white/75" />
          </div>
        </div>
      );

    case 'winxp':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 bg-black text-white select-none"
          style={{ fontFamily: theme.fontFamily }}
        >
          <div className="theme-intro-core-scale flex flex-col items-center gap-7 max-w-sm w-full text-center">
            <div className="flex flex-col items-center gap-3">
              <ClassicFourPaneFlag size={76} />
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight text-white">
                  Windows
                </span>
                <span className="text-xl font-black text-[#f97316] -translate-y-2">
                  XP
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Luna Azul · Iniciando WazzimaGiygg
              </p>
            </div>

            {/* Iconic 3-block XP boot track */}
            <div className="w-52 h-4 rounded border border-slate-500 bg-black p-[2px] overflow-hidden relative">
              <div className="theme-intro-xp-marquee flex items-center gap-1 h-full w-14">
                <span className="flex-1 h-full rounded-[1px] bg-gradient-to-b from-[#7bb3ff] via-[#2b6be6] to-[#1a4bb8]" />
                <span className="flex-1 h-full rounded-[1px] bg-gradient-to-b from-[#7bb3ff] via-[#2b6be6] to-[#1a4bb8]" />
                <span className="flex-1 h-full rounded-[1px] bg-gradient-to-b from-[#7bb3ff] via-[#2b6be6] to-[#1a4bb8]" />
              </div>
            </div>
          </div>
        </div>
      );

    case 'win7':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 text-white overflow-hidden select-none"
          style={{
            background:
              'radial-gradient(circle at 50% 46%, #0c3570 0%, #051126 52%, #02060f 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full blur-xl opacity-65 bg-[#38bdf8]"
              />
              <div className="relative grid grid-cols-2 gap-1.5 w-16 h-16">
                <span className="theme-intro-win7-orb-a rounded-tl-lg rounded-br-sm bg-gradient-to-br from-[#ff7a5c] to-[#dc2626] shadow-[0_0_16px_rgba(239,68,68,0.85)]" />
                <span className="theme-intro-win7-orb-b rounded-tr-lg rounded-bl-sm bg-gradient-to-br from-[#86efac] to-[#16a34a] shadow-[0_0_16px_rgba(34,197,94,0.85)]" />
                <span className="theme-intro-win7-orb-c rounded-bl-lg rounded-tr-sm bg-gradient-to-br from-[#7dd3fc] to-[#0284c7] shadow-[0_0_16px_rgba(56,189,248,0.85)]" />
                <span className="theme-intro-win7-orb-d rounded-br-lg rounded-tl-sm bg-gradient-to-br from-[#fde047] to-[#ca8a04] shadow-[0_0_16px_rgba(250,204,21,0.85)]" />
              </div>
            </div>
            <div className="theme-intro-core-scale space-y-1">
              <p className="text-xl font-semibold tracking-wide text-white">
                Iniciando o Windows 7
              </p>
              <p className="text-xs text-sky-200/80">
                Aero Glass · WazzimaGiygg Desktop
              </p>
            </div>
          </div>
        </div>
      );

    case 'win10':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 text-white select-none"
          style={{
            background: '#000814',
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="theme-intro-core-scale flex flex-col items-center gap-9 text-center">
            <ModernFourSquareLogo color="#0078d7" tilted size={68} />
            <div className="flex flex-col items-center gap-4">
              {/* 5-dot orbiting Fluent ring */}
              <div className="relative w-9 h-9 theme-intro-orbit-spin" aria-hidden="true">
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white" />
                <span className="absolute top-[5px] right-[5px] w-1.5 h-1.5 rounded-full bg-white/85" />
                <span className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/65" />
                <span className="absolute bottom-[5px] right-[5px] w-1.5 h-1.5 rounded-full bg-white/45" />
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white/25" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-white">Windows 10 · Fluent Design</p>
                <p className="text-xs text-slate-400">Preparando área de trabalho</p>
              </div>
            </div>
          </div>
        </div>
      );

    case 'win11':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 text-white overflow-hidden select-none"
          style={{
            background: 'linear-gradient(155deg, #040c1d 0%, #091d42 100%)',
            fontFamily: theme.fontFamily,
          }}
        >
          <div
            aria-hidden="true"
            className="theme-intro-win11-bloom absolute w-96 h-96 rounded-full blur-3xl pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(96, 165, 250, 0.52) 0%, rgba(37, 99, 235, 0.22) 55%, transparent 75%)',
            }}
          />
          <div className="theme-intro-core-scale relative flex flex-col items-center gap-8 text-center">
            <ModernFourSquareLogo color="#60cdff" size={64} />
            <div className="flex flex-col items-center gap-3">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-full border-2 border-white/20 border-t-[#60cdff] theme-intro-orbit-spin"
              />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-white">Windows 11 · Mica &amp; Bloom</p>
                <p className="text-xs text-sky-200/75">Carregando experiência WazzimaGiygg</p>
              </div>
            </div>
          </div>
        </div>
      );

    case 'wikidiota':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden select-none"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          <div
            aria-hidden="true"
            className="w-full h-6 absolute top-0 left-0 border-b-2 border-zinc-900"
            style={{ background: theme.titlebarCss }}
          />
          <div className="theme-intro-core-scale relative max-w-md w-full bg-[#fffdf6] border-2 border-zinc-900 shadow-[8px_8px_0px_#18181b] p-6 text-zinc-900">
            <div
              className="mb-4 px-3 py-1.5 border-2 border-zinc-900 font-black text-xs uppercase tracking-wider flex items-center justify-between"
              style={{ background: theme.titlebarCss }}
            >
              <span>Edição Caótica #404</span>
              <span>PARÓDIA</span>
            </div>

            <div className="space-y-2 text-center py-2">
              <h2 className="text-2xl font-black tracking-tight text-zinc-900">
                Wikidiota da Wikiomite
              </h2>
              <p className="text-xs text-zinc-700">
                Enciclopédia Satírica · Compilando notas duvidosas e café...
              </p>
            </div>

            <div className="mt-4 w-full h-3.5 border-2 border-zinc-900 bg-white overflow-hidden">
              <div className="theme-intro-linear-fill w-full h-full bg-red-600" />
            </div>

            <div className="theme-intro-comic-stamp absolute -top-3 -right-3 bg-red-600 text-yellow-200 border-2 border-zinc-900 px-3 py-1 text-[11px] font-black tracking-wider uppercase shadow-[3px_3px_0px_#18181b]">
              100% Verídico*
            </div>
          </div>
        </div>
      );

    case 'stardew':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden select-none"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          {/* Floating pixel clouds */}
          <div
            aria-hidden="true"
            className="theme-intro-stardew-cloud absolute top-14 left-12 w-24 h-7 bg-white/85 rounded-sm shadow-[10px_-8px_0_rgba(255,255,255,0.85)]"
          />
          <div
            aria-hidden="true"
            className="theme-intro-stardew-cloud absolute top-24 right-16 w-20 h-6 bg-white/80 rounded-sm shadow-[-8px_-6px_0_rgba(255,255,255,0.8)]"
          />

          <div className="theme-intro-core-scale relative max-w-md w-full bg-[#fff8e6] border-[3px] border-[#753915] rounded-md shadow-[0_14px_30px_rgba(32,16,4,0.45)] overflow-hidden">
            <div
              className="px-4 py-2 border-b-[3px] border-[#753915] flex items-center justify-between text-xs font-bold text-[#fff8e1]"
              style={{ background: theme.titlebarCss }}
            >
              <span>Pelican Town</span>
              <span>Stardew Valley</span>
            </div>
            <div className="p-6 flex flex-col items-center text-center gap-4 text-[#431e08]">
              {/* Junimo / Stardrop bouncing icon */}
              <div className="theme-intro-stardew-bounce w-14 h-14 rounded-xl bg-gradient-to-b from-[#68b836] to-[#3e801d] border-2 border-[#234d0e] flex items-center justify-center shadow-md">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 3L14.6 8.6L20.8 9.4L16.2 13.7L17.4 19.9L12 16.9L6.6 19.9L7.8 13.7L3.2 9.4L9.4 8.6L12 3Z"
                    fill="#fde047"
                    stroke="#753915"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-xl font-bold text-[#753915]">
                  Stardew Valley
                </p>
                <p className="text-xs text-[#753915]/80">
                  Preparando fazenda e arquivos de Pelican Town...
                </p>
              </div>
              <div className="w-full h-3 bg-[#f7d99c] border-2 border-[#753915] rounded-sm overflow-hidden">
                <div className="theme-intro-linear-fill w-full h-full bg-[#4a8f33]" />
              </div>
            </div>
          </div>
        </div>
      );

    case 'tf2':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden select-none text-[#f5eee2]"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          {/* RED vs BLU diagonal split accent */}
          <div
            aria-hidden="true"
            className="theme-intro-tf2-slash absolute inset-y-0 left-0 w-1/2 bg-[#9e302b]/25 border-r-2 border-[#cf6a32]/50"
          />
          <div className="theme-intro-core-scale relative max-w-md w-full bg-[#24201c] border-2 border-[#4a423a] shadow-[0_20px_44px_rgba(0,0,0,0.6)] overflow-hidden">
            <div
              className="px-4 py-2 flex items-center justify-between text-xs font-black uppercase tracking-wider"
              style={{ background: theme.titlebarCss }}
            >
              <span>MANN CO. OS</span>
              <span>RED vs BLU</span>
            </div>
            <div className="p-6 flex flex-col items-center text-center gap-4">
              {/* TF2 crosshair emblem */}
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <circle cx="32" cy="32" r="24" stroke="#cf6a32" strokeWidth="5" />
                <circle cx="32" cy="32" r="9" fill="#24201c" stroke="#f5eee2" strokeWidth="2.5" />
                <rect x="29" y="4" width="6" height="14" fill="#24201c" />
                <rect x="29" y="46" width="6" height="14" fill="#24201c" />
                <rect x="4" y="29" width="14" height="6" fill="#24201c" />
                <rect x="46" y="29" width="14" height="6" fill="#24201c" />
              </svg>
              <div className="space-y-1">
                <p className="text-xl font-black uppercase tracking-wide text-[#faf5ed]">
                  Team Fortress 2
                </p>
                <p className="text-xs text-[#d4c7b4]">
                  Inicializando terminal tático WazzimaGiygg...
                </p>
              </div>
              <div className="w-full h-3 bg-[#141210] border border-[#cf6a32]/60 overflow-hidden">
                <div
                  className="theme-intro-linear-fill w-full h-full"
                  style={{
                    background: 'linear-gradient(90deg, #b8383b 0%, #cf6a32 60%, #5885a2 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      );

    case 'genshin':
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden select-none text-[#f7e7c4]"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="relative flex flex-col items-center text-center gap-6 max-w-md w-full">
            {/* Celestia counter-rotating constellation rings + 4-point astral star */}
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg
                width="128"
                height="128"
                viewBox="0 0 128 128"
                fill="none"
                aria-hidden="true"
                className="absolute inset-0 theme-intro-orbit-spin-slow"
              >
                <circle
                  cx="64"
                  cy="64"
                  r="58"
                  stroke="#d3bc8e"
                  strokeWidth="1.2"
                  strokeDasharray="6 4"
                  opacity="0.7"
                />
              </svg>
              <svg
                width="104"
                height="104"
                viewBox="0 0 104 104"
                fill="none"
                aria-hidden="true"
                className="absolute theme-intro-orbit-spin-rev"
              >
                <circle
                  cx="52"
                  cy="52"
                  r="44"
                  stroke="#fde08d"
                  strokeWidth="1.4"
                  strokeDasharray="16 6 3 6"
                  opacity="0.85"
                />
              </svg>
              <svg
                width="54"
                height="54"
                viewBox="0 0 64 64"
                fill="none"
                aria-hidden="true"
                className="theme-intro-genshin-star drop-shadow-[0_0_16px_rgba(253,224,141,0.7)]"
              >
                <path
                  d="M32 4C34 22 42 30 60 32C42 34 34 42 32 60C30 42 22 34 4 32C22 30 30 22 32 4Z"
                  fill="#fbf8f1"
                  stroke="#d3bc8e"
                  strokeWidth="2"
                />
              </svg>
            </div>

            <div className="theme-intro-core-scale space-y-2 w-full">
              <p className="text-2xl font-bold tracking-wide text-[#fbf8f1]">
                Genshin Impact
              </p>
              <p className="text-xs text-[#e5cf9e]">
                Teyvat · Celestia &amp; Ouro Estelar
              </p>
              <div className="mx-auto w-64 h-1.5 rounded-full bg-white/15 border border-[#d3bc8e]/50 overflow-hidden mt-3">
                <div
                  className="theme-intro-linear-fill w-full h-full"
                  style={{
                    background: 'linear-gradient(90deg, #c89b3c 0%, #fde08d 55%, #ffffff 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      );

    case 'default':
    default:
      return (
        <div
          className="relative w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden select-none text-white"
          style={{
            background: theme.desktopBackgroundCss,
            fontFamily: theme.fontFamily,
          }}
        >
          <div className="theme-intro-core-scale flex flex-col items-center text-center gap-6 max-w-md w-full">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shadow-[0_0_32px_rgba(16,185,129,0.28)]">
              <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <polygon
                  points="18,3 33,18 18,33 3,18"
                  stroke="#34d399"
                  strokeWidth="2.4"
                  fill="rgba(16,185,129,0.22)"
                />
                <circle cx="18" cy="18" r="4.5" fill="#ecfdf5" />
              </svg>
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                WazzimaGiygg Core
              </h2>
              <p className="text-xs text-emerald-200/85">
                {theme.name} · Inicializando área de trabalho
              </p>
            </div>
            <div className="w-64 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="theme-intro-linear-fill w-full h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400" />
            </div>
          </div>
        </div>
      );
  }
}

export const ThemeIntroOverlay: React.FC<ThemeIntroOverlayProps> = ({ themeId, onComplete }) => {
  const theme = useMemo(() => getSiteThemeDefinition(themeId), [themeId]);
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const triggerExit = useCallback(() => {
    setExiting((prev) => {
      if (prev) return prev;
      return true;
    });
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReducedMotion ? INTRO_REDUCED_HOLD_MS : INTRO_HOLD_MS;
    const holdTimer = window.setTimeout(() => {
      triggerExit();
    }, holdMs);

    return () => {
      window.clearTimeout(holdTimer);
    };
  }, [triggerExit]);

  useEffect(() => {
    if (!exiting) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const exitTimer = window.setTimeout(() => {
      finishIntro();
    }, prefersReducedMotion ? 80 : INTRO_EXIT_MS);

    return () => {
      window.clearTimeout(exitTimer);
    };
  }, [exiting, finishIntro]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerExit]);

  const isLightThemeBackdrop =
    theme.id === 'wikidiota' || theme.id === 'win98' || theme.id === 'winme';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Animação de introdução do tema ${theme.name}`}
      data-noarchive="true"
      className={`fixed inset-0 z-[140] overflow-hidden ${
        exiting ? 'theme-intro-overlay-exit pointer-events-none' : 'theme-intro-overlay'
      }`}
      onClick={triggerExit}
    >
      {renderThemeBootScene(theme)}

      <div className="absolute bottom-6 right-6 z-10">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerExit();
          }}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isLightThemeBackdrop
              ? 'bg-slate-900/90 text-white border-slate-700 hover:bg-slate-900'
              : 'bg-black/55 text-white border-white/25 hover:bg-black/80'
          }`}
        >
          Pular introdução
        </button>
      </div>
    </div>
  );
};

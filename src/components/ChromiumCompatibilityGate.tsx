import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Globe, RefreshCw, ShieldCheck } from 'lucide-react';
import { BrowserCompatibilityStatus } from '../utils/browserGate';

export interface ChromiumCompatibilityGateProps {
  browserGate: BrowserCompatibilityStatus;
  onAcknowledge: () => void;
  onRetryBrowserCheck: () => void;
}

export const ChromiumCompatibilityGate: React.FC<ChromiumCompatibilityGateProps> = ({
  browserGate,
  onAcknowledge,
  onRetryBrowserCheck,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyReport = () => {
    const lines = [
      '=== WAZZIMAGIYGG CORE · AVISO DE COMPATIBILIDADE CHROMIUM ===',
      `NAVEGADOR: ${browserGate.browserName}${browserGate.browserVersion ? ` v${browserGate.browserVersion}` : ''}`,
      `MOTOR: ${browserGate.engineName}`,
      `CHROMIUM_CORE: ${browserGate.chromiumVersion || 'Ativo'}`,
      `PLATAFORMA: ${browserGate.platform}`,
      `HORARIO: ${browserGate.detectedAtIso}`,
      `MOTIVO: ${browserGate.reason || 'Navegador alternativo baseado em Chromium'}`,
      `USER_AGENT: ${browserGate.userAgent}`,
    ];
    void navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <main className="min-h-dvh w-screen bg-slate-950 text-slate-100 flex items-center justify-center p-5 sm:p-8 overflow-y-auto">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="chromium-compat-title"
        className="max-w-xl w-full bg-slate-900 border border-amber-500/40 rounded-xl p-6 sm:p-8 space-y-6 shadow-2xl"
      >
        <header className="space-y-2.5">
          <div className="flex items-center gap-3 text-amber-400">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <p className="text-xs font-mono uppercase tracking-wider text-amber-300">
              Aviso de Compatibilidade · Núcleo Chromium
            </p>
          </div>
          <h1
            id="chromium-compat-title"
            className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug"
          >
            Navegador alternativo detectado: {browserGate.browserName}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Este portal foi homologado e otimizado oficialmente para o{' '}
            <strong className="text-white">Google Chrome</strong>. Como o navegador atual compartilha o motor{' '}
            <strong className="text-white">Chromium ({browserGate.engineName})</strong>, a exibição é permitida em modo de compatibilidade.
          </p>
        </header>

        <div className="bg-slate-950/75 border border-slate-800 rounded-lg divide-y divide-slate-800 text-xs">
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400 font-medium">Navegador identificado</span>
            <span className="font-mono text-amber-200 tabular-nums font-semibold">
              {browserGate.browserName}
              {browserGate.browserVersion ? ` v${browserGate.browserVersion}` : ''}
            </span>
          </div>
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400 font-medium">Versão do núcleo Chromium</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {browserGate.chromiumVersion ? `Chromium ${browserGate.chromiumVersion}` : browserGate.engineName}
            </span>
          </div>
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400 font-medium">Plataforma</span>
            <span className="font-mono text-slate-200">{browserGate.platform}</span>
          </div>
        </div>

        <div className="bg-amber-950/35 border border-amber-500/30 rounded-lg p-4 space-y-2 text-xs text-amber-100 leading-relaxed">
          <p className="font-semibold text-amber-200">
            O que observar no modo de compatibilidade:
          </p>
          <p>
            Alguns recursos do Desktop, renderização de fontes, exportações do editor de imagem (PNG/JPG/GIF), bloqueios de pop-up de login Google ou extensões de privacidade nativas (como escudos de rastreio) podem se comportar de maneira diferente em relação ao Google Chrome oficial.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onAcknowledge}
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Continuar no modo de compatibilidade</span>
          </button>

          <button
            type="button"
            onClick={onRetryBrowserCheck}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Reverificar</span>
          </button>

          <button
            type="button"
            onClick={handleCopyReport}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-300 bg-transparent border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>

        <footer className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            Recomendado: Google Chrome Desktop atualizado
          </span>
          <span className="font-mono">{browserGate.stopCode}</span>
        </footer>
      </section>
    </main>
  );
};

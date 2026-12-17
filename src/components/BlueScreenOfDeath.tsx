import React, { useState } from 'react';
import { Check, Copy, Globe, LogOut, Monitor, RefreshCw } from 'lucide-react';
import { MobileBlockStatus } from '../utils/deviceGate';
import { BrowserCompatibilityStatus } from '../utils/browserGate';

export interface UnexpectedErrorBsodProps {
  variant: 'unexpected-error';
  stopCode: string;
  errorTitle: string;
  errorMessage: string;
  errorSource: string;
  stackTrace?: string | null;
  componentStack?: string | null;
  activeAccountEmail?: string | null;
  isPermissionError?: boolean;
  occurredAtIso: string;
  signingOut?: boolean;
  canLogout?: boolean;
  onReload: () => void;
  onLogout?: () => void;
}

export interface MobileRestrictionBsodProps {
  variant: 'mobile-restriction';
  mobileBlock: MobileBlockStatus;
  onRetryDeviceCheck?: () => void;
  onReload: () => void;
}

export interface BrowserRestrictionBsodProps {
  variant: 'browser-restriction';
  browserGate: BrowserCompatibilityStatus;
  onRetryBrowserCheck?: () => void;
  onReload: () => void;
}

export type BlueScreenOfDeathProps =
  | UnexpectedErrorBsodProps
  | MobileRestrictionBsodProps
  | BrowserRestrictionBsodProps;

export const BlueScreenOfDeath: React.FC<BlueScreenOfDeathProps> = (props) => {
  const [copied, setCopied] = useState(false);

  const handleCopyDiagnostics = () => {
    const lines: string[] = [];
    if (props.variant === 'mobile-restriction') {
      const d = props.mobileBlock.details;
      lines.push('=== WAZZIMAGIYGG CORE · TELA AZUL DA MORTE (RESTRIÇÃO MÓVEL) ===');
      lines.push(`STOP_CODE: ${d.stopCode}`);
      lines.push(`HORARIO_DETECCAO: ${d.detectedAtIso}`);
      lines.push(`MOTIVO_PRINCIPAL: ${props.mobileBlock.reason || 'Acesso móvel bloqueado'}`);
      lines.push(`VIEWPORT: ${d.viewportWidth}x${d.viewportHeight}px (Mínimo: ${d.minRequiredWidth}px, Déficit: ${d.widthDeficitPx}px)`);
      lines.push(`TELA: ${d.screenWidth}x${d.screenHeight}px (DPR: ${d.devicePixelRatio})`);
      lines.push(`PONTEIRO: ${d.pointerType} · HOVER: ${d.hoverCapability} · MAX_TOUCH_POINTS: ${d.maxTouchPoints}`);
      lines.push(`ORIENTACAO: ${d.orientation}`);
      lines.push(`PLATAFORMA: ${d.platform} · UA_DATA_MOBILE: ${String(d.uaDataMobile)}`);
      lines.push(`TOKEN_UA_DETECTADO: ${d.matchedUaToken || 'Nenhum'}`);
      lines.push(`USER_AGENT: ${d.userAgent}`);
      lines.push('--- REGRAS ACIONADAS ---');
      d.triggeredChecks.forEach((chk, idx) => {
        lines.push(
          `[${idx + 1}] ${chk.label} (${chk.stopCode}) -> Detectado: ${chk.detectedValue} | Exigido: ${chk.requiredRule} | ${chk.description}`
        );
      });
    } else if (props.variant === 'browser-restriction') {
      const b = props.browserGate;
      lines.push('=== WAZZIMAGIYGG CORE · TELA AZUL DA MORTE (NAVEGADOR INCOMPATÍVEL) ===');
      lines.push(`STOP_CODE: ${b.stopCode}`);
      lines.push(`HORARIO_DETECCAO: ${b.detectedAtIso}`);
      lines.push(`NAVEGADOR_DETECTADO: ${b.browserName}${b.browserVersion ? ` ${b.browserVersion}` : ''}`);
      lines.push(`MOTOR_RENDERIZACAO: ${b.engineName}`);
      lines.push(`MOTIVO_BLOQUEIO: ${b.reason || 'Navegador não compatível com Google Chrome / Chromium'}`);
      lines.push(`PLATAFORMA: ${b.platform} · VENDOR: ${b.vendor}`);
      lines.push(
        `BRANDS_CLIENT_HINTS: ${
          b.detectedBrands.length > 0
            ? b.detectedBrands.map((item) => `${item.brand}/${item.version}`).join(', ')
            : 'Não exposto'
        }`
      );
      lines.push(`USER_AGENT: ${b.userAgent}`);
      lines.push('--- VERIFICAÇÕES DO NAVEGADOR ---');
      b.checks.forEach((chk, idx) => {
        lines.push(
          `[${idx + 1}] ${chk.label} [${chk.status.toUpperCase()}] -> Detectado: ${chk.detectedValue} | Exigido: ${chk.expectedRule} | ${chk.description}`
        );
      });
    } else {
      lines.push('=== WAZZIMAGIYGG CORE · TELA AZUL DA MORTE (ERRO INESPERADO) ===');
      lines.push(`STOP_CODE: ${props.stopCode}`);
      lines.push(`TITULO: ${props.errorTitle}`);
      lines.push(`ORIGEM: ${props.errorSource}`);
      lines.push(`HORARIO: ${props.occurredAtIso}`);
      if (props.activeAccountEmail) {
        lines.push(`CONTA_ATIVA: ${props.activeAccountEmail}`);
      }
      lines.push(`MENSAGEM: ${props.errorMessage}`);
      if (props.stackTrace) {
        lines.push('--- STACK TRACE ---');
        lines.push(props.stackTrace);
      }
      if (props.componentStack) {
        lines.push('--- COMPONENT STACK ---');
        lines.push(props.componentStack);
      }
    }

    void navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    });
  };

  if (props.variant === 'browser-restriction') {
    const b = props.browserGate;
    const formattedTime = new Date(b.detectedAtIso).toLocaleString('pt-BR');

    return (
      <main
        role="alert"
        aria-live="assertive"
        className="min-h-dvh w-screen bg-[#005a9e] text-white overflow-y-auto select-text px-5 py-8 sm:px-10 sm:py-12"
      >
        <div className="max-w-5xl mx-auto space-y-7">
          <header className="space-y-4">
            <div className="text-6xl sm:text-7xl font-light tracking-tight leading-none select-none">
              :(
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug max-w-4xl">
              Este navegador não é compatível com a exibição do portal WazzimaGiygg Core.
            </h1>
            <p className="text-sm sm:text-base text-sky-100 leading-relaxed max-w-3xl">
              Por exigência técnica e de homologação do sistema, o site só é permitido no navegador{' '}
              <strong className="text-white">Google Chrome</strong> ou, mediante aviso de compatibilidade, em outros navegadores baseados no motor{' '}
              <strong className="text-white">Chromium</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-sky-100 tabular-nums pt-1">
              <span>STOP_CODE: {b.stopCode}</span>
              <span aria-hidden="true">·</span>
              <span>NAVEGADOR: {b.browserName}</span>
              <span aria-hidden="true">·</span>
              <span>MOTOR: {b.engineName}</span>
              <span aria-hidden="true">·</span>
              <span>DETECÇÃO: {formattedTime}</span>
            </div>
          </header>

          {b.reason && (
            <section className="bg-[#004578] border border-white/25 rounded-lg p-4 space-y-1.5">
              <p className="text-xs font-mono uppercase tracking-wider text-sky-200">
                Motivo do Bloqueio de Navegador
              </p>
              <p className="text-sm sm:text-base font-medium text-white leading-relaxed">
                {b.reason}
              </p>
            </section>
          )}

          <section className="space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-sky-100 font-semibold">
              Critérios Avaliados ({b.checks.length})
            </h2>
            <div className="border border-white/25 rounded-lg bg-[#004578] divide-y divide-white/15">
              {b.checks.map((chk, idx) => (
                <div key={chk.checkId} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {idx + 1}. {chk.label}
                    </h3>
                    <span className="font-mono text-xs text-sky-200">
                      {chk.status === 'failed' ? 'BLOQUEADO' : 'VERIFICADO'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
                    {chk.description}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs font-mono">
                    <div className="bg-[#00355d] border border-white/15 rounded px-3 py-2">
                      <span className="text-sky-200 block text-[11px]">Valor Detectado:</span>
                      <span className="text-white break-words">{chk.detectedValue}</span>
                    </div>
                    <div className="bg-[#00355d] border border-white/15 rounded px-3 py-2">
                      <span className="text-sky-200 block text-[11px]">Requisito do Sistema:</span>
                      <span className="text-white break-words">{chk.expectedRule}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-sky-100 font-semibold">
              Telemetria Técnica do Navegador Detectado
            </h2>
            <dl className="border border-white/25 rounded-lg bg-[#004578] divide-y divide-white/15 text-xs">
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Navegador &amp; Versão</dt>
                <dd className="font-mono tabular-nums text-white">
                  {b.browserName}
                  {b.browserVersion ? ` v${b.browserVersion}` : ''} · Motor: {b.engineName}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Plataforma &amp; Vendor</dt>
                <dd className="font-mono text-white">
                  {b.platform} · Vendor: {b.vendor}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Client Hints (brands)</dt>
                <dd className="font-mono text-white break-words">
                  {b.detectedBrands.length > 0
                    ? b.detectedBrands.map((item) => `${item.brand} (${item.version})`).join(' · ')
                    : 'Não exposto pelo navegador'}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">User-Agent Completo</dt>
                <dd className="font-mono text-[11px] text-sky-100 break-all leading-relaxed">
                  {b.userAgent}
                </dd>
              </div>
            </dl>
          </section>

          <footer className="border-t border-white/25 pt-5 flex flex-col gap-4">
            <div className="text-xs sm:text-sm text-sky-100 space-y-1">
              <p className="font-semibold text-white">Como acessar o site:</p>
              <p>
                1. Abra este endereço utilizando o navegador oficial <strong className="text-white">Google Chrome</strong> em um computador Desktop.
              </p>
              <p>
                2. Alternativamente, navegadores baseados em <strong className="text-white">Chromium</strong> (como Microsoft Edge, Opera, Vivaldi ou Brave) são permitidos com aviso de compatibilidade.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={props.onReload}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#004578] bg-white rounded-md hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Atualizar a página</span>
              </button>
              {props.onRetryBrowserCheck && (
                <button
                  type="button"
                  onClick={props.onRetryBrowserCheck}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#004578] border border-white/35 rounded-md hover:bg-[#003a66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>Reavaliar navegador agora</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyDiagnostics}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-transparent border border-white/35 rounded-md hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Relatório copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copiar diagnóstico</span>
                  </>
                )}
              </button>
            </div>
          </footer>
        </div>
      </main>
    );
  }

  if (props.variant === 'mobile-restriction') {
    const { details, reason } = props.mobileBlock;
    const formattedTime = new Date(details.detectedAtIso).toLocaleString('pt-BR');

    return (
      <main
        role="alert"
        aria-live="assertive"
        className="min-h-dvh w-screen bg-[#005a9e] text-white overflow-y-auto select-text px-5 py-8 sm:px-10 sm:py-12"
      >
        <div className="max-w-5xl mx-auto space-y-7">
          {/* Classic BSOD Header */}
          <header className="space-y-4">
            <div className="text-6xl sm:text-7xl font-light tracking-tight leading-none select-none">
              :(
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug max-w-4xl">
              O sistema interrompeu a inicialização porque este acesso não atende aos requisitos mínimos de ambiente Desktop.
            </h1>
            <p className="text-sm sm:text-base text-sky-100 leading-relaxed max-w-3xl">
              O acesso por versões móveis, smartphones, tablets ou janelas compactas é bloqueado por política estrutural e de segurança do WazzimaGiygg Core. Abaixo estão todos os parâmetros técnicos coletados na verificação deste dispositivo.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-sky-100 tabular-nums pt-1">
              <span>STOP_CODE: {details.stopCode}</span>
              <span aria-hidden="true">·</span>
              <span>REGRAS ACIONADAS: {details.triggeredChecks.length}</span>
              <span aria-hidden="true">·</span>
              <span>DETECÇÃO: {formattedTime}</span>
            </div>
          </header>

          {/* Primary Reason Banner */}
          {reason && (
            <section className="bg-[#004578] border border-white/25 rounded-lg p-4 space-y-1.5">
              <p className="text-xs font-mono uppercase tracking-wider text-sky-200">
                Motivo Principal do Bloqueio
              </p>
              <p className="text-sm sm:text-base font-medium text-white leading-relaxed">
                {reason}
              </p>
            </section>
          )}

          {/* All Triggered Rules Breakdown */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-sky-100 font-semibold">
              Detalhamento Completo das Camadas que Bloquearam o Acesso ({details.triggeredChecks.length})
            </h2>
            <div className="border border-white/25 rounded-lg bg-[#004578] divide-y divide-white/15">
              {details.triggeredChecks.map((rule, idx) => (
                <div key={rule.ruleId} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {idx + 1}. {rule.label}
                    </h3>
                    <span className="font-mono text-xs text-sky-200">{rule.stopCode}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
                    {rule.description}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs font-mono">
                    <div className="bg-[#00355d] border border-white/15 rounded px-3 py-2">
                      <span className="text-sky-200 block text-[11px]">Valor Detectado:</span>
                      <span className="text-white break-words">{rule.detectedValue}</span>
                    </div>
                    <div className="bg-[#00355d] border border-white/15 rounded px-3 py-2">
                      <span className="text-sky-200 block text-[11px]">Critério Exigido pelo Sistema:</span>
                      <span className="text-white break-words">{rule.requiredRule}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Complete Technical Telemetry Grid */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-sky-100 font-semibold">
              Telemetria Técnica Completa do Cliente e Navegador
            </h2>
            <dl className="border border-white/25 rounded-lg bg-[#004578] divide-y divide-white/15 text-xs">
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Dimensões da Janela (Viewport)</dt>
                <dd className="font-mono tabular-nums text-white">
                  {details.viewportWidth}px × {details.viewportHeight}px · Mínimo exigido:{' '}
                  {details.minRequiredWidth}px
                  {details.widthDeficitPx > 0
                    ? ` (faltam ${details.widthDeficitPx}px de largura)`
                    : ' (largura dentro do limite)'}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Resolução Física &amp; Escala</dt>
                <dd className="font-mono tabular-nums text-white">
                  {details.screenWidth}px × {details.screenHeight}px · devicePixelRatio:{' '}
                  {details.devicePixelRatio}x · Orientação: {details.orientation}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Entrada, Ponteiro e Toque</dt>
                <dd className="font-mono tabular-nums text-white">
                  pointer: {details.pointerType} · hover: {details.hoverCapability} · maxTouchPoints:{' '}
                  {details.maxTouchPoints}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Plataforma e Client Hints</dt>
                <dd className="font-mono text-white">
                  Plataforma: {details.platform} · userAgentData.mobile:{' '}
                  {details.uaDataMobile === null ? 'não exposto' : String(details.uaDataMobile)}
                  {details.matchedUaToken ? ` · Token móvel: "${details.matchedUaToken}"` : ''}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">User-Agent Completo</dt>
                <dd className="font-mono text-[11px] text-sky-100 break-all leading-relaxed">
                  {details.userAgent}
                </dd>
              </div>
              <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-1 sm:gap-4">
                <dt className="font-semibold text-sky-200">Carimbo de Tempo (ISO-8601)</dt>
                <dd className="font-mono tabular-nums text-white">{details.detectedAtIso}</dd>
              </div>
            </dl>
          </section>

          {/* Resolution Guidance & Actions */}
          <footer className="border-t border-white/25 pt-5 flex flex-col gap-4">
            <div className="text-xs sm:text-sm text-sky-100 space-y-1">
              <p className="font-semibold text-white">Como resolver este bloqueio:</p>
              <p>
                1. Acesse o portal em um computador Desktop ou notebook com navegador padrão.
              </p>
              <p>
                2. Caso esteja no computador, maximize a janela para pelo menos {details.minRequiredWidth}px de largura e desative qualquer emulação de dispositivo móvel (DevTools / Modo Celular).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={props.onReload}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#004578] bg-white rounded-md hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Atualizar a página</span>
              </button>
              {props.onRetryDeviceCheck && (
                <button
                  type="button"
                  onClick={props.onRetryDeviceCheck}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#004578] border border-white/35 rounded-md hover:bg-[#003a66] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Monitor className="w-4 h-4 shrink-0" />
                  <span>Reavaliar ambiente agora</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyDiagnostics}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-transparent border border-white/35 rounded-md hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Relatório copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copiar relatório técnico</span>
                  </>
                )}
              </button>
            </div>
          </footer>
        </div>
      </main>
    );
  }

  // Unexpected System Error BSOD
  const formattedTime = new Date(props.occurredAtIso).toLocaleString('pt-BR');

  return (
    <main
      role="alert"
      aria-live="assertive"
      className="min-h-dvh w-screen bg-[#005a9e] text-white overflow-y-auto select-text px-5 py-10 sm:px-12 sm:py-14"
    >
      <div className="max-w-4xl mx-auto space-y-7">
        {/* Classic BSOD Header */}
        <header className="space-y-4">
          <div className="text-6xl sm:text-7xl font-light tracking-tight leading-none select-none">
            :(
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug max-w-3xl">
            O sistema encontrou um erro inesperado que pode comprometer o funcionamento e precisou ser interrompido.
          </h1>
          <p className="text-sm sm:text-base text-sky-100 leading-relaxed max-w-2xl">
            Atualize a página para reiniciar o ambiente WazzimaGiygg Core e restabelecer os módulos com segurança.
          </p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-sky-100 tabular-nums pt-1">
            <span>Coleta de diagnóstico: 100% concluída</span>
            <span aria-hidden="true">·</span>
            <span>Código de parada: {props.stopCode}</span>
            <span aria-hidden="true">·</span>
            <span>{formattedTime}</span>
          </div>
        </header>

        {/* Readable Error Summary */}
        <section className="bg-[#004578] border border-white/25 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/15 pb-2.5">
            <h2 className="text-sm sm:text-base font-bold text-white">{props.errorTitle}</h2>
            <span className="text-xs font-mono text-sky-200">{props.errorSource}</span>
          </div>

          <p className="text-sm text-white leading-relaxed break-words">{props.errorMessage}</p>

          {props.activeAccountEmail && (
            <div className="text-xs font-mono text-sky-100 pt-1">
              Conta ativa: <span className="text-white font-semibold">{props.activeAccountEmail}</span>
            </div>
          )}

          {props.isPermissionError && (
            <p className="text-xs text-sky-100 bg-[#00355d] border border-white/20 rounded px-3.5 py-2.5 leading-relaxed">
              Esta conta não possui autorização atual ou a verificação em 2 etapas (Google Autenticador) expirou. Atualize a página ou faça logout para entrar com outra conta.
            </p>
          )}
        </section>

        {/* Technical Stack Trace */}
        {(props.stackTrace || props.componentStack) && (
          <section className="space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider text-sky-100 font-semibold">
              Detalhes Técnicos da Falha
            </h3>
            <pre className="bg-[#003d6b] border border-white/25 rounded-lg p-4 text-[11px] font-mono text-sky-100 overflow-x-auto max-h-56 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed">
              {[props.stackTrace, props.componentStack].filter(Boolean).join('\n\n')}
            </pre>
          </section>
        )}

        {/* Recovery Actions */}
        <footer className="border-t border-white/25 pt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={props.signingOut}
            onClick={props.onReload}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#004578] bg-white rounded-md hover:bg-sky-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>Atualizar a página</span>
          </button>

          {props.canLogout && props.onLogout && (
            <button
              type="button"
              disabled={props.signingOut}
              onClick={props.onLogout}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#004578] border border-white/35 rounded-md hover:bg-[#003a66] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{props.signingOut ? 'Saindo...' : 'Sair da conta (Logout)'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyDiagnostics}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-transparent border border-white/35 rounded-md hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Diagnóstico copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Copiar diagnóstico</span>
              </>
            )}
          </button>
        </footer>
      </div>
    </main>
  );
};

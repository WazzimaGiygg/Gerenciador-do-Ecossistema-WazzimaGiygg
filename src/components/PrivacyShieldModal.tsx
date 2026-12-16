import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  Scale,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ANTI_TRACKING_LAYERS,
  AntiTrackingSnapshot,
  clearNonEssentialBrowserData,
  getAntiTrackingSnapshot,
  sanitizeUrlString,
  subscribeAntiTracking,
} from '../utils/antiTracking';
import { checkRestrictedUrl } from '../lib/trackingNetworkRules';

export type PrivacyModalTab = 'anti-tracking' | 'lgpd';

interface PrivacyShieldModalProps {
  initialTab?: PrivacyModalTab;
  onClose: () => void;
}

export const PrivacyShieldModal: React.FC<PrivacyShieldModalProps> = ({
  initialTab = 'anti-tracking',
  onClose,
}) => {
  const [tab, setTab] = useState<PrivacyModalTab>(initialTab);
  const [shield, setShield] = useState<AntiTrackingSnapshot>(() => getAntiTrackingSnapshot());
  const [urlInput, setUrlInput] = useState(
    'https://wazzimagiygg.com/?utm_source=exemplo&fbclid=IwAR123&wmf_campaign=teste&fandom_ref=1'
  );
  const [cleanResult, setCleanResult] = useState<{
    cleanedUrl: string;
    removedParams: string[];
    restrictedCategory: string | null;
  } | null>(null);
  const [clearedMsg, setClearedMsg] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAntiTracking(setShield);
  }, []);

  const handleSanitizeTest = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    const res = sanitizeUrlString(trimmed);
    const restriction = checkRestrictedUrl(trimmed);
    setCleanResult({
      cleanedUrl: res.cleanedUrl,
      removedParams: res.removedParams,
      restrictedCategory: restriction.restricted ? restriction.category : null,
    });
  };

  const handleClearStorage = () => {
    const count = clearNonEssentialBrowserData();
    setClearedMsg(
      count > 0
        ? `${count} item(ns) não essencial(is) removido(s) do armazenamento local e cookies.`
        : 'Nenhum cookie ou armazenamento não essencial encontrado.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Camadas Anti-Rastreio, Privacidade e Conformidade LGPD"
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Proteção Anti-Rastreio &amp; Privacidade (LGPD · Marco Civil)
              </h2>
              <p className="text-xs text-slate-500">
                Camadas ativas no navegador e política institucional do ecossistema WazzimaGiygg.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer shrink-0"
            aria-label="Fechar janela de privacidade"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Switch */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('anti-tracking')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'anti-tracking'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Camadas Anti-Rastreio ({ANTI_TRACKING_LAYERS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('lgpd')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'lgpd'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            LGPD, Marco Civil &amp; Dossiê
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs text-slate-700">
          {tab === 'anti-tracking' ? (
            <>
              {/* Live Session Enforcement Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">Parâmetros Limpos</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {shield.urlParamsStripped}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">Rastreadores Bloqueados</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {shield.trackersBlocked}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">Links Blindados</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {shield.linksHardened}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">Nós / Atributos Saneados</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {shield.nodesScrubbed}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">APIs Sandbox Neutralizadas</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {shield.sandboxApisDisabled}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] text-slate-500">Sinal GPC / DNT</p>
                  <p className="text-xs font-semibold font-mono text-emerald-800 pt-1">
                    {shield.gpcEnabled
                      ? 'GPC Ativo'
                      : shield.dntEnabled
                      ? 'DNT Ativo'
                      : 'no-referrer'}
                  </p>
                </div>
              </div>

              {/* Active Protection Layers */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  Camadas de Defesa Ativas
                </h3>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
                  {ANTI_TRACKING_LAYERS.map((layer) => (
                    <div key={layer.id} className="p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          {layer.title}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-800 shrink-0">
                          Ativa
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500">{layer.mechanism}</p>
                      <p className="text-slate-600">{layer.scope}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive URL Sanitizer */}
              <form
                onSubmit={handleSanitizeTest}
                className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Limpar Parâmetros de Rastreio de Qualquer Link</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="Cole uma URL com utm_source, fbclid, gclid..."
                    className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    Sanitizar URL
                  </button>
                </div>
                {cleanResult && (
                  <div className="bg-white border border-slate-200 rounded p-2.5 space-y-1">
                    {cleanResult.restrictedCategory && (
                      <p className="text-[11px] font-semibold text-rose-700">
                        Bloqueado pelas barreiras do site (categoria: {cleanResult.restrictedCategory})
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      {cleanResult.removedParams.length > 0
                        ? `Removido(s): ${cleanResult.removedParams.join(', ')}`
                        : 'Nenhum parâmetro rastreador detectado nesta URL.'}
                    </p>
                    <p className="font-mono text-[11px] text-emerald-900 break-all">
                      {cleanResult.cleanedUrl}
                    </p>
                  </div>
                )}
              </form>

              {/* Recent Intercepted Events & Local Cleanup */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleClearStorage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer self-start"
                >
                  <Trash2 className="w-3.5 h-3.5 text-slate-600" />
                  <span>Limpar Dados Locais Não Essenciais</span>
                </button>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {shield.recentEvents.length} registro(s) nesta sessão
                </span>
              </div>

              {clearedMsg && (
                <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {clearedMsg}
                </p>
              )}

              {shield.recentEvents.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-semibold text-slate-700">
                    Eventos Recentes do Escudo (Apenas Memória)
                  </div>
                  <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                    {shield.recentEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-medium text-slate-800 truncate">
                          {ev.layer} · <span className="font-mono text-slate-500">{ev.target}</span>
                        </span>
                        <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                          {new Intl.DateTimeFormat('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          }).format(new Date(ev.timestamp))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3.5 space-y-1">
                <p className="font-serif italic font-semibold text-sm text-blue-950">
                  «Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!»
                </p>
                <p className="text-[11px] text-slate-700">
                  Frase Principal da Wiki · &ldquo;Não, o Tempo não é o senhor do conhecimento!&rdquo;
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Lock className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Zero Exposição de IP &amp; TOTP 2FA</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Nenhuma edição ou registro público expõe endereços IP. Ações administrativas exigem conta Google verificada e Google Authenticator (TOTP).
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Scale className="w-3.5 h-3.5 text-blue-700" />
                    <span>LGPD &amp; Marco Civil da Internet</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Conformidade com a Lei nº 13.709/2018 (LGPD) e Lei nº 12.965/2014 (Art. 15, guarda de 6 meses). Encarregado (DPO):{' '}
                    <span className="font-mono text-slate-900">
                      pedrohenriquecardonaperes@gmail.com
                    </span>
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <h4 className="font-semibold text-slate-900">
                  Documentos Oficiais do Ecossistema WikiWazzimaGiygg
                </h4>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Wiki:Pol%C3%ADtica_de_Privacidade"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg font-medium no-underline"
                  >
                    <span>Política de Privacidade</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Wiki:Termos_de_Uso"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg font-medium no-underline"
                  >
                    <span>Termos de Uso</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Investiga%C3%A7%C3%A3o_LGPD_e_Marco_Civil_sobre_a_Wikip%C3%A9dia"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg font-medium no-underline"
                  >
                    <span>Dossiê LGPD &amp; Marco Civil</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href="https://wazzimagiygg.com/Investiga%C3%A7%C3%A3o%20LGPD%20e%20Marco%20Civ%C3%ADl%20WMF%20e%20Wikip%C3%A9dia.pdf"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 rounded-lg font-medium no-underline"
                  >
                    <span>Relatório PDF (41 págs.)</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 font-mono text-[11px]">
            X-Archive-Control: no-archive · X-Tor-Barrier: bloqueio Tor/Exit-Nodes · Dados somente pós-login
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

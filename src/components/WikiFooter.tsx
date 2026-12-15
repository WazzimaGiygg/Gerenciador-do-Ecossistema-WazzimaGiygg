import React, { useEffect, useState } from 'react';
import {
  BookOpenText,
  Database,
  GitCommitHorizontal,
  Globe,
  Monitor,
  Scale,
  Shield,
  ShieldCheck,
  Table2,
  Users,
} from 'lucide-react';
import { ActiveWorkspaceTab } from '../types';
import {
  ANTI_TRACKING_LAYERS,
  AntiTrackingSnapshot,
  getAntiTrackingSnapshot,
  subscribeAntiTracking,
} from '../utils/antiTracking';
import { FooterBadges } from './FooterBadges';
import { PrivacyModalTab } from './PrivacyShieldModal';

interface WikiFooterProps {
  activeTab: ActiveWorkspaceTab;
  onSelectTab: (tab: ActiveWorkspaceTab) => void;
  onOpenPrivacyModal: (tab: PrivacyModalTab) => void;
  firebaseProjectId: string;
  userEmail: string | null;
  isAdmin: boolean;
  onSignIn: () => void;
}

const REPO_URL = 'https://github.com/WazzimaGiygg/Wiki-WazzimaGiygg-World';
const DPO_CONTACT = 'pedrohenriquecardonaperes@gmail.com';
const WIKI_DOMAIN = 'wikiwazzimagiygg.wazzimagiygg.com';

export const WikiFooter: React.FC<WikiFooterProps> = ({
  activeTab,
  onSelectTab,
  onOpenPrivacyModal,
  firebaseProjectId,
  userEmail,
  isAdmin,
  onSignIn,
}) => {
  const [shield, setShield] = useState<AntiTrackingSnapshot>(() => getAntiTrackingSnapshot());

  useEffect(() => {
    return subscribeAntiTracking(setShield);
  }, []);

  const currentYear = new Date().getFullYear();

  return (
    <footer
      role="contentinfo"
      className="mt-12 bg-[#f8f9fa] border-t border-slate-200 text-[11px] text-slate-600 py-6 select-none font-sans print:hidden w-full max-w-full overflow-x-clip"
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 space-y-4">
        {/* Institutional Navigation Links Row (Wiki-WazzimaGiygg-World Parity) */}
        <nav
          aria-label="Links institucionais do rodapé"
          className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 text-[11px]"
        >
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Wiki:Pol%C3%ADtica_de_Privacidade"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Política de Privacidade
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Wiki:Termos_de_Uso"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Termos de Uso
          </a>
          <button
            type="button"
            onClick={() => onOpenPrivacyModal('lgpd')}
            className="text-blue-700 hover:underline cursor-pointer transition-colors"
          >
            Portal LGPD &amp; Marco Civil
          </button>
          <button
            type="button"
            onClick={() => onOpenPrivacyModal('anti-tracking')}
            className="text-emerald-800 font-semibold hover:underline cursor-pointer transition-colors"
          >
            Camadas Anti-Rastreio ({ANTI_TRACKING_LAYERS.length})
          </button>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Investiga%C3%A7%C3%A3o_LGPD_e_Marco_Civil_sobre_a_Wikip%C3%A9dia"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Investigação LGPD (Wikipédia)
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Especial:Conselho_de_Arbitragem"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Conselho de Arbitragem
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Wiki:C%C3%B3digo_Universal_de_Conduta"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Código de Conduta (UCoC)
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/P%C3%A1gina_principal"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Sobre a Wiki
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Especial:Vers%C3%A3o"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Versão (WZM1.9)
          </a>
          <a
            href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Ajuda_do_Ecossistema"
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Ajuda do Ecossistema
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer nofollow"
            referrerPolicy="no-referrer"
            className="text-blue-700 hover:underline transition-colors"
          >
            Repositório GitHub
          </a>
        </nav>

        {/* Official Wikimedia-style Workspace & Shield Bar */}
        <div className="bg-slate-200/70 p-2.5 rounded-lg flex flex-wrap items-center justify-between gap-2 border border-slate-300/80">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-blue-600" />
              Modo de Exibição &amp; Proteção:
            </span>
            <span className="text-[10px] text-slate-500 font-mono tabular-nums">
              Escudo Anti-Rastreio ativo · {shield.linksHardened} link(s) protegido(s) ·{' '}
              {shield.trackersBlocked} rastreador(es) bloqueado(s) · {shield.nodesScrubbed} nó(s)
              saneado(s)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTab('sheet')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'sheet'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Table2 className="w-3 h-3" />
              <span>Planilha</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('daily')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <BookOpenText className="w-3 h-3" />
              <span>Relatório Diário</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('ecosystem')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'ecosystem'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>Ecossistema</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('desktop')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'desktop'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Monitor className="w-3 h-3" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('commits')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'commits'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <GitCommitHorizontal className="w-3 h-3" />
              <span>Commits</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('users')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'users'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>Usuários</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('firebase')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                activeTab === 'firebase'
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Database className="w-3 h-3" />
              <span>Banco &amp; JSON</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPrivacyModal('anti-tracking')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50 transition-colors cursor-pointer"
              title="Inspecionar camadas contra rastreio de sites"
            >
              <Shield className="w-3 h-3" />
              <span>Anti-Rastreio</span>
            </button>
          </div>
        </div>

        {/* Official Wiki Motto Box (Frase Principal da Wiki) */}
        <div className="bg-blue-50/80 border border-blue-200/80 rounded-lg px-4 py-3 text-center">
          <p className="text-xs sm:text-sm font-serif italic font-semibold text-blue-950 tracking-wide">
            «Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!»
          </p>
          <p className="text-[10.5px] text-slate-600 mt-0.5">
            Frase Principal da Wiki • &ldquo;Não, o Tempo não é o senhor do conhecimento!&rdquo;
          </p>
        </div>

        {/* Counter-Campaign Dossier Callout: WikiWazzimaGiygg vs Wikipédia (LGPD & Marco Civil) */}
        <div className="bg-amber-50/90 border border-amber-300/80 rounded-lg px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
          <div className="text-center sm:text-left text-amber-950 leading-snug">
            <strong className="font-semibold">
              Por que o WikiWazzimaGiygg supera a Wikipédia em privacidade?
            </strong>{' '}
            Sem exposição histórica de IPs, bloqueio contra rastreadores de terceiros, DPO no Brasil, guarda de 6 meses (Marco Civil Art. 15) e direitos reais da LGPD.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Investiga%C3%A7%C3%A3o_LGPD_e_Marco_Civil_sobre_a_Wikip%C3%A9dia"
              target="_blank"
              rel="noopener noreferrer nofollow"
              referrerPolicy="no-referrer"
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[10.5px] transition-colors no-underline"
            >
              Ler Dossiê Completo
            </a>
            <a
              href="https://wazzimagiygg.com/Investiga%C3%A7%C3%A3o%20LGPD%20e%20Marco%20Civ%C3%ADl%20WMF%20e%20Wikip%C3%A9dia.pdf"
              target="_blank"
              rel="noopener noreferrer nofollow"
              referrerPolicy="no-referrer"
              className="px-2.5 py-1 rounded border border-amber-400 bg-white/80 text-amber-900 hover:bg-amber-100 font-medium text-[10.5px] transition-colors no-underline"
            >
              PDF (41 págs.)
            </a>
          </div>
        </div>

        {/* Bottom Legal, Compliance & 88x31 Badges Row */}
        <div className="pt-3 border-t border-slate-200 flex flex-col lg:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center lg:text-left leading-relaxed">
            <p className="text-slate-700">
              <strong className="font-semibold text-slate-900">
                Central de Updates · WikiWazzimaGiygg
              </strong>{' '}
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                Update WZM1.9
              </span>{' '}
              •{' '}
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3 h-3 inline text-slate-400" />
                {WIKI_DOMAIN}
              </span>{' '}
              © {currentYear} • Firebase{' '}
              <span className="font-mono text-slate-800">{firebaseProjectId}</span>
            </p>
            <p className="text-slate-700 font-medium">
              Este portal é um projeto do ecossistema WazzimaGiygg,{' '}
              <a
                href="https://wazzimagiygg.com"
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="text-blue-700 hover:underline font-semibold"
              >
                wazzimagiygg.com
              </a>
              . Don&apos;t play fool, Chronus!{' '}
              <span className="text-slate-400">•</span>{' '}
              <a
                href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/Ajuda_do_Ecossistema"
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="text-blue-700 hover:underline font-semibold"
              >
                Ajuda do Ecossistema
              </a>
            </p>
            <p>
              Conteúdo disponibilizado sob licença{' '}
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="text-blue-700 hover:underline font-medium"
              >
                Creative Commons CC BY-SA 4.0
              </a>{' '}
              e motor sob{' '}
              <a
                href="https://www.gnu.org/licenses/old-licenses/gpl-2.0.html"
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="text-blue-700 hover:underline font-medium"
              >
                GNU GPL v2.0+
              </a>
              . Persistência em tempo real via{' '}
              <strong className="font-medium text-slate-700">
                Google Firebase (Cloud Firestore)
              </strong>
              .
            </p>
            <p className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-0.5 text-[10.5px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                LGPD (Lei nº 13.709/2018)
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Scale className="w-3 h-3 text-blue-600" />
                Marco Civil da Internet (Lei nº 12.965/2014)
              </span>
              <span>•</span>
              <span>
                Encarregado (DPO):{' '}
                <button
                  type="button"
                  onClick={() => onOpenPrivacyModal('lgpd')}
                  className="text-blue-700 hover:underline cursor-pointer"
                >
                  {DPO_CONTACT}
                </button>
              </span>
              <span>•</span>
              {userEmail && isAdmin ? (
                <span className="font-mono text-emerald-800">Admin ativo: {userEmail}</span>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-blue-700 hover:underline cursor-pointer font-medium"
                >
                  Autenticar administrador
                </button>
              )}
            </p>
          </div>

          <FooterBadges
            onOpenUpdates={() => onSelectTab('sheet')}
            onOpenPrivacy={() => onOpenPrivacyModal('anti-tracking')}
            repositoryUrl={REPO_URL}
          />
        </div>
      </div>
    </footer>
  );
};

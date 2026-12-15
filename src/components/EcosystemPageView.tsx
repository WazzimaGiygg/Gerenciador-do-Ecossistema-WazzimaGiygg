import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FolderGit2,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { WAZZIMAGIYGG_REPOSITORIES } from '../config/externalRepos';
import {
  BLUEPRINT_LIMITS,
  EcosystemPageRecord,
  ProjectRecord,
  UpdateRecord,
} from '../types';
import { ResolvedCategoryItem } from '../utils/siteCategories';
import { sanitizeTextForDisplay } from '../utils/securityHardening';
import { sanitizeFormattedLongText } from '../utils/formattedText';
import { FormattedDescriptionEditor, FormattedRichText } from './FormattedRichText';
import { PrivacyModalTab } from './PrivacyShieldModal';

export interface EcosystemPageViewProps {
  pages: EcosystemPageRecord[];
  activeShareUid: string | null;
  sharedEditionFetchStatus: 'idle' | 'loading' | 'loaded' | 'not-found';
  resolvedSharedEdition: EcosystemPageRecord | null;
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  categories: ResolvedCategoryItem[];
  isAdmin: boolean;
  currentAuthorName: string;
  onSelectShareUid: (uid: string | null) => void;
  onSaveEcosystemPage: (payload: {
    shareUid: string;
    title: string;
    subtitle: string;
    motto: string;
    bodyFormatted: string;
    featuredProjectIds: string[];
    includeLiveMetrics: boolean;
    published: boolean;
    isNew: boolean;
  }) => Promise<void>;
  onDeleteEcosystemPage: (shareUid: string) => Promise<void>;
  onNavigateToProject: (projectId: string) => void;
  onNavigateToSheet: () => void;
  onOpenPrivacyModal: (tab: PrivacyModalTab) => void;
  externalCreateTrigger?: number;
}

const DEFAULT_ECOSYSTEM_TITLE = 'Ecossistema WazzimaGiygg';
const DEFAULT_ECOSYSTEM_SUBTITLE =
  'Arquitetura aberta de conhecimento, enciclopédias independentes, ferramentas editoriais e transparência em tempo real com proteção anti-rastreio.';
const DEFAULT_ECOSYSTEM_MOTTO = '«Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!»';

const DEFAULT_ECOSYSTEM_BODY = [
  '# Visão Geral do Ecossistema',
  '',
  'O **Ecossistema WazzimaGiygg** reúne plataformas enciclopédicas, bibliotecas acadêmicas, infraestrutura editorial e registros operacionais construídos sob o princípio de que o conhecimento deve permanecer acessível, auditável e livre de vigilância comercial.',
  '',
  '## Pilares Estruturais',
  '',
  '1. **Conhecimento Aberto e Licenciamento Livre**: Todo o acervo textual publicado nos portais adota a licença _Creative Commons CC BY-SA 4.0_, enquanto os motores e ferramentas de código aberto utilizam _GNU GPL v2.0+_.',
  '2. **Privacidade Estrutural e Escudo Anti-Rastreio**: Nenhuma página do ecossistema expõe históricos públicos de endereços IP, telemetria invasiva ou rastreadores de terceiros, operando em conformidade com a **LGPD (Lei nº 13.709/2018)** e o **Marco Civil da Internet (Lei nº 12.965/2014)**.',
  '3. **Sincronização em Tempo Real**: A Central de Updates consolida versões, categorias, relatórios diários e histórico de commits entre os repositórios ativos do projeto.',
  '',
  '## Portais e Motores Conectados',
  '',
  '- **WazzimaGiygg Hub (`wazzimagiygg.com`)**: Porta de entrada institucional, ensaios, documentos de conformidade e artigos originais.',
  '- **Wiki WazzimaGiygg World**: Enciclopédia principal com governança comunitária, conselho de arbitragem e registros históricos.',
  '- **Wiki Alternative & Biblioteca Científica**: Espaço voltado à curadoria acadêmica, revisão por pares e verificação antiplágio.',
  '- **NotMediaWiki Beta**: Ambiente experimental de editoração colaborativa com fluxos modernos de revisão e histórico.',
].join('\n');

export function generateEcosystemShareUid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return `wzm-${timePart}-${randomPart}`;
}

export function buildEcosystemShareUrl(shareUid: string | null): string {
  if (typeof window === 'undefined') {
    return shareUid ? `?eco=${encodeURIComponent(shareUid)}` : '?tab=ecossistema';
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (shareUid) {
    url.searchParams.set('eco', shareUid);
  } else {
    url.searchParams.set('tab', 'ecossistema');
  }
  return url.toString();
}

function formatDateTimePt(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const EcosystemPageView: React.FC<EcosystemPageViewProps> = ({
  pages,
  activeShareUid,
  sharedEditionFetchStatus,
  resolvedSharedEdition,
  projects,
  updates,
  categories,
  isAdmin,
  currentAuthorName,
  onSelectShareUid,
  onSaveEcosystemPage,
  onDeleteEcosystemPage,
  onNavigateToProject,
  onNavigateToSheet,
  onOpenPrivacyModal,
  externalCreateTrigger = 0,
}) => {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  // Admin editor modal/drawer state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIsNew, setEditingIsNew] = useState(true);
  const [draftUid, setDraftUid] = useState('');
  const [draftTitle, setDraftTitle] = useState(DEFAULT_ECOSYSTEM_TITLE);
  const [draftSubtitle, setDraftSubtitle] = useState(DEFAULT_ECOSYSTEM_SUBTITLE);
  const [draftMotto, setDraftMotto] = useState(DEFAULT_ECOSYSTEM_MOTTO);
  const [draftBody, setDraftBody] = useState(DEFAULT_ECOSYSTEM_BODY);
  const [draftFeaturedIds, setDraftFeaturedIds] = useState<string[]>([]);
  const [draftIncludeMetrics, setDraftIncludeMetrics] = useState(true);
  const [draftPublished, setDraftPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [quickPublishing, setQuickPublishing] = useState(false);

  useEffect(() => {
    if (!copiedUrl) return;
    const timer = window.setTimeout(() => setCopiedUrl(null), 2600);
    return () => window.clearTimeout(timer);
  }, [copiedUrl]);

  const activeShareUrl = useMemo(
    () => buildEcosystemShareUrl(activeShareUid),
    [activeShareUid]
  );

  const handleCopyLink = async (urlToCopy: string) => {
    setCopyError(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(urlToCopy);
        setCopiedUrl(urlToCopy);
        return;
      }
    } catch {
      // Fallback below for sandboxed iframes without Clipboard API permission
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = urlToCopy;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        setCopiedUrl(urlToCopy);
        return;
      }
    } catch {
      // Handled below
    }
    setCopyError('Não foi possível copiar automaticamente. Selecione e copie o link exibido.');
  };

  const openCreateEditor = () => {
    setEditingIsNew(true);
    setDraftUid(generateEcosystemShareUid());
    setDraftTitle(DEFAULT_ECOSYSTEM_TITLE);
    setDraftSubtitle(DEFAULT_ECOSYSTEM_SUBTITLE);
    setDraftMotto(DEFAULT_ECOSYSTEM_MOTTO);
    setDraftBody(DEFAULT_ECOSYSTEM_BODY);
    setDraftFeaturedIds(projects.slice(0, 4).map((p) => p.id));
    setDraftIncludeMetrics(true);
    setDraftPublished(true);
    setSaveError(null);
    setEditorOpen(true);
  };

  useEffect(() => {
    if (externalCreateTrigger > 0 && isAdmin) {
      openCreateEditor();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalCreateTrigger, isAdmin]);

  const openEditExisting = (edition: EcosystemPageRecord) => {
    setEditingIsNew(false);
    setDraftUid(edition.shareUid);
    setDraftTitle(edition.title);
    setDraftSubtitle(edition.subtitle);
    setDraftMotto(edition.motto);
    setDraftBody(edition.bodyFormatted);
    setDraftFeaturedIds(edition.featuredProjectIds);
    setDraftIncludeMetrics(edition.includeLiveMetrics);
    setDraftPublished(edition.published);
    setSaveError(null);
    setEditorOpen(true);
  };

  const handleQuickPublishUidLink = async () => {
    if (!isAdmin || quickPublishing) return;
    setQuickPublishing(true);
    setSaveError(null);
    try {
      const nextUid = generateEcosystemShareUid();
      await onSaveEcosystemPage({
        shareUid: nextUid,
        title: DEFAULT_ECOSYSTEM_TITLE,
        subtitle: DEFAULT_ECOSYSTEM_SUBTITLE,
        motto: DEFAULT_ECOSYSTEM_MOTTO,
        bodyFormatted: DEFAULT_ECOSYSTEM_BODY,
        featuredProjectIds: projects.slice(0, 4).map((p) => p.id),
        includeLiveMetrics: true,
        published: true,
        isNew: true,
      });
      onSelectShareUid(nextUid);
      const generatedUrl = buildEcosystemShareUrl(nextUid);
      await handleCopyLink(generatedUrl);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Falha ao gerar link compartilhável por UID.'
      );
    } finally {
      setQuickPublishing(false);
    }
  };

  const handleToggleFeaturedProject = (projectId: string) => {
    setDraftFeaturedIds((prev) => {
      if (prev.includes(projectId)) {
        return prev.filter((id) => id !== projectId);
      }
      if (prev.length >= BLUEPRINT_LIMITS.ECOSYSTEM_FEATURED_MAX) {
        return prev;
      }
      return [...prev, projectId];
    });
  };

  const handleSubmitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const cleanUid = draftUid.trim();
    if (!cleanUid || !BLUEPRINT_LIMITS.DOC_ID_PATTERN.test(cleanUid)) {
      setSaveError(
        'O UID compartilhável deve conter apenas letras, números, hífens (-) ou sublinhados (_).'
      );
      return;
    }

    const cleanTitle = sanitizeTextForDisplay(draftTitle, BLUEPRINT_LIMITS.ECOSYSTEM_TITLE_MAX);
    const cleanSubtitle = sanitizeTextForDisplay(
      draftSubtitle,
      BLUEPRINT_LIMITS.ECOSYSTEM_SUBTITLE_MAX
    );
    const cleanMotto = sanitizeTextForDisplay(draftMotto, BLUEPRINT_LIMITS.ECOSYSTEM_MOTTO_MAX);
    const cleanBody = sanitizeFormattedLongText(draftBody, BLUEPRINT_LIMITS.ECOSYSTEM_BODY_MAX);

    if (!cleanTitle) {
      setSaveError('Informe um título editorial para a página.');
      return;
    }
    if (!cleanBody) {
      setSaveError('Informe o conteúdo formatado da página do ecossistema.');
      return;
    }

    setSaving(true);
    try {
      await onSaveEcosystemPage({
        shareUid: cleanUid,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        motto: cleanMotto,
        bodyFormatted: cleanBody,
        featuredProjectIds: draftFeaturedIds.slice(0, BLUEPRINT_LIMITS.ECOSYSTEM_FEATURED_MAX),
        includeLiveMetrics: draftIncludeMetrics,
        published: draftPublished,
        isNew: editingIsNew,
      });
      setEditorOpen(false);
      onSelectShareUid(cleanUid);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao salvar página compartilhável.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (shareUid: string) => {
    if (!isAdmin) return;
    setDeletingUid(shareUid);
    try {
      await onDeleteEcosystemPage(shareUid);
      if (activeShareUid === shareUid) {
        onSelectShareUid(null);
      }
    } finally {
      setDeletingUid(null);
    }
  };

  const currentEdition = resolvedSharedEdition;
  const displayTitle = currentEdition ? currentEdition.title : DEFAULT_ECOSYSTEM_TITLE;
  const displaySubtitle = currentEdition ? currentEdition.subtitle : DEFAULT_ECOSYSTEM_SUBTITLE;
  const displayMotto = currentEdition ? currentEdition.motto : DEFAULT_ECOSYSTEM_MOTTO;
  const displayBody = currentEdition ? currentEdition.bodyFormatted : DEFAULT_ECOSYSTEM_BODY;
  const showLiveMetrics = currentEdition ? currentEdition.includeLiveMetrics : true;

  const projectActivityMap = useMemo(() => {
    const map = new Map<string, { count: number; latestCode: string }>();
    for (const u of updates) {
      const existing = map.get(u.projectId);
      if (!existing) {
        map.set(u.projectId, { count: 1, latestCode: u.updateCode });
      } else {
        existing.count += 1;
      }
    }
    return map;
  }, [updates]);

  const highlightedProjects = useMemo(() => {
    if (currentEdition && currentEdition.featuredProjectIds.length > 0) {
      const byId = new Map(projects.map((p) => [p.id, p]));
      return currentEdition.featuredProjectIds
        .map((id) => byId.get(id))
        .filter((p): p is ProjectRecord => Boolean(p));
    }
    return projects.slice(0, 6);
  }, [currentEdition, projects]);

  const isMissingSharedEdition =
    Boolean(activeShareUid) && sharedEditionFetchStatus === 'not-found';
  const isLoadingSharedEdition =
    Boolean(activeShareUid) && sharedEditionFetchStatus === 'loading';

  return (
    <div className="space-y-8">
      {/* Shared UID Loading or Not-Found Notice */}
      {isLoadingSharedEdition && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600 flex items-center gap-3">
          <RefreshCw className="w-4 h-4 text-emerald-700 animate-spin shrink-0" />
          <span>
            Carregando edição compartilhada do Ecossistema WazzimaGiygg (UID{' '}
            <span className="font-mono text-slate-900">{activeShareUid}</span>)...
          </span>
        </section>
      )}

      {isMissingSharedEdition && (
        <section
          role="alert"
          className="bg-white border border-amber-300 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Link UID não encontrado ou não publicado
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              O identificador{' '}
              <span className="font-mono text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                {activeShareUid}
              </span>{' '}
              não corresponde a uma edição pública disponível neste momento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectShareUid(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              Abrir página oficial
            </button>
            <button
              type="button"
              onClick={onNavigateToSheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Ir para Planilha
            </button>
          </div>
        </section>
      )}

      {/* Editorial Masthead & UID Sharing Ribbon */}
      {!isMissingSharedEdition && (
        <>
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
              <div className="space-y-3 max-w-3xl">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-500">
                  {currentEdition
                    ? `Edição compartilhada · UID ${currentEdition.shareUid} · ${
                        currentEdition.published ? 'Pública' : 'Rascunho interno'
                      }`
                    : 'Ecossistema WazzimaGiygg · Dossiê Institucional & Arquitetura Aberta'}
                </p>

                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 font-display [text-wrap:balance]">
                  {displayTitle}
                </h2>

                {displaySubtitle && (
                  <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                    {displaySubtitle}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeShareUid && (
                  <button
                    type="button"
                    onClick={() => onSelectShareUid(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Visão oficial
                  </button>
                )}
                {isAdmin && currentEdition && (
                  <button
                    type="button"
                    onClick={() => openEditExisting(currentEdition)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar edição
                  </button>
                )}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleQuickPublishUidLink()}
                      disabled={quickPublishing}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {quickPublishing ? 'Gerando UID...' : 'Gerar link UID rápido'}
                    </button>
                    <button
                      type="button"
                      onClick={openCreateEditor}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nova edição UID
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Direct Shareable UID Link Bar */}
            <div className="pt-5 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
                  {activeShareUid ? 'Link UID compartilhável:' : 'Link direto da página:'}
                </span>
                <input
                  type="text"
                  readOnly
                  value={activeShareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="URL compartilhável do Ecossistema WazzimaGiygg"
                  className="flex-1 min-w-0 h-8 px-2.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyLink(activeShareUrl)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    copiedUrl === activeShareUrl
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {copiedUrl === activeShareUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Link copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar link UID</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNavigateToSheet}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Planilha</span>
                </button>
              </div>
            </div>

            {copyError && <p className="text-xs text-rose-700">{copyError}</p>}
            {saveError && !editorOpen && <p className="text-xs text-rose-700">{saveError}</p>}
          </section>

          {/* Asymmetric 70/30 Editorial Canvas + Institutional Accession Specs */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Editorial Narrative Column */}
            <article className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              {displayMotto && (
                <div className="py-5 border-y border-slate-200 text-center space-y-1">
                  <p className="text-lg sm:text-xl font-serif italic font-medium text-slate-900 tracking-wide">
                    {displayMotto}
                  </p>
                  <p className="text-xs text-slate-500">
                    Lema institucional do ecossistema · &ldquo;Não, o Tempo não é o senhor do conhecimento!&rdquo;
                  </p>
                </div>
              )}

              <div className="max-w-2xl">
                <FormattedRichText text={displayBody} />
              </div>

              {currentEdition && (
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    Curadoria:{' '}
                    <strong className="font-medium text-slate-800">
                      {currentEdition.authorName}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Atualizado em {formatDateTimePt(currentEdition.updatedAt?.toDate() || null)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-700">UID {currentEdition.shareUid}</span>
                </div>
              )}
            </article>

            {/* Right Margin Rail: Ficha Institucional & Governança */}
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  Ficha Institucional
                </p>
                <h3 className="text-base font-semibold text-slate-900">
                  Especificações do Ecossistema
                </h3>
              </div>

              <dl className="divide-y divide-slate-200 text-xs">
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Domínio Principal</dt>
                  <dd className="text-right font-mono text-slate-900">
                    <a
                      href="https://wazzimagiygg.com"
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                      className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                    >
                      wazzimagiygg.com
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Wiki Oficial</dt>
                  <dd className="text-right font-mono text-slate-900">
                    <a
                      href="https://wikiwazzimagiygg.wazzimagiygg.com/#/wiki/P%C3%A1gina_principal"
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                      className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                    >
                      wikiwazzimagiygg
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Versão Ativa</dt>
                  <dd className="text-right font-mono text-slate-900">Update WZM1.9</dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Licenças</dt>
                  <dd className="text-right text-slate-800">CC BY-SA 4.0 · GNU GPL v2.0+</dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Marco Legal</dt>
                  <dd className="text-right text-slate-800">LGPD · Marco Civil (Art. 15)</dd>
                </div>
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <dt className="text-slate-500">Curadoria</dt>
                  <dd className="text-right text-slate-800">
                    {currentEdition ? currentEdition.authorName : currentAuthorName || 'Equipe WazzimaGiygg'}
                  </dd>
                </div>
                {activeShareUid && (
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <dt className="text-slate-500">UID da Edição</dt>
                    <dd className="text-right font-mono text-slate-900 break-all">
                      {activeShareUid}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onOpenPrivacyModal('anti-tracking')}
                  className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    Escudo Anti-Rastreio
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPrivacyModal('lgpd')}
                  className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-slate-700" />
                    Portal LGPD &amp; Marco Civil
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            </aside>
          </section>

          {/* Real-Time Portal Metrics & Featured Projects */}
          {showLiveMetrics && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    Telemetria Editorial em Tempo Real
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Atividade Integrada na Central de Updates
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
                  <span>
                    <strong className="text-slate-950">{projects.length}</strong> projeto(s)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-slate-950">{updates.length}</strong> update(s)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-slate-950">{categories.length}</strong> categoria(s)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="text-slate-950">{WAZZIMAGIYGG_REPOSITORIES.length}</strong>{' '}
                    repositórios
                  </span>
                </div>
              </div>

              {highlightedProjects.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {highlightedProjects.map((proj) => {
                    const stats = projectActivityMap.get(proj.id);
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => onNavigateToProject(proj.id)}
                        className="text-left p-4 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-600 transition-colors space-y-2 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span className="font-semibold text-emerald-800">{proj.prefix}</span>
                          <span className="text-slate-500">
                            {stats?.count || 0} update(s)
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 truncate">
                          {proj.name}
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-2">
                          {proj.description || 'Projeto monitorado na planilha do ecossistema.'}
                        </p>
                        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                          <span>Último registro:</span>
                          <span className="font-mono text-slate-800">
                            {stats?.latestCode || '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Repositories & Portals Directory */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                Mapa de Plataformas
              </p>
              <h3 className="text-lg font-semibold text-slate-900">
                Repositórios e Portais do Ecossistema WazzimaGiygg
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {WAZZIMAGIYGG_REPOSITORIES.map((repo) => (
                <div
                  key={repo.id}
                  className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FolderGit2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <h4 className="text-sm font-semibold text-slate-900 truncate">
                          {repo.name}
                        </h4>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {repo.collections.length} coleções
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{repo.description}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-slate-500 truncate">{repo.repoSlug}</span>
                    <a
                      href={repo.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      referrerPolicy="no-referrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                    >
                      GitHub
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Published Shareable UID Editions Directory */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Links Compartilháveis por UID
            </p>
            <h3 className="text-lg font-semibold text-slate-900">
              Edições Publicadas do Ecossistema ({pages.length})
            </h3>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar link UID personalizado
            </button>
          )}
        </div>

        {pages.length === 0 ? (
          <div className="p-5 rounded-lg border border-dashed border-slate-300 bg-slate-50/50 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              Nenhuma edição personalizada com UID foi salva ainda. Você pode compartilhar o link
              direto da página oficial acima ou publicar um snapshot com UID exclusivo.
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleQuickPublishUidLink()}
                disabled={quickPublishing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-100 rounded-md hover:bg-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Publicar primeira edição UID
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {pages.map((edition) => {
              const editionUrl = buildEcosystemShareUrl(edition.shareUid);
              const isActive = activeShareUid === edition.shareUid;
              return (
                <div
                  key={edition.shareUid}
                  className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    isActive ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{edition.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-emerald-800 break-all">
                        UID {edition.shareUid}
                      </span>
                      {!edition.published && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[11px] text-amber-800 font-medium">Rascunho</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1">
                      {edition.subtitle || 'Sem subtítulo editorial.'}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                      Por {edition.authorName} · Atualizado em{' '}
                      {formatDateTimePt(edition.updatedAt?.toDate() || null)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectShareUid(edition.shareUid)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {isActive ? 'Visualizando' : 'Abrir edição'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(editionUrl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      {copiedUrl === editionUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar URL</span>
                        </>
                      )}
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditExisting(edition)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                          title="Editar edição UID"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingUid === edition.shareUid}
                          onClick={() => void handleDelete(edition.shareUid)}
                          className="p-1.5 text-rose-600 hover:text-rose-800 border border-slate-200 rounded-md hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          title="Excluir edição UID"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Admin Editor Modal for UID-Shareable Ecosystem Pages */}
      {isAdmin && editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Configurar página compartilhável do Ecossistema WazzimaGiygg"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingIsNew
                    ? 'Criar página compartilhável por UID · Ecossistema'
                    : `Editar edição UID (${draftUid})`}
                </h3>
                <p className="text-xs text-slate-500">
                  Qualquer visitante com o link <span className="font-mono">?eco=UID</span> poderá
                  acessar esta página quando publicada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                aria-label="Fechar editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEditor} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Identificador UID da URL (?eco=...)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftUid}
                      onChange={(e) => setDraftUid(e.target.value)}
                      disabled={!editingIsNew}
                      maxLength={128}
                      required
                      placeholder="ex.: 550e8400-e29b-41d4-a716-446655440000"
                      className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    {editingIsNew && (
                      <button
                        type="button"
                        onClick={() => setDraftUid(generateEcosystemShareUid())}
                        className="h-9 px-3 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 whitespace-nowrap cursor-pointer"
                      >
                        Gerar UUID
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Visibilidade</label>
                  <label className="h-9 px-3 border border-slate-300 rounded-lg flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draftPublished}
                      onChange={(e) => setDraftPublished(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>Publicada via UID</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Título</label>
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.ECOSYSTEM_TITLE_MAX}
                    required
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Lema / Citação institucional
                  </label>
                  <input
                    type="text"
                    value={draftMotto}
                    onChange={(e) => setDraftMotto(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.ECOSYSTEM_MOTTO_MAX}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Subtítulo / Resumo de abertura
                </label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.ECOSYSTEM_SUBTITLE_MAX}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <FormattedDescriptionEditor
                value={draftBody}
                onChange={setDraftBody}
                rows={8}
                maxLength={BLUEPRINT_LIMITS.ECOSYSTEM_BODY_MAX}
                label="Narrativa formatada sobre o Ecossistema WazzimaGiygg"
              />

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Projetos em destaque ({draftFeaturedIds.length}/
                    {BLUEPRINT_LIMITS.ECOSYSTEM_FEATURED_MAX})
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftIncludeMetrics}
                      onChange={(e) => setDraftIncludeMetrics(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>Exibir telemetria em tempo real</span>
                  </label>
                </div>

                {projects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {projects.map((proj) => {
                      const selected = draftFeaturedIds.includes(proj.id);
                      return (
                        <button
                          key={`feat-${proj.id}`}
                          type="button"
                          onClick={() => handleToggleFeaturedProject(proj.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {proj.prefix} · {proj.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {saveError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {saveError}
                </p>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Salvando...' : editingIsNew ? 'Publicar página UID' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Lock,
  Monitor,
  Palette,
  Puzzle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  SiteExtensionRecord,
  SiteSettingsRecord,
  SiteThemeId,
} from '../types';
import {
  BUILTIN_EXTENSIONS_CATALOG,
  DEFAULT_SITE_SETTINGS,
  resolveActiveSiteTheme,
  SESSION_BOT_AGENTS_EXTENSION_ID,
  SITE_THEME_CATALOG,
  SITE_THEMES_EXTENSION_ID,
} from '../utils/siteExtensions';
import { buildSecurityAuditReport, sanitizeTextForDisplay } from '../utils/securityHardening';

interface AdminSettingsModalProps {
  isPrimaryAdmin: boolean;
  extensions: SiteExtensionRecord[];
  extensionsLoaded: boolean;
  siteSettings: SiteSettingsRecord | null;
  onToggleExtension: (extensionId: string, nextEnabled: boolean) => Promise<void>;
  onSelectSiteTheme: (themeId: SiteThemeId) => Promise<void>;
  onSaveSiteSettings: (
    next: Omit<SiteSettingsRecord, 'id' | 'updatedBy' | 'updatedAt'>
  ) => Promise<void>;
  onClose: () => void;
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  isPrimaryAdmin,
  extensions,
  extensionsLoaded,
  siteSettings,
  onToggleExtension,
  onSelectSiteTheme,
  onSaveSiteSettings,
  onClose,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'extensions' | 'settings'>('extensions');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialSettings = siteSettings || {
    id: 'global',
    ...DEFAULT_SITE_SETTINGS,
    updatedBy: '',
    updatedAt: null,
  };

  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    initialSettings.announcementEnabled
  );
  const [announcementText, setAnnouncementText] = useState<string>(
    initialSettings.announcementText
  );
  const [readOnlyNoticeMode, setReadOnlyNoticeMode] = useState<boolean>(
    initialSettings.readOnlyNoticeMode
  );
  const [defaultProjectScope, setDefaultProjectScope] = useState<
    'today' | 'month' | 'year' | 'all'
  >(initialSettings.defaultProjectScope);
  const [updatesQueryLimit, setUpdatesQueryLimit] = useState<number>(
    initialSettings.updatesQueryLimit
  );
  const [strictSecurityMode, setStrictSecurityMode] = useState<boolean>(
    initialSettings.strictSecurityMode
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const mergedExtensions = useMemo(() => {
    return BUILTIN_EXTENSIONS_CATALOG.map((seed) => {
      const live = extensions.find(
        (ext) => ext.extensionId === seed.extensionId || ext.id === seed.extensionId
      );
      return {
        extensionId: seed.extensionId,
        name: live?.name || seed.name,
        description: live?.description || seed.description,
        category: live?.category || seed.category,
        enabled: live ? live.enabled : seed.defaultEnabled,
        activeTheme: live ? live.activeTheme : seed.defaultTheme,
        persistedInFirestore: Boolean(live),
      };
    });
  }, [extensions]);

  const themeExtension = mergedExtensions.find((e) => e.extensionId === SITE_THEMES_EXTENSION_ID);
  const effectiveThemeOnOpen = resolveActiveSiteTheme(extensions);
  const securityExtension = mergedExtensions.find(
    (e) => e.extensionId === 'wiki-security-hardening'
  );

  const securityAudit = useMemo(() => {
    return buildSecurityAuditReport({
      extensionsLoaded,
      strictSecurityMode: siteSettings ? siteSettings.strictSecurityMode : true,
      securityExtensionEnabled: securityExtension ? securityExtension.enabled : true,
      isPrimaryAdmin,
    });
  }, [extensionsLoaded, siteSettings, securityExtension, isPrimaryAdmin]);

  const handleToggle = async (extensionId: string, nextEnabled: boolean) => {
    if (!isPrimaryAdmin) return;
    setBusyId(extensionId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onToggleExtension(extensionId, nextEnabled);
      setFeedback(
        `Extensão ${nextEnabled ? 'ativada' : 'desativada'} e sincronizada em tempo real no Firebase.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao atualizar extensão no Firebase.');
    } finally {
      setBusyId(null);
    }
  };

  const handleThemePick = async (themeId: SiteThemeId) => {
    if (!isPrimaryAdmin) return;
    setBusyId(`theme-${themeId}`);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSelectSiteTheme(themeId);
      const themeDef = SITE_THEME_CATALOG.find((t) => t.id === themeId);
      setFeedback(
        `Tema "${themeDef?.name || themeId}" selecionado e salvo no Firebase para todos os acessos.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao selecionar tema.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onSaveSiteSettings({
        announcementEnabled,
        announcementText: sanitizeTextForDisplay(
          announcementText,
          BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX
        ),
        readOnlyNoticeMode,
        defaultProjectScope,
        updatesQueryLimit,
        strictSecurityMode: isPrimaryAdmin
          ? strictSecurityMode
          : initialSettings.strictSecurityMode,
        publicConfig: true,
      });
      setFeedback('Configurações administrativas salvas e sincronizadas em tempo real.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar as configurações.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-2 sm:p-4">
      <div
        role="dialog"
        aria-label="Configurações Administrativas e Extensões do Site"
        className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                Extensões &amp; Configurações de Administração
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Sincronização em tempo real via Firebase · Governança e temas do portal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Navigation */}
        <div className="px-4 sm:px-5 pt-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('extensions');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'extensions'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Puzzle className="w-3.5 h-3.5" />
            Extensões &amp; Temas ({mergedExtensions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('settings');
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'settings'
                ? 'border-emerald-700 text-emerald-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Gerenciamento &amp; Segurança da Wiki
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
          {feedback && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-red-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeSubTab === 'extensions' ? (
            <div className="space-y-4">
              {!isPrimaryAdmin ? (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 text-amber-950 flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Somente o <strong>primeiro administrador</strong> pode ativar, desativar ou
                    selecionar o tema nas extensões do site.
                  </span>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-slate-700 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    Todas as extensões são carregadas em tempo real pelo Firebase ao entrar no site.
                    O tema ativo selecionado aqui será carregado automaticamente para todos os
                    usuários.
                  </span>
                </div>
              )}

              {/* Extensions List */}
              <div className="space-y-3">
                {mergedExtensions.map((ext) => {
                  const isThemes = ext.extensionId === SITE_THEMES_EXTENSION_ID;
                  const isUpdating = busyId === ext.extensionId;

                  return (
                    <div
                      key={ext.extensionId}
                      className={`border rounded-xl p-3.5 sm:p-4 space-y-3 ${
                        ext.enabled
                          ? 'bg-white border-emerald-300'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {ext.extensionId === SESSION_BOT_AGENTS_EXTENSION_ID ? (
                              <Bot className="w-4 h-4 text-emerald-700 shrink-0" />
                            ) : ext.category === 'themes' ? (
                              <Palette className="w-4 h-4 text-emerald-700 shrink-0" />
                            ) : ext.category === 'security' ? (
                              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            ) : (
                              <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                            )}
                            <h3 className="text-sm font-semibold text-slate-900">{ext.name}</h3>
                            <span
                              className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                                ext.enabled
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {ext.enabled ? 'Ativada' : 'Desativada'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {ext.description}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400">
                            ID: {ext.extensionId} ·{' '}
                            {ext.persistedInFirestore
                              ? 'Sincronizada no Firebase'
                              : 'Padrão inicial (salve para gravar)'}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!isPrimaryAdmin || isUpdating}
                          onClick={() => void handleToggle(ext.extensionId, !ext.enabled)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            ext.enabled
                              ? 'bg-slate-900 text-white hover:bg-slate-800'
                              : 'bg-emerald-700 text-white hover:bg-emerald-800'
                          }`}
                        >
                          {isUpdating
                            ? 'Sincronizando...'
                            : ext.enabled
                            ? 'Desativar Extensão'
                            : 'Ativar Extensão'}
                        </button>
                      </div>

                      {/* Theme Selector inside Themes Extension */}
                      {isThemes && (
                        <div className="pt-3 border-t border-slate-200 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                              <Monitor className="w-3.5 h-3.5 text-slate-600" />
                              Tema carregado ao abrir o site:
                            </span>
                            <span className="font-mono text-[11px] text-emerald-800 font-semibold">
                              {
                                SITE_THEME_CATALOG.find((t) => t.id === effectiveThemeOnOpen)
                                  ?.name
                              }
                              {!ext.enabled && ' (extensão desativada)'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {SITE_THEME_CATALOG.map((theme) => {
                              const isSelected = (themeExtension?.activeTheme || 'default') === theme.id;
                              const isSavingTheme = busyId === `theme-${theme.id}`;

                              return (
                                <button
                                  key={theme.id}
                                  type="button"
                                  disabled={!isPrimaryAdmin || Boolean(busyId)}
                                  onClick={() => void handleThemePick(theme.id)}
                                  className={`text-left border rounded-lg p-2.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed space-y-2 ${
                                    isSelected
                                      ? 'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40'
                                      : 'border-slate-200 bg-white hover:border-slate-300'
                                  }`}
                                >
                                  {/* Authentic Mini Window & Taskbar Swatch */}
                                  <div
                                    className="h-12 rounded border border-slate-400 overflow-hidden flex flex-col justify-between"
                                    style={{ background: theme.desktopBackgroundCss }}
                                  >
                                    <div className="p-1 flex-1 flex items-center justify-center">
                                      <div
                                        className="w-full h-full flex flex-col overflow-hidden"
                                        style={{
                                          backgroundColor: theme.windowFrameBg,
                                          border: theme.windowBorderCss,
                                        }}
                                      >
                                        <div
                                          className="h-3 px-1 flex items-center justify-between text-[8px] font-bold"
                                          style={{
                                            background: theme.titlebarCss,
                                            color: theme.titleTextColor,
                                          }}
                                        >
                                          <span className="truncate">{theme.name}</span>
                                          <span aria-hidden="true">□ ×</span>
                                        </div>
                                        <div
                                          className="flex-1"
                                          style={{ backgroundColor: theme.windowBg }}
                                        />
                                      </div>
                                    </div>
                                    <div
                                      className="h-2 w-full flex items-center px-1"
                                      style={{
                                        background: theme.taskbarBgCss,
                                        borderTop: theme.taskbarBorderTopCss,
                                      }}
                                    >
                                      <span
                                        className="h-1.5 w-3 rounded-[1px]"
                                        style={{ background: theme.startBtnBgCss }}
                                      />
                                    </div>
                                  </div>

                                  <div className="space-y-0.5">
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-semibold text-slate-900 text-xs">
                                        {theme.name}
                                      </span>
                                      {isSelected && (
                                        <span className="text-[10px] font-mono text-emerald-800 font-semibold">
                                          {isSavingTheme ? 'Salvando...' : 'Selecionado'}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] font-mono text-slate-500">
                                      {theme.era}
                                    </p>
                                    <p className="text-[11px] text-slate-600 leading-snug">
                                      {theme.description}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Wiki Security Maturity Audit */}
              <div className="border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3 bg-slate-50/70">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                      Amadurecimento &amp; Auditoria de Segurança da Wiki
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-800 font-semibold tabular-nums">
                    {securityAudit.filter((c) => c.passed).length}/{securityAudit.length} ativas
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {securityAudit.map((check) => (
                    <div
                      key={check.id}
                      className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            check.passed ? 'text-emerald-700' : 'text-amber-600'
                          }`}
                        />
                        <span className="truncate">{check.label}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{check.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Admin Operational Settings Form */}
              <form
                onSubmit={handleSaveAdminSettings}
                className="border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-4 bg-white"
              >
                <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                  Configurações Gerais de Gerenciamento (Firestore)
                </h3>

                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={announcementEnabled}
                      onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    Exibir banner de aviso institucional no topo do site
                  </label>
                  <input
                    type="text"
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    disabled={!announcementEnabled}
                    maxLength={BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX}
                    placeholder="Ex: Janela de manutenção programada ou comunicado oficial do ecossistema..."
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Exibição Padrão de Projetos
                    </label>
                    <select
                      value={defaultProjectScope}
                      onChange={(e) =>
                        setDefaultProjectScope(
                          e.target.value as 'today' | 'month' | 'year' | 'all'
                        )
                      }
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="today">Data Atual (Hoje) — Recomendado</option>
                      <option value="month">Mês Atual</option>
                      <option value="year">Ano Atual</option>
                      <option value="all">Todos os Projetos</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Limite de Updates por Leitura
                    </label>
                    <select
                      value={updatesQueryLimit}
                      onChange={(e) => setUpdatesQueryLimit(Number(e.target.value))}
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value={100}>100 registros (Economia de cota)</option>
                      <option value={200}>200 registros (Padrão)</option>
                      <option value={350}>350 registros</option>
                      <option value={500}>500 registros (Máximo)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={readOnlyNoticeMode}
                      onChange={(e) => setReadOnlyNoticeMode(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    Destacar indicador de auditoria / manutenção para visitantes
                  </label>

                  <label
                    className={`flex items-center gap-2 ${
                      isPrimaryAdmin
                        ? 'text-slate-700 cursor-pointer'
                        : 'text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={strictSecurityMode}
                      disabled={!isPrimaryAdmin}
                      onChange={(e) => setStrictSecurityMode(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 disabled:opacity-60"
                    />
                    <span>
                      Modo de Segurança Estrita da Wiki (bloqueio de scripts, opener e sanitização)
                      {!isPrimaryAdmin && ' — Exclusivo do 1º Admin'}
                    </span>
                  </label>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    {savingSettings ? 'Salvando...' : 'Salvar Configurações'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-mono truncate">
            {isPrimaryAdmin ? '1º Administrador (Controle Total)' : 'Admin Convidado (2FA)'}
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

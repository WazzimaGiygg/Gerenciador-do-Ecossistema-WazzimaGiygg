import React, { useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  BookOpen,
  Copy,
  Check,
  Database,
  FileCode2,
  FileText,
  Folder,
  HelpCircle,
  Keyboard,
  Layers,
  Network,
  Palette,
  Search,
  Shield,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { DesktopInternalAppId } from './DesktopWorkspaceView';
import type { PrivacyModalTab } from './PrivacyShieldModal';

interface HelpWindowContentProps {
  onOpenApp?: (appId: DesktopInternalAppId) => void;
  onOpenPrivacyModal?: (tab: PrivacyModalTab) => void;
  onReplayThemeIntro?: () => void;
}

type HelpSectionId =
  | 'overview'
  | 'explorer'
  | 'shortcuts'
  | 'security'
  | 'readme';

interface HelpTopicItem {
  id: string;
  section: HelpSectionId;
  title: string;
  category: string;
  summary: string;
  steps: string[];
  actionLabel?: string;
  onAction?: () => void;
}

const REPOSITORY_README_TEXT = `# Central de Updates · WazzimaGiygg Desktop

Plataforma unificada de acompanhamento operacional, governança administrativa e ambiente de área de trabalho web (OS Workspace) para o ecossistema WazzimaGiygg.

## 1. Arquitetura & Stack
- Frontend: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion, jsPDF, QRCode
- Backend: Node.js + Express (server.ts) com CSP (base-uri 'self'; object-src 'none'), proteção anti-Wayback e verificação de nós de saída Tor (/api/security/tor-check)
- Persistência: Firebase Authentication (e-mail verificado + 2FA TOTP com comparação em tempo constante) e Cloud Firestore (16 coleções com validação rígida em firestore.rules)

## 2. Segurança & Barreiras Ativas
- Login obrigatório para leitura de qualquer dado operacional
- Menor privilégio: 1º Administrador exclusivo para convites/remoção de admins, equipe, reset de 2FA, categorias padrão, projetos, extensões e exclusão de usage_logs
- Ocultação para motores de busca & Anti-Wayback Machine (X-Robots-Tag, robots.txt, 410 Gone para sitemaps/feeds, Cache-Control: no-store, Clear-Site-Data, meta tags limpas)
- Barreiras contra Tor, Mullvad, Tails, I2P e detecção de ResistFingerprinting / Canvas / WebRTC
- Aviso de compatibilidade Chrome & Chromium (ChromiumCompatibilityGate)
- Bloqueio de iframe de mesma origem em atalhos do Desktop, proteção contra path traversal e sanitização de JSON/CSV em lotes
- Portal LGPD com inspeção de armazenamento local e higienização de sessão

## 3. Aplicativos do Desktop OS
- Planilha em Tempo Real & Relatório Diário com exportação PDF
- Editor de Texto (Word) com impressão isolada (#wzm-print-portal) e salvamento em json_files/documentos-word
- Editor de Imagens (MS Paint) com exportação JSON, PNG, JPG e GIF e salvamento em json_files/modelos-paint
- 14 Temas visuais com animação de boot & 52 Papéis de Parede (24 cenários, 15 gradientes e 13 padrões geométricos)
- Ecossistema WazzimaGiygg compartilhável por UID (?eco=<uid>)
- Monitor de Commits GitHub & Gestão das 3 Wikis
- Explorador de Arquivos Unificado:
  * Banco Central: coleções Firestore como pastas e JSONs classificados como arquivos de texto (.txt)
  * sistema > extensões > extensões: todas as extensões classificadas como Arquivos de aplicação editáveis (.app)
  * Ambiente de Rede: repositórios GitHub indexados e classificados por tipo
- Gerenciador de Tarefas (Ctrl+Shift+Esc) com aviso de estouro de pilha e uso > 200 MB de memória
- Campo Minado clássico & Central de Ajuda / README

## 4. Comandos do Repositório
- npm install                Instala dependências
- npm run dev                Inicia servidor Express + Vite na porta 3000
- npm run build              Gera bundle de produção em dist/
- npm run lint               Verifica tipos TypeScript (tsc --noEmit)
- npm run start              Executa servidor em modo produção
- npx eslint firestore.rules Valida regras de segurança do Firestore`;

export const HelpWindowContent: React.FC<HelpWindowContentProps> = ({
  onOpenApp,
  onOpenPrivacyModal,
  onReplayThemeIntro,
}) => {
  const [activeSection, setActiveSection] = useState<HelpSectionId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedReadme, setCopiedReadme] = useState(false);

  const topics = useMemo<HelpTopicItem[]>(
    () => [
      {
        id: 'topic-desktop-basics',
        section: 'overview',
        title: 'Como usar o Desktop OS e gerenciar janelas',
        category: 'Área de Trabalho',
        summary:
          'Cada recurso abre em uma janela independente com transições suaves de abertura, fechamento, minimização e maximização.',
        steps: [
          'Dê um clique duplo em qualquer ícone da área de trabalho ou abra os menus Iniciar, Wiki Not Pédia e Ferramentas na barra inferior.',
          'Arraste pela barra de título para mover e use o canto inferior direito para redimensionar qualquer janela.',
          'Clique com o botão direito no fundo da área de trabalho ou na barra de tarefas para acessar atalhos rápidos.',
        ],
        actionLabel: 'Abrir Planilha de Updates',
        onAction: onOpenApp ? () => onOpenApp('sheet') : undefined,
      },
      {
        id: 'topic-themes-intro',
        section: 'overview',
        title: 'Temas visuais e animação de inicialização',
        category: 'Personalização',
        summary:
          'O portal conta com 14 temas completos (Windows 1.0 ao 11, Wikidiota, Stardew Valley, Team Fortress 2 e Genshin Impact), cada um com sua própria animação de abertura.',
        steps: [
          'Abra "Temas do Desktop" no menu Iniciar ou edite a extensão site-themes.app dentro da pasta sistema > extensões > extensões.',
          'Clique em "Reproduzir introdução" nas opções do tema para rever a animação temática de boot a qualquer momento.',
        ],
        actionLabel: 'Reproduzir introdução do tema',
        onAction: onReplayThemeIntro,
      },
      {
        id: 'topic-sistema-extensoes',
        section: 'explorer',
        title: 'Pasta sistema > extensões > extensões e arquivos .app editáveis',
        category: 'Explorador de Arquivos',
        summary:
          'Todas as extensões do sistema ficam armazenadas dentro de sistema > extensões > extensões e são classificadas como "Arquivo de aplicação editável".',
        steps: [
          'Abra o Explorador de Arquivos e clique na unidade "sistema" (ou abra diretamente "Sistema & Extensões").',
          'Entre na pasta "extensões" e depois na subpasta interna "extensões".',
          'Dê um clique duplo em qualquer arquivo .app (como site-themes.app) para abrir o editor e modificar nome, descrição, categoria, status ativo ou tema padrão.',
          'Clique em "Salvar no Firebase" (disponível ao administrador principal) para persistir as alterações em tempo real.',
        ],
        actionLabel: 'Abrir sistema > extensões',
        onAction: onOpenApp ? () => onOpenApp('sistema') : undefined,
      },
      {
        id: 'topic-json-text',
        section: 'explorer',
        title: 'Banco Central: coleções como pastas e JSON como texto',
        category: 'Explorador de Arquivos',
        summary:
          'Os documentos do Firestore são organizados automaticamente como arquivos de texto (.txt) dentro de suas respectivas coleções.',
        steps: [
          'Acesse "Banco Central" no Explorador de Arquivos para navegar pelas pastas updates, projects, json_files, admin_invites e usage_logs.',
          'Use o visualizador Bloco de Notas para ler o conteúdo completo, copiar ou baixar em .txt e .json.',
        ],
        actionLabel: 'Abrir Explorador de Arquivos',
        onAction: onOpenApp ? () => onOpenApp('files') : undefined,
      },
      {
        id: 'topic-network-repos',
        section: 'explorer',
        title: 'Ambiente de Rede unificado para repositórios GitHub',
        category: 'Ambiente de Rede',
        summary:
          'Cada repositório GitHub aparece como um compartilhamento de rede navegável, com classificação automática por tipo de arquivo.',
        steps: [
          'Clique em "Ambiente de Rede" no Explorador para listar os repositórios disponíveis.',
          'Use os filtros de classificação (Pastas, Aplicações, Texto & JSON, Código-fonte, Imagens, Documentos, Outros) ou "Índice Unificado" para pesquisar em vários repositórios juntos.',
        ],
        actionLabel: 'Abrir Ambiente de Rede',
        onAction: onOpenApp ? () => onOpenApp('repos') : undefined,
      },
      {
        id: 'topic-keyboard-shortcuts',
        section: 'shortcuts',
        title: 'Atalhos de teclado e comandos de janela',
        category: 'Produtividade',
        summary:
          'Comandos rápidos de teclado para alternar janelas e inspecionar recursos do sistema operacional.',
        steps: [
          'Ctrl + M: Minimiza ou restaura todas as janelas abertas na área de trabalho.',
          'Ctrl + Shift + Esc: Abre imediatamente o Gerenciador de Tarefas do OS.',
          'Duplo clique na barra de título da janela: Alterna entre tamanho normal e maximizado.',
        ],
        actionLabel: 'Abrir Gerenciador de Tarefas (via botão direito)',
        onAction: onOpenApp ? () => onOpenApp('minesweeper') : undefined,
      },
      {
        id: 'topic-stack-memory',
        section: 'shortcuts',
        title: 'Avisos de estouro de pilha e uso de memória (> 200 MB)',
        category: 'Desempenho',
        summary:
          'O Gerenciador de Tarefas monitora continuamente a pilha de janelas abertas e o consumo do heap JS do navegador.',
        steps: [
          'Ao acumular muitas janelas simultâneas, o sistema exibe alerta preventivo de estouro de pilha e limita aberturas excessivas.',
          'Se o uso de memória ultrapassar 200 MB, um banner de aviso sugere fechar janelas pesadas ou liberar recursos no Gerenciador de Tarefas.',
        ],
      },
      {
        id: 'topic-login-2fa',
        section: 'security',
        title: 'Isolamento por login, 2FA TOTP e Anti-Wayback',
        category: 'Segurança',
        summary:
          'Nenhum dado do banco de dados ou painel é exibido antes da autenticação verificada, impedindo indexação e arquivamento externo.',
        steps: [
          'Usuários não autenticados visualizam apenas o portão de entrada isolado (nenhuma coleção do Firestore é consultada).',
          'Administradores devem validar o código TOTP de 6 dígitos para liberar operações de escrita e gerenciamento.',
          'Cabeçalhos HTTP e metadados bloqueiam o Wayback Machine (archive.org), bots arquivadores e crawlers.',
        ],
        actionLabel: 'Abrir Portal LGPD & Anti-Rastreio',
        onAction: onOpenPrivacyModal ? () => onOpenPrivacyModal('anti-tracking') : undefined,
      },
      {
        id: 'topic-tor-barrier',
        section: 'security',
        title: 'Barreiras contra navegadores Tor e redes anonimizadoras',
        category: 'Segurança de Rede',
        summary:
          'O servidor e o cliente verificam listas oficiais de Exit Nodes Tor e assinaturas de navegadores anonimizadores para bloquear acessos automatizados ou anônimos.',
        steps: [
          'O servidor valida o IP da requisição contra a lista atualizada de nós de saída da rede Tor e cabeçalhos suspeitos (.onion / Tails / Mullvad).',
          'No navegador, são verificadas inconsistências de fingerprint típico (RFP, bloqueio WebRTC, WebGL SwiftShader) com bloqueio imediato em caso de detecção.',
        ],
        actionLabel: 'Ver detalhes no Portal de Segurança',
        onAction: onOpenPrivacyModal ? () => onOpenPrivacyModal('lgpd') : undefined,
      },
    ],
    [onOpenApp, onOpenPrivacyModal, onReplayThemeIntro]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    return topics.filter((topic) => {
      if (!normalizedQuery && activeSection !== 'overview') {
        if (topic.section !== activeSection) return false;
      } else if (!normalizedQuery && activeSection === 'overview') {
        return topic.section === 'overview';
      }
      if (!normalizedQuery) return true;
      const hay = `${topic.title} ${topic.category} ${topic.summary} ${topic.steps.join(' ')}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [topics, activeSection, normalizedQuery]);

  const handleCopyReadme = async () => {
    try {
      await navigator.clipboard.writeText(REPOSITORY_README_TEXT);
      setCopiedReadme(true);
      window.setTimeout(() => setCopiedReadme(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const navItems: Array<{ id: HelpSectionId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Início & Desktop', icon: <HelpCircle className="w-4 h-4 shrink-0" /> },
    { id: 'explorer', label: 'Arquivos & Sistema', icon: <Folder className="w-4 h-4 shrink-0" /> },
    { id: 'shortcuts', label: 'Atalhos & Memória', icon: <Keyboard className="w-4 h-4 shrink-0" /> },
    { id: 'security', label: 'Segurança & Tor', icon: <Shield className="w-4 h-4 shrink-0" /> },
    { id: 'readme', label: 'README do Repositório', icon: <FileCode2 className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-[540px]">
      {/* Header Bar */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">
              Central de Ajuda &amp; Documentação (README)
            </h2>
            <p className="text-xs text-slate-600 truncate">
              Manual do Desktop OS, pasta sistema/extensões, segurança e referência do repositório
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar na ajuda e documentação..."
            className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-12">
        {/* Left Navigation Sidebar */}
        <aside className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/60 p-3 space-y-1">
          {navItems.map((item) => {
            const isActive = !normalizedQuery && activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSection(item.id);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-left transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-sky-700 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-200/70 font-medium'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {onOpenApp && (
            <div className="pt-4 mt-4 border-t border-slate-200 space-y-1.5">
              <p className="px-2 text-[11px] font-medium text-slate-500">
                Acessos Rápidos do OS
              </p>
              <button
                type="button"
                onClick={() => onOpenApp('sistema')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-700 hover:bg-slate-200/70 text-left cursor-pointer"
              >
                <AppWindow className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span className="truncate">Sistema &amp; Extensões (.app)</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('files')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-700 hover:bg-slate-200/70 text-left cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">Explorador de Arquivos</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('repos')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-700 hover:bg-slate-200/70 text-left cursor-pointer"
              >
                <Network className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                <span className="truncate">Ambiente de Rede</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Content Pane */}
        <div className="md:col-span-8 lg:col-span-9 p-5 overflow-y-auto max-h-[580px] space-y-5">
          {activeSection === 'readme' && !normalizedQuery ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    README.md do Repositório
                  </h3>
                  <p className="text-xs text-slate-600">
                    Documentação técnica sincronizada com a raiz do repositório
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyReadme()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedReadme ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar README</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Terminal className="w-3.5 h-3.5 text-sky-700" />
                    <span>Execução Local</span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-700">npm run dev</p>
                  <p className="text-[11px] text-slate-500">Servidor Express + Vite na porta 3000</p>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Layers className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Build &amp; Tipagem</span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-700">npm run build · npm run lint</p>
                  <p className="text-[11px] text-slate-500">Vite 8 + TypeScript rigoroso</p>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                    <span>Banco &amp; Regras</span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-700">firestore.rules</p>
                  <p className="text-[11px] text-slate-500">RBAC, TOTP e validação por blueprint</p>
                </div>
              </div>

              <pre className="p-4 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-xl overflow-x-auto leading-relaxed whitespace-pre-wrap select-text">
                {REPOSITORY_README_TEXT}
              </pre>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {normalizedQuery
                      ? `Resultados para "${searchQuery}"`
                      : navItems.find((n) => n.id === activeSection)?.label}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {filteredTopics.length} tópico(s) encontrado(s)
                  </p>
                </div>
                {activeSection === 'overview' && !normalizedQuery && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Palette className="w-3.5 h-3.5 text-sky-700" />
                    <span>14 Temas · 11 Apps Internos · Sistema OS</span>
                  </div>
                )}
              </div>

              {filteredTopics.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-medium text-slate-700">
                    Nenhum tópico correspondente à pesquisa.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 cursor-pointer"
                  >
                    Limpar pesquisa
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredTopics.map((topic) => (
                    <article
                      key={topic.id}
                      className="p-4 border border-slate-200 rounded-xl bg-white space-y-2.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">{topic.title}</h4>
                        <span className="text-[11px] font-medium text-slate-500">
                          {topic.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{topic.summary}</p>
                      <ul className="space-y-1.5 pl-4 list-disc text-xs text-slate-600 leading-relaxed">
                        {topic.steps.map((step, i) => (
                          <li key={`${topic.id}-step-${i}`}>{step}</li>
                        ))}
                      </ul>
                      {topic.actionLabel && topic.onAction && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={topic.onAction}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            <span>{topic.actionLabel}</span>
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

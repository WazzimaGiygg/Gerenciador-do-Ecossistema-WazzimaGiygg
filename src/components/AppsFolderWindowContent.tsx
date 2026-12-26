import React, { useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  Bomb,
  BookOpen,
  ChevronRight,
  Cpu,
  Database,
  FileText,
  Folder,
  GitCommitHorizontal,
  Globe,
  HelpCircle,
  Info,
  LayoutGrid,
  List,
  Monitor,
  Network,
  Palette,
  Play,
  Presentation,
  Search,
  Shapes,
  Sigma,
  Table2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { JsonFileRecord } from '../types';
import { formatBytes } from '../utils/firebaseTelemetry';
import {
  isWazzimaPaintPayload,
  parseImportedPaintJson,
  WazzimaPaintProjectV1,
} from '../utils/paintProject';
import {
  isWazzimaWordPayload,
  parseImportedWordJson,
  WazzimaWordDocumentV1,
} from '../utils/wordDocument';
import type { DesktopInternalAppId } from './DesktopWorkspaceView';

interface AppsFolderWindowContentProps {
  jsonFiles: JsonFileRecord[];
  onOpenApp: (appId: DesktopInternalAppId, maximized?: boolean) => void;
  onOpenWordWithDocument: (doc?: WazzimaWordDocumentV1) => void;
  onOpenPaintWithProject?: (project?: WazzimaPaintProjectV1) => void;
}

interface FolderAppEntry {
  id: DesktopInternalAppId;
  fileName: string;
  title: string;
  category: 'Produtividade' | 'Sistema & Arquivos' | 'Ecossistema' | 'Jogos & Ajuda';
  description: string;
  version: string;
  featured?: boolean;
  iconKey:
    | 'word'
    | 'calc'
    | 'impress'
    | 'draw'
    | 'math'
    | 'paint'
    | 'files'
    | 'sheet'
    | 'daily'
    | 'ecosystem'
    | 'sistema'
    | 'repos'
    | 'firebase'
    | 'commits'
    | 'users'
    | 'minesweeper'
    | 'help';
}

const FOLDER_APPS_CATALOG: FolderAppEntry[] = [
  {
    id: 'word',
    fileName: 'LibreOffice_Writer.app',
    title: 'LibreOffice Writer (Texto)',
    category: 'Produtividade',
    description:
      'Processador de texto inspirado no LibreOffice Writer com menus, régua, tabelas, estilos, navegador, legibilidade e exportação JSON/DOC/HTML/MD/TXT.',
    version: 'LibreOffice · Writer',
    featured: true,
    iconKey: 'word',
  },
  {
    id: 'calc',
    fileName: 'LibreOffice_Calc.app',
    title: 'LibreOffice Calc (Planilhas)',
    category: 'Produtividade',
    description:
      'Planilha multi-aba com fórmulas EN/PT-BR (SUM/SOMA, AVERAGE/MEDIA, IF/SE), gráficos de barras, ordenação e exportação CSV/JSON.',
    version: 'LibreOffice · Calc',
    featured: true,
    iconKey: 'calc',
  },
  {
    id: 'impress',
    fileName: 'LibreOffice_Impress.app',
    title: 'LibreOffice Impress (Slides)',
    category: 'Produtividade',
    description:
      'Editor de apresentações com organizador de slides, temas, notas do apresentador e modo tela cheia.',
    version: 'LibreOffice · Impress',
    featured: true,
    iconKey: 'impress',
  },
  {
    id: 'draw',
    fileName: 'LibreOffice_Draw.app',
    title: 'LibreOffice Draw (Vetor)',
    category: 'Produtividade',
    description:
      'Editor vetorial e de fluxogramas SVG com formas, setas, texto, grade magnética e exportação SVG/JSON.',
    version: 'LibreOffice · Draw',
    featured: true,
    iconKey: 'draw',
  },
  {
    id: 'math',
    fileName: 'LibreOffice_Math.app',
    title: 'LibreOffice Math (Fórmulas)',
    category: 'Produtividade',
    description:
      'Editor de equações e fórmulas matemáticas com biblioteca de símbolos, pré-visualização imediata e exportação .tex.',
    version: 'LibreOffice · Math',
    featured: true,
    iconKey: 'math',
  },
  {
    id: 'paint',
    fileName: 'Editor_de_Imagem_GIMP.app',
    title: 'Editor de Imagem (GIMP)',
    category: 'Produtividade',
    description:
      'Editor gráfico inspirado no GIMP com múltiplas camadas, 16 modos de mesclagem, filtros interativos e exportação JSON/PNG/JPG/WebP/GIF.',
    version: 'GIMP Studio',
    featured: true,
    iconKey: 'paint',
  },
  {
    id: 'files',
    fileName: 'Explorador_de_Arquivos.app',
    title: 'Explorador de Arquivos Unificado',
    category: 'Sistema & Arquivos',
    description:
      'Navegador estilo Windows para Banco Central (Firestore), pasta /sistema/extensões e Ambiente de Rede.',
    version: 'Core OS',
    iconKey: 'files',
  },
  {
    id: 'sheet',
    fileName: 'Planilha_Updates.app',
    title: 'Planilha de Atualizações em Tempo Real',
    category: 'Produtividade',
    description:
      'Planilha sincronizada da Central de Updates com filtros por projeto, data, categoria e edição rápida.',
    version: 'Realtime',
    iconKey: 'sheet',
  },
  {
    id: 'daily',
    fileName: 'Relatorio_Diario.app',
    title: 'Relatório Diário de Atualizações',
    category: 'Produtividade',
    description:
      'Boletim diário estruturado com descrição formatada e geração de PDFs oficiais.',
    version: 'Portal',
    iconKey: 'daily',
  },
  {
    id: 'ecosystem',
    fileName: 'Ecossistema_UID.app',
    title: 'Ecossistema WazzimaGiygg (UID)',
    category: 'Ecossistema',
    description:
      'Edições institucionais compartilháveis por UID e visões integradas de projetos.',
    version: 'Portal',
    iconKey: 'ecosystem',
  },
  {
    id: 'sistema',
    fileName: 'Sistema_Extensoes.app',
    title: 'Sistema & Extensões (.app)',
    category: 'Sistema & Arquivos',
    description:
      'Diretório /sistema/extensões/extensões com módulos editáveis de temas, segurança e bots.',
    version: 'System',
    iconKey: 'sistema',
  },
  {
    id: 'repos',
    fileName: 'Ambiente_de_Rede_GitHub.app',
    title: 'Ambiente de Rede (Repositórios)',
    category: 'Sistema & Arquivos',
    description:
      'Compartilhamentos de rede conectados diretamente aos repositórios oficiais no GitHub.',
    version: 'GitHub API',
    iconKey: 'repos',
  },
  {
    id: 'firebase',
    fileName: 'Banco_Firestore_JSON.app',
    title: 'Banco & Textos · Firestore',
    category: 'Sistema & Arquivos',
    description:
      'Administração de coleções, documentos JSON importados e consumo de cota Spark.',
    version: 'Spark',
    iconKey: 'firebase',
  },
  {
    id: 'commits',
    fileName: 'Monitor_Commits.app',
    title: 'Commits em Tempo Real · WazzimaGiygg',
    category: 'Ecossistema',
    description:
      'Acompanhamento de commits dos repositórios com promoção direta para a planilha.',
    version: 'GitHub',
    iconKey: 'commits',
  },
  {
    id: 'users',
    fileName: 'Gestao_Usuarios_Wikis.app',
    title: 'Gestão Unificada de Usuários (3 Wikis)',
    category: 'Ecossistema',
    description:
      'Consulta e administração centralizada de usuários integrados das três wikis.',
    version: 'Admin',
    iconKey: 'users',
  },
  {
    id: 'minesweeper',
    fileName: 'Campo_Minado.app',
    title: 'Campo Minado',
    category: 'Jogos & Ajuda',
    description:
      'Jogo clássico de Campo Minado com recordes locais e três níveis de dificuldade.',
    version: 'Clássico',
    iconKey: 'minesweeper',
  },
  {
    id: 'help',
    fileName: 'Central_de_Ajuda_README.app',
    title: 'Central de Ajuda & README',
    category: 'Jogos & Ajuda',
    description:
      'Manual de uso do Desktop, documentação completa do repositório e camadas de proteção.',
    version: 'Docs',
    iconKey: 'help',
  },
];

function renderAppEntryIcon(iconKey: FolderAppEntry['iconKey'], className = 'w-6 h-6') {
  switch (iconKey) {
    case 'word':
      return <FileText className={`${className} text-[#185abd]`} />;
    case 'calc':
      return <Table2 className={`${className} text-[#18a303]`} />;
    case 'impress':
      return <Presentation className={`${className} text-[#d04a02]`} />;
    case 'draw':
      return <Shapes className={`${className} text-[#c99200]`} />;
    case 'math':
      return <Sigma className={`${className} text-[#7c3aed]`} />;
    case 'paint':
      return <Palette className={`${className} text-rose-600`} />;
    case 'files':
      return <Folder className={`${className} text-amber-500 fill-amber-100`} />;
    case 'sheet':
      return <Table2 className={`${className} text-emerald-700`} />;
    case 'daily':
      return <BookOpen className={`${className} text-sky-700`} />;
    case 'ecosystem':
      return <Globe className={`${className} text-teal-700`} />;
    case 'sistema':
      return <Cpu className={`${className} text-indigo-700`} />;
    case 'repos':
      return <Network className={`${className} text-sky-700`} />;
    case 'firebase':
      return <Database className={`${className} text-emerald-700`} />;
    case 'commits':
      return <GitCommitHorizontal className={`${className} text-slate-700`} />;
    case 'users':
      return <Users className={`${className} text-violet-700`} />;
    case 'minesweeper':
      return <Bomb className={`${className} text-rose-700`} />;
    case 'help':
    default:
      return <HelpCircle className={`${className} text-sky-700`} />;
  }
}

export const AppsFolderWindowContent: React.FC<AppsFolderWindowContentProps> = ({
  jsonFiles,
  onOpenApp,
  onOpenWordWithDocument,
  onOpenPaintWithProject,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'details'>('grid');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedAppId, setSelectedAppId] = useState<string>('word');
  const [importError, setImportError] = useState<string | null>(null);
  const [propertiesApp, setPropertiesApp] = useState<FolderAppEntry | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    app: FolderAppEntry;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FOLDER_APPS_CATALOG;
    return FOLDER_APPS_CATALOG.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.fileName.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const savedWordJsonDocs = useMemo(() => {
    return jsonFiles.filter((jf) => {
      const payload = jf.payload as unknown;
      return isWazzimaWordPayload(payload) || jf.folder === 'documentos-word';
    });
  }, [jsonFiles]);

  const savedPaintJsonModels = useMemo(() => {
    return jsonFiles.filter((jf) => {
      const payload = jf.payload as unknown;
      return isWazzimaPaintPayload(payload) || jf.folder === 'modelos-paint';
    });
  }, [jsonFiles]);

  const selectedApp = useMemo(
    () => filteredApps.find((a) => a.id === selectedAppId) || filteredApps[0] || null,
    [filteredApps, selectedAppId]
  );

  const launchApp = (app: FolderAppEntry) => {
    if (app.id === 'word') {
      onOpenWordWithDocument(undefined);
    } else if (app.id === 'paint' && onOpenPaintWithProject) {
      onOpenPaintWithProject(undefined);
    } else {
      onOpenApp(app.id);
    }
  };

  const handleImportJsonDirectly = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const rawParsed = JSON.parse(text) as unknown;
      if (isWazzimaPaintPayload(rawParsed) && onOpenPaintWithProject) {
        const paintRes = parseImportedPaintJson(rawParsed, file.name.replace(/\.json$/i, ''));
        if (paintRes.ok === false) {
          setImportError(paintRes.error);
          return;
        }
        onOpenPaintWithProject(paintRes.project);
        return;
      }
      const parsed = parseImportedWordJson(rawParsed, file.name.replace(/\.json$/i, ''));
      if (parsed.ok === false) {
        setImportError(parsed.error);
        return;
      }
      onOpenWordWithDocument(parsed.doc);
    } catch {
      setImportError('Falha ao ler o arquivo JSON selecionado.');
    }
  };

  return (
    <div
      onClick={() => setContextMenu(null)}
      className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px] relative select-none"
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleImportJsonDirectly(e)}
        className="hidden"
      />

      {/* OS Address & Command Bar */}
      <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 rounded-t-xl">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="flex-1 min-w-[200px] h-8 px-2.5 bg-white border border-slate-300 rounded-lg flex items-center gap-1 text-xs">
            <Monitor className="w-3.5 h-3.5 text-slate-600 shrink-0 mr-1" />
            <button
              type="button"
              onClick={() => onOpenApp('files')}
              className="px-1.5 py-0.5 rounded hover:bg-slate-100 font-medium text-slate-700 whitespace-nowrap cursor-pointer"
            >
              Este Computador
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="px-1.5 py-0.5 font-mono font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <AppWindow className="w-3.5 h-3.5 text-[#185abd]" />
              <span>Aplicações</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar aplicações..."
              className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#185abd]"
            />
          </div>

          <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`h-8 px-2.5 inline-flex items-center gap-1 text-xs cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-sky-50 text-sky-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ícones</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('details')}
              className={`h-8 px-2.5 inline-flex items-center gap-1 text-xs border-l border-slate-200 cursor-pointer ${
                viewMode === 'details'
                  ? 'bg-sky-50 text-sky-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Detalhes</span>
            </button>
          </div>
        </div>
      </div>

      {/* Featured Word & Paint Editors Highlight Strip */}
      <div className="bg-[#f3f6fb] border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#185abd] text-white flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">
              Suíte LibreOffice & Estúdio Gráfico
            </h2>
            <p className="text-xs text-slate-600">
              Writer (texto), Calc (planilhas), Impress (slides), Draw (vetores), Math (fórmulas) e editor GIMP integrados.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => onOpenWordWithDocument(undefined)} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-[#185abd] hover:bg-[#144ba0] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <FileText className="w-3.5 h-3.5" /><span>Writer</span>
          </button>
          <button type="button" onClick={() => onOpenApp('calc')} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-[#18a303] hover:bg-[#148602] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Table2 className="w-3.5 h-3.5" /><span>Calc</span>
          </button>
          <button type="button" onClick={() => onOpenApp('impress')} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-[#d04a02] hover:bg-[#b54002] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Presentation className="w-3.5 h-3.5" /><span>Impress</span>
          </button>
          <button type="button" onClick={() => onOpenApp('draw')} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-[#c99200] hover:bg-[#ad7d00] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Shapes className="w-3.5 h-3.5" /><span>Draw</span>
          </button>
          <button type="button" onClick={() => onOpenApp('math')} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-[#7c3aed] hover:bg-[#6d28d9] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Sigma className="w-3.5 h-3.5" /><span>Math</span>
          </button>
          <button type="button" onClick={() => (onOpenPaintWithProject ? onOpenPaintWithProject(undefined) : onOpenApp('paint'))} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Palette className="w-3.5 h-3.5" /><span>GIMP</span>
          </button>
          <button type="button" onClick={() => importInputRef.current?.click()} className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#185abd]" /><span>.json</span>
          </button>
        </div>
      </div>

      {importError && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{importError}</span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="text-rose-600 hover:text-rose-900 font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Folder Body */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[340px]">
        <div className="lg:col-span-8 p-4 overflow-y-auto">
          {filteredApps.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-xs text-slate-500 space-y-2">
              <AppWindow className="w-8 h-8 text-slate-300" />
              <p>Nenhuma aplicação corresponde ao filtro atual.</p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredApps.map((app) => {
                const isSel = selectedApp?.id === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAppId(app.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      launchApp(app);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedAppId(app.id);
                      setContextMenu({ x: e.clientX, y: e.clientY, app });
                    }}
                    title={`${app.title} · Clique duplo para abrir`}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSel
                        ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-300'
                        : app.featured
                        ? 'bg-[#f8fbff] border-sky-200 hover:bg-sky-50'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center">
                      {renderAppEntryIcon(app.iconKey, 'w-6 h-6')}
                    </div>
                    <div className="space-y-0.5 w-full">
                      <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {app.title}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 truncate">
                        {app.fileName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-2.5">Aplicativo</th>
                  <th className="py-2 px-2.5">Arquivo (.app)</th>
                  <th className="py-2 px-2.5">Categoria</th>
                  <th className="py-2 px-2.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.map((app) => {
                  const isSel = selectedApp?.id === app.id;
                  return (
                    <tr
                      key={app.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAppId(app.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        launchApp(app);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedAppId(app.id);
                        setContextMenu({ x: e.clientX, y: e.clientY, app });
                      }}
                      className={`cursor-pointer ${
                        isSel ? 'bg-sky-50 text-sky-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        <span className="inline-flex items-center gap-2">
                          {renderAppEntryIcon(app.iconKey, 'w-4 h-4 shrink-0')}
                          <span>{app.title}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2.5 font-mono text-[11px] text-slate-600">
                        {app.fileName}
                      </td>
                      <td className="py-2 px-2.5 text-slate-600">{app.category}</td>
                      <td className="py-2 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            launchApp(app);
                          }}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer"
                        >
                          Abrir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Right Details & Saved Word JSON Documents Sidebar */}
        <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-4">
          {selectedApp && (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                  {renderAppEntryIcon(selectedApp.iconKey, 'w-5 h-5')}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">{selectedApp.title}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">
                    {selectedApp.fileName}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{selectedApp.description}</p>
              <div className="text-[11px] text-slate-500 flex items-center gap-2">
                <span>Categoria: {selectedApp.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{selectedApp.version}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => launchApp(selectedApp)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Executar aplicativo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPropertiesApp(selectedApp)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Propriedades</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick list of saved Word & Paint JSON files */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                Documentos & Modelos (.json)
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {savedWordJsonDocs.length + savedPaintJsonModels.length}
              </span>
            </div>
            {savedWordJsonDocs.length === 0 && savedPaintJsonModels.length === 0 ? (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Documentos do Word e modelos do Paint salvos no banco aparecem aqui. Use Importar
                .json para abrir arquivos do seu computador.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {savedWordJsonDocs.slice(0, 4).map((jf) => (
                  <button
                    key={jf.id}
                    type="button"
                    onClick={() => {
                      const parsed = parseImportedWordJson(jf.payload, jf.fileName);
                      if (parsed.ok) {
                        onOpenWordWithDocument(parsed.doc);
                      } else {
                        setImportError(parsed.error);
                      }
                    }}
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg hover:border-[#185abd] hover:bg-sky-50/50 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#185abd] shrink-0" />
                      <span className="text-[11px] font-mono text-slate-900 truncate">
                        {jf.fileName}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {formatBytes(jf.sizeBytes)}
                    </span>
                  </button>
                ))}
                {savedPaintJsonModels.slice(0, 4).map((jf) => (
                  <button
                    key={jf.id}
                    type="button"
                    onClick={() => {
                      const parsed = parseImportedPaintJson(jf.payload, jf.fileName);
                      if (parsed.ok) {
                        if (onOpenPaintWithProject) {
                          onOpenPaintWithProject(parsed.project);
                        } else {
                          onOpenApp('paint');
                        }
                      } else {
                        setImportError(parsed.error);
                      }
                    }}
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg hover:border-rose-500 hover:bg-rose-50/50 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Palette className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span className="text-[11px] font-mono text-slate-900 truncate">
                        {jf.fileName}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {formatBytes(jf.sizeBytes)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Folder Footer Status Bar */}
      <div className="bg-slate-50 border-t border-slate-200 rounded-b-xl px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
        <span>{filteredApps.length} aplicativo(s) em /Aplicações</span>
        <span>
          {selectedApp ? `${selectedApp.fileName} (${selectedApp.category})` : '/Aplicações'}
        </span>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${Math.min(
              contextMenu.x,
              typeof window !== 'undefined' ? window.innerWidth - 210 : contextMenu.x
            )}px`,
            top: `${Math.min(
              contextMenu.y,
              typeof window !== 'undefined' ? window.innerHeight - 140 : contextMenu.y
            )}px`,
          }}
          className="fixed z-[92] w-48 bg-white border border-slate-300 rounded-lg shadow-xl p-1 text-xs text-slate-800"
        >
          <button
            type="button"
            onClick={() => {
              launchApp(contextMenu.app);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-sky-50 hover:text-sky-900 text-left font-medium cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#185abd]" />
            <span>Abrir aplicativo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPropertiesApp(contextMenu.app);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-slate-100 text-left cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-slate-600" />
            <span>Propriedades</span>
          </button>
        </div>
      )}

      {/* App Properties Modal */}
      {propertiesApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Propriedades de ${propertiesApp.title}`}
          className="fixed inset-0 z-[96] bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setPropertiesApp(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-300 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {renderAppEntryIcon(propertiesApp.iconKey, 'w-4 h-4 shrink-0')}
                <span className="text-xs font-semibold text-slate-900 truncate">
                  Propriedades de {propertiesApp.fileName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPropertiesApp(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-slate-700 select-text">
              <p className="font-semibold text-slate-900">{propertiesApp.title}</p>
              <p className="text-slate-600 leading-relaxed">{propertiesApp.description}</p>
              <dl className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Caminho:</dt>
                  <dd className="font-mono text-slate-900">/Aplicações/{propertiesApp.fileName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Categoria:</dt>
                  <dd className="text-slate-900">{propertiesApp.category}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Versão / Motor:</dt>
                  <dd className="font-mono text-slate-900">{propertiesApp.version}</dd>
                </div>
              </dl>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = propertiesApp;
                  setPropertiesApp(null);
                  launchApp(target);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#185abd] rounded-lg hover:bg-[#144ba0] cursor-pointer"
              >
                Abrir Aplicativo
              </button>
              <button
                type="button"
                onClick={() => setPropertiesApp(null)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

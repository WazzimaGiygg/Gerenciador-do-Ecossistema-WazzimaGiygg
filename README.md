# Central de Updates · WazzimaGiygg Desktop

Plataforma unificada de acompanhamento operacional, governança administrativa e ambiente de área de trabalho web (OS Workspace) para o ecossistema **WazzimaGiygg**.

---

## Visão Geral

A **Central de Updates · WazzimaGiygg** combina um painel de atualizações em tempo real baseado em Firebase Firestore com uma interface completa de Sistema Operacional no navegador, oferecendo:

- **Isolamento por Login Obrigatório**: Nenhum dado operacional é carregado ou exibido sem sessão autenticada com e-mail verificado.
- **Administração com 2FA (TOTP)**: Administradores convidados passam por verificação em duas etapas (RFC 6238 TOTP) com segredo individual criptografado/protegido por regras do Firestore.
- **Ambiente Desktop Multijanelas**: Janelas flutuantes arrastáveis, redimensionáveis, minimizáveis e maximizáveis com transições suaves, grade 16×16 personalizável e 14 temas visuais completos com animações de introdução na inicialização.

---

## Funcionalidades Principais

### 1. Segurança, Privacidade e Barreiras de Rede
- **Bloqueio Anti-Wayback Machine & Anti-Arquivamento**: Cabeçalhos HTTP (`X-Robots-Tag`, `Cache-Control: no-store`, `Clear-Site-Data`), bloqueio de crawlers e arquivadores (`archive.org`, `ia_archiver`, `archive.today`, `megalodon.jp`) no servidor Express e em `public/_headers`.
- **Barreiras contra Navegadores Anonimizadores (Tor / Mullvad / Tails / I2P)**:
  - Verificação em tempo real no backend contra a lista oficial de Exit Nodes da rede Tor (`check.torproject.org/torbulkexitlist`) com cache em memória e proteção contra spoofing de `User-Agent` e cabeçalhos `.onion`.
  - Heurísticas no cliente para detecção de ResistFingerprinting (RFP), Canvas noise, WebGL SwiftShader/masking e bloqueio de WebRTC, acionando tela de bloqueio imediato quando identificado.
- **Portal LGPD & Anti-Rastreio**: Dossiê integrado de conformidade LGPD, auditoria de armazenamento local e higienização de contexto.

### 2. Aplicativos Integrados do Desktop OS
- **Planilha de Atualizações em Tempo Real**: Filtro por projeto, categoria, ano e pesquisa instantânea; criação/edição/exclusão em lote ou unitária e importação via CSV.
- **Relatório Diário & Exportação PDF**: Consolidação diária de updates com descrições formatadas e gerador de PDF em paisagem/retrato com caixas informativas e presets salvos.
- **Ecossistema WazzimaGiygg (UID)**: Páginas institucionais compartilháveis por identificador único (`?eco=<uid>` ou `#/ecossistema/<uid>`).
- **Commits GitHub em Tempo Real**: Monitoramento de repositórios e commits da conta `WazzimaGiygg` com visualização de diffs e promoção direta para update.
- **Gestão Unificada (3 Wikis) & Banco Firestore**: Painel administrativo de usuários, cotas diárias Spark, upload/gerenciamento de documentos JSON e registros de uso.
- **Explorador de Arquivos Unificado (Estilo OS)**:
  - **Banco Central**: Coleções do Firestore tratadas como pastas e todos os documentos JSON classificados como arquivos de texto (`.txt`), com visualizador Bloco de Notas.
  - **Pasta Principal `sistema`**: Contém a estrutura `sistema > extensões > extensões`, onde todas as extensões do portal são listadas e classificadas como **Arquivos de aplicação editáveis (`.app`)** com editor visual/JSON sincronizado ao Firestore.
  - **Ambiente de Rede**: Montagem de repositórios GitHub da organização/usuário como unidades de rede, indexação unificada de árvore de arquivos e classificação automática (`Pastas`, `Texto & JSON`, `Código-fonte`, `Imagens`, `Documentos`, `Outros`).
- **Gerenciador de Tarefas (`Ctrl+Shift+Esc`)**: Monitoramento em tempo real das janelas abertas, aviso de **estouro de pilha de janelas** e alerta automático de **uso excessivo de memória (> 200 MB)**.
- **Campo Minado**: Jogo clássico integrado com níveis Fácil, Médio e Difícil, marcação de bandeiras e recordes locais.
- **Central de Ajuda & README**: Guia pesquisável de uso, atalhos do OS, documentação de segurança e visualizador interno deste repositório.

### 3. Temas Clássicos & Animações de Boot
O tema global (definido pelo administrador principal na extensão `site-themes`) ou a preferência individual no Desktop aplica estética completa para:
- `Padrão Moderno`
- `Windows 1.0`, `Windows 3.1`, `Windows 95`, `Windows 98`, `Windows Me`, `Windows XP`, `Windows 7`, `Windows 10`, `Windows 11`
- `Wikidiota da Wikiomite`, `Stardew Valley`, `Team Fortress 2`, `Genshin Impact`

Cada tema reproduz uma animação de introdução dedicada ao abrir o portal ou ao clicar em **Reproduzir introdução**.

---

## Stack Tecnológica

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, jsPDF / jspdf-autotable
- **Backend / Dev Server**: Node.js + Express (`server.ts`) com middlewares de proteção de rede, headers de isolamento e proxy de verificação Tor (`/api/security/tor-check`, `/api/health`)
- **Banco e Autenticação**: Firebase Authentication + Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json`)

---

## Estrutura do Projeto

```text
.
├── public/
│   ├── _headers                # Cabeçalhos estáticos anti-arquivamento e segurança
│   └── robots.txt              # Bloqueio de indexadores e crawlers
├── src/
│   ├── components/             # Janelas, modais e aplicativos do OS
│   │   ├── DesktopWorkspaceView.tsx
│   │   ├── FileExplorerWindowContent.tsx
│   │   ├── HelpWindowContent.tsx
│   │   ├── MinesweeperWindowContent.tsx
│   │   ├── TaskManagerWindowContent.tsx
│   │   ├── ThemeIntroOverlay.tsx
│   │   └── ...
│   ├── config/
│   │   └── desktopCatalog.ts   # Atalhos padrão, menus Iniciar/Wiki/Ferramentas
│   ├── lib/
│   │   └── trackingNetworkRules.ts
│   ├── services/
│   │   └── githubCommitsService.ts
│   ├── utils/
│   │   ├── antiTracking.ts     # Proteções anti-Wayback, anti-rastreio e anti-Tor
│   │   ├── siteExtensions.ts   # Catálogo de extensões e 14 temas do OS
│   │   └── ...
│   ├── App.tsx                 # Orquestração de auth, Firestore e janelas do OS
│   └── types.ts                # Tipos e limites sincronizados com firebase-blueprint.json
├── firestore.rules             # Regras rígidas de validação e RBAC
├── firebase-blueprint.json     # Esquema canônico das coleções
├── server.ts                   # Servidor Express + integração Vite
└── README.md                   # Esta documentação
```

---

## Scripts e Execução Local

Instale as dependências e execute o servidor de desenvolvimento (porta `3000`):

```bash
npm install
npm run dev
```

Outros comandos disponíveis:

- `npm run build` — Compila o bundle de produção em `dist/`.
- `npm run lint` — Executa checagem estrita de tipos TypeScript (`tsc --noEmit`).
- `npm run start` — Inicia o servidor Express em produção via `server.ts`.

Consulte `.env.example` para as variáveis de ambiente suportadas (sem segredos embutidos no repositório).

---

## Atalhos de Teclado e Dicas Rápidas

- **`Ctrl + M`**: Minimiza ou restaura todas as janelas abertas no Desktop.
- **`Ctrl + Shift + Esc`**: Abre o Gerenciador de Tarefas do OS.
- **Botão direito na Área de Trabalho ou Barra de Tarefas**: Menu de contexto rápido (novo atalho, Gerenciador de Tarefas, Explorador de Arquivos, Sistema & Extensões, Central de Ajuda).
- **Explorador de Arquivos → `sistema > extensões > extensões`**: Duplo clique em qualquer arquivo `.app` abre o editor da extensão com alteração em tempo real no Firestore (para o administrador principal).

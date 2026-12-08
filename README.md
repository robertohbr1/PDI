# PDI Hub

Sistema web corporativo para cadastramento, validação e acompanhamento de **Planos de Desenvolvimento Individual (PDIs)**, estruturado sobre a metodologia **70-20-10** e integrado à gestão de competências, desempenho, sucessão e aprendizagem.

## Principais Funcionalidades

- **Gestão de PDIs, Wizard Autoral e Co-criação (`v7`)**: criação guiada pelo avaliado em `/pdis/novo-wizard` (reflexão, autodiagnóstico 180°, backlog, validador SMART, ações 70-20-10 e acordo de apoio), home **Minha Jornada** (`/` na visão Colaborador), co-criação em thread (comentários/sugestões aceitas ou recusadas), histórico de versões com diff estrutural, pedido de revisão de PDI ativo pelo avaliado, modalidades `career_pdi`, `onboarding_30_60_90`, `succession` e `pip`, ciência formal e workflow de aprovação.
- **Metodologia 70-20-10 e Evidências**: equilíbrio entre prática (70%), mentoria/trocas (20%) e aprendizagem formal (10%), recomendações automáticas por competência/orçamento e anexo de links externos ou arquivos (até 5 MB em disco).
- **Trilhas, Competências 180° e Simulador de Carreira**: matriz de competências esperadas por cargo, avaliação **180°** (autoavaliação + gestor), evolução longitudinal por ciclo (`/colaboradores/:id`), mapa de lacunas e simulador de prontidão para cargos-alvo (`/carreira`) com geração de rascunho de PDI.
- **Feedback Moderno 180° → Motor de PDI e OKRs (`/estrategia-feedback`)**: registro estruturado nos frameworks `SBI`, `Feedforward`, `Start/Stop/Continue` e `CNV`, **Coach de Qualidade & Anti-Viés** ao vivo, controle de privacidade (`shared`, `draft`, `private_manager_hr`), *Pull Feedback 180°* (`feedback_requests`), diálogo com ciência/avaliação de utilidade, geração completa de PDI em 70-20-10 com rastreabilidade bidirecional (`feedback_pdi_links`) e vínculo a OKRs estratégicos.
- **Desempenho (9-Box), Risco de Retenção e Sucessão**: avaliações de desempenho × potencial com comitê de calibração 9-Box, matriz de risco de saída × impacto da perda, cobertura de bancada (*bench strength*) e vínculo de PDI de sucessão.
- **Treinamentos, Alçadas, Kirkpatrick e Mentoria Estruturada**: catálogo interno/externo, orçamento departamental por ciclo, fluxo de solicitações com alçada dupla (> R\$ 1.500 exige RH), avaliações Kirkpatrick Nível 1 (Reação/NPS) e Nível 3 (Aplicação Prática), além de capacidade por mentor (`maxMentees`), solicitação/aceite e sessões de mentoria separadas dos 1:1 de gestão.
- **Compliance, Operações em Lote e Auditoria Global**: requisitos e certificações obrigatórias (`/compliance`) com alertas de expiração, importação em massa de colaboradores via CSV HRIS, atribuição em lote de templates (`/auditoria-operacoes`) e trilha transversal `global_audit_logs`.
- **Engajamento, Templates e Relatórios**: notificações internas, caixa de saída simulada de e-mails (`email_outbox`), varredura automática de prazos/check-ins/vencimentos/feedbacks, templates reutilizáveis de PDI, relatórios executivos, exportação CSV (UTF-8 com BOM, delimitador `;`) e impressão A4.
- **Rotina Contínua, Ecossistema e IA Governada (`v7`)**: Diário de Aprendizagem & Brag Document, Pulso Semanal Assíncrono com alerta de risco, 1:1 Colaborativo (`/1-on-1`) com tópicos recorrentes e exportação `.ics`, Marketplace Interno 70% (`/oportunidades`) com matching por lacuna, Mural de Kudos (`/mural-reconhecimento`), Assistente de IA plugável (`HeuristicAiProvider` / `OpenAiCompatibleAiProvider`) com mascaramento de PII e auditoria, Integrações Slack/Teams + LMS Sync (`/integracoes`), além de **People Analytics — PDI Autoral** em `/relatorios`.
- **Simulação de Personas**: seletor de visão no topo da aplicação (`RH / People`, `Gestor` e `Colaborador`) sem necessidade de autenticação externa no protótipo.

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| Runtime | Node.js `>= 22.15` (módulo nativo `node:sqlite`), TypeScript 5.8 (`strict` + `noUncheckedIndexedAccess`), ESM (`"type": "module"`) |
| Backend | Express 5, Zod 3, SQLite (`DatabaseSync` em modo WAL) |
| Frontend | React 19, React Router 7, Tailwind CSS 4 (`@tailwindcss/vite`), Lucide React, Vite |
| Testes | Vitest 3 (`environment: 'node'`), Supertest 7 |

## Pré-requisitos e Execução

1. Instale o **Node.js 22.15 ou superior** (obrigatório para `node:sqlite`).
2. Instale as dependências:
   ```bash
   npm install
   ```

### Scripts Disponíveis (`package.json`)

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Sobe API (`tsx watch src/server/index.ts`, porta `3001`) e Vite (`5173`, proxy `/api` -> `http://localhost:3001`) em paralelo |
| `npm run dev:server` | Sobe apenas o servidor Express em modo watch |
| `npm run dev:client` | Sobe apenas o frontend Vite |
| `npm run build` | Compila frontend (`dist/client`) e backend (`dist/server`) |
| `npm start` | Inicia o servidor compilado (`node dist/server/server/index.js`) servindo API e frontend estático |
| `npm run seed` | Executa migrações e popula dados iniciais idempotentes (`src/server/db/runSeed.ts`) |
| `npm run typecheck` | Verifica tipos do cliente/shared/testes (`tsconfig.json`) e do servidor (`tsconfig.server.json`) |
| `npm run lint` | Executa ESLint em `src` e `tests` |
| `npm run format` | Formata `src` e `tests` com Prettier |
| `npm test` | Executa toda a suíte Vitest (`tests/**/*.test.ts`) |

No Windows, também é possível iniciar diretamente com [`exec.bat`](./exec.bat), que instala dependências se faltarem, compila o projeto se `dist/` não existir, sobe o servidor na porta `3001` e abre o navegador assim que `/api/health` responder `200`.

## Variáveis de Ambiente

| Variável | Padrão | Finalidade |
| --- | --- | --- |
| `PORT` | `3001` | Porta HTTP do servidor Express |
| `PDI_DB_PATH` | `data/pdi.sqlite` | Caminho do arquivo SQLite (aceita `:memory:` em testes) |
| `PDI_UPLOADS_DIR` | `data/uploads` | Diretório onde arquivos de evidência são gravados em disco |
| `PDI_AI_API_KEY` | *(vazio — usa modo heurístico offline)* | Chave opcional para provedor externo compatível com OpenAI |
| `PDI_AI_BASE_URL` | `https://api.openai.com/v1` | URL base opcional do provedor de IA |
| `PDI_AI_MODEL` | `gpt-4o-mini` | Modelo opcional usado quando `PDI_AI_API_KEY` estiver definido |

## Estrutura de Diretórios

```text
.
├── data/                       # Banco SQLite local, backups pré-migração e uploads (ignorado no Git)
├── docs/                       # Documentação técnica e guias de extensão
├── src/
│   ├── shared/                 # Tipos, schemas Zod e regras puras compartilhadas (cliente + servidor)
│   ├── server/
│   │   ├── db/                 # Conexão SQLite, schema v1, migrações v2+, backup e seeds
│   │   ├── middleware/         # Tratamento global de erros (HttpError/Zod/SQLite) e parsing de entrada
│   │   ├── repositories/       # Acesso a dados SQLite (26 repositórios por domínio)
│   │   ├── services/           # Regras orquestradas (9 serviços: workflow, notificações, storage, recomendações, feedback -> PDI, wizard, jornada, IA e integrações)
│   │   ├── routes/             # Routers Express modulares (20 módulos)
│   │   ├── app.ts              # Factory createApp(db, options) desacoplada de listen()
│   │   └── index.ts            # Bootstrap, backup, seed, sweep periódico e shutdown gracioso
│   └── client/
│       ├── api/                # Clientes HTTP tipados (8 módulos: client.ts, v2..v5Client.ts, feedbackClient.ts, journeyClient.ts e ecosystemClient.ts)
│       ├── components/         # Layout, modais, gráficos, barras de workflow/governança, co-criação, wizard, Coach e impressão
│       ├── context/            # PersonaContext (simulação de perfis)
│       └── pages/              # Páginas React Router (26 páginas / 26 rotas)
└── tests/                      # Testes unitários, de API (Supertest) e de migração SQLite (16 suítes / 49 testes)
```

## Índice da Documentação

- **[Guia para Inclusão de Novos Recursos](./docs/GUIA_NOVOS_RECURSOS.md)** — passo a passo completo (shared -> banco -> repositório -> service -> rota -> cliente HTTP -> UI/persona -> testes) e receitas rápidas.
- **[Arquitetura do Sistema](./docs/ARQUITETURA.md)** — fluxo entre camadas, responsabilidades, padrões adotados e armadilhas técnicas (ESM `.js`, `noUncheckedIndexedAccess`, Express 5).
- **[Banco de Dados e Migrações](./docs/BANCO_DE_DADOS.md)** — diagrama ER, catálogo das 50 tabelas SQLite (Schema v7), backup automático e procedimento seguro para criar migrações (`v8+`).
- **[Referência da API HTTP](./docs/API.md)** — convenções, contrato padronizado de erros, comportamento de personas e catálogo de todos os endpoints em `/api`.
- **[Guia de Testes](./docs/TESTES.md)** — as 14 suítes existentes, padrões com SQLite `:memory:` e templates para novos testes.

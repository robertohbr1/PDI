# Arquitetura do Sistema

O **PDI Hub** adota uma arquitetura modular em **monorepo único TypeScript**, dividida em três pastas principais sob `src/`: **`shared`**, **`server`** e **`client`**.

## Visão Geral das Camadas

```mermaid
flowchart LR
  UI["Frontend React 19 (src/client/pages e components)"] --> API["Clientes HTTP (src/client/api/*Client.ts)"]
  API -->|"fetch /api/*"| Routes["Rotas Express 5 (src/server/routes)"]
  Routes --> Services["Serviços (src/server/services)"]
  Routes --> Repos["Repositórios (src/server/repositories)"]
  Services --> Repos
  Repos --> DB[("SQLite via node:sqlite")]
  Services --> FS[("Disco local: data/uploads")]
  Shared["Camada Compartilhada (src/shared)"] -.->|"Tipos, Zod e Regras Puras"| UI
  Shared -.->|"Tipos, Zod e Regras Puras"| Routes
  Shared -.->|"Regras Puras"| Services
  Shared -.->|"Regras Puras"| Repos
```

## Responsabilidades por Camada

### 1. `src/shared/` — Núcleo Isomórfico

Contém contratos e lógica pura sem dependência de `node:*`, `express` ou APIs exclusivas de navegador (`window`, `document`), organizados em 46 módulos por domínio:

- **Tipos e rótulos de domínio**: `types.ts`, `catalogTypes.ts`, `learningTypes.ts`, `engagementTypes.ts`, `careerPathTypes.ts`, `recommendationTypes.ts`, `talentGovernanceTypes.ts`, `growthTypes.ts`, `trainingGovernanceTypes.ts`, `enterpriseOpsTypes.ts`, `feedbackTypes.ts`, `journeyTypes.ts` e `ecosystemTypes.ts`. Exportam interfaces DTO (`camelCase`) e dicionários `*_LABELS` para exibição em PT-BR na UI e em CSVs.
- **Validação (Zod)**: `schemas.ts`, `catalogSchemas.ts`, `learningSchemas.ts`, `engagementSchemas.ts`, `careerPathSchemas.ts`, `talentGovernanceSchemas.ts`, `growthSchemas.ts`, `trainingGovernanceSchemas.ts`, `enterpriseOpsSchemas.ts`, `feedbackSchemas.ts`, `journeySchemas.ts` e `ecosystemSchemas.ts`. Validam payloads no backend e fornecem os tipos `*Input` consumidos pelos formulários e clientes HTTP do frontend.
- **Regras de negócio puras**:
  - `pdiMetrics.ts`: cálculo de progresso, atraso/vencimento, equilíbrio 70-20-10 e normalização de status/progresso da ação.
  - `workflow.ts`: máquina de estados (`canTransitionPdi`), bloqueio de edição (`isPdiLockedForEditing`) e validação pré-envio (`validateBeforeSubmit`).
  - `competencyGap.ts`: nível efetivo (gestor sobrepõe autoavaliação na avaliação 180°), cálculo de lacuna e agregação departamental.
  - `nineBox.ts`: classificação da matriz 3x3 (desempenho x potencial).
  - `budget.ts`: resumo orçamentário por departamento e ciclo.
  - `evidenceRules.ts`: extensões permitidas, limite de 5 MB, sanitização de nome de arquivo e validação de upload.
  - `templateInstantiation.ts`: materialização de objetivos/ações de template a partir de uma data base.
  - `csvExport.ts`: geração de CSV com BOM UTF-8 (`\uFEFF`) e delimitador `;`.
  - `careerPathRules.ts` e `recommendationRules.ts`: aderência de carreira, ranqueamento de treinamentos/mentores e sugestões práticas 70-20-10.
  - `talentGovernanceRules.ts`, `growthRules.ts` e `trainingGovernanceRules.ts`: retenção/sucessão, delta longitudinal, carry-over de pendências, alçada dupla (> R\$ 1.500) e eficácia Kirkpatrick.
  - `enterpriseOpsRules.ts`: limite de capacidade por mentor (`canAcceptMentorship`), cálculo de validade de certificações e parser CSV HRIS (`parseEmployeesCsv`).
  - `feedbackCoach.ts`: avaliação de qualidade & detecção de termos enviesados (`evaluateFeedbackQuality`), ratio reconhecimento:construtivo e agrupamento Feedback → PDI (`groupFeedbacksForPdi`).
  - `smartGoalRules.ts`, `pulseRules.ts`, `pdiVersionDiff.ts`, `opportunityMatchingRules.ts`, `piiMasking.ts` e `icsGenerator.ts`: validação SMART, análise de tendência de pulso e nudges da jornada, diff estrutural entre versões de PDI, matching 70% por lacunas, mascaramento de PII pré-IA e geração RFC 5545 (`.ics`).

### 2. `src/server/` — Backend Express + SQLite

- **Bootstrap (`src/server/index.ts`)**:
  1. Resolve caminho do banco (`resolveDefaultDbPath()`).
  2. Executa `backupBeforeMigration(dbPath)` antes de alterar o schema.
  3. Abre o SQLite (`openDatabase`), executa `initializeDatabase(db)` (schema base v1 + `runMigrations(db)`).
  4. Roda `seedIfEmpty(db)`, `seedCatalogIfEmpty(db)` e `seedV7IfEmpty(db)` de forma idempotente.
  5. Executa `NotificationService.runDeadlineSweep()` na subida e agenda um `setInterval` a cada 1 hora (`3_600_000 ms`, com `.unref()`).
  6. Cria o app via `createApp(db, { staticDir })`, sobe o servidor HTTP e trata `SIGINT`/`SIGTERM` fechando o banco.
- **Aplicação Express (`src/server/app.ts`)**:
  - `createApp(db, options)` é desacoplado de `app.listen()` para permitir testes integrados com Supertest em banco `:memory:`.
  - Aplica `securityHeaders` antes das rotas, registra parser `express.json({ limit: '8mb' })` antes do global para `/api/actions/:actionId/evidences/file` (upload base64) e `express.json({ limit: '1mb' })` para o restante.
  - Monta os 20 routers (`/api/dashboard`, `/api/employees`, `/api/cycles`, e demais routers sob `/api`, com `createPdiCollabRouter` montado antes de `createPdisRouter` para `/api/pdis/wizard`).
  - Quando `options.staticDir` existe (`dist/client`), serve arquivos estáticos e fallback SPA (`index.html`) para GETs fora de `/api`.
  - Finaliza a cadeia com `errorHandler`.
- **Middleware (`src/server/middleware/`)**:
  - `securityHeaders.ts`: aplica cabeçalhos defensivos (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
  - `errorHandler.ts`: define `HttpError(statusCode, code, message, details?)`, `parsePositiveIntParam`, converte `ZodError` em HTTP `400 VALIDATION_ERROR`, mapeia erros de `UNIQUE` / `FOREIGN KEY` do SQLite em HTTP `409`, e loga erros não tratados (`500`) em JSON estruturado.
  - `validate.ts`: `parseBody(schema, payload)`, `parseOptionalPositiveInt` e `parseOptionalString`.
- **Repositórios (`src/server/repositories/`)**:
  - 26 classes que recebem `DatabaseSync` no construtor (incluindo `PdiCollabRepository`, `EmployeeJourneyRepository`, `MarketplaceRepository`, `KudosRepository` e `IntegrationRepository` na v7).
  - Convertem linhas SQLite (`*Row` em `snake_case`) para DTOs tipados (`camelCase`) via funções `map*Row`.
- **Serviços (`src/server/services/`)**:
  - `WorkflowService`: valida transição e pré-requisitos, atualiza status + grava evento em `pdi_workflow_events`, registra snapshot em `pdi_versions` e dispara notificações.
  - `NotificationService`: cria notificações + registros em `email_outbox` e executa `runDeadlineSweep` com chaves `dedupe_key` determinísticas (prazos, check-ins, certificações, solicitações de feedback e feedbacks pendentes).
  - `FileStorageService`: decodifica base64, valida via `evidenceRules.ts`, grava arquivos com UUID em `PDI_UPLOADS_DIR` e resolve/remove arquivos com `path.basename` contra path traversal.
  - `RecommendationService`: simula prontidão para cargos-alvo e gera recomendações/PDIs 70-20-10 cruzando lacunas, templates, mentores e orçamento.
  - `FeedbackToPdiService`: converte feedbacks em objetivos ou gera PDIs completos agrupando feedbacks por competência com ações 70-20-10, OKR e rastreabilidade (`feedback_pdi_links`).
  - `PdiWizardService`, `JourneyService`, `AiAssistantService` e `IntegrationService` (`v7`): criação transacional via Wizard SMART, visão agregada "Minha Jornada" + alertas de pulso, assistente de IA plugável (`HeuristicAiProvider` / `OpenAiCompatibleAiProvider`) com mascaramento de PII e despacho de webhooks/LMS Sync.

### 3. `src/client/` — Frontend React + Tailwind v4

- **Roteamento (`src/client/App.tsx`)**: `BrowserRouter` com 26 páginas (26 rotas declaradas, incluindo `HomeRoute` que alterna `MyJourneyPage` para `employee` e `DashboardPage` para `manager`/`hr`) e fallback `<Navigate to="/" replace />`.
- **Estado de Perfil (`src/client/context/PersonaContext.tsx`)**: gerencia `ActivePersona` (`hr`, `manager`, `employee`) persistida no `localStorage` (`pdi_hub_active_persona_v2`) e fornece `employees` e `managers` para o seletor de visão.
- **Shell e Navegação (`src/client/components/Layout.tsx`)**: define `NAV_GROUPS` com `roles: PersonaRole[]` por item de menu, barra superior com seletor de visão simulada e `NotificationBell` (polling/leitura de notificações).
- **Clientes HTTP (`src/client/api/`)**: `client.ts` (API v1 + helpers `requestJson<T>`, `toQueryString`, `ApiError`, `formatDateBr`), `v2Client.ts`, `v3Client.ts`, `v4Client.ts`, `v5Client.ts`, `feedbackClient.ts`, `journeyClient.ts` e `ecosystemClient.ts`.
- **Impressão (`src/client/index.css` e `PdiPrintView.tsx`)**: regras `@media print` com `.no-print`, `.print-only` e `.print-break-inside-avoid` para layout A4.

## Convenções Técnicas e Armadilhas

1. **Imports relativos exigem extensão `.js`**: `tsconfig.server.json` usa `"module": "NodeNext"` e `"moduleResolution": "NodeNext"` em projeto ESM (`"type": "module"`). Mesmo importando arquivos `.ts`, escreva sempre `./arquivo.js` ou `../../shared/types.js`.
2. **`noUncheckedIndexedAccess: true` ativo**: acessos como `arr[0]` ou `record[key]` retornam `T | undefined` em tempo de compilação. Sempre faça narrowing antes de usar.
3. **Express 5 e erros**: erros síncronos ou assíncronos lançados dentro dos handlers de rota vão automaticamente para `errorHandler`, sem precisar de wrapper `try/catch` para repassar ao `next(err)`.
4. **Caminho do build do servidor**: `tsconfig.server.json` define `rootDir: "src"` e `outDir: "dist/server"`, portanto `src/server/index.ts` compila para `dist/server/server/index.js`.
5. **Arquivos enxutos e modulares**: evite concentrar novos domínios em `types.ts`, `schemas.ts` ou `v2Client.ts`; prefira criar arquivos por domínio (como `learningTypes.ts`, `learningSchemas.ts`, `learningRepository.ts`, `routes/learning.ts`).
6. **Persistência e upload**: evidências em arquivo não usam `multipart/form-data`, e sim JSON com `contentBase64`; se um novo recurso enviar arquivos grandes em base64, lembre-se de configurar um `express.json({ limit: ... })` específico antes do middleware global de `1mb` em `src/server/app.ts`.

## Próximos Passos

- Para implementar um novo recurso seguindo essas camadas, consulte o [Guia para Inclusão de Novos Recursos](./GUIA_NOVOS_RECURSOS.md).
- Para detalhes de tabelas e migrações, consulte [Banco de Dados e Migrações](./BANCO_DE_DADOS.md).

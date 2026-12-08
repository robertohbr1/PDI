# Guia para Inclusão de Novos Recursos

Este guia descreve o passo a passo padrão para adicionar novas funcionalidades ao **PDI Hub** de ponta a ponta, mantendo alinhamento com a arquitetura, tipagem estrita e cobertura de testes do projeto.

> Leia antes: [Arquitetura do Sistema](./ARQUITETURA.md) para entender as convenções (`import ...js`, `noUncheckedIndexedAccess`, limite JSON de `1mb`, etc.).

## Checklist Rápido

Ao criar um recurso completo (novo domínio com tabela, API e tela), normalmente você tocará nos seguintes pontos:

1. `src/shared/<dominio>Types.ts` — interfaces DTO e dicionários `*_LABELS`
2. `src/shared/<dominio>Schemas.ts` — schemas Zod de entrada e tipos `*Input`
3. `src/shared/<dominio>Rules.ts` *(opcional)* — cálculos e validações puras
4. `src/server/db/migrations.ts` — nova versão (`CURRENT_SCHEMA_VERSION`) + `seedCatalog.ts` *(se houver carga inicial)*
5. `src/server/repositories/<dominio>Repository.ts` — queries parametrizadas e mapeamento `*Row -> DTO`
6. `src/server/services/<dominio>Service.ts` *(se houver regra transversal, notificação ou disco)*
7. `src/server/routes/<dominio>.ts` + registro em `src/server/app.ts`
8. `src/client/api/v2Client.ts` ou `src/client/api/<dominio>Client.ts`
9. `src/client/pages/<Pagina>Page.tsx` + `src/client/App.tsx` + `NAV_GROUPS` em `src/client/components/Layout.tsx`
10. `tests/<dominio>.test.ts` (+ `tests/migration.test.ts` se alterou o banco)
11. Atualização de [API.md](./API.md) e [BANCO_DE_DADOS.md](./BANCO_DE_DADOS.md)

---

## Passo a Passo Completo

### Etapa 1: Modelagem e Regras Puras (`src/shared/`)

- **Quando criar novos arquivos vs estender**: crie `<dominio>Types.ts` e `<dominio>Schemas.ts` para domínios novos (evite inflar `types.ts` e `schemas.ts`). Estenda os existentes apenas quando adicionar campos em entidades já existentes (ex.: `Employee`, `PdiAction`).
- **Padrão de código**:
  - Não importe módulos de Node (`node:fs`, `node:sqlite`) nem APIs de DOM em `src/shared/`.
  - Defina rótulos em PT-BR como `Record<MeuUnion, string>` (ex.: `TRAINING_MODALITY_LABELS`).
  - Exporte os tipos de entrada com `export type CreateFooInput = z.infer<typeof createFooSchema>;`.
  - Use imports relativos com extensão `.js` (ex.: `import { isoDateSchema } from './schemas.js';`).
- **Regras puras**: extraia cálculos, classificações e máquinas de estado para funções puras (recebendo `referenceDate` como parâmetro opcional quando dependerem da data atual, como em `src/shared/pdiMetrics.ts`), facilitando testes determinísticos.

### Etapa 2: Banco de Dados e Migração (`src/server/db/`)

- **Nunca altere o histórico já aplicado**: não modifique a função de criação v1 em `schema.ts` nem a migração v2 em `migrations.ts` para bancos existentes; crie uma nova etapa incremental.
- Em `src/server/db/migrations.ts`:
  1. Incremente `CURRENT_SCHEMA_VERSION` (ex.: de `7` para `8`).
  2. Crie uma função `migrateToV8(db: DatabaseSync)` com `CREATE TABLE IF NOT EXISTS ...`, índices e/ou `addColumnIfMissing(...)`.
  3. Em `runMigrations(db)`, adicione:
     ```ts
     if (version < 8) {
       migrateToV8(db);
       setSchemaVersion(db, 8);
     }
     ```
- **Alterações que exigem reconstrução de tabela** (como mudar uma constraint `CHECK (...)` ou `ON DELETE`): siga o padrão de `rebuildPdisTableWithWorkflowStatus` em `migrations.ts` (`PRAGMA foreign_keys = OFF` fora da transação -> `BEGIN` -> `CREATE TABLE *_new` -> `INSERT ... SELECT` -> `DROP TABLE` -> `ALTER TABLE ... RENAME` -> `PRAGMA foreign_key_check` -> `COMMIT` -> `PRAGMA foreign_keys = ON` no `finally`).
- **Backup automático**: `backupBeforeMigration` em `src/server/db/backup.ts` já compara `PRAGMA user_version < CURRENT_SCHEMA_VERSION` e copia `.sqlite`, `-wal` e `-shm` antes de migrar.
- **Seeds**: se o recurso precisar de registros iniciais (catálogos, templates), adicione inserção idempotente em `seedCatalog.ts` ou `seedV7.ts` (ou `seed.ts`) usando `SELECT COUNT(*)` ou `INSERT OR IGNORE`.

### Etapa 3: Repositório (`src/server/repositories/`)

Crie `src/server/repositories/<dominio>Repository.ts` seguindo o padrão de `learningRepository.ts` ou `talentRepository.ts`:

```ts
import type { DatabaseSync } from 'node:sqlite';

interface FooRow {
  id: number;
  title: string;
  created_at: string;
}

function mapFooRow(row: FooRow): Foo {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
  };
}

export class FooRepository {
  constructor(private readonly db: DatabaseSync) {}
  // Métodos explícitos com SQL parametrizado (?)
}
```

- Se uma operação gravar em múltiplas tabelas (ex.: cabeçalho + itens), envolva em `this.db.exec('BEGIN')` / `COMMIT` / `ROLLBACK`.
- Se a operação alterar dados internos de um PDI (`objectives`, `actions`, `checkins`, etc.), verifique antes se o PDI está bloqueado para revisão (`isPdiLockedForEditing`), como faz `PdiContentRepository.assertNotLocked`.

### Etapa 4: Serviço de Domínio (`src/server/services/`, quando aplicável)

Crie ou estenda um service quando houver:
- Orquestração entre múltiplos repositórios ou regras de negócio transacionais (como `WorkflowService`, `RecommendationService` ou `FeedbackToPdiService`).
- Disparo de notificações internas e `email_outbox` (estenda `NotificationService`) e registro na trilha global (`AuditRepository`).
- Leitura/gravação de arquivos em disco (use `FileStorageService` e valide extensões/tamanho em `src/shared/`).

Se for apenas CRUD direto sobre um domínio coeso, o router pode chamar o repositório diretamente (como ocorre em `routes/learning.ts` e `routes/talent.ts`).

### Etapa 5: Rotas HTTP (`src/server/routes/` e `src/server/app.ts`)

1. Crie `src/server/routes/<dominio>.ts` exportando `create<Dominio>Router(db: DatabaseSync): Router`.
2. Valide parâmetros e payloads com os helpers padrão:
   - `parsePositiveIntParam(req.params.id, 'id')` de `../middleware/errorHandler.js`
   - `parseBody(schema, req.body)`, `parseOptionalPositiveInt`, `parseOptionalString` de `../middleware/validate.js`
   - Lance `new HttpError(404, 'FOO_NOT_FOUND', '...')` quando não encontrar o registro.
3. Monte o router em `src/server/app.ts`:
   - Prefixado (`/api/foos`) ou montado em `/api` se o router tiver múltiplos recursos (ex.: `app.use('/api', createLearningRouter(db))`).
   - Sempre **antes** de `options.staticDir` e **antes** de `app.use(errorHandler)`.

### Etapa 6: Cliente HTTP do Frontend (`src/client/api/`)

- Reutilize `requestJson<T>`, `toQueryString` e `ApiError` exportados por `src/client/api/client.ts`.
- Adicione os novos métodos em `src/client/api/v2Client.ts` (se for pequeno) ou crie `src/client/api/<dominio>Client.ts` para manter os arquivos próximos do alvo de ~500 linhas.

### Etapa 7: Interface, Rotas e Personas (`src/client/`)

1. Crie a página em `src/client/pages/<Dominio>Page.tsx` e modais reutilizando `src/client/components/Modal.tsx` e `StatusBadge.tsx`.
2. Registre a rota em `src/client/App.tsx`:
   ```tsx
   <Route path="/meu-recurso" element={<MeuRecursoPage />} />
   ```
3. Adicione o link no menu lateral em `NAV_GROUPS` (`src/client/components/Layout.tsx`), definindo quem pode visualizar via `roles: PersonaRole[]` (`'employee'`, `'manager'`, `'hr'`).
4. Dentro da página, use `usePersona()` (`src/client/context/PersonaContext.tsx`) para:
   - Filtrar dados por `persona.employeeId` (quando `persona.role === 'employee'`) ou `persona.managerName` (quando `persona.role === 'manager'`).
   - Controlar ações administrativas (ex.: habilitar edição global apenas para `'hr'`, validação para `'manager'`/`'hr'`).
   - Enviar `actorName` e `actorRole` quando a operação registrar autoria/auditoria.
5. Se a tela tiver visualização imprimível, marque botões/filtros interativos com a classe `.no-print` (definida em `src/client/index.css`).

### Etapa 8: Testes Automatizados (`tests/`)

- Crie testes unitários para funções em `src/shared/`.
- Crie testes HTTP de integração com `openDatabase(':memory:')`, `initializeDatabase(db)` e `supertest(createApp(db))`.
- Se alterou o schema em `migrations.ts`, adicione um caso de regressão em `tests/migration.test.ts`.
- Consulte os templates completos em [Guia de Testes](./TESTES.md).

### Etapa 9: Verificação Final e Documentação

Antes de concluir a entrega, execute:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Valide manualmente no navegador (`npm run dev`) alternando o seletor **Visão simulada** no topo entre **RH / People**, **Gestor** e **Colaborador**. Por fim, atualize [API.md](./API.md) e [BANCO_DE_DADOS.md](./BANCO_DE_DADOS.md) caso tenha adicionado endpoints ou tabelas.

---

## Receitas Rápidas para Cenários Comuns

### Adicionar um campo em uma entidade existente (ex.: `employees` ou `pdis`)

1. `src/shared/types.ts` (interface) e `src/shared/schemas.ts` (Zod create/update com `.optional().default(...)` para retrocompatibilidade).
2. `src/server/db/migrations.ts`: incrementar `CURRENT_SCHEMA_VERSION` e usar `addColumnIfMissing(db, 'tabela', 'nova_coluna', 'TEXT NOT NULL DEFAULT ""')`.
3. Repositório correspondente: incluir coluna no `*Row`, `map*Row`, `INSERT` e `UPDATE`.
4. Formulário no frontend + testes em `tests/api.test.ts` (ou `apiV2.test.ts`) e `tests/migration.test.ts`.

### Adicionar um novo tipo de notificação automática

1. Em `src/server/services/notificationService.ts`:
   - Para evento imediato: crie um método `notifyAlgo(...)` chamando `this.repo.createWithOutbox(...)` com `dedupeKey` único.
   - Para varredura periódica: adicione a consulta e regra em `runDeadlineSweep(referenceDate)` usando `dedupeKey` determinístico (ex.: `meu_evento_${id}_${referenceDate.slice(0, 7)}`) para evitar duplicidade.
2. Teste diretamente via `new NotificationService(db).runDeadlineSweep('2026-12-05')`.

### Adicionar uma nova exportação CSV

1. Crie uma função pura `buildMeuCsv(dados): string` em `src/shared/csvExport.ts` reutilizando o escape com `;` e prefixo BOM (`\uFEFF`).
2. Adicione a rota `GET /api/.../export.csv` (ex.: em `src/server/routes/reports.ts` ou no router do domínio) definindo `Content-Type: text/csv; charset=utf-8` e `Content-Disposition: attachment; filename="..."`.
3. Adicione o método `getMeuCsvUrl(...)` no cliente HTTP e teste a geração do CSV em `tests/csvExport.test.ts`.

# Guia de Testes

A suíte de testes usa **Vitest 3** configurado em `vitest.config.ts` (`environment: 'node'`, `include: ['tests/**/*.test.ts']`, `testTimeout: 60_000`, `maxWorkers: 2`) e **Supertest 7** para chamadas HTTP sem precisar abrir porta TCP real.

## Comandos

```bash
# Rodar toda a suíte
npm test

# Rodar apenas um arquivo específico
npx vitest run tests/apiV7.test.ts

# Rodar checagem de tipos (client/shared/tests + server)
npm run typecheck

# Rodar ESLint e verificar formatação Prettier
npm run lint
npm run format:check
```

## Suítes Existentes

| Arquivo | Cobertura |
| --- | --- |
| `tests/pdiMetrics.test.ts` | Regras puras v1: cálculo de progresso, ações atrasadas/a vencer, equilíbrio 70-20-10 e normalização de status |
| `tests/csvExport.test.ts` | Geração de CSV detalhado e de carteira (BOM UTF-8, delimitador `;`, escape de aspas/quebras de linha) |
| `tests/v2Domain.test.ts` | Regras puras v2: máquina de estados do workflow, cálculo de lacunas, 9-Box, orçamento, validação de uploads e instanciação de templates |
| `tests/v3Domain.test.ts` | Regras puras v3: aderência/simulação de carreira, score de recomendações 70-20-10, bloqueio pré-calibração e criticidade de risco de retenção |
| `tests/v4Domain.test.ts` | Regras puras v4: delta longitudinal por ciclo, seleção de carry-over e alçada dupla/Kirkpatrick |
| `tests/v5Domain.test.ts` | Regras puras v5: limite `maxMentees`, validade/expiração de certificações e parser CSV HRIS |
| `tests/v6Domain.test.ts` | Regras puras v6: Feedback Coach anti-viés, ratio reconhecimento:construtivo e agrupamento Feedback → PDI |
| `tests/v7Domain.test.ts` | Regras puras v7: validador SMART, tendência de pulso e nudges, diff de versões, matching 70%, mascaramento de PII e geração `.ics` |
| `tests/api.test.ts` | Fluxo HTTP v1 ponta a ponta: healthcheck, CRUDs, validação de duplicidade/referência, 70-20-10, check-ins, dashboard e exportação CSV |
| `tests/apiV2.test.ts` | Fluxo HTTP v2: workflow (envio, bloqueio 409, devolução, aprovação), catálogo/lacunas, 9-Box, sucessão, treinamentos/orçamento, upload/download de evidências, notificações/outbox, templates e relatório executivo |
| `tests/apiV3.test.ts` | Fluxo HTTP v3: simulador de carreira + geração de PDI, comitê de calibração 9-Box, matriz de risco de retenção e cobertura de sucessão |
| `tests/apiV4.test.ts` | Fluxo HTTP v4: evolução longitudinal 180°, feedback SBI + OKR, modalidades de plano, ciência/carry-over e alçada dupla/Kirkpatrick |
| `tests/apiV5.test.ts` | Fluxo HTTP v5: capacidade e sessões de mentoria, compliance + alertas de expiração, importação CSV, atribuição em lote e trilha `global_audit_logs` |
| `tests/apiV6.test.ts` | Fluxo HTTP v6: Pull Feedback 180°, rascunhos/publicação/ciência/resposta, geração completa de PDI 70-20-10, rastreabilidade bidirecional e analytics |
| `tests/apiV7.test.ts` | Fluxo HTTP v7: backlog → Wizard SMART → co-criação, versões/diff, pedido de revisão, pulso com alerta, diário/Brag Doc, 1:1 + `.ics`, marketplace 70%, kudos, IA com PII, LMS sync e analytics autoral |
| `tests/migration.test.ts` | Migrações SQLite incrementais (`v1 -> v2`, `v2 -> v3`, `v3 -> v4`, `v4 -> v5`, `v5 -> v6` e `v6 -> v7`): backup automático, preservação de registros e backfill |

## Boas Práticas do Projeto

1. **Isolamento total do banco real**: nunca leia ou altere `data/pdi.sqlite` nos testes. Use `openDatabase(':memory:')` + `initializeDatabase(db)` em memória ou diretórios temporários em `os.tmpdir()` (removidos em `afterEach`).
2. **Isolamento de uploads**: quando testar upload ou exclusão de arquivos de evidência, crie `uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-uploads-'))` e passe para `createApp(db, { uploadsDir })`, limpando no `afterEach`.
3. **Datas determinísticas**: passe explicitamente `referenceDate` (ex.: `'2026-12-08'`) para `seedIfEmpty`, `seedCatalogIfEmpty`, `seedV7IfEmpty`, `runDeadlineSweep` e funções de `pdiMetrics.ts` para evitar falhas ligadas ao relógio do sistema.
4. **Asserções observáveis**: valide status HTTP, `body.error.code` e efeitos persistidos em consultas subsequentes, evitando acoplamento a detalhes internos de SQL.

---

## Templates para Novos Testes

### 1. Teste Unitário de Regra Pura (`src/shared/`)

```ts
import { describe, expect, it } from 'vitest';
import { minhaRegraPura } from '../src/shared/meuDominio.js';

describe('meuDominio', () => {
  it('calcula o resultado esperado com entrada válida', () => {
    expect(minhaRegraPura({ valor: 10 }, '2026-12-05')).toEqual({ ok: true });
  });
});
```

### 2. Teste de Integração HTTP (`routes` + `repositories` + `services`)

```ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { openDatabase } from '../src/server/db/connection.js';
import { initializeDatabase } from '../src/server/db/schema.js';

describe('API — Meu Novo Recurso', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('cria, lista, valida erro 400 e retorna 404 para ID inexistente', async () => {
    const app = createApp(db, { uploadsDir });

    const invalidRes = await request(app).post('/api/meu-recurso').send({});
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    const notFoundRes = await request(app).get('/api/meu-recurso/999');
    expect(notFoundRes.status).toBe(404);
  });
});
```

### 3. Teste de Regressão de Migração (`tests/migration.test.ts`)

Sempre que incrementar `CURRENT_SCHEMA_VERSION` em `src/server/db/migrations.ts`, adicione um teste que:
1. Crie um arquivo SQLite temporário em `os.tmpdir()` no formato da versão anterior e insira dados de exemplo.
2. Execute `backupBeforeMigration(dbPath)` e valide que o backup foi criado.
3. Abra o banco, execute `initializeDatabase(db)` e confirme `getSchemaVersion(db) === CURRENT_SCHEMA_VERSION`.
4. Consulte as tabelas novas/alteradas e confirme que os registros antigos permaneceram íntegros.

# Banco de Dados e Migrações

O **PDI Hub** utiliza **SQLite** embarcado através do módulo nativo **`node:sqlite`** (`DatabaseSync`), sem ORM externo e com queries SQL diretas e parametrizadas nos repositórios.

## Configuração e Operação

- **Caminho padrão**: `data/pdi.sqlite` (configurável por `PDI_DB_PATH`). Em testes, utiliza-se `:memory:`.
- **Integridade referencial**: `PRAGMA foreign_keys = ON` é ativado em toda conexão aberta por `openDatabase()` (`src/server/db/connection.ts`).
- **Concorrência local**: `PRAGMA journal_mode = WAL` é ativado para bancos em arquivo (desativado em `:memory:`).
- **Versionamento**: controlado por `PRAGMA user_version`, comparado com `CURRENT_SCHEMA_VERSION = 7` em `src/server/db/migrations.ts`. Bancos legados sem `user_version` possuem `0` e são tratados como **v1**.
- **Backup pré-migração**: `backupBeforeMigration(dbPath)` (`src/server/db/backup.ts`) verifica em modo somente leitura se a tabela `pdis` já existe e se `user_version < CURRENT_SCHEMA_VERSION`. Quando há migração pendente, copia `pdi.sqlite` (e arquivos `-wal` e `-shm`, se existirem) para `pdi.backup-v<versao>-<timestamp>.sqlite` na mesma pasta antes de abrir para escrita.

## Relacionamento entre Entidades

```mermaid
erDiagram
  career_tracks ||--o{ job_positions : "contem"
  job_positions ||--o{ employees : "ocupa"
  job_positions ||--o{ position_competencies : "exige"
  competencies ||--o{ position_competencies : "compoe"
  competencies ||--o{ employee_competency_assessments : "avaliada"
  employees ||--o{ employee_competency_assessments : "possui"

  employees ||--o{ pdis : "tem"
  cycles ||--o{ pdis : "agrupa"
  pdis ||--o{ pdi_objectives : "contem"
  competencies ||--o{ pdi_objectives : "vincula"
  pdi_objectives ||--o{ pdi_actions : "desdobra"
  trainings ||--o{ pdi_actions : "referenciada"
  employees ||--o{ pdi_actions : "mentora"
  pdi_actions ||--o{ action_evidences : "comprova"
  pdis ||--o{ pdi_checkins : "registra"
  pdis ||--o{ pdi_workflow_events : "audita"

  employees ||--o{ performance_reviews : "avaliado"
  cycles ||--o{ performance_reviews : "ciclo"
  performance_reviews ||--o{ performance_calibration_events : "calibra"
  employees ||--o| employee_retention_risks : "risco"
  job_positions ||--o{ succession_candidates : "sucessao"
  employees ||--o{ succession_candidates : "candidato"
  pdis ||--o{ succession_candidates : "desenvolve"
  cycles ||--o{ department_budgets : "orcamento"
  cycles ||--o{ strategic_okrs : "alinha"
  strategic_okrs ||--o{ pdi_objectives : "vincula"
  notifications ||--o{ email_outbox : "gera"
  job_positions ||--o{ pdi_templates : "sugere"

  employees ||--o{ continuous_feedbacks : "recebe"
  employees ||--o{ feedback_requests : "solicita"
  feedback_requests ||--o{ continuous_feedbacks : "origina"
  continuous_feedbacks ||--o{ feedback_pdi_links : "rastreia"
  pdis ||--o{ feedback_pdi_links : "originado_de"

  employees ||--o{ training_requests : "solicita"
  trainings ||--o{ training_evaluations : "avalia"
  employees ||--o{ mentorship_requests : "mentora_ou_participa"
  mentorship_requests ||--o{ mentorship_sessions : "registra"
  compliance_requirements ||--o{ employee_certifications : "exige"
  employees ||--o{ employee_certifications : "certifica"

  employees ||--o{ development_backlog_items : "prioriza"
  continuous_feedbacks ||--o{ development_backlog_items : "alimenta"
  pdis ||--o{ pdi_comments : "discute"
  pdis ||--o{ pdi_versions : "versiona"
  pdis ||--o{ pdi_support_commitments : "acorda_apoio"
  pdis ||--o{ pdi_change_requests : "solicita_revisao"
  employees ||--o{ reflection_entries : "registra_diario"
  employees ||--o{ pulse_checkins : "envia_pulso"
  employees ||--o{ one_on_one_meetings : "conduz_1on1"
  one_on_one_meetings ||--o{ one_on_one_agenda_items : "pauta"
  internal_opportunities ||--o{ opportunity_applications : "recebe"
  employees ||--o{ opportunity_applications : "candidata"
  employees ||--o{ kudos_posts : "recebe_kudos"
  kudos_posts ||--o{ kudos_reactions : "reage"
```

## Catálogo de Tabelas (Schema v7 — 50 tabelas)

### Núcleo v1 (`src/server/db/schema.ts` + extensões v2)

| Tabela | Descrição | Alterações aplicadas na v2 (`migrations.ts`) |
| --- | --- | --- |
| `employees` | Colaboradores (`name`, `email` único, `role`, `department`, `manager_name`, `hire_date`, `active`) | `+ position_id`, `+ is_mentor`, `+ mentor_expertise` (v2); `+ max_mentees` (v5) |
| `cycles` | Ciclos de desenvolvimento (`planned`, `active`, `closed`) | Sem alteração estrutural |
| `pdis` | Planos individuais (`employee_id`, `cycle_id`, `title`, `career_goal`, `strengths`, `improvement_areas`, `status`) | Tabela reconstruída na v2; v4 adiciona `plan_type`, `carried_from_pdi_id`, `employee_acknowledged_at/by`, `manager_acknowledged_at/by`; v7 adiciona `created_by_role`, `career_aspirations`, `motivators`, `energy_drainers` |
| `pdi_objectives` | Objetivos do PDI (`pdi_id`, `title`, `competency`, `category`, `success_indicator`, `priority`) | `+ competency_id` (v2), `+ okr_id` (v4) |
| `pdi_actions` | Ações 70-20-10 (`objective_id`, `model_70_20_10`, `due_date`, `status`, `progress` 0..100, `evidence_notes`, `completed_at`) | `+ training_id` (FK `trainings`), `+ mentor_employee_id` (FK `employees`), `+ estimated_cost` |
| `pdi_checkins` | Registros 1:1 (`pdi_id`, `checkin_date`, `author_name`, `author_role`, `summary`, `achievements`, `blockers`, `next_steps`, `sentiment`) | Sem alteração estrutural |

### Catálogo, Carreira e Avaliações (`v2`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `career_tracks` | `name` `UNIQUE` | Trilhas de carreira por departamento |
| `job_positions` | `name` `UNIQUE`, `track_id -> career_tracks` (`SET NULL`) | Cargos, nível na trilha (`level_order`) e flag `is_critical` |
| `competencies` | `name` `UNIQUE`, `category` (`technical`, `behavioral`, `leadership`, `business`) | Catálogo central de competências |
| `position_competencies` | PK `(position_id, competency_id)`, `expected_level` `1..5` | Matriz de nível esperado por cargo |
| `employee_competency_assessments` | PK `(employee_id, competency_id)`, `self_level` `1..5`, `manager_level` `1..5` | Autoavaliação e avaliação do gestor por competência |

### Desempenho, Calibração, Sucessão e Retenção (`v2` + extensões `v3`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `performance_reviews` | `UNIQUE (employee_id, cycle_id)`, `performance` `1..3`, `potential` `1..3` | Avaliações para matriz 9-Box por ciclo + colunas v3 de calibração (`calibration_status`, `initial_performance`, `initial_potential`, `calibrated_by`, `calibrated_at`, `released_at`, `calibration_justification`) |
| `performance_calibration_events` *(v3)* | `review_id -> performance_reviews` (`CASCADE`) | Trilha de auditoria pré/pós-calibração no comitê 9-Box |
| `succession_candidates` | `UNIQUE (position_id, employee_id)`, `readiness` (`ready_now`, `ready_1_2_years`, `ready_3_plus`), `development_pdi_id -> pdis` (`SET NULL`, v3) | Mapa de sucessores por cargo crítico com vínculo opcional de PDI de sucessão |
| `employee_retention_risks` *(v3)* | PK `employee_id -> employees` (`CASCADE`), `flight_risk`/`impact_of_loss` (`low`, `medium`, `high`) | Matriz de risco de saída × impacto da perda e plano de mitigação |

### Aprendizagem, Orçamento e Evidências (`v2`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `trainings` | `modality` (`online`, `in_person`, `hybrid`), `origin` (`internal`, `external`), `competency_id -> competencies` (`SET NULL`) | Catálogo de cursos e treinamentos com carga horária e custo |
| `department_budgets` | `UNIQUE (department, cycle_id)`, `amount >= 0` | Teto orçamentário de treinamento por departamento e ciclo |
| `action_evidences` | `action_id -> pdi_actions` (`CASCADE`), `kind` (`file`, `link`) | Evidências vinculadas a ações (URL externa ou metadados de arquivo salvo em `PDI_UPLOADS_DIR`) |

### Workflow, Notificações e Templates (`v2`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `pdi_workflow_events` | `pdi_id -> pdis` (`CASCADE`), `action` (`created`, `submitted`, `approved`, `returned`, `reopened`), `actor_role` | Trilha de auditoria das transições do PDI |
| `notifications` | `dedupe_key` `UNIQUE`, `recipient_role` (`employee`, `manager`, `hr`), `recipient_employee_id` | Notificações internas lidas pelo sino no cabeçalho |
| `email_outbox` | `notification_id -> notifications` (`SET NULL`) | Simulação de e-mails disparados automaticamente junto às notificações |
| `pdi_templates` | `position_id -> job_positions` (`SET NULL`), `content_json` | Templates reutilizáveis com objetivos e ações serializados em JSON |

### Evolução Longitudinal, Feedback Contínuo, OKRs e Governança de Treinamentos (`v4`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `employee_competency_history` | PK `(employee_id, competency_id, cycle_id)` | Snapshots longitudinais 180° por ciclo |
| `continuous_feedbacks` | `employee_id -> employees` (`CASCADE`), `request_id -> feedback_requests` (`SET NULL`) | Tabela reconstruída na v6 com frameworks, privacidade, feedforward e ciência/resposta (ver seção v6) |
| `strategic_okrs` | `cycle_id -> cycles` (`CASCADE`), `status` (`on_track`, `at_risk`, `completed`) | OKRs estratégicos por departamento e ciclo |
| `training_requests` | `status` (`pending_manager`, `pending_hr`, `approved`, `rejected`) | Solicitações de treinamento/verba com dupla alçada acima de R\$ 1.500 |
| `training_evaluations` | `training_id -> trainings` (`CASCADE`) | Avaliações Kirkpatrick Nível 1 (Reação/NPS) e Nível 3 (Aplicação Prática) |

### Mentoria Estruturada, Compliance e Auditoria Global (`v5`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `mentorship_requests` | `mentor_employee_id`, `mentee_employee_id -> employees` (`CASCADE`) | Fluxo formal de solicitação/aceite com controle de `max_mentees` |
| `mentorship_sessions` | `request_id -> mentorship_requests` (`CASCADE`) | Registro de sessões de mentoria separado dos 1:1 de gestão |
| `compliance_requirements` | `title` `UNIQUE`, `category` (`regulatory`, `security`, `ethics`, `technical`) | Treinamentos e certificações obrigatórias com prazo de validade em meses |
| `employee_certifications` | `UNIQUE (employee_id, requirement_id)` | Controle de conclusão e expiração (`expires_at`) com alertas na varredura |
| `global_audit_logs` | Índice `(entity_type, created_at)` | Trilha de auditoria transversal de governança e operações em lote |

### Feedback Moderno 180°, Pull Feedback e Vínculo com PDI (`v6`)

| Tabela | Chave / Restrições | Descrição |
| --- | --- | --- |
| `continuous_feedbacks` *(reconstruída v6)* | `kind` (`recognition`, `constructive`, `feedforward`, `coaching`), `framework` (`sbi`, `feedforward`, `start_stop_continue`, `cnv`), `visibility` (`shared`, `draft`, `private_manager_hr`), `direction` (`manager_to_employee`, `employee_to_manager`, `hr_to_employee`, `self_reflection`), `severity` (`low`, `medium`, `high`), `helpful_rating` (1–5) | Feedbacks estruturados 180° com feedforward, tags culturais, ciência, resposta e avaliação de utilidade |
| `feedback_requests` | `requester_employee_id -> employees` (`CASCADE`), `status` (`pending`, `fulfilled`, `declined`) | Solicitações sob demanda (Pull Feedback 180°) com prazo e vínculo ao feedback respondido |
| `feedback_pdi_links` | `feedback_id -> continuous_feedbacks` (`CASCADE`), `pdi_id -> pdis` (`CASCADE`), `link_type` (`origin_pdi`, `objective`) | Rastreabilidade N:N entre feedbacks e PDIs/objetivos originados |

### Jornada Autoral, Co-criação e Ecossistema (`v7`)

Além de 4 novas colunas em `pdis` (`created_by_role`, `career_aspirations`, `motivators`, `energy_drainers`), a migração v7 cria 16 tabelas:

| Tabela | Descrição |
| --- | --- |
| `development_backlog_items` | Temas salvos de feedbacks 180°, lacunas ou autorreflexão que alimentam o Wizard do PDI |
| `pdi_comments` | Comentários e sugestões em thread (com aceite/recusa do avaliado) |
| `pdi_versions` | Snapshots JSON por versão do PDI para comparação (`diff`) |
| `pdi_support_commitments` | Acordos de apoio do avaliador (tempo, verba, exposição, mentoria) |
| `pdi_change_requests` | Pedidos de revisão de PDI ativo iniciados pelo avaliado |
| `reflection_entries` | Diário de Aprendizagem e Brag Document |
| `pulse_checkins` | Check-ins semanais assíncronos (energia, confiança e bloqueios) |
| `one_on_one_meetings`, `one_on_one_agenda_items` | Reuniões 1:1 com pauta proposta pelo avaliado, recorrência e conversão em ação |
| `internal_opportunities`, `opportunity_applications` | Marketplace interno 70% e candidaturas |
| `kudos_posts`, `kudos_reactions` | Mural de reconhecimento por valores culturais e reações |
| `ai_interactions` | Auditoria de interações com IA e contagem de PII mascarada |
| `integration_configs`, `integration_events` | Configuração e log de Slack/Teams, LMS Sync e SMTP |

## Seeds Idempotentes

- **`seedIfEmpty(db, referenceDate)` (`src/server/db/seed.ts`)**: popula dados iniciais de v1 (colaboradores, ciclos, PDIs, objetivos, ações e check-ins) apenas se `employees` estiver vazia.
- **`seedCatalogIfEmpty(db, referenceDate)` (`src/server/db/seedCatalog.ts`)**: popula trilhas, cargos, competências, vínculos de cargo, avaliações 180°, 9-Box, calibração, sucessão, risco de retenção, treinamentos, alçadas, avaliações Kirkpatrick, orçamentos, templates, OKRs, feedbacks 180°, solicitações *Pull Feedback*, mentoria, compliance, eventos de workflow/auditoria e notificações apenas se `competencies` estiver vazia.
- **`seedV7IfEmpty(db, referenceDate)` (`src/server/db/seedV7.ts`)**: popula backlog, co-criação, acordos de apoio, versão v1, reflexões/brag doc, pulsos, reuniões 1:1, oportunidades 70%, kudos e integrações quando `development_backlog_items` e `integration_configs` estiverem vazias.
- Todos aceitam `referenceDate` (padrão data atual) para manter testes determinísticos e podem ser disparados via `npm run seed` (`src/server/db/runSeed.ts`).

## Como Criar uma Nova Migração (v8+)

1. Em `src/server/db/migrations.ts`, atualize `CURRENT_SCHEMA_VERSION` (ex.: `export const CURRENT_SCHEMA_VERSION = 8;`).
2. Implemente a função `migrateToV8(db: DatabaseSync)` com instruções idempotentes (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `addColumnIfMissing`).
3. Em `runMigrations(db)`, adicione o bloco `if (version < 8)` chamando `migrateToV8(db)` e `setSchemaVersion(db, 8)`.
4. **Se precisar alterar `CHECK`, `NOT NULL`, tipo ou FK de uma tabela existente**:
   - SQLite exige recriar a tabela.
   - Desative `PRAGMA foreign_keys = OFF` **fora** da transação (`BEGIN ... COMMIT`).
   - Recrie como `*_new`, copie os dados, faça `DROP TABLE`, `ALTER TABLE ... RENAME`, valide `PRAGMA foreign_key_check` antes do `COMMIT` e restaure `PRAGMA foreign_keys = ON` no `finally` (veja `rebuildPdisTableWithWorkflowStatus` em `migrations.ts`).
5. **Teste obrigatório**: adicione um caso em `tests/migration.test.ts` partindo de um banco v1/v2 com registros reais e verificando `getSchemaVersion(db)`, preservação dos dados e backup pré-migração.

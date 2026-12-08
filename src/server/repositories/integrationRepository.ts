import type { DatabaseSync } from 'node:sqlite';
import type { UpdateIntegrationConfigInput } from '../../shared/ecosystemSchemas.js';
import type {
  AiFeatureKind,
  AiInteractionLog,
  IntegrationConfig,
  IntegrationEventLog,
  IntegrationProviderKind,
} from '../../shared/ecosystemTypes.js';
import type { PersonaRole } from '../../shared/types.js';

interface ConfigRow {
  id: number;
  provider: IntegrationProviderKind;
  enabled: number;
  mode: 'simulated' | 'live';
  webhook_url: string;
  config_json: string;
  last_tested_at: string | null;
  updated_at: string;
}

interface EventRow {
  id: number;
  provider: IntegrationProviderKind;
  event_type: string;
  status: 'delivered' | 'simulated' | 'failed';
  payload_preview: string;
  response_summary: string;
  created_at: string;
}

interface AiLogRow {
  id: number;
  feature: AiFeatureKind;
  actor_name: string;
  actor_role: PersonaRole;
  provider: string;
  pii_redactions_count: number;
  prompt_preview: string;
  response_preview: string;
  created_at: string;
}

const DEFAULT_PROVIDERS: IntegrationProviderKind[] = [
  'slack',
  'teams',
  'lms_sync',
  'smtp_email',
];

function mapConfigRow(row: ConfigRow): IntegrationConfig {
  return {
    id: row.id,
    provider: row.provider,
    enabled: row.enabled === 1,
    mode: row.mode,
    webhookUrl: row.webhook_url,
    configJson: row.config_json,
    lastTestedAt: row.last_tested_at,
    updatedAt: row.updated_at,
  };
}

function mapEventRow(row: EventRow): IntegrationEventLog {
  return {
    id: row.id,
    provider: row.provider,
    eventType: row.event_type,
    status: row.status,
    payloadPreview: row.payload_preview,
    responseSummary: row.response_summary,
    createdAt: row.created_at,
  };
}

export class IntegrationRepository {
  constructor(private readonly db: DatabaseSync) {}

  ensureDefaultConfigs(): void {
    const nowIso = new Date().toISOString();
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO integration_configs (provider, enabled, mode, webhook_url, config_json, last_tested_at, updated_at)
      VALUES (?, 0, 'simulated', '', '{}', NULL, ?)
    `);
    for (const provider of DEFAULT_PROVIDERS) {
      insert.run(provider, nowIso);
    }
  }

  listConfigs(): IntegrationConfig[] {
    this.ensureDefaultConfigs();
    const rows = this.db
      .prepare('SELECT * FROM integration_configs ORDER BY id ASC')
      .all() as unknown as ConfigRow[];
    return rows.map(mapConfigRow);
  }

  getConfig(provider: IntegrationProviderKind): IntegrationConfig {
    this.ensureDefaultConfigs();
    const row = this.db
      .prepare('SELECT * FROM integration_configs WHERE provider = ?')
      .get(provider) as unknown as ConfigRow;
    return mapConfigRow(row);
  }

  updateConfig(
    provider: IntegrationProviderKind,
    input: UpdateIntegrationConfigInput,
    lastTestedAt?: string,
  ): IntegrationConfig {
    const existing = this.getConfig(provider);
    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE integration_configs
        SET enabled = ?, mode = ?, webhook_url = ?, config_json = ?, last_tested_at = ?, updated_at = ?
        WHERE provider = ?
      `)
      .run(
        input.enabled !== undefined ? (input.enabled ? 1 : 0) : existing.enabled ? 1 : 0,
        input.mode ?? existing.mode,
        input.webhookUrl ?? existing.webhookUrl,
        input.configJson ?? existing.configJson,
        lastTestedAt ?? existing.lastTestedAt,
        nowIso,
        provider,
      );
    return this.getConfig(provider);
  }

  recordEvent(params: {
    provider: IntegrationProviderKind;
    eventType: string;
    status: 'delivered' | 'simulated' | 'failed';
    payloadPreview: string;
    responseSummary: string;
  }): IntegrationEventLog {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO integration_events (provider, event_type, status, payload_preview, response_summary, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        params.provider,
        params.eventType,
        params.status,
        params.payloadPreview.slice(0, 500),
        params.responseSummary.slice(0, 500),
        nowIso,
      );
    const row = this.db
      .prepare('SELECT * FROM integration_events WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as EventRow;
    return mapEventRow(row);
  }

  listEvents(limit = 50): IntegrationEventLog[] {
    const rows = this.db
      .prepare('SELECT * FROM integration_events ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(Math.max(1, Math.min(200, limit))) as unknown as EventRow[];
    return rows.map(mapEventRow);
  }

  recordAiInteraction(params: {
    feature: AiFeatureKind;
    actorName: string;
    actorRole: PersonaRole;
    provider: string;
    piiRedactionsCount: number;
    promptPreview: string;
    responsePreview: string;
  }): AiInteractionLog {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO ai_interactions (
          feature, actor_name, actor_role, provider, pii_redactions_count, prompt_preview, response_preview, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        params.feature,
        params.actorName,
        params.actorRole,
        params.provider,
        params.piiRedactionsCount,
        params.promptPreview.slice(0, 350),
        params.responsePreview.slice(0, 350),
        nowIso,
      );
    const row = this.db
      .prepare('SELECT * FROM ai_interactions WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as AiLogRow;
    return {
      id: row.id,
      feature: row.feature,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      provider: row.provider,
      piiRedactionsCount: row.pii_redactions_count,
      promptPreview: row.prompt_preview,
      responsePreview: row.response_preview,
      createdAt: row.created_at,
    };
  }

  listAiInteractions(limit = 50): AiInteractionLog[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_interactions ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(Math.max(1, Math.min(200, limit))) as unknown as AiLogRow[];
    return rows.map((row) => ({
      id: row.id,
      feature: row.feature,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      provider: row.provider,
      piiRedactionsCount: row.pii_redactions_count,
      promptPreview: row.prompt_preview,
      responsePreview: row.response_preview,
      createdAt: row.created_at,
    }));
  }
}

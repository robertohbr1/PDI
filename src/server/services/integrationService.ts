import type { DatabaseSync } from 'node:sqlite';
import type { LmsSyncInput, TestIntegrationInput } from '../../shared/ecosystemSchemas.js';
import type {
  IntegrationEventLog,
  IntegrationProviderKind,
  LmsSyncResult,
} from '../../shared/ecosystemTypes.js';
import { IntegrationRepository } from '../repositories/integrationRepository.js';

export class IntegrationService {
  private readonly repo: IntegrationRepository;

  constructor(private readonly db: DatabaseSync) {
    this.repo = new IntegrationRepository(db);
  }

  async dispatchWebhookOrSimulate(
    provider: IntegrationProviderKind,
    eventType: string,
    input: TestIntegrationInput,
  ): Promise<IntegrationEventLog> {
    const config = this.repo.getConfig(provider);
    const nowIso = new Date().toISOString();
    const payload = {
      text: `*${input.title}*\n${input.message}`,
      eventType,
      timestamp: nowIso,
    };

    let status: 'delivered' | 'simulated' | 'failed' = 'simulated';
    let responseSummary = 'Evento registrado em modo simulado (webhook não configurado ou modo simulado ativo).';

    if (config.mode === 'live' && config.webhookUrl.startsWith('http')) {
      try {
        const res = await fetch(config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        status = res.ok ? 'delivered' : 'failed';
        responseSummary = `HTTP ${res.status} ao enviar webhook ${provider}.`;
      } catch (error) {
        status = 'failed';
        responseSummary =
          error instanceof Error ? `Falha de rede: ${error.message}` : 'Falha ao enviar webhook.';
      }
    }

    this.repo.updateConfig(provider, {}, nowIso);
    return this.repo.recordEvent({
      provider,
      eventType,
      status,
      payloadPreview: `${input.title}: ${input.message}`,
      responseSummary,
    });
  }

  syncLmsCompletions(input: LmsSyncInput): LmsSyncResult {
    const nowIso = new Date().toISOString();
    let completedActions = 0;
    let evidencesCreated = 0;
    const details: LmsSyncResult['details'] = [];

    const findActionStmt = this.db.prepare(`
      SELECT a.id, a.title
      FROM pdi_actions a
      INNER JOIN pdi_objectives o ON o.id = a.objective_id
      INNER JOIN pdis p ON p.id = o.pdi_id
      INNER JOIN employees e ON e.id = p.employee_id
      WHERE LOWER(e.email) = LOWER(?)
        AND a.model_70_20_10 = '10_formal'
        AND a.status != 'completed'
        AND LOWER(a.title) LIKE LOWER(?)
      ORDER BY a.id ASC
      LIMIT 1
    `);

    const completeActionStmt = this.db.prepare(`
      UPDATE pdi_actions
      SET status = 'completed',
          progress = 100,
          completed_at = ?,
          evidence_notes = CASE WHEN evidence_notes = '' THEN ? ELSE evidence_notes || ' | ' || ? END,
          updated_at = ?
      WHERE id = ?
    `);

    const insertEvidenceStmt = this.db.prepare(`
      INSERT INTO action_evidences (
        action_id, kind, title, url, stored_file_name, original_file_name, mime_type, size_bytes, uploaded_by, created_at
      )
      VALUES (?, 'link', ?, ?, '', '', '', 0, 'LMS Sync', ?)
    `);

    this.db.exec('BEGIN');
    try {
      for (const item of input.completions) {
        const matched = findActionStmt.get(
          item.employeeEmail,
          `%${item.trainingTitle.slice(0, 30)}%`,
        ) as { id: number; title: string } | undefined;

        if (!matched) {
          details.push({
            employeeEmail: item.employeeEmail,
            trainingTitle: item.trainingTitle,
            matchedActionId: null,
            status: 'no_matching_action',
          });
          continue;
        }

        const note = `Concluído via LMS Sync em ${item.completedAt}`;
        completeActionStmt.run(item.completedAt, note, note, nowIso, matched.id);
        completedActions += 1;

        if (item.certificateUrl) {
          insertEvidenceStmt.run(
            matched.id,
            `Certificado LMS: ${item.trainingTitle}`,
            item.certificateUrl,
            nowIso,
          );
          evidencesCreated += 1;
        }

        details.push({
          employeeEmail: item.employeeEmail,
          trainingTitle: item.trainingTitle,
          matchedActionId: matched.id,
          status: 'updated',
        });
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    this.repo.recordEvent({
      provider: 'lms_sync',
      eventType: 'lms_completions_batch',
      status: 'delivered',
      payloadPreview: `${input.completions.length} conclusão(ões) LMS recebida(s)`,
      responseSummary: `${completedActions} ação(ões) 10% marcada(s) como concluída(s) e ${evidencesCreated} evidência(s) anexada(s).`,
    });

    return {
      processed: input.completions.length,
      completedActions,
      evidencesCreated,
      details,
    };
  }
}

import type { DatabaseSync } from 'node:sqlite';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { PdiVersionSnapshot } from '../../shared/pdiVersionDiff.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';

interface EmployeeSeedRef {
  id: number;
  name: string;
  department: string;
  manager_name: string;
}

interface PdiSeedRef {
  id: number;
  employee_id: number;
  title: string;
  career_goal: string;
  strengths: string;
  improvement_areas: string;
  status: 'draft' | 'submitted' | 'returned' | 'active' | 'completed' | 'paused';
}

interface ActionSeedRef {
  id: number;
  title: string;
  model_70_20_10: '70_experience' | '20_social' | '10_formal';
  due_date: string;
  status: string;
  progress: number;
}

/**
 * Popula dados iniciais das funcionalidades v7 (Jornada Autoral, Co-criação,
 * 1:1 Colaborativo, Pulso, Diário/Brag, Marketplace 70%, Kudos e Integrações)
 * de forma idempotente quando ainda não existem registros v7.
 */
export function seedV7IfEmpty(
  db: DatabaseSync,
  referenceDate: string = getTodayIsoDate(),
): boolean {
  const existingBacklog = db
    .prepare('SELECT COUNT(*) AS count FROM development_backlog_items')
    .get() as { count: number };
  const existingIntegrations = db
    .prepare('SELECT COUNT(*) AS count FROM integration_configs')
    .get() as { count: number };

  if (existingBacklog.count > 0 || existingIntegrations.count > 0) {
    return false;
  }

  const employees = db
    .prepare('SELECT id, name, department, manager_name FROM employees ORDER BY id ASC')
    .all() as unknown as EmployeeSeedRef[];
  if (employees.length === 0) {
    return false;
  }

  const nowIso = new Date().toISOString();
  const mariana = employees.find((e) => e.name.includes('Mariana')) ?? employees[0]!;
  const lucas = employees.find((e) => e.name.includes('Lucas')) ?? employees[1] ?? mariana;
  const beatriz = employees.find((e) => e.name.includes('Beatriz')) ?? employees[2] ?? mariana;
  const thiago = employees.find((e) => e.name.includes('Thiago')) ?? employees[3] ?? lucas;

  const activeCycle = db
    .prepare("SELECT id FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
    .get() as { id: number } | undefined;

  const competencies = db
    .prepare('SELECT id, name FROM competencies ORDER BY id ASC')
    .all() as unknown as Array<{ id: number; name: string }>;

  const compArquitetura = competencies.find((c) => c.name.includes('Arquitetura'))?.id ?? competencies[0]?.id ?? null;
  const compLideranca = competencies.find((c) => c.name.includes('Lideran') || c.name.includes('Mentoria'))?.id ?? competencies[1]?.id ?? null;
  const compProduto = competencies.find((c) => c.name.includes('Produto') || c.name.includes('Analytics'))?.id ?? competencies[0]?.id ?? null;
  const compNegociacao = competencies.find((c) => c.name.includes('Negocia') || c.name.includes('Comunica'))?.id ?? competencies[0]?.id ?? null;

  const feedbacks = db
    .prepare('SELECT id, employee_id FROM continuous_feedbacks ORDER BY id ASC')
    .all() as unknown as Array<{ id: number; employee_id: number }>;

  const pdis = db
    .prepare(
      'SELECT id, employee_id, title, career_goal, strengths, improvement_areas, status FROM pdis ORDER BY id ASC',
    )
    .all() as unknown as PdiSeedRef[];

  db.exec('BEGIN');
  try {
    // 1. Preenche reflexão autoral nos PDIs seedados
    const updatePdiReflection = db.prepare(`
      UPDATE pdis
      SET created_by_role = 'employee',
          career_aspirations = ?,
          motivators = ?,
          energy_drainers = ?
      WHERE id = ?
    `);
    for (const pdi of pdis) {
      updatePdiReflection.run(
        'Assumir liderança técnica e multiplicar boas práticas no squad com autonomia.',
        'Desafios de arquitetura, impacto direto no produto e mentoria de pares.',
        'Retrabalho por escopo pouco claro e falta de documentação de dependências.',
        pdi.id,
      );
    }

    // 2. Backlog de Desenvolvimento 180°
    const insertBacklog = db.prepare(`
      INSERT INTO development_backlog_items (
        employee_id, source_type, feedback_id, competency_id, title, notes, priority, status, converted_pdi_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const marianaFb = feedbacks.find((f) => f.employee_id === mariana.id);
    const marianaPdi = pdis.find((p) => p.employee_id === mariana.id);
    const lucasPdi = pdis.find((p) => p.employee_id === lucas.id);

    insertBacklog.run(
      mariana.id,
      'feedback_180',
      marianaFb?.id ?? null,
      compArquitetura,
      'Conduzir RFCs de arquitetura distribuída com alinhamento prévio de SLA',
      'Extraído de feedback 180° recente para consolidar atuação como referência técnica.',
      'high',
      'open',
      null,
      nowIso,
      nowIso,
    );
    insertBacklog.run(
      mariana.id,
      'self_reflection',
      null,
      compLideranca,
      'Facilitar post-mortems sem culpa e mentorar devs júnior em observability',
      'Tema anotado após entrega do serviço de mensageria.',
      'medium',
      marianaPdi ? 'converted_to_pdi' : 'open',
      marianaPdi?.id ?? null,
      nowIso,
      nowIso,
    );
    insertBacklog.run(
      lucas.id,
      'competency_gap',
      null,
      compProduto,
      'Aprofundar análise de coorte e experimentação A/B antes do comitê de roadmap',
      'Lacuna identificada no autodiagnóstico para Product Manager Sênior.',
      'high',
      'open',
      null,
      nowIso,
      nowIso,
    );
    insertBacklog.run(
      thiago.id,
      'self_reflection',
      null,
      compNegociacao,
      'Apresentar insights de People Analytics em linguagem executiva para lideranças',
      'Tema priorizado para o próximo ciclo.',
      'medium',
      'open',
      null,
      nowIso,
      nowIso,
    );

    // 3. Co-criação (Comentários/Sugestões, Acordo de Apoio e Versão Inicial)
    const insertComment = db.prepare(`
      INSERT INTO pdi_comments (
        pdi_id, objective_id, action_id, parent_comment_id, author_name, author_role,
        comment_type, content, suggested_text, status, decided_by, decided_at, created_at, updated_at
      )
      VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSupport = db.prepare(`
      INSERT INTO pdi_support_commitments (
        pdi_id, category, description, status, owner_name, manager_notes, due_date, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertVersion = db.prepare(`
      INSERT INTO pdi_versions (
        pdi_id, version_number, trigger_event, actor_name, actor_role, snapshot_json, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    if (marianaPdi) {
      const marianaObj = db
        .prepare('SELECT id, title, competency, priority, success_indicator FROM pdi_objectives WHERE pdi_id = ? LIMIT 1')
        .get(marianaPdi.id) as
        | { id: number; title: string; competency: string; priority: 'low' | 'medium' | 'high'; success_indicator: string }
        | undefined;

      insertComment.run(
        marianaPdi.id,
        marianaObj?.id ?? null,
        null,
        mariana.manager_name,
        'manager',
        'suggestion',
        'Sugiro incluir um benchmark de latência p99 antes da revisão final de arquitetura.',
        'Medir p99 <= 120ms em produção após 30 dias da adoção do novo barramento.',
        'open',
        '',
        null,
        nowIso,
        nowIso,
      );
      insertComment.run(
        marianaPdi.id,
        marianaObj?.id ?? null,
        null,
        mariana.name,
        'employee',
        'comment',
        'Combinei com o time de plataforma para reservar 4h nas quintas-feiras para o laboratório de mensageria.',
        '',
        'resolved',
        mariana.name,
        nowIso,
        nowIso,
        nowIso,
      );

      insertSupport.run(
        marianaPdi.id,
        'time',
        'Proteger 4h semanais na sprint para estudos aplicados e condução de RFCs.',
        'agreed',
        mariana.manager_name,
        'Pactuado no 1:1 de abertura do ciclo.',
        addDaysIsoDate(referenceDate, 45),
        nowIso,
        nowIso,
      );
      insertSupport.run(
        marianaPdi.id,
        'exposure',
        'Convidar Mariana para apresentar a arquitetura do módulo Pix no tech talk mensal.',
        'in_progress',
        mariana.manager_name,
        'Slot reservado para a próxima edição.',
        addDaysIsoDate(referenceDate, 20),
        nowIso,
        nowIso,
      );

      const marianaActions = marianaObj
        ? (db
            .prepare(
              'SELECT id, title, model_70_20_10, due_date, status, progress FROM pdi_actions WHERE objective_id = ?',
            )
            .all(marianaObj.id) as unknown as ActionSeedRef[])
        : [];

      const snapshot: PdiVersionSnapshot = {
        title: marianaPdi.title,
        careerGoal: marianaPdi.career_goal,
        careerAspirations: 'Assumir liderança técnica e multiplicar boas práticas no squad com autonomia.',
        motivators: 'Desafios de arquitetura e mentoria de pares.',
        energyDrainers: 'Retrabalho por escopo pouco claro.',
        strengths: marianaPdi.strengths,
        improvementAreas: marianaPdi.improvement_areas,
        status: marianaPdi.status,
        objectives: marianaObj
          ? [
              {
                id: marianaObj.id,
                title: marianaObj.title,
                competency: marianaObj.competency,
                priority: marianaObj.priority,
                successIndicator: marianaObj.success_indicator,
                actions: marianaActions.map((a) => ({
                  id: a.id,
                  title: a.title,
                  model702010: a.model_70_20_10,
                  dueDate: a.due_date,
                  status: a.status,
                  progress: a.progress,
                })),
              },
            ]
          : [],
      };
      insertVersion.run(
        marianaPdi.id,
        1,
        'created',
        mariana.name,
        'employee',
        JSON.stringify(snapshot),
        nowIso,
      );
    }

    if (lucasPdi) {
      insertSupport.run(
        lucasPdi.id,
        'budget',
        'Aprovar participação em workshop executivo de Product Analytics e experimentação.',
        'requested',
        lucas.manager_name,
        '',
        addDaysIsoDate(referenceDate, 30),
        nowIso,
        nowIso,
      );
    }

    // 4. Diário de Aprendizagem & Brag Document
    const insertReflection = db.prepare(`
      INSERT INTO reflection_entries (
        employee_id, cycle_id, pdi_action_id, entry_type, title, what_learned,
        how_applied, impact_summary, tags_json, entry_date, created_at, updated_at
      )
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertReflection.run(
      mariana.id,
      activeCycle?.id ?? null,
      'learning_reflection',
      'Padrões de idempotência e dead-letter queue em eventos críticos',
      'Aprendi que filas de reprocessamento exigem chaves idempotentes desde a origem para evitar efeitos colaterais.',
      'Apliquei o padrão no consumidor de notificações financeiras junto ao time de Plataforma.',
      'Reduzimos falhas de reprocessamento manual a zero nas últimas duas sprints.',
      JSON.stringify(['Arquitetura', '70% Prática']),
      addDaysIsoDate(referenceDate, -5),
      nowIso,
      nowIso,
    );
    insertReflection.run(
      mariana.id,
      activeCycle?.id ?? null,
      'brag_achievement',
      'Liderança da migração de observabilidade sem downtime',
      'Coordenei 3 squads na instrumentação distribuída com OpenTelemetry e definição de SLOs.',
      'Documentei o playbook interno e realizei sessão de repasse para 12 pessoas engenheiras.',
      'Tempo médio de detecção (MTTD) caiu de 28 min para 6 min em incidentes críticos.',
      JSON.stringify(['Brag Doc', 'Ownership', 'Impacto']),
      addDaysIsoDate(referenceDate, -2),
      nowIso,
      nowIso,
    );
    insertReflection.run(
      lucas.id,
      activeCycle?.id ?? null,
      'brag_achievement',
      'Lançamento do painel de retenção por coorte no módulo Enterprise',
      'Estruturei as métricas-chave junto com Dados e validei hipóteses com 8 clientes-âncora.',
      'Adoção semanal do recurso subiu 24% no primeiro mês pós-lançamento.',
      'Embasou a priorização do roadmap Q3 com dados auditáveis.',
      JSON.stringify(['Produto', 'Dados']),
      addDaysIsoDate(referenceDate, -4),
      nowIso,
      nowIso,
    );

    // 5. Pulso Semanal Assíncrono
    const insertPulse = db.prepare(`
      INSERT INTO pulse_checkins (
        employee_id, pdi_id, week_start, mood_score, confidence_score,
        progress_note, blockers, help_needed, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPulse.run(
      mariana.id,
      marianaPdi?.id ?? null,
      addDaysIsoDate(referenceDate, -14),
      4,
      4,
      'Avancei na escrita do RFC de eventos e alinhei dependências com Dados.',
      '',
      '',
      nowIso,
    );
    insertPulse.run(
      mariana.id,
      marianaPdi?.id ?? null,
      addDaysIsoDate(referenceDate, -7),
      4,
      5,
      'RFC aprovado sem ressalvas e primeira sessão de mentoria com Thiago realizada.',
      '',
      'Confirmar data do tech talk com o time de Engenharia.',
      nowIso,
    );
    insertPulse.run(
      beatriz.id,
      null,
      addDaysIsoDate(referenceDate, -10),
      2,
      2,
      'Semana intensa de fechamento de propostas impediu avançar nas ações do PDI.',
      'Sobrecarga de reuniões comerciais sem janela protegida.',
      'Realinhar prioridade das entregas com o gestor no 1:1.',
      nowIso,
    );

    // 6. Reuniões 1:1 Colaborativas
    const insertOneOnOne = db.prepare(`
      INSERT INTO one_on_one_meetings (
        employee_id, manager_name, pdi_id, scheduled_at, duration_minutes, status, summary_notes, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAgenda = db.prepare(`
      INSERT INTO one_on_one_agenda_items (
        meeting_id, title, notes, proposed_by_role, proposed_by_name, recurring, completed, converted_action_id, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);

    const meetingMarianaId = Number(
      insertOneOnOne.run(
        mariana.id,
        mariana.manager_name,
        marianaPdi?.id ?? null,
        `${addDaysIsoDate(referenceDate, 3)}T15:00`,
        45,
        'scheduled',
        'Alinhamento quinzenal de carreira, RFCs e acordo de exposição técnica.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAgenda.run(
      meetingMarianaId,
      'Validar escopo da apresentação no Tech Talk de Arquitetura',
      'Quero revisar os 3 principais aprendizados de observabilidade que vou levar ao time.',
      'employee',
      mariana.name,
      0,
      0,
      nowIso,
    );
    insertAgenda.run(
      meetingMarianaId,
      'Check-in de carga de trabalho e espaço para mentoria (20%)',
      'Garantir que as 4h semanais continuam protegidas na sprint.',
      'employee',
      mariana.name,
      1,
      0,
      nowIso,
    );
    insertAgenda.run(
      meetingMarianaId,
      'Feedback 180° sobre condução do último pós-mortem',
      'Reforçar pontos fortes e alinhar próximo passo para cargo Sênior.',
      'manager',
      mariana.manager_name,
      0,
      0,
      nowIso,
    );

    // 7. Marketplace Interno de Oportunidades (70%)
    const insertOpp = db.prepare(`
      INSERT INTO internal_opportunities (
        title, description, kind, department, owner_name, competency_ids_json,
        hours_per_week, duration_weeks, max_participants, status, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const opp1Id = Number(
      insertOpp.run(
        'Força-Tarefa de Arquitetura de Eventos & Observabilidade',
        'Desenhar padrões compartilhados de mensageria e SLOs críticos entre Engenharia e Plataforma.',
        'task_force',
        'Engenharia',
        'Rafael Almeida',
        JSON.stringify(compArquitetura ? [compArquitetura] : []),
        4,
        8,
        2,
        'open',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertOpp.run(
      'Shadowing em Comitê de Estratégia e Precificação Enterprise',
      'Acompanhar reuniões executivas de fechamento e discovery com contas-chave para desenvolver visão de negócio.',
      'shadowing',
      'Produto',
      'Camila Nogueira',
      JSON.stringify(compProduto ? [compProduto] : []),
      3,
      6,
      2,
      'open',
      nowIso,
      nowIso,
    );
    insertOpp.run(
      'Gig: Playbook de Storytelling de Dados para Lideranças',
      'Criar um guia prático e templates visuais para apresentações mensais de indicadores.',
      'gig',
      'Pessoas & Cultura',
      'Fernanda Lima',
      JSON.stringify(compNegociacao ? [compNegociacao] : []),
      4,
      4,
      1,
      'open',
      nowIso,
      nowIso,
    );

    db.prepare(`
      INSERT INTO opportunity_applications (
        opportunity_id, employee_id, motivation, status, decision_notes, added_action_id, created_at, updated_at
      )
      VALUES (?, ?, ?, 'applied', '', NULL, ?, ?)
    `).run(
      opp1Id,
      mariana.id,
      'Quero aplicar os conceitos do meu objetivo de arquitetura em escala real entre squads.',
      nowIso,
      nowIso,
    );

    // 8. Mural de Reconhecimento (Kudos)
    const insertKudos = db.prepare(`
      INSERT INTO kudos_posts (from_name, from_role, to_employee_id, cultural_value, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertReaction = db.prepare(`
      INSERT INTO kudos_reactions (post_id, reaction, actor_name, created_at)
      VALUES (?, ?, ?, ?)
    `);

    const k1 = Number(
      insertKudos.run(
        'Lucas Ferreira',
        'employee',
        mariana.id,
        'Excelência Técnica',
        'Obrigado por destravar a instrumentação de telemetria antes do lançamento! Fez total diferença na estabilidade.',
        nowIso,
      ).lastInsertRowid,
    );
    insertReaction.run(k1, 'rocket', 'Rafael Almeida', nowIso);
    insertReaction.run(k1, 'applause', 'Thiago Oliveira', nowIso);

    const k2 = Number(
      insertKudos.run(
        'Rafael Almeida',
        'manager',
        thiago.id,
        'Orientação a Dados',
        'Excelente síntese dos indicadores de retenção e desenvolvimento para o comitê executivo desta semana.',
        nowIso,
      ).lastInsertRowid,
    );
    insertReaction.run(k2, 'star', 'Mariana Costa', nowIso);

    // 9. Configurações iniciais de integrações
    const insertInt = db.prepare(`
      INSERT INTO integration_configs (provider, enabled, mode, webhook_url, config_json, last_tested_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertInt.run('slack', 1, 'simulated', '', JSON.stringify({ channel: '#pdi-e-reconhecimento' }), nowIso, nowIso);
    insertInt.run('teams', 0, 'simulated', '', JSON.stringify({ teamName: 'Desenvolvimento & Cultura' }), null, nowIso);
    insertInt.run('lms_sync', 1, 'simulated', '', JSON.stringify({ sources: ['Alura', 'Udemy Business', 'Coursera'] }), nowIso, nowIso);
    insertInt.run('smtp_email', 1, 'simulated', '', JSON.stringify({ outboxMirror: true }), nowIso, nowIso);

    db.prepare(`
      INSERT INTO integration_events (provider, event_type, status, payload_preview, response_summary, created_at)
      VALUES ('slack', 'kudos_published', 'simulated', ?, ?, ?)
    `).run(
      'Kudos para Mariana Costa (Excelência Técnica)',
      'Simulado no canal #pdi-e-reconhecimento',
      nowIso,
    );

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

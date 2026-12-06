import type { DatabaseSync } from 'node:sqlite';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const baseMs = Date.parse(`${baseIso}T00:00:00Z`);
  const shifted = new Date(baseMs + deltaDays * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Popula dados iniciais realistas em pt-BR apenas quando colaboradores e ciclos estiverem vazios.
 */
export function seedIfEmpty(
  db: DatabaseSync,
  referenceDate: string = getTodayIsoDate(),
): boolean {
  const empRow = db.prepare('SELECT COUNT(*) AS count FROM employees').get() as {
    count: number;
  };
  const cycleRow = db.prepare('SELECT COUNT(*) AS count FROM cycles').get() as {
    count: number;
  };

  if (empRow.count > 0 || cycleRow.count > 0) {
    return false;
  }

  const nowIso = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const insertCycle = db.prepare(`
      INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const activeCycle = insertCycle.run(
      'Ciclo 2026.2 — Desenvolvimento Contínuo',
      shiftIsoDate(referenceDate, -90),
      shiftIsoDate(referenceDate, 90),
      'active',
      'Ciclo semestral vigente com foco em autonomia técnica, liderança colaborativa e entregas de alto impacto.',
      nowIso,
      nowIso,
    );
    const plannedCycle = insertCycle.run(
      'Ciclo 2027.1 — Planejamento Estratégico',
      shiftIsoDate(referenceDate, 95),
      shiftIsoDate(referenceDate, 275),
      'planned',
      'Próximo ciclo semestral de desenvolvimento individual e preparação para sucessão.',
      nowIso,
      nowIso,
    );

    const activeCycleId = Number(activeCycle.lastInsertRowid);
    const plannedCycleId = Number(plannedCycle.lastInsertRowid);

    const insertEmployee = db.prepare(`
      INSERT INTO employees (name, email, role, department, manager_name, hire_date, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const emp1 = Number(
      insertEmployee.run(
        'Mariana Costa',
        'mariana.costa@empresa.com.br',
        'Engenheira de Software Pleno',
        'Engenharia',
        'Rafael Almeida',
        '2024-03-18',
        1,
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const emp2 = Number(
      insertEmployee.run(
        'Lucas Ferreira',
        'lucas.ferreira@empresa.com.br',
        'Product Manager',
        'Produto',
        'Camila Nogueira',
        '2023-08-01',
        1,
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const emp3 = Number(
      insertEmployee.run(
        'Beatriz Souza',
        'beatriz.souza@empresa.com.br',
        'Executiva de Contas Sênior',
        'Comercial',
        'Gustavo Mendes',
        '2022-11-10',
        1,
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const emp4 = Number(
      insertEmployee.run(
        'Thiago Oliveira',
        'thiago.oliveira@empresa.com.br',
        'Analista de People Analytics',
        'Pessoas & Cultura',
        'Fernanda Lima',
        '2025-01-15',
        1,
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const insertPdi = db.prepare(`
      INSERT INTO pdis (employee_id, cycle_id, title, career_goal, strengths, improvement_areas, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertObjective = db.prepare(`
      INSERT INTO pdi_objectives (pdi_id, title, competency, category, success_indicator, priority, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAction = db.prepare(`
      INSERT INTO pdi_actions (objective_id, title, description, model_70_20_10, due_date, status, progress, evidence_notes, completed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertCheckin = db.prepare(`
      INSERT INTO pdi_checkins (pdi_id, checkin_date, author_name, author_role, summary, achievements, blockers, next_steps, sentiment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // PDI 1 — Mariana Costa (Engenharia)
    const pdi1 = Number(
      insertPdi.run(
        emp1,
        activeCycleId,
        'Trilha de Evolução para Engenharia Sênior',
        'Assumir referência técnica do squad de plataforma e liderar decisões de arquitetura distribuída nos próximos 6 meses.',
        'Alta qualidade de código, domínio de TypeScript e colaboração proativa em code reviews.',
        'Visão sistêmica de observabilidade em produção e comunicação executiva de trade-offs.',
        'active',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const pdi1Obj1 = Number(
      insertObjective.run(
        pdi1,
        'Liderar desenho arquitetural e observabilidade de serviços críticos',
        'Arquitetura de Software',
        'technical',
        'Publicar 2 RFCs aprovadas pelo capítulo de arquitetura e reduzir MTTR em 25%.',
        'high',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAction.run(
      pdi1Obj1,
      'Conduzir RFC de fila assíncrona e retry idempotente',
      'Mapear gargalos do fluxo atual e liderar revisão técnica com 3 squads.',
      '70_experience',
      shiftIsoDate(referenceDate, -20),
      'completed',
      100,
      'RFC-014 aprovada por unanimidade e em implantação no sprint atual.',
      shiftIsoDate(referenceDate, -18) + 'T17:00:00Z',
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi1Obj1,
      'Implantar painel de SLOs e alertas de latência p95',
      'Definir métricas golden signals e configurar alertas acionáveis para o plantão.',
      '70_experience',
      shiftIsoDate(referenceDate, 7),
      'in_progress',
      70,
      'Métricas já coletadas em homologação; falta validar limiares em produção.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi1Obj1,
      'Sessões quinzenais de mentoria com Staff Engineer',
      'Revisar decisões de design e postura em discussões de trade-offs.',
      '20_social',
      shiftIsoDate(referenceDate, 25),
      'in_progress',
      50,
      'Três sessões realizadas com foco em resiliência e decomposição de domínio.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi1Obj1,
      'Formação avançada em Sistemas Distribuídos e SRE',
      'Concluir trilha prática de confiabilidade e compartilhar resumo com o time.',
      '10_formal',
      shiftIsoDate(referenceDate, -5),
      'in_progress',
      60,
      'Módulos 1 a 3 concluídos; laboratório final pendente por pico de entregas.',
      null,
      nowIso,
      nowIso,
    );

    const pdi1Obj2 = Number(
      insertObjective.run(
        pdi1,
        'Ampliar influência técnica e mentoria de desenvolvedores juniores',
        'Comunicação e Mentoria',
        'leadership',
        'Acompanhar 2 devs no onboarding e facilitar 1 tech talk mensal.',
        'medium',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAction.run(
      pdi1Obj2,
      'Atuar como buddy técnica no onboarding de novo integrante',
      'Realizar pair programming semanal e revisar primeiras entregas.',
      '70_experience',
      shiftIsoDate(referenceDate, 30),
      'in_progress',
      75,
      'Feedback positivo do novo dev na pesquisa de 30 dias.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi1Obj2,
      'Apresentar Guild Talk sobre testes de contrato',
      'Preparar estudo de caso real do squad e conduzir Q&A.',
      '20_social',
      shiftIsoDate(referenceDate, 45),
      'not_started',
      0,
      '',
      null,
      nowIso,
      nowIso,
    );

    insertCheckin.run(
      pdi1,
      shiftIsoDate(referenceDate, -12),
      'Rafael Almeida',
      'manager',
      'Boa cadência nas entregas práticas. RFC recebeu excelentes comentários da liderança técnica.',
      'Aprovação da RFC-014 e evolução consistente na mentoria de par.',
      'Curso de SRE atrasou 5 dias por conta da migração de infraestrutura.',
      'Reservar 2h na sexta-feira pela manhã para finalizar o laboratório do curso.',
      'on_track',
      nowIso,
    );

    // PDI 2 — Lucas Ferreira (Produto)
    const pdi2 = Number(
      insertPdi.run(
        emp2,
        activeCycleId,
        'Estratégia de Produto Orientada a Dados e Receita',
        'Evoluir para Group Product Manager conectando discovery contínuo a métricas financeiras de expansão.',
        'Excelente relacionamento com clientes enterprise e clareza na priorização de roadmap.',
        'Modelagem de cohort de retenção e alinhamento executivo com diretoria financeira.',
        'active',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const pdi2Obj1 = Number(
      insertObjective.run(
        pdi2,
        'Estruturar framework de métricas de retenção e expansão (NRR)',
        'Analytics de Produto',
        'business',
        'Painel mensal de NRR adotado nas revisões executivas de produto.',
        'high',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAction.run(
      pdi2Obj1,
      'Conduzir discovery de monetização para contas mid-market',
      'Entrevistar 12 clientes ativos e consolidar árvore de oportunidades.',
      '70_experience',
      shiftIsoDate(referenceDate, -15),
      'completed',
      100,
      'Relatório apresentado no Comitê de Produto com 3 hipóteses priorizadas.',
      shiftIsoDate(referenceDate, -14) + 'T15:30:00Z',
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi2Obj1,
      'Construir modelo de cohort junto ao time de BI',
      'Definir regras de churn líquido e automação semanal.',
      '70_experience',
      shiftIsoDate(referenceDate, 10),
      'blocked',
      35,
      'Aguardando liberação de acesso às tabelas consolidadas de faturamento.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi2Obj1,
      'Shadowing quinzenal com Head de FP&A',
      'Acompanhar fechamento de DRE de produto e leitura de margem.',
      '20_social',
      shiftIsoDate(referenceDate, 20),
      'in_progress',
      50,
      'Duas reuniões concluídas; glossário financeiro compartilhado com PMs.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi2Obj1,
      'Workshop executivo de Product Strategy & Pricing',
      'Aplicar canvas de precificação no produto principal.',
      '10_formal',
      shiftIsoDate(referenceDate, -2),
      'completed',
      100,
      'Certificado emitido e canvas aplicado em dinâmica com o squad.',
      shiftIsoDate(referenceDate, -3) + 'T18:00:00Z',
      nowIso,
      nowIso,
    );

    insertCheckin.run(
      pdi2,
      shiftIsoDate(referenceDate, -4),
      'Camila Nogueira',
      'manager',
      'Discovery gerou insights valiosos, porém a ação de cohort precisa de desbloqueio de dados.',
      'Conclusão do workshop de pricing e excelente feedback dos clientes entrevistados.',
      'Dependência de permissão no data warehouse pelo time de Segurança.',
      'Escalar ticket de acesso com CISO até quarta-feira.',
      'attention',
      nowIso,
    );

    // PDI 3 — Beatriz Souza (Comercial)
    const pdi3 = Number(
      insertPdi.run(
        emp3,
        activeCycleId,
        'Preparação para Coordenação de Vendas Enterprise',
        'Desenvolver gestão de pipeline de equipe e coaching comercial para transição para Coordenação.',
        'Alta taxa de conversão em contas estratégicas e disciplina de CRM.',
        'Delegação estruturada, previsão de receita em nível de time e condução de 1:1s.',
        'active',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const pdi3Obj1 = Number(
      insertObjective.run(
        pdi3,
        'Dominar rituais de gestão de pipeline e coaching comercial',
        'Liderança de Vendas',
        'leadership',
        'Conduzir 100% das revisões semanais do subgrupo com acurácia de forecast >= 85%.',
        'high',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAction.run(
      pdi3Obj1,
      'Liderar revisão semanal de forecast de 3 executivos plenos',
      'Aplicar metodologia MEDDPICC nas oportunidades acima de R$ 150 mil.',
      '70_experience',
      shiftIsoDate(referenceDate, -8),
      'in_progress',
      45,
      'Duas revisões realizadas; falta padronizar scorecard de risco.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi3Obj1,
      'Mentoria com Diretor Comercial sobre negociações C-Level',
      'Debriefing após reuniões estratégicas com decisores.',
      '20_social',
      shiftIsoDate(referenceDate, 12),
      'in_progress',
      65,
      'Feedback positivo sobre condução de comitê de compras.',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi3Obj1,
      'Curso de Gestão de Equipes Comerciais de Alta Performance',
      'Estudar rituais de 1:1, ramp-up e desenho de metas.',
      '10_formal',
      shiftIsoDate(referenceDate, 35),
      'not_started',
      0,
      '',
      null,
      nowIso,
      nowIso,
    );

    insertCheckin.run(
      pdi3,
      shiftIsoDate(referenceDate, -6),
      'Gustavo Mendes',
      'manager',
      'Ação de forecast está com prazo vencido porque priorizamos fechamento de fim de mês.',
      'Excelente atuação apoiando colega em conta do setor financeiro.',
      'Falta de tempo dedicado para documentar o scorecard MEDDPICC.',
      'Replanejar entrega do scorecard para os próximos 5 dias úteis.',
      'at_risk',
      nowIso,
    );

    // PDI 4 — Thiago Oliveira (Pessoas & Cultura) - Planejado para próximo ciclo + ativo concluído
    const pdi4 = Number(
      insertPdi.run(
        emp4,
        plannedCycleId,
        'Automação de Indicadores de Gente e Retenção',
        'Tornar-se referência em People Analytics conectando pesquisa de clima, turnover e trilhas de PDI.',
        'Organização analítica, empatia na escuta ativa e domínio de SQL.',
        'Storytelling executivo para diretoria e modelagem preditiva simples.',
        'draft',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const pdi4Obj1 = Number(
      insertObjective.run(
        pdi4,
        'Construir narrativa executiva de indicadores de talentos',
        'Storytelling com Dados',
        'behavioral',
        'Apresentar caderno trimestral de talentos para o board com plano de ação aprovado.',
        'medium',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertAction.run(
      pdi4Obj1,
      'Prototipar painel executivo de adesão aos PDIs',
      'Consolidar indicadores de evolução por diretoria.',
      '70_experience',
      shiftIsoDate(referenceDate, 120),
      'not_started',
      0,
      '',
      null,
      nowIso,
      nowIso,
    );
    insertAction.run(
      pdi4Obj1,
      'Troca quinzenal com People Partner Sênior',
      'Validar linguagem executiva e recomendações práticas para gestores.',
      '20_social',
      shiftIsoDate(referenceDate, 135),
      'not_started',
      0,
      '',
      null,
      nowIso,
      nowIso,
    );

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

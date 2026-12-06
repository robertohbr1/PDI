import type { DatabaseSync } from 'node:sqlite';
import type { PdiTemplateContent } from '../../shared/engagementTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';

/**
 * Popula o catálogo de trilhas, cargos, competências, treinamentos, orçamentos,
 * templates, avaliações e sucessão quando `competencies` estiver vazio.
 */
export function seedCatalogIfEmpty(
  db: DatabaseSync,
  referenceDate: string = getTodayIsoDate(),
): boolean {
  const countRow = db
    .prepare('SELECT COUNT(*) AS count FROM competencies')
    .get() as { count: number };

  if (countRow.count > 0) {
    return false;
  }

  const nowIso = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const insertTrack = db.prepare(`
      INSERT INTO career_tracks (name, department, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const engTrackId = Number(
      insertTrack.run(
        'Trilha de Engenharia de Software',
        'Engenharia',
        'Progressão técnica de Engenharia Júnior até Staff Engineer.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const prodTrackId = Number(
      insertTrack.run(
        'Trilha de Gestão de Produto',
        'Produto',
        'Evolução de Product Manager até Head de Produto.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const salesTrackId = Number(
      insertTrack.run(
        'Trilha Comercial Enterprise',
        'Comercial',
        'Desenvolvimento de Executivos de Contas até Coordenação Comercial.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const peopleTrackId = Number(
      insertTrack.run(
        'Trilha de Pessoas & Analytics',
        'Pessoas & Cultura',
        'Carreira em People Analytics, Business Partner e Cultura Organizacional.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const insertPosition = db.prepare(`
      INSERT INTO job_positions (name, department, track_id, level_order, is_critical, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const posEngPleno = Number(
      insertPosition.run(
        'Engenheira de Software Pleno',
        'Engenharia',
        engTrackId,
        2,
        0,
        'Desenvolve serviços escaláveis e participa de decisões de arquitetura.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const posEngSenior = Number(
      insertPosition.run(
        'Engenheiro(a) de Software Sênior',
        'Engenharia',
        engTrackId,
        3,
        0,
        'Lidera entregas complexas, mentorias e desenho técnico de squad.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const posStaffEng = Number(
      insertPosition.run(
        'Staff Software Engineer',
        'Engenharia',
        engTrackId,
        4,
        1,
        'Define arquitetura transversal entre múltiplos squads e confiabilidade.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const posPm = Number(
      insertPosition.run(
        'Product Manager',
        'Produto',
        prodTrackId,
        2,
        0,
        'Conduz discovery contínuo, roadmap e entrega de valor de negócio.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const posGpm = Number(
      insertPosition.run(
        'Group Product Manager',
        'Produto',
        prodTrackId,
        3,
        1,
        'Lidera portfólio de produtos, estratégia de receita e PMs.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const posExecSenior = Number(
      insertPosition.run(
        'Executiva de Contas Sênior',
        'Comercial',
        salesTrackId,
        2,
        0,
        'Gerencia ciclo completo de vendas consultivas em contas enterprise.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const posCoordSales = Number(
      insertPosition.run(
        'Coordenador(a) de Vendas Enterprise',
        'Comercial',
        salesTrackId,
        3,
        1,
        'Lidera squad de executivos, acurácia de forecast e coaching comercial.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const posPeopleAnalytics = Number(
      insertPosition.run(
        'Analista de People Analytics',
        'Pessoas & Cultura',
        peopleTrackId,
        2,
        0,
        'Estrutura métricas de talentos, retenção e pesquisa organizacional.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const insertCompetency = db.prepare(`
      INSERT INTO competencies (name, category, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const cArq = Number(
      insertCompetency.run(
        'Arquitetura de Software',
        'technical',
        'Desenho de sistemas distribuídos, resilientes e observáveis.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cSre = Number(
      insertCompetency.run(
        'Observabilidade e Confiabilidade (SRE)',
        'technical',
        'SLOs, telemetria, prevenção e resposta a incidentes.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cMentoria = Number(
      insertCompetency.run(
        'Comunicação e Mentoria',
        'leadership',
        'Feedback estruturado, pair programming e desenvolvimento de pares.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cProdAnalytics = Number(
      insertCompetency.run(
        'Analytics de Produto',
        'business',
        'Métricas de retenção, NRR, cohorts e experimentação orientada a dados.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cPricing = Number(
      insertCompetency.run(
        'Estratégia e Precificação',
        'business',
        'Modelagem de monetização e alinhamento financeiro com FP&A.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cLidVendas = Number(
      insertCompetency.run(
        'Liderança de Vendas',
        'leadership',
        'Gestão de pipeline, forecast e coaching em metodologia consultiva.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cNegociacao = Number(
      insertCompetency.run(
        'Negociação Executiva C-Level',
        'business',
        'Condução de comitês de compra e propostas de alto valor.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cStorytelling = Number(
      insertCompetency.run(
        'Storytelling com Dados',
        'behavioral',
        'Comunicação clara de insights e recomendações para diretoria.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cPeopleMetrics = Number(
      insertCompetency.run(
        'People Analytics e Modelagem',
        'technical',
        'SQL, estatística aplicada e indicadores de clima e retenção.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const cInfluencia = Number(
      insertCompetency.run(
        'Influência Sem Autoridade Formal',
        'behavioral',
        'Alinhamento transversal entre áreas e resolução construtiva de conflitos.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const insertPosComp = db.prepare(`
      INSERT INTO position_competencies (position_id, competency_id, expected_level)
      VALUES (?, ?, ?)
    `);

    const expectations: Array<[number, number, number]> = [
      [posEngPleno, cArq, 4],
      [posEngPleno, cSre, 3],
      [posEngPleno, cMentoria, 3],
      [posEngPleno, cInfluencia, 3],
      [posEngSenior, cArq, 4],
      [posEngSenior, cSre, 4],
      [posEngSenior, cMentoria, 4],
      [posStaffEng, cArq, 5],
      [posStaffEng, cSre, 5],
      [posStaffEng, cInfluencia, 5],
      [posPm, cProdAnalytics, 4],
      [posPm, cPricing, 4],
      [posPm, cStorytelling, 4],
      [posPm, cInfluencia, 4],
      [posGpm, cProdAnalytics, 5],
      [posGpm, cPricing, 5],
      [posGpm, cMentoria, 4],
      [posExecSenior, cLidVendas, 4],
      [posExecSenior, cNegociacao, 4],
      [posExecSenior, cStorytelling, 3],
      [posCoordSales, cLidVendas, 5],
      [posCoordSales, cNegociacao, 5],
      [posCoordSales, cMentoria, 4],
      [posPeopleAnalytics, cPeopleMetrics, 4],
      [posPeopleAnalytics, cStorytelling, 4],
      [posPeopleAnalytics, cInfluencia, 3],
    ];
    for (const [posId, compId, level] of expectations) {
      insertPosComp.run(posId, compId, level);
    }

    // Vincular colaboradores existentes aos cargos e marcar mentores
    const findEmp = db.prepare('SELECT id FROM employees WHERE email = ?');
    const mariana = findEmp.get('mariana.costa@empresa.com.br') as { id: number } | undefined;
    const lucas = findEmp.get('lucas.ferreira@empresa.com.br') as { id: number } | undefined;
    const beatriz = findEmp.get('beatriz.souza@empresa.com.br') as { id: number } | undefined;
    const thiago = findEmp.get('thiago.oliveira@empresa.com.br') as { id: number } | undefined;

    if (mariana) {
      db.prepare(
        'UPDATE employees SET position_id = ?, is_mentor = 1, mentor_expertise = ? WHERE id = ?',
      ).run(posEngPleno, 'TypeScript, testes automatizados e arquitetura limpa', mariana.id);
    }
    if (lucas) {
      db.prepare(
        'UPDATE employees SET position_id = ?, is_mentor = 1, mentor_expertise = ? WHERE id = ?',
      ).run(posPm, 'Discovery contínuo, priorização de roadmap e métricas B2B', lucas.id);
    }
    if (beatriz) {
      db.prepare(
        'UPDATE employees SET position_id = ?, is_mentor = 1, mentor_expertise = ? WHERE id = ?',
      ).run(posExecSenior, 'Negociação enterprise e metodologia MEDDPICC', beatriz.id);
    }
    if (thiago) {
      db.prepare('UPDATE employees SET position_id = ? WHERE id = ?').run(
        posPeopleAnalytics,
        thiago.id,
      );
    }

    // Avaliações de competências (autoavaliação + calibração do gestor)
    const insertAssess = db.prepare(`
      INSERT INTO employee_competency_assessments
        (employee_id, competency_id, self_level, manager_level, self_assessed_at, manager_assessed_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const assessments: Array<[number | undefined, number, number, number | null]> = [
      [mariana?.id, cArq, 3, 3],
      [mariana?.id, cSre, 2, 2],
      [mariana?.id, cMentoria, 3, 3],
      [mariana?.id, cInfluencia, 3, 2],
      [lucas?.id, cProdAnalytics, 3, 3],
      [lucas?.id, cPricing, 2, 2],
      [lucas?.id, cStorytelling, 4, 4],
      [lucas?.id, cInfluencia, 4, 3],
      [beatriz?.id, cLidVendas, 3, 2],
      [beatriz?.id, cNegociacao, 4, 4],
      [beatriz?.id, cStorytelling, 3, 3],
      [thiago?.id, cPeopleMetrics, 4, 4],
      [thiago?.id, cStorytelling, 2, 2],
      [thiago?.id, cInfluencia, 3, null],
    ];
    for (const [empId, compId, selfLvl, mgrLvl] of assessments) {
      if (empId) {
        insertAssess.run(
          empId,
          compId,
          selfLvl,
          mgrLvl,
          referenceDate,
          mgrLvl !== null ? referenceDate : null,
        );
      }
    }

    // Vincular competency_id nos objetivos já semeados
    db.prepare('UPDATE pdi_objectives SET competency_id = ? WHERE competency = ?').run(
      cArq,
      'Arquitetura de Software',
    );
    db.prepare('UPDATE pdi_objectives SET competency_id = ? WHERE competency = ?').run(
      cMentoria,
      'Comunicação e Mentoria',
    );
    db.prepare('UPDATE pdi_objectives SET competency_id = ? WHERE competency = ?').run(
      cProdAnalytics,
      'Analytics de Produto',
    );
    db.prepare('UPDATE pdi_objectives SET competency_id = ? WHERE competency = ?').run(
      cLidVendas,
      'Liderança de Vendas',
    );
    db.prepare('UPDATE pdi_objectives SET competency_id = ? WHERE competency = ?').run(
      cStorytelling,
      'Storytelling com Dados',
    );

    // Avaliações 9-Box no ciclo ativo
    const activeCycle = db
      .prepare("SELECT id FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;

    if (activeCycle) {
      const insertReview = db.prepare(`
        INSERT INTO performance_reviews (
          employee_id, cycle_id, performance, potential,
          calibration_status, initial_performance, initial_potential,
          calibrated_by, calibrated_at, released_at, calibration_justification,
          reviewer_name, notes, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertCalibrationEvent = db.prepare(`
        INSERT INTO performance_calibration_events (
          review_id, action, from_status, to_status,
          previous_performance, previous_potential, new_performance, new_potential,
          actor_name, actor_role, justification, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      if (mariana) {
        insertReview.run(
          mariana.id,
          activeCycle.id,
          3,
          3,
          'released',
          3,
          3,
          'Comitê Executivo / RH',
          nowIso,
          nowIso,
          'Consenso do comitê confirmando desempenho excepcional e prontidão para Staff.',
          'Rafael Almeida',
          'Forte entrega técnica e potencial claro para liderança de arquitetura.',
          nowIso,
          nowIso,
        );
      }
      if (lucas) {
        const lucasReviewId = Number(
          insertReview.run(
            lucas.id,
            activeCycle.id,
            2,
            3,
            'calibrated',
            2,
            2,
            'Comitê Executivo / RH',
            nowIso,
            null,
            'Potencial elevado após liderança de discovery de retenção entre squads.',
            'Camila Nogueira',
            'Excelente visão estratégica; consolidar modelagem financeira de produto.',
            nowIso,
            nowIso,
          ).lastInsertRowid,
        );
        insertCalibrationEvent.run(
          lucasReviewId,
          'calibrated',
          'in_calibration',
          'calibrated',
          2,
          2,
          2,
          3,
          'Comitê Executivo / RH',
          'hr',
          'Potencial elevado após liderança de discovery de retenção entre squads.',
          nowIso,
        );
      }
      if (beatriz) {
        insertReview.run(
          beatriz.id,
          activeCycle.id,
          3,
          2,
          'in_calibration',
          3,
          2,
          '',
          null,
          null,
          '',
          'Gustavo Mendes',
          'Referência em fechamento enterprise; em transição para gestão de time.',
          nowIso,
          nowIso,
        );
      }
      if (thiago) {
        insertReview.run(
          thiago.id,
          activeCycle.id,
          2,
          2,
          'draft',
          2,
          2,
          '',
          null,
          null,
          '',
          'Fernanda Lima',
          'Boa base analítica; próximo passo é narrativa executiva.',
          nowIso,
          nowIso,
        );
      }

      // Orçamentos por departamento no ciclo ativo
      const insertBudget = db.prepare(`
        INSERT INTO department_budgets (department, cycle_id, amount, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      insertBudget.run('Engenharia', activeCycle.id, 18000, nowIso, nowIso);
      insertBudget.run('Produto', activeCycle.id, 12000, nowIso, nowIso);
      insertBudget.run('Comercial', activeCycle.id, 10000, nowIso, nowIso);
      insertBudget.run('Pessoas & Cultura', activeCycle.id, 8000, nowIso, nowIso);
    }

    // Matriz de risco de retenção inicial
    const insertRetentionRisk = db.prepare(`
      INSERT INTO employee_retention_risks (
        employee_id, flight_risk, impact_of_loss, risk_factors, mitigation_plan, assessed_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    if (mariana) {
      insertRetentionRisk.run(
        mariana.id,
        'high',
        'high',
        'Assédio recorrente de mercado para posições Staff e desejo de maior escopo arquitetural.',
        'Acelerar trilha para Staff Engineer com patrocínio em RFCs transversais e revisão salarial no próximo ciclo.',
        'RH / People',
        nowIso,
      );
    }
    if (lucas) {
      insertRetentionRisk.run(
        lucas.id,
        'medium',
        'high',
        'Referência de domínio no portfólio B2B; busca exposição executiva em FP&A.',
        'Envolver em comitês de receita e pareamento direto com liderança de Produto.',
        'RH / People',
        nowIso,
      );
    }
    if (beatriz) {
      insertRetentionRisk.run(
        beatriz.id,
        'low',
        'high',
        'Alta identificação com cultura comercial; peça-chave no pipeline enterprise.',
        'Confirmar trilha de transição para Coordenação de Vendas no próximo semestre.',
        'RH / People',
        nowIso,
      );
    }
    if (thiago) {
      insertRetentionRisk.run(
        thiago.id,
        'low',
        'medium',
        'Engajamento estável com entregas de People Analytics.',
        'Ampliar visibilidade em fóruns executivos de talentos.',
        'RH / People',
        nowIso,
      );
    }

    // Sucessores para cargos críticos
    const insertSuccessor = db.prepare(`
      INSERT INTO succession_candidates (position_id, employee_id, readiness, notes, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    if (mariana) {
      insertSuccessor.run(
        posStaffEng,
        mariana.id,
        'ready_1_2_years',
        'Necessita consolidar observabilidade transversal e comunicação executiva.',
        nowIso,
      );
    }
    if (lucas) {
      insertSuccessor.run(
        posGpm,
        lucas.id,
        'ready_1_2_years',
        'Aprofundar FP&A e gestão de múltiplos squads de produto.',
        nowIso,
      );
    }
    if (beatriz) {
      insertSuccessor.run(
        posCoordSales,
        beatriz.id,
        'ready_now',
        'Pronta para assumir coordenação com foco em rituais de forecast.',
        nowIso,
      );
    }

    // Catálogo de treinamentos
    const insertTraining = db.prepare(`
      INSERT INTO trainings (title, provider, modality, origin, workload_hours, cost, url, competency_id, description, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const trSre = Number(
      insertTraining.run(
        'Formação Avançada em Sistemas Distribuídos e SRE',
        'Alura / FIAP',
        'online',
        'external',
        40,
        2400,
        'https://cursos.exemplo.com.br/sre-distribuido',
        cSre,
        'Resiliência, SLOs, tracing distribuído e resposta a incidentes.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const trPricing = Number(
      insertTraining.run(
        'Workshop Executivo de Product Strategy & Pricing',
        'PM3',
        'hybrid',
        'external',
        16,
        3200,
        'https://cursos.exemplo.com.br/product-pricing',
        cPricing,
        'Monetização B2B, elasticidade e alinhamento com FP&A.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const trVendas = Number(
      insertTraining.run(
        'Gestão de Equipes Comerciais de Alta Performance',
        'Academia Interna',
        'in_person',
        'internal',
        24,
        0,
        '',
        cLidVendas,
        'Rituais de 1:1, ramp-up e previsão de receita em vendas consultivas.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    insertTraining.run(
      'Storytelling Executivo com Dados',
      'Academia Interna',
      'online',
      'internal',
      12,
      0,
      '',
      cStorytelling,
      'Estruturação de apresentações executivas orientadas a decisão.',
      nowIso,
      nowIso,
    );
    insertTraining.run(
      'Liderança Técnica e Mentoria de Pares',
      'Academia Interna',
      'hybrid',
      'internal',
      16,
      0,
      '',
      cMentoria,
      'Feedback estruturado, delegação e influência sem autoridade.',
      nowIso,
      nowIso,
    );

    // Vincular treinamentos e custos às ações 10% existentes
    db.prepare(
      'UPDATE pdi_actions SET training_id = ?, estimated_cost = ? WHERE title LIKE ?',
    ).run(trSre, 2400, '%Sistemas Distribuídos e SRE%');
    db.prepare(
      'UPDATE pdi_actions SET training_id = ?, estimated_cost = ? WHERE title LIKE ?',
    ).run(trPricing, 3200, '%Product Strategy & Pricing%');
    db.prepare(
      'UPDATE pdi_actions SET training_id = ?, estimated_cost = ? WHERE title LIKE ?',
    ).run(trVendas, 0, '%Gestão de Equipes Comerciais%');

    // Templates de PDI
    const insertTemplate = db.prepare(`
      INSERT INTO pdi_templates (name, description, position_id, career_goal_suggestion, content_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const templateEng: PdiTemplateContent = {
      objectives: [
        {
          title: 'Elevar maturidade em arquitetura e confiabilidade',
          competency: 'Arquitetura de Software',
          competencyId: cArq,
          category: 'technical',
          successIndicator: 'Publicar 2 RFCs técnicas e implantar painel de SLOs.',
          priority: 'high',
          actions: [
            {
              title: 'Conduzir RFC de desenho técnico em iniciativa crítica',
              description: 'Documentar trade-offs e facilitar revisão com o capítulo.',
              model702010: '70_experience',
              dueOffsetDays: 45,
              estimatedCost: 0,
            },
            {
              title: 'Sessões quinzenais de mentoria com Staff Engineer',
              description: 'Revisar decisões de design e postura de liderança técnica.',
              model702010: '20_social',
              dueOffsetDays: 60,
              estimatedCost: 0,
            },
            {
              title: 'Formação em Sistemas Distribuídos e SRE',
              description: 'Concluir trilha e compartilhar aprendizados com o squad.',
              model702010: '10_formal',
              dueOffsetDays: 75,
              estimatedCost: 2400,
            },
          ],
        },
      ],
    };

    const templateProd: PdiTemplateContent = {
      objectives: [
        {
          title: 'Conectar discovery de produto a métricas financeiras',
          competency: 'Analytics de Produto',
          competencyId: cProdAnalytics,
          category: 'business',
          successIndicator: 'Painel de retenção/NRR adotado nas revisões mensais.',
          priority: 'high',
          actions: [
            {
              title: 'Liderar discovery de retenção e expansão com 10 clientes',
              description: 'Mapear oportunidades de valor e validar hipóteses de receita.',
              model702010: '70_experience',
              dueOffsetDays: 40,
              estimatedCost: 0,
            },
            {
              title: 'Shadowing mensal com liderança de FP&A',
              description: 'Acompanhar leitura de margem e DRE do portfólio.',
              model702010: '20_social',
              dueOffsetDays: 60,
              estimatedCost: 0,
            },
            {
              title: 'Workshop Executivo de Product Strategy & Pricing',
              description: 'Aplicar framework de precificação em iniciativa do ciclo.',
              model702010: '10_formal',
              dueOffsetDays: 50,
              estimatedCost: 3200,
            },
          ],
        },
      ],
    };

    const templateSales: PdiTemplateContent = {
      objectives: [
        {
          title: 'Consolidar gestão de pipeline e coaching comercial',
          competency: 'Liderança de Vendas',
          competencyId: cLidVendas,
          category: 'leadership',
          successIndicator: 'Acurácia de forecast acima de 85% nas revisões semanais.',
          priority: 'high',
          actions: [
            {
              title: 'Co-liderar revisão semanal de pipeline com pares',
              description: 'Aplicar scorecard de qualificação nas contas-chave.',
              model702010: '70_experience',
              dueOffsetDays: 35,
              estimatedCost: 0,
            },
            {
              title: 'Debriefing com Diretoria após reuniões C-Level',
              description: 'Receber feedback estruturado de condução executiva.',
              model702010: '20_social',
              dueOffsetDays: 50,
              estimatedCost: 0,
            },
            {
              title: 'Trilha de Gestão de Equipes Comerciais',
              description: 'Estudar rituais de coaching e definição de metas.',
              model702010: '10_formal',
              dueOffsetDays: 65,
              estimatedCost: 0,
            },
          ],
        },
      ],
    };

    insertTemplate.run(
      'Evolução para Engenharia Sênior',
      'Modelo 70-20-10 voltado a autonomia técnica, observabilidade e influência.',
      posEngPleno,
      'Assumir referência técnica do squad e liderar decisões arquiteturais.',
      JSON.stringify(templateEng),
      nowIso,
      nowIso,
    );
    insertTemplate.run(
      'Produto Orientado a Receita',
      'Modelo focado em analytics de retenção, monetização e alinhamento executivo.',
      posPm,
      'Evoluir para Group Product Manager conectando discovery a resultados financeiros.',
      JSON.stringify(templateProd),
      nowIso,
      nowIso,
    );
    insertTemplate.run(
      'Transição para Coordenação Comercial',
      'Preparação para gestão de equipe comercial e previsibilidade de pipeline.',
      posExecSenior,
      'Assumir Coordenação de Vendas Enterprise no próximo ciclo.',
      JSON.stringify(templateSales),
      nowIso,
      nowIso,
    );

    // Garantir eventos de workflow iniciais para PDIs já existentes sem histórico
    const existingPdis = db
      .prepare(`
        SELECT p.id, p.status, e.name AS employee_name, e.manager_name, p.created_at
        FROM pdis p
        INNER JOIN employees e ON e.id = p.employee_id
        WHERE NOT EXISTS (SELECT 1 FROM pdi_workflow_events w WHERE w.pdi_id = p.id)
      `)
      .all() as unknown as Array<{
      id: number;
      status: string;
      employee_name: string;
      manager_name: string;
      created_at: string;
    }>;

    const insertWf = db.prepare(`
      INSERT INTO pdi_workflow_events (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pdi of existingPdis) {
      insertWf.run(
        pdi.id,
        'created',
        '',
        'draft',
        pdi.employee_name,
        'employee',
        'PDI criado pelo colaborador.',
        pdi.created_at,
      );
      if (pdi.status === 'active' || pdi.status === 'completed' || pdi.status === 'paused') {
        insertWf.run(
          pdi.id,
          'submitted',
          'draft',
          'submitted',
          pdi.employee_name,
          'employee',
          'Enviado para validação do gestor.',
          pdi.created_at,
        );
        insertWf.run(
          pdi.id,
          'approved',
          'submitted',
          'active',
          pdi.manager_name,
          'manager',
          'Plano validado e pactuado para o ciclo.',
          pdi.created_at,
        );
      }
    }

    // Fase 2 (v4): Ciclo anterior encerrado + histórico longitudinal 180°, OKRs, Feedback SBI, Alçadas e Kirkpatrick
    let closedCycle = db
      .prepare("SELECT id FROM cycles WHERE status = 'closed' ORDER BY id ASC LIMIT 1")
      .get() as { id: number } | undefined;

    if (!closedCycle) {
      const closedId = Number(
        db
          .prepare(`
            INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
            VALUES (?, ?, ?, 'closed', ?, ?, ?)
          `)
          .run(
            'Ciclo 2026.1 — Base de Competências',
            addDaysIsoDate(referenceDate, -275),
            addDaysIsoDate(referenceDate, -95),
            'Ciclo anterior encerrado utilizado como linha de base longitudinal.',
            nowIso,
            nowIso,
          ).lastInsertRowid,
      );
      closedCycle = { id: closedId };
    }

    const insertHistory = db.prepare(`
      INSERT OR IGNORE INTO employee_competency_history (
        employee_id, competency_id, cycle_id, self_level, manager_level, recorded_at
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const [empId, compId, selfLvl, mgrLvl] of assessments) {
      if (!empId) continue;
      insertHistory.run(
        empId,
        compId,
        closedCycle.id,
        Math.max(1, selfLvl - 1),
        mgrLvl !== null ? Math.max(1, mgrLvl - 1) : null,
        addDaysIsoDate(referenceDate, -100),
      );
      if (activeCycle) {
        insertHistory.run(
          empId,
          compId,
          activeCycle.id,
          selfLvl,
          mgrLvl,
          referenceDate,
        );
      }
    }

    if (activeCycle) {
      const insertOkr = db.prepare(`
        INSERT INTO strategic_okrs (cycle_id, department, title, key_results, owner_name, progress, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const okrEngId = Number(
        insertOkr.run(
          activeCycle.id,
          'Engenharia',
          'Elevar disponibilidade e arquitetura escalável dos serviços críticos',
          'Reduzir incidentes P1 em 40% e cobrir 100% dos fluxos core com SLOs e RFCs.',
          'Rafael Almeida',
          65,
          'on_track',
          nowIso,
          nowIso,
        ).lastInsertRowid,
      );
      const okrProdId = Number(
        insertOkr.run(
          activeCycle.id,
          'Produto',
          'Acelerar retenção líquida (NRR) acima de 115% no segmento enterprise',
          'Implantar painel de cohorts e validar 3 iniciativas de expansão de receita.',
          'Camila Nogueira',
          55,
          'on_track',
          nowIso,
          nowIso,
        ).lastInsertRowid,
      );
      const okrSalesId = Number(
        insertOkr.run(
          activeCycle.id,
          'Comercial',
          'Aumentar previsibilidade de forecast enterprise para >= 85%',
          'Adotar scorecard MEDDPICC em 100% das oportunidades acima de R$ 150k.',
          'Gustavo Mendes',
          70,
          'on_track',
          nowIso,
          nowIso,
        ).lastInsertRowid,
      );

      db.prepare('UPDATE pdi_objectives SET okr_id = ? WHERE competency_id = ?').run(
        okrEngId,
        cArq,
      );
      db.prepare('UPDATE pdi_objectives SET okr_id = ? WHERE competency_id = ?').run(
        okrProdId,
        cProdAnalytics,
      );
      db.prepare('UPDATE pdi_objectives SET okr_id = ? WHERE competency_id = ?').run(
        okrSalesId,
        cLidVendas,
      );

      if (mariana) {
        db.prepare(`
          UPDATE pdis
          SET employee_acknowledged_at = ?, employee_acknowledged_by = ?, manager_acknowledged_at = ?, manager_acknowledged_by = ?
          WHERE employee_id = ? AND cycle_id = ?
        `).run(
          nowIso,
          'Mariana Costa',
          nowIso,
          'Rafael Almeida',
          mariana.id,
          activeCycle.id,
        );

        db.prepare(`
          INSERT INTO training_requests (
            employee_id, cycle_id, training_id, custom_title, provider, estimated_cost,
            justification, status, created_at, updated_at
          )
          VALUES (?, ?, ?, '', 'Alura / FIAP', 2400, ?, 'pending_manager', ?, ?)
        `).run(
          mariana.id,
          activeCycle.id,
          trSre,
          'Consolidar telemetria distribuída e arquitetura resiliente para o próximo nível da trilha.',
          nowIso,
          nowIso,
        );
      }

      if (lucas) {
        db.prepare(`
          INSERT INTO training_requests (
            employee_id, cycle_id, training_id, custom_title, provider, estimated_cost,
            justification, status, manager_decision_by, manager_decision_at, decision_notes, created_at, updated_at
          )
          VALUES (?, ?, ?, '', 'PM3', 3200, ?, 'pending_hr', 'Camila Nogueira', ?, ?, ?, ?)
        `).run(
          lucas.id,
          activeCycle.id,
          trPricing,
          'Apoiar modelagem de monetização do portfólio B2B prevista no OKR de NRR.',
          nowIso,
          'Aprovado pela gestão; encaminhado ao RH por exceder a alçada de R$ 1.500.',
          nowIso,
          nowIso,
        );
      }
    }

    const insertFeedback = db.prepare(`
      INSERT INTO continuous_feedbacks (
        employee_id, author_name, author_role, kind, framework, visibility, direction, severity,
        competency_id, cycle_id, situation, behavior, impact, feedforward, values_tags,
        acknowledged_at, acknowledged_by, employee_response, employee_responded_at, helpful_rating,
        converted_objective_id, converted_pdi_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const activeCycleId = activeCycle?.id ?? null;

    if (mariana) {
      insertFeedback.run(
        mariana.id,
        'Rafael Almeida',
        'manager',
        'recognition',
        'sbi',
        'shared',
        'manager_to_employee',
        'low',
        cArq,
        activeCycleId,
        'Durante a revisão de arquitetura do serviço de notificações na última sprint.',
        'Apresentou análise clara de trade-offs e conduziu o alinhamento técnico entre squads.',
        'Evitou retrabalho na migração e acelerou a entrega em 1 semana.',
        'Continuar multiplicando revisões de RFC com engenheiros júnior e plenos.',
        JSON.stringify(['Excelência Técnica', 'Colaboração']),
        nowIso,
        'Mariana Costa',
        'Obrigada pelo retorno! Vou documentar o modelo de RFC como guia do squad.',
        nowIso,
        5,
        null,
        null,
        nowIso,
        nowIso,
      );

      // Upward Feedback 180° (Colaborador -> Gestor)
      insertFeedback.run(
        mariana.id,
        'Mariana Costa',
        'employee',
        'feedforward',
        'start_stop_continue',
        'shared',
        'employee_to_manager',
        'medium',
        cArq,
        activeCycleId,
        'Nos últimos 1:1 quinzenais de acompanhamento de arquitetura.',
        'Parar de concentrar revisões finais apenas na sexta-feira; começar a revisar RFCs na quarta.',
        'Manter a autonomia dada ao squad para decisões técnicas e ganhar previsibilidade.',
        'Reservar janela fixa de 30 minutos às quartas para destravar decisões de arquitetura.',
        JSON.stringify(['Transparência', 'Segurança Psicológica']),
        nowIso,
        'Rafael Almeida',
        'Ótimo ponto, Mariana! Já reservei os blocos de quarta-feira na agenda.',
        nowIso,
        5,
        null,
        null,
        nowIso,
        nowIso,
      );
    }
    if (lucas) {
      insertFeedback.run(
        lucas.id,
        'Camila Nogueira',
        'manager',
        'constructive',
        'feedforward',
        'shared',
        'manager_to_employee',
        'high',
        cPricing,
        activeCycleId,
        'Na apresentação do business case de precificação para a diretoria financeira na quinta-feira.',
        'Trouxe o cenário base bem fundamentado, mas faltou detalhar a sensibilidade de margem por faixa de clientes.',
        'Postergou a aprovação do modelo comercial em 15 dias pelo comitê.',
        'Construir modelo de sensibilidade em 3 cenários e validar previamente com Finanças 48h antes do comitê.',
        JSON.stringify(['Orientação a Dados', 'Ownership']),
        null,
        '',
        '',
        null,
        null,
        null,
        null,
        nowIso,
        nowIso,
      );
    }
    if (thiago) {
      insertFeedback.run(
        thiago.id,
        'Fernanda Lima',
        'manager',
        'constructive',
        'sbi',
        'shared',
        'manager_to_employee',
        'high',
        cStorytelling,
        activeCycleId,
        'Na reunião mensal de indicadores de People Analytics com lideranças na semana passada.',
        'Os gráficos tinham alta precisão estatística, mas iniciaram sem uma síntese executiva dos principais achados.',
        'Lideranças demoraram para identificar a prioridade imediata de retenção da área.',
        'Estruturar a próxima apresentação no método piramidal (conclusão no 1º slide e plano de ação na sequência).',
        JSON.stringify(['Orientação a Dados', 'Foco no Cliente']),
        null,
        '',
        '',
        null,
        null,
        null,
        null,
        nowIso,
        nowIso,
      );

      // Rascunho privado de gestão antes de publicar
      insertFeedback.run(
        thiago.id,
        'Fernanda Lima',
        'manager',
        'coaching',
        'cnv',
        'draft',
        'manager_to_employee',
        'medium',
        cStorytelling,
        activeCycleId,
        'Durante o fechamento dos dashboards de turnover do trimestre.',
        'Apoiei diretamente nos cruzamentos de dados para evitar atraso ao RH.',
        'Podemos ganhar escala criando um glossário de métricas autoatendido para os BPs.',
        'Definir documentação padrão das métricas críticas no próximo 1:1.',
        JSON.stringify(['Transparência']),
        null,
        '',
        '',
        null,
        null,
        null,
        null,
        nowIso,
        nowIso,
      );
    }
    if (beatriz) {
      const beatrizPdiObj = db
        .prepare(`
          SELECT o.id AS objective_id, o.pdi_id AS pdi_id
          FROM pdi_objectives o
          INNER JOIN pdis p ON p.id = o.pdi_id
          WHERE p.employee_id = ?
          ORDER BY o.id ASC
          LIMIT 1
        `)
        .get(beatriz.id) as { objective_id: number; pdi_id: number } | undefined;

      const beatrizFbId = Number(
        insertFeedback.run(
          beatriz.id,
          'Gustavo Mendes',
          'manager',
          'feedforward',
          'feedforward',
          'shared',
          'manager_to_employee',
          'high',
          cLidVendas,
          activeCycleId,
          'Na condução da negociação enterprise do contrato do setor financeiro.',
          'Engajou o sponsor executivo com segurança, mas precisou de apoio na revisão semanal de forecast MEDDPICC.',
          'A previsibilidade da carteira enterprise impacta diretamente a meta do trimestre.',
          'Liderar rituais semanais de forecast usando scorecard MEDDPICC e revisar 3 deals com mentoria.',
          JSON.stringify(['Foco no Cliente', 'Ownership']),
          nowIso,
          'Beatriz Santos',
          'Ciente! Já vinculei esse direcionamento ao meu PDI do ciclo.',
          nowIso,
          5,
          beatrizPdiObj?.objective_id ?? null,
          beatrizPdiObj?.pdi_id ?? null,
          nowIso,
          nowIso,
        ).lastInsertRowid,
      );

      if (beatrizPdiObj) {
        db.prepare(`
          INSERT INTO feedback_pdi_links (feedback_id, pdi_id, objective_id, link_type, created_at)
          VALUES (?, ?, ?, 'origin_pdi', ?)
        `).run(beatrizFbId, beatrizPdiObj.pdi_id, beatrizPdiObj.objective_id, nowIso);
      }
    }

    // Pull Feedback — Solicitações 180° sob demanda
    const insertFbRequest = db.prepare(`
      INSERT INTO feedback_requests (
        requester_employee_id, responder_name, responder_role, cycle_id, competency_id,
        context, questions, due_date, status, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `);
    if (mariana) {
      insertFbRequest.run(
        mariana.id,
        'Rafael Almeida',
        'manager',
        activeCycleId,
        cArq,
        'Liderança técnica na migração do gateway de eventos para a nova fila distribuída.',
        'Como avalia minha clareza nas decisões de trade-off e alinhamento com o time de plataforma?',
        addDaysIsoDate(referenceDate, 5),
        nowIso,
        nowIso,
      );
    }
    if (lucas) {
      insertFbRequest.run(
        lucas.id,
        'Camila Nogueira',
        'manager',
        activeCycleId,
        cProdAnalytics,
        'Novo painel de análise de cohorts e expansão de NRR apresentado ao time de Produto.',
        'Que pontos posso aprofundar antes de transformar essa competência em meta no meu PDI?',
        addDaysIsoDate(referenceDate, 7),
        nowIso,
        nowIso,
      );
    }

    const insertEval = db.prepare(`
      INSERT INTO training_evaluations (
        training_id, employee_id, reaction_score, nps_score, would_recommend, reaction_notes,
        application_score, application_notes, application_evaluated_by, application_evaluated_at, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    if (mariana) {
      insertEval.run(
        trSre,
        mariana.id,
        5,
        10,
        1,
        'Conteúdo muito aplicável em tracing distribuído e SLOs.',
        4,
        'Aplicou painel de latência p95 e alertas proativos no serviço principal do squad.',
        'Rafael Almeida',
        nowIso,
        nowIso,
        nowIso,
      );
    }
    if (beatriz) {
      insertEval.run(
        trVendas,
        beatriz.id,
        4,
        9,
        1,
        'Bons rituais práticos de forecast semanal e coaching.',
        null,
        '',
        '',
        null,
        nowIso,
        nowIso,
      );
    }

    // Fase 3 (v5): Requisitos obrigatórios de Compliance, Certificações, Mentoria Estruturada e Auditoria Global
    const insertReq = db.prepare(`
      INSERT INTO compliance_requirements (
        title, category, department, validity_months, mandatory, description, active, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, 1, ?, 1, ?, ?)
    `);
    const reqLgpdId = Number(
      insertReq.run(
        'LGPD e Privacidade de Dados',
        'security',
        'Todos',
        12,
        'Treinamento anual obrigatório sobre tratamento de dados pessoais e proteção à privacidade.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const reqOwaspId = Number(
      insertReq.run(
        'Segurança da Informação e OWASP',
        'security',
        'Engenharia',
        12,
        'Práticas de desenvolvimento seguro, gestão de segredos e prevenção de vulnerabilidades.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );
    const reqEticaId = Number(
      insertReq.run(
        'Código de Ética e Integridade',
        'ethics',
        'Todos',
        24,
        'Reciclagem periódica de conduta corporativa, compliance e prevenção a conflitos de interesse.',
        nowIso,
        nowIso,
      ).lastInsertRowid,
    );

    const insertCert = db.prepare(`
      INSERT INTO employee_certifications (
        employee_id, requirement_id, completed_at, expires_at, credential_code, notes, recorded_by, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    if (mariana) {
      insertCert.run(
        mariana.id,
        reqLgpdId,
        addDaysIsoDate(referenceDate, -90),
        addDaysIsoDate(referenceDate, 275),
        'LGPD-2026-MC01',
        'Certificação anual concluída com 100% de aproveitamento.',
        'RH / People',
        nowIso,
        nowIso,
      );
      insertCert.run(
        mariana.id,
        reqOwaspId,
        addDaysIsoDate(referenceDate, -350),
        addDaysIsoDate(referenceDate, 12),
        'SEC-2025-MC02',
        'Renovação recomendada nas próximas duas semanas.',
        'RH / People',
        nowIso,
        nowIso,
      );
    }
    if (lucas) {
      insertCert.run(
        lucas.id,
        reqLgpdId,
        addDaysIsoDate(referenceDate, -380),
        addDaysIsoDate(referenceDate, -15),
        'LGPD-2025-LF09',
        'Certificação vencida; pendente reciclagem obrigatória.',
        'RH / People',
        nowIso,
        nowIso,
      );
    }
    if (beatriz) {
      insertCert.run(
        beatriz.id,
        reqEticaId,
        addDaysIsoDate(referenceDate, -60),
        addDaysIsoDate(referenceDate, 670),
        'ETH-2026-BS04',
        'Termo de integridade assinado e reciclagem concluída.',
        'RH / People',
        nowIso,
        nowIso,
      );
    }

    const insertMentorshipReq = db.prepare(`
      INSERT INTO mentorship_requests (
        mentor_employee_id, mentee_employee_id, competency_id, goal, status, decision_notes, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    if (mariana && thiago) {
      const mReqId = Number(
        insertMentorshipReq.run(
          mariana.id,
          thiago.id,
          cStorytelling,
          'Estruturar pipelines analíticos replicáveis e clareza técnica com lideranças.',
          'accepted',
          'Aceito com encontros quinzenais de 45 minutos.',
          nowIso,
          nowIso,
        ).lastInsertRowid,
      );
      db.prepare(`
        INSERT INTO mentorship_sessions (
          request_id, session_date, duration_minutes, topics, action_items, recorded_by, created_at
        )
        VALUES (?, ?, 45, ?, ?, ?, ?)
      `).run(
        mReqId,
        addDaysIsoDate(referenceDate, -7),
        'Arquitetura de métricas de retenção e síntese executiva para diretoria.',
        'Elaborar resumo de 1 página antes da próxima reunião mensal de People.',
        'Mariana Costa',
        nowIso,
      );
    }
    if (lucas && beatriz) {
      insertMentorshipReq.run(
        lucas.id,
        beatriz.id,
        cProdAnalytics,
        'Trocar práticas sobre leitura de NRR e expansão de receita em contas enterprise.',
        'pending',
        '',
        nowIso,
        nowIso,
      );
    }

    const insertAudit = db.prepare(`
      INSERT INTO global_audit_logs (
        entity_type, entity_id, action, actor_name, actor_role, summary, metadata_json, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run(
      'calibration',
      null,
      'seeded_committee',
      'Comitê Executivo / RH',
      'hr',
      'Comitê inicial de calibração 9-Box e matriz de retenção configurados para o ciclo ativo.',
      '{}',
      nowIso,
    );
    insertAudit.run(
      'compliance',
      reqLgpdId,
      'requirement_created',
      'RH / People',
      'hr',
      'Trilha obrigatória de LGPD e Privacidade de Dados ativada para toda a organização.',
      '{}',
      nowIso,
    );

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

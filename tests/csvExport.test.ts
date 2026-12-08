import { describe, expect, it } from 'vitest';
import { buildPdiDetailCsv, buildPdiPortfolioCsv } from '../src/shared/csvExport.js';
import type { PdiDetail, PdiSummary } from '../src/shared/types.js';

describe('csvExport', () => {
  it('gera CSV detalhado com BOM UTF-8, delimitador ; e escape de caracteres especiais', () => {
    const sample: PdiDetail = {
      id: 1,
      title: 'PDI "Arquitetura"; 2026',
      careerGoal: 'Evoluir para Tech Lead',
      careerAspirations: '',
      motivators: '',
      energyDrainers: '',
      strengths: 'Comunicação',
      improvementAreas: 'Observabilidade',
      planType: 'career_pdi',
      createdByRole: 'employee',
      carriedFromPdiId: null,
      employeeAcknowledgedAt: null,
      employeeAcknowledgedBy: '',
      managerAcknowledgedAt: null,
      managerAcknowledgedBy: '',
      status: 'active',
      progress: 50,
      overdueActions: 0,
      blockedActions: 0,
      dueSoonActions: 1,
      employee: {
        id: 10,
        name: 'Mariana Costa',
        email: 'mariana@empresa.com.br',
        role: 'Engenheira Pleno',
        department: 'Engenharia',
        managerName: 'Rafael Almeida',
        hireDate: '2024-03-01',
        active: true,
        positionId: null,
        positionName: null,
        isMentor: false,
        mentorExpertise: '',
        maxMentees: 3,
        pdiCount: 1,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      cycle: {
        id: 2,
        name: 'Ciclo 2026.2',
        startDate: '2026-07-01',
        endDate: '2026-12-31',
        status: 'active',
        description: '',
        pdiCount: 1,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      objectives: [
        {
          id: 5,
          pdiId: 1,
          title: 'Dominar sistemas distribuídos',
          competency: 'Arquitetura',
          competencyId: null,
          okrId: null,
          okrTitle: null,
          category: 'technical',
          successIndicator: '2 RFCs aprovadas',
          priority: 'high',
          progress: 50,
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
          actions: [
            {
              id: 8,
              objectiveId: 5,
              title: 'Escrever RFC; revisar com equipe',
              description: '',
              model702010: '70_experience',
              dueDate: '2026-08-15',
              status: 'in_progress',
              progress: 50,
              evidenceNotes: 'Linha 1\nLinha 2',
              trainingId: null,
              trainingTitle: null,
              mentorEmployeeId: null,
              mentorEmployeeName: null,
              estimatedCost: 0,
              evidences: [],
              completedAt: null,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: '2026-01-01T00:00:00Z',
            },
          ],
        },
      ],
      checkins: [],
      workflowEvents: [],
      model702010: {
        totalActions: 1,
        experience70: { count: 1, percent: 100, targetPercent: 70 },
        social20: { count: 0, percent: 0, targetPercent: 20 },
        formal10: { count: 0, percent: 0, targetPercent: 10 },
        isBalanced: false,
        balanceNote: 'Nota',
      },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const csv = buildPdiDetailCsv(sample);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"PDI ""Arquitetura""; 2026"');
    expect(csv).toContain('"Escrever RFC; revisar com equipe"');
    expect(csv).toContain('"Linha 1\nLinha 2"');
    expect(csv).toContain('70% Prática / Experiência');
  });

  it('gera CSV da carteira consolidada com cabeçalhos e métricas', () => {
    const list: PdiSummary[] = [
      {
        id: 1,
        employeeId: 10,
        employeeName: 'Lucas Ferreira',
        employeeRole: 'Product Manager',
        department: 'Produto',
        managerName: 'Camila',
        cycleId: 2,
        cycleName: 'Ciclo 2026.2',
        cycleStatus: 'active',
        title: 'Estratégia de Produto',
        careerGoal: 'GPM',
        planType: 'career_pdi',
        createdByRole: 'employee',
        carriedFromPdiId: null,
        employeeAcknowledgedAt: null,
        managerAcknowledgedAt: null,
        status: 'active',
        progress: 72,
        objectiveCount: 2,
        totalActions: 4,
        completedActions: 2,
        overdueActions: 1,
        blockedActions: 0,
        dueSoonActions: 1,
        checkinCount: 2,
        lastCheckinDate: '2026-06-10',
        model702010: {
          totalActions: 4,
          experience70: { count: 2, percent: 50, targetPercent: 70 },
          social20: { count: 1, percent: 25, targetPercent: 20 },
          formal10: { count: 1, percent: 25, targetPercent: 10 },
          isBalanced: true,
          balanceNote: 'Ok',
        },
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const csv = buildPdiPortfolioCsv(list);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('ID PDI;Colaborador;Cargo;Departamento');
    expect(csv).toContain('1;Lucas Ferreira;Product Manager;Produto;Camila;Ciclo 2026.2;Estratégia de Produto;Em andamento;72;2;4;2;1;0;50;25;25;2026-06-10');
  });
});

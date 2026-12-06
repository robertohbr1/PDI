import type { ExecutiveReportData } from './engagementTypes.js';
import {
  ACTION_STATUS_LABELS,
  COMPETENCY_CATEGORY_LABELS,
  DEVELOPMENT_MODEL_LABELS,
  PDI_STATUS_LABELS,
  PRIORITY_LABELS,
  type PdiDetail,
  type PdiSummary,
} from './types.js';

const UTF8_BOM = '\uFEFF';
const CSV_DELIMITER = ';';

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const needsQuotes =
    raw.includes(CSV_DELIMITER) ||
    raw.includes('"') ||
    raw.includes('\n') ||
    raw.includes('\r');

  if (!needsQuotes) {
    return raw;
  }

  return `"${raw.replaceAll('"', '""')}"`;
}

function buildCsvRow(cells: ReadonlyArray<string | number | null | undefined>): string {
  return cells.map(escapeCsvCell).join(CSV_DELIMITER);
}

/**
 * Gera CSV detalhado de um PDI individual no padrão Excel PT-BR (UTF-8 BOM + ';').
 */
export function buildPdiDetailCsv(pdi: PdiDetail): string {
  const lines: string[] = [
    buildCsvRow([
      'PDI',
      'Colaborador',
      'Cargo',
      'Departamento',
      'Gestor',
      'Ciclo',
      'Status do PDI',
      'Progresso Geral (%)',
      'Objetivo',
      'Competência',
      'Categoria',
      'Prioridade',
      'Indicador de Sucesso',
      'Ação',
      'Modelo 70-20-10',
      'Prazo',
      'Status da Ação',
      'Progresso da Ação (%)',
      'Evidências / Notas',
    ]),
  ];

  for (const objective of pdi.objectives) {
    if (objective.actions.length === 0) {
      lines.push(
        buildCsvRow([
          pdi.title,
          pdi.employee.name,
          pdi.employee.role,
          pdi.employee.department,
          pdi.employee.managerName,
          pdi.cycle.name,
          PDI_STATUS_LABELS[pdi.status],
          pdi.progress,
          objective.title,
          objective.competency,
          COMPETENCY_CATEGORY_LABELS[objective.category],
          PRIORITY_LABELS[objective.priority],
          objective.successIndicator,
          '(Sem ações cadastradas)',
          '',
          '',
          '',
          '',
          '',
        ]),
      );
      continue;
    }

    for (const action of objective.actions) {
      lines.push(
        buildCsvRow([
          pdi.title,
          pdi.employee.name,
          pdi.employee.role,
          pdi.employee.department,
          pdi.employee.managerName,
          pdi.cycle.name,
          PDI_STATUS_LABELS[pdi.status],
          pdi.progress,
          objective.title,
          objective.competency,
          COMPETENCY_CATEGORY_LABELS[objective.category],
          PRIORITY_LABELS[objective.priority],
          objective.successIndicator,
          action.title,
          DEVELOPMENT_MODEL_LABELS[action.model702010],
          action.dueDate,
          ACTION_STATUS_LABELS[action.status],
          action.progress,
          action.evidenceNotes,
        ]),
      );
    }
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

/**
 * Gera CSV consolidado da carteira de PDIs no padrão Excel PT-BR (UTF-8 BOM + ';').
 */
export function buildPdiPortfolioCsv(pdis: ReadonlyArray<PdiSummary>): string {
  const lines: string[] = [
    buildCsvRow([
      'ID PDI',
      'Colaborador',
      'Cargo',
      'Departamento',
      'Gestor',
      'Ciclo',
      'Título do PDI',
      'Status',
      'Progresso (%)',
      'Objetivos',
      'Total de Ações',
      'Ações Concluídas',
      'Ações Atrasadas',
      'Ações Bloqueadas',
      '70% Prática (%)',
      '20% Trocas (%)',
      '10% Formal (%)',
      'Último Check-in',
    ]),
  ];

  for (const pdi of pdis) {
    lines.push(
      buildCsvRow([
        pdi.id,
        pdi.employeeName,
        pdi.employeeRole,
        pdi.department,
        pdi.managerName,
        pdi.cycleName,
        pdi.title,
        PDI_STATUS_LABELS[pdi.status],
        pdi.progress,
        pdi.objectiveCount,
        pdi.totalActions,
        pdi.completedActions,
        pdi.overdueActions,
        pdi.blockedActions,
        pdi.model702010.experience70.percent,
        pdi.model702010.social20.percent,
        pdi.model702010.formal10.percent,
        pdi.lastCheckinDate ?? '',
      ]),
    );
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

/**
 * Gera CSV do Relatório Executivo de Adesão e Evolução de PDIs (UTF-8 BOM + ';').
 */
export function buildExecutiveReportCsv(report: ExecutiveReportData): string {
  const lines: string[] = [
    buildCsvRow([
      'Ciclo',
      'Departamento',
      'Colaboradores Ativos',
      'Com PDI',
      'Adesão (%)',
      'PDIs Pactuados',
      '% Pactuados',
      'Progresso Médio (%)',
      '70% Prática (%)',
      '20% Trocas (%)',
      '10% Formal (%)',
    ]),
  ];

  for (const row of report.departmentAdherence) {
    lines.push(
      buildCsvRow([
        report.cycleName,
        row.department,
        row.activeEmployees,
        row.employeesWithPdi,
        row.adherencePercent,
        row.agreedPdis,
        row.agreedPercent,
        row.averageProgress,
        row.model702010.experience70.percent,
        row.model702010.social20.percent,
        row.model702010.formal10.percent,
      ]),
    );
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

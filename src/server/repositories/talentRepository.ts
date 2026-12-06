import type { DatabaseSync } from 'node:sqlite';
import {
  computeCareerReadiness,
  computeCompetencyAdherence,
} from '../../shared/careerPathRules.js';
import type {
  CreateSuccessionCandidateInput,
  UpdateSuccessionCandidateInput,
  UpsertPerformanceReviewInput,
} from '../../shared/catalogSchemas.js';
import type {
  CriticalPositionSuccession,
  PerformanceReview,
  SuccessionCandidate,
  SuccessionIncumbentRisk,
  SuccessionReadiness,
} from '../../shared/catalogTypes.js';
import { computeCompetencyGap } from '../../shared/competencyGap.js';
import { classifyNineBox } from '../../shared/nineBox.js';
import {
  analyzeNineBoxDistribution,
  canTransitionCalibration,
  classifyRetentionAlert,
  evaluateBenchStrength,
  requiresCalibrationJustification,
} from '../../shared/talentGovernanceRules.js';
import type {
  CalibrateReviewInput,
  ReleaseCycleCalibrationInput,
} from '../../shared/talentGovernanceSchemas.js';
import type {
  CalibrationAction,
  CalibrationEvent,
  CalibrationStatus,
  NineBoxDistributionSummary,
  RiskLevel,
} from '../../shared/talentGovernanceTypes.js';
import type { PersonaRole } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { NotificationService } from '../services/notificationService.js';
import { AuditRepository } from './auditRepository.js';

interface ReviewRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_role: string;
  department: string;
  manager_name: string;
  cycle_id: number;
  cycle_name: string;
  performance: 1 | 2 | 3;
  potential: 1 | 2 | 3;
  calibration_status: CalibrationStatus;
  initial_performance: 1 | 2 | 3 | null;
  initial_potential: 1 | 2 | 3 | null;
  calibrated_by: string;
  calibrated_at: string | null;
  released_at: string | null;
  calibration_justification: string;
  reviewer_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface CalibrationEventRow {
  id: number;
  review_id: number;
  action: CalibrationAction;
  from_status: CalibrationStatus;
  to_status: CalibrationStatus;
  previous_performance: 1 | 2 | 3;
  previous_potential: 1 | 2 | 3;
  new_performance: 1 | 2 | 3;
  new_potential: 1 | 2 | 3;
  actor_name: string;
  actor_role: PersonaRole;
  justification: string;
  created_at: string;
}

interface SuccessorRow {
  id: number;
  position_id: number;
  position_name: string;
  employee_id: number;
  employee_name: string;
  employee_role: string;
  employee_department: string;
  readiness: SuccessionReadiness;
  notes: string;
  development_pdi_id: number | null;
  development_pdi_title: string | null;
  development_pdi_progress: number | null;
  created_at: string;
}

function mapReviewRow(row: ReviewRow): PerformanceReview {
  const initialPerf = row.initial_performance ?? row.performance;
  const initialPot = row.initial_potential ?? row.potential;
  const wasAdjustedInCalibration =
    initialPerf !== row.performance || initialPot !== row.potential;

  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeRole: row.employee_role,
    department: row.department,
    cycleId: row.cycle_id,
    cycleName: row.cycle_name,
    performance: row.performance,
    potential: row.potential,
    quadrant: classifyNineBox(row.performance, row.potential),
    calibrationStatus: row.calibration_status ?? 'draft',
    initialPerformance: initialPerf,
    initialPotential: initialPot,
    initialQuadrant: classifyNineBox(initialPerf, initialPot),
    wasAdjustedInCalibration,
    calibratedBy: row.calibrated_by ?? '',
    calibratedAt: row.calibrated_at ?? null,
    releasedAt: row.released_at ?? null,
    calibrationJustification: row.calibration_justification ?? '',
    reviewerName: row.reviewer_name,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCalibrationEventRow(row: CalibrationEventRow): CalibrationEvent {
  return {
    id: row.id,
    reviewId: row.review_id,
    action: row.action,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    previousPerformance: row.previous_performance,
    previousPotential: row.previous_potential,
    newPerformance: row.new_performance,
    newPotential: row.new_potential,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    justification: row.justification,
    createdAt: row.created_at,
  };
}

const SUCCESSION_SELECT_SQL = `
  SELECT
    sc.*,
    jp.name AS position_name,
    e.name AS employee_name,
    e.role AS employee_role,
    e.department AS employee_department,
    p.title AS development_pdi_title,
    CASE
      WHEN p.id IS NULL THEN NULL
      ELSE COALESCE(
        (
          SELECT ROUND(AVG(a.progress))
          FROM pdi_actions a
          INNER JOIN pdi_objectives o ON o.id = a.objective_id
          WHERE o.pdi_id = p.id
        ),
        0
      )
    END AS development_pdi_progress
  FROM succession_candidates sc
  INNER JOIN job_positions jp ON jp.id = sc.position_id
  INNER JOIN employees e ON e.id = sc.employee_id
  LEFT JOIN pdis p ON p.id = sc.development_pdi_id
`;

export class TalentRepository {
  private readonly notifications: NotificationService;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.notifications = new NotificationService(db);
    this.audit = new AuditRepository(db);
  }

  listPerformanceReviews(filters?: {
    cycleId?: number;
    department?: string;
    employeeId?: number;
    calibrationStatus?: CalibrationStatus;
    releasedOnly?: boolean;
  }): PerformanceReview[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.cycleId) {
      conditions.push('pr.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters?.employeeId) {
      conditions.push('pr.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.calibrationStatus) {
      conditions.push('pr.calibration_status = ?');
      params.push(filters.calibrationStatus);
    }
    if (filters?.releasedOnly) {
      conditions.push("pr.calibration_status = 'released'");
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          pr.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.manager_name AS manager_name,
          c.name AS cycle_name
        FROM performance_reviews pr
        INNER JOIN employees e ON e.id = pr.employee_id
        INNER JOIN cycles c ON c.id = pr.cycle_id
        ${whereClause}
        ORDER BY pr.updated_at DESC, e.name ASC
      `)
      .all(...params) as unknown as ReviewRow[];

    return rows.map(mapReviewRow);
  }

  getPerformanceReviewById(id: number): PerformanceReview | null {
    const row = this.db
      .prepare(`
        SELECT
          pr.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.manager_name AS manager_name,
          c.name AS cycle_name
        FROM performance_reviews pr
        INNER JOIN employees e ON e.id = pr.employee_id
        INNER JOIN cycles c ON c.id = pr.cycle_id
        WHERE pr.id = ?
      `)
      .get(id) as unknown as ReviewRow | undefined;

    return row ? mapReviewRow(row) : null;
  }

  upsertPerformanceReview(input: UpsertPerformanceReviewInput): PerformanceReview {
    const existing = this.db
      .prepare(
        'SELECT id, calibration_status FROM performance_reviews WHERE employee_id = ? AND cycle_id = ?',
      )
      .get(input.employeeId, input.cycleId) as
      | { id: number; calibration_status: CalibrationStatus }
      | undefined;

    if (
      existing &&
      (existing.calibration_status === 'calibrated' ||
        existing.calibration_status === 'released')
    ) {
      throw new HttpError(
        409,
        'REVIEW_LOCKED_FOR_CALIBRATION',
        'Esta avaliação já foi calibrada ou liberada. Utilize o Comitê de Calibração ou reabra para ajustes.',
      );
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO performance_reviews (
          employee_id, cycle_id, performance, potential,
          calibration_status, initial_performance, initial_potential,
          reviewer_name, notes, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)
        ON CONFLICT(employee_id, cycle_id) DO UPDATE SET
          performance = excluded.performance,
          potential = excluded.potential,
          initial_performance = CASE
            WHEN performance_reviews.calibration_status = 'draft' THEN excluded.performance
            ELSE COALESCE(performance_reviews.initial_performance, excluded.performance)
          END,
          initial_potential = CASE
            WHEN performance_reviews.calibration_status = 'draft' THEN excluded.potential
            ELSE COALESCE(performance_reviews.initial_potential, excluded.potential)
          END,
          reviewer_name = excluded.reviewer_name,
          notes = excluded.notes,
          updated_at = excluded.updated_at
      `)
      .run(
        input.employeeId,
        input.cycleId,
        input.performance,
        input.potential,
        input.performance,
        input.potential,
        input.reviewerName,
        input.notes,
        nowIso,
        nowIso,
      );

    return this.listPerformanceReviews({
      cycleId: input.cycleId,
      employeeId: input.employeeId,
    })[0]!;
  }

  removePerformanceReview(id: number): boolean {
    const res = this.db.prepare('DELETE FROM performance_reviews WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listCalibrationEvents(reviewId: number): CalibrationEvent[] {
    const review = this.getPerformanceReviewById(reviewId);
    if (!review) {
      throw new HttpError(404, 'REVIEW_NOT_FOUND', 'Avaliação não encontrada.');
    }

    const rows = this.db
      .prepare(
        'SELECT * FROM performance_calibration_events WHERE review_id = ? ORDER BY id DESC',
      )
      .all(reviewId) as unknown as CalibrationEventRow[];

    return rows.map(mapCalibrationEventRow);
  }

  calibratePerformanceReview(
    reviewId: number,
    input: CalibrateReviewInput,
  ): PerformanceReview {
    const row = this.db
      .prepare(`
        SELECT
          pr.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.manager_name AS manager_name,
          c.name AS cycle_name
        FROM performance_reviews pr
        INNER JOIN employees e ON e.id = pr.employee_id
        INNER JOIN cycles c ON c.id = pr.cycle_id
        WHERE pr.id = ?
      `)
      .get(reviewId) as unknown as ReviewRow | undefined;

    if (!row) {
      throw new HttpError(404, 'REVIEW_NOT_FOUND', 'Avaliação não encontrada.');
    }

    const transition = canTransitionCalibration(
      row.calibration_status,
      input.action,
      input.actorRole,
    );
    if (!transition.allowed || !transition.targetStatus) {
      throw new HttpError(
        409,
        'INVALID_CALIBRATION_TRANSITION',
        transition.reason ?? 'Transição de calibração não permitida.',
      );
    }

    const nextPerf =
      input.action === 'calibrated'
        ? (input.performance ?? row.performance)
        : row.performance;
    const nextPot =
      input.action === 'calibrated'
        ? (input.potential ?? row.potential)
        : row.potential;

    const justificationRequired = requiresCalibrationJustification(
      input.action,
      row.performance,
      row.potential,
      nextPerf,
      nextPot,
    );
    const trimmedJustification = input.justification.trim();
    if (justificationRequired && trimmedJustification.length < 5) {
      throw new HttpError(
        400,
        'JUSTIFICATION_REQUIRED',
        'Informe uma justificativa (mínimo 5 caracteres) ao alterar notas ou reabrir a calibração.',
      );
    }

    const nowIso = new Date().toISOString();
    const targetStatus = transition.targetStatus;
    const nextCalibratedBy =
      targetStatus === 'calibrated' ? input.actorName : row.calibrated_by;
    const nextCalibratedAt =
      targetStatus === 'calibrated' ? nowIso : row.calibrated_at;
    const nextReleasedAt =
      targetStatus === 'released'
        ? nowIso
        : targetStatus === 'in_calibration'
          ? null
          : row.released_at;
    const nextJustification = trimmedJustification || row.calibration_justification;

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          UPDATE performance_reviews
          SET
            performance = ?,
            potential = ?,
            calibration_status = ?,
            initial_performance = COALESCE(initial_performance, ?),
            initial_potential = COALESCE(initial_potential, ?),
            calibrated_by = ?,
            calibrated_at = ?,
            released_at = ?,
            calibration_justification = ?,
            updated_at = ?
          WHERE id = ?
        `)
        .run(
          nextPerf,
          nextPot,
          targetStatus,
          row.performance,
          row.potential,
          nextCalibratedBy,
          nextCalibratedAt,
          nextReleasedAt,
          nextJustification,
          nowIso,
          reviewId,
        );

      this.db
        .prepare(`
          INSERT INTO performance_calibration_events (
            review_id, action, from_status, to_status,
            previous_performance, previous_potential, new_performance, new_potential,
            actor_name, actor_role, justification, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          reviewId,
          input.action,
          row.calibration_status,
          targetStatus,
          row.performance,
          row.potential,
          nextPerf,
          nextPot,
          input.actorName,
          input.actorRole,
          trimmedJustification,
          nowIso,
        );

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    if (targetStatus === 'released') {
      this.notifications.notifyCalibrationReleased({
        reviewId: row.id,
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        managerName: row.manager_name,
        cycleName: row.cycle_name,
      });
    }

    this.audit.record({
      entityType: 'calibration',
      entityId: reviewId,
      action: input.action,
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Calibração 9-Box de ${row.employee_name} (${row.cycle_name}) -> ${targetStatus} (D:${nextPerf}/P:${nextPot}).`,
    });

    return this.getPerformanceReviewById(reviewId)!;
  }

  releaseCalibratedCycle(input: ReleaseCycleCalibrationInput): {
    releasedCount: number;
  } {
    if (input.actorRole !== 'hr') {
      throw new HttpError(
        409,
        'INVALID_CALIBRATION_TRANSITION',
        'Apenas o RH pode liberar avaliações calibradas em lote.',
      );
    }

    const candidates = this.db
      .prepare(`
        SELECT
          pr.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.manager_name AS manager_name,
          c.name AS cycle_name
        FROM performance_reviews pr
        INNER JOIN employees e ON e.id = pr.employee_id
        INNER JOIN cycles c ON c.id = pr.cycle_id
        WHERE pr.cycle_id = ? AND pr.calibration_status = 'calibrated'
      `)
      .all(input.cycleId) as unknown as ReviewRow[];

    if (candidates.length === 0) {
      return { releasedCount: 0 };
    }

    const nowIso = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const updateStmt = this.db.prepare(`
        UPDATE performance_reviews
        SET calibration_status = 'released', released_at = ?, updated_at = ?
        WHERE id = ?
      `);
      const eventStmt = this.db.prepare(`
        INSERT INTO performance_calibration_events (
          review_id, action, from_status, to_status,
          previous_performance, previous_potential, new_performance, new_potential,
          actor_name, actor_role, justification, created_at
        )
        VALUES (?, 'released', 'calibrated', 'released', ?, ?, ?, ?, ?, ?, 'Liberação oficial do ciclo pelo comitê.', ?)
      `);

      for (const row of candidates) {
        updateStmt.run(nowIso, nowIso, row.id);
        eventStmt.run(
          row.id,
          row.performance,
          row.potential,
          row.performance,
          row.potential,
          input.actorName,
          input.actorRole,
          nowIso,
        );
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    for (const row of candidates) {
      this.notifications.notifyCalibrationReleased({
        reviewId: row.id,
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        managerName: row.manager_name,
        cycleName: row.cycle_name,
      });
    }

    return { releasedCount: candidates.length };
  }

  getCalibrationSummary(filters?: {
    cycleId?: number;
    department?: string;
  }): NineBoxDistributionSummary {
    const reviews = this.listPerformanceReviews(filters);
    return analyzeNineBoxDistribution(reviews);
  }

  private computeCandidateTargetReadinessMap(
    candidateEmployeeIds: number[],
    positionIds: number[],
  ): Map<string, number | null> {
    const result = new Map<string, number | null>();
    if (candidateEmployeeIds.length === 0 || positionIds.length === 0) {
      return result;
    }

    const posComps = this.db
      .prepare('SELECT position_id, competency_id, expected_level FROM position_competencies')
      .all() as unknown as Array<{
      position_id: number;
      competency_id: number;
      expected_level: number;
    }>;

    const compsByPos = new Map<
      number,
      Array<{ competency_id: number; expected_level: number }>
    >();
    for (const pc of posComps) {
      const list = compsByPos.get(pc.position_id) ?? [];
      list.push({ competency_id: pc.competency_id, expected_level: pc.expected_level });
      compsByPos.set(pc.position_id, list);
    }

    const assessments = this.db
      .prepare(
        'SELECT employee_id, competency_id, self_level, manager_level FROM employee_competency_assessments',
      )
      .all() as unknown as Array<{
      employee_id: number;
      competency_id: number;
      self_level: number | null;
      manager_level: number | null;
    }>;

    const assessMap = new Map<string, { self: number | null; manager: number | null }>();
    for (const a of assessments) {
      assessMap.set(`${a.employee_id}-${a.competency_id}`, {
        self: a.self_level,
        manager: a.manager_level,
      });
    }

    for (const empId of candidateEmployeeIds) {
      for (const posId of positionIds) {
        const required = compsByPos.get(posId) ?? [];
        if (required.length === 0) {
          result.set(`${posId}-${empId}`, null);
          continue;
        }
        const comparisons = required.map((req) => {
          const assess = assessMap.get(`${empId}-${req.competency_id}`);
          const { effectiveLevel } = computeCompetencyGap(
            req.expected_level,
            assess?.self ?? null,
            assess?.manager ?? null,
          );
          const adherence = computeCompetencyAdherence(
            req.expected_level,
            effectiveLevel,
          );
          return {
            targetExpectedLevel: req.expected_level,
            effectiveLevel,
            gap: adherence.gap,
            meetsTarget: adherence.meetsTarget,
          };
        });
        result.set(
          `${posId}-${empId}`,
          computeCareerReadiness(comparisons).readinessPercent,
        );
      }
    }

    return result;
  }

  private mapSuccessorRow(
    row: SuccessorRow,
    targetReadinessPercent: number | null,
  ): SuccessionCandidate {
    return {
      id: row.id,
      positionId: row.position_id,
      positionName: row.position_name,
      employeeId: row.employee_id,
      employeeName: row.employee_name,
      employeeRole: row.employee_role,
      employeeDepartment: row.employee_department,
      readiness: row.readiness,
      notes: row.notes,
      developmentPdiId: row.development_pdi_id ?? null,
      developmentPdiTitle: row.development_pdi_title ?? null,
      developmentPdiProgress: row.development_pdi_progress ?? null,
      targetReadinessPercent,
      createdAt: row.created_at,
    };
  }

  listCriticalSuccession(): CriticalPositionSuccession[] {
    const criticalPositions = this.db
      .prepare(`
        SELECT
          jp.id AS position_id,
          jp.name AS position_name,
          jp.department AS department,
          ct.name AS track_name
        FROM job_positions jp
        LEFT JOIN career_tracks ct ON ct.id = jp.track_id
        WHERE jp.is_critical = 1
        ORDER BY jp.department ASC, jp.name ASC
      `)
      .all() as unknown as Array<{
      position_id: number;
      position_name: string;
      department: string;
      track_name: string | null;
    }>;

    const incumbents = this.db
      .prepare(`
        SELECT
          e.id,
          e.name,
          e.position_id,
          err.flight_risk,
          err.impact_of_loss
        FROM employees e
        LEFT JOIN employee_retention_risks err ON err.employee_id = e.id
        WHERE e.active = 1 AND e.position_id IS NOT NULL
      `)
      .all() as unknown as Array<{
      id: number;
      name: string;
      position_id: number;
      flight_risk: RiskLevel | null;
      impact_of_loss: RiskLevel | null;
    }>;

    const candidates = this.db
      .prepare(`
        ${SUCCESSION_SELECT_SQL}
        ORDER BY
          CASE sc.readiness
            WHEN 'ready_now' THEN 1
            WHEN 'ready_1_2_years' THEN 2
            ELSE 3
          END,
          e.name ASC
      `)
      .all() as unknown as SuccessorRow[];

    const readinessMap = this.computeCandidateTargetReadinessMap(
      Array.from(new Set(candidates.map((c) => c.employee_id))),
      criticalPositions.map((p) => p.position_id),
    );

    const incumbentsByPos = new Map<number, SuccessionIncumbentRisk[]>();
    for (const inc of incumbents) {
      const list = incumbentsByPos.get(inc.position_id) ?? [];
      const alertLevel =
        inc.flight_risk && inc.impact_of_loss
          ? classifyRetentionAlert(inc.flight_risk, inc.impact_of_loss)
          : null;
      list.push({
        id: inc.id,
        name: inc.name,
        flightRisk: inc.flight_risk ?? null,
        impactOfLoss: inc.impact_of_loss ?? null,
        alertLevel,
      });
      incumbentsByPos.set(inc.position_id, list);
    }

    const candidatesByPos = new Map<number, SuccessionCandidate[]>();
    for (const row of candidates) {
      const list = candidatesByPos.get(row.position_id) ?? [];
      list.push(
        this.mapSuccessorRow(
          row,
          readinessMap.get(`${row.position_id}-${row.employee_id}`) ?? null,
        ),
      );
      candidatesByPos.set(row.position_id, list);
    }

    return criticalPositions.map((pos) => {
      const posIncumbents = incumbentsByPos.get(pos.position_id) ?? [];
      const posCandidates = candidatesByPos.get(pos.position_id) ?? [];
      const bench = evaluateBenchStrength(posIncumbents, posCandidates);

      return {
        positionId: pos.position_id,
        positionName: pos.position_name,
        department: pos.department,
        trackName: pos.track_name ?? null,
        currentIncumbents: posIncumbents,
        candidates: posCandidates,
        benchStrength: bench.status,
        readyNowCount: bench.readyNowCount,
        hasHighRiskIncumbent: bench.hasHighRiskIncumbent,
        coverageAlert: bench.coverageAlert,
      };
    });
  }

  getSuccessionCandidateById(id: number): SuccessionCandidate | null {
    const row = this.db
      .prepare(`${SUCCESSION_SELECT_SQL} WHERE sc.id = ?`)
      .get(id) as unknown as SuccessorRow | undefined;

    if (!row) return null;
    const readinessMap = this.computeCandidateTargetReadinessMap(
      [row.employee_id],
      [row.position_id],
    );
    return this.mapSuccessorRow(
      row,
      readinessMap.get(`${row.position_id}-${row.employee_id}`) ?? null,
    );
  }

  addSuccessionCandidate(input: CreateSuccessionCandidateInput): SuccessionCandidate {
    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO succession_candidates (position_id, employee_id, readiness, notes, created_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(position_id, employee_id) DO UPDATE SET
          readiness = excluded.readiness,
          notes = excluded.notes
      `)
      .run(input.positionId, input.employeeId, input.readiness, input.notes, nowIso);

    const row = this.db
      .prepare(`${SUCCESSION_SELECT_SQL} WHERE sc.position_id = ? AND sc.employee_id = ?`)
      .get(input.positionId, input.employeeId) as unknown as SuccessorRow;

    const readinessMap = this.computeCandidateTargetReadinessMap(
      [row.employee_id],
      [row.position_id],
    );
    return this.mapSuccessorRow(
      row,
      readinessMap.get(`${row.position_id}-${row.employee_id}`) ?? null,
    );
  }

  updateSuccessionCandidate(
    id: number,
    input: UpdateSuccessionCandidateInput,
  ): SuccessionCandidate | null {
    const existing = this.db
      .prepare('SELECT id, readiness, notes FROM succession_candidates WHERE id = ?')
      .get(id) as { id: number; readiness: SuccessionReadiness; notes: string } | undefined;
    if (!existing) {
      return null;
    }

    this.db
      .prepare('UPDATE succession_candidates SET readiness = ?, notes = ? WHERE id = ?')
      .run(input.readiness ?? existing.readiness, input.notes ?? existing.notes, id);

    return this.getSuccessionCandidateById(id);
  }

  linkSuccessionCandidatePdi(
    candidateId: number,
    pdiId: number,
  ): SuccessionCandidate | null {
    const existing = this.getSuccessionCandidateById(candidateId);
    if (!existing) return null;

    this.db
      .prepare('UPDATE succession_candidates SET development_pdi_id = ? WHERE id = ?')
      .run(pdiId, candidateId);

    return this.getSuccessionCandidateById(candidateId);
  }

  removeSuccessionCandidate(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM succession_candidates WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }
}

import type { DatabaseSync } from 'node:sqlite';
import type { CreatePulseCheckinInput } from '../../shared/journeySchemas.js';
import type { EmployeeJourneyOverview, PulseCheckin } from '../../shared/journeyTypes.js';
import { analyzePulseTrend, buildJourneyNudges } from '../../shared/pulseRules.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EmployeeJourneyRepository } from '../repositories/employeeJourneyRepository.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';
import { FeedbackRepository } from '../repositories/feedbackRepository.js';
import { PdiCollabRepository } from '../repositories/pdiCollabRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';
import { NotificationService } from './notificationService.js';

export class JourneyService {
  private readonly employees: EmployeeRepository;
  private readonly pdiRepo: PdiRepository;
  private readonly feedbacks: FeedbackRepository;
  private readonly journeyRepo: EmployeeJourneyRepository;
  private readonly collabRepo: PdiCollabRepository;
  private readonly notifications: NotificationService;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
    this.pdiRepo = new PdiRepository(db);
    this.feedbacks = new FeedbackRepository(db);
    this.journeyRepo = new EmployeeJourneyRepository(db);
    this.collabRepo = new PdiCollabRepository(db);
    this.notifications = new NotificationService(db);
  }

  getEmployeeJourneyOverview(employeeId: number): EmployeeJourneyOverview {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const activeCycle = this.db
      .prepare("SELECT id, name FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
      .get() as { id: number; name: string } | undefined;

    const pdis = this.pdiRepo.listSummaries({
      employeeId,
      excludePip: true,
    });
    const primaryPdi =
      pdis.find((p) => p.cycleId === activeCycle?.id && p.status === 'active') ??
      pdis.find((p) => p.cycleId === activeCycle?.id) ??
      pdis[0] ??
      null;

    const sharedFeedbacks = this.feedbacks.listFeedbacks({
      employeeId,
      viewerRole: 'employee',
    });
    const pendingFeedbacks = sharedFeedbacks.filter(
      (f) => !f.acknowledgedAt && f.authorName.toLowerCase() !== employee.name.toLowerCase(),
    );

    const openBacklogItems = this.journeyRepo.listBacklog({
      employeeId,
      status: 'open',
    });

    const recentPulses = this.journeyRepo.listPulses(employeeId).slice(0, 6);
    const pulseTrend = analyzePulseTrend(recentPulses);

    const upcomingOneOnOnes = this.journeyRepo
      .listOneOnOnes({ employeeId })
      .filter((m) => m.status === 'scheduled')
      .slice(0, 4);

    const recentReflections = this.journeyRepo.listReflections({ employeeId }).slice(0, 4);

    const openSupportCommitments = primaryPdi
      ? this.collabRepo
          .listSupportCommitments(primaryPdi.id)
          .filter((s) => s.status !== 'fulfilled' && s.status !== 'declined')
      : [];

    const upcomingOneOnOneWithoutEmployeeAgenda = upcomingOneOnOnes.some(
      (m) => !m.agendaItems.some((item) => item.proposedByRole === 'employee'),
    );

    const nudges = buildJourneyNudges({
      hasActivePdi: Boolean(primaryPdi && primaryPdi.status !== 'paused'),
      overdueActionsCount: primaryPdi?.overdueActions ?? 0,
      dueSoonActionsCount: primaryPdi?.dueSoonActions ?? 0,
      pendingFeedbackResponsesCount: pendingFeedbacks.length,
      openBacklogCount: openBacklogItems.length,
      lastPulseDate: recentPulses[0]?.weekStart ?? null,
      upcomingOneOnOneCount: upcomingOneOnOnes.length,
      upcomingOneOnOneWithoutEmployeeAgenda,
    });

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      managerName: employee.managerName,
      activeCycleId: activeCycle?.id ?? null,
      activeCycleName: activeCycle?.name ?? null,
      primaryPdi,
      pendingFeedbacks,
      openBacklogItems,
      recentPulses,
      pulseTrend,
      upcomingOneOnOnes,
      recentReflections,
      openSupportCommitments,
      nudges,
    };
  }

  createPulseWithAlerts(input: CreatePulseCheckinInput): {
    pulse: PulseCheckin;
    trendStatus: string;
    alertTriggered: boolean;
  } {
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const pulse = this.journeyRepo.createPulse(input);
    const pulses = this.journeyRepo.listPulses(input.employeeId);
    const trend = analyzePulseTrend(pulses);

    let alertTriggered = false;
    if (trend.status === 'risk_alert') {
      alertTriggered = true;
      this.notifications.notifyGeneric({
        recipientRole: 'manager',
        recipientName: employee.managerName,
        kind: 'pulse_risk_alert',
        title: `Atenção ao pulso de desenvolvimento: ${employee.name}`,
        message: `${employee.name} apresentou tendência de baixa confiança ou bloqueios recorrentes nos últimos pulsos semanais. Sugerimos revisar a pauta do próximo 1:1.`,
        link: '/1-on-1',
        dedupeKey: `pulse_risk_${employee.id}_${input.weekStart}`,
      });
    }

    return {
      pulse,
      trendStatus: trend.status,
      alertTriggered,
    };
  }
}

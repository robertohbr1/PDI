import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import type { PerformanceReview } from '../../shared/catalogTypes.js';
import { classifyNineBox } from '../../shared/nineBox.js';
import {
  CALIBRATION_STATUS_LABELS,
  type CalibrationStatus,
  type NineBoxDistributionSummary,
} from '../../shared/talentGovernanceTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { v3Client } from '../api/v3Client.js';
import { CalibrationModal } from '../components/CalibrationModal.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

const CALIBRATION_BADGE: Record<CalibrationStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  in_calibration: 'bg-amber-100 text-amber-800',
  calibrated: 'bg-indigo-100 text-indigo-800',
  released: 'bg-emerald-100 text-emerald-800',
};

export function PerformancePage() {
  const { persona } = usePersona();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | undefined>(
    undefined,
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [selectedCalStatus, setSelectedCalStatus] = useState<
    CalibrationStatus | ''
  >('');
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [summary, setSummary] = useState<NineBoxDistributionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<PerformanceReview | null>(null);
  const [calibratingReview, setCalibratingReview] =
    useState<PerformanceReview | null>(null);
  const [employeeId, setEmployeeId] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [performance, setPerformance] = useState<1 | 2 | 3>(2);
  const [potential, setPotential] = useState<1 | 2 | 3>(2);
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cycleList, empList, reviewList, calSummary] = await Promise.all([
        apiClient.listCycles(),
        apiClient.listEmployees({ activeOnly: true }),
        v2Client.listPerformanceReviews({
          cycleId: selectedCycleId,
          department: selectedDepartment || undefined,
          calibrationStatus: selectedCalStatus || undefined,
        }),
        v3Client.getCalibrationSummary({
          cycleId: selectedCycleId,
          department: selectedDepartment || undefined,
        }),
      ]);
      setCycles(cycleList);
      setEmployees(empList);
      setReviews(reviewList);
      setSummary(calSummary);
      if (!cycleId && cycleList[0]) setCycleId(cycleList[0].id);
      if (!employeeId && empList[0]) setEmployeeId(empList[0].id);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar avaliações 9-Box.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCycleId, selectedDepartment, selectedCalStatus, cycleId, employeeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateModal() {
    setEditingReview(null);
    setEmployeeId(employees[0]?.id ?? 0);
    setCycleId(selectedCycleId ?? cycles[0]?.id ?? 0);
    setPerformance(2);
    setPotential(2);
    setNotes('');
    setModalOpen(true);
  }

  function openEditModal(rev: PerformanceReview) {
    setEditingReview(rev);
    setEmployeeId(rev.employeeId);
    setCycleId(rev.cycleId);
    setPerformance(rev.performance);
    setPotential(rev.potential);
    setNotes(rev.notes);
    setModalOpen(true);
  }

  async function handleSaveReview(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      await v2Client.upsertPerformanceReview({
        employeeId,
        cycleId,
        performance,
        potential,
        reviewerName: persona.actorName,
        notes,
      });
      setModalOpen(false);
      setEditingReview(null);
      setNotes('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao registrar avaliação.',
      );
    }
  }

  async function handleDeleteReview(rev: PerformanceReview) {
    if (!window.confirm(`Remover avaliação de ${rev.employeeName}?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deletePerformanceReview(rev.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao remover avaliação.',
      );
    }
  }

  async function handleReleaseCycle() {
    const targetCycleId = selectedCycleId ?? cycles[0]?.id;
    if (!targetCycleId) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await v3Client.releaseCycleCalibration({
        cycleId: targetCycleId,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      setFeedbackMsg(
        res.releasedCount > 0
          ? `${res.releasedCount} avaliação(ões) calibrada(s) liberada(s) para devolutiva.`
          : 'Nenhuma avaliação com status "Calibrado" encontrada neste ciclo.',
      );
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao liberar avaliações do ciclo.',
      );
    }
  }

  const departments = Array.from(new Set(employees.map((e) => e.department))).sort();
  const potentials: Array<3 | 2 | 1> = [3, 2, 1];
  const performances: Array<1 | 2 | 3> = [1, 2, 3];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Desempenho, 9-Box & Comitê de Calibração
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Calibração de Desempenho × Potencial com controle de pré/pós-comitê, alertas de distribuição e liberação para devolutiva.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCycleId ?? ''}
            onChange={(e) =>
              setSelectedCycleId(e.target.value ? Number(e.target.value) : undefined)
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Todos os ciclos</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Todos os departamentos</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={selectedCalStatus}
            onChange={(e) =>
              setSelectedCalStatus(e.target.value as CalibrationStatus | '')
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Todos os status</option>
            {(Object.keys(CALIBRATION_STATUS_LABELS) as CalibrationStatus[]).map(
              (st) => (
                <option key={st} value={st}>
                  {CALIBRATION_STATUS_LABELS[st]}
                </option>
              ),
            )}
          </select>

          {persona.role === 'hr' && (summary?.statusCounts.calibrated ?? 0) > 0 ? (
            <button
              type="button"
              onClick={() => void handleReleaseCycle()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Liberar Calibradas ({summary?.statusCounts.calibrated})</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar Avaliação</span>
          </button>
        </div>
      </div>

      {/* Painel do Comitê de Calibração */}
      {summary ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total Avaliado</p>
              <p className="mt-0.5 text-xl font-bold text-slate-900">
                {summary.totalReviews}
              </p>
              <p className="text-[11px] text-slate-500">
                {summary.statusCounts.released} liberada(s) ·{' '}
                {summary.statusCounts.calibrated} calibrada(s)
              </p>
            </div>
            <div className="rounded-xl bg-indigo-50 p-3">
              <p className="text-xs text-indigo-700">Alto Potencial (3/3)</p>
              <p className="mt-0.5 text-xl font-bold text-indigo-900">
                {summary.highPotentialPercent}%
              </p>
              <p className="text-[11px] text-indigo-700">
                {summary.highPotentialCount} colaborador(es)
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-xs text-emerald-700">Estrelas (3×3)</p>
              <p className="mt-0.5 text-xl font-bold text-emerald-900">
                {summary.starPercent}%
              </p>
              <p className="text-[11px] text-emerald-700">
                {summary.starCount} colaborador(es)
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-xs text-amber-800">Ajustados no Comitê</p>
              <p className="mt-0.5 text-xl font-bold text-amber-900">
                {summary.adjustedCount} ({summary.adjustedPercent}%)
              </p>
              <p className="text-[11px] text-amber-800">
                Pré vs. Pós calibração
              </p>
            </div>
          </div>

          {summary.alerts.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-2">
              {summary.alerts.map((alert) => (
                <div
                  key={alert.code}
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                    alert.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-sky-200 bg-sky-50 text-sky-900'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div>
                    <p className="font-semibold">{alert.title}</p>
                    <p className="opacity-90">{alert.message}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}
      {feedbackMsg ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm text-emerald-800">
          {feedbackMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {potentials.map((pot) =>
            performances.map((perf) => {
              const cellInfo = classifyNineBox(perf, pot);
              const cellReviews = reviews.filter(
                (r) => r.performance === perf && r.potential === pot,
              );
              const toneBorder =
                cellInfo.tone === 'emerald'
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : cellInfo.tone === 'indigo'
                    ? 'border-indigo-300 bg-indigo-50/40'
                    : cellInfo.tone === 'sky'
                      ? 'border-sky-300 bg-sky-50/40'
                      : cellInfo.tone === 'amber'
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-rose-300 bg-rose-50/40';

              return (
                <div
                  key={`${perf}-${pot}`}
                  className={`flex min-h-40 flex-col justify-between rounded-2xl border p-4 shadow-xs ${toneBorder}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Potencial {pot}/3 · Desempenho {perf}/3
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                        {cellReviews.length}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">
                      {cellInfo.label}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {cellInfo.description}
                    </p>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    {cellReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl bg-white px-3 py-2 text-xs shadow-2xs ring-1 ring-slate-200"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/colaboradores/${rev.employeeId}`}
                              className="font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {rev.employeeName}
                            </Link>
                            <p className="text-[11px] text-slate-500">
                              {rev.department} · {rev.cycleName}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Comitê de calibração e auditoria"
                              onClick={() => setCalibratingReview(rev)}
                              className="rounded p-0.5 text-indigo-600 hover:bg-indigo-50"
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                            {rev.calibrationStatus !== 'calibrated' &&
                            rev.calibrationStatus !== 'released' ? (
                              <button
                                type="button"
                                title="Editar avaliação"
                                onClick={() => openEditModal(rev)}
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              title="Remover avaliação"
                              onClick={() => void handleDeleteReview(rev)}
                              className="rounded p-0.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${CALIBRATION_BADGE[rev.calibrationStatus]}`}
                          >
                            {CALIBRATION_STATUS_LABELS[rev.calibrationStatus]}
                          </span>
                          {rev.wasAdjustedInCalibration ? (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Pré {rev.initialPerformance}/{rev.initialPotential} → Pós{' '}
                              {rev.performance}/{rev.potential}
                            </span>
                          ) : null}
                        </div>

                        {rev.notes ? (
                          <p className="mt-1 text-[11px] text-slate-600">{rev.notes}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              );
            }),
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingReview(null);
        }}
        title={
          editingReview
            ? `Editar Avaliação — ${editingReview.employeeName}`
            : 'Registrar Avaliação 9-Box'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveReview} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Colaborador *
              </label>
              <select
                value={employeeId}
                disabled={Boolean(editingReview)}
                onChange={(e) => setEmployeeId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Ciclo *
              </label>
              <select
                value={cycleId}
                disabled={Boolean(editingReview)}
                onChange={(e) => setCycleId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Desempenho (1 a 3) *
              </label>
              <select
                value={performance}
                onChange={(e) => setPerformance(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1 - Abaixo do esperado</option>
                <option value={2}>2 - Atende plenamente</option>
                <option value={3}>3 - Supera expectativas</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Potencial (1 a 3) *
              </label>
              <select
                value={potential}
                onChange={(e) => setPotential(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1 - Especialização no nível</option>
                <option value={2}>2 - Crescimento consistente</option>
                <option value={3}>3 - Alto potencial de expansão</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Notas da Avaliação Inicial
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingReview(null);
              }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingReview ? 'Salvar Alterações' : 'Salvar Avaliação'}
            </button>
          </div>
        </form>
      </Modal>

      <CalibrationModal
        review={calibratingReview}
        actorName={persona.actorName}
        actorRole={persona.role}
        onClose={() => setCalibratingReview(null)}
        onUpdated={loadData}
      />
    </div>
  );
}

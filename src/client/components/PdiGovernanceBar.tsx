import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  FileSignature,
  ShieldAlert,
} from 'lucide-react';
import {
  PDI_PLAN_TYPE_LABELS,
  type Cycle,
  type PdiDetail,
} from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { v4Client } from '../api/v4Client.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

interface PdiGovernanceBarProps {
  pdi: PdiDetail;
  cycles: Cycle[];
  onUpdated: (updated: PdiDetail) => void;
}

export function PdiGovernanceBar({
  pdi,
  cycles,
  onUpdated,
}: PdiGovernanceBarProps) {
  const { persona } = usePersona();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [carryModalOpen, setCarryModalOpen] = useState(false);
  const [targetCycleId, setTargetCycleId] = useState<number>(
    cycles.find((c) => c.id !== pdi.cycle.id && c.status !== 'closed')?.id ??
      cycles.find((c) => c.id !== pdi.cycle.id)?.id ??
      pdi.cycle.id,
  );

  const hasPendingActions = pdi.objectives.some((obj) =>
    obj.actions.some((act) => act.status !== 'completed'),
  );

  async function handleAcknowledge(role: 'employee' | 'manager') {
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await v4Client.acknowledgePdi(pdi.id, {
        role,
        actorName: persona.actorName,
      });
      onUpdated(updated);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar ciência formal.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCarryOver(e: FormEvent) {
    e.preventDefault();
    if (!targetCycleId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const nextPdi = await v4Client.carryOverPdi(pdi.id, {
        targetCycleId,
        actorName: persona.actorName,
        actorRole: persona.role,
        shiftDays: 90,
      });
      setCarryModalOpen(false);
      navigate(`/pdis/${nextPdi.id}`);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao migrar ações pendentes para o novo ciclo.',
      );
    } finally {
      setBusy(false);
    }
  }

  const otherCycles = cycles.filter((c) => c.id !== pdi.cycle.id);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
              pdi.planType === 'pip'
                ? 'bg-rose-100 text-rose-800'
                : 'bg-indigo-50 text-indigo-800'
            }`}
          >
            {pdi.planType === 'pip' ? (
              <ShieldAlert className="h-3.5 w-3.5" />
            ) : null}
            <span>{PDI_PLAN_TYPE_LABELS[pdi.planType]}</span>
          </span>

          {pdi.carriedFromPdiId ? (
            <Link
              to={`/pdis/${pdi.carriedFromPdiId}`}
              className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:text-indigo-700"
            >
              Continuidade do PDI #{pdi.carriedFromPdiId}
            </Link>
          ) : null}

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
              pdi.employeeAcknowledgedAt
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              Ciência Colaborador:{' '}
              {pdi.employeeAcknowledgedAt
                ? `${formatDateBr(pdi.employeeAcknowledgedAt)}`
                : 'Pendente'}
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
              pdi.managerAcknowledgedAt
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              Ciência Gestor:{' '}
              {pdi.managerAcknowledgedAt
                ? `${formatDateBr(pdi.managerAcknowledgedAt)}`
                : 'Pendente'}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!pdi.employeeAcknowledgedAt &&
          (persona.role === 'employee' || persona.role === 'hr') ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAcknowledge('employee')}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>Registrar Ciência (Colaborador)</span>
            </button>
          ) : null}

          {!pdi.managerAcknowledgedAt &&
          (persona.role === 'manager' || persona.role === 'hr') ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAcknowledge('manager')}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>Registrar Ciência (Gestor)</span>
            </button>
          ) : null}

          {hasPendingActions && otherCycles.length > 0 && persona.role !== 'employee' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setCarryModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>Migrar Pendentes (Carry-over)</span>
            </button>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <p className="mt-2 text-xs text-rose-700">{errorMsg}</p>
      ) : null}

      <Modal
        open={carryModalOpen}
        onClose={() => setCarryModalOpen(false)}
        title="Virada de Ciclo (Carry-over de Pendências)"
        subtitle="Cria um rascunho no ciclo selecionado herdando apenas os objetivos com ações ainda não concluídas."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCarryOver} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Ciclo de Destino *
            </label>
            <select
              value={targetCycleId}
              onChange={(e) => setTargetCycleId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {otherCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCarryModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {busy ? 'Migrando...' : 'Criar Continuidade'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

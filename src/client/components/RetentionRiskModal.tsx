import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import {
  RISK_LEVEL_LABELS,
  type EmployeeRetentionRisk,
  type RiskLevel,
} from '../../shared/talentGovernanceTypes.js';
import type { Employee } from '../../shared/types.js';
import { ApiError } from '../api/client.js';
import { v3Client } from '../api/v3Client.js';
import { Modal } from './Modal.js';

interface RetentionRiskModalProps {
  open: boolean;
  employee: Employee | null;
  existingRisk: EmployeeRetentionRisk | null;
  assessedBy: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function RetentionRiskModal({
  open,
  employee,
  existingRisk,
  assessedBy,
  onClose,
  onSaved,
}: RetentionRiskModalProps) {
  const [flightRisk, setFlightRisk] = useState<RiskLevel>('medium');
  const [impactOfLoss, setImpactOfLoss] = useState<RiskLevel>('medium');
  const [riskFactors, setRiskFactors] = useState('');
  const [mitigationPlan, setMitigationPlan] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFlightRisk(existingRisk?.flightRisk ?? 'medium');
    setImpactOfLoss(existingRisk?.impactOfLoss ?? 'medium');
    setRiskFactors(existingRisk?.riskFactors ?? '');
    setMitigationPlan(existingRisk?.mitigationPlan ?? '');
    setErrorMsg(null);
  }, [open, existingRisk]);

  if (!employee) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!employee) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await v3Client.upsertRetentionRisk(employee.id, {
        flightRisk,
        impactOfLoss,
        riskFactors,
        mitigationPlan,
        assessedBy,
      });
      await onSaved();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao salvar matriz de risco de retenção.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (!employee || !existingRisk) return;
    if (!window.confirm(`Remover avaliação de risco de ${employee.name}?`)) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await v3Client.deleteRetentionRisk(employee.id);
      await onSaved();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao remover avaliação de risco.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Risco de Retenção — ${employee.name}`}
      subtitle={`${employee.role} · ${employee.department}`}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Risco de Saída (Flight Risk) *
            </label>
            <select
              value={flightRisk}
              onChange={(e) => setFlightRisk(e.target.value as RiskLevel)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(RISK_LEVEL_LABELS) as RiskLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {RISK_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Impacto da Perda *
            </label>
            <select
              value={impactOfLoss}
              onChange={(e) => setImpactOfLoss(e.target.value as RiskLevel)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(RISK_LEVEL_LABELS) as RiskLevel[]).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {RISK_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Fatores de Risco Observados
          </label>
          <textarea
            rows={2}
            value={riskFactors}
            onChange={(e) => setRiskFactors(e.target.value)}
            placeholder="Ex.: assédio de mercado, estagnação na faixa atual, sobrecarga..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Plano de Mitigação / Retenção
          </label>
          <textarea
            rows={2}
            value={mitigationPlan}
            onChange={(e) => setMitigationPlan(e.target.value)}
            placeholder="Ex.: desafio estratégico, trilha de promoção, mentoria executiva..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {existingRisk ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRemove()}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remover</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar Risco'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

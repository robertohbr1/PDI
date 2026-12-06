import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  CERTIFICATION_STATUS_LABELS,
  COMPLIANCE_CATEGORY_LABELS,
  type CertificationValidityStatus,
  type ComplianceCategory,
  type ComplianceOverview,
  type ComplianceRequirement,
  type EmployeeCertification,
} from '../../shared/enterpriseOpsTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { Employee } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { v5Client } from '../api/v5Client.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

const CERT_BADGE: Record<CertificationValidityStatus, string> = {
  valid: 'bg-emerald-100 text-emerald-800',
  expiring_soon: 'bg-amber-100 text-amber-800',
  expired: 'bg-rose-100 text-rose-800',
};

export function CompliancePage() {
  const { persona } = usePersona();
  const [tab, setTab] = useState<'certifications' | 'requirements'>(
    'certifications',
  );
  const [overview, setOverview] = useState<ComplianceOverview | null>(null);
  const [requirements, setRequirements] = useState<ComplianceRequirement[]>([]);
  const [certifications, setCertifications] = useState<EmployeeCertification[]>(
    [],
  );
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    CertificationValidityStatus | ''
  >('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Certificação
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certEmpId, setCertEmpId] = useState(0);
  const [certReqId, setCertReqId] = useState(0);
  const [certCompletedAt, setCertCompletedAt] = useState(getTodayIsoDate());
  const [certCode, setCertCode] = useState('');
  const [certNotes, setCertNotes] = useState('');

  // Modal Requisito
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<ComplianceCategory>('security');
  const [reqDept, setReqDept] = useState('Todos');
  const [reqValidityMonths, setReqValidityMonths] = useState(12);
  const [reqDesc, setReqDesc] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, reqList, certList, empList] = await Promise.all([
        v5Client.getComplianceOverview(),
        v5Client.listComplianceRequirements(false),
        v5Client.listCertifications({
          employeeId:
            persona.role === 'employee' ? persona.employeeId : undefined,
          status: statusFilter || undefined,
        }),
        apiClient.listEmployees({ activeOnly: true }),
      ]);
      setOverview(ov);
      setRequirements(reqList);
      setCertifications(certList);
      setEmployees(empList);
      if (!certEmpId) {
        setCertEmpId(
          (persona.role === 'employee' ? persona.employeeId : undefined) ??
            empList[0]?.id ??
            0,
        );
      }
      if (!certReqId && reqList[0]) setCertReqId(reqList[0].id);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar painel de compliance.',
      );
    } finally {
      setLoading(false);
    }
  }, [persona.role, persona.employeeId, statusFilter, certEmpId, certReqId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveCert(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v5Client.upsertCertification({
        employeeId: certEmpId,
        requirementId: certReqId,
        completedAt: certCompletedAt,
        expiresAt: null,
        credentialCode: certCode,
        notes: certNotes,
        recordedBy: persona.actorName,
      });
      setCertModalOpen(false);
      setCertCode('');
      setCertNotes('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar certificação.',
      );
    }
  }

  async function handleSaveReq(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v5Client.createComplianceRequirement({
        title: reqTitle,
        category: reqCategory,
        department: reqDept,
        validityMonths: reqValidityMonths,
        mandatory: true,
        description: reqDesc,
        active: true,
      });
      setReqModalOpen(false);
      setReqTitle('');
      setReqDesc('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao criar requisito obrigatório.',
      );
    }
  }

  async function handleDeleteReq(reqItem: ComplianceRequirement) {
    if (!window.confirm(`Excluir requisito "${reqItem.title}"?`)) return;
    try {
      await v5Client.deleteComplianceRequirement(reqItem.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao excluir requisito.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Compliance & Certificações Obrigatórias
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Controle de treinamentos mandatórios (LGPD, Segurança, Ética, NRs) com validade e alertas automáticos de reciclagem.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={requirements.length === 0}
            onClick={() => setCertModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar / Renovar Certificação</span>
          </button>
          {persona.role === 'hr' ? (
            <button
              type="button"
              onClick={() => setReqModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Requisito</span>
            </button>
          ) : null}
        </div>
      </div>

      {overview ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500">Conformidade</p>
            <p className="mt-1 text-2xl font-bold text-indigo-700">
              {overview.complianceRatePercent}%
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-emerald-700">Válidas</p>
            <p className="mt-1 text-2xl font-bold text-emerald-900">
              {overview.validCount}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-amber-800">
              Vencendo em 30d
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-900">
              {overview.expiringSoonCount}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
            <p className="text-xs font-medium text-rose-700">Vencidas</p>
            <p className="mt-1 text-2xl font-bold text-rose-900">
              {overview.expiredCount}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('certifications')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === 'certifications'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Certificações ({certifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requirements')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === 'requirements'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Requisitos Mandatórios ({requirements.length})
          </button>
        </div>

        {tab === 'certifications' ? (
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as CertificationValidityStatus | '',
              )
            }
            className="mb-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">Todos os status</option>
            {(
              Object.keys(
                CERTIFICATION_STATUS_LABELS,
              ) as CertificationValidityStatus[]
            ).map((st) => (
              <option key={st} value={st}>
                {CERTIFICATION_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : tab === 'certifications' ? (
        certifications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm text-slate-500">
              Nenhuma certificação encontrada para este filtro.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="pb-3 pr-4">Colaborador</th>
                  <th className="pb-3 pr-4">Requisito</th>
                  <th className="pb-3 pr-4">Conclusão</th>
                  <th className="pb-3 pr-4">Validade</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {certifications.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">
                        {c.employeeName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {c.employeeDepartment}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">
                        {c.requirementTitle}
                      </p>
                      <p className="text-xs text-slate-500">
                        {COMPLIANCE_CATEGORY_LABELS[c.requirementCategory]}
                        {c.credentialCode ? ` · Cód: ${c.credentialCode}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      {formatDateBr(c.completedAt)}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      {c.expiresAt ? formatDateBr(c.expiresAt) : 'Sem expiração'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${CERT_BADGE[c.validityStatus]}`}
                      >
                        {c.validityStatus === 'valid' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {CERTIFICATION_STATUS_LABELS[c.validityStatus]}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {requirements.map((reqItem) => (
            <div
              key={reqItem.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {COMPLIANCE_CATEGORY_LABELS[reqItem.category]}
                </span>
                {persona.role === 'hr' ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteReq(reqItem)}
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <h3 className="mt-2 text-base font-bold text-slate-900">
                {reqItem.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                {reqItem.description || 'Treinamento mandatório corporativo.'}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Público: <strong>{reqItem.department}</strong> · Validade:{' '}
                <strong>
                  {reqItem.validityMonths > 0
                    ? `${reqItem.validityMonths} meses`
                    : 'Permanente'}
                </strong>{' '}
                · {reqItem.certifiedCount} registro(s)
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Modal Certificação */}
      <Modal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
        title="Registrar / Renovar Certificação"
        subtitle="A data de validade é calculada automaticamente conforme os meses de validade do requisito."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCert} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Colaborador *
            </label>
            <select
              value={certEmpId}
              disabled={persona.role === 'employee'}
              onChange={(e) => setCertEmpId(Number(e.target.value))}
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
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Requisito Obrigatório *
            </label>
            <select
              value={certReqId}
              onChange={(e) => setCertReqId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Data de Conclusão *
              </label>
              <input
                type="date"
                required
                value={certCompletedAt}
                onChange={(e) => setCertCompletedAt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Código / Certificado
              </label>
              <input
                type="text"
                value={certCode}
                onChange={(e) => setCertCode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Observações
            </label>
            <input
              type="text"
              value={certNotes}
              onChange={(e) => setCertNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCertModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar Certificação
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Novo Requisito */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title="Novo Requisito Obrigatório"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveReq} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Título *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Categoria *
              </label>
              <select
                value={reqCategory}
                onChange={(e) =>
                  setReqCategory(e.target.value as ComplianceCategory)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {(
                  Object.keys(COMPLIANCE_CATEGORY_LABELS) as ComplianceCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {COMPLIANCE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Validade (meses)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={reqValidityMonths}
                onChange={(e) => setReqValidityMonths(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Departamento / Público *
            </label>
            <input
              type="text"
              required
              value={reqDept}
              onChange={(e) => setReqDept(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Descrição
            </label>
            <textarea
              rows={2}
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReqModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Criar Requisito
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

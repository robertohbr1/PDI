import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CopyCheck, Edit3, Play, Plus, Trash2 } from 'lucide-react';
import type { Competency, JobPosition } from '../../shared/catalogTypes.js';
import type { PdiTemplate } from '../../shared/engagementTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { Modal } from '../components/Modal.js';
import { Model702010Badge } from '../components/StatusBadge.js';
import { TemplateFormModal } from '../components/TemplateFormModal.js';
import { usePersona } from '../context/PersonaContext.js';

export function TemplatesPage() {
  const navigate = useNavigate();
  const { persona } = usePersona();
  const [templates, setTemplates] = useState<PdiTemplate[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<{ open: boolean; editing: PdiTemplate | null }>({
    open: false,
    editing: null,
  });

  const [instantiateTpl, setInstantiateTpl] = useState<PdiTemplate | null>(null);
  const [employeeId, setEmployeeId] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [customTitle, setCustomTitle] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [tplList, empList, cycleList, posList, compList] = await Promise.all([
        v2Client.listTemplates(),
        apiClient.listEmployees({ activeOnly: true }),
        apiClient.listCycles(),
        v2Client.listPositions(),
        v2Client.listCompetencies(),
      ]);
      setTemplates(tplList);
      setEmployees(empList);
      setCycles(cycleList);
      setPositions(posList);
      setCompetencies(compList);
      if (persona.role === 'employee' && persona.employeeId) {
        setEmployeeId(persona.employeeId);
      } else if (empList[0]) {
        setEmployeeId(empList[0].id);
      }
      const activeCycle = cycleList.find((c) => c.status === 'active') ?? cycleList[0];
      if (activeCycle) setCycleId(activeCycle.id);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar templates de PDI.',
      );
    } finally {
      setLoading(false);
    }
  }, [persona.role, persona.employeeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleInstantiate(e: FormEvent) {
    e.preventDefault();
    if (!instantiateTpl) return;
    setErrorMsg(null);
    try {
      const created = await v2Client.instantiateTemplate(instantiateTpl.id, {
        employeeId,
        cycleId,
        title: customTitle.trim() || undefined,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      navigate(`/pdis/${created.id}`);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao criar PDI a partir do template.',
      );
    }
  }

  async function handleDeleteTemplate(tpl: PdiTemplate) {
    if (!window.confirm(`Excluir template "${tpl.name}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteTemplate(tpl.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir template.',
      );
    }
  }

  const canManage = persona.role !== 'employee';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Templates de PDI por Cargo
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Modelos prontos com objetivos e ações 70-20-10 para acelerar a criação de novos planos. Você também pode salvar qualquer PDI existente como template.
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/auditoria-operacoes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>Atribuir em Lote</span>
            </Link>
            <button
              type="button"
              onClick={() => setFormModal({ open: true, editing: null })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Template</span>
            </button>
          </div>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CopyCheck className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum template cadastrado. Crie um novo template ou abra um PDI e clique em "Salvar como Template".
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {tpl.positionName ?? 'Uso Geral'}
                  </span>
                  {canManage ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Editar template"
                        onClick={() => setFormModal({ open: true, editing: tpl })}
                        className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Excluir template"
                        onClick={() => void handleDeleteTemplate(tpl)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>

                <h2 className="mt-2.5 text-lg font-bold text-slate-900">{tpl.name}</h2>
                {tpl.description ? (
                  <p className="mt-1 text-xs text-slate-600">{tpl.description}</p>
                ) : null}

                <div className="mt-3 space-y-2">
                  {tpl.content.objectives.map((obj, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <p className="font-semibold text-slate-800">{obj.title}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {obj.actions.map((act, aIdx) => (
                          <Model702010Badge key={aIdx} model={act.model702010} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  {tpl.objectiveCount} obj. · {tpl.actionCount} ações
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomTitle(tpl.name);
                    setInstantiateTpl(tpl);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Usar Template</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <TemplateFormModal
        open={formModal.open}
        editing={formModal.editing}
        positions={positions}
        competencies={competencies}
        onClose={() => setFormModal({ open: false, editing: null })}
        onSaved={loadData}
      />

      <Modal
        open={Boolean(instantiateTpl)}
        onClose={() => setInstantiateTpl(null)}
        title={`Criar PDI a partir de "${instantiateTpl?.name ?? ''}"`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleInstantiate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Colaborador(a) *
            </label>
            <select
              value={employeeId}
              disabled={persona.role === 'employee'}
              onChange={(e) => setEmployeeId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} — {emp.department}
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
              onChange={(e) => setCycleId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Título do PDI
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInstantiateTpl(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Gerar Rascunho do PDI
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

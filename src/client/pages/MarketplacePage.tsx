import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Briefcase, Check, Compass, Plus, Sparkles } from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import {
  APPLICATION_STATUS_LABELS,
  OPPORTUNITY_KIND_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  type InternalOpportunity,
  type OpportunityApplication,
  type OpportunityKind,
} from '../../shared/ecosystemTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type { PdiDetail, PdiSummary } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';
import { v2Client } from '../api/v2Client.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

export function MarketplacePage() {
  const { persona, employees } = usePersona();
  const activeEmpId = persona.employeeId ?? employees[0]?.id;

  const [opportunities, setOpportunities] = useState<InternalOpportunity[]>([]);
  const [applications, setApplications] = useState<OpportunityApplication[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [kindFilter, setKindFilter] = useState<OpportunityKind | ''>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Criar Oportunidade (Gestor/RH)
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<OpportunityKind>('project');
  const [department, setDepartment] = useState('Engenharia');
  const [hoursPerWeek, setHoursPerWeek] = useState(4);
  const [durationWeeks, setDurationWeeks] = useState(8);
  const [selectedCompId, setSelectedCompId] = useState<number | null>(null);

  // Modal Candidatura
  const [applyTarget, setApplyTarget] = useState<InternalOpportunity | null>(null);
  const [motivation, setMotivation] = useState('');

  // Modal Adicionar ao PDI
  const [addPdiTarget, setAddPdiTarget] = useState<OpportunityApplication | null>(null);
  const [empPdis, setEmpPdis] = useState<PdiSummary[]>([]);
  const [selectedPdiDetail, setSelectedPdiDetail] = useState<PdiDetail | null>(null);
  const [targetObjectiveId, setTargetObjectiveId] = useState(0);
  const [dueDate, setDueDate] = useState(addDaysIsoDate(getTodayIsoDate(), 45));

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [opps, apps, comps] = await Promise.all([
        ecosystemClient.listOpportunities({
          kind: kindFilter || undefined,
          employeeId: activeEmpId,
        }),
        ecosystemClient.listApplications({
          employeeId: persona.role === 'employee' ? persona.employeeId : undefined,
        }),
        v2Client.listCompetencies(),
      ]);
      setOpportunities(opps);
      setApplications(apps);
      setCompetencies(comps);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar marketplace.');
    } finally {
      setLoading(false);
    }
  }, [kindFilter, activeEmpId, persona.role, persona.employeeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateOpp(e: FormEvent) {
    e.preventDefault();
    await ecosystemClient.createOpportunity({
      title,
      description,
      kind,
      department,
      ownerName: persona.actorName,
      competencyIds: selectedCompId ? [selectedCompId] : [],
      hoursPerWeek,
      durationWeeks,
      maxParticipants: 2,
      status: 'open',
    });
    setCreateOpen(false);
    setTitle('');
    setDescription('');
    await loadData();
  }

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    if (!applyTarget || !activeEmpId) return;
    try {
      await ecosystemClient.applyOpportunity(applyTarget.id, {
        employeeId: activeEmpId,
        motivation,
      });
      setApplyTarget(null);
      setMotivation('');
      await loadData();
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao enviar candidatura.');
    }
  }

  async function openAddToPdi(app: OpportunityApplication) {
    const pdiList = await apiClient.listPdis({ employeeId: app.employeeId, excludePip: true });
    if (pdiList.length === 0) {
      setErrorMsg('Colaborador ainda não tem um PDI para receber a ação 70%.');
      return;
    }
    setEmpPdis(pdiList);
    const detail = await apiClient.getPdiDetail(pdiList[0]!.id);
    setSelectedPdiDetail(detail);
    setTargetObjectiveId(detail.objectives[0]?.id ?? 0);
    setAddPdiTarget(app);
  }

  async function handleAddToPdi(e: FormEvent) {
    e.preventDefault();
    if (!addPdiTarget || !targetObjectiveId) return;
    await ecosystemClient.addApplicationToPdi(addPdiTarget.id, {
      objectiveId: targetObjectiveId,
      dueDate,
    });
    setAddPdiTarget(null);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Compass className="h-6 w-6 text-indigo-600" />
            <span>Marketplace Interno de Oportunidades (70%)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Projetos transversais, shadowing, job rotation e gigs ranqueados pelas suas lacunas de
            competência.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as OpportunityKind | '')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Todas as modalidades</option>
            {(Object.keys(OPPORTUNITY_KIND_LABELS) as OpportunityKind[]).map((k) => (
              <option key={k} value={k}>
                {OPPORTUNITY_KIND_LABELS[k]}
              </option>
            ))}
          </select>

          {persona.role !== 'employee' ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Publicar Oportunidade</span>
            </button>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {opportunities.map((opp) => {
            const myApp = applications.find(
              (a) => a.opportunityId === opp.id && a.employeeId === activeEmpId,
            );
            return (
              <div
                key={opp.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                      {OPPORTUNITY_KIND_LABELS[opp.kind]}
                    </span>
                    {opp.matchScore !== undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                        <Sparkles className="h-3 w-3" />
                        {opp.matchScore}% Match
                      </span>
                    ) : null}
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{opp.title}</h2>
                  <p className="text-xs text-slate-600">{opp.description}</p>
                  {opp.matchReason ? (
                    <p className="rounded-xl bg-slate-50 p-2 text-[11px] font-medium text-slate-700">
                      {opp.matchReason}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                    <span>
                      {opp.department} · {opp.hoursPerWeek}h/sem · {opp.durationWeeks} sem
                    </span>
                    <span>{OPPORTUNITY_STATUS_LABELS[opp.status]}</span>
                  </div>

                  {myApp ? (
                    <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">
                      <span>{APPLICATION_STATUS_LABELS[myApp.status]}</span>
                      {myApp.status === 'accepted' && !myApp.addedActionId ? (
                        <button
                          type="button"
                          onClick={() => void openAddToPdi(myApp)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] text-white"
                        >
                          + Ação 70% no PDI
                        </button>
                      ) : null}
                    </div>
                  ) : opp.status === 'open' && activeEmpId ? (
                    <button
                      type="button"
                      onClick={() => setApplyTarget(opp)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>Quero participar</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Gestão de candidaturas */}
      {applications.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Candidaturas ({applications.length})
          </h2>
          <div className="space-y-2">
            {applications.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {app.employeeName} → {app.opportunityTitle}
                  </p>
                  <p className="text-slate-600">{app.motivation}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                    {APPLICATION_STATUS_LABELS[app.status]}
                  </span>
                  {app.status === 'applied' && persona.role !== 'employee' ? (
                    <button
                      type="button"
                      onClick={() =>
                        void ecosystemClient
                          .decideApplication(app.id, {
                            decision: 'accepted',
                            decisionNotes: 'Selecionado para a iniciativa 70%.',
                          })
                          .then(loadData)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      <Check className="h-3 w-3" />
                      <span>Aceitar</span>
                    </button>
                  ) : null}
                  {app.status === 'accepted' && !app.addedActionId ? (
                    <button
                      type="button"
                      onClick={() => void openAddToPdi(app)}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Incluir como ação 70%
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publicar Oportunidade 70%">
        <form onSubmit={(e) => void handleCreateOpp(e)} className="space-y-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título do projeto / shadowing / gig"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Escopo, entregas esperadas e aprendizados..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as OpportunityKind)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              {(Object.keys(OPPORTUNITY_KIND_LABELS) as OpportunityKind[]).map((k) => (
                <option key={k} value={k}>
                  {OPPORTUNITY_KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Área"
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={selectedCompId ?? ''}
              onChange={(e) =>
                setSelectedCompId(e.target.value ? Number(e.target.value) : null)
              }
              className="col-span-3 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Competência desenvolvida (matching)</option>
              {competencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={40}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              aria-label="Horas por semana"
            />
            <input
              type="number"
              min={1}
              max={52}
              value={durationWeeks}
              onChange={(e) => setDurationWeeks(Number(e.target.value))}
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
              aria-label="Semanas"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Publicar
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(applyTarget)}
        onClose={() => setApplyTarget(null)}
        title={`Candidatar-se: ${applyTarget?.title ?? ''}`}
      >
        <form onSubmit={(e) => void handleApply(e)} className="space-y-3">
          <textarea
            rows={3}
            required
            value={motivation}
            onChange={(e) => setMotivation(e.target.value)}
            placeholder="Como essa oportunidade se conecta ao seu PDI?"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Enviar Candidatura
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(addPdiTarget)}
        onClose={() => setAddPdiTarget(null)}
        title="Adicionar oportunidade como ação 70% do PDI"
      >
        <form onSubmit={(e) => void handleAddToPdi(e)} className="space-y-3">
          <select
            value={selectedPdiDetail?.id ?? ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              void apiClient.getPdiDetail(id).then((d) => {
                setSelectedPdiDetail(d);
                setTargetObjectiveId(d.objectives[0]?.id ?? 0);
              });
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {empPdis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            value={targetObjectiveId}
            onChange={(e) => setTargetObjectiveId(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {selectedPdiDetail?.objectives.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Vincular ao PDI
          </button>
        </form>
      </Modal>
    </div>
  );
}

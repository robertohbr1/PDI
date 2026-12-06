import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Handshake, Plus, Trash2 } from 'lucide-react';
import type { MentorProfile } from '../../shared/learningTypes.js';
import type { Employee } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { MentorshipWorkflowSection } from '../components/MentorshipWorkflowSection.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

export function MentorshipPage() {
  const { persona, reloadEmployees } = usePersona();
  const [tab, setTab] = useState<'directory' | 'requests'>('directory');
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMentor, setEditingMentor] = useState<MentorProfile | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(0);
  const [mentorExpertise, setMentorExpertise] = useState('');
  const [maxMentees, setMaxMentees] = useState(3);
  const [submitting, setSubmitting] = useState(false);

  const loadMentors = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [mentorList, empList] = await Promise.all([
        v2Client.listMentors(),
        apiClient.listEmployees({ activeOnly: true }),
      ]);
      setMentors(mentorList);
      setEmployees(empList);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar programa de mentoria.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMentors();
  }, [loadMentors]);

  const canManage = persona.role === 'hr' || persona.role === 'manager';
  const eligibleCandidates = employees.filter((e) => !e.isMentor);

  function openAddMentorModal() {
    setEditingMentor(null);
    setSelectedEmployeeId(eligibleCandidates[0]?.id ?? 0);
    setMentorExpertise('');
    setMaxMentees(3);
    setModalOpen(true);
  }

  function openEditMentorModal(mentor: MentorProfile) {
    setEditingMentor(mentor);
    setSelectedEmployeeId(mentor.employeeId);
    setMentorExpertise(mentor.mentorExpertise);
    setMaxMentees(mentor.maxMentees);
    setModalOpen(true);
  }

  async function handleSaveMentor(e: FormEvent) {
    e.preventDefault();
    const targetId = editingMentor ? editingMentor.employeeId : selectedEmployeeId;
    if (!targetId) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiClient.updateEmployee(targetId, {
        isMentor: true,
        mentorExpertise: mentorExpertise.trim(),
        maxMentees,
      });
      setModalOpen(false);
      setEditingMentor(null);
      await loadMentors();
      await reloadEmployees();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar mentor.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveMentor(mentor: MentorProfile) {
    const activeCount = mentor.activeMentorships.length;
    const warning =
      activeCount > 0
        ? ` Este mentor possui ${activeCount} ação(ões) de mentoria vinculada(s).`
        : '';
    if (
      !window.confirm(
        `Remover "${mentor.name}" do programa de mentoria?${warning}`,
      )
    ) {
      return;
    }
    setErrorMsg(null);
    try {
      await apiClient.updateEmployee(mentor.employeeId, {
        isMentor: false,
        mentorExpertise: '',
      });
      await loadMentors();
      await reloadEmployees();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao remover mentor.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Programa de Mentoria (Pilar 20%)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Mentores internos cadastrados e mentorados vinculados a partir das ações 20% dos PDIs.
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            disabled={eligibleCandidates.length === 0}
            onClick={openAddMentorModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Incluir Mentor</span>
          </button>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'directory'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Diretório & Capacidade ({mentors.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'requests'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Solicitações & Sessões
        </button>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : tab === 'requests' ? (
        <MentorshipWorkflowSection
          mentors={mentors}
          employees={employees}
          onChanged={loadMentors}
        />
      ) : mentors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Handshake className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum mentor cadastrado. Inclua um mentor ou marque colaboradores como mentores na tela de Colaboradores.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {mentors.map((mentor) => (
            <div
              key={mentor.employeeId}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link
                    to={`/colaboradores/${mentor.employeeId}`}
                    className="text-lg font-bold text-slate-900 hover:text-indigo-600"
                  >
                    {mentor.name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {mentor.role} · {mentor.department}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                    Capacidade: {mentor.acceptedRequestCount}/{mentor.maxMentees} ({mentor.activeMentorships.length} ação PDI)
                  </span>
                  {canManage ? (
                    <>
                      <button
                        type="button"
                        title="Editar especialidades do mentor"
                        onClick={() => openEditMentorModal(mentor)}
                        className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Remover do programa de mentoria"
                        onClick={() => void handleRemoveMentor(mentor)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Especialidades:</strong>{' '}
                {mentor.mentorExpertise || 'Mentoria geral de carreira'}
              </p>

              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pares de Mentoria Ativos
                </p>
                {mentor.activeMentorships.length === 0 ? (
                  <p className="text-xs italic text-slate-400">
                    Disponível para novas ações 20% nos PDIs.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {mentor.activeMentorships.map((pair) => (
                      <Link
                        key={pair.actionId}
                        to={`/pdis/${pair.pdiId}`}
                        className="block rounded-xl border border-slate-200 p-3 text-xs hover:border-indigo-300"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>{pair.menteeName}</span>
                          <span>{pair.progress}%</span>
                        </div>
                        <p className="mt-0.5 text-slate-600">{pair.actionTitle}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {pair.menteeDepartment} · Prazo: {formatDateBr(pair.dueDate)}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingMentor(null);
        }}
        title={
          editingMentor
            ? `Editar Mentor — ${editingMentor.name}`
            : 'Incluir Mentor no Programa (20%)'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveMentor} className="space-y-4">
          {!editingMentor ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Colaborador(a) *
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {eligibleCandidates.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} — {emp.role} ({emp.department})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Especialidades de Mentoria
            </label>
            <input
              type="text"
              maxLength={300}
              value={mentorExpertise}
              onChange={(e) => setMentorExpertise(e.target.value)}
              placeholder="Ex.: Arquitetura distribuída, liderança técnica, discovery..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Capacidade Máxima de Mentorados
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={maxMentees}
              onChange={(e) => setMaxMentees(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingMentor(null);
              }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitting
                ? 'Salvando...'
                : editingMentor
                  ? 'Salvar Alterações'
                  : 'Incluir Mentor'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

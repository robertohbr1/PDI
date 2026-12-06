import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, ExternalLink, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import type { JobPosition } from '../../shared/catalogTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { Employee } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

export function EmployeesPage() {
  const { reloadEmployees } = usePersona();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState('');
  const [managerName, setManagerName] = useState('');
  const [hireDate, setHireDate] = useState(getTodayIsoDate());
  const [active, setActive] = useState(true);
  const [positionId, setPositionId] = useState<number | null>(null);
  const [isMentor, setIsMentor] = useState(false);
  const [mentorExpertise, setMentorExpertise] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, posList] = await Promise.all([
        apiClient.listEmployees({ search: search || undefined }),
        v2Client.listPositions(),
      ]);
      setEmployees(list);
      setPositions(posList);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar colaboradores.',
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  function openCreateModal() {
    setEditing(null);
    setName('');
    setEmail('');
    setRole('');
    setDepartment('');
    setManagerName('');
    setHireDate(getTodayIsoDate());
    setActive(true);
    setPositionId(null);
    setIsMentor(false);
    setMentorExpertise('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(emp: Employee) {
    setEditing(emp);
    setName(emp.name);
    setEmail(emp.email);
    setRole(emp.role);
    setDepartment(emp.department);
    setManagerName(emp.managerName);
    setHireDate(emp.hireDate);
    setActive(emp.active);
    setPositionId(emp.positionId);
    setIsMentor(emp.isMentor);
    setMentorExpertise(emp.mentorExpertise);
    setFormError(null);
    setModalOpen(true);
  }

  function handleSelectPosition(rawValue: string) {
    if (!rawValue) {
      setPositionId(null);
      return;
    }
    const id = Number(rawValue);
    const pos = positions.find((p) => p.id === id);
    setPositionId(id);
    if (pos) {
      if (!role.trim()) setRole(pos.name);
      if (!department.trim()) setDepartment(pos.department);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        name,
        email,
        role,
        department,
        managerName,
        hireDate,
        active,
        positionId,
        isMentor,
        mentorExpertise,
        maxMentees: editing?.maxMentees ?? 3,
      };
      if (editing) {
        await apiClient.updateEmployee(editing.id, payload);
      } else {
        await apiClient.createEmployee(payload);
      }
      setModalOpen(false);
      await loadEmployees();
      await reloadEmployees();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Erro ao salvar colaborador.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(emp: Employee) {
    if (emp.pdiCount > 0) {
      setErrorMsg(
        `Não é possível excluir ${emp.name} pois há ${emp.pdiCount} PDI(s) vinculado(s). Inative o colaborador se ele não estiver mais ativo.`,
      );
      return;
    }
    if (!window.confirm(`Excluir o cadastro de ${emp.name}?`)) {
      return;
    }
    try {
      await apiClient.deleteEmployee(emp.id);
      await loadEmployees();
      await reloadEmployees();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível excluir o colaborador.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Colaboradores
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Gerencie colaboradores, cargos do catálogo, gestores diretos e disponibilidade para mentoria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/auditoria-operacoes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>Importar CSV</span>
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            <span>Novo Colaborador</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail ou cargo..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Carregando colaboradores...
          </div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-semibold text-slate-800">
              Nenhum colaborador encontrado.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline"
            >
              <Plus className="h-4 w-4" />
              Cadastrar colaborador
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3.5">Colaborador</th>
                  <th className="px-5 py-3.5">Cargo / Departamento</th>
                  <th className="px-5 py-3.5">Gestor(a)</th>
                  <th className="px-5 py-3.5">Admissão</th>
                  <th className="px-5 py-3.5">PDIs</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/colaboradores/${emp.id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {emp.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{emp.email}</span>
                        {emp.isMentor ? (
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-700">
                            Mentor
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-800">{emp.role}</p>
                      <p className="text-xs text-slate-500">
                        {emp.department}
                        {emp.positionName ? ` · Matriz: ${emp.positionName}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{emp.managerName}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatDateBr(emp.hireDate)}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">
                      {emp.pdiCount}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          emp.active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {emp.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/colaboradores/${emp.id}`}
                          title="Abrir perfil e competências"
                          className="rounded-lg border border-slate-200 p-1.5 text-indigo-600 hover:bg-indigo-50"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          title="Editar"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(emp)}
                          title="Excluir"
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Colaborador' : 'Novo Colaborador'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Nome completo *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                E-mail corporativo *
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {positions.length > 0 ? (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Cargo da Matriz de Competências (opcional)
              </label>
              <select
                value={positionId ?? ''}
                onChange={(e) => handleSelectPosition(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Sem vínculo com matriz</option>
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name} — {pos.department}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Cargo *
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Departamento *
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Gestor(a) Direto(a) *
              </label>
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Data de Admissão *
              </label>
              <input
                type="date"
                value={hireDate}
                onChange={(e) => setHireDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap gap-5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Colaborador ativo</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isMentor}
                  onChange={(e) => setIsMentor(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Disponível como Mentor(a) (20%)</span>
              </label>
            </div>

            {isMentor ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Especialidades para Mentoria
                </label>
                <input
                  type="text"
                  value={mentorExpertise}
                  onChange={(e) => setMentorExpertise(e.target.value)}
                  placeholder="Ex.: Arquitetura, negociação consultiva, discovery..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

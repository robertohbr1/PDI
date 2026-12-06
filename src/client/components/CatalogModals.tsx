import { useEffect, useState, type FormEvent } from 'react';
import type {
  CareerTrack,
  Competency,
  JobPosition,
} from '../../shared/catalogTypes.js';
import {
  COMPETENCY_CATEGORY_LABELS,
  type CompetencyCategory,
} from '../../shared/types.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { Modal } from './Modal.js';

interface CompetencyFormModalProps {
  open: boolean;
  editing: Competency | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function CompetencyFormModal({
  open,
  editing,
  onClose,
  onSaved,
}: CompetencyFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CompetencyCategory>('technical');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setCategory(editing?.category ?? 'technical');
    setDescription(editing?.description ?? '');
    setFormError(null);
  }, [open, editing]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await v2Client.updateCompetency(editing.id, { name, category, description });
      } else {
        await v2Client.createCompetency({ name, category, description });
      }
      onClose();
      await onSaved();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Erro ao salvar competência.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Competência' : 'Nova Competência'}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {formError}
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Nome *
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Categoria *
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CompetencyCategory)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {(Object.keys(COMPETENCY_CATEGORY_LABELS) as CompetencyCategory[]).map(
              (key) => (
                <option key={key} value={key}>
                  {COMPETENCY_CATEGORY_LABELS[key]}
                </option>
              ),
            )}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Descrição
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface PositionFormModalProps {
  open: boolean;
  editing: JobPosition | null;
  tracks: CareerTrack[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function PositionFormModal({
  open,
  editing,
  tracks,
  onClose,
  onSaved,
}: PositionFormModalProps) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [trackId, setTrackId] = useState<number | null>(null);
  const [levelOrder, setLevelOrder] = useState(1);
  const [isCritical, setIsCritical] = useState(false);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setDepartment(editing?.department ?? '');
    setTrackId(editing?.trackId ?? null);
    setLevelOrder(editing?.levelOrder ?? 1);
    setIsCritical(editing?.isCritical ?? false);
    setDescription(editing?.description ?? '');
    setFormError(null);
  }, [open, editing]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        name,
        department,
        trackId,
        levelOrder,
        isCritical,
        description,
      };
      if (editing) {
        await v2Client.updatePosition(editing.id, payload);
      } else {
        await v2Client.createPosition(payload);
      }
      onClose();
      await onSaved();
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Erro ao salvar cargo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Cargo' : 'Novo Cargo'}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {formError}
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Nome do Cargo *
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Departamento *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nível na Trilha
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={levelOrder}
              onChange={(e) => setLevelOrder(Number(e.target.value) || 1)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Trilha de Carreira
          </label>
          <select
            value={trackId ?? ''}
            onChange={(e) => setTrackId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Sem trilha</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Descrição
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isCritical}
            onChange={(e) => setIsCritical(e.target.checked)}
          />
          <span>Marcar como cargo crítico para plano de sucessão</span>
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Criar Cargo'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface TrackFormModalProps {
  open: boolean;
  editing: CareerTrack | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function TrackFormModal({
  open,
  editing,
  onClose,
  onSaved,
}: TrackFormModalProps) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setDepartment(editing?.department ?? '');
    setDescription(editing?.description ?? '');
    setFormError(null);
  }, [open, editing]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await v2Client.updateTrack(editing.id, { name, department, description });
      } else {
        await v2Client.createTrack({ name, department, description });
      }
      onClose();
      await onSaved();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Erro ao salvar trilha.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Trilha de Carreira' : 'Nova Trilha de Carreira'}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {formError}
          </div>
        ) : null}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Nome da Trilha *
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Departamento *
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Descrição
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Criar Trilha'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

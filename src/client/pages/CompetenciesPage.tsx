import { useCallback, useEffect, useState } from 'react';
import { Award, Edit3, GitBranch, Plus, Settings2, Trash2 } from 'lucide-react';
import {
  PROFICIENCY_LEVEL_LABELS,
  type CareerTrack,
  type Competency,
  type JobPosition,
} from '../../shared/catalogTypes.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import {
  CompetencyFormModal,
  PositionFormModal,
  TrackFormModal,
} from '../components/CatalogModals.js';
import { Modal } from '../components/Modal.js';
import { CategoryBadge } from '../components/StatusBadge.js';

type Tab = 'competencies' | 'positions' | 'tracks';

export function CompetenciesPage() {
  const [tab, setTab] = useState<Tab>('competencies');
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [tracks, setTracks] = useState<CareerTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [compModal, setCompModal] = useState<{ open: boolean; editing: Competency | null }>({
    open: false,
    editing: null,
  });
  const [posModal, setPosModal] = useState<{ open: boolean; editing: JobPosition | null }>({
    open: false,
    editing: null,
  });
  const [trackModal, setTrackModal] = useState<{ open: boolean; editing: CareerTrack | null }>({
    open: false,
    editing: null,
  });

  const [matrixPosition, setMatrixPosition] = useState<JobPosition | null>(null);
  const [matrixSelection, setMatrixSelection] = useState<Map<number, number>>(new Map());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [c, p, t] = await Promise.all([
        v2Client.listCompetencies(),
        v2Client.listPositions(),
        v2Client.listTracks(),
      ]);
      setCompetencies(c);
      setPositions(p);
      setTracks(t);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar catálogo de competências.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleDeleteCompetency(comp: Competency) {
    if (!window.confirm(`Excluir a competência "${comp.name}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteCompetency(comp.id);
      await loadAll();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir competência.',
      );
    }
  }

  async function handleDeletePosition(pos: JobPosition) {
    if (!window.confirm(`Excluir o cargo "${pos.name}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deletePosition(pos.id);
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao excluir cargo.');
    }
  }

  async function handleDeleteTrack(track: CareerTrack) {
    if (!window.confirm(`Excluir trilha "${track.name}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteTrack(track.id);
      await loadAll();
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao excluir trilha.');
    }
  }

  function openMatrixModal(pos: JobPosition) {
    const map = new Map<number, number>();
    for (const item of pos.competencies) {
      map.set(item.competencyId, item.expectedLevel);
    }
    setMatrixSelection(map);
    setMatrixPosition(pos);
  }

  async function handleSaveMatrix() {
    if (!matrixPosition) return;
    setErrorMsg(null);
    try {
      const items = Array.from(matrixSelection.entries()).map(
        ([competencyId, expectedLevel]) => ({
          competencyId,
          expectedLevel,
        }),
      );
      await v2Client.setPositionCompetencies(matrixPosition.id, { items });
      setMatrixPosition(null);
      await loadAll();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar matriz do cargo.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Competências, Cargos & Trilhas de Carreira
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Catálogo corporativo editável que alimenta os PDIs, lacunas de competência e planos de sucessão.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'competencies' ? (
            <button
              type="button"
              onClick={() => setCompModal({ open: true, editing: null })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Competência</span>
            </button>
          ) : tab === 'positions' ? (
            <button
              type="button"
              onClick={() => setPosModal({ open: true, editing: null })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Cargo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTrackModal({ open: true, editing: null })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Trilha</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex gap-2 border-b border-slate-200">
        {(
          [
            ['competencies', `Competências (${competencies.length})`],
            ['positions', `Cargos & Expectativas (${positions.length})`],
            ['tracks', `Trilhas de Carreira (${tracks.length})`],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === key
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : tab === 'competencies' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {competencies.map((comp) => (
            <div
              key={comp.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <CategoryBadge category={comp.category} />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Editar competência"
                      onClick={() => setCompModal({ open: true, editing: comp })}
                      className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Excluir competência"
                      onClick={() => void handleDeleteCompetency(comp)}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <h3 className="mt-2.5 text-base font-bold text-slate-900">
                  {comp.name}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {comp.description || 'Sem descrição.'}
                </p>
              </div>
              <p className="mt-4 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                Exigida em {comp.positionCount} cargo(s)
              </p>
            </div>
          ))}
        </div>
      ) : tab === 'positions' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {positions.map((pos) => (
            <div
              key={pos.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {pos.department} · Nível {pos.levelOrder}
                    </span>
                    {pos.isCritical ? (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                        Cargo Crítico
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">
                    {pos.name}
                  </h3>
                  {pos.trackName ? (
                    <p className="text-xs text-indigo-600">{pos.trackName}</p>
                  ) : null}
                  {pos.description ? (
                    <p className="mt-1 text-xs text-slate-600">{pos.description}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openMatrixModal(pos)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Matriz ({pos.competencies.length})</span>
                  </button>
                  <button
                    type="button"
                    title="Editar cargo"
                    onClick={() => setPosModal({ open: true, editing: pos })}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Excluir cargo"
                    onClick={() => void handleDeletePosition(pos)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {pos.competencies.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {pos.competencies.map((c) => (
                    <span
                      key={c.competencyId}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                    >
                      <Award className="h-3 w-3 text-indigo-600" />
                      {c.competencyName}: <strong>Nível {c.expectedLevel}</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs italic text-slate-400">
                  Nenhuma competência configurada na matriz deste cargo.
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tracks.map((track) => {
            const trackPositions = positions
              .filter((p) => p.trackId === track.id)
              .sort((a, b) => a.levelOrder - b.levelOrder);
            return (
              <div
                key={track.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {track.department}
                    </span>
                    <h3 className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900">
                      <GitBranch className="h-4 w-4 text-indigo-600" />
                      {track.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{track.description}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Editar trilha"
                      onClick={() => setTrackModal({ open: true, editing: track })}
                      className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      title="Excluir trilha"
                      onClick={() => void handleDeleteTrack(track)}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {trackPositions.length === 0 ? (
                    <span className="text-xs italic text-slate-400">
                      Sem degraus vinculados.
                    </span>
                  ) : (
                    trackPositions.map((p, idx) => (
                      <div key={p.id} className="flex items-center gap-2">
                        <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                          {p.levelOrder}. {p.name}
                        </span>
                        {idx < trackPositions.length - 1 ? (
                          <span className="text-slate-400">→</span>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CompetencyFormModal
        open={compModal.open}
        editing={compModal.editing}
        onClose={() => setCompModal({ open: false, editing: null })}
        onSaved={loadAll}
      />

      <PositionFormModal
        open={posModal.open}
        editing={posModal.editing}
        tracks={tracks}
        onClose={() => setPosModal({ open: false, editing: null })}
        onSaved={loadAll}
      />

      <TrackFormModal
        open={trackModal.open}
        editing={trackModal.editing}
        onClose={() => setTrackModal({ open: false, editing: null })}
        onSaved={loadAll}
      />

      {/* Modal Matriz do Cargo */}
      <Modal
        open={Boolean(matrixPosition)}
        onClose={() => setMatrixPosition(null)}
        title={`Matriz de Competências — ${matrixPosition?.name ?? ''}`}
        subtitle="Selecione as competências exigidas e o nível esperado (1 a 5)."
      >
        <div className="space-y-3">
          {competencies.map((comp) => {
            const currentLevel = matrixSelection.get(comp.id);
            return (
              <div
                key={comp.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
              >
                <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={currentLevel !== undefined}
                    onChange={(e) => {
                      const next = new Map(matrixSelection);
                      if (e.target.checked) next.set(comp.id, 3);
                      else next.delete(comp.id);
                      setMatrixSelection(next);
                    }}
                  />
                  <span>{comp.name}</span>
                </label>

                {currentLevel !== undefined ? (
                  <select
                    value={currentLevel}
                    onChange={(e) => {
                      const next = new Map(matrixSelection);
                      next.set(comp.id, Number(e.target.value));
                      setMatrixSelection(next);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  >
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {PROFICIENCY_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
            );
          })}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setMatrixPosition(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveMatrix()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar Matriz
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

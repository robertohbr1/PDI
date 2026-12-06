import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  CopyCheck,
  History,
  Upload,
  Users,
} from 'lucide-react';
import type { JobPosition } from '../../shared/catalogTypes.js';
import type { PdiTemplate } from '../../shared/engagementTypes.js';
import {
  AUDIT_ENTITY_LABELS,
  type AuditEntityType,
  type BulkAssignTemplateResult,
  type CsvImportResult,
  type GlobalAuditLog,
} from '../../shared/enterpriseOpsTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { v5Client } from '../api/v5Client.js';
import { usePersona } from '../context/PersonaContext.js';

const SAMPLE_CSV = `nome;email;cargo;departamento;gestor;admissao
Juliana Mendes;juliana.mendes@empresa.com.br;Product Manager;Produto;Camila Nogueira;2026-09-01
Bruno Carvalho;bruno.carvalho@empresa.com.br;Engenheiro de Software Pleno;Engenharia;Rafael Almeida;2026-10-15`;

export function GovernanceAuditPage() {
  const { persona, reloadEmployees } = usePersona();
  const [tab, setTab] = useState<'csv' | 'bulk' | 'audit'>('csv');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // CSV Import
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);

  // Bulk Assign
  const [templates, setTemplates] = useState<PdiTemplate[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [bulkTemplateId, setBulkTemplateId] = useState(0);
  const [bulkCycleId, setBulkCycleId] = useState(0);
  const [bulkDept, setBulkDept] = useState('');
  const [bulkPosId, setBulkPosId] = useState<number | undefined>(undefined);
  const [skipExisting, setSkipExisting] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkAssignTemplateResult | null>(
    null,
  );

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<GlobalAuditLog[]>([]);
  const [auditEntity, setAuditEntity] = useState<AuditEntityType | ''>('');
  const [auditSearch, setAuditSearch] = useState('');

  const loadMeta = useCallback(async () => {
    try {
      const [tplList, cycleList, posList, empList, logs] = await Promise.all([
        v2Client.listTemplates(),
        apiClient.listCycles(),
        v2Client.listPositions(),
        apiClient.listEmployees({ activeOnly: true }),
        v5Client.listAuditLogs({
          entityType: auditEntity || undefined,
          search: auditSearch || undefined,
          limit: 100,
        }),
      ]);
      setTemplates(tplList);
      setCycles(cycleList);
      setPositions(posList);
      setEmployees(empList);
      setAuditLogs(logs);
      if (!bulkTemplateId && tplList[0]) setBulkTemplateId(tplList[0].id);
      if (!bulkCycleId && cycleList[0]) {
        setBulkCycleId(
          cycleList.find((c) => c.status === 'active')?.id ?? cycleList[0].id,
        );
      }
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar dados operacionais.',
      );
    }
  }, [auditEntity, auditSearch, bulkTemplateId, bulkCycleId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  }

  async function handleImportCsv(e: FormEvent) {
    e.preventDefault();
    setImporting(true);
    setErrorMsg(null);
    setImportResult(null);
    try {
      const result = await v5Client.importEmployeesCsv({
        csvText,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      setImportResult(result);
      await reloadEmployees();
      await loadMeta();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao importar CSV.',
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleBulkAssign(e: FormEvent) {
    e.preventDefault();
    if (!bulkTemplateId || !bulkCycleId) return;
    setAssigning(true);
    setErrorMsg(null);
    setBulkResult(null);
    try {
      const res = await v5Client.bulkAssignTemplate(bulkTemplateId, {
        cycleId: bulkCycleId,
        department: bulkDept || undefined,
        positionId: bulkPosId,
        skipIfHasPdiInCycle: skipExisting,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      setBulkResult(res);
      await loadMeta();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro na atribuição em lote de templates.',
      );
    } finally {
      setAssigning(false);
    }
  }

  const departments = Array.from(
    new Set(employees.map((e) => e.department)),
  ).sort();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Operações em Lote (HRIS) & Auditoria Global
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Importe organograma via CSV, atribua templates de PDI em massa por departamento/cargo e consulte a trilha global de auditoria.
        </p>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('csv')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'csv'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Importação CSV (HRIS)
        </button>
        <button
          type="button"
          onClick={() => setTab('bulk')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'bulk'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Atribuição em Lote
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'audit'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Trilha de Auditoria ({auditLogs.length})
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {tab === 'csv' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <form onSubmit={handleImportCsv} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Importar Colaboradores via CSV
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cabeçalhos aceitos: nome, email, cargo, departamento, gestor, admissao (AAAA-MM-DD) e opcional cargoMatriz.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Carregar Exemplo
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Selecionar .csv</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 font-mono text-xs p-3"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={importing}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {importing ? 'Importando...' : 'Executar Importação CSV'}
              </button>
            </div>
          </form>

          {importResult ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <p className="font-bold">
                Importação concluída: {importResult.createdCount} colaborador(es) criado(s),{' '}
                {importResult.skippedEmails.length} ignorado(s) por e-mail já existente.
              </p>
              {importResult.errors.length > 0 ? (
                <ul className="mt-2 list-disc pl-5 text-rose-800">
                  {importResult.errors.map((err, i) => (
                    <li key={i}>
                      Linha {err.line}: {err.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : tab === 'bulk' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <form onSubmit={handleBulkAssign} className="space-y-4">
            <div className="flex items-center gap-2">
              <CopyCheck className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Atribuir Template de PDI em Massa
                </h2>
                <p className="text-xs text-slate-500">
                  Gera rascunhos de PDI 70-20-10 automaticamente para grupos de colaboradores por departamento ou cargo.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Template de PDI *
                </label>
                <select
                  value={bulkTemplateId}
                  onChange={(e) => setBulkTemplateId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.objectiveCount} obj.)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Ciclo Destino *
                </label>
                <select
                  value={bulkCycleId}
                  onChange={(e) => setBulkCycleId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Filtrar Departamento (opcional)
                </label>
                <select
                  value={bulkDept}
                  onChange={(e) => setBulkDept(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Todos os departamentos</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Filtrar Cargo da Matriz (opcional)
                </label>
                <select
                  value={bulkPosId ?? ''}
                  onChange={(e) =>
                    setBulkPosId(
                      e.target.value ? Number(e.target.value) : undefined,
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Todos os cargos</option>
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={skipExisting}
                onChange={(e) => setSkipExisting(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Ignorar colaboradores que já possuem PDI neste ciclo</span>
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={assigning || templates.length === 0}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {assigning ? 'Atribuindo...' : 'Executar Atribuição em Lote'}
              </button>
            </div>
          </form>

          {bulkResult ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {bulkResult.createdCount} PDI(s) criado(s) em lote;{' '}
                {bulkResult.skippedCount} colaborador(es) ignorado(s).
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        /* Trilha de Auditoria Global */
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Trilha de Auditoria Global
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Buscar por autor ou resumo..."
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              />
              <select
                value={auditEntity}
                onChange={(e) =>
                  setAuditEntity(e.target.value as AuditEntityType | '')
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">Todos os módulos</option>
                {(Object.keys(AUDIT_ENTITY_LABELS) as AuditEntityType[]).map(
                  (ent) => (
                    <option key={ent} value={ent}>
                      {AUDIT_ENTITY_LABELS[ent]}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            {auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum evento de auditoria encontrado.
              </p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {AUDIT_ENTITY_LABELS[log.entityType]}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {log.actorName}
                      </span>
                      <span className="text-slate-500">({log.action})</span>
                    </div>
                    <p className="mt-1 text-slate-700">{log.summary}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {formatDateBr(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

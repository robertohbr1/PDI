import { useRef, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Link2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  validateEvidenceUpload,
} from '../../shared/evidenceRules.js';
import type { ActionEvidence } from '../../shared/learningTypes.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { usePersona } from '../context/PersonaContext.js';

interface ActionEvidencesSectionProps {
  actionId: number;
  evidences: ActionEvidence[];
  locked: boolean;
  onChanged: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler arquivo.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

export function ActionEvidencesSection({
  actionId,
  evidences,
  locked,
  onChanged,
}: ActionEvidencesSectionProps) {
  const { persona } = usePersona();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    const check = validateEvidenceUpload(file.name, file.size);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Arquivo inválido.');
      return;
    }

    setBusy(true);
    try {
      const contentBase64 = await readFileAsBase64(file);
      await v2Client.addFileEvidence(actionId, {
        title: file.name,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        contentBase64,
        uploadedBy: persona.actorName,
      });
      onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao enviar arquivo.',
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleSaveLink() {
    setErrorMsg(null);
    if (!linkTitle.trim() || !linkUrl.trim()) {
      setErrorMsg('Informe o título e a URL do comprovante.');
      return;
    }
    setBusy(true);
    try {
      await v2Client.addLinkEvidence(actionId, {
        title: linkTitle.trim(),
        url: linkUrl.trim(),
        uploadedBy: persona.actorName,
      });
      setLinkTitle('');
      setLinkUrl('');
      setAddingLink(false);
      onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar link.',
      );
    } finally {
      setBusy(false);
    }
  }

  function startEditing(ev: ActionEvidence) {
    setErrorMsg(null);
    setEditingId(ev.id);
    setEditTitle(ev.title);
    setEditUrl(ev.url);
  }

  async function handleSaveEdit(ev: ActionEvidence) {
    setErrorMsg(null);
    if (!editTitle.trim() || (ev.kind === 'link' && !editUrl.trim())) {
      setErrorMsg('Informe o título' + (ev.kind === 'link' ? ' e a URL válidos.' : ' válido.'));
      return;
    }
    setBusy(true);
    try {
      await v2Client.updateEvidence(ev.id, {
        title: editTitle.trim(),
        ...(ev.kind === 'link' ? { url: editUrl.trim() } : {}),
      });
      setEditingId(null);
      onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao atualizar evidência.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(ev: ActionEvidence) {
    if (!window.confirm(`Remover a evidência "${ev.title}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteEvidence(ev.id);
      onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao remover evidência.',
      );
    }
  }

  return (
    <div className="mt-3 border-t border-slate-200/80 pt-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Evidências e Certificados ({evidences.length})
        </span>

        {!locked ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_EVIDENCE_EXTENSIONS.map((e) => `.${e}`).join(',')}
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <Paperclip className="h-3 w-3" />
              <span>{busy ? 'Enviando...' : 'Anexar arquivo (até 5 MB)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddingLink((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              <Link2 className="h-3 w-3" />
              <span>Adicionar link</span>
            </button>
          </div>
        ) : null}
      </div>

      {errorMsg ? (
        <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
          {errorMsg}
        </p>
      ) : null}

      {addingLink ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
          <input
            type="text"
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="Título (ex.: Certificado AWS)"
            className="min-w-40 flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="min-w-48 flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveLink()}
            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Salvar
          </button>
        </div>
      ) : null}

      {evidences.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {evidences.map((ev) => (
            <li
              key={ev.id}
              className="rounded-lg bg-white px-3 py-1.5 text-xs ring-1 ring-slate-200"
            >
              {editingId === ev.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Título da evidência"
                    className="min-w-36 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  />
                  {ev.kind === 'link' ? (
                    <input
                      type="url"
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      placeholder="https://..."
                      className="min-w-44 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    />
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    title="Salvar edição"
                    onClick={() => void handleSaveEdit(ev)}
                    className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Cancelar edição"
                    onClick={() => setEditingId(null)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {ev.kind === 'file' ? (
                      <FileText className="h-3.5 w-3.5 text-indigo-600" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    <span className="font-medium text-slate-800">{ev.title}</span>
                    {ev.kind === 'file' ? (
                      <span className="text-[11px] text-slate-400">
                        ({formatFileSize(ev.sizeBytes)})
                      </span>
                    ) : null}
                    <span className="text-[11px] text-slate-400">
                      · por {ev.uploadedBy}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {ev.kind === 'file' ? (
                      <a
                        href={v2Client.getEvidenceDownloadUrl(ev.id)}
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        <span>Baixar</span>
                      </a>
                    ) : (
                      <a
                        href={ev.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Abrir</span>
                      </a>
                    )}

                    {!locked ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(ev)}
                          title="Editar evidência"
                          className="text-slate-500 hover:text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemove(ev)}
                          title="Remover evidência"
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

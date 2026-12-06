export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_EVIDENCE_EXTENSIONS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
] as const;

export function extractFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? 'arquivo';
  return base
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .replaceAll(/[^a-zA-Z0-9._-]+/g, '_')
    .replaceAll(/^_+|_+$/g, '')
    .slice(0, 120) || 'evidencia';
}

export function validateEvidenceUpload(
  fileName: string,
  sizeBytes: number,
): { valid: boolean; extension: string; error?: string } {
  const extension = extractFileExtension(fileName);
  if (
    !extension ||
    !(ALLOWED_EVIDENCE_EXTENSIONS as ReadonlyArray<string>).includes(extension)
  ) {
    return {
      valid: false,
      extension,
      error: `Extensão ".${extension || '?'}" não permitida. Formatos aceitos: ${ALLOWED_EVIDENCE_EXTENSIONS.join(', ')}.`,
    };
  }

  if (sizeBytes <= 0) {
    return {
      valid: false,
      extension,
      error: 'O arquivo enviado está vazio.',
    };
  }

  if (sizeBytes > MAX_EVIDENCE_SIZE_BYTES) {
    return {
      valid: false,
      extension,
      error: `O arquivo excede o limite de ${Math.round(MAX_EVIDENCE_SIZE_BYTES / (1024 * 1024))} MB.`,
    };
  }

  return { valid: true, extension };
}

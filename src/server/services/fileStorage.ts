import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  sanitizeFileName,
  validateEvidenceUpload,
} from '../../shared/evidenceRules.js';
import { HttpError } from '../middleware/errorHandler.js';

export function resolveDefaultUploadsDir(): string {
  return process.env.PDI_UPLOADS_DIR || path.resolve(process.cwd(), 'data', 'uploads');
}

export class FileStorageService {
  constructor(private readonly uploadsDir: string = resolveDefaultUploadsDir()) {}

  saveBase64File(params: {
    fileName: string;
    contentBase64: string;
  }): {
    storedFileName: string;
    originalFileName: string;
    sizeBytes: number;
  } {
    const cleanBase64 = params.contentBase64.includes(',')
      ? params.contentBase64.slice(params.contentBase64.indexOf(',') + 1)
      : params.contentBase64;

    const buffer = Buffer.from(cleanBase64, 'base64');
    const validation = validateEvidenceUpload(params.fileName, buffer.byteLength);
    if (!validation.valid) {
      throw new HttpError(400, 'INVALID_EVIDENCE_FILE', validation.error ?? 'Arquivo inválido.');
    }

    fs.mkdirSync(this.uploadsDir, { recursive: true });
    const storedFileName = `${crypto.randomUUID()}.${validation.extension}`;
    const fullPath = this.resolveStoredPath(storedFileName);
    fs.writeFileSync(fullPath, buffer);

    return {
      storedFileName,
      originalFileName: sanitizeFileName(params.fileName),
      sizeBytes: buffer.byteLength,
    };
  }

  resolveStoredPath(storedFileName: string): string {
    const safeBase = path.basename(storedFileName);
    return path.join(this.uploadsDir, safeBase);
  }

  exists(storedFileName: string): boolean {
    if (!storedFileName) return false;
    return fs.existsSync(this.resolveStoredPath(storedFileName));
  }

  deleteFile(storedFileName: string): void {
    if (!storedFileName) return;
    const fullPath = this.resolveStoredPath(storedFileName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}

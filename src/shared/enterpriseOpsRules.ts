import type { CertificationValidityStatus } from './enterpriseOpsTypes.js';
import { diffCalendarDays, getTodayIsoDate } from './pdiMetrics.js';

export function canAcceptMentorship(
  currentActiveCount: number,
  maxMentees: number,
): boolean {
  return currentActiveCount < maxMentees;
}

export function computeExpiryFromMonths(
  completedAtIso: string,
  validityMonths: number,
): string | null {
  if (validityMonths <= 0) {
    return null;
  }
  const parts = completedAtIso.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const dt = new Date(Date.UTC(year, month - 1 + validityMonths, day));
  return dt.toISOString().slice(0, 10);
}

export function computeCertificationValidity(
  expiresAt: string | null,
  referenceDate: string = getTodayIsoDate(),
  soonWindowDays = 30,
): { status: CertificationValidityStatus; daysToExpiry: number | null } {
  if (!expiresAt) {
    return { status: 'valid', daysToExpiry: null };
  }
  const daysToExpiry = diffCalendarDays(expiresAt, referenceDate);
  if (daysToExpiry < 0) {
    return { status: 'expired', daysToExpiry };
  }
  if (daysToExpiry <= soonWindowDays) {
    return { status: 'expiring_soon', daysToExpiry };
  }
  return { status: 'valid', daysToExpiry };
}

export interface ParsedEmployeeCsvRow {
  name: string;
  email: string;
  role: string;
  department: string;
  managerName: string;
  hireDate: string;
  positionName?: string;
}

function normalizeHeaderKey(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmployeesCsv(csvText: string): {
  rows: ParsedEmployeeCsvRow[];
  errors: Array<{ line: number; message: string }>;
} {
  const clean = csvText.replace(/^\uFEFF/, '').trim();
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message: 'CSV precisa de cabeçalho e ao menos uma linha de colaborador.',
        },
      ],
    };
  }

  const headerLine = lines[0]!;
  const delimiter = headerLine.includes(';') ? ';' : ',';
  const rawHeaders = headerLine
    .split(delimiter)
    .map((h) => normalizeHeaderKey(h.replace(/^"|"$/g, '').trim()));

  const findCol = (...candidates: string[]): number =>
    rawHeaders.findIndex((h) => candidates.includes(h));

  const idxName = findCol('nome', 'name', 'colaborador');
  const idxEmail = findCol('email');
  const idxRole = findCol('cargo', 'role');
  const idxDept = findCol('departamento', 'department', 'area');
  const idxMgr = findCol('gestor', 'manager', 'managername', 'lider');
  const idxHire = findCol('admissao', 'hiredate', 'dataadmissao');
  const idxPos = findCol('cargomatriz', 'position', 'positionname');

  if (
    idxName < 0 ||
    idxEmail < 0 ||
    idxRole < 0 ||
    idxDept < 0 ||
    idxMgr < 0 ||
    idxHire < 0
  ) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message:
            'Cabeçalhos obrigatórios: nome, email, cargo, departamento, gestor, admissao (AAAA-MM-DD).',
        },
      ],
    };
  }

  const rows: ParsedEmployeeCsvRow[] = [];
  const errors: Array<{ line: number; message: string }> = [];

  for (let i = 1; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const cols = lines[i]!
      .split(delimiter)
      .map((c) => c.replace(/^"|"$/g, '').trim());

    const name = cols[idxName] ?? '';
    const email = (cols[idxEmail] ?? '').toLowerCase();
    const role = cols[idxRole] ?? '';
    const department = cols[idxDept] ?? '';
    const managerName = cols[idxMgr] ?? '';
    const hireDate = cols[idxHire] ?? '';
    const positionName = idxPos >= 0 ? cols[idxPos] : undefined;

    if (name.length < 2) {
      errors.push({ line: lineNum, message: 'Nome inválido ou ausente.' });
      continue;
    }
    if (!EMAIL_RE.test(email)) {
      errors.push({ line: lineNum, message: `E-mail inválido: "${email}".` });
      continue;
    }
    if (role.length < 2 || department.length < 2 || managerName.length < 2) {
      errors.push({
        line: lineNum,
        message: 'Cargo, departamento e gestor são obrigatórios.',
      });
      continue;
    }
    if (!ISO_DATE_RE.test(hireDate)) {
      errors.push({
        line: lineNum,
        message: `Data de admissão inválida (${hireDate}); use AAAA-MM-DD.`,
      });
      continue;
    }

    rows.push({
      name,
      email,
      role,
      department,
      managerName,
      hireDate,
      positionName: positionName || undefined,
    });
  }

  return { rows, errors };
}

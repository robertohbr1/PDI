import { describe, expect, it } from 'vitest';
import {
  canAcceptMentorship,
  computeCertificationValidity,
  computeExpiryFromMonths,
  parseEmployeesCsv,
} from '../src/shared/enterpriseOpsRules.js';

describe('Regras puras v5 — Mentoria, Compliance e Importação CSV HRIS', () => {
  it('verifica capacidade de mentoria e validade de certificações', () => {
    expect(canAcceptMentorship(0, 3)).toBe(true);
    expect(canAcceptMentorship(2, 3)).toBe(true);
    expect(canAcceptMentorship(3, 3)).toBe(false);

    expect(computeExpiryFromMonths('2026-01-15', 12)).toBe('2027-01-15');
    expect(computeExpiryFromMonths('2026-01-15', 0)).toBeNull();

    expect(
      computeCertificationValidity('2027-06-01', '2026-12-05').status,
    ).toBe('valid');
    expect(
      computeCertificationValidity('2026-12-20', '2026-12-05').status,
    ).toBe('expiring_soon');
    expect(
      computeCertificationValidity('2026-11-20', '2026-12-05').status,
    ).toBe('expired');
    expect(computeCertificationValidity(null, '2026-12-05').status).toBe('valid');
  });

  it('faz parsing de CSV com BOM, delimitadores ; ou , e reporta erros por linha', () => {
    const csvSemicolon = `\uFEFFnome;email;cargo;departamento;gestor;admissao
Ana Souza;ana.souza@empresa.com.br;Product Manager;Produto;Camila Nogueira;2026-05-10
Linha Ruim;email-invalido;Cargo;Area;Gestor;2026-05-10`;

    const parsed1 = parseEmployeesCsv(csvSemicolon);
    expect(parsed1.rows).toHaveLength(1);
    expect(parsed1.rows[0]!.email).toBe('ana.souza@empresa.com.br');
    expect(parsed1.errors).toHaveLength(1);
    expect(parsed1.errors[0]!.line).toBe(3);

    const csvComma = `name,email,role,department,managerName,hireDate
Pedro Lima,pedro@empresa.com.br,Dev,Engenharia,Rafael,2026-06-01`;
    const parsed2 = parseEmployeesCsv(csvComma);
    expect(parsed2.errors).toHaveLength(0);
    expect(parsed2.rows).toHaveLength(1);
    expect(parsed2.rows[0]!.name).toBe('Pedro Lima');
  });
});

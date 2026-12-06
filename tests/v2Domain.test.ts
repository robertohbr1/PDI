import { describe, expect, it } from 'vitest';
import { calculateDepartmentBudgetSummary } from '../src/shared/budget.js';
import {
  aggregateDepartmentCompetencyGaps,
  computeCompetencyGap,
  resolveEffectiveLevel,
} from '../src/shared/competencyGap.js';
import {
  MAX_EVIDENCE_SIZE_BYTES,
  sanitizeFileName,
  validateEvidenceUpload,
} from '../src/shared/evidenceRules.js';
import { classifyNineBox } from '../src/shared/nineBox.js';
import { materializeTemplateItems } from '../src/shared/templateInstantiation.js';
import {
  canTransitionPdi,
  isPdiLockedForEditing,
  validateBeforeSubmit,
} from '../src/shared/workflow.js';

describe('v2 domain rules', () => {
  it('valida regras da máquina de estados do workflow', () => {
    expect(isPdiLockedForEditing('submitted')).toBe(true);
    expect(isPdiLockedForEditing('draft')).toBe(false);

    expect(canTransitionPdi('draft', 'submit', 'employee')).toEqual({
      allowed: true,
      targetStatus: 'submitted',
    });
    expect(canTransitionPdi('draft', 'submit', 'manager').allowed).toBe(false);
    expect(canTransitionPdi('submitted', 'approve', 'manager')).toEqual({
      allowed: true,
      targetStatus: 'active',
    });
    expect(canTransitionPdi('submitted', 'return', 'employee').allowed).toBe(false);
    expect(canTransitionPdi('active', 'reopen', 'hr')).toEqual({
      allowed: true,
      targetStatus: 'draft',
    });

    const emptySubmit = validateBeforeSubmit([], {
      totalActions: 0,
      experience70: { count: 0, percent: 0, targetPercent: 70 },
      social20: { count: 0, percent: 0, targetPercent: 20 },
      formal10: { count: 0, percent: 0, targetPercent: 10 },
      isBalanced: false,
      balanceNote: 'Vazio',
    });
    expect(emptySubmit.valid).toBe(false);

    const unbalancedSubmit = validateBeforeSubmit(
      [{ title: 'Obj 1', actions: [{ progress: 0 }] as never }],
      {
        totalActions: 1,
        experience70: { count: 0, percent: 0, targetPercent: 70 },
        social20: { count: 0, percent: 0, targetPercent: 20 },
        formal10: { count: 1, percent: 100, targetPercent: 10 },
        isBalanced: false,
        balanceNote: 'Desequilibrado',
      },
    );
    expect(unbalancedSubmit.valid).toBe(true);
    expect(unbalancedSubmit.warnings.length).toBe(1);
  });

  it('calcula nível efetivo e lacunas de competência', () => {
    expect(resolveEffectiveLevel(4, 2)).toBe(2);
    expect(resolveEffectiveLevel(3, null)).toBe(3);

    expect(computeCompetencyGap(4, 3, 2)).toEqual({ effectiveLevel: 2, gap: 2 });
    expect(computeCompetencyGap(4, 5, 5)).toEqual({ effectiveLevel: 5, gap: 0 });
    expect(computeCompetencyGap(4, null, null)).toEqual({
      effectiveLevel: null,
      gap: 4,
    });

    const deptGaps = aggregateDepartmentCompetencyGaps([
      {
        department: 'Engenharia',
        competencyId: 1,
        competencyName: 'SRE',
        category: 'technical',
        expectedLevel: 4,
        effectiveLevel: 2,
      },
      {
        department: 'Engenharia',
        competencyId: 1,
        competencyName: 'SRE',
        category: 'technical',
        expectedLevel: 4,
        effectiveLevel: 4,
      },
    ]);
    expect(deptGaps.get('Engenharia')?.[0]?.averageGap).toBe(1);
  });

  it('calcula orçamento, 9-Box, evidências e instanciação de template', () => {
    const budget = calculateDepartmentBudgetSummary({
      department: 'Engenharia',
      cycleId: 1,
      cycleName: 'Ciclo 2026.2',
      allocatedAmount: 10000,
      committedAmount: 2500,
      spentAmount: 1500,
    });
    expect(budget.remainingAmount).toBe(6000);
    expect(budget.utilizationPercent).toBe(40);

    expect(classifyNineBox(3, 3).key).toBe('star');
    expect(classifyNineBox(1, 1).key).toBe('risk');

    expect(validateEvidenceUpload('certificado.pdf', 1024).valid).toBe(true);
    expect(validateEvidenceUpload('malware.exe', 1024).valid).toBe(false);
    expect(
      validateEvidenceUpload('grande.pdf', MAX_EVIDENCE_SIZE_BYTES + 1).valid,
    ).toBe(false);
    expect(sanitizeFileName('../../Meu Certificado!.pdf')).toBe(
      'Meu_Certificado_.pdf',
    );

    const items = materializeTemplateItems(
      {
        objectives: [
          {
            title: 'Objetivo A',
            competency: 'SRE',
            competencyId: 1,
            category: 'technical',
            successIndicator: 'SLO definido',
            priority: 'high',
            actions: [
              {
                title: 'Ação 1',
                description: '',
                model702010: '70_experience',
                dueOffsetDays: 10,
                estimatedCost: 500,
              },
            ],
          },
        ],
      },
      '2026-06-01',
    );
    expect(items[0]?.actions[0]?.dueDate).toBe('2026-06-11');
  });
});

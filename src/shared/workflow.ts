import type {
  Model702010Breakdown,
  PdiObjectiveWithActions,
  PdiStatus,
  PersonaRole,
} from './types.js';

export type WorkflowTransitionCommand = 'submit' | 'approve' | 'return' | 'reopen';

export function isPdiLockedForEditing(status: PdiStatus): boolean {
  return status === 'submitted';
}

export function canTransitionPdi(
  currentStatus: PdiStatus,
  command: WorkflowTransitionCommand,
  actorRole: PersonaRole,
): { allowed: boolean; targetStatus: PdiStatus | null; reason?: string } {
  switch (command) {
    case 'submit': {
      if (actorRole !== 'employee' && actorRole !== 'hr') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Apenas o colaborador ou o RH pode enviar o PDI para validação.',
        };
      }
      if (currentStatus !== 'draft' && currentStatus !== 'returned') {
        return {
          allowed: false,
          targetStatus: null,
          reason:
            'Somente PDIs em rascunho ou devolvidos para ajustes podem ser enviados para validação.',
        };
      }
      return { allowed: true, targetStatus: 'submitted' };
    }

    case 'approve': {
      if (actorRole !== 'manager' && actorRole !== 'hr') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Apenas o gestor ou o RH pode aprovar um PDI.',
        };
      }
      if (currentStatus !== 'submitted') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Somente PDIs aguardando validação podem ser aprovados.',
        };
      }
      return { allowed: true, targetStatus: 'active' };
    }

    case 'return': {
      if (actorRole !== 'manager' && actorRole !== 'hr') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Apenas o gestor ou o RH pode devolver um PDI para ajustes.',
        };
      }
      if (currentStatus !== 'submitted') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Somente PDIs aguardando validação podem ser devolvidos.',
        };
      }
      return { allowed: true, targetStatus: 'returned' };
    }

    case 'reopen': {
      if (actorRole !== 'hr') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'Apenas o RH pode reabrir um PDI para edição em rascunho.',
        };
      }
      if (currentStatus === 'draft') {
        return {
          allowed: false,
          targetStatus: null,
          reason: 'O PDI já está em rascunho.',
        };
      }
      return { allowed: true, targetStatus: 'draft' };
    }
  }
}

export interface SubmitValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateBeforeSubmit(
  objectives: ReadonlyArray<Pick<PdiObjectiveWithActions, 'title' | 'actions'>>,
  model702010: Model702010Breakdown,
): SubmitValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (objectives.length === 0) {
    errors.push('Cadastre ao menos um objetivo de desenvolvimento antes de enviar o PDI.');
  }

  for (const objective of objectives) {
    if (objective.actions.length === 0) {
      errors.push(
        `O objetivo "${objective.title}" precisa ter ao menos uma ação cadastrada.`,
      );
    }
  }

  if (model702010.totalActions > 0 && !model702010.isBalanced) {
    warnings.push(
      `Aviso 70-20-10: ${model702010.balanceNote} (o envio continua permitido).`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

import type { DepartmentBudgetSummary } from './learningTypes.js';

export function calculateDepartmentBudgetSummary(params: {
  department: string;
  cycleId: number;
  cycleName: string;
  allocatedAmount: number;
  committedAmount: number;
  spentAmount: number;
}): DepartmentBudgetSummary {
  const totalUsed = params.committedAmount + params.spentAmount;
  const remainingAmount = Number((params.allocatedAmount - totalUsed).toFixed(2));
  const utilizationPercent =
    params.allocatedAmount <= 0
      ? totalUsed > 0
        ? 100
        : 0
      : Math.round((totalUsed / params.allocatedAmount) * 100);

  return {
    department: params.department,
    cycleId: params.cycleId,
    cycleName: params.cycleName,
    allocatedAmount: Number(params.allocatedAmount.toFixed(2)),
    committedAmount: Number(params.committedAmount.toFixed(2)),
    spentAmount: Number(params.spentAmount.toFixed(2)),
    remainingAmount,
    utilizationPercent,
  };
}

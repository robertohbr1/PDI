import type {
  CreateActionInput,
  CreateCheckinInput,
  CreateCycleInput,
  CreateEmployeeInput,
  CreateObjectiveInput,
  CreatePdiInput,
  UpdateActionInput,
  UpdateCycleInput,
  UpdateEmployeeInput,
  UpdateObjectiveInput,
  UpdatePdiInput,
} from '../../shared/schemas.js';
import type {
  Cycle,
  DashboardData,
  Employee,
  PdiAction,
  PdiCheckin,
  PdiDetail,
  PdiObjectiveWithActions,
  PdiPlanType,
  PdiStatus,
  PdiSummary,
} from '../../shared/types.js';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      parsed.error &&
      typeof parsed.error === 'object'
    ) {
      const errObj = parsed.error as {
        message?: string;
        details?: Array<{ path: string; message: string }>;
      };
      throw new ApiError(
        response.status,
        errObj.message ?? `Erro na requisição (${response.status})`,
        errObj.details,
      );
    }
    throw new ApiError(response.status, `Erro na requisição (${response.status})`);
  }

  return parsed as T;
}

export function toQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== false) {
      sp.set(key, String(value));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const apiClient = {
  getDashboard(filters: {
    cycleId?: number;
    department?: string;
    employeeId?: number;
    managerName?: string;
  }): Promise<DashboardData> {
    return requestJson<DashboardData>(
      `/api/dashboard${toQueryString({
        cycleId: filters.cycleId,
        department: filters.department,
        employeeId: filters.employeeId,
        managerName: filters.managerName,
      })}`,
    );
  },

  listEmployees(filters?: {
    search?: string;
    department?: string;
    activeOnly?: boolean;
  }): Promise<Employee[]> {
    return requestJson<Employee[]>(
      `/api/employees${toQueryString({
        search: filters?.search,
        department: filters?.department,
        activeOnly: filters?.activeOnly,
      })}`,
    );
  },

  createEmployee(input: CreateEmployeeInput): Promise<Employee> {
    return requestJson<Employee>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateEmployee(id: number, input: UpdateEmployeeInput): Promise<Employee> {
    return requestJson<Employee>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteEmployee(id: number): Promise<void> {
    return requestJson<void>(`/api/employees/${id}`, {
      method: 'DELETE',
    });
  },

  listCycles(): Promise<Cycle[]> {
    return requestJson<Cycle[]>('/api/cycles');
  },

  createCycle(input: CreateCycleInput): Promise<Cycle> {
    return requestJson<Cycle>('/api/cycles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCycle(id: number, input: UpdateCycleInput): Promise<Cycle> {
    return requestJson<Cycle>(`/api/cycles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteCycle(id: number): Promise<void> {
    return requestJson<void>(`/api/cycles/${id}`, {
      method: 'DELETE',
    });
  },

  listPdis(filters?: {
    search?: string;
    cycleId?: number;
    department?: string;
    status?: PdiStatus;
    planType?: PdiPlanType;
    excludePip?: boolean;
    overdueOnly?: boolean;
    employeeId?: number;
    managerName?: string;
  }): Promise<PdiSummary[]> {
    return requestJson<PdiSummary[]>(
      `/api/pdis${toQueryString({
        search: filters?.search,
        cycleId: filters?.cycleId,
        department: filters?.department,
        status: filters?.status,
        planType: filters?.planType,
        excludePip: filters?.excludePip ? 'true' : undefined,
        overdueOnly: filters?.overdueOnly,
        employeeId: filters?.employeeId,
        managerName: filters?.managerName,
      })}`,
    );
  },

  getPdiDetail(id: number): Promise<PdiDetail> {
    return requestJson<PdiDetail>(`/api/pdis/${id}`);
  },

  createPdi(input: CreatePdiInput): Promise<PdiDetail> {
    return requestJson<PdiDetail>('/api/pdis', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updatePdi(id: number, input: UpdatePdiInput): Promise<PdiDetail> {
    return requestJson<PdiDetail>(`/api/pdis/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deletePdi(id: number): Promise<void> {
    return requestJson<void>(`/api/pdis/${id}`, {
      method: 'DELETE',
    });
  },

  createObjective(pdiId: number, input: CreateObjectiveInput): Promise<PdiObjectiveWithActions> {
    return requestJson<PdiObjectiveWithActions>(`/api/pdis/${pdiId}/objectives`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateObjective(id: number, input: UpdateObjectiveInput): Promise<PdiObjectiveWithActions> {
    return requestJson<PdiObjectiveWithActions>(`/api/objectives/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  deleteObjective(id: number): Promise<void> {
    return requestJson<void>(`/api/objectives/${id}`, {
      method: 'DELETE',
    });
  },

  createAction(objectiveId: number, input: CreateActionInput): Promise<PdiAction> {
    return requestJson<PdiAction>(`/api/objectives/${objectiveId}/actions`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateAction(id: number, input: UpdateActionInput): Promise<PdiAction> {
    return requestJson<PdiAction>(`/api/actions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteAction(id: number): Promise<void> {
    return requestJson<void>(`/api/actions/${id}`, {
      method: 'DELETE',
    });
  },

  createCheckin(pdiId: number, input: CreateCheckinInput): Promise<PdiCheckin> {
    return requestJson<PdiCheckin>(`/api/pdis/${pdiId}/checkins`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteCheckin(id: number): Promise<void> {
    return requestJson<void>(`/api/checkins/${id}`, {
      method: 'DELETE',
    });
  },

  getPortfolioCsvUrl(filters?: {
    search?: string;
    cycleId?: number;
    department?: string;
    status?: PdiStatus;
    overdueOnly?: boolean;
  }): string {
    return `/api/export/pdis.csv${toQueryString({
      search: filters?.search,
      cycleId: filters?.cycleId,
      department: filters?.department,
      status: filters?.status,
      overdueOnly: filters?.overdueOnly,
    })}`;
  },

  getPdiCsvUrl(id: number): string {
    return `/api/pdis/${id}/export/csv`;
  },
};

export function formatDateBr(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '—';
  }
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) {
    return isoDate;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

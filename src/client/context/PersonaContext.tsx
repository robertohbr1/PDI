import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Employee, PersonaRole } from '../../shared/types.js';
import { apiClient } from '../api/client.js';

export interface ActivePersona {
  role: PersonaRole;
  employeeId?: number;
  managerName?: string;
  actorName: string;
}

interface PersonaContextValue {
  persona: ActivePersona;
  employees: Employee[];
  managers: string[];
  setRoleAsHr: () => void;
  setRoleAsEmployee: (employee: Employee) => void;
  setRoleAsManager: (managerName: string) => void;
  reloadEmployees: () => Promise<void>;
}

const STORAGE_KEY = 'pdi_hub_active_persona_v2';

const DEFAULT_PERSONA: ActivePersona = {
  role: 'hr',
  actorName: 'RH / People',
};

const PersonaContext = createContext<PersonaContextValue | null>(null);

function loadStoredPersona(): ActivePersona {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSONA;
    const parsed = JSON.parse(raw) as Partial<ActivePersona>;
    if (
      parsed.role === 'employee' ||
      parsed.role === 'manager' ||
      parsed.role === 'hr'
    ) {
      return {
        role: parsed.role,
        employeeId: parsed.employeeId,
        managerName: parsed.managerName,
        actorName: parsed.actorName || 'RH / People',
      };
    }
    return DEFAULT_PERSONA;
  } catch {
    return DEFAULT_PERSONA;
  }
}

export function PersonaProvider({ children }: { children: ReactNode }) {
  const [persona, setPersona] = useState<ActivePersona>(loadStoredPersona);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const reloadEmployees = useCallback(async () => {
    try {
      const list = await apiClient.listEmployees();
      setEmployees(list);
    } catch {
      // Silencioso no bootstrap inicial; telas exibem erro próprio se houver falha de rede.
    }
  }, []);

  useEffect(() => {
    void reloadEmployees();
  }, [reloadEmployees]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persona));
    } catch {
      // Ignora indisponibilidade de storage.
    }
  }, [persona]);

  const managers = useMemo(() => {
    return Array.from(
      new Set(employees.map((e) => e.managerName).filter(Boolean)),
    ).sort();
  }, [employees]);

  const setRoleAsHr = useCallback(() => {
    setPersona({ role: 'hr', actorName: 'RH / People' });
  }, []);

  const setRoleAsEmployee = useCallback((employee: Employee) => {
    setPersona({
      role: 'employee',
      employeeId: employee.id,
      actorName: employee.name,
    });
  }, []);

  const setRoleAsManager = useCallback((managerName: string) => {
    setPersona({
      role: 'manager',
      managerName,
      actorName: managerName,
    });
  }, []);

  const value = useMemo(
    () => ({
      persona,
      employees,
      managers,
      setRoleAsHr,
      setRoleAsEmployee,
      setRoleAsManager,
      reloadEmployees,
    }),
    [
      persona,
      employees,
      managers,
      setRoleAsHr,
      setRoleAsEmployee,
      setRoleAsManager,
      reloadEmployees,
    ],
  );

  return (
    <PersonaContext.Provider value={value}>{children}</PersonaContext.Provider>
  );
}

export function usePersona(): PersonaContextValue {
  const ctx = useContext(PersonaContext);
  if (!ctx) {
    throw new Error('usePersona deve ser usado dentro de PersonaProvider');
  }
  return ctx;
}

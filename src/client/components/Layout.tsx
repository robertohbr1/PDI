import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarRange,
  ClipboardList,
  Compass,
  CopyCheck,
  Eye,
  GitBranch,
  Grid3X3,
  Handshake,
  History,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquareHeart,
  Plug,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { PersonaRole } from '../../shared/types.js';
import { usePersona } from '../context/PersonaContext.js';
import { NotificationBell } from './NotificationBell.js';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: PersonaRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Acompanhamento',
    items: [
      {
        to: '/',
        label: 'Início / Minha Jornada',
        icon: LayoutDashboard,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/pdis',
        label: 'PDIs',
        icon: ClipboardList,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/pdis/novo-wizard',
        label: 'Criar meu PDI (Wizard)',
        icon: Wand2,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/1-on-1',
        label: '1:1 Colaborativo',
        icon: Calendar,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/diario-pulso',
        label: 'Diário & Pulso',
        icon: Activity,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/mentoria',
        label: 'Mentoria (20%)',
        icon: Handshake,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/estrategia-feedback',
        label: 'Feedback 180° & OKRs',
        icon: MessageSquareHeart,
        roles: ['employee', 'manager', 'hr'],
      },
    ],
  },
  {
    title: 'Talentos & Carreira',
    items: [
      {
        to: '/oportunidades',
        label: 'Oportunidades 70%',
        icon: Briefcase,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/mural-reconhecimento',
        label: 'Mural de Kudos',
        icon: Award,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/competencias',
        label: 'Competências & Carreira',
        icon: Award,
        roles: ['manager', 'hr'],
      },
      {
        to: '/carreira',
        label: 'Simulador de Carreira',
        icon: Compass,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/mapa-lacunas',
        label: 'Mapa de Lacunas',
        icon: Grid3X3,
        roles: ['manager', 'hr'],
      },
      {
        to: '/desempenho',
        label: 'Desempenho & 9-Box',
        icon: BarChart3,
        roles: ['manager', 'hr'],
      },
      {
        to: '/sucessao',
        label: 'Sucessão',
        icon: GitBranch,
        roles: ['hr'],
      },
    ],
  },
  {
    title: 'Aprendizagem',
    items: [
      {
        to: '/treinamentos',
        label: 'Treinamentos & Orçamento',
        icon: BookOpen,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/compliance',
        label: 'Compliance & Certificações',
        icon: ShieldCheck,
        roles: ['employee', 'manager', 'hr'],
      },
    ],
  },
  {
    title: 'Gestão',
    items: [
      {
        to: '/templates',
        label: 'Templates de PDI',
        icon: CopyCheck,
        roles: ['employee', 'manager', 'hr'],
      },
      {
        to: '/auditoria-operacoes',
        label: 'Operações em Lote & Auditoria',
        icon: History,
        roles: ['hr', 'manager'],
      },
      {
        to: '/integracoes',
        label: 'Integrações & IA',
        icon: Plug,
        roles: ['hr', 'manager'],
      },
      {
        to: '/relatorios',
        label: 'Relatórios Executivos',
        icon: BarChart3,
        roles: ['manager', 'hr'],
      },
      {
        to: '/caixa-saida',
        label: 'Caixa de Saída (E-mails)',
        icon: Mail,
        roles: ['hr', 'manager'],
      },
      {
        to: '/colaboradores',
        label: 'Colaboradores',
        icon: Users,
        roles: ['manager', 'hr'],
      },
      {
        to: '/ciclos',
        label: 'Ciclos',
        icon: CalendarRange,
        roles: ['hr'],
      },
    ],
  },
];

export function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    persona,
    employees,
    managers,
    setRoleAsHr,
    setRoleAsEmployee,
    setRoleAsManager,
  } = usePersona();

  const personaSelectValue =
    persona.role === 'hr'
      ? 'hr'
      : persona.role === 'employee'
        ? `emp:${persona.employeeId ?? ''}`
        : `mgr:${persona.managerName ?? ''}`;

  function handlePersonaChange(rawValue: string) {
    if (rawValue === 'hr') {
      setRoleAsHr();
      return;
    }
    if (rawValue.startsWith('emp:')) {
      const id = Number(rawValue.slice(4));
      const found = employees.find((e) => e.id === id);
      if (found) setRoleAsEmployee(found);
      return;
    }
    if (rawValue.startsWith('mgr:')) {
      const mgrName = rawValue.slice(4);
      if (mgrName) setRoleAsManager(mgrName);
    }
  }

  const renderLinks = (onNavigate?: () => void) => (
    <nav className="space-y-5 px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter((item) =>
          item.roles.includes(persona.role),
        );
        if (persona.role === 'employee' && persona.employeeId && group.title === 'Acompanhamento') {
          visibleItems.push({
            to: `/colaboradores/${persona.employeeId}`,
            label: 'Meu Perfil & Competências',
            icon: ShieldCheck,
            roles: ['employee'],
          });
        }
        if (visibleItems.length === 0) return null;

        return (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {item.to === '/'
                        ? persona.role === 'employee'
                          ? 'Minha Jornada'
                          : 'Dashboard'
                        : item.label}
                    </span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Barra superior mobile */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">PDI Hub</p>
            <p className="text-xs text-slate-500">Desenvolvimento Individual</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Abrir menu"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Drawer mobile */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">PDI Hub</p>
                  <p className="text-xs text-slate-500">Gestão de Talentos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderLinks(() => setMobileOpen(false))}
          </aside>
        </div>
      ) : null}

      <div className="flex">
        {/* Sidebar desktop */}
        <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
          <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-slate-900">PDI Hub</p>
              <p className="text-xs text-slate-500">Gestão de Talentos & 70-20-10</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">{renderLinks()}</div>

          <div className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            <p className="font-medium text-slate-700">Protótipo Corporativo</p>
            <p className="mt-0.5">Use o seletor no topo para simular cada perfil.</p>
          </div>
        </aside>

        {/* Conteúdo principal */}
        <div className="w-full lg:pl-64">
          {/* Barra superior de simulação de visão */}
          <div className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-xs sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <Eye className="h-4 w-4 text-indigo-600" />
                <span className="font-semibold text-slate-800">Visão simulada:</span>
                <select
                  value={personaSelectValue}
                  onChange={(e) => handlePersonaChange(e.target.value)}
                  aria-label="Selecionar visão simulada"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="hr">RH / People (Visão Completa)</option>
                  {employees.length > 0 ? (
                    <optgroup label="Colaborador (Cria e edita o próprio PDI)">
                      {employees.map((emp) => (
                        <option key={emp.id} value={`emp:${emp.id}`}>
                          Colaborador: {emp.name} ({emp.department})
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {managers.length > 0 ? (
                    <optgroup label="Gestor (Valida e acompanha sua equipe)">
                      {managers.map((mgr) => (
                        <option key={mgr} value={`mgr:${mgr}`}>
                          Gestor: {mgr}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              </div>

              <div className="hidden items-center gap-3 lg:flex">
                <NotificationBell />
              </div>
            </div>
          </div>

          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

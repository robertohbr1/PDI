import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.js';
import { PersonaProvider, usePersona } from './context/PersonaContext.js';
import { CareerPathPage } from './pages/CareerPathPage.js';
import { CompetenciesPage } from './pages/CompetenciesPage.js';
import { CompliancePage } from './pages/CompliancePage.js';
import { CyclesPage } from './pages/CyclesPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage.js';
import { EmployeesPage } from './pages/EmployeesPage.js';
import { GapMapPage } from './pages/GapMapPage.js';
import { GovernanceAuditPage } from './pages/GovernanceAuditPage.js';
import { IntegrationsPage } from './pages/IntegrationsPage.js';
import { JournalPulsePage } from './pages/JournalPulsePage.js';
import { MarketplacePage } from './pages/MarketplacePage.js';
import { MentorshipPage } from './pages/MentorshipPage.js';
import { MyJourneyPage } from './pages/MyJourneyPage.js';
import { OkrsFeedbackPage } from './pages/OkrsFeedbackPage.js';
import { OneOnOnePage } from './pages/OneOnOnePage.js';
import { OutboxPage } from './pages/OutboxPage.js';
import { PdiDetailPage } from './pages/PdiDetailPage.js';
import { PdiWizardPage } from './pages/PdiWizardPage.js';
import { PdisPage } from './pages/PdisPage.js';
import { PerformancePage } from './pages/PerformancePage.js';
import { RecognitionWallPage } from './pages/RecognitionWallPage.js';
import { ReportsPage } from './pages/ReportsPage.js';
import { SuccessionPage } from './pages/SuccessionPage.js';
import { TemplatesPage } from './pages/TemplatesPage.js';
import { TrainingsPage } from './pages/TrainingsPage.js';

function HomeRoute() {
  const { persona } = usePersona();
  return persona.role === 'employee' ? <MyJourneyPage /> : <DashboardPage />;
}

export function App() {
  return (
    <BrowserRouter>
      <PersonaProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/pdis" element={<PdisPage />} />
            <Route path="/pdis/novo-wizard" element={<PdiWizardPage />} />
            <Route path="/pdis/:id" element={<PdiDetailPage />} />
            <Route path="/1-on-1" element={<OneOnOnePage />} />
            <Route path="/diario-pulso" element={<JournalPulsePage />} />
            <Route path="/oportunidades" element={<MarketplacePage />} />
            <Route path="/mural-reconhecimento" element={<RecognitionWallPage />} />
            <Route path="/integracoes" element={<IntegrationsPage />} />
            <Route path="/colaboradores" element={<EmployeesPage />} />
            <Route path="/colaboradores/:id" element={<EmployeeProfilePage />} />
            <Route path="/ciclos" element={<CyclesPage />} />
            <Route path="/competencias" element={<CompetenciesPage />} />
            <Route path="/carreira" element={<CareerPathPage />} />
            <Route path="/estrategia-feedback" element={<OkrsFeedbackPage />} />
            <Route path="/mapa-lacunas" element={<GapMapPage />} />
            <Route path="/desempenho" element={<PerformancePage />} />
            <Route path="/sucessao" element={<SuccessionPage />} />
            <Route path="/treinamentos" element={<TrainingsPage />} />
            <Route path="/compliance" element={<CompliancePage />} />
            <Route path="/mentoria" element={<MentorshipPage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route path="/auditoria-operacoes" element={<GovernanceAuditPage />} />
            <Route path="/relatorios" element={<ReportsPage />} />
            <Route path="/caixa-saida" element={<OutboxPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </PersonaProvider>
    </BrowserRouter>
  );
}

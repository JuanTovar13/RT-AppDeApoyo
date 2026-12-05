import type { ReactNode } from 'react';
import { HashRouter, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { StoreProvider, useStore } from './store';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Reports } from './pages/Reports';
import { ReportForm } from './pages/ReportForm';
import { CreateQuote } from './pages/CreateQuote';
import { Quotes } from './pages/Quotes';
import { QuoteEditor } from './pages/QuoteEditor';
import { Catalog } from './pages/Catalog';
import { SettingsPage } from './pages/SettingsPage';
import { Login, PendingApproval } from './pages/Login';

/** Fuerza a recrear el formulario cuando cambia el id en la URL */
function Keyed({ children }: { children: (id: string) => ReactNode }) {
  const { id = 'nuevo' } = useParams();
  return <>{children(id)}</>;
}

const Splash = ({ text = 'Cargando…' }: { text?: string }) => <div className="splash">{text}</div>;

function AppRoutes() {
  const { ready, isOffice } = useStore();
  if (!ready) return <Splash text="Cargando datos…" />;

  const reportRoutes = (
    <>
      <Route path="informes" element={<Reports />} />
      <Route path="informes/nuevo" element={<ReportForm key="nuevo" />} />
      <Route path="informes/:id" element={<Keyed>{(id) => <ReportForm key={id} />}</Keyed>} />
    </>
  );

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          {isOffice ? (
            <>
              <Route index element={<Dashboard />} />
              {reportRoutes}
              <Route path="informes/:id/cotizar" element={<CreateQuote />} />
              <Route path="cotizaciones" element={<Quotes />} />
              <Route path="cotizaciones/:id" element={<Keyed>{(id) => <QuoteEditor key={id} />}</Keyed>} />
              <Route path="catalogo" element={<Catalog />} />
              <Route path="configuracion" element={<SettingsPage />} />
              <Route path="*" element={<Dashboard />} />
            </>
          ) : (
            <>
              <Route index element={<Reports />} />
              {reportRoutes}
              <Route path="*" element={<Reports />} />
            </>
          )}
        </Route>
      </Routes>
    </HashRouter>
  );
}

function Gate() {
  const { status } = useAuth();
  if (status === 'loading') return <Splash />;
  if (status === 'signedOut') return <Login />;
  if (status === 'pending') return <PendingApproval />;
  return (
    <StoreProvider>
      <AppRoutes />
    </StoreProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

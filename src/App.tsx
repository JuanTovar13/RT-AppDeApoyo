import { useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { StoreProvider, useStore } from './store';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Quotes } from './pages/Quotes';
import { QuoteEditor } from './pages/QuoteEditor';
import { Catalog } from './pages/Catalog';
import { SettingsPage } from './pages/SettingsPage';
import { Login, PendingApproval } from './pages/Login';
import { PublicRequest } from './pages/PublicRequest';
import { SurveyPage } from './pages/SurveyPage';
import { Tickets } from './pages/Tickets';
import { TicketEditor } from './pages/TicketEditor';
import { Agenda } from './pages/Agenda';
import { Orders } from './pages/Orders';
import { OrderForm } from './pages/OrderForm';

/** Fuerza a recrear el formulario cuando cambia el id en la URL */
function Keyed({ children }: { children: (id: string) => ReactNode }) {
  const { id = 'nuevo' } = useParams();
  return <>{children(id)}</>;
}

/** La orden nueva de una visita lleva el ticket en la URL (?ticket=…): cambia la clave para recrear el formulario. */
function OrderRoute() {
  const { id = 'nueva' } = useParams();
  const [params] = useSearchParams();
  return <OrderForm key={id + (params.get('ticket') ?? '')} id={id} />;
}

const Splash = ({ text = 'Cargando…' }: { text?: string }) => <div className="splash">{text}</div>;

function AppRoutes() {
  const { ready, isOffice } = useStore();
  if (!ready) return <Splash text="Cargando datos…" />;

  const orderRoutes = (
    <>
      <Route path="ordenes" element={<Orders />} />
      <Route path="ordenes/:id" element={<OrderRoute />} />
    </>
  );

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          {isOffice ? (
            <>
              <Route index element={<Dashboard />} />
              {orderRoutes}
              <Route path="tickets" element={<Tickets />} />
              <Route path="tickets/:id" element={<Keyed>{(id) => <TicketEditor key={id} id={id} />}</Keyed>} />
              <Route path="agenda" element={<Agenda />} />
              <Route path="cotizaciones" element={<Quotes />} />
              <Route path="cotizaciones/:id" element={<Keyed>{(id) => <QuoteEditor key={id} />}</Keyed>} />
              <Route path="catalogo" element={<Catalog />} />
              <Route path="configuracion" element={<SettingsPage />} />
              <Route path="*" element={<Dashboard />} />
            </>
          ) : (
            <>
              <Route index element={<Agenda />} />
              {orderRoutes}
              <Route path="*" element={<Agenda />} />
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

/** El formulario de solicitudes y la encuesta de satisfacción son públicos: no pasan por el inicio de sesión. */
const publicPage = () => (location.hash.startsWith('#/solicitud') ? 'solicitud' : location.hash.startsWith('#/encuesta/') ? 'encuesta' : null);

export function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const h = () => setHash(location.hash);
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  const pub = publicPage();
  if (pub === 'solicitud') return <PublicRequest />;
  if (pub === 'encuesta') return <SurveyPage key={hash} />;
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

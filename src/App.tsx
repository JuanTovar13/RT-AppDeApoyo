import type { ReactNode } from 'react';
import { HashRouter, Route, Routes, useParams } from 'react-router-dom';
import { StoreProvider } from './store';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Reports } from './pages/Reports';
import { ReportForm } from './pages/ReportForm';
import { CreateQuote } from './pages/CreateQuote';
import { Quotes } from './pages/Quotes';
import { QuoteEditor } from './pages/QuoteEditor';
import { Catalog } from './pages/Catalog';
import { SettingsPage } from './pages/SettingsPage';

/** Fuerza a recrear el formulario cuando cambia el id en la URL */
function Keyed({ children }: { children: (id: string) => ReactNode }) {
  const { id = 'nuevo' } = useParams();
  return <>{children(id)}</>;
}

export function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="informes" element={<Reports />} />
            <Route path="informes/nuevo" element={<ReportForm key="nuevo" />} />
            <Route path="informes/:id" element={<Keyed>{(id) => <ReportForm key={id} />}</Keyed>} />
            <Route path="informes/:id/cotizar" element={<CreateQuote />} />
            <Route path="cotizaciones" element={<Quotes />} />
            <Route path="cotizaciones/:id" element={<Keyed>{(id) => <QuoteEditor key={id} />}</Keyed>} />
            <Route path="catalogo" element={<Catalog />} />
            <Route path="configuracion" element={<SettingsPage />} />
            <Route path="*" element={<Dashboard />} />
          </Route>
        </Routes>
      </HashRouter>
    </StoreProvider>
  );
}

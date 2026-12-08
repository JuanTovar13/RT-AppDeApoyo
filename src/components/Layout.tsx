import { NavLink, Outlet } from 'react-router-dom';
import logo from '../assets/logo.png';
import { useAuth } from '../auth';
import { useStore } from '../store';
import { forgetPushDevice } from '../utils/push';
import { CalendarDays, CircleDollarSign, ClipboardList, House, Package, Settings, Ticket } from 'lucide-react';

const officeLinks = [
  { to: '/', label: 'Inicio', short: 'Inicio', icon: House, end: true },
  { to: '/tickets', label: 'Tickets de servicio', short: 'Tickets', icon: Ticket },
  { to: '/agenda', label: 'Mi agenda', short: 'Agenda', icon: CalendarDays },
  { to: '/ordenes', label: 'Órdenes de servicio', short: 'Órdenes', icon: ClipboardList },
  { to: '/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: CircleDollarSign },
  { to: '/catalogo', label: 'Catálogo de precios', short: 'Catálogo', icon: Package },
  { to: '/configuracion', label: 'Configuración', short: 'Ajustes', icon: Settings },
];

const techLinks = [
  { to: '/', label: 'Mi agenda', short: 'Agenda', icon: CalendarDays, end: true },
  { to: '/ordenes', label: 'Órdenes de servicio', short: 'Órdenes', icon: ClipboardList },
];

export function Layout() {
  const { signOut } = useAuth();
  const { isOffice, profile, tickets, orders } = useStore();
  // contador en el menú: solicitudes por asignar (oficina) y visitas pendientes de quien entró
  const mine = tickets.filter((t) => t.assignedTo.includes(profile.uid) && ['asignado', 'en_camino', 'en_sitio'].includes(t.status)).length;
  // «Mi agenda» en la oficina solo para quien hace visitas (o aún tiene alguna asignada)
  const links = isOffice ? officeLinks.filter((l) => l.to !== '/agenda' || profile.fieldWork || mine > 0) : techLinks;
  const badges: Record<string, number> = {
    '/tickets': tickets.filter((t) => t.status === 'nuevo').length,
    [isOffice ? '/agenda' : '/']: mine,
    // oficina: órdenes por revisar o que piden cotización; técnico: las suyas que aún no ha terminado
    '/ordenes': orders.filter((o) =>
      isOffice ? o.status === 'entregada' || (o.status === 'firmada' && o.needsQuote && !o.quoteId) : o.status === 'borrador',
    ).length,
  };
  // este celular deja de recibir los avisos de quien sale
  const out = () => confirm('¿Cerrar sesión?') && forgetPushDevice().then(signOut);

  return (
    <div className="app">
      {/* Barra superior compacta: solo en celular */}
      <header className="topbar">
        <img src={logo} alt="" />
        <div>
          <strong>RT Link</strong>
          <span>{profile.name}</span>
        </div>
        <button className="btn ghost sm topbar-out" onClick={out} title="Cerrar sesión">
          Salir
        </button>
      </header>

      <aside className="sidebar">
        <div className="brand">
          <img src={logo} alt="RT Soluciones de Ingeniería" />
        </div>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <l.icon className="icon" aria-hidden />
              <span className="label-full">{l.label}</span>
              <span className="label-short">{l.short}</span>
              {badges[l.to] > 0 && <span className="nav-badge">{badges[l.to]}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-user" title={profile.email}>
            {profile.name} · {isOffice ? 'Oficina' : 'Técnico'}
          </div>
          <button className="btn sm" onClick={out}>
            Cerrar sesión
          </button>
          <div style={{ marginTop: 8 }}>RT Link · v0.4</div>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

import { NavLink, Outlet } from 'react-router-dom';
import logo from '../assets/logo.png';
import { useAuth } from '../auth';
import { useStore } from '../store';

const officeLinks = [
  { to: '/', label: 'Inicio', short: 'Inicio', icon: '⌂', end: true },
  { to: '/tickets', label: 'Tickets de servicio', short: 'Tickets', icon: '🎫' },
  { to: '/agenda', label: 'Mi agenda', short: 'Agenda', icon: '🗓' },
  { to: '/ordenes', label: 'Órdenes de servicio', short: 'Órdenes', icon: '🧾' },
  { to: '/informes', label: 'Informes de campo', short: 'Informes', icon: '📋' },
  { to: '/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: '💲' },
  { to: '/catalogo', label: 'Catálogo de precios', short: 'Catálogo', icon: '📦' },
  { to: '/configuracion', label: 'Configuración', short: 'Ajustes', icon: '⚙' },
];

const techLinks = [
  { to: '/', label: 'Mi agenda', short: 'Agenda', icon: '🗓', end: true },
  { to: '/ordenes', label: 'Órdenes de servicio', short: 'Órdenes', icon: '🧾' },
  { to: '/informes', label: 'Informes de campo', short: 'Informes', icon: '📋' },
];

export function Layout() {
  const { signOut } = useAuth();
  const { isOffice, profile, tickets, orders } = useStore();
  const links = isOffice ? officeLinks : techLinks;
  // contador en el menú: solicitudes por asignar (oficina) y visitas pendientes de quien entró
  const mine = tickets.filter((t) => t.assignedTo.includes(profile.uid) && ['asignado', 'en_camino', 'en_sitio'].includes(t.status)).length;
  const badges: Record<string, number> = {
    '/tickets': tickets.filter((t) => t.status === 'nuevo').length,
    [isOffice ? '/agenda' : '/']: mine,
    // oficina: órdenes que piden cotización; técnico: las suyas que no han salido por correo
    '/ordenes': orders.filter((o) => o.status === 'firmada' && (isOffice ? o.needsQuote && !o.quoteId : !o.mailedAt)).length,
  };
  const out = () => confirm('¿Cerrar sesión?') && signOut();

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
              <span className="icon">{l.icon}</span>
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

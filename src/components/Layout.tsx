import { NavLink, Outlet } from 'react-router-dom';
import logo from '../assets/logo.png';
import { useAuth } from '../auth';
import { useStore } from '../store';

const officeLinks = [
  { to: '/', label: 'Inicio', short: 'Inicio', icon: '⌂', end: true },
  { to: '/informes', label: 'Informes de campo', short: 'Informes', icon: '📋' },
  { to: '/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: '💲' },
  { to: '/catalogo', label: 'Catálogo de precios', short: 'Catálogo', icon: '📦' },
  { to: '/configuracion', label: 'Configuración', short: 'Ajustes', icon: '⚙' },
];

const techLinks = [
  { to: '/', label: 'Mis informes', short: 'Informes', icon: '📋', end: true },
  { to: '/informes/nuevo', label: 'Nuevo informe', short: 'Nuevo', icon: '＋' },
];

export function Layout() {
  const { signOut } = useAuth();
  const { isOffice, profile } = useStore();
  const links = isOffice ? officeLinks : techLinks;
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
          <div style={{ marginTop: 8 }}>RT Link · v0.2</div>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

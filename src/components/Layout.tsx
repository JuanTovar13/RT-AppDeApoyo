import { NavLink, Outlet } from 'react-router-dom';
import logo from '../assets/logo.png';

const links = [
  { to: '/', label: 'Inicio', icon: '⌂', end: true },
  { to: '/informes', label: 'Informes de campo', icon: '📋' },
  { to: '/cotizaciones', label: 'Cotizaciones', icon: '💲' },
  { to: '/catalogo', label: 'Catálogo de precios', icon: '📦' },
  { to: '/configuracion', label: 'Configuración', icon: '⚙' },
];

export function Layout() {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src={logo} alt="RT Soluciones de Ingeniería" />
        </div>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <span className="icon">{l.icon}</span>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">App de apoyo · v0.1</div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

import { NavLink, Outlet } from 'react-router-dom';
import logo from '../assets/logo.png';

const links = [
  { to: '/', label: 'Inicio', short: 'Inicio', icon: '⌂', end: true },
  { to: '/informes', label: 'Informes de campo', short: 'Informes', icon: '📋' },
  { to: '/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: '💲' },
  { to: '/catalogo', label: 'Catálogo de precios', short: 'Catálogo', icon: '📦' },
  { to: '/configuracion', label: 'Configuración', short: 'Ajustes', icon: '⚙' },
];

export function Layout() {
  return (
    <div className="app">
      {/* Barra superior compacta: solo en celular */}
      <header className="topbar">
        <img src={logo} alt="" />
        <div>
          <strong>RT Soluciones de Ingeniería</strong>
          <span>App de apoyo</span>
        </div>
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
        <div className="sidebar-foot">App de apoyo · v0.1</div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

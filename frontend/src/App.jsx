import { useState } from 'react';
import PlanDeCuentas from './pages/PlanDeCuentas.jsx';
import Ejercicios from './pages/Ejercicios.jsx';
import LibroDiario from './pages/LibroDiario.jsx';
import Saldos from './pages/Saldos.jsx';

const TABS = [
  { id: 'cuentas', label: 'Plan de Cuentas', Comp: PlanDeCuentas },
  { id: 'ejercicios', label: 'Ejercicios', Comp: Ejercicios },
  { id: 'diario', label: 'Libro Diario', Comp: LibroDiario },
  { id: 'saldos', label: 'Saldos', Comp: Saldos },
];

export default function App() {
  const [tab, setTab] = useState('cuentas');
  const Active = TABS.find((t) => t.id === tab).Comp;

  return (
    <>
      <header className="app-header">
        <div className="app-header__top">
          <div className="logo">$</div>
          <h1>Sistema Contable</h1>
        </div>
        <nav className="nav">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="container">
        <Active />
      </main>
    </>
  );
}

import { useEffect, useState } from 'react';
import api, { msgError } from '../api.js';
import { fecha } from '../utils/format.js';

export default function Ejercicios() {
  const [ejercicios, setEjercicios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [anio, setAnio] = useState(new Date().getFullYear());

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await api.get('/ejercicios');
      setEjercicios(data);
      setError('');
    } catch (e) {
      setError(msgError(e));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  function flash(setter, msg) {
    setter(msg);
    setTimeout(() => setter(''), 4000);
  }

  async function abrir(e) {
    e.preventDefault();
    try {
      await api.post('/ejercicios', { Anio: Number(anio) });
      flash(setOk, `Ejercicio ${anio} abierto.`);
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  async function cerrar(id, anioEj) {
    if (
      !confirm(
        `¿Cerrar el ejercicio ${anioEj}? No admitirá nuevos asientos.`
      )
    )
      return;
    try {
      await api.put(`/ejercicios/${id}/cerrar`);
      flash(setOk, `Ejercicio ${anioEj} cerrado.`);
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  async function reabrir(id, anioEj) {
    if (!confirm(`¿Reabrir el ejercicio ${anioEj}? Volverá a admitir asientos.`))
      return;
    try {
      await api.put(`/ejercicios/${id}/reabrir`);
      flash(setOk, `Ejercicio ${anioEj} reabierto.`);
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  return (
    <div>
      <h2 className="page-title">Ejercicios contables</h2>
      <p className="page-sub">
        Cada ejercicio reinicia la numeración de asientos del Libro Diario en 1.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {ok && <div className="alert alert-ok">{ok}</div>}

      <div className="card">
        <h3>Abrir ejercicio</h3>
        <form onSubmit={abrir} className="row-between" style={{ maxWidth: 360 }}>
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label>Año</label>
            <input
              type="number"
              value={anio}
              min={2000}
              max={2100}
              onChange={(e) => setAnio(e.target.value)}
              required
            />
          </div>
          <button
            className="btn btn-primary"
            type="submit"
            style={{ alignSelf: 'flex-end' }}
          >
            Abrir
          </button>
        </form>
        <p className="muted" style={{ marginTop: 10, marginBottom: 0 }}>
          Las fechas se fijan automáticamente del 1 de enero al 31 de diciembre.
        </p>
      </div>

      <div className="card">
        <h3>Ejercicios</h3>
        {cargando ? (
          <div className="spinner">Cargando…</div>
        ) : ejercicios.length === 0 ? (
          <div className="empty">No hay ejercicios abiertos.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Año</th>
                <th>Desde</th>
                <th>Hasta</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ejercicios.map((ej) => (
                <tr key={ej.IdEjercicio}>
                  <td>{ej.Anio}</td>
                  <td>{fecha(ej.FechaInicio)}</td>
                  <td>{fecha(ej.FechaFin)}</td>
                  <td>
                    <span
                      className={
                        ej.Estado === 'A'
                          ? 'badge badge-estado-a'
                          : 'badge badge-estado-c'
                      }
                    >
                      {ej.EstadoDesc}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {ej.Estado === 'A' ? (
                      <button
                        className="btn btn-sm"
                        onClick={() => cerrar(ej.IdEjercicio, ej.Anio)}
                      >
                        Cerrar
                      </button>
                    ) : (
                      <button
                        className="btn btn-sm"
                        onClick={() => reabrir(ej.IdEjercicio, ej.Anio)}
                      >
                        Reabrir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

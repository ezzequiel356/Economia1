import { useEffect, useState } from 'react';
import api, { msgError } from '../api.js';
import { dinero } from '../utils/format.js';

export default function Saldos() {
  const [saldos, setSaldos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/saldos');
        setSaldos(data);
      } catch (e) {
        setError(msgError(e));
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  return (
    <div>
      <h2 className="page-title">Saldos por cuenta</h2>
      <p className="page-sub">
        Mayorización calculada en vivo a partir de los asientos del Libro Diario.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {cargando ? (
          <div className="spinner">Cargando…</div>
        ) : saldos.length === 0 ? (
          <div className="empty">
            Todavía no hay movimientos registrados en el Libro Diario.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Cuenta</th>
                <th>Tipo</th>
                <th className="num">Debe</th>
                <th className="num">Haber</th>
                <th className="num">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {saldos.map((s) => (
                <tr key={s.Codigo}>
                  <td>{s.Codigo}</td>
                  <td>{s.Nombre}</td>
                  <td>
                    <span
                      className={
                        s.TipoSaldo === 'D' ? 'tag-deudor' : 'tag-acreedor'
                      }
                    >
                      {s.TipoSaldo === 'D' ? 'Deudor' : 'Acreedor'}
                    </span>
                  </td>
                  <td className="num">{dinero(s.TotalDebe)}</td>
                  <td className="num">{dinero(s.TotalHaber)}</td>
                  <td className="num">
                    <strong>{dinero(s.Saldo)}</strong>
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

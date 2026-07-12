import { useEffect, useMemo, useState } from 'react';
import api, { msgError } from '../api.js';
import { dineroODash, dinero, fecha, cuentasImputables } from '../utils/format.js';
import Modal from '../components/Modal.jsx';
import NuevoAsientoForm from '../components/NuevoAsientoForm.jsx';

export default function LibroDiario() {
  const [ejercicios, setEjercicios] = useState([]);
  const [ejercicioId, setEjercicioId] = useState('');
  const [cuentas, setCuentas] = useState([]);
  const [asientos, setAsientos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const [detalle, setDetalle] = useState(null); // {cabecera, detalle}
  const [form, setForm] = useState(null); // { corrigeNumero | null } o null

  const ejercicioSel = useMemo(
    () => ejercicios.find((e) => e.IdEjercicio === Number(ejercicioId)),
    [ejercicios, ejercicioId]
  );
  const imputables = useMemo(() => cuentasImputables(cuentas), [cuentas]);

  function flash(setter, msg) {
    setter(msg);
    setTimeout(() => setter(''), 4000);
  }

  // Carga inicial: ejercicios + cuentas
  useEffect(() => {
    (async () => {
      try {
        const [ej, ct] = await Promise.all([
          api.get('/ejercicios'),
          api.get('/cuentas'),
        ]);
        setEjercicios(ej.data);
        setCuentas(ct.data);
        if (ej.data.length > 0) setEjercicioId(String(ej.data[0].IdEjercicio));
      } catch (e) {
        setError(msgError(e));
      }
    })();
  }, []);

  // Carga asientos al cambiar de ejercicio
  async function cargarAsientos(id = ejercicioId) {
    if (!id) {
      setAsientos([]);
      return;
    }
    setCargando(true);
    try {
      const { data } = await api.get('/asientos', {
        params: { idEjercicio: id },
      });
      setAsientos(data);
      setError('');
    } catch (e) {
      setError(msgError(e));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarAsientos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ejercicioId]);

  async function verDetalle(numero) {
    try {
      const { data } = await api.get(`/asientos/${ejercicioId}/${numero}`);
      setDetalle(data);
    } catch (e) {
      flash(setError, msgError(e));
    }
  }

  async function marcarError(numero) {
    const motivo = prompt(`Motivo del error del asiento N° ${numero}:`);
    if (!motivo) return;
    try {
      await api.post(`/asientos/${ejercicioId}/${numero}/error`, {
        Motivo: motivo,
      });
      flash(setOk, `Asiento N° ${numero} marcado con error.`);
      cargarAsientos();
    } catch (e) {
      flash(setError, msgError(e));
    }
  }

  function alRegistrar() {
    setForm(null);
    flash(setOk, 'Asiento registrado correctamente.');
    cargarAsientos();
  }

  const estaAbierto = ejercicioSel?.Estado === 'A';

  return (
    <div>
      <div className="row-between">
        <div>
          <h2 className="page-title">Libro Diario</h2>
          <p className="page-sub">
            Registro de asientos con partida doble. Los asientos no se modifican
            ni se borran: se corrigen con otro asiento.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {ok && <div className="alert alert-ok">{ok}</div>}

      <div className="card">
        <div className="row-between" style={{ marginBottom: 16 }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 240 }}>
            <label>Ejercicio</label>
            <select
              value={ejercicioId}
              onChange={(e) => setEjercicioId(e.target.value)}
            >
              {ejercicios.length === 0 && <option value="">(sin ejercicios)</option>}
              {ejercicios.map((ej) => (
                <option key={ej.IdEjercicio} value={ej.IdEjercicio}>
                  {ej.Anio} — {ej.EstadoDesc}
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            disabled={!ejercicioSel || !estaAbierto}
            onClick={() => setForm({ corrigeNumero: null })}
            style={{ alignSelf: 'flex-end' }}
            title={
              !estaAbierto
                ? 'El ejercicio está cerrado'
                : 'Registrar un nuevo asiento'
            }
          >
            + Nuevo asiento
          </button>
        </div>

        {cargando ? (
          <div className="spinner">Cargando…</div>
        ) : asientos.length === 0 ? (
          <div className="empty">
            {ejercicioSel
              ? 'Este ejercicio aún no tiene asientos.'
              : 'Seleccioná o creá un ejercicio para empezar.'}
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>N°</th>
                <th>Fecha</th>
                <th>Descripción</th>
                <th>Documento</th>
                <th className="num">Importe</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {asientos.map((a) => (
                <tr key={a.NumeroAsiento}>
                  <td>
                    <strong>{a.NumeroAsiento}</strong>
                  </td>
                  <td>{fecha(a.Fecha)}</td>
                  <td>
                    {a.Descripcion}
                    {a.CorrigeAsiento && (
                      <div>
                        <span className="badge badge-correccion">
                          Corrige al N° {a.CorrigeAsiento}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="muted">{a.DocumentoRespaldo}</td>
                  <td className="num">{dinero(a.TotalDebe)}</td>
                  <td>
                    {a.TieneError ? (
                      <span className="badge badge-error" title={a.MotivoError}>
                        Con error
                      </span>
                    ) : a.CorregidoPorAsiento ? (
                      <span className="badge badge-correccion">
                        Corregido por N° {a.CorregidoPorAsiento}
                      </span>
                    ) : (
                      <span className="badge badge-ok">OK</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => verDetalle(a.NumeroAsiento)}
                    >
                      Ver
                    </button>{' '}
                    {!a.TieneError && (
                      <button
                        className="btn btn-sm"
                        onClick={() => marcarError(a.NumeroAsiento)}
                        disabled={!estaAbierto}
                      >
                        Marcar error
                      </button>
                    )}{' '}
                    <button
                      className="btn btn-sm"
                      onClick={() => setForm({ corrigeNumero: a.NumeroAsiento })}
                      disabled={!estaAbierto}
                    >
                      Corregir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* --- Detalle (solo lectura) --- */}
      {detalle && (
        <Modal
          title={`Asiento N° ${detalle.cabecera.NumeroAsiento}`}
          onClose={() => setDetalle(null)}
          footer={
            <button className="btn" onClick={() => setDetalle(null)}>
              Cerrar
            </button>
          }
        >
          <div className="grid-2" style={{ marginBottom: 12 }}>
            <div>
              <div className="muted">Fecha</div>
              <div>{fecha(detalle.cabecera.Fecha)}</div>
            </div>
            <div>
              <div className="muted">Documentación de respaldo</div>
              <div>{detalle.cabecera.DocumentoRespaldo}</div>
            </div>
          </div>
          <div style={{ marginBottom: 12 }}>
            <div className="muted">Descripción</div>
            <div>{detalle.cabecera.Descripcion}</div>
          </div>

          {detalle.cabecera.CorrigeAsiento && (
            <div className="badge badge-correccion" style={{ marginBottom: 8 }}>
              Corrige al asiento N° {detalle.cabecera.CorrigeAsiento}
            </div>
          )}
          {detalle.cabecera.TieneError === 1 && (
            <div className="alert alert-error">
              <strong>Asiento con error:</strong> {detalle.cabecera.MotivoError}
            </div>
          )}
          {detalle.cabecera.CorregidoPorAsiento && (
            <div className="alert" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
              Este asiento fue corregido por el N°{' '}
              {detalle.cabecera.CorregidoPorAsiento}.
            </div>
          )}

          <table style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>Código</th>
                <th>Cuenta</th>
                <th className="num">Debe</th>
                <th className="num">Haber</th>
              </tr>
            </thead>
            <tbody>
              {detalle.detalle.map((d) => (
                <tr key={d.IdDetalle}>
                  <td>{d.Codigo}</td>
                  <td>{d.Cuenta}</td>
                  <td className="num">{dineroODash(d.Debe)}</td>
                  <td className="num">{dineroODash(d.Haber)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2} style={{ textAlign: 'right', fontWeight: 600 }}>
                  Totales
                </td>
                <td className="num">
                  <strong>
                    {dinero(
                      detalle.detalle.reduce((s, d) => s + Number(d.Debe), 0)
                    )}
                  </strong>
                </td>
                <td className="num">
                  <strong>
                    {dinero(
                      detalle.detalle.reduce((s, d) => s + Number(d.Haber), 0)
                    )}
                  </strong>
                </td>
              </tr>
            </tfoot>
          </table>
        </Modal>
      )}

      {/* --- Registrar / corregir --- */}
      {form && ejercicioSel && (
        <NuevoAsientoForm
          ejercicio={ejercicioSel}
          imputables={imputables}
          corrigeNumero={form.corrigeNumero}
          onSuccess={alRegistrar}
          onCancel={() => setForm(null)}
        />
      )}
    </div>
  );
}

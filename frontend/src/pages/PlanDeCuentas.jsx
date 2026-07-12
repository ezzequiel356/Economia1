import { useEffect, useState } from 'react';
import api, { msgError } from '../api.js';
import { dinero } from '../utils/format.js';
import Modal from '../components/Modal.jsx';

const FORM_VACIO = { Codigo: '', Nombre: '', TipoSaldo: 'D', CodigoPadre: '' };

export default function PlanDeCuentas() {
  const [cuentas, setCuentas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const [form, setForm] = useState(FORM_VACIO);
  const [editando, setEditando] = useState(null); // cuenta en edicion

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await api.get('/cuentas');
      setCuentas(data);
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

  async function crear(e) {
    e.preventDefault();
    try {
      await api.post('/cuentas', {
        ...form,
        CodigoPadre: form.CodigoPadre || null,
      });
      flash(setOk, 'Cuenta creada correctamente.');
      setForm(FORM_VACIO);
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  async function guardarEdicion(e) {
    e.preventDefault();
    try {
      await api.put(`/cuentas/${editando.Codigo}`, {
        NuevoNombre: editando.Nombre,
        NuevoTipo: editando.TipoSaldo,
        NuevoSaldo: editando.Saldo,
      });
      flash(setOk, 'Cuenta modificada.');
      setEditando(null);
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  async function eliminar(codigo) {
    if (!confirm(`¿Eliminar la cuenta ${codigo}?`)) return;
    try {
      await api.delete(`/cuentas/${codigo}`);
      flash(setOk, 'Cuenta eliminada.');
      cargar();
    } catch (err) {
      flash(setError, msgError(err));
    }
  }

  return (
    <div>
      <h2 className="page-title">Plan de Cuentas</h2>
      <p className="page-sub">Alta, baja, modificación y consulta de cuentas.</p>

      {error && <div className="alert alert-error">{error}</div>}
      {ok && <div className="alert alert-ok">{ok}</div>}

      {/* --- Alta --- */}
      <div className="card">
        <h3>Nueva cuenta</h3>
        <form onSubmit={crear}>
          <div className="grid-3">
            <div className="field">
              <label>Código (solo números)</label>
              <input
                value={form.Codigo}
                maxLength={6}
                required
                onChange={(e) => setForm({ ...form, Codigo: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Nombre</label>
              <input
                value={form.Nombre}
                maxLength={40}
                required
                onChange={(e) => setForm({ ...form, Nombre: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Tipo de saldo</label>
              <select
                value={form.TipoSaldo}
                onChange={(e) => setForm({ ...form, TipoSaldo: e.target.value })}
              >
                <option value="D">Deudor</option>
                <option value="A">Acreedor</option>
              </select>
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Cuenta padre (opcional)</label>
              <select
                value={form.CodigoPadre}
                onChange={(e) =>
                  setForm({ ...form, CodigoPadre: e.target.value })
                }
              >
                <option value="">(ninguna — cuenta principal)</option>
                {cuentas.map((c) => (
                  <option key={c.Codigo} value={c.Codigo}>
                    {c.Codigo} — {c.Nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" type="submit">
                Crear cuenta
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* --- Listado --- */}
      <div className="card">
        <h3>Cuentas registradas</h3>
        {cargando ? (
          <div className="spinner">Cargando…</div>
        ) : cuentas.length === 0 ? (
          <div className="empty">No hay cuentas cargadas.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Nombre</th>
                <th>Tipo</th>
                <th className="num">Saldo</th>
                <th>Padre</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((c) => (
                <tr key={c.Codigo}>
                  <td>{c.Codigo}</td>
                  <td>{c.Nombre}</td>
                  <td>
                    <span
                      className={
                        c.TipoSaldo === 'D' ? 'tag-deudor' : 'tag-acreedor'
                      }
                    >
                      {c.DescripcionTipo}
                    </span>
                  </td>
                  <td className="num">{dinero(c.Saldo)}</td>
                  <td className="muted">{c.CodigoPadre || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => setEditando({ ...c })}
                    >
                      Editar
                    </button>{' '}
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => eliminar(c.Codigo)}
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* --- Edicion --- */}
      {editando && (
        <Modal
          title={`Editar cuenta ${editando.Codigo}`}
          onClose={() => setEditando(null)}
          maxWidth={460}
          footer={
            <>
              <button className="btn" onClick={() => setEditando(null)}>
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                form="form-editar"
                type="submit"
              >
                Guardar cambios
              </button>
            </>
          }
        >
          <form id="form-editar" onSubmit={guardarEdicion}>
            <div className="field">
              <label>Nombre</label>
              <input
                value={editando.Nombre}
                maxLength={40}
                onChange={(e) =>
                  setEditando({ ...editando, Nombre: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label>Tipo de saldo</label>
              <select
                value={editando.TipoSaldo}
                onChange={(e) =>
                  setEditando({ ...editando, TipoSaldo: e.target.value })
                }
              >
                <option value="D">Deudor</option>
                <option value="A">Acreedor</option>
              </select>
            </div>
            <div className="field">
              <label>Saldo</label>
              <input
                type="number"
                step="0.01"
                value={editando.Saldo}
                onChange={(e) =>
                  setEditando({ ...editando, Saldo: e.target.value })
                }
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

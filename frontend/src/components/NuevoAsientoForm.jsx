import { useMemo, useState } from 'react';
import api, { msgError } from '../api.js';
import { dinero } from '../utils/format.js';
import Modal from './Modal.jsx';

const lineaVacia = () => ({ codigo: '', lado: 'D', importe: '' });

// props:
//  ejercicio          -> objeto del ejercicio (abierto) sobre el que se registra
//  imputables         -> cuentas hoja disponibles para imputar
//  corrigeNumero      -> (opcional) Nro de asiento que este rectifica
//  onSuccess, onCancel
export default function NuevoAsientoForm({
  ejercicio,
  imputables,
  corrigeNumero = null,
  onSuccess,
  onCancel,
}) {
  const esCorreccion = corrigeNumero != null;
  const desde = ejercicio.FechaInicio?.slice(0, 10);
  const hasta = ejercicio.FechaFin?.slice(0, 10);

  const [fecha, setFecha] = useState(desde || '');
  const [descripcion, setDescripcion] = useState('');
  const [documento, setDocumento] = useState('');
  const [lineas, setLineas] = useState([lineaVacia(), lineaVacia()]);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  // --- Totales / partida doble (en vivo) ---
  const { totalDebe, totalHaber, hayDebe, hayHaber } = useMemo(() => {
    let d = 0;
    let h = 0;
    let hD = false;
    let hH = false;
    for (const l of lineas) {
      const imp = Number(l.importe) || 0;
      if (imp <= 0 || !l.codigo) continue;
      if (l.lado === 'D') {
        d += imp;
        hD = true;
      } else {
        h += imp;
        hH = true;
      }
    }
    return { totalDebe: d, totalHaber: h, hayDebe: hD, hayHaber: hH };
  }, [lineas]);

  const balanceado =
    totalDebe > 0 && totalDebe === totalHaber && hayDebe && hayHaber;

  function setLinea(i, campo, valor) {
    setLineas((prev) =>
      prev.map((l, idx) => (idx === i ? { ...l, [campo]: valor } : l))
    );
  }
  function agregarLinea() {
    setLineas((prev) => [...prev, lineaVacia()]);
  }
  function quitarLinea(i) {
    setLineas((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function enviar(e) {
    e.preventDefault();
    setError('');

    const detalle = lineas
      .filter((l) => l.codigo && Number(l.importe) > 0)
      .map((l) => ({
        Codigo: l.codigo,
        Debe: l.lado === 'D' ? Number(l.importe) : 0,
        Haber: l.lado === 'H' ? Number(l.importe) : 0,
      }));

    if (!balanceado) {
      setError(
        'El asiento no cumple la partida doble (Debe = Haber, con al menos una cuenta en cada lado).'
      );
      return;
    }

    setEnviando(true);
    try {
      await api.post('/asientos', {
        IdEjercicio: ejercicio.IdEjercicio,
        Fecha: fecha,
        Descripcion: descripcion,
        DocumentoRespaldo: documento,
        Detalle: detalle,
        CorrigeNumeroAsiento: corrigeNumero,
      });
      onSuccess();
    } catch (err) {
      setError(msgError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      title={
        esCorreccion
          ? `Asiento de corrección del N° ${corrigeNumero}`
          : `Nuevo asiento — Ejercicio ${ejercicio.Anio}`
      }
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel} type="button">
            Cancelar
          </button>
          <button
            className="btn btn-primary"
            form="form-asiento"
            type="submit"
            disabled={!balanceado || enviando}
          >
            {enviando ? 'Registrando…' : 'Registrar asiento'}
          </button>
        </>
      }
    >
      {esCorreccion && (
        <div className="alert" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
          Este asiento se registrará como corrección del asiento N°{' '}
          <strong>{corrigeNumero}</strong>, que quedará marcado con error.
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <form id="form-asiento" onSubmit={enviar}>
        <div className="grid-2">
          <div className="field">
            <label>Fecha</label>
            <input
              type="date"
              value={fecha}
              min={desde}
              max={hasta}
              required
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Documentación de respaldo</label>
            <input
              value={documento}
              maxLength={100}
              required
              placeholder="Ej: Factura A 0001-00000123"
              onChange={(e) => setDocumento(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label>Descripción / glosa</label>
          <input
            value={descripcion}
            maxLength={255}
            required
            placeholder="Detalle de la operación"
            onChange={(e) => setDescripcion(e.target.value)}
          />
        </div>

        <label className="field" style={{ marginBottom: 6 }}>
          <span style={{ fontWeight: 600, color: 'var(--text-soft)', fontSize: 12.5 }}>
            Movimientos
          </span>
        </label>

        <div className="linea-asiento" style={{ fontSize: 12, color: 'var(--text-soft)', fontWeight: 600 }}>
          <span>Cuenta</span>
          <span>Lado</span>
          <span>Importe</span>
          <span></span>
        </div>

        {lineas.map((l, i) => (
          <div className="linea-asiento" key={i}>
            <select
              value={l.codigo}
              onChange={(e) => setLinea(i, 'codigo', e.target.value)}
            >
              <option value="">— Seleccionar cuenta —</option>
              {imputables.map((c) => (
                <option key={c.Codigo} value={c.Codigo}>
                  {c.Codigo} — {c.Nombre}
                </option>
              ))}
            </select>
            <select
              value={l.lado}
              onChange={(e) => setLinea(i, 'lado', e.target.value)}
            >
              <option value="D">Debe</option>
              <option value="H">Haber</option>
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              value={l.importe}
              placeholder="0.00"
              onChange={(e) => setLinea(i, 'importe', e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => quitarLinea(i)}
              disabled={lineas.length <= 2}
              title="Quitar línea"
            >
              ✕
            </button>
          </div>
        ))}

        <button type="button" className="btn btn-sm" onClick={agregarLinea}>
          + Agregar línea
        </button>

        <div className="totales">
          <span>
            <span className="desc">Total Debe: </span>
            {dinero(totalDebe)}
          </span>
          <span>
            <span className="desc">Total Haber: </span>
            {dinero(totalHaber)}
          </span>
          <span className={balanceado ? 'balance-ok' : 'balance-bad'}>
            {balanceado
              ? '✓ Balanceado'
              : `Diferencia: ${dinero(Math.abs(totalDebe - totalHaber))}`}
          </span>
        </div>
      </form>
    </Modal>
  );
}

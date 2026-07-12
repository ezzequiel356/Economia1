// =============================================================
// Rutas: Libro Diario (asientos)
// =============================================================
import { Router } from 'express';
import { getPool, callProc, sendError } from '../db.js';

const router = Router();

// GET /api/asientos?idEjercicio=&numero=
// Lista de cabeceras (una fila por asiento) con totales y estado.
router.get('/', async (req, res) => {
  const { idEjercicio, numero } = req.query;
  try {
    const [rows] = await getPool().query(
      `SELECT *
       FROM vw_AsientosCabecera
       WHERE IdEjercicio   = COALESCE(?, IdEjercicio)
         AND NumeroAsiento = COALESCE(?, NumeroAsiento)
       ORDER BY IdEjercicio, NumeroAsiento`,
      [idEjercicio ? Number(idEjercicio) : null, numero ? Number(numero) : null]
    );
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/asientos/:idEjercicio/:numero
// Detalle completo de un asiento (cabecera + lineas). Solo lectura.
router.get('/:idEjercicio/:numero', async (req, res) => {
  try {
    const filas = await callProc('CALL SP_ConsultarLibroDiario(?,?)', [
      Number(req.params.idEjercicio),
      Number(req.params.numero),
    ]);
    if (filas.length === 0)
      return res.status(404).json({ error: 'Asiento no encontrado' });

    const f = filas[0]; // la cabecera se repite en cada fila
    res.json({
      cabecera: {
        Anio: f.Anio,
        IdEjercicio: f.IdEjercicio,
        IdAsiento: f.IdAsiento,
        NumeroAsiento: f.NumeroAsiento,
        Fecha: f.Fecha,
        Descripcion: f.Descripcion,
        DocumentoRespaldo: f.DocumentoRespaldo,
        CorrigeAsiento: f.CorrigeAsiento,
        TieneError: f.TieneError,
        MotivoError: f.MotivoError,
        CorregidoPorAsiento: f.CorregidoPorAsiento,
      },
      detalle: filas.map((x) => ({
        IdDetalle: x.IdDetalle,
        Codigo: x.Codigo,
        Cuenta: x.Cuenta,
        Debe: x.Debe,
        Haber: x.Haber,
      })),
    });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/asientos -> registrar asiento (SP_RegistrarAsiento)
// body: { IdEjercicio, Fecha, Descripcion, DocumentoRespaldo,
//         Detalle: [{Codigo, Debe, Haber}], CorrigeNumeroAsiento? }
router.post('/', async (req, res) => {
  const {
    IdEjercicio, Fecha, Descripcion, DocumentoRespaldo,
    Detalle, CorrigeNumeroAsiento,
  } = req.body;
  try {
    const rows = await callProc('CALL SP_RegistrarAsiento(?,?,?,?,?,?)', [
      IdEjercicio,
      Fecha,
      Descripcion,
      DocumentoRespaldo,
      JSON.stringify(Detalle || []),
      CorrigeNumeroAsiento ? Number(CorrigeNumeroAsiento) : null,
    ]);
    res.status(201).json({
      mensaje: 'Asiento registrado correctamente.',
      ...(rows?.[0] || {}),
    });
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/asientos/:idEjercicio/:numero/error -> marcar error (SP_MarcarError)
router.post('/:idEjercicio/:numero/error', async (req, res) => {
  const { Motivo } = req.body;
  try {
    await getPool().query('CALL SP_MarcarError(?,?,?)', [
      Number(req.params.idEjercicio),
      Number(req.params.numero),
      Motivo,
    ]);
    res.json({ mensaje: 'Asiento marcado con error.' });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;

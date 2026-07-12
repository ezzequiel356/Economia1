// =============================================================
// Rutas: Ejercicios contables
// =============================================================
import { Router } from 'express';
import { getPool, callProc, sendError } from '../db.js';

const router = Router();

// GET /api/ejercicios -> lista de ejercicios
router.get('/', async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT IdEjercicio, Anio, FechaInicio, FechaFin, Estado,
              CASE Estado WHEN 'A' THEN 'Abierto' WHEN 'C' THEN 'Cerrado' END AS EstadoDesc
       FROM Ejercicio
       ORDER BY Anio DESC`
    );
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/ejercicios -> abrir ejercicio (SP_AbrirEjercicio)
router.post('/', async (req, res) => {
  const { Anio, FechaInicio, FechaFin } = req.body;
  try {
    const rows = await callProc('CALL SP_AbrirEjercicio(?,?,?)', [
      Anio,
      FechaInicio || null,
      FechaFin || null,
    ]);
    res.status(201).json({
      mensaje: 'Ejercicio abierto correctamente.',
      IdEjercicio: rows?.[0]?.IdEjercicio,
    });
  } catch (err) {
    sendError(res, err);
  }
});

// PUT /api/ejercicios/:id/cerrar -> cerrar ejercicio (SP_CerrarEjercicio)
router.put('/:id/cerrar', async (req, res) => {
  try {
    await getPool().query('CALL SP_CerrarEjercicio(?)', [req.params.id]);
    res.json({ mensaje: 'Ejercicio cerrado correctamente.' });
  } catch (err) {
    sendError(res, err);
  }
});

// PUT /api/ejercicios/:id/reabrir -> reabrir ejercicio (SP_ReabrirEjercicio)
router.put('/:id/reabrir', async (req, res) => {
  try {
    await getPool().query('CALL SP_ReabrirEjercicio(?)', [req.params.id]);
    res.json({ mensaje: 'Ejercicio reabierto correctamente.' });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;

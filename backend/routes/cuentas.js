// =============================================================
// Rutas: Plan de Cuentas
// Mapean directo a los procedimientos del esquema PlanDeCuentas.
// =============================================================
import { Router } from 'express';
import { getPool, callProc, sendError } from '../db.js';

const router = Router();

// GET /api/cuentas -> todas las cuentas (SP_ConsultarCuentas)
router.get('/', async (req, res) => {
  try {
    res.json(await callProc('CALL SP_ConsultarCuentas(?)', [null]));
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/cuentas/:codigo -> una cuenta
router.get('/:codigo', async (req, res) => {
  try {
    const rows = await callProc('CALL SP_ConsultarCuentas(?)', [req.params.codigo]);
    if (rows.length === 0)
      return res.status(404).json({ error: 'Cuenta no encontrada' });
    res.json(rows[0]);
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/cuentas -> alta (SP_AltaCuenta)
router.post('/', async (req, res) => {
  const { Codigo, Nombre, TipoSaldo, CodigoPadre } = req.body;
  try {
    await getPool().query('CALL SP_AltaCuenta(?,?,?,?)', [
      Codigo,
      Nombre,
      TipoSaldo,
      CodigoPadre || null,
    ]);
    res.status(201).json({ mensaje: 'Cuenta creada correctamente.' });
  } catch (err) {
    sendError(res, err);
  }
});

// PUT /api/cuentas/:codigo -> modificacion (SP_ModificarCuenta)
router.put('/:codigo', async (req, res) => {
  const { NuevoNombre, NuevoTipo, NuevoSaldo } = req.body;
  try {
    await getPool().query('CALL SP_ModificarCuenta(?,?,?,?)', [
      req.params.codigo,
      NuevoNombre ?? null,
      NuevoTipo ?? null,
      NuevoSaldo === '' || NuevoSaldo === undefined ? null : NuevoSaldo,
    ]);
    res.json({ mensaje: 'Cuenta modificada correctamente.' });
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/cuentas/:codigo -> baja (SP_BajaCuenta)
router.delete('/:codigo', async (req, res) => {
  try {
    await getPool().query('CALL SP_BajaCuenta(?)', [req.params.codigo]);
    res.json({ mensaje: 'Cuenta eliminada correctamente.' });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;

// =============================================================
// Rutas: Saldos por cuenta (mayorizacion en vivo)
// =============================================================
import { Router } from 'express';
import { getPool, sendError } from '../db.js';

const router = Router();

// GET /api/saldos -> saldos calculados desde el Libro Diario
router.get('/', async (req, res) => {
  try {
    const [rows] = await getPool().query(
      'SELECT * FROM vw_SaldosPorCuenta ORDER BY Codigo'
    );
    res.json(rows);
  } catch (err) {
    sendError(res, err);
  }
});

export default router;

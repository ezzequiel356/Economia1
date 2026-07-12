// =============================================================
// API REST del Sistema Contable
// Plan de Cuentas + Libro Diario sobre SQL Server
// =============================================================
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import { getPool } from './db.js';
import cuentasRouter from './routes/cuentas.js';
import ejerciciosRouter from './routes/ejercicios.js';
import asientosRouter from './routes/asientos.js';
import saldosRouter from './routes/saldos.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// --- Healthcheck / prueba de conexion ------------------------
app.get('/api/health', async (req, res) => {
  try {
    await getPool().query('SELECT 1');
    res.json({ ok: true, mensaje: 'API y base de datos operativas' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- Rutas ---------------------------------------------------
app.use('/api/cuentas', cuentasRouter);
app.use('/api/ejercicios', ejerciciosRouter);
app.use('/api/asientos', asientosRouter);
app.use('/api/saldos', saldosRouter);

// --- 404 -----------------------------------------------------
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});

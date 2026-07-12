// =============================================================
// Conexion a MySQL/MariaDB (XAMPP) - pool reutilizable + utils
// =============================================================
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export function getPool() {
  return pool;
}

// Ejecuta un CALL y devuelve el primer result set (array de filas).
// mysql2 envuelve los resultados de un CALL en un array:
// [ [filas...], OkPacket ]. Tomamos el primer elemento si es array.
export async function callProc(procSql, params = []) {
  const [result] = await pool.query(procSql, params);
  if (Array.isArray(result)) {
    return Array.isArray(result[0]) ? result[0] : [];
  }
  return [];
}

// Traduce errores de MySQL a respuestas HTTP.
// Los SIGNAL SQLSTATE '45000' de las reglas de negocio -> 400.
export function sendError(res, err) {
  console.error(err);
  const esValidacion = err && err.sqlState === '45000';
  res.status(esValidacion ? 400 : 500).json({
    error: err?.sqlMessage || err?.message || 'Error interno del servidor',
  });
}

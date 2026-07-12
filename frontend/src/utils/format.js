// Utilidades de formato compartidas.

const fmtMoneda = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
});

export function dinero(valor) {
  const n = Number(valor || 0);
  return fmtMoneda.format(n);
}

// Muestra '-' cuando el importe es 0 o nulo (estilo libro contable).
export function dineroODash(valor) {
  const n = Number(valor || 0);
  return n === 0 ? '—' : dinero(n);
}

// 'YYYY-MM-DDT00:00:00.000Z' -> 'DD/MM/YYYY'
export function fecha(valor) {
  if (!valor) return '';
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return String(valor);
  return d.toLocaleDateString('es-AR', { timeZone: 'UTC' });
}

// Dado el listado de cuentas, devuelve solo las imputables (hojas):
// las que NO son CodigoPadre de ninguna otra cuenta.
export function cuentasImputables(cuentas) {
  const padres = new Set(cuentas.map((c) => c.CodigoPadre).filter(Boolean));
  return cuentas.filter((c) => !padres.has(c.Codigo));
}

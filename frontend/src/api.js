// Cliente HTTP central. baseURL '/api' lo resuelve el proxy de Vite.
import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

// Extrae el mensaje de error que devuelve el backend (o uno generico).
export function msgError(err) {
  return err?.response?.data?.error || err?.message || 'Error desconocido';
}

export default api;

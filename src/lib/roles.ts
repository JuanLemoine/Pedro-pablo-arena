/** Rutas permitidas por rol. Lista vacía = acceso total. */
export const RUTAS_PERMITIDAS: Record<string, string[]> = {
  admin: [],
  vendedor: [],
  acopio: ['/dashboard', '/ventas-acopio', '/acopio-confirmacion'],
  mina: ['/dashboard', '/ventas', '/anticipos', '/acopio', '/movimientos', '/tiempos', '/simulador'],
};

/** Email → rol (para usuarios sin tabla de perfiles). */
export const EMAIL_ROLES: Record<string, string> = {
  'acopiosppr@hotmail.com': 'acopio',
  'mariau70@hotmail.com': 'mina',
};

export const puedeAcceder = (rol: string, ruta: string): boolean => {
  const permitidas = RUTAS_PERMITIDAS[rol] ?? [];
  if (permitidas.length === 0) return true;
  return permitidas.some(r => ruta === r || ruta.startsWith(r + '/'));
};

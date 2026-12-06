// Línea de atención: "adultos" (Rehabilitame) o "kids" (Rehabilítame Kids,
// 0–3 años). La decide src/proxy.ts según la URL y queda en una cookie
// para que todo el recorrido de reserva mantenga la misma marca.
// Sin dependencias de servidor: se usa en el proxy y en componentes cliente.
export const COOKIE_LINEA = "linea";
export type Linea = "adultos" | "kids";

export function esLinea(valor: unknown): valor is Linea {
  return valor === "adultos" || valor === "kids";
}

export const MARCA = {
  adultos: { nombre: "Rehabilitame", sitio: "https://rehabilitame.cl/adultos" },
  kids: { nombre: "Rehabilítame Kids", sitio: "https://rehabilitame.cl" },
} as const;

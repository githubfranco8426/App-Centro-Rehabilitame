import { differenceInMonths } from "date-fns";

type CitaConNino = { nino_nombre?: string | null; nino_fecha_nacimiento?: string | null };

/** "1 año 4 meses", "7 meses"… calculado hoy. */
export function edadTexto(fechaNacimiento: string): string {
  const meses = differenceInMonths(new Date(), new Date(`${fechaNacimiento}T12:00:00`));
  if (meses < 0) return "";
  if (meses < 24) return `${meses} ${meses === 1 ? "mes" : "meses"}`;
  const anios = Math.floor(meses / 12);
  const resto = meses % 12;
  return `${anios} años${resto ? ` ${resto} ${resto === 1 ? "mes" : "meses"}` : ""}`;
}

/**
 * Nombre a mostrar en agenda/admin: en Rehabilítame Kids se atiende al niño
 * o niña y la cuenta es del adulto responsable.
 */
export function nombreAtendido(cita: CitaConNino, responsable?: string | null): string {
  if (!cita.nino_nombre) return responsable ?? "";
  const edad = cita.nino_fecha_nacimiento ? ` (${edadTexto(cita.nino_fecha_nacimiento)})` : "";
  return `${cita.nino_nombre}${edad}${responsable ? ` · resp. ${responsable}` : ""}`;
}

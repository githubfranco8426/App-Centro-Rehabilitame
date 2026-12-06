import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { obtenerAccessTokenValido } from "@/lib/google/tokens";
import { obtenerCuposDomicilio } from "@/lib/google/calendar";
import { ZONA_HORARIA } from "@/lib/tiempo";

export async function obtenerBloquesDomicilio(supabase: SupabaseClient, profesionalId: string, fecha: Date) {
  const dia = formatInTimeZone(fecha, ZONA_HORARIA, "yyyy-MM-dd");
  const desde = fromZonedTime(`${dia}T00:00:00`, ZONA_HORARIA);
  const manana = new Date(`${dia}T12:00:00Z`); manana.setUTCDate(manana.getUTCDate() + 1);
  const hasta = fromZonedTime(`${manana.toISOString().slice(0, 10)}T00:00:00`, ZONA_HORARIA);
  const { conectado, token } = await obtenerAccessTokenValido(profesionalId);
  if (conectado) {
    if (!token) return [];
    return obtenerCuposDomicilio(profesionalId, desde.toISOString(), hasta.toISOString());
  }
  const dow = new Date(`${dia}T12:00:00Z`).getUTCDay();
  const { data, error } = await supabase.from("disponibilidad_semanal").select("hora_inicio,hora_fin").eq("profesional_id", profesionalId).eq("modalidad", "domicilio").eq("dia_semana", dow);
  if (error) return [];
  return (data ?? []).map((b) => ({ inicio: fromZonedTime(`${dia}T${b.hora_inicio}`, ZONA_HORARIA).toISOString(), fin: fromZonedTime(`${dia}T${b.hora_fin}`, ZONA_HORARIA).toISOString() }));
}

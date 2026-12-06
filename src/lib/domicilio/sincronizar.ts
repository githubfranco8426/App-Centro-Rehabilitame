import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { guardarEventoDomicilio } from "@/lib/google/calendar";
import { obtenerAccessTokenValido } from "@/lib/google/tokens";
import { formatInTimeZone } from "date-fns-tz";
import { ZONA_HORARIA } from "@/lib/tiempo";

export async function sincronizarDomicilio(supabase: SupabaseClient, citaId: string): Promise<boolean> {
  try {
    const { data: c } = await supabase.from("citas").select("id,modalidad,estado,profesional_id,reserva_inicio,reserva_fin,fecha_inicio,fecha_fin,traslado_antes,traslado_despues,google_event_id,google_event_profesional_id,google_sync_generacion").eq("id", citaId).single();
    if (!c || c.modalidad !== "domicilio") return false;
    const id = `d${c.id.replaceAll("-", "")}${c.google_sync_generacion.toString(16)}`;
    if (c.google_event_id && c.google_event_profesional_id && (c.google_event_profesional_id !== c.profesional_id || c.google_event_id !== id)) {
      if (!await guardarEventoDomicilio(c.google_event_profesional_id, c.google_event_id, null)) {
        await supabase.from("citas").update({ google_sync_estado: "error" }).eq("id", citaId);
        return false;
      }
    }
    const { conectado } = await obtenerAccessTokenValido(c.profesional_id);
    if (!conectado) {
      await supabase.from("citas").update({ google_sync_estado: "no_aplica", google_event_id: null, google_event_profesional_id: null }).eq("id", citaId);
      return true;
    }
    const ok = await guardarEventoDomicilio(c.profesional_id, id, c.estado === "cancelada" ? null : {
      resumen: "Evaluación domiciliaria — rehabilita.me",
      descripcion: `Atención: ${formatInTimeZone(c.fecha_inicio, ZONA_HORARIA, "dd/MM/yyyy HH:mm")} a ${formatInTimeZone(c.fecha_fin, ZONA_HORARIA, "HH:mm")}. Traslado: ${c.traslado_antes} min antes y ${c.traslado_despues} min después.`,
      inicioIso: c.reserva_inicio, finIso: c.reserva_fin,
    });
    const { data: updated, error } = await supabase.from("citas").update({ google_sync_estado: ok ? "sincronizado" : "error",
      google_event_id: id, google_event_profesional_id: c.profesional_id }).eq("id", citaId).eq("estado", c.estado).eq("fecha_inicio", c.fecha_inicio).eq("profesional_id", c.profesional_id).select("id");
    if (error) return false;
    if (!updated?.length) {
      // Si cambió mientras Google respondía, volver a sincronizar su estado actual.
      await supabase.from("citas").update({ google_sync_estado: "error" }).eq("id", citaId);
      return false;
    }
    return ok;
  } catch {
    try { await supabase.from("citas").update({ google_sync_estado: "error" }).eq("id", citaId); } catch { /* La cita ya está guardada; conservar el estado pendiente para reintento. */ }
    return false;
  }
}

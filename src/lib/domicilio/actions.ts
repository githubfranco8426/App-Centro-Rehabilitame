"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notificarSolicitudDomiciliaria } from "@/lib/email/aviso-domicilio";
import { fromZonedTime } from "date-fns-tz";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "./acceso";
import { solicitudSchema, agendarSchema, reagendarSchema, ResultadoSolicitud } from "./validaciones";
import { obtenerBloquesDomicilio } from "./disponibilidad";
import { sincronizarDomicilio } from "./sincronizar";
import { ZONA_HORARIA } from "@/lib/tiempo";

export async function enviarSolicitud(formData: FormData): Promise<ResultadoSolicitud> {
  if (formData.get("website")) return { error: "No se pudo enviar. Intenta nuevamente." };
  const parsed = solicitudSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  try {
    const secret = process.env.SOLICITUDES_HASH_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return { error: "El servicio de solicitudes no está disponible. Contáctanos por WhatsApp." };
    const hash = (text: string) => createHmac("sha256", secret).update(text).digest("hex");
    const { envioId, ...datos } = parsed.data;
    const h = await headers();
    // Vercel sobrescribe este encabezado; en otros hosts se limita por teléfono.
    const ip = process.env.VERCEL ? h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : undefined;
    const claves = [`telefono:${hash(datos.contactoTelefono)}`, ...(ip ? [`ip:${hash(ip)}`] : [])];
    const huella = hash(JSON.stringify(datos));
    const { data: solicitudId, error } = await createAdminClient().rpc("recibir_solicitud_domiciliaria", { p_envio: envioId, p_huella: huella, p_claves: claves, p_datos: datos });
    if (error) {
      return { error: error.message.startsWith("Has enviado varias") ? error.message : "No pudimos guardar tu solicitud. Intenta nuevamente o contáctanos por WhatsApp." };
    }
    revalidatePath("/admin/solicitudes-domiciliarias");
    // La confirmación depende del guardado, nunca del proveedor de correo.
    try {
      after(async () => {
        try { await notificarSolicitudDomiciliaria(solicitudId); }
        catch { console.error("No se pudo procesar el aviso domiciliario."); }
        revalidatePath(`/admin/solicitudes-domiciliarias/${solicitudId}`);
      });
    } catch { console.error("Aviso domiciliario pendiente de reintento en el panel."); }
    return { success: true };
  } catch {
    return { error: "No pudimos guardar tu solicitud. Tus datos siguen aquí para intentarlo nuevamente." };
  }
}

export async function reintentarAvisoDomiciliario(id: string): Promise<ResultadoSolicitud> {
  try {
    await requireAdmin();
    if (!z.uuid().safeParse(id).success) return { error: "Solicitud inválida." };
    const enviado = await notificarSolicitudDomiciliaria(id);
    revalidatePath(`/admin/solicitudes-domiciliarias/${id}`);
    return enviado ? { success: true } : { error: "El aviso no pudo enviarse o sigue en proceso. Si el primer intento fue hace más de 23 horas, revisa el envío en Resend antes de repetirlo." };
  } catch { return { error: "No se pudo reintentar el aviso. La solicitud sigue guardada." }; }
}

export async function guardarSolicitud(id: string, formData: FormData): Promise<ResultadoSolicitud> {
  const parsed = z.object({
    estado: z.enum(["nueva", "en_coordinacion", "agendada", "cerrada"]),
    responsable: z.union([z.uuid(), z.literal("")]), notas: z.string().trim().max(5000), motivoCierre: z.string().trim().max(500),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa el estado, responsable y notas." };
  if (parsed.data.estado === "cerrada" && !parsed.data.motivoCierre) return { error: "Indica por qué se cierra la solicitud." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("solicitudes_domiciliarias").update({ estado: parsed.data.estado, responsable_id: parsed.data.responsable || null,
      notas: parsed.data.notas, motivo_cierre: parsed.data.motivoCierre || null }).eq("id", id);
    if (error) return { error: "No se pudo guardar. Comprueba que no exista una cita activa y que el responsable sea administrador." };
    revalidatePath("/admin/solicitudes-domiciliarias");
    return { success: true };
  } catch { return { error: "No se pudo guardar. Comprueba tu sesión." }; }
}

export async function agendarSolicitud(id: string, formData: FormData): Promise<ResultadoSolicitud> {
  const parsed = agendarSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Completa los datos." };
  let citaId: string;
  try {
    const supabase = await requireAdmin();
    const inicio = fromZonedTime(parsed.data.fechaInicio, ZONA_HORARIA);
    if (isNaN(inicio.getTime()) || inicio.getTime() <= Date.now()) return { error: "Elige una fecha futura válida." };
    const bloques = await obtenerBloquesDomicilio(supabase, parsed.data.profesionalId, inicio);
    if (!bloques.length) return { error: "Sin cupos domiciliarios válidos. Revisa la disponibilidad o la conexión de Google." };
    const { data, error } = await supabase.rpc("agendar_evaluacion_domiciliaria", { p_solicitud: id, p_datos: { ...parsed.data, fechaInicio: inicio.toISOString() }, p_bloques: bloques });
    if (error || !data) return { error: mensajeAgenda(error?.code, error?.message) };
    citaId = data;
    await sincronizarDomicilio(supabase, citaId);
  } catch { return { error: "No se pudo agendar. Comprueba tu sesión e intenta nuevamente." }; }
  revalidatePath("/admin"); revalidatePath("/admin/solicitudes-domiciliarias");
  redirect(`/admin/citas/${citaId}`);
}

function mensajeAgenda(code?: string, message?: string) {
  if (code === "23P01") return "Ese intervalo coincide con otra atención o traslado. Elige otro horario.";
  if (code === "P0001") return message ?? "El horario no está disponible.";
  return "No se pudo agendar. Revisa los datos y la disponibilidad.";
}

export async function gestionarCitaDomiciliaria(id: string, formData: FormData): Promise<ResultadoSolicitud> {
  try {
    const supabase = await requireAdmin();
    const { data: cita } = await supabase.from("citas").select("profesional_id,modalidad,estado").eq("id", id).single();
    if (!cita || cita.modalidad !== "domicilio") return { error: "No se encontró la visita." };
    if (formData.get("accion") === "reagendar") {
      const parsed = reagendarSchema.safeParse(Object.fromEntries(formData));
      if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el horario." };
      const inicio = fromZonedTime(parsed.data.fechaInicio, ZONA_HORARIA);
      if (isNaN(inicio.getTime()) || inicio.getTime() <= Date.now()) return { error: "Elige una fecha futura válida." };
      const bloques = await obtenerBloquesDomicilio(supabase, cita.profesional_id, inicio);
      if (!bloques.length) return { error: "Sin cupos domiciliarios válidos para esa fecha." };
      const { error } = await supabase.rpc("reagendar_cita_domiciliaria", { p_cita: id, p_datos: { ...parsed.data, fechaInicio: inicio.toISOString() }, p_bloques: bloques });
      if (error) return { error: mensajeAgenda(error.code, error.message) };
    } else {
      const estado = z.enum(["cancelada", "completada", "no_asistio"]).safeParse(formData.get("estado"));
      if (!estado.success || cita.estado !== "confirmada") return { error: "Sólo puedes actualizar una visita confirmada." };
      const { error } = await supabase.rpc("estado_cita_domiciliaria", { p_cita: id, p_estado: estado.data });
      if (error) return { error: "No se pudo actualizar la visita." };
    }
    await sincronizarDomicilio(supabase, id);
    revalidatePath("/admin"); revalidatePath("/admin/tabla"); revalidatePath("/admin/solicitudes-domiciliarias"); revalidatePath(`/admin/citas/${id}`);
    return { success: true };
  } catch { return { error: "No se pudo actualizar la visita. Comprueba tu sesión." }; }
}

export async function reintentarSincronizacion(id: string): Promise<ResultadoSolicitud> {
  try {
    const supabase = await requireAdmin();
    const ok = await sincronizarDomicilio(supabase, id);
    revalidatePath(`/admin/citas/${id}`);
    return ok ? { success: true } : { error: "Google todavía no pudo sincronizar. Revisa la conexión del profesional." };
  } catch { return { error: "No se pudo sincronizar. Comprueba tu sesión." }; }
}

export async function habilitarDomicilio(formData: FormData): Promise<void> {
  const supabase = await requireAdmin();
  const habilitado = formData.get("habilitado") === "on";
  if (habilitado) {
    const { data: profesionales } = await supabase.from("profesionales").select("id,especialidad_id").eq("activo", true).eq("domicilio_habilitado", true);
    const { data: servicios } = await supabase.from("servicios").select("especialidad_id").eq("activo", true).eq("domicilio_habilitado", true);
    let listo = false;
    for (const p of profesionales ?? []) {
      if (!servicios?.some((s) => s.especialidad_id === p.especialidad_id)) continue;
      for (let day = 0; day < 14 && !listo; day++) {
        const fecha = new Date(Date.now() + day * 86400000);
        const bloques = await obtenerBloquesDomicilio(supabase, p.id, fecha);
        listo = bloques.some((b) => new Date(b.fin).getTime() > Date.now() && new Date(b.fin).getTime() - Math.max(new Date(b.inicio).getTime(), Date.now()) >= 15 * 60000);
      }
      if (listo) break;
    }
    if (!listo) redirect("/admin/solicitudes-domiciliarias?error=" + encodeURIComponent("Configura un profesional activo, un servicio de su especialidad y cupos domiciliarios dentro de los próximos 14 días."));
  }
  const { error } = await supabase.from("configuracion_domicilio").update({ habilitado }).eq("id", true);
  if (error) redirect("/admin/solicitudes-domiciliarias?error=" + encodeURIComponent("No se pudo guardar la configuración. Verifica que la migración esté aplicada."));
  revalidatePath("/", "layout");
  redirect("/admin/solicitudes-domiciliarias");
}

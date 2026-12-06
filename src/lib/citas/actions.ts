"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rutSchema, datosContactoSchema, contactoReservaSchema, datosNinoSchema, type DatosNinoInput } from "@/lib/validaciones/auth";
import { obtenerSlotsDisponibles } from "./disponibilidad";
import { esServicioDomiciliario } from "./modalidad";
import { formatearRut } from "@/lib/validaciones/rut";
import { ZONA_HORARIA } from "@/lib/tiempo";
import { LEAD_TIME_MINUTOS_PACIENTE, puedeGestionarCita } from "@/lib/citas/reglas";
import { notificarCambioCita } from "@/lib/email/notificar";
import { sincronizarCancelacion, sincronizarCreacion } from "@/lib/google/sincronizar";
import { unico } from "@/lib/utils";
import {
  guardarContactoBorrador,
  obtenerContactoBorrador,
  obtenerContactoCompleto,
} from "@/lib/citas/borrador-contacto";
import type { SupabaseClient } from "@supabase/supabase-js";

const reservaSchema = z.object({
  servicioId: z.uuid(),
  profesionalId: z.uuid(),
  fechaInicio: z.string().min(1),
  fechaFin: z.string().min(1),
});

async function crearCita(
  supabase: SupabaseClient,
  pacienteId: string,
  reserva: z.infer<typeof reservaSchema>,
  nino?: DatosNinoInput,
): Promise<{ error: string } | { citaId: string }> {
  const { data, error } = await supabase
    .from("citas")
    .insert({
      paciente_id: pacienteId,
      profesional_id: reserva.profesionalId,
      servicio_id: reserva.servicioId,
      fecha_inicio: reserva.fechaInicio,
      fecha_fin: reserva.fechaFin,
      estado: "pendiente",
      creada_por: pacienteId,
      ...(nino ? { nino_nombre: nino.ninoNombre, nino_fecha_nacimiento: nino.ninoFechaNacimiento } : {}),
    })
    .select("id")
    .single();

  if (error || !data) {
    if (error?.code === "23P01") {
      return { error: "Ese horario ya no está disponible. Elige otro." };
    }
    return { error: "No se pudo crear la reserva: " + (error?.message ?? "") };
  }
  return { citaId: data.id };
}

function parseReserva(formData: FormData) {
  return reservaSchema.safeParse({
    servicioId: formData.get("servicioId"),
    profesionalId: formData.get("profesionalId"),
    fechaInicio: formData.get("fechaInicio"),
    fechaFin: formData.get("fechaFin"),
  });
}

/**
 * Paso 1a de /reservar/identificacion: solo pide el RUT. Si ya existe un
 * paciente con ese RUT (reservó antes), reutiliza sus datos guardados y
 * salta directo a elegir servicio — solo a un paciente nuevo se le piden
 * nombre/teléfono/email (ver completarIdentificacion). La búsqueda usa el
 * cliente admin porque un visitante anónimo no tiene permiso para leer
 * `profiles` vía RLS.
 */
export async function identificarPorRut(formData: FormData) {
  const especialidadId = formData.get("especialidadId")?.toString();
  const parsed = rutSchema.safeParse({ rut: formData.get("rut") });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "RUT inválido." };
  }

  const rut = formatearRut(parsed.data.rut);
  const admin = createAdminClient();
  const { data: perfil } = await admin
    .from("profiles")
    .select("nombre, telefono, email")
    .eq("rut", rut)
    .maybeSingle();

  if (perfil) {
    await guardarContactoBorrador({
      rut,
      nombre: perfil.nombre,
      telefono: perfil.telefono ?? "",
      email: perfil.email,
    });
    redirect(especialidadId ? `/reservar?especialidad=${especialidadId}` : "/reservar");
  }

  await guardarContactoBorrador({ rut });
  redirect(
    especialidadId
      ? `/reservar/identificacion?especialidad=${especialidadId}`
      : "/reservar/identificacion",
  );
}

/**
 * Paso 1b de /reservar/identificacion: solo se muestra cuando el RUT no
 * coincide con ningún paciente existente. Completa nombre/teléfono/email en
 * la misma cookie que ya tiene el RUT.
 */
export async function completarIdentificacion(formData: FormData) {
  const especialidadId = formData.get("especialidadId")?.toString();
  const actual = await obtenerContactoBorrador();

  if (!actual?.rut) {
    redirect(
      especialidadId
        ? `/reservar/identificacion?especialidad=${especialidadId}`
        : "/reservar/identificacion",
    );
  }

  const datos = datosContactoSchema.safeParse({
    nombre: formData.get("nombre"),
    telefono: formData.get("telefono"),
    email: formData.get("email"),
  });

  if (!datos.success) {
    return { error: datos.error.issues[0]?.message ?? "Datos inválidos." };
  }

  await guardarContactoBorrador({ rut: actual.rut, ...datos.data });
  redirect(especialidadId ? `/reservar?especialidad=${especialidadId}` : "/reservar");
}

/**
 * Reserva sin contraseña: los datos de contacto ya se guardaron en la
 * cookie de /reservar/identificacion (ver borrador-contacto.ts) — acá solo
 * se leen. Si ya existe una cuenta con ese email la reutiliza (y sincroniza
 * rut/nombre/teléfono por si cambiaron); si no, la crea vía admin API (sin
 * contraseña). La cita se inserta con el cliente admin porque en este punto
 * el navegador todavía no tiene sesión — luego se manda un link mágico para
 * que el paciente pueda entrar a "Mis horas" sin necesitar contraseña nunca.
 */
export async function reservarConContacto(formData: FormData) {
  const reserva = parseReserva(formData);
  // Datos en la confirmación; los enlaces anteriores conservan su borrador.
  const datos = contactoReservaSchema.safeParse(formData.has("rut") ? Object.fromEntries(formData) : await obtenerContactoCompleto());

  if (!reserva.success) {
    return { error: "El horario elegido ya no es válido. Vuelve a intentarlo." };
  }
  if (!datos.success) {
    return { error: datos.error.issues[0]?.message ?? "Completa tus datos para confirmar." };
  }
  const contacto = { ...datos.data, rut: formatearRut(datos.data.rut) };
  // Conservar los datos también si debe volver a elegir un horario.
  // La confirmación ya no redirige cuando falta identificación previa.
  await guardarContactoBorrador(contacto);

  const admin = createAdminClient();
  const inicio = new Date(reserva.data.fechaInicio);
  const fin = new Date(reserva.data.fechaFin);
  if (!Number.isFinite(inicio.getTime()) || !Number.isFinite(fin.getTime()) || inicio.getTime() <= Date.now()) return { error: "Ese horario ya no está disponible. Elige otro." };
  const [{ data: servicio }, { data: profesional }] = await Promise.all([
    admin.from("servicios").select("especialidad_id,nombre,linea").eq("id", reserva.data.servicioId).eq("activo", true).maybeSingle(),
    admin.from("profesionales").select("especialidad_id").eq("id", reserva.data.profesionalId).eq("activo", true).maybeSingle(),
  ]);
  if (!servicio || !profesional || servicio.especialidad_id !== profesional.especialidad_id) return { error: "Esta atención ya no está disponible. Elige otra." };
  let nino: DatosNinoInput | undefined;
  if (servicio.linea === "kids") {
    const datosNino = datosNinoSchema.safeParse({
      ninoNombre: formData.get("ninoNombre"),
      ninoFechaNacimiento: formData.get("ninoFechaNacimiento"),
    });
    if (!datosNino.success) return { error: datosNino.error.issues[0]?.message ?? "Completa los datos del niño o niña." };
    nino = datosNino.data;
  }
  if (esServicioDomiciliario(servicio.nombre)) return { error: "Para atención a domicilio, solicita una evaluación domiciliaria. El equipo coordinará el profesional, el valor y el horario." };
  const fechaStr = formatInTimeZone(inicio, ZONA_HORARIA, "yyyy-MM-dd");
  const slots = await obtenerSlotsDisponibles(admin, { profesionalId: reserva.data.profesionalId, servicioId: reserva.data.servicioId, fecha: fromZonedTime(`${fechaStr}T12:00:00`, ZONA_HORARIA), fechaStr });
  if (!slots.some((s) => Date.parse(s.slot_inicio) === inicio.getTime() && Date.parse(s.slot_fin) === fin.getTime())) return { error: "Ese horario ya no está disponible. Cambia el horario; tus datos siguen aquí." };

  const { data: perfilExistente } = await admin
    .from("profiles")
    .select("id")
    .eq("email", contacto.email)
    .maybeSingle();

  let pacienteId = perfilExistente?.id as string | undefined;

  if (!pacienteId) {
    const { data: nuevoUsuario, error: crearError } = await admin.auth.admin.createUser({
      email: contacto.email,
      email_confirm: true,
      user_metadata: { nombre: contacto.nombre, telefono: contacto.telefono, rut: contacto.rut },
    });
    if (crearError || !nuevoUsuario.user) {
      return { error: "No pudimos confirmar la reserva. Revisa tu correo e intenta nuevamente." };
    }
    pacienteId = nuevoUsuario.user.id;
  } else {
    await admin
      .from("profiles")
      .update({ nombre: contacto.nombre, telefono: contacto.telefono, rut: contacto.rut })
      .eq("id", pacienteId);
  }

  const resultado = await crearCita(admin, pacienteId, reserva.data, nino);
  if ("error" in resultado) {
    return { error: resultado.error };
  }

  await notificarCambioCita(admin, resultado.citaId, "confirmacion");
  await sincronizarCreacion(admin, resultado.citaId);

  const headersList = await headers();
  const origin = headersList.get("origin") ?? `https://${headersList.get("host")}`;
  const supabase = await createClient();
  const { error: otpError } = await supabase.auth.signInWithOtp({
    email: contacto.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/api/auth/callback` },
  });
  // La cita ya quedó creada aunque esto falle (ver notificarCambioCita arriba);
  // solo dejamos rastro en logs para poder ayudar a un paciente que reclame no
  // haber recibido el link mágico.
  if (otpError) {
    console.error(
      `No se pudo enviar el link mágico a ${contacto.email} (cita ${resultado.citaId}): ${otpError.message}`,
    );
  }

  // Ojo: NO se limpia la cookie de identificación acá. Escribir cookies
  // dentro de una Server Action invalida el Router Cache y fuerza que Next
  // vuelva a renderizar esta misma página del lado del servidor antes de
  // que el cliente llegue a mostrar "¡Reserva confirmada!" — como esa
  // página redirige a /reservar/identificacion si no hay cookie, el
  // resultado exitoso nunca llegaba a verse. La cookie ya expira sola a
  // los 30 minutos (ver borrador-contacto.ts).
  return { success: true as const, citaId: resultado.citaId };
}

const ESTADOS_CITA = ["pendiente", "confirmada", "cancelada", "completada", "no_asistio"] as const;

const cambiarEstadoSchema = z.object({
  estado: z.enum(ESTADOS_CITA),
});

export async function cambiarEstadoCita(citaId: string, formData: FormData): Promise<void> {
  const path = `/admin/citas/${citaId}`;
  const parsed = cambiarEstadoSchema.safeParse({ estado: formData.get("estado") });
  if (!parsed.success) {
    redirect(`${path}?error=${encodeURIComponent("Estado inválido.")}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const update: { estado: (typeof ESTADOS_CITA)[number]; cancelada_por?: string } = {
    estado: parsed.data.estado,
  };
  if (parsed.data.estado === "cancelada") {
    update.cancelada_por = user?.id;
  }

  const { data: actualizada, error } = await supabase.from("citas").update(update).eq("id", citaId).eq("modalidad", "consulta").select("id").maybeSingle();
  if (error || !actualizada) {
    redirect(`${path}?error=${encodeURIComponent("No se pudo actualizar la cita. Revisa tu sesión e intenta nuevamente.")}`);
  }

  if (parsed.data.estado === "cancelada") {
    await notificarCambioCita(supabase, citaId, "cancelacion");
    await sincronizarCancelacion(supabase, citaId);
  }

  revalidatePath(path);
  revalidatePath("/admin");
  redirect(path);
}

const reagendarAdminSchema = z.object({
  fechaInicio: z.string().min(1),
});

export async function reagendarCitaAdmin(citaId: string, formData: FormData): Promise<void> {
  const path = `/admin/citas/${citaId}`;
  const parsed = reagendarAdminSchema.safeParse({ fechaInicio: formData.get("fechaInicio") });
  if (!parsed.success) {
    redirect(`${path}?error=${encodeURIComponent("Fecha inválida.")}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: citaOriginal, error: fetchError } = await supabase
    .from("citas")
    .select("paciente_id, profesional_id, servicio_id, fecha_inicio, servicios(duracion_minutos)")
    .eq("id", citaId)
    .eq("modalidad", "consulta")
    .single();

  if (fetchError || !citaOriginal) {
    redirect(`${path}?error=${encodeURIComponent("No se encontró la cita.")}`);
  }

  const servicio = unico(citaOriginal.servicios);
  const duracionMinutos = servicio?.duracion_minutos ?? 30;

  const nuevaFechaInicio = fromZonedTime(parsed.data.fechaInicio, ZONA_HORARIA);
  const nuevaFechaFin = new Date(nuevaFechaInicio.getTime() + duracionMinutos * 60_000);

  // Se crea la nueva cita ANTES de cancelar la original: si el horario elegido
  // choca con el constraint anti-colisión, la original queda intacta.
  const { data: nuevaCita, error: insertError } = await supabase
    .from("citas")
    .insert({
      paciente_id: citaOriginal.paciente_id,
      profesional_id: citaOriginal.profesional_id,
      servicio_id: citaOriginal.servicio_id,
      fecha_inicio: nuevaFechaInicio.toISOString(),
      fecha_fin: nuevaFechaFin.toISOString(),
      estado: "confirmada",
      creada_por: user?.id,
    })
    .select("id")
    .single();

  if (insertError || !nuevaCita) {
    const mensaje =
      insertError?.code === "23P01"
        ? "Ese horario ya está ocupado por otra cita."
        : "No se pudo reagendar: " + (insertError?.message ?? "");
    redirect(`${path}?error=${encodeURIComponent(mensaje)}`);
  }

  await supabase
    .from("citas")
    .update({ estado: "cancelada", cancelada_por: user?.id })
    .eq("id", citaId);

  await notificarCambioCita(supabase, nuevaCita.id, "reagendamiento", {
    fechaAnteriorIso: citaOriginal.fecha_inicio,
  });
  await sincronizarCreacion(supabase, nuevaCita.id);
  await sincronizarCancelacion(supabase, citaId);

  revalidatePath("/admin");
  redirect(`/admin/citas/${nuevaCita.id}?reagendada=1`);
}

export async function cancelarCitaPaciente(citaId: string): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: cita } = await supabase
    .from("citas")
    .select("paciente_id, fecha_inicio, estado")
    .eq("id", citaId)
    .single();

  if (!cita || cita.paciente_id !== user.id) {
    redirect(`/mis-horas?error=${encodeURIComponent("No se encontró la cita.")}`);
  }

  if (!puedeGestionarCita(cita.fecha_inicio, cita.estado)) {
    redirect(
      `/mis-horas?error=${encodeURIComponent(
        `Para cancelar necesitas avisar con al menos ${LEAD_TIME_MINUTOS_PACIENTE / 60} horas de anticipación.`,
      )}`,
    );
  }

  const { data: cancelada, error: cancelError } = await supabase.from("citas").update({ estado: "cancelada", cancelada_por: user.id }).eq("id", citaId).eq("paciente_id", user.id).eq("estado", cita.estado).select("id").maybeSingle();
  if (cancelError || !cancelada) {
    redirect(`/mis-horas?error=${encodeURIComponent("No se pudo cancelar la cita. Revisa su estado e intenta nuevamente.")}`);
  }
  await notificarCambioCita(supabase, citaId, "cancelacion");
  await sincronizarCancelacion(supabase, citaId);

  revalidatePath("/mis-horas");
  redirect("/mis-horas?cancelada=1");
}

export async function reagendarCitaPaciente(
  citaId: string,
  fechaInicio: string,
  fechaFin: string,
): Promise<void> {
  const path = `/mis-horas/${citaId}/reagendar`;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: cita } = await supabase
    .from("citas")
    .select("paciente_id, profesional_id, servicio_id, fecha_inicio, estado")
    .eq("id", citaId)
    .single();

  if (!cita || cita.paciente_id !== user.id) {
    redirect(`/mis-horas?error=${encodeURIComponent("No se encontró la cita.")}`);
  }

  if (!puedeGestionarCita(cita.fecha_inicio, cita.estado)) {
    redirect(
      `/mis-horas?error=${encodeURIComponent(
        `Para reagendar necesitas avisar con al menos ${LEAD_TIME_MINUTOS_PACIENTE / 60} horas de anticipación.`,
      )}`,
    );
  }

  // Se crea la nueva cita ANTES de cancelar la original: si el horario elegido
  // choca con el constraint anti-colisión, la original queda intacta.
  const { data: nuevaCita, error: insertError } = await supabase
    .from("citas")
    .insert({
      paciente_id: user.id,
      profesional_id: cita.profesional_id,
      servicio_id: cita.servicio_id,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      estado: "pendiente",
      creada_por: user.id,
    })
    .select("id")
    .single();

  if (insertError || !nuevaCita) {
    const mensaje =
      insertError?.code === "23P01"
        ? "Ese horario ya no está disponible. Elige otro."
        : "No se pudo reagendar: " + (insertError?.message ?? "");
    redirect(`${path}?error=${encodeURIComponent(mensaje)}`);
  }

  await supabase.from("citas").update({ estado: "cancelada", cancelada_por: user.id }).eq("id", citaId);
  await notificarCambioCita(supabase, nuevaCita.id, "reagendamiento", {
    fechaAnteriorIso: cita.fecha_inicio,
  });
  await sincronizarCreacion(supabase, nuevaCita.id);
  await sincronizarCancelacion(supabase, citaId);

  revalidatePath("/mis-horas");
  redirect("/mis-horas?reagendada=1");
}

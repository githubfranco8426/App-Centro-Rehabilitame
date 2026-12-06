import { nombreAtendido } from "@/lib/citas/nino";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatInTimeZone } from "date-fns-tz";
import { es } from "date-fns/locale";
import { ZONA_HORARIA } from "@/lib/tiempo";
import { unico } from "@/lib/utils";
import { getResendClient, EMAIL_FROM, ADMIN_NOTIFICATION_EMAIL } from "./resend";
import { ConfirmacionEmail } from "./plantillas/confirmacion";
import { CancelacionEmail } from "./plantillas/cancelacion";
import { ReagendamientoEmail } from "./plantillas/reagendamiento";
import { NuevaReservaAdminEmail } from "./plantillas/nueva-reserva-admin";
import { entregarAvisosConsulta } from "./entrega-consulta";

export type TipoNotificacion = "confirmacion" | "cancelacion" | "reagendamiento";

const ASUNTOS: Record<TipoNotificacion, string> = {
  confirmacion: "Tu hora está confirmada | Rehabilítame",
  cancelacion: "Tu hora fue cancelada | Rehabilítame",
  reagendamiento: "Nuevo horario confirmado | Rehabilítame",
};

function formatearFecha(iso: string) {
  return formatInTimeZone(new Date(iso), ZONA_HORARIA, "EEEE d 'de' MMMM, HH:mm 'hs'", { locale: es });
}

/**
 * Manda el email de confirmación/cancelación/reagendamiento para una cita y
 * registra el resultado en notificaciones_log. Nunca lanza — un email que
 * falla no puede tumbar el flujo de reserva/cancelación/reagendamiento.
 */
export async function notificarCambioCita(
  supabase: SupabaseClient,
  citaId: string,
  tipo: TipoNotificacion,
  opts?: { fechaAnteriorIso?: string },
): Promise<void> {
  let exito = false;
  let errorMensaje: string | null = null;

  try {
    const { data: cita } = await supabase
      .from("citas")
      .select(
        "fecha_inicio, nino_nombre, nino_fecha_nacimiento, profiles!citas_paciente_id_fkey(nombre, email, telefono), profesionales(nombre, especialidades(nombre), sedes(nombre, direccion)), servicios(nombre)",
      )
      .eq("id", citaId)
      .eq("modalidad", "consulta")
      .single();

    if (!cita) throw new Error("No se encontró la cita para notificar.");

    const paciente = unico(cita.profiles);
    const profesional = unico(cita.profesionales);
    const servicio = unico(cita.servicios);
    const especialidad = profesional ? unico(profesional.especialidades) : null;
    const sede = profesional ? unico(profesional.sedes) : null;

    if (!paciente) throw new Error("No se encontró el paciente para notificar.");

    const props = {
      pacienteNombre: paciente.nombre,
      pacienteTelefono: paciente.telefono ?? undefined,
      pacienteEmail: paciente.email ?? "",
      servicioNombre: `${servicio?.nombre ?? ""}${cita.nino_nombre ? ` para ${cita.nino_nombre}` : ""}`,
      profesionalNombre: profesional?.nombre ?? "",
      especialidadNombre: especialidad?.nombre ?? undefined,
      sedeNombre: sede?.nombre ?? undefined,
      sedeDireccion: sede?.direccion ?? undefined,
      fechaFormateada: formatearFecha(cita.fecha_inicio),
      fechaAnteriorFormateada: opts?.fechaAnteriorIso ? formatearFecha(opts.fechaAnteriorIso) : undefined,
    };

    const react =
      tipo === "confirmacion" ? (
        <ConfirmacionEmail {...props} />
      ) : tipo === "cancelacion" ? (
        <CancelacionEmail {...props} />
      ) : (
        <ReagendamientoEmail {...props} />
      );

    const resultado = await entregarAvisosConsulta(async () => {
      if (!paciente.email) throw new Error("Sin correo del paciente");
      return getResendClient().emails.send({
      from: EMAIL_FROM,
      to: paciente.email,
      subject: `${ASUNTOS[tipo]} · ${props.fechaFormateada}`,
      react,
      });
    }, tipo === "confirmacion" ? () => getResendClient()
        .emails.send({
          from: EMAIL_FROM,
          to: ADMIN_NOTIFICATION_EMAIL,
          subject: `${cita.nino_nombre ? "Nueva reserva Kids" : "Nueva reserva"} · ${props.fechaFormateada} | Rehabilítame`,
          react: (
            <NuevaReservaAdminEmail
              pacienteNombre={nombreAtendido(cita, props.pacienteNombre)}
              pacienteEmail={paciente.email ?? ""}
              pacienteTelefono={paciente.telefono ?? undefined}
              servicioNombre={props.servicioNombre}
              profesionalNombre={props.profesionalNombre}
              fechaFormateada={props.fechaFormateada}
            />
          ),
        }) : undefined);
    exito = resultado.exito;
    errorMensaje = resultado.error;
  } catch (err) {
    errorMensaje = err instanceof Error ? err.message : "Error desconocido";
  }

  try {
    const { error: logError } = await supabase
      .from("notificaciones_log")
      .insert({ cita_id: citaId, tipo, exito, error: errorMensaje });
    if (logError) console.error("No se pudo registrar el resultado del correo de consulta.");
  } catch {
    // Si ni el log se pudo guardar, no hay nada más que hacer acá.
  }
}

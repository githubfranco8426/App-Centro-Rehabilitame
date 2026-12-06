import Link from "next/link";
import { ActionForm } from "./action-form";
import { gestionarCitaDomiciliaria, reintentarSincronizacion } from "@/lib/domicilio/actions";
import { Input } from "@/components/ui/input";
import { formatInTimeZone } from "date-fns-tz";
import { ZONA_HORARIA } from "@/lib/tiempo";
import { formatCLP } from "@/lib/dinero";
import { unico } from "@/lib/utils";

export type CitaDomicilio = {
  id: string; fecha_inicio: string; fecha_fin: string; estado: string; solicitud_id: string;
  direccion_domicilio: string; comuna_domicilio: string; contacto_nombre: string; contacto_telefono: string;
  valor_acordado: number; traslado_antes: number; traslado_despues: number; google_sync_estado: string;
  aceptacion_familia_at: string; pacientes_domiciliarios: { nombre: string; rut: string } | { nombre: string; rut: string }[] | null;
  profesionales: { nombre: string } | { nombre: string }[] | null;
  servicios: { nombre: string; duracion_minutos: number } | { nombre: string; duracion_minutos: number }[] | null;
};
export function CitaDomicilioDetalle({ cita: c }: { cita: CitaDomicilio }) {
  const mensaje = `Hola ${c.contacto_nombre}. Confirmamos la evaluación domiciliaria de ${unico(c.pacientes_domiciliarios)?.nombre} con ${unico(c.profesionales)?.nombre} el ${formatInTimeZone(c.fecha_inicio, ZONA_HORARIA, "dd/MM/yyyy 'a las' HH:mm")}, en ${c.direccion_domicilio}, ${c.comuna_domicilio}. Valor acordado: ${formatCLP(c.valor_acordado)}. Para cambios, responde por este medio.`;
  return <main className="mx-auto w-full max-w-2xl space-y-6 px-5 py-8">
    <Link href={`/admin/solicitudes-domiciliarias/${c.solicitud_id}`} className="text-sm text-primary underline">Ver solicitud y coordinación</Link>
    <h1 className="font-heading text-2xl font-semibold">Evaluación domiciliaria</h1>
    <section className="space-y-3 rounded-xl border bg-background p-5">
      <h2 className="text-lg font-semibold">{unico(c.pacientes_domiciliarios)?.nombre}</h2>
      <p>Profesional: {unico(c.profesionales)?.nombre} · {unico(c.servicios)?.nombre}</p>
      <p>{formatInTimeZone(c.fecha_inicio, ZONA_HORARIA, "dd/MM/yyyy HH:mm")} — {formatInTimeZone(c.fecha_fin, ZONA_HORARIA, "HH:mm")} · {c.estado}</p>
      <p>{c.direccion_domicilio}, {c.comuna_domicilio}</p>
      <p className="text-sm">Atención: {Math.round((new Date(c.fecha_fin).getTime() - new Date(c.fecha_inicio).getTime()) / 60000)} min. Traslado: {c.traslado_antes} min antes y {c.traslado_despues} min después.</p>
      <p>Valor acordado: {formatCLP(c.valor_acordado)}</p>
      <p className="text-sm">Aceptación registrada: {formatInTimeZone(c.aceptacion_familia_at, ZONA_HORARIA, "dd/MM/yyyy HH:mm")}</p>
      <p className="text-sm">Contacto: {c.contacto_nombre} · +{c.contacto_telefono}</p>
      {c.estado === "confirmada" && <a href={`https://wa.me/${c.contacto_telefono}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer" className="inline-block text-primary underline">Preparar confirmación por WhatsApp</a>}
      <p className="text-xs text-muted-foreground">Revisa el mensaje y envíalo manualmente.</p>
    </section>
    <section className="rounded-xl border bg-background p-5"><h2 className="mb-3 font-semibold">Google Calendar</h2>
      <p className="mb-4 text-sm">{{ no_aplica: "Sin calendario conectado; la visita está guardada en la agenda.", pendiente: "Sincronización pendiente.", sincronizado: "Sincronización completada.", error: "La visita está guardada, pero Google no pudo sincronizar. Revisa la conexión y reintenta." }[c.google_sync_estado]}</p>
      {(c.google_sync_estado === "error" || c.google_sync_estado === "pendiente") && <ActionForm action={reintentarSincronizacion.bind(null, c.id)} label="Reintentar sincronización" />}
    </section>
    {c.estado === "confirmada" && <>
      <section className="rounded-xl border bg-background p-5"><h2 className="mb-4 font-semibold">Reagendar visita</h2>
        <ActionForm action={gestionarCitaDomiciliaria.bind(null, c.id)} label="Guardar nuevo horario">
          <input type="hidden" name="accion" value="reagendar" />
          <label className="grid gap-2 text-sm">Nueva fecha y hora (Chile)<Input name="fechaInicio" type="datetime-local" required defaultValue={formatInTimeZone(c.fecha_inicio, ZONA_HORARIA, "yyyy-MM-dd'T'HH:mm")} /></label>
          <label className="grid gap-2 text-sm">Duración (min)<Input name="duracion" type="number" required min={15} max={240} defaultValue={Math.round((new Date(c.fecha_fin).getTime() - new Date(c.fecha_inicio).getTime()) / 60000)} /></label>
          <label className="grid gap-2 text-sm">Traslado antes (min)<Input name="trasladoAntes" type="number" required min={0} max={240} defaultValue={c.traslado_antes} /></label>
          <label className="grid gap-2 text-sm">Traslado después (min)<Input name="trasladoDespues" type="number" required min={0} max={240} defaultValue={c.traslado_despues} /></label>
        </ActionForm>
      </section>
      <section className="rounded-xl border bg-background p-5"><h2 className="mb-4 font-semibold">Actualizar estado</h2>
        <ActionForm action={gestionarCitaDomiciliaria.bind(null, c.id)}><select name="estado" className="rounded-md border bg-background p-3"><option value="completada">Completada</option><option value="no_asistio">No asistió</option><option value="cancelada">Cancelada</option></select></ActionForm>
      </section>
    </>}
  </main>;
}

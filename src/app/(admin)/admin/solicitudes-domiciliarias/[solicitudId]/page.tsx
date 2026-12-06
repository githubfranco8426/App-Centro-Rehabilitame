import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/domicilio/acceso";
import { guardarSolicitud, reintentarAvisoDomiciliario } from "@/lib/domicilio/actions";
import { ADMIN_NOTIFICATION_EMAIL } from "@/lib/email/resend";
import { ESTADOS_SOLICITUD, NECESIDADES } from "@/lib/domicilio/validaciones";
import { ActionForm } from "@/components/domicilio/action-form";
import { AgendarForm } from "@/components/domicilio/agendar-form";
import { unico } from "@/lib/utils";

export default async function SolicitudPage({ params }: { params: Promise<{ solicitudId: string }> }) {
  const { solicitudId } = await params;
  const supabase = await requireAdmin();
  const { data: s, error } = await supabase.from("solicitudes_domiciliarias").select("id,paciente_nombre,paciente_edad,comuna,necesidad,explicacion,contacto_nombre,contacto_telefono,contacto_relacion,disponibilidad,estado,responsable_id,notas,motivo_cierre,aviso_email_estado,aviso_email_enviado_at").eq("id", solicitudId).maybeSingle();
  if (error) throw new Error("No se pudo cargar la solicitud.");
  if (!s) notFound();
  const [{ data: admins }, { data: profesionales }, { data: servicios }, { data: cita }] = await Promise.all([
    supabase.from("profiles").select("id,nombre").eq("rol", "admin").order("nombre"),
    supabase.from("profesionales").select("id,nombre,especialidad_id").eq("activo", true).eq("domicilio_habilitado", true).order("nombre"),
    supabase.from("servicios").select("id,nombre,especialidad_id,duracion_minutos").eq("activo", true).eq("domicilio_habilitado", true).order("nombre"),
    supabase.from("citas").select("id,estado,direccion_domicilio,pacientes_domiciliarios(rut)").eq("solicitud_id", solicitudId).maybeSingle(),
  ]);
  return <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">
    <Link href="/admin/solicitudes-domiciliarias" className="text-sm text-primary underline">Volver a solicitudes</Link>
    <h1 className="font-heading text-2xl font-semibold">{s.paciente_nombre}</h1>
    <section className="space-y-3 rounded-xl border bg-background p-5">
      <p>{s.paciente_edad} años · {s.comuna}</p><p className="font-medium">{NECESIDADES.find((n) => n.id === s.necesidad)?.nombre}</p>
      {s.explicacion && <p className="whitespace-pre-wrap text-sm">{s.explicacion}</p>}
      <p className="text-sm">Contacto: {s.contacto_nombre} ({s.contacto_relacion}) · +{s.contacto_telefono}</p>
      <p className="whitespace-pre-wrap text-sm">Disponibilidad: {s.disponibilidad}</p>
      <a href={`https://wa.me/${s.contacto_telefono}`} target="_blank" rel="noreferrer" className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Abrir WhatsApp del contacto</a>
      <p className="text-xs text-muted-foreground">La conversación se abre sin enviar mensajes automáticamente.</p>
    </section>
    <section className="space-y-3 rounded-xl border bg-background p-5">
      <h2 className="text-lg font-semibold">Aviso por correo</h2>
      <p className="text-sm">Destino: {ADMIN_NOTIFICATION_EMAIL}</p>
      <p className="text-sm" role="status">{s.aviso_email_estado === "enviado" ? "Enviado al servicio de correo." : s.aviso_email_estado === "error" ? "El envío falló. La solicitud sigue guardada." : s.aviso_email_estado === "enviando" ? "Envío en proceso. Si no termina, podrás reintentarlo después de 10 minutos." : "Pendiente de envío."}</p>
      {s.aviso_email_estado !== "enviado" && <ActionForm action={reintentarAvisoDomiciliario.bind(null, s.id)} label="Reintentar aviso por correo" />}
    </section>
    <section className="rounded-xl border bg-background p-5"><h2 className="mb-4 text-lg font-semibold">Coordinación</h2>
      <ActionForm action={guardarSolicitud.bind(null, s.id)}>
        <label className="grid gap-2 text-sm">Estado<select name="estado" defaultValue={s.estado} className="rounded-md border bg-background p-3">{ESTADOS_SOLICITUD.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></label>
        <label className="grid gap-2 text-sm">Administrador responsable<select name="responsable" defaultValue={s.responsable_id ?? ""} className="rounded-md border bg-background p-3"><option value="">Sin asignar</option>{admins?.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
        <label className="grid gap-2 text-sm">Notas internas<textarea name="notas" rows={5} maxLength={5000} defaultValue={s.notas} className="rounded-md border bg-background p-3" /></label>
        <label className="grid gap-2 text-sm">Motivo de cierre<textarea name="motivoCierre" rows={2} maxLength={500} defaultValue={s.motivo_cierre ?? ""} className="rounded-md border bg-background p-3" /></label>
      </ActionForm>
    </section>
    {cita && <p className="rounded-xl border p-4">Primera visita: <Link href={`/admin/citas/${cita.id}`} className="text-primary underline">Ver cita ({cita.estado})</Link></p>}
    {s.estado !== "cerrada" && (!cita || cita.estado === "cancelada") && <section className="rounded-xl border bg-background p-5"><h2 className="mb-4 text-lg font-semibold">{cita ? "Coordinar nuevamente la primera visita" : "Agendar primera visita"}</h2>
      <AgendarForm solicitudId={s.id} profesionales={profesionales ?? []} servicios={servicios ?? []} rut={unico(cita?.pacientes_domiciliarios)?.rut ?? ""} direccion={cita?.direccion_domicilio ?? ""} />
    </section>}
  </main>;
}

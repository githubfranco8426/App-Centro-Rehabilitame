import Link from "next/link";
import { requireAdmin } from "@/lib/domicilio/acceso";
import { habilitarDomicilio } from "@/lib/domicilio/actions";
import { COMUNAS, ESTADOS_SOLICITUD, NECESIDADES } from "@/lib/domicilio/validaciones";
import { Button } from "@/components/ui/button";
import { formatInTimeZone } from "date-fns-tz";
import { ZONA_HORARIA } from "@/lib/tiempo";
import { ADMIN_NOTIFICATION_EMAIL } from "@/lib/email/resend";

export default async function SolicitudesPage({ searchParams }: { searchParams: Promise<{ estado?: string; comuna?: string; responsable?: string; error?: string }> }) {
  const params = await searchParams;
  const supabase = await requireAdmin();
  const [{ data: admins }, { data: config, error: configError }] = await Promise.all([
    supabase.from("profiles").select("id,nombre").eq("rol", "admin").order("nombre"),
    supabase.from("configuracion_domicilio").select("habilitado").eq("id", true).maybeSingle(),
  ]);
  let query = supabase.from("solicitudes_domiciliarias").select("id,paciente_nombre,necesidad,comuna,contacto_nombre,estado,responsable_id,created_at,aviso_email_estado").order("created_at", { ascending: false }).limit(200);
  if (ESTADOS_SOLICITUD.some((s) => s.id === params.estado)) query = query.eq("estado", params.estado!);
  if (COMUNAS.some((c) => c === params.comuna)) query = query.eq("comuna", params.comuna!);
  if (params.responsable === "sin_asignar") query = query.is("responsable_id", null);
  else if (admins?.some((a) => a.id === params.responsable)) query = query.eq("responsable_id", params.responsable!);
  const { data: solicitudes, error } = await query;
  return <main className="mx-auto w-full max-w-5xl space-y-6 px-5 py-8">
    <h1 className="font-heading text-2xl font-semibold">Solicitudes domiciliarias</h1>
    <p className="text-sm text-muted-foreground">Las nuevas solicitudes generan un aviso a {ADMIN_NOTIFICATION_EMAIL}. Puedes revisar el envío y reintentarlo dentro de cada solicitud.</p>
    {(params.error || error || configError) && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{params.error ?? "No se pudo cargar el módulo. Verifica la conexión y que la migración domiciliaria esté aplicada."}</p>}
    {!configError && <section className="rounded-xl border bg-background p-5">
      <h2 className="font-semibold">Acceso público: {config?.habilitado ? "habilitado" : "desactivado"}</h2>
      <p className="my-3 text-sm text-muted-foreground">Actívalo después de habilitar profesionales y servicios domiciliarios y configurar disponibilidad semanal o eventos «Cupos de domicilio» en Google Calendar.</p>
      <form action={habilitarDomicilio} className="flex flex-wrap items-center gap-4"><label className="flex gap-2 text-sm"><input type="checkbox" name="habilitado" defaultChecked={config?.habilitado} />Habilitar solicitudes en la agenda pública</label><Button type="submit">Guardar configuración</Button></form>
      <div className="mt-3 flex gap-5 text-sm text-primary underline"><Link href="/admin/profesionales">Configurar profesionales</Link><Link href="/admin/servicios">Configurar servicios</Link></div>
    </section>}
    <form className="flex flex-wrap items-end gap-4">
      <label className="grid gap-2 text-sm">Estado<select name="estado" className="rounded-md border bg-background p-2" defaultValue={params.estado ?? ""}><option value="">Todos</option>{ESTADOS_SOLICITUD.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>
      <label className="grid gap-2 text-sm">Comuna<select name="comuna" className="rounded-md border bg-background p-2" defaultValue={params.comuna ?? ""}><option value="">Todas</option>{COMUNAS.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="grid gap-2 text-sm">Responsable<select name="responsable" className="rounded-md border bg-background p-2" defaultValue={params.responsable ?? ""}><option value="">Todos</option><option value="sin_asignar">Sin asignar</option>{admins?.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
      <Button type="submit" variant="outline">Filtrar</Button>
    </form>
    <p className="text-sm text-muted-foreground">{solicitudes?.length ?? 0} solicitudes · hasta 200 resultados recientes por filtro.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {solicitudes?.map((s) => <Link key={s.id} href={`/admin/solicitudes-domiciliarias/${s.id}`} className="rounded-xl border bg-background p-5 hover:border-primary">
        <p className="text-xs font-medium text-primary">{ESTADOS_SOLICITUD.find((e) => e.id === s.estado)?.nombre} · {s.comuna}</p>
        <h2 className="mt-2 font-semibold">{s.paciente_nombre}</h2>
        <p className="mt-1 text-sm">{NECESIDADES.find((n) => n.id === s.necesidad)?.nombre}</p>
        {s.aviso_email_estado !== "enviado" && <p className="mt-2 text-xs text-amber-800">Aviso por correo: {s.aviso_email_estado === "error" ? "requiere reintento" : s.aviso_email_estado === "enviando" ? "en proceso" : "pendiente"}</p>}
        <p className="mt-3 text-sm text-muted-foreground">Contacto: {s.contacto_nombre}<br />Responsable: {admins?.find((a) => a.id === s.responsable_id)?.nombre ?? "Sin asignar"}<br />{formatInTimeZone(s.created_at, ZONA_HORARIA, "dd/MM/yyyy HH:mm")}</p>
      </Link>)}
    </div>
    {!error && !solicitudes?.length && <p className="rounded-xl border p-6 text-muted-foreground">No hay solicitudes con estos filtros.</p>}
  </main>;
}

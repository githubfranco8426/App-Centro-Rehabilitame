import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { cn, unico } from "@/lib/utils";
import { formatCLP } from "@/lib/dinero";
import { iconoEspecialidad, colorEspecialidad } from "@/lib/especialidades-ui";
import { LiquidBackground } from "@/components/liquid-background";
import { ReservaPasos } from "@/components/reservar/reserva-pasos";
import { ModalidadAtencion } from "@/components/reservar/modalidad-atencion";
import { esServicioDomiciliario, descripcionAtencion } from "@/lib/citas/modalidad";
import { obtenerLinea } from "@/lib/linea";
import { CambiarLinea } from "@/components/reservar/cambiar-linea";

type ServicioRow = {
  id: string;
  nombre: string;
  duracion_minutos: number;
  precio: number | null;
};

export default async function ReservarPage({
  searchParams,
}: {
  searchParams: Promise<{ especialidad?: string; profesional?: string; modo?: string; modalidad?: string }>;
}) {
  const { especialidad: especialidadId, profesional: profesionalId, modo, modalidad } = await searchParams;
  if (modalidad === "domicilio") redirect("/solicitar-evaluacion");
  const linea = await obtenerLinea();
  const kids = linea === "kids";
  if (!especialidadId && !profesionalId && modo !== "profesional" && modalidad !== "consulta") {
    return <div className="relative flex flex-1 flex-col items-center overflow-hidden bg-zinc-50 dark:bg-black">
      <LiquidBackground photo />
      <main className="relative flex w-full max-w-3xl flex-col gap-6 px-6 py-12">
        {kids ? (
          <section className="rounded-3xl bg-primary px-6 py-7 text-primary-foreground sm:px-8 sm:py-9" aria-label="Agenda Rehabilítame Kids">
            <p className="text-sm font-bold text-primary-foreground/80">De 0 a 3 años · Iquique</p>
            <h1 className="font-heading mt-3 text-balance text-2xl font-extrabold leading-tight sm:text-3xl">Agenda la evaluación de tu hijo o hija</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-primary-foreground/85">Kinesiología y fonoaudiología infantil con Franco y Bárbara. Valor de lanzamiento $30.000 por atención.</p>
          </section>
        ) : (
          <section className="rounded-3xl bg-[#12304A] px-6 py-7 text-white sm:px-8 sm:py-9" aria-label="Agenda Rehabilitame">
            <p className="text-xs font-medium uppercase tracking-widest text-white/70">Kinesiología y Fonoaudiología</p>
            <h1 className="font-heading mt-3 text-balance text-2xl font-semibold leading-tight sm:text-3xl">Agenda tu atención con Rehabilitame</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80">Atención en consulta y rehabilitación en tu hogar, en Iquique y Alto Hospicio.</p>
          </section>
        )}
        <p className="font-heading text-lg font-semibold">¿Dónde necesitas la atención?</p>
        <ModalidadAtencion kids={kids} />
        <CambiarLinea linea={linea} />
      </main>
    </div>;
  }
  const supabase = await createClient();

  // "Buscar por profesional" resuelve a la especialidad de ese profesional
  // y de ahí en más sigue el mismo camino que "buscar por especialidad" —
  // hoy hay un solo profesional activo por especialidad.
  if (profesionalId && !especialidadId) {
    const { data: profesional } = await supabase
      .from("profesionales")
      .select("especialidad_id")
      .eq("id", profesionalId)
      .maybeSingle();
    if (profesional) redirect(`/reservar?especialidad=${profesional.especialidad_id}&profesional=${profesionalId}`);
  }

  // Los servicios y horarios se muestran antes de pedir identificación.
  if (!especialidadId) {
    if (!modo) redirect("/reservar?modo=especialidad&modalidad=consulta");

    if (modo === "profesional") {
      const { data: profesionales } = await supabase
        .from("profesionales")
        .select("id, nombre, especialidades(nombre)")
        .eq("activo", true)
        .order("nombre");

      return (
        <div className="relative flex flex-1 flex-col items-center overflow-hidden bg-zinc-50 dark:bg-black">
          <LiquidBackground photo />
          <main className="relative flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
            <div>
              <h1 className="font-heading text-2xl font-semibold tracking-tight">Reservar hora</h1>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">¿Con quién quieres atenderte?</p>
              <Link href="/reservar" className="mt-1 inline-block text-sm underline text-muted-foreground">
                ‹ Volver
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {(profesionales ?? []).map((profesional, i) => {
                const especialidadNombre = unico(profesional.especialidades)?.nombre ?? "";
                const Icono = iconoEspecialidad[especialidadNombre] ?? Activity;
                const colores = colorEspecialidad[especialidadNombre];
                return (
                  <Link
                    key={profesional.id}
                    href={`/reservar?profesional=${profesional.id}`}
                    className="animate-in fade-in slide-in-from-bottom-4 group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-white/40 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_rgb(0,0,0,0.12)] dark:border-white/10 dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)]"
                    style={{ animationDelay: `${100 + i * 80}ms`, animationDuration: "600ms" }}
                  >
                    <div className="glass-panel absolute inset-0" />
                    <div className="glass-specular absolute inset-0" />
                    <div
                      className={cn(
                        "relative flex size-11 shrink-0 items-center justify-center rounded-2xl backdrop-blur-sm",
                        colores?.badge ?? "bg-primary/15 text-primary",
                      )}
                    >
                      <Icono className="size-5" />
                    </div>
                    <div className="relative flex flex-col">
                      <span className="font-heading text-base font-medium">{profesional.nombre}</span>
                      <span className={cn("text-sm", colores?.text)}>{especialidadNombre}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </main>
        </div>
      );
    }

    const [{ data: especialidades }, { data: profesionalesActivos }, { data: serviciosActivos }] = await Promise.all([
      supabase.from("especialidades").select("id, nombre").order("created_at"),
      supabase.from("profesionales").select("especialidad_id").eq("activo", true),
      supabase.from("servicios").select("id,nombre,especialidad_id,duracion_minutos,precio").eq("activo", true).eq("linea", linea).order("nombre"),
    ]);
    const especialidadesDisponibles = (especialidades ?? []).filter(
      (especialidad) =>
        profesionalesActivos?.some((profesional) => profesional.especialidad_id === especialidad.id) &&
        serviciosActivos?.some((servicio) => servicio.especialidad_id === especialidad.id && !esServicioDomiciliario(servicio.nombre)),
    );

    return (
      <div className="relative flex flex-1 flex-col items-center overflow-hidden bg-zinc-50 dark:bg-black">
        <LiquidBackground photo />
        <main className="relative flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{kids ? "Atención infantil en consulta" : "Atención en consulta"}</h1>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              {kids ? "Elige una evaluación para ver los horarios. Si no sabes por dónde empezar, escríbenos por WhatsApp." : "¿Qué atención necesitas?"}
            </p>
            <Link href="/reservar" className="mt-1 inline-block text-sm underline text-muted-foreground">
              ‹ Cambiar lugar de atención
            </Link>
            <Link href="/reservar?modo=profesional" className="ml-5 inline-block text-sm font-medium underline text-primary">
              Prefiero elegir profesional
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">Elige tu atención. Verás los horarios antes de ingresar tus datos.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {especialidadesDisponibles.map((especialidad, i) => {
              const Icono = iconoEspecialidad[especialidad.nombre] ?? Activity;
              const colores = colorEspecialidad[especialidad.nombre];
              return (
                <section
                  key={especialidad.id}
                  className="animate-in fade-in slide-in-from-bottom-4 relative h-full overflow-hidden rounded-2xl border border-white/40 shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:border-white/10"
                  style={{ animationDelay: `${100 + i * 80}ms`, animationDuration: "600ms" }}
                >
                  <div className="glass-panel absolute inset-0" />
                  <div className="glass-specular absolute inset-0" />
                  <div className="relative flex flex-col items-center gap-3 p-6 text-center">
                    <div
                      className={cn(
                        "flex size-11 items-center justify-center rounded-2xl backdrop-blur-sm",
                        colores?.badge ?? "bg-primary/15 text-primary",
                      )}
                    >
                      <Icono className="size-5" />
                    </div>
                    <h2 className={cn("font-heading text-base font-medium", colores?.text)}>
                      {especialidad.nombre}
                    </h2>
                    <div className="grid w-full gap-2 text-left">
                      {serviciosActivos?.filter((s) => s.especialidad_id === especialidad.id && !esServicioDomiciliario(s.nombre)).map((s) => <Link key={s.id} href={`/reservar/${s.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-primary/15 bg-background/80 p-4 transition-colors hover:border-primary hover:bg-primary/5">
                        <span><span className="block text-sm font-medium">{s.nombre}</span><span className="mt-1 block text-sm text-muted-foreground">{descripcionAtencion(s.nombre, especialidad.nombre)}</span><span className="mt-2 block text-xs text-muted-foreground">{s.duracion_minutos} min{s.precio != null && ` · Valor: ${formatCLP(s.precio)}`}</span></span>
                        <span aria-hidden="true" className="text-primary">→</span>
                      </Link>)}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
          <CambiarLinea linea={linea} />
          {especialidadesDisponibles.length === 0 && (
            <p className="rounded-2xl bg-white p-6 text-sm text-muted-foreground shadow-sm">
              En este momento no hay atenciones disponibles para reservar en línea. {" "}
              <a href="https://wa.me/56937381137" className="font-medium text-primary underline">
                Escríbenos por WhatsApp
              </a>{" "}
              para ayudarte a encontrar una hora.
            </p>
          )}
        </main>
      </div>
    );
  }

  const { data } = await supabase
    .from("servicios")
    .select("id, nombre, duracion_minutos, precio")
    .eq("activo", true)
    .eq("linea", linea)
    .eq("especialidad_id", especialidadId)
    .order("nombre");

  const servicios = ((data ?? []) as ServicioRow[]).filter((s) => !esServicioDomiciliario(s.nombre));

  const { data: especialidad } = await supabase
    .from("especialidades")
    .select("nombre")
    .eq("id", especialidadId)
    .maybeSingle();
  const especialidadNombre = especialidad?.nombre ?? null;

  const Icono = iconoEspecialidad[especialidadNombre ?? ""] ?? Activity;
  const colores = colorEspecialidad[especialidadNombre ?? ""];

  return (
    <div className="relative flex flex-1 flex-col items-center overflow-hidden bg-zinc-50 dark:bg-black">
      <LiquidBackground photo />

      <main className="relative flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
        <ReservaPasos
          pasoActual={1}
          especialidadId={especialidadId}
          titulo={especialidadNombre ? `Reservar hora — ${especialidadNombre}` : "Reservar hora"}
        />

        <div>
          <p className="text-zinc-600 dark:text-zinc-400">
            Cuéntanos qué necesitas y te ayudamos a agendar tu hora.
          </p>
          <Link
            href="/reservar?modo=especialidad&modalidad=consulta"
            className="mt-1 inline-block text-sm underline text-muted-foreground"
          >
            Ver otras especialidades
          </Link>
        </div>

        {servicios.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {especialidadNombre
              ? `Todavía no hay servicios disponibles para ${especialidadNombre}.`
              : "Todavía no hay servicios disponibles para reservar."}
          </p>
        )}

        {servicios.length > 0 && (
          <div className="flex flex-col gap-3">
              <div className="grid gap-4 sm:grid-cols-2">
                {servicios.map((servicio, i) => (
                  <Link
                    key={servicio.id}
                    href={`/reservar/${servicio.id}${profesionalId ? `?profesional=${profesionalId}` : ""}`}
                    className="animate-in fade-in slide-in-from-bottom-4 group relative block h-full overflow-hidden rounded-2xl border border-white/40 shadow-[0_8px_30px_rgb(0,0,0,0.06)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_rgb(0,0,0,0.12)] dark:border-white/10 dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)]"
                    style={{ animationDelay: `${100 + i * 80}ms`, animationDuration: "600ms" }}
                  >
                    <div className="glass-panel absolute inset-0" />
                    <div
                      className={cn(
                        "absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b to-transparent opacity-50",
                        colores?.glow,
                      )}
                    />
                    <div className="glass-specular absolute inset-0" />

                    <div className="relative flex h-full flex-col gap-4 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-heading text-base font-medium">{servicio.nombre}</span>
                        <div
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-xl backdrop-blur-sm",
                            colores?.badge ?? "bg-primary/15 text-primary",
                          )}
                        >
                          <Icono className="size-4" />
                        </div>
                      </div>

                      <p className="text-sm text-muted-foreground">{descripcionAtencion(servicio.nombre, especialidadNombre ?? "rehabilitación")}</p>

                      <div className="mt-auto flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">
                          {servicio.duracion_minutos} min
                          {servicio.precio != null && ` · Valor: ${formatCLP(servicio.precio)}`}
                        </span>
                        <span className="rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-transform group-hover:scale-105">
                          Agendar
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
          </div>
        )}
      </main>
    </div>
  );
}

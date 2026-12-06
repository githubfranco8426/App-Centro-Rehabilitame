import Link from "next/link";
import { Building2, House, ArrowRight } from "lucide-react";
import { domicilioHabilitado } from "@/lib/domicilio/acceso";

export async function ModalidadAtencion({ kids = false }: { kids?: boolean }) {
  const domicilio = await domicilioHabilitado();
  return <div className="grid gap-4 sm:grid-cols-2" aria-label="Elegir lugar de atención">
    <Link href="/reservar?modo=especialidad&modalidad=consulta" className="group flex flex-col gap-4 rounded-2xl border border-primary/20 bg-white/80 p-6 shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary dark:bg-background/80">
      <Building2 className="size-8 text-primary" aria-hidden="true" />
      <h2 className="font-heading text-xl font-semibold">Atención en consulta</h2>
      <p className="text-sm text-muted-foreground">{kids ? "José Francisco Vergara 3391, of. 202, Iquique. Un espacio seguro para observar y jugar juntos." : "Elige tu atención y reserva una hora disponible con el profesional."}</p>
      <p className="text-xs text-muted-foreground">Valor informado antes de confirmar.</p>
      <span className="mt-auto flex items-center gap-2 font-medium text-primary">Ver atenciones <ArrowRight className="size-4" aria-hidden="true" /></span>
    </Link>
    {domicilio && <Link href="/solicitar-evaluacion" className="group flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-6 shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
      <House className="size-8 text-primary" aria-hidden="true" />
      <h2 className="font-heading text-xl font-semibold">Atención a domicilio</h2>
      <p className="text-sm text-muted-foreground">{kids ? "Observamos a tu hijo en su entorno, con los objetos y rutinas de tu hogar." : "Solicita una evaluación en tu hogar. Te ayudamos a definir qué profesional necesita el paciente."}</p>
      <p className="text-xs text-muted-foreground">Iquique y Alto Hospicio · Cotización según el caso y la ubicación.</p>
      <span className="mt-auto flex items-center gap-2 font-medium text-primary">Solicitar evaluación <ArrowRight className="size-4" aria-hidden="true" /></span>
    </Link>}
  </div>;
}

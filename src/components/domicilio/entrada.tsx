import Link from "next/link";
import { domicilioHabilitado } from "@/lib/domicilio/acceso";

export async function EntradaDomicilio() {
  if (!await domicilioHabilitado()) return null;
  return <Link href="/solicitar-evaluacion" className="block rounded-2xl border border-primary/20 bg-primary/5 p-6 transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary">
    <p className="text-sm font-medium text-primary">Rehabilitación en tu hogar · Iquique y Alto Hospicio</p>
    <h2 className="font-heading mt-2 text-xl font-semibold">Solicitar evaluación domiciliaria</h2>
    <p className="mt-2 text-sm text-muted-foreground">Cuéntanos qué necesita tu familiar. El equipo coordinará el profesional, el valor y la primera visita.</p>
    <p className="mt-2 text-xs text-muted-foreground">Cotización según el caso y la ubicación, antes de agendar.</p>
    <span className="mt-4 inline-block font-medium text-primary">Comenzar solicitud →</span>
  </Link>;
}

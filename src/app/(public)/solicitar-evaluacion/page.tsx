import Link from "next/link";
import { domicilioHabilitado } from "@/lib/domicilio/acceso";
import { SolicitudForm } from "@/components/domicilio/solicitud-form";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata = { title: "Solicitar evaluación domiciliaria — rehabilita.me" };
export default async function SolicitarEvaluacionPage() {
  const habilitado = await domicilioHabilitado();
  return <main className="mx-auto w-full max-w-xl px-5 py-10 sm:py-16">
    <Link href="/reservar?modo=especialidad" className="text-sm text-muted-foreground underline">Volver a la agenda</Link>
    <p className="mt-6 text-sm font-medium text-primary">Iquique y Alto Hospicio</p>
    <h1 className="font-heading mt-2 text-3xl font-semibold tracking-tight">Solicitar evaluación domiciliaria</h1>
    <p className="mb-8 mt-4 text-muted-foreground">Rehabilitación en tu hogar según las necesidades del paciente. El equipo te ayudará a definir la primera atención.</p>
    {habilitado ? <SolicitudForm /> : <div className="rounded-xl border p-6"><p>Estamos preparando la coordinación de evaluaciones domiciliarias.</p><a href={whatsappLink()} className="mt-4 inline-block text-primary underline">Contáctanos por WhatsApp para orientación</a></div>}
  </main>;
}

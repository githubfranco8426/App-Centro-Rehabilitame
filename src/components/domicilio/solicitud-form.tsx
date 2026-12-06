"use client";

import { useRef, useState, useTransition } from "react";
import { enviarSolicitud } from "@/lib/domicilio/actions";
import { COMUNAS, NECESIDADES } from "@/lib/domicilio/validaciones";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/whatsapp";
import Link from "next/link";

const inputClass = "w-full rounded-xl border border-border bg-background px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-primary";
export function SolicitudForm() {
  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState<Record<string, string>>({ necesidad: "", explicacion: "", pacienteNombre: "", pacienteEdad: "", comuna: "", contactoNombre: "", contactoTelefono: "", contactoRelacion: "", disponibilidad: "", website: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const envioId = useRef<string | null>(null);
  const set = (key: string, value: string) => setDatos((d) => ({ ...d, [key]: value }));
  const field = (key: string, label: string, options?: { type?: string; maxLength?: number; min?: number; max?: number; autoComplete?: string; inputMode?: "tel" | "numeric" }) => <label className="flex flex-col gap-2 text-sm font-medium">
    {label}<input className={inputClass} name={key} value={datos[key]} onChange={(e) => set(key, e.target.value)} required {...options} />
  </label>;
  const avanzar = () => { if (formRef.current?.reportValidity()) { setError(""); setPaso((p) => p + 1); requestAnimationFrame(() => headingRef.current?.focus()); } };
  if (success) return <div className="flex flex-col gap-5 rounded-2xl border bg-white p-6 text-foreground" role="status">
    <h2 className="font-heading text-2xl font-semibold">Recibimos tu solicitud</h2>
    <p>El equipo revisará tu caso y te contactará para confirmar el profesional, el valor y el horario.</p>
    <p className="font-medium">Todavía no hay una hora reservada.</p>
    <Link href="/" className="text-primary underline">Volver al inicio</Link>
  </div>;
  return <form ref={formRef} className="flex flex-col gap-6" onSubmit={(event) => {
    event.preventDefault();
    if (paso < 2) { avanzar(); return; }
    if (pending) return;
    setError("");
    envioId.current ??= crypto.randomUUID();
    const data = new FormData(); Object.entries(datos).forEach(([key, value]) => data.set(key, value)); data.set("envioId", envioId.current);
    startTransition(async () => {
      try { const result = await enviarSolicitud(data); if (result.success) setSuccess(true); else setError(result.error ?? "No se pudo enviar."); }
      catch { setError("No pudimos guardar tu solicitud. Tus datos siguen aquí para intentarlo nuevamente."); }
    });
  }}>
    <ol aria-label="Pasos de la solicitud" className="flex gap-3 text-sm">
      {["Necesidad", "Paciente", "Contacto"].map((text, i) => <li key={text} aria-current={i === paso ? "step" : undefined} className={i === paso ? "font-semibold text-primary" : "text-muted-foreground"}>{i + 1}. {text}</li>)}
    </ol>
    <h2 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">{["¿En qué podemos ayudarte?", "¿Quién necesita la evaluación?", "¿Con quién coordinamos?"][paso]}</h2>
    {paso === 0 && <>
      <label className="flex flex-col gap-2 text-sm font-medium">Necesidad principal
        <select className={inputClass} name="necesidad" required value={datos.necesidad} onChange={(e) => set("necesidad", e.target.value)}>
          <option value="">Selecciona una opción</option>{NECESIDADES.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">Cuéntanos un poco más (opcional)
        <textarea className={inputClass} rows={4} maxLength={1000} name="explicacion" value={datos.explicacion} onChange={(e) => set("explicacion", e.target.value)} />
      </label>
      <p className="text-sm text-muted-foreground">Si no sabes qué profesional necesita, te orientamos. No necesitas adjuntar documentos clínicos.</p>
    </>}
    {paso === 1 && <>
      {field("pacienteNombre", "Nombre del paciente", { maxLength: 120, autoComplete: "off" })}
      {field("pacienteEdad", "Edad en años", { type: "number", min: 0, max: 120, inputMode: "numeric" })}
      <label className="flex flex-col gap-2 text-sm font-medium">Comuna
        <select className={inputClass} name="comuna" required value={datos.comuna} onChange={(e) => set("comuna", e.target.value)}><option value="">Selecciona una comuna</option>{COMUNAS.map((c) => <option key={c}>{c}</option>)}</select>
      </label>
      <p className="text-sm text-muted-foreground">La dirección exacta se coordina después con el equipo.</p>
    </>}
    {paso === 2 && <>
      {field("contactoNombre", "Tu nombre", { maxLength: 120, autoComplete: "name" })}
      {field("contactoTelefono", "Tu celular / WhatsApp", { type: "tel", maxLength: 20, autoComplete: "tel", inputMode: "tel" })}
      {field("contactoRelacion", "Relación con el paciente", { maxLength: 100 })}
      <label className="flex flex-col gap-2 text-sm font-medium">Disponibilidad aproximada
        <textarea className={inputClass} name="disponibilidad" required rows={3} maxLength={500} placeholder="Por ejemplo: lunes y miércoles por la mañana" value={datos.disponibilidad} onChange={(e) => set("disponibilidad", e.target.value)} />
      </label>
      <p className="rounded-xl bg-primary/5 p-4 text-sm">Revisaremos tu solicitud y te contactaremos para confirmar el profesional, el valor y el horario.</p>
      <p className="text-sm text-muted-foreground">Usaremos estos datos para revisar y coordinar tu solicitud de atención.</p>
    </>}
    <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" value={datos.website} onChange={(e) => set("website", e.target.value)} /></label></div>
    {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error} <button type="button" className="underline" onClick={() => setPaso(0)}>Revisar datos</button></div>}
    <div className="flex flex-wrap gap-3">
      {paso > 0 && <Button type="button" variant="outline" disabled={pending} onClick={() => { setPaso((p) => p - 1); setError(""); }}>Atrás</Button>}
      <Button type="submit" disabled={pending}>{pending ? "Enviando…" : paso < 2 ? "Continuar" : "Enviar solicitud"}</Button>
    </div>
    <p className="text-sm text-muted-foreground">¿Prefieres conversar? <a className="text-primary underline" href={whatsappLink()}>Escríbenos por WhatsApp</a>.</p>
  </form>;
}

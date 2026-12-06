"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { ResultadoSolicitud } from "@/lib/domicilio/validaciones";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending ? "Guardando…" : label}</Button>;
}
export function ActionForm({ action, children, label = "Guardar", className = "flex flex-col gap-4" }: {
  action: (data: FormData) => Promise<ResultadoSolicitud>; children?: ReactNode; label?: string; className?: string;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const enviado = useRef<FormData | null>(null);
  const [state, formAction] = useActionState(async (_: ResultadoSolicitud, data: FormData) => {
    const result = await action(data);
    enviado.current = data;
    return result;
  }, {});
  // React restablece campos no controlados cuando una acción termina, incluso
  // si devuelve un error de negocio. Conservar también lo guardado para no
  // mostrar un estado anterior hasta que llegue la actualización del servidor.
  useLayoutEffect(() => {
    if (!enviado.current || !form.current) return;
    for (const field of Array.from(form.current.elements)) {
      if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = enviado.current.has(field.name);
      else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
        const value = enviado.current.get(field.name);
        if (typeof value === "string") field.value = value;
      }
    }
  }, [state]);
  useEffect(() => { if (state.success) router.refresh(); }, [state, router]);
  return <form ref={form} action={formAction} className={className}>
    {children}
    {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-green-700">Guardado correctamente.</p>}
    <div><Submit label={label} /></div>
  </form>;
}

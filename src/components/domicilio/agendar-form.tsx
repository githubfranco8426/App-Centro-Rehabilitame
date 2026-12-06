"use client";
import { useState } from "react";
import { ActionForm } from "./action-form";
import { agendarSolicitud } from "@/lib/domicilio/actions";
import { Input } from "@/components/ui/input";

export function AgendarForm({ solicitudId, profesionales, servicios, rut = "", direccion = "" }: {
  solicitudId: string; profesionales: { id: string; nombre: string; especialidad_id: string }[];
  servicios: { id: string; nombre: string; especialidad_id: string; duracion_minutos: number }[]; rut?: string; direccion?: string;
}) {
  const [profesionalId, setProfesionalId] = useState("");
  const especialidad = profesionales.find((p) => p.id === profesionalId)?.especialidad_id;
  const servicioOptions = servicios.filter((s) => s.especialidad_id === especialidad);
  return <ActionForm action={agendarSolicitud.bind(null, solicitudId)} label="Confirmar primera visita">
    <p className="text-sm text-muted-foreground">Completa estos datos después de coordinar y cotizar con la familia. El horario debe incluir la atención y ambos traslados dentro de los cupos domiciliarios del profesional.</p>
    <label className="grid gap-2 text-sm">RUT del paciente<Input name="rut" required defaultValue={rut} /></label>
    <label className="grid gap-2 text-sm">Dirección exacta<Input name="direccion" required minLength={5} maxLength={300} defaultValue={direccion} /></label>
    <label className="grid gap-2 text-sm">Profesional<select name="profesionalId" required className="rounded-md border bg-background p-3" value={profesionalId} onChange={(e) => setProfesionalId(e.target.value)}>
      <option value="">Elige un profesional</option>{profesionales.filter((p) => servicios.some((s) => s.especialidad_id === p.especialidad_id)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
    </select></label>
    <label className="grid gap-2 text-sm">Servicio<select key={profesionalId} name="servicioId" required defaultValue="" className="rounded-md border bg-background p-3"><option value="">Elige un servicio</option>{servicioOptions.map((s) => <option key={s.id} value={s.id}>{s.nombre} · referencia {s.duracion_minutos} min</option>)}</select></label>
    <label className="grid gap-2 text-sm">Inicio de la atención (hora de Chile)<Input type="datetime-local" name="fechaInicio" required /></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-2 text-sm">Duración de atención (min)<Input name="duracion" type="number" min={15} max={240} required /></label>
      <label className="grid gap-2 text-sm">Valor acordado (CLP)<Input name="valor" type="number" min={0} max={10000000} required /></label>
      <label className="grid gap-2 text-sm">Traslado antes (min)<Input name="trasladoAntes" type="number" min={0} max={240} required /></label>
      <label className="grid gap-2 text-sm">Traslado después (min)<Input name="trasladoDespues" type="number" min={0} max={240} required /></label>
    </div>
    <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="aceptacion" required className="mt-1" />La familia aceptó el profesional, el valor y el horario de la visita.</label>
  </ActionForm>;
}

"use client";

import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reservarConContacto } from "@/lib/citas/actions";
import { contactoReservaSchema, type ContactoReservaInput } from "@/lib/validaciones/auth";
import { formatearRut } from "@/lib/validaciones/rut";
import { whatsappLink } from "@/lib/whatsapp";

type ReservaInfo = {
  contacto: ContactoReservaInput | null;
  servicioId: string;
  profesionalId: string;
  fechaInicio: string;
  fechaFin: string;
  kids?: boolean;
};

function reservaFormData(reserva: Omit<ReservaInfo, "contacto">) {
  const formData = new FormData();
  formData.set("servicioId", reserva.servicioId);
  formData.set("profesionalId", reserva.profesionalId);
  formData.set("fechaInicio", reserva.fechaInicio);
  formData.set("fechaFin", reserva.fechaFin);
  return formData;
}

export function ConfirmarReservaForm({ contacto, kids = false, ...reserva }: ReservaInfo) {
  const [nino, setNino] = useState({ ninoNombre: "", ninoFechaNacimiento: "" });
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmada, setConfirmada] = useState(false);
  const form = useForm<ContactoReservaInput>({ resolver: zodResolver(contactoReservaSchema), defaultValues: contacto ?? {rut:"",nombre:"",telefono:"",email:""} });

  function onConfirmar(datos: ContactoReservaInput) {
    setError(null);
    startTransition(async () => {
      try {
        const data = reservaFormData(reserva);
        for (const [key, value] of Object.entries(datos)) data.set(key, value);
        if (kids) for (const [key, value] of Object.entries(nino)) data.set(key, value);
        const result = await reservarConContacto(data);
        if (result?.error) { setError(result.error); return; }
        setConfirmada(true);
      } catch {
        setError("No pudimos confirmar la reserva. Tus datos siguen aquí; intenta nuevamente.");
      }
    });
  }

  if (confirmada) {
    return (
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <CheckCircle2 className="size-12 text-emerald-500" />
        <div>
          <p className="font-heading text-lg font-medium">¡Reserva confirmada!</p>
          {kids && nino.ninoNombre && <p className="mt-1 text-sm">Te esperamos con {nino.ninoNombre.split(" ")[0]}.</p>}
          <p className="mt-2 text-sm text-muted-foreground">
            Te mandamos los detalles a tu email, junto con un link para que puedas entrar a
            &quot;Mis horas&quot; cuando quieras, sin necesitar contraseña.
          </p>
        </div>
        <div className="mt-2 flex flex-col gap-2 text-sm text-muted-foreground">
          <p>Sin costo por cancelar.</p>
          <p>
            También puedes ver o consultar tu hora luego por WhatsApp:{" "}
            <a
              href={whatsappLink("Hola, quiero ver los detalles de mi hora reservada.")}
              target="_blank"
              rel="noopener"
              className="font-medium text-emerald-600 underline underline-offset-2 hover:text-emerald-700"
            >
              +56 9 3738 1137
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onConfirmar)} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{contacto ? "Tus datos están listos. Puedes corregirlos antes de confirmar." : "Completa tus datos para reservar. No necesitas crear una contraseña."}</p>
      {kids && (
        <fieldset className="grid gap-4 rounded-2xl bg-secondary/60 p-4 sm:grid-cols-2">
          <legend className="sr-only">Datos del niño o niña</legend>
          <p className="font-heading text-sm font-bold sm:col-span-2">¿A quién vamos a conocer?</p>
          <div className="grid gap-2">
            <Label htmlFor="ninoNombre">Nombre del niño o niña</Label>
            <Input id="ninoNombre" required autoComplete="off" value={nino.ninoNombre} onChange={(e) => setNino((n) => ({ ...n, ninoNombre: e.target.value }))} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ninoFechaNacimiento">Fecha de nacimiento</Label>
            <Input id="ninoFechaNacimiento" type="date" required max={hoy} value={nino.ninoFechaNacimiento} onChange={(e) => setNino((n) => ({ ...n, ninoFechaNacimiento: e.target.value }))} />
          </div>
        </fieldset>
      )}
      {kids && <p className="font-heading text-sm font-bold">Tus datos (adulto responsable)</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="nombre">{kids ? "Tu nombre" : "Nombre del paciente"}</Label>
          <Input id="nombre" autoComplete="name" {...form.register("nombre")} aria-invalid={!!form.formState.errors.nombre} />
          {form.formState.errors.nombre && <p role="alert" className="text-sm text-red-600">{form.formState.errors.nombre.message}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rut">{kids ? "Tu RUT" : "RUT del paciente"}</Label>
          <Input id="rut" placeholder="12.345.678-5" {...form.register("rut", { onBlur: (e) => form.setValue("rut", formatearRut(e.target.value)) })} aria-invalid={!!form.formState.errors.rut} />
          {form.formState.errors.rut && <p role="alert" className="text-sm text-red-600">{form.formState.errors.rut.message}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="telefono">Teléfono de contacto</Label>
          <Input id="telefono" type="tel" autoComplete="tel" placeholder="+56 9 1234 5678" {...form.register("telefono")} aria-invalid={!!form.formState.errors.telefono} />
          {form.formState.errors.telefono && <p role="alert" className="text-sm text-red-600">{form.formState.errors.telefono.message}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="email">Correo para recibir la confirmación</Label>
          <Input id="email" type="email" autoComplete="email" {...form.register("email")} aria-invalid={!!form.formState.errors.email} />
          {form.formState.errors.email && <p role="alert" className="text-sm text-red-600">{form.formState.errors.email.message}</p>}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={pending} className="min-h-12">
        {pending ? "Reservando..." : "Confirmar reserva"}
      </Button>
    </form>
  );
}

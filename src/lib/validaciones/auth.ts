import { z } from "zod";
import { validarRut } from "@/lib/validaciones/rut";

export const loginSchema = z.object({
  email: z.email("Ingresa un email válido"),
  password: z.string().min(1, "Ingresa tu contraseña"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registroSchema = z.object({
  nombre: z.string().min(2, "Ingresa tu nombre completo"),
  telefono: z.string().min(6, "Ingresa un teléfono válido"),
  email: z.email("Ingresa un email válido"),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
});

export type RegistroInput = z.infer<typeof registroSchema>;

// Reserva sin contraseña: la cuenta se crea (o reutiliza) automáticamente y
// el paciente entra luego con un link mágico enviado a su email. La
// identificación se pide al principio del flujo en dos pasos — primero solo
// el RUT (/reservar/identificacion busca si ya existe un paciente con ese
// RUT), y solo si es nuevo se piden nombre/teléfono/email — y viaja de
// página en página en una cookie (ver src/lib/citas/borrador-contacto.ts),
// nunca por la URL.
export const rutSchema = z.object({
  rut: z.string().refine(validarRut, "Ingresa un RUT chileno válido"),
});

export type RutInput = z.infer<typeof rutSchema>;

export const datosContactoSchema = z.object({
  nombre: z.string().min(2, "Ingresa tu nombre completo"),
  telefono: z.string().min(6, "Ingresa un teléfono válido"),
  email: z.email("Ingresa un email válido"),
});

export type DatosContactoInput = z.infer<typeof datosContactoSchema>;

export const contactoReservaSchema = rutSchema.extend(datosContactoSchema.shape);

export type ContactoReservaInput = z.infer<typeof contactoReservaSchema>;

// Rehabilítame Kids: reserva el adulto responsable; la atención es para el
// niño o niña. Se acepta hasta 17 años para no bloquear hermanos mayores,
// aunque la línea está pensada para 0–3 años.
export const datosNinoSchema = z.object({
  ninoNombre: z.string().trim().min(2, "Ingresa el nombre del niño o niña"),
  ninoFechaNacimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ingresa su fecha de nacimiento")
    .refine((valor) => {
      const fecha = new Date(`${valor}T12:00:00`);
      const hoy = new Date();
      const limite = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
      return Number.isFinite(fecha.getTime()) && fecha <= hoy && fecha > limite;
    }, "Revisa la fecha de nacimiento"),
});

export type DatosNinoInput = z.infer<typeof datosNinoSchema>;

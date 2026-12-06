import { z } from "zod";
import { validarRut, formatearRut } from "@/lib/validaciones/rut";

export const NECESIDADES = [
  { id: "post_hospitalizacion", nombre: "Después de una hospitalización o UCI" },
  { id: "neurologica", nombre: "Recuperación neurológica" },
  { id: "respiratoria", nombre: "Rehabilitación respiratoria" },
  { id: "autonomia", nombre: "Movilidad y autonomía en casa" },
  { id: "otra", nombre: "Otra / no estoy seguro" },
] as const;
export const COMUNAS = ["Iquique", "Alto Hospicio"] as const;
export const ESTADOS_SOLICITUD = [
  { id: "nueva", nombre: "Nueva" }, { id: "en_coordinacion", nombre: "En coordinación" },
  { id: "agendada", nombre: "Agendada" }, { id: "cerrada", nombre: "Cerrada" },
] as const;
export function normalizarTelefono(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 9 && digits.startsWith("9") ? `56${digits}` : digits;
}
const texto = (min: number, max: number) => z.string().trim().min(min, "Completa este campo.").max(max, "El texto es demasiado largo.");
const enteroObligatorio = (min: number, max: number) => z.preprocess(
  (value) => value === "" || value == null ? undefined : Number(value),
  z.number({ error: "Ingresa un número válido." }).int().min(min).max(max),
);
export const solicitudSchema = z.object({
  envioId: z.uuid(),
  necesidad: z.enum(["post_hospitalizacion", "neurologica", "respiratoria", "autonomia", "otra"], { error: "Elige una necesidad." }),
  explicacion: texto(0, 1000), pacienteNombre: texto(2, 120), pacienteEdad: enteroObligatorio(0, 120),
  comuna: z.enum(COMUNAS), contactoNombre: texto(2, 120),
  contactoTelefono: z.string().transform(normalizarTelefono).pipe(z.string().regex(/^569\d{8}$/, "Ingresa un celular chileno, por ejemplo +56 9 1234 5678.")),
  contactoRelacion: texto(2, 100), disponibilidad: texto(2, 500),
});
export const agendarSchema = z.object({
  rut: z.string().trim().refine(validarRut, "Ingresa un RUT válido.").transform(formatearRut),
  direccion: texto(5, 300), profesionalId: z.uuid(), servicioId: z.uuid(),
  fechaInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Ingresa fecha y hora."),
  duracion: enteroObligatorio(15, 240), valor: enteroObligatorio(0, 10000000),
  trasladoAntes: enteroObligatorio(0, 240), trasladoDespues: enteroObligatorio(0, 240),
  aceptacion: z.literal("on", { error: "Registra la aceptación de la familia." }).transform(() => true),
});
export const reagendarSchema = agendarSchema.pick({ fechaInicio: true, duracion: true, trasladoAntes: true, trasladoDespues: true });
export type SolicitudInput = z.input<typeof solicitudSchema>;
export type ResultadoSolicitud = { error?: string; success?: boolean };

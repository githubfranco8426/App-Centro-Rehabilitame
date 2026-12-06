import { z } from "zod";

export const reelSchema = z.object({
  titulo: z.string().trim().min(3).max(120),
  version: z.string().trim().min(1).max(40),
  gancho: z.string().trim().min(5).max(500),
  desarrollo: z.string().trim().min(10).max(6000),
  cierre: z.string().trim().min(3).max(500),
  duracion: z.number().finite().positive().max(180),
  ancho: z.number().int().positive().max(16384),
  alto: z.number().int().positive().max(16384),
  subtitulos: z.boolean(),
  revisionClinica: z.boolean(),
  derechos: z.literal(true),
});
export type Reel = z.infer<typeof reelSchema>;
export const metricsSchema = z.object({
  alcance: z.number().int().min(0).max(1e9),
  guardados: z.number().int().min(0).max(1e9),
  compartidos: z.number().int().min(0).max(1e9),
  consultas: z.number().int().min(0).max(1e7),
  pagado: z.boolean(),
});
export type Metrics = z.infer<typeof metricsSchema>;
export type Check = { nombre: string; cumple: boolean; evidencia: string; mejora: string };
const words = (s: string) => s.trim().split(/\s+/u).filter(Boolean).length;

// Reglas editoriales propias v1. No modelo entrenado ni medición de espectadores.
export function analizarReel(input: Reel) {
  const r = reelSchema.parse(input);
  const total = words(`${r.gancho} ${r.desarrollo} ${r.cierre}`);
  const ritmo = total / r.duracion;
  const checks: Check[] = [
    { nombre: "Inicio breve", cumple: words(r.gancho) <= 10, evidencia: `${words(r.gancho)} palabras en el gancho escrito.`, mejora: "Prueba una apertura de hasta 10 palabras y comprueba al reproducir que se entiende en los primeros segundos." },
    { nombre: "Inicio directo", cumple: !/^(hola|bienvenid|somos|me llamo|mi nombre|hoy (vamos|les|quiero))/iu.test(r.gancho), evidencia: "Revisión de fórmulas introductorias en el texto; no mide la fuerza del mensaje.", mejora: "Abre con una duda concreta de pacientes o familias, antes de presentarte." },
    { nombre: "Densidad del guion", cumple: ritmo <= 3, evidencia: `${total} palabras / ${r.duracion.toFixed(1)} s = ${ritmo.toFixed(1)} palabras por segundo. No mide pausas ni ritmo real.`, mejora: "Recorta texto para dejar pausas y explicar una sola idea; revisa el audio real." },
    { nombre: "Cierre con una acción", cumple: /\b(solicita|agenda|reserva|consulta|guarda|comparte|escr[ií]be|visita|revisa)/iu.test(r.cierre), evidencia: "Busca un verbo de acción en el cierre escrito; requiere revisión humana del destino.", mejora: "Incluye una acción clara y un destino vigente: solicitar evaluación, consultar o guardar." },
    { nombre: "Formato vertical", cumple: Math.abs(r.ancho / r.alto - 9 / 16) <= 0.04, evidencia: `${r.ancho} × ${r.alto} px, leídos por el navegador.`, mejora: "Reencuadra a 9:16 y comprueba que rostros y textos no queden tapados por la interfaz de Instagram." },
    { nombre: "Subtítulos revisados", cumple: r.subtitulos, evidencia: "Declaración del editor; no hay reconocimiento automático de subtítulos.", mejora: "Añade subtítulos legibles, revisa nombres y términos clínicos, y reproduce sin sonido." },
  ];
  return { metodo: "editorial-v1" as const, checks, cumplidos: checks.filter(c => c.cumple).length,
    advertencias: [
      ...(!r.revisionClinica ? ["Pendiente de revisión clínica por Franco o Bárbara antes de publicar."] : []),
      ...(/(garantiz|cura definitiva|recuperaci[oó]n total|100\s*%)/iu.test(`${r.gancho} ${r.desarrollo} ${r.cierre}`) ? ["Revisar posibles promesas de resultado. Esta búsqueda de texto no sustituye la revisión clínica."] : []),
    ],
  };
}
export type Report = ReturnType<typeof analizarReel>;
export type Revision = { id: string; created_at: string; reel: Reel; informe: Report; metricas: Metrics | null };

// Descriptivo: misma ventana de 7 días, sólo orgánico, una versión por pieza.
// No convierte las reglas editoriales en probabilidades de viralidad.
export function referenciaHistorica(rows: Revision[]) {
  const piezas = new Map<string, number>();
  for (const row of rows) {
    if (row.metricas && !row.metricas.pagado && !piezas.has(row.reel.titulo.toLocaleLowerCase("es")))
      piezas.set(row.reel.titulo.toLocaleLowerCase("es"), row.metricas.alcance);
  }
  const valores = [...piezas.values()].sort((a,b) => a-b);
  if (valores.length < 5) return { n: valores.length, mediana: null };
  const middle = Math.floor(valores.length / 2);
  return { n: valores.length, mediana: valores.length % 2 ? valores[middle] : (valores[middle - 1] + valores[middle]) / 2 };
}

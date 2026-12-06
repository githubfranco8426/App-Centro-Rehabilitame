"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/domicilio/acceso";
import { analizarReel, metricsSchema, reelSchema } from "./model";

export async function guardarRevision(id: string, input: unknown) {
  try {
    const db = await requireAdmin();
    if (!z.uuid().safeParse(id).success) return { error: "Identificador inválido." };
    const parsed = reelSchema.safeParse(input);
    if (!parsed.success) return { error: "Revisa el guion, los datos del video y la autorización de uso." };
    const { error } = await db.from("contenido_reels").insert({ id, reel: parsed.data, informe: analizarReel(parsed.data) });
    if (error && error.code !== "23505") return { error: "No se pudo guardar. Comprueba la conexión y la configuración del historial." };
    revalidatePath("/admin/contenidos/reels");
    return { ok: true };
  } catch { return { error: "Necesitas una sesión administradora activa para guardar." }; }
}

export async function guardarMetricas(id: string, input: unknown) {
  try {
    const db = await requireAdmin();
    const parsed = metricsSchema.safeParse(input);
    if (!z.uuid().safeParse(id).success || !parsed.success) return { error: "Introduce recuentos enteros, iguales o mayores que cero." };
    const { data, error } = await db.from("contenido_reels").update({ metricas: parsed.data }).eq("id", id).select("id").maybeSingle();
    if (error || !data) return { error: "No se pudieron guardar las métricas." };
    revalidatePath("/admin/contenidos/reels");
    return { ok: true };
  } catch { return { error: "Necesitas una sesión administradora activa." }; }
}

export async function eliminarRevision(id: string) {
  try {
    const db = await requireAdmin();
    if (!z.uuid().safeParse(id).success) return { error: "Identificador inválido." };
    const { error } = await db.from("contenido_reels").delete().eq("id", id);
    if (error) return { error: "No se pudo eliminar la revisión." };
    revalidatePath("/admin/contenidos/reels");
    return { ok: true };
  } catch { return { error: "Necesitas una sesión administradora activa." }; }
}

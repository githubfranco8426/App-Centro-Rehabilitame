import type { Metadata } from "next";
import { requireAdmin } from "@/lib/domicilio/acceso";
import { ReelWorkspace } from "@/components/contenido/reel-workspace";
import type { Revision } from "@/lib/contenido/model";

export const metadata: Metadata = {
  title: "Revisión de Reels · Rehabilítame",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ReelsPage() {
  const db = await requireAdmin();
  const { data, error } = await db.from("contenido_reels").select("id,created_at,reel,informe,metricas").order("created_at", { ascending: false }).limit(100);
  return <ReelWorkspace revisiones={(data ?? []) as Revision[]} historialDisponible={!error} />;
}

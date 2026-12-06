import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { obtenerAccessTokenValido } from "@/lib/google/tokens";

/**
 * Los profesionales conectados a Google sacan sus horarios de los eventos
 * «Cupos de consulta». Si la conexión caduca (pasa sola mientras la app de
 * Google esté en modo prueba), su agenda online queda sin horas: este aviso
 * lo muestra en todo el admin para reconectar a tiempo.
 */
export async function AvisoGoogleCaido() {
  const admin = createAdminClient();
  const { data: conectados } = await admin
    .from("profesional_google_tokens")
    .select("profesional_id, profesionales(nombre)");
  if (!conectados?.length) return null;

  const caidos = [];
  for (const fila of conectados) {
    const { token } = await obtenerAccessTokenValido(fila.profesional_id);
    if (!token) {
      const profesional = Array.isArray(fila.profesionales) ? fila.profesionales[0] : fila.profesionales;
      caidos.push({ id: fila.profesional_id, nombre: profesional?.nombre ?? "Profesional" });
    }
  }
  if (caidos.length === 0) return null;

  return (
    <div role="alert" className="relative z-10 border-b border-red-200 bg-red-50 px-6 py-3 text-sm text-red-800">
      {caidos.map((p) => (
        <p key={p.id}>
          <strong>Google Calendar de {p.nombre} desconectado:</strong> su agenda online no muestra horas.{" "}
          <a href={`/api/google/connect?profesionalId=${p.id}`} className="font-semibold underline">
            Reconectar ahora
          </a>{" "}
          · <Link href={`/admin/profesionales/${p.id}`} className="underline">ver profesional</Link>
        </p>
      ))}
    </div>
  );
}

import "server-only";
import { createElement } from "react";
import { SolicitudDomicilioAdminEmail } from "./plantillas/solicitud-domicilio-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getResendClient, EMAIL_FROM, ADMIN_NOTIFICATION_EMAIL } from "./resend";

export async function notificarSolicitudDomiciliaria(id: string): Promise<boolean> {
  const db = createAdminClient();
  const { data, error } = await db.rpc("reclamar_aviso_domiciliario", { p_id: id });
  if (error) return false;
  const aviso = data?.[0] as { id: string; token: string } | undefined;
  if (!aviso) {
    const { data: actual } = await db.from("solicitudes_domiciliarias").select("aviso_email_estado").eq("id", id).maybeSingle();
    return actual?.aviso_email_estado === "enviado";
  }
  try {
    const url = `https://app-centro-rehabilitame.vercel.app/admin/solicitudes-domiciliarias/${aviso.id}`;
    const { data: enviado, error: fallo } = await getResendClient().emails.send({
      from: EMAIL_FROM, to: ADMIN_NOTIFICATION_EMAIL,
      subject: "Por coordinar: nueva solicitud a domicilio | Rehabilítame",
      react: createElement(SolicitudDomicilioAdminEmail, { solicitudId: aviso.id }),
      text: `Ingresó una solicitud de evaluación domiciliaria. Revisa el caso y coordina el contacto desde el panel: ${url}\n\nEsta solicitud todavía no tiene una hora reservada.`,
    }, { idempotencyKey: `solicitud-domiciliaria/${aviso.id}` });
    if (fallo || !enviado?.id) throw new Error("Proveedor no aceptó el aviso");
    const { error: guardado } = await db.from("solicitudes_domiciliarias").update({
      aviso_email_estado: "enviado", aviso_email_id: enviado.id, aviso_email_enviado_at: new Date().toISOString(),
    }).eq("id", id).eq("aviso_email_token", aviso.token);
    return !guardado;
  } catch {
    await db.from("solicitudes_domiciliarias").update({ aviso_email_estado: "error" }).eq("id", id).eq("aviso_email_token", aviso.token);
    return false;
  }
}

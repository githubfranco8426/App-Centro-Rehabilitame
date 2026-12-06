import { Button, Head, Html, Preview, Section, Text } from "@react-email/components";
import { APP_URL, buttonStyle, cardStyle } from "./estilos";
import { MarcoCorreo } from "./marco";

export function SolicitudDomicilioAdminEmail({ solicitudId }: { solicitudId: string }) {
  return <Html lang="es"><Head />
    <Preview>Nueva solicitud a domicilio · Revisa el panel y coordina el contacto.</Preview>
    <MarcoCorreo administrativo saludoTitulo="Nueva solicitud a domicilio" saludoTexto="Una persona solicitó una evaluación domiciliaria. El siguiente paso es revisar su solicitud y contactar a la familia.">
      <Section style={cardStyle}>
        <Section style={{ backgroundColor: "#F8F5EE", borderLeft: "4px solid #D7B56D", borderRadius: "8px", padding: "18px 20px" }}>
          <Text style={{ color: "#0D253F", fontSize: "20px", lineHeight: "28px", fontWeight: 700, margin: 0 }}>Pendiente de coordinación</Text>
          <Text style={{ color: "#596474", fontSize: "14px", lineHeight: "22px", margin: "8px 0 0" }}>Esta solicitud todavía no tiene una hora reservada. Confirma cobertura, profesional, valor y horario antes de agendar.</Text>
        </Section>
        <Section style={{ textAlign: "center", marginTop: "24px" }}>
          <Button href={`${APP_URL}/admin/solicitudes-domiciliarias/${encodeURIComponent(solicitudId)}`} style={buttonStyle}>Revisar solicitud</Button>
          <Text style={{ color: "#596474", fontSize: "12px", lineHeight: "18px" }}>Los datos de contacto están en el panel. Ingresa con tu cuenta administradora.</Text>
        </Section>
      </Section>
    </MarcoCorreo>
  </Html>;
}

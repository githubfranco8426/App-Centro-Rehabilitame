import type { ReactNode } from "react";
import { Body, Button, Container, Img, Section, Text } from "@react-email/components";
import {
  APP_URL,
  LOGO_URL,
  bandStyle,
  bandTextBoldStyle,
  bandTextStyle,
  bodyStyle,
  buttonStyle,
  buttonWrapStyle,
  containerStyle,
  footerBandStyle,
  footerStyle,
  headerCardStyle,
} from "./estilos";

export interface MarcoCorreoProps {
  saludoTitulo: string;
  saludoTexto: string;
  children: ReactNode;
  administrativo?: boolean;
}

/**
 * Layout compartido por los correos al paciente: card blanca con el logo
 * oficial, franja azul marino de saludo, card blanca con el detalle
 * (children) y franja azul marino de pie — replica la estructura del
 * modelo de correo de referencia con los colores corporativos Rehabilita.me.
 */
export function MarcoCorreo({ saludoTitulo, saludoTexto, children, administrativo = false }: MarcoCorreoProps) {
  return (
    <Body style={bodyStyle}>
      <Container style={containerStyle}>
        <Section style={headerCardStyle}>
          <Img
            src={LOGO_URL}
            width="88"
            height="88"
            alt="Rehabilítame"
            style={{ margin: "0 auto", borderRadius: "50%" }}
          />
          <Text style={{ color: "#0D253F", fontSize: "12px", letterSpacing: "2px", margin: "12px 0 0" }}>REHABILÍTAME · IQUIQUE</Text>
        </Section>

        <Section style={bandStyle}>
          <Text style={bandTextBoldStyle}>{saludoTitulo}</Text>
          <Text style={{ ...bandTextStyle, marginTop: "4px" }}>{saludoTexto}</Text>
        </Section>

        {children}

        <Section style={{ ...footerBandStyle, marginTop: "8px" }}>
          <Text style={footerStyle}>Rehabilítame · Kinesiología y Fonoaudiología</Text>
          <Text style={{ ...footerStyle, marginTop: "4px" }}>
            {administrativo ? "Aviso para el equipo · Gestiona la atención desde el panel." : "¿Necesitas ayuda? Escríbenos por WhatsApp al +56 9 3738 1137."}
          </Text>
        </Section>
      </Container>
    </Body>
  );
}

export function BotonAdministrar() {
  return (
    <div style={buttonWrapStyle}>
      <Button href={`${APP_URL}/mis-horas`} style={buttonStyle}>Ver o administrar mi hora</Button>
      <Text style={{ fontSize: "12px", color: "#596474", lineHeight: "18px" }}>Para cambiar o cancelar tu reserva, ingresa a Mis horas.</Text>
    </div>
  );
}

export function FechaDestacada({ fecha, etiqueta = "Fecha y hora" }: { fecha: string; etiqueta?: string }) {
  return <Section style={{ backgroundColor: "#F8F5EE", borderLeft: "4px solid #D7B56D", padding: "18px 20px", marginBottom: "24px", borderRadius: "8px" }}>
    <Text style={{ color: "#596474", fontSize: "12px", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: "1px" }}>{etiqueta}</Text>
    <Text style={{ color: "#0D253F", fontSize: "24px", lineHeight: "32px", fontWeight: 700, margin: 0 }}>{fecha}</Text>
    <Text style={{ color: "#596474", fontSize: "12px", margin: "8px 0 0" }}>Hora local de Iquique</Text>
  </Section>;
}

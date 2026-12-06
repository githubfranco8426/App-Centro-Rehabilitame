import { Button, Head, Html, Preview, Section, Text } from "@react-email/components";
import { APP_URL, buttonStyle, cardStyle } from "./estilos";
import { MarcoCorreo, FechaDestacada } from "./marco";
import { Fila, SeparadorPunteado, TituloSeccion } from "./filas";

export interface NuevaReservaAdminEmailProps {
  pacienteNombre: string;
  pacienteEmail: string;
  pacienteTelefono?: string;
  servicioNombre: string;
  profesionalNombre: string;
  fechaFormateada: string;
}

export function NuevaReservaAdminEmail(props: NuevaReservaAdminEmailProps) {
  return <Html lang="es"><Head />
    <Preview>Nueva hora confirmada · {props.fechaFormateada} · {props.profesionalNombre}</Preview>
    <MarcoCorreo administrativo saludoTitulo="Nueva reserva confirmada" saludoTexto={`${props.pacienteNombre} agendó una atención en consulta. La reserva ya está registrada en el sistema.`}>
      <Section style={cardStyle}>
        <FechaDestacada fecha={props.fechaFormateada} />
        <TituloSeccion>Detalle de la atención</TituloSeccion>
        <Fila label="Paciente" valor={props.pacienteNombre} />
        <Fila label="Atención" valor={props.servicioNombre} />
        <Fila label="Profesional" valor={props.profesionalNombre} ultimo />
        <SeparadorPunteado />
        <TituloSeccion>Contacto del paciente</TituloSeccion>
        <Fila label="Correo" valor={props.pacienteEmail || "No informado"} />
        {props.pacienteTelefono && <Fila label="Teléfono" valor={props.pacienteTelefono} ultimo />}
        <Section style={{ textAlign: "center", marginTop: "24px" }}>
          <Button href={`${APP_URL}/admin`} style={buttonStyle}>Ver reservas en el panel</Button>
          <Text style={{ color: "#596474", fontSize: "12px", lineHeight: "18px" }}>Ingresa con tu cuenta administradora para revisar o gestionar la hora.</Text>
        </Section>
      </Section>
    </MarcoCorreo>
  </Html>;
}

export default NuevaReservaAdminEmail;

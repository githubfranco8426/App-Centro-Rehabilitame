import { Head, Html, Preview, Section } from "@react-email/components";
import { cardStyle } from "./estilos";
import { MarcoCorreo, BotonAdministrar, FechaDestacada } from "./marco";
import { Fila, SeparadorPunteado, TarjetaProfesional, TituloSeccion } from "./filas";

export interface ConfirmacionEmailProps {
  pacienteNombre: string;
  pacienteTelefono?: string;
  pacienteEmail: string;
  servicioNombre: string;
  profesionalNombre: string;
  especialidadNombre?: string;
  sedeNombre?: string;
  sedeDireccion?: string;
  fechaFormateada: string;
}

export function ConfirmacionEmail({
  pacienteNombre,
  pacienteTelefono,
  pacienteEmail,
  servicioNombre,
  profesionalNombre,
  especialidadNombre,
  sedeNombre,
  sedeDireccion,
  fechaFormateada,
}: ConfirmacionEmailProps) {
  return (
    <Html lang="es">
      <Head />
      <Preview>{fechaFormateada} · Tu hora con {profesionalNombre} está confirmada.</Preview>
      <MarcoCorreo
        saludoTitulo="Tu hora está confirmada"
        saludoTexto={`Hola, ${pacienteNombre}. Gracias por confiar en Rehabilítame. Estos son los detalles de tu atención en consulta.`}
      >
        <Section style={cardStyle}>
          <FechaDestacada fecha={fechaFormateada} />
          <TarjetaProfesional nombre={profesionalNombre} especialidad={especialidadNombre} />

          <SeparadorPunteado />

          <TituloSeccion>Datos de la reserva</TituloSeccion>
          <Fila label="Servicio" valor={servicioNombre} ultimo={!sedeNombre && !sedeDireccion} />
          {sedeNombre && <Fila label="Centro" valor={sedeNombre} ultimo={!sedeDireccion} />}
          {sedeDireccion && <Fila label="Dirección" valor={sedeDireccion} ultimo />}

          <SeparadorPunteado />

          <TituloSeccion>Datos del paciente</TituloSeccion>
          <Fila label="Nombre" valor={pacienteNombre} ultimo={!pacienteTelefono} />
          {pacienteTelefono && <Fila label="Teléfono" valor={pacienteTelefono} />}
          <Fila label="Email" valor={pacienteEmail} ultimo />

          <BotonAdministrar />
        </Section>
      </MarcoCorreo>
    </Html>
  );
}

export default ConfirmacionEmail;

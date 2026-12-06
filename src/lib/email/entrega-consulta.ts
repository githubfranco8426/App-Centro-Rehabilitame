type Envio = () => Promise<{ error: unknown }>;

// El aviso al centro no depende de que el correo del paciente sea aceptado.
// Resend devuelve algunos fallos en `error`, sin rechazar la promesa.
export async function entregarAvisosConsulta(paciente: Envio, centro?: Envio) {
  async function enviar(fn: Envio) {
    try { return !(await fn()).error; } catch { return false; }
  }
  const [pacienteEnviado, centroEnviado] = await Promise.all([
    enviar(paciente), centro ? enviar(centro) : Promise.resolve(true),
  ]);
  const errores = [!pacienteEnviado && "No se pudo enviar el correo al paciente.", !centroEnviado && "No se pudo enviar el aviso al centro."].filter(Boolean);
  return { exito: pacienteEnviado && centroEnviado, error: errores.length ? errores.join(" ") : null };
}

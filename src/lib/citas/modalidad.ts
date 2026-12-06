function normalizar(nombre: string) {
  return nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Compatibilidad con el catálogo anterior, que identificaba domicilio por
// nombre. domicilio_habilitado indica elegibilidad, no modalidad exclusiva:
// una misma evaluación puede ofrecerse en consulta y a domicilio.
export function esServicioDomiciliario(nombre: string) {
  return /\bdomicil(?:io|iari[oa]s?)\b/.test(normalizar(nombre));
}

export function descripcionAtencion(nombre: string, especialidad: string) {
  const texto = normalizar(nombre);
  if (texto.includes("infantil")) {
    if (texto.includes("seguimiento")) return "Para familias que ya hicieron la evaluación: practicamos lo acordado y revisamos avances.";
    if (texto.includes("kinesica")) return "Para dudas sobre cómo tu hijo se mueve y explora. Incluye informe.";
    if (texto.includes("fonoaudiologica")) return "Para dudas sobre sus gestos, lenguaje, habla o alimentación.";
    return "Atención para niños y niñas.";
  }
  if (texto.includes("informe")) return "Evaluación profesional con informe.";
  if (texto.includes("respiratoria")) return "Atención kinésica del área respiratoria.";
  if (texto.includes("maxilofacial")) return "Atención kinésica del área maxilofacial.";
  return `Atención con un profesional de ${especialidad.toLowerCase()}.`;
}

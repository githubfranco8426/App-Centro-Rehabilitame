import { test } from "node:test";
import assert from "node:assert/strict";
import { esServicioDomiciliario } from "../src/lib/citas/modalidad";

test("el catálogo anterior de domicilio no entra al flujo de consulta", () => {
  for (const nombre of ["Sesion Kinesiologia Domicilio", "Sesión Fonoaudiologia Domicilio", "Evaluación domiciliaria", "VISITAS DOMICILIARIAS"]) assert.equal(esServicioDomiciliario(nombre), true);
});
test("las evaluaciones compartidas siguen disponibles en consulta", () => {
  for (const nombre of ["Evaluación kinésica + informe", "Evaluación fonoaudiológica + informe", "Sesión kinesiología respiratoria", "Recovery"]) assert.equal(esServicioDomiciliario(nombre), false);
});

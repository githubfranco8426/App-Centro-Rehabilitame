import { test } from "node:test";
import assert from "node:assert/strict";
import { entregarAvisosConsulta } from "../src/lib/email/entrega-consulta";

test("correo de consulta: el aviso al centro se intenta aunque falle el paciente", async () => {
  let avisos = 0;
  const resultado = await entregarAvisosConsulta(async () => { throw new Error("Red caída"); }, async () => { avisos++; return { error: null }; });
  assert.equal(avisos, 1);
  assert.equal(resultado.exito, false);
  assert.equal(resultado.error, "No se pudo enviar el correo al paciente.");
});
test("correo de consulta: registra rechazos del proveedor aunque no lance excepción", async () => {
  const resultado = await entregarAvisosConsulta(async () => ({ error: null }), async () => ({ error: { name: "validation_error" } }));
  assert.equal(resultado.exito, false);
  assert.equal(resultado.error, "No se pudo enviar el aviso al centro.");
});
test("cancelaciones no envían aviso de nueva reserva al centro", async () => {
  assert.deepEqual(await entregarAvisosConsulta(async () => ({ error: null })), { exito: true, error: null });
});

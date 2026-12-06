import test from "node:test";
import assert from "node:assert/strict";
import { persistirEventoDomicilio } from "../src/lib/google/evento-domicilio";

const token = { accessToken: "token-ficticio", calendarId: "primary" };
const evento = { resumen: "Evaluación domiciliaria — rehabilita.me", descripcion: "Traslado incluido", inicioIso: "2035-01-15T12:30:00Z", finIso: "2035-01-15T14:30:00Z" };
function transporte(statuses: (number | Error)[]) {
  const calls: { method: string; url: string; body?: string }[] = [];
  const request: typeof fetch = async (url, opts) => {
    calls.push({ method: opts?.method ?? "GET", url: String(url), body: opts?.body as string | undefined });
    const status = statuses.shift();
    if (status instanceof Error) throw status;
    if (!status) throw new Error("Llamada inesperada");
    return new Response(null, { status });
  };
  return { calls, request };
}
test("Google revocado o caído devuelve fallo y no intenta crear eventos a ciegas", async () => {
  for (const status of [401, 403, 500, new Error("Sin conexión")]) {
    const t = transporte([status]);
    assert.equal(await persistirEventoDomicilio(token, "d1230", evento, t.request), false);
    assert.equal(t.calls.length, 1);
  }
});
test("respuesta de creación perdida: reintento actualiza el mismo ID, sin duplicar", async () => {
  const t = transporte([404, new Error("Respuesta perdida"), 200]);
  assert.equal(await persistirEventoDomicilio(token, "d1230", evento, t.request), false);
  assert.equal(await persistirEventoDomicilio(token, "d1230", evento, t.request), true);
  assert.deepEqual(t.calls.map((c) => c.method), ["PUT", "POST", "PUT"]);
  assert.equal(JSON.parse(t.calls[1].body!).id, "d1230");
  assert.ok(t.calls[2].url.endsWith("/d1230"));
  assert.equal(t.calls[1].body!.includes("Paciente"), false);
});
test("reintentos simultáneos con el mismo ID resuelven el 409 actualizando el evento", async () => {
  const t = transporte([404, 409, 200]);
  assert.equal(await persistirEventoDomicilio(token, "d1230", evento, t.request), true);
  assert.deepEqual(t.calls.map((c) => c.method), ["PUT", "POST", "PUT"]);
});
test("cancelación idempotente y error de borrado visible", async () => {
  for (const [status, esperado] of [[204, true], [404, true], [410, true], [401, false], [500, false]] as const) {
    const t = transporte([status]);
    assert.equal(await persistirEventoDomicilio(token, "d1230", null, t.request), esperado);
    assert.equal(t.calls[0].method, "DELETE");
  }
});

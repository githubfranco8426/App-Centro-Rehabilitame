import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { crearBasePruebas } from "./database";
import { fromZonedTime } from "date-fns-tz";
import { solicitudSchema, agendarSchema, normalizarTelefono } from "../src/lib/domicilio/validaciones";

let db: Awaited<ReturnType<typeof crearBasePruebas>>;
const admin = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const paciente = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
let profesional: string; let servicio: string;
const fecha = "2035-01-15";
const inicio = fromZonedTime(`${fecha}T10:00:00`, "America/Santiago").toISOString();
const input = () => ({ envioId: randomUUID(), necesidad: "neurologica", explicacion: "", pacienteNombre: "Paciente de prueba", pacienteEdad: "65", comuna: "Iquique", contactoNombre: "Familiar de prueba", contactoTelefono: "+56 9 1234 5678", contactoRelacion: "Hija", disponibilidad: "Por la mañana" });
const citaDatos = (extra = {}) => ({ rut: "12.345.678-5", direccion: "Dirección de prueba 123", profesionalId: profesional, servicioId: servicio,
  fechaInicio: inicio, duracion: 60, valor: 40000, trasladoAntes: 30, trasladoDespues: 30, aceptacion: true, ...extra });

before(async () => {
  db = await crearBasePruebas();
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,'admin@example.test','{\"nombre\":\"Admin prueba\"}'),($2,'paciente@example.test','{\"nombre\":\"Paciente consulta\"}')", [admin, paciente]);
  await db.query("update profiles set rol = 'admin' where id=$1", [admin]);
  profesional = (await db.query<{ id: string }>("select id from profesionales where nombre='Franco Tabilo'")).rows[0].id;
  servicio = (await db.query<{ id: string }>("select id from servicios where nombre='Evaluación kinésica + informe'")).rows[0].id;
  await db.query("update profesionales set domicilio_habilitado=true where id=$1", [profesional]);
  await db.query("update servicios set domicilio_habilitado=true where id=$1", [servicio]);
  await db.exec("update configuracion_domicilio set habilitado=true; delete from disponibilidad_semanal;");
  await db.query("insert into disponibilidad_semanal(profesional_id,dia_semana,hora_inicio,hora_fin,modalidad) select $1,d,'09:00','18:00','domicilio' from generate_series(0,6) d", [profesional]);
  await db.query("insert into disponibilidad_semanal(profesional_id,dia_semana,hora_inicio,hora_fin,modalidad) select $1,d,'09:00','18:00','consulta' from generate_series(0,6) d", [profesional]);
});
after(async () => { await db.close(); });

async function role(name: string, uid = "") { await db.exec(`set local role ${name};`); await db.query("select set_config('request.jwt.claim.sub',$1,true)", [uid]); }
async function aislado(fn: () => Promise<void>) { await db.exec("begin"); try { await fn(); } finally { await db.exec("rollback"); } }
async function falla(sql: string, params: unknown[] = [], match?: RegExp) {
  await db.exec("savepoint esperado");
  try { await assert.rejects(db.query(sql, params), match ?? /./); } finally { await db.exec("rollback to savepoint esperado"); }
}
async function solicitud(extra = {}, huella = randomUUID(), envio = randomUUID()) {
  await role("service_role");
  const datos = solicitudSchema.parse({ ...input(), ...extra });
  const id = (await db.query<{ id: string }>("select recibir_solicitud_domiciliaria($1,$2,$3,$4) as id", [envio, huella, ["telefono:test"], datos])).rows[0].id;
  await role("authenticated", admin);
  return id;
}
async function agendar(id: string, extra = {}, bloques: unknown = null) {
  return (await db.query<{ id: string }>("select agendar_evaluacion_domiciliaria($1,$2,$3) as id", [id, citaDatos(extra), bloques])).rows[0].id;
}

test("aviso domiciliario: reclamo único, fallo conserva solicitud y reintento no duplica enviados", () => aislado(async () => {
  const id = await solicitud();
  await role("service_role");
  const reclamar = () => db.query<{ id: string; token: string }>("select * from reclamar_aviso_domiciliario($1)", [id]);
  const primero = (await reclamar()).rows[0];
  assert.equal(primero.id, id);
  assert.equal((await reclamar()).rows.length, 0);
  await db.query("update solicitudes_domiciliarias set aviso_email_estado='error' where id=$1", [id]);
  const segundo = (await reclamar()).rows[0];
  assert.notEqual(segundo.token, primero.token);
  assert.equal((await db.query("update solicitudes_domiciliarias set aviso_email_estado='enviado' where id=$1 and aviso_email_token=$2 returning id", [id, primero.token])).rows.length, 0);
  await db.query("update solicitudes_domiciliarias set aviso_email_estado='enviado' where id=$1 and aviso_email_token=$2", [id, segundo.token]);
  assert.equal((await reclamar()).rows.length, 0);
  assert.equal((await db.query("select id from solicitudes_domiciliarias where id=$1", [id])).rows.length, 1);
}));

test("aviso: recupera trabajador interrumpido, evita reenvío ambiguo fuera de idempotencia y protege RPC", () => aislado(async () => {
  const id = await solicitud();
  await role("service_role");
  await db.query("select * from reclamar_aviso_domiciliario($1)", [id]);
  await db.query("update solicitudes_domiciliarias set aviso_email_intento_at=now()-interval '11 minutes' where id=$1", [id]);
  assert.equal((await db.query("select * from reclamar_aviso_domiciliario($1)", [id])).rows.length, 1);
  await db.query("update solicitudes_domiciliarias set aviso_email_estado='error',aviso_email_primer_intento=now()-interval '24 hours' where id=$1", [id]);
  assert.equal((await db.query("select * from reclamar_aviso_domiciliario($1)", [id])).rows.length, 0);
  for (const [name, uid] of [["anon", ""], ["authenticated", paciente], ["authenticated", admin]]) {
    await role(name, uid);
    await falla("select * from reclamar_aviso_domiciliario($1)", [id], /permission denied/);
  }
}));

test("formulario sin RUT/cuenta, teléfono normalizado y traslados explícitos", () => {
  assert.equal(solicitudSchema.parse(input()).contactoTelefono, "56912345678");
  assert.equal(normalizarTelefono("9 1234 5678"), "56912345678");
  assert.equal(solicitudSchema.safeParse({ ...input(), pacienteEdad: "" }).success, false);
  assert.equal(solicitudSchema.safeParse({ ...input(), contactoTelefono: "123" }).success, false);
  const datos = { ...citaDatos(), profesionalId: randomUUID(), servicioId: randomUUID(), fechaInicio: `${fecha}T10:00`, aceptacion: "on" };
  assert.equal(agendarSchema.safeParse(datos).success, true);
  assert.equal(agendarSchema.safeParse({ ...datos, trasladoAntes: "" }).success, false);
  assert.equal(agendarSchema.safeParse({ ...datos, trasladoAntes: "0" }).success, true);
  assert.equal(agendarSchema.safeParse({ ...datos, aceptacion: "" }).success, false);
});
test("migraciones completas: idempotencia por envío y huella, sin crear cuentas", () => aislado(async () => {
  const idEnvio = randomUUID(), huella = randomUUID();
  const a = await solicitud({}, huella, idEnvio);
  const b = await solicitud({}, randomUUID(), idEnvio);
  const c = await solicitud({}, huella);
  assert.equal(a, b); assert.equal(a, c);
  await role("postgres");
  assert.equal((await db.query<{ n: number }>("select count(*)::int n from auth.users")).rows[0].n, 2);
}));
test("acceso apagado bloquea solicitudes; límite distribuido por contacto", () => aislado(async () => {
  await role("service_role");
  await db.exec("update configuracion_domicilio set habilitado=false");
  await falla("select recibir_solicitud_domiciliaria($1,$2,$3,$4)", [randomUUID(), randomUUID(), ["test"], solicitudSchema.parse(input())], /habilitado/);
  await db.exec("update configuracion_domicilio set habilitado=true");
  for (let i = 0; i < 5; i++) await solicitud({ pacienteNombre: `Paciente ${i}` });
  await role("service_role");
  await falla("select recibir_solicitud_domiciliaria($1,$2,$3,$4)", [randomUUID(), randomUUID(), ["telefono:test"], solicitudSchema.parse(input())], /varias solicitudes/);
}));
test("visitantes y pacientes no leen solicitudes ni pacientes domiciliarios ni invocan RPC administrativas", () => aislado(async () => {
  const id = await solicitud(); await agendar(id);
  await role("anon");
  await falla("select * from solicitudes_domiciliarias", [], /permission denied/);
  await falla("select * from pacientes_domiciliarios", [], /permission denied/);
  await falla("select recibir_solicitud_domiciliaria($1,$2,$3,$4)", [randomUUID(), randomUUID(), [], {}], /permission denied/);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /permission denied/);
  await role("authenticated", paciente);
  assert.equal((await db.query("select * from solicitudes_domiciliarias")).rows.length, 0);
  assert.equal((await db.query("select * from pacientes_domiciliarios")).rows.length, 0);
  assert.equal((await db.query("select * from citas where modalidad='domicilio'")).rows.length, 0);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /Acceso reservado/);
  await falla("update profiles set rol='admin' where id=$1", [paciente], /rol no puede/);
  await falla("insert into solicitudes_domiciliarias(envio_id,huella,necesidad,paciente_nombre,paciente_edad,comuna,contacto_nombre,contacto_telefono,contacto_relacion,disponibilidad) values ($1,'x','otra','Prueba',65,'Iquique','Prueba','56912345678','Hija','Mañanas')", [randomUUID()], /row-level security/);
}));
test("conversión repetida produce una sola cita y mantiene paciente separado del familiar", () => aislado(async () => {
  const id = await solicitud();
  const [a, b] = await Promise.all([agendar(id), agendar(id)]);
  assert.equal(a, b);
  const c = (await db.query<{ paciente_id: null; nombre: string; contacto_nombre: string; estado: string }>("select c.paciente_id,p.nombre,c.contacto_nombre,s.estado from citas c join pacientes_domiciliarios p on p.id=c.paciente_domiciliario_id join solicitudes_domiciliarias s on s.id=c.solicitud_id where c.id=$1", [a])).rows[0];
  assert.equal(c.paciente_id, null); assert.equal(c.nombre, "Paciente de prueba"); assert.equal(c.contacto_nombre, "Familiar de prueba"); assert.equal(c.estado, "agendada");
  await falla("update citas set paciente_id=$1 where id=$2", [paciente, a], /paciente_unico/);
  await falla("update citas set direccion_domicilio=null where id=$1", [a], /paciente_unico/);
}));
test("una familia puede solicitar para distintos pacientes sin fusionarlos", () => aislado(async () => {
  const a = await solicitud(); const b = await solicitud({ pacienteNombre: "Segundo paciente" });
  await agendar(a); await agendar(b, { rut: "9.876.543-3", fechaInicio: fromZonedTime(`${fecha}T13:00`, "America/Santiago").toISOString() });
  assert.equal((await db.query<{ n: number }>("select count(*)::int n from pacientes_domiciliarios")).rows[0].n, 2);
}));
test("atención y traslados impiden reservas públicas; cancelar libera todo el intervalo", () => aislado(async () => {
  const id = await solicitud(); const cita = await agendar(id);
  const clash = fromZonedTime(`${fecha}T09:30`, "America/Santiago").toISOString();
  const sql = "insert into citas(paciente_id,profesional_id,servicio_id,fecha_inicio,fecha_fin,creada_por) values ($1,$2,$3,$4,$4::timestamptz+interval '30 minutes',$1)";
  await role("authenticated", paciente);
  await falla(sql, [paciente, profesional, servicio, clash], /no_solapamiento/);
  const slots = (await db.query<{ slot_inicio: Date }>("select * from get_available_slots($1,$2,$3)", [profesional, servicio, fecha])).rows;
  assert.equal(slots.some((s) => new Date(s.slot_inicio).toISOString() === clash), false);
  await role("authenticated", admin);
  await db.query("update citas set estado='cancelada' where id=$1", [cita]);
  assert.equal((await db.query<{ estado: string }>("select estado from solicitudes_domiciliarias where id=$1", [id])).rows[0].estado, "en_coordinacion");
  await role("authenticated", paciente); await db.query(sql, [paciente, profesional, servicio, clash]);
}));
test("reagendamiento con choque revierte cambios; éxito conserva ID y vínculo", () => aislado(async () => {
  const id = await solicitud(); const cita = await agendar(id);
  const hora = fromZonedTime(`${fecha}T13:00`, "America/Santiago").toISOString();
  await db.query("insert into citas(paciente_id,profesional_id,servicio_id,fecha_inicio,fecha_fin,creada_por) values ($1,$2,$3,$4,$4::timestamptz+interval '30 minutes',$1)", [paciente, profesional, servicio, hora]);
  await falla("select reagendar_cita_domiciliaria($1,$2,null)", [cita, citaDatos({ fechaInicio: hora })], /no_solapamiento/);
  const original = (await db.query<{ estado: string; fecha_inicio: Date }>("select estado,fecha_inicio from citas where id=$1", [cita])).rows[0];
  assert.equal(original.estado, "confirmada"); assert.equal(new Date(original.fecha_inicio).toISOString(), inicio);
  const nuevoInicio = fromZonedTime(`${fecha}T15:00`, "America/Santiago").toISOString();
  const r = (await db.query<{ id: string }>("select reagendar_cita_domiciliaria($1,$2,null) as id", [cita, citaDatos({ fechaInicio: nuevoInicio })])).rows[0].id;
  assert.equal(r, cita);
  assert.equal((await db.query<{ estado: string }>("select estado from solicitudes_domiciliarias where id=$1", [id])).rows[0].estado, "agendada");
  assert.equal((await db.query<{ google_sync_generacion: number }>("select google_sync_generacion from citas where id=$1", [cita])).rows[0].google_sync_generacion, 1);
}));
test("cerrar con motivo y volver a coordinar después de cancelar conserva una sola primera cita", () => aislado(async () => {
  const id = await solicitud(); const cita = await agendar(id);
  await falla("update solicitudes_domiciliarias set estado='cerrada',motivo_cierre='Prueba' where id=$1", [id], /cita activa/);
  await db.query("select estado_cita_domiciliaria($1,'cancelada')", [cita]);
  await db.query("update solicitudes_domiciliarias set estado='cerrada',motivo_cierre='La familia decidió esperar' where id=$1", [id]);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /cerrada/);
  await db.query("update solicitudes_domiciliarias set estado='en_coordinacion',motivo_cierre=null where id=$1", [id]);
  assert.equal(await agendar(id, { trasladoAntes: 0, trasladoDespues: 0 }), cita);
  assert.equal((await db.query<{ n: number }>("select count(*)::int n from citas where solicitud_id=$1", [id])).rows[0].n, 1);
}));
test("faltan duración o traslado, valor/dirección/aceptación: la transacción no crea paciente ni cita", () => aislado(async () => {
  const id = await solicitud();
  for (const datos of [citaDatos({ duracion: null }), citaDatos({ trasladoAntes: null }), citaDatos({ valor: null }), citaDatos({ direccion: null }), citaDatos({ aceptacion: false })]) {
    await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, datos]);
  }
  assert.equal((await db.query<{ n: number }>("select count(*)::int n from pacientes_domiciliarios")).rows[0].n, 0);
  assert.equal((await db.query<{ n: number }>("select count(*)::int n from citas where solicitud_id=$1", [id])).rows[0].n, 0);
}));
test("sin cupos, cupos sólo de consulta, margen fuera de bloque y bloqueos generales impiden confirmar", () => aislado(async () => {
  const id = await solicitud();
  await db.query("delete from disponibilidad_semanal where modalidad='domicilio'");
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /Sin cupos/);
  await db.query("insert into disponibilidad_semanal(profesional_id,dia_semana,hora_inicio,hora_fin,modalidad) values ($1,1,'10:00','12:00','domicilio')", [profesional]);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /Sin cupos/);
  await db.query("update disponibilidad_semanal set hora_inicio='09:00',hora_fin='18:00' where modalidad='domicilio'");
  await db.query("insert into bloqueos(fecha_inicio,fecha_fin,motivo) values ($1,$1::timestamptz+interval '30 minutes','Bloqueo prueba')", [inicio]);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /bloqueado/);
}));
test("Google conectado sin bloques válidos no usa la disponibilidad semanal", () => aislado(async () => {
  const id = await solicitud();
  await db.query("insert into profesional_google_tokens(profesional_id,email,refresh_token,calendar_id) values ($1,'google@example.test','test','primary')", [profesional]);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,$3)", [id, citaDatos(), []], /Sin cupos/);
  assert.ok(await agendar(id, {}, [{ inicio: fromZonedTime(`${fecha}T09:00`, "America/Santiago").toISOString(), fin: fromZonedTime(`${fecha}T18:00`, "America/Santiago").toISOString() }]));
}));
test("profesional/servicio inactivo, aceptación ausente y responsable no administrador se rechazan", () => aislado(async () => {
  const id = await solicitud();
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos({ aceptacion: false })], /aceptación/);
  await db.query("update profesionales set activo=false where id=$1", [profesional]);
  await falla("select agendar_evaluacion_domiciliaria($1,$2,null)", [id, citaDatos()], /no están habilitados/);
  await falla("update solicitudes_domiciliarias set responsable_id=$1 where id=$2", [paciente, id], /administrador/);
  await falla("update solicitudes_domiciliarias set estado='cerrada' where id=$1", [id], /check constraint/);
}));

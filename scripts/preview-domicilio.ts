// Vista de pruebas únicamente: API compatible mínima y PostgreSQL en memoria.
// Sólo escucha en localhost, sin cuentas, contactos ni claves de producción.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { crearBasePruebas } from "../tests/database";

async function main() {
  const db = await crearBasePruebas();
  await db.exec("update configuracion_domicilio set habilitado=true");
  let fallaPendiente = process.argv.includes("--fail-once");
  const api = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:3411");
      // Lectura del recorrido de consulta, con horarios de la base ficticia.
      if (url.pathname === "/rest/v1/profesional_google_tokens" && req.method === "GET") { res.end("[]"); return; }
      if (url.pathname === "/rest/v1/rpc/get_available_slots" && req.method === "POST") {
        let body = ""; for await (const chunk of req) body += chunk;
        const data = JSON.parse(body);
        const result = await db.query("select * from get_available_slots($1,$2,$3::date)", [data.p_profesional_id, data.p_servicio_id, data.p_fecha]);
        res.end(JSON.stringify(result.rows)); return;
      }
      if (url.pathname === "/rest/v1/rpc/recibir_solicitud_domiciliaria" && req.method === "POST") {
        if (fallaPendiente) { fallaPendiente = false; res.statusCode = 500; res.end(JSON.stringify({ message: "Fallo simulado, sin guardar solicitud." })); return; }
        let body = ""; for await (const chunk of req) body += chunk;
        const data = JSON.parse(body);
        await db.exec("begin; set local role service_role;");
        try {
          const result = await db.query<{ id: string }>("select recibir_solicitud_domiciliaria($1,$2,$3,$4) as id", [data.p_envio, data.p_huella, data.p_claves, data.p_datos]);
          await db.exec("commit"); res.end(JSON.stringify(result.rows[0].id));
          console.log("Solicitud de prueba guardada en memoria.");
        } catch { await db.exec("rollback"); res.statusCode = 400; res.end(JSON.stringify({ message: "Solicitud inválida." })); }
        return;
      }
      const table = url.pathname.replace("/rest/v1/", "");
      if (req.method === "GET" && ["configuracion_domicilio", "especialidades", "profesionales", "servicios"].includes(table)) {
        let rows = (await db.query<Record<string, unknown>>(`select * from public.${table}`)).rows;
        for (const [key, filter] of url.searchParams) if (filter.startsWith("eq.")) rows = rows.filter((row) => String(row[key]) === filter.slice(3));
        if (req.headers.accept?.includes("application/vnd.pgrst.object")) res.end(JSON.stringify(rows[0] ?? null));
        else res.end(JSON.stringify(rows));
        return;
      }
      res.statusCode = 404; res.end(JSON.stringify({ message: "Esta API de prueba sólo expone el flujo público domiciliario." }));
    } catch { res.statusCode = 500; res.end(JSON.stringify({ message: "Error de prueba." })); }
  });
  await new Promise<void>((resolve) => api.listen(3411, "127.0.0.1", resolve));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3100"], {
    windowsHide: true, stdio: "inherit", env: { ...process.env, RESEND_API_KEY: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3411", NEXT_PUBLIC_SUPABASE_ANON_KEY: "preview-local-key",
      SUPABASE_SERVICE_ROLE_KEY: "preview-local-service-key", SOLICITUDES_HASH_SECRET: "preview-local-test-secret", VERCEL: "", NEXT_PUBLIC_GA_ID: "", NEXT_PUBLIC_GOOGLE_ADS_ID: "" },
  });
  console.log("Vista local con datos ficticios: http://127.0.0.1:3100/solicitar-evaluacion");
  const close = () => { child.kill(); api.close(); void db.close(); };
  process.on("SIGINT", close); process.on("SIGTERM", close);
  child.on("exit", () => { api.close(); void db.close(); });
}
void main();

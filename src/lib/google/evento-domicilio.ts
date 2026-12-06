type TokenInfo = { accessToken: string; calendarId: string };
type EventoInput = { resumen: string; descripcion?: string; inicioIso: string; finIso: string };

// Transporte separado para verificar fallos/reintentos sin conectar un calendario real.
export async function persistirEventoDomicilio(token: TokenInfo, id: string, evento: EventoInput | null, request: typeof fetch = fetch): Promise<boolean> {
  try {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(token.calendarId)}/events`;
    const headers = { Authorization: `Bearer ${token.accessToken}`, "Content-Type": "application/json" };
    if (!evento) {
      const res = await request(`${url}/${id}`, { method: "DELETE", headers });
      return res.ok || res.status === 404 || res.status === 410;
    }
    const body = { summary: evento.resumen, description: evento.descripcion, start: { dateTime: evento.inicioIso }, end: { dateTime: evento.finIso } };
    const update = await request(`${url}/${id}`, { method: "PUT", headers, body: JSON.stringify(body) });
    if (update.ok) return true;
    if (update.status !== 404 && update.status !== 410) return false;
    const created = await request(url, { method: "POST", headers, body: JSON.stringify({ ...body, id }) });
    if (created.status === 409) {
      const retry = await request(`${url}/${id}`, { method: "PUT", headers, body: JSON.stringify(body) });
      return retry.ok;
    }
    return created.ok;
  } catch { return false; }
}

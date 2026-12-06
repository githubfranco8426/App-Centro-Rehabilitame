"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { analizarReel, reelSchema, referenciaHistorica, type Reel, type Report, type Revision } from "@/lib/contenido/model";
import { guardarRevision, guardarMetricas, eliminarRevision } from "@/lib/contenido/actions";

const field = "mt-2 block w-full rounded-xl border border-[#1b365d]/20 bg-white p-3 text-[#1b365d] focus:outline-2 focus:outline-[#1b365d]";
const primary = "rounded-full bg-[#1b365d] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "rounded-full border border-[#1b365d]/25 px-4 py-2 text-sm disabled:opacity-50";

function Informe({ report }: { report: Report }) {
  return <section aria-label="Informe editorial" className="space-y-4">
    <div className="rounded-2xl bg-[#1b365d] p-6 text-white"><p className="text-sm">Preparación editorial · reglas propias v1</p><p className="mt-2 text-3xl font-semibold">{report.cumplidos} de 6 criterios</p><p className="mt-3 text-sm leading-relaxed">No es una probabilidad de viralidad. No se han analizado automáticamente las imágenes, el audio ni la atención de espectadores.</p></div>
    {report.advertencias.map(s => <p key={s} className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{s}</p>)}
    {report.checks.map(c => <div key={c.nombre} className="rounded-2xl border border-[#1b365d]/15 bg-white p-5"><h3 className="font-semibold">{c.cumple ? "✓" : "→"} {c.nombre}</h3><p className="mt-2 text-sm text-slate-600">{c.evidencia}</p>{!c.cumple && <p className="mt-3 text-sm">{c.mejora}</p>}</div>)}
  </section>;
}

function RevisionGuardada({ revision, onLoad }: { revision: Revision; onLoad: (r: Reel) => void }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const router = useRouter();
  return <details className="rounded-2xl border border-[#1b365d]/20 bg-white p-5">
    <summary className="cursor-pointer font-semibold">{revision.reel.titulo} · {revision.reel.version} <span className="font-normal">· {revision.informe.cumplidos}/6</span></summary>
    <p className="my-4 text-xs text-slate-600">{new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" }).format(new Date(revision.created_at))} · {revision.reel.duracion.toFixed(1)} s</p>
    <p className="mb-4 text-sm">Gancho: {revision.reel.gancho}</p>
    <button type="button" className={secondary} onClick={() => onLoad(revision.reel)}>Usar guion en otra versión</button>
    <div className="mt-5"><Informe report={revision.informe} /></div>
    <form className="mt-6 space-y-4 border-t pt-5" onSubmit={e => {
      e.preventDefault(); const form = new FormData(e.currentTarget);
      start(async () => { const result = await guardarMetricas(revision.id, { alcance: Number(form.get("alcance")), guardados: Number(form.get("guardados")), compartidos: Number(form.get("compartidos")), consultas: Number(form.get("consultas")), pagado: form.get("pagado") === "on" }); setMessage(result.error ?? "Métricas guardadas."); if (result.ok) router.refresh(); });
    }}>
      <h3 className="font-semibold">Resultados reales a los 7 días</h3>
      <p className="text-sm text-slate-600">Copia recuentos agregados de Instagram al cerrar los primeros 7 días. Consultas pertinentes según registro interno, sin datos de personas. No se importan automáticamente.</p>
      <div className="grid grid-cols-2 gap-3">{(["alcance", "guardados", "compartidos", "consultas"] as const).map(name => <label key={name} className="text-sm capitalize">{name}<input className={field} name={name} type="number" min="0" max={name === "consultas" ? 1e7 : 1e9} step="1" required defaultValue={revision.metricas?.[name] ?? ""} /></label>)}</div>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="pagado" defaultChecked={revision.metricas?.pagado} />Tuvo promoción pagada (se excluye de la referencia orgánica).</label>
      <label className="flex gap-2 text-sm"><input type="checkbox" required />Confirmo que son recuentos del cierre a 7 días de esta versión publicada.</label>
      <button className={secondary} disabled={pending}>Guardar métricas</button>
    </form>
    <button type="button" disabled={pending} className="mt-5 text-sm text-red-800 underline" onClick={() => { if (window.confirm("¿Eliminar esta revisión y sus métricas del historial?")) start(async () => { const result = await eliminarRevision(revision.id); setMessage(result.error ?? "Revisión eliminada."); if(result.ok) router.refresh(); }); }}>Eliminar revisión</button>
    <p role="status" className="mt-3 text-sm">{message}</p>
  </details>;
}

export function ReelWorkspace({ revisiones, historialDisponible }: { revisiones: Revision[]; historialDisponible: boolean }) {
  const [video, setVideo] = useState<{ url: string; duracion: number; ancho: number; alto: number } | null>(null);
  const [draft, setDraft] = useState({ titulo: "", version: "v1", gancho: "", desarrollo: "", cierre: "", subtitulos: false, revisionClinica: false, derechos: false });
  const [report, setReport] = useState<Report | null>(null);
  const [snapshot, setSnapshot] = useState<Reel | null>(null);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const saveId = useRef("");
  const sequence = useRef(0);
  const router = useRouter();
  const reference = referenciaHistorica(revisiones);
  useEffect(() => () => { if(video) URL.revokeObjectURL(video.url); }, [video]);
  useEffect(() => () => { sequence.current += 1; }, []);
  function update<K extends keyof typeof draft>(key: K, value: typeof draft[K]) { setDraft(d => ({ ...d, [key]: value })); setReport(null); setSnapshot(null); setSaved(false); }
  async function selectVideo(file?: File) {
    const ticket = ++sequence.current; setVideo(null); setReport(null); setSnapshot(null); setSaved(false); setMessage("");
    if (!file) { setReading(false); return; }
    if (file.size > 100 * 1024 * 1024 || !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) { setReading(false); setMessage("Selecciona un MP4, WebM o MOV de hasta 100 MB."); return; }
    setReading(true);
    const url = URL.createObjectURL(file); const element = document.createElement("video"); element.preload = "metadata";
    let timer: ReturnType<typeof setTimeout>;
    try {
      await new Promise<void>((resolve, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 15000); element.onloadedmetadata = () => resolve(); element.onerror = () => reject(new Error("video")); element.src = url; });
      const metadata = { duracion: element.duration, ancho: element.videoWidth, alto: element.videoHeight };
      if (ticket !== sequence.current) { URL.revokeObjectURL(url); return; }
      if (!Number.isFinite(metadata.duracion) || metadata.duracion <= 0 || metadata.duracion > 180 || !metadata.ancho || !metadata.alto) throw new Error("metadata");
      setVideo({ url, ...metadata });
    } catch { URL.revokeObjectURL(url); if(ticket === sequence.current) setMessage("No se pudo leer el video. Usa un formato compatible de hasta 180 segundos."); }
    finally { clearTimeout(timer!); element.removeAttribute("src"); element.load(); if(ticket === sequence.current) setReading(false); }
  }
  return <main className="mx-auto w-full max-w-6xl space-y-8 bg-[#faf8f3] px-5 py-9 text-[#1b365d] sm:px-8">
    <header className="max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#667044]">Rehabilítame · Estudio de contenidos</p><h1 className="mt-3 font-heading text-3xl font-semibold sm:text-4xl">Revisa tu próximo Reel.</h1><p className="mt-4 leading-relaxed text-slate-600">Compara inicios, ajusta el guion y prepara una publicación clara para pacientes y familias de Iquique y Alto Hospicio.</p></header>
    <section className="grid gap-4 sm:grid-cols-3" aria-label="Alcance del análisis">
      {[ ["Evaluación propia", "Reglas editoriales transparentes; sin conexión a Virality Predictor."], ["Video en tu equipo", "Vista previa y lectura de duración y dimensiones. El archivo no se sube."], ["Predicción no disponible", "Sin modelo validado para predecir viralidad, alcance o retención."] ].map(([a,b]) => <div key={a} className="rounded-2xl border border-[#1b365d]/15 p-5"><h2 className="font-semibold">{a}</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">{b}</p></div>)}
    </section>
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <form className="space-y-5 rounded-3xl border border-[#1b365d]/15 bg-white p-5 sm:p-7" onSubmit={e => {
        e.preventDefault(); setMessage("");
        const parsed = reelSchema.safeParse({ ...draft, duracion: video?.duracion, ancho: video?.ancho, alto: video?.alto });
        if(!parsed.success) { setMessage("Selecciona un video válido, completa el guion y confirma los derechos de uso."); return; }
        setSnapshot(parsed.data); setReport(analizarReel(parsed.data)); saveId.current = crypto.randomUUID(); setSaved(false);
      }}>
        <h2 className="text-xl font-semibold">1. Video y guion</h2>
        <label className="block text-sm">Video propio · MP4, WebM o MOV · hasta 100 MB y 180 s<input className={field} type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e => void selectVideo(e.target.files?.[0])} /></label>
        {reading && <p role="status">Leyendo duración y dimensiones…</p>}
        {video && <div><video src={video.url} controls playsInline preload="metadata" aria-label="Vista previa local del Reel" className="mx-auto max-h-80 w-full rounded-xl bg-[#1b365d]" /><p className="mt-2 text-xs">{video.duracion.toFixed(1)} s · {video.ancho} × {video.alto} px</p></div>}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]"><label className="text-sm">Nombre de la pieza<input className={field} maxLength={120} minLength={3} required value={draft.titulo} onChange={e => update("titulo", e.target.value)} /></label><label className="text-sm">Versión<input className={field} maxLength={40} required value={draft.version} onChange={e => update("version", e.target.value)} /></label></div>
        {([ ["gancho", "Gancho · lo que dices al inicio", 500, 5], ["desarrollo", "Desarrollo · una idea central", 6000, 10], ["cierre", "Cierre · acción y destino", 500, 3] ] as const).map(([name,label,max,min]) => <label key={name} className="block text-sm">{label}<textarea className={field} required minLength={min} maxLength={max} rows={name === "desarrollo" ? 5 : 2} value={draft[name]} onChange={e => update(name, e.target.value)} /></label>)}
        <p className="text-xs leading-relaxed text-slate-600">El análisis usa este texto. Comprueba que coincide con el video. No incluyas nombres, contactos ni antecedentes de pacientes.</p>
        {([ ["subtitulos", "He comprobado la legibilidad y exactitud de los subtítulos."], ["revisionClinica", "Franco o Bárbara revisó las afirmaciones clínicas."], ["derechos", "Tengo autorización para usar las imágenes y el contenido; no contienen datos identificables de pacientes."] ] as const).map(([key,label]) => <label key={key} className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" className="mt-1" checked={draft[key]} onChange={e => update(key, e.target.checked)} required={key === "derechos"} />{label}</label>)}
        <button className={primary} disabled={!video || reading || pending}>Evaluar preparación</button>
      </form>
      <div className="space-y-5"><h2 className="text-xl font-semibold">2. Revisión antes de publicar</h2>{report ? <><Informe report={report} /><p className="text-sm text-slate-600">Al guardar se enviarán el guion, los datos técnicos y este informe al historial privado del equipo. No se publica en Instagram.</p><button type="button" className={primary} disabled={pending || saved || !historialDisponible} onClick={() => { if(!snapshot) return; start(async () => { const result = await guardarRevision(saveId.current, snapshot); setMessage(result.error ?? "Revisión guardada en el historial privado."); if(result.ok) { setSaved(true); router.refresh(); } }); }}>{saved ? "Guardado" : pending ? "Guardando…" : "Guardar esta versión"}</button></> : <div className="rounded-3xl border border-dashed border-[#1b365d]/25 p-8 text-sm leading-relaxed text-slate-600">Selecciona el video y completa su guion para revisar seis criterios editoriales. Las observaciones aparecerán aquí con su fundamento.</div>}<p role="status" aria-live="polite" className="text-sm">{message}</p></div>
    </div>
    <section className="space-y-4 border-t border-[#1b365d]/20 pt-8"><h2 className="text-2xl font-semibold">3. Historial y versiones</h2><p className="text-sm text-slate-600">Hasta 100 revisiones recientes. Abre dos versiones para comparar su gancho y los criterios cumplidos; más criterios no garantizan más alcance.</p>
      {!historialDisponible ? <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">El historial no está disponible. Falta habilitar su tabla o se perdió la conexión. Puedes evaluar el borrador, pero no guardarlo todavía.</p> : !revisiones.length ? <p className="rounded-xl border p-5">Aún no hay revisiones guardadas.</p> : revisiones.map(r => <RevisionGuardada key={r.id} revision={r} onLoad={r => { setDraft({ ...r, version: `${r.version.slice(0,28)} · nueva`, derechos: false }); setReport(null); setSnapshot(null); setSaved(false); void selectVideo(); setMessage("Guion recuperado. Selecciona el video correspondiente y revisa la nueva versión."); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}
    </section>
    <aside className="rounded-2xl bg-[#667044]/10 p-6"><h2 className="font-semibold">Referencia orgánica de la cuenta</h2><p className="mt-2 text-sm leading-relaxed">{reference.mediana === null ? `Hay ${reference.n} piezas con resultados a 7 días. Se necesitan al menos 5 piezas orgánicas distintas para mostrar una mediana.` : `Mediana observada: ${reference.mediana.toLocaleString("es-CL")} cuentas alcanzadas en ${reference.n} piezas orgánicas distintas a 7 días.`} Es una referencia descriptiva de los registros recientes, no una predicción para este Reel. Conserva el mismo nombre para las versiones de una pieza; se usa su registro con métricas más reciente.</p></aside>
  </main>;
}

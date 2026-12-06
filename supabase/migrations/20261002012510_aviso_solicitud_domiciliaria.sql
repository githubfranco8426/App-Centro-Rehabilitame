alter table public.solicitudes_domiciliarias
  add column aviso_email_estado text not null default 'pendiente' check (aviso_email_estado in ('pendiente','enviando','enviado','error')),
  add column aviso_email_token uuid,
  add column aviso_email_primer_intento timestamptz,
  add column aviso_email_intento_at timestamptz,
  add column aviso_email_enviado_at timestamptz,
  add column aviso_email_id text;

-- Un único trabajador obtiene el aviso. No repetir un envío ambiguo fuera
-- de las 24 horas de idempotencia de Resend: requiere revisión del proveedor.
create function public.reclamar_aviso_domiciliario(p_id uuid)
returns table(id uuid, token uuid) language sql security invoker set search_path='' as $$
  update public.solicitudes_domiciliarias s
  set aviso_email_estado='enviando', aviso_email_token=gen_random_uuid(),
      aviso_email_primer_intento=coalesce(s.aviso_email_primer_intento,now()), aviso_email_intento_at=now()
  where s.id=p_id
    and (s.aviso_email_estado in ('pendiente','error') or
      (s.aviso_email_estado='enviando' and s.aviso_email_intento_at < now()-interval '10 minutes'))
    and (s.aviso_email_primer_intento is null or s.aviso_email_primer_intento > now()-interval '23 hours')
  returning s.id,s.aviso_email_token;
$$;
revoke all on function public.reclamar_aviso_domiciliario(uuid) from public,anon,authenticated;
grant execute on function public.reclamar_aviso_domiciliario(uuid) to service_role;

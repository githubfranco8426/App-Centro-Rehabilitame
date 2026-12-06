-- Guiones y métricas agregadas del equipo. No almacena videos ni pacientes.
create table public.contenido_reels (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  reel jsonb not null check (jsonb_typeof(reel) = 'object' and octet_length(reel::text) <= 40000),
  informe jsonb not null check (jsonb_typeof(informe) = 'object' and octet_length(informe::text) <= 20000),
  metricas jsonb check (metricas is null or (jsonb_typeof(metricas) = 'object' and octet_length(metricas::text) <= 1000))
);
create index contenido_reels_created_at on public.contenido_reels (created_at desc);
alter table public.contenido_reels enable row level security;
revoke all on public.contenido_reels from public, anon, authenticated;
grant select, insert, update, delete on public.contenido_reels to authenticated;
create policy "contenido: solo administradores" on public.contenido_reels
  for all to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));

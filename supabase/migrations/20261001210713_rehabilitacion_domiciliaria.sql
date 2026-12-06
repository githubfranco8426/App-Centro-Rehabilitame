-- Ampliación aditiva. El acceso público queda apagado hasta configurar el equipo.
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
grant usage on schema privado to authenticated, service_role;

create table public.configuracion_domicilio (
  id boolean primary key default true check (id),
  habilitado boolean not null default false
);
insert into public.configuracion_domicilio default values;
alter table public.configuracion_domicilio enable row level security;
revoke all on public.configuracion_domicilio from anon, authenticated;
grant select on public.configuracion_domicilio to anon, authenticated;
grant update on public.configuracion_domicilio to authenticated;
create policy "configuracion domicilio: lectura" on public.configuracion_domicilio for select using (true);
create policy "configuracion domicilio: admin" on public.configuracion_domicilio for update to authenticated using (public.es_admin()) with check (public.es_admin());

alter table public.profesionales add column domicilio_habilitado boolean not null default false;
alter table public.servicios add column domicilio_habilitado boolean not null default false;
alter table public.disponibilidad_semanal add column modalidad text not null default 'consulta' check (modalidad in ('consulta', 'domicilio'));

create table public.solicitudes_domiciliarias (
  id uuid primary key default gen_random_uuid(),
  envio_id uuid not null unique,
  huella text not null,
  necesidad text not null check (necesidad in ('post_hospitalizacion','neurologica','respiratoria','autonomia','otra')),
  explicacion text not null default '' check (length(explicacion) <= 1000),
  paciente_nombre text not null check (length(paciente_nombre) between 2 and 120),
  paciente_edad integer not null check (paciente_edad between 0 and 120),
  comuna text not null check (comuna in ('Iquique','Alto Hospicio')),
  contacto_nombre text not null check (length(contacto_nombre) between 2 and 120),
  contacto_telefono text not null check (contacto_telefono ~ '^569[0-9]{8}$'),
  contacto_relacion text not null check (length(contacto_relacion) between 2 and 100),
  disponibilidad text not null check (length(disponibilidad) between 2 and 500),
  estado text not null default 'nueva' check (estado in ('nueva','en_coordinacion','agendada','cerrada')),
  responsable_id uuid references public.profiles(id),
  notas text not null default '' check (length(notas) <= 5000),
  motivo_cierre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (estado <> 'cerrada' or (motivo_cierre is not null and length(trim(motivo_cierre)) > 0))
);
create index solicitudes_domicilio_bandeja on public.solicitudes_domiciliarias (estado, created_at desc);
create index solicitudes_domicilio_huella on public.solicitudes_domiciliarias (huella, created_at desc);
create table public.pacientes_domiciliarios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  rut text not null unique,
  edad integer not null check (edad between 0 and 120),
  created_at timestamptz not null default now()
);
create table privado.limites_solicitudes (
  clave text primary key,
  ventana timestamptz not null default now(),
  cantidad integer not null default 1
);
grant all on privado.limites_solicitudes to service_role;
alter table privado.limites_solicitudes enable row level security;

alter table public.solicitudes_domiciliarias enable row level security;
alter table public.pacientes_domiciliarios enable row level security;
revoke all on public.solicitudes_domiciliarias, public.pacientes_domiciliarios from anon, authenticated;
grant select, insert, update on public.solicitudes_domiciliarias, public.pacientes_domiciliarios to authenticated;
grant all on public.solicitudes_domiciliarias, public.pacientes_domiciliarios, public.configuracion_domicilio to service_role;
create policy "solicitudes domicilio: admin" on public.solicitudes_domiciliarias for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "pacientes domicilio: admin" on public.pacientes_domiciliarios for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Evitar que la antigua política de edición del perfil permita elevar el rol.
create function privado.proteger_rol_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.rol is distinct from old.rol and current_user in ('anon','authenticated') then
    raise exception 'El rol no puede modificarse desde una cuenta de paciente.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger proteger_rol_profile before update on public.profiles for each row execute function privado.proteger_rol_profile();

alter table public.citas alter column paciente_id drop not null;
alter table public.citas
  add column modalidad text not null default 'consulta' check (modalidad in ('consulta','domicilio')),
  add column paciente_domiciliario_id uuid references public.pacientes_domiciliarios(id),
  add column solicitud_id uuid unique references public.solicitudes_domiciliarias(id),
  add column direccion_domicilio text,
  add column comuna_domicilio text,
  add column contacto_nombre text,
  add column contacto_telefono text,
  add column valor_acordado integer check (valor_acordado >= 0),
  add column aceptacion_familia_at timestamptz,
  add column traslado_antes integer not null default 0 check (traslado_antes between 0 and 240),
  add column traslado_despues integer not null default 0 check (traslado_despues between 0 and 240),
  add column reserva_inicio timestamptz,
  add column reserva_fin timestamptz,
  add column google_sync_estado text not null default 'no_aplica' check (google_sync_estado in ('no_aplica','pendiente','sincronizado','error'));
alter table public.citas add column google_event_profesional_id uuid references public.profesionales(id);
alter table public.citas add column google_sync_generacion integer not null default 0;
alter table public.citas add constraint paciente_unico check (
  (modalidad = 'consulta' and paciente_id is not null and paciente_domiciliario_id is null and solicitud_id is null and traslado_antes = 0 and traslado_despues = 0)
  or (modalidad = 'domicilio' and paciente_id is null and paciente_domiciliario_id is not null and solicitud_id is not null
    and direccion_domicilio is not null and length(trim(direccion_domicilio)) > 0 and comuna_domicilio is not null and comuna_domicilio in ('Iquique','Alto Hospicio')
    and contacto_nombre is not null and length(trim(contacto_nombre)) > 0 and contacto_telefono is not null and contacto_telefono ~ '^569[0-9]{8}$'
    and valor_acordado is not null and aceptacion_familia_at is not null)
);
create function privado.intervalo_cita() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.modalidad = 'domicilio' and old.estado = 'cancelada' and new.estado <> 'cancelada' then
    new.google_sync_generacion := old.google_sync_generacion + 1;
  end if;
  new.reserva_inicio := new.fecha_inicio - make_interval(mins => new.traslado_antes);
  new.reserva_fin := new.fecha_fin + make_interval(mins => new.traslado_despues);
  return new;
end $$;
create trigger intervalo_cita before insert or update on public.citas for each row execute function privado.intervalo_cita();
update public.citas set reserva_inicio = fecha_inicio, reserva_fin = fecha_fin;
alter table public.citas alter column reserva_inicio set not null, alter column reserva_fin set not null;
alter table public.citas drop constraint no_solapamiento;
alter table public.citas add constraint no_solapamiento exclude using gist (
  profesional_id with =, tstzrange(reserva_inicio, reserva_fin, '[)') with &&
) where (estado <> 'cancelada');

-- Valida el estado administrativo también frente a llamadas directas a la API.
create function privado.validar_solicitud() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.responsable_id is not null and not exists (select 1 from public.profiles where id = new.responsable_id and rol = 'admin') then
    raise exception 'El responsable debe ser un administrador.';
  end if;
  if new.estado in ('cerrada','nueva','en_coordinacion') and exists (select 1 from public.citas where solicitud_id = new.id and estado <> 'cancelada') then
    raise exception 'La solicitud tiene una cita activa.';
  end if;
  if new.estado = 'agendada' and not exists (select 1 from public.citas where solicitud_id = new.id and estado <> 'cancelada') then
    raise exception 'La solicitud todavía no tiene una cita.';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger validar_solicitud before insert or update on public.solicitudes_domiciliarias for each row execute function privado.validar_solicitud();
create function privado.estado_solicitud_cita() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.solicitud_id is not null then
    update public.solicitudes_domiciliarias set estado = case when new.estado = 'cancelada' then 'en_coordinacion' else 'agendada' end, motivo_cierre = null where id = new.solicitud_id;
  end if;
  return new;
end $$;
create trigger estado_solicitud_cita after insert or update on public.citas for each row execute function privado.estado_solicitud_cita();

-- Invocable sólo por el backend con service_role: idempotencia y límite distribuido.
create function public.recibir_solicitud_domiciliaria(p_envio uuid, p_huella text, p_claves text[], p_datos jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_clave text; v_cantidad integer;
begin
  if not exists (select 1 from public.configuracion_domicilio where habilitado) then raise exception 'El servicio todavía no está habilitado.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_huella, 0));
  select id into v_id from public.solicitudes_domiciliarias where envio_id = p_envio or (huella = p_huella and created_at > now() - interval '24 hours') order by created_at desc limit 1;
  if v_id is not null then return v_id; end if;
  foreach v_clave in array p_claves loop
    insert into privado.limites_solicitudes (clave) values (v_clave)
    on conflict (clave) do update set cantidad = case when limites_solicitudes.ventana < now() - interval '1 hour' then 1 else limites_solicitudes.cantidad + 1 end,
      ventana = case when limites_solicitudes.ventana < now() - interval '1 hour' then now() else limites_solicitudes.ventana end
    returning cantidad into v_cantidad;
    if v_cantidad > 5 then raise exception 'Has enviado varias solicitudes. Intenta más tarde o contáctanos por WhatsApp.'; end if;
  end loop;
  delete from privado.limites_solicitudes where ventana < now() - interval '48 hours';
  insert into public.solicitudes_domiciliarias (envio_id,huella,necesidad,explicacion,paciente_nombre,paciente_edad,comuna,contacto_nombre,contacto_telefono,contacto_relacion,disponibilidad)
  values (p_envio,p_huella,p_datos->>'necesidad',coalesce(p_datos->>'explicacion',''),p_datos->>'pacienteNombre',(p_datos->>'pacienteEdad')::integer,p_datos->>'comuna',p_datos->>'contactoNombre',p_datos->>'contactoTelefono',p_datos->>'contactoRelacion',p_datos->>'disponibilidad') returning id into v_id;
  return v_id;
end $$;
revoke all on function public.recibir_solicitud_domiciliaria(uuid,text,text[],jsonb) from public, anon, authenticated;
grant execute on function public.recibir_solicitud_domiciliaria(uuid,text,text[],jsonb) to service_role;

create function public.agendar_evaluacion_domiciliaria(p_solicitud uuid, p_datos jsonb, p_bloques jsonb default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare s public.solicitudes_domiciliarias; v_cita uuid; v_paciente uuid; v_prof uuid := (p_datos->>'profesionalId')::uuid;
  v_serv uuid := (p_datos->>'servicioId')::uuid; v_inicio timestamptz := (p_datos->>'fechaInicio')::timestamptz;
  v_duracion integer := (p_datos->>'duracion')::integer; v_antes integer := (p_datos->>'trasladoAntes')::integer;
  v_despues integer := (p_datos->>'trasladoDespues')::integer; v_fin timestamptz; v_ri timestamptz; v_rf timestamptz; v_disponible boolean;
begin
  if not public.es_admin() then raise exception 'Acceso reservado al equipo.' using errcode = '42501'; end if;
  select * into s from public.solicitudes_domiciliarias where id = p_solicitud for update;
  if not found then raise exception 'Solicitud inexistente.'; end if;
  if s.estado = 'cerrada' then raise exception 'La solicitud está cerrada.'; end if;
  select id into v_cita from public.citas where solicitud_id = p_solicitud and estado <> 'cancelada';
  if v_cita is not null then return v_cita; end if;
  if v_inicio <= now() or v_duracion is null or v_duracion not between 15 and 240
    or v_antes is null or v_despues is null or v_antes not between 0 and 240 or v_despues not between 0 and 240
    or coalesce((p_datos->>'aceptacion')::boolean,false) = false then raise exception 'Completa horario, duración, traslados y aceptación.'; end if;
  if not exists (select 1 from public.profesionales p join public.servicios se on se.especialidad_id = p.especialidad_id
    where p.id = v_prof and se.id = v_serv and p.activo and p.domicilio_habilitado and se.activo and se.domicilio_habilitado) then
    raise exception 'El profesional y servicio no están habilitados para domicilio.';
  end if;
  v_fin := v_inicio + make_interval(mins => v_duracion); v_ri := v_inicio - make_interval(mins => v_antes); v_rf := v_fin + make_interval(mins => v_despues);
  if exists (select 1 from public.profesional_google_tokens where profesional_id = v_prof) then
    select exists (select 1 from jsonb_array_elements(coalesce(p_bloques,'[]'::jsonb)) b
      where (b->>'inicio')::timestamptz <= v_ri and (b->>'fin')::timestamptz >= v_rf) into v_disponible;
  else
    select exists (select 1 from public.disponibilidad_semanal ds where ds.profesional_id = v_prof and ds.modalidad = 'domicilio'
      and ds.dia_semana = extract(dow from v_inicio at time zone 'America/Santiago')
      and (((v_inicio at time zone 'America/Santiago')::date + ds.hora_inicio) at time zone 'America/Santiago') <= v_ri
      and (((v_inicio at time zone 'America/Santiago')::date + ds.hora_fin) at time zone 'America/Santiago') >= v_rf) into v_disponible;
  end if;
  if not v_disponible then raise exception 'Sin cupos domiciliarios válidos para atención y traslado.'; end if;
  if exists (select 1 from public.bloqueos b where (b.profesional_id = v_prof or b.profesional_id is null)
    and tstzrange(b.fecha_inicio,b.fecha_fin,'[)') && tstzrange(v_ri,v_rf,'[)')) then raise exception 'El intervalo está bloqueado.'; end if;
  if coalesce(length(trim(p_datos->>'rut')),0) < 3 or coalesce(length(trim(p_datos->>'direccion')),0) < 5 then raise exception 'Completa RUT y dirección del paciente.'; end if;
  insert into public.pacientes_domiciliarios (nombre,rut,edad) values (s.paciente_nombre,p_datos->>'rut',s.paciente_edad)
    on conflict (rut) do update set nombre = excluded.nombre, edad = excluded.edad returning id into v_paciente;
  select id into v_cita from public.citas where solicitud_id = p_solicitud;
  if v_cita is null then
    insert into public.citas (paciente_domiciliario_id,modalidad,solicitud_id,profesional_id,servicio_id,fecha_inicio,fecha_fin,estado,creada_por,direccion_domicilio,comuna_domicilio,contacto_nombre,contacto_telefono,valor_acordado,aceptacion_familia_at,traslado_antes,traslado_despues,google_sync_estado)
    values (v_paciente,'domicilio',s.id,v_prof,v_serv,v_inicio,v_fin,'confirmada',auth.uid(),p_datos->>'direccion',s.comuna,s.contacto_nombre,s.contacto_telefono,(p_datos->>'valor')::integer,now(),v_antes,v_despues,'pendiente') returning id into v_cita;
  else
    update public.citas set paciente_domiciliario_id = v_paciente, profesional_id = v_prof, servicio_id = v_serv, fecha_inicio = v_inicio, fecha_fin = v_fin,
      estado = 'confirmada', cancelada_por = null, direccion_domicilio = p_datos->>'direccion', valor_acordado = (p_datos->>'valor')::integer,
      aceptacion_familia_at = now(), traslado_antes = v_antes, traslado_despues = v_despues, google_sync_estado = 'pendiente' where id = v_cita;
  end if;
  return v_cita;
end $$;
revoke all on function public.agendar_evaluacion_domiciliaria(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.agendar_evaluacion_domiciliaria(uuid,jsonb,jsonb) to authenticated;

-- Reagendar la misma cita: el constraint revierte TODO si el intervalo colisiona.
create function public.reagendar_cita_domiciliaria(p_cita uuid, p_datos jsonb, p_bloques jsonb default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare c public.citas; v_id uuid;
begin
  if not public.es_admin() then raise exception 'Acceso reservado al equipo.' using errcode = '42501'; end if;
  perform 1 from public.solicitudes_domiciliarias where id = (select solicitud_id from public.citas where id = p_cita) for update;
  select * into c from public.citas where id = p_cita for update;
  if not found or c.modalidad <> 'domicilio' or c.estado <> 'confirmada' then raise exception 'Sólo se puede reagendar una visita confirmada.'; end if;
  -- Misma transacción, sin notificación intermedia ni liberación observable del horario.
  update public.citas set estado = 'cancelada' where id = c.id;
  select public.agendar_evaluacion_domiciliaria(c.solicitud_id, p_datos || jsonb_build_object(
    'profesionalId',c.profesional_id,'servicioId',c.servicio_id,'rut',(select rut from public.pacientes_domiciliarios where id = c.paciente_domiciliario_id),
    'direccion',c.direccion_domicilio,'valor',c.valor_acordado,'aceptacion',true),p_bloques) into v_id;
  return v_id;
end $$;
revoke all on function public.reagendar_cita_domiciliaria(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.reagendar_cita_domiciliaria(uuid,jsonb,jsonb) to authenticated;

create function public.estado_cita_domiciliaria(p_cita uuid, p_estado public.estado_cita)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Acceso reservado al equipo.' using errcode = '42501'; end if;
  if p_estado not in ('cancelada','completada','no_asistio') then raise exception 'Estado inválido.'; end if;
  perform 1 from public.solicitudes_domiciliarias where id = (select solicitud_id from public.citas where id = p_cita) for update;
  update public.citas set estado = p_estado, cancelada_por = case when p_estado = 'cancelada' then auth.uid() else null end,
    google_sync_estado = case when p_estado = 'cancelada' then 'pendiente' else google_sync_estado end
  where id = p_cita and modalidad = 'domicilio' and estado = 'confirmada';
  if not found then raise exception 'Sólo puedes actualizar una visita confirmada.'; end if;
end $$;
revoke all on function public.estado_cita_domiciliaria(uuid,public.estado_cita) from public, anon;
grant execute on function public.estado_cita_domiciliaria(uuid,public.estado_cita) to authenticated;
revoke all on all functions in schema privado from public, anon, authenticated;

-- Las reservas históricas también respetan traslados de visitas.
-- Las horas disponibles ya no muestran slots pasados ni slots a menos de
-- 3 horas de anticipación (mismo LEAD_TIME_MINUTOS_PACIENTE que usa
-- src/lib/citas/reglas.ts para cancelar/reagendar, ahora también aplicado a
-- la reserva inicial). Como efecto directo, a medida que avanza el día las
-- horas ya pasadas van desapareciendo solas de la grilla.

create or replace function public.get_available_slots(
  p_profesional_id uuid,
  p_servicio_id uuid,
  p_fecha date
)
returns table (slot_inicio timestamptz, slot_fin timestamptz)
language plpgsql
security definer set search_path = public
as $$
declare
  v_duracion interval;
  v_dia_semana smallint;
begin
  select (duracion_minutos || ' minutes')::interval into v_duracion
  from servicios where id = p_servicio_id;

  v_dia_semana := extract(dow from p_fecha);

  return query
  with bloques as (
    select
      ((p_fecha + ds.hora_inicio) at time zone 'America/Santiago') as inicio_bloque,
      ((p_fecha + ds.hora_fin) at time zone 'America/Santiago') as fin_bloque
    from disponibilidad_semanal ds
    where ds.profesional_id = p_profesional_id
      and ds.dia_semana = v_dia_semana
      and ds.modalidad = 'consulta'
  ),
  candidatos as (
    select
      generate_series(inicio_bloque, fin_bloque - v_duracion, v_duracion) as slot_inicio
    from bloques
  )
  select c.slot_inicio, c.slot_inicio + v_duracion as slot_fin
  from candidatos c
  where c.slot_inicio >= now() + interval '3 hours'
  and not exists (
    select 1 from citas ci
    where ci.profesional_id = p_profesional_id
      and ci.estado <> 'cancelada'
      and tstzrange(ci.reserva_inicio, ci.reserva_fin) && tstzrange(c.slot_inicio, c.slot_inicio + v_duracion)
  )
  and not exists (
    select 1 from bloqueos b
    where (b.profesional_id = p_profesional_id or b.profesional_id is null)
      and tstzrange(b.fecha_inicio, b.fecha_fin) && tstzrange(c.slot_inicio, c.slot_inicio + v_duracion)
  )
  order by c.slot_inicio;
end;
$$;

create or replace function public.get_available_slots_from_bloques(
  p_profesional_id uuid,
  p_servicio_id uuid,
  p_bloques jsonb
)
returns table (slot_inicio timestamptz, slot_fin timestamptz)
language plpgsql
security definer set search_path = public
as $$
declare
  v_duracion interval;
begin
  select (duracion_minutos || ' minutes')::interval into v_duracion
  from servicios where id = p_servicio_id;

  return query
  with bloques as (
    select
      (b->>'inicio')::timestamptz as inicio_bloque,
      (b->>'fin')::timestamptz as fin_bloque
    from jsonb_array_elements(p_bloques) as b
  ),
  candidatos as (
    select
      generate_series(inicio_bloque, fin_bloque - v_duracion, v_duracion) as slot_inicio
    from bloques
    where fin_bloque - inicio_bloque >= v_duracion
  )
  select c.slot_inicio, c.slot_inicio + v_duracion as slot_fin
  from candidatos c
  where c.slot_inicio >= now() + interval '3 hours'
  and not exists (
    select 1 from citas ci
    where ci.profesional_id = p_profesional_id
      and ci.estado <> 'cancelada'
      and tstzrange(ci.reserva_inicio, ci.reserva_fin) && tstzrange(c.slot_inicio, c.slot_inicio + v_duracion)
  )
  and not exists (
    select 1 from bloqueos b
    where (b.profesional_id = p_profesional_id or b.profesional_id is null)
      and tstzrange(b.fecha_inicio, b.fecha_fin) && tstzrange(c.slot_inicio, c.slot_inicio + v_duracion)
  )
  order by c.slot_inicio;
end;
$$;

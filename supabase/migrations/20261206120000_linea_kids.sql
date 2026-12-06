-- Rehabilítame Kids: separa el catálogo por línea de atención y guarda los
-- datos del niño o niña en la cita (quien reserva es el adulto responsable).

alter table public.servicios
  add column if not exists linea text not null default 'adultos';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'servicios_linea_check') then
    alter table public.servicios
      add constraint servicios_linea_check check (linea in ('adultos', 'kids'));
  end if;
end $$;

alter table public.citas
  add column if not exists nino_nombre text,
  add column if not exists nino_fecha_nacimiento date;

-- Evaluaciones infantiles que enlaza rehabilitame.cl
update public.servicios set linea = 'kids'
where id in ('a1fb313e-8d87-4757-b686-744755e67b50', '92d37056-16d5-4ca1-925e-b8c795e1be23');

-- Mismo nombre que en el sitio
update public.servicios set nombre = 'Evaluación fonoaudiológica infantil'
where id = '92d37056-16d5-4ca1-925e-b8c795e1be23';
update public.servicios set nombre = 'Evaluación kinésica infantil'
where id = 'a1fb313e-8d87-4757-b686-744755e67b50';

-- Sesiones de seguimiento infantiles. Se crean inactivas para que no
-- aparezcan en la agenda de adultos antes del despliegue que filtra por línea.
insert into public.servicios (especialidad_id, nombre, duracion_minutos, precio, activo, linea, domicilio_habilitado)
select e.id, s.nombre, 30, 30000, false, 'kids', false
from (values
  ('Kinesiología', 'Sesión de seguimiento kinésica infantil'),
  ('Fonoaudiología', 'Sesión de seguimiento fonoaudiológica infantil')
) as s(especialidad, nombre)
join public.especialidades e on e.nombre = s.especialidad
where not exists (select 1 from public.servicios x where x.nombre = s.nombre);

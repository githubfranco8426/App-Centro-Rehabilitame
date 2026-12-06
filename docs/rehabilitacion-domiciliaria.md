# Rehabilitación domiciliaria: implementación y puesta en marcha

El módulo incorpora solicitudes sin cuenta, coordinación administrativa y primera visita domiciliaria. El paciente se guarda por separado del familiar y de las cuentas de autenticación. La solicitud permanece disponible aunque falle Google Calendar.

## Estado de producción — 1 de octubre de 2026

- Migración aplicada al proyecto Supabase de la app; las 16 citas existentes se conservaron. Se verificaron RLS y permisos de las nuevas tablas y funciones.
- Versión publicada y promovida en `https://app-centro-rehabilitame.vercel.app`. Se verificaron en el navegador la entrada domiciliaria, el formulario público y los accesos por especialidad.
- Solicitudes públicas activas. Franco y Bárbara están habilitados para evaluaciones domiciliarias de sus especialidades, con servicios de evaluación compatibles.
- Bárbara: disponibilidad domiciliaria semanal de lunes a sábado, de 09:00 a 12:00, según indicación del usuario. La atención y ambos traslados deben caber completos en estos bloques.
- Franco: la renovación del token de Google devolvió `invalid_grant`. La conexión requiere reconexión desde su sesión administrativa y cupos reales con título **Cupos de domicilio**. No se pudo repetir la renovación con las credenciales de producción, porque Vercel no permite extraer sus valores sensibles. No se asignó disponibilidad alternativa.
- La profesional de Terapia Ocupacional queda pendiente de incorporación real. No se enviaron mensajes ni se crearon solicitudes o citas de prueba en producción.

La captura `agenda-domiciliaria-produccion.jpg` muestra la agenda publicada. Las otras capturas corresponden a la verificación local con datos ficticios.

## Reserva de consulta simplificada

La cabecera usa el nombre **Rehabilitame** y el logo aprobado de la web principal, copiado sin modificaciones a `public/logo-rehabilitame.webp`. El banner de entrada presenta la marca, Kinesiología/Fonoaudiología y cobertura antes de los dos botones de modalidad. La cabecera permite envolver la navegación en móvil para mantener ambos accesos legibles.

La entrada `/reservar`, incluido el enlace `modo=especialidad`, pregunta primero dónde se necesita atención: consulta o domicilio. Consulta continúa en `modo=especialidad&modalidad=consulta`; domicilio abre la solicitud de evaluación y explica que se cotiza según caso y ubicación. Los enlaces por especialidad o profesional siguen accediendo directamente a consulta.

El catálogo anterior de servicios identificaba domicilio por el nombre. Esos servicios se excluyen del listado de consulta y sus enlaces antiguos de reserva/confirmación conducen al formulario domiciliario; la acción de reserva también los rechaza. `domicilio_habilitado` no determina exclusividad: las evaluaciones compartidas siguen disponibles en consulta. Cada atención de consulta muestra una breve descripción derivada de su nombre/especialidad y deja duración y precio como datos secundarios. No se cambiaron precios ni se agregaron prestaciones al catálogo.

Después de elegir consulta, la reserva tiene tres pasos: atención, horario y datos/confirmación. Muestra los servicios por especialidad, con duración y precio. Ya no exige identificación para ver servicios ni horarios. El acceso por profesional conserva la selección al elegir servicio, cambiar fecha y confirmar.

La pantalla final reúne nombre del paciente, RUT, teléfono y correo. Reutiliza el borrador disponible o los datos del usuario autenticado; después de un intento validado guarda el borrador durante 30 minutos, también para cambiar horario sin volver a escribirlo. La validación del servidor comprueba nuevamente servicio/profesional activos y el intervalo disponible antes de crear la reserva. Se conserva el envío de confirmación y acceso por enlace a «Mis horas».

Se verificó en la vista local el recorrido sin identificación previa, el RUT inválido, un fallo de confirmación sin pérdida de campos y el cambio de horario con datos conservados. La pantalla móvil de 390 px no presenta desplazamiento horizontal. No se crearon reservas de prueba en producción.

## Puesta en marcha

1. Aplicar la migración `supabase/migrations/20261001210713_rehabilitacion_domiciliaria.sql` al proyecto correspondiente. Es aditiva: conserva citas, servicios y profesionales actuales. La migración fue probada en PostgreSQL local en memoria y aplicada al proyecto de producción de esta app.
2. Desplegar esta versión de la app después de aplicar la migración. Requiere las variables Supabase existentes, incluida `SUPABASE_SERVICE_ROLE_KEY` sólo en servidor. Opcionalmente definir `SOLICITUDES_HASH_SECRET` con un secreto independiente y estable; sin él, se utiliza la clave de servidor para las huellas HMAC.
3. En **Profesionales**, editar los miembros reales del equipo y marcar **Habilitado para evaluaciones domiciliarias**. Sólo profesionales activos podrán asignarse. No se incorpora una profesional de Terapia Ocupacional automáticamente.
4. En **Servicios**, habilitar los servicios reales para evaluación domiciliaria. El servicio debe corresponder a la especialidad del profesional. El valor de la visita se registra al cotizar; el precio del catálogo no se cobra ni se impone a la solicitud.
5. Configurar disponibilidad: con Google conectado, crear eventos cuyo título comience por **Cupos de domicilio**; sin Google, agregar bloques semanales con modalidad **Domicilio**. Los bloques deben contener atención y traslados completos. **Cupos de consulta** conserva su función actual. Una conexión inválida no habilita horarios semanales como respaldo.
6. Abrir **Solicitudes domiciliarias** y habilitar el acceso público. La app verifica profesionales y servicios compatibles y un bloque domiciliario futuro de al menos 15 minutos dentro de los próximos 14 días. La disponibilidad definitiva se vuelve a validar al agendar.
7. Realizar una prueba autorizada de solicitud, coordinación, confirmación y cancelación. La activación no establece un plazo de respuesta: el equipo debe revisar regularmente su bandeja.

Si la migración no está aplicada, la entrada pública permanece oculta y la ruta ofrece WhatsApp. Las pantallas administrativas informan errores de conexión/esquema; no presentan una bandeja vacía como confirmación de éxito.

## Operación del equipo

- La bandeja muestra hasta 200 solicitudes recientes por filtro: estado, comuna y responsable. Se distinguen Nueva, En coordinación, Agendada y Cerrada. Cerrar requiere motivo y no puede hacerse mientras haya una cita activa.
- El responsable debe ser un administrador. El enlace de WhatsApp abre la conversación; no envía mensajes automáticamente.
- Para confirmar: RUT del paciente, dirección exacta, profesional, servicio, inicio, duración de 15–240 min, valor en CLP, aceptación familiar y minutos de traslado antes/después (0–240, sin valores implícitos).
- Toda la conversión ocurre en una transacción con bloqueo de solicitud y vínculo único. Los reintentos regresan la misma cita; una visita cancelada puede coordinarse nuevamente conservando el vínculo.
- Reagendar conserva el ID de la cita y revierte todo si hay un choque. Cancelar libera la atención y ambos márgenes y devuelve la solicitud a En coordinación.
- El detalle permite preparar un mensaje de confirmación por WhatsApp para revisión y envío manual. Las visitas no aparecen en «Mis horas» ni generan cuentas para el paciente/cuidador.
- Los estados de sincronización son No aplica, Pendiente, Sincronizado y Error. Una falla de Google queda visible con reintento manual. Los IDs estables evitan duplicados; cada nueva coordinación después de cancelar usa otra generación para no reutilizar un evento borrado. Los eventos incluyen horarios y traslados, sin nombre, dirección ni relato clínico.

## Permisos y límites

Las solicitudes y los pacientes domiciliarios tienen permisos de administrador con RLS. La recepción pública se ejecuta en servidor; su RPC sólo permite `service_role`. Las acciones administrativas comprueban la sesión y el rol, además de los permisos de base de datos.

Se añadió protección contra modificar el rol mediante la política anterior de edición del perfil. La protección de solapamiento incluye ahora atención y traslados para todas las reservas. Las consultas existentes tienen márgenes cero.

Los reintentos se reconocen por ID de envío y por huella HMAC del contenido durante 24 horas. El límite es de cinco solicitudes nuevas por teléfono por hora y, en Vercel, por dirección IP del encabezado del proveedor. Se incorpora un campo señuelo. No se envían datos de solicitud a analítica ni se registran cuerpos clínicos en logs.

## Verificación reproducible

```powershell
npm test
npx tsc --noEmit
npm run lint
npm run build
```

Las pruebas ejecutan todas las migraciones en PostgreSQL/PGlite en memoria con `btree_gist`, roles de visitante/paciente/administrador y RLS. Cubren idempotencia, límites, identidades separadas, campos obligatorios, activación, disponibilidad por modalidad, choques por traslados, cancelación, reprogramación con rollback y fallos/reintentos de transporte de Google. No usan pacientes ni calendarios reales. Las pruebas con peticiones repetidas verifican el vínculo único; la simulación en memoria no sustituye una prueba de carga con múltiples conexiones.

Para revisar el formulario en navegador sin conectar a producción:

```powershell
npm run preview:domicilio -- --fail-once
```

Abre `http://127.0.0.1:3100/solicitar-evaluacion`. La API de prueba escucha sólo en `127.0.0.1:3411`, usa datos ficticios y PostgreSQL en memoria y expone únicamente el flujo público. `--fail-once` simula un fallo del primer envío para comprobar que el formulario conserva los datos y permite reintentar. Se detiene con Ctrl+C; no es una implementación de Supabase ni un servidor para despliegue.

Se verificaron manualmente los tres pasos, un fallo de envío, el reintento guardado, la confirmación sin hora reservada, la entrada junto a Kinesiología/Fonoaudiología y una pantalla móvil sin desplazamiento horizontal. Las capturas en esta carpeta corresponden a esa vista local con datos ficticios.

El recorrido administrativo completo en navegador requiere una sesión administrativa. La sincronización real de Google queda pendiente de reconexión del calendario de Franco; las pruebas automatizadas cubren el transporte y sus fallos. No se enviaron mensajes durante estas comprobaciones.

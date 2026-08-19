# fichaje

Plataforma interna de fichaje y control horario. Mobile-first, instalable como
aplicación en el móvil y preparada desde el primer día para dar servicio a
varias empresas.

## Estado del proyecto

| Fase | Contenido | Estado |
|------|-----------|--------|
| 1 | Backend, autenticación, modelo de datos, fichajes, incidencias y auditoría | ✅ completada |
| 2 | PWA: login, fichaje del empleado e historial | ✅ completada |
| 3 | Panel de manager y vista de escritorio | ✅ completada |
| 4 | Panel de empresa y administración | ✅ completada |
| 5 | Alertas automáticas y horas extra | ⏳ pendiente |
| 6 | Despliegue en Railway | ✅ completada |

## Los cuatro principios que sostienen el sistema

1. **La hora del fichaje la pone siempre el servidor.** El cliente indica *qué*
   ficha, nunca *cuándo*. Cualquier hora enviada desde el navegador se descarta.
2. **Un fichaje no se edita ni se borra jamás.** Corregirlo consiste en anular el
   registro erróneo (que permanece visible) y crear uno nuevo, siempre a través
   de una incidencia aprobada. Así se puede reconstruir qué pasó, quién lo pidió
   y quién lo autorizó.
3. **Todo queda auditado.** Cada acción relevante escribe una entrada en el
   registro de auditoría, dentro de la misma transacción que la propia acción.
4. **Nada de contraseñas en claro.** Se almacenan con bcrypt y no aparecen en
   respuestas, logs ni auditoría.

## Estructura

```
fichaje/
├── server/                 API Express + Prisma
│   ├── prisma/
│   │   ├── schema.prisma   modelo de datos
│   │   ├── migrations/     historial de cambios del esquema
│   │   ├── seed.js         datos de prueba (solo desarrollo)
│   │   └── bootstrap.js    empresa y admin reales (producción)
│   ├── src/
│   │   ├── config/         lectura y validación de variables de entorno
│   │   ├── lib/            piezas transversales (horas, fechas, auditoría, JWT)
│   │   ├── middleware/     autenticación, permisos, validación, errores
│   │   ├── routes/         endpoints HTTP
│   │   └── services/       lógica de negocio
│   └── test/               pruebas del motor de cálculo de horas
├── web/                    PWA (React + Vite)
│   ├── public/             iconos de la aplicación
│   └── src/
│       ├── api/            cliente HTTP
│       ├── components/     piezas de interfaz reutilizables
│       ├── context/        sesión del usuario
│       ├── lib/            formateo de fechas, horas y duraciones
│       └── pages/          pantallas
├── scripts/verificar.mjs   verificación de extremo a extremo de la API
└── .env.example            variables de entorno a configurar
```

## Probarlo en tu ordenador

Con Docker basta un comando (`docker compose up`) y la aplicación queda en
`http://localhost:3000` con datos de prueba ya cargados. Los pasos, y la
alternativa sin Docker, están en **[LOCAL.md](LOCAL.md)**.

## Despliegue

La guía paso a paso para ponerlo en marcha está en **[DESPLIEGUE.md](DESPLIEGUE.md)**.
Se hace entera desde el navegador, sin instalar nada.

Resumen de cómo funciona en Railway:

- **Un solo servicio** sirve la API y la PWA compilada, más un PostgreSQL al lado.
- `npm run build` compila la PWA; `npm run start:production` aplica las
  migraciones pendientes, crea el primer administrador si hace falta y arranca el
  servidor. Si la migración falla, el despliegue falla en vez de servir con un
  esquema desactualizado.
- El primer administrador se crea solo, a partir de las variables `BOOTSTRAP_*`,
  para no tener que abrir ninguna terminal. El paso es idempotente: en los
  despliegues siguientes no hace nada.
- Railway comprueba `/api/health` antes de dar por bueno un despliegue.

## Puesta en marcha en local

Requisitos: Node.js 20 o superior y PostgreSQL 14 o superior.

```bash
npm install
cp .env.example .env          # y ajusta DATABASE_URL y JWT_SECRET
npm run db:migrate            # crea las tablas
npm run db:seed               # datos de prueba
npm run build                 # compila la PWA
npm run dev                   # todo en http://localhost:3000
```

Durante el desarrollo del frontend conviene arrancar los dos por separado, para
que los cambios se recarguen solos:

```bash
npm run dev                   # terminal 1: API en el puerto 3000
npm run dev:web               # terminal 2: PWA en el puerto 5173
```

En otra terminal:

```bash
npm test                      # pruebas del cálculo de horas
npm run verify                # verificación completa de la API
```

### Usuarios de prueba

Los crea `npm run db:seed`. **Solo para desarrollo**: en producción los usuarios
se crean con `db:bootstrap` y desde el panel de administración.

| Usuario | Contraseña | Rol |
|---------|-----------|-----|
| `admin` | `AdminPrueba2026` | Administrador de empresa |
| `ana.garcia` | `ManagerPrueba2026` | Manager (Producto y Operaciones) |
| `luis.martin` | `EmpleadoPrueba2026` | Empleado |
| `marta.lopez` | `EmpleadoPrueba2026` | Empleado (jornada de 30 h) |
| `carlos.ruiz` | `EmpleadoPrueba2026` | Empleado (con incidencia pendiente) |
| `sara.diaz` | `EmpleadoPrueba2026` | Empleado |

## La aplicación

Una sola aplicación para todos, que se adapta a dónde se usa: los empleados
fichan desde el ordenador y los responsables consultan el equipo desde el móvil.
En pantallas de 900 px o más la navegación pasa a una barra lateral y el
contenido se ensancha; en el móvil, a una barra inferior al alcance del pulgar.

| Pantalla | Quién la ve | Contenido |
|----------|-------------|-----------|
| **Fichar** | Todos | Estado actual, cronómetro en vivo y un botón grande con la acción que toca. Resumen del día y de la semana. |
| **Equipo** | Responsables | Quién está fichado ahora mismo, horas por persona del periodo, detalle individual y exportaciones. |
| **Historial** | Todos | Horas por día, semana o mes, con el desglose de fichajes de cada día y el balance frente a la jornada teórica. |
| **Incidencias** | Todos | Las propias; los responsables ven además la bandeja de su equipo, con aprobación y rechazo. |
| **Empresa** | Administradores | Resumen por equipo, alta y baja de personas, cambios de rol y equipo, gestión de equipos y consulta de la auditoría. |
| **Perfil** | Todos | Datos personales, cambio de contraseña y cierre de sesión. |

Detalles de comportamiento que merece la pena conocer:

- **La pantalla no decide nada.** El servidor indica en `allowedActions` qué se
  puede fichar en cada momento y la interfaz solo dibuja esas opciones. Las
  reglas de negocio viven en un único sitio.
- **"Recordar mi usuario"** guarda solo el nombre de usuario en el navegador.
  La contraseña no se guarda nunca, y la sesión vive en una cookie que el
  JavaScript de la página no puede leer.
- Al volver a la app desde segundo plano, el estado se refresca solo.
- Si la contraseña es temporal, no se puede usar la app hasta cambiarla.
- Se adapta al modo claro y oscuro del móvil.

### Instalarla en el móvil

Es una PWA: se instala desde el navegador, sin tiendas de aplicaciones.

- **Android (Chrome):** menú ⋮ → *Añadir a pantalla de inicio*.
- **iPhone (Safari):** botón compartir → *Añadir a pantalla de inicio*.

Una vez instalada se abre a pantalla completa, con su propio icono y sin barra
de navegador. Requiere HTTPS, que Railway proporciona automáticamente.

## API disponible

Todas las rutas cuelgan de `/api`. La sesión viaja en una cookie `HttpOnly`;
también se acepta la cabecera `Authorization: Bearer <token>` para pruebas.

### Autenticación

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/auth/login` | Iniciar sesión (`username`, `password`) |
| `POST` | `/auth/logout` | Cerrar sesión |
| `GET` | `/auth/me` | Usuario y empresa de la sesión actual |
| `POST` | `/auth/change-password` | Cambiar la contraseña propia |

### Empleado

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/me/status` | Estado actual, acciones posibles y horas de hoy y de la semana |
| `POST` | `/me/entries` | Fichar (`type`: `CLOCK_IN`, `CLOCK_OUT`, `BREAK_START`, `BREAK_END`) |
| `GET` | `/me/entries` | Fichajes en bruto de un rango, incluidos los anulados |
| `GET` | `/me/summary` | Horas por día, totales y balance frente a la jornada teórica |
| `PATCH` | `/me` | Editar nombre, apellidos y email |

Rangos: `?period=day|week|month&date=AAAA-MM-DD` o bien `?from=AAAA-MM-DD&to=AAAA-MM-DD`.

### Incidencias

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/incidents` | Solicitar una corrección o registrar un olvido |
| `GET` | `/incidents` | Listar (`?status=PENDING`, `?scope=mine\|team`) |
| `GET` | `/incidents/:id` | Detalle |
| `POST` | `/incidents/:id/approve` | Aprobar y aplicar la corrección (responsables) |
| `POST` | `/incidents/:id/reject` | Rechazar (responsables) |
| `POST` | `/incidents/:id/cancel` | Retirar la propia solicitud |

### Equipo (responsables)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/team/overview` | Estado en vivo de cada persona y sus horas del periodo |
| `GET` | `/team/members` | Personas a cargo del solicitante |
| `GET` | `/team/members/:id/summary` | Horas y desglose diario de una persona |
| `GET` | `/team/members/:id/entries` | Fichajes de una persona, incluidos los anulados |
| `GET` | `/team/export/summary.csv` | Horas por persona y día |
| `GET` | `/team/export/entries.csv` | Registro de fichajes con su origen |

### Administración (administradores)

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/admin/overview` | Cifras de la empresa con el desglose por equipo |
| `GET` | `/admin/users` | Todas las personas, activas y de baja |
| `POST` | `/admin/users` | Alta; devuelve la contraseña temporal una sola vez |
| `PATCH` | `/admin/users/:id` | Datos, rol, equipo y jornada |
| `POST` | `/admin/users/:id/deactivate` | Baja |
| `POST` | `/admin/users/:id/activate` | Reactivación |
| `POST` | `/admin/users/:id/reset-password` | Nueva contraseña temporal |
| `GET` | `/admin/teams` | Equipos con sus responsables |
| `POST` | `/admin/teams` | Crear equipo |
| `PATCH` | `/admin/teams/:id` | Renombrar o desactivar |
| `PUT` | `/admin/teams/:id/managers` | Fijar quién gestiona el equipo |

La exportación global usa las mismas rutas de `/team/export/*`: para un
administrador, el alcance ya es toda la empresa.

### Auditoría

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/audit` | Registro de auditoría de la empresa (solo administradores) |

## Quién ve qué

| Rol | Alcance |
|-----|---------|
| `EMPLOYEE` | Solo sus propios datos |
| `MANAGER` | Los suyos y los de los equipos que tiene asignados |
| `COMPANY_ADMIN` | Todos los de su empresa |
| `SUPER_ADMIN` | Todas las empresas (uso futuro) |

Un manager no puede aprobar sus propias incidencias: las resuelve un administrador.

## Criterio de cálculo de horas

- El tiempo de pausa **no** cuenta como trabajado.
- Una jornada abierta del día en curso cuenta como contador vivo hasta la hora actual.
- Una jornada que quedó abierta más de 16 horas se considera un olvido de fichaje:
  **no suma horas** y el día queda marcado como incompleto hasta que se corrija
  mediante una incidencia. El sistema nunca inventa horas que nadie registró.
- Los turnos que cruzan la medianoche se reparten entre los dos días.
- Todo se almacena en UTC y se interpreta en la zona horaria de la empresa, de
  modo que los cambios de hora de marzo y octubre no descuadran los totales.
- Jornada teórica (versión simple del MVP): las horas semanales se reparten entre
  los días laborables. Todavía no contempla festivos ni turnos.

## Seguridad

- Contraseñas con bcrypt (coste 12 en producción); mínimo 10 caracteres.
- Cookie de sesión `HttpOnly` + `SameSite=Lax`, y `Secure` en producción.
- Cambiar la contraseña o desactivar un usuario invalida al instante todas sus
  sesiones abiertas (campo `tokenVersion`).
- Límite de 10 intentos de acceso por IP cada 15 minutos.
- Cabeceras de seguridad con Helmet y Content-Security-Policy en producción.
- El mismo mensaje de error para usuario inexistente y contraseña errónea, y
  comparación bcrypt siempre, para no filtrar qué usuarios existen.

### Nota sobre `npm audit`

`npm audit` reporta un aviso en `deepmerge-ts`, dependencia del **CLI de Prisma**.
Es una herramienta de desarrollo que no forma parte del servidor desplegado, y a
día de hoy no existe versión corregida dentro de la rama 6.x. Se revisará al
actualizar Prisma.

## Exportaciones

Dos ficheros, cada uno con su propósito:

- **Horas por persona y día** (`horas_AAAA-MM-DD_a_AAAA-MM-DD.csv`): una fila por
  persona y jornada, con su total. Es el fichero para revisar o pasar a nómina.
- **Registro de fichajes** (`fichajes_AAAA-MM-DD_a_AAAA-MM-DD.csv`): una fila por
  fichaje, con su origen, su IP y si está anulado. Es el documento que hay que
  poder enseñar en una inspección de trabajo.

Ambos se generan con separador `;` y marca UTF-8, de modo que Excel en español
los abre en columnas y con los acentos correctos sin tocar nada. Cada
exportación queda registrada en la auditoría.

## Altas, bajas y contraseñas

- El alta la hace un administrador. El servidor genera una **contraseña
  temporal** y la devuelve una sola vez: es el único momento en que existe
  fuera de su hash. Hay que entregarla por un canal privado, y la persona está
  obligada a cambiarla en su primer acceso.
- Si se pierde, se genera otra desde el panel. La anterior deja de valer y las
  sesiones abiertas de esa persona se cierran.
- Tres reglas protegen a la empresa de sí misma, aplicadas en el servidor y no
  solo en la interfaz: nadie puede darse de baja ni cambiarse el rol a sí mismo,
  y siempre debe quedar al menos un administrador activo.
- Cambiar el rol o el equipo de alguien cierra sus sesiones para que las reabra
  con el alcance nuevo. **Nunca se cierra la sesión de quien ejecuta el cambio**:
  un administrador que se asigna un equipo a sí mismo se expulsaría solo.

## Bajas de usuarios

Dar de baja a alguien **no borra nada**: se marca el usuario como `INACTIVE` y sus
sesiones se invalidan. Sus fichajes se conservan, porque la normativa española
obliga a guardar el registro horario durante cuatro años.

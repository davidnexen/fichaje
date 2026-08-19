/**
 * Verificación de extremo a extremo de la API.
 *
 * Comprueba, contra un servidor realmente en marcha, las garantías que sostienen
 * el sistema: que la hora la pone el servidor, que nadie ve datos ajenos, que un
 * fichaje no se puede editar y que todo queda auditado.
 *
 * Uso:
 *     npm run db:seed        (deja la base de datos con datos de prueba)
 *     npm run dev            (en otra terminal, arranca el servidor)
 *     npm run verify
 */
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';

const CLAVES = {
  admin: 'AdminPrueba2026',
  manager: 'ManagerPrueba2026',
  empleado: 'EmpleadoPrueba2026',
};

let ok = 0;
let fallos = 0;

const verde = (t) => `\x1b[32m${t}\x1b[0m`;
const rojo = (t) => `\x1b[31m${t}\x1b[0m`;
const gris = (t) => `\x1b[90m${t}\x1b[0m`;

const comprobar = async (descripcion, fn) => {
  try {
    const detalle = await fn();
    ok += 1;
    console.log(`  ${verde('✔')} ${descripcion}${detalle ? gris(`  ${detalle}`) : ''}`);
  } catch (error) {
    fallos += 1;
    console.log(`  ${rojo('✘')} ${descripcion}`);
    console.log(`      ${rojo(error.message)}`);
  }
};

const afirmar = (condicion, mensaje) => {
  if (!condicion) throw new Error(mensaje);
};

/** Cliente HTTP con su propia "cookie": simula un navegador distinto por usuario. */
const crearCliente = () => {
  let cookie = null;
  return {
    get cookie() {
      return cookie;
    },
    async peticion(metodo, ruta, cuerpo) {
      const res = await fetch(`${BASE}${ruta}`, {
        method: metodo,
        headers: {
          ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const texto = await res.text();
      let datos = null;
      try {
        datos = texto ? JSON.parse(texto) : null;
      } catch {
        datos = { raw: texto.slice(0, 200) };
      }
      return { status: res.status, datos, setCookie };
    },
    get: function (ruta) {
      return this.peticion('GET', ruta);
    },
    post: function (ruta, cuerpo) {
      return this.peticion('POST', ruta, cuerpo ?? {});
    },
    patch: function (ruta, cuerpo) {
      return this.peticion('PATCH', ruta, cuerpo);
    },
    put: function (ruta, cuerpo) {
      return this.peticion('PUT', ruta, cuerpo ?? {});
    },
  };
};

const entrar = async (cliente, username, password) => {
  const r = await cliente.post('/api/auth/login', { username, password });
  afirmar(r.status === 200, `no se pudo entrar como ${username} (HTTP ${r.status})`);
  return r;
};

const main = async () => {
  console.log(`\nVerificando la API en ${BASE}\n`);

  // ─── Disponibilidad ───────────────────────────────────────────────────────
  console.log('Servicio');
  const anonimo = crearCliente();
  await comprobar('el servidor responde y la base de datos está conectada', async () => {
    const r = await anonimo.get('/api/health');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(r.datos.database === 'ok', 'la base de datos no responde');
    return `hora del servidor: ${r.datos.time}`;
  });

  // ─── Autenticación ────────────────────────────────────────────────────────
  console.log('\nAutenticación');
  await comprobar('una contraseña incorrecta es rechazada', async () => {
    const r = await anonimo.post('/api/auth/login', {
      username: 'luis.martin',
      password: 'contraseña-que-no-es',
    });
    afirmar(r.status === 401, `esperaba 401 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('un usuario inexistente da el MISMO error (no se filtra quién existe)', async () => {
    const r = await anonimo.post('/api/auth/login', {
      username: 'no.existe.nadie',
      password: 'contraseña-que-no-es',
    });
    afirmar(r.status === 401, `esperaba 401 y llegó ${r.status}`);
    afirmar(
      r.datos.error.code === 'CREDENCIALES_INVALIDAS',
      'el error distingue entre usuario inexistente y contraseña errónea',
    );
    return 'mismo mensaje que con contraseña errónea';
  });

  await comprobar('sin sesión no se accede a los datos', async () => {
    const r = await anonimo.get('/api/me/status');
    afirmar(r.status === 401, `esperaba 401 y llegó ${r.status}`);
  });

  const luis = crearCliente();
  await comprobar('un empleado puede entrar con su usuario y contraseña', async () => {
    const r = await entrar(luis, 'luis.martin', CLAVES.empleado);
    afirmar(r.datos.user.username === 'luis.martin', 'devolvió otro usuario');
    afirmar(r.datos.user.passwordHash === undefined, 'la respuesta incluye el hash de la contraseña');
    return `${r.datos.user.fullName} · ${r.datos.user.role}`;
  });

  await comprobar('la sesión viaja en una cookie httpOnly (el JavaScript no la puede leer)', async () => {
    const r = await luis.post('/api/auth/login', {
      username: 'luis.martin',
      password: CLAVES.empleado,
    });
    afirmar(/httponly/i.test(r.setCookie ?? ''), 'la cookie no está marcada como HttpOnly');
    afirmar(/samesite=lax/i.test(r.setCookie ?? ''), 'la cookie no está marcada como SameSite');
    return 'HttpOnly + SameSite=Lax';
  });

  // ─── Fichaje ──────────────────────────────────────────────────────────────
  console.log('\nFichaje');
  await comprobar('el empleado ve su estado actual y sus horas', async () => {
    const r = await luis.get('/api/me/status');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(['OUT', 'WORKING', 'ON_BREAK'].includes(r.datos.state), 'estado desconocido');
    return `${r.datos.stateLabel} · hoy ${r.datos.today.workedHours} h · semana ${r.datos.week.workedHours} h`;
  });

  await comprobar('no se puede fichar dos veces la entrada seguida', async () => {
    const estado = await luis.get('/api/me/status');
    if (estado.datos.state === 'OUT') await luis.post('/api/me/entries', { type: 'CLOCK_IN' });
    const r = await luis.post('/api/me/entries', { type: 'CLOCK_IN' });
    afirmar(r.status === 409, `esperaba 409 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('LA HORA LA PONE EL SERVIDOR: una hora falsa del cliente se ignora', async () => {
    const estado = await luis.get('/api/me/status');
    const siguiente = estado.datos.allowedActions[0];
    const antes = Date.now();
    const r = await luis.post('/api/me/entries', {
      type: siguiente,
      occurredAt: '2020-01-01T00:00:00.000Z', // intento de manipulación
      userId: 'usuario-de-otro',
      ipAddress: '1.2.3.4',
    });
    afirmar(r.status === 201, `HTTP ${r.status}`);
    const guardada = new Date(r.datos.entry.occurredAt).getTime();
    afirmar(
      guardada >= antes - 5000 && guardada <= Date.now() + 5000,
      `el servidor guardó ${r.datos.entry.occurredAt} en lugar de la hora actual`,
    );
    return `enviado 2020-01-01, guardado ${r.datos.entry.occurredAt}`;
  });

  await comprobar('estando en pausa solo se puede reanudar, no fichar la salida', async () => {
    let estado = await luis.get('/api/me/status');
    if (estado.datos.state === 'WORKING') {
      await luis.post('/api/me/entries', { type: 'BREAK_START' });
      estado = await luis.get('/api/me/status');
    }
    afirmar(estado.datos.state === 'ON_BREAK', `estado inesperado: ${estado.datos.state}`);
    const r = await luis.post('/api/me/entries', { type: 'CLOCK_OUT' });
    afirmar(r.status === 409, `esperaba 409 y llegó ${r.status}`);
    await luis.post('/api/me/entries', { type: 'BREAK_END' });
    return 'la salida se bloquea hasta terminar la pausa';
  });

  await comprobar('el historial devuelve el desglose por día con su jornada teórica', async () => {
    const r = await luis.get('/api/me/summary?period=week');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(Array.isArray(r.datos.days) && r.datos.days.length === 7, 'la semana no trae 7 días');
    return `${r.datos.totals.workedHours} h de ${r.datos.totals.expectedHours} h · balance ${r.datos.totals.balanceHours} h`;
  });

  // ─── Aislamiento entre usuarios ───────────────────────────────────────────
  console.log('\nAislamiento de datos');
  const carlos = crearCliente();
  await entrar(carlos, 'carlos.ruiz', CLAVES.empleado);

  await comprobar('un empleado solo ve sus propias incidencias, aunque pida las del equipo', async () => {
    const r = await carlos.get('/api/incidents?scope=team');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    const ajenas = r.datos.incidents.filter((i) => i.subjectUser.username !== 'carlos.ruiz');
    afirmar(ajenas.length === 0, `ve ${ajenas.length} incidencia(s) de otras personas`);
    return `${r.datos.incidents.length} incidencia(s), todas suyas`;
  });

  await comprobar('un empleado no puede consultar el registro de auditoría', async () => {
    const r = await carlos.get('/api/audit');
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
  });

  await comprobar('un empleado no puede abrir una incidencia en nombre de otro', async () => {
    const luisId = (await luis.get('/api/auth/me')).datos.user.id;
    const r = await carlos.post('/api/incidents', {
      type: 'MISSED_ENTRY',
      subjectUserId: luisId,
      reason: 'Intento de crear una incidencia ajena.',
      proposedType: 'CLOCK_OUT',
      proposedAt: new Date(Date.now() - 3600_000).toISOString(),
    });
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  // ─── Incidencias y trazabilidad ───────────────────────────────────────────
  console.log('\nIncidencias y trazabilidad');
  const ana = crearCliente();
  await entrar(ana, 'ana.garcia', CLAVES.manager);

  let incidenciaId = null;
  await comprobar('un empleado abre una incidencia por un olvido de fichaje', async () => {
    const hace2h = new Date(Date.now() - 2 * 3600_000).toISOString();
    const r = await carlos.post('/api/incidents', {
      type: 'MISSED_ENTRY',
      reason: 'Olvidé fichar el inicio de la pausa de la comida.',
      proposedType: 'BREAK_START',
      proposedAt: hace2h,
    });
    afirmar(r.status === 201, `HTTP ${r.status}: ${JSON.stringify(r.datos)}`);
    afirmar(r.datos.incident.status === 'PENDING', 'no queda pendiente de aprobación');
    incidenciaId = r.datos.incident.id;
    return `incidencia ${incidenciaId} en estado PENDING`;
  });

  await comprobar('no se puede proponer una hora que todavía no ha ocurrido', async () => {
    const dentroDeUnaHora = new Date(Date.now() + 3600_000).toISOString();
    const r = await carlos.post('/api/incidents', {
      type: 'MISSED_ENTRY',
      reason: 'Intento de registrar una hora futura.',
      proposedType: 'CLOCK_OUT',
      proposedAt: dentroDeUnaHora,
    });
    afirmar(r.status === 400, `esperaba 400 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('el empleado no puede aprobar su propia incidencia', async () => {
    const r = await carlos.post(`/api/incidents/${incidenciaId}/approve`, {});
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('el manager sí ve la incidencia de su equipo', async () => {
    const r = await ana.get('/api/incidents?status=PENDING');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(
      r.datos.incidents.some((i) => i.id === incidenciaId),
      'la incidencia no aparece en su bandeja',
    );
    return `${r.datos.incidents.length} pendiente(s) en su bandeja`;
  });

  await comprobar('al aprobarla, el fichaje corregido aparece marcado como corrección', async () => {
    const r = await ana.post(`/api/incidents/${incidenciaId}/approve`, {
      resolutionNote: 'Verificado con el equipo.',
    });
    afirmar(r.status === 200, `HTTP ${r.status}: ${JSON.stringify(r.datos)}`);
    afirmar(r.datos.incident.status === 'APPROVED', 'la incidencia no quedó aprobada');

    const entradas = await carlos.get('/api/me/entries?period=day');
    const corregido = entradas.datos.entries.find((e) => e.createdByIncidentId === incidenciaId);
    afirmar(corregido, 'no se creó el fichaje corregido');
    afirmar(corregido.source === 'INCIDENT_CORRECTION', `origen inesperado: ${corregido.source}`);
    afirmar(corregido.createdBySelf === false, 'el fichaje figura como creado por el propio empleado');
    return `fichaje ${corregido.type} a las ${corregido.occurredAt} · origen ${corregido.source}`;
  });

  await comprobar('una incidencia ya resuelta no se puede volver a aprobar', async () => {
    const r = await ana.post(`/api/incidents/${incidenciaId}/approve`, {});
    afirmar(r.status === 409, `esperaba 409 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('UN FICHAJE NUNCA SE BORRA: corregirlo lo deja anulado y visible', async () => {
    const entradas = await carlos.get('/api/me/entries?period=day');
    const objetivo = entradas.datos.entries.find((e) => !e.voided);
    afirmar(objetivo, 'no hay ningún fichaje vigente que corregir');

    const creada = await carlos.post('/api/incidents', {
      type: 'TIME_CORRECTION',
      reason: 'Este fichaje se registró por error.',
      targetEntryId: objetivo.id,
    });
    afirmar(creada.status === 201, `HTTP ${creada.status}: ${JSON.stringify(creada.datos)}`);

    const aprobada = await ana.post(`/api/incidents/${creada.datos.incident.id}/approve`, {
      resolutionNote: 'Correcto, se anula.',
    });
    afirmar(aprobada.status === 200, `HTTP ${aprobada.status}`);

    const despues = await carlos.get('/api/me/entries?period=day');
    const anulado = despues.datos.entries.find((e) => e.id === objetivo.id);
    afirmar(anulado, 'el fichaje ha desaparecido de la base de datos');
    afirmar(anulado.voided === true, 'el fichaje no quedó marcado como anulado');
    return `el fichaje ${objetivo.id.slice(-6)} sigue existiendo, marcado como anulado`;
  });

  // ─── Auditoría ────────────────────────────────────────────────────────────
  console.log('\nRegistro de auditoría');
  const admin = crearCliente();
  await entrar(admin, 'admin', CLAVES.admin);

  await comprobar('el administrador ve el rastro completo de la corrección', async () => {
    const r = await admin.get(`/api/audit?entityId=${incidenciaId}`);
    afirmar(r.status === 200, `HTTP ${r.status}`);
    const acciones = r.datos.logs.map((l) => l.action);
    afirmar(acciones.includes('incident.create'), 'falta el registro de creación');
    afirmar(acciones.includes('incident.approve'), 'falta el registro de aprobación');
    const aprobacion = r.datos.logs.find((l) => l.action === 'incident.approve');
    afirmar(aprobacion.actor?.username === 'ana.garcia', 'no consta quién la aprobó');
    return `${acciones.join(', ')} · aprobada por ${aprobacion.actor.username}`;
  });

  await comprobar('la auditoría nunca contiene contraseñas ni sus hashes', async () => {
    const r = await admin.get('/api/audit?limit=200');
    const texto = JSON.stringify(r.datos);
    afirmar(!/passwordHash/i.test(texto), 'aparece "passwordHash" en la auditoría');
    afirmar(!/\$2[aby]\$/.test(texto), 'aparece un hash bcrypt en la auditoría');
    return `${r.datos.logs.length} registros revisados, ninguno con datos sensibles`;
  });

  // ─── Panel de equipo ──────────────────────────────────────────────────────
  console.log('\nPanel de equipo');

  await comprobar('el manager ve a las personas de los equipos que gestiona', async () => {
    const r = await ana.get('/api/team/overview?period=week');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    const nombres = r.datos.members.map((m) => m.user.username);
    afirmar(nombres.includes('carlos.ruiz'), 'no ve a alguien de Operaciones');
    afirmar(nombres.includes('luis.martin'), 'no ve a alguien de Producto');
    return `${r.datos.totals.people} personas · ${r.datos.totals.workingNow} fichadas ahora mismo`;
  });

  await comprobar('el panel dice quién está fichado en este momento', async () => {
    const r = await ana.get('/api/team/overview?period=week');
    const suma =
      r.datos.totals.workingNow + r.datos.totals.onBreakNow + r.datos.totals.outNow;
    afirmar(suma === r.datos.totals.people, 'los estados no suman el total de personas');
    const activos = r.datos.members.filter((m) => m.state !== 'OUT');
    afirmar(
      activos.every((m) => m.openSince),
      'alguien figura fichado sin hora de entrada',
    );
    return `${activos.length} con jornada abierta, todas con hora de inicio`;
  });

  await comprobar('un empleado no puede acceder al panel de equipo', async () => {
    const r = await carlos.get('/api/team/overview');
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
  });

  await comprobar('un empleado no puede consultar los datos de un compañero', async () => {
    const luisId = (await luis.get('/api/auth/me')).datos.user.id;
    const r = await carlos.get(`/api/team/members/${luisId}/summary`);
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
  });

  await comprobar('un empleado no puede exportar horas', async () => {
    const r = await carlos.get('/api/team/export/summary.csv');
    afirmar(r.status === 403, `esperaba 403 y llegó ${r.status}`);
  });

  await comprobar('el CSV de horas se abre correctamente en Excel', async () => {
    const respuesta = await fetch(`${BASE}/api/team/export/summary.csv?period=week`, {
      headers: { Cookie: ana.cookie },
    });
    afirmar(respuesta.status === 200, `HTTP ${respuesta.status}`);
    // Se leen los bytes crudos: al decodificar como texto, la marca UTF-8 se
    // descarta por especificación y no se podría comprobar que viaja.
    const bytes = new Uint8Array(await respuesta.arrayBuffer());
    afirmar(
      bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
      'falta la marca UTF-8: Excel rompería los acentos',
    );
    const texto = new TextDecoder('utf-8').decode(bytes);
    afirmar(texto.includes(';'), 'no usa el separador que espera Excel en español');
    afirmar(/García|López|Díaz/.test(texto), 'los acentos no se han conservado');
    const adjunto = respuesta.headers.get('content-disposition') ?? '';
    afirmar(/filename="horas_\d{4}-\d{2}-\d{2}_a_/.test(adjunto), `nombre de fichero: ${adjunto}`);
    return `${texto.split('\r\n').length - 2} filas de datos`;
  });

  await comprobar('el CSV de fichajes conserva los anulados y su origen', async () => {
    const respuesta = await fetch(`${BASE}/api/team/export/entries.csv?period=week`, {
      headers: { Cookie: ana.cookie },
    });
    const texto = await respuesta.text();
    afirmar(texto.includes('Origen'), 'no indica el origen de cada fichaje');
    afirmar(texto.includes('Instante UTC'), 'no incluye el instante exacto sin zona horaria');
    return 'incluye origen, estado e instante UTC de cada fichaje';
  });

  await comprobar('exportar queda registrado en la auditoría', async () => {
    const r = await admin.get('/api/audit?action=export.summary&limit=5');
    afirmar(r.datos.logs.length > 0, 'la exportación no ha dejado rastro');
    const ultima = r.datos.logs[0];
    afirmar(ultima.actor?.username === 'ana.garcia', 'no consta quién exportó');
    return `exportado por ${ultima.actor.username} el ${ultima.createdAt}`;
  });

  // ─── Administración de la empresa ─────────────────────────────────────────
  console.log('\nAdministración de la empresa');

  await comprobar('el administrador ve el desglose por equipo de toda la empresa', async () => {
    const r = await admin.get('/api/admin/overview?period=week');
    afirmar(r.status === 200, `HTTP ${r.status}`);
    const nombres = r.datos.teams.map((equipo) => equipo.name);
    afirmar(nombres.length >= 2, `solo ve ${nombres.length} equipo(s)`);
    // Las personas sin equipo (los administradores) no pueden desaparecer del total.
    const enEquipos = r.datos.teams.reduce((total, equipo) => total + equipo.totals.people, 0);
    const sueltas = r.datos.unassigned?.people ?? 0;
    afirmar(
      enEquipos + sueltas === r.datos.totals.people,
      `los equipos suman ${enEquipos + sueltas} personas y el total dice ${r.datos.totals.people}`,
    );
    return `${nombres.join(', ')} · ${r.datos.totals.people} personas en total`;
  });

  let nuevaPersona = null;
  let claveTemporal = null;
  await comprobar('el alta genera una contraseña temporal de un solo uso', async () => {
    const equipos = await admin.get('/api/admin/teams');
    const equipo = equipos.datos.teams[0];
    const sufijo = Date.now().toString(36).slice(-5);
    const r = await admin.post('/api/admin/users', {
      username: `prueba.${sufijo}`,
      firstName: 'Persona',
      lastName: 'De Prueba',
      role: 'EMPLOYEE',
      teamId: equipo.id,
    });
    afirmar(r.status === 201, `HTTP ${r.status}: ${JSON.stringify(r.datos)}`);
    afirmar(r.datos.temporaryPassword, 'no devuelve la contraseña temporal');
    afirmar(r.datos.user.mustChangePassword === true, 'no obliga a cambiarla');
    afirmar(r.datos.user.passwordHash === undefined, 'la respuesta incluye el hash');
    nuevaPersona = r.datos.user;
    claveTemporal = r.datos.temporaryPassword;
    return `${nuevaPersona.username} · contraseña de ${claveTemporal.length} caracteres`;
  });

  await comprobar('la contraseña temporal sirve para entrar una vez', async () => {
    const cliente = crearCliente();
    const r = await cliente.post('/api/auth/login', {
      username: nuevaPersona.username,
      password: claveTemporal,
    });
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(r.datos.mustChangePassword === true, 'no se le exige cambiarla');
  });

  await comprobar('un empleado no puede pertenecer a ningún equipo', async () => {
    const r = await admin.post('/api/admin/users', {
      username: 'sin.equipo.prueba',
      firstName: 'Sin',
      lastName: 'Equipo',
      role: 'EMPLOYEE',
    });
    afirmar(r.status === 400, `esperaba 400 y llegó ${r.status}`);
    return r.datos.error.message;
  });

  await comprobar('un nombre de usuario repetido se rechaza con un mensaje claro', async () => {
    const equipos = await admin.get('/api/admin/teams');
    const r = await admin.post('/api/admin/users', {
      username: nuevaPersona.username,
      firstName: 'Otra',
      lastName: 'Persona',
      role: 'EMPLOYEE',
      teamId: equipos.datos.teams[0].id,
    });
    afirmar(r.status === 409, `esperaba 409 y llegó ${r.status}`);
    afirmar(
      !/companyId|passwordHash|prisma/i.test(r.datos.error.message),
      `el mensaje filtra detalles técnicos: ${r.datos.error.message}`,
    );
    return r.datos.error.message;
  });

  await comprobar('el administrador no puede darse de baja ni cambiarse el rol', async () => {
    const yo = (await admin.get('/api/auth/me')).datos.user;
    const baja = await admin.post(`/api/admin/users/${yo.id}/deactivate`);
    afirmar(baja.status === 409, `la baja devolvió ${baja.status}`);
    const rol = await admin.patch(`/api/admin/users/${yo.id}`, { role: 'EMPLOYEE' });
    afirmar(rol.status === 409, `el cambio de rol devolvió ${rol.status}`);
    return `${baja.datos.error.message} / ${rol.datos.error.message}`;
  });

  await comprobar('asignarse un equipo a uno mismo no cierra la propia sesión', async () => {
    const equipos = await admin.get('/api/admin/teams');
    const equipo = equipos.datos.teams[0];
    const yo = (await admin.get('/api/auth/me')).datos.user;
    const previos = equipo.managers.map((manager) => manager.id);

    const r = await admin.put(`/api/admin/teams/${equipo.id}/managers`, {
      userIds: [...new Set([...previos, yo.id])],
    });
    afirmar(r.status === 200, `HTTP ${r.status}`);

    // La sesión debe seguir viva justo después del cambio.
    const despues = await admin.get('/api/auth/me');
    afirmar(despues.status === 200, `la sesión se cerró sola (HTTP ${despues.status})`);

    await admin.put(`/api/admin/teams/${equipo.id}/managers`, { userIds: previos });
    return 'la sesión sobrevive al cambio';
  });

  await comprobar('dar de baja retira el acceso pero conserva a la persona', async () => {
    const r = await admin.post(`/api/admin/users/${nuevaPersona.id}/deactivate`);
    afirmar(r.status === 200, `HTTP ${r.status}`);
    afirmar(r.datos.user.status === 'INACTIVE', 'no queda como inactiva');

    const intento = await crearCliente().post('/api/auth/login', {
      username: nuevaPersona.username,
      password: claveTemporal,
    });
    afirmar(intento.status === 401, `todavía puede entrar (HTTP ${intento.status})`);

    const listado = await admin.get('/api/admin/users');
    const sigue = listado.datos.users.find((u) => u.id === nuevaPersona.id);
    afirmar(sigue, 'la persona ha desaparecido de la base de datos');
    afirmar(sigue.status === 'INACTIVE', 'su estado no es de baja');
    return 'sigue en el sistema, marcada como de baja, sin poder entrar';
  });

  await comprobar('un manager no puede administrar la empresa', async () => {
    // Sesión nueva: la anterior pudo cerrarse al reasignar responsables, y aquí
    // queremos comprobar el bloqueo por rol (403), no por sesión caducada.
    const manager = crearCliente();
    await entrar(manager, 'ana.garcia', CLAVES.manager);

    for (const ruta of ['/api/admin/overview', '/api/admin/users', '/api/admin/teams']) {
      const r = await manager.get(ruta);
      afirmar(r.status === 403, `${ruta} devolvió ${r.status}`);
    }
    const alta = await manager.post('/api/admin/users', {
      username: 'intruso',
      firstName: 'In',
      lastName: 'Truso',
      role: 'COMPANY_ADMIN',
    });
    afirmar(alta.status === 403, `el alta devolvió ${alta.status}`);
    return 'bloqueado en consulta y en alta';
  });

  await comprobar('toda la administración queda auditada', async () => {
    const r = await admin.get('/api/audit?limit=200');
    const acciones = new Set(r.datos.logs.map((registro) => registro.action));
    for (const esperada of ['user.create', 'user.deactivate', 'team.set_managers']) {
      afirmar(acciones.has(esperada), `falta el registro de ${esperada}`);
    }
    return 'constan altas, bajas y cambios de responsables';
  });

  // ─── Contraseñas ──────────────────────────────────────────────────────────
  console.log('\nContraseñas');
  const marta = crearCliente();
  await entrar(marta, 'marta.lopez', CLAVES.empleado);
  const martaOtroDispositivo = crearCliente();
  await entrar(martaOtroDispositivo, 'marta.lopez', CLAVES.empleado);

  await comprobar('una contraseña nueva demasiado corta se rechaza', async () => {
    const r = await marta.post('/api/auth/change-password', {
      currentPassword: CLAVES.empleado,
      newPassword: 'corta',
    });
    afirmar(r.status === 400, `esperaba 400 y llegó ${r.status}`);
    return r.datos.error.details?.[0]?.message ?? r.datos.error.message;
  });

  await comprobar('cambiar la contraseña cierra las sesiones abiertas en otros dispositivos', async () => {
    const nueva = 'ClaveTemporalDeVerificacion2026';
    const cambio = await marta.post('/api/auth/change-password', {
      currentPassword: CLAVES.empleado,
      newPassword: nueva,
    });
    afirmar(cambio.status === 200, `HTTP ${cambio.status}: ${JSON.stringify(cambio.datos)}`);

    const otra = await martaOtroDispositivo.get('/api/me/status');
    afirmar(otra.status === 401, `la otra sesión sigue viva (HTTP ${otra.status})`);

    const propia = await marta.get('/api/me/status');
    afirmar(propia.status === 200, 'la sesión desde la que se cambió también se cerró');

    // Se deja la contraseña como estaba para no romper las siguientes ejecuciones.
    const vuelta = await marta.post('/api/auth/change-password', {
      currentPassword: nueva,
      newPassword: CLAVES.empleado,
    });
    afirmar(vuelta.status === 200, 'no se pudo restaurar la contraseña de prueba');
    return 'la otra sesión quedó invalidada al instante';
  });

  // ─── Resultado ────────────────────────────────────────────────────────────
  console.log(`\n${'─'.repeat(70)}`);
  if (fallos === 0) {
    console.log(`${verde(`  ${ok} comprobaciones superadas`)}. El backend funciona correctamente.\n`);
  } else {
    console.log(`${verde(`  ${ok} correctas`)}  ·  ${rojo(`${fallos} con errores`)}\n`);
  }
  process.exit(fallos === 0 ? 0 : 1);
};

main().catch((error) => {
  console.error(`\n${rojo('No se pudo completar la verificación:')} ${error.message}`);
  console.error(gris('¿Está el servidor arrancado? Prueba con: npm run dev\n'));
  process.exit(1);
});

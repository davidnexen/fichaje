/**
 * Formateo de fechas, horas y duraciones en español.
 *
 * Todas las fechas llegan del servidor en UTC; se muestran en la zona horaria
 * de la empresa, que la API envía junto a los datos.
 */

const cap = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Hora del día: "09:07". */
export const hora = (iso, timezone) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  });

/** Fecha larga: "Miércoles, 19 de agosto". */
export const fechaLarga = (isoDate, timezone) =>
  cap(
    new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: timezone,
    }),
  );

/** Fecha corta: "Mié 19 ago". */
export const fechaCorta = (isoDate, timezone) =>
  cap(
    new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: timezone,
    }),
  );

/** Fecha y hora juntas: "19 ago, 09:07". */
export const fechaHora = (iso, timezone) =>
  new Date(iso).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  });

/** Horas decimales a formato "7 h 30 min". */
export const duracion = (horasDecimales) => {
  const total = Math.round(horasDecimales * 60);
  const h = Math.floor(Math.abs(total) / 60);
  const m = Math.abs(total) % 60;
  const signo = total < 0 ? '−' : '';
  if (h === 0) return `${signo}${m} min`;
  if (m === 0) return `${signo}${h} h`;
  return `${signo}${h} h ${m} min`;
};

/**
 * Duración compacta para las tarjetas de cifras: "8h", "18h 17m", "45m".
 * En una rejilla de tres columnas en móvil, "18 h 17 min" se parte en dos
 * líneas y se corta; esta versión siempre cabe en una sola línea.
 */
export const duracionCompacta = (horasDecimales) => {
  const total = Math.round(horasDecimales * 60);
  const h = Math.floor(Math.abs(total) / 60);
  const m = Math.abs(total) % 60;
  const signo = total < 0 ? '−' : '';
  if (h === 0) return `${signo}${m}m`;
  if (m === 0) return `${signo}${h}h`;
  return `${signo}${h}h ${m}m`;
};

/** Balance con signo explícito: "+2 h 15 min" / "−1 h". */
export const balance = (horasDecimales) => {
  if (Math.abs(horasDecimales) < 0.01) return 'al día';
  return `${horasDecimales > 0 ? '+' : ''}${duracion(horasDecimales)}`;
};

/** Balance compacto para las tarjetas de cifras: "+2h 15m" / "−1h". */
export const balanceCompacto = (horasDecimales) => {
  if (Math.abs(horasDecimales) < 0.01) return 'al día';
  return `${horasDecimales > 0 ? '+' : ''}${duracionCompacta(horasDecimales)}`;
};

/** Cronómetro vivo desde un instante: "3:24:07". */
export const cronometro = (desdeIso, ahora) => {
  const segundos = Math.max(0, Math.floor((ahora - new Date(desdeIso).getTime()) / 1000));
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

/** Fecha de hoy (AAAA-MM-DD) en la zona horaria indicada. */
export const hoyEn = (timezone) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()); // en-CA produce directamente AAAA-MM-DD

/** Desplaza una fecha AAAA-MM-DD un número de días, semanas o meses. */
export const desplazarFecha = (isoDate, cantidad, unidad) => {
  const [a, m, d] = isoDate.split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d));
  if (unidad === 'day') fecha.setUTCDate(fecha.getUTCDate() + cantidad);
  if (unidad === 'week') fecha.setUTCDate(fecha.getUTCDate() + cantidad * 7);
  if (unidad === 'month') fecha.setUTCMonth(fecha.getUTCMonth() + cantidad);
  return fecha.toISOString().slice(0, 10);
};

export const ETIQUETAS_FICHAJE = {
  CLOCK_IN: 'Entrada',
  CLOCK_OUT: 'Salida',
  BREAK_START: 'Inicio de pausa',
  BREAK_END: 'Fin de pausa',
};

export const ETIQUETAS_ESTADO_INCIDENCIA = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Retirada',
};

export const CLASES_ESTADO_INCIDENCIA = {
  PENDING: 'pendiente',
  APPROVED: 'aprobada',
  REJECTED: 'rechazada',
  CANCELLED: 'neutra',
};

/** Desfase en minutos de una zona horaria respecto a UTC en un instante dado. */
const desfaseZona = (fecha, timeZone) => {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(fecha)
      .map((parte) => [parte.type, parte.value]),
  );
  const comoSiFueraUtc = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour) % 24,
    Number(partes.minute),
    Number(partes.second),
  );
  return (comoSiFueraUtc - fecha.getTime()) / 60000;
};

/**
 * Convierte una fecha y hora LOCALES de la empresa ("2026-08-14", "18:15") en el
 * instante UTC correspondiente. Se hace explícitamente porque el móvil del
 * empleado puede estar en otra zona horaria que la empresa (trabajo remoto o
 * un viaje), y la hora que él escribe es siempre la de la empresa.
 */
export const zonaAUtc = (isoDate, horaMinuto, timeZone) => {
  const comoUtc = Date.parse(`${isoDate}T${horaMinuto}:00Z`);
  if (Number.isNaN(comoUtc)) return null;
  // Dos pasadas: la primera estima el desfase, la segunda lo corrige si el
  // instante cae justo en un cambio de hora.
  let instante = new Date(comoUtc - desfaseZona(new Date(comoUtc), timeZone) * 60000);
  instante = new Date(comoUtc - desfaseZona(instante, timeZone) * 60000);
  return instante;
};

/** Hora actual (HH:MM) en la zona indicada, redondeada a los 5 minutos previos. */
export const horaActualEn = (timeZone) => {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date())
      .map((parte) => [parte.type, parte.value]),
  );
  const minutos = Math.floor(Number(partes.minute) / 5) * 5;
  return `${partes.hour}:${String(minutos).padStart(2, '0')}`;
};

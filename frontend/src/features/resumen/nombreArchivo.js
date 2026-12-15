// Nombre de los archivos que descarga el Resumen (Baía Kristal y Oliv), para saber qué se bajó sin abrirlo:
// "<Proyecto> - <Contenido> - <Mes> (en vivo | mes cerrado)[ - comparado con <Mes anterior>] - exportado <AAAA-MM-DD HHhMM>.<ext>"
// Fecha y hora de Bogotá (no las del equipo), con hora para distinguir varias descargas del mismo día.
function fechaHoraBogota(fecha) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(fecha)
      .map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}h${p.minute}`;
}

const limpiar = (s) => String(s ?? '').replace(/[\\/:*?"<>|]/g, '').trim();

export function nombreArchivoResumen({ proyecto, contenido, datos, comparacion = null, extension, fecha = new Date() }) {
  const partes = [proyecto, contenido, `${datos?.etiqueta || 'sin mes'} (${datos?.enVivo ? 'en vivo' : 'mes cerrado'})`];
  if (comparacion?.previo?.total && comparacion.etiquetaPrevio) partes.push(`comparado con ${comparacion.etiquetaPrevio}`);
  partes.push(`exportado ${fechaHoraBogota(fecha)}`);
  return `${partes.map(limpiar).join(' - ')}.${extension}`;
}

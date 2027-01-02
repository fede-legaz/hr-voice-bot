/** Qué trajo cada versión, la más nueva primero. La de arriba es la que se está por subir:
 *  tiene que ser igual a `version` en app.json y package.json (lo revisa una prueba).
 *  Arreglos: sube el último número (1.0.1). Algo nuevo: sube el del medio (1.1.0). */
export const VERSIONS: { version: string; day: string; news: string[] }[] = [
  { version: '1.3.0', day: '2027-01-02', news: [
    'La app abre en Postulantes: quién se postuló, de hoy para atrás.',
    'Filtrá por puesto, local y estado. Se combinan, y con un toque los sacás.',
    'Hoy quedó corta: pruebas, llamadas del día y quién espera tu decisión.',
    'La ficha tiene el CV a mano, al lado de Llamar y Mensaje.',
  ] },
  { version: '1.2.1', day: '2026-12-29', news: [
    'Los avisos dicen de dónde vino cada persona.',
    'Si HRBOT ya llamó a alguien, su aviso se actualiza solo.',
  ] },
  { version: '1.2.0', day: '2026-12-28', news: [
    'Desde un aviso, HRBOT llama o queda programado sin entrar a la app.',
    'Escuchá la entrevista en el mismo aviso, también a 1.5× y 2×.',
  ] },
  { version: '1.1.1', day: '2026-12-23', news: [
    'Responder, desde un aviso, abre el chat con el teclado listo.',
  ] },
  { version: '1.1.0', day: '2026-12-23', news: [
    'Los avisos muestran la foto y un resumen de la persona.',
    'Mantené apretado un aviso para ver el CV, llamar o responder.',
  ] },
  { version: '1.0.0', day: '2026-12-22', news: [
    'Hoy: lo que hay que resolver, de todos tus locales, en una pantalla.',
    'Postulantes con foto, entrevista, puntaje y audio. Aprobá, agendá la prueba o contratá con el pulgar.',
    'HRBOT entrevista por teléfono: ahora mismo o a la hora que elijas.',
    'Mensajes de texto con cada candidato.',
    'Ingresos: qué papeles le faltan a cada uno.',
    'Avisos de postulaciones, entrevistas y mensajes.',
  ] },
];

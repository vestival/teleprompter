// Spanish voice commands (spec 7.2). Pure: no DOM, tested in node.
export const normalize = (s) =>
  String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const NUMBERS = {
  uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13,
  catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24,
};
const toNumber = (w) => (/^\d+$/.test(w) ? Number(w) : NUMBERS[w]);
const compact = (s) => normalize(s).replace(/ /g, '');

// [cmd, arg, phrases, allowed while scrolling]
const TABLE = [
  ['pause', undefined, ['para', 'pausa', 'alto', 'stop'], true],
  ['speed', 10, ['mas rapido', 'acelera'], true],
  ['speed', -10, ['mas lento', 'frena'], true],
  ['play', undefined, ['empieza', 'dale', 'sigue', 'continua', 'play'], false],
  ['done', undefined, ['listo', 'grabado', 'hecho'], false],
  ['take', undefined, ['otra toma', 'repite'], false],
  ['skip', undefined, ['salta', 'siguiente'], false],
  ['undo', undefined, ['deshacer', 'deshaz'], false],
  ['top', undefined, ['arriba', 'principio', 'reinicia'], false],
  ['font', 8, ['mas grande', 'agranda'], false],
  ['font', -8, ['mas pequeno', 'reduce'], false],
  ['mirror', undefined, ['espejo'], false],
  ['list', undefined, ['lista', 'menu', 'volver'], false],
];

// parseCommand(transcript, {playing, queueLength, ids}) -> {cmd, arg} | null
export function parseCommand(transcript, { playing = false, queueLength = 24, ids = [] } = {}) {
  const s = normalize(transcript);
  if (!s) return null;
  const padded = ` ${s} `;
  for (const [cmd, arg, phrases, whileScrolling] of TABLE) {
    if (phrases.some((p) => padded.includes(` ${p} `))) return playing && !whileScrolling ? null : { cmd, arg };
  }
  if (playing) return null; // opening videos is never accepted while scrolling
  const m = s.match(/(?:^| )(?:video|numero) (\S+)(?: |$)/) ?? s.match(/^(\S+)$/);
  const n = m && toNumber(m[1]);
  if (n >= 1 && n <= queueLength) return { cmd: 'open', arg: { number: n } };
  const c = compact(transcript);
  const id = [...ids].sort((a, b) => b.length - a.length).find((i) => c.includes(compact(i)));
  return id ? { cmd: 'open', arg: { id } } : null;
}

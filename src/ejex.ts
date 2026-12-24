/** Eje X continuo: lectura de valores, orden, escalas y marcas de número y de calendario. */
import { crearEscala, type Escala } from "./escala.ts";

type TipoContinuo = "numero" | "fecha";

export interface EjeContinuo {
  tipo: TipoContinuo;
  /** X de cada fila, en orden creciente. Las fechas, en milisegundos. */
  valores: Float64Array;
  min: number;
  max: number;
  marcas: { valor: number; texto: string }[];
}

export function aNumero(v: unknown): number {
  if (v == null || typeof v === "boolean" || (typeof v === "string" && !v.trim())) return NaN;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

const S = 1000;
const MIN = 60 * S;
const H = 60 * MIN;
const D = 24 * H;
const A = 365.25 * D;

function aFecha(v: unknown): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return Math.abs(v) <= 8.64e15 ? v : NaN;
  if (typeof v !== "string") return NaN;
  const dia = v.match(/^\s*(\d{4})-(\d\d)-(\d\d)\s*$/);
  if (!dia) return new Date(v).getTime();
  // Solo día: `new Date(texto)` lo leería en UTC y en América mostraría el día anterior.
  const [anio, mes, d] = [Number(dia[1]), Number(dia[2]) - 1, Number(dia[3])];
  const f = new Date(0);
  f.setFullYear(anio, mes, d); // a diferencia del constructor, no suma 1900 a los años 0-99
  f.setHours(0, 0, 0, 0);
  return f.getMonth() === mes && f.getDate() === d ? f.getTime() : NaN;
}

/** Descarta las filas sin X válida y ordena el resto por X, sin tocar el arreglo original. */
export function ordenarFilas<T extends object>(
  datos: readonly T[],
  campo: keyof T,
  tipo: TipoContinuo,
): { filas: readonly T[]; valores: Float64Array } {
  const leer = tipo === "fecha" ? aFecha : aNumero;
  const todos = new Float64Array(datos.length);
  const validas: number[] = [];
  let previo = -Infinity;
  let ordenadas = true;
  for (let i = 0; i < datos.length; i++) {
    const v = leer(datos[i]?.[campo]);
    if (Number.isNaN(v)) continue;
    todos[i] = v;
    validas.push(i);
    if (v < previo) ordenadas = false;
    previo = v;
  }
  // El orden de JavaScript es estable: filas con la misma X conservan el suyo.
  if (!ordenadas) validas.sort((a, b) => todos[a]! - todos[b]!);
  return {
    filas: ordenadas && validas.length === datos.length ? datos : validas.map((i) => datos[i]!),
    valores: Float64Array.from(validas, (i) => todos[i]!),
  };
}

/** Formato de las marcas de una escala: se abrevia (10 mil) solo si dos decimales bastan para distinguirlas. */
export function formatoMarcas(escala: Escala, idioma: string): (v: number) => string {
  const mayor = Math.max(-escala.min, escala.max);
  const grande = mayor >= 10000 && escala.paso / mayor >= 0.01;
  const formato = new Intl.NumberFormat(
    idioma,
    grande ? { notation: "compact", maximumFractionDigits: 2 } : { maximumSignificantDigits: 15 },
  );
  return (v) => formato.format(v);
}

type Unidad = "s" | "min" | "h" | "d" | "mes" | "anio";

const INTERVALOS: readonly (readonly [Unidad, number, readonly number[]])[] = [
  ["s", S, [1, 5, 15, 30]],
  ["min", MIN, [1, 5, 15, 30]],
  ["h", H, [1, 3, 6, 12]],
  ["d", D, [1, 2, 7, 14]],
  ["mes", A / 12, [1, 3, 6]],
];

const resto = (a: number, b: number): number => ((a % b) + b) % b;

/** Último límite de calendario (hora local) que no pasa de `t`. */
function alinear(t: number, unidad: Unidad, paso: number): number {
  const f = new Date(t);
  if (unidad === "s" || unidad === "min") {
    // Con aritmética y no con setMinutes: en la hora repetida este retrocedería una hora entera.
    const p = paso * (unidad === "s" ? S : MIN);
    const desfase = f.getTimezoneOffset() * MIN;
    return Math.floor((t - desfase) / p) * p + desfase;
  }
  if (unidad === "h") {
    f.setMinutes(0, 0, 0);
    f.setHours(f.getHours() - (f.getHours() % paso));
    return f.getTime();
  }
  f.setHours(0, 0, 0, 0);
  if (unidad === "d") {
    const dia = Math.round((f.getTime() - f.getTimezoneOffset() * MIN) / D);
    f.setDate(f.getDate() - resto(dia - 4, paso)); // el día 4 desde 1970 fue lunes
  } else if (unidad === "mes") f.setMonth(f.getMonth() - (f.getMonth() % paso), 1);
  else f.setFullYear(f.getFullYear() - resto(f.getFullYear(), paso), 0, 1);
  return f.setHours(0, 0, 0, 0);
}

function avanzar(t: number, unidad: Unidad, paso: number): number {
  if (unidad === "s") return t + paso * S;
  if (unidad === "min") return t + paso * MIN;
  const f = new Date(t);
  if (unidad === "h") {
    const siguiente = f.setHours(f.getHours() - (f.getHours() % paso) + paso, 0, 0, 0);
    return siguiente > t ? siguiente : t + paso * H;
  }
  if (unidad === "d") f.setDate(f.getDate() + paso);
  else if (unidad === "mes") f.setMonth(f.getMonth() + paso);
  else f.setFullYear(f.getFullYear() + paso);
  return f.setHours(0, 0, 0, 0);
}

/** Marcas desde la anterior (o igual) a `min` hasta la siguiente (o igual) a `max`. */
function marcasFecha(min: number, max: number, cantidad: number): { unidad: Unidad; marcas: number[] } {
  const objetivo = (max - min) / cantidad;
  let unidad: Unidad = "anio";
  let paso = 0;
  buscar: for (const [u, ms, pasos] of INTERVALOS)
    for (const p of pasos)
      if (p * ms >= objetivo) {
        [unidad, paso] = [u, p];
        break buscar;
      }
  if (!paso) paso = Math.max(1, crearEscala(0, objetivo / A, 1, false).paso);
  let t = alinear(min, unidad, paso);
  const marcas: number[] = [];
  // Con tope: cerca de los límites de Date los saltos dejan de ser válidos.
  for (let i = 0; i < 1000 && !Number.isNaN(t); i++) {
    marcas.push(t);
    if (t >= max) break;
    t = avanzar(t, unidad, paso);
  }
  return { unidad, marcas };
}

const HORA: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
const DIA: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
const ETIQUETAS: Record<Unidad, Intl.DateTimeFormatOptions> = {
  s: { ...HORA, second: "2-digit" },
  min: HORA,
  h: HORA,
  d: DIA,
  mes: { month: "short", year: "numeric" },
  anio: { year: "numeric" },
};

const esMedianoche = (t: number): boolean => new Date(t).setHours(0, 0, 0, 0) === t;

/** Fecha completa; con hora solo si algún dato no cae en medianoche. */
export function fechaCompleta(valores: Float64Array, idioma: string): (t: number) => string {
  let formato: Intl.DateTimeFormat | undefined;
  return (t) => {
    if (!formato) {
      const conHora = !valores.every(esMedianoche);
      const conSegundos = conHora && valores.some((v) => resto(v, MIN) !== 0);
      formato = new Intl.DateTimeFormat(idioma, {
        ...DIA, year: "numeric", ...(conHora ? HORA : {}), ...(conSegundos ? { second: "2-digit" } : {}),
      });
    }
    return formato.format(t);
  };
}

/**
 * Dominio y marcas para unas `cantidad` divisiones. Con `holgado` (dispersión) el dominio llega
 * hasta las marcas redondas que envuelven los datos; si no, es exactamente el de los datos.
 */
export function crearEjeX(
  tipo: TipoContinuo,
  valores: Float64Array,
  cantidad: number,
  holgado: boolean,
  idioma: string,
  completo: (v: number) => string,
  propio: ((v: number) => string) | undefined,
): EjeContinuo {
  const desde = valores[0] ?? 0;
  const hasta = valores[valores.length - 1] ?? 0;
  let min = desde;
  let max = hasta;
  let marcas: number[] = [];
  let formato = completo;
  if (desde < hasta) {
    let todas: number[];
    let redondo: (v: number) => string;
    if (tipo === "numero") {
      const escala = crearEscala(desde, hasta, cantidad, false);
      todas = escala.marcas;
      redondo = formatoMarcas(escala, idioma);
    } else {
      const { unidad, marcas } = marcasFecha(desde, hasta, cantidad);
      const corto = new Intl.DateTimeFormat(idioma, ETIQUETAS[unidad]);
      const dia = new Intl.DateTimeFormat(idioma, DIA);
      todas = marcas;
      // Entre horas, la medianoche se rotula con el día para saber dónde cambia.
      redondo = (t) => ((unidad === "h" || unidad === "min") && esMedianoche(t) ? dia : corto).format(t);
    }
    const primera = todas[0]!;
    const ultima = todas[todas.length - 1]!;
    if (holgado && Number.isFinite(ultima - primera) && primera <= desde && ultima >= hasta) {
      min = primera;
      max = ultima;
    }
    marcas = todas.filter((v) => v >= min && v <= max);
    if (marcas.length) formato = redondo;
  }
  // Un único valor, o un rango sin ninguna marca redonda dentro: se rotulan los propios datos.
  if (!marcas.length && valores.length) marcas = desde < hasta ? [desde, hasta] : [desde];
  const texto = propio ?? formato;
  return { tipo, valores, min, max, marcas: marcas.map((valor) => ({ valor, texto: texto(valor) })) };
}

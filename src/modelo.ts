import {
  aNumero, crearEjeX, fechaCompleta, formatoMarcas, ordenarFilas, type EjeContinuo,
} from "./ejex.ts";
import { crearEscala, type Escala } from "./escala.ts";
import type { Opciones, Tipo } from "./tipos.ts";

interface Serie {
  nombre: string;
  color: string;
  /** NaN representa un dato ausente. */
  valores: Float64Array;
}

export interface Porcion {
  nombre: string;
  color: string;
  valor: number;
  /** Ángulos en radianes, desde las 12 en sentido horario. */
  desde: number;
  hasta: number;
}

export interface Modelo {
  tipo: Tipo;
  apilado: boolean;
  horizontal: boolean;
  /** Solo en circular y dona. */
  porciones?: Porcion[];
  /** Elementos que se pueden recorrer: categorías o porciones. */
  items: number;
  ancho: number;
  alto: number;
  /** Área de dibujo. */
  x: number;
  y: number;
  w: number;
  h: number;
  n: number;
  titulo: string;
  categoria: (i: number) => string;
  /** Solo si el eje X es de números o fechas; las filas quedan ordenadas por él. */
  continuo?: EjeContinuo;
  series: Serie[];
  escala: Escala;
  formato: (valor: number) => string;
  formatoEje: (valor: number) => string;
  porcentaje: (fraccion: number) => string;
  leyenda: { x: number; y: number; texto: string; color: string }[];
}

// Orden validado para daltonismo entre colores vecinos, en claro y en oscuro.
const COLORES = [
  ["#257de0", "#338ced"],
  ["#f47230", "#e76624"],
  ["#00b894", "#00a888"],
  ["#f2a600", "#d28e05"],
  ["#ee7fac", "#e24d8b"],
  ["#008a17", "#0aac23"],
  ["#6a4ce2", "#9887ef"],
  ["#ec4647", "#eb6263"],
] as const;

/** Caracteres que se escriben, como mucho, de una categoría. */
export const MAX_CATEGORIA = 16;

/** Ancho aproximado a 12px: evita medir en el DOM y permite usarlo en servidor. */
export const anchoTexto = (texto: string): number => texto.length * 6.8;

export const recortar = (texto: string, max: number): string =>
  texto.length > max ? texto.slice(0, Math.max(1, max - 1)) + "…" : texto;

/** En horizontal, cada cuántas categorías se escribe una etiqueta (unos 16px cada una). */
export const cadaEtiqueta = (m: { h: number; n: number }): number => Math.ceil(16 / (m.h / m.n));

/** NaN o infinito harían interminable el cálculo de las marcas. */
const medida = (v: number | undefined, defecto: number): number =>
  Math.max(120, Number.isFinite(v) ? v! : defecto);

const TIPOS: readonly Tipo[] = ["barras", "lineas", "area", "circular", "dona", "dispersion"];
const EJES = ["categoria", "numero", "fecha"] as const;

/** El eje X pedido o, si falta, el que corresponde al tipo y a los datos. */
function ejeDe<T extends object>(op: Opciones<T>): (typeof EJES)[number] {
  const admite = op.tipo === "lineas" || op.tipo === "area" || op.tipo === "dispersion";
  let eje = op.ejeX;
  if (eje === undefined) {
    const primero = admite ? op.datos.find((d) => d?.[op.x] != null)?.[op.x] : undefined;
    eje = primero instanceof Date ? "fecha" : op.tipo === "dispersion" ? "numero" : "categoria";
  }
  if (!EJES.includes(eje)) throw new Error(`Chartree: \`ejeX\` no soportado "${eje}"`);
  if (eje !== "categoria" && !admite)
    throw new Error(`Chartree: \`ejeX\` "${eje}" solo vale con "lineas", "area" o "dispersion", no con "${op.tipo}"`);
  if (eje === "categoria" && op.tipo === "dispersion")
    throw new Error('Chartree: "dispersion" necesita un `ejeX` "numero" o "fecha"');
  return eje;
}

const esRadial = (m: { tipo: Tipo }): boolean => m.tipo === "circular" || m.tipo === "dona";

const colorDe = (i: number): string =>
  `var(--chartree-${i + 1},light-dark(${COLORES[i]![0]},${COLORES[i]![1]}))`;

/** Una porción por categoría; con más de 8, las menores se suman en «Otros». */
function crearPorciones(
  valores: Float64Array,
  nombre: (i: number) => string,
  colores: readonly string[] | undefined,
): Porcion[] {
  let indices = [...valores.keys()].filter((i) => valores[i]! > 0);
  let otros = 0;
  if (indices.length > COLORES.length) {
    const orden = [...indices].sort((a, b) => valores[b]! - valores[a]!);
    for (const i of orden.slice(COLORES.length - 1)) otros += valores[i]!;
    indices = orden.slice(0, COLORES.length - 1).sort((a, b) => a - b);
  }
  // Con 7 porciones la última toca a la primera, y violeta junto a azul se confunden:
  // en ese caso violeta y verde intercambian su lugar.
  const siete = indices.length === 7 && !otros;
  const porciones = indices.map((i, p): Porcion => ({
    nombre: nombre(i), valor: valores[i]!, color: colores?.[i] ?? colorDe(siete && p > 4 ? 11 - p : p), desde: 0, hasta: 0,
  }));
  if (otros)
    porciones.push({
      nombre: "Otros", valor: otros, color: "var(--chartree-otros,light-dark(#8a8a8a,#7d7d7d))", desde: 0, hasta: 0,
    });
  const total = porciones.reduce((t, p) => t + p.valor, 0);
  let suma = 0;
  for (const p of porciones) {
    p.desde = (suma / total) * 2 * Math.PI;
    suma += p.valor;
    p.hasta = (suma / total) * 2 * Math.PI;
  }
  return porciones;
}

export function crearModelo<T extends object>(op: Opciones<T>): Modelo {
  if (!TIPOS.includes(op.tipo)) throw new Error(`Chartree: tipo no soportado "${op.tipo}"`);
  if (!Array.isArray(op.datos)) throw new Error("Chartree: `datos` debe ser un arreglo");
  const campos = (typeof op.y === "string" ? [op.y] : op.y) as readonly (keyof T & string)[];
  if (!campos?.length) throw new Error("Chartree: falta `y`");
  if (campos.length > COLORES.length)
    throw new Error("Chartree: máximo 8 series; agrupa el resto en «Otros»");

  const apilado = op.apilado === true;
  const horizontal = op.horizontal === true;
  if ((apilado || horizontal) && op.tipo !== "barras")
    throw new Error(`Chartree: \`apilado\` y \`horizontal\` solo valen con "barras", no con "${op.tipo}"`);

  const radial = esRadial(op);
  if (radial && campos.length > 1)
    throw new Error(`Chartree: "${op.tipo}" admite un solo campo en \`y\``);

  const dispersion = op.tipo === "dispersion";
  // Más de 3 colores ya no se distinguen en cualquier combinación de puntos.
  if (dispersion && campos.length > 3) throw new Error('Chartree: "dispersion" admite máximo 3 series');

  const tipoX = ejeDe(op);
  const ordenadas = tipoX === "categoria" ? undefined : ordenarFilas(op.datos, op.x, tipoX);
  const datos: readonly T[] = ordenadas?.filas ?? op.datos;
  // En ejes continuos se sustituye más abajo por el valor con formato.
  let categoria = (i: number) => String(datos[i]?.[op.x] ?? "");
  const idioma = op.idioma ?? "es";
  const porciento = new Intl.NumberFormat(idioma, { style: "percent", maximumFractionDigits: 1 });
  const n = datos.length;
  const ancho = medida(op.ancho, 640);
  const titulo = op.titulo ?? "";
  let min = Infinity;
  let max = -Infinity;

  const series = campos.map((campo, s): Serie => {
    const valores = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const v = aNumero(datos[i]![campo]);
      valores[i] = v;
      if (apilado) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return {
      nombre: campo,
      color: op.colores?.[s] ?? colorDe(s),
      valores,
    };
  });

  // Apilado, la escala debe cubrir las pilas: positivos y negativos suman por separado.
  if (apilado)
    for (let i = 0; i < n; i++) {
      let pos = 0;
      let neg = 0;
      for (const { valores } of series) {
        const v = valores[i]!;
        if (v > 0) pos = Math.min(Number.MAX_VALUE, pos + v);
        else if (v < 0) neg = Math.max(-Number.MAX_VALUE, neg + v);
      }
      if (neg < min) min = neg;
      if (pos > max) max = pos;
    }

  if (radial && min < 0) throw new Error(`Chartree: "${op.tipo}" no admite valores negativos`);
  const porciones = radial ? crearPorciones(series[0]!.valores, categoria, op.colores) : undefined;

  const leyenda: Modelo["leyenda"] = [];
  let y = titulo ? 34 : 10;
  const claves = porciones
    ? porciones.map((p) => ({
        color: p.color,
        texto: `${recortar(p.nombre, 24)} ${porciento.format((p.hasta - p.desde) / (2 * Math.PI))}`,
      }))
    : series.length > 1
      ? series.map((s) => ({ color: s.color, texto: recortar(s.nombre, 24) }))
      : [];
  if (claves.length) {
    let lx = 0;
    for (const s of claves) {
      const { texto } = s;
      const w = 16 + anchoTexto(texto) + 16;
      if (lx && lx + w > ancho) {
        lx = 0;
        y += 20;
      }
      leyenda.push({ x: lx, y, texto, color: s.color });
      lx += w;
    }
    y += 28;
  }

  // Sin `alto`, las barras horizontales crecen con las categorías para que no se aplasten.
  const altoBase = horizontal ? Math.min(800, Math.max(320, y + n * 28 + 26)) : 320;
  const alto = medida(op.alto, altoBase);
  const h = Math.max(40, alto - y - (radial ? 4 : 26));
  const normal = new Intl.NumberFormat(idioma, { maximumSignificantDigits: 15 });
  const escalar = (cantidad: number) => {
    const escala = crearEscala(min, max, cantidad, op.tipo !== "lineas" && !dispersion);
    const formatoEje = op.formato ?? formatoMarcas(escala, idioma);
    return { escala, formatoEje, anchos: escala.marcas.map((m) => anchoTexto(formatoEje(m))) };
  };

  let eje: ReturnType<typeof escalar>;
  let x: number;
  let w: number;
  if (horizontal) {
    // Solo se miden las etiquetas que se van a escribir, no todas las categorías.
    let margen = 0;
    for (let i = 0, cada = cadaEtiqueta({ h, n }); i < n; i += cada)
      margen = Math.max(margen, anchoTexto(recortar(categoria(i), MAX_CATEGORIA)));
    margen = Math.min(Math.floor(ancho * 0.4), Math.ceil(margen) + 10);
    // Menos marcas hasta que sus etiquetas quepan una al lado de otra.
    for (let cantidad = Math.max(2, Math.floor((ancho - margen) / 70)); ; cantidad--) {
      eje = escalar(cantidad);
      const { anchos } = eje;
      // La primera y la última van centradas en los extremos: necesitan media etiqueta libre.
      x = Math.max(margen, Math.ceil(anchos[0]! / 2) + 1);
      w = Math.max(20, ancho - x - Math.ceil(anchos[anchos.length - 1]! / 2) - 1);
      if (cantidad <= 1 || w / (anchos.length - 1) >= Math.max(...anchos) + 8) break;
    }
  } else {
    eje = escalar(Math.max(2, Math.floor(h / 48)));
    x = radial ? 0 : Math.ceil(Math.max(...eje.anchos)) + 10;
    w = radial ? ancho : Math.max(20, ancho - x - 4);
  }
  const { escala, formatoEje } = eje;

  let continuo: EjeContinuo | undefined;
  if (ordenadas) {
    const { valores } = ordenadas;
    const fecha = tipoX === "fecha";
    const { formatoX } = op;
    const propio = formatoX && ((v: number) => String(formatoX(fecha ? new Date(v) : v)));
    const completo = propio ?? (fecha ? fechaCompleta(valores, idioma) : (v: number) => normal.format(v));
    // Menos marcas hasta que sus etiquetas quepan una al lado de otra.
    for (let cantidad = Math.max(2, Math.floor(w / 80)); ; cantidad--) {
      continuo = crearEjeX(tipoX as "numero" | "fecha", valores, cantidad, dispersion, idioma, completo, propio);
      if (!(cantidad > 1) || cabenEtiquetas(continuo, x, w, ancho)) break;
    }
    categoria = (i) => completo(valores[i]!);
  }

  return {
    tipo: op.tipo, apilado, horizontal, porciones, items: porciones?.length ?? n,
    ancho, alto, x, y, w, h, n, titulo, series, escala, leyenda,
    categoria, continuo,
    porcentaje: (v) => porciento.format(v),
    formato: op.formato ?? ((v) => normal.format(v)),
    formatoEje,
  };
}

/** Posición de un valor de X entre 0 y 1; con un solo valor, al centro. */
export function fraccionX({ min, max }: EjeContinuo, v: number): number {
  const rango = max / 2 - min / 2; // se divide antes de restar para no desbordar
  return rango > 0 ? (v / 2 - min / 2) / rango : 0.5;
}

/** Columna de píxel, dentro del área de dibujo, donde cae la fila `i`. */
export const columnaX = (e: EjeContinuo, w: number, i: number): number =>
  Math.min(Math.floor(w) - 1, Math.floor(w * fraccionX(e, e.valores[i]!)));

/** Etiquetas del eje X continuo que caben sin solaparse ni salir del SVG, de izquierda a derecha. */
export function etiquetasX(e: EjeContinuo, x: number, w: number, ancho: number) {
  const etiquetas: { centro: number; texto: string }[] = [];
  let libre = -Infinity;
  for (const { valor, texto } of e.marcas) {
    const t = recortar(texto, Math.floor(ancho / anchoTexto("0")));
    const medio = anchoTexto(t) / 2;
    const centro = Math.min(ancho - medio, Math.max(medio, x + w * fraccionX(e, valor)));
    if (centro - medio < libre) continue;
    libre = centro + medio + 8;
    etiquetas.push({ centro, texto: t });
  }
  return etiquetas;
}

const cabenEtiquetas = (e: EjeContinuo, x: number, w: number, ancho: number): boolean =>
  etiquetasX(e, x, w, ancho).length === e.marcas.length;

export const valorTexto = (m: Modelo, v: number): string =>
  Number.isNaN(v) ? "sin dato" : m.formato(v);

/** Suma de los valores válidos de una categoría, sin el error de la coma flotante. */
export function totalDe(m: Modelo, i: number): number {
  let total = NaN;
  for (const s of m.series) {
    const v = s.valores[i]!;
    if (!Number.isNaN(v)) total = (total || 0) + v;
  }
  return Number(total.toPrecision(12));
}

/** Datos [desde, hasta) que caen en el píxel `c` cuando hay más datos que píxeles. */
export const grupoDe = (n: number, pixeles: number, c: number): [number, number] => [
  Math.floor((c * n) / pixeles),
  Math.floor(((c + 1) * n) / pixeles),
];

/** La categoría con el valor más extremo del grupo o, apilado, con la mayor suma absoluta. */
export function masExtrema(m: Modelo, desde: number, hasta: number): number {
  let mejor = desde;
  let extremo = -1;
  for (let i = desde; i < hasta; i++) {
    let a = 0;
    for (const s of m.series) {
      const v = Math.abs(s.valores[i]!);
      if (v) a = m.apilado ? a + v : Math.max(a, v);
    }
    if (a > extremo) {
      extremo = a;
      mejor = i;
    }
  }
  return mejor;
}

interface Circulo {
  cx: number;
  cy: number;
  radio: number;
  hueco: number;
}

export function circuloDe(m: Modelo): Circulo {
  const radio = Math.min(m.w, m.h) / 2 - 1;
  return { cx: m.x + m.w / 2, cy: m.y + m.h / 2, radio, hueco: m.tipo === "dona" ? radio * 0.62 : 0 };
}

/** Primera fila cuyo píxel en X (relativo al área) no queda antes de `pos`. */
function primeraDesde(m: Modelo, pos: number): number {
  const e = m.continuo!;
  let a = 0;
  let b = m.n;
  while (a < b) {
    const c = (a + b) >> 1;
    if (m.w * fraccionX(e, e.valores[c]!) < pos) a = c + 1;
    else b = c;
  }
  return a;
}

/** Dispersión: fila del punto más cercano al puntero, a 24px como mucho. */
function puntoEn(m: Modelo, px: number, py: number): number {
  const e = m.continuo!;
  const alcance = 24;
  const k = m.h / (m.escala.max - m.escala.min);
  let mejor = -1;
  let distancia = alcance;
  for (let i = primeraDesde(m, px - m.x - alcance); i < m.n; i++) {
    const dx = m.x + m.w * fraccionX(e, e.valores[i]!) - px;
    if (dx > alcance) break;
    for (const s of m.series) {
      const d = Math.hypot(dx, m.y + (m.escala.max - s.valores[i]!) * k - py);
      if (d <= distancia) {
        distancia = d;
        mejor = i;
      }
    }
  }
  return mejor;
}

/** Líneas y área continuas: la X más cercana; si ese píxel agrupa varias, la más extrema. */
function cercanoEnX(m: Modelo, pos: number): number {
  const e = m.continuo!;
  const en = (i: number) => m.w * fraccionX(e, e.valores[i]!);
  let i = Math.min(m.n - 1, primeraDesde(m, pos));
  if (i > 0 && pos - en(i - 1) <= en(i) - pos) i--;
  const columna = columnaX(e, m.w, i);
  let desde = i;
  let hasta = i + 1;
  while (desde > 0 && columnaX(e, m.w, desde - 1) === columna) desde--;
  while (hasta < m.n && columnaX(e, m.w, hasta) === columna) hasta++;
  return masExtrema(m, desde, hasta);
}

/** Elemento bajo el puntero, o -1. Si un píxel agrupa varios datos, el más extremo. */
export function indiceEn(m: Modelo, px: number, py = 0): number {
  if (m.porciones) {
    const { cx, cy, radio, hueco } = circuloDe(m);
    const d = Math.hypot(px - cx, py - cy);
    if (d > radio || d < hueco) return -1;
    const a = (Math.atan2(px - cx, cy - py) + 2 * Math.PI) % (2 * Math.PI);
    return m.porciones.findIndex((p) => a < p.hasta);
  }
  if (!m.n) return -1;
  if (m.tipo === "dispersion") return puntoEn(m, px, py);
  if (m.continuo) return cercanoEnX(m, Math.min(m.w, Math.max(0, px - m.x)));
  const largo = m.horizontal ? m.h : m.w;
  const pos = Math.min(largo - 1e-6, Math.max(0, m.horizontal ? py - m.y : px - m.x));
  if (m.n <= largo) return Math.floor((pos * m.n) / largo);
  const pixeles = Math.floor(largo);
  return masExtrema(m, ...grupoDe(m.n, pixeles, Math.min(pixeles - 1, Math.floor(pos))));
}

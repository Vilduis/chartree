import {
  aNumero, crearEjeX, fechaCompleta, formatoMarcas, ordenarFilas, type EjeContinuo,
} from "./ejex.ts";
import { crearEscala, crearEscalaFija, type Escala } from "./escala.ts";
import type { Opciones, Tema, Tipo } from "./tipos.ts";

interface Serie {
  nombre: string;
  campo: string;
  /** En un gráfico combinado, la serie que va como línea sobre las barras. */
  linea: boolean;
  color: string;
  /** NaN representa un dato ausente. */
  valores: Float64Array;
}

export interface Porcion {
  nombre: string;
  color: string;
  valor: number;
  /** Fila de la que sale; «Otros» no tiene. */
  i?: number;
  /** Ángulos en radianes, desde las 12 en sentido horario. */
  desde: number;
  hasta: number;
}

export interface Modelo {
  tipo: Tipo;
  apilado: boolean;
  horizontal: boolean;
  porciones?: Porcion[];
  /** Elementos que se pueden recorrer: categorías o porciones. */
  items: number;
  ancho: number;
  alto: number;
  x: number;
  y: number;
  w: number;
  h: number;
  n: number;
  titulo: string;
  tema: Tema;
  /** Valor de color-scheme; vacío si sigue a la página. */
  esquema: string;
  nombreX: string;
  largoEtiqueta: number;
  categoria: (i: number) => string;
  /** Solo si el eje X es de números o fechas; las filas quedan ordenadas por él. */
  continuo?: EjeContinuo;
  series: Serie[];
  /** Objetos de `datos` en el orden dibujado. */
  filas: readonly object[];
  referencias: { valor: number; texto: string; color?: string }[];
  /** Con colores fijos: 0 usa los claros y 1 los oscuros. Sin él, los decide la página. */
  fijo?: Fijo;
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

/**
 * Orden de COLORES con cada tono delante: el último de cada lista es el general y sus 3 primeros se
 * distinguen en cualquier combinación, como necesita la dispersión. Los demás son para un círculo con
 * justo esas porciones, donde la última toca a la primera. Todos validados como el orden original.
 */
const ORDENES = {
  azul: ["0123465", "01234567"],
  verde: ["5034", "50234", "501234", "50761234", "50432167"],
  rojo: ["7012", "701236", "7043216", "70123456", "70216345"],
  morado: ["6123405", "61234507"],
  naranja: ["1230", "12340", "123450", "12345076", "12034567"],
};

type Fijo = 0 | 1;

/** Color propio: variable CSS para la página o, con colores fijos, su valor por defecto. */
export const tinta = (fijo: Fijo | undefined, variable: string | number, claro: string, oscuro: string): string =>
  fijo === undefined ? `var(--chartree-${variable},light-dark(${claro},${oscuro}))` : fijo ? oscuro : claro;

/** Longitud máxima de una etiqueta de categoría, si no se indica otra. */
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

/** Valor propio de un objeto: una clave como "constructor" no debe encontrar la heredada. */
const propio = (o: object | null | undefined, clave: string): string | undefined =>
  o && Object.hasOwn(o, clave) ? (o as Record<string, string>)[clave] : undefined;

/** Color de la posición `i`; `porciones` es cuántas cierran un círculo. */
function colorDe({ color }: Tema, i: number, fijo?: Fijo, porciones?: number): string {
  const incluido = !color || Object.hasOwn(ORDENES, color);
  const ordenes = ORDENES[(incluido && color ? color : "azul") as keyof typeof ORDENES];
  if (!incluido && !i) return color!;
  const orden = ordenes.find((o) => o.length === porciones) ?? ordenes.at(-1)!;
  const [claro, oscuro] = COLORES[Number(orden[i])]!;
  return tinta(fijo, Number(orden[i]) + 1, claro, oscuro);
}

const colorPropio = (colores: Opciones["colores"], i: number, clave: string): string | undefined =>
  Array.isArray(colores) ? colores[i] : propio(colores, clave);

const ESQUEMAS = { auto: "", claro: "light", oscuro: "dark" };

function temaDe({ tema }: { tema?: Tema }): { tema: Tema; esquema: string } {
  if (tema == null) return { tema: {}, esquema: "" };
  if (typeof tema !== "object") throw new Error("Chartree: `tema` debe ser un objeto");
  const { modo = "auto" } = tema;
  if (!Object.hasOwn(ESQUEMAS, modo)) throw new Error(`Chartree: \`tema.modo\` no soportado "${modo}"`);
  for (const p of ["color", "fuente", "texto", "texto2", "rejilla", "eje"] as const)
    if (tema[p] !== undefined && typeof tema[p] !== "string")
      throw new Error(`Chartree: \`tema.${p}\` debe ser un texto`);
  return { tema, esquema: ESQUEMAS[modo] };
}

function formatoDe(formato: Opciones["formato"], idioma: string): ((v: number) => string) | undefined {
  if (formato == null || typeof formato === "function") return formato ?? undefined;
  if (typeof formato !== "object") throw new Error("Chartree: `formato` debe ser una función o un objeto");
  try {
    const intl = new Intl.NumberFormat(idioma, formato);
    return (v) => intl.format(v);
  } catch (error) {
    throw new Error(`Chartree: \`formato\` no válido: ${(error as Error).message}`);
  }
}

function limitesDe({ ejeY, tipo }: { ejeY?: { min?: number; max?: number }; tipo: Tipo }) {
  if (ejeY == null) return;
  if (tipo === "circular" || tipo === "dona") throw new Error(`Chartree: \`ejeY\` no vale con "${tipo}"`);
  if (typeof ejeY !== "object") throw new Error("Chartree: `ejeY` debe ser un objeto");
  const { min, max } = ejeY;
  for (const v of [min, max])
    if (v !== undefined && !Number.isFinite(v))
      throw new Error("Chartree: `ejeY.min` y `ejeY.max` deben ser números finitos");
  if (min !== undefined && max !== undefined && min >= max)
    throw new Error("Chartree: `ejeY.min` debe ser menor que `ejeY.max`");
  return min === undefined && max === undefined ? undefined : { min, max };
}

/** Una porción por categoría; con más de 8, las menores se suman en «Otros». */
function crearPorciones(
  valores: Float64Array,
  nombre: (i: number) => string,
  colores: Opciones["colores"],
  tema: Tema,
  fijo?: Fijo,
): Porcion[] {
  let indices = [...valores.keys()].filter((i) => valores[i]! > 0);
  let otros = 0;
  if (indices.length > COLORES.length) {
    const orden = [...indices].sort((a, b) => valores[b]! - valores[a]!);
    for (const i of orden.slice(COLORES.length - 1)) otros += valores[i]!;
    indices = orden.slice(0, COLORES.length - 1).sort((a, b) => a - b);
  }
  // Con «Otros», su gris separa la última de la primera: vale el orden normal.
  const cierran = otros ? undefined : indices.length;
  const porciones = indices.map((i, p): Porcion => ({
    nombre: nombre(i), valor: valores[i]!, i,
    color: colorPropio(colores, i, nombre(i)) ?? colorDe(tema, p, fijo, cierran), desde: 0, hasta: 0,
  }));
  if (otros)
    porciones.push({
      nombre: "Otros", valor: otros, color: tinta(fijo, "otros", "#8a8a8a", "#7d7d7d"), desde: 0, hasta: 0,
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

function referenciasDe({ referencias, tipo }: { referencias?: Opciones["referencias"]; tipo: Tipo }) {
  if (referencias == null) return [];
  if (!Array.isArray(referencias)) throw new Error("Chartree: `referencias` debe ser un arreglo");
  if (referencias.length && esRadial({ tipo })) throw new Error(`Chartree: \`referencias\` no vale con "${tipo}"`);
  return (referencias as NonNullable<Opciones["referencias"]>).map((r) => {
    if (typeof r !== "object" || r === null) throw new Error("Chartree: cada elemento de `referencias` debe ser un objeto");
    const { valor, texto = "", color } = r;
    if (!Number.isFinite(valor)) throw new Error("Chartree: `referencias.valor` debe ser un número finito");
    if (typeof texto !== "string") throw new Error("Chartree: `referencias.texto` debe ser un texto");
    if (color !== undefined && typeof color !== "string")
      throw new Error("Chartree: `referencias.color` debe ser un texto");
    return { valor, texto, color };
  });
}

function combinar<T extends object>(op: Opciones<T>, campos: readonly string[]) {
  const sin = { tipo: op.tipo, lineas: new Set<string>() };
  const { tipos } = op;
  if (tipos == null) return sin;
  if (typeof tipos !== "object" || Array.isArray(tipos)) throw new Error("Chartree: `tipos` debe ser un objeto");
  const pedidos = Object.entries(tipos as Record<string, unknown>).filter(([, t]) => t !== undefined);
  if (!pedidos.length) return sin;
  if (op.tipo !== "barras" && op.tipo !== "lineas")
    throw new Error(`Chartree: \`tipos\` solo vale con "barras" o "lineas", no con "${op.tipo}"`);
  if (op.apilado === true || op.horizontal === true)
    throw new Error("Chartree: `tipos` no vale con `apilado` ni `horizontal`");
  if (op.ejeX === "numero" || op.ejeX === "fecha")
    throw new Error(`Chartree: \`tipos\` no vale con un \`ejeX\` "${op.ejeX}"`);
  for (const [campo, t] of pedidos) {
    if (!campos.includes(campo)) throw new Error(`Chartree: \`tipos\` nombra "${campo}", que no está en \`y\``);
    if (t !== "barras" && t !== "lineas") throw new Error(`Chartree: \`tipos\` no admite "${String(t)}"`);
  }
  const lineas = new Set(campos.filter((c) => ((Object.hasOwn(tipos, c) && tipos[c as keyof T & string]) || op.tipo) === "lineas"));
  if (lineas.size === campos.length) return { tipo: "lineas" as const, lineas: new Set<string>() };
  return { tipo: "barras" as const, lineas };
}

export function crearModelo<T extends object>(op: Opciones<T>, coloresFijos = false): Modelo {
  if (!TIPOS.includes(op.tipo)) throw new Error(`Chartree: tipo no soportado "${op.tipo}"`);
  if (!Array.isArray(op.datos)) throw new Error("Chartree: `datos` debe ser un arreglo");
  const campos = (typeof op.y === "string" ? [op.y] : op.y) as readonly (keyof T & string)[];
  if (!campos?.length) throw new Error("Chartree: falta `y`");
  if (campos.length > COLORES.length)
    throw new Error("Chartree: máximo 8 series; agrupa el resto en «Otros»");

  const apilado = op.apilado === true;
  const horizontal = op.horizontal === true;
  const { tipo, lineas } = combinar(op, campos);
  if ((apilado || horizontal) && tipo !== "barras")
    throw new Error(`Chartree: \`apilado\` y \`horizontal\` solo valen con "barras", no con "${tipo}"`);
  if (op.alHacerClic != null && typeof op.alHacerClic !== "function")
    throw new Error("Chartree: `alHacerClic` debe ser una función");

  const radial = esRadial(op);
  if (radial && campos.length > 1)
    throw new Error(`Chartree: "${op.tipo}" admite un solo campo en \`y\``);

  const { tema, esquema } = temaDe(op);
  const fijo = !coloresFijos ? undefined : tema.modo === "oscuro" ? 1 : 0;
  const limites = limitesDe(op);
  const referencias = referenciasDe(op);
  const largoEtiqueta = op.largoEtiqueta ?? MAX_CATEGORIA;
  if (!Number.isInteger(largoEtiqueta) || largoEtiqueta < 2)
    throw new Error("Chartree: `largoEtiqueta` debe ser un entero de 2 o más");

  const dispersion = tipo === "dispersion";
  // Más de 3 colores ya no se distinguen en cualquier combinación de puntos.
  if (dispersion && campos.length > 3) throw new Error('Chartree: "dispersion" admite máximo 3 series');

  const tipoX = ejeDe(tipo === op.tipo || lineas.size ? op : { ...op, tipo });
  if (lineas.size && tipoX !== "categoria")
    throw new Error(`Chartree: \`tipos\` no vale con un \`ejeX\` "${tipoX}"`);
  const ordenadas = tipoX === "categoria" ? undefined : ordenarFilas(op.datos, op.x, tipoX);
  const datos: readonly T[] = ordenadas?.filas ?? op.datos;
  // En ejes continuos se sustituye más abajo por el valor con formato.
  let categoria = (i: number) => String(datos[i]?.[op.x] ?? "");
  const idioma = op.idioma ?? "es";
  const porciento = new Intl.NumberFormat(idioma, { style: "percent", maximumFractionDigits: 1 });
  const formato = formatoDe(op.formato, idioma);
  const nombreDe = (campo: string) => propio(op.nombres, campo) ?? campo;
  const n = datos.length;
  const ancho = medida(op.ancho, 640);
  const titulo = op.titulo ?? "";
  let min = Infinity;
  let max = -Infinity;

  const series = campos.map((campo, s): Serie => {
    const valores = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const v = aNumero(datos[i]?.[campo]);
      valores[i] = v;
      if (apilado) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return {
      nombre: nombreDe(campo),
      campo,
      linea: lineas.has(campo),
      color: colorPropio(op.colores, s, campo) ?? colorDe(tema, s, fijo),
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
  const porciones = radial ? crearPorciones(series[0]!.valores, categoria, op.colores, tema, fijo) : undefined;
  // El eje se amplía para que las referencias siempre se vean.
  for (const { valor } of referencias) {
    if (valor < min) min = valor;
    if (valor > max) max = valor;
  }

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
  const conCero = tipo !== "lineas" && !dispersion;
  const escalar = (cantidad: number) => {
    const escala = limites
      ? crearEscalaFija(min, max, cantidad, conCero, limites)
      : crearEscala(min, max, cantidad, conCero);
    const formatoEje = formato ?? formatoMarcas(escala, idioma);
    return { escala, formatoEje, anchos: escala.marcas.map((m) => anchoTexto(formatoEje(m))) };
  };

  let eje: ReturnType<typeof escalar>;
  let x: number;
  let w: number;
  if (horizontal) {
    // Solo se miden las etiquetas que se van a escribir, no todas las categorías.
    let margen = 0;
    for (let i = 0, cada = cadaEtiqueta({ h, n }); i < n; i += cada)
      margen = Math.max(margen, anchoTexto(recortar(categoria(i), largoEtiqueta)));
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
    for (let cantidad = Math.max(2, Math.floor(w / 80)); ; cantidad--) {
      continuo = crearEjeX(tipoX as "numero" | "fecha", valores, cantidad, dispersion, idioma, completo, propio);
      if (!(cantidad > 1) || cabenEtiquetas(continuo, x, w, ancho)) break;
    }
    categoria = (i) => completo(valores[i]!);
  }

  return {
    tipo, apilado, horizontal, porciones, items: porciones?.length ?? n,
    ancho, alto, x, y, w, h, n, titulo, series, escala, leyenda,
    filas: datos, referencias, fijo,
    tema, esquema: coloresFijos ? "" : esquema, nombreX: nombreDe(op.x), largoEtiqueta,
    categoria, continuo,
    porcentaje: (v) => porciento.format(v),
    formato: formato ?? ((v) => normal.format(v)),
    formatoEje,
  };
}

/** Posición de un valor de X entre 0 y 1; con un solo valor, al centro. */
export function fraccionX({ min, max }: EjeContinuo, v: number): number {
  const rango = max / 2 - min / 2; // sin desbordar con valores enormes
  return rango > 0 ? (v / 2 - min / 2) / rango : 0.5;
}

/** Columna de píxel, dentro del área de dibujo, donde cae la fila `i`. */
export const columnaX = (e: EjeContinuo, w: number, i: number): number =>
  Math.min(Math.floor(w) - 1, Math.floor(w * fraccionX(e, e.valores[i]!)));

/** Etiquetas del eje X continuo que caben sin solaparse ni salir del SVG. */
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

/** La categoría más extrema del grupo o, apilado, la de mayor suma absoluta. */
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

export function medidasBarras(banda: number, total: number): { sep: number; util: number; grosor: number } {
  const sep = banda / total >= 6 ? 2 : 0;
  const util = Math.min(banda * (banda >= 4 ? 0.8 : 1), total * 24 + (total - 1) * sep);
  return { sep, util, grosor: (util - (total - 1) * sep) / total };
}

export const grosorApilada = (banda: number): number =>
  banda < 1 ? 1 : Math.min(banda * (banda >= 4 ? 0.8 : 1), 24);

function barraEn(m: Modelo, i: number, px: number, py: number): number | undefined {
  const [largo, origen] = m.horizontal ? [m.h, m.y] : [m.w, m.x];
  const banda = largo / m.n;
  const a = (m.horizontal ? py : px) - origen;
  const rango = m.escala.max - m.escala.min;
  const k = (m.horizontal ? m.w : m.h) / rango;
  const valorPuntero = m.horizontal ? m.escala.min + (px - m.x) / k : m.escala.max - (py - m.y) / k;
  const margen = 2 / k; // las barras muy bajas también se pueden tocar
  const toca = (desde: number, hasta: number) =>
    valorPuntero >= Math.min(desde, hasta) - margen && valorPuntero <= Math.max(desde, hasta) + margen;

  const barras = [...m.series.keys()].filter((s) => !m.series[s]!.linea);
  const { sep, util, grosor } = medidasBarras(banda, barras.length);
  // Con más datos que píxeles las barras se superponen: basta el eje de valores.
  const denso = banda < 1;
  if (m.apilado) {
    if (!denso && Math.abs(a - banda * (i + 0.5)) > grosorApilada(banda) / 2) return;
    let pos = 0;
    let neg = 0;
    for (const s of barras) {
      const valor = m.series[s]!.valores[i]!;
      if (!valor) continue;
      const previo = valor > 0 ? pos : neg;
      if (valor > 0) pos += valor;
      else neg += valor;
      // Sin margen: cada segmento linda con el siguiente.
      if (valorPuntero >= Math.min(previo, previo + valor) && valorPuntero <= Math.max(previo, previo + valor)) return s;
    }
    return;
  }
  // De la última a la primera: la que se dibuja encima gana.
  for (let p = barras.length - 1; p >= 0; p--) {
    const s = barras[p]!;
    const valor = m.series[s]!.valores[i]!;
    const inicio = banda * i + (banda - util) / 2 + p * (grosor + sep);
    if (valor && (denso || (a >= inicio && a <= inicio + grosor)) && toca(0, valor)) return s;
  }
}

function puntoDeSerie(m: Modelo, i: number, px: number, py: number, alcance: number, soloLineas: boolean) {
  const k = m.h / (m.escala.max - m.escala.min);
  const x = m.x + (m.continuo ? m.w * fraccionX(m.continuo, m.continuo.valores[i]!) : (m.w * (i + 0.5)) / m.n);
  let mejor: number | undefined;
  let distancia = alcance;
  m.series.forEach((s, j) => {
    const v = s.valores[i]!;
    if (Number.isNaN(v) || (soloLineas && !s.linea)) return;
    const d = Math.hypot(x - px, m.y + (m.escala.max - v) * k - py);
    if (d <= distancia) {
      distancia = d;
      mejor = j;
    }
  });
  return mejor;
}

/** Elemento y serie que elige un clic, o undefined fuera de la zona de datos. */
export function clicEn(m: Modelo, px: number, py: number): { i: number; s?: number } | undefined {
  if (!m.porciones) {
    // Los puntos de los bordes sobresalen un poco del área de dibujo.
    const borde = m.tipo === "barras" ? 0 : 6;
    if (px < m.x - borde || px > m.x + m.w + borde || py < m.y - borde || py > m.y + m.h + borde) return;
  }
  const i = indiceEn(m, px, py);
  if (i < 0) return;
  if (m.porciones) return { i };
  if (m.tipo !== "barras") return { i, s: puntoDeSerie(m, i, px, py, Infinity, false) };
  // En un combinado las líneas van encima de las barras.
  return { i, s: puntoDeSerie(m, i, px, py, 8, true) ?? barraEn(m, i, px, py) };
}

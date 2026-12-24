import {
  anchoTexto, cadaEtiqueta, circuloDe, columnaX, crearModelo, etiquetasX, fraccionX, grupoDe, masExtrema,
  recortar, valorTexto, MAX_CATEGORIA,
  type Modelo, type Porcion,
} from "./modelo.ts";
import type { Opciones } from "./tipos.ts";

const ENTIDADES: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};
const escapar = (t: string): string => t.replace(/[&<>"']/g, (c) => ENTIDADES[c]!);

const r1 = (n: number): number => Math.round(n * 10) / 10;

const TINTA = "var(--chartree-texto,light-dark(#191919,#efefef))";
const TINTA2 = "var(--chartree-texto-2,light-dark(#666,#9c9c9c))";
const REJILLA = "var(--chartree-rejilla,light-dark(#e7e7e7,#303030))";
const EJE = "var(--chartree-eje,light-dark(#c2c2c2,#474747))";

/** Píxel del cero y píxeles por unidad en el eje de valores (negativo en vertical: y crece hacia abajo). */
function ejeValor(m: Modelo): [cero: number, k: number] {
  const rango = m.escala.max - m.escala.min;
  if (m.horizontal) return [m.x - m.escala.min * (m.w / rango), m.w / rango];
  const k = m.h / rango;
  return [m.y + m.escala.max * k, -k];
}

/**
 * Una barra entre `a` y `a2` (eje de categorías), desde `base` hasta `fin` (eje de valores).
 * Solo se redondea el extremo `fin`.
 */
function barra(
  horizontal: boolean, a: number, a2: number, grosor: number, base: number, fin: number, redondeada = true,
): string {
  const r = !redondeada || grosor < 6 ? 0 : r1(Math.min(4, grosor / 2, Math.abs(base - fin)));
  const curva = r1(fin + (base > fin ? r : -r));
  if (horizontal)
    return r
      ? `M${base} ${a}H${curva}Q${fin} ${a} ${fin} ${r1(a + r)}V${r1(a2 - r)}Q${fin} ${a2} ${curva} ${a2}H${base}z`
      : `M${base} ${a}H${fin}V${a2}H${base}z`;
  return r
    ? `M${a} ${base}V${curva}Q${a} ${fin} ${r1(a + r)} ${fin}H${r1(a2 - r)}Q${a2} ${fin} ${a2} ${curva}V${base}z`
    : `M${a} ${base}V${fin}H${a2}V${base}z`;
}

const ejeCategoria = ({ horizontal, x, y, w, h, n }: Modelo) =>
  horizontal ? ([h, y, h / n] as const) : ([w, x, w / n] as const);

/** Todas las barras de una serie en un solo trazado: un nodo, haya 10 o 100.000. */
function trazarBarras(m: Modelo, s: number): string {
  const { valores } = m.series[s]!;
  const total = m.series.length;
  const [largo, origen, banda] = ejeCategoria(m);
  const [cero, k] = ejeValor(m);
  let d = "";

  if (banda < 1) {
    // Más datos que píxeles: cada píxel dibuja la unión de sus barras, que es
    // lo que se vería al superponerlas todas.
    const pixeles = Math.floor(largo);
    for (let c = 0; c < pixeles; c++) {
      const [desde, hasta] = grupoDe(m.n, pixeles, c);
      let min = 0;
      let max = 0;
      for (let i = desde; i < hasta; i++) {
        const v = valores[i]!;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (min === max) continue;
      d += m.horizontal
        ? `M${r1(cero + min * k)} ${r1(origen + c)}H${r1(cero + max * k)}v1H${r1(cero + min * k)}z`
        : `M${r1(origen + c)} ${r1(cero + max * k)}h1V${r1(cero + min * k)}h-1z`;
    }
    return d;
  }

  const sep = banda / total >= 6 ? 2 : 0;
  const util = Math.min(banda * (banda >= 4 ? 0.8 : 1), total * 24 + (total - 1) * sep);
  const w = (util - (total - 1) * sep) / total;
  for (let i = 0; i < m.n; i++) {
    const v = valores[i]!;
    if (!v) continue; // cero o sin dato
    const a = r1(origen + banda * i + (banda - util) / 2 + s * (w + sep));
    d += barra(m.horizontal, a, r1(a + w), w, r1(cero), r1(cero + v * k));
  }
  return d;
}

/** Barras apiladas: un trazado por serie y una sola barra por categoría. */
function trazarApiladas(m: Modelo): string[] {
  const [largo, origen, banda] = ejeCategoria(m);
  const denso = banda < 1;
  const grosor = denso ? 1 : Math.min(banda * (banda >= 4 ? 0.8 : 1), 24);
  const [cero, k] = ejeValor(m);
  const trazos = m.series.map(() => "");

  for (let c = 0, cantidad = denso ? Math.floor(largo) : m.n; c < cantidad; c++) {
    // Denso: una categoría entera por píxel, la misma para todas las series.
    const i = denso ? masExtrema(m, ...grupoDe(m.n, cantidad, c)) : c;
    const a = r1(denso ? origen + c : origen + banda * i + (banda - grosor) / 2);
    let ultimaPos = -1;
    let ultimaNeg = -1;
    m.series.forEach(({ valores }, s) => {
      if (valores[i]! > 0) ultimaPos = s;
      else if (valores[i]! < 0) ultimaNeg = s;
    });
    let pos = 0;
    let neg = 0;
    m.series.forEach(({ valores }, s) => {
      const v = valores[i]!;
      if (!v) return; // cero o sin dato
      const previo = v > 0 ? pos : neg;
      const suma = Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, previo + v));
      if (v > 0) pos = suma;
      else neg = suma;
      let base = r1(cero + previo * k);
      const fin = r1(cero + suma * k);
      // La separación se recorta del lado interno: la pila termina justo en su total.
      if (previo && Math.abs(fin - base) > 4) base = r1(base + (fin > base ? 2 : -2));
      trazos[s] += barra(m.horizontal, a, r1(a + grosor), grosor, base, fin, s === (v > 0 ? ultimaPos : ultimaNeg));
    });
  }
  return trazos;
}

const xDe = (m: Modelo, i: number): number =>
  r1(m.x + (m.continuo ? m.w * fraccionX(m.continuo, m.continuo.valores[i]!) : (m.w * (i + 0.5)) / m.n));
const yDe = (m: Modelo, v: number): number =>
  r1(m.y + ((m.escala.max - v) * m.h) / (m.escala.max - m.escala.min));

/** Línea, relleno y puntos de una serie. Un dato ausente corta la línea. */
function trazarLinea(m: Modelo, s: number): { linea: string; relleno: string; puntos: string } {
  const { valores } = m.series[s]!;
  const base = yDe(m, 0);
  const conPuntos = m.w / m.n >= 40;
  let linea = "";
  let relleno = "";
  let puntos = "";
  let tramo = "";
  let inicio = 0;
  let cantidad = 0;

  const punto = (i: number) => {
    const x = xDe(m, i);
    const y = yDe(m, valores[i]!);
    if (!cantidad++) inicio = x;
    tramo += `${tramo ? "L" : "M"}${x} ${y}`;
    if (conPuntos) puntos += `M${x} ${y}h0`;
  };
  const cortar = () => {
    if (cantidad > 1) {
      linea += tramo;
      relleno += `${tramo}V${base}H${inicio}z`;
    } else if (cantidad && !conPuntos) puntos += tramo + "h0"; // un dato aislado no forma línea
    tramo = "";
    cantidad = 0;
  };

  const columnas = Math.floor(m.w);
  if (m.n <= columnas * 4) {
    for (let i = 0; i < m.n; i++) Number.isNaN(valores[i]!) ? cortar() : punto(i);
  } else {
    // Por columna de píxeles bastan el primero, el mínimo, el máximo y el último.
    const columna = (desde: number, hasta: number) => {
      let a = -1;
      let b = -1;
      let min = -1;
      let max = -1;
      for (let i = desde; i < hasta; i++) {
        const v = valores[i]!;
        if (Number.isNaN(v)) continue;
        if (a < 0) a = min = max = i;
        b = i;
        if (v < valores[min]!) min = i;
        if (v > valores[max]!) max = i;
      }
      if (a < 0) cortar();
      else for (const i of new Set([a, Math.min(min, max), Math.max(min, max), b])) punto(i);
    };
    const e = m.continuo;
    if (e)
      // Con X irregular, cada columna tiene las filas que de verdad caen en ella.
      for (let i = 0, j = 1; i < m.n; i = j++) {
        const c = columnaX(e, m.w, i);
        while (j < m.n && columnaX(e, m.w, j) === c) j++;
        columna(i, j);
      }
    else
      for (let c = 0; c < columnas; c++) columna(...grupoDe(m.n, columnas, c));
  }
  cortar();
  return { linea, relleno, puntos };
}

/** Todos los puntos de una serie en un solo trazado. */
function trazarPuntos(m: Modelo, s: number): string {
  const { valores } = m.series[s]!;
  // Con muchos puntos, los que caen en la misma celda de 3px se ven iguales: basta uno.
  const vistos = m.n > 5000 ? new Set<string>() : undefined;
  let d = "";
  for (let i = 0; i < m.n; i++) {
    const v = valores[i]!;
    if (Number.isNaN(v)) continue;
    const x = xDe(m, i);
    const y = yDe(m, v);
    if (vistos) {
      const celda = `${Math.floor(x / 3)} ${Math.floor(y / 3)}`;
      if (vistos.has(celda)) continue;
      vistos.add(celda);
    }
    d += `M${x} ${y}h0`;
  }
  return d;
}

function trazarPorcion(m: Modelo, p: Porcion): string {
  const { cx, cy, radio, hueco } = circuloDe(m);
  const en = (r: number, a: number) => `${r1(cx + r * Math.sin(a))} ${r1(cy - r * Math.cos(a))}`;
  if (m.porciones!.length === 1) {
    // Un arco de 360° no se dibuja: se parte en dos mitades.
    const aro = (r: number, giro: number) =>
      `M${en(r, 0)}A${r1(r)} ${r1(r)} 0 1 ${giro} ${en(r, Math.PI)}A${r1(r)} ${r1(r)} 0 1 ${giro} ${en(r, 0)}z`;
    return aro(radio, 1) + (hueco ? aro(hueco, 0) : "");
  }
  const angulo = p.hasta - p.desde;
  // Separación de 2px entre vecinas, sin comerse las porciones diminutas.
  const margen = (r: number) => Math.min(1 / r, angulo / 4);
  const arco = (r: number, a: number, b: number, giro: number) =>
    `A${r1(r)} ${r1(r)} 0 ${Math.abs(b - a) > Math.PI ? 1 : 0} ${giro} ${en(r, b)}`;
  const a = p.desde + margen(radio);
  const b = p.hasta - margen(radio);
  const inicio = `M${en(radio, a)}${arco(radio, a, b, 1)}`;
  if (!hueco) return `${inicio}L${en(1 / Math.max(0.5, Math.sin(Math.min(angulo, Math.PI) / 2)), (p.desde + p.hasta) / 2)}z`;
  const c = p.hasta - margen(hueco);
  const d = p.desde + margen(hueco);
  return `${inicio}L${en(hueco, c)}${arco(hueco, c, d, 0)}z`;
}

/** Marca del elemento activo: banda en barras, guía con puntos en líneas, tinte en porciones. */
export function resaltar(m: Modelo, i: number): string {
  if (m.porciones) return `<path d="${trazarPorcion(m, m.porciones[i]!)}" fill="CanvasText" fill-opacity=".18"/>`;
  const banda = m.w / m.n;
  if (m.horizontal) {
    const alto = m.h / m.n;
    return `<path d="M${m.x} ${r1(m.y + alto * i)}h${r1(m.w)}v${r1(Math.max(1, alto))}H${m.x}z" fill="CanvasText" fill-opacity=".08"/>`;
  }
  if (m.tipo === "barras")
    return `<path d="M${r1(m.x + banda * i)} ${m.y}h${r1(Math.max(1, banda))}v${m.h}H${r1(m.x + banda * i)}z" fill="CanvasText" fill-opacity=".08"/>`;
  let o = m.tipo === "dispersion" ? "" : `<path d="M${xDe(m, i)} ${m.y}v${m.h}" stroke="${EJE}"/>`;
  for (const s of m.series) {
    const v = s.valores[i]!;
    if (!Number.isNaN(v))
      o += `<circle cx="${xDe(m, i)}" cy="${yDe(m, v)}" r="5" fill="${escapar(s.color)}" stroke="Canvas" stroke-width="2"/>`;
  }
  return o;
}

/**
 * Zona [izquierda, derecha, arriba] junto a la que se coloca el globo. En horizontal se
 * añade `abajo`: el globo va debajo o encima de la banda, centrado donde acaban las barras.
 */
export function anclaDe(m: Modelo, i: number): [number, number, number, number?] {
  if (m.horizontal) {
    const [cero, k] = ejeValor(m);
    let fin = 0;
    for (const s of m.series) {
      const v = s.valores[i]!;
      if (v > 0) fin = m.apilado ? fin + v : Math.max(fin, v);
    }
    const x = cero + fin * k;
    const banda = m.h / m.n;
    return [x, x, m.y + banda * i, m.y + banda * (i + 1)];
  }
  if (m.porciones) {
    const { cx, cy, radio, hueco } = circuloDe(m);
    const { desde, hasta } = m.porciones[i]!;
    const r = (radio + hueco) / 2;
    const a = (desde + hasta) / 2;
    const x = cx + r * Math.sin(a);
    return [x, x, cy - r * Math.cos(a)];
  }
  const banda = m.w / m.n;
  if (m.tipo === "barras") return [m.x + banda * i, m.x + banda * (i + 1), m.y];
  let arriba = m.y;
  if (m.tipo === "dispersion") {
    // Junto al punto más alto de la fila.
    const ys = m.series.map((s) => s.valores[i]!).filter((v) => !Number.isNaN(v));
    if (ys.length) arriba = yDe(m, Math.max(...ys));
  }
  return [xDe(m, i), xDe(m, i), arriba];
}

const NOMBRES = {
  barras: "Gráfico de barras", lineas: "Gráfico de líneas", area: "Gráfico de área",
  circular: "Gráfico circular", dona: "Gráfico de dona", dispersion: "Gráfico de dispersión",
} as const;

function resumir(m: Modelo): string {
  if (m.porciones)
    return [
      m.titulo || NOMBRES[m.tipo],
      ...m.porciones.map(
        (p) => `${p.nombre}: ${m.formato(p.valor)}, ${m.porcentaje((p.hasta - p.desde) / (2 * Math.PI))}`,
      ),
    ].join(". ") + ".";
  // En dispersión cada dato presente es un punto; en el resto de ejes continuos, cada fila.
  const cuantos = m.tipo === "dispersion"
    ? m.series.reduce((t, s) => t + s.valores.reduce((c, v) => c + (Number.isNaN(v) ? 0 : 1), 0), 0)
    : m.n;
  const unidad = m.continuo ? (cuantos === 1 ? "punto" : "puntos") : cuantos === 1 ? "categoría" : "categorías";
  const partes = [m.titulo || NOMBRES[m.tipo], `${cuantos} ${unidad}`];
  for (const s of m.series) {
    let a = -1;
    let b = -1;
    for (let i = 0; i < m.n; i++) {
      const v = s.valores[i]!;
      if (Number.isNaN(v)) continue;
      if (a < 0 || v > s.valores[a]!) a = i;
      if (b < 0 || v < s.valores[b]!) b = i;
    }
    partes.push(
      a < 0
        ? `${s.nombre}: sin datos`
        : `${s.nombre}: máximo ${m.formato(s.valores[a]!)} en ${m.categoria(a)}, mínimo ${m.formato(s.valores[b]!)} en ${m.categoria(b)}`,
    );
  }
  return partes.join(". ") + ".";
}

/** Rejilla vertical con las marcas de valor debajo. */
function ejeHorizontal(m: Modelo): string {
  const [cero, k] = ejeValor(m);
  let o = "";
  let libre = -Infinity;
  for (const v of m.escala.marcas) {
    const x = r1(cero + v * k);
    o += `<path d="M${x} ${m.y}v${m.h}" stroke="${v ? REJILLA : EJE}"/>`;
    const t = m.formatoEje(v);
    const medio = anchoTexto(t) / 2;
    const centro = Math.min(m.ancho - medio, Math.max(medio, x));
    if (centro - medio < libre) continue; // en anchos mínimos, antes se omite que se solapa
    libre = centro + medio + 4;
    o += `<text x="${r1(centro)}" y="${m.alto - 8}" text-anchor="middle">${escapar(t)}</text>`;
  }
  return o;
}

/** Nombres de categoría a la izquierda, alineados a la derecha. */
function etiquetasIzquierda(m: Modelo): string {
  const banda = m.h / m.n;
  const max = Math.min(MAX_CATEGORIA, Math.floor((m.x - 8) / anchoTexto("0")));
  let o = "";
  for (let i = 0, cada = cadaEtiqueta(m); i < m.n; i += cada)
    o += `<text x="${m.x - 8}" y="${r1(m.y + banda * (i + 0.5) + 4)}" text-anchor="end">${escapar(recortar(m.categoria(i), max))}</text>`;
  return o;
}

export function dibujar(m: Modelo, descripcion?: string): string {
  const k = m.h / (m.escala.max - m.escala.min);
  let o =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.ancho} ${m.alto}" width="100%" role="img" ` +
    `aria-label="${escapar(descripcion ?? resumir(m))}" font-family="system-ui,sans-serif" font-size="12" fill="${TINTA2}">`;
  if (m.titulo)
    o += `<text y="15" font-size="15" font-weight="600" fill="${TINTA}">${escapar(recortar(m.titulo, Math.floor(m.ancho / 8.5)))}</text>`;
  for (const l of m.leyenda)
    o += `<rect x="${r1(l.x)}" y="${l.y}" width="10" height="10" rx="2" fill="${escapar(l.color)}"/><text x="${r1(l.x + 16)}" y="${l.y + 9}">${escapar(l.texto)}</text>`;

  if (!m.items)
    return o + `<text x="${r1(m.x + m.w / 2)}" y="${r1(m.y + m.h / 2)}" text-anchor="middle">Sin datos</text></svg>`;

  if (m.porciones) {
    for (const p of m.porciones) o += `<path fill="${escapar(p.color)}" d="${trazarPorcion(m, p)}"/>`;
    const { cx, cy, hueco } = circuloDe(m);
    const total = m.formato(Number(m.porciones.reduce((t, p) => t + p.valor, 0).toPrecision(12)));
    if (hueco > 28 && total.length * 11.5 < hueco * 1.8)
      o +=
        `<text x="${r1(cx)}" y="${r1(cy + 3)}" text-anchor="middle" font-size="20" font-weight="600" fill="${TINTA}">${escapar(total)}</text>` +
        `<text x="${r1(cx)}" y="${r1(cy + 20)}" text-anchor="middle">Total</text>`;
    return o + "</svg>";
  }

  if (m.horizontal) o += ejeHorizontal(m);
  else for (const v of m.escala.marcas) {
    const y = r1(m.y + (m.escala.max - v) * k);
    o +=
      `<path d="M${m.x} ${y}H${r1(m.x + m.w)}" stroke="${v ? REJILLA : EJE}"/>` +
      `<text x="${m.x - 8}" y="${r1(y + 4)}" text-anchor="end">${escapar(m.formatoEje(v))}</text>`;
  }
  if (m.tipo === "dispersion")
    for (const { valor } of m.continuo!.marcas) {
      const x = r1(m.x + m.w * fraccionX(m.continuo!, valor));
      o += `<path d="M${x} ${m.y}v${m.h}" stroke="${REJILLA}"/>`;
    }

  const apiladas = m.apilado ? trazarApiladas(m) : undefined;
  m.series.forEach((s, i) => {
    const color = escapar(s.color);
    if (m.tipo === "barras") {
      o += `<path fill="${color}" d="${apiladas?.[i] ?? trazarBarras(m, i)}"/>`;
      return;
    }
    if (m.tipo === "dispersion") {
      o += `<path fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" d="${trazarPuntos(m, i)}"/>`;
      return;
    }
    const { linea, relleno, puntos } = trazarLinea(m, i);
    if (m.tipo === "area") o += `<path fill="${color}" fill-opacity=".12" d="${relleno}"/>`;
    o += `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="2" d="${linea}"/>`;
    if (puntos) o += `<path stroke-width="8" d="${puntos}"/>`;
    o += "</g>";
  });

  if (m.horizontal) return o + etiquetasIzquierda(m) + "</svg>";

  if (m.continuo) {
    for (const { centro, texto } of etiquetasX(m.continuo, m.x, m.w, m.ancho))
      o += `<text x="${r1(centro)}" y="${m.alto - 8}" text-anchor="middle">${escapar(texto)}</text>`;
    return o + "</svg>";
  }

  const banda = m.w / m.n;
  let largo = 1;
  for (let i = 0; i < m.n && largo < MAX_CATEGORIA; i++) largo = Math.max(largo, m.categoria(i).length);
  const cada = Math.ceil((anchoTexto("0".repeat(Math.min(MAX_CATEGORIA, largo))) + 10) / banda);
  for (let i = 0; i < m.n; i += cada) {
    const t = recortar(m.categoria(i), MAX_CATEGORIA);
    const medio = anchoTexto(t) / 2;
    const x = Math.min(m.ancho - medio, Math.max(medio, m.x + banda * (i + 0.5)));
    o += `<text x="${r1(x)}" y="${m.alto - 8}" text-anchor="middle">${escapar(t)}</text>`;
  }
  return o + "</svg>";
}

/** Genera el SVG como texto. No usa el DOM: sirve en servidor. */
export const generarSVG = <T extends object>(op: Opciones<T>): string =>
  dibujar(crearModelo(op), op.descripcion);

const MAX_FILAS = 1000;

export function tablaDe(m: Modelo, campoX: string): string {
  const filas = Math.min(m.n, MAX_FILAS);
  const nota = m.n > filas ? ` (primeras ${filas} de ${m.n} filas)` : "";
  let o = `<table><caption>${escapar((m.titulo || "Datos") + nota)}</caption><thead><tr><th scope="col">${escapar(campoX)}</th>`;
  for (const s of m.series) o += `<th scope="col">${escapar(s.nombre)}</th>`;
  o += "</tr></thead><tbody>";
  for (let i = 0; i < filas; i++) {
    o += `<tr><th scope="row">${escapar(m.categoria(i))}</th>`;
    for (const s of m.series) o += `<td>${escapar(valorTexto(m, s.valores[i]!))}</td>`;
    o += "</tr>";
  }
  return o + "</tbody></table>";
}

/** Genera la tabla HTML equivalente al gráfico (máximo 1000 filas). */
export const generarTabla = <T extends object>(op: Opciones<T>): string =>
  tablaDe(crearModelo(op), op.x);

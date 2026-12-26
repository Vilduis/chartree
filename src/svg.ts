import {
  anchoTexto, cadaEtiqueta, circuloDe, columnaX, crearModelo, etiquetasX, fraccionX, grupoDe, masExtrema,
  grosorApilada, medidasBarras, recortar, tinta, valorTexto, MAX_CATEGORIA,
  type Modelo, type Porcion,
} from "./modelo.ts";
import type { Opciones } from "./tipos.ts";

export const FUENTE = "system-ui,sans-serif";

const ENTIDADES: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};
const escapar = (t: string): string => t.replace(/[&<>"']/g, (c) => ENTIDADES[c]!);

const r1 = (n: number): number => Math.round(n * 10) / 10;

/** Colores que no son de los datos, listos para un atributo. Los del tema ganan a las variables CSS. */
const tintasDe = ({ tema, fijo }: Modelo) => ({
  texto: escapar(tema.texto || tinta(fijo, "texto", "#191919", "#efefef")),
  texto2: escapar(tema.texto2 || tinta(fijo, "texto-2", "#666", "#9c9c9c")),
  rejilla: escapar(tema.rejilla || tinta(fijo, "rejilla", "#e7e7e7", "#303030")),
  eje: escapar(tema.eje || tinta(fijo, "eje", "#c2c2c2", "#474747")),
});

/** Píxel del cero y píxeles por unidad (negativo en vertical: y crece hacia abajo). */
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

/**
 * Todas las barras de una serie en un solo trazado, haya 10 o 100.000.
 * `lugar` es su posición entre las `total` series de barras.
 */
function trazarBarras(m: Modelo, s: number, lugar: number, total: number): string {
  const { valores } = m.series[s]!;
  const [largo, origen, banda] = ejeCategoria(m);
  const [cero, k] = ejeValor(m);
  let d = "";

  if (banda < 1) {
    // Más datos que píxeles: cada píxel dibuja la unión de sus barras.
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

  const { sep, util, grosor: w } = medidasBarras(banda, total);
  for (let i = 0; i < m.n; i++) {
    const v = valores[i]!;
    if (!v) continue; // cero o sin dato
    const a = r1(origen + banda * i + (banda - util) / 2 + lugar * (w + sep));
    d += barra(m.horizontal, a, r1(a + w), w, r1(cero), r1(cero + v * k));
  }
  return d;
}

/** Barras apiladas: un trazado por serie. */
function trazarApiladas(m: Modelo): string[] {
  const [largo, origen, banda] = ejeCategoria(m);
  const denso = banda < 1;
  const grosor = grosorApilada(banda);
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
  // Con muchos puntos basta uno por celda de 3px: los demás no se distinguen.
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
    return `<path d="M${r1(m.x + banda * i)} ${m.y}h${r1(Math.max(1, banda))}v${m.h}H${r1(m.x + banda * i)}z" fill="CanvasText" fill-opacity=".08"/>` + circulos(m, i, m.series.filter((s) => s.linea));
  const guia = m.tipo === "dispersion" ? "" : `<path d="M${xDe(m, i)} ${m.y}v${m.h}" stroke="${tintasDe(m).eje}"/>`;
  return guia + circulos(m, i, m.series);
}

function circulos(m: Modelo, i: number, series: Modelo["series"]): string {
  let o = "";
  for (const s of series) {
    const v = s.valores[i]!;
    if (!Number.isNaN(v))
      o += `<circle cx="${xDe(m, i)}" cy="${yDe(m, v)}" r="5" fill="${escapar(s.color)}" stroke="Canvas" stroke-width="2"/>`;
  }
  return o;
}

/** Zona junto a la que se coloca el globo: [izquierda, derecha, arriba] y, en horizontal, abajo. */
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
  const nombre = m.series.some((s) => s.linea) ? "Gráfico de barras y líneas" : NOMBRES[m.tipo];
  const partes = [m.titulo || nombre, `${cuantos} ${unidad}`];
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
  for (const r of m.referencias)
    partes.push(`Referencia${r.texto && ` ${r.texto}`}: ${m.formato(r.valor)}`);
  return partes.join(". ") + ".";
}

/** Rejilla vertical con las marcas de valor debajo. */
function ejeHorizontal(m: Modelo): string {
  const { rejilla, eje } = tintasDe(m);
  const [cero, k] = ejeValor(m);
  let o = "";
  let libre = -Infinity;
  for (const v of m.escala.marcas) {
    const x = r1(cero + v * k);
    o += `<path d="M${x} ${m.y}v${m.h}" stroke="${v ? rejilla : eje}"/>`;
    const t = m.formatoEje(v);
    const medio = anchoTexto(t) / 2;
    const centro = Math.min(m.ancho - medio, Math.max(medio, x));
    if (centro - medio < libre) continue; // en anchos mínimos, antes se omite que se solapa
    libre = centro + medio + 4;
    o += `<text x="${r1(centro)}" y="${m.alto - 8}" text-anchor="middle">${escapar(t)}</text>`;
  }
  return o;
}

function etiquetasIzquierda(m: Modelo): string {
  const banda = m.h / m.n;
  const max = Math.min(m.largoEtiqueta, Math.floor((m.x - 8) / anchoTexto("0")));
  let o = "";
  for (let i = 0, cada = cadaEtiqueta(m); i < m.n; i += cada)
    o += `<text x="${m.x - 8}" y="${r1(m.y + banda * (i + 0.5) + 4)}" text-anchor="end">${escapar(recortar(m.categoria(i), max))}</text>`;
  return o;
}

interface Caja {
  x: number;
  y: number;
  ancho: number;
  ancla: "start" | "middle" | "end";
}

const ALTO_ROTULO = 14;

/** Líneas discontinuas de las referencias y sus textos, sin solaparlos ni salir del SVG. */
function trazarReferencias(m: Modelo): string {
  const { texto2 } = tintasDe(m);
  const [cero, k] = ejeValor(m);
  const h = m.horizontal;
  const posiciones = m.referencias.map((r) => r1(cero + r.valor * k));
  const colores = m.referencias.map((r) => (r.color ? escapar(r.color) : texto2));
  let o = "";
  posiciones.forEach((p, i) => {
    o += `<path d="${h ? `M${p} ${m.y}v${m.h}` : `M${m.x} ${p}H${r1(m.x + m.w)}`}" fill="none" stroke="${colores[i]}" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  });
  const fondo = m.fijo === undefined ? "Canvas" : m.fijo ? "#121212" : "#fff";
  const arriba = Math.max(0, m.y - 16);
  const abajo = m.y + m.h;
  const puestas: Caja[] = [];
  m.referencias.forEach(({ texto }, i) => {
    if (!texto) return;
    const p = posiciones[i]!;
    // Sitio a lo ancho: toda el área o, junto a una línea vertical, el lado más amplio.
    const libre = h ? Math.max(p - m.x, m.ancho - p) - 3 : m.w;
    const t = recortar(texto, Math.floor((libre - 6) / anchoTexto("0")));
    const ancho = anchoTexto(t) + 6;
    const cajas: Caja[] = [];
    if (h) {
      // Primero sobre el área, donde no tapa barras; después, bajando dentro de ella.
      for (let y = m.y - 13; y + ALTO_ROTULO <= abajo; y += y < m.y ? 14 : 16)
        cajas.push({ x: p + 3, y, ancho, ancla: "start" }, { x: p - 3 - ancho, y, ancho, ancla: "end" });
    } else
      for (const [x, ancla] of [[m.x + m.w - ancho, "end"], [m.x, "start"], [m.x + (m.w - ancho) / 2, "middle"]] as const)
        for (const y of [p - 15, p + 3]) cajas.push({ x, y, ancho, ancla });

    const caben = cajas.filter((c) =>
      c.y >= arriba && c.y + ALTO_ROTULO <= abajo && c.x >= (h ? m.x : 0) && c.x + c.ancho <= m.ancho &&
      !puestas.some((q) =>
        c.x < q.x + q.ancho + 2 && q.x < c.x + c.ancho + 2 && c.y < q.y + ALTO_ROTULO && q.y < c.y + ALTO_ROTULO));
    const cruza = (c: Caja) => posiciones.some(
      (q, j) => j !== i && (h ? q > c.x && q < c.x + c.ancho : q > c.y && q < c.y + ALTO_ROTULO));
    // Mejor donde no tape otra línea; si no cabe en ningún sitio, se omite el texto y queda la línea.
    const c = caben.find((c) => !cruza(c)) ?? caben[0];
    if (!c) return;
    puestas.push(c);
    // El ancho es aproximado: anclar al lado de la caja deja el texto pegado a su borde.
    const x = r1(c.ancla === "start" ? c.x + 3 : c.ancla === "end" ? c.x + c.ancho - 3 : c.x + c.ancho / 2);
    o +=
      `<text x="${x}" y="${r1(c.y + 11)}" text-anchor="${c.ancla}" fill="${colores[i]}" ` +
      `stroke="${fondo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${escapar(t)}</text>`;
  });
  return o;
}

export function dibujar(m: Modelo, descripcion?: string): string {
  const k = m.h / (m.escala.max - m.escala.min);
  const { texto, texto2, rejilla, eje } = tintasDe(m);
  let o =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.ancho} ${m.alto}" width="100%" role="img" ` +
    `aria-label="${escapar(descripcion ?? resumir(m))}" font-family="${escapar(m.tema.fuente || FUENTE)}" font-size="12" fill="${texto2}"` +
    (m.esquema && ` style="color-scheme:${m.esquema}"`) + ">";
  if (m.titulo)
    o += `<text y="15" font-size="15" font-weight="600" fill="${texto}">${escapar(recortar(m.titulo, Math.floor(m.ancho / 8.5)))}</text>`;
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
        `<text x="${r1(cx)}" y="${r1(cy + 3)}" text-anchor="middle" font-size="20" font-weight="600" fill="${texto}">${escapar(total)}</text>` +
        `<text x="${r1(cx)}" y="${r1(cy + 20)}" text-anchor="middle">Total</text>`;
    return o + "</svg>";
  }

  if (m.horizontal) o += ejeHorizontal(m);
  else for (const v of m.escala.marcas) {
    const y = r1(m.y + (m.escala.max - v) * k);
    o +=
      `<path d="M${m.x} ${y}H${r1(m.x + m.w)}" stroke="${v ? rejilla : eje}"/>` +
      `<text x="${m.x - 8}" y="${r1(y + 4)}" text-anchor="end">${escapar(m.formatoEje(v))}</text>`;
  }
  if (m.tipo === "dispersion")
    for (const { valor } of m.continuo!.marcas) {
      const x = r1(m.x + m.w * fraccionX(m.continuo!, valor));
      o += `<path d="M${x} ${m.y}v${m.h}" stroke="${rejilla}"/>`;
    }

  const apiladas = m.apilado ? trazarApiladas(m) : undefined;
  const barras = m.series.filter((s) => !s.linea);
  // En un combinado, las líneas se dibujan después para quedar encima.
  const orden = [...m.series].sort((a, b) => Number(a.linea) - Number(b.linea));
  orden.forEach((s) => {
    const i = m.series.indexOf(s);
    const color = escapar(s.color);
    if (m.tipo === "barras" && !s.linea) {
      o += `<path fill="${color}" d="${apiladas?.[i] ?? trazarBarras(m, i, barras.indexOf(s), barras.length)}"/>`;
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

  if (m.referencias.length) o += trazarReferencias(m);

  if (m.horizontal) return o + etiquetasIzquierda(m) + "</svg>";

  if (m.continuo) {
    for (const { centro, texto } of etiquetasX(m.continuo, m.x, m.w, m.ancho))
      o += `<text x="${r1(centro)}" y="${m.alto - 8}" text-anchor="middle">${escapar(texto)}</text>`;
    return o + "</svg>";
  }

  const banda = m.w / m.n;
  const max = Math.min(m.largoEtiqueta, Math.floor(m.ancho / anchoTexto("0")));
  let largo = 1;
  for (let i = 0; i < m.n && largo < max; i++) largo = Math.max(largo, m.categoria(i).length);
  const mayor = anchoTexto("0".repeat(Math.min(max, largo)));
  // Centrada en su categoría, pero sin salirse del SVG.
  const centro = (i: number, medio: number) =>
    Math.min(m.ancho - medio, Math.max(medio, m.x + banda * (i + 0.5)));
  let cada = Math.ceil((mayor + 10) / banda);
  if (max > MAX_CATEGORIA) {
    // Las etiquetas largas de los extremos se corren hacia dentro y podrían pisar a su vecina.
    const libre = (a: number, b: number) => centro(b, mayor / 2) - centro(a, mayor / 2) >= mayor + 10;
    const ultima = () => Math.floor((m.n - 1) / cada) * cada;
    while (cada < m.n && !(libre(0, cada) && libre(ultima() - cada, ultima()))) cada++;
  }
  for (let i = 0; i < m.n; i += cada) {
    const t = recortar(m.categoria(i), max);
    const x = centro(i, anchoTexto(t) / 2);
    o += `<text x="${r1(x)}" y="${m.alto - 8}" text-anchor="middle">${escapar(t)}</text>`;
  }
  return o + "</svg>";
}

export interface OpcionesSVG {
  /** Colores literales, sin variables CSS ni `light-dark()`: para PDF, correo o editores. */
  coloresFijos?: boolean;
}

/** Genera el SVG como texto. No usa el DOM: sirve en servidor. */
// `number` deja que `lista.map(generarSVG)` siga compilando: `map` pasa el índice como segundo argumento.
export const generarSVG = <T extends object>(op: Opciones<T>, extra?: OpcionesSVG | number): string =>
  dibujar(crearModelo(op, typeof extra === "object" && extra?.coloresFijos === true), op.descripcion);

const MAX_FILAS = 1000;

export function tablaDe(m: Modelo): string {
  const filas = Math.min(m.n, MAX_FILAS);
  const nota = m.n > filas ? ` (primeras ${filas} de ${m.n} filas)` : "";
  let o = `<table><caption>${escapar((m.titulo || "Datos") + nota)}</caption><thead><tr><th scope="col">${escapar(m.nombreX)}</th>`;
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
  tablaDe(crearModelo(op));

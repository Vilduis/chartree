import assert from "node:assert/strict";
import { test } from "node:test";
import { crearEscala } from "../src/escala.ts";
import { generarSVG, generarTabla } from "../src/index.ts";
import { anchoTexto, circuloDe, crearModelo, indiceEn, totalDe } from "../src/modelo.ts";
import type { Opciones } from "../src/tipos.ts";

const base = {
  tipo: "barras" as const,
  datos: [{ mes: "Ene", total: 120 }, { mes: "Feb", total: 180 }],
  x: "mes" as const,
  y: "total" as const,
};
const barras = (svg: string) => [...svg.matchAll(/<path fill="[^"]*" d="([^"]*)"/g)].map((r) => r[1]!);

test("la escala incluye el cero y usa marcas redondas", () => {
  assert.deepEqual(crearEscala(120, 180, 4).marcas, [0, 50, 100, 150, 200]);
  assert.deepEqual(crearEscala(0, 0.3, 3).marcas, [0, 0.1, 0.2, 0.3]);
  assert.deepEqual(crearEscala(-5, 5, 2).marcas, [-5, 0, 5]);
});

test("la escala siempre cubre los datos y tiene pocas marcas", () => {
  for (const [a, b] of [[0, 0], [-3, -1], [0, 1e-9], [0, 1e300], [-1.7e308, 1.7e308], [0, 7]] as const) {
    const e = crearEscala(a, b, 5);
    assert.ok(e.min <= a && e.max >= b, `${a}..${b}`);
    assert.ok(e.marcas.length >= 2 && e.marcas.length <= 8, `${a}..${b}: ${e.marcas.length}`);
  }
});

test("dibuja un solo trazado por serie", () => {
  const svg = generarSVG(base);
  assert.equal(barras(svg).length, 1);
  assert.equal(barras(svg)[0]!.match(/M/g)!.length, 2);
  assert.equal(barras(generarSVG({ ...base, datos: [{ a: 1, b: 2 }], x: "a", y: ["a", "b"] } as Opciones<any>)).length, 2);
});

test("la altura de las barras es proporcional al valor", () => {
  const m = crearModelo(base);
  const d = barras(generarSVG(base))[0]!;
  // Punto superior de cada barra: el destino de la primera curva.
  const cimas = [...d.matchAll(/Q\S+ (\S+) \S+ \S+H/g)].map((r) => Number(r[1]));
  const suelo = m.y + m.h;
  assert.ok(Math.abs((suelo - cimas[0]!) / (suelo - cimas[1]!) - 120 / 180) < 0.01);
});

test("escapa los datos en SVG y tabla", () => {
  const op = { ...base, titulo: `<img src=x onerror=1>"'&`, datos: [{ mes: "<script>", total: 1 }], colores: ['"><b>'] };
  for (const html of [generarSVG(op), generarTabla(op)]) assert.doesNotMatch(html, /<img|<script|<b>/);
});

test("tolera vacíos, ausentes e infinitos sin producir NaN", () => {
  const raros = [null, undefined, "", "abc", NaN, Infinity, 0, "12", -4];
  const op = { ...base, datos: raros.map((total, i) => ({ mes: `m${i}`, total })) };
  assert.doesNotMatch(generarSVG(op), /NaN|Infinity/);
  assert.equal(generarTabla(op).match(/sin dato/g)!.length, 6);
  assert.match(generarSVG({ ...base, datos: [] }), /Sin datos/);
});

test("con 100.000 datos el SVG no crece y conserva los picos", () => {
  const datos = Array.from({ length: 100_000 }, (_, i) => ({ mes: String(i), total: i === 54_321 ? 1000 : 10 }));
  const op = { ...base, datos };
  assert.ok(generarSVG(op).length < 40_000);
  const m = crearModelo(op);
  assert.equal(indiceEn(m, m.x + (54_321 / 100_000) * m.w), 54_321);
});

test("indiceEn cubre todo el ancho y se mantiene en rango", () => {
  const m = crearModelo(base);
  assert.equal(indiceEn(m, -50), 0);
  assert.equal(indiceEn(m, m.x + m.w * 0.49), 0);
  assert.equal(indiceEn(m, m.x + m.w * 0.51), 1);
  assert.equal(indiceEn(m, 9999), 1);
  assert.equal(indiceEn(crearModelo({ ...base, datos: [] }), 100), -1);
});

test("incluye un resumen accesible", () => {
  assert.match(generarSVG(base), /role="img" aria-label="[^"]*máximo 180 en Feb, mínimo 120 en Ene/);
  assert.match(generarSVG({ ...base, descripcion: "Hola" }), /aria-label="Hola"/);
});

test("rechaza opciones inválidas con un mensaje claro", () => {
  assert.throws(() => generarSVG({ ...base, tipo: "burbuja" } as never), /tipo no soportado/);
  assert.throws(() => generarSVG({ ...base, y: [] }), /falta `y`/);
  assert.throws(() => generarSVG({ ...base, y: Array(9).fill("total") }), /máximo 8/);
});

const linea = (svg: string) => svg.match(/<path stroke-width="2" d="([^"]*)"/)![1]!;

test("las líneas no fuerzan el cero; barras y áreas sí", () => {
  const datos = [{ mes: "a", total: 1000 }, { mes: "b", total: 1010 }];
  assert.ok(crearModelo({ ...base, datos, tipo: "lineas" }).escala.min >= 990);
  for (const tipo of ["barras", "area"] as const) assert.equal(crearModelo({ ...base, datos, tipo }).escala.min, 0);
});

test("la escala sin cero no repite marcas en rangos mínimos", () => {
  for (const [a, b] of [[5, 5], [-5, -5], [0, 0], [1e15, 1e15 + 1], [1e6, 1e6 + 1]] as const) {
    const e = crearEscala(a, b, 5, false);
    assert.ok(e.min <= a && e.max >= b && e.max > e.min, `${a}..${b}`);
    assert.equal(new Set(e.marcas).size, e.marcas.length);
  }
  const m = crearModelo({ ...base, tipo: "lineas", datos: [{ mes: "a", total: 1e5 }, { mes: "b", total: 1e5 + 10 }] });
  assert.equal(new Set(m.escala.marcas.map(m.formatoEje)).size, m.escala.marcas.length);
});

test("un dato ausente corta la línea y uno aislado se ve como punto", () => {
  const datos = [1, 2, null, 3, null, 4, 5].map((total, i) => ({ mes: String(i), total }));
  const svg = generarSVG({ ...base, datos, tipo: "area" });
  assert.equal(linea(svg).match(/M/g)!.length, 2);
  assert.equal(svg.match(/stroke-width="8" d="([^"]*)"/)![1]!.match(/h0/g)!.length, 5);
  assert.doesNotMatch(svg, /NaN/);
});

test("100.000 puntos en línea se reducen sin perder extremos", () => {
  const datos = Array.from({ length: 100_000 }, (_, i) => ({ mes: i, total: i === 777 ? 1000 : i === 60_000 ? -1000 : 0 }));
  const op = { ...base, datos, tipo: "lineas" as const };
  const m = crearModelo(op);
  const ys = [...linea(generarSVG(op)).matchAll(/[ML]\S+ ([\d.]+)/g)].map((r) => Number(r[1]));
  assert.ok(ys.length < 4 * m.w);
  assert.equal(Math.min(...ys), m.y);
  assert.equal(Math.max(...ys), m.y + m.h);
});

test("las porciones suman el círculo completo y responden al puntero", () => {
  for (const tipo of ["circular", "dona"] as const) {
    const m = crearModelo({ ...base, tipo, datos: [{ mes: "a", total: 25 }, { mes: "b", total: 75 }, { mes: "c", total: 0 }] });
    assert.equal(m.porciones!.length, 2);
    assert.ok(Math.abs(m.porciones![0]!.hasta - Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(m.porciones![1]!.hasta - 2 * Math.PI) < 1e-9);
    const { cx, cy, radio } = circuloDe(m);
    const r = radio * 0.8;
    assert.equal(indiceEn(m, cx + r * 0.7, cy - r * 0.7), 0);
    assert.equal(indiceEn(m, cx - r, cy), 1);
    assert.equal(indiceEn(m, cx + radio + 5, cy), -1);
    assert.equal(indiceEn(m, cx, cy + 1), tipo === "dona" ? -1 : 1);
  }
});

test("más de 8 porciones se agrupan en Otros sin perder el total", () => {
  const datos = Array.from({ length: 20 }, (_, i) => ({ mes: `c${i}`, total: i + 1 }));
  const { porciones } = crearModelo({ ...base, tipo: "dona", datos });
  assert.equal(porciones!.length, 8);
  assert.equal(porciones![7]!.nombre, "Otros");
  assert.equal(porciones!.reduce((t, p) => t + p.valor, 0), 210);
});

test("circular cubre los casos límite", () => {
  for (const tipo of ["circular", "dona"] as const) {
    const con = (...v: unknown[]) => ({ ...base, tipo, datos: v.map((total, i) => ({ mes: `<${i}>`, total })) }) as Opciones<any>;
    assert.match(generarSVG(con()), /Sin datos/);
    assert.match(generarSVG(con(0, null)), /Sin datos/);
    for (const op of [con(5), con(1, 1e-9), con(1, 2, 3)]) assert.doesNotMatch(generarSVG(op), /NaN|Infinity|<0>/);
    assert.throws(() => generarSVG(con(3, -1)), /negativos/);
    assert.throws(() => generarSVG({ ...con(1), y: ["total", "mes"] }), /un solo campo/);
  }
});

test("con 7 porciones, violeta y azul no quedan juntos", () => {
  const datos = Array.from({ length: 7 }, (_, i) => ({ mes: `c${i}`, total: 1 }));
  const colores = crearModelo({ ...base, tipo: "circular", datos }).porciones!.map((p) => p.color);
  assert.equal(new Set(colores).size, 7);
  assert.match(colores[6]!, /--chartree-6,/);
});

const apilada = (filas: unknown[][], extra: object = {}) =>
  ({
    tipo: "barras", apilado: true, x: "c", y: ["a", "b", "d"],
    datos: filas.map(([a, b, d], i) => ({ c: `c${i}`, a, b, d })), ...extra,
  }) as Opciones<any>;

/** Extremos [base, fin] de cada segmento vertical, en el eje de valores. */
const tramos = (d: string) =>
  d.split("z").filter(Boolean).map((t) => {
    const base = Number(t.match(/^M\S+ ([\d.]+)/)![1]);
    const curva = t.match(/Q\S+ (\S+) /);
    return [base, Number(curva ? curva[1] : t.match(/^M\S+ [\d.]+V([\d.]+)/)![1])] as const;
  });

test("el dominio apilado suma positivos y negativos por separado", () => {
  const filas = [[30, 50, -20], [10, -40, -25], [5, null, 0]];
  const { escala } = crearModelo(apilada(filas));
  assert.ok(escala.max >= 80 && escala.min <= -65);
  const suelto = crearModelo({ ...apilada(filas), apilado: false }).escala;
  assert.ok(suelto.max < 80 && suelto.min > -65);
});

test("los segmentos apilados se encadenan y dejan 2px", () => {
  const op = apilada([[30, 50, 20], [-30, -50, -20]]);
  const m = crearModelo(op);
  const trazos = barras(generarSVG(op));
  assert.equal(trazos.length, 3);
  const [a, b, d] = trazos.map(tramos);
  for (const [i, signo] of [[0, -1], [1, 1]] as const) {
    assert.ok(Math.abs(b![i]![0] - (a![i]![1] + 2 * signo)) < 0.11);
    assert.ok(Math.abs(d![i]![0] - (b![i]![1] + 2 * signo)) < 0.11);
  }
  // La pila termina en su total y solo el segmento externo se redondea.
  const k = m.h / (m.escala.max - m.escala.min);
  assert.ok(Math.abs(d![0]![1] - (m.y + (m.escala.max - 100) * k)) < 0.11);
  assert.deepEqual(trazos.map((t) => t.split("Q").length - 1), [0, 0, 4]);
});

test("cero y ausentes no alteran la pila", () => {
  const trazos = barras(generarSVG(apilada([[30, 0, 20]])));
  const sin = barras(generarSVG(apilada([[30, null, 20]])));
  assert.equal(trazos[1], "");
  assert.deepEqual(trazos, sin);
});

test("el total de una pila no muestra error de coma flotante", () => {
  const m = crearModelo(apilada([[0.1, 0.2, null], [null, null, null]]));
  assert.equal(totalDe(m, 0), 0.3);
  assert.ok(Number.isNaN(totalDe(m, 1)));
});

test("en horizontal las longitudes son proporcionales y la primera va arriba", () => {
  const op = { ...base, horizontal: true };
  const m = crearModelo(op);
  const d = barras(generarSVG(op))[0]!;
  const b = [...d.matchAll(/M([\d.]+) ([\d.]+)H\S+Q(\S+) /g)].map((r) => r.slice(1).map(Number));
  assert.equal(b.length, 2);
  assert.ok(b[0]![1]! < b[1]![1]!);
  assert.ok(Math.abs((b[0]![2]! - b[0]![0]!) / (b[1]![2]! - b[1]![0]!) - 120 / 180) < 0.01);
  assert.ok(Math.abs(b[0]![0]! - m.x) < 0.11);
});

test("el alto horizontal crece con las categorías, con tope, y respeta `alto`", () => {
  const datos = (n: number) => Array.from({ length: n }, (_, i) => ({ mes: `m${i}`, total: i }));
  const alto = (n: number, extra = {}) => crearModelo({ ...base, horizontal: true, datos: datos(n), ...extra }).alto;
  assert.equal(alto(3), 320);
  assert.equal(alto(15), 10 + 15 * 28 + 26);
  assert.equal(alto(1000), 800);
  assert.equal(alto(15, { alto: 200 }), 200);
});

test("en horizontal el margen se limita y las etiquetas de valor no se salen ni solapan", () => {
  const datos = [{ mes: "x".repeat(60), total: -123456.5 }, { mes: "b", total: 987654.25 }];
  for (const ancho of [120, 240, 640]) {
    const op = { ...base, horizontal: true, datos, ancho, formato: (v: number) => `${v} unidades` };
    const m = crearModelo(op);
    assert.ok(m.x <= Math.max(ancho * 0.4, 70));
    const marcas = [...generarSVG(op).matchAll(/<text x="([\d.]+)" y="\d+" text-anchor="middle">([^<]*)</g)];
    let libre = 0;
    for (const [, x, t] of marcas) {
      assert.ok(Number(x) - anchoTexto(t!) / 2 >= libre - 0.1, `${ancho}: ${t}`);
      libre = Number(x) + anchoTexto(t!) / 2;
    }
    assert.ok(libre <= ancho + 0.1);
  }
});

test("indiceEn en horizontal usa la coordenada Y", () => {
  const m = crearModelo({ ...base, horizontal: true });
  assert.equal(indiceEn(m, 9999, -50), 0);
  assert.equal(indiceEn(m, 0, m.y + m.h * 0.49), 0);
  assert.equal(indiceEn(m, 0, m.y + m.h * 0.51), 1);
  assert.equal(indiceEn(m, 0, 9999), 1);
});

test("con 100.000 filas en horizontal se conserva el pico y no se leen todas las categorías", () => {
  let leidas = 0;
  const datos = Array.from({ length: 100_000 }, (_, i) => ({
    get mes() { leidas++; return String(i); },
    total: i === 54_321 ? 1000 : 10,
  }));
  const op = { ...base, datos, horizontal: true };
  const m = crearModelo(op);
  assert.equal(m.alto, 800);
  assert.equal(indiceEn(m, 0, m.y + (54_321 / 100_000) * m.h), 54_321);
  leidas = 0;
  crearModelo(op);
  assert.ok(leidas <= 60, String(leidas));
  assert.ok(generarSVG(op).length < 60_000);
});

test("apilado denso: tamaño acotado y una misma categoría por píxel", () => {
  const filas = Array.from({ length: 100_000 }, (_, i) => (i === 54_321 ? [400, 400, -400] : [10, 20, -5]));
  // Un valor suelto mayor, pero con menor suma que la fila anterior.
  filas[54_322] = [900, 0, 0];
  for (const horizontal of [false, true]) {
    const op = apilada(filas, { horizontal });
    const m = crearModelo(op);
    const svg = generarSVG(op);
    assert.ok(svg.length < 100_000, String(svg.length));
    assert.equal(barras(svg).length, 3);
    const pos = (54_321 / 100_000) * (horizontal ? m.h : m.w);
    assert.equal(indiceEn(m, m.x + pos, m.y + pos), 54_321);
  }
});

test("apiladas y horizontales no producen NaN con vacíos, nulos y ceros", () => {
  for (const horizontal of [false, true])
    for (const apilado of [false, true])
      for (const filas of [[], [[null, undefined, ""]], [[0, 0, 0]], [[null, 0, -1], [2, "abc", Infinity]]]) {
        const op = apilada(filas, { horizontal, apilado });
        assert.doesNotMatch(generarSVG(op), /NaN|Infinity/);
        assert.doesNotMatch(generarTabla(op), /NaN|Infinity/);
      }
});

test("apilado y horizontal solo valen con barras", () => {
  for (const tipo of ["lineas", "area", "circular", "dona"] as const)
    for (const extra of [{ apilado: true }, { horizontal: true }])
      assert.throws(() => generarSVG({ ...base, tipo, ...extra }), /^Error: Chartree: .*solo valen con "barras"/);
  assert.doesNotThrow(() => generarSVG({ ...base, tipo: "lineas", apilado: false, horizontal: false }));
});

test("un ancho o alto no finito usa el valor por defecto", () => {
  for (const malo of [NaN, Infinity]) {
    const op = { ...base, horizontal: true };
    assert.equal(generarSVG({ ...op, ancho: malo, alto: malo }), generarSVG(op));
  }
});

test("una fila null o undefined es un dato ausente en ejes de categoría", () => {
  const datos = [{ mes: "Ene", total: 120 }, null, { mes: "Mar", total: 180 }, undefined, { mes: "May", total: 60 }];
  const variantes = [
    { tipo: "barras" }, { tipo: "barras", apilado: true }, { tipo: "barras", horizontal: true },
    { tipo: "lineas" }, { tipo: "area" }, { tipo: "circular" }, { tipo: "dona" },
  ];
  for (const variante of variantes) {
    const op = { ...base, datos, ...variante } as Opciones<any>;
    assert.doesNotThrow(() => generarSVG(op), JSON.stringify(variante));
    const tabla = generarTabla(op);
    assert.equal(tabla.match(/<th scope="row"><\/th><td>sin dato<\/td>/g)!.length, 2);
    const m = crearModelo(op);
    assert.deepEqual([...m.series[0]!.valores], [120, NaN, 180, NaN, 60]);
    assert.deepEqual([0, 1, 2, 3, 4].map(m.categoria), ["Ene", "", "Mar", "", "May"]);
  }
});

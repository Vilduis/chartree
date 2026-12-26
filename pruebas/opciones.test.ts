import assert from "node:assert/strict";
import { test } from "node:test";
import { generarSVG, generarTabla } from "../src/index.ts";
import { anchoTexto, crearModelo } from "../src/modelo.ts";
import type { Opciones } from "../src/tipos.ts";

const base: Opciones<any> = {
  tipo: "barras",
  datos: [{ mes: "Ene", total: 20, costo: 8 }, { mes: "Feb", total: 80, costo: 30 }],
  x: "mes",
  y: "total",
};
const con = (extra: object): Opciones<any> => ({ ...base, ...extra });
const filas = (n: number, total = 1) => Array.from({ length: n }, (_, i) => ({ mes: `c${i}`, total }));
const hueco = (color: string) => Number(color.match(/^var\(--chartree-(\d),light-dark\(#\w{6},#\w{6}\)\)$/)?.[1]);

test("tema.color reordena la paleta sin perder ni repetir colores", () => {
  const y = Array(8).fill("total");
  const original = crearModelo(con({ y })).series.map((s) => s.color);
  for (const [color, primero] of [["azul", 1], ["naranja", 2], ["verde", 6], ["morado", 7], ["rojo", 8]] as const) {
    const colores = crearModelo(con({ y, tema: { color } })).series.map((s) => s.color);
    assert.equal(hueco(colores[0]!), primero, color);
    assert.deepEqual([...colores].sort(), original);
    if (color === "azul") assert.deepEqual(colores, original);
    for (let n = 1; n <= 9; n++) {
      const p = crearModelo(con({ tipo: "dona", datos: filas(n), tema: { color } })).porciones!.map((x) => x.color);
      assert.equal(hueco(p[0]!), primero);
      assert.equal(new Set(p).size, Math.min(8, n));
    }
  }
});

test("en un círculo, la última porción nunca se confunde con la primera ni con su vecina", () => {
  // Parejas por debajo del mínimo del validador, en claro o en oscuro.
  const malas = ["17", "24", "26", "28", "25", "35", "36", "46", "48", "58", "68"];
  for (const color of ["azul", "naranja", "verde", "morado", "rojo"])
    for (let n = 3; n <= 8; n++) {
      const h = crearModelo(con({ tipo: "circular", datos: filas(n), tema: { color } })).porciones!.map((p) => hueco(p.color));
      h.forEach((a, i) => {
        const pareja = [a, h[(i + 1) % n]!].sort().join("");
        assert.ok(!malas.includes(pareja), `${color}, ${n} porciones: ${pareja}`);
      });
    }
});

test("un color CSS libre va solo en la primera serie o porción", () => {
  const tema = { color: "rebeccapurple" };
  const series = crearModelo(con({ y: ["total", "costo"], tema })).series.map((s) => s.color);
  assert.equal(series[0], "rebeccapurple");
  assert.equal(hueco(series[1]!), 2);
  const porciones = crearModelo(con({ tipo: "dona", tema })).porciones!.map((p) => p.color);
  assert.equal(porciones[0], "rebeccapurple");
  assert.equal(hueco(porciones[1]!), 2);
  assert.equal(crearModelo(con({ tema: { color: "constructor" } })).series[0]!.color, "constructor");
});

test("`colores` gana al tema, y el tema a las variables CSS", () => {
  const tema = { color: "verde", texto: "#010101", texto2: "#020202", rejilla: "#030303", eje: "#040404" };
  assert.equal(crearModelo(con({ colores: ["red"], tema })).series[0]!.color, "red");
  for (const extra of [{}, { horizontal: true }]) {
    const svg = generarSVG(con({ titulo: "T", tema, ...extra }));
    for (const c of ["#010101", "#020202", "#030303", "#040404"]) assert.ok(svg.includes(`"${c}"`), c);
    assert.doesNotMatch(svg, /--chartree-(texto|rejilla|eje)/);
  }
});

test("tema.modo fija color-scheme en el propio SVG, y auto no lo toca", () => {
  assert.match(generarSVG(con({ tema: { modo: "claro" } })), /^<svg [^>]*style="color-scheme:light">/);
  assert.match(generarSVG(con({ tema: { modo: "oscuro" } })), /^<svg [^>]*style="color-scheme:dark">/);
  for (const tema of [{}, { modo: "auto" }, { color: "azul" }, undefined])
    assert.equal(generarSVG(con({ tema })), generarSVG(base));
});

test("los textos del tema se escapan", () => {
  const malo = `"><script>'&`;
  const tema = { color: malo, fuente: malo, texto: malo, texto2: malo, rejilla: malo, eje: malo };
  for (const tipo of ["barras", "lineas", "dona", "dispersion"]) {
    const svg = generarSVG(con({ tipo, titulo: "T", ejeX: tipo === "dispersion" ? "fecha" : undefined, tema }));
    assert.doesNotMatch(svg, /<script/);
    assert.match(svg, /font-family="&quot;&gt;&lt;script&gt;&#39;&amp;"/);
  }
  assert.match(generarSVG(con({ tema: { fuente: '"Open Sans", serif' } })), /font-family="&quot;Open Sans&quot;, serif"/);
});

test("rechaza un tema inválido", () => {
  assert.throws(() => generarSVG(con({ tema: "verde" })), /^Error: Chartree: `tema` debe ser un objeto$/);
  for (const modo of ["dark", "toString"])
    assert.throws(() => generarSVG(con({ tema: { modo } })), new RegExp(`^Error: Chartree: \`tema.modo\` no soportado "${modo}"$`));
  assert.throws(() => generarSVG(con({ tema: { rejilla: 5 } })), /^Error: Chartree: `tema.rejilla` debe ser un texto$/);
});

test("`nombres` cambia leyenda, resumen y tabla, escapado", () => {
  const op = con({ y: ["total", "costo"], nombres: { total: "Ventas <b>", mes: "Mes del año", otro: "x" } });
  const svg = generarSVG(op);
  assert.match(svg, />Ventas &lt;b&gt;<\/text>/);
  assert.match(svg, /Ventas &lt;b&gt;: máximo 80 en Feb/);
  assert.match(svg, />costo<\/text>/);
  const tabla = generarTabla(op);
  assert.match(tabla, /<th scope="col">Mes del año<\/th><th scope="col">Ventas &lt;b&gt;<\/th><th scope="col">costo<\/th>/);
});

test("un campo llamado como algo heredado no toma nombre ni color ajenos", () => {
  const op = con({ datos: [{ toString: "a", constructor: 3 }], x: "toString", y: "constructor", nombres: {}, colores: {} });
  assert.match(generarTabla(op), /<th scope="col">toString<\/th><th scope="col">constructor<\/th>/);
  assert.equal(hueco(crearModelo(op).series[0]!.color), 1);
});

test("`colores` por nombre sigue a la serie; lo demás va por posición", () => {
  const colores = { costo: "red", sobra: "blue" };
  const de = (y: string[]) => crearModelo(con({ y, colores })).series.map((s) => s.color);
  assert.deepEqual(de(["costo", "total"]).map((c) => hueco(c) || c), ["red", 2]);
  assert.deepEqual(de(["total", "costo"]).map((c) => hueco(c) || c), [1, "red"]);
});

test("`colores` por nombre usa la categoría original completa", () => {
  const larga = "Una categoría con un nombre larguísimo";
  const datos = [larga, "constructor", "toString", "__proto__", "b"].map((mes, i) => ({ mes, total: i + 1 }));
  const colores = { [larga]: "red", "Una categoría c…": "blue", b: "lime" };
  for (const tipo of ["circular", "dona"]) {
    const p = crearModelo(con({ tipo, datos, colores })).porciones!.map((x) => hueco(x.color) || x.color);
    assert.deepEqual(p, ["red", 2, 3, 4, "lime"]);
  }
});

test("el color sigue a su categoría al filtrar, y el grupo Otros no usa `colores.Otros`", () => {
  const colores = { c9: "red", Otros: "blue" };
  const datos = Array.from({ length: 12 }, (_, i) => ({ mes: `c${i}`, total: i + 1 }));
  const todas = crearModelo(con({ tipo: "dona", datos, colores })).porciones!;
  assert.equal(todas.find((p) => p.nombre === "c9")!.color, "red");
  assert.match(todas.at(-1)!.color, /--chartree-otros/);
  const pocas = crearModelo(con({ tipo: "dona", datos: datos.slice(8), colores })).porciones!;
  assert.equal(pocas.find((p) => p.nombre === "c9")!.color, "red");
  const real = crearModelo(con({ tipo: "dona", datos: [{ mes: "Otros", total: 1 }], colores })).porciones!;
  assert.equal(real[0]!.color, "blue");
});

test("los colores por nombre se escapan", () => {
  assert.doesNotMatch(generarSVG(con({ colores: { total: '"><b>' } })), /<b>/);
});

const escalaDe = (extra: object) => crearModelo(con(extra)).escala;

test("los límites de `ejeY` se respetan exactos, con marcas redondas dentro", () => {
  const e = escalaDe({ ejeY: { max: 95 } });
  assert.deepEqual([e.min, e.max], [0, 95]);
  assert.deepEqual(e.marcas, [0, 20, 40, 60, 80]);
  const l = escalaDe({ tipo: "lineas", ejeY: { min: 13, max: 87 } });
  assert.deepEqual([l.min, l.max], [13, 87]);
  assert.ok(l.marcas.length > 1 && l.marcas.every((v) => v >= 13 && v <= 87 && v % 10 === 0));
  const estrecha = escalaDe({ tipo: "lineas", datos: filas(2, 14), alto: 120, ejeY: { min: 12, max: 17 } });
  assert.ok(estrecha.marcas.length > 1);
});

test("el eje se amplía antes que ocultar datos", () => {
  for (const tipo of ["barras", "lineas", "area", "dispersion"]) {
    const datos = [{ mes: 1, total: -30 }, { mes: 2, total: 80 }];
    for (const ejeY of [{ min: 0, max: 50 }, { max: 50 }, { min: 10 }, { min: 500 }, { max: -500 }, { min: 200, max: 300 }]) {
      const e = escalaDe({ tipo, datos, ejeY });
      assert.ok(e.min <= -30 && e.max >= 80, `${tipo} ${JSON.stringify(ejeY)}: ${e.min}..${e.max}`);
    }
  }
});

test("barras y área incluyen siempre el cero; líneas y dispersión no", () => {
  for (const tipo of ["barras", "area"]) {
    assert.equal(escalaDe({ tipo, ejeY: { min: 10 } }).min, 0);
    assert.equal(escalaDe({ tipo, datos: filas(2, -50), ejeY: { max: -10 } }).max, 0);
  }
  assert.equal(escalaDe({ tipo: "lineas", ejeY: { min: 10 } }).min, 10);
});

test("un solo extremo nunca da una escala invertida o vacía", () => {
  for (const tipo of ["barras", "lineas", "area", "dispersion"])
    for (const v of [0, 50, -50, 1e-9, 1e15, null])
      for (const limite of [0, 50, -50, 49.999, 1e6, -1e6])
        for (const ejeY of [{ min: limite }, { max: limite }]) {
          const op = con({ tipo, datos: [{ mes: 1, total: v }, { mes: 2, total: v }], ejeY });
          const e = crearModelo(op).escala;
          const caso = `${tipo} ${v} ${JSON.stringify(ejeY)}`;
          assert.ok(e.min < e.max, caso);
          assert.ok(e.marcas.length > 1 && e.marcas.every((m) => m >= e.min && m <= e.max), caso);
          if (v !== null) assert.ok(e.min <= v && e.max >= v, caso);
          assert.doesNotMatch(generarSVG(op), /NaN|Infinity/, caso);
        }
});

test("`ejeY` funciona en horizontal, apiladas y con negativos", () => {
  const h = crearModelo(con({ horizontal: true, ejeY: { max: 95 } }));
  assert.equal(h.escala.max, 95);
  const fin = Math.max(...[...generarSVG(con({ horizontal: true, ejeY: { max: 95 } })).matchAll(/Q([\d.]+) /g)].map((r) => Number(r[1])));
  assert.ok(Math.abs(fin - (h.x + (h.w * 80) / 95)) < 0.11);
  // La pila suma 110: supera el máximo pedido, aunque ninguna serie lo haga.
  const pila = { y: ["total", "costo"], apilado: true };
  assert.ok(escalaDe({ ...pila, ejeY: { max: 95 } }).max >= 110);
  assert.equal(escalaDe({ ...pila, ejeY: { max: 133 } }).max, 133);
  const n = escalaDe({ datos: [{ mes: "a", total: -20 }, { mes: "b", total: 10 }], ejeY: { min: -33, max: 17 } });
  assert.deepEqual([n.min, n.max], [-33, 17]);
  assert.ok(n.marcas.includes(0));
});

test("`ejeY` vacío equivale a no indicarlo", () => {
  for (const ejeY of [undefined, {}, { min: undefined }]) assert.equal(generarSVG(con({ ejeY })), generarSVG(base));
});

test("rechaza un `ejeY` inválido", () => {
  for (const ejeY of [{ min: NaN }, { max: Infinity }, { min: "0" }, { max: null }])
    assert.throws(() => generarSVG(con({ ejeY })), /^Error: Chartree: `ejeY.min` y `ejeY.max` deben ser números finitos$/);
  for (const ejeY of [{ min: 5, max: 5 }, { min: 6, max: 5 }])
    assert.throws(() => generarSVG(con({ ejeY })), /^Error: Chartree: `ejeY.min` debe ser menor que `ejeY.max`$/);
  assert.throws(() => generarSVG(con({ ejeY: 5 })), /`ejeY` debe ser un objeto$/);
  for (const tipo of ["circular", "dona"])
    assert.throws(() => generarSVG(con({ tipo, ejeY: { min: 0 } })), new RegExp(`\`ejeY\` no vale con "${tipo}"$`));
});

const etiquetas = (svg: string) =>
  [...svg.matchAll(/<text x="([\d.]+)" y="294|<text x="([\d.]+)" y="312" text-anchor="middle">([^<]*)/g)]
    .filter((r) => r[3] !== undefined)
    .map((r) => ({ x: Number(r[2]), texto: r[3]! }));

test("`largoEtiqueta` recorta las categorías donde se pide", () => {
  const mes = "Una categoría de treinta letras";
  const datos = [{ mes, total: 1 }, { mes: "b", total: 2 }];
  for (const horizontal of [false, true]) {
    const op = { datos, horizontal };
    assert.ok(generarSVG(con(op)).includes(">Una categoría d…<"));
    assert.ok(generarSVG(con({ ...op, largoEtiqueta: 40 })).includes(`>${mes}<`));
    assert.ok(generarSVG(con({ ...op, largoEtiqueta: 2 })).includes(">U…<"));
    assert.equal(generarSVG(con({ ...op, largoEtiqueta: 16 })), generarSVG(con(op)));
  }
});

test("las etiquetas largas no se solapan ni salen del SVG", () => {
  for (const n of [1, 2, 5, 12, 60, 3000])
    for (const largo of [5, 24, 40, 500])
      for (const ancho of [120, 640, 1200]) {
        const datos = Array.from({ length: n }, (_, i) => ({ mes: `${i} `.padEnd(largo, "x"), total: 1 }));
        const visibles = etiquetas(generarSVG(con({ datos, ancho, largoEtiqueta: largo })));
        assert.ok(visibles.length > 0);
        if (largo < 17) continue; // hasta 16 se conserva el reparto de siempre
        let libre = -0.1;
        for (const { x, texto } of visibles) {
          assert.ok(x - anchoTexto(texto) / 2 >= libre, `${n} ${largo} ${ancho}`);
          libre = x + anchoTexto(texto) / 2;
        }
        assert.ok(libre <= ancho + 0.1, `${n} ${largo} ${ancho}`);
      }
});

test("rechaza un `largoEtiqueta` inválido", () => {
  for (const largoEtiqueta of [1, 0, -3, 2.5, NaN, Infinity, "20"])
    assert.throws(() => generarSVG(con({ largoEtiqueta })), /^Error: Chartree: `largoEtiqueta` debe ser un entero de 2 o más$/);
});

test("`formato` como objeto usa Intl.NumberFormat con `idioma`", () => {
  const formato: Intl.NumberFormatOptions = { style: "currency", currency: "PEN" };
  for (const idioma of ["es", "en"]) {
    const esperado = new Intl.NumberFormat(idioma, formato).format(80);
    const op = con({ formato, idioma });
    assert.ok(generarTabla(op).includes(`<td>${esperado}</td>`));
    assert.ok(generarSVG(op).includes(`>${esperado}</text>`)); // marca del eje
    assert.ok(generarSVG(op).includes(`máximo ${esperado} en Feb`));
  }
});

test("rechaza un `formato` inválido", () => {
  assert.throws(() => generarSVG(con({ formato: { style: "currency" } })), /^Error: Chartree: `formato` no válido: /);
  assert.throws(() => generarSVG(con({ formato: { style: "nada" } })), /^Error: Chartree: `formato` no válido: /);
  assert.throws(() => generarSVG(con({ formato: "0.00" })), /^Error: Chartree: `formato` debe ser una función o un objeto$/);
});

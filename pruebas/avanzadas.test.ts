import assert from "node:assert/strict";
import { test } from "node:test";
import { generarSVG, generarTabla, type Clic } from "../src/index.ts";
import { anchoTexto, clicEn, crearModelo, fraccionX, medidasBarras, type Modelo } from "../src/modelo.ts";
import type { Opciones } from "../src/tipos.ts";

const datos = [{ mes: "Ene", total: 120, costo: 40 }, { mes: "Feb", total: 180, costo: 60 }];
const base: Opciones<any> = { tipo: "barras", datos, x: "mes", y: "total" };
const con = (extra: object): Opciones<any> => ({ ...base, ...extra });
const falla = (extra: object, mensaje: RegExp) =>
  assert.throws(() => crearModelo(con(extra)), (e: Error) => mensaje.test(e.message) && e.message.startsWith("Chartree: ") && !e.message.endsWith("."), JSON.stringify(extra));

const yDe = (m: Modelo, v: number) => m.y + ((m.escala.max - v) * m.h) / (m.escala.max - m.escala.min);
const xDe = (m: Modelo, v: number) => m.x + ((v - m.escala.min) * m.w) / (m.escala.max - m.escala.min);
/** Cajas de los textos de las referencias, reconocibles por su halo. */
const rotulos = (svg: string) =>
  [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" fill="[^"]*" stroke="[^"]*"[^>]*paint-order="stroke">([^<]*)</g)]
    .map((r) => {
      const texto = r[4]!;
      const w = anchoTexto(texto.replace(/&#?\w+;/g, "x")) + 6;
      const x = Number(r[1]);
      return { x: r[3] === "start" ? x - 3 : r[3] === "end" ? x + 3 - w : x - w / 2, y: Number(r[2]) - 11, w, texto };
    });
const lineas = (svg: string) => [...svg.matchAll(/<path d="M[^"]*" fill="none" stroke="([^"]*)" stroke-width="1.5" stroke-dasharray="6 4"\/>/g)];

test("`alHacerClic` no cambia el SVG y debe ser una función", () => {
  assert.equal(generarSVG(con({ alHacerClic: () => {} })), generarSVG(base));
  assert.equal(generarSVG(con({ alHacerClic: undefined })), generarSVG(base));
  falla({ alHacerClic: "filtrar" }, /`alHacerClic`/);
});

test("el tipo de `fila` sale de los datos, y las opciones de un tipo concreto siguen valiendo como generales", () => {
  interface Venta { mes: string; total: number }
  const op: Opciones<Venta> = {
    tipo: "barras", datos: [] as Venta[], x: "mes", y: "total",
    alHacerClic: ({ fila }: Clic<Venta>) => void fila?.total.toFixed(),
  };
  const general: Opciones<object> = op as Opciones<object>;
  assert.equal(general.tipo, "barras");
});

test("clic en barras agrupadas: la serie tocada o solo la categoría", () => {
  const m = crearModelo(con({ y: ["total", "costo"] }));
  const banda = m.w / m.n;
  const { util, grosor, sep } = medidasBarras(banda, 2);
  const centro = (i: number, s: number) => m.x + banda * i + (banda - util) / 2 + s * (grosor + sep) + grosor / 2;
  assert.deepEqual(clicEn(m, centro(0, 0), yDe(m, 100)), { i: 0, s: 0 });
  assert.deepEqual(clicEn(m, centro(1, 1), yDe(m, 30)), { i: 1, s: 1 });
  assert.deepEqual(clicEn(m, centro(1, 1), yDe(m, 120)), { i: 1, s: undefined });
  assert.deepEqual(clicEn(m, m.x + 2, m.y + m.h / 2), { i: 0, s: undefined });
  for (const [px, py] of [[5, 100], [m.x + 50, 5], [m.x + 50, m.alto - 3], [m.ancho + 5, 100]] as const)
    assert.equal(clicEn(m, px, py), undefined);
  assert.equal(clicEn(crearModelo(con({ datos: [] })), 100, 100), undefined);
});

test("clic en barras apiladas y horizontales, con negativos", () => {
  const d = [{ mes: "Ene", a: 100, b: 50, c: -40 }];
  const apilada = crearModelo(con({ datos: d, y: ["a", "b", "c"], apilado: true }));
  const medio = apilada.x + apilada.w / 2;
  assert.equal(clicEn(apilada, medio, yDe(apilada, 50))!.s, 0);
  assert.equal(clicEn(apilada, medio, yDe(apilada, 125))!.s, 1);
  assert.equal(clicEn(apilada, medio, yDe(apilada, -20))!.s, 2);
  assert.equal(clicEn(apilada, apilada.x + 3, yDe(apilada, 50))!.s, undefined);

  const h = crearModelo(con({ horizontal: true }));
  assert.deepEqual(clicEn(h, xDe(h, 90), h.y + h.h * 0.25), { i: 0, s: 0 });
  assert.deepEqual(clicEn(h, xDe(h, 170), h.y + h.h * 0.25), { i: 0, s: undefined });
  assert.deepEqual(clicEn(h, xDe(h, 170), h.y + h.h * 0.75), { i: 1, s: 0 });
  assert.equal(clicEn(h, h.x - 20, h.y + 10), undefined);
});

test("clic en líneas, área, dispersión y radiales", () => {
  for (const tipo of ["lineas", "area"] as const) {
    const m = crearModelo(con({ tipo, y: ["total", "costo"] }));
    assert.deepEqual(clicEn(m, m.x + m.w * 0.75, yDe(m, 170)), { i: 1, s: 0 });
    assert.deepEqual(clicEn(m, m.x + m.w * 0.25, yDe(m, 30)), { i: 0, s: 1 });
  }
  const p = crearModelo(con({ tipo: "dispersion", datos: [{ n: 1, a: 10 }, { n: 9, a: 90 }], x: "n", y: "a" }));
  assert.deepEqual(clicEn(p, p.x + p.w * fraccionX(p.continuo!, 9), yDe(p, 90)), { i: 1, s: 0 });
  assert.equal(clicEn(p, p.x + p.w / 2, p.y + p.h / 2), undefined);

  const dona = crearModelo(con({ tipo: "dona" }));
  const cx = dona.x + dona.w / 2;
  const cy = dona.y + dona.h / 2;
  assert.equal(clicEn(dona, cx, cy), undefined);
  assert.ok(clicEn(dona, cx + Math.min(dona.w, dona.h) * 0.4, cy));
  const otros = crearModelo(con({ tipo: "circular", datos: Array.from({ length: 12 }, (_, i) => ({ mes: `c${i}`, total: i + 1 })) }));
  assert.equal(otros.porciones!.at(-1)!.i, undefined);
  assert.equal(otros.porciones![0]!.i, 5);
});

test("el modelo conserva los objetos originales aunque se ordenen u omitan filas", () => {
  const d = [{ f: "2026-03-01", v: 3 }, { f: "no", v: 9 }, { f: "2026-01-01", v: 1 }];
  const m = crearModelo(con({ tipo: "lineas", ejeX: "fecha", datos: d, x: "f", y: "v" }));
  assert.equal(m.filas[0], d[2]);
  assert.equal(m.filas[1], d[0]);
  assert.equal(m.filas.length, 2);
});

test("referencias: el eje las incluye, aunque haya `ejeY`, y se dibujan con texto y resumen", () => {
  const referencias = [{ valor: 500, texto: "Meta" }, { valor: -50, color: "red" }];
  const m = crearModelo(con({ referencias, ejeY: { min: 0, max: 200 } }));
  assert.ok(m.escala.max >= 500 && m.escala.min <= -50);
  const svg = generarSVG(con({ referencias }));
  assert.equal(lineas(svg).length, 2);
  assert.equal(lineas(svg)[1]![1], "red");
  assert.match(lineas(svg)[0]![1]!, /--chartree-texto-2/);
  assert.match(svg, /aria-label="[^"]*Referencia Meta: 500\. Referencia: -50\./);
  assert.deepEqual(rotulos(svg).map((r) => r.texto), ["Meta"]);
  const h = generarSVG(con({ horizontal: true, referencias: [{ valor: 90, texto: "Meta" }] }));
  assert.match(h, /<path d="M[\d.]+ [\d.]+v[\d.]+" fill="none"[^>]*dasharray/);
  assert.ok(lineas(generarSVG(con({ tipo: "lineas", referencias: [{ valor: 0 }] }))).length === 1);
  assert.doesNotMatch(generarSVG(con({ datos: [{ mes: "a", total: null }], referencias })), /NaN|Infinity/);
});

test("el texto de cada referencia se escribe una sola vez, con el halo por detrás", () => {
  for (const extra of [{}, { horizontal: true }]) {
    const svg = generarSVG(con({ ...extra, referencias: [{ valor: 90, texto: "Meta" }] }));
    assert.equal(svg.match(/>Meta</g)!.length, 1);
    assert.match(svg, /<text [^>]*fill="[^"]+" stroke="Canvas" stroke-width="4" stroke-linejoin="round" paint-order="stroke">Meta<\/text>/);
  }
});

test("referencias vacías no cambian nada, ni siquiera en circular", () => {
  for (const tipo of ["barras", "dona"] as const)
    assert.equal(generarSVG(con({ tipo, referencias: [] })), generarSVG(con({ tipo })));
  assert.equal(generarTabla(con({ referencias: [{ valor: 9 }] })), generarTabla(base));
});

test("los textos de referencias cercanas no se superponen ni salen del SVG", () => {
  const referencias = Array.from({ length: 12 }, (_, i) => ({ valor: 100 + i * 0.5, texto: `Referencia número ${i} <&> ${"larga ".repeat(i)}` }));
  for (const extra of [{}, { horizontal: true }, { tipo: "lineas" }])
    for (const ancho of [200, 320, 640]) {
      const op = con({ ...extra, ancho, referencias, titulo: "T" });
      const m = crearModelo(op);
      const svg = generarSVG(op);
      assert.equal(lineas(svg).length, 12);
      const cajas = rotulos(svg);
      assert.ok(cajas.length >= 2);
      cajas.forEach((a, i) => {
        assert.ok(a.x >= -0.11 && a.x + a.w <= ancho + 0.11 && a.y >= 0 && a.y + 14 <= m.y + m.h + 0.11, JSON.stringify(a));
        for (const b of cajas.slice(i + 1))
          assert.ok(a.x + a.w <= b.x + 0.11 || b.x + b.w <= a.x + 0.11 || a.y + 14 <= b.y || b.y + 14 <= a.y, `${a.texto} / ${b.texto}`);
      });
      assert.doesNotMatch(svg, /<&>/);
    }
});

test("rechaza `referencias` inválidas", () => {
  falla({ referencias: { valor: 1 } }, /arreglo/);
  falla({ referencias: [null] }, /objeto/);
  for (const valor of [NaN, Infinity, "5", undefined]) falla({ referencias: [{ valor }] }, /`referencias.valor`/);
  falla({ referencias: [{ valor: 1, texto: 2 }] }, /`referencias.texto`/);
  falla({ referencias: [{ valor: 1, color: 2 }] }, /`referencias.color`/);
  for (const tipo of ["circular", "dona"]) falla({ tipo, referencias: [{ valor: 1 }] }, /no vale con/);
});

test("combinado: barras agrupadas solo entre ellas, líneas encima y un eje con cero", () => {
  const d = [{ m: "a", v: 100, w: null, meta: 130 }, { m: "b", v: -20, w: 40, meta: null }, { m: "c", v: 90, w: 10, meta: 120 }];
  const op = con({ datos: d, x: "m", y: ["meta", "v", "w"], tipos: { meta: "lineas" } });
  const m = crearModelo(op);
  assert.equal(m.tipo, "barras");
  assert.deepEqual(m.series.map((s) => s.linea), [true, false, false]);
  assert.ok(m.escala.min <= -20 && m.escala.max >= 130);
  const svg = generarSVG(op);
  assert.match(svg, /aria-label="Gráfico de barras y líneas\. 3 categorías/);
  assert.ok(svg.indexOf("<g fill=\"none\"") > svg.lastIndexOf("<path fill=\"var"));
  assert.doesNotMatch(svg, /NaN|Infinity/);
  // Las barras se reparten como si solo existieran ellas.
  const barras = (s: string) => [...s.matchAll(/<path fill="var[^"]*" d="([^"]*)"/g)].map((r) => r[1]);
  assert.deepEqual(barras(svg), barras(generarSVG(con({ datos: d, x: "m", y: ["v", "w"], ejeY: { min: m.escala.min, max: m.escala.max } }))));
  const alReves = crearModelo({ ...op, tipo: "lineas", tipos: { v: "barras", w: "barras" } });
  assert.deepEqual(alReves.series.map((s) => s.linea), [true, false, false]);
  assert.match(generarTabla(op), /<th scope="col">meta<\/th><th scope="col">v<\/th>/);
  // Clic: el punto de la línea gana a la barra que tiene debajo.
  assert.equal(clicEn(m, m.x + m.w / 6, yDe(m, 130))!.s, 0);
  assert.equal(clicEn(m, m.x + m.w * 5 / 6 - 8, yDe(m, 50))!.s, 1);
});

test("si todas las series acaban igual, `tipos` equivale a ese tipo", () => {
  const y = ["total", "costo"];
  assert.equal(generarSVG(con({ y, tipos: { total: "lineas", costo: "lineas" } })), generarSVG(con({ y, tipo: "lineas" })));
  assert.equal(generarSVG(con({ y, tipo: "lineas", tipos: { total: "barras", costo: "barras" } })), generarSVG(con({ y })));
  assert.equal(generarSVG(con({ y, tipos: {} })), generarSVG(con({ y })));
});

test("el combinado admite muchos datos sin crecer", () => {
  const d = Array.from({ length: 50_000 }, (_, i) => ({ m: `c${i}`, a: i % 100, b: (i * 7) % 90 }));
  const op = con({ datos: d, x: "m", y: ["a", "b"], tipos: { b: "lineas" }, referencias: [{ valor: 50 }] });
  assert.ok(generarSVG(op).length < 120_000);
});

test("rechaza `tipos` inválidos", () => {
  const tipos = { total: "lineas" };
  const y = ["total", "costo"];
  falla({ tipos: "lineas" }, /objeto/);
  falla({ y, tipos, apilado: true }, /`apilado`/);
  falla({ y, tipos, horizontal: true }, /`horizontal`/);
  falla({ y, tipos, tipo: "lineas", ejeX: "numero" }, /`ejeX`/);
  falla({ y, tipos: { total: "barras" }, tipo: "lineas", datos: [{ mes: new Date(), total: 1, costo: 1 }] }, /`ejeX`/);
  for (const tipo of ["area", "circular", "dona", "dispersion"]) falla({ tipo, tipos }, /solo vale con/);
  falla({ tipos: { total: "area" } }, /no admite "area"/);
  falla({ tipos: { otro: "lineas" } }, /no está en `y`/);
  falla({ tipos: { constructor: "lineas" } }, /no está en `y`/);
});

test("`coloresFijos` no deja variables ni funciones de color, en claro y en oscuro", () => {
  const variantes = [
    {}, { tipo: "lineas" }, { tipo: "area" }, { tipo: "circular" }, { tipo: "dona" },
    { tipo: "dispersion", ejeX: "numero", x: "total" },
    { datos: Array.from({ length: 12 }, (_, i) => ({ mes: `c${i}`, total: i + 1 })), tipo: "dona" },
    { horizontal: true, referencias: [{ valor: 9, texto: "Meta" }] },
    { y: ["total", "costo"], tipos: { costo: "lineas" }, referencias: [{ valor: 9, texto: "Meta" }] },
  ];
  for (const modo of [undefined, "auto", "claro", "oscuro"] as const)
    for (const v of variantes) {
      const svg = generarSVG(con({ ...v, titulo: "T", ...(modo && { tema: { modo, color: "verde" } }) }), { coloresFijos: true });
      assert.doesNotMatch(svg, /var\(|light-dark\(|Canvas|color-scheme/);
      assert.ok(svg.includes(modo === "oscuro" ? 'fill="#9c9c9c"' : 'fill="#666"'));
    }
  assert.ok(generarSVG(base, { coloresFijos: true }).includes("#257de0"));
  assert.ok(generarSVG(con({ tema: { modo: "oscuro" } }), { coloresFijos: true }).includes("#338ced"));
});

test("`coloresFijos` respeta los textos y colores del usuario", () => {
  const svg = generarSVG(
    con({ titulo: "var(x) CanvasText light-dark(", colores: ["var(--mio)"], tema: { texto2: "Canvas" }, referencias: [{ valor: 1, color: "var(--meta)" }] }),
    { coloresFijos: true },
  );
  for (const t of ["var(x) CanvasText light-dark(", 'fill="var(--mio)"', 'fill="Canvas"', 'stroke="var(--meta)"'])
    assert.ok(svg.includes(t), t);
  assert.equal(generarSVG(base, { coloresFijos: false }), generarSVG(base));
  assert.equal(generarSVG(base, {}), generarSVG(base));
});

test("`generarSVG` se puede seguir pasando a `map`", () => {
  assert.deepEqual([base, base].map(generarSVG), [generarSVG(base), generarSVG(base)]);
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { generarSVG, generarTabla } from "../src/index.ts";
import { anchoTexto, crearModelo, fraccionX, indiceEn } from "../src/modelo.ts";
import type { Opciones } from "../src/tipos.ts";

const op = (datos: unknown[], extra: object = {}) =>
  ({ tipo: "lineas", ejeX: "numero", datos, x: "x", y: "y", ...extra }) as Opciones<any>;
const puntos = (xs: unknown[]) => xs.map((x, i) => ({ x, y: i + 1 }));
const linea = (svg: string) => svg.match(/<path stroke-width="2" d="([^"]*)"/)![1]!;
const vertices = (d: string) => [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((r) => [Number(r[1]), Number(r[2])] as const);
const nube = (svg: string) => [...svg.matchAll(/stroke-width="8" stroke-linecap="round" d="([^"]*)"/g)].map((r) => r[1]!);
const ejeDeX = (svg: string, alto = 320) =>
  [...svg.matchAll(new RegExp(`<text x="([\\d.]+)" y="${alto - 8}" text-anchor="middle">([^<]*)<`, "g"))].map(
    (r) => [Number(r[1]), r[2]!] as const,
  );

/** Ejecuta código en otro proceso, con la zona horaria indicada. */
function enZona(zona: string, codigo: string): void {
  const raiz = new URL("../src/", import.meta.url).href;
  const r = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { generarTabla } from "${raiz}index.ts";
      import { crearModelo } from "${raiz}modelo.ts";
      assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, ${JSON.stringify(zona)});
      ${codigo}`],
    { env: { ...process.env, TZ: zona }, encoding: "utf8" },
  );
  assert.equal(r.status, 0, `${zona}: ${r.stderr}`);
}

test("las distancias en X son proporcionales a los valores", () => {
  for (const tipo of ["lineas", "area"]) {
    const o = op(puntos([0, 1, 10]), { tipo });
    const m = crearModelo(o);
    const x = vertices(linea(generarSVG(o))).map((v) => v[0]);
    assert.ok(Math.abs(x[0]! - m.x) < 0.11 && Math.abs(x[2]! - (m.x + m.w)) < 0.11);
    assert.ok(Math.abs((x[1]! - x[0]!) / (x[2]! - x[0]!) - 0.1) < 0.002);
  }
});

test("ordena por X, con orden estable, sin modificar el arreglo", () => {
  const datos = [{ x: 5, y: 1 }, { x: 1, y: 2 }, { x: 5, y: 3 }, { x: 3, y: 4 }];
  const copia = structuredClone(datos);
  const m = crearModelo(op(datos));
  assert.deepEqual(datos, copia);
  assert.deepEqual([...m.continuo!.valores], [1, 3, 5, 5]);
  assert.deepEqual([...m.series[0]!.valores], [2, 4, 1, 3]);
  assert.match(generarTabla(op(datos)), />1<\/th><td>2<.*>3<\/th><td>4<.*>5<\/th><td>1<.*>5<\/th><td>3</);
});

test("omite las filas sin X válida", () => {
  const datos = puntos([2, null, "abc", 1, undefined, "", Infinity]);
  const m = crearModelo(op([...datos, null]));
  assert.equal(m.n, 2);
  assert.deepEqual([...m.series[0]!.valores], [4, 1]);
  const fechas = puntos(["2026-02-31", "2026-02-28", "nada", new Date(NaN), 1e20, true]);
  assert.equal(crearModelo(op(fechas, { ejeX: "fecha" })).n, 1);
  assert.match(generarSVG(op(puntos([null]))), /Sin datos/);
});

test("una fecha sin hora es ese día en la hora local", () => {
  for (const zona of ["America/Lima", "Asia/Tokyo"])
    enZona(zona, `
      const op = { tipo: "lineas", ejeX: "fecha", x: "x", y: "y", idioma: "es",
        datos: [{ x: "2026-03-15", y: 1 }, { x: "2026-03-20", y: 2 }] };
      const m = crearModelo(op);
      assert.equal(m.continuo.valores[0], new Date(2026, 2, 15).getTime());
      assert.equal(m.categoria(0), "15 mar 2026");
      assert.match(generarTabla(op), />15 mar 2026</);
    `);
});

test("por defecto, un X de tipo Date es un eje de fechas solo en líneas, área y dispersión", () => {
  const datos = puntos([null, new Date(2026, 0, 2), new Date(2026, 0, 1)]);
  for (const tipo of ["lineas", "area", "dispersion"])
    assert.equal(crearModelo(op(datos, { tipo, ejeX: undefined })).continuo!.tipo, "fecha");
  const barras = crearModelo(op(datos, { tipo: "barras", ejeX: undefined }));
  assert.equal(barras.continuo, undefined);
  assert.equal(barras.n, 3);
  assert.equal(crearModelo(op(puntos([1, 2]), { ejeX: undefined })).continuo, undefined);
  assert.equal(crearModelo(op(puntos([1, 2]), { tipo: "dispersion", ejeX: undefined })).continuo!.tipo, "numero");
});

test("las marcas de fecha son crecientes, pocas y están en el dominio, también con cambio de horario", () => {
  enZona("America/New_York", `
    const f = (...a) => new Date(...a).getTime();
    const rangos = [
      [f(2026, 0, 1, 10, 0), f(2026, 0, 1, 10, 0, 0, 500)],
      [f(2026, 0, 1, 10, 0), f(2026, 0, 1, 10, 7)],
      [f(2026, 2, 8, 0, 0), f(2026, 2, 8, 6, 0)],
      [f(2026, 10, 1, 0, 0), f(2026, 10, 1, 4, 0)],
      [Date.UTC(2026, 10, 1, 6, 10), Date.UTC(2026, 10, 1, 6, 20)],
      [f(2026, 2, 7), f(2026, 2, 10)],
      [f(2026, 2, 1), f(2026, 2, 20)],
      [f(2026, 9, 1), f(2026, 11, 20)],
      [f(2025, 0, 1), f(2026, 5, 1)],
      [f(2000, 0, 1), f(2026, 0, 1)],
      [f(1500, 0, 1), f(2026, 0, 1)],
      [-8.64e15, 8.64e15],
    ];
    for (const [a, b] of rangos)
      for (const tipo of ["lineas", "dispersion"])
        for (const ancho of [120, 640, 2000]) {
          const { continuo: e } = crearModelo({ tipo, ejeX: "fecha", ancho, x: "x", y: "y",
            datos: [{ x: a, y: 1 }, { x: b, y: 2 }] });
          const v = e.marcas.map((m) => m.valor);
          const caso = [new Date(a).toString(), tipo, ancho, v.length].join(" | ");
          assert.ok(v.length >= 1 && v.length <= Math.max(4, ancho / 80 + 3), caso);
          assert.ok(v.every((t, i) => !i || t > v[i - 1]), caso);
          assert.ok(v.every((t) => t >= e.min && t <= e.max) && e.min <= a && e.max >= b, caso);
        }
    // Con marcas diarias, todas caen en medianoche local aunque haya un día de 23 horas.
    const { continuo } = crearModelo({ tipo: "lineas", ejeX: "fecha", x: "x", y: "y",
      datos: [{ x: f(2026, 2, 6), y: 1 }, { x: f(2026, 2, 11), y: 2 }] });
    assert.deepEqual(continuo.marcas.map((m) => new Date(m.valor).getHours()), [0, 0, 0, 0, 0, 0]);
  `);
});

test("las etiquetas de X no se solapan ni salen del SVG", () => {
  const casos = [
    op(puntos([1e9, 2e9])),
    op(puntos(["2026-01-01", "2026-12-01"]), { ejeX: "fecha" }),
    op(puntos([0, 1]), { formatoX: (v: number) => `unidad número ${v}`.repeat(3) }),
  ];
  for (const caso of casos)
    for (const ancho of [120, 300, 640]) {
      let libre = 0;
      for (const [x, t] of ejeDeX(generarSVG({ ...caso, ancho }))) {
        assert.ok(x - anchoTexto(t) / 2 >= libre - 0.1, `${ancho}: ${t}`);
        libre = x + anchoTexto(t) / 2;
      }
      assert.ok(libre > 0 && libre <= ancho + 0.1);
    }
});

test("un único valor de X queda centrado", () => {
  for (const [tipo, ejeX, x] of [["lineas", "numero", 0], ["area", "fecha", "2026-01-01"], ["dispersion", "numero", 7]] as const) {
    const o = op([{ x, y: 1 }, { x, y: 2 }], { tipo, ejeX });
    const m = crearModelo(o);
    assert.equal(fraccionX(m.continuo!, m.continuo!.valores[0]!), 0.5);
    assert.equal(m.continuo!.marcas.length, 1);
    assert.doesNotMatch(generarSVG(o), /NaN|Infinity/);
    assert.doesNotMatch(generarSVG(op([{ x, y: 1 }], { tipo, ejeX })), /NaN|Infinity/);
  }
});

test("la dispersión no fuerza el cero y redondea el eje X", () => {
  const o = op([{ x: 103, y: 1003 }, { x: 197, y: 1009 }], { tipo: "dispersion" });
  const m = crearModelo(o);
  assert.ok(m.escala.min >= 1000);
  assert.ok(m.continuo!.min === 100 && m.continuo!.max === 200);
  const exacto = crearModelo(op(puntos([103, 197]))).continuo!;
  assert.ok(exacto.min === 103 && exacto.max === 197);
  assert.ok(exacto.marcas.every((k) => k.valor >= 103 && k.valor <= 197));
});

test("la dispersión dibuja un trazado por serie y omite los ausentes", () => {
  const datos = [{ x: 1, a: 1, b: 4 }, { x: 2, a: null, b: 5 }, { x: 3, a: 3, b: 6 }];
  const svg = generarSVG(op(datos, { tipo: "dispersion", y: ["a", "b"] }));
  assert.deepEqual(nube(svg).map((d) => d.match(/h0/g)!.length), [2, 3]);
  assert.match(svg, /aria-label="Gráfico de dispersión\. 5 puntos\./);
  assert.doesNotMatch(svg, /categoría|NaN/);
});

test("indiceEn en dispersión busca el punto más cercano a menos de 24px", () => {
  const datos = [{ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 50, y: 0 }, { x: 100, y: 50 }];
  const m = crearModelo(op(datos, { tipo: "dispersion" }));
  const px = (v: number) => m.x + m.w * fraccionX(m.continuo!, v);
  const py = (v: number) => m.y + ((m.escala.max - v) * m.h) / (m.escala.max - m.escala.min);
  assert.equal(indiceEn(m, px(50) + 3, py(100) + 3), 1);
  assert.equal(indiceEn(m, px(50) - 3, py(0) - 3), 2);
  assert.equal(indiceEn(m, px(100), py(50) + 23), 3);
  assert.equal(indiceEn(m, px(100), py(50) + 25), -1);
  assert.equal(indiceEn(m, px(25), py(50)), -1);
});

test("dispersión con 100.000 puntos: tamaño acotado y puntero", () => {
  const datos = Array.from({ length: 100_000 }, (_, i) => ({ x: (i * 7919) % 10_007, y: (i * 104_729) % 997 }));
  datos.push({ x: 20_000, y: 500 });
  const o = op(datos, { tipo: "dispersion" });
  const m = crearModelo(o);
  assert.ok(generarSVG(o).length < 300_000);
  const px = m.x + m.w * fraccionX(m.continuo!, 20_000);
  const py = m.y + ((m.escala.max - 500) * m.h) / (m.escala.max - m.escala.min);
  assert.equal(indiceEn(m, px, py), 100_000);
});

test("100.000 puntos con X irregular no pierden los extremos", () => {
  // Casi todos apiñados al principio y unos pocos muy separados.
  const datos = Array.from({ length: 100_000 }, (_, i) => ({
    x: i < 99_990 ? i / 1000 : 100 + (i - 99_990) * 90,
    y: i === 777 ? 1000 : i === 60_000 ? -1000 : i === 99_995 ? 500 : 0,
  }));
  const o = op(datos);
  const m = crearModelo(o);
  const v = vertices(linea(generarSVG(o)));
  assert.ok(v.length < 4 * m.w);
  assert.equal(Math.min(...v.map((p) => p[1])), m.y);
  assert.equal(Math.max(...v.map((p) => p[1])), m.y + m.h);
  assert.equal(linea(generarSVG(o)).match(/M/g)!.length, 1);
  assert.ok(v.every((p, i) => !i || p[0] >= v[i - 1]![0]));
  for (const i of [777, 60_000, 99_995]) assert.equal(indiceEn(m, m.x + m.w * fraccionX(m.continuo!, datos[i]!.x)), i);
  assert.equal(indiceEn(m, -50), 777); // la primera columna agrupa el pico
  assert.equal(indiceEn(m, 9999), 99_999);
});

test("indiceEn en líneas continuas elige la X más cercana", () => {
  const m = crearModelo(op(puntos([0, 1, 10])));
  assert.equal(indiceEn(m, m.x + m.w * 0.54), 1);
  assert.equal(indiceEn(m, m.x + m.w * 0.56), 2);
});

test("formatoX se usa en eje, resumen y tabla, y se escapa", () => {
  const o = op(puntos([1, 2]), { formatoX: (v: number) => `<b>"${v}"` });
  for (const html of [generarSVG(o), generarTabla(o)]) {
    assert.doesNotMatch(html, /<b>/);
    assert.match(html, /&lt;b&gt;/);
  }
  const recibidos: unknown[] = [];
  generarSVG(op(puntos(["2026-01-01", "2026-02-01"]), { ejeX: "fecha", formatoX: (v: unknown) => (recibidos.push(v), "a") }));
  assert.ok(recibidos.length && recibidos.every((v) => v instanceof Date));
});

test("rechaza combinaciones de eje X inválidas", () => {
  for (const tipo of ["barras", "circular", "dona"])
    for (const ejeX of ["numero", "fecha"])
      assert.throws(() => generarSVG(op(puntos([1]), { tipo, ejeX })), /^Error: Chartree: .*solo vale con/);
  assert.throws(() => generarSVG(op(puntos([1]), { tipo: "dispersion", ejeX: "categoria" })), /^Error: Chartree: "dispersion" necesita/);
  assert.throws(() => generarSVG(op(puntos([1]), { tipo: "dispersion", y: ["y", "y", "y", "y"] })), /^Error: Chartree: .*máximo 3/);
  assert.throws(() => generarSVG(op(puntos([1]), { ejeX: "log" })), /^Error: Chartree: .*no soportado/);
});

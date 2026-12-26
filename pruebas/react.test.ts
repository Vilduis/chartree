import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { generarSVG } from "chartree-svg";
import { Grafico } from "chartree-svg/react";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const base = {
  tipo: "barras" as const,
  datos: [{ mes: "Ene", total: 120, costo: 40 }, { mes: "Feb", total: 180, costo: 60 }],
  x: "mes" as const,
  y: ["total", "costo"] as const,
};
const paquete = JSON.parse(readFileSync("package.json", "utf8"));
const leer = (archivo: string) => readFileSync(`dist/${archivo}`, "utf8");
/** El SVG tal como lo pone el adaptador, con el alto reservado. */
const conAlto = (svg: string) =>
  svg.replace('width="100%"', 'width="100%" height="320" display="block" preserveAspectRatio="xMinYMin"');

test("React en servidor: el SVG de generarSVG en el contenedor, con «Ver datos»", () => {
  const html = renderToString(createElement(Grafico, { ...base, id: "g", className: "c", style: { margin: 4 } }));
  assert.ok(html.startsWith('<div id="g" class="c" style="margin:4px">'), html.slice(0, 80));
  assert.ok(html.includes(conAlto(generarSVG(base))));
  assert.match(html, /<summary>Ver datos<\/summary>/);
  assert.doesNotMatch(renderToString(createElement(Grafico, { ...base, verDatos: false })), /<details/);
  assert.throws(() => renderToString(createElement(Grafico, { ...base, tipo: "nada" as never })), /Chartree:/);
});

test("cada entrada del paquete tiene su código y sus tipos", () => {
  assert.deepEqual(Object.keys(paquete.exports), [".", "./react"]);
  for (const entrada of Object.values<{ types: string; default: string }>(paquete.exports))
    for (const archivo of [entrada.types, entrada.default]) assert.ok(existsSync(archivo), archivo);
  assert.equal(paquete.dependencies, undefined);
  assert.ok(paquete.peerDependenciesMeta.react.optional);
});

test("React: \"use client\" es lo primero del archivo compilado", () => {
  assert.ok(leer("react.js").startsWith('"use client";'));
});

test("el núcleo no se duplica ni depende de React", () => {
  assert.doesNotMatch(leer("chartree.js"), /\b(import|from)\s*["']/);
  assert.match(leer("react.js"), /from"\.\/chartree\.js"/);
  assert.doesNotMatch(leer("react.js"), /tipo no soportado/);
  assert.doesNotMatch(leer("index.d.ts") + leer("tipos.d.ts") + leer("grafico.d.ts"), /"react"/);
});

test("al empaquetar, el componente de React sin usar se descarta", async () => {
  const { outputFiles } = await build({
    stdin: { contents: 'import { Grafico } from "chartree-svg/react"', resolveDir: "." },
    bundle: true, write: false, format: "esm", external: ["react"],
  });
  assert.doesNotMatch(outputFiles[0]!.text, /suppressHydrationWarning/);
});

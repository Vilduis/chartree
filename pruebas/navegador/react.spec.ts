import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { Grafico } from "chartree-svg/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

const datos = [
  { mes: "Ene", total: 120, costo: 40 },
  { mes: "Feb", total: 90, costo: 60 },
  { mes: "Mar", total: 180, costo: 90 },
];

let codigo: string;
test.beforeAll(async () => {
  // En memoria y con los avisos de desarrollo de React.
  const { outputFiles } = await build({
    entryPoints: ["pruebas/navegador/arnes/react.ts"],
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
    define: { "process.env.NODE_ENV": '"development"' },
  });
  codigo = outputFiles[0]!.text;
});

const base = { tipo: "barras", datos, x: "mes", y: "total", titulo: "Ventas" } as const;

/** Abre una página con `cuerpo` y devuelve los errores y avisos que vayan saliendo en ella. */
async function abrir(page: Page, cuerpo = '<div id="g" style="width:640px"></div>') {
  const avisos: string[] = [];
  page.on("pageerror", (e) => avisos.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") avisos.push(m.text());
  });
  // Cuenta los observadores de tamaño vivos, para detectar gráficos sin destruir.
  await page.addInitScript(() => {
    const vivos = new Set<ResizeObserver>();
    Object.assign(window, { observadores: vivos });
    window.ResizeObserver = class extends ResizeObserver {
      observe(el: Element) {
        vivos.add(this);
        super.observe(el);
      }
      disconnect() {
        vivos.delete(this);
        super.disconnect();
      }
    };
  });
  await page.route("http://chartree.test/", (ruta) =>
    ruta.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style>${cuerpo}`,
    }),
  );
  await page.goto("http://chartree.test/");
  return avisos;
}

const observadores = (page: Page) =>
  page.evaluate(() => (window as unknown as { observadores: Set<ResizeObserver> }).observadores.size);

/** Recuerda el SVG actual, para saber después si se volvió a dibujar. */
const marcarSVG = (page: Page) =>
  page.evaluate(() => Object.assign(window, { svgAntes: document.querySelector("svg") }));

const mismoSVG = (page: Page) =>
  page.evaluate(() => (window as unknown as { svgAntes: Element }).svgAntes === document.querySelector("svg"));

/** Página con React y el gráfico montado con `base` más `cambios`, sin funciones. */
async function montar(page: Page, cambios: object = {}) {
  const avisos = await abrir(page);
  await page.addScriptTag({ content: codigo });
  await page.evaluate((props) => {
    (window as any).props = props;
    (window as any).R.pintar(props);
  }, { ...base, ...cambios });
  return avisos;
}

/** Vuelve a renderizar con las props anteriores más las que devuelva `cambios` en la página. */
const repintar = (page: Page, cambios: string) =>
  page.evaluate((codigoCambios) => {
    const w = window as any;
    w.props = { ...w.props, ...new Function(`return (${codigoCambios})`)() };
    w.R.pintar(w.props);
  }, cambios);

test("StrictMode: un solo gráfico y un solo observador; al desmontar no queda nada", async ({ page }) => {
  const avisos = await montar(page, { className: "clase", id: "caja", style: { padding: 4 } });
  await expect(page.locator("#caja.clase svg")).toHaveCount(1);
  await expect(page.locator("#caja details")).toHaveCount(1);
  await expect(page.locator("#caja [role=group]")).toHaveCount(1);
  expect(await observadores(page)).toBe(1);
  await page.evaluate(() => (window as any).R.desmontar());
  await expect(page.locator("#g *")).toHaveCount(0);
  expect(await observadores(page)).toBe(0);
  expect(avisos).toEqual([]);
});

test("un render con opciones equivalentes no redibuja ni cierra el globo", async ({ page }) => {
  await montar(page);
  const clics = () => page.evaluate(() => (window as any).clics);
  await page.evaluate(() => Object.assign(window, { clics: [] }));
  const conObjetos = (quien: string) => `{
    tema: { color: "verde" }, colores: ["red"], ejeY: { min: 0 }, referencias: [{ valor: 100 }], y: ["total"],
    nombres: { total: "Total" }, alHacerClic: (c) => window.clics.push("${quien} " + c.categoria),
  }`;
  await repintar(page, conObjetos("uno"));
  await page.locator("#g [role=group]").focus();
  await page.keyboard.press("Home");
  await marcarSVG(page);
  await repintar(page, conObjetos("dos"));
  expect(await mismoSVG(page)).toBe(true);
  await expect(page.locator("#g [role=status]")).toBeVisible();
  await page.keyboard.press("Enter");
  expect(await clics()).toEqual(["dos Ene"]);
  await repintar(page, "{ tema: { color: 'rojo' } }");
  expect(await mismoSVG(page)).toBe(false);
});

test("`datos` se compara por referencia y una función `formato` nueva redibuja", async ({ page }) => {
  await montar(page);
  await marcarSVG(page);
  await repintar(page, "{ datos: window.props.datos }");
  expect(await mismoSVG(page)).toBe(true);
  await repintar(page, "{ datos: [...window.props.datos] }");
  expect(await mismoSVG(page)).toBe(false);
  await repintar(page, "{ formato: (v) => 'a' + v }");
  await expect(page.locator("#g svg")).toContainText("a50");
  await repintar(page, "{ formato: (v) => 'b' + v }");
  await expect(page.locator("#g svg")).toContainText("b50");
});

test("una prop que desaparece vuelve a su valor por defecto", async ({ page }) => {
  await montar(page, { verDatos: false, titulo: "Ventas", alto: 200 });
  await page.evaluate(() => Object.assign((window as any).props, { alHacerClic: () => {} }));
  await repintar(page, "{}");
  const lienzo = page.locator("#g [role=group]");
  await expect(lienzo).toHaveAttribute("aria-label", /Enter/);
  await expect(page.locator("#g details")).toHaveCount(0);
  await page.evaluate(() => {
    const w = window as any;
    const { verDatos, titulo, alto, alHacerClic, ...resto } = w.props;
    w.props = resto;
    w.R.pintar(resto);
  });
  await expect(page.locator("#g details")).toHaveCount(1);
  await expect(page.locator("#g svg")).not.toContainText("Ventas");
  await expect(page.locator("#g svg")).toHaveAttribute("viewBox", "0 0 640 320");
  await expect(lienzo).not.toHaveAttribute("aria-label", /Enter/);
});

test("`ref` exporta y descarga", async ({ page }) => {
  await montar(page);
  const svg = await page.evaluate(async () => (await (window as any).R.control.current.exportar("svg")).text());
  expect(svg).toContain("<svg");
  const descarga = page.waitForEvent("download");
  await page.evaluate(() => (window as any).R.control.current.descargar("ventas.png"));
  expect((await descarga).suggestedFilename()).toBe("ventas.png");
});

for (const [momento, inicial, cambio] of [
  ["al montar", { tipo: "nada" }, "{}"],
  ["al actualizar", {}, "{ tipo: 'nada' }"],
  ["con un `alHacerClic` que no es función", { alHacerClic: 5 }, "{}"],
] as const)
  test(`un error de opciones llega al error boundary ${momento}`, async ({ page }) => {
    await montar(page, inicial);
    await repintar(page, cambio);
    await expect(page.locator("#error")).toContainText("Chartree:");
    expect(await observadores(page)).toBe(0);
  });

test("hidratación: sin avisos, sin salto de alto y sin volver a tocar el gráfico", async ({ page }) => {
  // Servidor y navegador escriben distinto los números, como puede pasar entre Node y un navegador.
  const servidor = renderToString(createElement(Grafico, { ...base, formato: (v) => `S${v}` }));
  const avisos = await abrir(page, `<div id="g" style="width:900px">${servidor}</div>`);
  await expect(page.locator("#g svg")).toContainText("S50");
  const antes = (await page.locator("#g > div").boundingBox())!.height;
  await page.addScriptTag({ content: codigo });
  await page.evaluate((props) => {
    const w = window as any;
    w.props = { ...props, formato: (v: number) => `C${v}` };
    w.R.hidratar(w.props);
  }, base);
  await expect(page.locator("#g [role=group] svg")).toContainText("C50");
  await expect(page.locator("#g svg")).toHaveCount(1);
  expect((await page.locator("#g > div").boundingBox())!.height).toBeCloseTo(antes, 0);
  await marcarSVG(page);
  await repintar(page, "{ className: 'otra' }");
  await expect(page.locator("#g > div.otra")).toHaveCount(1);
  expect(await mismoSVG(page)).toBe(true);
  await expect(page.locator("#g > div > *")).toHaveCount(2);
  expect(avisos).toEqual([]);
});

test("hidratación en un contenedor más ancho: el título no se mueve", async ({ page }) => {
  const servidor = renderToString(createElement(Grafico, base));
  await abrir(page, `<div id="g" style="width:900px">${servidor}</div>`);
  const medir = () => page.evaluate(() => {
    const { x, y } = document.querySelector("#g svg text")!.getBoundingClientRect();
    return { x, y, alto: document.querySelector("#g > div")!.getBoundingClientRect().height };
  });
  const antes = await medir();
  await page.addScriptTag({ content: codigo });
  await page.evaluate((props) => (window as any).R.hidratar(props), base);
  await expect(page.locator("#g [role=group] svg")).toHaveAttribute("viewBox", "0 0 900 320");
  const despues = await medir();
  expect(Math.abs(despues.x - antes.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(despues.y - antes.y)).toBeLessThanOrEqual(1);
  expect(despues.alto).toBeCloseTo(antes.alto, 0);
});

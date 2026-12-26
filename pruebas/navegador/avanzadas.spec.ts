import { expect, test, type Page } from "@playwright/test";
import type { Clic, crearGrafico, Grafico, Opciones } from "../../src/index.ts";

declare global {
  interface Window {
    Chartree: { crearGrafico: typeof crearGrafico };
    grafico: Grafico<any>;
    datos: any[];
    clics: Clic<any>[];
  }
}

const datos = [
  { mes: "Ene", total: 120, costo: 40 },
  { mes: "Feb", total: null, costo: 60 },
  { mes: "Mar", total: 180, costo: 90 },
];

/** Crea el gráfico con un `alHacerClic` que anota cada aviso y el índice de `fila` en `datos`. */
async function abrir(page: Page, cambios: Partial<Opciones<any>> = {}, conClic = true) {
  await page.route("http://chartree.test/", (ruta) =>
    ruta.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><div id="g" style="width:640px"></div><div style="height:2000px"></div>',
    }),
  );
  await page.goto("http://chartree.test/");
  await page.addScriptTag({ path: "dist/chartree.global.js" });
  await page.evaluate(([op, conClic]) => {
    window.clics = [];
    window.datos = op.datos as any[];
    const alHacerClic = (c: Clic<any>) => {
      const { fila, ...resto } = c;
      window.clics.push("fila" in c ? { ...resto, fila: window.datos.indexOf(fila) } : resto);
    };
    window.grafico = window.Chartree.crearGrafico("#g", conClic ? { ...op, alHacerClic } : op);
  }, [{ tipo: "barras", titulo: "Ventas", datos, x: "mes", y: "total", ...cambios } as Opciones<any>, conClic] as const);
  return {
    lienzo: page.locator("#g [role=group]"),
    svg: page.locator("#g svg"),
    globo: page.locator("#g [role=status]"),
  };
}

const clics = (page: Page) => page.evaluate(() => window.clics.splice(0));

/** Puntos de la pantalla a partir del trazado `n` que cumple el selector: el centro de cada subtrazado. */
const centros = (page: Page, selector: string, n = 0) =>
  page.locator(selector).nth(n).evaluate((el) => {
    const svg = (el as SVGPathElement).ownerSVGElement!.getBoundingClientRect();
    return el.getAttribute("d")!.split(/(?=M)/).map((d) => {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", d);
      el.parentNode!.append(p);
      const c = p.getBBox();
      p.remove();
      return { x: svg.x + c.x + c.width / 2, y: svg.y + c.y + c.height / 2 };
    });
  });

const BARRAS = "#g svg > path[fill]";
const PUNTOS = '#g svg g path[stroke-width="8"]';

test("clic en una barra: un aviso con la fila original; fuera de los datos, ninguno", async ({ page }) => {
  const { svg, lienzo } = await abrir(page);
  const [ene, mar] = await centros(page, BARRAS);
  await page.mouse.click(ene!.x, ene!.y);
  expect(await clics(page)).toEqual([{ fila: 0, categoria: "Ene", campo: "total", serie: "total", valor: 120 }]);
  await page.mouse.click(mar!.x, mar!.y);
  expect((await clics(page))[0]).toMatchObject({ fila: 2, valor: 180 });
  const caja = (await svg.boundingBox())!;
  await page.mouse.click(caja.x + caja.width / 2, caja.y + 50); // categoría sin barra
  expect(await clics(page)).toEqual([{ fila: 1, categoria: "Feb" }]);
  await page.mouse.click(caja.x + 40, caja.y + 14); // título
  await page.mouse.click(caja.x + 8, caja.y + 150); // eje de valores
  await page.mouse.click(mar!.x, caja.y + caja.height - 6); // eje X
  expect(await clics(page)).toEqual([]);
  await expect(lienzo).toHaveAttribute("aria-label", /y Enter para elegir$/);
});

test("el cursor es pointer solo sobre datos y con función", async ({ page }) => {
  const { svg, lienzo } = await abrir(page);
  const [ene] = await centros(page, BARRAS);
  await page.mouse.move(ene!.x, ene!.y);
  await expect(lienzo).toHaveCSS("cursor", "pointer");
  const caja = (await svg.boundingBox())!;
  await page.mouse.move(caja.x + 40, caja.y + 14);
  await expect(lienzo).toHaveCSS("cursor", "auto");
  await page.mouse.move(ene!.x, ene!.y);
  await page.evaluate(() => window.grafico.actualizar({ alHacerClic: undefined }));
  await expect(lienzo).toHaveCSS("cursor", "auto");
  await page.mouse.move(ene!.x + 1, ene!.y);
  await expect(lienzo).toHaveCSS("cursor", "auto");
});

test("apiladas y horizontales devuelven el dato que muestra el globo", async ({ page }) => {
  const { globo } = await abrir(page, { y: ["total", "costo"], apilado: true, nombres: { costo: "Costo" } });
  const costo = await centros(page, BARRAS, 1);
  await page.mouse.click(costo[2]!.x, costo[2]!.y);
  expect(await clics(page)).toEqual([{ fila: 2, categoria: "Mar", campo: "costo", serie: "Costo", valor: 90 }]);
  await expect(globo).toContainText("90 Costo");
  await page.evaluate(() => window.grafico.actualizar({ apilado: false, horizontal: true }));
  const total = await centros(page, BARRAS, 0);
  await page.mouse.click(total[1]!.x, total[1]!.y);
  expect(await clics(page)).toEqual([{ fila: 2, categoria: "Mar", campo: "total", serie: "total", valor: 180 }]);
});

for (const tipo of ["lineas", "area"] as const)
  test(`clic en ${tipo}: la serie del punto más cercano`, async ({ page }) => {
    await abrir(page, { tipo, y: ["total", "costo"] });
    const costo = await centros(page, PUNTOS, 1);
    await page.mouse.click(costo[2]!.x, costo[2]!.y + 6);
    expect(await clics(page)).toEqual([{ fila: 2, categoria: "Mar", campo: "costo", serie: "costo", valor: 90 }]);
  });

test("eje de fechas desordenado y dispersión: la fila es el objeto original", async ({ page }) => {
  const filas = [{ f: "2026-03-01", v: 30 }, { f: "nada", v: 99 }, { f: "2026-01-01", v: 10 }, { f: "2026-02-01", v: 80 }];
  await abrir(page, { tipo: "lineas", ejeX: "fecha", datos: filas, x: "f", y: "v" });
  const puntos = await centros(page, '#g svg g path[stroke-width="8"]');
  await page.mouse.click(puntos[0]!.x, puntos[0]!.y);
  expect((await clics(page))[0]).toMatchObject({ fila: 2, valor: 10, categoria: "1 ene 2026" });
  await page.evaluate(() => window.grafico.actualizar({ tipo: "dispersion", ejeX: "fecha" }));
  const nube = await centros(page, '#g svg > path[stroke-width="8"]');
  await page.mouse.click(nube[2]!.x, nube[2]!.y);
  expect((await clics(page))[0]).toMatchObject({ fila: 0, valor: 30 });
});

test("porciones: «Otros» sin fila ni campo, y el hueco de la dona no avisa", async ({ page }) => {
  const filas = Array.from({ length: 10 }, (_, i) => ({ c: `c${i}`, v: 10 - i }));
  const { lienzo, svg } = await abrir(page, { tipo: "dona", datos: filas, x: "c", y: "v" });
  await lienzo.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  expect(await clics(page)).toEqual([{ categoria: "Otros", serie: "v", valor: 6 }]);
  const porciones = await page.locator("#g svg > path[fill]").count();
  expect(porciones).toBe(8);
  // Un punto del aro, justo a la derecha de las 12: la primera porción.
  const punto = await page.locator("#g svg > path[fill]").first().evaluate((el) => {
    const s = (el as SVGPathElement).ownerSVGElement!.getBoundingClientRect();
    const c = (el as SVGPathElement).getBBox();
    return { x: s.x + c.x + 8, y: s.y + c.y + 8, cx: s.x + c.x };
  });
  await page.mouse.click(punto.x, punto.y);
  expect((await clics(page))[0]).toMatchObject({ fila: 0, categoria: "c0", campo: "v", valor: 10 });
  const caja = (await svg.boundingBox())!;
  await page.mouse.click(punto.cx, caja.y + caja.height / 2 + 10); // centro
  expect(await clics(page)).toEqual([]);
});

test("Enter y Espacio eligen el resaltado sin desplazar la página", async ({ page }) => {
  const { lienzo } = await abrir(page);
  await lienzo.focus();
  await page.keyboard.press("Enter"); // nada resaltado
  expect(await clics(page)).toEqual([]);
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await page.keyboard.press(" ");
  const ene = { fila: 0, categoria: "Ene", campo: "total", serie: "total", valor: 120 };
  expect(await clics(page)).toEqual([ene, ene]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  expect(await clics(page)).toEqual([{ fila: 1, categoria: "Feb", campo: "total", serie: "total" }]);
  await page.evaluate(() => window.grafico.actualizar({ y: ["total", "costo"] }));
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  expect(await clics(page)).toEqual([{ fila: 2, categoria: "Mar" }]);
});

test("se añade, cambia y quita con actualizar, y destruir lo retira", async ({ page }) => {
  const { lienzo } = await abrir(page, {}, false);
  await expect(lienzo).not.toHaveAttribute("aria-label", /Enter/);
  const [ene] = await centros(page, BARRAS);
  await page.evaluate(() => window.grafico.actualizar({ alHacerClic: () => window.clics.push({ categoria: "uno" }) }));
  await page.mouse.click(ene!.x, ene!.y);
  await page.evaluate(() => window.grafico.actualizar({ alHacerClic: () => window.clics.push({ categoria: "dos" }) }));
  await page.mouse.click(ene!.x, ene!.y);
  const error = await page.evaluate(() => {
    try {
      window.grafico.actualizar({ alHacerClic: 5 as never });
    } catch (e) {
      return (e as Error).message;
    }
  });
  expect(error).toContain("`alHacerClic`");
  await page.mouse.click(ene!.x, ene!.y);
  expect((await clics(page)).map((c) => c.categoria)).toEqual(["uno", "dos", "dos"]);
  await page.evaluate(() => window.grafico.actualizar({ alHacerClic: undefined }));
  await page.mouse.click(ene!.x, ene!.y);
  await expect(lienzo).not.toHaveAttribute("aria-label", /Enter/);
  const trasDestruir = await page.evaluate(() => {
    window.grafico.actualizar({ alHacerClic: () => window.clics.push({ categoria: "tarde" }) });
    const viejo = document.querySelector<HTMLElement>("#g [role=group]")!;
    window.grafico.destruir();
    viejo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    return viejo.isConnected;
  });
  expect(trasDestruir).toBe(false);
  expect(await clics(page)).toEqual([]);
});

test("un error en la función del usuario se informa y el gráfico sigue", async ({ page }) => {
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const { lienzo, globo } = await abrir(page);
  await page.evaluate(() =>
    window.grafico.actualizar({ alHacerClic: () => { throw new Error("fallo propio"); } }));
  await lienzo.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await expect(globo).toContainText("Feb");
  await expect.poll(() => errores.join()).toContain("fallo propio");
});

test("en datos agrupados por píxel, el clic y el globo coinciden", async ({ page }) => {
  const filas = Array.from({ length: 5000 }, (_, i) => ({ m: `c${i}`, v: i === 2500 ? 900 : 10 + (i % 7) }));
  const { svg, globo } = await abrir(page, { datos: filas, x: "m", y: "v" });
  const caja = (await svg.boundingBox())!;
  for (const fx of [0.3, 0.5, 0.8]) {
    await page.mouse.click(caja.x + caja.width * fx, caja.y + caja.height - 27); // al pie: ahí toda barra está
    const [clic] = await clics(page);
    await expect(globo).toContainText(clic!.categoria);
    expect(clic!.valor).toBe(filas[clic!.fila as unknown as number]!.v);
    expect(clic!.campo).toBe("v");
  }
});

test.describe("táctil", () => {
  test.use({ hasTouch: true });
  test("un toque avisa una sola vez", async ({ page }) => {
    await abrir(page);
    const [ene] = await centros(page, BARRAS);
    await page.touchscreen.tap(ene!.x, ene!.y);
    await expect.poll(() => page.evaluate(() => window.clics.length)).toBe(1);
  });
});

test("combinado: globo con las dos series, resaltado con banda y círculo, clic y exportación", async ({ page }) => {
  const { lienzo, globo, svg } = await abrir(page, {
    y: ["total", "costo"], tipos: { costo: "lineas" }, referencias: [{ valor: 250, texto: "Meta" }],
  });
  await lienzo.focus();
  await page.keyboard.press("Home");
  await expect(globo.locator("strong")).toHaveText(["120", "40"]);
  await expect(page.locator("#g [data-marca] > path")).toHaveCount(1);
  await expect(page.locator("#g [data-marca] > circle")).toHaveCount(1);
  await expect(svg).toContainText("Meta");
  await expect(svg).toHaveAttribute("aria-label", /Referencia Meta: 250/);
  const costo = await centros(page, PUNTOS);
  await page.mouse.click(costo[1]!.x, costo[1]!.y);
  expect((await clics(page))[0]).toMatchObject({ fila: 1, campo: "costo", valor: 60 });
  const texto = await page.evaluate(async () => (await window.grafico.exportar("svg")).text());
  expect(texto).not.toMatch(/var\(|light-dark\(|="Canvas"/);
  await page.evaluate(async () => window.grafico.exportar("png"));
  await page.getByText("Ver datos").click();
  await expect(page.locator("#g tbody tr")).toHaveCount(3);
});

test("un error en `tipos` o `referencias` conserva el gráfico", async ({ page }) => {
  const { svg } = await abrir(page, { y: ["total", "costo"], tipos: { costo: "lineas" } });
  const antes = await svg.innerHTML();
  for (const mala of [{ horizontal: true }, { referencias: [{ valor: NaN }] }, { y: ["total"] }, { tipos: { total: "x" } }]) {
    const fallo = await page.evaluate((op) => {
      try {
        window.grafico.actualizar(op as never);
      } catch {
        return true;
      }
    }, mala);
    expect(fallo, JSON.stringify(mala)).toBe(true);
    expect(await svg.innerHTML()).toBe(antes);
  }
});

test("el halo queda detrás de las letras, en pantalla y al exportar a SVG y PNG", async ({ page }) => {
  await abrir(page, {
    referencias: [{ valor: 100, texto: "MMMMMMMM", color: "rgb(255, 0, 0)" }],
    colores: ["rgb(0, 0, 255)"],
  });
  const texto = page.locator("#g svg text", { hasText: "MMMMMMMM" });
  await expect(texto).toHaveCount(1);
  await expect(texto).toHaveCSS("paint-order", /^stroke/);

  /** Píxeles del PNG exportado con el color de la referencia. */
  const contarRojos = () =>
    page.evaluate(async () => {
      const imagen = await createImageBitmap(await window.grafico.exportar("png", { escala: 2, fondo: "white" }));
      const c = Object.assign(document.createElement("canvas"), { width: imagen.width, height: imagen.height }).getContext("2d")!;
      c.drawImage(imagen, 0, 0);
      const p = c.getImageData(0, 0, imagen.width, imagen.height).data;
      let rojos = 0;
      for (let i = 0; i < p.length; i += 4) if (p[i]! > 240 && p[i + 1]! < 15 && p[i + 2]! < 15) rojos++;
      return rojos;
    });
  const svg = await page.evaluate(async () => (await window.grafico.exportar("svg")).text());
  expect(svg.match(/>MMMMMMMM</g)).toHaveLength(1);
  expect(svg).toContain('paint-order="stroke"');
  const conTexto = await contarRojos();
  await page.evaluate(() => window.grafico.actualizar({ referencias: [{ valor: 100, color: "rgb(255, 0, 0)" }] }));
  // Con el contorno por encima, las letras de 12px quedarían casi tapadas y no sumarían rojo.
  expect(conTexto - (await contarRojos())).toBeGreaterThan(200);
});

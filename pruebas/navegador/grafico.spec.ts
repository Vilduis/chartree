import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { crearGrafico, Grafico, Opciones } from "../../src/index.ts";

declare global {
  interface Window {
    Chartree: { crearGrafico: typeof crearGrafico };
    grafico: Grafico<any>;
  }
}

const datos = [
  { mes: "Ene", total: 120, costo: 40 },
  { mes: "Feb", total: null, costo: 60 },
  { mes: "Mar", total: 180, costo: 90 },
];
const base: Opciones<any> = { tipo: "barras", titulo: "Ventas", datos, x: "mes", y: "total" };

/** Abre una página vacía con la librería compilada y crea el gráfico en `window.grafico`. */
async function abrir(page: Page, cambios: Partial<Opciones<any>> = {}) {
  // Una URL real, no about:blank: así funcionan blobs y descargas.
  await page.route("http://chartree.test/", (ruta) =>
    ruta.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><div id="g" style="width:640px"></div>',
    }),
  );
  await page.goto("http://chartree.test/");
  await page.addScriptTag({ path: "dist/chartree.global.js" });
  await page.evaluate((op) => {
    window.grafico = window.Chartree.crearGrafico("#g", op);
  }, { ...base, ...cambios });
  return {
    lienzo: page.locator("#g [role=group]"),
    svg: page.locator("#g svg"),
    globo: page.locator("#g [role=status]"),
    marca: page.locator("#g [data-marca] > *"),
  };
}

test("el ratón muestra el valor y al salir lo oculta", async ({ page }) => {
  const { svg, globo, marca } = await abrir(page);
  await expect(globo).toBeHidden();
  const caja = (await svg.boundingBox())!;
  await page.mouse.move(caja.x + caja.width - 60, caja.y + caja.height / 2);
  await expect(globo).toBeVisible();
  await expect(globo).toContainText("Mar");
  await expect(globo.locator("strong")).toHaveText("180");
  await expect(globo).toHaveAttribute("aria-live", "off");
  await expect(marca).toHaveCount(1);
  await page.mouse.move(caja.x + 10, caja.y + caja.height + 200);
  await expect(globo).toBeHidden();
  await expect(marca).toHaveCount(0);
});

test("el globo nunca sale del gráfico", async ({ page }) => {
  const { lienzo, svg, globo } = await abrir(page, { y: ["total", "costo"] });
  const caja = (await svg.boundingBox())!;
  for (const fx of [0.12, 0.5, 0.97])
    for (const fy of [0.2, 0.5, 0.85]) {
      await page.mouse.move(caja.x + caja.width * fx, caja.y + caja.height * fy);
      await expect(globo).toBeVisible();
      const g = (await globo.boundingBox())!;
      const l = (await lienzo.boundingBox())!;
      expect(g.x).toBeGreaterThanOrEqual(l.x - 1);
      expect(g.y).toBeGreaterThanOrEqual(l.y - 1);
      expect(g.x + g.width).toBeLessThanOrEqual(l.x + l.width + 1);
      expect(g.y + g.height).toBeLessThanOrEqual(l.y + l.height + 1);
    }
});

test("el teclado recorre los valores, los anuncia y Escape oculta", async ({ page }) => {
  const { lienzo, globo } = await abrir(page);
  await lienzo.focus();
  await page.keyboard.press("ArrowRight");
  await expect(globo).toContainText("Ene");
  await expect(globo).toHaveAttribute("aria-live", "polite");
  await page.keyboard.press("ArrowRight");
  await expect(globo).toContainText("Feb");
  await expect(globo.locator("strong")).toHaveText("sin dato");
  await page.keyboard.press("End");
  await expect(globo).toContainText("Mar");
  await page.keyboard.press("ArrowRight"); // no pasa del último
  await expect(globo).toContainText("Mar");
  await page.keyboard.press("Home");
  await expect(globo).toContainText("Ene");
  await page.keyboard.press("Escape");
  await expect(globo).toBeHidden();
  await page.keyboard.press("ArrowLeft"); // sin selección, empieza por el final
  await expect(globo).toContainText("Mar");
  await lienzo.blur();
  await expect(globo).toBeHidden();
});

test("arriba y abajo solo recorren las barras horizontales", async ({ page }) => {
  const { lienzo, globo } = await abrir(page);
  await lienzo.focus();
  await page.keyboard.press("ArrowDown");
  await expect(globo).toBeHidden();
  await page.evaluate(() => window.grafico.actualizar({ horizontal: true }));
  await page.keyboard.press("ArrowDown");
  await expect(globo).toContainText("Ene");
  await page.keyboard.press("ArrowDown");
  await expect(globo).toContainText("Feb");
  await page.keyboard.press("ArrowUp");
  await expect(globo).toContainText("Ene");
});

test("las barras apiladas muestran el total", async ({ page }) => {
  const { lienzo, globo } = await abrir(page, { y: ["total", "costo"], apilado: true });
  await lienzo.focus();
  await page.keyboard.press("Home");
  await expect(globo.locator("strong")).toHaveText(["120", "40", "160"]);
  await expect(globo).toContainText("Total");
});

test("la tabla solo existe mientras está abierta", async ({ page }) => {
  await abrir(page);
  const tabla = page.locator("#g table");
  await expect(tabla).toHaveCount(0);
  await page.getByText("Ver datos").click();
  await expect(tabla.locator("tbody tr")).toHaveCount(3);
  await expect(tabla).toContainText("sin dato");
  await page.getByText("Ver datos").click();
  await expect(tabla).toHaveCount(0);
});

test("actualizar cambia lo indicado y un error conserva el gráfico", async ({ page }) => {
  const { svg } = await abrir(page);
  await page.evaluate(() => window.grafico.actualizar({ titulo: "Nuevo" }));
  await expect(svg).toContainText("Nuevo");
  await expect(svg).toContainText("Mar");
  const antes = await svg.innerHTML();
  const error = await page.evaluate(() => {
    try {
      window.grafico.actualizar({ tipo: "nada" as never });
    } catch (e) {
      return (e as Error).message;
    }
  });
  expect(error).toContain("tipo no soportado");
  expect(await svg.innerHTML()).toBe(antes);
  // Las opciones inválidas no deben quedar guardadas.
  await page.evaluate(() => window.grafico.actualizar({ titulo: "Otro" }));
  await expect(svg).toContainText("Otro");
});

test("se adapta al ancho del contenedor", async ({ page }) => {
  const { svg } = await abrir(page);
  await expect(svg).toHaveAttribute("viewBox", /^0 0 640 /);
  await page.evaluate(() => (document.querySelector<HTMLElement>("#g")!.style.width = "400px"));
  await expect(svg).toHaveAttribute("viewBox", /^0 0 400 /);
});

test("después de destruir, actualizar no dibuja y destruir se puede repetir", async ({ page }) => {
  await abrir(page);
  const cambios = await page.evaluate(async () => {
    const lienzo = document.querySelector("#g [role=group]")!;
    window.grafico.destruir();
    const antes = lienzo.innerHTML;
    window.grafico.actualizar({ titulo: "Tarde" });
    window.grafico.destruir();
    return lienzo.innerHTML !== antes;
  });
  expect(cambios).toBe(false);
  await expect(page.locator("#g > *")).toHaveCount(0);
});

test("después de destruir, exportar y descargar dan un error claro", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => window.grafico.destruir());
  const mensaje = "no se puede exportar un gráfico destruido";
  await expect(page.evaluate(() => window.grafico.exportar("svg"))).rejects.toThrow(mensaje);
  await expect(page.evaluate(() => window.grafico.exportar("png"))).rejects.toThrow(mensaje);
  await expect(page.evaluate(() => window.grafico.descargar("ventas.png"))).rejects.toThrow(mensaje);
});

test("exporta un SVG independiente de la página", async ({ page }) => {
  const { lienzo } = await abrir(page);
  await lienzo.focus();
  await page.keyboard.press("Home"); // la marca de selección no debe exportarse
  const { tipo, texto } = await page.evaluate(async () => {
    const blob = await window.grafico.exportar("svg", { fondo: "red" });
    return { tipo: blob.type, texto: await blob.text() };
  });
  expect(tipo).toBe("image/svg+xml");
  expect(texto).toContain('width="640"');
  expect(texto).toContain('fill="red"');
  expect(texto).not.toContain("data-marca");
  expect(texto).not.toMatch(/(fill|stroke)="(|[^"]*(var|light-dark)\([^"]*)"/);
});

test("exporta un PNG con la escala y los colores del gráfico", async ({ page }) => {
  await abrir(page, { colores: ["rgb(255, 0, 0)"] });
  const png = await page.evaluate(async () => {
    const blob = await window.grafico.exportar("png", { escala: 3, fondo: "rgb(0, 0, 255)" });
    const imagen = await createImageBitmap(blob);
    const lienzo = document.createElement("canvas");
    lienzo.width = imagen.width;
    lienzo.height = imagen.height;
    const c = lienzo.getContext("2d")!;
    c.drawImage(imagen, 0, 0);
    const p = c.getImageData(0, 0, imagen.width, imagen.height).data;
    let rojos = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i]! > 250 && p[i + 1]! < 5 && p[i + 2]! < 5) rojos++;
    return { tipo: blob.type, ancho: imagen.width, esquina: [...p.slice(0, 4)], rojos };
  });
  expect(png.tipo).toBe("image/png");
  expect(png.ancho).toBe(1920);
  expect(png.esquina).toEqual([0, 0, 255, 255]);
  expect(png.rojos).toBeGreaterThan(1000);
});

test("descarga con el nombre indicado y rechaza otras extensiones", async ({ page }) => {
  await abrir(page);
  for (const [nombre, inicio] of [["ventas.png", "\x89PNG"], ["ventas.svg", "<svg"]] as const) {
    const espera = page.waitForEvent("download");
    await page.evaluate((n) => window.grafico.descargar(n), nombre);
    const descarga = await espera;
    expect(descarga.suggestedFilename()).toBe(nombre);
    expect((await readFile(await descarga.path())).toString("latin1").startsWith(inicio)).toBe(true);
  }
  await expect(page.evaluate(() => window.grafico.descargar("ventas.gif"))).rejects.toThrow("terminar en .png o .svg");
});

/** Color calculado de un elemento, como lo ve quien mira la página. */
const colorVisto = (page: Page, selector: string, propiedad: "fill" | "color" | "backgroundColor") =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el)[p], propiedad);

for (const pagina of ["light", "dark"] as const)
  test(`tema.modo manda sobre una página ${pagina}, y «Ver datos» sigue a la página`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: pagina });
    const { lienzo } = await abrir(page, { tema: { modo: "claro", color: "verde" } });
    await page.addStyleTag({ content: ":root{color-scheme:light dark}" });
    const barra = "#g svg path[fill]";
    const verDatos = await colorVisto(page, "#g summary", "color");
    // El tono exacto depende del navegador: importa que contraste con la página.
    const brillo = Number(verDatos.match(/\d+/)![0]);
    expect(pagina === "light" ? brillo < 40 : brillo > 215).toBe(true);
    await lienzo.focus();
    await page.keyboard.press("Home");
    expect(await colorVisto(page, barra, "fill")).toBe("rgb(0, 138, 23)");
    const globoClaro = await colorVisto(page, "#g [role=status]", "backgroundColor");
    expect(globoClaro).toBe("rgb(255, 255, 255)");

    await page.evaluate(() => window.grafico.actualizar({ tema: { modo: "oscuro", color: "verde" } }));
    expect(await colorVisto(page, barra, "fill")).toBe("rgb(10, 172, 35)");
    expect(await colorVisto(page, "#g [role=status]", "backgroundColor")).not.toBe(globoClaro);
    expect(await colorVisto(page, "#g summary", "color")).toBe(verDatos);

    await page.evaluate(() => window.grafico.actualizar({ tema: undefined }));
    expect(await colorVisto(page, barra, "fill")).toBe(pagina === "light" ? "rgb(37, 125, 224)" : "rgb(51, 140, 237)");
  });

test("el tema se conserva al exportar a SVG y PNG", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await abrir(page, {
    y: ["total", "costo"],
    colores: { costo: "rgb(255, 0, 255)" },
    tema: { modo: "oscuro", color: "verde", fuente: '"Mi Fuente", serif', texto: "rgb(1, 2, 3)", rejilla: "rgb(4, 5, 6)" },
  });
  const { texto, fuente, verdes, magentas } = await page.evaluate(async () => {
    const texto = await (await window.grafico.exportar("svg")).text();
    const imagen = await createImageBitmap(await window.grafico.exportar("png", { escala: 1 }));
    const c = Object.assign(document.createElement("canvas"), { width: imagen.width, height: imagen.height }).getContext("2d")!;
    c.drawImage(imagen, 0, 0);
    const p = c.getImageData(0, 0, imagen.width, imagen.height).data;
    const contar = (r: number, g: number, b: number) => {
      let n = 0;
      for (let i = 0; i < p.length; i += 4)
        if (Math.abs(p[i]! - r) < 6 && Math.abs(p[i + 1]! - g) < 6 && Math.abs(p[i + 2]! - b) < 6) n++;
      return n;
    };
    const raiz = new DOMParser().parseFromString(texto, "image/svg+xml").documentElement;
    return { texto, fuente: raiz.getAttribute("font-family"), verdes: contar(10, 172, 35), magentas: contar(255, 0, 255) };
  });
  expect(fuente).toBe('"Mi Fuente", serif');
  for (const c of ["rgb(10, 172, 35)", "rgb(255, 0, 255)", "rgb(1, 2, 3)", "rgb(4, 5, 6)"]) expect(texto).toContain(`"${c}"`);
  expect(texto).not.toMatch(/var\(|light-dark\(/);
  expect(verdes).toBeGreaterThan(500);
  expect(magentas).toBeGreaterThan(500);
});

test("tema.fuente se aplica al globo y a los datos, sin inyectar CSS, y se puede quitar", async ({ page }) => {
  await abrir(page, { tema: { fuente: "Georgia, serif" } });
  const fuentes = () =>
    page.evaluate(() =>
      ["#g svg", "#g [role=status]", "#g details"].map((s) => getComputedStyle(document.querySelector(s)!).fontFamily));
  expect(await fuentes()).toEqual(Array(3).fill("Georgia, serif"));
  await page.evaluate(() => window.grafico.actualizar({ tema: { fuente: "serif;position:fixed" } }));
  await expect(page.locator("#g [role=status]")).toHaveCSS("position", "absolute");
  await page.evaluate(() => window.grafico.actualizar({ tema: {} }));
  for (const f of await fuentes()) expect(f).toMatch(/^system-ui, ?sans-serif$/);
});

test("verDatos se oculta y vuelve con actualizar", async ({ page }) => {
  const { lienzo, svg, globo } = await abrir(page, { verDatos: false });
  const detalles = page.locator("#g details");
  await expect(detalles).toHaveCount(0);
  await expect(svg).toHaveAttribute("aria-label", /máximo 180/);
  await lienzo.focus();
  await page.keyboard.press("Home");
  await expect(globo).toContainText("Ene");

  await page.evaluate(() => window.grafico.actualizar({ verDatos: true }));
  await expect(page.locator("#g > *").last()).toHaveJSProperty("tagName", "DETAILS");
  await page.getByText("Ver datos").click();
  await expect(detalles.locator("tbody tr")).toHaveCount(3);

  // Oculto no se rellena, aunque estuviera abierto; al volver muestra los datos actuales.
  const filas = await page.evaluate(() => {
    const tabla = document.querySelector("#g details")!;
    window.grafico.actualizar({ verDatos: false });
    const ocultas = tabla.querySelectorAll("tr").length;
    window.grafico.actualizar({ datos: [{ mes: "Abr", total: 5 }] });
    return [ocultas, tabla.querySelectorAll("tr").length];
  });
  expect(filas).toEqual([0, 0]);
  await expect(detalles).toHaveCount(0);
  await page.evaluate(() => window.grafico.actualizar({ verDatos: undefined }));
  await expect(detalles.locator("tbody tr")).toHaveCount(1);
  await page.evaluate(() => {
    window.grafico.actualizar({ verDatos: false });
    window.grafico.destruir();
  });
  await expect(page.locator("#g > *")).toHaveCount(0);
});

test("un error en las opciones nuevas conserva el gráfico y las opciones", async ({ page }) => {
  const { lienzo, svg, globo } = await abrir(page, { tema: { color: "verde" }, nombres: { total: "Ventas" } });
  const antes = await svg.innerHTML();
  const malas: Partial<Opciones<any>>[] = [
    { tema: { modo: "dark" as never } }, { ejeY: { min: 5, max: 1 } }, { largoEtiqueta: 1 },
    { formato: { style: "currency" } }, { colores: { total: 5 as never }, datos: [{ mes: "Dic", total: 1 }] },
  ];
  for (const mala of malas) {
    const fallo = await page.evaluate((op) => {
      try {
        window.grafico.actualizar(op);
      } catch {
        return true;
      }
    }, mala);
    expect(fallo, JSON.stringify(mala)).toBe(true);
    expect(await svg.innerHTML()).toBe(antes);
  }
  await lienzo.focus();
  await page.keyboard.press("Home");
  await expect(globo).toContainText("Ene");
  await expect(globo).toContainText("120 Ventas");
  await page.evaluate(() => window.grafico.actualizar({ titulo: "Sigue" }));
  await expect(svg).toContainText("Sigue");
  expect(await colorVisto(page, "#g svg path[fill]", "fill")).toBe("rgb(0, 138, 23)");
});

test("`nombres` también cambia el campo de X en el globo de dispersión", async ({ page }) => {
  const { lienzo, globo } = await abrir(page, {
    tipo: "dispersion", datos: [{ px: 3, total: 4 }], x: "px", nombres: { px: "Precio", total: "Ventas" },
  });
  await lienzo.focus();
  await page.keyboard.press("Home");
  await expect(globo).toContainText("Precio: 3");
  await expect(globo).toContainText("4 Ventas");
});

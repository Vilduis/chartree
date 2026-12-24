export interface OpcionesExportar {
  /** Color CSS de fondo. Por defecto, el que se ve detrás del gráfico. */
  fondo?: string;
  /** Solo PNG: píxeles por cada píxel CSS. Por defecto 2. */
  escala?: number;
}

function fondoDe(el: Element): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const { backgroundColor } = getComputedStyle(e);
    if (backgroundColor !== "transparent" && !/^rgba\(.*, 0\)$/.test(backgroundColor)) return backgroundColor;
  }
  // Ningún ancestro pinta fondo: se ve el del navegador, que depende del tema.
  const { colorScheme } = getComputedStyle(el);
  const oscuro =
    colorScheme.includes("dark") &&
    (!colorScheme.includes("light") || matchMedia("(prefers-color-scheme: dark)").matches);
  return oscuro ? "#121212" : "#fff";
}

/** SVG independiente de la página, con los colores del tema que se está viendo. */
function aSVG(svg: SVGSVGElement, op: OpcionesExportar = {}): string {
  const copia = svg.cloneNode(true) as SVGSVGElement;
  const originales = [svg, ...svg.querySelectorAll("*")];
  [copia, ...copia.querySelectorAll("*")].forEach((el, i) => {
    // Fuera de la página no existen sus variables CSS ni su tema: se fijan los colores.
    const css = getComputedStyle(originales[i]!);
    for (const p of ["fill", "stroke"] as const) if (el.hasAttribute(p)) el.setAttribute(p, css[p]);
  });
  copia.querySelector("[data-marca]")?.remove();
  copia.removeAttribute("style");
  const { width, height } = svg.viewBox.baseVal;
  copia.setAttribute("width", String(width));
  copia.setAttribute("height", String(height));
  const fondo = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  fondo.setAttribute("width", "100%");
  fondo.setAttribute("height", "100%");
  fondo.setAttribute("fill", op.fondo ?? fondoDe(svg));
  copia.prepend(fondo);
  return new XMLSerializer().serializeToString(copia);
}

export async function aBlob(
  svg: SVGSVGElement,
  formato: "svg" | "png",
  op: OpcionesExportar = {},
): Promise<Blob> {
  const blob = new Blob([aSVG(svg, op)], { type: "image/svg+xml" });
  if (formato === "svg") return blob;
  if (formato !== "png") throw new Error(`Chartree: formato no soportado "${formato}"`);
  const url = URL.createObjectURL(blob);
  try {
    const { width, height } = svg.viewBox.baseVal;
    const escala = op.escala ?? 2;
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(width * escala);
    lienzo.height = Math.round(height * escala);
    const imagen = new Image(lienzo.width, lienzo.height);
    imagen.src = url;
    await imagen.decode();
    lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    return await new Promise((bien, mal) =>
      lienzo.toBlob((b) => (b ? bien(b) : mal(new Error("Chartree: no se pudo crear el PNG"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function guardar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  // Revocar en el acto puede cancelar la descarga en algunos navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

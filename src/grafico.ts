import { crearModelo, indiceEn, totalDe, valorTexto, type Modelo } from "./modelo.ts";
import { anclaDe, dibujar, resaltar, tablaDe } from "./svg.ts";
import { aBlob, guardar, type OpcionesExportar } from "./exportar.ts";
import type { Opciones } from "./tipos.ts";

export interface Grafico<T extends object> {
  /** Cambia solo las opciones indicadas y vuelve a dibujar. */
  actualizar(cambios: Partial<Opciones<T>>): void;
  /** Imagen del gráfico con los colores que se ven en pantalla. */
  exportar(formato: "svg" | "png", opciones?: OpcionesExportar): Promise<Blob>;
  /** Descarga el gráfico; el formato sale de la extensión: "ventas.png" o "ventas.svg". */
  descargar(nombre: string, opciones?: OpcionesExportar): Promise<void>;
  /** Quita el gráfico de la página; después, `actualizar` no hace nada y exportar da error. */
  destruir(): void;
}

export function crearGrafico<T extends object>(
  destino: string | HTMLElement,
  opciones: Opciones<T>,
): Grafico<T> {
  const raiz = typeof destino === "string" ? document.querySelector<HTMLElement>(destino) : destino;
  if (!raiz) throw new Error(`Chartree: no existe el elemento "${destino}"`);

  let op = opciones;
  let m: Modelo;
  let activo = -1;
  let marca: SVGGElement;
  let anchoGlobo = 0;
  let altoGlobo = 0;
  let destruido = false;

  const lienzo = document.createElement("div");
  lienzo.tabIndex = 0;
  lienzo.setAttribute("role", "group");
  lienzo.style.cssText = "position:relative;touch-action:pan-y";
  const dibujo = document.createElement("div");
  const globo = document.createElement("div");
  globo.setAttribute("role", "status");
  globo.style.cssText =
    "position:absolute;top:0;left:0;will-change:transform;visibility:hidden;pointer-events:none;max-width:100%;box-sizing:border-box;" +
    "padding:6px 10px;border-radius:6px;font:12px/1.5 system-ui,sans-serif;background:Canvas;color:CanvasText;" +
    "border:1px solid light-dark(#c2c2c2,#474747);box-shadow:0 2px 8px #0002";
  lienzo.append(dibujo, globo);

  const detalles = document.createElement("details");
  detalles.style.cssText = "font:12px/1.5 system-ui,sans-serif;overflow:auto;max-height:320px";
  const resumen = document.createElement("summary");
  resumen.textContent = "Ver datos";
  const tabla = document.createElement("div");
  detalles.append(resumen, tabla);

  const llenarTabla = () => {
    // La tabla solo ocupa memoria mientras está abierta.
    tabla.innerHTML = detalles.open ? tablaDe(m, op.x) : "";
  };

  function ocultar() {
    activo = -1;
    globo.style.visibility = "hidden";
    marca.replaceChildren();
  }

  function mostrar(i: number, teclado: boolean) {
    if (i < 0) return ocultar();
    if (i === activo) return;
    activo = i;
    // Solo el teclado se anuncia: con el ratón saturaría al lector de pantalla.
    globo.setAttribute("aria-live", teclado ? "polite" : "off");
    const titulo = document.createElement("div");
    const porcion = m.porciones?.[i];
    // En dispersión un número suelto no dice qué es: se antepone el nombre del campo.
    titulo.textContent = porcion ? porcion.nombre
      : m.tipo === "dispersion" ? `${op.x}: ${m.categoria(i)}`
      : m.categoria(i);
    globo.replaceChildren(titulo);
    const fila = (color: string, valor: string, texto: string) => {
      const div = document.createElement("div");
      const clave = document.createElement("span");
      clave.style.cssText = "display:inline-block;width:10px;height:3px;margin-right:6px;vertical-align:middle";
      clave.style.background = color;
      const fuerte = document.createElement("strong");
      fuerte.textContent = valor;
      div.append(clave, fuerte, ` ${texto}`);
      globo.append(div);
    };
    if (porcion)
      fila(porcion.color, m.formato(porcion.valor), m.porcentaje((porcion.hasta - porcion.desde) / (2 * Math.PI)));
    else for (const s of m.series) fila(s.color, valorTexto(m, s.valores[i]!), s.nombre);
    if (m.apilado) fila("transparent", valorTexto(m, totalDe(m, i)), "Total");
    marca.innerHTML = resaltar(m, i);
    // Se mide solo al cambiar el texto: mover el globo no debe recalcular la página.
    anchoGlobo = globo.offsetWidth;
    altoGlobo = globo.offsetHeight;
    globo.style.visibility = "visible";
  }

  /** Coloca el globo junto a la zona dada, siempre dentro del gráfico. */
  function colocar(x1: number, x2: number, y1: number, y2?: number) {
    let izquierda = x2 + 8 + anchoGlobo <= m.ancho ? x2 + 8 : x1 - anchoGlobo - 8;
    let arriba = y1;
    if (y2 !== undefined) {
      izquierda = Math.min(m.ancho - anchoGlobo, x2 - anchoGlobo / 2);
      arriba = y2 + 4 + altoGlobo <= m.alto ? y2 + 4 : y1 - altoGlobo - 4;
    }
    arriba = Math.max(0, Math.min(arriba, m.alto - altoGlobo));
    globo.style.transform = `translate(${Math.max(0, izquierda)}px,${arriba}px)`;
  }

  const medir = () => {
    const css = getComputedStyle(raiz);
    return Math.round(raiz.clientWidth - (parseFloat(css.paddingLeft) || 0) - (parseFloat(css.paddingRight) || 0));
  };

  function render() {
    m = crearModelo({ ...op, ancho: Math.max(0, medir()) || op.ancho || 640 });
    dibujo.innerHTML = dibujar(m, op.descripcion);
    const svg = dibujo.firstElementChild as SVGSVGElement;
    svg.style.display = "block";
    marca = document.createElementNS("http://www.w3.org/2000/svg", "g");
    marca.setAttribute("data-marca", "");
    svg.append(marca);
    lienzo.setAttribute("aria-label", `${m.titulo || "Gráfico"}. Usa las flechas para recorrer los valores`);
    ocultar();
    llenarTabla();
  }

  render(); // si las opciones son inválidas, falla antes de tocar la página
  raiz.replaceChildren(lienzo, detalles);

  const apuntar = (e: PointerEvent) => {
    const caja = lienzo.getBoundingClientRect();
    const x = e.clientX - caja.left;
    const y = e.clientY - caja.top;
    const i = indiceEn(m, x, y);
    mostrar(i, false);
    if (i < 0) return;
    // El globo sigue al ratón; con el dedo se ancla al dato, porque la mano lo taparía.
    if (e.pointerType === "touch") colocar(...anclaDe(m, i));
    else colocar(x - 4, x + 4, y + 12);
  };
  lienzo.addEventListener("pointermove", apuntar);
  lienzo.addEventListener("pointerdown", apuntar);
  lienzo.addEventListener("pointerleave", ocultar);
  lienzo.addEventListener("blur", ocultar);
  lienzo.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return ocultar();
    const fin = m.items - 1;
    // Arriba y abajo solo en horizontal: en el resto deben seguir desplazando la página.
    const tecla = m.horizontal
      ? ({ ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" }[e.key] ?? e.key)
      : e.key;
    const i =
      tecla === "ArrowRight" ? Math.min(fin, activo + 1)
      : tecla === "ArrowLeft" ? (activo < 0 ? fin : Math.max(0, activo - 1))
      : tecla === "Home" ? 0
      : tecla === "End" ? fin
      : -1;
    if (i < 0 || !m.items) return;
    e.preventDefault();
    mostrar(i, true);
    colocar(...anclaDe(m, i));
  });
  detalles.addEventListener("toggle", llenarTabla);

  const observador = new ResizeObserver(() => {
    const ancho = medir();
    if (ancho > 0 && Math.max(120, ancho) !== m.ancho) render();
  });
  observador.observe(raiz);

  const exportar: Grafico<T>["exportar"] = async (formato, extra) => {
    // Fuera de la página no hay estilos calculados: la imagen saldría sin colores.
    if (destruido) throw new Error("Chartree: no se puede exportar un gráfico destruido");
    return aBlob(dibujo.firstElementChild as SVGSVGElement, formato, extra);
  };

  return {
    exportar,
    async descargar(nombre, extra) {
      const formato = /\.(svg|png)$/i.exec(nombre)?.[1]?.toLowerCase() as "svg" | "png" | undefined;
      if (!formato) throw new Error("Chartree: el nombre debe terminar en .png o .svg");
      guardar(await exportar(formato, extra), nombre);
    },
    actualizar(cambios) {
      if (destruido) return;
      const previas = op;
      op = { ...op, ...cambios };
      try {
        render();
      } catch (error) {
        op = previas;
        throw error;
      }
    },
    destruir() {
      destruido = true;
      observador.disconnect();
      lienzo.remove();
      detalles.remove();
    },
  };
}

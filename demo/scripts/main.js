import { crearGrafico, generarSVG } from "../../dist/chartree.js";
import { codigoDe, declarar, fuente } from "./codigo.js";
import { gastos, ventas } from "./datos.js";
import { grupos } from "./graficos.js";
import { crearInforme } from "./informe.js";
import { anunciar, bloqueCodigo, botonesDescarga, crear } from "./pagina.js";
import { iniciarTema, PRIMARIOS, temaDeGrafico } from "./tema.js";

const SANPDF = "https://cdn.jsdelivr.net/npm/sanpdf@2.1.0/dist/index.js";
const redibujar = [];
const tema = iniciarTema(() => redibujar.forEach((aplicar) => aplicar()));

function preparar(ejemplo, destino) {
  const encabezado = crear("h3", { textContent: ejemplo.nombre });
  const nota = crear("p", { className: "nota", textContent: ejemplo.nota });
  const lienzos = ejemplo.graficos.map(({ id }) => crear("div", { id }));
  const acciones = crear("div", { className: "acciones" });
  const codigo = bloqueCodigo(ejemplo.nombre);
  destino.append(crear("article", { className: ejemplo.ancho ? "ejemplo ancho" : "ejemplo" },
    encabezado, nota, crear("div", { className: "lienzos" }, ...lienzos), acciones, codigo.detalles));

  return () => dibujar(ejemplo, lienzos, acciones, codigo);
}

function dibujar(ejemplo, lienzos, acciones, codigo) {
  const graficos = {};
  const conTema = () => {
    const elegido = temaDeGrafico(tema());
    return ejemplo.graficos.map(({ id, opciones }) => ({
      id, opciones: { ...opciones(graficos), ...(elegido && { tema: elegido }) },
    }));
  };

  conTema().forEach(({ id, opciones }, i) => {
    const elegir = opciones.alHacerClic;
    graficos[id] = crearGrafico(lienzos[i], elegir
      ? { ...opciones, alHacerClic: (clic) => { elegir(clic); anunciar(`Elegido: ${clic.categoria}`); } }
      : opciones);
  });
  acciones.append(...botonesDescarga(graficos[ejemplo.graficos[0].id], ejemplo.id, ejemplo.nombre));

  const escribirCodigo = () => codigo.escribir(codigoDe(conTema()));
  codigo.detalles.addEventListener("toggle", escribirCodigo);
  redibujar.push(() => {
    for (const grafico of Object.values(graficos)) grafico.actualizar({ tema: temaDeGrafico(tema()) });
    if (codigo.detalles.open) escribirCodigo();
  });
}

const indice = document.querySelector("#indice");
const enlacePdf = indice.firstElementChild;

for (const { id, titulo, ejemplos } of grupos) {
  const rejilla = crear("div", { className: "rejilla" });
  document.querySelector("#ejemplos").append(
    crear("section", { id }, crear("h2", { textContent: titulo }), rejilla));
  enlacePdf.before(crear("li", {}, crear("a", { href: `#${id}`, textContent: titulo })));
  // Primero todas las tarjetas: así cada gráfico mide ya su ancho definitivo.
  ejemplos.map((ejemplo) => preparar(ejemplo, rejilla)).forEach((montar) => montar());
}
const codigoInforme = bloqueCodigo("Informe en PDF");
const escribirInforme = () => {
  const { color } = tema();
  codigoInforme.escribir([
    'import { generarSVG } from "chartree-svg";\nimport { PDF } from "sanpdf";',
    fuente(crearInforme),
    [
      declarar("color", color),
      declarar("primario", PRIMARIOS[color]),
      declarar("ventas", ventas),
      declarar("gastos", gastos),
    ].join("\n"),
    'await crearInforme({ PDF, generarSVG }, { color, primario, ventas, gastos }).download("informe.pdf");',
  ].join("\n\n"));
};
codigoInforme.detalles.addEventListener("toggle", escribirInforme);
redibujar.push(() => codigoInforme.detalles.open && escribirInforme());
document.querySelector("#pdf").append(codigoInforme.detalles);

const boton = document.querySelector("#descargar-pdf");
const estado = document.querySelector("#estado-pdf");
boton.addEventListener("click", async () => {
  boton.disabled = true;
  estado.textContent = "Preparando el PDF…";
  try {
    const sanpdf = await import(SANPDF).catch(() => {
      throw new Error("no se pudo cargar SanPDF 2.1.0 desde jsDelivr. Revisa la conexión y recarga la página para reintentar. El resto de la demo funciona igual.");
    });
    const { color } = tema();
    await crearInforme({ PDF: sanpdf.PDF, generarSVG }, { color, primario: PRIMARIOS[color], ventas, gastos })
      .download("informe.pdf");
    estado.textContent = "PDF generado: informe.pdf";
  } catch (error) {
    estado.textContent = `No se pudo crear el PDF: ${error.message}`;
  } finally {
    boton.disabled = false;
  }
});

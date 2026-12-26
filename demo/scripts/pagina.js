export function crear(etiqueta, propiedades = {}, ...hijos) {
  const elemento = Object.assign(document.createElement(etiqueta), propiedades);
  elemento.append(...hijos);
  return elemento;
}

let borrado;

export function anunciar(texto) {
  const mensaje = document.querySelector("#mensaje");
  mensaje.textContent = texto;
  clearTimeout(borrado);
  borrado = setTimeout(() => (mensaje.textContent = ""), 4000);
}

export function botonesDescarga(grafico, archivo, nombre) {
  return ["png", "svg"].map((formato) => {
    const boton = crear("button", { type: "button", textContent: formato.toUpperCase() });
    boton.setAttribute("aria-label", `Descargar ${formato.toUpperCase()}: ${nombre}`);
    boton.addEventListener("click", async () => {
      try {
        await grafico.descargar(`${archivo}.${formato}`);
        anunciar(`Descargando ${archivo}.${formato}`);
      } catch (error) {
        anunciar(`No se pudo descargar: ${error.message}`);
      }
    });
    return boton;
  });
}

export function bloqueCodigo(nombre) {
  const codigo = crear("code");
  const pre = crear("pre", { tabIndex: 0 }, codigo);
  const copiar = crear("button", { type: "button", textContent: "Copiar" });
  copiar.setAttribute("aria-label", `Copiar el código: ${nombre}`);
  copiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(codigo.textContent);
      anunciar("Código copiado");
    } catch {
      getSelection().selectAllChildren(codigo);
      anunciar("No se pudo copiar: el código quedó seleccionado");
    }
  });
  const detalles = crear("details", { className: "codigo" }, crear("summary", { textContent: "Código" }), copiar, pre);
  return { detalles, escribir: (texto) => (codigo.textContent = texto) };
}

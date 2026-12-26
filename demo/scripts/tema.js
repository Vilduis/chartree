const CLAVE = "chartree-demo-tema";

export const PRIMARIOS = { azul: "#257de0", verde: "#008a17", rojo: "#ec4647", morado: "#6a4ce2", naranja: "#f47230" };
const MODOS = ["auto", "claro", "oscuro"];

function guardado() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) ?? {};
  } catch {
    return {};
  }
}

function guardar(tema) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(tema));
  } catch {
    return;
  }
}

export function iniciarTema(alCambiar) {
  const modo = document.querySelector("#modo");
  const color = document.querySelector("#color");
  const previo = guardado();
  modo.value = MODOS.includes(previo.modo) ? previo.modo : "auto";
  color.value = Object.hasOwn(PRIMARIOS, previo.color) ? previo.color : "azul";

  const actual = () => ({ modo: modo.value, color: color.value });
  const aplicar = () => Object.assign(document.documentElement.dataset, actual());
  aplicar();
  for (const control of [modo, color])
    control.addEventListener("change", () => {
      aplicar();
      guardar(actual());
      alCambiar(actual());
    });
  return actual;
}

export const temaDeGrafico = ({ modo, color }) =>
  modo === "auto" && color === "azul"
    ? undefined
    : { ...(modo !== "auto" && { modo }), ...(color !== "azul" && { color }) };

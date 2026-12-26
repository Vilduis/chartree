import { generados } from "./datos.js";

const IDENTIFICADOR = /^[\p{ID_Start}_$][\p{ID_Continue}$]*$/u;

export function fuente(funcion) {
  const [primera, ...resto] = String(funcion).split("\n");
  const sangria = Math.min(...resto.filter((l) => l.trim()).map((l) => l.search(/\S/)));
  return [primera, ...resto.map((l) => l.slice(sangria))].join("\n");
}

function escribir(valor, sangria) {
  if (generados.has(valor)) return generados.get(valor).replaceAll("\n", `\n${sangria}`);
  if (typeof valor === "function") return fuente(valor).replaceAll("\n", `\n${sangria}`);
  if (valor instanceof Date) return `new Date(${valor.getFullYear()}, ${valor.getMonth()}, ${valor.getDate()})`;
  if (typeof valor !== "object" || valor === null) return JSON.stringify(valor);

  const lista = Array.isArray(valor);
  const dentro = `${sangria}  `;
  const partes = lista
    ? valor.map((v) => escribir(v, dentro))
    : Object.entries(valor).map(([clave, v]) =>
        `${IDENTIFICADOR.test(clave) ? clave : JSON.stringify(clave)}: ${escribir(v, dentro)}`);
  const [abre, cierra] = lista ? ["[", "]"] : ["{ ", " }"];
  const corto = `${abre}${partes.join(", ")}${cierra}`;
  if (corto.length + sangria.length <= 72 && !corto.includes("\n")) return corto;
  return `${abre.trim()}\n${partes.map((p) => `${dentro}${p},`).join("\n")}\n${sangria}${cierra.trim()}`;
}

export const declarar = (nombre, valor) => `const ${nombre} = ${escribir(valor, "")};`;

export function codigoDe(graficos) {
  const varios = graficos.length > 1;
  const lineas = [...graficos].sort((a, b) => Number(Boolean(a.opciones.alHacerClic)) - Number(Boolean(b.opciones.alHacerClic)))
    .map(({ id, opciones }) => `${varios ? `graficos.${id} = ` : ""}crearGrafico("#${id}", ${escribir(opciones, "")});`);
  return [
    'import { crearGrafico } from "chartree-svg";',
    ...(varios ? ["const graficos = {};"] : []),
    ...lineas,
  ].join("\n\n");
}

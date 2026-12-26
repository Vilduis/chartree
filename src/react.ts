"use client";

import {
  createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState,
  type CSSProperties, type ForwardedRef, type ReactElement, type RefAttributes,
} from "react";
import { crearGrafico, generarSVG, type Grafico as Instancia } from "./index.ts";
import type { Clic, Opciones } from "./tipos.ts";

/** Lo que ofrece `ref` para guardar el gráfico como imagen. */
export type ControlGrafico = Pick<Instancia<object>, "exportar" | "descargar">;

/** Las opciones del gráfico y los atributos de su contenedor. */
export type PropsGrafico<T extends object = Record<string, unknown>> = Opciones<T> & {
  className?: string;
  style?: CSSProperties;
  id?: string;
};

// React 18 avisa en el servidor si se usa `useLayoutEffect`, aunque allí no corre ningún efecto.
const useEfecto = typeof document === "undefined" ? useEffect : useLayoutEffect;

/** SVG para el servidor y la primera pintura: con el alto final y pegado arriba a la izquierda, como quedará. */
function marcadoInicial<T extends object>(op: Opciones<T>): string {
  const svg = generarSVG(op).replace(
    /viewBox="0 0 \S+ ([^"]+)" width="100%"/,
    '$& height="$1" display="block" preserveAspectRatio="xMinYMin"',
  );
  if (op.verDatos === false) return svg;
  return `${svg}<details style="font:12px/1.5 system-ui,sans-serif"><summary>Ver datos</summary></details>`;
}

function esPlano(v: unknown): v is Record<string, unknown> {
  if (typeof v !== "object" || v === null) return false;
  const prototipo = Object.getPrototypeOf(v);
  return prototipo === null || Object.getPrototypeOf(prototipo) === null;
}

function iguales(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => iguales(v, b[i]));
  return esPlano(a) && esPlano(b) && Object.keys({ ...a, ...b }).every((k) => iguales(a[k], b[k]));
}

/** Las opciones que cambiaron; las que ya no están van como `undefined`. */
function cambiosEntre<T extends object>(previas: Opciones<T>, nuevas: Opciones<T>): Partial<Opciones<T>> | undefined {
  const cambios = (Object.keys({ ...previas, ...nuevas }) as (keyof Opciones<T>)[])
    // `datos` puede ser enorme: solo cuenta que sea otro arreglo.
    .filter((k) => (k === "datos" ? previas[k] !== nuevas[k] : !iguales(previas[k], nuevas[k])))
    .map((k) => [k, nuevas[k]]);
  return cambios.length ? (Object.fromEntries(cambios) as Partial<Opciones<T>>) : undefined;
}

/** Gráfico para React y Next.js. En el servidor dibuja el SVG; en el navegador lo hace interactivo. */
export const Grafico = forwardRef(function Grafico<T extends object>(
  { className, style, id, ...props }: PropsGrafico<T>,
  ref: ForwardedRef<ControlGrafico>,
) {
  const opciones = props as unknown as Opciones<T>;
  const contenedor = useRef<HTMLDivElement>(null);
  const montado = useRef<{ grafico: Instancia<T>; aplicadas: Opciones<T> }>(null);
  const ultimas = useRef(opciones);
  // Siempre la misma función: una `alHacerClic` escrita en línea no debe redibujar.
  const [avisar] = useState(() => (clic: Clic<T>) => ultimas.current.alHacerClic?.(clic));
  // Lo que no es una función se deja pasar: el núcleo dará su error.
  const paraNucleo = typeof opciones.alHacerClic === "function" ? { ...opciones, alHacerClic: avisar } : opciones;
  // El mismo objeto en cada render: con otro, React 19 reescribiría el contenido ya interactivo.
  const [inicial] = useState(() => ({ __html: marcadoInicial(paraNucleo) }));

  useEfecto(() => () => {
    montado.current?.grafico.destruir();
    montado.current = null;
  }, []);
  useEfecto(() => {
    ultimas.current = opciones;
    if (!montado.current) {
      montado.current = { grafico: crearGrafico(contenedor.current!, paraNucleo), aplicadas: paraNucleo };
      return;
    }
    const cambios = cambiosEntre(montado.current.aplicadas, paraNucleo);
    if (!cambios) return;
    montado.current.grafico.actualizar(cambios);
    montado.current.aplicadas = paraNucleo;
  });
  useImperativeHandle(ref, (): ControlGrafico => {
    const grafico = () => {
      if (!montado.current) throw new Error("Chartree: el gráfico no está en la página");
      return montado.current.grafico;
    };
    return {
      exportar: async (formato, extra) => grafico().exportar(formato, extra),
      descargar: async (nombre, extra) => grafico().descargar(nombre, extra),
    };
  }, []);

  return createElement("div", {
    ref: contenedor,
    id,
    className,
    style,
    dangerouslySetInnerHTML: inicial,
    // Servidor y navegador pueden escribir distinto un número o una fecha.
    suppressHydrationWarning: true,
  });
}) as unknown as <T extends object>(props: PropsGrafico<T> & RefAttributes<ControlGrafico>) => ReactElement;

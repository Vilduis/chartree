# Chartree

Gráficos SVG para la web: ligeros, accesibles y sin dependencias.

- **Una sola función** para barras, líneas, área, circular, dona y dispersión.
- **Accesible sin configurar nada:** resumen para lectores de pantalla, teclado y tabla de datos.
- **Soporta muchos datos:** cada serie es un solo trazado y los datos se agrupan por píxel sin perder los picos.
- **Temas, clics, líneas de referencia y gráficos combinados.**
- **Tema claro y oscuro** automático, y colores pensados para daltonismo.
- **Funciona en servidor:** `generarSVG()` no necesita DOM.

> Versión 0.2: la API todavía puede cambiar.

## Disponible en

| Entorno | Cómo se usa |
|---|---|
| JavaScript puro | `import { crearGrafico } from "chartree-svg"`, o `<script>` con `chartree.global.js` |
| React 18+ y Next.js | `import { Grafico } from "chartree-svg/react"` |

```sh
npm install chartree-svg
pnpm add chartree-svg
```

## Uso

```html
<div id="ventas"></div>
```

```js
import { crearGrafico } from "chartree-svg";

crearGrafico("#ventas", {
  tipo: "barras",
  titulo: "Ventas por mes",
  datos: [{ mes: "Ene", total: 120 }, { mes: "Feb", total: 180 }],
  x: "mes",
  y: "total",
});
```

Sin herramientas de compilación:

```html
<div id="ventas"></div>
<script src="node_modules/chartree-svg/dist/chartree.global.js"></script>
<script>
  Chartree.crearGrafico("#ventas", { tipo: "lineas", datos: [{ mes: "Ene", total: 120 }], x: "mes", y: "total" });
</script>
```

## Opciones

| Opción | Descripción |
|---|---|
| `tipo` | `"barras"`, `"lineas"`, `"area"`, `"circular"`, `"dona"` o `"dispersion"` |
| `datos` | Arreglo de objetos |
| `x` | Campo de la categoría, el número o la fecha |
| `y` | Campo del valor, o varios. Máximo 8 series; 3 en dispersión y 1 en circular y dona |
| `titulo` | Título visible |
| `descripcion` | Texto para lectores de pantalla. Si falta, se genera un resumen |
| `nombres` | Texto visible de los campos: `{ total: "Ventas (S/)" }` |
| `apilado` | Solo barras: apila las series |
| `horizontal` | Solo barras: categorías en el eje vertical |
| `tipos` | Combina barras y líneas por campo: `{ meta: "lineas" }` |
| `referencias` | Líneas fijas en el eje de valores: `[{ valor, texto, color }]` |
| `ejeX` | `"categoria"`, `"numero"` o `"fecha"`. Los dos últimos, solo en líneas, área y dispersión |
| `ejeY` | Límites del eje de valores: `{ min, max }`. No vale en circular ni dona |
| `largoEtiqueta` | Letras de cada categoría en su eje antes de recortarla. Por defecto 16 |
| `formato` | Formato de los valores: función u opciones de `Intl.NumberFormat` |
| `formatoX` | Función que da formato a X cuando es número o fecha |
| `idioma` | Idioma de números y fechas. Por defecto `"es"` |
| `colores` | Colores CSS en orden (por serie o porción), o por nombre: `{ Web: "#6a4ce2" }` |
| `tema` | `{ modo, color, fuente, texto, texto2, rejilla, eje }` |
| `alto` | Alto en píxeles |
| `ancho` | Para `generarSVG`. `crearGrafico` usa el del contenedor |
| `verDatos` | `false` oculta el control «Ver datos» (solo en el navegador) |
| `alHacerClic` | Función que recibe lo que se pulsó (solo en el navegador) |

Un valor nulo o no numérico se trata como dato ausente: corta la línea y aparece como «sin dato».

En `colores` como objeto, el nombre es el campo de `y` o, en circular y dona, la categoría. En `nombres`, la clave es el campo.

### Fechas

```js
crearGrafico("#visitas", {
  tipo: "lineas",
  ejeX: "fecha",
  datos: [{ dia: "2026-01-15", visitas: 40 }, { dia: "2026-02-03", visitas: 65 }],
  x: "dia",
  y: "visitas",
});
```

Acepta `Date`, milisegundos o texto. Un texto sin hora, como `"2026-01-15"`, es ese día en la hora local.
Con números o fechas, las filas se ordenan por X y se omiten las que no tengan un X válido.

## Temas

```js
crearGrafico("#ventas", { ...opciones, tema: { modo: "oscuro", color: "verde" } });
```

- `modo`: `"auto"` (por defecto, sigue a la página), `"claro"` u `"oscuro"`. No cambia el fondo, que es transparente: `"oscuro"` necesita una página o un contenedor oscuro.
- `color`: `"azul"`, `"verde"`, `"rojo"`, `"morado"`, `"naranja"` o cualquier color CSS. Decide la primera serie o porción.
- `fuente`, `texto`, `texto2`, `rejilla` y `eje`: tipografía y colores del resto del gráfico.

Prioridad: `colores`, después `tema` y por último las [variables CSS](#variables-css).

## Clics

```js
crearGrafico("#ventas", {
  ...opciones,
  alHacerClic: ({ categoria, valor, fila }) => console.log(categoria, valor, fila),
});
```

| Campo | Contenido |
|---|---|
| `categoria` | Categoría o porción pulsada. Siempre está |
| `fila` | Objeto original de `datos`. Falta en la porción «Otros» |
| `campo` | Campo de `y` de la serie pulsada. Falta si no se tocó ninguna serie y en «Otros» |
| `serie` | Nombre visible de esa serie |
| `valor` | Su valor. Falta si no hay serie o dato |

Con teclado: las flechas recorren los datos y Enter o Espacio eligen el resaltado. Con varias series, el teclado no sabe cuál elegir y no envía `campo`, `serie` ni `valor`.

## Líneas de referencia

```js
crearGrafico("#ventas", {
  ...opciones,
  referencias: [{ valor: 150, texto: "Meta" }, { valor: 100, texto: "Mínimo", color: "crimson" }],
});
```

El eje se amplía para que siempre se vean. No valen en circular ni dona.

## Gráficos combinados

```js
crearGrafico("#resultado", {
  tipo: "barras",
  datos: [{ mes: "Ene", ventas: 120, costos: 80 }, { mes: "Feb", ventas: 180, costos: 95 }],
  x: "mes",
  y: ["ventas", "costos"],
  tipos: { costos: "lineas" },
});
```

Los campos que no aparecen en `tipos` usan `tipo`, que debe ser `"barras"` o `"lineas"`. Todas las series comparten un solo eje. No se combina con `apilado`, `horizontal` ni ejes de números o fechas.

## React

```jsx
import { useState } from "react";
import { Grafico } from "chartree-svg/react";

const enero = [{ mes: "Ene", total: 120 }];

export function Ventas() {
  const [datos, setDatos] = useState(enero);

  return (
    <>
      <Grafico tipo="barras" datos={datos} x="mes" y="total" />
      <button onClick={() => setDatos([...datos, { mes: "Feb", total: 180 }])}>Añadir</button>
    </>
  );
}
```

Las propiedades son las opciones, además de `className`, `style` e `id` para el contenedor. `datos` se compara por referencia: para actualizar, crea un arreglo nuevo en lugar de modificar el anterior.

## Next.js

En un componente de servidor no se pueden pasar funciones: usa `formato` como objeto.

```tsx
import { Grafico } from "chartree-svg/react";

const datos = [{ mes: "Ene", total: 1200 }, { mes: "Feb", total: 1800 }];

export default function Pagina() {
  return (
    <Grafico
      tipo="barras"
      datos={datos}
      x="mes"
      y="total"
      idioma="es-PE"
      formato={{ style: "currency", currency: "PEN" }}
    />
  );
}
```

Para `alHacerClic`, `formato` como función o exportar con `ref`, usa un componente de cliente:

```tsx
"use client";

import { useRef, useState } from "react";
import { Grafico, type ControlGrafico } from "chartree-svg/react";

const datos = [{ mes: "Ene", total: 1200 }, { mes: "Feb", total: 1800 }];

export default function Panel() {
  const grafico = useRef<ControlGrafico>(null);
  const [mes, setMes] = useState("");

  return (
    <>
      <Grafico
        ref={grafico}
        tipo="barras"
        datos={datos}
        x="mes"
        y="total"
        alHacerClic={({ categoria }) => setMes(categoria)}
      />
      <p>{mes || "Elige un mes"}</p>
      <button onClick={() => grafico.current?.descargar("ventas.png")}>Descargar</button>
    </>
  );
}
```

El `ref` ofrece `exportar` y `descargar`.

## Actualizar, exportar y destruir

```js
const grafico = crearGrafico("#ventas", opciones);

grafico.actualizar({ datos: nuevosDatos });

await grafico.descargar("ventas.png"); // o "ventas.svg"
const blob = await grafico.exportar("png", { escala: 3, fondo: "white" });

grafico.destruir();
```

`actualizar()` cambia solo las opciones indicadas, sin mezclar su contenido: `tema`, `ejeY` o `nombres` se reemplazan enteros.
Al pasar un gráfico apilado u horizontal a otro tipo, desactiva también esas opciones:
`actualizar({ tipo: "lineas", apilado: false, horizontal: false })`.

La exportación conserva el tema y los colores que se ven en pantalla. Usa `fondo: "none"` para un fondo transparente.

## En servidor, PDF y correo

```js
import { generarSVG, generarTabla } from "chartree-svg";

const svg = generarSVG({ ...opciones, ancho: 640 });
const tabla = generarTabla(opciones); // alternativa accesible, máximo 1000 filas
```

Por defecto, el SVG usa `light-dark()` y variables CSS, que solo entienden los navegadores modernos. Para PDF, correo o editores de imágenes, pide colores fijos:

```js
const svg = generarSVG(opciones, { coloresFijos: true });
```

Usa los colores claros, salvo con `tema: { modo: "oscuro" }`. No lee las variables CSS de la página.

Con [SanPDF](https://github.com/Vilduis/sanpdf) 2.1 o posterior, el gráfico entra en el PDF como vectores:

```js
import { generarSVG } from "chartree-svg";
import { PDF } from "sanpdf";

const pdf = new PDF();
pdf.svg(generarSVG(opciones, { coloresFijos: true }));
await pdf.save("informe.pdf"); // en el navegador: pdf.download("informe.pdf")
```

## Variables CSS

Se definen en cualquier elemento que contenga el gráfico:

```css
:root {
  --chartree-1: #7c3aed; /* series: de 1 a 8 */
  --chartree-otros: gray;
  --chartree-texto: black;
  --chartree-texto-2: dimgray;
  --chartree-rejilla: #eee;
  --chartree-eje: #bbb;
}
```

El modo oscuro sigue el `color-scheme` de la página. Para activarlo según el sistema: `:root { color-scheme: light dark; }`.

## A tener en cuenta

- Con `idioma: "es"` (el predeterminado), la moneda `PEN` sale como «PEN». Para ver «S/», usa `idioma: "es-PE"`.
- `ejeY` no oculta datos: si alguno queda fuera, el eje se amplía. En barras y área, además, siempre incluye el cero.

## Navegadores

Necesita `light-dark()`: Chrome y Edge 123, Firefox 120, Safari 17.5 o posteriores. Los tests se ejecutan en Chromium, Firefox y WebKit (el motor de Safari).

## Desarrollo

```sh
npm install
npm run demo    # compila y sirve los ejemplos en http://localhost:8123/demo/
npm run tipos   # comprobar tipos
npm test        # requiere Node 24 o posterior
npm run build   # genera dist/

npx playwright install   # solo la primera vez: descarga los navegadores
npm run test:navegador   # tooltip, teclado, React y exportación en navegadores reales
```

La demo usa módulos, así que no se puede abrir con doble clic. Incluye `demo/prueba-pokeapi.html`, con datos reales de PokéAPI.

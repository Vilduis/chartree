# Chartree

Gráficos SVG para la web: ligeros, accesibles y sin dependencias.

- **Una sola función** para barras, líneas, área, circular, dona y dispersión.
- **Accesible sin configurar nada:** resumen para lectores de pantalla, teclado y tabla de datos.
- **Soporta muchos datos:** cada serie es un solo trazado y los datos se agrupan por píxel sin perder los picos.
- **Tema claro y oscuro** automático, y colores pensados para daltonismo.
- **Funciona en servidor:** `generarSVG()` no necesita DOM.

> Versión 0.1: la API todavía puede cambiar.

## Instalación

```sh
npm install chartree-svg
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

Sin herramientas de compilación, carga `dist/chartree.global.js` con `<script>` y usa `Chartree.crearGrafico(...)`.

Para ver todos los tipos, clona el repositorio, ejecuta `npm install` y `npm run build`, y abre `demo/index.html` o `demo/prueba-pokeapi.html`, que usa datos reales de PokéAPI.

## Opciones

| Opción | Descripción |
|---|---|
| `tipo` | `"barras"`, `"lineas"`, `"area"`, `"circular"`, `"dona"` o `"dispersion"` |
| `datos` | Arreglo de objetos |
| `x` | Campo de la categoría, el número o la fecha |
| `y` | Campo del valor, o varios. Máximo 8 series; 3 en dispersión y 1 en circular y dona |
| `titulo` | Título visible |
| `descripcion` | Texto para lectores de pantalla. Si falta, se genera un resumen |
| `apilado` | Solo barras: apila las series |
| `horizontal` | Solo barras: categorías en el eje vertical |
| `ejeX` | `"categoria"`, `"numero"` o `"fecha"`. Los dos últimos, solo en líneas, área y dispersión |
| `formato` | Función que da formato a los valores: `(v) => v + " €"` |
| `formatoX` | Función que da formato a X cuando es número o fecha |
| `idioma` | Idioma de números y fechas. Por defecto `"es"` |
| `colores` | Colores CSS por serie, o por porción en circular y dona |
| `alto` | Alto en píxeles |
| `ancho` | Solo para `generarSVG`. `crearGrafico` usa el del contenedor |

Un valor nulo o no numérico se trata como dato ausente: corta la línea y aparece como «sin dato».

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

## Actualizar, exportar y destruir

```js
const grafico = crearGrafico("#ventas", opciones);

grafico.actualizar({ datos: nuevosDatos });

await grafico.descargar("ventas.png"); // o "ventas.svg"
const blob = await grafico.exportar("png", { escala: 3, fondo: "white" });

grafico.destruir();
```

La exportación conserva el tema y los colores que se ven en pantalla. Usa `fondo: "none"` para un fondo transparente.

Al pasar un gráfico apilado u horizontal a otro tipo, desactiva también esas opciones:
`actualizar({ tipo: "lineas", apilado: false, horizontal: false })`.

## En servidor

```js
import { generarSVG, generarTabla } from "chartree-svg";

const svg = generarSVG({ ...opciones, ancho: 640 });
const tabla = generarTabla(opciones); // alternativa accesible, máximo 1000 filas
```

Los colores usan `light-dark()` y variables CSS, así que el SVG necesita un navegador moderno. Muchos clientes de correo y editores de imágenes no los entienden; para esos casos, exporta desde el navegador.

## Colores

Se cambian con variables CSS en cualquier elemento que contenga el gráfico:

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

## Navegadores

Necesita `light-dark()`: Chrome y Edge 123, Firefox 120, Safari 17.5 o posteriores. Los tests se ejecutan en Chromium, Firefox y WebKit (el motor de Safari).

## Desarrollo

```sh
npm install
npm run tipos   # comprobar tipos
npm test        # requiere Node 24 o posterior
npm run build   # genera dist/

npx playwright install   # solo la primera vez: descarga los navegadores
npm run test:navegador   # tooltip, teclado y exportación en navegadores reales
```

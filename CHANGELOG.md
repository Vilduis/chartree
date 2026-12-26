# Cambios

## 0.2.0

### Novedades

- Componente para React 18+ y Next.js en `chartree-svg/react`, con renderizado en servidor y `ref` para exportar.
- `tema`: modo claro u oscuro, color principal, tipografía y colores de texto, rejilla y eje.
- `alHacerClic`, con ratón, dedo o teclado.
- `referencias`: líneas fijas en el eje de valores.
- `tipos`: barras y líneas en el mismo gráfico.
- `nombres`, `ejeY`, `largoEtiqueta` y `verDatos`.
- `colores` también por nombre y `formato` también como opciones de `Intl.NumberFormat`.
- `generarSVG(opciones, { coloresFijos: true })` para PDF, correo y editores de imágenes.

### Tipos

`colores` y `formato` admiten ahora dos formas. En TypeScript, leer `opciones.colores[0]` o llamar a `opciones.formato(1)` puede pedir que compruebes antes cuál de las dos es.

## 0.1.0 - 2026-12-23

Primera versión: gráficos de barras, líneas, área, circular, dona y dispersión, accesibles, con exportación a PNG y SVG y generación en servidor.

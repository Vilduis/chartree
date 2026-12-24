export type Tipo = "barras" | "lineas" | "area" | "circular" | "dona" | "dispersion";

export interface Opciones<T extends object = Record<string, unknown>> {
  tipo: Tipo;
  datos: readonly T[];
  /** Campo con la categoría o, en ejes continuos, el número o la fecha. */
  x: keyof T & string;
  /** Campo con el valor, o varios (máximo 8). Circular y dona admiten solo uno. */
  y: (keyof T & string) | readonly (keyof T & string)[];
  /** Solo barras: apila las series de cada categoría. */
  apilado?: boolean;
  /** Solo barras: categorías en el eje vertical (la primera arriba) y valores en el horizontal. */
  horizontal?: boolean;
  /**
   * Cómo se reparte el eje X. "numero" y "fecha" respetan las distancias (líneas, área y dispersión).
   * Por defecto: "fecha" si el primer X es un Date, "numero" en dispersión y "categoria" en el resto.
   */
  ejeX?: "categoria" | "numero" | "fecha";
  /** Etiquetas de un eje X continuo; recibe un Date si es de fechas. */
  formatoX?: (valor: number | Date) => string;
  titulo?: string;
  /** Texto para lectores de pantalla. Si falta, se genera un resumen. */
  descripcion?: string;
  /** Para generarSVG; crearGrafico usa el del contenedor y este solo si aquel no tiene ancho. */
  ancho?: number;
  alto?: number;
  /** Idioma de números y fechas. Por defecto "es". */
  idioma?: string;
  formato?: (valor: number) => string;
  /** Color CSS por serie (en el orden de `y`) o por porción (en el orden de `datos`). */
  colores?: readonly string[];
}

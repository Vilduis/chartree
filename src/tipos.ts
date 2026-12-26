export type Tipo = "barras" | "lineas" | "area" | "circular" | "dona" | "dispersion";

export interface Tema {
  /** "auto" (por defecto) sigue a la página. No cambia el fondo, que siempre es transparente. */
  modo?: "auto" | "claro" | "oscuro";
  /** Color de la primera serie o porción: uno de la paleta, que se reordena, o cualquier color CSS. */
  color?: "azul" | "verde" | "rojo" | "morado" | "naranja" | (string & {});
  /** Familia tipográfica CSS. */
  fuente?: string;
  /** Color CSS del título y del total de la dona. */
  texto?: string;
  /** Color CSS de la leyenda y las etiquetas de los ejes. */
  texto2?: string;
  rejilla?: string;
  eje?: string;
}

/** Lo que se pulsó, para `alHacerClic`. */
export interface Clic<T extends object = Record<string, unknown>> {
  /** Objeto original de `datos`; falta en la porción «Otros». */
  fila?: T;
  categoria: string;
  /** Campo de `y` de la serie pulsada; falta si no se tocó ninguna o en «Otros». */
  campo?: string;
  /** Nombre visible de la serie pulsada. */
  serie?: string;
  valor?: number;
}

export interface Referencia {
  valor: number;
  texto?: string;
  /** Color CSS de la línea y su texto. */
  color?: string;
}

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
  /** Eje de valores (el horizontal en barras horizontales). Se amplía si algún dato queda fuera. */
  ejeY?: { min?: number; max?: number };
  /** Letras visibles de cada categoría en su eje antes de recortarla. Por defecto 16. */
  largoEtiqueta?: number;
  titulo?: string;
  /** Texto para lectores de pantalla. Si falta, se genera un resumen. */
  descripcion?: string;
  /** Para generarSVG; crearGrafico usa el del contenedor y este solo si aquel no tiene ancho. */
  ancho?: number;
  alto?: number;
  /** Idioma de números y fechas. Por defecto "es". */
  idioma?: string;
  /** Función, u opciones de Intl.NumberFormat que se aplican con `idioma`. */
  formato?: ((valor: number) => string) | Intl.NumberFormatOptions;
  /**
   * Color CSS por serie (en el orden de `y`) o por porción (en el orden de `datos`).
   * Como objeto, por nombre: el campo de `y` o, en circular y dona, la categoría.
   */
  colores?:
    | readonly string[]
    | Readonly<Partial<Record<keyof T & string, string>>>
    | Readonly<Record<string, string>>;
  /** Texto visible de los campos de `y` y de `x`. */
  nombres?: Readonly<Partial<Record<keyof T & string, string>>>;
  tema?: Tema;
  /** Solo crearGrafico: `false` oculta el control «Ver datos». */
  verDatos?: boolean;
  /** Solo crearGrafico: al pulsar un dato, o con Enter o Espacio sobre el resaltado. */
  // Como método y no como propiedad: así `Opciones<Venta>` sigue valiendo donde se espera una más general.
  alHacerClic?(clic: Clic<T>): void;
  /** Líneas fijas en el eje de valores, como una meta o un promedio. */
  referencias?: readonly Referencia[];
  /** Combina barras y líneas según el campo de `y`; los no indicados usan `tipo`. */
  tipos?: Readonly<Partial<Record<keyof T & string, "barras" | "lineas">>>;
}

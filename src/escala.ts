export interface Escala {
  min: number;
  max: number;
  paso: number;
  marcas: number[];
}

/** Escala lineal con extremos redondos. Barras y áreas necesitan incluir el cero. */
export function crearEscala(min: number, max: number, cantidad: number, conCero = true): Escala {
  if (min > max) min = max = 0; // sin ningún dato válido
  if (conCero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const mayor = Math.max(-min, max);
  // Un rango casi nulo dejaría marcas repetidas por falta de precisión.
  if (max / 2 - min / 2 <= mayor * 1e-10) {
    if (!mayor) max = 1;
    else {
      min -= mayor * 0.1;
      max += mayor * 0.1;
    }
  }
  // Se divide antes de restar para no desbordar con valores enormes.
  const bruto = max / cantidad - min / cantidad;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / base;
  const paso = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * base;
  const desde = Math.floor(min / paso);
  const hasta = Math.ceil(max / paso);
  const marcas: number[] = [];
  // Multiplicar, en vez de sumar, evita acumular error de redondeo.
  for (let i = desde; i <= hasta; i++) marcas.push(Number((i * paso).toPrecision(15)));
  return { min: marcas[0]!, max: marcas[marcas.length - 1]!, paso, marcas };
}

/**
 * Escala con los límites pedidos, exactos y con marcas redondas dentro.
 * Un límite que dejaría fuera un dato (o el cero, si hace falta) no se aplica.
 */
export function crearEscalaFija(
  min: number, max: number, cantidad: number, conCero: boolean, limites: { min?: number; max?: number },
): Escala {
  if (min > max) min = max = conCero ? 0 : (limites.min ?? limites.max ?? 0); // sin ningún dato válido
  if (conCero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const fijoMin = limites.min !== undefined && limites.min <= min;
  const fijoMax = limites.max !== undefined && limites.max >= max;
  if (fijoMin) min = limites.min!;
  if (fijoMax) max = limites.max!;
  // Con el máximo fijo solo se puede abrir el rango hacia abajo.
  if (fijoMax && min === max) min -= Math.abs(min) * 0.1 || 1;

  // Al recortar pueden quedar pocas marcas: se prueban pasos menores.
  for (let c = cantidad; ; c++) {
    const redonda = crearEscala(min, max, c, false);
    const desde = fijoMin ? min : redonda.min;
    const hasta = fijoMax ? max : redonda.max;
    const marcas = redonda.marcas.filter((v) => v >= desde && v <= hasta);
    if (marcas.length > 1) return { min: desde, max: hasta, paso: redonda.paso, marcas };
    if (c > cantidad + 10) return { min: desde, max: hasta, paso: hasta - desde, marcas: [desde, hasta] };
  }
}

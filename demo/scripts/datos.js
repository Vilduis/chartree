export const generados = new Map();

function generar(fuente) {
  const datos = fuente();
  generados.set(datos, `(${fuente})()`);
  return datos;
}

export const ventas = [
  { mes: "Ene", total: 120 },
  { mes: "Feb", total: 180 },
  { mes: "Mar", total: 240 },
  { mes: "Abr", total: 160 },
  { mes: "May", total: 210 },
  { mes: "Jun", total: 290 },
];

export const canales = [
  { mes: "Ene", Web: 120, Tienda: 150, Teléfono: 40 },
  { mes: "Feb", Web: 145, Tienda: 141, Teléfono: 43 },
  { mes: "Mar", Web: 170, Tienda: 132, Teléfono: null },
  { mes: "Abr", Web: 195, Tienda: 123, Teléfono: 49 },
  { mes: "May", Web: 220, Tienda: 114, Teléfono: 52 },
  { mes: "Jun", Web: 245, Tienda: 105, Teléfono: 55 },
];

export const totalesPorCanal = ["Web", "Tienda", "Teléfono"].map((canal) => ({
  canal,
  pedidos: canales.reduce((suma, fila) => suma + (fila[canal] ?? 0), 0),
}));

export const balance = [
  { mes: "Ene", balance: 40 },
  { mes: "Feb", balance: -25 },
  { mes: "Mar", balance: 60 },
  { mes: "Abr", balance: -10 },
  { mes: "May", balance: 35 },
  { mes: "Jun", balance: 80 },
];

export const productos = [
  { producto: "Silla ergonómica de oficina", unidades: 420, Tienda: 200, Web: 90, Devoluciones: -15 },
  { producto: "Escritorio regulable en altura", unidades: 310, Tienda: 175, Web: 102, Devoluciones: 0 },
  { producto: "Monitor de 27 pulgadas", unidades: 275, Tienda: 150, Web: 114, Devoluciones: -31 },
  { producto: "Teclado mecánico inalámbrico", unidades: 190, Tienda: 125, Web: 126, Devoluciones: -39 },
  { producto: "Lámpara de escritorio LED", unidades: 140, Tienda: 100, Web: 138, Devoluciones: -47 },
  { producto: "Auriculares con cancelación de ruido", unidades: 95, Tienda: 75, Web: 150, Devoluciones: -55 },
];

export const gastos = [
  { rubro: "Nómina", monto: 45 },
  { rubro: "Alquiler", monto: 20 },
  { rubro: "Marketing", monto: 15 },
  { rubro: "Software", monto: 12 },
  { rubro: "Otros gastos", monto: 8 },
];

export const visitas = [
  { mes: "Ene", Buscador: 820, Redes: 620 },
  { mes: "Feb", Buscador: 932, Redes: 580 },
  { mes: "Mar", Buscador: 901, Redes: 710 },
  { mes: "Abr", Buscador: 1034, Redes: null },
  { mes: "May", Buscador: 1290, Redes: 890 },
  { mes: "Jun", Buscador: 1330, Redes: 760 },
];

export const pedidos = [
  { dia: "2026-01-05", pedidos: 32 },
  { dia: "2026-01-09", pedidos: 45 },
  { dia: "2026-01-28", pedidos: 38 },
  { dia: "2026-02-02", pedidos: 61 },
  { dia: "2026-03-20", pedidos: 55 },
  { dia: "2026-04-01", pedidos: 72 },
  { dia: "2026-06-15", pedidos: 68 },
];

export const descargas = [
  { dia: new Date(2026, 0, 5), descargas: 120 },
  { dia: new Date(2026, 0, 9), descargas: 260 },
  { dia: new Date(2026, 0, 28), descargas: 610 },
  { dia: new Date(2026, 1, 2), descargas: 700 },
  { dia: new Date(2026, 2, 20), descargas: 1350 },
  { dia: new Date(2026, 3, 1), descargas: 1520 },
  { dia: new Date(2026, 5, 15), descargas: 2400 },
];

export const precios = generar(() =>
  Array.from({ length: 60 }, (_, i) => {
    const precio = 10 + ((i * 37) % 90);
    return { precio, Tienda: 190 - precio + ((i * i * 17 + i * 5) % 47), Web: 140 - precio / 2 + ((i * i * 23 + i * 11) % 37) };
  }));

export const lecturas = generar(() =>
  Array.from({ length: 100000 }, (_, i) => ({ n: i, valor: 500 + 40 * Math.sin(i / 9000) + ((i * 7919) % 13) })));

export const muestras = generar(() =>
  Array.from({ length: 100000 }, (_, i) => ({ n: i, valor: 50 + 40 * Math.sin(i / 9000) + ((i * 7919) % 13) })));

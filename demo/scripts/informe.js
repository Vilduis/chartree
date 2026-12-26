export function crearInforme({ PDF, generarSVG }, { color, primario, ventas, gastos }) {
  const doc = new PDF({ title: "Informe de ventas", theme: { primary: primario } });
  const fijos = (opciones) =>
    generarSVG({ ...opciones, tema: { color, modo: "claro" }, ancho: 640 }, { coloresFijos: true });

  doc.heading("Informe de ventas");
  doc.text("Datos de ejemplo del primer semestre.");

  const tabla = doc.table("Mes", "Ventas").widths("*", 120).alignColumns("left", "right").stripedRows();
  for (const { mes, total } of ventas) tabla.row(mes, total);
  tabla.footerRow("Total", ventas.reduce((suma, { total }) => suma + total, 0));

  doc.svg(fijos({ tipo: "barras", titulo: "Ventas por mes", datos: ventas, x: "mes", y: "total", alto: 280 }));
  doc.svg(fijos({ tipo: "dona", titulo: "Gastos por rubro", datos: gastos, x: "rubro", y: "monto", alto: 280 }));
  return doc;
}

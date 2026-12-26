import {
  balance, canales, descargas, gastos, lecturas, muestras, pedidos, precios, productos,
  totalesPorCanal, ventas, visitas,
} from "./datos.js";

const CANALES = ["Web", "Tienda", "Teléfono"];

const ejemplo = (id, nombre, nota, opciones) => ({ id, nombre, nota, graficos: [{ id, opciones }] });

export const grupos = [
  {
    id: "tipos",
    titulo: "Los seis tipos",
    ejemplos: [
      ejemplo("barras", "Barras", "Una serie por categoría.", () => ({
        tipo: "barras", titulo: "Ventas por mes", datos: ventas, x: "mes", y: "total",
      })),
      ejemplo("lineas", "Líneas", "Un dato ausente corta la línea. El eje empieza en 500 con ejeY.", () => ({
        tipo: "lineas", titulo: "Visitas por canal", datos: visitas, x: "mes", y: ["Buscador", "Redes"], ejeY: { min: 500 },
      })),
      ejemplo("area", "Área", "La tendencia con su volumen.", () => ({
        tipo: "area", titulo: "Ventas del semestre", datos: ventas, x: "mes", y: "total",
      })),
      ejemplo("circular", "Circular", "Partes de un total, con su porcentaje.", () => ({
        tipo: "circular", titulo: "Gastos por rubro", datos: gastos, x: "rubro", y: "monto",
      })),
      ejemplo("dona", "Dona", "Como el circular, con el total en el centro.", () => ({
        tipo: "dona", titulo: "Gastos por rubro", datos: gastos, x: "rubro", y: "monto",
      })),
      ejemplo("dispersion", "Dispersión", "Relación entre dos números.", () => ({
        tipo: "dispersion", titulo: "Precio y ventas", datos: precios, x: "precio", y: ["Tienda", "Web"],
      })),
    ],
  },
  {
    id: "barras-variantes",
    titulo: "Variantes de barras",
    ejemplos: [
      ejemplo("agrupadas", "Agrupadas", "Varios campos en y.", () => ({
        tipo: "barras", titulo: "Pedidos por canal", datos: canales, x: "mes", y: CANALES,
      })),
      ejemplo("apiladas", "Apiladas", "La altura es la suma de las series.", () => ({
        tipo: "barras", apilado: true, titulo: "Pedidos por canal", datos: canales, x: "mes", y: CANALES,
      })),
      ejemplo("negativos", "Valores negativos", "formato acepta las opciones de Intl.NumberFormat.", () => ({
        tipo: "barras", titulo: "Balance mensual", datos: balance, x: "mes", y: "balance",
        formato: { style: "currency", currency: "USD", maximumFractionDigits: 0 },
      })),
      ejemplo("horizontal", "Horizontal", "Para categorías con nombres largos.", () => ({
        tipo: "barras", horizontal: true, titulo: "Unidades por producto", datos: productos, x: "producto", y: "unidades",
        largoEtiqueta: 22,
      })),
      ejemplo("horizontal-apiladas", "Horizontal y apiladas", "Los negativos se apilan hacia el otro lado.", () => ({
        tipo: "barras", horizontal: true, apilado: true, titulo: "Ventas y devoluciones",
        datos: productos, x: "producto", y: ["Tienda", "Web", "Devoluciones"],
      })),
    ],
  },
  {
    id: "combinados",
    titulo: "Combinados, fechas y colores",
    ejemplos: [
      ejemplo("referencia", "Barras y línea con una meta", "tipos combina series; referencias fija una línea.", () => ({
        tipo: "barras", titulo: "Pedidos web frente a tienda", datos: canales, x: "mes", y: ["Web", "Tienda"],
        tipos: { Tienda: "lineas" },
        referencias: [{ valor: 260, texto: "Meta web" }],
      })),
      ejemplo("nombres-colores", "Nombres y colores por nombre", "Estos colores fijos ganan al color del selector.", () => ({
        tipo: "barras", titulo: "Pedidos por canal", datos: canales, x: "mes", y: ["Web", "Tienda"],
        nombres: { mes: "Mes", Web: "Tienda en línea", Tienda: "Local" },
        colores: { Web: "#6a4ce2", Tienda: "#d28e05" },
      })),
      ejemplo("fechas", "Eje de fechas", "Los días irregulares conservan su distancia.", () => ({
        tipo: "lineas", ejeX: "fecha", titulo: "Pedidos en días irregulares", datos: pedidos, x: "dia", y: "pedidos",
      })),
      ejemplo("area-fechas", "Área con objetos Date", "Con Date, el eje es de fechas sin indicarlo.", () => ({
        tipo: "area", titulo: "Descargas acumuladas", datos: descargas, x: "dia", y: "descargas",
      })),
    ],
  },
  {
    id: "clics",
    titulo: "Clics",
    ejemplos: [
      {
        id: "filtro",
        nombre: "Un gráfico filtra otro",
        nota: "Elige un canal en la dona con un clic, o con las flechas y Enter.",
        ancho: true,
        graficos: [
          {
            id: "canales",
            opciones: (graficos) => ({
              tipo: "dona", titulo: "Pedidos del semestre por canal", datos: totalesPorCanal, x: "canal", y: "pedidos",
              alHacerClic: ({ categoria }) =>
                graficos.detalle.actualizar({ y: categoria, titulo: `${categoria}: pedidos por mes` }),
            }),
          },
          {
            id: "detalle",
            opciones: () => ({ tipo: "barras", titulo: "Web: pedidos por mes", datos: canales, x: "mes", y: "Web" }),
          },
        ],
      },
    ],
  },
  {
    id: "muchos-datos",
    titulo: "Muchos datos",
    ejemplos: [
      ejemplo("linea-masiva", "Línea de 100.000 puntos", "Se agrupan por píxel sin perder los picos.", () => ({
        tipo: "lineas", titulo: "Lecturas simuladas", datos: lecturas, x: "n", y: "valor",
      })),
      ejemplo("barras-masivas", "100.000 barras", "Cada serie es un solo trazado.", () => ({
        tipo: "barras", titulo: "Muestras simuladas", datos: muestras, x: "n", y: "valor",
      })),
    ],
  },
];

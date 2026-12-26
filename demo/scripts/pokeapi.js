import { crearGrafico } from "../../dist/chartree.js";
import { botonesDescarga, crear } from "./pagina.js";
import { iniciarTema, temaDeGrafico } from "./tema.js";

const peticiones = new Map();
// Cada ruta se pide una sola vez, aunque la usen varios gráficos.
function pedir(ruta) {
  if (!peticiones.has(ruta))
    peticiones.set(ruta, fetch("https://pokeapi.co/api/v2/" + ruta).then((r) => {
      if (!r.ok) throw new Error(`${ruta}: HTTP ${r.status}`);
      return r.json();
    }));
  return peticiones.get(ruta);
}
const varios = (ruta, ids) => Promise.all(ids.map((id) => pedir(`${ruta}/${id}`)));
const hasta = (n) => Array.from({ length: n }, (_, i) => i + 1);
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);

const STATS = { hp: "PS", attack: "Ataque", defense: "Defensa", "special-attack": "At. especial", "special-defense": "Def. especial", speed: "Velocidad" };
const TODAS = Object.values(STATS);
const fila = (p) => ({
  nombre: mayuscula(p.name), altura: p.height / 10, peso: p.weight / 10,
  ...Object.fromEntries(p.stats.map((s) => [STATS[s.stat.name], s.base_stat])),
});

const RITMOS = { slow: "Lento", medium: "Medio", fast: "Rápido", "medium-slow": "Medio lento", "slow-then-very-fast": "Errático", "fast-then-very-slow": "Fluctuante" };
const COLORES = { black: "Negro", blue: "Azul", brown: "Marrón", gray: "Gris", green: "Verde", pink: "Rosa", purple: "Morado", red: "Rojo", white: "Blanco", yellow: "Amarillo" };
// La API no da fechas: son los estrenos en Japón del primer juego de cada generación.
const ESTRENOS = ["1996-02-27", "1999-11-21", "2002-11-21", "2006-09-28", "2010-09-18", "2013-10-12", "2016-11-18", "2019-11-15", "2022-11-18"];

const TIPOS = {
  normal: "Normal", fighting: "Lucha", flying: "Volador", poison: "Veneno", ground: "Tierra", rock: "Roca", bug: "Bicho", ghost: "Fantasma", steel: "Acero",
  fire: "Fuego", water: "Agua", grass: "Planta", electric: "Eléctrico", psychic: "Psíquico", ice: "Hielo", dragon: "Dragón", dark: "Siniestro", fairy: "Hada",
};
const HABITATS = { cave: "Cueva", forest: "Bosque", grassland: "Pradera", mountain: "Montaña", rare: "Raro", "rough-terrain": "Terreno abrupto", sea: "Mar", urban: "Ciudad", "waters-edge": "Orilla" };
const CLASES = { status: "Estado", physical: "Físico", special: "Especial" };
// Última evolución de los iniciales, de la generación 1 a la 9.
const INICIALES = {
  Agua: [9, 160, 260, 395, 503, 658, 730, 818, 914],
  Fuego: [6, 157, 257, 392, 500, 655, 727, 815, 911],
  Planta: [3, 154, 254, 389, 497, 652, 724, 812, 908],
};
const iniciales = () => Promise.all(Object.entries(INICIALES).map(async ([tipo, ids]) => [tipo, (await varios("pokemon", ids)).map(fila)]));

const GRUPOS = [
  ["Comparar", [
    ["Barras", async () => ({
      tipo: "barras", titulo: "Especies nuevas por generación", x: "gen", y: "especies",
      datos: (await varios("generation", hasta(9))).map((g) => ({ gen: `Gen ${g.id}`, especies: g.pokemon_species.length })),
    })],
    ["Barras agrupadas", async () => ({
      tipo: "barras", titulo: "Evolución de Charmander", x: "nombre", y: ["Ataque", "Defensa", "Velocidad"],
      datos: (await varios("pokemon", [4, 5, 6])).map(fila),
    })],
    ["Barras horizontales", async () => {
      const p = await pedir("pokemon/419");
      return {
        tipo: "barras", horizontal: true, titulo: `Estadísticas de ${mayuscula(p.name)}`, x: "stat", y: "valor",
        datos: p.stats.map((s) => ({ stat: STATS[s.stat.name], valor: s.base_stat })),
      };
    }],
    ["Ranking horizontal", async () => ({
      tipo: "barras", horizontal: true, titulo: "Especies por hábitat (generaciones 1 a 3)", x: "habitat", y: "especies",
      datos: (await varios("pokemon-habitat", hasta(9)))
        .map((h) => ({ habitat: HABITATS[h.name] ?? h.name, especies: h.pokemon_species.length }))
        .sort((a, b) => b.especies - a.especies),
    })],
    ["Barras con formato propio", async () => ({
      tipo: "barras", titulo: "Índice de captura (% del máximo, 255)", x: "nombre", y: "captura",
      datos: (await varios("pokemon-species", [10, 25, 133, 1, 143, 150]))
        .map((e) => ({ nombre: mayuscula(e.name), captura: (e.capture_rate / 255) * 100 }))
        .sort((a, b) => b.captura - a.captura),
      formato: (v) => `${Math.round(v)} %`,
    })],
    ["Barras con valores negativos", async () => ({
      tipo: "barras", horizontal: true, alto: 520, titulo: "Ventajas menos debilidades de cada tipo", x: "tipo", y: "ventaja",
      datos: (await varios("type", hasta(18))).map((t) => ({
        tipo: TIPOS[t.name] ?? t.name,
        ventaja: t.damage_relations.double_damage_to.length - t.damage_relations.double_damage_from.length,
      })).sort((a, b) => b.ventaja - a.ventaja),
      formato: (v) => (v > 0 ? "+" : "") + v,
    })],
  ]],
  ["Partes de un total", [
    ["Barras apiladas", async () => ({
      tipo: "barras", apilado: true, titulo: "Suma de estadísticas base", x: "nombre", y: TODAS,
      datos: (await varios("pokemon", [3, 6, 9, 25, 419])).map(fila),
    })],
    ["Barras horizontales apiladas", async () => ({
      tipo: "barras", horizontal: true, apilado: true, alto: 520, titulo: "Pokémon por tipo (incluye formas alternativas)", x: "tipo", y: ["Principal", "Secundario"],
      datos: (await varios("type", hasta(18))).map((t) => {
        const principal = t.pokemon.filter((p) => p.slot === 1).length;
        return { tipo: TIPOS[t.name] ?? t.name, Principal: principal, Secundario: t.pokemon.length - principal };
      }).sort((a, b) => b.Principal + b.Secundario - a.Principal - a.Secundario),
    })],
    ["Circular", async () => ({
      tipo: "circular", titulo: "Especies por ritmo de crecimiento", x: "ritmo", y: "especies",
      datos: (await varios("growth-rate", hasta(6))).map((r) => ({ ritmo: RITMOS[r.name] ?? r.name, especies: r.pokemon_species.length })),
    })],
    ["Dona (10 colores: los 3 menores van en «Otros»)", async () => ({
      tipo: "dona", titulo: "Especies por color", x: "color", y: "especies",
      datos: (await varios("pokemon-color", hasta(10))).map((c) => ({ color: COLORES[c.name] ?? c.name, especies: c.pokemon_species.length })),
    })],
    ["Dona con pocas porciones", async () => ({
      tipo: "dona", titulo: "Movimientos por clase de daño", x: "clase", y: "movimientos",
      datos: (await varios("move-damage-class", hasta(3))).map((c) => ({ clase: CLASES[c.name] ?? c.name, movimientos: c.moves.length })),
    })],
  ]],
  ["Evolución", [
    ["Líneas por categoría", async () => ({
      tipo: "lineas", titulo: "Novedades de cada generación", x: "gen", y: ["Especies", "Movimientos"],
      datos: (await varios("generation", hasta(9))).map((g) => ({ gen: `Gen ${g.id}`, Especies: g.pokemon_species.length, Movimientos: g.moves.length })),
    })],
    ["Líneas con tres series", async () => {
      const equipos = await iniciales();
      return {
        tipo: "lineas", titulo: "Velocidad de los iniciales evolucionados", x: "gen", y: Object.keys(INICIALES),
        datos: hasta(9).map((gen, i) => ({ gen: `Gen ${gen}`, ...Object.fromEntries(equipos.map(([tipo, filas]) => [tipo, filas[i].Velocidad])) })),
      };
    }],
    ["Líneas con eje numérico", async () => {
      const ritmos = await varios("growth-rate", ["slow", "medium", "fast"]);
      const niveles = ritmos.map((r) => new Map(r.levels.map((l) => [l.level, l.experience])));
      return {
        tipo: "lineas", ejeX: "numero", titulo: "Experiencia necesaria por nivel", x: "nivel", y: ritmos.map((r) => RITMOS[r.name]),
        datos: hasta(100).map((nivel) => ({ nivel, ...Object.fromEntries(ritmos.map((r, i) => [RITMOS[r.name], niveles[i].get(nivel)])) })),
      };
    }],
    ["Líneas con fechas (estrenos añadidos a mano; la API no los da)", async () => {
      let total = 0;
      return {
        tipo: "lineas", ejeX: "fecha", titulo: "Especies acumuladas en el tiempo", x: "estreno", y: "especies",
        datos: (await varios("generation", hasta(9))).map((g, i) => ({ estreno: ESTRENOS[i], especies: (total += g.pokemon_species.length) })),
      };
    }],
    ["Área", async () => {
      const especie = await pedir("pokemon-species/419");
      const ritmo = await pedir(`growth-rate/${especie.growth_rate.name}`);
      return {
        tipo: "area", ejeX: "numero", titulo: "Experiencia de Floatzel por nivel", x: "nivel", y: "experiencia",
        datos: ritmo.levels.map((l) => ({ nivel: l.level, experiencia: l.experience })),
      };
    }],
    ["Área con fechas", async () => {
      let total = 0;
      return {
        tipo: "area", ejeX: "fecha", titulo: "Movimientos acumulados en el tiempo", x: "estreno", y: "movimientos",
        datos: (await varios("generation", hasta(9))).map((g, i) => ({ estreno: ESTRENOS[i], movimientos: (total += g.moves.length) })),
      };
    }],
  ]],
  ["Relación", [
    ["Dispersión", async () => ({
      tipo: "dispersion", titulo: "Altura (m) y peso (kg) de los 30 primeros", x: "altura", y: "peso",
      datos: (await varios("pokemon", hasta(30))).map(fila),
    })],
    ["Dispersión con tres series", async () => ({
      // Cada fila solo tiene valor en la serie de su tipo; las demás quedan como dato ausente.
      tipo: "dispersion", titulo: "Ataque (X) y defensa (Y) de los iniciales evolucionados", x: "Ataque", y: Object.keys(INICIALES),
      datos: (await iniciales()).flatMap(([tipo, filas]) => filas.map((p) => ({ Ataque: p.Ataque, [tipo]: p.Defensa }))),
    })],
  ]],
];

const redibujar = [];
const tema = iniciarTema(() => redibujar.forEach((aplicar) => aplicar()));
const estado = document.querySelector("#estado");

// Cada gráfico se dibuja en cuanto llegan sus datos; si uno falla, los demás siguen.
async function mostrar([nombre, opciones], destino) {
  const lienzo = crear("div", { textContent: "Cargando…" });
  const acciones = crear("div", { className: "acciones" });
  destino.append(crear("article", { className: "ejemplo" }, crear("h3", { textContent: nombre }), lienzo, acciones));
  try {
    const grafico = crearGrafico(lienzo, { ...(await opciones()), tema: temaDeGrafico(tema()) });
    redibujar.push(() => grafico.actualizar({ tema: temaDeGrafico(tema()) }));
    acciones.append(...botonesDescarga(grafico, "chartree", nombre));
    return true;
  } catch (e) {
    lienzo.textContent = `No se pudo cargar: ${e.message}`;
    return false;
  }
}

const tareas = GRUPOS.flatMap(([titulo, ejemplos]) => {
  const rejilla = crear("div", { className: "rejilla" });
  document.querySelector("main").append(crear("section", {}, crear("h2", { textContent: titulo }), rejilla));
  return ejemplos.map((ejemplo) => mostrar(ejemplo, rejilla));
});
Promise.all([pedir("pokemon-species?limit=1").catch(() => null), ...tareas]).then(([especies, ...listos]) => {
  const bien = listos.filter(Boolean).length;
  estado.textContent = `${especies ? `Hay ${especies.count} especies de Pokémon. ` : ""}${bien} de ${listos.length} gráficos cargados.`;
});

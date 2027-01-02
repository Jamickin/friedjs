// fried-materials-facts.js -- optional addon: where each number of fried-materials comes from.
//
// For every property of every material: how it was come by, the lowest and the
// highest of the real ones that were found, and who says so. Text, for whoever
// wants to check a number, show it on a page or pick a better one. A game that
// only plays needn't load it. tests/fried-materials.test.js fails where a number
// has no line here or lies outside its own range.
//
//   import { FACTS, SOURCES } from "./fried-materials-facts.js";
//   FACTS.oak.density;                 // { how: "measured", low: 600, high: 900, from: ["gabarro", "woods"], note: "..." }
//   SOURCES.gabarro.url;

/** Who says so, each read on 2 January 2027. */
export const SOURCES = Object.freeze({
  handbook: { title: "Wood Handbook, mechanical properties (US Forest Products Laboratory)", url: "https://www.cedengineering.com/userfiles/S04-019%20-%20Wood%20as%20An%20Engineering%20Material%20-%20Mechanical%20Properties%20of%20Wood%20-%20US.pdf" },
  moisture: { title: "Wood Handbook, moisture and physical properties", url: "https://www.cedengineering.com/userfiles/S02-022%20-%20Wood%20as%20An%20Engineering%20Material%20-%20Moisture%20Relations%20and%20Physical%20Properties%20-%20US.pdf" },
  gabarro: { title: "Gabarro, European white oak", url: "https://gabarro.com/en/encyclopedia/european-white-oak" },
  nibio: { title: "NIBIO, pine in Norway", url: "https://nibio.no/en/subjects/forest/use-of-wood/timber-species-in-norway/pine" },
  woods: { title: "Engineering Toolbox, wood densities", url: "https://engineeringtoolbox.com/wood-density-d_40.html" },
  solids: { title: "Engineering Toolbox, densities of solids", url: "https://engineeringtoolbox.com/density-solids-d_1265.html" },
  metals: { title: "Engineering Toolbox, densities of metals", url: "https://www.engineeringtoolbox.com/metal-alloys-densities-d_50.html" },
  liquids: { title: "Engineering Toolbox, densities of liquids", url: "https://engineeringtoolbox.com/liquids-densities-d_743.html" },
  physics: { title: "The Physics Hypertextbook, density", url: "https://physics.info/density/" },
  friction: { title: "Engineering Toolbox, friction coefficients", url: "https://engineeringtoolbox.com/friction-coefficients-d_778.html" },
  ashby: { title: "Ansys and Granta, material property data for engineering materials (tables A2 to A4)", url: "https://ansys.synopsys.com/content/dam/amp/2021/august/webpage-requests/education-resources-dam-upload-batch-2/material-property-data-for-eng-materials-BOKENGEN21.pdf" },
  pitchpine: { title: "Gordon and Jeronimidis, work of fracture of natural cellulose, Nature 252 (1974)", url: "https://www.nature.com/articles/252116a0" },
  spruce: { title: "Jeronimidis, The fracture of wood in relation to its structure, Leiden Botanical Series 3 (1976)", url: "https://repository.naturalis.nl/document/551094" },
  cellwall: { title: "The toughness of secondary cell wall and woody tissue (abstract)", url: "https://scilit.com/publications/d61c22732ae64b9d171297d56b93b6a4" },
  lignum: { title: "Samuel J. Record, Lignum-vitae (1921)", url: "https://gutenberg.org/cache/epub/77763/pg77763-images.html" },
  guns: { title: "Royal Navy gun ranges (napoleonguide.com)", url: "https://napoleonguide.com/navy_gunrange.htm" },
  suo: { title: "Suo, ES 247 Fracture Mechanics, notes on the energy release rate (2014)", url: "https://imechanica.org/files/Energy%20release%20rate%202014%2002%2014.pdf" },
  rocks: { title: "Rock Mechanics and Rock Engineering, s00603-021-02687-6: fracture energies of rocks by several authors", url: "https://link.springer.com/10.1007/s00603-021-02687-6" },
  icetough: { title: "Fracture toughness of fresh-water ice, Journal of Glaciology", url: "https://www.cambridge.org/core/services/aop-cambridge-core/content/view/058A5E818BC536BAF359F9FEDE823D5C/S0022143000014118a.pdf/fracture-toughness-of-fresh-water-ice.pdf" },
  ice: { title: "Engineering properties of fresh-water ice, Journal of Glaciology", url: "https://www.cambridge.org/core/journals/journal-of-glaciology/article/engineering-properties-of-freshwater-ice/E52D1E4F1D36E3EF10B49A40A3BC37CC" },
  arequipa: { title: "Wrought iron of the Simon Bolivar Bridge, 1882, and others", url: "https://scielo.br/j/remi/a/Sck59bPDbHFKtZ5GSHg8cBr/?lang=en" },
  eiffel: { title: "Puddled iron of the Eiffel Bridge and a viaduct of 1863", url: "https://mrforum.com/wp-content/uploads/open_access/9781644900215/11.pdf" },
  gunmetal: { title: "MakeItFrom, gun metal C90500 (88 copper, 10 tin, 2 zinc)", url: "https://www.makeitfrom.com/material-properties/UNS-C90500-Alloy-D-SAE-62-Gun-Metal" },
  goldwire: { title: "AZoM and Goodfellow, gold", url: "https://www.azom.com/article.aspx?ArticleID=1965" },
  balls: { title: "The Physics Factbook, coefficients of restitution: balls dropped on concrete", url: "https://hypertextbook.com/facts/2006/restitution.shtml" },
  restitution: { title: "Stanford Advanced Materials, coefficient of restitution", url: "https://samaterials.com/content/coefficient-of-restitution.html" },
  honey: { title: "FAO, value-added products from beekeeping, table 2.4", url: "https://www.fao.org/3/w0076e/w0076e04.htm" },
});

// Three ways to come by a number: read off a measurement, worked out of measured ones, or no source and a guess that fits its neighbours.
const line = (how) => (low, high, from, note = "") => Object.freeze({ how, low, high, from: Object.freeze(from ? from.split(" ") : []), note });
const is = line("measured"), sum = line("worked out"), guess = (note, low = NaN, high = NaN, from = "") => line("estimate")(low, high, from, note);
const SOAK = (gb) => sum(NaN, NaN, "moisture", `the wood itself weighs 1540 kg/m³, and every hollow in it is full of water (basic specific gravity ${gb})`);
const TEAR = guess(`by weight from pitch pine, which costs 9200 J/m² across the grain and is taken to weigh 660 kg/m³, as longleaf pine does. Others were measured from 2000 (deal) to 16000 (teak, spruce)`, 2000, 20000, "pitchpine cellwall spruce");
const SHOT = guess("oak's, by weight");
const RUBS = is(0.25, 0.5, "friction", "wood on wood, dry"), WOODBALL = is(0.6, 0.61, "balls", "a wooden ball from 0.92 m; the kind of wood isn't said");
const FROM_K = (k, e) => `its fracture toughness squared over its stiffness: ${k} MPa√m, ${e} GPa`;

/** name -> property -> `{ how, low, high, from, note }`. `how`: "measured", "worked out" or "estimate". `low` and `high` are NaN where only one figure was found. */
export const FACTS = Object.freeze({
  balsa: { density: is(110, 180, "handbook woods"), soaked: SOAK(0.16), strong: is(NaN, NaN, "handbook", "bending, dry"), tough: TEAR, stops: SHOT, grip: RUBS, bounce: WOODBALL },
  cork: { density: is(120, 240, "ashby solids"), strong: is(0.5e6, 2.5e6, "ashby", "pulled"), tough: sum(50, 770, "ashby", FROM_K("0.05 to 0.1", "0.013 to 0.05")), grip: guess("a little more than wood"), bounce: guess("a wooden ball's") },
  pine: { density: is(330, 890, "nibio woods", "Scots pine, of the north's decks and masts; 510 is its usual one"), soaked: SOAK(0.4), strong: is(41e6, 205e6, "nibio", "bending"), tough: TEAR, stops: SHOT, grip: RUBS, bounce: WOODBALL },
  cedar: { density: is(490, 570, "woods handbook", "eastern red cedar. Bermuda's, of the sloops, is its near relative, and nothing measured was found of that"), soaked: SOAK(0.44), strong: is(NaN, NaN, "handbook", "bending, dry"), tough: TEAR, stops: SHOT, grip: RUBS, bounce: WOODBALL },
  oak: {
    density: is(600, 900, "gabarro woods", "European oak (Quercus robur), which British ships were built of; American white oak is 760"), soaked: SOAK(0.56), strong: is(71e6, 105e6, "gabarro handbook", "bending, dry. White oak has the same 105; 71 is bur oak, the weakest of them"), tough: TEAR,
    stops: sum(23e6, 65e6, "guns", "an 18-pound shot went 0.75 m into oak at 400 yards and 0.3 m at 1000; it left at 320 to 500 m/s and lost speed on the way"), grip: is(0.32, 0.62, "friction", "oak on oak, dry: 0.54 to 0.62 before it slides, 0.32 to 0.48 as it does"), bounce: WOODBALL,
  },
  "live oak": { density: is(NaN, NaN, "handbook", "0.88 dry, and the 12 in a hundred of water that seasoned wood holds"), soaked: SOAK(0.8), strong: is(NaN, NaN, "handbook", "bending, dry"), tough: TEAR, stops: SHOT, grip: RUBS, bounce: WOODBALL },
  "lignum vitae": { density: is(960, 1390, "lignum woods", "sinks even when it is bone dry"), soaked: SOAK(1.05), strong: guess("oak's, by weight, a little less: neither the Wood Handbook nor Record gives one"), tough: TEAR, stops: SHOT, grip: guess("it oils itself, and ships' shafts ran in it; no figure found"), bounce: WOODBALL },

  "cast iron": { density: is(6800, 7800, "metals ashby", "cannon, shot, ballast"), strong: is(140e6, 450e6, "ashby", "grey cast iron, pulled"), tough: sum(700, 7200, "ashby", FROM_K("10 to 24", "80 to 140") + ". It snaps, and that is why old guns burst"), stops: guess("as tuned for What Floats"), grip: is(0.15, 0.49, "friction", "0.15 on itself as it slides, 0.49 on oak; 0.3 lies between"), bounce: guess("a little less than steel") },
  "wrought iron": { density: is(NaN, NaN, "metals", "bolts, anchors, chain"), strong: is(245e6, 392e6, "arequipa eiffel", "puddled iron of 1863 to 1882, pulled"), tough: guess("steel's, as it is nearly as strong: no measured one was found"), stops: guess("as tuned for What Floats"), grip: guess("steel's, roundly"), bounce: guess("steel's") },
  steel: { density: is(7800, 7900, "ashby metals", "mild steel"), strong: is(350e6, 580e6, "ashby", "pulled"), tough: is(7600, 100000, "suo ashby", "a plate tears and doesn't snap, so the lecture's 10⁵; a crack held tight costs less"), stops: guess("cast iron's, by strength"), grip: is(0.42, 0.8, "friction", "steel on steel, dry: 0.42 as it slides"), bounce: is(0.59, 0.6, "balls", "a ball bearing from 0.92 m; two of them, slowly, 0.95") },
  bronze: { density: is(7400, 8900, "gunmetal metals", "gun metal, one part tin to nine of copper"), strong: is(NaN, NaN, "gunmetal", "cast, pulled"), tough: sum(6000, 74000, "ashby", FROM_K("30 to 90", "110 to 150") + ", for copper alloys"), stops: guess("cast iron's, by strength"), grip: is(0.16, 0.22, "friction", "0.22 on cast iron, where 0.16 would do for it"), bounce: sum(0.45, 0.49, "restitution balls", "brass on steel is 0.72 where steel on steel is 0.95") },
  lead: { density: is(10000, 11340, "metals ashby"), strong: is(12e6, 20e6, "ashby", "pulled"), tough: sum(1700, 17000, "ashby", FROM_K("5 to 15", "13 to 15")), stops: guess("cast iron's, by strength"), grip: sum(0.5, 0.65, "friction", "0.43 on cast iron"), bounce: is(0.12, 0.18, "restitution", "lead on lead, a teaching figure") },
  silver: { density: is(10000, 10490, "metals ashby", "pure; coins are a little lighter"), strong: is(260e6, 340e6, "ashby", "pulled"), tough: sum(22000, 52000, "ashby", FROM_K("40 to 60", "69 to 73")), grip: guess("as soft metals go"), bounce: guess("between lead and bronze") },
  gold: { density: is(19300, 19320, "goldwire metals"), strong: is(130e6, 220e6, "goldwire", "soft; 220 when hammered"), tough: guess("silver's"), grip: guess("as soft metals go"), bounce: guess("between lead and silver") },

  granite: { density: is(2600, 2800, "solids"), strong: is(2e6, 25e6, "ashby", "pulled; stone of all kinds, and granite is among the strong ones"), tough: is(27, 375, "rocks", "the middle of what was measured"), grip: guess("stone on stone was not found; masonry of brick is 0.6 to 0.7"), bounce: guess("less than glass") },
  limestone: { density: is(2000, 2800, "solids ashby", "forts and harbour walls"), strong: is(2e6, 25e6, "ashby", "pulled; stone of all kinds, and limestone is among the weak ones"), tough: is(16, 230, "rocks", "Indiana limestone, much built with, is 27 to 42"), stops: guess("as tuned for What Floats"), grip: guess("as granite"), bounce: guess("less than granite") },
  brick: { density: is(1400, 2400, "solids ashby"), strong: is(5e6, 14e6, "ashby", "pulled"), tough: sum(33, 270, "ashby", FROM_K("1 to 2", "15 to 30")), grip: is(0.6, 0.7, "friction", "masonry"), bounce: guess("it crumbles a little each time") },
  glass: { density: is(2400, 2800, "ashby solids"), strong: is(31e6, 35e6, "ashby", "pulled"), tough: is(4, 10, "suo ashby"), grip: is(0.4, 1, "friction", "glass on glass: 0.4 as it slides"), bounce: is(0.65, 0.66, "balls", "a marble from 0.92 m; two of them, slowly, 0.94") },
  ice: { density: is(917, 917, "solids physics"), strong: is(1e6, 4.6e6, "ice", "pulled 1 to 2, bent 3.5 to 4.6"), tough: sum(1, 5.3, "icetough ice", FROM_K("0.09 to 0.19", "7")), grip: is(0.002, 0.1, "friction", "0.02 on itself as it slides, 0.1 before; steel on ice 0.03, wood 0.05"), bounce: guess("0.88 was measured, but for a touch so slow that nothing chips") },

  rubber: { density: is(910, 930, "ashby solids", "natural rubber"), strong: is(22e6, 32e6, "ashby", "pulled"), tough: sum(9000, 42000, "ashby", FROM_K("0.15 to 0.25", "0.0015 to 0.0025")), grip: is(0.6, 1.16, "friction", "1.16 on itself, 0.6 to 0.85 on concrete"), bounce: is(0.82, 0.83, "balls", "a ball of rubber bands from 0.92 m") },
  canvas: { density: guess("flax sailcloth; the museums' pages that were looked at (Southampton, Greenwich, USS Constitution) gave no figure that could be read"), strong: guess("as above"), tough: guess("as above"), stops: guess("as tuned for What Floats: a shot only makes a hole in it"), grip: guess("as wood"), bounce: guess("cloth") },

  "fresh water": { density: is(1000, 1000, "liquids", "at 4 °C") }, "sea water": { density: is(1025, 1025, "liquids physics") }, "olive oil": { density: is(911, 918, "liquids physics") },
  honey: { density: is(1395, 1446, "physics honey", "the less water in it the heavier") }, mercury: { density: is(13546, 13593, "physics liquids", "at room temperature") }, air: { density: is(1.204, 1.204, "physics", "dry, 20 °C") },
});

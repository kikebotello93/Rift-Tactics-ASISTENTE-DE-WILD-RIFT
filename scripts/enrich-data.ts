import { readFile, writeFile } from "node:fs/promises";
import type { Champion, Item, Lane, LaneMatchupEntry, LaneMatchupRanking, MechanicTag } from "../src/types/wildrift";
import { additionTags, championsByTag, classicMatchups, laneMatchups, laneOverrides } from "./champion-mechanics";
import { extraItems, originalCoreIds, originalItemRoles } from "./item-catalog";

const championsPath = new URL("../src/data/champions.json", import.meta.url);
const itemsPath = new URL("../src/data/items.json", import.meta.url);
type OriginalItem = Omit<Item, "isBoots" | "isCore" | "recommendedFor"> & Partial<Item>;

const matchupRules: readonly [MechanicTag, MechanicTag, number, string][] = [
  ["true_damage", "armor_stacking", 5, "Aprovecha el daño verdadero contra su armadura acumulada."],
  ["heavy_cc", "high_mobility", 4, "Guarda el control hasta que gaste su primer desplazamiento."],
  ["heavy_cc", "attack_speed", 3, "Corta con control su ventana de ataques básicos antes de que acumule daño."],
  ["heavy_cc", "healing", 3, "Encadena control durante su ventana de curación y concentra el daño en ese momento."],
  ["shields", "burst_ap", 3, "Usa el escudo justo antes de que conecte la parte decisiva de su combo mágico."],
  ["shields", "burst_ad", 3, "Guarda el escudo para el inicio de su combo físico."],
  ["armor_stacking", "crit", 4, "Refuerza la armadura y fuerza la pelea antes de que pueda atacar libremente."],
  ["armor_stacking", "burst_ad", 3, "Aprovecha tu armadura para sobrevivir a su primer combo y responder después."],
  ["high_mobility", "poke", 3, "Esquiva su habilidad de desgaste y usa el desplazamiento para cerrar distancia."],
  ["poke", "hp_stacking", 2, "Presiona a distancia antes de que pueda cerrar el espacio y forzar una pelea larga."],
  ["poke", "heavy_cc", 2, "Desgasta desde fuera de su alcance e intercambia después de que falle su iniciación."],
  ["healing", "poke", 3, "Recupera vida entre intercambios cortos y vuelve a disputar el espacio después de su habilidad de desgaste."],
  ["burst_ap", "armor_stacking", 3, "Castiga su inversión en armadura con tu combo mágico."],
  ["burst_ad", "crit", 2, "Busca un intercambio corto y retírate antes de que responda con ataques sostenidos."],
];

const classic = new Map(classicMatchups.map(([winner, loser, tip]) => [`${winner}:${loser}`, tip]));
const laneSpecific = new Map(laneMatchups.map(([lane, winner, loser, tip, counterplay]) =>
  [`${lane}:${winner}:${loser}`, { tip, counterplay }],
));
const laneTraits: Record<Lane, readonly MechanicTag[]> = {
  top: ["healing", "hp_stacking", "armor_stacking", "true_damage"],
  jungle: ["high_mobility", "heavy_cc", "burst_ad", "burst_ap"],
  mid: ["poke", "burst_ap", "burst_ad", "high_mobility"],
  adc: ["poke", "crit", "attack_speed", "shields"],
  support: ["heavy_cc", "shields", "healing", "poke"],
};
const lanePlans: Record<Lane, string> = {
  top: "Protege la oleada cerca de tu torre si el rival puede forzar una pelea larga.",
  jungle: "Antes de invadir o disputar el río, comprueba qué líneas pueden rotar y conserva una salida.",
  mid: "Presiona la oleada antes de moverte al río y evita intercambiar sin visión lateral.",
  adc: "Coordina el intercambio con tu soporte y usa tus súbditos para cubrirte.",
  support: "Coordina con tu tirador y entra solo cuando pueda seguir tu jugada.",
};
const defensivePlans: Partial<Record<MechanicTag, string>> = {
  true_damage: "Evita intercambios largos durante su ventana de daño verdadero y guarda una salida.",
  heavy_cc: "Amaga tu entrada y guarda tu movilidad hasta que el rival gaste su control principal.",
  shields: "Fuerza el escudo con un intercambio corto y usa tu combo después de que expire.",
  armor_stacking: "Evita un duelo frontal prolongado. Busca acción con apoyo de daño mágico o con penetración de armadura.",
  high_mobility: "Conserva una herramienta defensiva para el momento en que el rival cierre la distancia.",
  poke: "Usa cobertura para esquivar su desgaste y acorta distancia después de que gaste su habilidad de alcance.",
  healing: "Fuerza la pelea cuando el rival haya gastado su curación y considera Heridas Graves.",
  burst_ap: "Esquiva la primera habilidad del combo y reserva tu defensa para el daño mágico decisivo.",
  burst_ad: "Conserva tu defensa para su primer combo físico y castiga después de que gaste sus habilidades.",
};

const itemCategories = new Set(["physical", "magic", "defense", "support", "boots"]);
const damageTypes = new Set(["AD", "AP", "Hybrid", "Tank"]);

function assertUnique(values: string[], field: string) {
  const seen = new Set<string>();
  for (const value of values) {
    const normalized = value.normalize("NFD").replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ").toLowerCase();
    if (!normalized || seen.has(normalized)) throw new Error(`Ítem con ${field} vacío o duplicado: ${value}`);
    seen.add(normalized);
  }
}

function validateItems(items: Item[]) {
  assertUnique(items.map(({ id }) => id), "id");
  assertUnique(items.map(({ name }) => name), "name");
  for (const item of items) {
    const validTags = Array.isArray(item.countersTags) && new Set(item.countersTags).size === item.countersTags.length &&
      item.countersTags.every((tag) => Object.hasOwn(championsByTag, tag));
    const validRoles = Array.isArray(item.recommendedFor) && item.recommendedFor.length > 0 &&
      new Set(item.recommendedFor).size === item.recommendedFor.length && item.recommendedFor.every((type) => damageTypes.has(type));
    if (!validTags || !validRoles || !Number.isSafeInteger(item.price) || item.price <= 0 ||
      !itemCategories.has(item.category) || item.isBoots !== (item.category === "boots") ||
      typeof item.isCore !== "boolean" || (item.isBoots && item.isCore) ||
      !item.description?.trim() || !item.statsSummary?.trim() || !item.iconUrl?.trim()) {
      throw new Error(`Ficha de ítem inválida: ${item.id}`);
    }
  }
}

function pressure(attacker: Champion, defender: Champion, lane?: Lane) {
  const curated = classic.get(`${attacker.id}:${defender.id}`);
  const scoped = lane && laneSpecific.get(`${lane}:${attacker.id}:${defender.id}`);
  if (scoped) return { score: 40, ...scoped };
  if (curated && (!lane || (attacker.lanes.includes(lane) && defender.lanes.includes(lane)))) {
    return { score: lane ? 20 : 100, tip: curated, counterplay: undefined };
  }
  const rules = matchupRules.filter(([edge, target]) => attacker.tags.includes(edge) && defender.tags.includes(target));
  const weighted = rules.map(([edge, , baseScore, tip]) => ({
    tip, edge, score: baseScore + Number(lane !== undefined && laneTraits[lane].includes(edge)),
  }));
  if (lane && attacker.damageType === "AP" && defender.tags.includes("armor_stacking")) {
    weighted.push({ edge: "burst_ap", score: 2, tip: "Aprovecha que parte de sus resistencias se concentra en la armadura y presiona con daño mágico." });
  }
  if (lane && attacker.tags.includes("armor_stacking") && defender.damageType === "AD") {
    weighted.push({ edge: "armor_stacking", score: 2, tip: "Absorbe su daño físico con armadura y responde cuando gaste su primera rotación." });
  }
  const best = weighted.sort((first, second) => second.score - first.score)[0];
  return {
    score: weighted.reduce((total, rule) => total + rule.score, 0),
    tip: best?.tip,
    counterplay: best && defensivePlans[best.edge],
  };
}

function buildLaneRanking(champion: Champion, roster: Champion[], lane: Lane): LaneMatchupRanking {
  const candidates = roster.filter(({ id }) => id !== champion.id).map((opponent) => {
    const attack = pressure(champion, opponent, lane);
    const defense = pressure(opponent, champion, lane);
    return {
      opponent,
      attackTip: attack.tip,
      defenseTip: defense.counterplay,
      edge: attack.score - defense.score,
      direct: opponent.lanes.includes(lane),
      fit: laneTraits[lane].filter((tag) => opponent.tags.includes(tag)).length,
    };
  });

  function rank(direction: 1 | -1) {
    return [...candidates].sort((a, b) => Number(b.direct) - Number(a.direct) ||
      (b.edge - a.edge) * direction || b.fit - a.fit || a.opponent.id.localeCompare(b.opponent.id, "en"));
  }

  const favorable = rank(1);
  const unfavorable = rank(-1);
  const chosen = new Set<string>();

  function take(pool: typeof candidates, direction: 1 | -1, limit: number): LaneMatchupEntry[] {
    return pool.filter(({ opponent }) => !chosen.has(opponent.id)).slice(0, limit).map((entry) => {
      const { opponent, direct, edge, attackTip, defenseTip } = entry;
      const directionalEdge = edge * direction;
      const score = direct ? Math.max(0, directionalEdge) : 0;
      const tip = directionalEdge > 0 ? (direction === 1 ? attackTip : defenseTip) : undefined;
      chosen.add(opponent.id);
      return {
        championId: opponent.id,
        score,
        tip: tip ?? lanePlans[lane],
      };
    });
  }

  // Reserve the clearest same-lane advantages for each side before filling the remaining slots.
  const strongAgainst = take(favorable.filter(({ direct, edge }) => direct && edge > 0), 1, 4);
  const weakAgainst = take(unfavorable.filter(({ direct, edge }) => direct && edge < 0), -1, 4);
  strongAgainst.push(...take(favorable, 1, 4 - strongAgainst.length));
  weakAgainst.push(...take(unfavorable, -1, 4 - weakAgainst.length));
  return { strongAgainst, weakAgainst };
}

function buildCounters(champion: Champion, champions: Champion[]): Champion["counters"] {
  const opponents = champions.filter((opponent) => opponent.id !== champion.id).map((opponent) => {
    const attack = pressure(champion, opponent);
    const defense = pressure(opponent, champion);
    return {
      opponent,
      score: attack.score - defense.score,
      attackTip: attack.tip,
      defenseTip: defense.tip,
      sharedLane: champion.lanes.some((lane) => opponent.lanes.includes(lane)),
    };
  });
  const byAdvantage = (direction: 1 | -1) => (first: typeof opponents[number], second: typeof opponents[number]) =>
    (second.score * direction + Number(second.sharedLane) * 12) -
    (first.score * direction + Number(first.sharedLane) * 12) ||
    first.opponent.id.localeCompare(second.opponent.id, "en");
  const strong = [...opponents].sort(byAdvantage(1)).slice(0, 4);
  const strongIds = new Set(strong.map(({ opponent }) => opponent.id));
  const weak = opponents.filter(({ opponent }) => !strongIds.has(opponent.id)).sort(byAdvantage(-1)).slice(0, 4);

  return {
    strongAgainst: [...strongIds],
    weakAgainst: weak.map(({ opponent }) => opponent.id),
    tips: Object.fromEntries([
      ...strong.map(({ opponent, attackTip }) => [
        opponent.id,
        `Contra ${opponent.name}: ${attackTip ?? "Presiona su lado de la oleada cuando gaste su habilidad principal."}`,
      ]),
      ...weak.map(({ opponent, defenseTip }) => [
        opponent.id,
        defenseTip
          ? `Contra ${opponent.name}, evita que ejecute este plan: «${defenseTip}» Anticípalo antes de comprometerte.`
          : `Contra ${opponent.name}: concede espacio hasta ver su habilidad principal y conserva una salida.`,
      ]),
    ]),
  };
}

function buildItems(previous: OriginalItem[]): Item[] {
  assertUnique(previous.map(({ id }) => id), "id");
  assertUnique(previous.map(({ name }) => name), "name");
  assertUnique(extraItems.map(([id]) => id), "id de origen");
  const items = new Map<string, Item>();
  for (const item of previous) {
    const roles = originalItemRoles[item.id] ?? item.recommendedFor;
    if (!roles) throw new Error(`Falta recommendedFor para ${item.id}`);
    items.set(item.id, {
      ...item,
      recommendedFor: roles,
      isBoots: item.category === "boots",
      isCore: originalCoreIds.has(item.id) || item.isCore === true,
    });
  }
  for (const [id, name, price, category, recommendedFor, isCore, countersTags, statsSummary, description] of extraItems) {
    items.set(id, {
      id, name, price, category, recommendedFor, isCore, countersTags, statsSummary, description,
      isBoots: category === "boots",
      iconUrl: `https://www.wildriftmeta.com/assets/item/icon/item-${id === "redemption" ? "redeeming" : id}-icon.png`,
    });
  }
  return [...items.values()].sort((first, second) => first.id.localeCompare(second.id, "en"));
}

async function main() {
  const [championJson, itemJson] = await Promise.all([readFile(championsPath, "utf8"), readFile(itemsPath, "utf8")]);
  const roster = JSON.parse(championJson) as Champion[];
  const tagGroups = Object.entries(championsByTag).map(([tag, ids]) => ({
    tag: tag as MechanicTag,
    ids: new Set(ids.split(" ")),
  }));
  const tagged = roster.map((champion) => ({
    ...champion,
    lanes: laneOverrides[champion.id] ?? champion.lanes,
    tags: champion.tags.length
      ? champion.tags
      : additionTags[champion.id] ?? tagGroups.filter(({ ids }) => ids.has(champion.id)).map(({ tag }) => tag),
  }));
  const incomplete = tagged.filter(({ lanes, tags, damageType }) =>
    !lanes.length || new Set(lanes).size !== lanes.length || lanes.some((lane) => !Object.hasOwn(laneTraits, lane)) ||
    !tags.length || new Set(tags).size !== tags.length || tags.some((tag) => !Object.hasOwn(championsByTag, tag)) ||
    !damageTypes.has(damageType),
  );
  if (incomplete.length) throw new Error(`Carriles, etiquetas o tipo de daño inválidos: ${incomplete.map(({ id }) => id).join(", ")}`);

  const championIds = new Set(tagged.map(({ id }) => id));
  const champions = tagged.map((champion) => {
    const { strongAgainst, weakAgainst, tips } = champion.counters;
    const opponents = [...strongAgainst, ...weakAgainst];
    const hasCounters = strongAgainst.length >= 3 && weakAgainst.length >= 3 &&
      new Set(opponents).size === opponents.length &&
      opponents.every((id) => id !== champion.id && championIds.has(id) && tips[id]?.trim());
    return {
      ...champion,
      counters: hasCounters ? champion.counters : buildCounters(champion, tagged),
      byLane: Object.fromEntries(champion.lanes.map((lane) => [lane, buildLaneRanking(champion, tagged, lane)])) as Champion["byLane"],
    };
  });
  const items = buildItems(JSON.parse(itemJson) as OriginalItem[]);
  validateItems(items);
  await Promise.all([
    writeFile(championsPath, `${JSON.stringify(champions, null, 2)}\n`, "utf8"),
    writeFile(itemsPath, `${JSON.stringify(items, null, 2)}\n`, "utf8"),
  ]);
  console.log(`${champions.length} campeones enriquecidos y ${items.length} ítems disponibles.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

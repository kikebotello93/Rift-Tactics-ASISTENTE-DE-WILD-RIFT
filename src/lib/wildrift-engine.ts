import championData from "../data/champions.json";
import itemData from "../data/items.json";
import type { Champion, ChampionStats, DamageType, Item, Lane, LaneMatchupEntry, MechanicTag, TierRank } from "../types/wildrift";

// JSON imports widen literal unions and infer optional fields on the per-rival tip maps.
const champions = championData as unknown as Champion[];
const items = itemData as Item[];
const championsById = new Map(champions.map((champion) => [champion.id.toLowerCase(), champion]));
const itemsById = new Map(items.map((item) => [item.id, item]));

function findChampion(id: string): Champion | undefined {
  return championsById.get(id.trim().toLowerCase());
}

function roster(ids: string[]): Champion[] {
  return [...new Set(ids.map(findChampion).filter((champion) => champion !== undefined))].slice(0, 5);
}

export interface ChampionMatchup {
  champion: Champion;
  tip: string;
}

export interface ChampionMatchups {
  champion: Champion;
  strongAgainst: ChampionMatchup[];
  weakAgainst: ChampionMatchup[];
  tips: Champion["counters"]["tips"];
  stats: Champion["stats"];
}

export function getChampionMatchups(championId: string): ChampionMatchups | null {
  const champion = findChampion(championId);
  if (!champion) return null;
  const resolve = (ids: string[]) => ids.flatMap((id) => {
    const opponent = findChampion(id);
    return opponent ? [{ champion: opponent, tip: champion.counters.tips[id] }] : [];
  });

  return structuredClone({
    champion,
    strongAgainst: resolve(champion.counters.strongAgainst),
    weakAgainst: resolve(champion.counters.weakAgainst),
    tips: champion.counters.tips,
    stats: champion.stats,
  });
}

export interface LaneChampionMatchup extends ChampionMatchup {
  lane: Lane;
  opponentLane: Lane;
  score: number;
}

export interface LaneMatchups {
  champion: Champion;
  lane: Lane;
  stats: Champion["stats"];
  strongAgainst: LaneChampionMatchup[];
  weakAgainst: LaneChampionMatchup[];
}

export function getLaneMatchups(championId: string, lane: Lane): LaneMatchups | null {
  const champion = findChampion(championId);
  const ranking = champion?.byLane?.[lane];
  if (!champion || !champion.lanes.includes(lane) || !ranking) return null;

  const resolve = (entries: LaneMatchupEntry[]): LaneChampionMatchup[] => entries.flatMap(({ championId, tip, score }) => {
    const opponent = findChampion(championId);
    if (!opponent) return [];
    return [{
      champion: opponent,
      lane,
      opponentLane: opponent.lanes.includes(lane) ? lane : opponent.lanes[0],
      score,
      tip,
    }];
  });

  return structuredClone({
    champion, lane, stats: champion.stats,
    strongAgainst: resolve(ranking.strongAgainst),
    weakAgainst: resolve(ranking.weakAgainst),
  });
}

export interface LaneTierEntry {
  championId: string;
  lane: Lane;
  tier: TierRank;
  score: number | null;
  stats: ChampionStats | null;
}

function isPercent(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

function scoreLaneSample(sample: ChampionStats | null): number | null {
  if (!sample || !isPercent(sample.winRate) || !isPercent(sample.pickRate) || sample.pickRate === 0) return null;
  // A 2% pick rate gets half the raw win-rate adjustment. Pick and ban rewards grow logarithmically.
  const confidence = sample.pickRate / (sample.pickRate + 2);
  const pick = 1.15 * Math.log1p(sample.pickRate / 5);
  const ban = isPercent(sample.banRate) ? 0.65 * Math.log1p(sample.banRate / 10) : 0;
  const score = 50 + (sample.winRate - 50) * confidence + pick + ban;
  return Math.round(score * 100) / 100;
}

export function getTierListByLane(lane: Lane, allChampions: readonly Champion[] = champions): LaneTierEntry[] {
  const entries = allChampions.filter((champion) => champion.lanes.includes(lane)).map((champion) => {
    const sample = champion.statsByLane?.[lane];
    const stats = sample ? { ...sample } : null;
    return { championId: champion.id, lane, tier: "Unranked" as TierRank, score: scoreLaneSample(stats), stats };
  });

  // Compare only samples from the same day. Retained older samples remain visible in the profile.
  const latest = entries.reduce((date, entry) => {
    const snapshot = entry.stats?.snapshotDate ?? "";
    return entry.score !== null && snapshot > date ? snapshot : date;
  }, "");
  for (const entry of entries) {
    if ((entry.stats?.snapshotDate ?? "") !== latest) entry.score = null;
  }
  entries.sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
    a.championId.localeCompare(b.championId, "en"));

  const rankedCount = entries.filter(({ score }) => score !== null).length;
  for (let start = 0; start < rankedCount;) {
    let end = start + 1;
    while (end < rankedCount && entries[end].score === entries[start].score) end++;
    // Use the midpoint of each tied group against the 8 / 25 / 55 / 85 percentile cutoffs.
    const fraction = (start + end) / (2 * rankedCount);
    const tier = fraction <= 0.08 ? "S+" : fraction <= 0.25 ? "S" : fraction <= 0.55 ? "A" : fraction <= 0.85 ? "B" : "C";
    for (let index = start; index < end; index++) entries[index].tier = tier;
    start = end;
  }
  return entries;
}

const enchanters = new Set("Janna Karma Lulu Milio Nami Sona Soraka Yuumi".split(" "));
const initiators = new Set(
  "Alistar Amumu Diana Galio Gragas Hecarim JarvanIV Kennen Leona Lissandra Malphite Maokai MonkeyKing Nautilus Nunu Ornn Rakan Rammus Sejuani Sett Sion Vi Zac".split(" "),
);

export interface DamageDistribution {
  ad: number;
  ap: number;
  tankUtility: number;
}

export interface DraftRecommendation {
  champion: Champion;
  score: number;
  counters: string[];
  reasons: string[];
}

export interface DraftAnalysis {
  allyDamage: DamageDistribution;
  enemyDamage: DamageDistribution;
  alerts: string[];
  recommendations: DraftRecommendation[];
}

function distribution(team: Champion[]): DamageDistribution {
  const totals = { ad: 0, ap: 0, tankUtility: 0 };
  for (const champion of team) {
    if (champion.damageType === "Tank" || enchanters.has(champion.id)) {
      totals.tankUtility++;
    } else {
      if (champion.damageType !== "AP") totals.ad += champion.damageType === "Hybrid" ? 0.5 : 1;
      if (champion.damageType !== "AD") totals.ap += champion.damageType === "Hybrid" ? 0.5 : 1;
    }
  }
  if (!team.length) return totals;
  return {
    ad: totals.ad * 100 / team.length,
    ap: totals.ap * 100 / team.length,
    tankUtility: totals.tankUtility * 100 / team.length,
  };
}

function isFrontline(champion: Champion): boolean {
  return champion.damageType === "Tank" || champion.tags.includes("hp_stacking");
}

export function analyzeDraft(allyIds: string[], enemyIds: string[], targetLane?: Lane): DraftAnalysis {
  const allies = roster(allyIds);
  const enemies = roster(enemyIds);
  const allyDamage = distribution(allies);
  const enemyDamage = distribution(enemies);
  const hasFrontline = allies.some(isFrontline);
  const hasInitiation = allies.some(({ id }) => initiators.has(id));
  const hasCc = allies.some(({ tags }) => tags.includes("heavy_cc"));
  const alerts: string[] = [];

  if (allies.length) {
    if (allyDamage.ad >= 70) alerts.push("Exceso de daño AD: el enemigo puede acumular armadura.");
    if (allyDamage.ap >= 70) alerts.push("Exceso de daño AP: el enemigo puede acumular resistencia mágica.");
    if (!hasFrontline) alerts.push("Falta un tanque frontal que absorba daño.");
    if (!hasInitiation) alerts.push("Falta iniciación para abrir las peleas.");
    if (!hasCc) alerts.push("Falta control de masas (CC).");
  }

  const picked = new Set([...allies, ...enemies].map(({ id }) => id));
  const imbalance = Math.abs(allyDamage.ad - allyDamage.ap);
  const recommendations = champions
    .filter(({ id, lanes }) => !picked.has(id) && (!targetLane || lanes.includes(targetLane)))
    .map((champion): DraftRecommendation => {
      const counters: string[] = [];
      const reasons: string[] = [];
      let score = 0;
      for (const enemy of enemies) {
        const sameLane = targetLane ? enemy.lanes.includes(targetLane) : champion.lanes.some((lane) => enemy.lanes.includes(lane));
        const advantage = champion.counters.strongAgainst.includes(enemy.id) || enemy.counters.weakAgainst.includes(champion.id);
        const disadvantage = champion.counters.weakAgainst.includes(enemy.id) || enemy.counters.strongAgainst.includes(champion.id);
        if (advantage) {
          score += sameLane ? 10 : 5;
          counters.push(enemy.id);
          reasons.push(`Tiene ventaja estimada frente a ${enemy.name}.`);
        }
        if (disadvantage) {
          score -= sameLane ? 8 : 4;
          reasons.push(`${enemy.name} puede complicar su partida.`);
        }
      }
      const after = distribution([...allies, champion]);
      const improvesDamage = allyDamage.ad > allyDamage.ap && after.ap > allyDamage.ap ||
        allyDamage.ap > allyDamage.ad && after.ad > allyDamage.ad;
      if (improvesDamage) {
        score += Math.max(0, imbalance - Math.abs(after.ad - after.ap)) / 4;
        reasons.push("Aporta el tipo de daño que menos tiene el equipo aliado.");
      }
      if (!hasFrontline && isFrontline(champion)) {
        score += 6;
        reasons.push("Aporta una primera línea que puede absorber daño.");
      }
      if (!hasInitiation && initiators.has(champion.id)) {
        score += 4;
        reasons.push("Puede iniciar las peleas del equipo.");
      }
      if (!hasCc && champion.tags.includes("heavy_cc")) {
        score += 4;
        reasons.push("Aporta control de masas.");
      }
      return { champion, score: Math.round(score * 100) / 100, counters, reasons };
    })
    .sort((first, second) => second.score - first.score ||
      (second.champion.stats?.winRate ?? -1) - (first.champion.stats?.winRate ?? -1) ||
      first.champion.id.localeCompare(second.champion.id, "en"))
    .slice(0, 5);

  return { allyDamage, enemyDamage, alerts, recommendations: structuredClone(recommendations) };
}

export type ItemMode = "1v1" | "5v5";
type ItemSlot = "boots" | "core" | "situational";
type ItemThreat = MechanicTag | "physical_damage" | "magic_damage" | "frontline";

export interface BuildThreat {
  key: ItemThreat;
  label: string;
  enemyNames: string[];
}

export interface ItemRecommendation {
  item: Item;
  slot: ItemSlot;
  reason: string;
  matchedTags: MechanicTag[];
  matchedThreats: BuildThreat[];
}

export interface RecommendedBuild {
  mode: ItemMode;
  champion: Champion;
  enemies: Champion[];
  threats: BuildThreat[];
  build: ItemRecommendation[];
}

const coreByDamage: Record<DamageType, readonly string[]> = {
  AD: ["black-cleaver", "trinity-force"],
  AP: ["ludens-echo", "rabadons-deathcap"],
  Hybrid: ["blade-of-the-ruined-king", "trinity-force"],
  Tank: ["sunfire-aegis", "heartsteel"],
};

const coreProfiles: [string, readonly string[]][] = [
  ["Aatrox Ambessa Darius Garen Hecarim JarvanIV Kayn Pantheon Renekton Riven Sett Urgot Vi", ["black-cleaver", "trinity-force"]],
  ["Camille Fiora Gnar Jax Nasus Olaf MonkeyKing XinZhao", ["trinity-force", "black-cleaver"]],
  ["Ezreal Corki Jayce", ["manamune", "trinity-force"]],
  ["Ashe Jinx Smolder Tristana Twitch Xayah Sivir Yunara Zeri", ["yun-tal-wildarrows", "infinity-edge"]],
  ["Caitlyn Draven Jhin Lucian MissFortune Nilah Samira", ["the-collector", "infinity-edge"]],
  ["Yasuo Yone Tryndamere", ["immortal-shieldbow", "infinity-edge"]],
  ["Irelia Kindred Viego Warwick", ["blade-of-the-ruined-king", "trinity-force"]],
  ["Kaisa Kalista KogMaw MasterYi Varus Vayne", ["blade-of-the-ruined-king", "guinsoos-rageblade"]],
  ["Akshan Graves Khazix LeeSin Nocturne Pyke Rengar Talon Zed", ["youmuus-ghostblade", "the-collector"]],
  ["RekSai", ["black-cleaver", "trinity-force"]],
  ["Akali Diana Ekko Evelynn Fizz Kassadin Katarina", ["lich-bane", "rabadons-deathcap"]],
  ["Gwen Kayle Teemo", ["nashors-tooth", "riftmaker"]],
  ["AurelionSol Brand Lillia Mordekaiser Rumble Singed Swain Zyra", ["liandrys-torment", "rylais-crystal-scepter"]],
  ["Ryze Sona", ["archangels-staff", "rabadons-deathcap"]],
  ["Janna Lulu Milio Yuumi", ["ardent-censer", "harmonic-echo"]],
  ["Karma Nami Rakan Seraphine", ["imperial-mandate", "redemption"]],
  ["Soraka", ["harmonic-echo", "redemption"]],
  ["Alistar Blitzcrank Braum Leona Nautilus Rell Thresh", ["knights-vow", "iceborn-gauntlet"]],
  ["DrMundo Sion", ["heartsteel", "sunfire-aegis"]],
];
const coreByChampion = new Map(coreProfiles.flatMap(([ids, core]) => ids.split(" ").map((id) => [id, core] as const)));

// The Wild Rift shop permits only one item per restricted passive group.
const exclusiveGroups = [
  ["black-cleaver", "mortal-reminder", "seryldas-grudge"],
  ["immortal-shieldbow", "maw-of-malmortius", "steraks-gage"],
  ["iceborn-gauntlet", "lich-bane", "trinity-force"],
  ["archangels-staff", "manamune"],
  ["locket-of-the-iron-solari", "mikaels-blessing", "redemption", "zhonyas-hourglass"],
];

const allyDependentItems = new Set(["ardent-censer", "harmonic-echo", "knights-vow"]);
const threatLabels: Record<ItemThreat, string> = {
  healing: "curación",
  shields: "escudos",
  high_mobility: "movilidad",
  heavy_cc: "control de masas",
  poke: "desgaste a distancia",
  burst_ap: "daño mágico explosivo",
  burst_ad: "daño físico explosivo",
  crit: "golpes críticos",
  attack_speed: "ataques básicos rápidos",
  hp_stacking: "acumulación de vida",
  armor_stacking: "acumulación de armadura",
  true_damage: "daño verdadero",
  physical_damage: "daño físico",
  magic_damage: "daño mágico",
  frontline: "primera línea resistente",
};

// Extra matchup signals from the item's actual damage mitigation or health-based effect.
const additionalCoverage: Partial<Record<string, ItemThreat[]>> = {
  "armored-advance": ["physical_damage"], "plated-steelcaps": ["physical_damage"],
  "frozen-heart": ["physical_damage"], "randuins-omen": ["physical_damage"],
  thornmail: ["physical_damage"], "sunfire-aegis": ["physical_damage"], "iceborn-gauntlet": ["physical_damage"],
  "chainlaced-crushers": ["magic_damage"], "mercurys-treads": ["magic_damage"],
  "force-of-nature": ["magic_damage"], "kaenic-rookern": ["magic_damage"],
  "banshees-veil": ["magic_damage"], "maw-of-malmortius": ["magic_damage"],
  "amaranths-twinguard": ["physical_damage", "magic_damage"],
  "blade-of-the-ruined-king": ["frontline"], "liandrys-torment": ["frontline"], redemption: ["frontline"],
};
const magicPokeDefense = new Set(["force-of-nature", "kaenic-rookern"]);
const supportSituational = new Set(["mikaels-blessing", "locket-of-the-iron-solari"]);

type BuildRole = "support" | "tank" | "marksman" | "mage" | "fighter" | "assassin";

function buildRole(champion: Champion): BuildRole {
  const lane = champion.lanes[0];
  if (champion.id !== "Pyke" && (lane === "support" || (champion.lanes.includes("support") && enchanters.has(champion.id)))) return "support";
  if (champion.damageType === "Tank") return "tank";
  if (lane === "adc") return "marksman";
  if (champion.damageType === "AP") return "mage";
  if (lane !== "top" && champion.tags.includes("burst_ad") && champion.tags.includes("high_mobility")) return "assassin";
  return "fighter";
}

const baseSituationalIds: Record<BuildRole, readonly string[]> = {
  marksman: ["bloodthirster", "guardian-angel", "mortal-reminder"],
  fighter: ["steraks-gage", "guardian-angel", "chempunk-chainsword"],
  assassin: ["guardian-angel", "maw-of-malmortius", "seryldas-grudge"],
  mage: ["zhonyas-hourglass", "banshees-veil", "morellonomicon"],
  tank: ["amaranths-twinguard", "warmogs-armor", "randuins-omen"],
  support: ["locket-of-the-iron-solari", "banshees-veil", "amaranths-twinguard", "morellonomicon", "kaenic-rookern"],
};

function readThreats(enemies: Champion[]): Map<ItemThreat, Champion[]> {
  const threats = new Map<ItemThreat, Champion[]>();
  for (const enemy of enemies) {
    const keys = new Set<ItemThreat>(enemy.tags);
    if (enemy.damageType === "AD" || enemy.damageType === "Hybrid") keys.add("physical_damage");
    if (enemy.damageType === "AP" || enemy.damageType === "Hybrid") keys.add("magic_damage");
    if (enemy.damageType === "Tank") keys.add("frontline");
    for (const key of keys) threats.set(key, [...(threats.get(key) ?? []), enemy]);
  }
  return threats;
}

function threatScore(key: ItemThreat, count: number) {
  if (key === "healing") return count >= 2 ? 100 + count : 8;
  if (key === "magic_damage" || key === "physical_damage") return 3 * count;
  if (key === "burst_ap" || key === "crit" || key === "shields" || key === "heavy_cc") return 5 * count;
  return 4 * count;
}

function describeThreat(key: ItemThreat, rivals: Champion[]): BuildThreat {
  return { key, label: threatLabels[key], enemyNames: rivals.map(({ name }) => name) };
}

function itemThreats(item: Item, threats: Map<ItemThreat, Champion[]>, covered: Map<ItemThreat, number>) {
  const keys = new Set<ItemThreat>([...item.countersTags, ...(additionalCoverage[item.id] ?? [])]);
  return [...keys].flatMap((key) => {
    const rivals = threats.get(key)?.filter(({ damageType }) =>
      key !== "poke" || !magicPokeDefense.has(item.id) || damageType === "AP",
    );
    if (!rivals?.length || (key === "healing" && covered.has(key))) return [];
    return [{ ...describeThreat(key, rivals), score: threatScore(key, rivals.length) / (1 + (covered.get(key) ?? 0)) }];
  }).sort((a, b) => b.score - a.score);
}

function offensiveBoots(champion: Champion, role: BuildRole): string {
  if (champion.tags.includes("attack_speed") && champion.damageType !== "Tank") return "berserkers-greaves";
  if (role === "mage") return "boots-of-mana";
  if (role === "tank") return "plated-steelcaps";
  return "ionian-boots-of-lucidity";
}

export function recommendItems(myChampionId: string, enemyIds: string[], mode: ItemMode): RecommendedBuild | null {
  const champion = findChampion(myChampionId);
  if (!champion) return null;
  const { name, damageType } = champion;
  const role = buildRole(champion);
  const enemies = roster(mode === "1v1" ? enemyIds.slice(0, 1) : enemyIds.slice(0, 5));
  const threats = readThreats(enemies);
  const mainThreats = [...threats].sort(([a, allies], [b, rivals]) =>
    threatScore(b, rivals.length) - threatScore(a, allies.length),
  ).slice(0, 6).map(([key, rivals]) => describeThreat(key, rivals));

  const eligible = items.filter(({ id, recommendedFor }) =>
    recommendedFor.includes(damageType) && (mode === "5v5" || !allyDependentItems.has(id)),
  );
  const eligibleIds = new Set(eligible.map(({ id }) => id));
  const build: ItemRecommendation[] = [];
  const used = new Set<string>();
  const covered = new Map<ItemThreat, number>();

  function canEquip(id: string) {
    return !used.has(id) && !exclusiveGroups.some((group) => group.includes(id) && group.some((other) => used.has(other)));
  }

  function choose(item: Item, slot: ItemSlot) {
    const matches = itemThreats(item, threats, covered);
    const matchedThreats = matches.map(({ key, label, enemyNames }) => ({ key, label, enemyNames }));
    const opposition = matchedThreats.map(({ label, enemyNames }) => `${label} de ${enemyNames.join(", ")}`).join(" y ");
    const main = mainThreats[0];
    const roleReason = slot === "core" ? `Refuerza el primer plan de daño o utilidad de ${name}`
      : `Complementa a ${name} con ${item.statsSummary.toLowerCase()}`;
    const context = main && !opposition
      ? ` mientras adaptas el resto de la build a ${main.label} de ${main.enemyNames.join(", ")}`
      : "";
    const reason = opposition
      ? `Sirve contra ${opposition}. ${item.description}`
      : `${roleReason}${context}. ${item.description}`;

    used.add(item.id);
    for (const { key } of matches) covered.set(key, (covered.get(key) ?? 0) + 1);
    build.push({
      item, slot, reason, matchedThreats,
      matchedTags: item.countersTags.filter((tag) => matchedThreats.some(({ key }) => key === tag)),
    });
  }

  function rank(pool: Item[], preferences: readonly string[]) {
    return pool.filter(({ id }) => canEquip(id)).map((item) => {
      const matches = itemThreats(item, threats, covered);
      const redundantHealing = covered.has("healing") && item.countersTags.includes("healing");
      const priority = preferences.indexOf(item.id);
      return {
        item,
        score: matches.reduce((total, { score }) => total + score, 0) +
          (priority < 0 ? 0 : Math.max(1, 4 - priority)) -
          Number(redundantHealing) * 15 -
          Number(role !== "support" && supportSituational.has(item.id)) * 5,
      };
    }).sort((first, second) => second.score - first.score ||
      first.item.price - second.item.price || first.item.id.localeCompare(second.item.id, "en"));
  }

  const boots = eligible.filter(({ isBoots, id }) => isBoots &&
    (mode === "1v1" || !enemies.length
      ? id !== "chainlaced-crushers" && id !== "armored-advance"
      : id !== "mercurys-treads" && id !== "plated-steelcaps"));
  choose(rank(boots, [offensiveBoots(champion, role)])[0].item, "boots");

  const coreCount = mode === "1v1" ? 1 : 2;
  const profile = coreByChampion.get(champion.id) ?? (role === "support" && mode === "5v5"
    ? ["imperial-mandate", "redemption"]
    : []);
  const facesFrontline = threats.has("hp_stacking") || threats.has("frontline");
  const healthCore = role === "mage" && damageType === "AP" ? "liandrys-torment" :
    (role === "fighter" || role === "marksman") && champion.tags.includes("attack_speed") ? "blade-of-the-ruined-king" : null;
  const coreIds = [
    ...(facesFrontline && healthCore ? [healthCore] : []),
    ...profile, ...coreByDamage[damageType],
  ];
  for (const id of coreIds) {
    if (build.length > coreCount) break;
    const item = itemsById.get(id);
    if (item?.isCore && eligibleIds.has(id) && canEquip(id)) choose(item, "core");
  }

  const situational = eligible.filter(({ isBoots, isCore }) => !isBoots && !isCore);
  for (let slot = 0; slot < (mode === "1v1" ? 2 : 3); slot++) {
    choose(rank(situational, baseSituationalIds[role])[0].item, "situational");
  }

  return structuredClone({ mode, champion, enemies, threats: mainThreats, build });
}

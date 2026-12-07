import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { Champion, DamageType, Lane } from "../src/types/wildrift";
import { rosterAdditions } from "./wildrift-roster";

const catalogUrl = "https://ry2x.github.io/WildRift-Champs/hero.json";
const rankUrl = "https://mlol.qt.qq.com/go/lgame_battle_info/hero_rank_list_v2";
const portraitUrl = "https://game.gtimg.cn/images/lgamem/act/lrlib/js/heroList/hero_list.js";
const output = new URL("../src/data/champions.json", import.meta.url);
const laneFlags = {
  top: "is_top",
  jungle: "is_jg",
  mid: "is_mid",
  adc: "is_ad",
  support: "is_sup",
} as const satisfies Record<Lane, string>;
const tencentHeaders = {
  Referer: "https://lolm.qq.com/",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

const damageOverrides = new Map<string, DamageType>([
  ["Akali", "AP"], ["Diana", "AP"], ["Evelynn", "AP"], ["Fizz", "AP"],
  ["Gwen", "AP"], ["Katarina", "AP"], ["Kennen", "AP"], ["Shyvana", "Hybrid"],
  ["Corki", "Hybrid"], ["Jax", "Hybrid"], ["Kaisa", "Hybrid"], ["Kayle", "AP"],
  ["Teemo", "AP"], ["Varus", "Hybrid"], ["KogMaw", "Hybrid"], ["Ekko", "AP"],
  ["Rumble", "AP"], ["Lillia", "AP"], ["Galio", "AP"],
  ["Gragas", "AP"], ["Swain", "AP"], ["Pyke", "AD"], ["Senna", "AD"],
  ["Darius", "AD"], ["Garen", "AD"], ["Sett", "AD"], ["Mordekaiser", "AP"],
  ["Ezreal", "AD"], ["Gnar", "AD"], ["Hecarim", "AD"], ["JarvanIV", "AD"],
  ["Jhin", "AD"], ["MissFortune", "AD"], ["MonkeyKing", "AD"], ["Nasus", "AD"],
  ["Olaf", "AD"], ["Renekton", "AD"], ["Singed", "AP"], ["TwistedFate", "AP"],
  ["Urgot", "AD"], ["Vladimir", "AP"], ["Warwick", "AD"], ["XinZhao", "AD"],
]);

// Ry2x uses Data Dragon IDs. These exceptions preserve Wild Rift's display names.
const displayNames: Record<string, string> = {
  DrMundo: "Dr. Mundo",
  JarvanIV: "Jarvan IV",
  Kaisa: "Kai'Sa",
  Khazix: "Kha'Zix",
  KogMaw: "Kog'Maw",
  KSante: "K'Sante",
  Leblanc: "LeBlanc",
  MonkeyKing: "Wukong",
  Nunu: "Nunu & Willump",
  Velkoz: "Vel'Koz",
};

function westernName(hero: Record<string, unknown>, id: string): string {
  if (typeof hero.name_en === "string" && hero.name_en.trim()) return hero.name_en.trim();
  return displayNames[id] ?? id.replace(/([a-z])([A-Z])/g, "$1 $2");
}

function searchName(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function record(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return response.json();
}

function asFraction(value: unknown): number {
  const fraction = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof fraction !== "number" || !Number.isFinite(fraction) || fraction < 0 || fraction > 1) {
    throw new Error("Tencent devolvió una tasa fuera del intervalo 0–1.");
  }
  return fraction;
}

type RankStats = NonNullable<Champion["stats"]>;
const rankBrackets = [
  ["0", undefined], ["1", "diamond"], ["2", "master"], ["3", "challenger"], ["4", "legendary"],
] as const;
const rankPositions = { "1": "mid", "2": "top", "3": "adc", "4": "support", "5": "jungle" } as const;

function readBracket(
  bracket: unknown,
  rankBracket: RankStats["rankBracket"],
  statsByHero: Map<number, NonNullable<Champion["statsByLane"]>>,
) {
  const stats = new Map<number, { pickFraction: number; stats: RankStats }>();
  for (const [position, lane] of Object.entries(rankPositions)) {
    const rows = record(bracket)[position];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const entry = record(row);
      const heroId = Number(entry.hero_id);
      if (!Number.isSafeInteger(heroId) || heroId <= 0) continue;
      if (entry.position != null && String(entry.position) !== position) {
        throw new Error(`Tencent devolvió posiciones incompatibles para el campeón ${heroId}.`);
      }
      const pickFraction = asFraction(entry.appear_rate);
      const snapshotDate = typeof entry.dtstatdate === "string" && /^\d{8}$/.test(entry.dtstatdate)
        ? entry.dtstatdate.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")
        : null;
      const sample: RankStats = {
          winRate: Math.round(asFraction(entry.win_rate) * 10_000) / 100,
          pickRate: Math.round(pickFraction * 10_000) / 100,
          banRate: Math.round(asFraction(entry.forbid_rate) * 10_000) / 100,
          tier: typeof entry.strength_level === "string" ? entry.strength_level : null,
          snapshotDate,
          ...(rankBracket ? { rankBracket } : {}),
      };
      const positions = statsByHero.get(heroId) ?? {};
      positions[lane] = preferLaneSample(positions[lane], sample);
      statsByHero.set(heroId, positions);
      const previous = stats.get(heroId);
      const dateOrder = (snapshotDate ?? "").localeCompare(previous?.stats.snapshotDate ?? "");
      if (!previous || dateOrder > 0 || (dateOrder === 0 && pickFraction > previous.pickFraction)) {
        stats.set(heroId, { pickFraction, stats: sample });
      }
    }
  }
  return stats;
}

async function loadRankStats() {
  const payload = record(await fetchJson(rankUrl, tencentHeaders));
  if (payload.result !== 0) throw new Error("Tencent devolvió un resultado de error.");

  const data = record(payload.data);
  const stats = new Map<number, RankStats>();
  const statsByHero = new Map<number, NonNullable<Champion["statsByLane"]>>();
  let generalCount = 0;
  // Prefer the general leaderboard. Fill gaps from the broadest available division.
  for (const [key, rankBracket] of rankBrackets) {
    const bracket = readBracket(data[key], rankBracket, statsByHero);
    if (key === "0") generalCount = bracket.size;
    for (const [heroId, entry] of bracket) {
      if (!stats.has(heroId)) stats.set(heroId, entry.stats);
    }
  }
  if (!stats.size) throw new Error("Tencent no devolvió estadísticas de clasificatorias.");
  return { stats, generalCount, statsByHero };
}

function keepFreshStats(prior: Champion["stats"], current: RankStats | undefined): Champion["stats"] {
  if (!current) return prior;
  if (prior && (prior.snapshotDate ?? "") > (current.snapshotDate ?? "")) return prior;
  if (prior?.winRate != null && !prior.rankBracket && current.rankBracket) return prior;
  return current;
}

function preferLaneSample(prior: RankStats | undefined, current: RankStats): RankStats {
  if (!prior) return current;
  const dateOrder = (current.snapshotDate ?? "").localeCompare(prior.snapshotDate ?? "");
  if (dateOrder !== 0) return dateOrder > 0 ? current : prior;
  // The general sample takes precedence, followed by the broadest available division.
  const priority = (sample: RankStats) => rankBrackets.findIndex(([, division]) => division === sample.rankBracket);
  return priority(current) <= priority(prior) ? current : prior;
}

function mergeLaneStats(champion: Champion, current?: Champion["statsByLane"]): Champion["statsByLane"] {
  const samples: NonNullable<Champion["statsByLane"]> = {};
  for (const lane of champion.lanes) {
    const saved = champion.statsByLane?.[lane];
    const fresh = current?.[lane];
    const sample = fresh ? preferLaneSample(saved, fresh) : saved;
    if (sample) samples[lane] = sample;
  }
  return Object.keys(samples).length ? samples : undefined;
}

async function loadPortraits() {
  const payload = record(await fetchJson(portraitUrl, tencentHeaders));
  const portraits = new Map<number, string>();
  for (const entry of Object.values(record(payload.heroList))) {
    const hero = record(entry);
    if (typeof hero.avatar === "string" && hero.avatar) {
      const avatar = new URL(hero.avatar, portraitUrl);
      if (avatar.protocol === "https:") portraits.set(Number(hero.heroId), avatar.href);
    }
  }
  return portraits;
}

async function readPrevious(): Promise<Champion[]> {
  try {
    return JSON.parse(await readFile(output, "utf8")) as Champion[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function inferDamageType(hero: Record<string, unknown>, id: string): DamageType {
  const override = damageOverrides.get(id);
  if (override) return override;
  if (hero.is_tank === true && hero.is_marksman !== true) return "Tank";
  if (hero.is_mage === true && (hero.is_marksman === true || hero.is_fighter === true)) return "Hybrid";
  if (hero.is_mage === true) return "AP";
  if (hero.is_marksman === true || hero.is_fighter === true || hero.is_assassin === true) return "AD";
  return "AP";
}

async function main() {
  const [catalog, rank, portraits, previous] = await Promise.all([
    fetchJson(catalogUrl),
    loadRankStats().catch((error: unknown) => {
      console.warn("Tencent no está disponible. Se conservarán las estadísticas anteriores.", error);
      return null;
    }),
    loadPortraits().catch((error: unknown) => {
      console.warn("Catálogo de avatares de Tencent no disponible.", error);
      return new Map<number, string>();
    }),
    readPrevious(),
  ]);
  if (!Array.isArray(catalog) || !catalog.length) throw new Error("Catálogo de campeones vacío o inválido.");

  const ryChampions = catalog.map(record).filter((hero) => hero.is_wr === true);
  if (!ryChampions.length) throw new Error("El catálogo ry2x no contiene campeones de Wild Rift.");
  const roster = new Map(previous.map((champion) => [champion.heroId, champion]));
  const heroIds = new Set<number>();
  for (const hero of ryChampions) {
    const { id, hero_id: heroId, title, key } = hero;
    if (typeof id !== "string" || !id || typeof heroId !== "number" || !Number.isSafeInteger(heroId) ||
        heroId <= 0 || heroIds.has(heroId) ||
        typeof title !== "string" || typeof key !== "number") {
      throw new Error(`Campeón inválido o duplicado: ${String(id)}`);
    }
    heroIds.add(heroId);
    if (roster.has(heroId)) continue;
    const lanes = (Object.keys(laneFlags) as Lane[]).filter((lane) => hero[laneFlags[lane]] === true);
    const name = westernName(hero, id);

    roster.set(heroId, {
      id,
      heroId,
      name,
      searchName: searchName(name),
      slug: id.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      avatarUrl: portraits.get(heroId) ??
        `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${key}.png`,
      lanes,
      damageType: inferDamageType(hero, id),
      tags: [],
      stats: null,
      counters: { strongAgainst: [], weakAgainst: [], tips: {} },
    });
  }
  for (const entry of rosterAdditions) {
    if (roster.has(entry.heroId)) continue;
    roster.set(entry.heroId, {
      ...entry,
      searchName: searchName(entry.name),
      slug: entry.id.toLowerCase(),
      avatarUrl: portraits.get(entry.heroId) ??
        `https://game.gtimg.cn/images/lgamem/act/lrlib/img/HeadIcon/H_S_${entry.heroId}.png`,
      tags: [],
      stats: null,
      counters: { strongAgainst: [], weakAgainst: [], tips: {} },
    });
  }
  const champions = [...roster.values()].map((champion) => ({
    ...champion,
    stats: keepFreshStats(champion.stats, rank?.stats.get(champion.heroId)),
    statsByLane: mergeLaneStats(champion, rank?.statsByHero.get(champion.heroId)),
  })).sort((first, second) => first.slug.localeCompare(second.slug, "en"));
  for (const key of ["id", "heroId", "slug", "searchName"] as const) {
    if (new Set(champions.map((champion) => champion[key])).size !== champions.length) {
      throw new Error(`El catálogo contiene valores duplicados en ${key}.`);
    }
  }
  await mkdir(new URL(".", output), { recursive: true });
  const temp = new URL(`champions.${randomUUID()}.tmp`, output);
  try {
    await writeFile(temp, `${JSON.stringify(champions, null, 2)}\n`, "utf8");
    await rename(temp, output);
  } finally {
    await rm(temp, { force: true });
  }
  console.log(`ry2x: ${catalog.length} entradas, ${heroIds.size} campeones de Wild Rift. Tencent: ${portraits.size} avatares, ${rank?.generalCount ?? "sin respuesta"} en la tabla general y ${rank?.stats.size ?? "sin respuesta"} entre divisiones.`);
  console.log(`${champions.length} campeones guardados (${champions.length - previous.length} añadidos), ${champions.filter(({ stats }) => stats?.winRate != null).length} con estadísticas.`);
  const laneSamples = champions.flatMap(({ statsByLane }) => Object.values(statsByLane ?? {}));
  console.log(`${laneSamples.length} muestras por carril, ${laneSamples.filter(({ rankBracket }) => rankBracket).length} de divisiones específicas.`);
}

main().catch((error: unknown) => {
  console.error("No se pudo sincronizar el catálogo de campeones.", error);
  process.exitCode = 1;
});
